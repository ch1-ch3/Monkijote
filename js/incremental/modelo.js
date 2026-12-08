// Modo incremental: la matemática pura (sin DOM). La usan el simulador (tools/simular_partida.mjs) y, más adelante, el juego.
// Regla de rigor (DISENO_INCREMENTAL.md §1): ninguna letra se fija; cada mejora cambia una distribución de azar y
// todo número que se muestra sale de acá.
import { KEYS, N } from '../engine.js';
import { PALABRAS } from '../palabras.js';

export const LINEA = 'EN UN LUGAR DE LA MANCHA';
const lg2 = Math.log2, LN10 = Math.LN10;

// Palabras de 2 y 3 letras (la lista principal arranca en 4). Escritas a mano, sin tildes.
export const CORTAS = ('EN UN DE LA EL LO NO SI YA MI TU SU SE TE ME LE ES HA AL YO NI OS VA VE DA DI FE RE MAS ' +
  'LOS LAS DEL QUE CON POR SIN HAY VER DIA SOL MAR PAN FIN MES UNA UNO DOS SUS TUS MIS LEY REY OJO OSO PIE ' +
  'VOZ LUZ SAL MAL BAR GAS RIO TIO TIA ASI AUN DIO VIO FUE SER IRA OIR REIR').split(' ').filter(w => w.length >= 2);
export const DICC = [...new Set([...CORTAS, ...PALABRAS])];

// ---------------- Los monos ----------------
// escribe: 'letras' (una tecla por tiro), 'palabras' (una palabra entera + espacio por tiro) o null (apoyo).
// ritmo: tiros por segundo con 1 banana de base. Los números de precio/sueldo son de partida: los ajusta el simulador.
export const TIPOS = {
  chimpance: { nombre: 'Chimpancé', escribe: 'letras', ritmo: 1, precio: 10, crece: 1.10, sueldo: 0.02,
    poder: 'Ninguno: teclea parejo las 33 teclas. El mono del teorema.' },
  mandril: { nombre: 'Mandril', escribe: 'letras', ritmo: 4, precio: 400, crece: 1.18, sueldo: 0.6,
    poder: 'Fuerza bruta: 4 veces más rápido. Rompe teclados (1 cada ~10 min de trabajo).' },
  capuchino: { nombre: 'Capuchino', escribe: null, precio: 500, crece: 1.15, sueldo: 1.5,   // F19: antes 1500 ×1,25
    poder: 'Economista: cada capuchino suma +50 % a los maravedís de su sector. No toca la probabilidad.' },
  macaco: { nombre: 'Macaco', escribe: null, precio: 150, crece: 1.3, sueldo: 3,
    poder: 'Cultura: enseña el cartel con la frase. Cada mono de su sector mira el cartel con probabilidad q y ahí elige al azar entre las teclas (o palabras) de la frase.' },
  aullador: { nombre: 'Aullador', escribe: 'palabras', ritmo: 0.25, precio: 25000, crece: 1.3, sueldo: 12,
    poder: 'Dictador: grita palabras enteras al azar del diccionario. No gana maravedís.' },
  orangutan: { nombre: 'Orangután', escribe: 'letras', ritmo: 0.5, precio: 150000, crece: 1.35, sueldo: 40,
    poder: 'Bibliotecario: recuerda las últimas k letras de la hoja y teclea según el castellano (k = 1 a 4).' },
};

// Bits por letra que le cuesta al orangután acertar la siguiente letra de un texto castellano según su memoria k.
// ESTIMADO (orden de magnitud de las medidas tipo Shannon). Se reemplaza midiendo n-gramas sobre el Quijote (DISENO §7).
export const BITS_MEMORIA = [Math.log2(N), 3.3, 2.8, 2.4, 2.0];

// q de un sector según cuántos macacos tiene: cada uno convence a un 35 % de los que faltan.
export const qMacacos = n => 1 - Math.pow(0.65, n);

// ---------------- Distribución de cada hoja ----------------
// Un sector escribe una hoja. Las letras de una hoja vienen de sus monos mezclados por ritmo (superposición de
// procesos de Poisson: la próxima letra es del mono m con probabilidad r_m / R). Exacto.
// Los aulladores escriben en hojas de palabras propias: no se mezclan con los de letras (DISENO §3).
export function hoja(sector, { teclado = null, bananas = 1 } = {}) {
  const c = sector.monos, q = qMacacos(c.macaco || 0), plata = 1 + 0.5 * (c.capuchino || 0);
  const mult = bananas * (sector.pausado ? 0 : 1);
  const letras = [];
  for (const t of ['chimpance', 'mandril', 'orangutan']) if (c[t]) letras.push({ t, r: c[t] * TIPOS[t].ritmo * mult });
  const R = letras.reduce((s, x) => s + x.r, 0);
  const Rw = (c.aullador || 0) * TIPOS.aullador.ritmo * mult;
  return { R, Rw, q, plata, letras, memoria: sector.memoria || 0, teclado };
}

// Probabilidad de la tecla ch para un mono "parejo" (chimpancé/mandril) con cartel q y teclado (null = 33 teclas).
const SIM = new Set(LINEA);
export function pTecla(ch, q, teclado) {
  const K = teclado ? teclado.size : N;
  const base = teclado ? (teclado.has(ch) ? 1 / K : 0) : 1 / N;
  return q * (SIM.has(ch) ? 1 / SIM.size : 0) + (1 - q) * base;
}

// log10 de la probabilidad de que una posición dada de la hoja empiece el prefijo de largo k de LINEA.
// Orangután: acierta cada letra con 2^-bits (estimado), si tiene memoria; mezclado con los demás por ritmo.
export function lgPrefijoLetras(h, k) {
  if (!(h.R > 0)) return -Infinity;
  let lg = 0;
  for (let i = 0; i < k; i++) {
    const ch = LINEA[i];
    let p = 0;
    for (const m of h.letras) {
      const w = m.r / h.R;
      p += w * (m.t === 'orangutan' ? Math.pow(2, -BITS_MEMORIA[h.memoria]) : pTecla(ch, h.q, h.teclado));
    }
    lg += Math.log10(p);
  }
  return lg;
}

// Hoja de palabras: cada tiro es una palabra del diccionario seguida de espacio. Con cartel q elige entre las
// palabras escritas solo con letras de la frase; si no, entre todas.
const LETRAS_FRASE = new Set(LINEA.replace(/ /g, ''));
export const FILTRADO = DICC.filter(w => [...w].every(c => LETRAS_FRASE.has(c)));
const PAL = LINEA.split(' ');
export function pPalabra(w, q) {
  return q * (FILTRADO.includes(w) ? 1 / FILTRADO.length : 0) + (1 - q) / DICC.length;
}
const sumaP = (pred, q) => { let s = 0; for (const w of DICC) if (pred(w)) s += pPalabra(w, q); return s; };
const cache = new Map();
// log10 de la probabilidad por tiro de que empiece ahí el prefijo de largo k (las palabras completas del medio son
// exactas; la primera puede ser cualquier palabra que termine en «EN»; la última, cualquiera que empiece con lo que falta).
export function lgPrefijoPalabras(q, k) {
  const key = q.toFixed(6) + ':' + k;
  if (cache.has(key)) return cache.get(key);
  const pre = LINEA.slice(0, k);
  let lg;
  const parts = pre.split(' ');
  if (parts.length === 1) { // todavía dentro de la primera palabra: cuenta en cualquier palabra que lo contenga
    lg = Math.log10(sumaP(w => (w + ' ').includes(pre), q));
  } else {
    lg = Math.log10(sumaP(w => w.endsWith(PAL[0]), q));
    for (let j = 1; j < parts.length - 1; j++) lg += Math.log10(pPalabra(PAL[j], q));
    const ult = parts[parts.length - 1];
    if (ult) lg += Math.log10(sumaP(w => w.startsWith(ult), q));
  }
  cache.set(key, lg);
  return lg;
}

// Tasa (por segundo) de apariciones del prefijo k en todo el sector: λ = R·P (letras) + Rw·P (palabras).
// Con varios sectores las tasas se suman: el tiempo hasta el primero es exponencial con la suma (mínimo de esperas).
export function lgTasaPrefijo(h, k) {
  const a = h.R > 0 ? Math.log10(h.R) + lgPrefijoLetras(h, k) : -Infinity;
  const b = h.Rw > 0 ? Math.log10(h.Rw) + lgPrefijoPalabras(h.q, k) : -Infinity;
  return lgSuma(a, b);
}
export function lgSuma(a, b) {
  if (a === -Infinity) return b; if (b === -Infinity) return a;
  const hi = Math.max(a, b); return hi + Math.log10(Math.pow(10, a - hi) + Math.pow(10, b - hi));
}

// ---------------- Plata ----------------
// Cada palabra del diccionario que aparece en la hoja (como tramo, igual que el detector actual) paga según su largo:
// valor(ℓ) = 10^(ℓ-2). Plata esperada por letra = Σ_w P(w en esa posición)·valor. Exacto para monos parejos.
export const valor = l => Math.pow(10, l - 2);
const porLargo = {}; for (const w of DICC) (porLargo[w.length] ||= []).push(w);
const cachePlata = new Map();
export function plataPorLetra(q, teclado) {
  const key = teclado ? null : q;
  if (key != null && cachePlata.has(key)) return cachePlata.get(key);
  let s = 0;
  for (const w of DICC) {
    let lp = 0;
    for (const ch of w) { const p = pTecla(ch, q, teclado); if (!p) { lp = -Infinity; break; } lp += Math.log(p); }
    s += Math.exp(lp) * valor(w.length);
  }
  if (key != null) cachePlata.set(key, s);
  return s;
}
// Plata por segundo de un sector: solo cuentan chimpancés y mandriles (el orangután y el aullador cazan la frase;
// ver DISENO §7 sobre la plata del orangután).
export function plataPorSeg(h) {
  let R = 0; for (const m of h.letras) if (m.t !== 'orangutan') R += m.r;
  return R * plataPorLetra(h.q, h.teclado) * h.plata;
}

export const SUELDO = sector => Object.entries(sector.monos).reduce((s, [t, n]) => s + n * TIPOS[t].sueldo, 0);
