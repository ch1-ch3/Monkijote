// Mono "títere": armado por partes y dibujado con código, en pixel art.
// Cada pose dice dónde van la cadera, el cuello, la cabeza, las manos y los pies; codos y rodillas se calculan solos.
// Cada especie cambia la cabeza y los colores. Se rasteriza a la resolución pedida (q píxeles por unidad), así queda
// nítido en cualquier tamaño: el contorno siempre mide 1 píxel y la luz viene de arriba a la izquierda.
// Geometría en unidades de una celda de 56 × 44 (piso en y = 41). El mono mira a la derecha.

export const CW = 56, CH = 44, PISO = 41;

// ---- colores ----
const hx = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
function rampa(hex, sombra = [22, 14, 36]) {
  const c = typeof hex === 'string' ? hx(hex) : hex;
  return { borde: mix(c, sombra, 0.74), osc: mix(c, sombra, 0.3), base: c, luz: mix(c, [255, 244, 222], 0.2) };
}

// Una especie por pelaje del juego (mismo orden que FUR en sprites.js: marrón, oscuro, gris, beige, negro, rojizo).
// cabeza: R radio del cráneo; hocicoL largo del hocico; orejaR tamaño de la oreja (0 = no se ve).
export const ESPECIES = {
  chimpance: { nombre: 'Chimpancé', pelo: '#5e3b25', cara: '#d6a184', hocico: '#e3b497', oreja: '#c48a70', mano: '#c48a70', orejaR: 2.1, hocicoL: 2.4, R: 5.8 },
  capuchino: { nombre: 'Capuchino', pelo: '#4a3222', cara: '#f0d6b8', hocico: '#f4dec4', oreja: '#e2c09c', mano: '#3a281b', orejaR: 1.4, hocicoL: 1.7, R: 5.6,
    gorro: '#24170f', pecho: '#ecd3a8', cola: 'arriba' },
  macaco: { nombre: 'Macaco', pelo: '#8d8676', cara: '#e7a293', hocico: '#eeb0a2', oreja: '#d98f80', mano: '#c98c7e', orejaR: 1.5, hocicoL: 2.0, R: 5.6,
    colaCorta: true, mejilla: '#a49c8a' },
  mandril: { nombre: 'Mandril', pelo: '#6f6a43', cara: '#545e6c', hocico: '#3d7bcc', oreja: '#545e6c', mano: '#4b505b', orejaR: 0.9, hocicoL: 3.7, R: 5.7,
    nariz: '#d8343a', barba: '#d9ad45', hocicoClaro: '#86b6ee' },
  aullador: { nombre: 'Aullador', pelo: '#262021', cara: '#3c3231', hocico: '#4a3e3b', oreja: '#3c3231', mano: '#3c3231', orejaR: 1.0, hocicoL: 2.3, R: 5.8,
    lomo: '#8e3c1f', barba: '#262021', cola: 'arriba' },
  orangutan: { nombre: 'Orangután', pelo: '#a5501f', cara: '#5d463a', hocico: '#76594a', oreja: '#5d463a', mano: '#5d463a', orejaR: 0, hocicoL: 2.0, R: 6.2,
    mejillas: '#4e3a30', largo: true, sinCola: true },
};
const SILLA = '#8a97a8', SILLA2 = '#5f6b7c', MADERA = '#c07a4a', MADERA2 = '#995b33', METAL = '#8c96a3', TECLA = '#6f7b8c',
  BANANA = '#f2cf3a', ESTRELLA = '#ffe14d';

// ---- formas (en unidades) ----
const capsula = (a, b, r) => ({ t: 'cap', a, b, r });
const circulo = (c, r) => ({ t: 'circ', c, r });
const elipse = (c, rx, ry, ang = 0) => ({ t: 'eli', c, rx, ry, ca: Math.cos(ang), sa: Math.sin(ang) });
const rect = (x0, y0, x1, y1) => ({ t: 'rect', x0, y0, x1, y1 });
const poli = (...p) => ({ t: 'poli', p });
function dentro(f, x, y) {
  switch (f.t) {
    case 'cap': {
      const dx = f.b[0] - f.a[0], dy = f.b[1] - f.a[1], L = dx * dx + dy * dy || 1;
      const t = Math.max(0, Math.min(1, ((x - f.a[0]) * dx + (y - f.a[1]) * dy) / L));
      const px = f.a[0] + t * dx - x, py = f.a[1] + t * dy - y; return px * px + py * py <= f.r * f.r;
    }
    case 'circ': return (x - f.c[0]) ** 2 + (y - f.c[1]) ** 2 <= f.r * f.r;
    case 'eli': { const dx = x - f.c[0], dy = y - f.c[1], u = dx * f.ca + dy * f.sa, v = -dx * f.sa + dy * f.ca; return (u / f.rx) ** 2 + (v / f.ry) ** 2 <= 1; }
    case 'rect': return x >= f.x0 && x < f.x1 && y >= f.y0 && y < f.y1;
    case 'poli': { let c = false; const p = f.p; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > y) !== (p[j][1] > y) && x < (p[j][0] - p[i][0]) * (y - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) c = !c; return c; }
  }
}
const add = (a, b) => [a[0] + b[0], a[1] + b[1]];
const lerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];

// Dos huesos (brazo o pierna): el codo va abajo; con lado = ±1, hacia ese lado en x.
function ik(S, T, L1, L2, lado = 0) {
  let dx = T[0] - S[0], dy = T[1] - S[1], d = Math.hypot(dx, dy) || 0.01;
  const max = L1 + L2 - 0.05; if (d > max) { T = [S[0] + dx / d * max, S[1] + dy / d * max]; dx = T[0] - S[0]; dy = T[1] - S[1]; d = max; }
  const a = Math.acos(Math.max(-1, Math.min(1, (L1 * L1 + d * d - L2 * L2) / (2 * L1 * d)))), th = Math.atan2(dy, dx);
  const e1 = [S[0] + L1 * Math.cos(th + a), S[1] + L1 * Math.sin(th + a)], e2 = [S[0] + L1 * Math.cos(th - a), S[1] + L1 * Math.sin(th - a)];
  return { codo: lado ? ((e1[0] - e2[0]) * lado > 0 ? e1 : e2) : (e1[1] > e2[1] ? e1 : e2), fin: T };
}

// ---- poses ----
// Las 12 del juego (mismo nombre que en sprites.js). t = tiempo en ms.
export const POSES = ['teclear', 'parado', 'comer', 'gritar', 'enojado', 'dormir', 'estirarse', 'aplaudir', 'roto', 'caminar', 'caido', 'vacio'];
const BRAZO = [7.5, 7.3]; // los monos tienen brazos largos
const SENTADO = { cadera: [20, 27.2], pieA: [28, 36.8], pieF: [29.9, 37] };
function pose(nombre, t) {
  const p = { ...SENTADO, cuello: [22.4, 16.6], cabezaD: [1.8, -5.3], inclina: 0, boca: 'cerrada', ojos: 'abiertos',
    manoA: [35.2, 24], manoF: [38.8, 24], abreA: 0, abreF: 0, silla: 0, escritorio: true, teclado: 'sano', cola: null, extras: [] };
  const f2 = (ms) => Math.floor(t / ms) % 2;
  switch (nombre) {
    case 'teclear': { const s = f2(140); p.manoA = [35, 24 - s * 0.9]; p.manoF = [38.8, 24 - (1 - s) * 0.9]; break; }
    case 'parado': break;
    case 'comer': { const m = f2(260); p.manoF = [28.6, 13.4 + m * 0.6]; p.banana = m; p.boca = m ? 'mastica' : 'abierta'; break; }
    case 'gritar': { const s = f2(120); p.cuello = [21.8, 16.2]; p.cabezaD = [1.2, -5.3]; p.inclina = -0.28;
      p.manoA = [12.5 - s * 0.6, 5 + s * 0.5]; p.manoF = [34 + s * 0.6, 5 - s * 0.4]; p.boca = 'grito'; p.ojos = 'cerrados'; p.abreA = -1; p.abreF = 1; break; }
    case 'enojado': { const s = f2(110); p.cuello = [23.4, 17.4]; p.cabezaD = [2.4, -4.8]; p.inclina = 0.12;
      p.manoA = [35.5, 21.4 + s * 2.6]; p.manoF = [39, 24 - s * 2.6]; p.ojos = 'enojados'; p.boca = 'dientes'; break; }
    case 'dormir': { const r = Math.sin(t / 900 * Math.PI) * 0.35; p.cuello = [26, 19.8 + r * 0.3]; p.cabezaD = [5.4, 0.4 + r]; p.inclina = 0.38;
      p.manoA = [35.5, 24.6]; p.manoF = [32.5, 24.6]; p.ojos = 'cerrados'; break; }
    case 'estirarse': { const u = (Math.sin(t / 700) + 1) / 2; p.cuello = [21.6, 16 - u]; p.cabezaD = [1.2, -5.3]; p.inclina = -0.32;
      p.manoA = [17 - u, 6 - u * 3]; p.manoF = [24 + u, 5.2 - u * 3]; p.abreA = -1; p.abreF = 1; p.boca = 'bostezo'; p.ojos = 'cerrados'; break; }
    case 'aplaudir': { const s = f2(160); p.cadera = [19.5, 22.8]; p.pieA = [18.4, 40]; p.pieF = [22.4, 40]; p.cuello = [21.4, 11.6]; p.cabezaD = [1.8, -5.3];
      p.manoA = [28.4 - s * 1.6, 14.6]; p.manoF = [28.4 + s * 0.4, 14.4]; p.silla = -6; p.boca = 'abierta'; break; }
    case 'roto': { const s = f2(700); p.teclado = 'roto'; p.cuello = [22, 17]; p.cabezaD = [1.6, -5]; p.inclina = 0.1;
      p.manoA = [35.5, 24.2]; p.manoF = s ? [21.8, 6.6] : [33.5, 22.6]; p.boca = 'triste'; p.ojos = 'tristes'; break; }
    case 'caminar': { const c = (t / 560) * Math.PI * 2, s = Math.sin(c), b = Math.abs(Math.cos(c)) * 0.6;
      p.escritorio = false; p.silla = null; p.cadera = [26, 23.2 - b]; p.cuello = [27.6, 12.6 - b]; p.cabezaD = [1.8, -5.3];
      p.pieA = [26 - s * 4, 40 - Math.max(0, -Math.cos(c)) * 1.4]; p.pieF = [26 + s * 4, 40 - Math.max(0, Math.cos(c)) * 1.4];
      p.manoA = [26 + s * 3.4, 27.5]; p.manoF = [26 - s * 3.4, 27.5]; p.cola = 'arriba'; break; }
    case 'caido': { const s = f2(300); p.escritorio = false; p.silla = null; p.cadera = [30, 37.2]; p.cuello = [19.6, 36.2]; p.cabezaD = [-5, -0.6]; p.inclina = -1.45;
      p.pieA = [36 + s * 1.5, 27 - s]; p.pieF = [39 - s * 1.5, 28 + s]; p.manoA = [17 - s, 29]; p.manoF = [24 + s, 28.5]; p.abreA = -1; p.abreF = 1;
      p.ojos = 'mareados'; p.boca = 'abierta'; p.cola = 'suelo'; p.extras.push({ estrellas: s }); break; }
    case 'vacio': p.mono = false; break;
  }
  return p;
}

// ---- armado (orden = de atrás para adelante). Cada parte: { g: grupo (sin contorno adentro del grupo), c: rampa, f: [formas], pelo } ----
function partes(esp, nombre, t, conMono = true) {
  const E = ESPECIES[esp], P = pose(nombre, t), hayMono = conMono && P.mono !== false;
  const pelo = rampa(E.pelo), atras = rampa(mix(hx(E.pelo), [16, 10, 26], 0.22)), cara = rampa(E.cara), hoc = rampa(E.hocico), oreja = rampa(E.oreja), mano = rampa(E.mano);
  const L = [], det = [];
  const parte = (g, c, ...f) => L.push({ g, c, f });
  const peludo = (g, c, ...f) => L.push({ g, c, f, pelo: true });
  // silla (P.silla = corrimiento en x; null = no hay silla)
  if (P.silla != null) {
    const sx = P.silla, s1 = rampa(SILLA), s2 = rampa(SILLA2), m = rampa(METAL);
    parte('respaldo', s1, capsula([11.4 + sx, 14.8], [11.4 + sx, 25.6], 1.7));
    parte('columna', s2, rect(17.6 + sx, 29, 19.6 + sx, 36.6));
    parte('base', s2, capsula([12.6 + sx, 37.6], [25.8 + sx, 37.6], 0.95));
    parte('ruedas', m, circulo([13.1 + sx, 39.7], 1.25), circulo([19.4 + sx, 39.7], 1.25), circulo([25.6 + sx, 39.7], 1.25));
    if (!hayMono || sx) parte('asiento', s1, capsula([12.4 + sx, 28.4], [25.6 + sx, 28.4], 1.3));
  }
  if (hayMono) {
    // cola
    if (!E.sinCola) {
      const a = add(P.cadera, [-4.2, 2.6]), tipo = P.cola || E.cola || 'cuelga';
      const pts = tipo === 'arriba' ? [a, add(a, [-3.4, 1.6]), add(a, [-6.2, -0.8]), add(a, [-6.8, -4.6]), add(a, [-5.2, -6.6])]
        : tipo === 'suelo' ? [add(P.cadera, [3, 0.4]), add(P.cadera, [7, 1.6]), add(P.cadera, [10.5, 1.8]), add(P.cadera, [12.6, 0.2])]
        : [a, add(a, [-2.6, 4]), add(a, [-4.6, 8.8]), add(a, [-7.4, 9.6]), add(a, [-8.2, 7.4])];
      const n = E.colaCorta ? 2 : pts.length - 1;
      for (let i = 0; i < n; i++) peludo('cola', atras, capsula(pts[i], pts[i + 1], 1 - i * 0.05));
    }
    // pierna de atrás
    const caderaA = P.cadera, rA = ik(caderaA, P.pieA, 7.8, 9.4, 1);
    peludo('piernaA', atras, capsula(caderaA, rA.codo, 2.3), capsula(rA.codo, rA.fin, 1.65));
    parte('pieA', rampa(mix(hx(E.mano), [16, 10, 26], 0.2)), capsula(rA.fin, add(rA.fin, [2.6, 0.7]), 1.15));
    if (P.silla != null && !P.silla) parte('asiento', rampa(SILLA), capsula([12.4, 28.4], [25.6, 28.4], 1.3));
    // brazo de atrás (la mano va recién arriba del escritorio)
    const hombroA = add(P.cuello, [-0.8, 1.7]), bA = ik(hombroA, P.manoA, BRAZO[0], BRAZO[1], P.abreA);
    peludo('brazoA', atras, capsula(hombroA, bA.codo, 1.75), capsula(bA.codo, bA.fin, 1.5));
    var manoAtras = bA.fin;
    // torso
    peludo('torso', pelo, capsula(P.cadera, P.cuello, 4.3), circulo(add(P.cadera, [0.8, -0.2]), 4.6));
    if (E.largo) peludo('torso', pelo, capsula(add(P.cuello, [-3.2, 1.5]), add(P.cadera, [-3.6, 1.4]), 2.2), capsula(add(P.cuello, [2.8, 3]), add(P.cuello, [3.2, 7.5]), 1.6));
    if (E.pecho) parte('torso', rampa(E.pecho), capsula(add(P.cuello, [2.3, 0.6]), add(P.cuello, [2.6, 5.2]), 1.9));
    if (E.lomo) peludo('torso', rampa(E.lomo), capsula(add(P.cadera, [-2.8, -2.4]), add(P.cuello, [-2.6, 1.4]), 1.7));
    // pierna de adelante
    const caderaF = add(P.cadera, [1.3, 0.4]), rF = ik(caderaF, P.pieF, 7.8, 9.4, 1);
    peludo('piernaF', pelo, capsula(caderaF, rF.codo, 2.45), capsula(rF.codo, rF.fin, 1.75));
    parte('pieF', mano, capsula(rF.fin, add(rF.fin, [2.7, 0.7]), 1.2));
  }
  // escritorio
  if (P.escritorio) {
    const m = rampa(METAL), tec = rampa(TECLA);
    parte('pata', m, rect(33, 27.4, 34.6, 41), rect(52, 27.4, 53.6, 41));
    parte('cajon', rampa(MADERA2), rect(43.5, 27, 53.2, 33.4));
    parte('tirador', m, rect(47, 29.6, 49.6, 30.6));
    parte('escritorio', rampa(MADERA), rect(31.5, 25.2, 55, 28));
    if (P.teclado === 'roto') {
      parte('teclado', tec, poli([33.4, 25.2], [37.6, 24.4], [38.2, 25.2]), poli([39.2, 25.2], [39.8, 23.2], [43.4, 24.2], [43.2, 25.2]));
      parte('migas', rampa('#a9b3c0'), rect(42, 22.4, 43, 23.2), rect(45.6, 23.6, 46.4, 24.4), rect(37.2, 23, 38, 23.8));
    } else parte('teclado', tec, rect(33.4, 24.2, 43, 25.4));
    parte('mouse', rampa('#c9d1dc'), elipse([48.6, 24.8], 1.3, 0.8));
  }
  if (hayMono) {
    parte('manoA', mano, circulo(manoAtras, 1.5));
    // cabeza
    const C = add(P.cuello, P.cabezaD), R = E.R, ci = Math.cos(P.inclina), si = Math.sin(P.inclina);
    const rot = (dx, dy) => [C[0] + dx * ci - dy * si, C[1] + dx * si + dy * ci];
    peludo('cuello', pelo, capsula(P.cuello, C, 2.7));
    peludo('cabeza', pelo, circulo(C, R));
    if (E.largo) peludo('cabeza', pelo, elipse(rot(-1.8, 1.4), 4.2, 5.2));
    if (E.gorro) parte('cabeza', rampa(E.gorro), elipse(rot(-0.4, -3.2), 4.4, 2.5));
    if (E.orejaR) { parte('oreja', oreja, circulo(rot(-1.7, -0.1), E.orejaR)); det.push({ f: circulo(rot(-1.5, 0), E.orejaR * 0.45), c: oreja.osc }); }
    if (E.mejillas) parte('cara', rampa(E.mejillas), elipse(rot(0.9, 0.9), 2.4, 4.6));
    parte('cara', cara, elipse(rot(2.4, 0.5), 3.4, 3.9));
    if (E.mejilla) parte('cara', rampa(E.mejilla), elipse(rot(0.6, 2.4), 1.8, 1.4));
    const hl = E.hocicoL, abre = { grito: 1.6, bostezo: 1.9, abierta: 0.5, dientes: 0.4 }[P.boca] || 0;
    parte('hocico', hoc, elipse(rot(3.3 + hl * 0.55, 2.3), hl, 1.9), elipse(rot(3.2 + hl * 0.5, 3.5 + abre), hl * 0.82, 1.2));
    if (E.hocicoClaro) parte('hocico', rampa(E.hocicoClaro), elipse(rot(3.3 + hl * 0.5, 1.6), hl * 0.8, 0.7));
    if (E.nariz) parte('hocico', rampa(E.nariz), capsula(rot(2.9, 0.6), rot(3.3 + hl * 1.4, 1.6), 0.78));
    if (E.barba) parte('barba', rampa(E.barba), elipse(rot(1.2, 4.7 + abre * 0.6), 2.6, 1.6));
    // brazo de adelante
    const hombroF = add(P.cuello, [0.6, 2]), bF = ik(hombroF, P.manoF, BRAZO[0], BRAZO[1], P.abreF);
    peludo('brazoF', pelo, capsula(hombroF, bF.codo, 1.9), capsula(bF.codo, bF.fin, 1.6));
    parte('manoF', mano, circulo(bF.fin, 1.6));
    if (P.banana != null) parte('banana', rampa(BANANA, [90, 60, 10]), capsula(add(bF.fin, [0.4, -0.6]), add(bF.fin, [1.6, -0.6 - (P.banana ? 2.2 : 3.4)]), 0.95));
    // cara: ojos, cejas, nariz y boca (se pintan encima, sin contorno)
    const ojo = rot(2.9, -0.7), negro = [22, 14, 14], ceja = mix(cara.base, [30, 18, 18], 0.55);
    const t2 = { abiertos: 0, enojados: 0, tristes: 0 };
    if (P.ojos in t2) {
      det.push({ f: elipse(ojo, 0.95, 0.8), c: [244, 240, 232] }, { f: circulo(add(ojo, [0.35, 0.05]), 0.6), c: negro }, { f: circulo(add(ojo, [0.1, -0.3]), 0.22), c: [255, 255, 255] });
      const cj = P.ojos === 'enojados' ? [rot(1.7, -2.5), rot(3.9, -1.3)] : P.ojos === 'tristes' ? [rot(1.8, -1.6), rot(3.8, -2.4)] : [rot(1.7, -2), rot(3.9, -1.9)];
      det.push({ f: capsula(cj[0], cj[1], 0.42), c: ceja });
    } else if (P.ojos === 'cerrados') det.push({ f: capsula(rot(2.1, -0.5), rot(3.6, -0.4), 0.33), c: negro }, { f: capsula(rot(1.8, -1.9), rot(3.9, -1.8), 0.4), c: ceja });
    else if (P.ojos === 'mareados') det.push({ f: capsula(rot(2.2, -1.4), rot(3.6, 0), 0.3), c: negro }, { f: capsula(rot(2.2, 0), rot(3.6, -1.4), 0.3), c: negro });
    det.push({ f: circulo(rot(3.2 + hl * 1.02, 1.6), 0.32), c: mix(hoc.base, negro, 0.65) }); // fosa nasal
    const bc = rot(3.4 + hl * 0.7, 3.2 + abre * 0.5), bocaCol = [74, 16, 22];
    if (P.boca === 'grito' || P.boca === 'bostezo') det.push({ f: elipse(bc, hl * 0.62, abre * 0.62), c: bocaCol }, { f: elipse(add(bc, [-0.2, abre * 0.3]), hl * 0.35, 0.45), c: [205, 80, 92] }, { f: rect(bc[0] - hl * 0.4, bc[1] - abre * 0.62, bc[0] + hl * 0.4, bc[1] - abre * 0.62 + 0.45), c: [245, 240, 228] });
    else if (P.boca === 'abierta') det.push({ f: elipse(bc, hl * 0.4, 0.55), c: bocaCol });
    else if (P.boca === 'dientes') det.push({ f: elipse(bc, hl * 0.5, 0.5), c: [245, 240, 228] }, { f: capsula(add(bc, [-hl * 0.5, 0]), add(bc, [hl * 0.5, 0]), 0.14), c: [120, 90, 90] });
    else if (P.boca === 'triste') det.push({ f: capsula(add(bc, [-hl * 0.5, 0.3]), add(bc, [hl * 0.4, -0.1]), 0.26), c: mix(hoc.base, negro, 0.6) });
    else det.push({ f: capsula(add(bc, [-hl * 0.5, 0]), add(bc, [hl * 0.45, -0.2]), 0.26), c: mix(hoc.base, negro, 0.55) });
    for (const e of P.extras) if (e.estrellas != null) {
      const c0 = add(C, [0, -8]);
      for (let i = 0; i < 3; i++) { const a = t / 300 + i * 2.1, s = add(c0, [Math.cos(a) * 4.5, Math.sin(a) * 1.4]); parte('estrella' + i, rampa(ESTRELLA, [120, 80, 0]), poli(add(s, [0, -1.3]), add(s, [0.45, -0.4]), add(s, [1.3, 0]), add(s, [0.45, 0.4]), add(s, [0, 1.3]), add(s, [-0.45, 0.4]), add(s, [-1.3, 0]), add(s, [-0.45, -0.4]))); }
    }
  }
  return { L, det };
}

// ---- rasterizado con contorno, luz y textura de pelo ----
const ruido = (x, y) => { let h = (x * 374761393 + y * 668265263) | 0; h = (h ^ (h >>> 13)) * 1274126177 | 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
export function rasterizar(esp, nombre, t, q = 1, conMono = true) {
  const W = Math.round(CW * q), H = Math.round(CH * q), { L, det } = partes(esp, nombre, t, conMono);
  const id = new Int16Array(W * H).fill(-1);
  for (let i = 0; i < L.length; i++) {
    const P = L[i];
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const ux = (x + 0.5) / q, uy = (y + 0.5) / q;
      if (P.f.some(f => dentro(f, ux, uy))) id[y * W + x] = i;
    }
  }
  const mismo = (a, b) => b >= 0 && (a === b || L[a].g === L[b].g);
  const at = (x, y) => (x < 0 || y < 0 || x >= W || y >= H ? -1 : id[y * W + x]);
  const d = new Uint8ClampedArray(W * H * 4);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = id[y * W + x]; if (i < 0) continue;
    const P = L[i], c = P.c, n = [at(x, y - 1), at(x, y + 1), at(x - 1, y), at(x + 1, y)];
    let col;
    if (n.some(j => j < i && !mismo(i, j))) col = n.some(j => j < 0) ? c.borde : mix(c.borde, c.osc, 0.45); // contorno: fuerte afuera, suave adentro
    else {
      const arriba = !mismo(i, at(x, y - 1)) || !mismo(i, at(x - 1, y));
      const abajo = !mismo(i, at(x, y + 1)) || !mismo(i, at(x, y + 2)) || !mismo(i, at(x + 1, y));
      col = arriba ? c.luz : abajo ? c.osc : c.base;
      // pelo: mechones finos en diagonal (1 px, a cualquier resolución)
      if (P.pelo && col !== c.luz && ((x + 2 * y) % 5 === 0) && ruido(x, y) < 0.55) col = mix(col, c.osc, col === c.osc ? 0.5 : 0.75);
      else if (P.pelo && col === c.base && ruido(x + 7, y) < 0.06) col = mix(c.base, c.luz, 0.6);
    }
    const k = (y * W + x) * 4; d[k] = col[0]; d[k + 1] = col[1]; d[k + 2] = col[2]; d[k + 3] = 255;
  }
  const CARA = new Set(['cabeza', 'cara', 'hocico', 'oreja', 'barba']); // los detalles solo van sobre la cabeza (no sobre un brazo que pasa adelante)
  for (const e of det) {
    const f = e.f;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const k = (y * W + x) * 4; if (!d[k + 3] || !CARA.has(L[id[y * W + x]].g)) continue;
      if (dentro(f, (x + 0.5) / q, (y + 0.5) / q)) { d[k] = e.c[0]; d[k + 1] = e.c[1]; d[k + 2] = e.c[2]; }
    }
  }
  return new ImageData(d, W, H);
}
export function dibujarTitere(ctx, esp, nombre, t, q = 1, x0 = 0, y0 = 0) {
  const img = rasterizar(esp, nombre, t, q);
  const tmp = document.createElement('canvas'); tmp.width = img.width; tmp.height = img.height; tmp.getContext('2d').putImageData(img, 0, 0);
  ctx.drawImage(tmp, x0, y0);
  return tmp;
}
