// F10: pared de la sala (dibujo de Gemini, assets/arte/fondo.webp, armado por tools/arte_gemini.py). Los monos y el
// jefe ya no salen de acá: son el títere 3D horneado (js/titere_arte.js). Si la pared no carga, queda la de prueba.
export const ARTE = { listo: false, fondo: null, cascara: null, cascaraVuela: null, avionComun: null, avionSuper: null };
const img = src => new Promise((ok, mal) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => mal(new Error(src)); i.src = src; });

export async function cargarArte() {
  // cáscaras de banana recortadas del arte de Gemini (tools/cascaras_gemini.py): en el piso y volando
  img('assets/arte/cascara_piso.png').then(i => (ARTE.cascara = i)).catch(() => {});
  img('assets/arte/cascara_vuela.png').then(i => (ARTE.cascaraVuela = i)).catch(() => {});
  // aviones de papel recortados del dibujo de Gemini (tools/aviones_gemini.py): el común y el súper, volando
  img('assets/arte/avion_comun.png').then(i => (ARTE.avionComun = i)).catch(() => {});
  img('assets/arte/avion_super.png').then(i => (ARTE.avionSuper = i)).catch(() => {});
  ARTE.listo = true; // la pared ya no es el dibujo de Gemini (tenía racks desproporcionados): la pinta scene.js
  return ARTE.listo;
}
