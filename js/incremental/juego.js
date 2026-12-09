// La granja jugable (F17) en su propia página (juego.html). Desde F18a la tienda vive en tienda.js: la misma que se
// monta dentro de la sala (pestaña «Granja», D65), con la misma partida guardada.
import { montarTienda } from './tienda.js';

const t = montarTienda(document.body);
// Para los tests y la consola.
window.monkijote = t;
