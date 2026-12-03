// RNG criptográfico con muestreo por rechazo (sin sesgo de módulo).
const cr = globalThis.crypto;
const BUF = new Uint32Array(512);
let pos = BUF.length;

export function u32() {
  if (pos >= BUF.length) { cr.getRandomValues(BUF); pos = 0; }
  return BUF[pos++];
}

// Entero uniforme en [0, n). Rechaza los valores que caen en el "resto" incompleto.
export function randInt(n) {
  if (!(n >= 1) || n > 4294967296) throw new RangeError('randInt: n fuera de rango');
  const lim = 4294967296 - (4294967296 % n);
  let x;
  do { x = u32(); } while (x >= lim);
  return x % n;
}

// Flotante uniforme en (0, 1) con 53 bits de resolución (nunca 0, para poder usar log).
export function randFloat() {
  const a = u32() >>> 5, b = u32() >>> 6;
  return (a * 67108864 + b + 0.5) / 9007199254740992;
}

export const defaultRng = { randInt, randFloat };
