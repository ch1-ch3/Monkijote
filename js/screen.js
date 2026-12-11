// Pantalla grande: flujo mezclado como texto que corre. Lee el búfer del motor.
// F3 (D12): varias líneas; muestra TODAS las letras, en orden y sin retraso.
// F5 (D18, D21): fuente VGA 8×16 dibujada en píxeles reales del dispositivo (capa de texto, ver scene.js), a escala
// entera f. Efecto máquina de escribir: cada letra aparece en el cuadro en que el motor la emite (su instante real),
// la recién tecleada brilla un instante (golpe) y un cursor de bloque parpadea en la celda siguiente, como en el CMD.
// No hay animación que adelante ni atrase letras: lo que se ve es exactamente engine.count.
// Debajo, la franja de "hallazgos": cada palabra queda unos segundos con sus autores.
import { drawText, drawMini, GW, GH, MW, MH } from './font.js';
import { KEYS, KEY_INDEX } from './engine.js';
import { PAL } from './paleta.js';
const SPACE = KEY_INDEX.get(' ');
const QUIJOTE_COLOR = '#d59bff'; // F11: el mismo violeta que TINTA_QUIJOTE (eventos.js)
const CORTE_COLOR = '#ff6b5e';   // F11: cuando lo cortan
// Monitor de fósforo verde (la pantalla es un objeto de la sala) y cartel LED ámbar para los hallazgos.
export const FOSF = { texto: '#7cf29a', viejo: '#3f8f5a', golpe: '#eaffee', titulo: '#5fd682', tituloTexto: '#08150d', tenue: '#4f9c68' };
export const AMBAR = { texto: '#ffb347', tenue: '#a8702c', etiqueta: '#ffb347', etiquetaTexto: '#1a0f04', borde: '#5a3a14' };

// Zonas en píxeles lógicos de la escena (640×360). La grilla de letras depende de la escala real (setScale).
export const SCR = { x: 107, y: 9, w: 426, h: 83, cols: 0, rows: 0 }; // monitor colgado con pared alrededor (scene.js: MONITOR)
export const STRIP = { x: 106, y: 94, w: 428, h: 10 };
export const GOLPE_MS = 60;     // la letra recién tecleada se ve más brillante ~1–4 cuadros
export const CURSOR_MS = 530;   // parpadeo del cursor (el del CMD)

// Grilla para D píxeles de dispositivo por píxel lógico y glifos a escala f.
export function grid(D, f) {
  const x0 = Math.round(SCR.x * D), y0 = Math.round(SCR.y * D), w = Math.round(SCR.w * D), bottom = Math.round((SCR.y + SCR.h) * D);
  const ty = y0 + 2 * f;                                     // sin título: las letras (fuente chica, font.js) desde arriba
  const cols = Math.max(1, Math.floor((w - 4 * f) / (MW * f))), rows = Math.max(1, Math.floor((bottom - ty) / (MH * f)));
  return { D, f, x0, y0, w, h: bottom - y0, ty: ty - y0, tx: 2 * f, cols, rows };
}
// F13: número chico para cada color (las firmas de celda son enteros)
const COLORES = new Map();
// Cobro por palabra (2026-12-11, pedido del usuario): las palabras que cobran los monos de la granja, por largo, con
// letra y fondo propios. kind 3 = 2 letras (amarillo), 4 = 3 (naranja), 5 = 4 (rojo), 6 = 5 (azul), 7 = 6 o más
// (violeta). La marca más larga gana (una de 2 adentro de una de 4 se ve roja).
export const COBRADA = { 3: ['#ffe14d', '#4a4215'], 4: ['#ff9b3d', '#4f2c10'], 5: ['#ff5a4a', '#55181a'], 6: ['#5aa8ff', '#16304f'], 7: ['#c27dff', '#3a1f55'] };
export const kindCobrada = largo => 1 + Math.min(largo, 6);
function colorId(c) { let i = COLORES.get(c); if (i === undefined) { i = COLORES.size; COLORES.set(c, i); } return i; }
// Valores de referencia (escala ×2, 1280×720) para las pruebas sin navegador.
{ const g = grid(2, 1); SCR.cols = g.cols; SCR.rows = g.rows; }

export class Screen {
  constructor(engine) {
    this.engine = engine;
    this.shown = ''; this.marks = []; this.markVer = 0; this.frozen = false; this.frozenCount = 0; this.first = 0;
    this.visible = []; // F3: cuánto estuvo a la vista cada destacado (ms), del resaltado a salir por arriba
    this.status = '';  // texto de estado (velocidad y letras/s); lo pone main.js y se ve en la franja de hallazgos
    this.quijote = null; // F11: { autor, k, L, texto, fase } mientras un mono escribe el Quijote (lo pone scene.js)
    this.cv = null; this.setScale(2, 1);
  }
  setScale(D, f) { this.g = grid(D, f); this._lienzos(); }
  // Vista grande (vista.js): grilla propia para un lienzo de hasta w×h px con letras a escala f (más grandes que en el
  // monitor; por eso otro ancho de fila y más filas). El dibujo es el mismo update() de siempre.
  setVista(w, h, f) {
    const tx = 2 * f, ty = 2 * f, cols = Math.max(1, Math.floor((w - 2 * tx) / (MW * f))), rows = Math.max(1, Math.floor((h - ty - 2 * f) / (MH * f)));
    this.g = { D: 1, f, x0: 0, y0: 0, w: 2 * tx + cols * MW * f, h: ty + rows * MH * f + 2 * f, ty, tx, cols, rows };
    this._lienzos();
  }
  _lienzos() {
    if (typeof document === 'undefined') return;
    if (!this.cv) { this.cv = document.createElement('canvas'); this.c = this.cv.getContext('2d'); }
    this.cv.width = this.g.w; this.cv.height = this.g.h; this.c.imageSmoothingEnabled = false; this.shown = '';
    // F13: búfer de letras (circular por filas) y firma de lo dibujado en cada celda; con la escala nueva, todo de cero
    if (!this.bv) { this.bv = document.createElement('canvas'); this.bc = this.bv.getContext('2d'); }
    this.bv.width = this.g.w; this.bv.height = this.g.h; this.bc.imageSmoothingEnabled = false; this.firmas = null;
  }
  get cols() { return this.g.cols; }
  get rows() { return this.g.rows; }
  // Resalta las letras [inicio, fin] del flujo: kind 1 = palabra destacada, 2 = palabra rara (≥5 letras), 3–7 = cobradas.
  mark(inicio, fin, kind = 1, now = performance.now()) {
    this.marks.push({ a: inicio, b: fin, kind, t0: now, gone: false });
    if (this.marks.length > 64) this.marks.shift();
    this.markVer++;
  }
  freeze(on) { if (on && !this.frozen) this.frozenCount = this.engine.count; this.frozen = on; }
  get count() { return this.frozen ? this.frozenCount : this.engine.count; }

  // La fila del cursor (celda n, la próxima letra) siempre queda a la vista, como en una consola.
  _layout() {
    const n = this.count, cur = Math.floor(n / this.g.cols);
    this.first = Math.max(0, cur - this.g.rows + 1);
    return n;
  }
  // Índice absoluto de la letra en la celda (fila, col), o -1.
  indexAt(r, c) {
    const i = (this.first + r) * this.g.cols + c;
    return i >= 0 && i < this.count && this.engine.available(i) ? i : -1;
  }
  // Celda bajo un punto en píxeles lógicos de la escena.
  cellAtPixel(px, py) { const g = this.g; return this.cellAtCanvas(px * g.D - g.x0, py * g.D - g.y0); }
  // Celda bajo un punto en píxeles del canvas de la pantalla (x, y desde su esquina), o null.
  cellAtCanvas(x, y) {
    const g = this.g, dx = x - g.tx, dy = y - g.ty;
    const c = Math.floor(dx / (MW * g.f)), r = Math.floor(dy / (MH * g.f));
    if (dx < 0 || dy < 0 || c >= g.cols || r >= g.rows) return null;
    return { r, c, index: this.indexAt(r, c) };
  }

  // Redibuja el canvas interno solo si cambió algo. Devuelve el canvas (en píxeles de dispositivo).
  // F4: tint (Map monoId → color) resalta las letras de los monos en un evento (ZZZ del dormido, SSS de Paignton).
  // F13: las letras viven en un búfer aparte (this.bv) donde cada fila absoluta R ocupa el renglón R % rows (búfer
  // circular): al subir una fila no se mueve nada. De cada celda se guarda una firma (letra, marca, color) y solo se
  // redibujan las que cambiaron (letra nueva, golpe → texto → viejo, marcas, tinte). Cada celda pinta solo su rectángulo,
  // así que el resultado es el mismo, píxel por píxel, que limpiar y redibujar todo. Después se compone: el búfer en
  // orden (dos copias) y encima el cursor, el hover y el Quijote, como antes.
  update(hover, now = performance.now(), tint = null, tintVer = 0) {
    const src = this.espejo; // vista grande: marcas, pausa por hover y Quijote son los del monitor
    if (src) { this.marks = src.marks; this.markVer = src.markVer; this.frozen = src.frozen; this.frozenCount = src.frozenCount; this.quijote = src.quijote; }
    const g = this.g, f = g.f, cw = MW * f, ch = MH * f, eng = this.engine;
    const n = this._layout(), base = this.first * g.cols;
    if (!src) for (const m of this.marks) if (!m.gone && m.a < base) { m.gone = true; this.visible.push(now - m.t0); if (this.visible.length > 500) this.visible.shift(); }
    // golpe: cuántas de las últimas letras siguen "recién tecleadas" (cambia el dibujo cuando se apagan)
    let golpe = 0;
    if (!this.frozen) for (let i = n - 1; i >= 0 && n - i <= 64 && eng.available(i) && now - eng.tBuf[i % eng.cap] < GOLPE_MS; i--) golpe++;
    const blink = this.frozen ? 1 : Math.floor(now / CURSOR_MS) & 1 ? 0 : 1;
    const q = this.quijote, qKey = q ? q.k + q.fase : '';
    const key = n + '|' + this.markVer + '|' + (hover ? hover.r + ',' + hover.c : '') + '|' + tintVer + '|' + golpe + '|' + blink + '|' + qKey;
    if (key === this.shown) return this.cv;
    this.shown = key;
    const N = g.rows * g.cols, oy = g.ty, ox = g.tx;
    if (!this.firmas || this.firmas.length !== N) { this.firmas = new Int32Array(N); this.celdas = new Uint8Array(N); }
    const firmas = this.firmas, cells = this.celdas, b = this.bc; cells.fill(0);
    for (const m of this.marks) for (let i = Math.max(m.a, base); i <= m.b && i - base < N; i++) cells[i - base] = Math.max(cells[i - base], m.kind);
    const tintOn = tint && tint.size;
    for (let r = 0; r < g.rows; r++) {
      const slot = (this.first + r) % g.rows, y = oy + slot * ch;
      for (let col = 0; col < g.cols; col++) {
        const i = this.indexAt(r, col);
        let firma = 0, k = 0, mk = 0, color = '';
        if (i >= 0) {
          const age = n - 1 - i, forz = eng.forcedAt ? eng.forcedAt(i) : false;
          mk = forz ? 0 : cells[r * g.cols + col]; // F11: una forzada nunca es parte de una palabra
          k = eng.keyAt(i);
          if (k !== SPACE || mk) { // espacio sin marca: nada que dibujar
            color = mk >= 3 ? COBRADA[mk][0] : mk === 2 ? PAL.rara : mk === 1 ? PAL.banana : age < golpe ? FOSF.golpe : age < 2 * g.cols ? FOSF.texto : FOSF.viejo;
            if (tintOn && !mk && age >= golpe) { const tc = forz ? (tint.get('f' + eng.monkeyAt(i)) ?? tint.get('forzadas')) : tint.get(eng.monkeyAt(i)); if (tc) color = tc; } // F18a: 'f'+id = forzadas de un mono con color propio (el aullador)
            firma = 1 + (k | mk << 8 | colorId(color) << 11);
          }
        }
        const j = slot * g.cols + col;
        if (firmas[j] === firma) continue;
        firmas[j] = firma;
        const x = ox + col * cw;
        if (b) {
          b.clearRect(x, y, cw, ch);
          if (!firma) continue;
          if (mk) { b.fillStyle = mk >= 3 ? COBRADA[mk][1] : mk === 2 ? PAL.raraFondo : PAL.bananaFondo; b.fillRect(x, y, cw, ch); }
          if (k !== SPACE) drawMini(b, KEYS[k], color, f, x, y);
        }
      }
    }
    if (!b) return this.cv;
    // composición: renglones del búfer en orden (el de la fila de arriba primero), luego cursor, hover y Quijote
    const c = this.c; c.clearRect(0, 0, g.w, g.h);
    const s0 = this.first % g.rows, alto = g.rows * ch;
    if (s0 < g.rows) c.drawImage(this.bv, 0, oy + s0 * ch, g.w, alto - s0 * ch, 0, oy, g.w, alto - s0 * ch);
    if (s0 > 0) c.drawImage(this.bv, 0, oy, g.w, s0 * ch, 0, oy + alto - s0 * ch, g.w, s0 * ch);
    // cursor de bloque en la celda de la próxima letra
    if (blink) {
      const r = Math.floor(n / g.cols) - this.first, col = n % g.cols;
      if (r >= 0 && r < g.rows) { c.fillStyle = PAL.led; c.fillRect(ox + col * cw, oy + r * ch, cw - f, ch - f); }
    }
    if (hover && hover.index >= 0) {
      c.strokeStyle = PAL.banana; c.lineWidth = f;
      c.strokeRect(ox + hover.c * cw - f / 2, oy + hover.r * ch - f / 2, cw + f, ch + f);
    }
    if (q) this._quijote(c, q, blink);
    return this.cv;
  }
  // F11: el Quijote en un recuadro sobre el flujo (que sigue corriendo atenuado detrás), letra por letra.
  _quijote(c, q, blink) {
    const g = this.g, f = g.f, cw = GW * f, ch = GH * f, cols = Math.floor(g.w / cw) - 4; // el Quijote, con la VGA
    const lineas = []; let lin = '';
    for (const w of q.texto.split(' ')) { const cand = lin ? lin + ' ' + w : w; if (cand.length > cols && lin) { lineas.push(lin); lin = w; } else lin = cand; }
    lineas.push(lin);
    const cortado = q.fase !== 'escribe';
    const cab = cortado
      ? (q.via === 'companero' && q.fase === 'frenado' ? `EL #${q.avisador + 1} DELATÓ AL #${q.autor + 1} Y FUE A BUSCAR AL JEFE` : q.via === 'companero' ? 'NO ES AL AZAR: EL JEFE SE LO LLEVA' : 'NO ES AL AZAR: EL JEFE LO CORTÓ') + ` · ${q.k}/${q.L}`
      : `MONO #${q.autor + 1} ESCRIBE EL QUIJOTE · ${q.k}/${q.L} LETRAS SIN ERRORES`;
    // si el encabezado no entra en una línea (vista grande en el celu, letras muy grandes), va en dos, cortado en el «·»
    const cabs = [...cab].length <= cols ? [cab] : cab.split(' · ').map((x, i, a) => i < a.length - 1 ? x + ' ·' : x), nc = cabs.length;
    const h = (lineas.length + nc) * ch + 4 * f, top = g.ty + Math.max(0, Math.floor((g.h - g.ty - h) / 2));
    c.fillStyle = 'rgba(0,0,0,.72)'; c.fillRect(0, g.ty, g.w, g.h - g.ty);          // el flujo sigue, atenuado
    c.fillStyle = '#140a1f'; c.fillRect(g.tx + cw, top - 2 * f, g.w - 2 * g.tx - 2 * cw, h + 2 * f);
    c.strokeStyle = cortado ? CORTE_COLOR : QUIJOTE_COLOR; c.lineWidth = f; c.strokeRect(g.tx + cw + f / 2, top - 2 * f + f / 2, g.w - 2 * g.tx - 2 * cw - f, h + f);
    cabs.forEach((x, i) => drawText(c, x, g.tx + 2 * cw, top + i * ch, cortado ? CORTE_COLOR : PAL.led, f));
    lineas.forEach((l, i) => drawText(c, l, g.tx + 2 * cw, top + (i + nc) * ch + 2 * f, QUIJOTE_COLOR, f));
    if (!cortado && blink) { const last = lineas[lineas.length - 1].length; c.fillStyle = QUIJOTE_COLOR; c.fillRect(g.tx + 2 * cw + last * cw, top + (lineas.length + nc - 1) * ch + 4 * f, cw, ch - 3 * f); }
  }
}

// Franja de hallazgos (debajo de la pantalla): palabra + autores; la más nueva a la izquierda.
export class Hallazgos {
  constructor({ minMs = 6000, maxMs = 30000 } = {}) {
    this.items = []; this.minMs = minMs; this.maxMs = maxMs; this.ver = 0; this.shown = ''; this.lived = [];
    this.cv = null; this.setScale(2, 1);
  }
  setScale(D, f) {
    this.D = D; this.f = f;
    this.x0 = Math.round(STRIP.x * D); this.y0 = Math.round(STRIP.y * D);
    this.w = Math.round(STRIP.w * D); this.h = Math.round(STRIP.h * D);
    if (typeof document === 'undefined') return;
    if (!this.cv) { this.cv = document.createElement('canvas'); this.c = this.cv.getContext('2d'); }
    this.cv.width = this.w; this.cv.height = this.h; this.shown = '';
  }
  add(hit, rare, now) {
    const autores = hit.autores.map(m => '#' + (m + 1)).join(' ');
    this.items.unshift({ palabra: hit.palabra, autores, rare, t0: now, chars: hit.palabra.length + 1 + autores.length + 3 });
    this.ver++;
  }
  _drop(i, now) { this.lived.push(now - this.items[i].t0); if (this.lived.length > 500) this.lived.shift(); this.items.splice(i, 1); this.ver++; }
  // status: velocidad y letras/s de la pantalla (antes iba en el título), a la derecha
  update(now, paused, status = '') {
    const cw = GW * this.f, cola = (paused ? '■ PAUSA  ' : '') + status;
    // las viejas se van solas; si no entran todas, sale la más vieja
    for (let i = this.items.length - 1; i >= 0; i--) if (now - this.items[i].t0 > this.maxMs) this._drop(i, now);
    const avail = Math.floor(this.w / cw) - 12 - (cola ? cola.length + 2 : 0);
    let used = 0, fit = 0; for (const it of this.items) { if (used + it.chars > avail) break; used += it.chars; fit++; }
    while (this.items.length > fit) this._drop(this.items.length - 1, now);
    const key = this.ver + '|' + cola;
    if (key === this.shown) return this.cv;
    this.shown = key;
    const c = this.c, f = this.f, y = Math.max(0, Math.floor((this.h - GH * f) / 2));
    c.clearRect(0, 0, this.w, this.h);
    c.fillStyle = AMBAR.etiqueta; c.fillRect(0, 0, 11 * cw, this.h);
    drawText(c, 'HALLAZGOS', cw, y, AMBAR.etiquetaTexto, f);
    let x = 12 * cw;
    if (!this.items.length) drawText(c, 'esperando la primera palabra...', x, y, AMBAR.tenue, f);
    for (const it of this.items) {
      x += drawText(c, it.palabra, x, y, it.rare ? PAL.rara : PAL.banana, f) + cw;
      x += drawText(c, it.autores, x, y, AMBAR.tenue, f) + cw;
      drawText(c, '│', x, y, AMBAR.borde, f); x += 2 * cw;
    }
    // puntos del cartel LED: una grilla oscura encima, como los diodos
    c.fillStyle = 'rgba(23,14,5,.45)';
    for (let yy = 0; yy < this.h; yy += Math.max(2, f * 2)) c.fillRect(0, yy, this.w, Math.max(1, f >> 1 || 1));
    if (cola) {
      const x0 = this.w - (cola.length + 1) * cw;
      c.fillStyle = '#170e05'; c.fillRect(x0 - cw, 0, this.w - x0 + cw, this.h);
      if (paused) drawText(c, '■ PAUSA', x0, y, PAL.banana, f);
      drawText(c, status, x0 + (paused ? 9 * cw : 0), y, AMBAR.tenue, f);
    }
    return this.cv;
  }
}
