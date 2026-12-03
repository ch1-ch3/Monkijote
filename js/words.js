// Detector incremental de palabras (D10): subcadenas del flujo, sin exigir espacios, con coincidencia máxima.
// Por cada letra nueva revisa los sufijos de la "racha" de letras (hasta el largo máximo de la lista):
// O(largo máximo) por letra. No toca el DOM; lee el búfer del motor (get/keyAt/monkeyAt).
import { KEYS } from './engine.js';

const IS_LETTER = new Uint8Array(KEYS.length);
KEYS.forEach((c, i) => { IS_LETTER[i] = /[A-ZÑ]/.test(c) ? 1 : 0; });

export const MIN_LEN = 4;

export class WordDetector {
  // words: array de palabras; engine: Engine; from: índice absoluto desde donde mirar (por defecto, desde ya).
  constructor(engine, words, { from = engine.count } = {}) {
    this.engine = engine;
    this.sets = [];
    this.maxLen = 0;
    for (const w of words) {
      if (w.length < MIN_LEN) continue;
      (this.sets[w.length] ||= new Set()).add(w);
      if (w.length > this.maxLen) this.maxLen = w.length;
    }
    this.next = from;   // próxima letra por procesar
    this.run = '';      // últimas letras seguidas (sin espacios ni signos), máx. maxLen
    this.idx = [];      // F11: índice absoluto de cada letra de la racha (las forzadas se saltean)
    this.n = 0;         // F11: letras al azar procesadas (posición sin contar las forzadas)
    this.pending = [];  // hallazgos que todavía podrían crecer
  }

  // Procesa las letras nuevas del motor. Devuelve los hallazgos ya definitivos:
  // [{palabra, inicio, autores:[monkeyId...], t}] (inicio = índice absoluto de la primera letra).
  poll() {
    const e = this.engine, out = [];
    if (e.count - this.next > e.cap) { this.next = e.count - e.cap; this.run = ''; this.idx.length = 0; this.pending.length = 0; } // pestaña dormida
    for (; this.next < e.count; this.next++) this._letter(this.next, out);
    return out;
  }

  _letter(i, out) {
    const e = this.engine, k = e.keyAt(i);
    // F11: las letras forzadas (no al azar) son transparentes: el detector ve el flujo de los monos al azar
    if (e.forcedAt && e.forcedAt(i)) return;
    this.n++;
    if (!IS_LETTER[k]) { this._flush(out); this.run = ''; this.idx.length = 0; return; }
    this.run += KEYS[k]; this.idx.push(i);
    if (this.run.length > this.maxLen) { this.run = this.run.slice(1); this.idx.shift(); }
    // sufijo más largo que sea palabra
    for (let len = this.run.length; len >= MIN_LEN; len--) {
      const s = this.sets[len];
      if (!s) continue;
      const w = this.run.slice(this.run.length - len);
      if (s.has(w)) {
        const inicio = this.idx[this.idx.length - len];
        // la nueva coincidencia absorbe a las pendientes que contiene (CASA → CASAS)
        this.pending = this.pending.filter(p => p.inicio < inicio);
        this.pending.push({ palabra: w, inicio, fin: i, n0: this.n - len + 1 });
        break;
      }
    }
    // un hallazgo es definitivo cuando ya ninguna palabra más larga puede contenerlo
    if (this.pending.length) {
      const keep = [];
      for (const p of this.pending) (this.n - p.n0 + 1 > this.maxLen ? out.push(this._build(p)) : keep.push(p));
      this.pending = keep;
    }
  }

  _flush(out) { for (const p of this.pending) out.push(this._build(p)); this.pending.length = 0; }

  _build(p) {
    const e = this.engine, autores = [];
    for (let j = p.inicio; j <= p.fin; j++) if (!(e.forcedAt && e.forcedAt(j))) autores.push(e.monkeyAt(j));
    return { palabra: p.palabra, inicio: p.inicio, fin: p.fin, autores, t: e.get(p.fin)?.t ?? 0 };
  }
}

// "Mejor intento": prefijo más largo de `target` que apareció como tramo seguido del flujo (autómata KMP, O(1) por letra).
export class PrefixTracker {
  constructor(engine, target, { from = engine.count, best = 0, autores = [] } = {}) {
    this.engine = engine; this.target = target; this.next = from;
    this.best = best; this.autores = autores; this.state = 0;
    const L = target.length, f = new Array(L).fill(0);
    for (let i = 1, k = 0; i < L; i++) {
      while (k > 0 && target[i] !== target[k]) k = f[k - 1];
      if (target[i] === target[k]) k++;
      f[i] = k;
    }
    this.fail = f;
  }
  // Devuelve true si mejoró el mejor intento.
  poll() {
    const e = this.engine; let improved = false;
    if (e.count - this.next > e.cap) { this.next = e.count - e.cap; this.state = 0; }
    for (; this.next < e.count; this.next++) {
      if (e.forcedAt && e.forcedAt(this.next)) continue; // F11: las forzadas no cuentan para el "Mejor"
      const c = KEYS[e.keyAt(this.next)];
      let s = this.state;
      while (s > 0 && this.target[s] !== c) s = this.fail[s - 1];
      if (this.target[s] === c) s++;
      if (s === this.target.length) s = this.fail[s - 1];
      this.state = s;
      if (s > this.best) {
        this.best = s; improved = true;
        this.autores = []; for (let j = this.next; this.autores.length < s && j >= 0; j--) if (!(e.forcedAt && e.forcedAt(j))) this.autores.unshift(e.monkeyAt(j));
      }
    }
    return improved;
  }
  get prefix() { return this.target.slice(0, this.best); }
}
