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
    const carga = i => img(meta.paginas[i].src).then(im => { TIT.pag[i] = im; TIT.n++; });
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
const cache = new Map(); const MAXC = 1500;
function escalado(f, sc, flip) {
  const key = f * 4096 + Math.round(sc * 512) * 2 + (flip ? 1 : 0);
  let e = cache.get(key);
  if (e) { cache.delete(key); cache.set(key, e); return e; } // el más usado queda al final
  const [p, x, y, w, h, ox, oy] = TIT.meta.cuadros[f];
  const l = (flip ? -(ox + w) : ox) * sc, t = oy * sc, X = Math.floor(l), Y = Math.floor(t);
  const cv = document.createElement('canvas'); cv.width = Math.ceil(l + w * sc) - X + 1; cv.height = Math.ceil(t + h * sc) - Y + 1;
  const c = cv.getContext('2d'); c.imageSmoothingEnabled = true; c.imageSmoothingQuality = 'high';
  if (flip) { c.translate(l - X + w * sc, t - Y); c.scale(-1, 1); } else c.translate(l - X, t - Y);
  c.drawImage(TIT.pag[p], x, y, w, h, 0, 0, w * sc, h * sc);
  e = { cv, X, Y }; cache.set(key, e);
  if (cache.size > MAXC) cache.delete(cache.keys().next().value);
  return e;
}
// Dibuja el cuadro f con el ancla en (ax, ay) (píxeles del dispositivo). quieto: copia de la caché (monos sentados);
// si no, directo de la página con la escala que toque (los que caminan y el jefe cambian de tamaño a cada paso).
export function dibujar(ctx, f, ax, ay, sc, flip, quieto = true) {
  if (quieto) { const e = escalado(f, sc, flip); ctx.drawImage(e.cv, Math.round(ax) + e.X, Math.round(ay) + e.Y); return; }
  const [p, x, y, w, h, ox, oy] = TIT.meta.cuadros[f];
  ctx.save(); ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
  ctx.translate(ax, ay); if (flip) ctx.scale(-1, 1);
  ctx.drawImage(TIT.pag[p], x, y, w, h, ox * sc, oy * sc, w * sc, h * sc);
  ctx.restore();
}
// Centro de la cabeza del cuadro f respecto del ancla, en píxeles horneados (para globos y ojos en el apagón).
export function cabeza(f, flip) { const c = TIT.meta.cuadros[f]; return { x: flip ? -c[7] : c[7], y: c[8] }; }
