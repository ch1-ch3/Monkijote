// F10 (D46): el mono títere 3D en la sala. Las poses ya vienen horneadas en atlas (tools/hornear_titere.mjs →
// assets/titere/): acá solo se cargan y se dibujan. Primero la página «base» (teclear y parado: lo que se ve al entrar),
// después el jefe y el resto; mientras falte una página, el mono usa la pose de teclear.
// Coordenadas: el dibujo va en píxeles reales del dispositivo; sc = píxeles del dispositivo por píxel horneado.
export const TIT = { listo: false, cargando: false, meta: null, pag: [], n: 0, cargado: null };
const BASE = 'assets/titere/';
const img = src => new Promise((ok, mal) => { const i = new Image(); i.decoding = 'async'; i.onload = () => ok(i); i.onerror = () => mal(new Error(src)); i.src = BASE + src; });

export async function cargarTitere(alListo = () => {}) {
  TIT.cargando = true;
  try {
    const meta = await (await fetch(BASE + 'titere.json')).json();
    TIT.meta = meta; TIT.pag = meta.paginas.map(() => null);
    // F10 (D49): decodificada de antemano (ImageBitmap): si no, la primera pose de una página grande frena 50–80 ms
    const lista = im => (typeof createImageBitmap === 'function' ? createImageBitmap(im).catch(() => im) : im);
    const carga = i => img(meta.paginas[i].src).then(lista).then(im => { TIT.pag[i] = im; TIT.n++; });
    const orden = g => meta.paginas.map((p, i) => (p.grupo === g ? i : -1)).filter(i => i >= 0);
    await Promise.all(orden('base').map(carga));
    TIT.listo = true; alListo();
    TIT.cargado = Promise.all([...orden('jefe'), ...orden('resto')].map(carga)).catch(e => console.info('Falta parte del títere:', e.message));
  } catch (e) { console.info('Títere no disponible, sigue el arte de prueba:', e.message); }
  TIT.cargando = false;
  return TIT.listo;
}

// Índice del cuadro de una animación en el instante t (ms) o, si se pasa i, el cuadro i. null: la animación no existe.
export function cuadro(nombre, t = 0, i = null) {
  const a = TIT.meta.anims[nombre]; if (!a) return null;
  const n = a.seq.length, k = i != null ? Math.min(n - 1, i) : a.paso ? Math.floor(Math.max(0, t) / a.paso) % n : 0;
  return a.seq[k];
}
export const hayCuadro = f => f != null && !!TIT.pag[TIT.meta.cuadros[f][0]];
export const especie = v => TIT.meta.especies[v % TIT.meta.especies.length];

// Los monos de las mesas no se mueven: cada cuadro se escala una vez (con suavizado de calidad) a un lienzo propio,
// corrido para que el ancla caiga en un píxel entero. Así el escritorio queda quieto entre cuadros y se copia 1:1.
// sh: inclinación vertical (dy por cada dx horneado, antes de espejar): F10 (D49) endereza el eje de la mesa del horneado
// (cámara girada) para que quede horizontal como en la perspectiva de la sala.
const cache = new Map(); const MAXC = 2000; // el precalentado ocupa ~1200 (12 cuadros × 100 monos)
// F10 (D49): cuántos cuadros nuevos se escalan por cuadro de pantalla (con 13 tamaños de fila, una gritadera de toda la
// sala pide cientos a la vez); los que no entran se dibujan directo de la página hasta el cuadro siguiente.
export const PRESUPUESTO = { porCuadro: 8, quedan: 8 };
export const nuevoCuadro = () => { PRESUPUESTO.quedan = PRESUPUESTO.porCuadro; };
function escalado(f, sc, flip, sh = 0, forzar = false) {
  const key = f * 4096 + Math.round(sc * 512) * 2 + (flip ? 1 : 0) + Math.round(sh * 1000) * 1e9;
  let e = cache.get(key);
  if (e) { if (!forzar) { cache.delete(key); cache.set(key, e); } return e; } // el más usado queda al final
  const [p, x, y, w, h, ox, oy] = TIT.meta.cuadros[f];
  if (!TIT.pag[p]) return null; // la página de esa pose todavía no llegó
  if (!forzar) { if (PRESUPUESTO.quedan <= 0) return null; PRESUPUESTO.quedan--; }
  const u0 = ox * sc, u1 = (ox + w) * sc, v0 = oy * sc, v1 = (oy + h) * sc, s = flip ? -1 : 1;
  const l = Math.min(s * u0, s * u1), r = Math.max(s * u0, s * u1), t = v0 + Math.min(sh * u0, sh * u1), b = v1 + Math.max(sh * u0, sh * u1);
  const X = Math.floor(l), Y = Math.floor(t);
  const cv = document.createElement('canvas'); cv.width = Math.ceil(r) - X + 1; cv.height = Math.ceil(b) - Y + 1;
  const c = cv.getContext('2d'); c.imageSmoothingEnabled = true; c.imageSmoothingQuality = 'high';
  c.setTransform(s, sh, 0, 1, -X, -Y);
  c.drawImage(TIT.pag[p], x, y, w, h, u0, v0, w * sc, h * sc);
  e = { cv, X, Y }; cache.set(key, e);
  if (cache.size > MAXC) cache.delete(cache.keys().next().value);
  return e;
}
// Precalentado: escala de antemano, en los ratos libres del navegador, los cuadros que van a pedir los eventos de sala
// entera (si no, la gritadera escala cientos de golpe y la animación se traba 40–80 ms). trabajos: [f, sc, flip, sh].
// Una lista nueva reemplaza la anterior (cambió la escala); vaciar: tira los cuadros viejos (otra escala, no sirven).
// Tope de memoria del precalentado (~17 MB en 1280×720; en 4K serían ~70): pasado el tope, el resto se escala al usarse.
let cola = [], pendiente = false, bytes = 0; const TOPE = 40 * 1048576;
const ocioso = globalThis.requestIdleCallback ? fn => requestIdleCallback(fn, { timeout: 500 }) : fn => setTimeout(() => fn({ timeRemaining: () => 8, didTimeout: false }), 30);
function trabajar(dl) {
  const t0 = performance.now(); // con timeout vencido timeRemaining() da 0: igual hace un poco (≤ 4 ms)
  while (cola.length && (dl.timeRemaining() > 2 || (dl.didTimeout && performance.now() - t0 < 4))) {
    const [f, sc, flip, sh] = cola.pop();
    if (!TIT.pag[TIT.meta.cuadros[f][0]]) continue;
    const n = cache.size, e = escalado(f, sc, flip, sh, true);
    if (cache.size > n) bytes += e.cv.width * e.cv.height * 4;
    if (bytes > TOPE) cola = [];
  }
  pendiente = cola.length > 0; if (pendiente) ocioso(trabajar);
}
export function precalentar(trabajos, vaciar = false) {
  if (vaciar) { cache.clear(); bytes = 0; }
  cola = trabajos.slice(0, MAXC - 300).reverse(); // pop() saca del final: así sale primero lo primero de la lista
  if (!pendiente && cola.length) { pendiente = true; ocioso(trabajar); }
}
export const precalentando = () => cola.length;
// Cuántos cuadros escalados hay guardados y cuánta memoria ocupan (bytes RGBA, aprox.).
export function memoria() { let b = 0; for (const e of cache.values()) b += e.cv.width * e.cv.height * 4; return { n: cache.size, mb: +(b / 1048576).toFixed(1) }; }
// Dibuja el cuadro f con el ancla en (ax, ay) (píxeles del dispositivo). quieto: copia de la caché (monos sentados);
// si no, directo de la página con la escala que toque (los que caminan y el jefe cambian de tamaño a cada paso).
export function dibujar(ctx, f, ax, ay, sc, flip, quieto = true, sh = 0) {
  if (quieto) { const e = escalado(f, sc, flip, sh); if (e) { ctx.drawImage(e.cv, Math.round(ax) + e.X, Math.round(ay) + e.Y); return; } ax = Math.round(ax); ay = Math.round(ay); }
  const [p, x, y, w, h, ox, oy] = TIT.meta.cuadros[f];
  if (!TIT.pag[p]) return; // sin página todavía: ese cuadro no se dibuja (antes tiraba un error)
  // 'medium' y no 'high': con 'high' el primer dibujo directo de una página en la sala frena 100–450 ms (la primera vez
  // que aparece el jefe en la sesión); con 'medium' no, y se ve igual (comparado con capturas ampliadas).
  ctx.save(); ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'medium';
  ctx.transform(flip ? -1 : 1, sh, 0, 1, ax, ay);
  ctx.drawImage(TIT.pag[p], x, y, w, h, ox * sc, oy * sc, w * sc, h * sc);
  ctx.restore();
}
// Contorno del mono bajo el mouse: su silueta pintada de un color, corrida g píxeles para los 8 lados, debajo del
// cuadro (se dibuja justo antes que él, así lo que está delante en la sala lo sigue tapando).
const siluetas = new WeakMap();
export function contorno(ctx, f, ax, ay, sc, flip, sh, color, g = 1) {
  const e = escalado(f, sc, flip, sh, true); if (!e) return;
  let m = siluetas.get(e.cv); if (!m) siluetas.set(e.cv, m = {});
  let s = m[color];
  if (!s) {
    s = document.createElement('canvas'); s.width = e.cv.width; s.height = e.cv.height;
    const c = s.getContext('2d'); c.drawImage(e.cv, 0, 0); c.globalCompositeOperation = 'source-in'; c.fillStyle = color; c.fillRect(0, 0, s.width, s.height);
    m[color] = s;
  }
  const x = Math.round(ax) + e.X, y = Math.round(ay) + e.Y;
  for (const [dx, dy] of [[-g, 0], [g, 0], [0, -g], [0, g], [-g, -g], [g, -g], [-g, g], [g, g]]) ctx.drawImage(s, x + dx, y + dy);
}
// Centro de la cabeza del cuadro f respecto del ancla, en píxeles horneados (para globos y ojos en el apagón).
export function cabeza(f, flip, sh = 0) { const c = TIT.meta.cuadros[f]; return { x: flip ? -c[7] : c[7], y: c[8] + sh * c[7] }; }
// Inclinación que endereza el eje de las mesas en los cuadros horneados con la cámara girada (yaw) e inclinada (pitch).
export const inclinacion = () => { const m = TIT.meta, y = (m?.yaw?.mesa ?? 0) * Math.PI / 180, p = (m?.pitch ?? 30) * Math.PI / 180; return -Math.tan(y) * Math.sin(p); };
// Cuánto achica la cámara del horneado las alturas (cos del pitch): la mesa de la escena usa la misma escala.
export const altura = () => Math.cos((TIT.meta?.pitch ?? 30) * Math.PI / 180);
