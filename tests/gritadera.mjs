// F6: gritadera "montaña rusa" (D24) sobre el motor real, con tiempo virtual:  node tests/gritadera.mjs
// Por nivel (≥30 corridas): pico en el rango, curva inicio → subida sostenida → pico → bajada → descanso de 5–10 s,
// gritones = globos = monos con ritmo 0 en cada paso, y todo en estado base al final. Además, los pesos de los niveles.
import { Engine } from '../js/engine.js';
import { buildSlots } from '../js/scene.js';
import { Eventos, CFG, elegirNivel } from '../js/eventos.js';
import { writeFileSync, mkdirSync } from 'node:fs';

let fallos = 0;
const ok = (c, msg) => { console.log((c ? 'OK   ' : 'FALLA') + ' ' + msg); if (!c) fallos++; };
const f1 = x => x.toFixed(1).replace('.', ',');
function mulberry(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const slots = buildSlots();
function mundo(seed) { const eng = new Engine({ now: 0 }); return { eng, ev: new Eventos(eng, { slots, rng: mulberry(seed), now: 0, auto: false }), t: 0 }; }
function run(w, t1, step, onFrame) { for (let t = w.t + step; t <= t1; t += step) { w.t = t; w.ev.update(t); w.eng.update(t); if (onFrame) onFrame(t); } }
function limpio(w) {
  const bad = w.eng.monkeys.filter(m => m.mods.length || Math.abs(m.rate - m.baseRate * w.eng.speed) > 1e-9 || !m.uniform);
  return bad.length === 0 && w.ev.taken.size === 0 && w.ev.activos.length === 0 && w.ev.bubbles.length === 0;
}
const RUNS = 40, curvas = {}, resumen = {};

for (const [nivel, L] of Object.entries(CFG.gritadera.niveles)) {
  const res = []; curvas[nivel] = [];
  for (let k = 0; k < RUNS; k++) {
    const w = mundo(1000 * (1 + Object.keys(curvas).length) + k);
    run(w, 2000, 50);
    const base = w.eng.totalRate, inst = w.ev.disparar('gritadera', w.t, { nivel });
    const muestras = []; let coherente = true, ritmoDesc = Infinity, ritmoDescMax = 0;
    run(w, inst.tFin + 1500, 50, t => {
      if (inst.done) return;
      const n = inst.set.size, globos = w.ev.bubbles.filter(b => b.inst === inst && b.kind === 'grito').length;
      let cero = 0; for (const id of inst.set.keys()) if (w.eng.monkeys[id].rate === 0) cero++;
      if (globos !== n || cero !== n) coherente = false;
      muestras.push({ t: t - inst.t0, n, fase: inst.fase, rate: w.eng.totalRate });
      if (inst.fase === 'descanso') { ritmoDesc = Math.min(ritmoDesc, w.eng.totalRate); ritmoDescMax = Math.max(ritmoDescMax, w.eng.totalRate); }
    });
    const por = f => muestras.filter(m => m.fase === f);
    const sub = por('subida'), pic = por('pico'), baj = por('bajada'), des = por('descanso');
    const noDec = a => a.every((m, i) => i === 0 || m.n >= a[i - 1].n), noInc = a => a.every((m, i) => i === 0 || m.n <= a[i - 1].n);
    const subidas = sub.filter((m, i) => i > 0 && m.n > sub[i - 1].n).length;
    const mid = sub[Math.floor(sub.length / 2)];
    const orden = muestras.map(m => m.fase).filter((f, i, a) => i === 0 || f !== a[i - 1]).join('>');
    const picoRate = pic.length ? Math.min(...pic.map(m => m.rate)) : base;
    res.push({
      meta: inst.meta, pico: inst.pico, alguna: inst.alguna.size, orden, coherente,
      subidaOk: noDec(sub) && subidas >= Math.min(3, inst.meta - 1) && mid.n > 1 && mid.n < inst.meta,
      picoOk: pic.length > 0 && pic.every(m => m.n === inst.meta),
      bajadaOk: noInc(baj) && baj.length > 0 && baj[0].n <= inst.meta && (baj.at(-1).n <= Math.ceil(inst.meta * 0.1)),
      descansoS: (inst.fin - inst.tDescanso) / 1000, descansoCero: des.every(m => m.n === 0),
      descansoRitmo: ritmoDesc > 0 && ritmoDescMax < base * 0.999,
      ritmoPico: picoRate / base, base, durS: (inst.fin - inst.t0) / 1000,
      subidaS: (inst.tPico - inst.tSubida) / 1000, limpio: limpio(w),
    });
    if (k < 3) curvas[nivel].push({ fases: { subida: inst.tSubida - inst.t0, pico: inst.tPico - inst.t0, bajada: inst.tBajada - inst.t0, descanso: inst.tDescanso - inst.t0, fin: inst.fin - inst.t0 },
      puntos: inst.curva, ritmo: muestras.filter((m, i) => i % 4 === 0).map(m => [m.t, +(m.rate / base).toFixed(3)]) });
  }
  const picos = res.map(r => r.pico), mn = Math.min(...picos), mx = Math.max(...picos), avg = a => a.reduce((x, y) => x + y, 0) / a.length;
  const N = `[${nivel}]`;
  ok(res.every(r => r.pico >= L.rango[0] && r.pico <= L.rango[1] && r.pico === r.meta), `${N} pico de gritones ${mn}–${mx} (prom. ${f1(avg(picos))}) en ${RUNS} corridas; rango ${L.rango.join('–')}`);
  ok(res.every(r => r.orden === 'inicio>subida>pico>bajada>descanso'), `${N} fases en orden: inicio > subida > pico > bajada > descanso`);
  ok(res.every(r => r.subidaOk), `${N} subida sostenida: nunca baja, sube en varios pasos y a mitad de camino está entre 1 y el pico (dura ${f1(avg(res.map(r => r.subidaS)))} s)`);
  ok(res.every(r => r.picoOk), `${N} pico: todos los de la meta gritan a la vez durante toda la fase`);
  ok(res.every(r => r.bajadaOk), `${N} bajada: nunca sube y se van callando hasta casi nadie`);
  const ds = res.map(r => r.descansoS);
  ok(res.every(r => r.descansoS >= 5 && r.descansoS <= 10.05 && r.descansoCero && r.descansoRitmo), `${N} descanso de ${f1(Math.min(...ds))}–${f1(Math.max(...ds))} s sin gritos, tecleando más lento (x${String(CFG.gritadera.descansoMul).replace(".", ",")})`);
  ok(res.every(r => r.coherente), `${N} en cada paso: gritones = globos de grito = monos con ritmo 0 (la visual y el motor siguen la curva)`);
  ok(res.every(r => r.limpio), `${N} al terminar, los 100 monos en estado base (sin modificadores, nadie tomado, sin globos)`);
  console.log(`      ritmo en el pico: ${f1(avg(res.map(r => r.ritmoPico)) * 100)} % del base · dura ${f1(Math.min(...res.map(r => r.durS)))}–${f1(Math.max(...res.map(r => r.durS)))} s`);
  resumen[nivel] = { corridas: RUNS, picoMin: mn, picoMax: mx, picoProm: avg(picos), durMin: Math.min(...res.map(r => r.durS)), durMax: Math.max(...res.map(r => r.durS)),
    descansoMin: Math.min(...ds), descansoMax: Math.max(...ds), ritmoPicoProm: avg(res.map(r => r.ritmoPico)) };
}

// Pesos de los niveles: el sorteo (función usada por el evento) y el evento real sin nivel fijo.
{
  const W = CFG.gritadera.niveles, tot = Object.values(W).reduce((a, n) => a + n.peso, 0);
  const rnd = mulberry(7), cnt = {}, D = 30000;
  for (let i = 0; i < D; i++) { const k = elegirNivel(rnd); cnt[k] = (cnt[k] || 0) + 1; }
  const w = mundo(77); run(w, 1000, 50); const cntEv = {}, E = 600;
  for (let i = 0; i < E; i++) { const inst = w.ev.disparar('gritadera', w.t); cntEv[inst.nivel] = (cntEv[inst.nivel] || 0) + 1; w.ev._finGritadera(inst, w.t); w.t += 10; w.ev.update(w.t); }
  const txt = c => Object.keys(W).map(k => `${k} ${f1(100 * (c[k] || 0) / Object.values(c).reduce((a, b) => a + b, 0))} %`).join(' · ');
  // tolerancia: 4 desvíos estándar de una proporción binomial
  const dentro = (c, n) => Object.entries(W).every(([k, x]) => { const p = x.peso / tot; return Math.abs((c[k] || 0) / n - p) <= 4 * Math.sqrt(p * (1 - p) / n); });
  ok(dentro(cnt, D), `Pesos (sorteo, ${D}): ${txt(cnt)} — esperado ${Object.keys(W).map(k => `${k} ${f1(100 * W[k].peso / tot)} %`).join(' · ')}`);
  ok(dentro(cntEv, E), `Pesos (evento real sin nivel, ${E}): ${txt(cntEv)}`);
  ok((cnt.grupito > cnt.media) && (cnt.media > cnt.sala), 'Pesos: grupito el más común, sala entera el más raro');
  ok(limpio(w), 'Pesos: tras 600 gritaderas cortadas a mano no queda nada colgado');
  resumen.pesos = { sorteo: cnt, evento: cntEv };
}

mkdirSync(new URL('../progreso/', import.meta.url), { recursive: true }); writeFileSync(new URL('../progreso/F6_gritadera.json', import.meta.url), JSON.stringify({ resumen, curvas }, null, 1));
console.log(fallos ? `\n${fallos} FALLA(S)` : '\nTodo OK');
process.exit(fallos ? 1 : 0);
