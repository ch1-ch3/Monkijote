// F5 (D18): fuente Px437 IBM VGA 8x16 (la del CMD clásico), de The Ultimate Oldschool PC Font Pack
// (VileR, https://int10h.org/oldschool-pc-fonts/, CC BY-SA 4.0). Archivo: assets/fonts/Web437_IBM_VGA_8x16.woff.
// En el DOM se usa con CSS (@font-face, 16 px o múltiplos). En el canvas se pasa a un atlas de glifos 8×16 sin
// suavizado (umbral de alfa) y se dibuja a escala entera f: siempre píxeles enteros, nítidos.
export const FUENTE = 'VGA';
export const GW = 8, GH = 16;
// Caracteres que la fuente tiene (generado con: node tools/cobertura_fuente.mjs --json).
export const COBERTURA = " !\"#$%&'()*+,-./0123456789:;<=>?@ABCDEFGHIJKLMNOPQRSTUVWXYZ[\\]^_`abcdefghijklmnopqrstuvwxyz{|}~ ¡¢£¥§ª«¬°±²µ¶·º»¼½¿ÄÅÆÇÉÑÖÜßàáâäåæçèéêëìíîïñòóôö÷ùúûüÿƒΓΘΣΦΩαδεπστφ•‼ⁿ₧←↑→↓↔↕↨∙√∞∟∩≈≡≤≥⌂⌐⌠⌡─│┌┐└┘├┤┬┴┼═║╒╓╔╕╖╗╘╙╚╛╜╝╞╟╠╡╢╣╤╥╦╧╨╩╪╫╬▀▄█▌▐░▒▓■▬▲►▼◄○◘◙☺☻☼♀♂♠♣♥♦♪♫";
const CUBRE = new Set(COBERTURA);

// Reemplazos para los caracteres que la fuente no tiene: así nunca aparece texto en otra fuente.
const SUPS = { '⁰': '0', '¹': '1', '²': '2', '³': '3', '⁴': '4', '⁵': '5', '⁶': '6', '⁷': '7', '⁸': '8', '⁹': '9', '⁻': '-' };
const MAPA = { '×': 'x', '−': '-', '–': '-', '—': '-', '…': '...', '␣': '_', 'Á': 'A', 'Í': 'I', 'Ó': 'O', 'Ú': 'U', 'À': 'A',
  '▸': '►', '▾': '▼', '₂': '2', '‘': "'", '’': "'", '“': '"', '”': '"', ' ': ' ', 'Π': 'prod' };
export function vga(s) {
  let out = '', sup = false;
  for (const ch of String(s)) {
    if (SUPS[ch] !== undefined) { out += (sup ? '' : '^') + SUPS[ch]; sup = true; continue; } // 10⁻²⁷ → 10^-27
    sup = false;
    if (CUBRE.has(ch) || ch === '\n') { out += ch; continue; }
    const m = MAPA[ch]; out += m && [...m].every(c => CUBRE.has(c)) ? m : '?';
  }
  return out;
}
// Caracteres de s que la fuente no cubre (para las pruebas).
export function faltantes(s) { return [...new Set([...String(s)].filter(ch => ch !== '\n' && !CUBRE.has(ch)))]; }

// Espera a que la fuente esté lista (el atlas necesita los glifos reales).
export async function cargarFuente() {
  if (!globalThis.document || !document.fonts) return false;
  await document.fonts.load('16px ' + FUENTE, 'AÑ¿?');
  return document.fonts.check('16px ' + FUENTE, 'A');
}

// ---- Atlas: todos los glifos de la fuente en una sola hoja por color y escala (32 por fila). ----
// Una sola imagen de origen por color: el navegador dibuja las ~1000 letras de la pantalla sin cambiar de textura.
// La máscara se arma una vez con fillText y umbral de alfa al 50 % (sin suavizado: píxeles enteros).
const COLS = 32, IDX = new Map([...COBERTURA].map((c, i) => [c, i]));
let maskAtlas = null; const atlases = new Map();
function buildMask() {
  const cv = document.createElement('canvas'); cv.width = COLS * GW; cv.height = Math.ceil(IDX.size / COLS) * GH;
  const c = cv.getContext('2d', { willReadFrequently: true });
  c.font = GH + 'px ' + FUENTE; c.textBaseline = 'top'; c.fillStyle = '#fff';
  for (const [ch, i] of IDX) c.fillText(ch, (i % COLS) * GW, Math.floor(i / COLS) * GH);
  const img = c.getImageData(0, 0, cv.width, cv.height), d = img.data;
  for (let i = 0; i < d.length; i += 4) { const on = d[i + 3] >= 128; d[i] = d[i + 1] = d[i + 2] = 255; d[i + 3] = on ? 255 : 0; }
  c.putImageData(img, 0, 0);
  return cv;
}
function atlas(color, f) {
  const key = color + '|' + f;
  let cv = atlases.get(key);
  if (!cv) {
    maskAtlas ||= buildMask();
    cv = document.createElement('canvas'); cv.width = maskAtlas.width * f; cv.height = maskAtlas.height * f;
    const c = cv.getContext('2d'); c.imageSmoothingEnabled = false;
    c.drawImage(maskAtlas, 0, 0, cv.width, cv.height);
    c.globalCompositeOperation = 'source-in'; c.fillStyle = color; c.fillRect(0, 0, cv.width, cv.height);
    atlases.set(key, cv);
  }
  return cv;
}
// Dibuja un carácter (8f × 16f) con su esquina en (x, y) del canvas destino.
export function drawGlyph(ctx, ch, color, f, x, y) {
  let i = IDX.get(ch); if (i === undefined) i = IDX.get('?');
  const w = GW * f, h = GH * f;
  ctx.drawImage(atlas(color, f), (i % COLS) * w, Math.floor(i / COLS) * h, w, h, x, y, w, h);
}
// Texto en (x, y) en píxeles del canvas destino, a escala entera f. Devuelve el ancho dibujado.
export function drawText(ctx, text, x, y, color, f = 1) {
  const s = vga(text);
  let i = 0;
  for (const ch of s) { if (ch !== ' ') drawGlyph(ctx, ch, color, f, x + i * GW * f, y); i++; }
  return i * GW * f;
}
export const textWidth = (text, f = 1) => [...vga(text)].length * GW * f;

// Fuente chica para el flujo de la pantalla grande: glifos de 5×7 en celdas de 6×8 (como un cartel de LCD), dibujada en
// píxeles reales a escala entera f. Solo las 32 teclas de los monos (engine.js: KEYS); entran ~2,6 veces más letras que con la VGA.
export const MW = 6, MH = 8;
const MINI = {
  A: '01110 10001 10001 11111 10001 10001 10001', B: '11110 10001 10001 11110 10001 10001 11110', C: '01110 10001 10000 10000 10000 10001 01110',
  D: '11110 10001 10001 10001 10001 10001 11110', E: '11111 10000 10000 11110 10000 10000 11111', F: '11111 10000 10000 11110 10000 10000 10000',
  G: '01110 10001 10000 10111 10001 10001 01111', H: '10001 10001 10001 11111 10001 10001 10001', I: '01110 00100 00100 00100 00100 00100 01110',
  J: '00111 00010 00010 00010 00010 10010 01100', K: '10001 10010 10100 11000 10100 10010 10001', L: '10000 10000 10000 10000 10000 10000 11111',
  M: '10001 11011 10101 10101 10001 10001 10001', N: '10001 10001 11001 10101 10011 10001 10001', O: '01110 10001 10001 10001 10001 10001 01110',
  P: '11110 10001 10001 11110 10000 10000 10000', Q: '01110 10001 10001 10001 10101 10010 01101', R: '11110 10001 10001 11110 10100 10010 10001',
  S: '01111 10000 10000 01110 00001 00001 11110', T: '11111 00100 00100 00100 00100 00100 00100', U: '10001 10001 10001 10001 10001 10001 01110',
  V: '10001 10001 10001 10001 10001 01010 00100', W: '10001 10001 10001 10101 10101 10101 01010', X: '10001 10001 01010 00100 01010 10001 10001',
  Y: '10001 10001 01010 00100 00100 00100 00100', Z: '11111 00001 00010 00100 01000 10000 11111', 'Ñ': '01101 10010 00000 11001 10101 10011 10001',
  '.': '00000 00000 00000 00000 00000 01100 01100', ',': '00000 00000 00000 00000 01100 00100 01000', '?': '01110 10001 00001 00010 00100 00000 00100',
  '!': '00100 00100 00100 00100 00100 00000 00100', '¿': '00100 00000 00100 01000 10000 10001 01110',
};
const MINI_IDX = new Map(Object.keys(MINI).map((c, i) => [c, i])), miniAtlases = new Map();
function miniAtlas(color, f) {
  const key = color + '|' + f;
  let cv = miniAtlases.get(key);
  if (!cv) {
    cv = document.createElement('canvas'); cv.width = MINI_IDX.size * MW * f; cv.height = MH * f;
    const c = cv.getContext('2d'); c.fillStyle = color;
    for (const [ch, i] of MINI_IDX) MINI[ch].split(' ').forEach((fila, y) => { for (let x = 0; x < 5; x++) if (fila[x] === '1') c.fillRect((i * MW + x) * f, y * f, f, f); });
    miniAtlases.set(key, cv);
  }
  return cv;
}
// Una tecla (6f × 8f) con su esquina en (x, y). Lo que no está en la fuente chica sale con '?'.
export function drawMini(ctx, ch, color, f, x, y) {
  let i = MINI_IDX.get(ch); if (i === undefined) i = MINI_IDX.get('?');
  ctx.drawImage(miniAtlas(color, f), i * MW * f, 0, MW * f, MH * f, x, y, MW * f, MH * f);
}
