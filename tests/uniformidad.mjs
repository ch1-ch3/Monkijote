// Prueba del RNG y del motor sin navegador:  node tests/uniformidad.mjs
import { randInt } from '../js/rng.js';
import { Engine, N, KEYS } from '../js/engine.js';

let fallos = 0;
const ok = (c, msg) => { console.log((c ? 'OK   ' : 'FALLA') + ' ' + msg); if (!c) fallos++; };
const CRIT_32 = 62.487; // χ² 0,1 % con 32 g.l. (con 1 % fallaba por azar ~1 de cada 20 corridas)

// 1) RNG: randInt(33) y un módulo "feo" (3) sin sesgo
{
  const n = 1_000_000, c = new Array(N).fill(0);
  for (let i = 0; i < n; i++) c[randInt(N)]++;
  const e = n / N; let chi = 0, maxd = 0;
  for (const x of c) { chi += (x - e) ** 2 / e; maxd = Math.max(maxd, Math.abs(x - e) / e); }
  ok(maxd <= 0.05 && chi < CRIT_32, `RNG randInt(33) x1M: desvío máx ${(maxd*100).toFixed(2)} %, χ²=${chi.toFixed(2)} (crit ${CRIT_32})`);
  const c3 = [0, 0, 0]; for (let i = 0; i < 300000; i++) c3[randInt(3)]++;
  const chi3 = c3.reduce((s, x) => s + (x - 100000) ** 2 / 100000, 0);
  ok(chi3 < 13.816, `RNG randInt(3) x300k: χ²=${chi3.toFixed(2)} (crit 13,82 con 2 g.l., 0,1 %)`);
}

// 2) Motor: 100 monos, tiempo virtual, ≥1.000.000 de teclas
{
  const eng = new Engine({ now: 0 });
  let t = 0; while (eng.count < 1_000_000) { t += 50; eng.update(t); }
  const n = eng.count, e = n / N; let chi = 0, maxd = 0, worst = '';
  eng.observed.forEach((x, k) => { chi += (x - e) ** 2 / e; const d = Math.abs(x - e) / e; if (d > maxd) { maxd = d; worst = KEYS[k]; } });
  ok(maxd <= 0.05 && chi < CRIT_32, `Motor: ${n} teclas en ${(t/1000/60).toFixed(0)} min virtuales; desvío máx ${(maxd*100).toFixed(2)} % («${worst}»), χ²=${chi.toFixed(2)} (crit ${CRIT_32})`);
  const rate = n / (t / 1000), tot = eng.totalRate;
  ok(Math.abs(rate - tot) / tot < 0.01, `Ritmo medido ${rate.toFixed(1)} letras/s vs configurado ${tot.toFixed(1)}`);
  ok(eng.monkeys.every(m => m.rate >= 0.7 && m.rate <= 1.3), 'Todos los monos tienen entre 0,7 y 1,3 teclas/s (F5, D22: ~1 tecla/s con 1x)');
  // Intervalos exponenciales: media 1/rate, CV≈1 (mono 0)
  const e0 = new Engine({ monkeys: 1, now: 0 }); const ts = []; let tt = 0;
  while (e0.count < 50000) { tt += 20; e0.update(tt); }
  const ev = []; for (let i = 0; i < Math.min(e0.count, e0.cap); i++) ev.push(e0.get(i).t);
  const iv = ev.slice(1).map((x, i) => x - ev[i]); const mu = iv.reduce((a, b) => a + b) / iv.length;
  const sd = Math.sqrt(iv.reduce((a, b) => a + (b - mu) ** 2, 0) / iv.length);
  ok(Math.abs(mu - 1000 / e0.monkeys[0].rate) / mu < 0.03 && Math.abs(sd / mu - 1) < 0.05, `Intervalos exponenciales: media ${mu.toFixed(0)} ms, CV=${(sd/mu).toFixed(3)} (esperado 1)`);
  // Orden temporal del flujo mezclado
  let ordenado = true; for (let i = eng.count - eng.cap + 1; i < eng.count; i++) if (eng.get(i).t < eng.get(i-1).t) { ordenado = false; break; }
  ok(ordenado, 'El flujo mezclado está en orden temporal');
}

// 3) Pesos por mono: la distribución observada sigue los pesos
{
  const eng = new Engine({ monkeys: 2, minRate: 100, maxRate: 100, now: 0 });
  const w = new Array(N).fill(0); w[0] = 5; w[1] = 3; w[26] = 2; w[4] = 10; // A, B, espacio, E
  eng.setWeights(0, w);
  let t = 0; while (eng.count < 400_000) { t += 20; eng.update(t); }
  const tot = w.reduce((a, b) => a + b), nm = eng.observedByMonkey.subarray(0, N).reduce((a, b) => a + b, 0);
  let chi = 0, dfs = 0, ceros = 0;
  for (let k = 0; k < N; k++) {
    const o = eng.observedByMonkey[k];
    if (w[k] === 0) { ceros += o; continue; }
    const ex = nm * w[k] / tot; chi += (o - ex) ** 2 / ex; dfs++;
  }
  ok(ceros === 0 && chi < 16.266, `Mono con pesos A5 B3 ␣2 E10: ${nm} letras, teclas de peso 0 = ${ceros}, χ²=${chi.toFixed(2)} (crit 16,27 con 3 g.l., 0,1 %)`);
  const pe = eng.effective();
  ok(Math.abs(pe[4] - 0.5 * (10/20) - 0.5/N) < 1e-12, 'Distribución efectiva refleja el cambio de pesos (E)');
  let chi2 = 0; const n1 = eng.observedByMonkey.subarray(N, 2 * N);
  const s1 = n1.reduce((a, b) => a + b); n1.forEach(x => chi2 += (x - s1 / N) ** 2 / (s1 / N));
  ok(chi2 < CRIT_32, `El otro mono sigue uniforme (χ²=${chi2.toFixed(2)})`);
  let err = false; try { eng.setWeights(0, new Array(N).fill(0)); } catch { err = true; }
  ok(err, 'setWeights rechaza pesos que suman 0');
}
console.log(fallos ? `\n${fallos} PRUEBA(S) FALLARON` : '\nTODAS LAS PRUEBAS PASARON');
process.exit(fallos ? 1 : 0);
