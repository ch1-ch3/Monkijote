// F10 (D48): el jefe le roba la banana a un mono, sobre el motor real y el jefe real con tiempo virtual:  node tests/robo.mjs
// El mono saca la banana y no teclea; el jefe sale de la puerta, llega al escritorio, se la roba y se la come ahí;
// el mono queda enojado a la mitad de ritmo (La ley lo ve) un rato y después todo vuelve a base.
import { Engine } from '../js/engine.js';
import { buildSlots } from '../js/scene.js';
import { Eventos, CFG } from '../js/eventos.js';
import { Jefe, puntoEscritorio } from '../js/herramientas.js';

let fallos = 0;
const ok = (c, msg) => { console.log((c ? 'OK   ' : 'FALLA') + ' ' + msg); if (!c) fallos++; };
function mulberry(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const slots = buildSlots(), C = CFG.robo;
function mundo(seed, { jefe = true } = {}) {
  const eng = new Engine({ now: 0 }), scene = { slots, boss: null, center(id) { const s = slots[id]; return { x: s.x + 8 * s.k, y: s.y + 10 * s.k, k: s.k }; } };
  const ev = new Eventos(eng, { slots, rng: mulberry(seed), now: 0, auto: false, getBoss: () => scene.boss });
  ev.nextT = ev.nextG = ev.nextTos = ev.nextQ = Infinity; ev.lastRare = Infinity;
  const w = { eng, ev, scene, t: 0, jefe: null };
  if (jefe) w.jefe = new Jefe(eng, scene, { onBossNear: x => ev.onBossNear(x, w.t), eventos: ev });
  return w;
}
function run(w, t1, onFrame, step = 16) {
  const out = [];
  for (let t = w.t + step; t <= t1; t += step) { w.t = t; w.ev.update(t); if (w.jefe) w.jefe.update(t); for (const e of w.eng.update(t)) out.push(e); if (onFrame) onFrame(t); }
  return out;
}
const limpio = w => w.eng.monkeys.every(m => !m.mods.length && Math.abs(m.rate - m.baseRate * w.eng.speed) < 1e-9) && !w.ev.taken.size && !w.ev.activos.length && !w.scene.boss;

// 1) El robo completo
{
  const w = mundo(5); run(w, 1000);
  const inst = w.ev.disparar('robo', w.t), id = inst.ids[0], m = w.eng.monkeys[id];
  ok(inst && m.rate === 0 && m.mods.some(x => x.type === 'merienda'), `Robo: el #${id + 1} saca la banana y deja de teclear`);
  let llega = null, comiendoMs = 0, mitad = [], dondeParo = null;
  const letras = run(w, w.t + 90000, t => {
    const b = w.scene.boss;
    if (b && b.comiendo) { comiendoMs += 16; if (!dondeParo) dondeParo = { x: b.x, y: b.y }; }
    if (llega == null && inst.fase === 'robado') llega = t;
    if (inst.fase === 'robado' && !inst.done) mitad.push(m.mods.filter(x => x.from <= t && t < x.until && x.type !== 'jefe').map(x => x.rateMul));
  });
  const dst = puntoEscritorio(slots[id]);
  ok(llega != null && dondeParo && Math.hypot(dondeParo.x - dst.x, dondeParo.y - dst.y) < 3,
    `Robo: el jefe sale de la puerta y llega al escritorio en ${(llega - inst.t0) / 1000 | 0} s, parado al lado (${Math.round(dondeParo?.x)}, ${Math.round(dondeParo?.y)})`);
  ok(Math.abs(comiendoMs - C.comerMs) < 100, `Robo: se come la banana ahí parado ${(comiendoMs / 1000).toFixed(1)} s (pedido ${C.comerMs / 1000} s)`);
  const dur = inst.fin - llega;
  ok(mitad.length && mitad.every(a => a.length === 1 && a[0] === C.lentoMul) && dur >= C.enojoMs[0] - 20 && dur <= C.enojoMs[1] + 20,
    `Robo: el mono queda enojado a x${String(C.lentoMul).replace('.', ',')} durante ${(dur / 1000).toFixed(1)} s (pedido ${C.enojoMs.map(x => x / 1000).join('–')} s)`);
  const antes = letras.filter(e => e.monkeyId === id && e.t >= inst.t0 && e.t < llega);
  ok(antes.length === 0, 'Robo: mientras espera con la banana no teclea ninguna letra');
  ok(limpio(w), 'Robo: al final no queda ningún modificador, ni el jefe en la sala');
}

// 2) Enojado teclea a la mitad: letras por segundo del robado frente a su ritmo base (muchas semillas para el promedio)
{
  let n = 0, seg = 0, base = 0;
  for (let s = 1; s <= 12; s++) {
    const w = mundo(200 + s); run(w, 500);
    const inst = w.ev.disparar('robo', w.t), id = inst.ids[0];
    let t0 = null; const L = run(w, w.t + 90000, t => { if (t0 == null && inst.fase === 'robado') t0 = t; });
    const fin = inst.fin;
    const lejos = L.filter(e => e.monkeyId === id && e.t >= t0 && e.t < fin); // incluye el rato con el jefe cerca (×1,5)
    n += lejos.length; seg += (fin - t0) / 1000; base += w.eng.monkeys[id].baseRate * (fin - t0) / 1000;
  }
  const r = n / base;
  ok(r > 0.4 && r < 0.95, `Robo: el robado escribe ${Math.round(r * 100)} % de lo normal mientras está enojado (x0,5; un poco más con el jefe cerca, que apura x1,5)`);
}

// 3) Sin jefe no hay robo; con otro robo en curso tampoco
{
  const w = mundo(9, { jefe: false }); run(w, 500);
  ok(w.ev.disparar('robo', w.t) === null, 'Sin jefe no hay robo');
  const w2 = mundo(10); run(w2, 500); w2.ev.disparar('robo', w2.t);
  ok(w2.ev.disparar('robo', w2.t) === null, 'No arranca un robo con otro en curso');
}

// 4) Si el jefe no llega (tope), el mono se la come solo y vuelve a base sin enojo
{
  const w = mundo(11); run(w, 500);
  const inst = w.ev.disparar('robo', w.t); w.jefe = null; // el jefe no aparece
  run(w, w.t + C.topeMs + 3000);
  ok(inst.fase === 'comio' && inst.done && limpio(w), `Sin el jefe: a los ${C.topeMs / 1000} s el mono se come la banana él y vuelve a base`);
}

console.log(fallos ? `\n${fallos} FALLA(S)` : '\nTodo OK');
process.exit(fallos ? 1 : 0);
