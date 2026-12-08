// El mono del pergamino (carteles y panfletos): el mismo títere de la sala, horneado en assets/titere/ (D46), no el
// arte de Gemini. Cada panfleto puede pedir su especie y su pose; si no pide nada, es el escribano (un chimpancé que
// teclea y, cuando cae el sello, grita). Se dibuja en un <canvas> mientras el pergamino esté abierto.
import { TIT, cargarTitere, cuadro, dibujar } from '../titere_arte.js';

let carga = null;
const listo = () => (carga ||= cargarTitere().then(ok => (ok ? TIT.cargado : null)).then(() => TIT.listo));
// Cargar el títere antes del primer «?» (si no, la primera apertura se traba: tres tareas de 50–60 ms en plena animación).
export const precargar = () => listo().catch(() => false);

// mono: { esp, anim, luego }: anim mientras se escribe; luego, al caer el sello (1,2 s; después vuelve a anim).
// Con esp 'jefe', anim y luego son nombres de animaciones del jefe (jparado, reta, jruge…).
export const ESCRIBANO = { esp: 'chimpance', anim: 'teclear', luego: 'gritar#0' };
const nombre = (esp, a) => (esp === 'jefe' ? `jefe/${a}` : `${esp}/c/${a}`);
const conAbajo = f => [TIT.meta.bajo?.[f], f].filter(x => x != null);

// Caja (en píxeles horneados, desde el ancla) que cubre todos los cuadros de las animaciones: así el mono no salta.
function caja(anims) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const a of anims) for (const f0 of TIT.meta.anims[a]?.seq ?? []) for (const f of conAbajo(f0)) {
    const [, , , w, h, ox, oy] = TIT.meta.cuadros[f];
    x0 = Math.min(x0, ox); y0 = Math.min(y0, oy); x1 = Math.max(x1, ox + w); y1 = Math.max(y1, oy + h);
  }
  return isFinite(x0) ? { x0, y0, w: x1 - x0, h: y1 - y0 } : null;
}

// Dibuja el mono en el canvas cv (tamaño CSS ya puesto) hasta que se lo saque de la página. fondo: el .cartel-fondo,
// que recibe la clase «sellado» cuando cae el sello.
export async function retrato(cv, mono = ESCRIBANO, fondo = null) {
  if (!(await listo().catch(() => false)) || !cv.isConnected) return false;
  const { esp = 'chimpance', anim = 'teclear', luego = null } = mono;
  const A = nombre(esp, anim), B = luego ? nombre(esp, luego) : null;
  const k = caja([A, B].filter(Boolean)); if (!k) return false;
  const D = devicePixelRatio || 1, W = cv.clientWidth, H = cv.clientHeight;
  cv.width = Math.round(W * D); cv.height = Math.round(H * D);
  const sc = Math.min(cv.width / k.w, cv.height / k.h) * 0.98;
  const ax = (cv.width - k.w * sc) / 2 - k.x0 * sc, ay = cv.height - (k.y0 + k.h) * sc;
  const c = cv.getContext('2d'), t0 = performance.now();
  let selloEn = null;
  const paso = now => {
    if (!cv.isConnected) return;
    if (fondo?.classList.contains('sellado') && selloEn == null) selloEn = now;
    const a = B && selloEn != null && now - selloEn < 1200 ? B : A;
    const f = cuadro(a, now - (a === B ? selloEn : t0));
    c.clearRect(0, 0, cv.width, cv.height);
    if (f != null) for (const g of conAbajo(f)) if (TIT.pag[TIT.meta.cuadros[g][0]]) dibujar(c, g, ax, ay, sc, false, false);
    requestAnimationFrame(paso);
  };
  requestAnimationFrame(paso);
  return true;
}
