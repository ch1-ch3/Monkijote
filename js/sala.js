// F10 (D49): la sala en perspectiva de un punto, como la referencia del usuario (Arte/1796166699152.jpg): mesas largas
// que van hacia la pantalla del fondo, monos enfrentados a los dos lados, pasillo central, uno entre mesas y uno por
// afuera, y un pasillo cruzado adelante. D50: las mesas más separadas y, entre las de cada lado, una mesa de insumos más
// corta y sin monos (teclados de repuesto, impresora, papeles, cubo de Rubik...) con un pasillo a cada lado. Puro (sin DOM): lo usan la escena, los eventos, el jefe y las pruebas.
//
// Mundo en unidades del títere (js/titere3d.js): X a lo ancho (0 = medio del pasillo), Z hacia el fondo, h hacia arriba.
// Cámara con el eje horizontal: el horizonte queda en y = HOR y un punto del piso a la profundidad Z cae en
// y = HOR + C / Z; a esa profundidad una unidad mide s = FC / Z px lógicos y k = s / U (la k de siempre: 1 al fondo, ~3 adelante).
export const U = 0.58;                 // px lógicos por unidad del títere cuando k = 1
export const HOR = 30, C = 55400;      // horizonte y constante de profundidad (k = (y − 30) / 100, como kSuave)
export const FC = U * C / 100;
export const PASO = 34;                // de un lugar al siguiente a lo largo de la mesa
export const SEP = 42;                 // de un mono al de enfrente (la mesa queda en el medio: de +11 a +31 del que mira a +x)
export const Z0 = C / 253;             // la fila de adelante (sus pies en y = 283: así entran las cuatro mesas a lo ancho)
export const ZX = Z0 - 25;             // el pasillo cruzado, adelante de las puntas de las mesas (y ≈ 316)
export const MESA = { h: 16.1, grosor: 2.2, desde: 11, hasta: 31, faldon: [11.2, 14], faldonIn: 0.8, pata: 0.55 };
// Mesas: X del mono que mira a +x (el de enfrente, en X + SEP) y cuántos lugares por lado (13 las del medio, 12 las de afuera)
export const MESAS = [{ A: -203, n: 12 }, { A: -81, n: 13 }, { A: 39, n: 13 }, { A: 161, n: 12 }];
// Mesas de insumos (sin monos): de xa a xb, desde la fila f0 hasta la f1. La pila de teclados de repuesto va en la punta
// de adelante y el jefe la agarra desde el pasillo de adentro (RECOGER).
export const INSUMOS = [{ xa: -129, xb: -113, f0: 1, f1: 7 }, { xa: 113, xb: 129, f0: 1, f1: 7 }];
export const CARRILES = [-219, -141, -101, 0, 101, 141, 219]; // por dónde se camina (X): afuera, entre insumos y monos, central
export const ATRAS = 14;               // el jefe se para a esta distancia, detrás de la silla
export const ADELANTE = 9;             // y un poco más adelante que el mono (así queda delante de su fila, no mezclado)
export const FILAS = 13;

export const proy = (X, h, Z) => { const s = FC / Z; return { x: 320 + X * s, y: HOR + C / Z - h * s, s, k: s / U }; };
export const piso = (X, Z) => { const p = proy(X, 0, Z); return { x: p.x, y: p.y }; };
export const zDeY = y => C / Math.max(1e-3, y - HOR);
export const mundo = p => { const Z = zDeY(p.y); return { X: (p.x - 320) / (FC / Z), Z }; }; // un punto del piso, de vuelta al mundo
export const kDeY = y => Math.max(0.85, Math.min(3.5, (y - HOR) / 100));
export const zFila = i => Z0 + i * PASO; // i: 0 adelante … 12 al fondo
// Punta de cada mesa: adelante 14 unidades antes de la primera fila; atrás, 8 después de la última (no pisa la pared).
export const PUNTA = { adelante: 14, atras: 8, insumos: 12 };
// Dónde está la pila de teclados de repuesto de cada lado (sobre la mesa de insumos) y dónde se para el jefe a agarrar uno.
export const PILA = INSUMOS.map(m => ({ X: (m.xa + m.xb) / 2, Z: zFila(m.f0) - 6 }));
export const RECOGER = PILA.map(p => ({ X: Math.sign(p.X) * 101, Z: p.Z, carril: Math.sign(p.X) * 101 }));
// Cosas fijas de la sala, en el mundo (nombre del objeto horneado, X, Z). Sobre las mesas de insumos y en el piso de los costados.
export const OBJETOS = [
  ['teclados', -121, zFila(1) - 6], ['resma', -121, zFila(2) + 1], ['impresora', -121, zFila(3) + 3], ['rubik', -117, zFila(4) + 4],
  ['avion', -123, zFila(5) + 2], ['laptop', -121, zFila(6) + 2], ['avion', -118, zFila(7) + 2], ['caja', -121, zFila(1) - 24],
  ['teclados', 121, zFila(1) - 6], ['laptop', 121, zFila(2) + 2], ['rubik', 117, zFila(3) + 2], ['impresora', 121, zFila(4) + 4],
  ['resma', 121, zFila(5) + 3], ['avion', 120, zFila(6) + 4], ['resma', 122, zFila(7) + 1], ['caja', 121, zFila(1) - 24],
  ['fotocopiadora', -262, 590], ['cajas', -252, 505], ['tacho', -246, 430], ['bollos', -238, 402],
  ['fotocopiadora', 262, 575], ['cajas', 250, 470], ['tacho', 245, 395], ['caja', 255, 610],
].map(([nombre, X, Z]) => ({ nombre, X, Z, h: enInsumos(X, Z) && nombre !== 'caja' ? MESA.h : 0 })); // h: apoyado en la mesa o en el piso
// Paredes laterales (X = ±PARED) con una hilera de casilleros de chapa pegados a ellas, en la misma perspectiva: cada
// una se junta con la pared del fondo justo en un borde de la pantalla grande (centrada), como los gabinetes de racks
// del arte. Cada casillero: { i, lado, z0, z1, zc, X } (z0: el lado de adelante; X: su frente); de a 4 son un gabinete.
export const PARED = 441, Z_FONDO = 629.5, HUECO_MATAFUEGO = 24, SEPARACION = 14;
export const CASILLERO = { fondo: 9, alto: 44, ancho: 8, porGabinete: 4, junta: 1.4 };
// Un matafuego colgado en la pared de cada lado, en un hueco entre dos gabinetes (ancho: si no, el de adelante lo tapa).
export const MATAFUEGOS = [];
export const CASILLEROS = [-1, 1].flatMap(lado => {
  const out = []; let z = Z_FONDO - SEPARACION; // separados un poco del rincón (si no, se pegan al marco de la pantalla)
  for (let i = 0; z > 400; i++) {
    const z1 = z, z0 = z - CASILLERO.ancho; out.push({ i, lado, z0, z1, zc: (z0 + z1) / 2, X: lado * (PARED - CASILLERO.fondo) });
    z = z0 - ((i + 1) % CASILLERO.porGabinete === 0 ? CASILLERO.junta : 0);
    if (i === 11) { MATAFUEGOS.push({ lado, z0: z - HUECO_MATAFUEGO, z1: z }); z -= HUECO_MATAFUEGO; } // hueco para el matafuego
  }
  return out;
});
function enInsumos(X, Z) { return INSUMOS.some(m => X >= m.xa && X <= m.xb && Z >= zFila(m.f0) - PUNTA.insumos && Z <= zFila(m.f1) + PUNTA.insumos); }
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
