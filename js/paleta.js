// F5 (D19): paleta tomada de Arte/1796166699152.jpg, en un solo lugar.
// Los colores se usan desde JS (canvas) y como variables CSS (--c-*): main.js llama a aplicarCSS() al arrancar.
export const PAL = {
  // pantalla y paneles: azul pizarra oscuro, como el muro de datos de la imagen
  fondo: '#0f141b',        // fuera del escenario
  panel: '#1e2632',        // fondo de paneles y pantalla
  panelOsc: '#151b24',     // fondo hundido (listas, barras, pantalla)
  borde: '#4b586b',        // borde de ventana (1–2 px)
  bordeClaro: '#8796ab',   // borde iluminado / hover
  hover: '#2b3646',
  // texto: gris azulado claro
  texto: '#c9d2de',
  textoTenue: '#8492a6',
  textoViejo: '#6f7e94',   // letras viejas de la pantalla
  blanco: '#ffffff',       // golpe de la máquina de escribir
  // etiquetas blancas con texto oscuro ("INFINITE MONKEY PROJECT – DATA STREAM")
  etiqueta: '#eef1f5',
  etiquetaSombra: '#9aa5b5',
  etiquetaTexto: '#1c2430',
  // acentos
  banana: '#f3d34a',       // destacados (palabras de 4 letras, valores clave)
  bananaFondo: '#4a4215',
  led: '#5fe08f',          // verde LED de servidor: estado, cursor
  ledOsc: '#1f4a30',
  rara: '#f39ad6',         // palabras "raras" (≥5 letras)
  raraFondo: '#55204a',
  peor: '#ff8f7a',         // el Quijote se aleja
  naranja: '#ffb25c',      // Paignton, avisos
  azul: '#8fc6ff',         // jefe, zzz
  // escena
  pared: '#c7ced8',
  techo: '#e6ebf1',
  piso: '#aab3bf',
  marco: '#0e131a',        // marco de la pantalla grande
};

// Escribe la paleta como variables CSS en :root (--c-panel, --c-texto, ...).
export function aplicarCSS(root = globalThis.document && document.documentElement) {
  if (!root) return;
  for (const [k, v] of Object.entries(PAL)) root.style.setProperty('--c-' + k, v);
}
