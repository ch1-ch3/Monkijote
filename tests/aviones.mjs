// Guerra de aviones a escala de sala, sobre el motor real con tiempo virtual:  node tests/aviones.mjs
// Tres tamaños (grupito, media sala, toda la sala); el avión común va casi recto y el súper (de vez en cuando) cruza la
// sala, da dos loops y planea un rato; al terminar, los que jugaron teclean más rápido un rato (los haya retado el jefe o no).
import { Engine } from '../js/engine.js';
import { buildSlots } from '../js/scene.js';
import { Eventos, CFG, PROGRAMADOR, vueloSuper } from '../js/eventos.js';
import { distLugares } from '../js/sala.js';

let fallos = 0;
const ok = (c, msg) => { console.log((c ? 'OK   ' : 'FALLA') + ' ' + msg); if (!c) fallos++; };
function mulberry(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const slots = buildSlots(), C = CFG.avion, f1 = x => x.toFixed(1).replace('.', ',');
const prom = a => a.reduce((x, y) => x + y, 0) / a.length;
function mundo(seed, jefe = false) {
  const eng = new Engine({ now: 0 }), ev = new Eventos(eng, { slots, rng: mulberry(seed), now: 0, auto: false, prog: PROGRAMADOR });
  ev.nextT = ev.nextG = ev.nextTos = ev.nextQ = ev.nextD = Infinity; ev.lastRare = Infinity; ev.hayJefe = jefe;
  const w = { eng, ev, t: 0 }; run(w, 1000); return w;
}
function run(w, t1, onFrame, step = 20) {
  const out = [];
  for (let t = w.t + step; t <= t1; t += step) { w.t = t; w.ev.update(t); for (const e of w.eng.update(t)) out.push(e); if (onFrame && onFrame(t)) break; }
  return out;
}
// Una guerra entera: datos de cada avión que voló
function guerra(seed, opts, jefe = false) {
  const w = mundo(seed, jefe), inst = w.ev.disparar('avion', w.t, opts), vuelos = new Set(), globos = new Set();
  run(w, w.t + 200000, t => {
    for (const p of w.ev.props) if (p.kind === 'vuela' && p.obj.startsWith('avion')) vuelos.add(p);
    for (const b of w.ev.bubbles) if (t >= b.from) globos.add(b);
    if (jefe && inst.fase === 'jefe' && !inst.cortadaEn && t > inst.t0 + 9000) w.ev.jefeCortaGuerra(inst.primero, t); // el jefe llega
    return inst.done && t > inst.fin + 100;
  });
  return { w, inst, vuelos: [...vuelos], globos: [...globos] };
}

// 1) Tamaños: el grupito queda entre vecinos; la de toda la sala se desparrama de punta a punta
{
  const r = {};
  for (const nivel of ['grupito', 'media', 'sala']) {
    const m = [], d = [], filas = [];
    for (let s = 1; s <= 20; s++) {
      const g = guerra(s, { nivel }); m.push(g.inst.maxMonos);
      for (const p of g.vuelos) if (p.obj === 'avion') d.push(distLugares(slots[p.de], slots[p.a]));
      filas.push(new Set(g.inst.ids.map(i => slots[i].fila)).size);
    }
    r[nivel] = { monos: prom(m), max: Math.max(...m), dist: prom(d), filas: prom(filas) };
  }
  const s = r.sala, me = r.media, g = r.grupito;
  ok(g.monos >= 4 && g.monos <= 12 && g.dist <= 3, `Grupito: ${f1(g.monos)} monos en promedio, tiran a ${f1(g.dist)} lugares (vecinos)`);
  ok(me.monos > g.monos * 2 && me.dist > g.dist, `Media sala: ${f1(me.monos)} monos, tiran a ${f1(me.dist)} lugares`);
  ok(s.monos >= 50 && s.filas >= 10 && s.dist > me.dist, `Toda la sala: ${f1(s.monos)} monos (hasta ${s.max} de 100) en ${f1(s.filas)} de 13 filas, tiran a ${f1(s.dist)} lugares`);
}

// 2) El avión súper: cruza la sala, dos loops, planea suspendido varios segundos y le pega a alguien lejos
{
  const g = guerra(7, { nivel: 'grupito', super: true }), p = g.vuelos.find(v => v.obj === 'avionSuper');
  ok(!!p && p.t1 - p.t0 >= C.superMs[0] && p.t1 - p.t0 <= C.superMs[1], `El súper vuela ${f1((p.t1 - p.t0) / 1000)} s en el aire (un común cruzando la sala: ~${f1((380 + 420 / C.velVuelo) / 1000)} s)`);
  const A = { x: slots[p.de].x, y: slots[p.de].y, k: slots[p.de].k }, B = { x: slots[p.a].x, y: slots[p.a].y, k: slots[p.a].k };
  const pts = Array.from({ length: 2001 }, (_, i) => vueloSuper(p.ruta, A, B, i / 2000));
  // cada loop: el rumbo da una vuelta entera (±2π) en su tramo de tiempo (13 % del vuelo, después del 15 % y del 45 %)
  const giro = (f0, f1_) => { let ang = 0, prev = null;
    for (let i = 0; i <= 400; i++) { const a = vueloSuper(p.ruta, A, B, f0 + (f1_ - f0) * i / 400), b = vueloSuper(p.ruta, A, B, f0 + (f1_ - f0) * (i + 0.5) / 400), h = Math.atan2(b.y - a.y, b.x - a.x);
      if (prev != null) { let d = h - prev; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; ang += d; } prev = h; }
    return Math.abs(ang) / (2 * Math.PI); };
  const loops = [giro(0.15, 0.28), giro(0.45, 0.58)];
  const xs = pts.map(q => q.x), ancho = Math.max(...xs) - Math.min(...xs), arriba = Math.min(...pts.map(q => q.y));
  // planeo: tramo del 59 % al 89 % del tiempo, cuánto avanza por segundo comparado con el primer tramo
  const vel = (f0, f1_) => Math.hypot(vueloSuper(p.ruta, A, B, f1_).x - vueloSuper(p.ruta, A, B, f0).x, vueloSuper(p.ruta, A, B, f1_).y - vueloSuper(p.ruta, A, B, f0).y) / ((f1_ - f0) * (p.t1 - p.t0) / 1000);
  const vPlana = vel(0.6, 0.88), vIda = vel(0.01, 0.15);
  ok(loops.every(v => v > 0.9 && v < 1.1) && ancho >= 380 && arriba >= 5 && arriba < 80, `Ruta: dos loops (${loops.map(f1).join(" y ")} vueltas de rumbo), cruza ${Math.round(ancho)} px de la sala y sube hasta y=${Math.round(arriba)}`);
  ok(vPlana < vIda * 0.6, `Planea suspendido: ${Math.round(vPlana)} px/s contra ${Math.round(vIda)} px/s cuando arranca`);
  const lejos = distLugares(slots[p.de], slots[p.a]);
  const oooh = g.globos.filter(b => /OOOH|UUUH/.test(b.text) && !g.inst.ids.includes(b.who)).length;
  ok(lejos >= 5 && g.inst.golpe.has(p.a), `Baja sobre el #${p.a + 1}, a ${f1(lejos)} lugares; ${oooh} monos que lo ven pasar dicen ¡OOOH!`);
}

// 3) De vez en cuando: el súper sale en algunas guerras (más en las grandes), nunca dos a la vez
{
  const n = { grupito: 0, media: 0, sala: 0 }; let juntos = 0, N = 30;
  for (const nivel of Object.keys(n)) for (let s = 100; s < 100 + N; s++) {
    const g = guerra(s, { nivel }), su = g.vuelos.filter(v => v.obj === 'avionSuper');
    if (su.length) n[nivel]++;
    for (let i = 1; i < su.length; i++) if (su[i].t0 < su[i - 1].t1) juntos++;
  }
  const pond = (n.grupito * 6 + n.media * 3 + n.sala) / (N * 10);
  ok(n.grupito / N <= 0.45 && n.sala >= n.grupito && pond >= 0.15 && pond <= 0.5 && !juntos,
    `Súper de vez en cuando: en ${n.grupito}/${N} grupitos, ${n.media}/${N} de media sala y ${n.sala}/${N} de toda la sala (≈${Math.round(pond * 100)} % de las guerras), nunca dos a la vez`);
}

// 4) Después de la guerra, los que jugaron teclean más rápido un rato (sin jefe y cuando el jefe la corta)
for (const jefe of [false, true]) {
  const g = guerra(41, { nivel: 'media' }, jefe), { w, inst } = g, ids = [...inst.tags.keys()];
  const div = ids.filter(id => w.eng.monkeys[id].mods.some(x => x.type === 'divertido'));
  const r = w.eng.monkeys[ids[0]].rate / w.eng.monkeys[ids[0]].baseRate, dur = (inst.divertidoHasta - inst.fin) / 1000;
  // letras en 15 s: los que jugaron contra el resto de la sala
  const t0 = w.t, letras = run(w, t0 + 15000), cuenta = new Map(); for (const e of letras) cuenta.set(e.monkeyId, (cuenta.get(e.monkeyId) || 0) + 1);
  const jug = prom(ids.map(i => cuenta.get(i) || 0)), resto = prom(slots.map(s => s.id).filter(i => !inst.tags.has(i) && !w.ev.ocupado(i, t0)).map(i => cuenta.get(i) || 0));
  ok(div.length === ids.length && Math.abs(r - C.divertidoMul) < 1e-9 && dur >= C.divertidoMs[0] / 1000 && dur <= C.divertidoMs[1] / 1000 && jug > resto * 1.2,
    `${jefe ? 'Con el jefe que la corta' : 'Sin jefe'}: los ${ids.length} que jugaron van x${f1(r)} durante ${f1(dur)} s (${f1(jug)} letras en 15 s contra ${f1(resto)} del resto)`);
  run(w, inst.divertidoHasta + 500);
  ok(w.eng.monkeys.every(m => !m.mods.length) && !w.ev.taken.size, `${jefe ? 'Con jefe' : 'Sin jefe'}: después vuelven a su ritmo, nada colgado`);
}

console.log(fallos ? `\n${fallos} FALLA(S)` : '\nTodo OK');
process.exitCode = fallos ? 1 : 0;
