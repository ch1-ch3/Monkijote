// Motor de tecleo: independiente del dibujo (D2). No toca el DOM ni el canvas.
import { defaultRng } from './rng.js';

export const KEYS = Array.from('ABCDEFGHIJKLMNOPQRSTUVWXYZÑ .,¿?!'); // 33 teclas (S1)
export const N = KEYS.length;
export const KEY_INDEX = new Map(KEYS.map((c, i) => [c, i]));

// Normaliza pesos: array de N números ≥ 0 u objeto {letra: peso}; valida.
function toWeights(w) {
  let arr;
  if (Array.isArray(w) || ArrayBuffer.isView(w)) {
    if (w.length !== N) throw new RangeError('se esperaban ' + N + ' pesos');
    arr = Array.from(w);
  } else { arr = new Array(N).fill(0); for (const c in w) arr[KEY_INDEX.get(c)] = w[c]; }
  let tot = 0;
  for (const x of arr) { if (!(x >= 0) || !isFinite(x)) throw new RangeError('peso inválido'); tot += x; }
  if (!(tot > 0)) throw new RangeError('la suma de pesos debe ser > 0');
  return arr;
}

export class Engine {
  // F5 (D22): ritmo base 0,7–1,3 teclas/s por mono (~100 letras/s con 1×); speed multiplica a todos (½×–3×).
  constructor({ monkeys = 100, minRate = 0.7, maxRate = 1.3, now = 0, rng = defaultRng, capacity = 1 << 16, speed = 1 } = {}) {
    this.rng = rng;
    this.speed = speed > 0 ? speed : 1;
    this.N = N;
    this.cap = capacity;
    this.keyBuf = new Uint8Array(capacity);
    this.idBuf = new Uint16Array(capacity);
    this.tBuf = new Float64Array(capacity);
    this.fBuf = new Uint8Array(capacity); // F11: 1 = letra forzada (no es al azar)
    this.count = 0;                       // letras totales emitidas
    this.forcedCount = 0;                 // F11: de esas, cuántas fueron forzadas (fuera de la estadística)
    this.observed = new Float64Array(N);  // frecuencia observada por tecla (solo letras al azar)
    this.monkeys = [];
    this._dirty = true;
    this._pEff = new Float64Array(N);
    this._last = now;
    for (let i = 0; i < monkeys; i++) {
      const m = {
        id: i, rate: minRate + rng.randFloat() * (maxRate - minRate), // ritmo base del mono (con 1×)
        p: new Float64Array(N).fill(1 / N), cum: new Float64Array(N), uniform: true, nextT: 0,
        // F3: estado base (setRate/setWeights) y modificadores con vencimiento que se apilan encima
        baseRate: 0, baseW: null, mods: [], nextB: Infinity,
        forced: null, // F11: cola de letras forzadas { keys, ts, i } (null = ninguna)
      };
      m.baseRate = m.rate; m.rate = m.baseRate * this.speed;
      m.nextT = now + this._interval(m);
      this.monkeys.push(m);
    }
    this.observedByMonkey = new Uint32Array(monkeys * N);
  }

  _interval(m) { return m.rate > 0 ? -Math.log(this.rng.randFloat()) / m.rate * 1000 : Infinity; } // exponencial, en ms (ritmo 0 = no teclea)

  // Cambia los pesos de un mono: array de N números ≥ 0, u objeto {letra: peso} (el resto vale 0).
  // Desde F3 fija los pesos BASE: si el mono tiene modificadores activos, se apilan encima.
  setWeights(id, w) {
    const m = this.monkeys[id];
    if (!m) throw new RangeError('mono inexistente: ' + id);
    const arr = toWeights(w);
    let uni = true; for (let k = 1; k < N; k++) if (arr[k] !== arr[0]) { uni = false; break; }
    m.baseW = uni ? null : arr;
    this._apply(m);
  }
  resetWeights(id) { this.setWeights(id, new Array(N).fill(1)); }
  setRate(id, r) { if (!(r > 0)) throw new RangeError('ritmo inválido'); const m = this.monkeys[id]; m.baseRate = r; this._apply(m); }

  // ---- F3: modificadores por mono con vencimiento (solo se agregan funciones; D11) ----
  // opts: { type, rateMul = 1, weights = null (N pesos u objeto {letra: peso}), from = ahora, until, duration, tag }
  // Se activan en [from, until) del reloj del motor. Con `tag`, reemplaza al modificador del mismo tag (upsert).
  // El ritmo efectivo es baseRate × Π rateMul; los pesos efectivos, base × Π weights (normalizados).
  addModifier(id, opts = {}) {
    const m = this.monkeys[id];
    if (!m) throw new RangeError('mono inexistente: ' + id);
    const now = opts.now ?? this._last;
    const from = opts.from ?? now, until = opts.until ?? (opts.duration != null ? from + opts.duration : Infinity);
    const rateMul = opts.rateMul ?? 1;
    if (!(rateMul >= 0) || !isFinite(rateMul)) throw new RangeError('rateMul inválido');
    const mod = { monkeyId: id, type: opts.type || 'mod', tag: opts.tag || null, rateMul, weights: opts.weights ? toWeights(opts.weights) : null,
      from, until, center: opts.center ?? null };
    if (mod.tag) m.mods = m.mods.filter(x => x.tag !== mod.tag);
    m.mods.push(mod);
    this._apply(m, now);
    return mod;
  }
  // Quita modificadores de un mono (todos, o los de un tipo/tag).
  removeModifiers(id, { type, tag } = {}) {
    const m = this.monkeys[id];
    m.mods = m.mods.filter(x => (type && x.type !== type) || (tag && x.tag !== tag));
    this._apply(m);
  }
  // Modificadores activos ahora: [{monkeyId, type, rateMul, weights, from, until, ...}].
  modifiers(now = this._last) {
    const out = [];
    for (const m of this.monkeys) for (const x of m.mods) if (x.from <= now && now < x.until) out.push(x);
    return out;
  }
  // Cantidad de modificadores activos por tipo, y cuántos monos tienen alguno.
  modifierCounts(now = this._last) {
    const byType = {}; const monos = new Set();
    for (const x of this.modifiers(now)) { byType[x.type] = (byType[x.type] || 0) + 1; monos.add(x.monkeyId); }
    return { byType, monkeys: monos.size };
  }
  baseRate(id) { return this.monkeys[id].baseRate; }
  // ---- F5 (D22): velocidad global (solo se agrega; D11) ----
  // Multiplica el ritmo base de todos los monos; los modificadores (banana, jefe, eventos) se aplican encima.
  // Como el proceso exponencial no tiene memoria, cambiar de velocidad no adelanta ni atrasa letras ya tecleadas.
  setSpeed(s, now = this._last) {
    if (!(s > 0) || !isFinite(s)) throw new RangeError('velocidad inválida');
    if (s === this.speed) return;
    this.speed = s;
    for (const m of this.monkeys) this._apply(m, now);
  }
  // Ritmo de un mono sin modificadores, con la velocidad actual; y la suma de todos.
  speedRate(id) { return this.monkeys[id].baseRate * this.speed; }
  get totalSpeedRate() { return this.totalBaseRate * this.speed; }
  get totalBaseRate() { let s = 0; for (const m of this.monkeys) s += m.baseRate; return s; }

  // ---- F11 (D37): letras forzadas (solo se agrega; D11) ----
  // Un mono teclea un texto fijo, letra por letra, a `rate` teclas/s de reloj real (no depende de la velocidad),
  // con intervalos de 1/rate ± jitter. Esas letras entran al flujo (se ven en la pantalla) pero quedan marcadas
  // como forzadas: no suman a `observed` ni a stats().letters, y el detector y el "Mejor" las saltean.
  // No cambia el proceso al azar del mono: para que no teclee al azar a la vez, el que llama agrega un modificador ×0.
  // Devuelve los instantes de cada letra (ms del reloj del motor).
  forzar(id, texto, { from = this._last, rate = 3, jitter = 0.15 } = {}) {
    const m = this.monkeys[id];
    if (!m) throw new RangeError('mono inexistente: ' + id);
    if (!(rate > 0) || !isFinite(rate)) throw new RangeError('ritmo inválido');
    const keys = Array.from(texto, c => { const k = KEY_INDEX.get(c); if (k === undefined) throw new RangeError('tecla inexistente: ' + c); return k; });
    const ts = [], dt = 1000 / rate; let t = from;
    for (let i = 0; i < keys.length; i++) { t += dt * (1 - jitter + 2 * jitter * this.rng.randFloat()); ts.push(t); }
    m.forced = { keys, ts, i: 0 };
    return ts.slice();
  }
  // Corta la cola: las letras con instante ≤ t todavía salen (aunque el motor se actualice después); el resto no.
  // Devuelve cuántas letras de la cola quedan (tecleadas o por salir); 0 si ya no tenía cola.
  soltar(id, t = this._last) {
    const m = this.monkeys[id], q = m && m.forced; if (!q) return 0;
    let n = q.i; while (n < q.ts.length && q.ts[n] <= t) n++;
    q.keys.length = n; q.ts.length = n;
    if (q.i >= n) m.forced = null;
    return n;
  }
  // Estado de la cola: { tecleadas, total } o null.
  forzadas(id) { const q = this.monkeys[id].forced; return q ? { tecleadas: q.i, total: q.keys.length } : null; }
  forcedAt(i) { return this.fBuf[i % this.cap] === 1; }

  // Recalcula ritmo y pesos efectivos del mono en el instante t; borra los vencidos; agenda el próximo borde.
  // Al cambiar el ritmo, vuelve a sortear la próxima tecla desde t (el proceso exponencial no tiene memoria).
  _apply(m, t = this._last) {
    let mul = 1, w = m.baseW ? m.baseW.slice() : null, nb = Infinity;
    m.mods = m.mods.filter(x => x.until > t);
    for (const x of m.mods) {
      if (x.from > t) { if (x.from < nb) nb = x.from; continue; }
      if (x.until < nb) nb = x.until;
      mul *= x.rateMul;
      if (x.weights) { if (!w) w = x.weights.slice(); else for (let k = 0; k < N; k++) w[k] *= x.weights[k]; }
    }
    if (w) { let tot = 0; for (const v of w) tot += v; if (!(tot > 0)) w = null; } // pesos incompatibles: se ignoran
    const rate = m.baseRate * this.speed * mul, changed = rate !== m.rate;
    m.rate = rate; m.nextB = nb;
    if (w) {
      let tot = 0; for (const v of w) tot += v;
      let acc = 0; for (let k = 0; k < N; k++) { m.p[k] = w[k] / tot; acc += w[k]; m.cum[k] = acc; }
      m.total = acc; m.uniform = false;
    } else { m.p.fill(1 / N); for (let k = 0; k < N; k++) m.cum[k] = k + 1; m.total = N; m.uniform = true; }
    if (changed) m.nextT = t + this._interval(m);
    this._dirty = true;
  }

  _pick(m) {
    if (m.uniform) return this.rng.randInt(N);
    const u = this.rng.randFloat() * m.total;
    let k = 0;
    while (k < N - 1 && m.cum[k] <= u) k++;
    // evita elegir teclas de peso 0 por redondeo
    while (m.p[k] === 0 && k > 0) k--;
    return k;
  }

  // Avanza el reloj a `now` (ms). Devuelve los eventos [{t, monkeyId, key}] en orden temporal.
  update(now) {
    if (now - this._last > 2000) for (const m of this.monkeys) { if (m.mods.length) this._apply(m, now); m.nextT = now + this._interval(m); } // pestaña dormida
    this._last = now;
    const ev = [];
    for (const m of this.monkeys) {
      if (m.forced) { // F11: letras forzadas que ya tocan (no usan el azar)
        const q = m.forced;
        while (q.i < q.ts.length && q.ts[q.i] <= now) { ev.push({ t: q.ts[q.i], monkeyId: m.id, key: q.keys[q.i], forced: true }); q.i++; }
        if (q.i >= q.ts.length) m.forced = null;
      }
      for (;;) {
        const lim = Math.min(now, m.nextB);
        while (m.nextT <= lim && m.nextT < m.nextB) {
          ev.push({ t: m.nextT, monkeyId: m.id, key: this._pick(m) });
          m.nextT += this._interval(m);
        }
        if (m.nextB > now) break;
        const tb = m.nextB; this._apply(m, tb);      // empieza o vence un modificador en tb
        if (m.nextT < tb) m.nextT = tb + this._interval(m);
      }
    }
    if (ev.length > 1) ev.sort((a, b) => a.t - b.t);
    for (const e of ev) {
      const i = this.count % this.cap;
      this.keyBuf[i] = e.key; this.idBuf[i] = e.monkeyId; this.tBuf[i] = e.t;
      this.count++;
      if (e.forced) { this.fBuf[i] = 1; this.forcedCount++; } // F11: se ve en el flujo, no entra a la estadística
      else { this.fBuf[i] = 0; this.observed[e.key]++; this.observedByMonkey[e.monkeyId * N + e.key]++; }
    }
    return ev;
  }

  // Letra número i (índice absoluto en el flujo mezclado) → {char, monkeyId, t} o null si ya salió del búfer.
  get(i) {
    if (i < 0 || i >= this.count || this.count - i > this.cap) return null;
    const j = i % this.cap;
    return { char: KEYS[this.keyBuf[j]], key: this.keyBuf[j], monkeyId: this.idBuf[j], t: this.tBuf[j] };
  }
  keyAt(i) { return this.keyBuf[i % this.cap]; }
  monkeyAt(i) { return this.idBuf[i % this.cap]; }
  available(i) { return i >= 0 && i < this.count && this.count - i <= this.cap; }

  getProbs(id) { return this.monkeys[id].p; }
  get totalRate() { let s = 0; for (const m of this.monkeys) s += m.rate; return s; }

  // Distribución efectiva del flujo mezclado: promedio de los pesos por mono ponderado por su ritmo.
  effective() {
    if (this._dirty) {
      const e = this._pEff.fill(0); let R = 0;
      for (const m of this.monkeys) { R += m.rate; for (let k = 0; k < N; k++) e[k] += m.rate * m.p[k]; }
      // F4: con ritmo total 0 (corte de luz) no hay flujo; se muestra la distribución que tendrían si tecleasen (promedio simple)
      if (R > 0) for (let k = 0; k < N; k++) e[k] /= R;
      else { for (const m of this.monkeys) for (let k = 0; k < N; k++) e[k] += m.p[k]; for (let k = 0; k < N; k++) e[k] /= this.monkeys.length; }
      this._dirty = false;
    }
    return this._pEff;
  }
  isUniform() { return this.monkeys.every(m => m.uniform); }

  // Letras/s medidas en la última ventana (ms) del reloj de eventos.
  recentRate(now, windowMs = 2000) {
    let c = 0;
    for (let i = this.count - 1; i >= 0 && this.count - i <= this.cap; i--) {
      if (this.tBuf[i % this.cap] < now - windowMs) break;
      if (!this.fBuf[i % this.cap]) c++; // F11: las forzadas no son ritmo al azar
    }
    return c / (windowMs / 1000);
  }

  // Estado real para "La ley".
  stats() {
    return { N, monkeys: this.monkeys.length, letters: this.count - this.forcedCount, totalRate: this.totalRate,
      pEff: this.effective(), uniform: this.isUniform() };
  }
}
