// El mono del pergamino (carteles y panfletos): el mismo títere de la sala, horneado en assets/titere/ (D46), no el
// arte de Gemini. Cada panfleto puede pedir su especie y su pose; si no pide nada, es el escribano (un chimpancé que
// teclea y, cuando cae el sello, grita). Se dibuja en un <canvas> mientras el pergamino esté abierto.
import { TIT, cargarTitere, cuadro, dibujar } from '../titere_arte.js';

let carga = null;
const listo = () => (carga ||= cargarTitere().then(ok => (ok ? TIT.cargado : null)).then(() => TIT.listo));
// Cargar el títere antes del primer «?» (si no, la primera apertura se traba: tres tareas de 50–60 ms en plena animación).
export const precargar = () => listo().catch(() => false);

// mono: { esp, anim, luego }: anim mientras se escribe; luego, al caer el sello (1,2 s; después vuelve a anim). Es el
// de los carteles de primera vez. Con variar: true (los panfletos «?»), arranca con anim y después va cambiando de pose
// al azar entre VARIEDAD, sin repetir seguidas (pedido del usuario, 2026-12-08: «siempre está gritando»).
// Con esp 'jefe', los nombres son de animaciones del jefe (jparado, reta, jcomer…); con 'capataz', 'mayordomo' o 'virrey'
// (F18b), las suyas: 'parado' y 'caminar/der'.
export const ESCRIBANO = { esp: 'chimpance', anim: 'teclear', luego: 'gritar#0' };
// Poses de escritorio que ya trae el títere de la sala: mira a la cámara (atento), aplaude, se para a señalar la
// pantalla, se estira, come, arma el cubo y festeja, dobla una hoja, tira un avioncito, duerme, teclea.
export const VARIEDAD = {
  mono: ['atento', 'parado', 'aplaudir#0', 'aplaudir#1', 'aplaudir#3', 'pantalla#0', 'pantalla#1', 'pantalla#2',
    'estirarse', 'comer', 'rubik', 'rubikArmado', 'doblar#2', 'tirar#avion', 'dormir', 'teclear', 'gritar#0'],
  jefe: ['jparado', 'reta', 'jcomer'],
  // F18b: los reclutadores, parados en su pose (anota / reverencia / saluda) y caminando de costado
  capataz: ['parado', 'caminar/der'], mayordomo: ['parado', 'caminar/der'], virrey: ['parado', 'caminar/der'],
};
const DE_PIE = new Set(['jefe', 'capataz', 'mayordomo', 'virrey']); // sus animaciones no van por especie/orientación
export const nombre = (esp, a) => (DE_PIE.has(esp) ? `${esp}/${a}` : `${esp}/c/${a}`);
export const variedad = esp => VARIEDAD[esp] || VARIEDAD.mono;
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
// Cuánto dura una pose en la lista: las cortas que se repiten (2 cuadros), unos 2,6 s; las largas, una vuelta entera
// (entre 2,6 y 5 s).
const duracion = a => { const x = TIT.meta.anims[a]; const una = x.seq.length * (x.paso || 100); return x.seq.length <= 4 ? 2600 : Math.min(5000, Math.max(2600, una)); };

// Dibuja el mono en el canvas cv (tamaño CSS ya puesto) hasta que se lo saque de la página. fondo: el .cartel-fondo,
// que recibe la clase «sellado» cuando cae el sello.
export async function retrato(cv, mono = ESCRIBANO, fondo = null) {
  if (!(await listo().catch(() => false)) || !cv.isConnected) return false;
  const { esp = 'chimpance', anim = 'teclear', luego = null, variar = false } = mono;
  const A = nombre(esp, anim), B = luego ? nombre(esp, luego) : null;
  const pool = variar ? variedad(esp).map(x => nombre(esp, x)).filter(x => TIT.meta.anims[x]) : [];
  const k = caja([A, B, ...pool].filter(Boolean)); if (!k) return false;
  const D = devicePixelRatio || 1, W = cv.clientWidth, H = cv.clientHeight;
  cv.width = Math.round(W * D); cv.height = Math.round(H * D);
  const sc = Math.min(cv.width / k.w, cv.height / k.h) * 0.98;
  const ax = (cv.width - k.w * sc) / 2 - k.x0 * sc, ay = cv.height - (k.y0 + k.h) * sc;
  const c = cv.getContext('2d');
  let selloEn = null, actual = A, desde = performance.now();
  const otra = () => { const o = pool.filter(x => x !== actual); return o[Math.floor(Math.random() * o.length)]; };
  const paso = now => {
    if (!cv.isConnected) return;
    if (pool.length && now - desde > duracion(actual)) { actual = otra(); desde = now; }
    if (fondo?.classList.contains('sellado') && selloEn == null) selloEn = now;
    const a = B && selloEn != null && now - selloEn < 1200 ? B : actual;
    const f = cuadro(a, now - (a === B ? selloEn : desde));
    c.clearRect(0, 0, cv.width, cv.height);
    if (f != null) for (const g of conAbajo(f)) if (TIT.pag[TIT.meta.cuadros[g][0]]) dibujar(c, g, ax, ay, sc, false, false);
    requestAnimationFrame(paso);
  };
  requestAnimationFrame(paso);
  return true;
}
