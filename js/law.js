// Panel "La ley": todo sale del estado real del motor (D2). Nada de valores fijos en el texto.
import { KEYS, KEY_INDEX } from './engine.js';
import { entropy, H_MAX } from './interacciones.js';
import { TIPOS } from './eventos.js';
import * as G from './incremental/granja.js';
import * as M from './incremental/modelo.js';
import { fmtEsperaLg, fmtNum, fmtDur, coma } from './incremental/formato.js';
import { botonAyuda, mostrarAyuda } from './incremental/ayudas.js';
import { TIT, cuadro as tCuadro, hayCuadro, dibujar as tDibujar } from './titere_arte.js';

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

// ---------------- La pizarra de 4 partes (pedido del usuario, 2026-12-09) ----------------
// Todos los tiempos van en log10 de segundos (lgSeg) para no desbordar: 10^36 intentos no entran en un double con
// precisión de años, pero su logaritmo sí.
const LG_ANIO = Math.log10(365.25 * 86400);
export const LIBRO_LG = Math.log10(86400);        // el libro del camino: la frase en 1 día
export const fmtSeg = lgSeg => fmtEsperaLg(-lgSeg); // el mismo texto que la tienda (formato.js)
// «N veces» con las cifras justas: 2,5 · 250.000 · 10^27,3.
const veces = lg => lg < 1 ? coma(Math.pow(10, lg).toFixed(1)) : lg < 6 ? Math.round(Math.pow(10, lg)).toLocaleString('es-AR') : `10^${coma(lg.toFixed(1))}`;
const lg10 = Math.log10;
// Una comparación cotidiana que cambia según el tamaño. Exacta: N = tiempo ÷ la cosa con que se compara.
export function comparacion(lgSeg, anio = new Date().getFullYear()) {
  if (!isFinite(lgSeg)) return 'no sale nunca: alguna letra de la frase no se puede teclear';
  const lgA = lgSeg - LG_ANIO, quijote = anio - 1605;
  const C = [
    [lg10(1.38e10), 'la edad del universo (13.800 millones de años)'],
    [lg10(6.6e7), 'lo que pasó desde los dinosaurios (66 millones de años)'],
    [lg10(quijote), `los ${quijote} años del Quijote`],
    [lg10(68), 'la vida de Cervantes (68 años)'],
    [lg10(4), 'mundiales de fútbol (uno cada 4 años)'],
  ];
  for (const [lgC, txt] of C) if (lgA >= lgC) return `${veces(lgA - lgC)} veces ${txt}`;
  const lgD = lgSeg - lg10(86400);
  if (lgD >= lg10(29.53)) return `${veces(lgD - lg10(29.53))} lunas llenas (una cada 29,5 días)`;
  if (lgSeg >= lg10(5400)) return `${veces(lgSeg - lg10(5400))} partidos de fútbol (90 min)`;
  if (lgSeg >= lg10(180)) return `${veces(lgSeg - lg10(180))} canciones de 3 minutos`;
  return 'menos que una canción de 3 minutos';
}
// Modo granja: los mismos números que la tienda y el antes → después de compra.js (G.lgTasa con la granja entera).
// lgSeg = −log10 λ (tiempo esperado = 1/λ). Intentos por segundo: letras de todos los sectores + palabras gritadas.
// P por intento = λ ÷ intentos por segundo: el promedio exacto de la puntería de todos los monos.
export function leyGranja(p) {
  const lgL = G.lgTasa(p, G.L);
  let R = 0, Rw = 0; for (const h of G.hojas(p)) { R += h.R; Rw += h.Rw; }
  const r = R + Rw;
  return { lgSeg: -lgL, lgL, R, Rw, intentosSeg: r, lgP: r > 0 ? lgL - lg10(r) : -Infinity };
}
let inicioG = null; // la espera al empezar una partida (para el camino): con la CONF de ahora
export const inicioGranjaLg = () => (inicioG ??= -G.lgTasa(G.nuevaPartida(), G.L));
// Dónde va el mono del camino: 0 al empezar, 1 en el libro (escala log: cada potencia de 10 es el mismo paso).
export const avance = (lgSeg, lgIni) => !isFinite(lgSeg) ? 0 : Math.max(0, Math.min(1, (lgIni - lgSeg) / Math.max(1e-9, lgIni - LIBRO_LG)));

export class LawPanel {
  constructor(root, engine, { target = TARGET, getNow = () => performance.now() } = {}) {
    this.root = root; this.engine = engine; this.target = target; this.getNow = getNow;
    // F5: fórmulas en líneas separadas y alineadas (columna de nombre + valor). Abrir y cerrar es cosa de paneles.js.
    const F = (k, v, cls = '') => `<div class="law-row f2 ${cls}"><span class="k">${k}</span><span class="v">${v}</span></div>`;
    const A = (id, que) => botonAyuda(id, que);
    // Arriba, las 4 partes; todo lo demás, sin perder nada, en «Ver la cuenta completa».
    root.innerHTML = `
      <div class="law-top">
        <div class="ley-titular"><span class="ley-frase">${target}</span><span class="ley-sale" data-f="sale"></span>${A('espera', 'se espera en')}</div>
        <div class="ley-compara" data-f="compara"></div>
        <div class="law-sec">El mejor intento${A('mejor', 'el mejor intento')}</div>
        <div class="ley-mejor" data-f="mejorFrase"></div>
        <div class="law-dim" data-f="mejorQuien"></div>
        <div class="law-sec">La cuenta</div>
        <div class="ley-cuenta">acertar las ${target.length} letras${A('acertar', 'acertar las letras')}: <b data-f="unoEn"></b> · tus monos prueban <b data-f="prueban"></b> por segundo${A('prueban', 'prueban por segundo')} → <b data-f="cuentaT"></b></div>
        <div class="law-sec">El camino del mono${A('camino', 'el camino del mono')}</div>
        <canvas class="ley-camino" width="200" height="32"></canvas>
        <div class="ley-escala"><span data-f="desde"></span><span>1 día</span></div>
        <div class="ley-falta">faltan <b data-f="faltan"></b></div>
        <div class="ley-tec"><div class="ley-teclado">${KEYS.map((ch, i) => `${i && i % 11 === 0 ? '<br>' : ''}<span class="tecla${new Set(target).has(ch) ? ' frase' : ''}">${ch === ' ' ? '_' : ch}</span>`).join('')}</div><div class="law-dim">borde amarillo: la tecla es de la frase («_» es el espacio) · relleno azul: tus monos la tocan más seguido que al azar${A('teclado', 'el teclado iluminado')}</div></div>
      </div>
      <details class="law-full"><summary>Ver la cuenta completa</summary>
      <div class="law-body">
        <div data-f="granjaSec"></div>
        <div class="law-row law-dim" data-f="salaNota"></div>
        <div class="law-sec">El teclado</div>
        ${F('N', '<b data-f="N"></b> teclas · <b data-f="M"></b> monos')}
        ${F('P(tecla)', '1/N = <b data-f="p1"></b>')}
        <canvas class="law-bars" width="297" height="34"></canvas>
        <div class="law-row law-dim" data-f="dist"></div>
        ${F('Entropía' + A('entropia', 'la entropía'), 'H = -Σ p·log2 p = <b data-f="H"></b> bits <span class="law-dim">(máx <span data-f="Hmax"></span>)</span>')}
        <div class="law-sec">El ritmo</div>
        ${F('Velocidad', '<b data-f="vel"></b> <span class="law-dim">(1x = ~1 tecla/s por mono)</span>')}
        ${F('Ritmo' + A('ritmo', 'el ritmo'), '<b data-f="rate"></b> letras/s <span class="law-dim">(medido <span data-f="rate2"></span>; sin interacciones <span data-f="rateBase"></span>)</span>')}
        ${F('Modificad.' + A('modificadores', 'los modificadores'), '<b data-f="mods"></b>')}
        <div class="law-row law-dim" data-f="modsDet"></div>
        <div class="law-row" data-f="angry"></div>
        <div class="law-row law-ev" data-f="ev"></div>
        <div class="law-sec">Escribir «<span class="law-text">${target}</span>»</div>
        ${F('L', '<b data-f="L"></b> letras')}
        ${F('P' + A('probFrase', 'la P de la frase'), '<span data-f="pform"></span> = <b data-f="ptext"></b>')}
        ${F('Intentos' + A('intentos', 'los intentos'), 'n = letras - L + 1 = <b data-f="n"></b>')}
        ${F('No escrito' + A('noEscrito', 'no escrito'), 'X = prod (1 - P) = <b data-f="X"></b>')}
        ${F('Tiempo esp.' + A('espera', 'el tiempo esperado'), '1/(P · ritmo) = <b data-f="eta"></b>')}
        <div class="law-row" data-f="delta"></div>
        <div class="law-row law-dim">Cada letra cierra un intento: las ventanas se pisan, pero con P tan chica (1 - P)^n aproxima muy bien. Cada intento usa la P de su momento. La frase no se repite a sí misma: se esperan justo 1/P = N^L letras.</div>
        <div class="law-sec">El absurdo</div>
        ${F('Letras', '<b data-f="letters"></b> <span class="law-dim">(todas las visitas: <span data-f="allLetters"></span>)</span>')}
        ${F('Mejor' + A('mejor', 'el mejor intento'), '<b data-f="qbest"></b>')}
        <div class="law-row law-dim" data-f="qaut"></div>
      </div></details>`;
    this.f = {}; root.querySelectorAll('[data-f]').forEach(el => (this.f[el.dataset.f] = el));
    this.bars = root.querySelector('.law-bars').getContext('2d');
    this.cam = root.querySelector('.ley-camino').getContext('2d');
    this.teclas = [...root.querySelectorAll('.ley-teclado .tecla')];
    this.mono = { pos: null, desde: 0, hacia: 0, t0: 0, t1: 0 }; // el mono del camino (fracción 0 → 1)
    // Los «?» de la pizarra: el panfleto de ayudas.js (con la partida, si hay granja, para el recuadro «Ahora»).
    // Escucha acá y corta la propagación: así no lo abre también el oyente de la tienda.
    root.addEventListener('click', e => {
      const b = e.target.closest('.ayuda[data-ayuda]'); if (!b) return;
      e.preventDefault(); e.stopPropagation(); mostrarAyuda(b.dataset.ayuda, this.granja?.() || undefined);
    });
  }

  // Los números de las 4 partes. Modo granja (this.granja() da la partida): el modelo de la granja, el mismo de la
  // tienda. Sin partida: la sala de siempre (el motor). lgSeg: log10 de los segundos esperados; unoEnLg: log10 de los
  // intentos que hacen falta (lgSeg + log10 de intentos por segundo: la cuenta de una línea cierra por construcción).
  resumen(now = this.getNow()) {
    const p = this.granja ? this.granja() : null, L = this.target.length;
    if (p) {
      const g = leyGranja(p), q = M.qMacacos(p.sec.plata?.monos.macaco || 0);
      return { modo: 'granja', p, ...g, unoEnLg: g.lgSeg + lg10(g.intentosSeg), best: p.mejor, escrita: p.mejor >= L,
        tEscrita: p.linea, tMejor: p.mejor > 0 ? p.hitos[p.mejor] : null, lgIni: inicioGranjaLg(),
        teclas: KEYS.map(ch => M.pTecla(ch, q, null)) };
    }
    const v = this.compute(now), x = this.extra ? this.extra() : null, best = x ? x.best : 0;
    return { modo: 'sala', v, lgSeg: v.lgEta, intentosSeg: v.rate, unoEnLg: v.lgEta + lg10(v.rate), best, escrita: best >= L,
      autores: x ? x.autores : [], lgIni: esperaLetrasLg(this.target, v.st.N) - lg10(this.engine.totalBaseRate ?? v.rate0),
      teclas: v.st.pEff };
  }

  _top(now) {
    const r = this._r = this.resumen(now), f = this.f, L = this.target.length, t = fmtSeg(r.lgSeg);
    const set = (el, html) => { if (el._h !== html) { el.innerHTML = html; el._h = html; } }; // no pisar un «?» que se está tocando
    if (r.escrita) {
      set(f.sale, r.modo === 'granja' && r.tEscrita != null ? `¡ya salió! (a los ${fmtDur(r.tEscrita)} de partida)` : '¡ya salió!');
      set(f.compara, `y volvería a salir en ${t}`);
    } else {
      set(f.sale, isFinite(r.lgSeg) ? `sale en ${t}` : 'no sale nunca');
      set(f.compara, isFinite(r.lgSeg) ? `o sea, ${comparacion(r.lgSeg)}` : !(r.intentosSeg > 0) ? 'todavía no hay monos tecleando: comprá el primero' : comparacion(r.lgSeg));
    }
    // el mejor intento: acertadas en amarillo, el resto en gris (los espacios que faltan, como «·»)
    const fr = [...this.target].map((ch, i) => i < r.best ? `<span class="si">${ch}</span>` : `<span class="no">${ch === ' ' ? '·' : ch}</span>`).join('');
    set(f.mejorFrase, fr);
    let quien;
    if (!r.best) quien = 'todavía ninguna letra';
    else if (r.modo === 'granja') quien = r.tMejor != null ? `lo escribió tu granja a los ${fmtDur(r.tMejor)} de partida` : 'lo escribió tu granja';
    else {
      const a = [...new Set(r.autores)].map(m => '#' + (m + 1));
      quien = a.length === 1 ? `lo escribió el ${a[0]}` : a.length === 2 ? `lo escribieron el ${a[0]} y el ${a[1]}` : a.length ? `lo escribieron ${a.length} monos: ${a.slice(0, 3).join(', ')}${a.length > 3 ? '…' : ''}` : '';
    }
    set(f.mejorQuien, `${r.best} de ${L} letras${quien ? ' · ' + quien : ''}`);
    set(f.unoEn, isFinite(r.unoEnLg) ? `1 en 10^${coma(r.unoEnLg.toFixed(1))}` : 'imposible');
    set(f.prueban, fmtNum(r.intentosSeg));
    set(f.cuentaT, isFinite(r.lgSeg) ? t : 'nunca');
    set(f.desde, fmtSeg(r.lgIni));
    set(f.faltan, r.escrita ? 'nada: ¡ya salió!' : isFinite(r.lgSeg) ? t : 'para siempre');
    this._granjaSec(r);
    this._teclado(r.teclas);
  }

  // Modo granja, dentro de «Ver la cuenta completa»: lo de la tienda (λ, Índice Cervantes…) y la nota de que lo de
  // abajo es la pantalla de la sala (los 100 que se ven), no la granja entera.
  _granjaSec(r) {
    const f = this.f;
    if (r.modo !== 'granja') { if (f.granjaSec._h !== '') { f.granjaSec.innerHTML = ''; f.granjaSec._h = ''; } f.salaNota.textContent = ''; return; }
    const p = r.p, F = (k, v) => `<div class="law-row f2"><span class="k">${k}</span><span class="v">${v}</span></div>`, A = botonAyuda;
    const k = Math.min(p.mejor + 1, G.L), lgK = G.lgTasa(p, k), ic = G.indiceCervantes(p), lg = x => `${coma(Math.pow(10, x - Math.floor(x)).toFixed(2))}x10^${Math.floor(x)}`;
    const html = `<div class="law-sec">La granja entera</div>` +
      (p.mejor < G.L ? F('Próximo' + A('espera', 'se espera en'), `«${M.LINEA.slice(0, k)}» en <b>${fmtEsperaLg(lgK)}</b>`) + F('  tasa λ' + A('lambda', 'la tasa λ'), `${isFinite(lgK) ? lg(lgK) : '0'} por segundo`) : '') +
      F('La línea' + A('espera', 'se espera en'), `en <b>${fmtEsperaLg(r.lgL)}</b>`) +
      F('  tasa λ' + A('lambda', 'la tasa λ'), `${isFinite(r.lgL) ? lg(r.lgL) : '0'} por segundo`) +
      F('Letras/s' + A('letras', 'letras por segundo'), `<b>${fmtNum(r.R)}</b>`) +
      (r.Rw > 0 ? F('Palabras/s' + A('palabrasSeg', 'palabras gritadas'), `<b>${fmtNum(r.Rw)}</b>`) : '') +
      F('P promedio' + A('acertar', 'acertar las letras'), `λ / intentos por s = <b>${isFinite(r.lgP) ? lg(r.lgP) : '0'}</b>`) +
      F('Cervantes' + A('cervantes', 'el Índice Cervantes'), `<b>${isFinite(ic) ? coma(ic.toFixed(2)) : '—'}</b>`) +
      `<div class="law-row law-dim">El tiempo esperado es 1/λ: el mismo cálculo que la tienda. Ninguna letra está fija.</div>`;
    if (f.granjaSec._h !== html) { f.granjaSec.innerHTML = html; f.granjaSec._h = html; }
    f.salaNota.textContent = 'Lo que sigue es la pantalla de la sala: los monos que ves teclear, una muestra de tu granja. El tiempo de arriba es el de la granja entera.';
  }

  // El teclado en tiza: 33 teclas en 3 filas de 11. Las de la frase llevan borde amarillo (fijo); el relleno azul arranca apagado y sube
  // según cuánto más seguido que al azar (1/N) las toca la granja: 0 = igual que al azar, 1 = lo más que se puede llegar
  // (todo el tecleo repartido entre las teclas de la frase, N / letras distintas de la frase veces el azar).
  _teclado(p) {
    const N = p.length, ref = N / new Set(this.target).size;
    this.teclas.forEach((el, i) => {
      const a = Math.max(0, Math.min(1, (p[i] * N - 1) / (ref - 1))).toFixed(2);
      if (el._a !== a) { el.style.setProperty('--a', a); el._a = a; }
    });
  }

  // El camino del mono: se llama en cada cuadro con la pizarra abierta. Cuando la espera baja, el mono camina hacia el
  // libro (al menos 0,7 s de pasos, aunque el tramo sea corto: así cada compra se ve). Escala log, de la espera al empezar
  // la partida (izquierda) al libro (1 día).
  cuadro(now = this.getNow()) {
    const r = this._r; if (!r) return;
    const m = this.mono, meta = r.escrita ? 1 : avance(r.lgSeg, r.lgIni);
    const X0 = 8, X1 = 176, Y = 27, px = x => X0 + x * (X1 - X0);
    if (m.pos == null) { m.pos = m.desde = m.hacia = meta; }
    if (Math.abs(px(meta) - px(m.hacia)) > 0.4) { // la meta se movió: sale a caminar desde donde está
      m.desde = m.pos; m.hacia = meta; m.t0 = now; m.t1 = now + Math.max(700, Math.abs(px(meta) - px(m.pos)) / 14 * 1000);
    }
    const anda = now < m.t1;
    m.pos = anda ? m.desde + (m.hacia - m.desde) * (now - m.t0) / (m.t1 - m.t0) : m.hacia;
    // El lienzo va en píxeles reales del dispositivo (nítido): la tiza se dibuja en «píxeles de pizarra» de S px
    // (200 × 32 de pizarra), y el mono con su resolución entera, como en la sala.
    const cv = this.cam.canvas, wcss = cv.clientWidth; if (!wcss) return;
    const W = Math.round(wcss * (globalThis.devicePixelRatio || 1)), S = W / 200, H = Math.round(32 * S);
    if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
    const c = this.cam; c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, W, H);
    const R = (x, y, w, h) => { const x0 = Math.round(x * S), y0 = Math.round(y * S); c.fillRect(x0, y0, Math.max(1, Math.round((x + w) * S) - x0), Math.max(1, Math.round((y + h) * S) - y0)); };
    const tiza = '#eef2e8', tenue = 'rgba(238,242,232,.45)', xm = px(m.pos);
    c.fillStyle = tiza; R(X0, Y, xm - X0, 1);                                   // lo recorrido, en tiza llena
    c.fillStyle = tenue; for (let x = Math.ceil(xm); x < X1; x += 3) R(x, Y, 2, 1); // lo que falta, punteado
    const nd = r.lgIni - LIBRO_LG;                                              // una marquita por cada potencia de 10
    for (let k = 0; k <= nd; k++) { const x = Math.round(px(k / nd)); c.fillStyle = x <= xm ? tiza : tenue; R(x, Y + 1, 1, k % 5 === 0 ? 3 : 2); }
    // el libro (el Quijote): tapa roja, lomo dorado, hojas
    const bx = 180, by = 18;
    if (r.escrita) { c.fillStyle = 'rgba(246,226,122,.35)'; R(bx - 3, by - 3, 19, 16); }
    c.fillStyle = '#6e1612'; R(bx, by, 13, 10); c.fillStyle = '#b03a2e'; R(bx + 1, by, 12, 9);
    c.fillStyle = '#f6e27a'; R(bx + 1, by, 1, 9); R(bx + 5, by + 3, 5, 1);
    c.fillStyle = '#fbf6e6'; R(bx + 1, by + 9, 12, 1);
    // el mono: el títere de la sala, siempre caminando de costado (en el lugar si no hay pasos que dar; cuando una
    // compra baja la espera, además avanza). El ancla de los cuadros de caminar está en los pies.
    const f = TIT.listo ? tCuadro('chimpance/caminar/der', now * (anda ? 1 : 0.8)) : null;
    if (f != null && hayCuadro(f)) {
      const h = TIT.meta.cuadros[f][4];
      tDibujar(c, f, Math.round(xm * S), Math.round(Y * S), 24 * S / h, false, false);
      c.setTransform(1, 0, 0, 1, 0, 0);
    } else { c.fillStyle = '#8a5a32'; R(xm - 3, Y - 12, 6, 12); c.fillStyle = '#e8c9a0'; R(xm - 2, Y - 10, 4, 3); }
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
    this._top(now);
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
