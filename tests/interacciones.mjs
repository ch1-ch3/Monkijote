// Prueba de las interacciones (F3) sobre el motor real, con tiempo virtual:  node tests/interacciones.mjs
import { Engine, N, KEYS, KEY_INDEX } from '../js/engine.js';
import { banana, molestar, jefeCerca, gaussianWeights, neighbors, entropy, H_MAX, lawNumbers, BANANA, MOLESTAR, keyDistance } from '../js/interacciones.js';
import { TARGET } from '../js/law.js';
import { SCR } from '../js/screen.js';
import { WordDetector } from '../js/words.js';
import { PALABRAS } from '../js/palabras.js';
import { writeFileSync, mkdirSync } from 'node:fs';

let fallos = 0;
const ok = (c, msg) => { console.log((c ? 'OK   ' : 'FALLA') + ' ' + msg); if (!c) fallos++; };
const pct = x => (x * 100).toFixed(1) + ' %';
const CRIT_32 = 62.487; // χ² 0,1 % con 32 g.l. (con 1 % fallaba por azar)
const STEP = 16;        // ms por "cuadro"

// Corre el motor de t0 a t1 y junta los eventos.
function run(eng, t0, t1, onFrame) {
  const ev = [];
  for (let t = t0 + STEP; t <= t1; t += STEP) { if (onFrame) onFrame(t); for (const e of eng.update(t)) ev.push(e); }
  return ev;
}
const chiUniform = counts => { const n = counts.reduce((a, b) => a + b, 0), e = n / N; return counts.reduce((s, x) => s + (x - e) ** 2 / e, 0); };

// 0) Teclado: distancias y vecinas razonables
{
  ok(keyDistance('A', 'S') === 1 && keyDistance('Q', 'W') === 1, 'Teclado: A–S y Q–W a 1 tecla');
  const vA = neighbors('A'), vSp = neighbors(' ');
  ok(['Q', 'W', 'S', 'Z'].every(k => vA.includes(k)), `Vecinas de A: ${vA.join(' ')}`);
  ok(['C', 'V', 'B', 'N', 'M'].every(k => vSp.includes(k)), `Vecinas del espacio: ${vSp.join(' ')}`);
  ok(neighbors('Ñ').includes('L') && neighbors('Ñ').includes('P'), `Vecinas de Ñ: ${neighbors('Ñ').join(' ')}`);
  ok(KEYS.every(k => neighbors(k).length >= 1), 'Todas las teclas tienen al menos una vecina');
}

// 1) Banana: come ~2 s sin teclear y después ritmo ×2 por ~20 s
{
  const eng = new Engine({ now: 0 });
  run(eng, 0, 3000);
  const t0 = 3000, base = eng.monkeys.map(m => m.rate);
  for (let id = 0; id < 100; id++) banana(eng, id, t0);
  const ev = run(eng, t0, t0 + 30000);
  const eat = ev.filter(e => e.t < t0 + BANANA.eatMs).length;
  ok(eat === 0, `Banana: letras mientras comen (2 s, 100 monos) = ${eat}`);
  const inBoost = ev.filter(e => e.t >= t0 + BANANA.eatMs && e.t < t0 + BANANA.eatMs + BANANA.boostMs);
  const expBase = base.reduce((a, b) => a + b) * BANANA.boostMs / 1000;
  const ratio = inBoost.length / expBase;
  ok(Math.abs(ratio - 2) / 2 <= 0.1, `Banana (100 monos): ritmo medido ×${ratio.toFixed(3)} durante el efecto (esperado ×2 ± 10 %)`);
  // un mono concreto, 40 bananas seguidas
  const e1 = new Engine({ now: 0 }); const id = 7, b7 = e1.monkeys[id].rate; let cnt = 0, secs = 0, t = 0;
  for (let i = 0; i < 40; i++) {
    banana(e1, id, t);
    const evs = run(e1, t, t + BANANA.eatMs + BANANA.boostMs);
    cnt += evs.filter(e => e.monkeyId === id && e.t >= t + BANANA.eatMs).length; secs += BANANA.boostMs / 1000;
    t += BANANA.eatMs + BANANA.boostMs;
  }
  const r7 = cnt / secs / b7;
  ok(Math.abs(r7 - 2) / 2 <= 0.1, `Banana (mono #8, 40 veces): ritmo medido ${(cnt / secs).toFixed(2)}/s vs base ${b7.toFixed(2)}/s → ×${r7.toFixed(3)}`);
  // al vencer
  const after = run(eng, t0 + 30000, t0 + 90000);
  const rAfter = after.length / 60 / eng.totalRate;
  ok(eng.monkeys.every((m, i) => m.rate === base[i] && m.uniform && m.mods.length === 0), 'Banana vencida: todos vuelven a su ritmo base y a pesos uniformes, sin modificadores');
  const zAfter = (after.length - 60 * eng.totalRate) / Math.sqrt(60 * eng.totalRate); // ruido de Poisson (antes ±3 %: fallaba por azar)
  ok(Math.abs(zAfter) < 4, `Banana vencida: ritmo medido ×${rAfter.toFixed(3)} del base (z=${zAfter.toFixed(2)}, límite 4)`);
}

// 2) Molestar: entropía baja y ≥50 % de la masa cae en la tecla elegida y sus vecinas
const tabla = [];
{
  let worstMass = 1, worstH = 0;
  for (const c of KEYS) {
    const w = gaussianWeights(c), s = w.reduce((a, b) => a + b), p = w.map(x => x / s);
    const mass = p[KEY_INDEX.get(c)] + neighbors(c).reduce((a, k) => a + p[KEY_INDEX.get(k)], 0);
    worstMass = Math.min(worstMass, mass); worstH = Math.max(worstH, entropy(p));
  }
  ok(worstMass >= 0.5, `Molestar (teórico, las 33 teclas): masa mínima en tecla+vecinas = ${pct(worstMass)}`);
  ok(worstH <= H_MAX - 1, `Molestar (teórico): entropía máxima ${worstH.toFixed(2)} bits vs ${H_MAX.toFixed(2)} uniforme`);

  // empírico: un mono rápido molestado muchas veces; cada vez se anota la tecla elegida
  const eng = new Engine({ monkeys: 3, now: 0 }); const id = 1; eng.setRate(id, 40);
  let t = 0, inMass = 0, tot = 0, rateCnt = 0; const byKey = new Array(N).fill(0), sameCenter = new Array(N).fill(0); let cA = 0;
  for (let i = 0; i < 60; i++) {
    const mod = molestar(eng, id, t);
    const evs = run(eng, t, t + MOLESTAR.ms).filter(e => e.monkeyId === id);
    const near = new Set([mod.center, ...neighbors(mod.center)].map(k => KEY_INDEX.get(k)));
    for (const e of evs) { tot++; if (near.has(e.key)) inMass++; byKey[e.key]++; }
    rateCnt += evs.length; t += MOLESTAR.ms;
    if (i === 0) { cA = mod.center; for (const e of evs) sameCenter[e.key]++; }
  }
  // entropía empírica de un episodio (misma tecla central)
  const n0 = sameCenter.reduce((a, b) => a + b), pe = sameCenter.map(x => x / n0);
  ok(inMass / tot >= 0.5, `Molestar (empírico, 60 episodios, ${tot} letras): ${pct(inMass / tot)} en la tecla elegida y sus vecinas`);
  ok(entropy(pe) <= H_MAX - 1.2, `Molestar (empírico, centro «${cA}»): entropía observada ${entropy(pe).toFixed(2)} bits vs ${H_MAX.toFixed(2)} (teórica ${entropy(gaussianWeights(cA).map((x, _, a) => x / a.reduce((s, y) => s + y))).toFixed(2)})`);
  const rr = rateCnt / (60 * MOLESTAR.ms / 1000) / 40;
  ok(Math.abs(rr - MOLESTAR.rateMul) / MOLESTAR.rateMul <= 0.1, `Molestar: ritmo ×${rr.toFixed(3)} (esperado ×1,5 ± 10 %)`);
  // al vencer
  const m = eng.monkeys[id];
  ok(m.uniform && m.rate === 40 && m.mods.length === 0, 'Molestar vencido: pesos uniformes y ritmo base');
  const post = new Array(N).fill(0); let pc = 0;
  for (const e of run(eng, t, t + 120000)) if (e.monkeyId === id) { post[e.key]++; pc++; }
  ok(chiUniform(post) < CRIT_32, `Molestar vencido: ${pc} letras después, χ² vs uniforme = ${chiUniform(post).toFixed(1)} (crit ${CRIT_32})`);

  // Efecto en La ley de molestar a UN mono, según la tecla elegida (tabla para la verificación)
  const e2 = new Engine({ now: 0 }); const base = lawNumbers(e2.effective(), e2.totalRate, TARGET);
  for (const c of KEYS) {
    e2.addModifier(5, { type: 'molestar', tag: 'x', rateMul: MOLESTAR.rateMul, weights: gaussianWeights(c), now: 0, duration: 1e9 });
    const v = lawNumbers(e2.effective(), e2.totalRate, TARGET);
    tabla.push({ tecla: c, H: +v.H.toFixed(4), factorP: +Math.pow(10, v.lgP - base.lgP).toFixed(4), factorTiempo: +Math.pow(10, v.lgEta - base.lgEta).toFixed(4) });
  }
  e2.removeModifiers(5);
  const menos = tabla.filter(r => r.factorTiempo > 1).length;
  const gm = Math.pow(10, tabla.reduce((s, r) => s + Math.log10(r.factorP), 0) / N);
  console.log(`INFO Molestar a 1 mono: el tiempo esperado sube en ${menos}/33 teclas centrales; P(Quijote) media geométrica ×${gm.toFixed(3)}`);
  // 10 monos molestados (centros al azar): promedio de muchos sorteos
  let sube = 0, tr = 400, sumF = 0;
  for (let i = 0; i < tr; i++) {
    const e3 = new Engine({ now: 0 });
    for (let j = 0; j < 10; j++) molestar(e3, j * 10, 0);
    const b3 = lawNumbers(new Float64Array(N).fill(1 / N), e3.totalBaseRate, TARGET), v3 = lawNumbers(e3.effective(), e3.totalRate, TARGET);
    if (v3.lgEta > b3.lgEta) sube++; sumF += v3.lgEta - b3.lgEta;
  }
  console.log(`INFO 10 monos molestados (${tr} sorteos): el tiempo esperado sube en ${pct(sube / tr)} de los casos; factor medio ×${Math.pow(10, sumF / tr).toFixed(3)}`);
  mkdirSync(new URL('../progreso/', import.meta.url), { recursive: true }); writeFileSync(new URL('../progreso/F3_molestar_ley.json', import.meta.url), JSON.stringify({ unMono: tabla, diezMonos: { sorteos: tr, subeTiempo: sube / tr, factorMedioTiempo: Math.pow(10, sumF / tr) } }, null, 1));
}

// 3) Distribución agregada que expone el motor = observada (χ²), con banana, molestar y jefe a la vez
{
  const eng = new Engine({ now: 0 });
  for (let j = 0; j < 10; j++) eng.addModifier(j, { type: 'molestar', rateMul: 1.5, weights: gaussianWeights(KEYS[(j * 7) % N]), now: 0, duration: 1e9 });
  for (let j = 10; j < 20; j++) eng.addModifier(j, { type: 'banana', rateMul: 2, now: 0, duration: 1e9 });
  for (let j = 20; j < 30; j++) eng.addModifier(j, { type: 'jefe', rateMul: 1.5, now: 0, duration: 1e9 });
  const pe = Array.from(eng.effective()), c0 = eng.count, obs0 = Array.from(eng.observed);
  let t = 0; while (eng.count - c0 < 1_000_000) { t += 50; eng.update(t); }
  const n = eng.count - c0; let chi = 0, maxd = 0;
  for (let k = 0; k < N; k++) { const o = eng.observed[k] - obs0[k], ex = pe[k] * n; chi += (o - ex) ** 2 / ex; maxd = Math.max(maxd, Math.abs(o - ex) / ex); }
  ok(chi < CRIT_32, `Agregada (10 molestados, 10 bananas, 10 jefe): ${n} letras, χ² observada vs effective() = ${chi.toFixed(1)} (crit ${CRIT_32}), desvío máx ${pct(maxd)}`);
  ok(entropy(pe) < H_MAX, `Entropía de la agregada ${entropy(pe).toFixed(3)} < ${H_MAX.toFixed(3)} bits`);
  const rate = n / (t / 1000);
  ok(Math.abs(rate - eng.totalRate) / eng.totalRate < 0.01, `Ritmo total medido ${rate.toFixed(1)} vs expuesto ${eng.totalRate.toFixed(1)} (base ${eng.totalBaseRate.toFixed(1)})`);
  const cnt = eng.modifierCounts();
  ok(cnt.byType.molestar === 10 && cnt.byType.banana === 10 && cnt.byType.jefe === 10 && cnt.monkeys === 30, `modifierCounts: ${JSON.stringify(cnt)}`);
}

// 4) Jefe: renovado mientras está cerca, vence al alejarse; la API anterior sigue igual (D11)
{
  const eng = new Engine({ now: 0 }); const b = eng.monkeys[3].rate;
  for (let t = 0; t < 1000; t += STEP) { jefeCerca(eng, 3, t); eng.update(t); }
  ok(Math.abs(eng.monkeys[3].rate - 1.5 * b) < 1e-12 && eng.modifiers().length === 1, 'Jefe: ×1,5 mientras se renueva (un solo modificador, sin duplicados)');
  run(eng, 1000, 1600);
  ok(eng.monkeys[3].rate === b && eng.monkeys[3].mods.length === 0, 'Jefe: al alejarse vuelve al ritmo base');
  // setWeights/setRate como antes, y apilados con un modificador
  eng.setWeights(2, { A: 1, B: 1 });
  ok(eng.getProbs(2)[0] === 0.5 && eng.getProbs(2)[2] === 0, 'setWeights sin modificadores: igual que antes');
  eng.addModifier(2, { type: 'x', weights: { A: 3, C: 5 }, rateMul: 2, now: 1600, duration: 1000 });
  ok(eng.getProbs(2)[0] === 1 && eng.monkeys[2].rate === 2 * eng.baseRate(2), 'Pesos apilados: base {A,B} × mod {A,C} = solo A; ritmo ×2');
  run(eng, 1600, 2700);
  ok(eng.getProbs(2)[0] === 0.5 && eng.getProbs(2)[1] === 0.5 && eng.monkeys[2].rate === eng.baseRate(2), 'Al vencer vuelve a los pesos y ritmo BASE fijados con setWeights/setRate');
  eng.resetWeights(2); eng.setRate(2, 3);
  ok(eng.isUniform() && eng.monkeys[2].rate === 3, 'resetWeights/setRate siguen funcionando');
}


// 5) Pantalla de varias líneas (D12): cuánto queda a la vista un destacado, sin descartar ni retrasar letras.
//    Se resalta cuando el detector lo confirma (cuadro t) y sale cuando su primera letra deja la fila de arriba.
function pantalla(minutos, bananas) {
  const eng = new Engine({ now: 0 }), det = new WordDetector(eng, PALABRAS);
  const pend = [], vis = []; let t = 0;
  for (let j = 0; j < bananas; j++) eng.addModifier(j, { type: 'banana', rateMul: 2, now: 0, duration: 1e12 });
  while (t < minutos * 60000) {
    t += STEP; eng.update(t);
    for (const h of det.poll()) pend.push({ a: h.inicio, t0: t });
    const n = eng.count, first = Math.max(0, Math.floor(n / SCR.cols) - SCR.rows + 1); // F5: la fila del cursor siempre a la vista
    while (pend.length && pend[0].a < first * SCR.cols) vis.push(t - pend.shift().t0);
  }
  vis.sort((a, b) => a - b);
  return { n: vis.length, min: vis[0] / 1000, p5: vis[Math.floor(vis.length * 0.05)] / 1000, med: vis[vis.length >> 1] / 1000, rate: eng.totalRate };
}
{
  // F5: con la VGA entran menos letras (108×9 a ×2), pero con 1x van 3 veces más lento: lo que importa es cuánto tarda
  // en irse una letra. En la F4 eran 1620 letras a ~300/s = 5,4 s; se exige al menos eso.
  const a = pantalla(60, 0), b = pantalla(20, 20), hold = SCR.cols * SCR.rows / a.rate;
  ok(hold >= 5.4, `Pantalla: ${SCR.cols}×${SCR.rows} = ${SCR.cols * SCR.rows} letras a la vista = ${hold.toFixed(1)} s de flujo con 1x (F4: 5,4 s)`);
  console.log(`INFO Destacado visible en pantalla (60 min, ${a.rate.toFixed(0)} letras/s, ${a.n} palabras): mín ${a.min.toFixed(2)} s · p5 ${a.p5.toFixed(2)} s · mediana ${a.med.toFixed(2)} s`);
  console.log(`INFO Con 20 bananas (${b.rate.toFixed(0)} letras/s, ${b.n} palabras): mín ${b.min.toFixed(2)} s · p5 ${b.p5.toFixed(2)} s · mediana ${b.med.toFixed(2)} s`);
  ok(a.med >= 4, `Pantalla sola: mediana ${a.med.toFixed(2)} s (la franja de hallazgos completa los ≥5 s)`);
}

console.log(fallos ? `\n${fallos} FALLA(S)` : '\nTodo OK');
process.exit(fallos ? 1 : 0);
