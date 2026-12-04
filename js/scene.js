// Escena: sala prerenderizada + 100 monos + pantalla. No genera letras; solo dibuja el estado del motor.
import { drawSprite, VARIANTS, CELL, BOSS, drawProp } from './sprites.js';
import { armarGlobo, escalaGlobo, popGlobo } from './globos.js';
import { drawText, GW, GH } from './font.js';
import { PAL } from './paleta.js';
import { MOLESTAR, BANANA } from './interacciones.js';
import { CFG as EV, walkerPos, bolloPos } from './eventos.js';
import { ARTE } from './arte.js';
import { TIT, cuadro, hayCuadro, especie, dibujar, cabeza, inclinacion, altura, nuevoCuadro } from './titere_arte.js';
import { lugares, proy, piso, zFila, zDeY, kDeY, MESAS, MESA, PASO, FILAS, FC, C as CZ, HOR, INSUMOS, OBJETOS, PUNTA, PARED, Z_FONDO, CASILLERO, CASILLEROS } from './sala.js';

export const W = 640, H = 360;
// F10 (D46): especie de cada lugar, al azar pero fija (misma semilla siempre): las 6 repartidas parejo por la sala,
// sin dos iguales seguidas en la misma fila. Si el lugar cambió de mono (Quijote), main.js pisa la guardada.
function especiesSala(slots) {
  let a = 20260407; const rnd = () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const v = slots.map((_, i) => i % VARIANTS);
  for (let i = v.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [v[i], v[j]] = [v[j], v[i]]; }
  for (let pasada = 0; pasada < 4; pasada++) for (let i = 1; i < v.length; i++) {
    if (v[i] !== v[i - 1] || slots[i].row !== slots[i - 1].row) continue;
    const j = (i + 7 + Math.floor(rnd() * 40)) % v.length; [v[i], v[j]] = [v[j], v[i]];
  }
  slots.forEach((s, i) => (s.variant = v[i]));
}
// Ubicación de los 100 monos (puro, sin DOM: lo usan los eventos y las pruebas de Node). F10 (D49): mesas largas en
// perspectiva con los monos enfrentados (js/sala.js); id del fondo hacia adelante y de izquierda a derecha.
export function buildSlots() { const out = lugares(); especiesSala(out); return out; }

const ANIM_MS = 110;
export const REPONE_MS = 90000; // F10 (D50): a los 90 s de llevarse un teclado de repuesto, la pila vuelve a estar llena
// F10 (D49): colores de la mesa larga, los mismos del títere (js/titere3d.js: MADERA, MADERA2, PATA con su rampa de luz)
// F10 (D50): cables de los teclados (unidades del mundo): dónde termina el teclado (borde de atrás, ya con el giro del
// horneado), cuánto más hacia la pantalla se une al central, grosores y colores.
const CABLE = { teclado: 16.8, une: 7, grosor: 0.6, precinto: 1.3, color: '#2b303b', colorP: '#0d0f13' };
const SEP = 42;
const MUEBLE = { tapa: '#e1e2e3', tapaInsumos: '#d3d9e1', canto: '#d9dde3', faldon: '#aab3bf', pata: '#8c96a3', borde: '#484357' };
// F4: prioridad de dibujo cuando un mono tiene varios efectos; tipos sin cartel de ritmo (son visuales); parpadeo de la luz
export const PRI = { juego: 5, avion: 5, papel: 5, rubik: 5, merienda: 9, robado: 6, comer: 9, caminar: 8, roto: 7, paignton: 6, susto: 6, dormido: 5, quijote: 5, bostezo: 4, mirar: 4, grito: 4, tos: 3, shh: 3, critico: 2, pantalla: 2, pantallaPie: 2, bollo: 2, molestar: 1 };
const NO_LABEL = new Set(['juego', 'avion', 'papel', 'rubik', 'grito', 'shh', 'susto', 'bostezo', 'tos', 'caminar', 'critico', 'bollo', 'apagon', 'jefe', 'quijote', 'mirar', 'pantalla', 'pantallaPie', 'merienda']);
const FLICKER = [1, 0, 1, 1, 0, 0, 1, 0];
export const MAX_PEELS = 40;
// F5: escala de la capa de texto. D = píxeles de dispositivo por píxel lógico; f = escala entera de los glifos 8×16.
export const escalaTexto = D => (D >= 4 ? Math.floor(D / 2) : 1);
// F10: perspectiva continua para lo que camina (jefe y monos que se levantan): misma escala que las filas
// (k = 1 en y ≈ 130, k = 2 en y ≈ 230, k = 3 en y ≈ 330), pero sin saltos entre filas.
export const kSuave = y => Math.max(0.85, Math.min(3.5, (y - 30) / 100));
const FONDO_ALTO = 118;
const MONITOR = { x: 95 };                            // marco de la pantalla grande, centrada (screen.js: SCR, STRIP)
const RELOJ = { z: 500, h: 76, r: 11 };              // reloj en la pared izquierda
const CUADRO = { z0: 505, z1: 560, h0: 54, h1: 96 };  // cuadro en la pared derecha (z0: el borde de adelante) // F10: hasta acá llega la pared del dibujo; el piso lo dibuja la escena
// F10 (D46): títere 3D horneado. U: px lógicos por unidad del títere por cada k (silla + mesa ≈ 31 u ≈ 18 px por k).
// El ancla de un mono sentado es su lugar en el piso (s.ax, s.ay); la mesa larga la dibuja la escena (_mesa).
export const U = 0.58;
const ROMPER_PRE = 950;  // el tercer golpe de 'romper' (1400 ms) cae con el ¡PLAF! (golpe + 450 ms)
const COMER_JEFE = 14 * 360; // largo de 'jcomer'
const desfase = id => (id * 2654435761 >>> 0) % 9973;   // cada mono va a su ritmo
const estiloDe = (id, n) => (id * 7 + (id >> 2) + 1) % n; // estilos de las poses grupales, repartidos por mono
const TECLEA_MS = 2600;
const TIRO_MS = 700;      // la pose 'tirarAtras' (la cáscara sale a los 180 ms)  // sin teclear hace menos que esto sigue con las manos en el teclado (si no, se echa atrás)

export class Scene {
  constructor(canvas, engine, screen) {
    this.cv = canvas; this.ctx = canvas.getContext('2d'); this.ctx.imageSmoothingEnabled = false;
    this.engine = engine; this.screen = screen;
    this.slots = this._buildSlots();
    this.filas = this._filas(); // F10 (D49): de atrás hacia adelante: tramos de mesa y monos de cada fila
    this.SD = 1; this.bg = this._buildBackground(1); // F10: la escena se dibuja en píxeles de dispositivo (SD por píxel lógico)
    this._jv = { x: 0, y: 0, px: null, py: null, dir: 'frente', flip: false }; // F10: hacia dónde camina el jefe
    this._wv = new WeakMap(); // F10 (D46): hacia dónde camina cada mono que se levantó
    this.mon = this.slots.map(() => ({ last: -1e9, phase: 0 }));
    this.hoverMonkey = -1; this.hoverCell = null;
    this.strip = null;      // franja de hallazgos (Hallazgos), la pone main.js
    this.peels = [];        // cáscaras en el piso: {x, y, k}
    this.vuelan = [];       // cáscaras en el aire (de la mano al piso)
    this.tiros = new Map(); // id → instante en que tiró la cáscara por encima del hombro (pose 'tirarAtras')
    this.boss = null;       // {x, y (pies), k, frame} mientras el jefe está en escena
    this.toolHover = false; // hay una herramienta elegida: resaltar el mono bajo el cursor
    this.eventos = null;    // F4: eventos (globos, caminantes, oscuridad, bitácora); lo pone main.js
    this.drawn = new Array(this.slots.length).fill('teclear'); // estado dibujado en el último cuadro
    this.sacados = [[], []]; // F10 (D50): cuándo se llevó el jefe cada teclado de repuesto (por lado)
    this.cab = [];          // F10 (D46): cuadro del títere de cada mono en el último dibujo (para la cabeza)
    this.hud = null; this.hc = null; this.D = 2; this.f = 1; // F5: capa de texto en píxeles reales (la pone main.js)
  }
  // F5: la capa de texto (canvas del tamaño real en píxeles del dispositivo) y su escala.
  setHud(canvas, D) {
    this.hud = canvas; this.D = D; this.f = escalaTexto(D);
    canvas.width = Math.round(W * D); canvas.height = Math.round(H * D);
    this.hc = canvas.getContext('2d'); this.hc.imageSmoothingEnabled = false;
    this.screen.setScale(D, this.f); if (this.strip) this.strip.setScale(D, this.f);
    this.setEscala(D);
  }
  // F10: la escena va en píxeles reales (nítida con el arte nuevo); las coordenadas siguen siendo lógicas (640×360).
  setEscala(D) {
    const w = Math.round(W * D), h = Math.round(H * D);
    if (this.cv.width === w && this.cv.height === h && this.SD === D) return;
    this.SD = D; this.cv.width = w; this.cv.height = h; this.ctx.imageSmoothingEnabled = false;
    this.bg = this._buildBackground(D);
  }
  // F10: el arte cargó después de armar el fondo: se rearma
  arteListo() { this.bg = this._buildBackground(this.SD); }
  _flip(s) { return s.wx > 0; } // F10: los de la derecha del pasillo son el espejo de los de la izquierda
  // Centro aproximado del mono (para distancias y efectos).
  center(id) { const s = this.slots[id], sz = CELL * s.k; return { x: s.x + sz / 2, y: s.y + 10 * s.k, k: s.k }; }
  // Tira una cáscara al piso cerca del mono (tope: las más viejas se van).
  addPeel(id, rnd = Math.random, now = performance.now()) { // F10 (D49): la tira para atrás, por encima de la silla, al pasillo
    const s = this.slots[id], p = piso(s.wx - s.mira * (15 + rnd() * 7), s.wz + (rnd() - 0.5) * 22), k = kDeY(p.y);
    // la cáscara sale volando por detrás de la cabeza (como en el arte de Gemini) y cae al piso; el mono hace el gesto
    const h = this._cabeza(id), c = this.center(id), de = h ? { x: h.x, y: h.y - h.r } : { x: c.x, y: c.y - 8 * s.k };
    this.tiros.set(id, now);
    this.vuelaCascara(de, { x: p.x, y: p.y, k }, now + 180, (s.mira > 0) === !this._flip(s) ? -1 : 1);
  }
  // Una cáscara en el aire: de (punto lógico) al piso (a: pies de la cáscara), girando; al llegar queda en el piso.
  vuelaCascara(de, a, t0, giro = -1) {
    const d = Math.hypot(a.x - de.x, a.y - de.y);
    this.vuelan.push({ de, a, t0, t1: t0 + 520 + d * 4, alto: 14 + d * 0.35, giro, k0: a.k });
  }
  _pisarCascara(a) {
    this.peels.push({ x: a.x - 3.5 * a.k, y: a.y - 1.5 * a.k, k: a.k });
    if (this.peels.length > MAX_PEELS) this.peels.shift();
  }

  _buildSlots() { return buildSlots(); }
  // F10 (D49): filas de atrás hacia adelante; en cada una, los tramos de las mesas largas y los monos (de afuera hacia
  // el pasillo: el de espaldas al pasillo tapa a la mesa, el de cara queda detrás). Los que caminan se meten entre filas.
  _filas() {
    const filas = [], fila = Z => Math.max(0, Math.min(FILAS - 1, Math.round((Z - zFila(0)) / PASO))); // fila a la que pertenece una Z
    for (let i = FILAS - 1; i >= 0; i--) {
      const mesas = MESAS.filter(M => i < M.n).map(M => this._tramo({ xa: M.A + MESA.desde, xb: M.A + MESA.hasta, f0: 0, f1: M.n - 1, punta: PUNTA.adelante, cola: PUNTA.atras, A: M.A }, i));
      for (const M of INSUMOS) if (i >= M.f0 && i <= M.f1) mesas.push(this._tramo({ ...M, punta: PUNTA.insumos, cola: PUNTA.insumos, insumos: true }, i));
      // de afuera hacia el pasillo del medio: monos y cosas (las de las mesas de insumos van después de su tramo)
      const cosas = [...this.slots.filter(s => s.fila === i).map(s => ({ s, X: s.wx })), ...OBJETOS.filter(o => fila(o.Z) === i).map(o => ({ o, X: o.X }))];
      cosas.sort((a, b) => Math.abs(b.X) - Math.abs(a.X) || (a.o ? -1 : 1));
      filas.push({ ay: proy(0, 0, zFila(i)).y, mesas, cosas, monos: cosas.filter(x => x.s).map(x => x.s) });
    }
    return filas;
  }
  // Un tramo de mesa larga (el de la fila i) en perspectiva: patas, faldón y canto del lado del pasillo, la punta
  // (en la primera fila) y la tapa; con el contorno oscuro del títere. Coordenadas lógicas.
  // T: { xa, xb (ancho de la tapa), f0, f1 (primera y última fila), punta, cola (cuánto sobresale adelante y atrás) }
  _tramo(T, i) {
    const { xa, xb } = T, izq = xa + xb < 0, xs = izq ? xb : xa, xf = izq ? xb - MESA.faldonIn : xa + MESA.faldonIn;
    const Zc = zFila(i), ini = i === T.f0, fin = i === T.f1, z1 = ini ? Zc - T.punta : Zc - PASO / 2, z2 = fin ? Zc + T.cola : Zc + PASO / 2 + 0.5;
    const KV = altura(), P = (X, h, Z) => { const p = proy(X, h * KV, Z); return [p.x, p.y]; }; // alturas como las del horneado
    const top = MESA.h, bot = MESA.h - MESA.grosor, f0 = MESA.faldon[0], polys = [], lines = [];
    const q = (col, ...pts) => polys.push({ col, pts });
    const patas = ini ? [z1 + 1.6] : fin ? [z2 - 2] : (i - T.f0) % 3 === 1 ? [Zc] : [];
    for (const zp of patas) for (const xp of [xa + 1, xb - 1]) {
      q(MUEBLE.pata, P(xp - 0.6, 0, zp), P(xp + 0.6, 0, zp), P(xp + 0.6, f0, zp), P(xp - 0.6, f0, zp));
      lines.push([P(xp - 0.6, 0, zp), P(xp - 0.6, f0, zp)], [P(xp + 0.6, 0, zp), P(xp + 0.6, f0, zp)]);
    }
    q(MUEBLE.faldon, P(xf, f0, z1 + 0.8), P(xf, f0, z2), P(xf, bot, z2), P(xf, bot, z1 + 0.8));
    lines.push([P(xf, f0, z1 + 0.8), P(xf, f0, z2)]);
    if (ini) {
      q(MUEBLE.faldon, P(xa + 0.8, f0, z1 + 0.8), P(xb - 0.8, f0, z1 + 0.8), P(xb - 0.8, bot, z1 + 0.8), P(xa + 0.8, bot, z1 + 0.8));
      q(MUEBLE.canto, P(xa, bot, z1), P(xb, bot, z1), P(xb, top, z1), P(xa, top, z1));
      lines.push([P(xa + 0.8, f0, z1 + 0.8), P(xb - 0.8, f0, z1 + 0.8)], [P(xa, bot, z1), P(xb, bot, z1)], [P(xa, bot, z1), P(xa, top, z1)], [P(xb, bot, z1), P(xb, top, z1)]);
    }
    q(MUEBLE.canto, P(xs, bot, z1), P(xs, bot, z2), P(xs, top, z2), P(xs, top, z1));
    lines.push([P(xs, bot, z1), P(xs, bot, z2)]);
    q(T.insumos ? MUEBLE.tapaInsumos : MUEBLE.tapa, P(xa, top, z1), P(xb, top, z1), P(xb, top, z2), P(xa, top, z2));
    lines.push([P(xa, top, z1), P(xa, top, z2)], [P(xb, top, z1), P(xb, top, z2)]);
    if (ini) lines.push([P(xa, top, z1), P(xb, top, z1)]);
    if (fin) lines.push([P(xa, top, z2 - 0.5), P(xb, top, z2 - 0.5)]);
    // F10 (D50): nada inalámbrico. Un cable central por el medio de la mesa que va hacia la pantalla (y al final baja al
    // piso); cada teclado se le une con un cable corto en curva suave, y todo va agarrado con precintos negros.
    const cables = [], precintos = [];
    if (T.A != null) {
      const xc = T.A + SEP / 2, hc = top + 0.35, zj = Zc + CABLE.une, s = proy(xc, 0, Zc).s;
      const desde = ini ? zj : z1, hasta = fin ? z2 - 0.6 : z2;
      const central = [P(xc, hc, desde), P(xc, hc, hasta)];
      if (fin) central.push(P(xc, hc - 0.3, z2 + 0.4), P(xc, 0, z2 + 1.2)); // cae por la punta del fondo hasta el piso
      cables.push(central);
      for (const lado of [1, -1]) { // del borde de atrás del teclado (lado: +1 el que mira a +x) al cable central, hacia la pantalla
        const x0 = lado > 0 ? T.A + CABLE.teclado : T.A + SEP - CABLE.teclado, pts = [];
        for (let k = 0; k <= 8; k++) { const u = k / 8, a = (1 - u) * (1 - u), b = 2 * u * (1 - u), c = u * u;
          pts.push(P(a * x0 + b * (xc - lado * 1.2) + c * xc, hc, a * Zc + b * (Zc + 1) + c * zj)); }
        cables.push(pts);
      }
      for (let z = zj; z < z2; z += PASO / 2) if (z > z1) precintos.push([P(xc - 1.1, hc + 0.1, z), P(xc + 1.1, hc + 0.1, z)]);
      return { polys, lines, cables, precintos, grosor: Math.max(1.1 / this.SD, CABLE.grosor * s), grosorP: Math.max(2 / this.SD, CABLE.precinto * s) };
    }
    return { polys, lines };
  }
  _mesa(c, m) {
    for (const p of m.polys) { c.fillStyle = p.col; c.beginPath(); c.moveTo(...p.pts[0]); for (let j = 1; j < p.pts.length; j++) c.lineTo(...p.pts[j]); c.closePath(); c.fill(); }
    c.strokeStyle = MUEBLE.borde; c.lineWidth = 1.1 / this.SD; c.beginPath();
    for (const [a, b] of m.lines) { c.moveTo(...a); c.lineTo(...b); }
    c.stroke();
    if (m.cables) {
      c.save(); c.lineCap = 'round'; c.lineJoin = 'round';
      c.strokeStyle = CABLE.color; c.lineWidth = m.grosor; c.beginPath();
      for (const pts of m.cables) { c.moveTo(...pts[0]); for (let j = 1; j < pts.length; j++) c.lineTo(...pts[j]); }
      c.stroke();
      c.strokeStyle = CABLE.colorP; c.lineWidth = m.grosorP; c.lineCap = 'butt'; c.beginPath();
      for (const [a, b] of m.precintos) { c.moveTo(...a); c.lineTo(...b); }
      c.stroke(); c.restore();
    }
  }

  _buildBackground(D = this.SD) {
    const cv = document.createElement('canvas'); cv.width = Math.round(W * D); cv.height = Math.round(H * D);
    const c = cv.getContext('2d'); c.setTransform(D, 0, 0, D, 0, 0); c.imageSmoothingEnabled = false;
    const R = (x, y, w, h, col) => { c.fillStyle = col; c.fillRect(x, y, w, h); };
    this._piso(c, D, FONDO_ALTO);
    this._pared(c, D);
    // cables y bananas
    c.strokeStyle = '#2a3345'; c.lineWidth = 1;
    for (const [x1, x2] of [[300, 250], [345, 410], [296, 190]]) { c.beginPath(); c.moveTo(x1, 330); c.quadraticCurveTo((x1 + x2) / 2, 350, x2, H); c.stroke(); }
    for (const [X, Z] of [[7, 590], [-9, 470], [5, 380], [-6, 300], [9, 240], [-101, 420], [104, 330], [-141, 560], [99, 520], [143, 380], [-219, 350]]) { const p = piso(X, Z); this._banana(c, Math.round(p.x - 3), Math.round(p.y - 2)); }
    // F10 (D49): sombra de las mesas largas y de cada silla en el piso (no se mueven: van en el fondo)
    const P = (X, Z) => { const p = piso(X, Z); return [p.x, p.y]; };
    for (const M of MESAS) {
      const za = zFila(0) - 15, zb = zFila(M.n - 1) + 15;
      for (const [d, a] of [[2, 0.10], [0, 0.10]]) {
        const xa = M.A + MESA.desde - d, xb = M.A + MESA.hasta + d;
        c.fillStyle = `rgba(28,36,52,${a})`; c.beginPath(); c.moveTo(...P(xa, za - d)); c.lineTo(...P(xb, za - d)); c.lineTo(...P(xb, zb + d)); c.lineTo(...P(xa, zb + d)); c.fill();
      }
    }
    for (const M of INSUMOS) {
      const za = zFila(M.f0) - PUNTA.insumos, zb = zFila(M.f1) + PUNTA.insumos;
      c.fillStyle = 'rgba(28,36,52,0.14)'; c.beginPath(); c.moveTo(...P(M.xa - 1, za - 1)); c.lineTo(...P(M.xb + 1, za - 1)); c.lineTo(...P(M.xb + 1, zb + 1)); c.lineTo(...P(M.xa - 1, zb + 1)); c.fill();
    }
    for (const sl of this.slots) { const p = piso(sl.wx - sl.mira * 1.5, sl.wz), r = 6.5 * sl.k * U; this._sombra(c, p.x, p.y, r, r * (CZ / FC) / sl.wz, 0.32); }
    for (const o of OBJETOS) if (!o.h && o.nombre !== 'matafuego') { const p = piso(o.X, o.Z), r = 9 * FC / o.Z; this._sombra(c, p.x, p.y, r, r * (CZ / FC) / o.Z, 0.3); }
    return cv;
  }
  // Pared del fondo pintada acá (antes era el dibujo de Gemini): paneles de oficina iluminados desde arriba a la
  // izquierda como los títeres, el monitor grande centrado con su marco y, a los costados, las paredes laterales con la
  // hilera de casilleros en la misma perspectiva de la sala (como los gabinetes de racks del arte de referencia).
  _pared(c, D) {
    const R = (x, y, w, h, col) => { c.fillStyle = col; c.fillRect(x, y, w, h); }, B = MUEBLE.borde, Y = FONDO_ALTO, M = MONITOR;
    let g = c.createLinearGradient(0, 0, 0, Y);
    g.addColorStop(0, '#d6dbe2'); g.addColorStop(0.7, '#cbd1da'); g.addColorStop(1, '#bcc3ce');
    R(0, 0, W, Y, g);
    for (let x = 16; x < W; x += 52) { R(x, 0, 1, 84, 'rgba(72,67,87,.16)'); R(x + 1, 0, 1, 84, 'rgba(255,255,255,.35)'); } // juntas de los paneles
    R(0, 84, W, 26, '#b3bac6'); R(0, 84, W, 1, '#e8ecf1'); R(0, 85, W, 2, '#c4cad4'); R(0, 87, W, 1, 'rgba(72,67,87,.35)'); // friso
    for (let x = 6; x < W; x += 30) { R(x, 91, 26, 16, '#aab2bf'); R(x, 91, 26, 1, 'rgba(72,67,87,.25)'); R(x, 106, 26, 1, '#c3c9d3'); }
    R(0, Y - 7, W, 7, '#6f6b80'); R(0, Y - 7, W, 1, '#9692a8'); R(0, Y - 8, W, 1, B);           // zócalo
    // monitor grande: marco grueso (luz arriba a la izquierda), sombra en la pared, vidrio verde fósforo
    const x0 = M.x;
    R(x0 + 4, 3, 442, 107, 'rgba(56,52,70,.28)');
    R(x0, -2, 446, 110, '#1d1b26');
    R(x0 + 1, -1, 444, 108, '#3a3848'); R(x0 + 1, -1, 444, 2, '#5c5970'); R(x0 + 1, -1, 2, 108, '#504d63'); R(x0 + 1, 105, 444, 2, '#2a2835'); R(x0 + 443, -1, 2, 108, '#2a2835');
    R(x0 + 4, 2, 436, 91, '#050a07'); R(x0 + 5, 3, 434, 89, '#0b1a12');
    R(x0 + 4, 93, 436, 11, '#050a07'); R(x0 + 4, 94, 436, 10, '#170e05');
    R(x0 + 212, 105, 20, 1, '#5c5970'); R(x0 + 434, 105, 2, 1, '#5fe08f');                     // chapita y luz de encendido
    for (const lado of [-1, 1]) this._paredLado(c, D, lado);
  }
  // Pared lateral (plano X = lado·PARED): del rincón con el fondo hasta salir de cuadro, zócalo y casilleros.
  _paredLado(c, D, lado) {
    const XW = lado * PARED, P = (X, h, Z) => { const p = proy(X, h, Z); return [p.x, p.y]; }, B = MUEBLE.borde, lw = 1 / D;
    const zn = 300, esq = P(XW, 0, Z_FONDO), lejos = P(XW, 0, zn), ex = lado < 0 ? -40 : W + 40;
    let g = c.createLinearGradient(esq[0], 0, lado < 0 ? 0 : W, 0);
    g.addColorStop(0, lado < 0 ? '#c3cad4' : '#d9dee5'); g.addColorStop(1, lado < 0 ? '#b5bdc9' : '#e3e7ed');
    c.fillStyle = g; c.beginPath(); c.moveTo(esq[0], -2); c.lineTo(esq[0], esq[1]); c.lineTo(...lejos); c.lineTo(ex, lejos[1]); c.lineTo(ex, -2); c.closePath(); c.fill();
    const quad = (pts, fill, stroke = B) => { c.beginPath(); c.moveTo(...pts[0]); for (const q of pts.slice(1)) c.lineTo(...q); c.closePath(); if (fill) { c.fillStyle = fill; c.fill(); } if (stroke) { c.strokeStyle = stroke; c.lineWidth = lw; c.stroke(); } };
    const plano = (X, za, zb, ha, hb) => [P(X, ha, za), P(X, ha, zb), P(X, hb, zb), P(X, hb, za)];
    quad(plano(XW, Z_FONDO, zn, 0, 5), '#6f6b80', null); quad(plano(XW, Z_FONDO, zn, 5, 5.6), '#9692a8', null); // zócalo
    c.strokeStyle = 'rgba(72,67,87,.35)'; c.lineWidth = lw; c.beginPath(); c.moveTo(esq[0], 0); c.lineTo(esq[0], esq[1]); c.stroke(); // rincón
    // casilleros: del fondo hacia adelante (los de adelante tapan a los de atrás)
    const K = CASILLERO, XF = lado * (PARED - K.fondo), H = K.alto, luz = lado > 0;
    const COL = luz ? { frente: '#78a2c6', puerta: '#86afd2', top: '#b3cde3', lado: '#5577a0', oscuro: '#2c3448' } : { frente: '#5a7fa3', puerta: '#6489ad', top: '#a3bfd8', lado: '#7fa6c9', oscuro: '#232a3a' };
    for (const L of CASILLEROS) if (L.lado === lado) {
      quad([P(XF, H, L.z0), P(XF, H, L.z1), P(XW, H, L.z1), P(XW, H, L.z0)], COL.top);                       // tapa
      quad(plano(XF, L.z0, L.z1, 0, H), COL.frente);                                                          // frente
      quad(plano(XF, L.z0 + 0.5, L.z1 - 0.5, 2.2, H - 1.2), COL.puerta);                                    // puerta
      quad(plano(XF, L.z0, L.z1, 0, 2.2), COL.oscuro, null);                                                 // zócalo
      c.strokeStyle = COL.oscuro; c.lineWidth = Math.max(lw, 0.45 * proy(XF, 0, L.zc).k);
      c.beginPath(); for (const h of [H - 4.5, H - 6.3, H - 8.1]) { c.moveTo(...P(XF, h, L.z0 + 1.8)); c.lineTo(...P(XF, h, L.z1 - 1.8)); } c.stroke(); // rejillas
      quad(plano(XF, L.zc - 1.4, L.zc + 1.4, H - 14, H - 12), '#f1e9d2', null);                            // chapita del número
      quad(plano(XF, L.z0 + 1.1, L.z0 + 1.9, 19, 25), '#e1e5ea', null);                                    // manija
      if (L.i % K.porGabinete === K.porGabinete - 1 || L === CASILLEROS.filter(x => x.lado === lado).at(-1)) // costado del gabinete
        quad([P(XF, 0, L.z0), P(XW, 0, L.z0), P(XW, H, L.z0), P(XF, H, L.z0)], COL.lado);
    }
  }
  // Decoración de las paredes laterales en perspectiva: reloj (izquierda) y el cuadro del mono (derecha). Se dibuja en
  // cada cuadro (el reloj marca la hora real y el retrato sale del títere horneado).
  _decorado(c, now) {
    const D = this.SD;
    // reloj: caja redonda que sale 2 unidades de la pared, esfera con números y agujas
    { const XW = -PARED, zc = RELOJ.z, hc = RELOJ.h, r = RELOJ.r, pt = (X, h, z) => { const p = proy(X, h, z); return [p.x, p.y]; };
      const aro = (X, rr) => { c.beginPath(); for (let i = 0; i <= 40; i++) { const a = i / 40 * Math.PI * 2; const q = pt(X, hc + Math.sin(a) * rr, zc + Math.cos(a) * rr); i ? c.lineTo(...q) : c.moveTo(...q); } c.closePath(); };
      c.fillStyle = 'rgba(56,52,70,.22)'; aro(XW, r + 1.2); c.fill();
      for (let d = 0; d <= 2.4; d += 0.4) { aro(XW + d, r); c.fillStyle = d < 2.4 ? '#2c2a36' : '#4a4658'; c.fill(); }
      c.fillStyle = '#5e5a70'; aro(XW + 2.4, r * 0.97); c.fill();
      c.fillStyle = '#f7f3e8'; aro(XW + 2.5, r * 0.84); c.fill();
      const cara = (a, rr) => pt(XW + 2.6, hc + Math.cos(a) * rr, zc - Math.sin(a) * rr); // a: ángulo del reloj (0 arriba, horario)
      c.strokeStyle = '#2c2a36';
      for (let i = 0; i < 60; i++) { const a = i * Math.PI / 30, big = i % 5 === 0; c.lineWidth = big ? 1.4 / D : 0.8 / D; if (!big && D < 2) continue; c.beginPath(); c.moveTo(...cara(a, r * (big ? 0.62 : 0.72))); c.lineTo(...cara(a, r * 0.78)); c.stroke(); }
      const d = new Date(), h = (d.getHours() % 12 + d.getMinutes() / 60) * Math.PI / 6, m = (d.getMinutes() + d.getSeconds() / 60) * Math.PI / 30, sg = (d.getSeconds() + (now % 1000) / 1000) * Math.PI / 30;
      c.lineCap = 'round';
      for (const [a, l, w, col] of [[h, 0.42, 2.2, '#2c2a36'], [m, 0.66, 1.5, '#2c2a36'], [sg, 0.72, 0.8, '#d0342b']]) { c.strokeStyle = col; c.lineWidth = w / D; c.beginPath(); c.moveTo(...cara(a + Math.PI, r * 0.12)); c.lineTo(...cara(a, r * l)); c.stroke(); }
      c.fillStyle = '#d0342b'; c.beginPath(); c.arc(...cara(0, 0), 1.2 / D, 0, Math.PI * 2); c.fill(); c.lineCap = 'butt'; }
    // cuadro: marco de madera con relieve y el retrato de un mono con su banana, en la pared derecha
    const img = this._retrato(); if (!img) return;
    const XW = PARED, { z0, z1, h0, h1 } = CUADRO, X = XW - 1.6, pt = (X2, h, z) => { const p = proy(X2, h, z); return [p.x, p.y]; };
    const sombra = [pt(XW, h1 - 1.5, z1 - 1.5), pt(XW, h1 - 1.5, z0 - 2.5), pt(XW, h0 - 2.5, z0 - 2.5), pt(XW, h0 - 2.5, z1 - 1.5)];
    c.fillStyle = 'rgba(56,52,70,.25)'; c.beginPath(); c.moveTo(...sombra[0]); for (const q of sombra.slice(1)) c.lineTo(...q); c.fill();
    const tiras = 10, iw = img.width / tiras;
    for (let i = 0; i < tiras; i++) { // en tiras finas: cada una es casi plana y juntas dan la perspectiva
      const za = z1 + (z0 - z1) * i / tiras, zb = z1 + (z0 - z1) * (i + 1) / tiras, a = pt(X, h1, za), b = pt(X, h1, zb), d = pt(X, h0, za);
      c.save(); c.setTransform((b[0] - a[0]) * D / iw, (b[1] - a[1]) * D / iw, (d[0] - a[0]) * D / img.height, (d[1] - a[1]) * D / img.height, a[0] * D, a[1] * D);
      c.imageSmoothingEnabled = true; c.drawImage(img, i * iw, 0, iw + 0.6, img.height, 0, 0, iw + 0.6, img.height); c.restore();
    }
    c.imageSmoothingEnabled = false;
  }
  // Un casillero abierto (u: 0 cerrado → 1 abierto del todo): el hueco oscuro con un estante y cosas, y la puerta que gira
  // hacia la sala sobre la bisagra del fondo.
  _casilleroAbierto(c, L, u) {
    const K = CASILLERO, lado = L.lado, XF = L.X, H = K.alto, P = (X, h, Z) => { const p = proy(X, h, Z); return [p.x, p.y]; }, lw = 1 / this.SD;
    const quad = (pts, fill, stroke = MUEBLE.borde) => { c.beginPath(); c.moveTo(...pts[0]); for (const q of pts.slice(1)) c.lineTo(...q); c.closePath(); if (fill) { c.fillStyle = fill; c.fill(); } if (stroke) { c.strokeStyle = stroke; c.lineWidth = lw; c.stroke(); } };
    const plano = (X, za, zb, ha, hb) => [P(X, ha, za), P(X, ha, zb), P(X, hb, zb), P(X, hb, za)];
    const za = L.z0 + 0.5, zb = L.z1 - 0.5;
    quad(plano(XF, za, zb, 2.2, H - 1.2), '#1f2431');
    quad(plano(XF + lado * 6, za + 0.6, zb - 0.6, 3, H - 2), '#2c3344', null);                          // fondo del casillero
    quad(plano(XF + lado * 3, za, zb, 29, 29.8), '#9aa3b0', null);                                       // estante
    const b = P(XF + lado * 2, 31.2, L.zc); c.fillStyle = '#f3d34a'; c.fillRect(b[0] - 1.6, b[1] - 0.8, 3.2, 1.1);   // banana
    const t = P(XF + lado * 2, 33, L.zc + 2); c.fillStyle = '#d0342b'; c.fillRect(t[0] - 0.8, t[1] - 1.4, 1.5, 1.8); // taza
    const a = u * 1.75, w = zb - za, ex = XF - lado * w * Math.sin(a), ez = zb - w * Math.cos(a);   // puerta: bisagra en zb
    quad([P(XF, 2.2, zb), P(ex, 2.2, ez), P(ex, H - 1.2, ez), P(XF, H - 1.2, zb)], lado > 0 ? '#86afd2' : '#6f95ba');
    c.strokeStyle = '#2c3448'; c.lineWidth = lw; c.beginPath();
    for (const h of [H - 4.5, H - 6.3, H - 8.1]) { const f = q => [XF + (ex - XF) * q, zb + (ez - zb) * q]; const [x1, z1] = f(0.22), [x2, z2] = f(0.78); c.moveTo(...P(x1, h, z1)); c.lineTo(...P(x2, h, z2)); }
    c.stroke();
  }
  // El retrato (de frente, sin perspectiva): marco de madera con biseles iluminados, fondo verde agua y un mono de pie
  // con una banana (el títere horneado). Se arma una vez, cuando el títere ya cargó.
  _retrato() {
    if (this._ret) return this._ret;
    if (!TIT.listo) return null;
    const f = cuadro('chimpance/caminar/frente', 0); if (!hayCuadro(f)) return null;
    const w = 120, h = 150, cv = document.createElement('canvas'); cv.width = w; cv.height = h; const c = cv.getContext('2d');
    const m = 12, tri = (pts, col) => { c.fillStyle = col; c.beginPath(); c.moveTo(...pts[0]); for (const q of pts.slice(1)) c.lineTo(...q); c.fill(); };
    tri([[0, 0], [w, 0], [w - m, m], [m, m]], '#b98a5c'); tri([[0, 0], [m, m], [m, h - m], [0, h]], '#a57a52');      // biseles con luz
    tri([[w, 0], [w, h], [w - m, h - m], [w - m, m]], '#6e4a2c'); tri([[0, h], [m, h - m], [w - m, h - m], [w, h]], '#5e3f25');
    c.strokeStyle = '#d6a978'; c.lineWidth = 2; c.strokeRect(m - 3, m - 3, w - 2 * m + 6, h - 2 * m + 6);
    let g = c.createLinearGradient(m, m, w - m, h - m); g.addColorStop(0, '#6cc0b3'); g.addColorStop(1, '#2a6862');
    c.fillStyle = g; c.fillRect(m, m, w - 2 * m, h - 2 * m);
    g = c.createRadialGradient(w / 2, h * 0.45, 4, w / 2, h * 0.45, 60); g.addColorStop(0, 'rgba(255,240,190,.45)'); g.addColorStop(1, 'rgba(255,240,190,0)');
    c.fillStyle = g; c.fillRect(m, m, w - 2 * m, h - 2 * m);
    c.save(); c.beginPath(); c.rect(m, m, w - 2 * m, h - 2 * m); c.clip();
    dibujar(c, f, w / 2 - 4, h - m + 46, 1.25, false, false); // de medio cuerpo, como un retrato
    c.translate(w * 0.74, h * 0.66); c.rotate(-0.9); c.fillStyle = '#f3d34a'; c.strokeStyle = '#5a3d10'; c.lineWidth = 2;
    c.beginPath(); c.moveTo(-16, -5); c.quadraticCurveTo(0, 20, 18, -7); c.quadraticCurveTo(0, 7, -16, -5); c.fill(); c.stroke();
    c.fillStyle = '#5a3d10'; c.fillRect(-20, -8, 5, 5); c.restore();
    c.strokeStyle = '#3d2814'; c.lineWidth = 2; c.strokeRect(1, 1, w - 2, h - 2);
    c.fillStyle = '#e8c66a'; c.fillRect(w / 2 - 14, h - m + 3, 28, 6); // plaquita dorada
    return (this._ret = cv);
  }
  // Sombra suave (elipse con degradé) en coordenadas lógicas.
  _sombra(c, x, y, rx, ry, a) {
    c.save(); c.translate(x, y); c.scale(1, ry / rx);
    const g = c.createRadialGradient(0, 0, 0, 0, 0, rx);
    g.addColorStop(0, `rgba(28,36,52,${a})`); g.addColorStop(0.55, `rgba(28,36,52,${a * 0.6})`); g.addColorStop(1, 'rgba(28,36,52,0)');
    c.fillStyle = g; c.beginPath(); c.arc(0, 0, rx, 0, Math.PI * 2); c.fill(); c.restore();
  }
  // F10: piso con baldosas en perspectiva, brillo de la pantalla y textura (se dibuja una vez, en píxeles reales).
  _piso(c, D, y0) {
    const VX = 320, VY = HOR; // F10 (D49): el mismo punto de fuga que las mesas
    const g = c.createLinearGradient(0, y0, 0, H);
    g.addColorStop(0, '#97a3b5'); g.addColorStop(0.35, '#adb8c7'); g.addColorStop(1, '#c6cfdb');
    c.fillStyle = g; c.fillRect(0, y0, W, H - y0);
    // filas de baldosas: más juntas al fondo
    const T = PASO, ys = []; // baldosas de un lugar de lado: juntas alineadas con las filas de monos
    for (let Z = zFila(0) - T / 2 + T * Math.ceil((zDeY(y0) - zFila(0) + T / 2) / T); Z > zDeY(H + 20) - T; Z -= T) { const y = VY + CZ / Z; if (y > y0) ys.push(y); }
    ys.unshift(y0);
    const xs = []; for (let i = -20; i <= 20; i++) xs.push((i + 0.5) * T);   // en unidades del mundo, desde el pasillo
    const at = (bx, y) => VX + bx * (y - VY) * U / 100;
    let rnd = 7; const r = () => ((rnd = (rnd * 16807) % 2147483647) / 2147483647);
    for (let j = 0; j + 1 < ys.length; j++) for (let i = 0; i + 1 < xs.length; i++) {
      const ya = ys[j], yb = Math.min(H, ys[j + 1]);
      const v = ((i + j) & 1 ? 0.035 : -0.01) + (r() - 0.5) * 0.04;            // tablero apenas marcado + variación
      c.fillStyle = v > 0 ? `rgba(255,255,255,${v})` : `rgba(30,40,60,${-v})`;
      c.beginPath(); c.moveTo(at(xs[i], ya), ya); c.lineTo(at(xs[i + 1], ya), ya); c.lineTo(at(xs[i + 1], yb), yb); c.lineTo(at(xs[i], yb), yb); c.fill();
    }
    const lw = 1 / D;
    c.fillStyle = 'rgba(70,84,108,.45)'; for (const y of ys) c.fillRect(0, y, W, lw);          // juntas
    c.fillStyle = 'rgba(255,255,255,.35)'; for (const y of ys) c.fillRect(0, y + lw, W, lw);   // borde con luz
    c.strokeStyle = 'rgba(70,84,108,.4)'; c.lineWidth = lw;
    for (const bx of xs) { c.beginPath(); c.moveTo(at(bx, y0), y0); c.lineTo(at(bx, H), H); c.stroke(); }
    // pasillo central con canaleta de cables
    c.fillStyle = 'rgba(214,222,233,.55)';
    c.beginPath(); c.moveTo(at(-22, y0), y0); c.lineTo(at(22, y0), y0); c.lineTo(at(22, H), H); c.lineTo(at(-22, H), H); c.fill();
    for (const bx of [-5, 5]) { c.strokeStyle = 'rgba(60,72,96,.55)'; c.lineWidth = 1.2 * lw * D / 2; c.beginPath(); c.moveTo(at(bx, y0), y0); c.lineTo(at(bx, H), H); c.stroke(); }
    // reflejo de la pantalla y de los tubos de luz
    const rg = c.createLinearGradient(0, y0, 0, y0 + 70);
    rg.addColorStop(0, 'rgba(150,190,255,.16)'); rg.addColorStop(1, 'rgba(150,190,255,0)');
    c.fillStyle = rg; c.fillRect(30, y0, 440, 70);
    // textura: grano fino (en píxeles reales)
    c.save(); c.setTransform(1, 0, 0, 1, 0, 0);
    const Y0 = Math.round(y0 * D), w = c.canvas.width, h = c.canvas.height - Y0, im = c.getImageData(0, Y0, w, h), d = im.data;
    for (let i = 0; i < d.length; i += 4) { const n = (r() - 0.5) * 7; d[i] += n; d[i + 1] += n; d[i + 2] += n; }
    c.putImageData(im, 0, Y0); c.restore();
  }
  _banana(c, x, y) {
    const px = (dx, dy, col) => { c.fillStyle = col; c.fillRect(x + dx, y + dy, 1, 1); };
    for (const [dx, dy] of [[0,1],[1,2],[2,2],[3,2],[4,2],[5,1],[6,0],[1,1],[2,1],[3,1],[4,1],[5,0]]) px(dx, dy, '#f1d03a');
    px(0, 1, '#a7741c'); px(6, 0, '#7a5a14'); px(2, 3, '#c9a226'); px(3, 3, '#c9a226');
  }

  onEvents(events) {
    for (const e of events) { const m = this.mon[e.monkeyId]; m.last = e.t; m.phase ^= 1; }
  }

  slotAt(px, py) {
    for (let i = this.slots.length - 1; i >= 0; i--) {
      const s = this.slots[i], sz = CELL * s.k;
      if (px >= s.x && px < s.x + sz && py >= s.y && py < s.y + sz) return s.id;
    }
    return -1;
  }

  // Estado de dibujo de un mono según sus modificadores reales en el motor (F4: también los de los eventos).
  _activo(id, now) {
    const mods = this.engine.monkeys[id].mods; let st = null, from = 0, until = 0, best = 0;
    for (const x of mods) {
      if (x.from > now || now >= x.until) continue;
      const p = PRI[x.type] || 0; if (p > best) { best = p; st = x.type; from = x.from; until = x.until; }
    }
    return { st, from, until };
  }
  _state(id, now) {
    const { st, from, until } = this._activo(id, now);
    const m = this.mon[id], typing = now - m.last < ANIM_MS;
    switch (st) {
      case 'comer': return ['comer', Math.floor(now / 260) & 1];
      case 'avion': case 'papel': case 'rubik': case 'juego': return ['parado', 0]; // con el títere: poseDe (arte de prueba: quieto)
      case 'caminar': return ['vacio', 0];
      case 'roto': return now - from < EV.paignton.golpeMs ? ['enojado', now - from < EV.paignton.golpeMs / 2 ? 0 : 1] : ['roto', Math.floor(now / 700) & 1];
      case 'paignton': return ['enojado', typing ? m.phase : 0];
      case 'dormido': return ['dormir', Math.floor(now / 900) & 1];
      case 'grito': return ['gritar', Math.floor(now / 120) & 1];
      case 'shh': return ['parado', 0];
      case 'susto': return ['gritar', 1];
      case 'bostezo': { const u = (now - from) / (until - from); return ['estirarse', u > 0.3 && u < 0.85 ? 1 : 0]; } // F7: bosteza, se estira, baja             // F7: el "¡EY!" del jefe lo sobresalta
      case 'tos': return Math.floor((now - from) / 180) & 1 ? ['parado', 0] : ['gritar', 1]; // F7b: sacudones de tos
      // F11: el del Quijote teclea sin parar (más rápido que el resto) mientras le quedan letras; los vecinos, de pie, lo miran
      case 'quijote': return this.engine.monkeys[id].forced ? ['teclear', Math.floor(now / 80) % 4] : ['parado', 0];
      case 'mirar': return ['aplaudir', 0];
      case 'critico': return ['aplaudir', now - from < EV.critico.mirarMs ? 0 : Math.floor(now / 160) & 1];
      // F10: palabra buena: se da vuelta a mirar la pantalla (sentado, o de pie). Con el arte de sprites no hay pose
      // propia: la más parecida es quieto sentado y, de pie, la del que mira al del Quijote. El títere usa 'pantalla#n'.
      case 'pantalla': return ['parado', 0];
      case 'merienda': return ['comer', 0];                               // F10: con la banana en la mano (el jefe viene)
      case 'robado': return ['enojado', typing ? m.phase : 0];            // F10: le robaron la banana
      case 'pantallaPie': return ['aplaudir', 0];
      case 'bollo': return ['gritar', 1];
      case 'molestar': return now - from < MOLESTAR.shoutMs ? ['gritar', Math.floor(now / 120) & 1] : ['enojado', typing ? m.phase : 0];
    }
    return typing ? ['teclear', m.phase] : ['parado', 0];
  }

  // F10 (D46): pose del títere para el mono id: { a: animación (sin la especie), t: ms dentro de ella | i: cuadro }.
  // Mismos modificadores y prioridades que _state; las poses grupales usan un estilo por mono.
  _pose(id, now) {
    const { st, from, until } = this._activo(id, now), m = this.mon[id], t = now + desfase(id);
    const tc = this.tiros?.get(id); // terminó la banana: tira la cáscara por encima del hombro
    if (tc != null) { if (now - tc < TIRO_MS) return { a: 'tirarAtras', t: now - tc }; this.tiros.delete(id); }
    if (st === 'avion' || st === 'papel' || st === 'rubik' || st === 'juego') { const q = this.eventos?.poseDe(id, now); if (q) return q; }
    switch (st) {
      case 'comer': return { a: 'comer', t: Math.min(4799, (now - from) * 4800 / BANANA.eatMs) }; // mira, pela y come
      case 'merienda': return { a: 'comer', i: 0 };                                                // con la banana entera
      case 'caminar': return { a: 'vacio', i: 0 };
      case 'roto': { const d = now - from + ROMPER_PRE; return d < 2900 ? { a: 'romper', t: d } : { a: 'roto', t }; }
      case 'paignton': return until - now < ROMPER_PRE ? { a: 'romper', t: ROMPER_PRE - (until - now) } : { a: 'enojado', t };
      case 'dormido': return { a: 'dormir', t };
      case 'grito': return { a: 'gritar#' + estiloDe(id, 4), t };
      case 'shh': return { a: 'parado', t };
      case 'susto': return { a: 'gritar#0', i: 1 };
      case 'bostezo': return { a: 'estirarse', t: Math.min(2799, (now - from) / (until - from) * 2800) };
      case 'tos': return Math.floor((now - from) / 180) & 1 ? { a: 'enojado', i: 0 } : { a: 'gritar#3', i: 1 };
      case 'quijote': return this.engine.monkeys[id].forced ? { a: 'teclear', i: Math.floor(now / 80) & 1 } : { a: 'parado', t };
      case 'mirar': return { a: 'pantalla#1', t };                     // F11: de pie, señalan al del Quijote
      case 'critico': return now - from < EV.critico.mirarMs ? { a: 'pantalla#0', t } : { a: 'aplaudir#' + estiloDe(id, 4), t };
      case 'pantalla': return { a: 'pantalla#0', t };
      case 'pantallaPie': return { a: 'pantalla#' + (1 + (id & 1)), t };
      case 'robado': return { a: 'enojado', t };
      case 'bollo': return { a: 'gritar#3', i: 1 };
      case 'molestar': return now - from < MOLESTAR.shoutMs ? { a: 'gritar#' + estiloDe(id, 4), t } : { a: 'enojado', t };
    }
    return now - m.last < TECLEA_MS ? { a: 'teclear', i: m.phase } : { a: 'parado', t };
  }
  // Cuadro del atlas para el mono del lugar s (si la página de esa pose no llegó todavía, teclea).
  _cuadroMono(s, now) {
    const p = this._pose(s.id, now), esp = especie(s.variant), o = s.cara ? 'c' : 'e'; // de cara al pasillo o de espaldas
    let f = cuadro(p.a === 'vacio' ? o + '/vacio' : `${esp}/${o}/${p.a}`, p.t, p.i);
    if (!hayCuadro(f)) f = cuadro(`${esp}/${o}/teclear`, 0, this.mon[s.id].phase);
    return f;
  }
  _dibujarMono(c, s, now) {
    const D = this.SD, flip = this._flip(s), f = this._cuadroMono(s, now);
    const ax = s.ax * D, ay = s.ay * D, sc = U * s.k * D / TIT.meta.q.mono;
    const sh = inclinacion();
    dibujar(c, f, ax, ay, sc, flip, true, sh);
    this.cab[s.id] = { f, ax, ay, sc, flip, sh, q: TIT.meta.q.mono };
  }
  // F10 (D50): una cosa de la sala (horneada con la misma cámara que los monos); la pila de teclados según cuántos quedan.
  _dibujarObjeto(c, o, now) {
    let n = o.nombre;
    if (n === 'teclados') { const q = this.repuestos(o.X < 0 ? 0 : 1, now); if (!q) return; n += '#' + q; }
    const f = cuadro('obj/' + n, 0); if (!hayCuadro(f)) return;
    const p = proy(o.X, 0, o.Z), D = this.SD;
    dibujar(c, f, p.x * D, p.y * D, U * p.k * D / TIT.meta.q.mono, o.X > 0, true, inclinacion());
  }
  // F10 (D50): teclados de repuesto en la pila de cada lado (0 izquierda, 1 derecha): el jefe se lleva uno y al rato
  // alguien la vuelve a llenar (REPONE_MS después de cada uno que se llevó).
  repuestos(lado, now) { return Math.max(0, 4 - this.sacados[lado].filter(t => now - t < REPONE_MS).length); }
  sacarTeclado(lado, now) { this.sacados[lado].push(now); this.sacados[lado] = this.sacados[lado].filter(t => now - t < REPONE_MS); }
  // Punto de la cabeza del mono id en coordenadas lógicas (globos y ojos en el apagón); null si no hay títere.
  _cabeza(id) {
    const q = this.cab[id]; if (!q) return null;
    const h = cabeza(q.f, q.flip, q.sh), D = this.SD;
    return { x: (q.ax + h.x * q.sc) / D, y: (q.ay + h.y * q.sc) / D, r: 5.5 * q.q * q.sc / D, flip: q.flip };
  }

  // ¿Está oscuro? Durante el corte de luz y, al volver, un parpadeo.
  _isDark(now) {
    const d = this.eventos && this.eventos.dark;
    if (!d || now < d.from) return false;
    if (now < d.until) return true;
    const i = Math.floor((now - d.until) / 100);
    return i < FLICKER.length && FLICKER[i] === 1;
  }

  render(now) {
    const c = this.ctx, eng = this.engine, ev = this.eventos, D = this.SD, arte = ARTE.listo, tit = TIT.listo;
    c.setTransform(1, 0, 0, 1, 0, 0); c.drawImage(this.bg, 0, 0); nuevoCuadro();
    c.setTransform(D, 0, 0, D, 0, 0); c.imageSmoothingEnabled = false;
    this._decorado(c, now);
    for (const L of ev?.casillerosAbiertos?.(now) || []) this._casilleroAbierto(c, L.L, L.u);
    if (this.vuelan.length) { // las que ya cayeron quedan en el piso
      const quedan = [];
      for (const v of this.vuelan) if (now >= v.t1) this._pisarCascara(v.a); else quedan.push(v);
      this.vuelan = quedan;
    }
    for (const p of this.peels) this._peel(c, p.x, p.y, p.k);
    if (ev && tit) for (const o of ev.tirados) this._cosa(c, o.obj, o.x, o.y, o.k); // aviones, cubos y bollos en el piso
    // actores que caminan (jefe y monos del resbalón), ordenados por la altura de los pies
    const actors = [];
    if (this.boss) actors.push({ y: this.boss.y, draw: () => this._drawBoss(c, now) });
    if (ev) for (const w of ev.walkers) { const p = walkerPos(w, now); p.now = now; actors.push({ y: p.y, draw: () => this._drawWalker(c, w, p) }); }
    actors.sort((a, b) => a.y - b.y);
    let ai = 0;
    const labels = this.labels = [], rocks = [];
    for (const F of this.filas) {
      while (ai < actors.length && actors[ai].y < F.ay) actors[ai++].draw();
      for (const m of F.mesas) this._mesa(c, m);
      for (const { s, o } of F.cosas) {
      if (o) { if (tit) { c.setTransform(1, 0, 0, 1, 0, 0); this._dibujarObjeto(c, o, now); c.setTransform(D, 0, 0, D, 0, 0); } continue; }
      const [st, fr] = this._state(s.id, now);
      this.drawn[s.id] = st;
      if (tit) { // F10 (D46): el títere horneado, en píxeles reales
        c.setTransform(1, 0, 0, 1, 0, 0); this._dibujarMono(c, s, now); c.setTransform(D, 0, 0, D, 0, 0);
      } else { this.cab[s.id] = null; if (!TIT.cargando) drawSprite(c, s.variant, st, fr, s.x, s.y, s.k); } // mientras baja el títere, sin el arte de prueba
      const m = eng.monkeys[s.id];
      if (m.mods.length) {
        if (m.rate !== m.baseRate * (eng.speed || 1) && m.mods.some(x => x.from <= now && now < x.until && !NO_LABEL.has(x.type))) labels.push(s);
        const r = m.mods.find(x => (x.type === 'roto' && now - x.from < EV.paignton.golpeMs && now >= x.from) || (x.type === 'paignton' && x.until - now < 1200 && now >= x.from));
        if (r) rocks.push({ s, x: r, now });
      }
    } }
    while (ai < actors.length) actors[ai++].draw();
    if (!tit) for (const r of rocks) this._rock(c, r.s, r.x, now); // con el títere, rompe el teclado a golpes ('romper')
    if (ev && tit) { for (const p of ev.props) if (p.kind === 'imprime') this._imprime(c, p, now); for (const q of ev.cojines?.() || []) this._cojin(c, q); }
    for (const v of this.vuelan) if (now >= v.t0) this._cascaraVuela(c, v, now);
    if (ev && tit) for (const p of ev.props) if (p.kind === 'vuela' && now >= p.t0) this._vuela(c, p, now);
    if (ev) for (const p of ev.props) if (p.kind === 'bollo') { const b = bolloPos(p, now); drawProp(c, 'bollo', b.frame, Math.round(b.x - 8 * b.k), Math.round(b.y - 8 * b.k), b.k); }
    const dark = this.dark = this._isDark(now);
    if (dark) {
      c.fillStyle = '#05070c'; c.fillRect(MONITOR.x + 4, 2, 436, 89); c.fillRect(MONITOR.x + 3, 93, 438, 11); // la pantalla se apaga
      c.fillStyle = 'rgba(2,4,9,.94)'; c.fillRect(0, 0, W, H);
      for (const s of this.slots) {
        const st = this.drawn[s.id]; if (st === 'vacio' || st === 'dormir') continue;
        if (TIT.listo && !s.cara) continue; // de espaldas: no se le ven los ojos
        const parpadea = ((s.id * 7919 + Math.floor(now / 160)) % 19) === 0;
        const h = this._cabeza(s.id);
        if (h) { // F10: los dos ojos, del lado de la cara (el de adelante más brillante)
          if (parpadea) continue;
          const r = Math.max(0.7, 0.5 * s.k), dir = h.flip ? -1 : 1, ex = h.x + dir * h.r * 0.55, ey = h.y - h.r * 0.12;
          c.fillStyle = '#fff7c2'; c.fillRect(ex - r / 2, ey - r / 2, r, r); c.globalAlpha = 0.5; c.fillRect(ex - dir * 1.1 * s.k - r / 2, ey - r / 2, r, r); c.globalAlpha = 1;
        } else drawProp(c, 'ojos', parpadea ? 1 : 0, s.x, s.y, s.k);
      }
    }
    const hm = this.hoverMonkey;
    if (hm >= 0 && !dark) {
      const s = this.slots[hm], sz = CELL * s.k;
      c.strokeStyle = this.toolHover ? '#ff9f43' : '#ffe14d'; c.lineWidth = 1; c.strokeRect(s.x - 0.5, s.y - 0.5, sz + 1, sz + 1);
    }
    this.renderText(now);
  }

  // F5: capa de texto (VGA en píxeles reales): pantalla grande, hallazgos, cartel, multiplicadores y globos.
  renderText(now) {
    const c = this.hc; if (!c) return;
    const D = this.D, f = this.f, eng = this.engine, ev = this.eventos, cw = GW * f;
    c.clearRect(0, 0, this.hud.width, this.hud.height);
    if (!this.dark) {
      const tint = ev ? ev.tintas(now) : null, g = this.screen.g;
      this.screen.quijote = ev && ev.quijotePantalla ? ev.quijotePantalla() : null; // F11: el Quijote, grande en la pantalla
      c.drawImage(this.screen.update(this.hoverCell, now, tint, ev ? ev.ver : 0), g.x0, g.y0);
      c.drawImage(this._vidrio(g, f), g.x0, g.y0);
      if (this.strip) { const s = this.strip; c.drawImage(s.update(now, this.screen.frozen), s.x0, s.y0); }
      // multiplicador de ritmo real sobre cada mono con modificadores (sale del motor; la velocidad global no cuenta)
      for (const s of this.labels || []) {
        const m = eng.monkeys[s.id], ref = m.baseRate * (eng.speed || 1), mul = m.rate / ref, sz = CELL * s.k;
        const txt = mul === 0 ? '0' : 'x' + (Math.round(mul * 100) / 100).toString().replace('.', ',');
        const types = new Set(m.mods.filter(x => x.from <= now && now < x.until).map(x => x.type));
        const col = types.has('molestar') ? '#ff6b5b' : types.has('banana') || types.has('comer') ? PAL.banana : types.has('roto') || types.has('paignton') ? PAL.naranja : PAL.azul;
        const h = this._cabeza(s.id), w = txt.length * cw; // F10 (D46): con el títere, arriba de la cabeza
        const x = Math.round((h ? h.x : s.x + sz / 2) * D - w / 2), y = Math.max(0, h ? Math.round((h.y - h.r * 1.15) * D) - GH * f : Math.round(s.y * D) - (s.k === 1 ? GH * f - 2 * f : GH * f + f));
        c.fillStyle = 'rgba(15,20,27,.8)'; c.fillRect(x - f, y, w + 2 * f, GH * f);
        drawText(c, txt, x, y, col, f);
      }
    }
    if (ev) this._drawBubbles(c, ev, now);
  }

  // Vidrio del monitor: líneas de barrido, reflejo en diagonal (luz de arriba a la izquierda) y bordes más oscuros.
  _vidrio(g, f) {
    const key = g.w + 'x' + g.h + 'x' + f;
    if (this._vid && this._vid.key === key) return this._vid.cv;
    const cv = document.createElement('canvas'); cv.width = g.w; cv.height = g.h; const c = cv.getContext('2d');
    c.fillStyle = 'rgba(0,0,0,.22)'; const p = Math.max(2, f * 2);
    for (let y = 0; y < g.h; y += p) c.fillRect(0, y + p - Math.max(1, f), g.w, Math.max(1, f));
    let gr = c.createLinearGradient(0, 0, g.w * 0.45, g.h * 1.4);
    gr.addColorStop(0, 'rgba(220,255,230,.10)'); gr.addColorStop(0.35, 'rgba(220,255,230,.04)'); gr.addColorStop(0.36, 'rgba(220,255,230,0)'); gr.addColorStop(1, 'rgba(220,255,230,0)');
    c.fillStyle = gr; c.fillRect(0, 0, g.w, g.h);
    gr = c.createRadialGradient(g.w / 2, g.h / 2, g.h * 0.4, g.w / 2, g.h / 2, g.w * 0.6);
    gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,0,0,.35)');
    c.fillStyle = gr; c.fillRect(0, 0, g.w, g.h);
    this._vid = { key, cv }; return cv;
  }

  _drawBoss(c, now) {
    const b = this.boss, ks = kSuave(b.y);
    if (TIT.listo && this._drawBossTitere(c, b, ks, now)) { /* F10 (D46): el jefe títere */ }
    else {
      const sz = CELL * b.k;
      c.fillStyle = 'rgba(40,50,70,.35)'; c.fillRect(Math.round(b.x - 5 * b.k), Math.round(b.y - b.k), 10 * b.k, 2 * b.k); // sombra
      drawSprite(c, BOSS, 'caminar', b.frame, Math.round(b.x - sz / 2), Math.round(b.y - sz), b.k);
    }
  }
  // F10 (D46): el jefe títere. Camina de frente, de espaldas o de costado según hacia dónde va (suavizado); parado:
  // reta al mono que fue a ver (mirándolo), come la banana robada o espera acomodándose el saco. false: falta la página.
  _drawBossTitere(c, b, ks, now) {
    const j = this._jv;
    if (j.px != null) { j.x = j.x * 0.85 + (b.x - j.px) * 0.15; j.y = j.y * 0.85 + (b.y - j.py) * 0.15; }
    j.px = b.x; j.py = b.y;
    if (!b.parado && (Math.abs(j.y) > 0.06 || Math.abs(j.x) > 0.06)) {
      j.dir = Math.abs(j.y) > Math.abs(j.x) * 0.8 ? (j.y > 0 ? 'frente' : 'espalda') : 'der';
      if (Math.abs(j.x) > 0.04) j.flip = j.x < 0;
    }
    if (b.comiendo) { if (j.come == null) j.come = now; } else j.come = null;
    let a, t = now, flip = j.flip;
    if (b.parado && b.comiendo) { a = 'jcomer'; t = (now - j.come) * COMER_JEFE / (EV.robo?.comerMs ?? 4000); }
    else if (b.accion === 'agarra') { a = 'jagarra'; flip = b.mira < b.x; }                        // F10 (D50): agarra el repuesto de la pila
    else if (b.accion === 'da' && b.visita != null) { a = 'jdar'; flip = this.center(b.visita).x < b.x; } // y se lo da al mono
    else if (b.parado && b.visita != null) { a = 'reta'; flip = this.center(b.visita).x < b.x; } // lo señala
    else if (b.parado) a = 'jparado';
    else a = (b.lleva ? 'llevar/' : b.accion === 'lleva' ? 'jteclado/' : 'jcaminar/') + j.dir;
    const f = cuadro('jefe/' + a, t);
    if (!hayCuadro(f)) return false;
    this._sombra(c, b.x, b.y, 7 * ks, 1.9 * ks, 0.45);
    this._sombra(c, b.x, b.y, 4 * ks, 1.0 * ks, 0.35);
    const D = this.SD, sc = U * ks * D / TIT.meta.q.jefe;
    c.setTransform(1, 0, 0, 1, 0, 0);
    dibujar(c, f, b.x * D, b.y * D, sc, flip, false);
    c.setTransform(D, 0, 0, D, 0, 0); c.imageSmoothingEnabled = false;
    return true;
  }
  _drawWalker(c, w, p) {
    const s = this.slots[w.id];
    // F10: tamaño continuo (sin saltos entre filas); el dibujo de 16 px se escala sin suavizar
    const ks = ARTE.listo ? kSuave(p.y) : p.k, sz = CELL * ks;
    if (p.estado === 'caminar') {
      if (ARTE.listo) this._sombra(c, p.x, p.y, 6 * ks, 1.6 * ks, 0.4);
      else { c.fillStyle = 'rgba(40,50,70,.35)'; c.fillRect(Math.round(p.x - 5 * p.k), Math.round(p.y - p.k), 10 * p.k, 2 * p.k); }
    }
    const v = w.variant ?? s.variant; // F11: el que se va y el nuevo tienen su pelaje
    if (TIT.listo) { // F10 (D46): el títere, de frente, de espaldas o de costado según hacia dónde camina
      const prev = this._wv.get(w) || { dir: 'frente', flip: false, x: p.x, y: p.y };
      const dx = p.x - prev.x, dy = p.y - prev.y;
      if (Math.hypot(dx, dy) > 0.05) { prev.dir = Math.abs(dy) > Math.abs(dx) * 0.8 ? (dy > 0 ? 'frente' : 'espalda') : 'der'; if (Math.abs(dx) > 0.03) prev.flip = dx < 0; }
      prev.x = p.x; prev.y = p.y; this._wv.set(w, prev);
      if (p.quieto) prev.dir = 'espalda'; // en la impresora o el casillero: de espaldas, mirándolo
      const f = cuadro(`${especie(v)}/${p.estado}/${p.estado === 'caido' ? 'frente' : prev.dir}`, p.estado === 'caido' ? p.now - (p.caeT ?? w.fallAt) : p.quieto ? 0 : p.now + desfase(w.id));
      if (hayCuadro(f)) {
        const D = this.SD; c.setTransform(1, 0, 0, 1, 0, 0);
        dibujar(c, f, p.x * D, p.y * D, U * ks * D / TIT.meta.q.mono, prev.flip, false);
        c.setTransform(D, 0, 0, D, 0, 0); c.imageSmoothingEnabled = false;
        if (w.lleva && p.now >= w.llevaDesde && p.estado !== 'caido') this._cosa(c, w.lleva, p.x + (prev.flip ? -4 : 4) * ks, p.y - 9 * ks, ks, prev.flip);
        return;
      }
    }
    if (ARTE.listo) {
      c.save(); c.translate(p.x - sz / 2, p.y - sz); c.scale(ks / Math.ceil(ks), ks / Math.ceil(ks));
      drawSprite(c, v, p.estado, p.frame, 0, 0, Math.ceil(ks)); c.restore();
    } else drawSprite(c, v, p.estado, p.frame, Math.round(p.x - sz / 2), Math.round(p.y - sz), p.k);
  }
  // Piedra de Paignton: la saca (último segundo de SSSS), la levanta y la baja sobre el teclado.
  _rock(c, s, mod, now) {
    const k = s.k; let cx, cy;
    if (ARTE.listo) { // F10: en el dibujo de perfil: junto a la mano, arriba de la cabeza, sobre el teclado
      const f = this._flip(s), p = mod.type === 'paignton' ? puntoMono(s, 108, 128, f) : now - mod.from < EV.paignton.golpeMs / 2 ? puntoMono(s, 120, 40, f) : puntoMono(s, 150, 112, f);
      return drawProp(c, 'piedra', 0, Math.round(p.x - 8 * k), Math.round(p.y - 8 * k), k);
    }
    if (mod.type === 'paignton') { cx = s.x + 1 * k; cy = s.y + 8 * k; }
    else if (now - mod.from < EV.paignton.golpeMs / 2) { cx = s.x + 7 * k; cy = s.y + 1 * k; }
    else { cx = s.x + 5 * k; cy = s.y + 8 * k; }
    drawProp(c, 'piedra', 0, Math.round(cx - 8 * k), Math.round(cy - 8 * k), k);
  }
  _anchor(ev, who, now) {
    const suave = TIT.listo || ARTE.listo;
    if (who === 'jefe') { const b = this.boss; if (!b) return null; const ks = suave ? kSuave(b.y) : b.k; return { x: b.x - 2 * ks, y: b.y - (TIT.listo ? 26 : ARTE.listo ? 18 : 15) * ks, k: ks }; }
    if (typeof who === 'object') { const p = walkerPos(who.walker, now), ks = suave ? kSuave(p.y) : p.k; return { x: p.x - 3 * ks, y: p.y - (TIT.listo ? 22 : 15) * ks, k: ks }; }
    const s = this.slots[who], h = this._cabeza(who);
    if (h) return { x: h.x - 3 * s.k, y: h.y - h.r * 0.9, k: s.k }; // F10 (D46): arriba de la cabeza del títere
    return { x: s.x + 3 * s.k, y: s.y + (this.drawn[who] === 'dormir' ? 4 : 1) * s.k, k: s.k };
  }
  // Globos de historieta (js/globos.js): del tamaño de la profundidad del que habla; si se pisan, el de más atrás sube.
  _drawBubbles(c, ev, now) {
    const D = this.D, puestos = [], lista = [];
    for (const b of ev.bubbles) {
      if (now < b.from) continue;
      const a = this._anchor(ev, b.who, now); if (a) lista.push({ b, a });
    }
    lista.sort((p, q) => q.a.y - p.a.y); // los de adelante primero: se quedan en su lugar
    c.imageSmoothingEnabled = false;
    for (const { b, a } of lista) {
      const g = armarGlobo(b.text, b.kind), s = escalaGlobo(a.k ?? 1, D), { e, a: alfa } = popGlobo(now - b.from, b.until - now);
      const w = g.w * s, h = g.h * s, ax = a.x * D, ay = a.y * D;
      let x = Math.round(ax - g.tx * s), y = Math.round(ay - g.ty * s);
      x = Math.max(0, Math.min(this.hud.width - w, x));
      for (let i = 0; i < 6; i++) { const o = puestos.find(r => x < r.x + r.w && r.x < x + w && y < r.y + r.h && r.y < y + h); if (!o) break; y = o.y - h + 2 * s; }
      y = Math.max(0, y); puestos.push({ x, y, w, h });
      const tipX = x + g.tx * s, tipY = y + g.ty * s; // el rebote crece desde la punta de la colita
      c.globalAlpha = alfa;
      c.drawImage(g.cv, Math.round(tipX - g.tx * s * e), Math.round(tipY - g.ty * s * e), Math.round(w * e), Math.round(h * e));
    }
    c.globalAlpha = 1;
  }
  // Una cosa tirada (horneada como 'obj/<obj>Piso') con su base en (x, y) del piso, al tamaño de la profundidad k.
  _cosa(c, obj, x, y, k, flip = false) {
    const f = cuadro('obj/' + obj + 'Piso', 0); if (!hayCuadro(f)) return;
    const D = this.SD; c.setTransform(1, 0, 0, 1, 0, 0);
    dibujar(c, f, x * D, y * D, U * k * D / TIT.meta.q.mono, flip, false);
    c.setTransform(D, 0, 0, D, 0, 0); c.imageSmoothingEnabled = false;
  }
  // Algo que vuela (eventos.js: _vuela): de la mano del que tira a la cabeza del otro (o al piso) en arco; si pegó, cae.
  _vuela(c, p, now) {
    const pto = id => { const h = this._cabeza(id), s = this.slots[id]; return h ? { x: h.x, y: h.y, k: s.k } : { ...this.center(id), k: s.k }; };
    const a = typeof p.de === 'number' ? pto(p.de) : p.de, b = typeof p.a === 'number' ? pto(p.a) : p.a;
    let x, y, k;
    if (now < p.t1) { const u = (now - p.t0) / (p.t1 - p.t0), alto = 10 + Math.hypot(b.x - a.x, b.y - a.y) * 0.25;
      x = a.x + (b.x - a.x) * u; y = a.y + (b.y - a.y) * u - alto * 4 * u * (1 - u); k = a.k + (b.k - a.k) * u; }
    else { const u = Math.min(1, (now - p.t1) / Math.max(1, p.t2 - p.t1)); x = b.x + (p.piso.x - b.x) * u; y = b.y + (p.piso.y - b.y) * u * u; k = b.k + (p.piso.k - b.k) * u; }
    this._cosa(c, p.obj, x, y, k, b.x < a.x);
  }
  // La hoja que sale de la impresora (de a poco; trabada, tiembla a medio salir) y la luz: verde, o roja si se trabó.
  _imprime(c, p, now) {
    const o = p.o, h = MESA.h, trab = p.trabada != null, u = trab ? 0.45 : Math.min(1, (now - p.t0) / (p.t1 - p.t0)), sh = trab ? Math.sin(now / 25) * 0.4 : 0;
    const q = (dx, y, dz) => proy(o.X + p.dir * dx, h + y, o.Z + dz);
    const a = q(4.7 + u * 4.6 + sh, 1.6, -2.4), b = q(4.7 + u * 4.6 + sh, 1.6, 2.4), d0 = q(4.7, 2.4, 2.4), d1 = q(4.7, 2.4, -2.4);
    c.fillStyle = '#f3f2ec'; c.strokeStyle = MUEBLE.borde; c.lineWidth = 0.5;
    c.beginPath(); c.moveTo(d1.x, d1.y); c.lineTo(a.x, a.y); c.lineTo(b.x, b.y); c.lineTo(d0.x, d0.y); c.closePath(); c.fill(); c.stroke();
    if (u > 0.3) { c.fillStyle = '#8a92a0'; for (let i = 1; i < 4; i++) { const m = (i / 4) * u; const l = q(4.7 + m * 4.6, 1.95, -1.6), r = q(4.7 + m * 4.6, 1.95, 1.2); c.fillRect(Math.min(l.x, r.x), l.y, Math.abs(r.x - l.x), 0.4); } }
    const led = q(2.6, 5.75, 1.2), on = trab ? Math.floor(now / 180) & 1 : Math.floor(now / 400) & 1;
    c.fillStyle = trab ? (on ? '#ff3b30' : '#6b1a16') : on ? '#7dff9e' : '#2f8a4a';
    c.beginPath(); c.arc(led.x, led.y, Math.max(0.6, 0.5 * led.k), 0, Math.PI * 2); c.fill();
  }
  // Almohadón pedorro sobre la silla vacía del mono (lo puso el vecino).
  _cojin(c, q) {
    const s = this.slots[q.id], pc = proy(s.wx - s.mira * 1.5, 9.4, s.wz);
    this._cosa(c, 'pedorro', pc.x, pc.y, s.k, s.mira < 0);
  }
  _cascaraVuela(c, v, now) {
    const u = Math.min(1, (now - v.t0) / (v.t1 - v.t0)), x = v.de.x + (v.a.x - v.de.x) * u, y = v.de.y + (v.a.y - v.de.y) * u - v.alto * 4 * u * (1 - u);
    const im = ARTE.cascaraVuela, k = v.k0;
    if (!im) { this._peel(c, x - 3.5 * k, y - 2 * k, k); return; }
    const w = 5.5 * k, h = w * im.height / im.width;
    c.save(); c.translate(x, y - h / 2); c.rotate(v.giro * u * Math.PI * 2.5); c.drawImage(im, -w / 2, -h / 2, w, h); c.restore();
  }
  _peel(c, x, y, k) {
    const im = ARTE.cascara;
    if (im) { const w = 7 * k, h = w * im.height / im.width; c.drawImage(im, Math.round(x + 3.5 * k - w / 2), Math.round(y + 3 * k - h), Math.round(w), Math.round(h)); return; }
    const px = (dx, dy, col) => { c.fillStyle = col; c.fillRect(x + dx * k, y + dy * k, k, k); };
    for (const [dx, dy] of [[0, 1], [1, 0], [2, 1], [3, 1], [4, 1], [5, 0], [6, 1], [1, 2], [2, 2], [3, 2], [4, 2], [5, 2]]) px(dx, dy, '#e2c13a');
    px(3, 1, '#7a5a14'); px(0, 1, '#9b7b1f'); px(6, 1, '#9b7b1f'); px(2, 2, '#b99a1f');
  }
}

