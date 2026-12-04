// F10 (D50): la sala con mesas de insumos y el jefe que repone el teclado roto:  node tests/teclado.mjs
// 1) Sala: los 100 monos entran en pantalla, los pasillos no pisan mesas ni sillas, la mesa de insumos queda entre dos
//    pasillos y es más corta que las de los monos. 2) Paignton con jefe: rompe el teclado, el jefe va a la pila de su lado,
//    agarra uno, se lo lleva y lo reta; el mono no teclea mientras tanto y después vuelve a base. 3) Sin jefe, como antes.
import { Engine } from '../js/engine.js';
import { buildSlots } from '../js/scene.js';
import { Eventos, CFG } from '../js/eventos.js';
import { Jefe, puntoEscritorio, TECLADO } from '../js/herramientas.js';
import { MESAS, MESA, INSUMOS, CARRILES, RECOGER, PILA, piso, proy, FILAS, zFila, OBJETOS } from '../js/sala.js';

let fallos = 0;
const ok = (c, msg) => { console.log((c ? 'OK   ' : 'FALLA') + ' ' + msg); if (!c) fallos++; };
function mulberry(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const slots = buildSlots(), C = CFG.paignton;

// 1) la sala
{
  const fuera = slots.filter(s => { const a = proy(s.wx - 14, 0, s.wz).x, b = proy(s.wx + 14, 0, s.wz).x; return a < 0 || b > 640; });
  ok(slots.length === 100 && !fuera.length, `Sala: los 100 monos (con su silla) entran a lo ancho de la pantalla${fuera.length ? ': quedan afuera ' + fuera.map(s => '#' + (s.id + 1)).join(' ') : ''}`);
  // lo que ocupa cada cosa a lo ancho: mesas (tapa), sillas (8,4 detrás de cada mono) y mesas de insumos; los pasillos (±6 del jefe) no lo pisan
  const ocupa = [...MESAS.flatMap(M => [[M.A + MESA.desde, M.A + MESA.hasta], [M.A - 8.4, M.A], [M.A + 42, M.A + 42 + 8.4]]), ...INSUMOS.map(m => [m.xa, m.xb])];
  const pisa = CARRILES.filter(X => ocupa.some(([a, b]) => X + 6 > a && X - 6 < b));
  ok(!pisa.length, `Sala: los ${CARRILES.length} pasillos (${CARRILES.join(', ')}) no pisan mesas, sillas ni insumos${pisa.length ? ': ' + pisa.join(', ') : ''}`);
  const entre = INSUMOS.every(m => CARRILES.some(X => X < m.xa && X > m.xa - 20) && CARRILES.some(X => X > m.xb && X < m.xb + 20));
  const corta = INSUMOS.every(m => m.f1 - m.f0 + 1 < Math.min(...MESAS.map(M => M.n)));
  ok(entre && corta, `Sala: cada mesa de insumos tiene un pasillo a cada lado y es más corta (${INSUMOS[0].f1 - INSUMOS[0].f0 + 1} filas) que las de los monos (${Math.min(...MESAS.map(M => M.n))}–${FILAS})`);
  const pilas = OBJETOS.filter(o => o.nombre === 'teclados');
  ok(pilas.length === 2 && pilas.every(o => o.h === MESA.h && PILA.some(p => Math.abs(p.X - o.X) < 1e-9 && Math.abs(p.Z - o.Z) < 1e-9)),
    `Sala: una pila de teclados de repuesto sobre cada mesa de insumos, en la punta de adelante (${OBJETOS.length} cosas en total)`);
}

function mundo(seed, { jefe = true } = {}) {
  const eng = new Engine({ now: 0 }), sacados = [[], []];
  const scene = { slots, boss: null, center(id) { const s = slots[id]; return { x: s.x + 8 * s.k, y: s.y + 10 * s.k, k: s.k }; }, sacarTeclado: (l, t) => sacados[l].push(t), sacados };
  const ev = new Eventos(eng, { slots, rng: mulberry(seed), now: 0, auto: false, getBoss: () => scene.boss });
  ev.nextT = ev.nextG = ev.nextTos = ev.nextQ = Infinity; ev.lastRare = Infinity;
  const w = { eng, ev, scene, t: 0, jefe: null };
  if (jefe) w.jefe = new Jefe(eng, scene, { onBossNear: x => ev.onBossNear(x, w.t), eventos: ev }); else ev.hayJefe = false;
  return w;
}
function run(w, t1, onFrame, step = 16) {
  const out = [];
  for (let t = w.t + step; t <= t1; t += step) { w.t = t; w.ev.update(t); if (w.jefe) w.jefe.update(t); for (const e of w.eng.update(t)) out.push(e); if (onFrame) onFrame(t); }
  return out;
}
const limpio = w => w.eng.monkeys.every(m => !m.mods.length && Math.abs(m.rate - m.baseRate * w.eng.speed) < 1e-9) && !w.ev.taken.size && !w.ev.activos.length && !w.scene.boss;

// 2) con jefe: 24 corridas con monos al azar
{
  const res = [];
  for (let k = 0; k < 24; k++) {
    const w = mundo(40 + k); run(w, 800);
    const id = Math.floor(mulberry(700 + k)() * 100), inst = w.ev.disparar('paignton', w.t, { id }), lado = slots[id].wx < 0 ? 0 : 1;
    let agarra = null, da = null, dado = null, enPila = null, enMono = null, conTeclado = 0;
    const L = run(w, w.t + 70000, t => {
      const b = w.scene.boss; if (!b) return;
      if (b.accion === 'agarra' && !agarra) { agarra = t; enPila = { x: b.x, y: b.y }; }
      if (b.accion === 'lleva') conTeclado++;
      if (b.accion === 'da' && !da) { da = t; enMono = { x: b.x, y: b.y }; }
      if (dado == null && inst.fase === 'listo') dado = t;
    });
    const rec = piso(RECOGER[lado].X, RECOGER[lado].Z), pe = puntoEscritorio(slots[id]);
    const letras = L.filter(e => e.monkeyId === id && e.t > inst.golpe + C.golpeMs && e.t < dado - 16).length; // el cuadro en que se lo da ya teclea
    res.push({ id, ok: agarra && da && dado && Math.hypot(enPila.x - rec.x, enPila.y - rec.y) < 1 && Math.hypot(enMono.x - pe.x, enMono.y - pe.y) < 1 && agarra < da && dado - da >= TECLADO.darMs - 20,
      espera: (dado - inst.golpe) / 1000, letras, conTeclado, sacado: w.scene.sacados[lado].length === 1 && w.scene.sacados[1 - lado].length === 0,
      log: w.ev.log.some(l => l.text === `El jefe le trajo un teclado de repuesto al Mono #${id + 1} (y lo retó)`), limpio: (run(w, w.t + 1000), limpio(w)) });
  }
  const mal = res.filter(r => !r.ok);
  ok(!mal.length, `Teclado: en 24 corridas el jefe va a la pila de su lado (±1 px), agarra un teclado, camina con él hasta el mono y se lo da${mal.length ? ': fallan #' + mal.map(r => r.id + 1).join(', #') : ''}`);
  ok(res.every(r => r.sacado), 'Teclado: la pila de ese lado tiene uno menos (la del otro lado no se toca)');
  const esp = res.map(r => r.espera);
  ok(Math.max(...esp) < C.topeMs / 1000, `Teclado: el mono espera ${Math.min(...esp).toFixed(1)}–${Math.max(...esp).toFixed(1)} s sin teclado (tope ${C.topeMs / 1000} s; sin jefe eran ${C.rotoMs / 1000} s fijos)`);
  if (process.env.DEBUG) console.log(res.map(r => [r.id, r.letras, r.conTeclado].join(':')).join(' '));
  ok(res.every(r => r.letras === 0 && r.conTeclado > 30), 'Teclado: sin teclado no escribe ninguna letra; el jefe camina con el repuesto en la mano');
  ok(res.every(r => r.log && r.limpio), 'Teclado: la bitácora lo cuenta y al final todo vuelve a base (sin modificadores, sin jefe)');
}
// 3) sin jefe: como antes, se lo cambian a los rotoMs
{
  const w = mundo(3, { jefe: false }); run(w, 500);
  const inst = w.ev.disparar('paignton', w.t, { id: 50 });
  let fin = null; run(w, w.t + 40000, t => { if (fin == null && inst.fase === 'listo') fin = t; });
  ok(fin != null && Math.abs(fin - (inst.golpe + C.golpeMs + C.rotoMs)) < 20 && limpio(w), `Sin jefe: le cambian el teclado a los ${((fin - inst.golpe - C.golpeMs) / 1000).toFixed(1)} s, como antes`);
}
console.log(fallos ? `${fallos} FALLAS` : 'Todo OK');
process.exit(fallos ? 1 : 0);
