// F10 (D47): reacción en grupo a las palabras buenas, sobre el motor real con tiempo virtual:  node tests/reaccion.mjs
// Cuántos reaccionan según el largo, que la ola salga del crítico hacia afuera, el reparto de roles, que los que
// reaccionan no tecleen (ninguna letra suya mientras miran o aplauden: no hay letras fuera de la estadística) y que
// todo vuelva a base.
import { Engine } from '../js/engine.js';
import { buildSlots } from '../js/scene.js';
import { Eventos, CFG } from '../js/eventos.js';

let fallos = 0;
const ok = (c, msg) => { console.log((c ? 'OK   ' : 'FALLA') + ' ' + msg); if (!c) fallos++; };
function mulberry(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const slots = buildSlots();
function mundo(seed) {
  const eng = new Engine({ now: 0 });
  const ev = new Eventos(eng, { slots, rng: mulberry(seed), now: 0, auto: false, getBoss: () => null });
  const w = { eng, ev, t: 0, cues: [] }; ev.cue = (n, id) => w.cues.push({ t: w.t, n, id });
  ev.nextT = ev.nextG = ev.nextTos = ev.nextQ = Infinity; ev.lastRare = Infinity; // sin eventos al azar ni bollo
  return w;
}
function run(w, t1, step = 16) {
  const out = [];
  for (let t = w.t + step; t <= t1; t += step) { w.t = t; w.ev.update(t); for (const e of w.eng.update(t)) out.push(e); }
  return out;
}
const limpio = w => w.eng.monkeys.every(m => !m.mods.length && Math.abs(m.rate - m.baseRate * w.eng.speed) < 1e-9) && !w.ev.taken.size && !w.ev.activos.length;
const C = CFG.critico;

// Una palabra: dispara la reacción, la corre entera y junta lo que pasó.
function reaccion(w, palabra) {
  w.ev.auto = true; const inst = w.ev.onWord(palabra, w.t); w.ev.auto = false;
  if (!inst) return null;
  const ints = new Map();
  for (const { id, tag } of inst.mods) { const m = w.eng.monkeys[id].mods.find(x => x.tag === tag); ints.set(id, { from: m.from, until: m.until, type: m.type }); }
  const letras = run(w, inst.end + 50);
  return { inst, ints, letras };
}

// 1) Cuántos reaccionan según el largo (muchas semillas): 5 → crítico + 3–5, 6 → +6–10, 7+ → +15–20; 4 → nadie
{
  const rangos = { 5: C.grupo[5], 6: C.grupo[6], 7: C.grupo[7], 9: C.grupo[7] }, pal = { 5: 'GATOS', 6: 'MANCHA', 7: 'ESCRIBE', 9: 'ESCRITORA' };
  for (const L of [5, 6, 7, 9]) {
    const ns = [];
    for (let s = 1; s <= 40; s++) { const w = mundo(s); run(w, 500); const r = reaccion(w, pal[L]); ns.push(r ? r.inst.ids.length - 1 : -1); }
    const [a, b] = rangos[L], todos = ns.every(n => n >= a && n <= b), min = Math.min(...ns), max = Math.max(...ns);
    ok(todos && min === a && max === b, `${L} letras («${pal[L]}»): reaccionan el crítico + ${min}–${max} vecinos (pedido ${a}–${b}), en 40 pruebas`);
  }
  const w = mundo(3); run(w, 500); w.ev.auto = true;
  ok(w.ev.onWord('CASA', w.t) === null && !w.ev.activos.length, '4 letras: no reacciona nadie');
}

// 2) Una ovación (7 letras): la ola sale del crítico (los más cercanos primero), roles repartidos, nadie teclea y vuelve a base
{
  const w = mundo(7); run(w, 2000);
  const r = reaccion(w, 'ESCRIBE'), id = r.inst.ids[0], vec = r.inst.ids.slice(1);
  const desde = vec.map(v => r.ints.get(v).from), orden = desde.every((t, i) => i === 0 || t > desde[i - 1]);
  const pos = vec.map(v => w.ev.vecT[id].indexOf(v)), cerca = pos.every((p, i) => p >= 0 && (i === 0 || p > pos[i - 1])); // orden de cercanía (la misma medida de los vecinos)
  ok(orden && cerca && desde[0] >= r.inst.t0 + C.mirarMs, `Ovación: ${vec.length} vecinos, arrancan uno tras otro (${Math.round(desde[0] - r.inst.t0)}–${Math.round(desde.at(-1) - r.inst.t0)} ms) del más cercano al más lejano`);
  const durante = r.letras.filter(e => r.ints.has(e.monkeyId) && e.t >= r.ints.get(e.monkeyId).from && e.t < r.ints.get(e.monkeyId).until);
  ok(durante.length === 0 && r.letras.length > 0, `Ovación: 0 letras de los ${r.ints.size} que reaccionan mientras reaccionan (el resto tecleó ${r.letras.length})`);
  ok(limpio(w), 'Ovación: al terminar no queda ningún modificador ni mono tomado');
}

// 3) Reparto de roles (muchas palabras): ~½ mira sentado, ~¼ se para, ~¼ aplaude; con 7+ letras, más de pie
{
  const cuenta = L => { const c = { pantalla: 0, pantallaPie: 0, critico: 0 }; let n = 0;
    for (let s = 1; s <= 60; s++) { const w = mundo(100 + s); run(w, 500); const r = reaccion(w, L === 7 ? 'ESCRIBE' : 'MANCHA');
      for (const [v, x] of r.ints) if (v !== r.inst.ids[0]) { c[x.type]++; n++; } }
    return Object.fromEntries(Object.entries(c).map(([k, x]) => [k, x / n])); };
  const p6 = cuenta(6), p7 = cuenta(7), f = x => Math.round(x * 100) + ' %';
  ok(Math.abs(p6.pantalla - 0.5) < 0.08 && Math.abs(p6.pantallaPie - 0.25) < 0.08 && Math.abs(p6.critico - 0.25) < 0.08,
    `6 letras: miran sentados ${f(p6.pantalla)}, de pie ${f(p6.pantallaPie)}, aplauden ${f(p6.critico)} (pedido ~50/25/25)`);
  ok(p7.pantallaPie > p6.pantallaPie + 0.08, `7+ letras (ovación): de pie ${f(p7.pantallaPie)} (más que con 6)`);
}

// 4) Los monos ocupados no entran, y no hay letras forzadas: todo lo que se teclea sigue siendo al azar
{
  const w = mundo(9); run(w, 500);
  for (const v of [...Array(100).keys()].filter(i => i % 2)) w.ev.taken.add(v); // la mitad, ocupados
  const r = reaccion(w, 'ESCRIBE');
  ok(r.inst.ids.every(v => v % 2 === 0), `Con la mitad de la sala ocupada, solo reaccionan libres (${r.inst.ids.length - 1} vecinos)`);
  ok(w.eng.monkeys.every((m, i) => !w.eng.forzadas || !w.eng.forzadas(i)), 'Ninguna letra forzada: la reacción solo frena monos, no escribe nada');
}

console.log(fallos ? `\n${fallos} FALLA(S)` : '\nTodo OK');
process.exit(fallos ? 1 : 0);
