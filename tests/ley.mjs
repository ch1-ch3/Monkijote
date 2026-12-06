// La ley: intentos con ventanas deslizantes, espera de Conway y X acumulado con P que cambia.
import { intentos, esperaLetras, esperaLetrasLg, LawPanel, TARGET } from '../js/law.js';
import { KEYS, KEY_INDEX } from '../js/engine.js';

let fallas = 0;
const ok = (cond, msg) => { console.log((cond ? 'OK   ' : 'FALLA ') + msg); if (!cond) fallas++; };
const cerca = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

// 1) intentos = letras − L + 1 (0 si no alcanza)
const L = TARGET.length;
ok(intentos(0, L) === 0 && intentos(L - 1, L) === 0, 'menos de L letras → 0 intentos');
ok(intentos(L, L) === 1 && intentos(1000, L) === 1000 - L + 1, 'letras ≥ L → letras − L + 1');

// 2) espera de Conway
ok(cerca(esperaLetras('AA', 2), 6), '«AA» con N = 2 → 6');
ok(cerca(esperaLetras('AB', 2), 4), '«AB» con N = 2 → 4');
ok(cerca(esperaLetrasLg(TARGET, 33), 24 * Math.log10(33)), 'la frase del Quijote → 33^24 exacto (no se solapa)');
ok(cerca(esperaLetras('ABRACADABRA', 26), 26 ** 11 + 26 ** 4 + 26), '«ABRACADABRA» con N = 26 → 26^11 + 26^4 + 26');
// empírico: con N = 2, «AA» tarda 6 en promedio y «AB» 4
const sim = (t, N, veces) => {
  let suma = 0;
  for (let v = 0; v < veces; v++) {
    let s = '', n = 0;
    while (!s.endsWith(t)) { s = (s + String.fromCharCode(65 + Math.floor(Math.random() * N))).slice(-t.length); n++; }
    suma += n;
  }
  return suma / veces;
};
const sAA = sim('AA', 2, 200000), sAB = sim('AB', 2, 200000);
ok(Math.abs(sAA - 6) < 0.05 && Math.abs(sAB - 4) < 0.03, `simulado: «AA» ${sAA.toFixed(3)}, «AB» ${sAB.toFixed(3)}`);

// 3) X acumulado: cada intento con la P de su momento
const N = KEYS.length, pEff = new Array(N).fill(1 / N);
const eng = { letters: 0, stats() { return { N, letters: this.letters, pEff: pEff.slice(), totalRate: 100, uniform: false, monkeys: 1 }; }, recentRate: () => 100 };
const ley = Object.assign(Object.create(LawPanel.prototype), { engine: eng, target: 'AB' });
const pAB = () => pEff[KEY_INDEX.get('A')] * pEff[KEY_INDEX.get('B')];
eng.letters = 100; const P1 = pAB(); ley.compute(0);
pEff.fill(0.5 / (N - 2)); pEff[KEY_INDEX.get('A')] = 0.25; pEff[KEY_INDEX.get('B')] = 0.25; // molestado cerca de A y B
eng.letters = 300; const P2 = pAB(); const v = ley.compute(0);
const esperado = 99 * Math.log1p(-P1) + 200 * Math.log1p(-P2);
ok(v.attempts === 299 && cerca(v.lnX, esperado), `ln X = 99·ln(1−P1) + 200·ln(1−P2) (${v.lnX.toFixed(4)})`);
ok(!cerca(v.lnX, 299 * Math.log1p(-P2), 1e-3), 'no reescribe el pasado con la P nueva');

console.log(fallas ? `\n${fallas} fallas` : '\nTodo OK');
process.exit(fallas ? 1 : 0);
