// F7 (D31): prueba del bostezo contagioso sobre el motor real, con tiempo virtual:  node tests/bostezo.mjs
import { Engine } from '../js/engine.js';
import { banana } from '../js/interacciones.js';
import { buildSlots } from '../js/scene.js';
import { Eventos, PROGRAMADOR, CFG, TIPOS, NOMBRES } from '../js/eventos.js';
import { STATES, FRAMES } from '../js/sprites.js';
import { Jefe } from '../js/herramientas.js';
import { writeFileSync, mkdirSync } from 'node:fs';

let fallos = 0;
const ok = (c, msg) => { console.log((c ? 'OK   ' : 'FALLA') + ' ' + msg); if (!c) fallos++; };
const f1 = x => x.toFixed(1).replace('.', ','), pct = x => f1(x * 100) + ' %';
function mulberry(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const slots = buildSlots();
// con jefe: el que despierta a los dormidos (F7, D30); sin él, en 10 h la sala entera termina dormida
function mundo(seed, auto = false, conJefe = false) {
  const eng = new Engine({ now: 0 }), scene = { slots, boss: null, center(id) { const s = slots[id]; return { x: s.x + 8 * s.k, y: s.y + 10 * s.k, k: s.k }; } };
  const ev = new Eventos(eng, { slots, rng: mulberry(seed), now: 0, auto, getBoss: () => scene.boss });
  const w = { eng, ev, t: 0, cues: [], jefe: null }; ev.cue = (n, id) => w.cues.push({ t: w.t, n, id });
  if (conJefe) w.jefe = new Jefe(eng, scene, { onBossNear: x => ev.onBossNear(x, w.t), eventos: ev });
  return w;
}
function run(w, t1, { step = 16, onFrame } = {}) {
  const out = [];
  for (let t = w.t + step; t <= t1; t += step) { w.t = t; w.ev.update(t); if (w.jefe) w.jefe.update(t); for (const e of w.eng.update(t)) out.push(e); if (onFrame) onFrame(t); }
  return out;
}
const limpio = w => w.eng.monkeys.every(m => !m.mods.length && m.uniform && Math.abs(m.rate - m.baseRate * w.eng.speed) < 1e-9) && !w.ev.taken.size && !w.ev.activos.length;
// Corre un bostezo hasta que termina (como mucho 60 s) y 1 s más.
function bostezo(w, opts = {}) {
  const base = w.eng.totalRate;
  const inst = w.ev.disparar('bostezo', w.t, opts); if (!inst) return null;
  const intervalos = new Map(), letras = [];
  let minRate = Infinity;
  while (!inst.done && w.t < inst.t0 + 60000) {
    for (const e of run(w, w.t + 100, { onFrame: () => {
      for (const m of w.eng.modifiers()) if (m.type === 'bostezo') intervalos.set(m.tag, { id: m.monkeyId, from: m.from, until: m.until });
      minRate = Math.min(minRate, w.eng.totalRate);
    } })) letras.push(e);
  }
  for (const e of run(w, w.t + 1000)) letras.push(e);
  return { inst, intervalos: [...intervalos.values()], letras, minRate, base };
}

// 1) Sprite: fila nueva al final del atlas (D3), con 2 cuadros
{
  const viejas = ['teclear', 'comer', 'gritar', 'dormir', 'enojado', 'parado', 'caminar', 'caido', 'aplaudir', 'vacio', 'roto'];
  ok(viejas.every((s, i) => STATES[i] === s) && STATES[viejas.length] === 'estirarse' && STATES.length === 12 && FRAMES.estirarse === 2,
    'Sprite: "estirarse" es la fila 11 (al final, 2 cuadros); las 11 filas anteriores no se movieron');
}

// 2) Un bostezo: el mono no teclea durante el efecto, La ley ve la baja de ritmo, suena y queda todo en base
const R = {};
{
  const w = mundo(1); run(w, 2000);
  const r = bostezo(w, { id: 45 });
  const dur = r.intervalos.map(x => (x.until - x.from) / 1000);
  const durante = r.letras.filter(e => r.intervalos.some(x => x.id === e.monkeyId && e.t >= x.from && e.t < x.until));
  ok(r.intervalos.length >= 1 && durante.length === 0, `Bostezo: ${r.intervalos.length} mono(s) bostezando, 0 letras durante el efecto (${dur.map(f1).join(' / ')} s)`);
  ok(dur.every(d => d >= 3 && d <= 5), 'Bostezo: cada uno dura 3–5 s');
  ok(r.minRate < r.base - 0.5, `Bostezo: La ley ve la baja de ritmo (mín. ${f1(r.minRate)} frente a ${f1(r.base)} letras/s)`);
  ok(limpio(w), 'Bostezo: al terminar, todos en estado base (sin modificadores, nadie tomado)');
  const cb = w.cues.filter(c => c.n === 'bostezar').length, cs = w.cues.filter(c => c.n === 'suspiro').length;
  ok(cb === r.intervalos.length && cs === r.intervalos.length, `Bostezo: un cue "bostezar" (gelada) y un "suspiro" al terminar por cada mono (${cb} y ${cs})`);
  ok(w.ev.log.some(l => l.text === 'Mono #46 bosteza y se estira (no teclea)'), 'Bostezo: línea en la bitácora («Mono #46 bosteza y se estira (no teclea)»)');
  ok(TIPOS.bostezo && NOMBRES.bostezo, `Bostezo: nombre «${NOMBRES.bostezo}» y tipo para La ley «${TIPOS.bostezo}»`);
}

// 3) Contagio en ≥200 corridas: 0–4 contagiados, más peso en los valores bajos; retardos 0,5–1,5 s; vecinos cercanos
{
  const N = 800, hist = [0, 0, 0, 0, 0], retardos = [], dist = [], gens = [0, 0, 0, 0, 0];
  let sucios = 0, nadaDurante = true, fuera = 0;
  for (let k = 0; k < N; k++) {
    const w = mundo(1000 + k); run(w, 500 + (k % 7) * 113);
    const r = bostezo(w);
    const n = r.inst.contagiados; if (n > 4) fuera++; else hist[n]++;
    const por = new Map(r.intervalos.map(x => [x.id, x]));
    for (const l of w.ev.log) { const m = l.text.match(/^Mono #(\d+) se contagió el bostezo del #(\d+)$/); if (!m) continue;
      const a = por.get(+m[1] - 1), b = por.get(+m[2] - 1); if (a && b) retardos.push(a.from - b.from);
      const sa = slots[+m[1] - 1], sb = slots[+m[2] - 1]; dist.push(Math.hypot(sa.x - sb.x, sa.y - sb.y) / (16 * (sa.k + sb.k) / 2)); }
    for (const [, g] of r.inst.gen) gens[Math.min(4, g)]++;
    if (r.letras.some(e => r.intervalos.some(x => x.id === e.monkeyId && e.t >= x.from && e.t < x.until))) nadaDurante = false;
    if (!limpio(w)) { sucios++; if (sucios < 3) console.log('      sucio:', JSON.stringify({ k, taken: [...w.ev.taken], activos: w.ev.activos.map(i => i.name), mods: w.eng.monkeys.filter(m => m.mods.length).map(m => m.mods.map(x => x.type)) })); }
  }
  const P = hist.map(h => h / N), media = hist.reduce((a, h, i) => a + h * i, 0) / N;
  console.log(`      contagiados en ${N} corridas: ` + hist.map((h, i) => `${i}: ${h} (${pct(P[i])})`).join(' · ') + ` · media ${f1(media)} · por generación: ${gens.join(' / ')}`);
  ok(fuera === 0 && hist.reduce((a, b) => a + b) === N, `Contagio: en ${N} corridas siempre 0–4 contagiados`);
  ok(P[0] > P[1] && P[1] > P[2] && P[2] > P[3] && P[3] >= P[4] && P[0] + P[1] >= 0.6, `Contagio: más peso en los valores bajos (${P.map(pct).join(' > ')})`);
  ok(hist[3] + hist[4] > 0 && gens[2] > 0, `Contagio: a veces llega a 3–4 (${hist[3] + hist[4]} corridas) y los contagiados contagian (${gens[2]} de 2.ª generación, menos que los ${gens[1]} de 1.ª)`);
  ok(retardos.length && Math.min(...retardos) >= 500 && Math.max(...retardos) <= 1500, `Contagio: arranca ${f1(Math.min(...retardos) / 1000)}–${f1(Math.max(...retardos) / 1000)} s después del que lo contagió (pedido: 0,5–1,5 s)`);
  ok(dist.length && Math.max(...dist) <= CFG.bostezo.radio + 1e-9, `Contagio: solo vecinos cercanos (distancia máx. ${f1(Math.max(...dist))} cuadros, radio ${f1(CFG.bostezo.radio)})`);
  ok(nadaDurante, 'Contagio: ninguno teclea mientras bosteza');
  ok(sucios === 0, `Contagio: las ${N} corridas terminan en base (${sucios} no)`);
  R.contagio = { corridas: N, hist, media, porGeneracion: gens, retardoMs: [Math.min(...retardos), Math.max(...retardos)] };
}

// 4) No arranca en monos ocupados (ni el primero ni los contagiados)
{
  const w = mundo(7); run(w, 1000);
  banana(w.eng, 45, w.t);
  ok(w.ev.disparar('bostezo', w.t, { id: 45 }) === null, 'Ocupados: un mono comiendo banana no empieza a bostezar');
  run(w, w.t + 23000);
  let contagioOcupado = 0;
  for (let k = 0; k < 150; k++) {
    const v = mundo(500 + k); run(v, 1000);
    const id = 45, vec = v.ev.vecB[id];
    for (const x of vec) banana(v.eng, x, v.t);           // todos sus vecinos ocupados
    v.ev.disparar('dormido', v.t, { id: vec[0] });       // y uno además dormido (en un evento)
    const r = bostezo(v, { id });
    contagioOcupado += r.inst.contagiados;
  }
  ok(contagioOcupado === 0, 'Ocupados: con los vecinos comiendo o dormidos, nadie se contagia (150 corridas)');
}

// 4b) Dos bostezos separados a la vez: La ley los muestra en una sola línea
{
  const w = mundo(11); run(w, 1000);
  w.ev.disparar('bostezo', w.t, { id: 5 }); w.ev.disparar('bostezo', w.t, { id: 94 });
  run(w, w.t + 200);
  const lineas = w.ev.resumen(w.t).filter(l => /bosteza/.test(l)), n = w.ev.activos.filter(i => i.name === 'bostezo').reduce((s, i) => s + i.activos.size, 0);
  ok(lineas.length === 1 && lineas[0] === `${n} monos bostezan y no teclean`, `La ley: dos bostezos a la vez en una línea («${lineas.join(' · ')}»)`);
}

// 5) Programador: el bostezo entra con el peso del grito y sale con esa frecuencia
{
  ok(PROGRAMADOR.pesos.bostezo === PROGRAMADOR.pesos.grito, `Programador: peso del bostezo ${PROGRAMADOR.pesos.bostezo} = peso del grito ${PROGRAMADOR.pesos.grito}`);
  const w = mundo(42, true, true); w.ev.lastRare = Infinity;
  run(w, 36000000, { step: 200 });
  const H = w.ev.historial, comunes = H.filter(h => h.name in PROGRAMADOR.pesos);
  const cuenta = {}; for (const h of comunes) cuenta[h.name] = (cuenta[h.name] || 0) + 1;
  const tot = Object.values(PROGRAMADOR.pesos).reduce((a, b) => a + b, 0), esperado = PROGRAMADOR.pesos.bostezo / tot;
  const real = cuenta.bostezo / comunes.length, porHora = cuenta.bostezo / 10;
  ok(Math.abs(real - esperado) < 0.04 && Math.abs(cuenta.bostezo - cuenta.grito) / cuenta.grito < 0.35,
    `Programador (10 h): ${cuenta.bostezo} bostezos (${pct(real)} de los eventos comunes; esperado ${pct(esperado)}), ${f1(porHora)} por hora; gritos ${cuenta.grito}`);
  R.programador = { horas: 10, cuenta, bostezoPorHora: porHora, proporcion: real, esperado };
}

mkdirSync(new URL('../progreso/', import.meta.url), { recursive: true }); writeFileSync(new URL('../progreso/F7_tests_bostezo.json', import.meta.url), JSON.stringify(R, null, 1));
console.log(fallos ? `\n${fallos} FALLA(S)` : '\nTodo OK');
process.exit(fallos ? 1 : 0);
