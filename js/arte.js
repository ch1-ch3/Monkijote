// F10: pared de la sala (dibujo de Gemini, assets/arte/fondo.webp, armado por tools/arte_gemini.py). Los monos y el
// jefe ya no salen de acá: son el títere 3D horneado (js/titere_arte.js). Si la pared no carga, queda la de prueba.
export const ARTE = { listo: false, fondo: null, cascara: null, cascaraVuela: null };
const img = src => new Promise((ok, mal) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => mal(new Error(src)); i.src = src; });

export async function cargarArte() {
  // cáscaras de banana recortadas del arte de Gemini (tools/cascaras_gemini.py): en el piso y volando
  img('assets/arte/cascara_piso.png').then(i => (ARTE.cascara = i)).catch(() => {});
  img('assets/arte/cascara_vuela.png').then(i => (ARTE.cascaraVuela = i)).catch(() => {});
  try { ARTE.fondo = await img('assets/arte/fondo.webp'); ARTE.listo = true; }
  catch (e) { console.info('Pared nueva no disponible, sigue la de prueba:', e.message); }
  return ARTE.listo;
}
