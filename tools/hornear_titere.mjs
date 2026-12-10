// Hornea el mono títere 3D (js/titere3d.js) en atlas para la sala: rasterizar en vivo cuesta 7–14 ms por cuadro,
// así que se hace una vez acá y la página carga imágenes (como antes con assets/arte/).
//   node tools/hornear_titere.mjs            → assets/titere/*.webp + titere.json
//   node tools/hornear_titere.mjs --png      → deja también los PNG (para mirar)
// Cada animación se muestrea a paso fijo; los cuadros iguales se guardan una sola vez (la animación es una lista de
// índices). Páginas: «base» (teclear, parado, vacío: lo que se ve al entrar, carga primero), «jefe» y «resto».
// Los del lado derecho del pasillo son el espejo de los del izquierdo (se da vuelta al dibujar).
import { writeFileSync, mkdirSync, rmSync, readdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { deflateSync, crc32 } from 'node:zlib';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

globalThis.ImageData = class { constructor(data, width, height) { Object.assign(this, { data, width, height }); } };
const { puesto, jefe, objeto, rescate, OBJETOS3D, rasterizar, encuadre, aPantalla, CAM, ESPECIES } = await import('../js/titere3d.js');
const { MESA: MESA_SALA } = await import('../js/sala.js');

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(root, 'assets', 'titere');
const PNG = process.argv.includes('--png');

// ---- qué se hornea ----
export const Q = { mono: 3, jefe: 4 };           // píxeles por unidad del títere (la escena escala desde acá)
export const YAW = { mesa: 18, pasillo: 0 };      // cámara: los de las mesas, un poco desde el pasillo; los que caminan, de frente
// F10 (D49): mesas largas con monos enfrentados. Cada mono se hornea sin su pedazo de mesa (la escena dibuja la mesa
// larga en perspectiva): 'c' mira hacia el pasillo (se le ve la cara), 'e' le da la espalda. Los de la derecha, en espejo.
const ORIENT = { c: 1, e: -1 };
const MUEBLE = new Set(['mesa']), QUITAR = new Set(['faldon', 'patas']); // la tapa tapa al mono (se rellena plana); faldón y patas, fuera
const ESP = Object.keys(ESPECIES);                // el orden es el de las variantes de la sala (0–5)
const rango = (t0, paso, n) => Array.from({ length: n }, (_, i) => t0 + i * paso);
// [nombre, pose, tiempos, opciones]; paso: ms entre muestras (la escena elige el cuadro con el reloj)
const MESA = [
  ['teclear', 'teclear', rango(0, 140, 2)],
  ['parado', 'parado', rango(0, 100, 52)],
  ['atento', 'atento', rango(0, 100, 36)], // el mouse encima: deja de teclear y mira a la cámara
  ['comer', 'comer', rango(0, 300, 16)],
  ...[0, 1, 2, 3].map(e => ['gritar#' + e, 'gritar#' + e, rango(0, 110, 2)]),
  ['enojado', 'enojado', rango(0, 76, 10)],
  ['dormir', 'dormir', rango(0, 225, 8)],
  ['estirarse', 'estirarse', rango(0, 200, 14)],
  ['aplaudir#0', 'aplaudir#0', rango(0, 170, 2)],
  ['aplaudir#1', 'aplaudir#1', rango(0, 150, 2)],
  ['aplaudir#2', 'aplaudir#2', rango(0, 20, 260)],
  ['aplaudir#3', 'aplaudir#3', rango(0, 65, 8)],
  ['pantalla#0', 'pantalla#0', rango(0, 100, 30)],
  ['pantalla#1', 'pantalla#1', rango(0, 130, 23)],
  ['pantalla#2', 'pantalla#2', rango(0, 250, 12)],
  ['romper', 'romper', rango(0, 70, 42)],
  ['roto', 'roto', rango(0, 175, 8)],
  // tira la cáscara de la banana por encima del hombro; tira un avión, un cubo o un bollo; dobla la hoja (#n dobleces:
  // cuadro 0 la sostiene, 1 aprieta el doblez); forcejea con el octavo; gira el cubo de Rubik y festeja si lo arma
  ['tirarAtras', 'tirarAtras', rango(0, 50, 14)],
  ...['avion', 'rubik', 'bollo', 'pollo'].map(o => ['tirar#' + o, 'tirar#' + o, rango(0, 80, 10)]),
  ...[0, 1, 2, 3, 4, 5, 6, 7].map(n => ['doblar#' + n, 'doblar#' + n, [0, 350]]),
  ['forcejear', 'forcejear', rango(0, 90, 2)],
  ['rubik', 'rubik', rango(0, 160, 8)],
  ['rubikArmado', 'rubikArmado', rango(0, 150, 2)],
  ['pollo', 'pollo', rango(0, 150, 4)],
  ['desmayo', 'desmayo', rango(0, 225, 3)], // se desmaya sobre el teclado (el último cuadro queda quieto)
];
const BASE = new Set(['teclear', 'parado', 'atento']);
// los que caminan (resbalón, Quijote): por el pasillo, de frente, de espaldas o de costado
const DIRS = { frente: 90, espalda: -90, der: 0 };
const PIE = [['caminar', 'caminar', rango(0, 70, 8), Object.keys(DIRS)], ['caido', 'caido', rango(0, 100, 24), ['frente']]];
const JEFE = [
  ...Object.keys(DIRS).map(d => ['jcaminar/' + d, 'jcaminar', rango(0, 77.5, 8), { dir: d }]),
  ...Object.keys(DIRS).map(d => ['llevar/' + d, 'llevar', rango(0, 60, 8), { dir: d }]),
  ['jparado', 'jparado', rango(0, 100, 26), { dir: 55 }],
  ['reta', 'reta', rango(0, 450, 2), { dir: 'der' }],
  ['jcomer', 'jcomer#1', rango(0, 360, 14), { dir: 40 }],
  ...Object.keys(DIRS).map(d => ['jteclado/' + d, 'jteclado', rango(0, 77.5, 8), { dir: d }]), // F10 (D50): repone un teclado
  ['jdar', 'jdar#0', [0], { dir: 'der' }], ['jagarra', 'jdar#1', [0], { dir: 'der' }],
  // F12: se resbala con una cáscara: en el piso mareado, se levanta (900 ms) y ruge con los brazos arriba
  ['jreverencia', 'jreverencia', rango(0, 200, 9), { dir: 55 }], // F18b: reverencia al virrey
  ['jcaido', 'jcaido', rango(0, 100, 24), { dir: 'der' }], ['jlevanta', 'jlevanta', rango(0, 150, 7), { dir: 'der' }], ['jruge', 'jruge', rango(0, 90, 20), { dir: 55 }],
];
// F10 (D50): cosas de la sala; las de las mesas de insumos se hornean apoyadas a la altura de la mesa
const SOBRE_MESA = new Set(['teclados', 'resma', 'impresora', 'rubik', 'avion', 'laptop']);

// ---- rasterizado de un cuadro: recorta lo transparente y guarda dónde cae el ancla y la cabeza ----
// separar: los monos de las mesas salen en dos capas, arriba y abajo (lo que queda debajo de la tapa: piernas, pies); la
// sala dibuja abajo, la mesa en su perspectiva y arriba. Devuelve [arriba, abajo] (abajo: null si no tiene nada).
// Qué va en la capa de abajo (la que la mesa de la sala tapa por su borde). La cámara de la sala está en el medio:
// - separar.cara (los que miran al pasillo): su mesa queda entre ellos y la cámara, así que tapa todo lo que está más
//   bajo que la tapa (piernas, cadera, silla), aunque no esté justo debajo;
// - los de espaldas quedan entre la cámara y su mesa: solo va abajo lo que está debajo de la tapa (de 11 en adelante).
function cuadro(L, q, ancla, ocultar = null, separar = false) {
  const marco = L.mesaMarco;
  if (ocultar) L = Object.assign(L.filter(p => !QUITAR.has(p.g) && !(separar && p.g === 'mesa')), { cabeza: L.cabeza });
  const v = encuadre(L, 1.5);
  if (separar && marco) {
    const { base, F } = marco, debajo = P => P[1] < MESA_SALA.h && (separar.cara || (P[0] - base[0]) * F[0] + (P[2] - base[2]) * F[2] > MESA_SALA.desde - 0.2);
    const [a, b] = rasterizar(L, v, q, [], null, debajo), ab = recorte(b, v, q, ancla, null);
    return [recorte(a, v, q, ancla, L.cabeza), ab.vacio ? null : ab];
  }
  return recorte(rasterizar(L, v, q, [], ocultar), v, q, ancla, L.cabeza);
}
function recorte(img, v, q, ancla, cabeza) {
  const { width: W, height: H, data: d } = img;
  let x0 = W, y0 = H, x1 = -1, y1 = -1;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (d[(y * W + x) * 4 + 3]) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  const vacio = x1 < 0;
  if (vacio) { x0 = y0 = 0; x1 = y1 = 0; }
  const w = x1 - x0 + 1, h = y1 - y0 + 1, px = Buffer.alloc(w * h * 4);
  for (let y = 0; y < h; y++) px.set(d.subarray(((y + y0) * W + x0) * 4, ((y + y0) * W + x1 + 1) * 4), y * w * 4);
  const [ax, ay] = aPantalla(ancla), org = [(v.x0 - ax) * q + x0, (v.y0 - ay) * q + y0];
  const cab = cabeza ? aPantalla(cabeza).map((c, i) => Math.round((c - [ax, ay][i]) * q * 10) / 10) : null;
  return { w, h, px, ox: Math.round(org[0]), oy: Math.round(org[1]), cab, vacio };
}

const cuadros = [], porHash = new Map(), anims = {};
function agregar(grupo, c, sal = '') {
  const k = createHash('sha1').update(c.px).update(`${c.w},${c.h},${c.ox},${c.oy}|${sal}`).digest('hex');
  if (porHash.has(k)) return porHash.get(k);
  cuadros.push({ ...c, grupo }); porHash.set(k, cuadros.length - 1); return cuadros.length - 1;
}
const bajo = {}; // cuadro de arriba → su capa de abajo (los monos de las mesas)
function anim(nombre, grupo, tiempos, hacer, q, ancla, ocultar = null, separar = false) {
  const seq = tiempos.map(t => {
    const c = cuadro(hacer(t), q, ancla, ocultar, separar);
    if (!Array.isArray(c)) return agregar(grupo, c);
    // la capa de arriba sólo se reusa si también coincide la de abajo (en «romper» el torso queda quieto y las piernas patean)
    if (!c[1]) return agregar(grupo, c[0]);
    const b = agregar(grupo, c[1]), f = agregar(grupo, c[0], 'b' + b); bajo[f] = b;
    return f;
  });
  anims[nombre] = { paso: tiempos.length > 1 ? tiempos[1] - tiempos[0] : 0, seq };
}

const t0 = Date.now();
// en la mesa: el ancla es el lugar del mono en el piso (la mesa empieza 11 unidades adelante)
const ANCLA_MESA = [0, 0, 0];
CAM.yaw = YAW.mesa;
for (const [o, mira] of Object.entries(ORIENT)) {
  anim(`${o}/vacio`, 'base', [0], t => puesto('chimpance', 'vacio', t, { mira }), Q.mono, ANCLA_MESA, MUEBLE, { cara: o === 'c' });
  for (const e of ESP) for (const [n, p, ts] of MESA) anim(`${e}/${o}/${n}`, BASE.has(n) ? 'base' : 'resto', ts, t => puesto(e, p, t, { mira }), Q.mono, ANCLA_MESA, MUEBLE, { cara: o === 'c' }); // en dos capas: la mesa de la sala tapa las piernas por su borde
}
for (const o of OBJETOS3D) anim('obj/' + o, 'jefe', [0], () => objeto(o, SOBRE_MESA.has(o.split('#')[0]) ? MESA_SALA.h : 0), Q.mono, [0, 0, 0]);
console.log('mesa:', cuadros.length, 'cuadros', ((Date.now() - t0) / 1000).toFixed(1), 's');
CAM.yaw = YAW.pasillo;
for (const e of ESP) for (const [n, p, ts, ds] of PIE) for (const d of ds) { const ang = DIRS[d];
  anim(`${e}/${n}/${d}`, 'resto', ts, t => puesto(e, p, t, { ang, cabeza: d === 'der' ? 0.45 : 0, mesa: false }), Q.mono, [0, 0, 0]); }
// Rescate (desmayo): los médicos con la camilla corriendo (vacía o con el mono: ahí es un hueco), parados mientras lo
// cargan, y la camilla que se les cae; el mono acostado de cada especie va en otra capa que encaja (titere3d.js: rescate)
for (const d of Object.keys(DIRS)) {
  for (const capa of ['vacia', 'llena']) anim(`rescate/${capa}/${d}`, 'resto', rango(0, 105, 4), t => rescate(capa, t, { dir: d }), Q.mono, [0, 0, 0]);
  for (const capa of ['vaciaq', 'llenaq']) anim(`rescate/${capa}/${d}`, 'resto', [0], t => rescate(capa, t, { dir: d }), Q.mono, [0, 0, 0]);
  anim(`rescate/cae/${d}`, 'resto', rango(0, 130, 3), t => rescate('cae', t, { dir: d }), Q.mono, [0, 0, 0]);
  for (const e of ESP) anim(`${e}/acostado/${d}`, 'resto', [0], t => rescate('mono', t, { dir: d, esp: e }), Q.mono, [0, 0, 0]);
}
for (const [n, p, ts, o] of JEFE) anim('jefe/' + n, 'jefe', ts, t => jefe(p, t, o), Q.jefe, [0, 0, 0]);
// El barrendero (enterito azul, gorra y escoba): camina en las tres direcciones y barre de costado
for (const d of Object.keys(DIRS)) anim(`barrendero/caminar/${d}`, 'resto', rango(0, 70, 8), t => puesto('barrendero', 'bcaminar', t, { ang: DIRS[d], cabeza: d === 'der' ? 0.45 : 0, mesa: false }), Q.mono, [0, 0, 0]);
anim('barrendero/barre', 'resto', rango(0, 60, 10), t => puesto('barrendero', 'barrer', t, { ang: 0, cabeza: 0.45, mesa: false }), Q.mono, [0, 0, 0]);
// F18b (DISENO §10.1): capataz, mayordomo y virrey pasean por la sala (caminan en las tres direcciones) y tienen su pose
// de parado (vigila con la vara / asiente apoyado en el bastón / saluda apoyado en el bastón); también los usa el «?».
const RECLUTA = { capataz: ['ccaminar', 600, 'anota', 120, 20], mayordomo: ['mcaminar', 700, 'mparado', 150, 20], virrey: ['vcaminar', 1000, 'vparado', 160, 20],
  guardia: ['gcaminar', 800, 'gparado', 150, 23] }; // el guardia de la comitiva del virrey (parpadea cada 3,3 s)
for (const [r, [cam, per, par, paso, n]] of Object.entries(RECLUTA)) {
  for (const d of Object.keys(DIRS)) anim(`${r}/caminar/${d}`, 'resto', rango(0, per / 8, 8), t => puesto(r, cam, t, { ang: DIRS[d], cabeza: d === 'der' ? 0.45 : 0, mesa: false }), Q.mono, [0, 0, 0]);
  anim(`${r}/parado`, 'resto', rango(0, paso, n), t => puesto(r, par, t, { ang: 0, cabeza: 0.45, mesa: false }), Q.mono, [0, 0, 0]);
}
console.log('total:', cuadros.length, 'cuadros', ((Date.now() - t0) / 1000).toFixed(1), 's');

// ---- empaquetado en estantes (por grupo; páginas de hasta 2048 × 4096) ----
const PAD = 3, PW = 2048, PHMAX = 4096, paginas = [], ubic = new Array(cuadros.length);
for (const grupo of ['base', 'jefe', 'resto']) {
  const ids = cuadros.map((c, i) => i).filter(i => cuadros[i].grupo === grupo).sort((a, b) => cuadros[b].h - cuadros[a].h || cuadros[b].w - cuadros[a].w);
  let pg = null, x = 0, y = 0, fila = 0;
  const nueva = () => { pg = { grupo, w: PW, h: 0, items: [] }; paginas.push(pg); x = PAD; y = PAD; fila = 0; };
  nueva();
  for (const i of ids) {
    const c = cuadros[i];
    if (x + c.w + PAD > PW) { x = PAD; y += fila + PAD; fila = 0; }
    if (y + c.h + PAD > PHMAX) { nueva(); }
    pg.items.push(i); ubic[i] = [paginas.length - 1, x, y]; c.x = x; c.y = y;
    x += c.w + PAD; fila = Math.max(fila, c.h); pg.h = Math.max(pg.h, y + c.h + PAD);
  }
}
// ---- PNG mínimo (RGBA, filtro 0) y WebP sin pérdida con Pillow ----
function png(w, h, rgba) {
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) rgba.copy(raw, y * (w * 4 + 1) + 1, y * w * 4, (y + 1) * w * 4);
  const chunk = (tipo, datos) => { const b = Buffer.alloc(12 + datos.length); b.writeUInt32BE(datos.length, 0); b.write(tipo, 4, 'ascii'); datos.copy(b, 8); b.writeUInt32BE(crc32(Buffer.concat([Buffer.from(tipo, 'ascii'), datos])) >>> 0, 8 + datos.length); return b; };
  const ih = Buffer.alloc(13); ih.writeUInt32BE(w, 0); ih.writeUInt32BE(h, 4); ih[8] = 8; ih[9] = 6;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ih), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}
rmSync(OUT, { recursive: true, force: true }); mkdirSync(OUT, { recursive: true });
const pngs = [];
paginas.forEach((pg, n) => {
  pg.h = Math.ceil(pg.h / 4) * 4;
  const buf = Buffer.alloc(pg.w * pg.h * 4);
  for (const i of pg.items) { const c = cuadros[i]; for (let y = 0; y < c.h; y++) c.px.copy(buf, ((c.y + y) * pg.w + c.x) * 4, y * c.w * 4, (y + 1) * c.w * 4); }
  const f = path.join(OUT, `titere_${n}.png`); writeFileSync(f, png(pg.w, pg.h, buf)); pngs.push(f);
  pg.src = `titere_${n}.webp`;
});
execFileSync('python', ['-c', `import sys
from PIL import Image
for f in sys.argv[1:]: Image.open(f).save(f[:-4] + '.webp', lossless=True, quality=100, method=6)`, ...pngs]);
if (!PNG) for (const f of pngs) rmSync(f);

const meta = {
  version: Date.now().toString(36), q: Q, yaw: YAW, pitch: CAM.pitch, especies: ESP,
  paginas: paginas.map(p => ({ src: p.src, grupo: p.grupo, w: p.w, h: p.h })),
  // cada cuadro: [página, x, y, ancho, alto, x del ancla, y del ancla, cabeza x, cabeza y] (px horneados; ancla = 0,0)
  cuadros: cuadros.map((c, i) => [ubic[i][0], c.x, c.y, c.w, c.h, c.ox, c.oy, ...(c.cab || [0, 0])]),
  anims, bajo,
};
writeFileSync(path.join(OUT, 'titere.json'), JSON.stringify(meta));
let tot = 0; for (const f of readdirSync(OUT)) { const s = (await import('node:fs')).statSync(path.join(OUT, f)).size; tot += s; console.log(f.padEnd(18), (s / 1024).toFixed(0).padStart(6), 'KB'); }
console.log(`${cuadros.length} cuadros en ${paginas.length} páginas (${paginas.map(p => p.grupo + ' ' + p.w + '×' + p.h).join(', ')}); ${(tot / 1024).toFixed(0)} KB; ${((Date.now() - t0) / 1000).toFixed(1)} s`);
