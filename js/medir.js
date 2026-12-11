// Medición de acciones (GoatCounter). Cada acción es un «evento» con nombre fijo: aparece en el panel de
// monquijote.goatcounter.com junto a las páginas, marcada como evento. No manda nada personal, solo el nombre.
// count.js carga async (después de los módulos), así que si todavía no está se reintenta un rato.
const LOCAL = typeof location === 'undefined' || ['localhost', '127.0.0.1', '[::1]', ''].includes(location.hostname);
export function medir(nombre, intentos = 40) {
  if (LOCAL) return;
  const gc = globalThis.goatcounter;
  if (gc && typeof gc.count === 'function') {
    try { gc.count({ path: 'ev/' + nombre, title: nombre, event: true }); } catch (e) { /* medir nunca rompe el juego */ }
  } else if (intentos > 0) setTimeout(() => medir(nombre, intentos - 1), 500);
}

// Al abrir el juego: con qué entra la gente y cuánto se queda. Lo llama main.js una vez.
// Eventos (en GoatCounter aparecen como «ev/…»):
//   dispositivo_celu | dispositivo_tablet | dispositivo_compu   (por pantalla táctil + tamaño)
//   modo_app (instalado en el celu) | modo_web
//   visita_nueva | visita_vuelve                               (por una marca en localStorage; no identifica a nadie)
//   tiempo_1min, 2, 5, 10, 15, 30, 60 min                      (tiempo con la pestaña visible; cuenta una vez por visita)
//   cierre_<tramo>                                             (al cerrar o irse: cuánto estuvo en total)
export function iniciarMedicion() {
  if (LOCAL) return;
  const tactil = matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 0;
  const lado = Math.min(screen.width, screen.height);
  medir('dispositivo_' + (tactil && lado < 600 ? 'celu' : tactil && lado < 1100 ? 'tablet' : 'compu'));
  medir(matchMedia('(display-mode: standalone)').matches || navigator.standalone ? 'modo_app' : 'modo_web');
  try {
    medir(localStorage.getItem('mq_vino') ? 'visita_vuelve' : 'visita_nueva');
    localStorage.setItem('mq_vino', '1');
  } catch (e) { /* sin localStorage no se sabe */ }

  let visibleMs = 0, desde = document.visibilityState === 'visible' ? performance.now() : null, cerrado = false;
  const total = () => visibleMs + (desde == null ? 0 : performance.now() - desde);
  const hitos = [1, 2, 5, 10, 15, 30, 60];
  setInterval(() => {
    const min = total() / 60000;
    while (hitos.length && min >= hitos[0]) medir('tiempo_' + String(hitos.shift()).padStart(2, '0') + 'min');
  }, 5000);
  const tramo = min => min < 1 ? 'menos_1min' : min < 5 ? '1_a_5min' : min < 15 ? '5_a_15min' : min < 30 ? '15_a_30min' : min < 60 ? '30_a_60min' : 'mas_60min';
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      if (desde != null) { visibleMs += performance.now() - desde; desde = null; }
      if (!cerrado) { cerrado = true; medir('cierre_' + tramo(visibleMs / 60000), 0); }
    } else { desde = performance.now(); cerrado = false; }
  });
}
