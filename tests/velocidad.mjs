// F5 (D22): el selector de velocidad multiplica el ritmo real, se combina con la banana y los eventos,
// no adelanta ni atrasa letras, y La ley y el bollo se ajustan solos.   node tests/velocidad.mjs [horas]
import { Engine } from '../js/engine.js';
import { banana, lawNumbers, BANANA } from '../js/interacciones.js';
import { TARGET } from '../js/law.js';
import { buildSlots } from '../js/scene.js';
import { Eventos, CFG, PROGRAMADOR } from '../js/eventos.js';
import { Jefe } from '../js/herramientas.js';
import { WordDetector } from '../js/words.js';
import { PALABRAS } from '../js/palabras.js';
import { writeFileSync, mkdirSync } from 'node:fs';

let fallos = 0;
const ok = (c, msg) => { console.log((c ? 'OK   ' : 'FALLA') + ' ' + msg); if (!c) fallos++; };
const f1 = x => x.toFixed(1).replace('.', ','), f2 = x => x.toFixed(2).replace('.', ',');
const HORAS = Number(process.argv[2] || 3);
const VEL = [0.5, 1, 2, 3];
const res = { ritmo: [], banana: {}, cambio: {}, ley: [], critico: [] };

// Letras emitidas entre t0 y t1 (tiempo virtual, pasos de 16 ms como un navegador a 60 fps).
function medir(eng, t0, t1, filtro = null) {
  let n = 0; for (let t = t0 + 16; t <= t1; t += 16) for (const e of eng.update(t)) if (!filtro || filtro(e)) n++;
  return n / ((t1 - t0) / 1000);
}

// 1) El ritmo medido escala con la velocidad (±10 %): letras/s medidas ÷ suma de los ritmos base (1 tecla/s por mono)
{
  for (const v of VEL) {
    const e = new Engine({ now: 0, speed: v }), r = medir(e, 0, 300000), x = r / e.totalBaseRate;
    res.ritmo.push({ velocidad: v, medido: r, configurado: e.totalRate, factor: x });
    ok(Math.abs(x - v) / v <= 0.1 && Math.abs(e.totalRate - e.totalSpeedRate) < 1e-9,
      `${v}x: ${f1(r)} letras/s medidas = ${f2(x)} × el ritmo base de 1x (${f1(e.totalBaseRate)}; esperado ×${v}, ±10 %)`);
  }
}

// 2) Cambiar de velocidad a mitad del flujo: no se pierde, ni se adelanta, ni se atrasa ninguna letra
{
  const e = new Engine({ now: 0 }); let todas = [];
  for (let t = 16; t <= 60000; t += 16) todas.push(...e.update(t));
  const tCambio = 60000, antes = e.count; e.setSpeed(3);
  const despues = []; for (let t = 60016; t <= 120000; t += 16) despues.push(...e.update(t));
  todas = todas.concat(despues);
  const enOrden = todas.every((x, i) => i === 0 || x.t >= todas[i - 1].t);
  const r1 = antes / 60, r3 = despues.length / 60;
  ok(e.count === todas.length && enOrden && despues.every(x => x.t > tCambio),
    `Cambio 1x→3x: ${e.count} letras emitidas = ${todas.length} recibidas, en orden, ninguna fechada antes del cambio`);
  ok(Math.abs(r3 / r1 - 3) / 3 <= 0.1, `Cambio 1x→3x: ${f1(r1)} → ${f1(r3)} letras/s (×${f2(r3 / r1)}, esperado ×3 ±10 %)`);
  res.cambio = { antes: r1, despues: r3 };
}

// 3) Banana con velocidad: ×2 encima de la velocidad, y la velocidad puede cambiar en medio sin romperla
{
  const e = new Engine({ now: 0, speed: 2 }); medir(e, 0, 1000);
  const t0 = 1000; for (let id = 0; id < 100; id++) banana(e, id, t0);
  const comiendo = medir(e, t0, t0 + BANANA.eatMs);
  const tb = t0 + BANANA.eatMs, base2 = e.totalBaseRate * 2;
  const r = medir(e, tb, tb + 8000);
  ok(comiendo === 0, 'Banana con 2x: mientras comen, 0 letras/s');
  ok(Math.abs(r / base2 - BANANA.rateMul) / BANANA.rateMul <= 0.1, `Banana con 2x: ${f1(r)} letras/s = ×${f2(r / base2)} sobre el ritmo de 2x (esperado ×2 ±10 %)`);
  e.setSpeed(3, tb + 8000);
  const r3 = medir(e, tb + 8000, tb + 16000), base3 = e.totalBaseRate * 3;
  ok(Math.abs(r3 / base3 - BANANA.rateMul) / BANANA.rateMul <= 0.1 && e.monkeys.every(m => Math.abs(m.rate - m.baseRate * 3 * 2) < 1e-9),
    `Pasar a 3x con la banana activa: ${f1(r3)} letras/s = ×${f2(r3 / base3)} sobre 3x (la banana sigue ×2)`);
  const tf = tb + BANANA.boostMs + 100; medir(e, tb + 16000, tf);
  const rf = medir(e, tf, tf + 8000);
  ok(e.monkeys.every(m => m.rate === m.baseRate * 3 && m.mods.length === 0) && Math.abs(rf / base3 - 1) <= 0.1,
    `Banana vencida con 3x: vuelven al ritmo de 3x (${f1(rf)} letras/s, ×${f2(rf / base3)})`);
  res.banana = { con2x: r / base2, con3x: r3 / base3, vencida: rf / base3 };
}

// 4) La ley: el tiempo esperado es 1/(P·ritmo): con v× se divide por v; y la referencia "sin interacciones" usa la velocidad
{
  const e = new Engine({ now: 0 }), L1 = lawNumbers(e.effective(), e.totalRate, TARGET);
  for (const v of VEL) {
    e.setSpeed(v); const L = lawNumbers(e.effective(), e.totalRate, TARGET);
    res.ley.push({ velocidad: v, lgEta: L.lgEta });
    ok(Math.abs((L1.lgEta - L.lgEta) - Math.log10(v)) < 1e-9 && L.lgP === L1.lgP && Math.abs(e.totalSpeedRate - e.totalRate) < 1e-9,
      `La ley con ${v}x: P igual, tiempo esperado ÷${v}, ritmo sin interacciones = ${f1(e.totalSpeedRate)} letras/s`);
  }
}

// 5) Mono crítico: aplausos (raras ≥5) y bollos (sin raras) por velocidad, con eventos y detector reales
const slots = buildSlots();
function mulberry(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
for (const v of VEL) {
  const eng = new Engine({ now: 0, speed: v }), ev = new Eventos(eng, { slots, rng: mulberry(7 + v * 10), now: 0, auto: true });
  // F7 (D30): como en la página, el jefe despierta a los dormidos (sin él, los dormidos se acumulan y escriben solo Z)
  const scene = { slots, boss: null, center(id) { const s = slots[id]; return { x: s.x + 8 * s.k, y: s.y + 10 * s.k, k: s.k }; } };
  let tNow = 0; const jefe = new Jefe(eng, scene, { onBossNear: x => ev.onBossNear(x, tNow), eventos: ev }); ev.getBoss = () => scene.boss;
  const det = new WordDetector(eng, PALABRAS);
  const umbral = ev.umbralBollo(), T = HORAS * 3600000;
  for (let t = 50; t <= T; t += 50) { tNow = t; ev.update(t); jefe.update(t); eng.update(t); for (const h of det.poll()) ev.onWord(h.palabra, t); }
  const c = n => ev.historial.filter(h => h.name === n).length;
  const fila = { velocidad: v, umbralBolloMin: umbral / 60000, aplausosH: c('critico') / HORAS, bollosH: c('bollo') / HORAS, comunesH: ev.historial.filter(h => h.name in PROGRAMADOR.pesos).length / HORAS };
  res.critico.push(fila);
  console.log(`INFO ${v}x: bollo tras ${f1(fila.umbralBolloMin)} min sin raras · ${f1(fila.aplausosH)} aplausos/h · ${f1(fila.bollosH)} bollos/h · ${f1(fila.comunesH)} eventos comunes/h (${HORAS} h)`);
  ok(Math.abs(umbral - CFG.critico.sinRarasFactor * CFG.critico.letrasPorRara / eng.totalSpeedRate * 1000) < 1e-6, `${v}x: umbral del bollo = ${CFG.critico.sinRarasFactor} × espera media entre raras`);
  ok(fila.bollosH > 0 && fila.bollosH <= 8, `${v}x: el bollo sale a veces, no todo el tiempo (${f1(fila.bollosH)}/h, entre >0 y 8)`);
  ok(fila.comunesH >= 40 && fila.comunesH <= 120, `${v}x: el programador sigue en ~30–90 s (${f1(fila.comunesH)} eventos comunes/h); no depende de la velocidad`);
}
mkdirSync(new URL('../progreso/', import.meta.url), { recursive: true }); writeFileSync(new URL('../progreso/F5_velocidad.json', import.meta.url), JSON.stringify({ horas: HORAS, ...res }, null, 1));
console.log(fallos ? `\n${fallos} FALLA(S)` : '\nTodo OK');
process.exit(fallos ? 1 : 0);
