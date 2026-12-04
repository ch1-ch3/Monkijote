// Pantalla completa (sobre todo para el celu: esconde la barra del navegador, que tapa la sala y la botonera). En el
// celu, además, intenta dejarla fija en horizontal. Tecla F. No aparece si el navegador no deja (iPhone) o si ya se
// abrió como app desde el ícono de la pantalla de inicio (ahí ya no hay barra).
const doc = document, el = doc.documentElement;
const pedir = el.requestFullscreen?.bind(el) || el.webkitRequestFullscreen?.bind(el);
const salir = () => (doc.exitFullscreen || doc.webkitExitFullscreen)?.call(doc);
const activa = () => !!(doc.fullscreenElement || doc.webkitFullscreenElement);
const comoApp = () => matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches;

export function botonPantalla(root) {
  if (!pedir || comoApp()) return null;
  const b = doc.createElement('button'); b.type = 'button'; b.className = 'pant';
  b.title = 'Pantalla completa (tecla F)';
  const ico = doc.createElement('canvas'); ico.width = ico.height = 14; const g = ico.getContext('2d'); g.fillStyle = '#2a2433';
  b.append(ico);
  const dibujar = on => { // cuatro esquinas: hacia afuera para agrandar, hacia adentro para salir
    g.clearRect(0, 0, 14, 14);
    for (const [x, y, sx, sy] of [[1, 1, 1, 1], [12, 1, -1, 1], [1, 12, 1, -1], [12, 12, -1, -1]]) {
      const ox = on ? x + sx * 3 : x, oy = on ? y + sy * 3 : y, dx = on ? -sx : sx, dy = on ? -sy : sy;
      g.fillRect(Math.min(ox, ox + dx * 3), oy, 4, 1); g.fillRect(ox, Math.min(oy, oy + dy * 3), 1, 4);
    }
  };
  const render = () => { const on = activa(); dibujar(on); b.setAttribute('aria-label', on ? 'Salir de pantalla completa' : 'Pantalla completa'); b.setAttribute('aria-pressed', String(on)); };
  const alternar = async () => {
    if (activa()) return salir();
    try { await pedir({ navigationUI: 'hide' }); } catch { return; }
    try { await screen.orientation?.lock?.('landscape'); } catch { /* en la compu o si el navegador no deja: no pasa nada */ }
  };
  b.addEventListener('click', alternar);
  addEventListener('keydown', e => { if ((e.key === 'f' || e.key === 'F') && !e.ctrlKey && !e.metaKey && !e.altKey && !/INPUT|TEXTAREA/.test(e.target.tagName)) alternar(); });
  for (const ev of ['fullscreenchange', 'webkitfullscreenchange']) doc.addEventListener(ev, render);
  render(); root.append(b); return b;
}
