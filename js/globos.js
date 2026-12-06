// Globos de historieta (los sonidos de los monos): letra propia en negrita de 5×7, forma según el tipo de globo y
// tamaño según la profundidad (chicos al fondo, grandes adelante). Se arman en "píxeles de globo" y se agrandan sin
// suavizar, como el resto del pixel art. Tipos: normal (globo redondeado), grito (con picos), golpe (estallido: PLAF,
// PRRRT, CUIC) y zzz (nube de pensamiento).
const G = {
  A: '.###.#...##...#######...##...##...#', B: '####.#...##...#####.#...##...#####.', C: '.###.#...##....#....#....#...#.###.',
  D: '####.#...##...##...##...##...#####.', E: '######....#....####.#....#....#####', F: '######....#....####.#....#....#....',
  G: '.###.#...##....#.####...##...#.####', H: '#...##...##...#######...##...##...#', I: '.###...#....#....#....#....#...###.',
  J: '..###...#....#....#....##..#..##...', K: '#...##..#.#.#..##...#.#..#..#.#...#', L: '#....#....#....#....#....#....#####',
  M: '#...###.###.#.##.#.##...##...##...#', N: '#...###..##.#.##..###...##...##...#', Ñ: '.###......#...###..##.#.##..###...#',
  O: '.###.#...##...##...##...##...#.###.', P: '####.#...##...#####.#....#....#....', Q: '.###.#...##...##...##.#.##..#..##.#',
  R: '####.#...##...#####.#.#..#..#.#...#', S: '.#####....#.....###.....#....#####.', T: '#####..#....#....#....#....#....#..',
  U: '#...##...##...##...##...##...#.###.', V: '#...##...##...##...##...#.#.#...#..', W: '#...##...##...##.#.##.#.##.#.#.#.#.',
  X: '#...##...#.#.#...#...#.#.#...##...#', Y: '#...##...#.#.#...#....#....#....#..', Z: '#####....#...#...#...#...#....#####',
  '!': '..#....#....#....#....#.........#..', '¡': '..#.........#....#....#....#....#..', '?': '.###.#...#....#...#...#.........#..',
  '¿': '..#.........#...#...#....#...#.###.', '.': '................................#..', ',': '.........................#...#.....',
  '0': '.###.#...##..###.#.###..##...#.###.', '1': '..#...##....#....#....#....#...###.', '2': '.###.#...#....#..##..#...#....#####',
  '3': '####.....#....#.###.....#....#####.', '4': '...#...##..#.#.#..#.#####...#....#.', '5': '######....####.....#....##...#.###.',
  '6': '.###.#....#....####.#...##...#.###.', '7': '#####....#...#...#...#....#....#...', '8': '.###.#...##...#.###.#...##...#.###.',
  '9': '.###.#...##...#.####....#....#.###.', '-': '................###................', ':': '.......#..............#............',
};
const ANGOSTOS = new Set(['!', '¡', '.', ',', ':']);
const glifo = ch => G[ch] || G[ch.toUpperCase()] || (ch === ' ' ? null : G['?']);
// Ancho de un carácter (negrita: cada trazo se ensancha un píxel a la derecha) y su avance.
const avance = ch => (ch === ' ' ? 4 : ANGOSTOS.has(ch) ? 4 : 7);
function anchoTexto(t) { let w = 0; for (const ch of t) w += avance(ch); return Math.max(1, w - 1); }
function letra(c, ch, x, y, col) {
  const g = glifo(ch); if (!g) return;
  const dx = ANGOSTOS.has(ch) ? -1 : 0; c.fillStyle = col;
  for (let r = 0; r < 7; r++) for (let k = 0; k < 5; k++) if (g[r * 5 + k] === '#') c.fillRect(x + k + dx, y + r, 2, 1);
}
// Corta en dos renglones los globos largos (en el espacio antes de un ¡ o ¿, si hay).
function renglones(t) {
  if (t.length <= 12) return [t];
  let i = -1, mejor = Infinity; // el espacio más cerca del medio (antes de un ¡ o ¿ vale un poco más)
  for (let k = 0; k < t.length; k++) if (t[k] === ' ') { const v = Math.abs(k - t.length / 2) - (/[¡¿]/.test(t[k + 1]) ? 2 : 0); if (v < mejor) { mejor = v; i = k; } }
  return i > 0 ? [t.slice(0, i), t.slice(i + 1)] : [t];
}

export const ESTILO = {
  normal: { fondo: '#fffaf0', tinta: '#2a2433', borde: '#2a2433' },
  grito: { fondo: '#fff1a8', tinta: '#c0262d', borde: '#5a1018' },
  golpe: { fondo: '#ffcf3a', tinta: '#8a1d00', borde: '#5a1a00' },
  zzz: { fondo: '#e9f0ff', tinta: '#3a5bc7', borde: '#2b3c80' },
};
const cache = new Map();
// Arma el globo en píxeles de globo. Devuelve { cv, tx, ty }: tx, ty es la punta de la colita (donde va el que habla).
export function armarGlobo(text, kind = 'normal') {
  const key = kind + '|' + text; let g = cache.get(key); if (g) return g;
  const E = ESTILO[kind] || ESTILO.normal, L = renglones(text), tw = Math.max(...L.map(anchoTexto)), th = L.length * 9 - 2;
  const pico = kind === 'grito' || kind === 'golpe', mx = pico ? 9 : 5, my = pico ? 6 : 3;
  const bw = tw + 2 * mx, bh = th + 2 * my, cola = kind === 'zzz' ? 9 : 6, W = bw + 4, H = bh + cola + 3;
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  // willReadFrequently: lienzo en memoria (no en la GPU); si no, el getImageData de abajo frena la GPU 100+ ms en la gritadera
  const c = cv.getContext('2d', { willReadFrequently: true });
  const forma = (ox, oy) => { // el contorno del globo (sin la colita), corrido ox, oy
    c.beginPath();
    if (kind === 'normal') c.roundRect(ox + 0.5, oy + 0.5, bw - 1, bh - 1, Math.min(5, bh / 2 - 1));
    else if (kind === 'zzz') { const n = Math.max(5, Math.round(bw / 7)); for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2; c.moveTo(ox + bw / 2 + Math.cos(a) * (bw / 2 - 3) + 4, oy + bh / 2 + Math.sin(a) * (bh / 2 - 3)); c.arc(ox + bw / 2 + Math.cos(a) * (bw / 2 - 3), oy + bh / 2 + Math.sin(a) * (bh / 2 - 3), 4, 0, Math.PI * 2); } c.rect(ox + 4, oy + 3, bw - 8, bh - 6); }
    else { // picos alrededor de una elipse: el grito más parejo, el golpe desparejo
      const n = Math.max(10, Math.round((bw + bh) / (kind === 'golpe' ? 5 : 6))), rx = bw / 2, ry = bh / 2, cx = ox + rx, cy = oy + ry;
      for (let i = 0; i <= 2 * n; i++) { const a = i / (2 * n) * Math.PI * 2, f = i % 2 ? 0.78 : (kind === 'golpe' ? (i % 4 ? 1.0 : 0.92) : 1); const x = cx + Math.cos(a) * rx * f, y = cy + Math.sin(a) * ry * f; i ? c.lineTo(x, y) : c.moveTo(x, y); }
      c.closePath();
    }
  };
  const tx = Math.min(10, bw / 3), ty = bh + cola;
  const colita = (ox, oy) => {
    if (kind === 'zzz') { c.moveTo(ox + tx + 3.5, oy + bh + 2.5); c.arc(ox + tx + 2, oy + bh + 2.5, 2, 0, Math.PI * 2); c.moveTo(ox + tx + 1, oy + bh + 7); c.arc(ox + tx, oy + bh + 7, 1.2, 0, Math.PI * 2); return; }
    c.moveTo(ox + tx + 2, oy + bh - 2); c.lineTo(ox + tx - 1, oy + ty); c.lineTo(ox + tx + 8, oy + bh - 2);
  };
  // sombra, después el globo con su borde (el borde: el mismo dibujo un píxel más grande, oscuro)
  c.fillStyle = 'rgba(30,24,40,.35)'; forma(2, 2); colita(2, 2); c.fill();
  c.fillStyle = E.borde; forma(0, 0); colita(0, 0); c.fill(); c.lineWidth = 2; c.strokeStyle = E.borde; c.stroke();
  c.fillStyle = E.fondo; c.save(); c.translate(1, 1); c.scale((bw - 2) / bw, (bh - 2) / bh); forma(0, 0); c.restore(); c.fill();
  c.beginPath(); if (kind !== 'zzz') { c.moveTo(tx + 2.8, bh - 3); c.lineTo(tx + 0.2, ty - 2.2); c.lineTo(tx + 6.6, bh - 3); } else { c.arc(tx + 2, bh + 2.5, 1, 0, Math.PI * 2); } c.fill();
  // pixel art: cada píxel queda entero (sin bordes a medio pintar)
  const im = c.getImageData(0, 0, W, H), d = im.data;
  for (let i = 3; i < d.length; i += 4) d[i] = d[i] >= 110 ? 255 : 0;
  c.putImageData(im, 0, 0);
  if (kind === 'normal' || kind === 'zzz') { c.fillStyle = 'rgba(255,255,255,.7)'; c.fillRect(3, 2, Math.max(2, bw * 0.3), 1); } // brillo arriba
  L.forEach((t, r) => { let x = Math.round((bw - anchoTexto(t)) / 2), y = my + r * 9; for (const ch of t) { letra(c, ch, x, y, E.tinta); x += avance(ch); } });
  g = { cv, tx, ty, w: W, h: H }; cache.set(key, g); return g;
}
// Escala de píxel del globo según la profundidad k del que habla y los píxeles de dispositivo por píxel lógico D.
// Chicos (pedido del usuario, 2026-12-05): con muchos hablando a la vez tapaban la sala. Antes: tope D × 1,6 y k × D × 0,55.
export const escalaGlobo = (k, D) => Math.max(1, Math.min(Math.ceil(D * 0.9), Math.round(k * D * 0.32)));
// Aparece con un rebote corto (t: ms desde que salió) y se desvanece al final (resta: ms que le quedan).
export function popGlobo(t, resta) {
  const e = t < 90 ? 0.55 + 0.6 * (t / 90) : t < 170 ? 1.15 - 0.15 * ((t - 90) / 80) : 1;
  return { e, a: Math.max(0, Math.min(1, resta / 180)) };
}
