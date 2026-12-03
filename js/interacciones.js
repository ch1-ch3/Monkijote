// F3: las 3 interacciones del usuario, como modificadores del motor (D2). Sin DOM: se prueba con Node.
import { KEYS, N, KEY_INDEX } from './engine.js';
import { defaultRng } from './rng.js';

export const BANANA = { eatMs: 2000, boostMs: 20000, rateMul: 2 };
export const MOLESTAR = { ms: 8000, rateMul: 1.5, sigma: 0.85, shoutMs: 700 };
export const JEFE = { walkMs: 10000, cooldownMs: 20000, rateMul: 1.5, holdMs: 250 };

// Teclado QWERTY en español, en unidades de tecla (x = centro, y = fila). Los signos van donde están en
// un teclado real: ! en Mayús+1, ? en Mayús+', ¿ en Mayús+¡. El espacio es un segmento en la fila de abajo.
const ROWS = [
  { y: 1, x0: 2.0, keys: 'QWERTYUIOP' },
  { y: 2, x0: 2.25, keys: 'ASDFGHJKLÑ' },
  { y: 3, x0: 2.75, keys: 'ZXCVBNM,.' },
];
export const KEY_POS = new Map();
for (const r of ROWS) [...r.keys].forEach((c, i) => KEY_POS.set(c, { x: r.x0 + i, y: r.y }));
KEY_POS.set('!', { x: 1.5, y: 0 }); KEY_POS.set('?', { x: 11.5, y: 0 }); KEY_POS.set('¿', { x: 12.5, y: 0 });
const SPACE = { x0: 4.5, x1: 9.5, y: 4 };

// Distancia entre dos teclas (el espacio cuenta como segmento).
export function keyDistance(a, b) {
  if (a === b) return 0;
  if (a === ' ') [a, b] = [b, a];
  const pa = KEY_POS.get(a);
  if (b === ' ') { const x = Math.min(SPACE.x1, Math.max(SPACE.x0, pa.x)); return Math.hypot(pa.x - x, pa.y - SPACE.y); }
  const pb = KEY_POS.get(b); return Math.hypot(pa.x - pb.x, pa.y - pb.y);
}
// Vecinas físicas: a distancia ≤ 1,3 teclas.
export const NEIGHBOR_DIST = 1.3;
export function neighbors(c) { return KEYS.filter(k => k !== c && keyDistance(c, k) <= NEIGHBOR_DIST); }

// Pesos gaussianos según la distancia a la tecla central: w = exp(−d²/2σ²).
export function gaussianWeights(center, sigma = MOLESTAR.sigma) {
  return KEYS.map(k => Math.exp(-(keyDistance(center, k) ** 2) / (2 * sigma * sigma)));
}

export function entropy(p) { let h = 0; for (const x of p) if (x > 0) h -= x * Math.log2(x); return h; }
export const H_MAX = Math.log2(N);

// ---- Aplicar al motor ----
// Banana: come ~2 s sin teclear y después ×2 durante ~20 s.
export function banana(engine, id, now) {
  engine.addModifier(id, { type: 'comer', tag: 'comer', rateMul: 0, from: now, duration: BANANA.eatMs, now });
  return engine.addModifier(id, { type: 'banana', tag: 'banana', rateMul: BANANA.rateMul, from: now + BANANA.eatMs, duration: BANANA.boostMs, now });
}
// Molestar: ~8 s enojado, ×1,5, aporreando alrededor de una tecla al azar.
export function molestar(engine, id, now, rng = defaultRng) {
  const center = KEYS[rng.randInt(N)];
  return engine.addModifier(id, { type: 'molestar', tag: 'molestar', rateMul: MOLESTAR.rateMul, weights: gaussianWeights(center),
    center, from: now, duration: MOLESTAR.ms, now });
}
// Jefe cerca: ×1,5 mientras siga cerca (se renueva en cada cuadro; vence solo si se aleja).
export function jefeCerca(engine, id, now) {
  return engine.addModifier(id, { type: 'jefe', tag: 'jefe', rateMul: JEFE.rateMul, from: now, duration: JEFE.holdMs, now });
}

// Valores de La ley que dependen de la distribución efectiva (puro, para las pruebas y el panel).
export function lawNumbers(pEff, rate, target) {
  let lgP = 0; for (const ch of target) lgP += Math.log10(pEff[KEY_INDEX.get(ch)]);
  return { lgP, lgEta: -lgP - Math.log10(rate), H: entropy(pEff) };
}
