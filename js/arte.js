// F10: arte de Gemini (hojas en assets/arte, armadas por tools/arte_gemini.py). Se dibuja en píxeles reales del
// dispositivo para que quede nítido. Si algo no carga, la escena sigue con los sprites dibujados por código.
import { FUR } from './sprites.js';

export const ARTE = { listo: false, meta: null, mono: [], jefe: null, fondo: null };
const BASE = 'assets/arte/';
const img = src => new Promise((ok, mal) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => mal(new Error(src)); i.src = BASE + src; });

// Pelajes: el pelo (canal rojo de la máscara) se lleva al color de cada variante conservando las luces y sombras del
// dibujo; la piel (canal verde) se acerca al color de cara de la variante.
const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
function pelaje(sheet, mask, v) {
  const cv = document.createElement('canvas'); cv.width = sheet.width; cv.height = sheet.height;
  const c = cv.getContext('2d', { willReadFrequently: true }); c.drawImage(sheet, 0, 0);
  if (v === 0) return cv;                                     // el marrón es el del dibujo
  const m = document.createElement('canvas'); m.width = mask.width; m.height = mask.height;
  const mc = m.getContext('2d', { willReadFrequently: true }); mc.drawImage(mask, 0, 0);
  const px = c.getImageData(0, 0, cv.width, cv.height), mk = mc.getImageData(0, 0, m.width, m.height).data, d = px.data;
  const [r1, g1, b1] = hex(FUR[v][0]), [r2, g2, b2] = hex(FUR[v][2]), REF = 0.33, REFP = 0.52; // luminancia media del pelo y de la piel del dibujo
  for (let i = 0; i < d.length; i += 4) {
    const a = mk[i] / 255, p = mk[i + 1] / 255 * 0.6; if (!a && !p) continue;
    const L = (0.3 * d[i] + 0.59 * d[i + 1] + 0.11 * d[i + 2]) / 255;
    if (a) { const s = Math.min(2.2, L / REF); d[i] += (Math.min(255, r1 * s) - d[i]) * a; d[i + 1] += (Math.min(255, g1 * s) - d[i + 1]) * a; d[i + 2] += (Math.min(255, b1 * s) - d[i + 2]) * a; }
    else { const s = Math.min(1.6, L / REFP); d[i] += (Math.min(255, r2 * s) - d[i]) * p; d[i + 1] += (Math.min(255, g2 * s) - d[i + 1]) * p; d[i + 2] += (Math.min(255, b2 * s) - d[i + 2]) * p; }
  }
  c.putImageData(px, 0, 0);
  return cv;
}

export async function cargarArte() {
  try {
    const meta = await (await fetch(BASE + 'arte.json')).json();
    const [mono, pelo, jefe, fondo] = await Promise.all([img('mono.webp'), img('mono_pelo.png'), img('jefe.webp'), img('fondo.webp')]);
    Object.assign(ARTE, { meta, jefe, fondo, mono: FUR.map((_, v) => pelaje(mono, pelo, v)), listo: true });
  } catch (e) { console.info('Arte nuevo no disponible, sigue el de prueba:', e.message); }
  return ARTE.listo;
}

export const tieneMono = st => ARTE.listo && ARTE.meta.mono.estados.includes(st);

// Achica en pasos de a la mitad (mejor calidad que un solo salto grande) y deja el resultado en caché.
function achicar(src, sx, sy, sw, sh, w, h, flip) {
  let cv = document.createElement('canvas'), c = cv.getContext('2d');
  let cw = sw, ch = sh; cv.width = cw; cv.height = ch; c.drawImage(src, sx, sy, sw, sh, 0, 0, cw, ch);
  while (cw / 2 >= w && ch / 2 >= h) {
    const n = document.createElement('canvas'); n.width = Math.round(cw / 2); n.height = Math.round(ch / 2);
    const nc = n.getContext('2d'); nc.imageSmoothingQuality = 'high'; nc.drawImage(cv, 0, 0, n.width, n.height);
    cv = n; cw = n.width; ch = n.height;
  }
  const out = document.createElement('canvas'); out.width = w; out.height = h;
  const oc = out.getContext('2d'); oc.imageSmoothingQuality = 'high';
  if (flip) { oc.translate(w, 0); oc.scale(-1, 1); }
  oc.drawImage(cv, 0, 0, w, h);
  return out;
}

// Geometría del mono en el escritorio, en unidades del dibujo: silla + escritorio miden ANCHO de ancho y su centro
// va al centro del lugar; el piso del dibujo va al borde de abajo del lugar.
const ANCHO = 150, CENTRO = 119;
export const ESCALA_LUGAR = 18 / ANCHO;      // por cada k: silla + escritorio ocupan 18 px lógicos (el lugar mide 16)
const cache = new Map();
// Dibuja el mono del lugar s (x, y, k) en píxeles de dispositivo D. flip: mira a la izquierda (lado derecho).
export function dibujarMono(ctx, v, st, fr, s, D, flip) {
  const M = ARTE.meta.mono, sc = ESCALA_LUGAR * s.k * D;
  const w = Math.round(M.cw * sc), h = Math.round(M.ch * sc), key = `${v}|${st}|${fr}|${w}|${flip ? 1 : 0}`;
  let cv = cache.get(key);
  if (!cv) {
    const row = M.estados.indexOf(st), f = Math.min(fr, M.cuadros[st] - 1);
    cv = achicar(ARTE.mono[v], f * M.cw, row * M.ch, M.cw, M.ch, w, h, flip);
    cache.set(key, cv);
  }
  const cx = (s.x + 8 * s.k) * D, bottom = (s.y + 16 * s.k + 0.5 * s.k) * D;
  const ax = flip ? M.cw - CENTRO : CENTRO;
  ctx.drawImage(cv, Math.round(cx - ax * sc), Math.round(bottom - M.suelo * sc));
}
// Puntos del dibujo (cabeza, manos) llevados a coordenadas lógicas de la escena, para globos, ojos y la piedra.
export function puntoMono(s, px, py, flip) {
  const M = ARTE.meta.mono, sc = ESCALA_LUGAR * s.k, cx = s.x + 8 * s.k, bottom = s.y + 16.5 * s.k;
  return { x: cx + (flip ? CENTRO - px : px - CENTRO) * sc, y: bottom - (M.suelo - py) * sc };
}

// Jefe: tamaño continuo (alto en px de dispositivo); se dibuja directo con suavizado de alta calidad.
export function dibujarJefe(ctx, st, fr, xPies, yPies, altoDev, flip) {
  const J = ARTE.meta.jefe, row = J.estados.indexOf(st), f = Math.min(fr, J.cuadros[st] - 1);
  const sc = altoDev / (J.ch - 6), w = J.cw * sc, h = J.ch * sc;
  ctx.save(); ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
  ctx.translate(xPies, yPies + 3 * sc); if (flip) ctx.scale(-1, 1);
  ctx.drawImage(ARTE.jefe, f * J.cw, row * J.ch, J.cw, J.ch, -w / 2, -h, w, h);
  ctx.restore();
}
