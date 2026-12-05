// Desmayo y rescate, sobre el motor real con tiempo virtual:  node tests/desmayo.mjs
// Un mono cae de cara al teclado y repite una tecla; los vecinos reaccionan; suena la sirena; dos médicos entran corriendo
// con la camilla, lo cargan (la silla queda vacía) y se lo llevan (a veces se les cae, pero siempre se lo llevan); vuelve
// con una venda y se la saca más tarde. También sale molestando mucho al mismo mono, y solo, muy de vez en cuando.
import { Engine, KEYS } from '../js/engine.js';
import { buildSlots } from '../js/scene.js';
import { Eventos, CFG, PROGRAMADOR, walkerPos } from '../js/eventos.js';
import { molestar } from '../js/interacciones.js';

let fallos = 0;
const ok = (c, msg) => { console.log((c ? 'OK   ' : 'FALLA') + ' ' + msg); if (!c) fallos++; };
function mulberry(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const slots = buildSlots(), C = CFG.desmayo, f1 = x => x.toFixed(1).replace('.', ',');
function mundo(seed, { prog, auto = false } = {}) {
  const eng = new Engine({ now: 0 }), peels = [];
  const ev = new Eventos(eng, { slots, rng: mulberry(seed), now: 0, auto, prog: prog || PROGRAMADOR });
  if (!prog) { ev.nextT = ev.nextG = ev.nextTos = ev.nextQ = ev.nextD = Infinity; ev.lastRare = Infinity; }
  return { eng, ev, t: 0, peels };
}
function run(w, t1, onFrame, step = 20) {
  const out = [];
  for (let t = w.t + step; t <= t1; t += step) { w.t = t; w.ev.update(t); for (const e of w.eng.update(t)) out.push(e); if (onFrame) onFrame(t); }
  return out;
}
const limpio = w => w.eng.monkeys.every(m => !m.mods.length && Math.abs(m.rate - m.baseRate * w.eng.speed) < 1e-9) && !w.ev.taken.size && !w.ev.activos.length;

// 1) El rescate completo (prolijo)
{
  const w = mundo(3); run(w, 1000);
  const inst = w.ev.disparar('desmayo', w.t, { torpe: false }), id = inst.ids[0], t0 = w.t;
  const vecinos = inst.ids.length - 1;
  let sirena = 0, rescate = null, vacia = null, fases = new Set(), maxW = 0, v = null;
  const letras = run(w, w.t + 120000, t => {
    if (inst.done && !v) v = { ...w.ev.vendas.get(id) };
    fases.add(inst.fase); if (w.ev.sirena(t) > 0) sirena++;
    const r = w.ev.walkers.find(x => x.rescate); if (r) { maxW++; rescate ??= { t, carga: r.carga }; }
    if (vacia == null && w.eng.monkeys[id].mods.some(x => x.type === 'caminar' && x.from <= t)) vacia = t;
  });
  const mias = letras.filter(e => e.monkeyId === id), burst = mias.filter(e => e.t < t0 + C.burstMs[1] + 50);
  const tecla = KEYS[burst[0]?.key];
  ok(burst.length >= 5 && burst.every(e => KEYS[e.key] === inst.tecla) && tecla === inst.tecla,
    `Desmayo: cae sobre la ${inst.tecla} y escribe ${burst.map(e => KEYS[e.key]).join('')} (${burst.length} letras, solo esa)`);
  const despues = mias.filter(e => e.t >= t0 + C.burstMs[1] + 50 && e.t < inst.fin);
  ok(despues.length === 0, `Desmayado y fuera de la sala no teclea (${despues.length} letras hasta que vuelve)`);
  ok(vecinos >= C.reaccionan[0] && vecinos <= C.reaccionan[1], `Reacción: ${vecinos} vecinos se paran o gritan`);
  ok(sirena > 0 && rescate && rescate.carga === 'vacia', `Sirena (${f1(sirena * 20 / 1000)} s de luces) y entran los médicos con la camilla vacía a los ${f1((rescate?.t - t0) / 1000)} s`);
  ok(vacia != null, `Lo cargan: la silla queda vacía a los ${f1((vacia - t0) / 1000)} s`);
  ok(['vienen', 'carga', 'sale', 'ausente', 'vuelve'].every(f => fases.has(f)) && inst.done, `Fases: ${[...fases].join(' → ')}; terminó a los ${f1((inst.fin - t0) / 1000)} s`);
  ok(!!v?.hasta && v.hasta - v.t0 >= C.vendaMs[0] && v.hasta - v.t0 <= C.vendaMs[1], `Volvió con una venda (la tiene ${f1((v?.hasta - v?.t0) / 1000)} s)`);
  const tecleaConVenda = letras.filter(e => e.monkeyId === id && e.t > inst.fin).length;
  run(w, Math.max(w.t, v.hasta) + 1000);
  ok(!w.ev.vendas.has(id) && limpio(w), `Se sacó la venda y todo queda en base (tecleó ${tecleaConVenda} letras con la venda puesta)`);
  const log = w.ev.log.map(l => l.text).join(' | ');
  ok(['se desmayó', 'Suena la sirena', 'Llegaron los médicos', 'se llevan', 'volvió con una venda', 'se sacó la venda'].every(x => log.includes(x)), 'Bitácora: desmayo, sirena, llegada, se lo llevan, vuelve con venda y se la saca');
}

// 2) Torpe: con una cáscara o chocando una mesa se les cae la camilla, pero siempre se lo llevan
for (const torpe of ['cascara', 'mesa']) {
  const w = mundo(11 + torpe.length); run(w, 1000);
  const inst = w.ev.disparar('desmayo', w.t, { torpe }); let cae = 0, peelAntes = 0, llena = 0;
  run(w, w.t + 120000, t => {
    const r = w.ev.walkers.find(x => x.rescate); if (!r) return;
    const p = walkerPos(r, t); if (p.estado === 'cae') cae++; if (r.carga === 'llena') llena++;
    if (r.torpe === 'cascara' && p.estado === 'corre' && w.ev.peels.length) peelAntes++;
  });
  ok(cae * 20 >= C.caeMs - 40 && inst.done && (torpe !== 'cascara' || (peelAntes > 0 && w.ev.peels.length === 0)),
    `Torpe (${torpe}): se les cae la camilla ${f1(cae * 20 / 1000)} s${torpe === 'cascara' ? ' (la cáscara estaba en el camino)' : ''} y se lo llevan igual`);
}

// 3) Molestar mucho al mismo mono lo desmaya; espaciado o a otros, no
{
  const w = mundo(21); run(w, 1000);
  const toca = (id, n, cada) => { let r = null; for (let i = 0; i < n; i++) { run(w, w.t + cada); molestar(w.eng, id, w.t); w.ev.onMolestar(id, w.t); r = w.ev.activo('desmayo'); if (r) return { r, i: i + 1 }; } return null; };
  const a = toca(40, C.molestias - 1, 900), b = toca(41, 2, 900), c = toca(40, 3, 900);
  ok(!a && !b && !c, `Molestar: ${C.molestias - 1} seguidas no alcanza, y cambiar de mono reinicia la cuenta`);
  const d = toca(50, 10, C.ventanaMs + 300);
  ok(!d, `Molestar: espaciadas (cada ${f1((C.ventanaMs + 300) / 1000)} s) no lo desmaya`);
  const e = toca(60, 10, 800);
  ok(e && e.r.ids[0] === 60 && e.i === C.molestias && e.r.via === 'molestar', `Molestar: a la molestia ${e?.i} seguida, el #61 se desmaya`);
}

// 4) Solo: muy de vez en cuando (10 h con todos los relojes)
{
  const w = mundo(33, { prog: PROGRAMADOR, auto: true }); w.ev.lastRare = Infinity;
  run(w, 10 * 3600000, null, 200);
  const d = w.ev.historial.filter(h => h.name === 'desmayo').map(h => h.t), g = d.slice(1).map((t, i) => (t - d[i]) / 60000);
  const prom = g.reduce((a, b) => a + b, 0) / g.length;
  ok(prom >= 10 && prom <= 16.5, `Solo: ${d.length} desmayos en 10 h, uno cada ${f1(prom)} min en promedio (${f1(Math.min(...g))}–${f1(Math.max(...g))})`);
}

console.log(fallos ? `\n${fallos} FALLA(S)` : '\nTodo OK');
process.exitCode = fallos ? 1 : 0;
