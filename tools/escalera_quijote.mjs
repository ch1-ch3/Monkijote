// Escalera de probabilidad del modo incremental: cuántas letras se esperan para escribir la frase
// con cada tipo de mejora, sin fijar letras (todo sigue saliendo al azar). Uso: node tools/escalera_quijote.mjs
import { KEYS } from '../js/engine.js';
import { esperaLetrasLg } from '../js/law.js';
import { PALABRAS } from '../js/palabras.js';

const FRASES = {
  linea: 'EN UN LUGAR DE LA MANCHA',
  oracion: 'EN UN LUGAR DE LA MANCHA, DE CUYO NOMBRE NO QUIERO ACORDARME,',
};
const N = KEYS.length;

// Frecuencias aproximadas del español (%, letras) y el espacio como ~1 de cada 5,5 caracteres.
// Aproximadas: el juego real debería medirlas sobre el texto del Quijote (dominio público).
const ESP = { E: 12.5, A: 11.5, O: 8.7, S: 8.0, R: 6.9, N: 6.7, I: 6.2, D: 5.9, L: 5.0, C: 4.7, T: 4.6, U: 3.9, M: 3.2,
  P: 2.5, B: 1.4, G: 1.0, V: 0.9, Y: 0.9, Q: 0.9, H: 0.7, F: 0.7, Z: 0.5, J: 0.4, 'Ñ': 0.3, X: 0.2, K: 0.02, W: 0.02 };
function pesosEsp() {
  const p = {}; let tot = 0;
  for (const k of KEYS) { p[k] = ESP[k] ?? 0.3; tot += p[k]; } // signos: 0,3 % c/u
  const letras = tot; for (const k in p) p[k] = (p[k] / letras) * 0.82;
  p[' '] = 0.18; return p;
}

const lg10 = Math.log10;
const fila = (nombre, lgE, nota = '') => ({ nombre, lgE, nota });

function escalera(T) {
  const out = [];
  out.push(fila(`Teclado completo, uniforme (${N} teclas)`, esperaLetrasLg(T, N)));
  const sim = [...new Set(T)];
  out.push(fila(`Teclado reducido: solo las ${sim.length} teclas de la frase`, esperaLetrasLg(T, sim.length),
    'si falta UNA tecla de la frase, P = 0'));
  const pe = pesosEsp();
  out.push(fila('Teclado "castellano" (pesos del idioma, 33 teclas)', esperaLetrasLg(T, N, c => lg10(pe[c]))));
  // Techo de un mono de letras independientes: p(c) = veces(c)/L maximiza Π p(c) (desigualdad de Gibbs)
  const cnt = {}; for (const c of T) cnt[c] = (cnt[c] || 0) + 1;
  out.push(fila('Techo letra a letra: pesos = frecuencias de la frase', esperaLetrasLg(T, N, c => lg10(cnt[c] / T.length)),
    'ningún teclado de letras sueltas baja de acá'));
  // Monos con memoria (n-gramas del castellano): estimación con entropías de Shannon por carácter
  for (const [n, H] of [[2, 3.3], [3, 2.8], [5, 2.0]])
    out.push(fila(`Mono con memoria de ${n - 1} letra${n > 2 ? 's' : ''} (${n}-grama, ~${H} bits/letra)`, T.length * H * lg10(2), 'estimado; medir sobre el texto real'));
  return out;
}

// Mono de palabras: tira palabras enteras de un diccionario (con su espacio). Sin pesos: P = (1/V)^palabras.
function palabras(T) {
  const ws = T.replace(/[,.]/g, '').split(' ');
  const cortas = ['EN', 'UN', 'DE', 'LA', 'EL', 'LO', 'NO', 'SI', 'YA', 'MI', 'TU', 'SU', 'SE', 'TE', 'ME', 'LE', 'ES', 'HA', 'AL', 'YO', 'NI', 'O', 'Y', 'A',
    'LOS', 'LAS', 'DEL', 'QUE', 'CON', 'POR', 'SIN', 'MAS', 'HAY', 'VER', 'DIA', 'SOL', 'MAR', 'PAN', 'FIN', 'MES'];
  const dic = new Set([...cortas, ...PALABRAS]);
  for (const w of ws) dic.add(w); // el diccionario tiene que contenerlas (si no, P = 0)
  const V = dic.size;
  const letrasFrase = new Set(T.replace(/[ ,.]/g, ''));
  const filtrado = [...dic].filter(w => [...w].every(c => letrasFrase.has(c)));
  const k = ws.length;
  return [
    fila(`Mono de palabras, diccionario de ${V} (uniforme)`, k * lg10(V), `${k} palabras; cada palabra cuenta como 1 tiro`),
    fila(`+ sinergia "letras de la frase": quedan ${filtrado.length} palabras`, k * lg10(filtrado.length), 'mismo mono, diccionario filtrado al azar'),
  ];
}

const tiempo = lgSeg => {
  const s = 10 ** lgSeg;
  if (lgSeg < 1.78) return s.toFixed(0) + ' s';
  if (lgSeg < 3.56) return (s / 60).toFixed(0) + ' min';
  if (lgSeg < 4.94) return (s / 3600).toFixed(1) + ' h';
  if (lgSeg < 7.5) return (s / 86400).toFixed(0) + ' días';
  return '10^' + (lgSeg - 7.499).toFixed(1) + ' años';
};

for (const [nom, T] of Object.entries(FRASES)) {
  console.log(`\n=== ${nom}: «${T}» (${T.length} caracteres) ===`);
  console.log('log10(letras esperadas) | 100 letras/s | 10^6 letras/s | 10^9 letras/s | mejora');
  for (const r of [...escalera(T), ...palabras(T)]) {
    const c = x => tiempo(r.lgE - x).padEnd(14);
    console.log(`${r.lgE.toFixed(1).padStart(5)} | ${c(2)}| ${c(6)}| ${c(9)}| ${r.nombre}${r.nota ? '  (' + r.nota + ')' : ''}`);
  }
}
