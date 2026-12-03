// Capa de atlas reemplazable (D3). Formato fijo: ver assets/SPRITES.md
import { drawText, GW, GH } from './font.js';
export const CELL = 16;
// F4 agrega 4 filas al final (las 0–6 no cambian de lugar): caido, aplaudir, vacio, roto. F7 agrega estirarse (fila 11).
export const STATES = ['teclear', 'comer', 'gritar', 'dormir', 'enojado', 'parado', 'caminar', 'caido', 'aplaudir', 'vacio', 'roto', 'estirarse']; // una fila por estado
export const FRAMES = { teclear: 4, comer: 2, gritar: 2, dormir: 2, enojado: 2, parado: 1, caminar: 4, caido: 2, aplaudir: 2, vacio: 1, roto: 2, estirarse: 2 };
export const COLS = 4; // columnas de la hoja (máximo de cuadros por estado)

// Variaciones de pelaje: [pelo, pelo oscuro, cara]
export const FUR = [
  ['#7a4a2b', '#52301b', '#d9b38c'], ['#3d3732', '#241f1c', '#b08f78'], ['#8d8f93', '#5f6165', '#d6cfc8'],
  ['#c9a77c', '#9b7b55', '#f0d9b8'], ['#202026', '#121216', '#7c6a5c'], ['#a8532b', '#74361b', '#e2b48a'],
];
export const VARIANTS = FUR.length;
// F3: el jefe es una variante más del atlas (mismo formato), con traje y corbata.
export const BOSS = VARIANTS;
const BOSS_PAL = ['#6b6f78', '#43464d', '#d6cfc8'];

const SUIT = '#2b3550', SUIT2 = '#1c2338', TIE = '#d43b3b', TIE2 = '#8e2020', ANGRY = '#e8907a', BANANA = '#f5d63d', BAN2 = '#b99a1f';
const DESK_TOP = '#c9d3e0', DESK_FRONT = '#8d9db3', DESK_DARK = '#5d6c84', KEYB = '#1d2433', DARK = '#15171c';

function drawMonkey(c, ox, oy, state, frame, pal, boss) {
  const [fur, fur2, face] = pal;
  const R = (x, y, w, h, col) => { c.fillStyle = col; c.fillRect(ox + x, oy + y, w, h); };
  if (state === 'caminar') return drawWalker(R, frame, pal, boss);
  if (state === 'caido') return drawFallen(R, frame, pal);
  if (state === 'dormir' || state === 'aplaudir' || state === 'vacio' || state === 'roto') return drawF4(R, state, frame, pal);
  if (state === 'estirarse') return drawEstirarse(R, frame, pal);
  // escritorio + monitor
  R(0, 10, 16, 2, DESK_TOP); R(0, 12, 16, 3, DESK_FRONT); R(0, 15, 16, 1, DESK_DARK);
  R(11, 4, 5, 5, '#2a3345'); R(12, 5, 3, 3, '#6fe58a'); R(13, 9, 1, 1, '#2a3345');
  R(2, 10, 7, 1, KEYB);
  // cuerpo y cabeza
  R(1, 7, 9, 3, boss ? SUIT : fur); R(0, 8, 1, 2, fur2); R(10, 8, 1, 2, fur2);
  if (boss) { R(4, 7, 3, 1, '#f2f2f2'); R(5, 7, 1, 3, TIE); }
  R(3, 0, 5, 1, fur); R(2, 1, 7, 6, fur); R(1, 2, 1, 2, face); R(9, 2, 1, 2, face);
  const angry = state === 'enojado' || state === 'gritar';
  R(3, 2, 5, 4, angry ? ANGRY : face);
  let eyeY = 3, mouth = [5, 5, 1, 1, fur2];
  if (state === 'dormir') eyeY = 4;
  R(4, eyeY, 1, 1, DARK); R(6, eyeY, 1, 1, DARK);
  if (state === 'gritar') mouth = frame ? [4, 4, 3, 2, '#5a1010'] : [4, 5, 3, 1, '#5a1010'];
  if (state === 'enojado') { R(3, 2, 2, 1, DARK); R(6, 2, 2, 1, DARK); mouth = [4, 5, 3, 1, DARK]; }
  if (state === 'dormir') R(8, 0, 2, 1, '#ffffff');
  R(mouth[0], mouth[1], mouth[2], mouth[3], mouth[4]);
  // manos
  let l = 10, r = 10;
  if (state === 'teclear') { l = [9, 10, 9, 10][frame]; r = [10, 9, 9, 10][frame]; }
  else if (state === 'enojado') { l = frame ? 8 : 10; r = frame ? 10 : 8; }   // aporrea: puños alternados
  else if (state === 'gritar') { l = 6; r = 6; }                             // manos arriba
  else if (state === 'comer') { l = 7; r = 7; }
  else if (frame > 0) { l = 9; r = 9; }
  R(2, l, 2, 1, face); R(6, r, 2, 1, face);
  if (state === 'enojado') { R(1, l - 1, 1, 1, face); R(8, r - 1, 1, 1, face); }
  if (state === 'comer') { // banana en la boca; en el cuadro 1 mastica (más corta)
    R(6, 6, 1, 1, BAN2); R(7, 5, 3, 1, BANANA); R(9, 4, 1, 1, frame ? BAN2 : BANANA);
    if (!frame) R(10, 3, 1, 1, BAN2); else R(5, 5, 1, 1, fur2);
  }
}

// Caminar (sin escritorio): cuerpo entero, 4 cuadros. Lo usa el jefe; sirve para cualquier variante.
function drawWalker(R, frame, pal, boss) {
  const [fur, fur2, face] = pal, body = boss ? SUIT : fur, legs = boss ? SUIT2 : fur2;
  R(5, 0, 5, 1, fur); R(4, 1, 7, 5, fur); R(3, 2, 1, 2, face); R(11, 2, 1, 2, face);
  R(5, 2, 5, 3, face); R(6, 3, 1, 1, DARK); R(8, 3, 1, 1, DARK); R(7, 4, 1, 1, fur2);
  R(4, 6, 7, 5, body);
  if (boss) { R(6, 6, 3, 1, '#f2f2f2'); R(7, 6, 1, 4, TIE); R(7, 10, 1, 1, TIE2); }
  const sw = [0, 1, 0, -1][frame];
  R(3, 7 + Math.max(0, sw), 1, 3, body); R(11, 7 + Math.max(0, -sw), 1, 3, body);  // brazos
  R(3, 10 + Math.max(0, sw), 1, 1, face); R(11, 10 + Math.max(0, -sw), 1, 1, face);
  const lA = [0, 1, 0, -1][frame], lB = -lA;                                   // piernas
  R(5 + lA, 11, 2, 4, legs); R(8 + lB, 11, 2, 4, legs);
  R(5 + lA, 15, 2, 1, DARK); R(8 + lB, 15, 2, 1, DARK);
  if (boss) { R(12, 8, 2, 3, '#5a3a1e'); R(12, 7, 2, 1, '#3a2512'); } // maletín
}

// F4: estados de los eventos (con escritorio): dormir (cabeza sobre el teclado), aplaudir (parado, aplaude),
// vacio (escritorio sin mono, mientras camina) y roto (teclado roto a piedrazos).
function drawF4(R, state, frame, pal) {
  const [fur, fur2, face] = pal;
  R(0, 10, 16, 2, DESK_TOP); R(0, 12, 16, 3, DESK_FRONT); R(0, 15, 16, 1, DESK_DARK);
  R(11, 4, 5, 5, '#2a3345'); R(12, 5, 3, 3, state === 'roto' ? '#3a4458' : '#6fe58a'); R(13, 9, 1, 1, '#2a3345');
  if (state === 'vacio') { // silla vacía y el teclado solo
    R(2, 4, 7, 6, '#3b4658'); R(2, 4, 7, 1, '#58657b'); R(3, 5, 5, 4, '#4c5a72');
    R(2, 10, 7, 1, KEYB); return;
  }
  if (state === 'dormir') { // cabeza apoyada sobre el teclado, ojos cerrados; respira (cuadro 1: un píxel más abajo)
    const b = frame;
    R(2, 10, 7, 1, KEYB);
    R(1, 7 + b, 9, 3 - b, fur); R(0, 9, 2, 1, fur); R(9, 9, 2, 1, fur);           // espalda y brazos sobre la mesa
    R(3, 4 + b, 5, 1, fur); R(2, 5 + b, 7, 5 - b, fur); R(1, 6 + b, 1, 2, face); R(9, 6 + b, 1, 2, face);
    R(3, 6 + b, 5, 3 - b, face); R(3, 7 + b, 2, 1, fur2); R(6, 7 + b, 2, 1, fur2); // ojos cerrados
    return;
  }
  if (state === 'aplaudir') { // de pie, mira la pantalla (ojos arriba), boca abierta y aplaude
    R(2, 10, 7, 1, KEYB);
    R(1, 7, 9, 3, fur); R(3, 0, 5, 1, fur); R(2, 1, 7, 6, fur); R(1, 2, 1, 2, face); R(9, 2, 1, 2, face);
    R(3, 2, 5, 4, face); R(4, 2, 1, 1, DARK); R(6, 2, 1, 1, DARK); R(4, 4, 3, 2, '#5a1010');
    if (frame) { R(4, 7, 3, 2, face); R(3, 8, 1, 1, fur); R(7, 8, 1, 1, fur); }   // manos juntas: ¡plas!
    else { R(0, 6, 2, 2, face); R(9, 6, 2, 2, face); }                            // manos abiertas
    return;
  }
  // roto: teclado partido con teclas sueltas, mono triste; en el cuadro 1 se rasca la cabeza
  R(2, 10, 2, 1, KEYB); R(5, 10, 1, 1, KEYB); R(7, 10, 2, 1, KEYB); R(4, 9, 1, 1, '#8a93a6'); R(9, 9, 1, 1, '#8a93a6'); R(6, 11, 1, 1, KEYB);
  R(1, 7, 9, 3, fur); R(0, 8, 1, 2, fur2); R(10, 8, 1, 2, fur2);
  R(3, 0, 5, 1, fur); R(2, 1, 7, 6, fur); R(1, 2, 1, 2, face); R(9, 2, 1, 2, face);
  R(3, 2, 5, 4, face); R(4, 3, 1, 1, DARK); R(6, 3, 1, 1, DARK); R(3, 2, 2, 1, fur2); R(6, 2, 2, 1, fur2);
  R(5, 4, 1, 1, fur2); R(4, 5, 1, 1, fur2); R(6, 5, 1, 1, fur2);                // boca triste
  if (frame) { R(1, 0, 2, 2, face); R(6, 9, 2, 1, face); } else { R(2, 9, 2, 1, face); R(6, 9, 2, 1, face); }
}

// F7 (D31): bostezo contagioso. Cuadro 0: bosteza (ojos cerrados, boca muy abierta) con los brazos subiendo;
// cuadro 1: brazos arriba del todo, estirándose (el cuerpo se alarga un píxel).
function drawEstirarse(R, frame, pal) {
  const [fur, fur2, face] = pal, BOCA = '#5a1010';
  R(0, 10, 16, 2, DESK_TOP); R(0, 12, 16, 3, DESK_FRONT); R(0, 15, 16, 1, DESK_DARK);
  R(11, 4, 5, 5, '#2a3345'); R(12, 5, 3, 3, '#6fe58a'); R(13, 9, 1, 1, '#2a3345');
  R(2, 10, 7, 1, KEYB);
  const u = frame ? 1 : 0;                                                         // se estira: todo un píxel más arriba
  R(1, 7 - u, 9, 3 + u, fur);                                                      // cuerpo
  R(3, 1 - u, 5, 1, fur); R(2, 2 - u, 7, 5, fur); R(1, 3 - u, 1, 2, face); R(9, 3 - u, 1, 2, face);
  R(3, 3 - u, 5, 4, face);
  R(3, 3 - u, 2, 1, fur2); R(6, 3 - u, 2, 1, fur2);                                // ojos cerrados (rayitas)
  if (frame) { R(4, 5 - u, 3, 2, BOCA); R(5, 6 - u, 1, 1, '#c0262d'); }           // "aaah"
  else { R(4, 4, 3, 3, BOCA); R(5, 6, 1, 1, '#c0262d'); }                         // bostezo grande
  if (frame) { // brazos arriba del todo, manos por encima de la cabeza
    R(0, 0, 1, 7, fur); R(10, 0, 1, 7, fur); R(0, 7, 1, 2, fur2); R(10, 7, 1, 2, fur2);
    R(0, 0, 2, 1, face); R(9, 0, 2, 1, face);
  } else { // brazos subiendo: codos afuera, manos a la altura de las orejas
    R(0, 6, 1, 3, fur2); R(10, 6, 1, 3, fur2); R(0, 4, 1, 2, fur); R(10, 4, 1, 2, fur);
    R(0, 3, 1, 1, face); R(10, 3, 1, 1, face);
  }
}

// F4: mono caído (resbalón), cuerpo entero sin escritorio, boca arriba; estrellitas que giran.
function drawFallen(R, frame, pal) {
  const [fur, fur2, face] = pal, STAR = '#ffe14d';
  R(0, 15, 16, 1, 'rgba(40,50,70,.35)');                                          // sombra
  R(1, 9, 6, 6, fur); R(2, 10, 4, 4, face); R(2, 11, 1, 1, DARK); R(4, 11, 1, 1, DARK); R(3, 13, 2, 1, '#5a1010'); // cabeza (ojos en X)
  R(7, 10, 6, 4, fur); R(8, 11, 4, 2, fur2);                                       // cuerpo
  R(8, 9, 1, 1, face); R(11, 14, 1, 1, face);                                      // manos
  if (frame) { R(13, 8, 2, 2, fur2); R(14, 7, 1, 1, DARK); } else { R(13, 11, 2, 2, fur2); R(15, 11, 1, 1, DARK); } // piernas pataleando
  if (frame) { R(1, 6, 1, 1, STAR); R(4, 5, 1, 1, STAR); R(7, 7, 1, 1, STAR); } else { R(2, 5, 1, 1, STAR); R(5, 7, 1, 1, STAR); R(6, 4, 1, 1, STAR); }
}

function buildSheet(pal, boss = false) {
  const cv = document.createElement('canvas');
  cv.width = COLS * CELL; cv.height = STATES.length * CELL;
  const c = cv.getContext('2d');
  STATES.forEach((s, row) => { for (let f = 0; f < FRAMES[s]; f++) drawMonkey(c, f * CELL, row * CELL, s, f, pal[0] ? pal : FUR[0], boss); });
  return cv;
}

const base = [];       // hojas a escala 1 (o PNG externos)
const scaled = new Map(); // `${variante}@${escala}` → canvas
const external = [];   // atlas externos opcionales

function baseSheet(v) { return base[v] || (base[v] = v === BOSS ? buildSheet(BOSS_PAL, true) : buildSheet(FUR[v % VARIANTS])); }

// Reemplazo por arte externo: imagen con COLS columnas × filas en el orden de STATES, celdas cuadradas.
// Una hoja vieja de 7 filas (antes de F4) sigue sirviendo: las filas que le falten salen de la hoja generada.
// Variante BOSS = el jefe.
export function registerAtlas(variant, image) { external[variant] = image; scaled.clear(); }

function getScaled(v, k) {
  const key = v + '@' + k;
  let s = scaled.get(key);
  if (!s) {
    s = document.createElement('canvas');
    s.width = COLS * CELL * k; s.height = STATES.length * CELL * k;
    const c = s.getContext('2d'); c.imageSmoothingEnabled = false;
    const gen = baseSheet(v), ext = external[v];
    c.drawImage(gen, 0, 0, gen.width, gen.height, 0, 0, s.width, s.height);
    if (ext) {
      const cell = ext.width / COLS, rows = Math.min(STATES.length, Math.round(ext.height / cell));
      c.clearRect(0, 0, s.width, rows * CELL * k);
      c.drawImage(ext, 0, 0, ext.width, rows * cell, 0, 0, s.width, rows * CELL * k);
    }
    scaled.set(key, s);
  }
  return s;
}

// Hoja de una variante (para exportar o revisar el atlas).
export function sheet(variant) { return external[variant] || baseSheet(variant); }

export function drawSprite(ctx, variant, state, frame, dx, dy, k) {
  const s = getScaled(variant, k), sz = CELL * k, row = STATES.indexOf(state);
  ctx.drawImage(s, frame * sz, row * sz, sz, sz, dx, dy, sz, sz);
}

// ---- F4: hoja de objetos (mismo formato: COLS columnas, una fila por objeto, cuadros de CELL×CELL) ----
export const PROPS = ['piedra', 'bollo', 'ojos', 'globo'];
export const PROP_FRAMES = { piedra: 1, bollo: 2, ojos: 2, globo: 1 };
const BUB_EDGE = '#1b1b1b', BUB_FILL = '#ffffff';
function buildProps() {
  const cv = document.createElement('canvas'); cv.width = COLS * CELL; cv.height = PROPS.length * CELL;
  const c = cv.getContext('2d');
  const at = (row, f) => (x, y, w, h, col) => { c.fillStyle = col; c.fillRect(f * CELL + x, row * CELL + y, w, h); };
  let R = at(0, 0);                                     // piedra (centro del cuadro = mano)
  R(6, 5, 4, 1, '#9aa0a8'); R(5, 6, 6, 4, '#7d838c'); R(6, 10, 4, 1, '#5d636b'); R(6, 6, 2, 1, '#b7bcc4'); R(10, 7, 1, 2, '#5d636b');
  for (let f = 0; f < 2; f++) {                         // bollo de papel (gira)
    R = at(1, f);
    R(6, 6, 4, 4, '#f2f2ea'); R(5, 7, 1, 2, '#d8d8cc'); R(10, 7, 1, 2, '#d8d8cc'); R(7, 5, 2, 1, '#d8d8cc'); R(7, 10, 2, 1, '#d8d8cc');
    if (f) { R(8, 7, 1, 1, '#a9a99c'); R(7, 8, 1, 1, '#a9a99c'); } else { R(7, 7, 1, 1, '#a9a99c'); R(8, 9, 1, 1, '#a9a99c'); }
  }
  R = at(2, 0); R(4, 3, 1, 1, '#fff7c2'); R(6, 3, 1, 1, '#fff7c2');   // ojos en la oscuridad (misma posición que en el mono)
  R = at(2, 1); R(4, 3, 1, 1, '#4a4526'); R(6, 3, 1, 1, '#4a4526');   // parpadeo
  // globo: plantilla de 3 partes (izquierda cols 0–4 con la colita, centro col 8 que se estira, derecha cols 11–15)
  R = at(3, 0);
  R(2, 0, 12, 1, BUB_EDGE); R(1, 1, 1, 7, BUB_EDGE); R(14, 1, 1, 7, BUB_EDGE); R(2, 1, 12, 7, BUB_FILL);
  R(2, 8, 1, 1, BUB_EDGE); R(5, 8, 9, 1, BUB_EDGE); R(3, 8, 2, 1, BUB_FILL); // base con hueco para la colita
  R(2, 9, 1, 2, BUB_EDGE); R(3, 9, 1, 1, BUB_FILL); R(4, 9, 1, 1, BUB_EDGE); R(3, 10, 1, 1, BUB_EDGE);
  return cv;
}
let propsBase = null, propsExt = null; const propsScaled = new Map();
export function registerProps(image) { propsExt = image; propsScaled.clear(); }
export function propSheet() { return propsExt || (propsBase ||= buildProps()); }
function getProps(k) {
  let s = propsScaled.get(k);
  if (!s) {
    const src = propSheet(); s = document.createElement('canvas'); s.width = COLS * CELL * k; s.height = PROPS.length * CELL * k;
    const c = s.getContext('2d'); c.imageSmoothingEnabled = false; c.drawImage(src, 0, 0, src.width, src.height, 0, 0, s.width, s.height);
    propsScaled.set(k, s);
  }
  return s;
}
// Dibuja un objeto con su cuadro arriba a la izquierda en (dx, dy).
export function drawProp(ctx, prop, frame, dx, dy, k) {
  const s = getProps(k), sz = CELL * k;
  ctx.drawImage(s, frame * sz, PROPS.indexOf(prop) * sz, sz, sz, dx, dy, sz, sz);
}
// F5: globos con la fuente VGA, dibujados en píxeles de dispositivo (capa de texto) a escala entera f.
// Cuerpo blanco con borde oscuro de 1 f y colita abajo a la izquierda. (x, y) = esquina superior izquierda.
// Cada globo (texto, escala, color) se arma una vez y queda en caché: en la gritadera hay ~95 a la vez.
export const BUBBLE_TAIL = 4; // alto de la colita, en unidades f
export function bubbleSize(text, f) { return { w: (Math.max(1, text.length) * GW + 8) * f, h: (GH + 6 + BUBBLE_TAIL) * f }; }
const bubbles = new Map();
export function drawBubble(ctx, text, x, y, f, color = '#1b1b1b') {
  const key = text + '|' + f + '|' + color;
  let cv = bubbles.get(key);
  if (!cv) {
    const { w, h } = bubbleSize(text, f), bh = h - BUBBLE_TAIL * f;
    cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    const c = cv.getContext('2d'), R = (x, y, w, h, col) => { c.fillStyle = col; c.fillRect(x * f, y * f, w * f, h * f); };
    const W = w / f, H = bh / f, edge = '#1b2230', fill = '#f6f8fb';
    R(1, 0, W - 2, H, edge); R(0, 1, W, H - 2, edge);           // borde con esquinas recortadas
    R(1, 1, W - 2, H - 2, fill);
    R(4, H - 1, 5, 1, fill);                                      // colita
    R(3, H - 1, 1, 2, edge); R(9, H - 1, 1, 1, edge); R(4, H, 4, 1, fill); R(8, H, 1, 1, edge);
    R(4, H + 1, 3, 1, fill); R(7, H + 1, 1, 1, edge); R(3, H + 1, 1, 2, edge); R(4, H + 2, 2, 1, fill); R(6, H + 2, 1, 1, edge);
    R(4, H + 3, 2, 1, edge);
    drawText(c, text, 4 * f, 3 * f, color, f);
    bubbles.set(key, cv);
  }
  ctx.drawImage(cv, x, y);
}
