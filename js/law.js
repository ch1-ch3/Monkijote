// Panel "La ley": todo sale del estado real del motor (D2). Nada de valores fijos en el texto.
import { KEYS, KEY_INDEX } from './engine.js';
import { entropy, H_MAX } from './interacciones.js';
import { TIPOS } from './eventos.js';

export const TARGET = 'EN UN LUGAR DE LA MANCHA';
const es = (x, d = 2) => x.toLocaleString('es-AR', { minimumFractionDigits: d, maximumFractionDigits: d });
const int = x => Math.round(x).toLocaleString('es-AR');
// F5: velocidad como la muestra el selector (½x, 1x, 2x, 3x)
export const velTxt = v => (v === 0.5 ? '½' : String(v).replace('.', ',')) + 'x';

// 10^lg en notación científica (lg = log10 del valor). F5: la fuente VGA no tiene × ni superíndices → «3,45x10^-27».
export function sci(lg) {
  if (!isFinite(lg)) return lg > 0 ? '∞' : '0';
  let e = Math.floor(lg), m = Math.pow(10, lg - e);
  if (m >= 9.995) { m = 1; e++; }
  return `${es(m)}x10^${e}`;
}
// Ventanas deslizantes: cada letra cierra un intento (las L anteriores), así que con `letras` letras hay letras − L + 1.
export const intentos = (letras, L) => Math.max(0, letras - L + 1);

// Letras esperadas hasta ver `target` por primera vez en un flujo i.i.d. (correlación de Conway):
// E[T] = Σ 1/P(prefijo_k) sobre los k en que el prefijo de largo k es también sufijo (siempre k = L).
// Sin autosolapamiento da 1/P = N^L; «AA» con N = 2 da 2 + 4 = 6. Devuelve log10 para no desbordar.
// lgp(ch) = log10 de la probabilidad de la tecla ch (por defecto, uniforme con N teclas).
export function esperaLetrasLg(target, N, lgp = () => -Math.log10(N)) {
  const L = target.length, pre = [0];
  for (const ch of target) pre.push(pre[pre.length - 1] + lgp(ch));
  let lg = -Infinity;
  for (let k = 1; k <= L; k++) if (target.slice(0, k) === target.slice(L - k)) {
    const t = -pre[k], hi = Math.max(lg, t);
    lg = hi === -Infinity ? t : hi + Math.log10(Math.pow(10, lg - hi) + Math.pow(10, t - hi));
  }
  return lg;
}
export const esperaLetras = (target, N, lgp) => Math.pow(10, esperaLetrasLg(target, N, lgp));

function duration(lgSec) {
  const s = Math.pow(10, lgSec);
  if (lgSec < 1.7) return `${es(s, 1)} s`;
  if (lgSec < 3.5) return `${es(s / 60, 1)} min`;
  if (lgSec < 4.9) return `${es(s / 3600, 1)} h`;
  if (lgSec < 7.4) return `${es(s / 86400, 1)} días`;
  return `${sci(lgSec - Math.log10(31557600))} años`;
}

export class LawPanel {
  constructor(root, engine, { target = TARGET, getNow = () => performance.now() } = {}) {
    this.root = root; this.engine = engine; this.target = target; this.getNow = getNow;
    // F5: fórmulas en líneas separadas y alineadas (columna de nombre + valor). Abrir y cerrar es cosa de paneles.js.
    const F = (k, v, cls = '') => `<div class="law-row f2 ${cls}"><span class="k">${k}</span><span class="v">${v}</span></div>`;
    root.innerHTML = `
      <div class="law-body">
        <div class="law-sec">El teclado</div>
        ${F('N', '<b data-f="N"></b> teclas · <b data-f="M"></b> monos')}
        ${F('P(tecla)', '1/N = <b data-f="p1"></b>')}
        <canvas class="law-bars" width="297" height="34"></canvas>
        <div class="law-row law-dim" data-f="dist"></div>
        ${F('Entropía', 'H = -Σ p·log2 p = <b data-f="H"></b> bits <span class="law-dim">(máx <span data-f="Hmax"></span>)</span>')}
        <div class="law-sec">El ritmo</div>
        ${F('Velocidad', '<b data-f="vel"></b> <span class="law-dim">(1x = ~1 tecla/s por mono)</span>')}
        ${F('Ritmo', '<b data-f="rate"></b> letras/s <span class="law-dim">(medido <span data-f="rate2"></span>; sin interacciones <span data-f="rateBase"></span>)</span>')}
        ${F('Modificad.', '<b data-f="mods"></b>')}
        <div class="law-row law-dim" data-f="modsDet"></div>
        <div class="law-row" data-f="angry"></div>
        <div class="law-row law-ev" data-f="ev"></div>
        <div class="law-sec">Escribir «<span class="law-text">${target}</span>»</div>
        ${F('L', '<b data-f="L"></b> letras')}
        ${F('P', '<span data-f="pform"></span> = <b data-f="ptext"></b>')}
        ${F('Intentos', 'n = letras - L + 1 = <b data-f="n"></b>')}
        ${F('No escrito', 'X = prod (1 - P) = <b data-f="X"></b>')}
        ${F('Tiempo esp.', '1/(P · ritmo) = <b data-f="eta"></b>')}
        <div class="law-row" data-f="delta"></div>
        <div class="law-row law-dim">Cada letra cierra un intento: las ventanas se pisan, pero con P tan chica (1 - P)^n aproxima muy bien. Cada intento usa la P de su momento. La frase no se repite a sí misma: se esperan justo 1/P = N^L letras.</div>
        <div class="law-sec">El absurdo</div>
        ${F('Letras', '<b data-f="letters"></b> <span class="law-dim">(todas las visitas: <span data-f="allLetters"></span>)</span>')}
        ${F('Mejor', '<b data-f="qbest"></b>')}
        <div class="law-row law-dim" data-f="qaut"></div>
      </div>`;
    this.f = {}; root.querySelectorAll('[data-f]').forEach(el => (this.f[el.dataset.f] = el));
    this.bars = root.querySelector('.law-bars').getContext('2d');
  }

  // Cálculo puro (también sirve para pruebas): devuelve los números que se muestran.
  compute(now) {
    const st = this.engine.stats(), L = this.target.length;
    let lgP = 0;
    for (const ch of this.target) lgP += Math.log10(st.pEff[KEY_INDEX.get(ch)]); // -∞ si algún peso efectivo es 0
    const P = Math.pow(10, lgP), attempts = intentos(st.letters, L);
    // X acumulado: cada intento nuevo entra con la P de ese momento (molestar o la banana no reescriben el pasado)
    const a = this._acc;
    if (!a || attempts < a.n) this._acc = { n: attempts, lnX: attempts * Math.log1p(-P) };
    else if (attempts > a.n) { a.lnX += (attempts - a.n) * Math.log1p(-P); a.n = attempts; }
    const lnX = this._acc.lnX, oneMinusX = -Math.expm1(lnX);
    const rate = st.totalRate;
    // D9, flujo continuo: letras esperadas por la correlación de Conway (= 1/P = N^L si la frase no se solapa)
    const lgEta = isFinite(lgP) ? esperaLetrasLg(this.target, st.N, ch => Math.log10(st.pEff[KEY_INDEX.get(ch)])) - Math.log10(rate) : Infinity;
    // F3: lo mismo sin interacciones (uniforme y ritmos base), para comparar. F5: con la velocidad elegida (no es una interacción)
    const rate0 = this.engine.totalSpeedRate ?? this.engine.totalBaseRate ?? rate, lgP0 = -L * Math.log10(st.N), lgEta0 = esperaLetrasLg(this.target, st.N) - Math.log10(rate0);
    return { st, L, lgP, P, attempts, lnX, X: Math.exp(lnX), lgOneMinusX: Math.log10(oneMinusX), rate,
      measured: this.engine.recentRate(now), lgEta, H: entropy(st.pEff), rate0, lgP0, lgEta0 };
  }

  update(now = this.getNow()) {
    const v = this.compute(now), f = this.f, st = v.st;
    f.N.textContent = st.N; f.M.textContent = st.monkeys;
    f.p1.textContent = `${es(100 / st.N, 3)} %`;
    f.L.textContent = v.L;
    f.pform.innerHTML = st.uniform ? `1/N^L = 1/${st.N}^${v.L}` : 'prod P(letra)';
    f.ptext.innerHTML = isFinite(v.lgP) ? sci(v.lgP) : '0 (hay una letra imposible)';
    f.n.textContent = int(v.attempts);
    f.X.innerHTML = v.attempts === 0 || !isFinite(v.lgOneMinusX) ? '1' + (isFinite(v.lgP) ? '' : ' (imposible con estos pesos)') : v.lgOneMinusX < -6 ? `1 - ${sci(v.lgOneMinusX)}` : es(v.X, 6);
    f.letters.textContent = int(st.letters);
    this._interacciones(v, now);
    f.rate.textContent = es(v.rate, 1); f.rate2.textContent = es(v.measured, 1);
    f.eta.innerHTML = isFinite(v.lgEta) ? duration(v.lgEta) : '∞';
        const x = this.extra ? this.extra() : null; // {letrasTotales, best, prefix, autores} (lo pone main.js)
    f.allLetters.textContent = int(x ? x.letrasTotales : st.letters);
    if (x) {
      f.qbest.innerHTML = x.best ? `«<span class="law-text">${x.prefix.replace(/ /g, '_')}</span>» ${x.best}/${v.L} letras` : '-';
      f.qaut.textContent = x.best ? 'Autores: ' + x.autores.map(m => '#' + (m + 1)).join(' ') : '';
    }
    this._dist(st);
    f.vel.textContent = velTxt(this.engine.speed || 1);
  }

  _interacciones(v, now) {
    const f = this.f, eng = this.engine;
    f.H.textContent = es(v.H, 4); f.Hmax.textContent = es(H_MAX, 4);
    const mods = eng.modifiers ? eng.modifiers(now) : [], by = {};
    for (const x of mods) by[x.type] = (by[x.type] || 0) + 1;
    const NAMES = { comer: 'comiendo', banana: 'banana x2', molestar: 'molestado x1,5', jefe: 'jefe cerca x1,5', ...TIPOS };
    f.mods.textContent = mods.length ? `${mods.length} en ${new Set(mods.map(x => x.monkeyId)).size} monos` : 'ninguno (probá la barra de abajo)';
    f.modsDet.textContent = Object.keys(by).length ? Object.entries(by).map(([k, n]) => `${NAMES[k] || k}: ${n}`).join(' · ') : '';
    // F4: eventos en curso (los pone main.js) y cómo tocan la matemática
    const evs = this.eventos ? this.eventos(now) : [];
    f.ev.textContent = evs.length ? 'Evento: ' + evs.join(' · ') : '';
    f.rateBase.textContent = es(v.rate0, 1);
    // el último mono molestado: su propia distribución (el efecto fuerte está en él)
    const ang = mods.filter(x => x.type === 'molestar').sort((a, b) => b.from - a.from)[0];
    if (ang) {
      const p = eng.getProbs(ang.monkeyId), Hm = entropy(p), c = ang.center === ' ' ? '_' : ang.center;
      f.angry.innerHTML = `Mono #${ang.monkeyId + 1} aporrea cerca de «${c}»: H = <b>${es(Hm, 2)}</b> bits · p(«${c}») = <b>${es(p[KEY_INDEX.get(ang.center)] * 100, 1)} %</b>`;
    } else f.angry.textContent = '';
    // comparación con el mundo sin interacciones
    const fp = v.lgP - v.lgP0, ft = v.lgEta - v.lgEta0;
    if (Math.abs(fp) < 1e-9 && Math.abs(ft) < 1e-9) { f.delta.textContent = ''; f.delta.className = 'law-row'; }
    else {
      const x = d => Math.abs(d) < 3 ? es(Math.pow(10, d), 3) : sci(d);
      f.delta.innerHTML = `Frente a sin interacciones: P x${x(fp)} · tiempo x${x(ft)} → ${ft > 0 ? 'el Quijote se aleja' : 'el Quijote se acerca'}`;
      f.delta.className = 'law-row ' + (ft > 0 ? 'law-worse' : 'law-better');
    }
  }

  _dist(st) {
    const c = this.bars, w = 297, h = 34, bw = 9, e = st.pEff;
    let max = 0, imax = 0, imin = 0;
    for (let k = 0; k < st.N; k++) { if (e[k] > max) { max = e[k]; imax = k; } if (e[k] < e[imin]) imin = k; }
    const top = Math.max(max, 2 / st.N);
    c.clearRect(0, 0, w, h);
    for (let k = 0; k < st.N; k++) { const bh = Math.round((e[k] / top) * (h - 2)); c.fillStyle = st.uniform ? '#6fb3ff' : '#ffb347'; c.fillRect(k * bw, h - bh, bw - 1, bh); }
    c.fillStyle = '#ffffff'; const y = h - Math.round((1 / st.N / top) * (h - 2)); for (let x = 0; x < w; x += 4) c.fillRect(x, y, 2, 1);
    this.f.dist.textContent = st.uniform
      ? 'Todas las teclas valen lo mismo (línea blanca = 1/N).'
      : `Distribución efectiva (no uniforme): máx «${KEYS[imax] === ' ' ? '_' : KEYS[imax]}» ${es(e[imax] * 100, 2)} % frente a 1/N = ${es(100 / st.N, 2)} % · mín «${KEYS[imin] === ' ' ? '_' : KEYS[imin]}» ${es(e[imin] * 100, 2)} %`;
  }
}
