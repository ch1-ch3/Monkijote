// F10 (D49): la sala en perspectiva de un punto, como la referencia del usuario (Arte/1796166699152.jpg): mesas largas
// que van hacia la pantalla del fondo, monos enfrentados a los dos lados, pasillo central, uno entre mesas y uno por
// afuera, y un pasillo cruzado adelante. Puro (sin DOM): lo usan la escena, los eventos, el jefe y las pruebas.
//
// Mundo en unidades del títere (js/titere3d.js): X a lo ancho (0 = medio del pasillo), Z hacia el fondo, h hacia arriba.
// Cámara con el eje horizontal: el horizonte queda en y = HOR y un punto del piso a la profundidad Z cae en
// y = HOR + C / Z; a esa profundidad una unidad mide s = FC / Z px lógicos y k = s / U (la k de siempre: 1 al fondo, ~3 adelante).
export const U = 0.58;                 // px lógicos por unidad del títere cuando k = 1
export const HOR = 30, C = 55400;      // horizonte y constante de profundidad (k = (y − 30) / 100, como kSuave)
export const FC = U * C / 100;
export const PASO = 34;                // de un lugar al siguiente a lo largo de la mesa
export const SEP = 42;                 // de un mono al de enfrente (la mesa queda en el medio: de +11 a +31 del que mira a +x)
export const Z0 = C / 270;             // la fila de adelante (sus pies en y = 300)
export const ZX = Z0 - 25;             // el pasillo cruzado, adelante de las puntas de las mesas (y ≈ 338)
export const MESA = { h: 16.1, grosor: 2.2, desde: 11, hasta: 31, faldon: [11.2, 14], faldonIn: 0.8, pata: 0.55 };
// Mesas: X del mono que mira a +x (el de enfrente, en X + SEP) y cuántos lugares por lado (13 las del medio, 12 las de afuera)
export const MESAS = [{ A: -165, n: 12 }, { A: -81, n: 13 }, { A: 39, n: 13 }, { A: 123, n: 12 }];
export const CARRILES = [-186, -102, 0, 102, 186]; // por dónde se camina (X)
export const ATRAS = 14;               // el jefe se para a esta distancia, detrás de la silla
export const ADELANTE = 9;             // y un poco más adelante que el mono (así queda delante de su fila, no mezclado)
export const FILAS = 13;

export const proy = (X, h, Z) => { const s = FC / Z; return { x: 320 + X * s, y: HOR + C / Z - h * s, s, k: s / U }; };
export const piso = (X, Z) => { const p = proy(X, 0, Z); return { x: p.x, y: p.y }; };
export const zDeY = y => C / Math.max(1e-3, y - HOR);
export const mundo = p => { const Z = zDeY(p.y); return { X: (p.x - 320) / (FC / Z), Z }; }; // un punto del piso, de vuelta al mundo
export const kDeY = y => Math.max(0.85, Math.min(3.5, (y - HOR) / 100));
export const zFila = i => Z0 + i * PASO; // i: 0 adelante … 12 al fondo

// Los 100 lugares, del fondo hacia adelante y de izquierda a derecha (id en ese orden). Cada uno: pie del mono (ax, ay),
// k, mira (+1 / −1), cara (mira hacia el medio de la sala: se le ve la cara), carril, parada del jefe, y la caja de
// 16k × 16k de siempre (x, y: para el mouse, los globos y los eventos).
export function lugares() {
  const out = [];
  for (const [m, M] of MESAS.entries()) for (let i = 0; i < M.n; i++) for (const lado of [0, 1]) {
    const X = M.A + lado * SEP, mira = lado ? -1 : 1, Z = zFila(i), p = proy(X, 0, Z), k = p.k;
    const atras = X - mira * ATRAS, carril = CARRILES.reduce((a, c) => (Math.abs(c - atras) < Math.abs(a - atras) ? c : a));
    out.push({ wx: X, wz: Z, mesa: m, fila: i, row: FILAS - 1 - i, mira, cara: mira * X < 0, carril,
      ax: p.x, ay: p.y, k, x: p.x - 8 * k, y: p.y - 19 * k, pie: piso(X, Z), parada: piso(carril === 0 ? atras : carril, Z - ADELANTE) });
  }
  out.sort((a, b) => a.row - b.row || a.ax - b.ax);
  out.forEach((s, i) => (s.id = i));
  return out;
}
// Distancia entre dos lugares en «cuadros» (un cuadro ≈ 27 unidades: al lado = 1,26, enfrente = 1,56, en diagonal = 2).
export const CUADRO = 27;
export const distLugares = (a, b) => Math.hypot(a.wx - b.wx, a.wz - b.wz) / CUADRO;

// Camino caminable (puntos del piso en pantalla) desde el punto a hasta el b; cada uno { X, Z, carril } en el mundo.
// Por su carril hasta el pasillo cruzado (si cambia de carril), por ahí hasta el otro carril y por ese hasta b.
export function camino(a, b) {
  const W = [[a.X, a.Z]];
  if (a.carril === b.carril) W.push([a.carril, a.Z], [b.carril, b.Z]);
  else W.push([a.carril, a.Z], [a.carril, ZX], [b.carril, ZX], [b.carril, b.Z]);
  W.push([b.X, b.Z]);
  const pts = [];
  for (const [X, Z] of W) { const p = piso(X, Z); if (!pts.length || Math.hypot(p.x - pts[pts.length - 1].x, p.y - pts[pts.length - 1].y) > 0.01) pts.push(p); }
  return pts;
}
// Puntos de referencia de un lugar, de la entrada y de cualquier punto del piso (al carril más cercano).
export const enLugar = s => ({ X: s.wx, Z: s.wz, carril: s.carril });
export const enParada = s => { const m = mundo(s.parada); return { X: m.X, Z: m.Z, carril: s.carril }; };
export function enPiso(p) { const m = mundo(p); return { X: m.X, Z: m.Z, carril: CARRILES.reduce((a, c) => (Math.abs(c - m.X) < Math.abs(a - m.X) ? c : a)) }; }

// Divide un camino en pasos cortos (≤ paso unidades, interpolando en el mundo) y da el tiempo acumulado de cada punto
// caminando a vel px/s cuando k = 1 (vel / U unidades por segundo): así se camina parejo y el tamaño cambia de a poco.
export function tiempos(pts, vel, paso = 8) {
  const out = [pts[0]], cum = [0], vu = vel / U;
  for (let i = 1; i < pts.length; i++) {
    const a = mundo(pts[i - 1]), b = mundo(pts[i]), L = Math.hypot(b.X - a.X, b.Z - a.Z), n = Math.max(1, Math.ceil(L / paso));
    for (let j = 1; j <= n; j++) {
      const u = j / n, Z = 1 / (1 / a.Z + (1 / b.Z - 1 / a.Z) * u); // en pantalla es una recta: se interpola en 1/Z
      const w = (Z - a.Z) / ((b.Z - a.Z) || 1), X = Math.abs(b.Z - a.Z) < 1e-6 ? a.X + (b.X - a.X) * u : a.X + (b.X - a.X) * w;
      out.push(j === n ? pts[i] : piso(X, Z)); cum.push(cum[cum.length - 1] + L / n / vu * 1000);
    }
  }
  return { pts: out, cum };
}
