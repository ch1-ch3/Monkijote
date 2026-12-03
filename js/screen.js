// Pantalla grande: flujo mezclado como texto que corre. Lee el búfer del motor.
// F3 (D12): varias líneas; muestra TODAS las letras, en orden y sin retraso.
// F5 (D18, D21): fuente VGA 8×16 dibujada en píxeles reales del dispositivo (capa de texto, ver scene.js), a escala
// entera f. Efecto máquina de escribir: cada letra aparece en el cuadro en que el motor la emite (su instante real),
// la recién tecleada brilla un instante (golpe) y un cursor de bloque parpadea en la celda siguiente, como en el CMD.
// No hay animación que adelante ni atrase letras: lo que se ve es exactamente engine.count.
// Debajo, la franja de "hallazgos": cada palabra queda unos segundos con sus autores.
import { drawGlyph, drawText, GW, GH } from './font.js';
import { KEYS, KEY_INDEX } from './engine.js';
import { PAL } from './paleta.js';
const SPACE = KEY_INDEX.get(' ');

// Zonas en píxeles lógicos de la escena (640×360). La grilla de letras depende de la escala real (setScale).
export const SCR = { x: 33, y: 3, w: 434, h: 89, cols: 0, rows: 0 };
export const STRIP = { x: 32, y: 94, w: 436, h: 10 };
export const TITULO = 'RANDOM MONKEYS - FLUJO DE TECLAS';
export const GOLPE_MS = 60;     // la letra recién tecleada se ve más brillante ~1–4 cuadros
export const CURSOR_MS = 530;   // parpadeo del cursor (el del CMD)

// Grilla para D píxeles de dispositivo por píxel lógico y glifos a escala f.
export function grid(D, f) {
  const x0 = Math.round(SCR.x * D), y0 = Math.round(SCR.y * D), w = Math.round(SCR.w * D), bottom = Math.round((SCR.y + SCR.h) * D);
  const lh = GH * f + 4 * f, ty = y0 + lh + 2 * f;           // fila de la etiqueta y arranque del texto
  const cols = Math.max(1, Math.floor((w - 4 * f) / (GW * f))), rows = Math.max(1, Math.floor((bottom - ty) / (GH * f)));
  return { D, f, x0, y0, w, h: bottom - y0, lh, ty: ty - y0, tx: 2 * f, cols, rows };
}
// Valores de referencia (escala ×2, 1280×720) para las pruebas sin navegador.
{ const g = grid(2, 1); SCR.cols = g.cols; SCR.rows = g.rows; }

export class Screen {
  constructor(engine) {
    this.engine = engine;
    this.shown = ''; this.marks = []; this.markVer = 0; this.frozen = false; this.frozenCount = 0; this.first = 0;
    this.visible = []; // F3: cuánto estuvo a la vista cada destacado (ms), del resaltado a salir por arriba
    this.status = '';  // texto de estado (verde LED) en la fila de la etiqueta; lo pone main.js
    this.cv = null; this.setScale(2, 1);
  }
  setScale(D, f) {
    this.g = grid(D, f);
    if (typeof document === 'undefined') return;
    if (!this.cv) { this.cv = document.createElement('canvas'); this.c = this.cv.getContext('2d'); }
    this.cv.width = this.g.w; this.cv.height = this.g.h; this.c.imageSmoothingEnabled = false; this.shown = '';
  }
  get cols() { return this.g.cols; }
  get rows() { return this.g.rows; }
  // Resalta las letras [inicio, fin] del flujo: kind 1 = palabra destacada, 2 = palabra rara (≥5 letras).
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
  cellAtPixel(px, py) {
    const g = this.g, dx = px * g.D - g.x0 - g.tx, dy = py * g.D - g.y0 - g.ty;
    const c = Math.floor(dx / (GW * g.f)), r = Math.floor(dy / (GH * g.f));
    if (dx < 0 || dy < 0 || c >= g.cols || r >= g.rows) return null;
    return { r, c, index: this.indexAt(r, c) };
  }

  // Redibuja el canvas interno solo si cambió algo. Devuelve el canvas (en píxeles de dispositivo).
  // F4: tint (Map monoId → color) resalta las letras de los monos en un evento (ZZZ del dormido, SSS de Paignton).
  update(hover, now = performance.now(), tint = null, tintVer = 0) {
    const g = this.g, f = g.f, cw = GW * f, ch = GH * f, eng = this.engine;
    const n = this._layout(), base = this.first * g.cols;
    for (const m of this.marks) if (!m.gone && m.a < base) { m.gone = true; this.visible.push(now - m.t0); if (this.visible.length > 500) this.visible.shift(); }
    // golpe: cuántas de las últimas letras siguen "recién tecleadas" (cambia el dibujo cuando se apagan)
    let golpe = 0;
    if (!this.frozen) for (let i = n - 1; i >= 0 && n - i <= 64 && eng.available(i) && now - eng.tBuf[i % eng.cap] < GOLPE_MS; i--) golpe++;
    const blink = this.frozen ? 1 : Math.floor(now / CURSOR_MS) & 1 ? 0 : 1;
    const key = n + '|' + this.markVer + '|' + (hover ? hover.r + ',' + hover.c : '') + '|' + tintVer + '|' + golpe + '|' + blink + '|' + this.status;
    if (key === this.shown) return this.cv;
    this.shown = key;
    const c = this.c; c.clearRect(0, 0, g.w, g.h);
    // etiqueta blanca con texto oscuro (como los carteles de la imagen de referencia) y estado en verde LED
    const lw = (TITULO.length + 2) * cw;
    c.fillStyle = PAL.etiquetaSombra; c.fillRect(g.tx + f, f + f, lw, ch + 2 * f);
    c.fillStyle = PAL.etiqueta; c.fillRect(g.tx, f, lw, ch + 2 * f);
    drawText(c, TITULO, g.tx + cw, 2 * f, PAL.etiquetaTexto, f);
    if (this.status) {
      const st = this.status.length * cw, sx = g.w - g.tx - st;
      if (sx > g.tx + lw + cw) drawText(c, this.status, sx, 2 * f, PAL.led, f);
    }
    // letras
    const cells = new Uint8Array(g.rows * g.cols), oy = g.ty, ox = g.tx;
    for (const m of this.marks) for (let i = Math.max(m.a, base); i <= m.b && i - base < cells.length; i++) cells[i - base] = Math.max(cells[i - base], m.kind);
    for (let r = 0; r < g.rows; r++) for (let col = 0; col < g.cols; col++) {
      const i = this.indexAt(r, col); if (i < 0) continue;
      const age = n - 1 - i, mk = cells[r * g.cols + col];
      const k = eng.keyAt(i); if (k === SPACE && !mk) continue; // espacio: nada que dibujar
      const x = ox + col * cw, y = oy + r * ch;
      if (mk) { c.fillStyle = mk === 2 ? PAL.raraFondo : PAL.bananaFondo; c.fillRect(x, y, cw, ch); }
      let color = mk === 2 ? PAL.rara : mk === 1 ? PAL.banana : age < golpe ? PAL.blanco : age < 2 * g.cols ? PAL.texto : PAL.textoViejo;
      if (tint && tint.size && !mk && age >= golpe) { const tc = tint.get(eng.monkeyAt(i)); if (tc) color = tc; }
      if (k !== SPACE) drawGlyph(c, KEYS[k], color, f, x, y);
    }
    // cursor de bloque en la celda de la próxima letra
    if (blink) {
      const r = Math.floor(n / g.cols) - this.first, col = n % g.cols;
      if (r >= 0 && r < g.rows) { c.fillStyle = PAL.led; c.fillRect(ox + col * cw, oy + r * ch + 2 * f, cw, ch - 3 * f); }
    }
    if (hover && hover.index >= 0) {
      c.strokeStyle = PAL.banana; c.lineWidth = f;
      c.strokeRect(ox + hover.c * cw - f / 2, oy + hover.r * ch - f / 2, cw + f, ch + f);
    }
    return this.cv;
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
  update(now, paused) {
    const cw = GW * this.f;
    // las viejas se van solas; si no entran todas, sale la más vieja
    for (let i = this.items.length - 1; i >= 0; i--) if (now - this.items[i].t0 > this.maxMs) this._drop(i, now);
    const avail = Math.floor(this.w / cw) - 12 - (paused ? 7 : 0);
    let used = 0, fit = 0; for (const it of this.items) { if (used + it.chars > avail) break; used += it.chars; fit++; }
    while (this.items.length > fit) this._drop(this.items.length - 1, now);
    const key = this.ver + '|' + paused;
    if (key === this.shown) return this.cv;
    this.shown = key;
    const c = this.c, f = this.f, y = Math.max(0, Math.floor((this.h - GH * f) / 2));
    c.clearRect(0, 0, this.w, this.h);
    c.fillStyle = PAL.etiqueta; c.fillRect(0, 0, 11 * cw, this.h);
    drawText(c, 'HALLAZGOS', cw, y, PAL.etiquetaTexto, f);
    let x = 12 * cw;
    if (!this.items.length) drawText(c, 'esperando la primera palabra...', x, y, PAL.textoTenue, f);
    for (const it of this.items) {
      x += drawText(c, it.palabra, x, y, it.rare ? PAL.rara : PAL.banana, f) + cw;
      x += drawText(c, it.autores, x, y, PAL.textoTenue, f) + cw;
      drawText(c, '│', x, y, PAL.borde, f); x += 2 * cw;
    }
    if (paused) drawText(c, '■ PAUSA', this.w - 7 * cw, y, PAL.banana, f);
    return this.cv;
  }
}
