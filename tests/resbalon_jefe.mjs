// F12: prueba del evento «el jefe se resbala» sobre el motor real, con tiempo virtual:  node tests/resbalon_jefe.mjs
// Cada cáscara recuerda quién la tiró; el jefe pisa una con dueño, se cae, se levanta, ruge, va al lugar del dueño y lo
// echa; entra otro con otro pelaje. Comprueba que echa al dueño de la cáscara pisada, que no sale sin cáscaras con
// dueño, que el lugar queda con el pelaje nuevo y que el ritmo de tecleo y La ley quedan igual.
import { Engine } from '../js/engine.js';
import { buildSlots } from '../js/scene.js';
import { Eventos, PROGRAMADOR, CFG, NOMBRES, LISTA } from '../js/eventos.js';
import { Jefe } from '../js/herramientas.js';
import { lawNumbers, banana } from '../js/interacciones.js';
import { TARGET } from '../js/law.js';
import { piso, kDeY, mundo, enPiso } from '../js/sala.js';
import { writeFileSync, mkdirSync } from 'node:fs';

let fallos = 0;
const ok = (c, msg) => { console.log((c ? 'OK   ' : 'FALLA') + ' ' + msg); if (!c) fallos++; };
const f1 = x => x.toFixed(1).replace('.', ',');
function mulberry(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const rngMotor = seed => { const r = mulberry(seed); return { randFloat: r, randInt: n => Math.floor(r() * n) }; };
const slots0 = buildSlots();
// los lugares cuya cáscara cae donde se ve bien (el jefe solo va a esas: eventos.js, seVe): ni el fondo ni las puntas de adelante
const VIS = slots0.filter(s => { const p = piso(s.wx - s.mira * 18, s.wz); return p.x >= 64 && p.x <= 576 && p.y > 135; }).map(s => s.id);
const vis = i => VIS[i % VIS.length];
const R = {};

// Mundo con motor, eventos y jefe (como tests/quijote.mjs). La cáscara que tira un mono cae en el pasillo, detrás de su
// silla (como scene.addPeel), con su dueño.
function mundo2(seed = 1, { auto = false, speed = 1, jefe = true } = {}) {
  const slots = slots0.map(s => ({ ...s }));
  const eng = new Engine({ now: 0, speed, rng: rngMotor(seed * 7 + 1) });
  const scene = { slots, boss: null, center(id) { const s = slots[id]; return { x: s.x + 8 * s.k, y: s.y + 10 * s.k, k: s.k }; } };
  const ev = new Eventos(eng, { slots, rng: mulberry(seed), now: 0, auto, getBoss: () => scene.boss });
  const w = { eng, ev, t: 0, scene, slots, jefe: null, cues: [], pelajes: [] };
  ev.cue = (n, id) => w.cues.push({ t: w.t, n, id });
  ev.onPelaje = (id, v) => w.pelajes.push({ id, v });
  ev.tiraCascara = id => tirar(w, id);
  if (jefe) w.jefe = new Jefe(eng, scene, { onBossNear: x => ev.onBossNear(x, w.t), eventos: ev });
  return w;
}
function tirar(w, id, rnd = Math.random) {
  const s = w.slots[id], p = piso(s.wx - s.mira * (15 + rnd() * 7), s.wz + (rnd() - 0.5) * 22), k = kDeY(p.y);
  return w.ev.addPeel(p.x - 3.5 * k, p.y - 1.5 * k, k, id);
}
function run(w, t1, { step = 16, onFrame } = {}) {
  const out = [];
  for (let t = w.t + step; t <= t1; t += step) { w.t = t; w.ev.update(t); for (const e of w.eng.update(t)) out.push(e); if (w.jefe) w.jefe.update(t); if (onFrame) onFrame(t); }
  return out;
}
const base = w => w.eng.monkeys.every(m => !m.mods.length && m.uniform && !m.forced && Math.abs(m.rate - m.baseRate * w.eng.speed) < 1e-9);
const limpio = w => base(w) && !w.ev.taken.size && !w.ev.activos.length;
const ley = w => { const pe = w.eng.effective(), L = lawNumbers(pe, w.eng.totalRate, TARGET); return { ...L, rate: w.eng.totalRate, pe }; };

// Corre un resbalón del jefe de punta a punta (hasta que se sienta el nuevo) y anota lo que pasa.
function resbalon(w, opts = {}) {
  const inst = w.ev.disparar('resbalonJefe', w.t, opts); if (!inst) return null;
  const id = inst.dueno, peel = inst.peel, r = { inst, id, peel, fases: {}, letras: [], globos: [], jefeEnCae: null, varSale: null, varEntra: null, accion: new Set(), rien: new Set() };
  while (!inst.done && w.t < inst.t0 + 180000) {
    for (const e of run(w, w.t + 100, { onFrame: t => {
      if (!r.fases[inst.fase]) r.fases[inst.fase] = t;
      if (inst.fase === 'cae' && !r.jefeEnCae && w.jefe.pos) r.jefeEnCae = { ...w.jefe.pos };
      if (w.jefe.pos?.accion) r.accion.add(w.jefe.pos.accion);
      for (const b of w.ev.bubbles) { if ((b.inst === inst || b.who === 'jefe') && !r.globos.includes(b.text)) r.globos.push(b.text); if (b.inst === inst && b.text === '¡JI JI JI!') r.rien.add(b.who); }
      for (const wk of w.ev.walkers) if (wk.inst === inst) { if (wk.quijote === 'sale') r.varSale = wk.variant; else r.varEntra = wk.variant; }
    } })) r.letras.push(e);
  }
  return r;
}

// ---- 0) Programador y nombres ----
{
  ok(VIS.length >= 60, `Se ve: el jefe va a las cáscaras de ${VIS.length} de los 100 lugares (no al fondo ni a las puntas de adelante)`);
  ok(PROGRAMADOR.pesos.resbalonJefe > 0 && PROGRAMADOR.pesos.resbalonJefe < PROGRAMADOR.pesos.resbalon,
    `Peso: ${PROGRAMADOR.pesos.resbalonJefe} (menor que el resbalón de mono: ${PROGRAMADOR.pesos.resbalon})`);
  ok(LISTA.includes('resbalonJefe') && NOMBRES.resbalonJefe, `Debug y Bitácora: «${NOMBRES.resbalonJefe}» en la lista de eventos`);
}

// ---- 1) Dueño de cada cáscara ----
{
  const w = mundo2(3); run(w, 1000);
  // antojo: el mono come y tira la cáscara (con dueño)
  const a = w.ev.disparar('antojo', w.t); const ida = a.ids[0]; run(w, w.t + 3000);
  const pa = w.ev.getPeels().find(p => p.dueno === ida);
  ok(!!pa && w.ev.duenoDe(pa) === ida, `Dueño: la cáscara del antojo es del mono #${ida + 1}`);
  // el resbalón de mono sin cáscaras crea una sin dueño
  const w2 = mundo2(4); run(w2, 1000);
  w2.ev.disparar('resbalon', w2.t); const pr = w2.ev.getPeels()[0];
  ok(pr && w2.ev.duenoDe(pr) === null, 'Dueño: la que crea el resbalón de mono (no había ninguna) queda sin dueño');
  // la camilla torpe: la cáscara se crea y se pisa en el mismo momento (sin dueño, nunca queda en el piso)
  const w3 = mundo2(5); run(w3, 1000); let vista = null;
  w3.ev.disparar('desmayo', w3.t, { torpe: 'cascara' });
  run(w3, w3.t + 30000, { onFrame: () => { for (const p of w3.ev.getPeels()) vista = p; } });
  ok(vista && w3.ev.duenoDe(vista) === null && !w3.ev.getPeels().includes(vista), 'Dueño: la de la camilla torpe, sin dueño (se pisa al caer y no queda)');
  ok(w.ev.cascarasConDueno().length === 1 && w2.ev.cascarasConDueno().length === 0, 'cascarasConDueno(): solo las que tiró un mono');
}

// ---- 2) No sale sin cáscaras con dueño (ni sin jefe, ni con el dueño fuera de su lugar) ----
{
  const w = mundo2(11); run(w, 1000);
  ok(w.ev.disparar('resbalonJefe', w.t) === null, 'Sin cáscaras: no sale');
  w.ev.addPeel(300, 250, 2.2, null);
  ok(w.ev.disparar('resbalonJefe', w.t) === null, 'Con cáscaras sin dueño: no sale');
  const sj = mundo2(12, { jefe: false }); run(sj, 1000); tirar(sj, vis(30));
  ok(sj.ev.disparar('resbalonJefe', sj.t) === null, 'Sin jefe: no sale');
  const fl = mundo2(13); run(fl, 1000); tirar(fl, vis(40)); fl.ev.disparar('resbalon', fl.t, { id: vis(40) }); run(fl, fl.t + 500);
  ok(fl.ev.disparar('resbalonJefe', fl.t) === null, 'Con el dueño fuera de su lugar (caminando): no sale');
  // con el programador: 3 h al azar sin ninguna cáscara con dueño → nunca sale
  const az = mundo2(14, { auto: true }); az.ev.prog = { ...PROGRAMADOR, pesos: { ...PROGRAMADOR.pesos, antojo: 0 } }; az.ev.tiraCascara = () => {}; az.ev.lastRare = Infinity;
  run(az, 3 * 3600000, { step: 200 });
  ok(!az.ev.historial.some(h => h.name === 'resbalonJefe'), `Al azar 3 h sin cáscaras con dueño: 0 resbalones del jefe (${az.ev.historial.length} eventos)`);
}

// ---- 3) El ciclo completo, 40 veces: echa al dueño de la cáscara pisada ----
{
  const res = [];
  for (let k = 0; k < 40; k++) {
    const w = mundo2(100 + k, { speed: [0.5, 1, 2, 3][k % 4] }); run(w, 1000 + (k % 7) * 137);
    // tres o cuatro monos tiran cáscaras: el evento elige una y tiene que echar a ese
    const duenos = [...new Set(Array.from({ length: 3 + (k % 2) }, (_, i) => vis(k * 17 + i * 29)))];
    for (const d of duenos) { tirar(w, d, mulberry(k * 3 + d)); if (k % 3 === 0) tirar(w, d, mulberry(k * 5 + d)); } // a veces dos cada uno
    const ley0 = ley(w), rate0 = w.eng.monkeys.map(m => m.rate);
    const r = resbalon(w);
    const i = r.inst, id = r.id, pie = i.pie, jp = r.jefeEnCae;
    const dPie = jp ? Math.hypot((mundo(jp).X - mundo(pie).X), (mundo(jp).Z - mundo(pie).Z)) : Infinity;
    const sale = i.fase, tEcha = r.fases.sale, tSienta = i.fin;
    const letrasFuera = r.letras.filter(e => e.monkeyId === id && e.t >= r.fases.ruge && e.t < tSienta).length;
    const otros = duenos.filter(d => d !== id), otrasCasc = w.ev.getPeels().filter(p => p.dueno === id).length + otros.filter(d => !w.ev.getPeels().some(p => p.dueno === d)).length;
    const log = ['El jefe sale', 'se resbaló con la cáscara del', 'se levantó furioso', 'El jefe echa al', 'Entró un mono nuevo'].every(x => w.ev.log.some(l => l.text.includes(x)));
    const cues = ['resbalon', 'rugido', 'ahem', 'entra', 'sentarse'].map(n => w.cues.find(c => c.n === n && c.t >= i.t0)?.t ?? null);
    run(w, w.t + 500);
    const ley1 = ley(w), rate1 = w.eng.monkeys.map(m => m.rate);
    res.push({ k, id, duenos, esDueno: duenos.includes(id) && r.peel.dueno === id || (r.peel.dueno === null && duenos.includes(id)), dPie,
      cascaraFuera: !w.ev.getPeels().includes(r.peel), otrasCasc, nOtros: otros.length,
      orden: ['camina', 'cae', 'ruge', 'pillado', 'sale', 'espera', 'entra'].every((f, j, a) => r.fases[f] != null && (j === 0 || r.fases[f] >= r.fases[a[j - 1]])),
      accion: ['cae', 'levanta', 'ruge'].every(a => r.accion.has(a)), echaSale: r.varSale === i.variante0, nuevo: w.slots[id].variant === i.variante && i.variante !== i.variante0 && r.varEntra === i.variante,
      pelaje: w.pelajes.some(p => p.id === id && p.v === i.variante), letrasFuera, log, cues, ordenCues: cues.every((c, j) => c != null && (j === 0 || c >= cues[j - 1])),
      globos: r.globos, limpio: limpio(w), mismaTasa: rate1.every((x, j) => Math.abs(x - rate0[j]) < 1e-9),
      mismaLey: Math.abs(ley1.lgP - ley0.lgP) < 1e-9 && Math.abs(ley1.lgEta - ley0.lgEta) < 1e-9 && Math.abs(ley1.H - ley0.H) < 1e-9,
      rien: r.rien.size, rienLejos: Math.max(0, ...[...r.rien].map(v => { const P = enPiso(pie); return Math.hypot(w.slots[v].wx - P.X, w.slots[v].wz - P.Z); })),
      dur: (tSienta - i.t0) / 1000, tCae: (r.fases.cae - i.t0) / 1000 });
  }
  const mn = f => Math.min(...res.map(f)), mx = f => Math.max(...res.map(f));
  ok(res.every(r => r.esDueno), 'Ciclo (40): echa siempre al dueño de la cáscara pisada');
  ok(res.every(r => r.dPie < 6), `Ciclo (40): el jefe se cae justo sobre la cáscara (a ${f1(mn(r => r.dPie))}–${f1(mx(r => r.dPie))} unidades)`);
  ok(res.every(r => r.cascaraFuera), 'Ciclo (40): la cáscara desaparece al pisarla');
  ok(res.every(r => r.otrasCasc === 0), 'Ciclo (40): las otras cáscaras que tiró el echado quedan sin dueño; las de los demás siguen con el suyo');
  ok(res.every(r => r.orden), 'Ciclo (40): sale → camina → cae → ruge → lo encuentra → se lo lleva → entra el nuevo, en ese orden');
  ok(res.every(r => r.accion), 'Ciclo (40): el jefe se cae, se levanta y ruge (poses jcaido, jlevanta, jruge)');
  ok(res.every(r => r.rien >= 2 && r.rienLejos < 70), `Ciclo (40): ${mn(r => r.rien)}–${mx(r => r.rien)} vecinos de la cáscara se ríen («¡JI JI JI!»), a menos de ${f1(mx(r => r.rienLejos))} unidades`);
  ok(res.every(r => r.ordenCues), 'Ciclo (40): sonidos en orden: resbalón (chirrido y golpe), rugido, carraspeo, pasos del nuevo, silla');
  ok(res.every(r => r.echaSale && r.nuevo && r.pelaje), 'Ciclo (40): se va con su pelaje y el lugar queda con el pelaje nuevo (y se guarda)');
  ok(res.every(r => r.letrasFuera === 0), 'Ciclo (40): desde que el jefe ruge hasta que se sienta el nuevo, ese lugar no teclea');
  ok(res.every(r => r.log), 'Ciclo (40): Bitácora «El jefe sale / se resbaló con la cáscara del / se levantó furioso / El jefe echa al / Entró un mono nuevo»');
  const todos = [...new Set(res.flatMap(r => r.globos))];
  ok(todos.every(t => /^[¡¿]?[UHAOIGRJ .!¿?¡]+[!?]?$/.test(t)), `Globos (D41): solo sonidos de mono (${todos.join(' · ')})`);
  ok(res.every(r => r.limpio), 'Ciclo (40): al terminar, nadie ocupado ni con efectos: todo vuelve a la base');
  ok(res.every(r => r.mismaTasa), 'Tasa de tecleo: igual a la de antes para los 100 lugares (también el del mono nuevo)');
  ok(res.every(r => r.mismaLey), 'La ley: P, tiempo esperado y entropía iguales antes y después');
  ok(mx(r => r.dur) < 90, `Duración: ${f1(mn(r => r.dur))}–${f1(mx(r => r.dur))} s de punta a punta (se cae a los ${f1(mn(r => r.tCae))}–${f1(mx(r => r.tCae))} s)`);
  R.ciclo = { corridas: res.length, durS: [mn(r => r.dur), mx(r => r.dur)], caeS: [mn(r => r.tCae), mx(r => r.tCae)], globos: todos };
}

// ---- 4) Banana de la botonera, cáscara reservada y casos borde ----
{
  // la botonera: banana() + la cáscara con dueño (herramientas.js: pendingPeels → scene.addPeel(id))
  const w = mundo2(21); run(w, 1000); banana(w.eng, vis(55), w.t); run(w, w.t + 1000); tirar(w, vis(55));
  ok(w.ev.disparar('resbalonJefe', w.t) === null, 'Botonera: con el mono comiendo todavía no (ni bien termina, sí)');
  run(w, w.t + 1200);
  const r = resbalon(w);
  ok(r && r.id === vis(55) && r.inst.done, 'Botonera: echa al que comió la banana de la botonera');
  ok(base(w), 'Botonera: el ×2 de la banana se le quita al echado; el nuevo teclea a la base');
  // la cáscara que va a pisar no la barre el barrendero ni la usa el resbalón de mono
  const b = mundo2(22, { jefe: false }); b.ev.hayJefe = true; b.ev.cfg = { ...CFG, resbalonJefe: { ...CFG.resbalonJefe, topeMs: 1e9 } }; // el jefe no llega nunca: queda reservada
  run(b, 1000); for (let i = 0; i < 12; i++) b.ev.addPeel(200 + i * 10, 300, 2.7, null); tirar(b, vis(7));
  const ib = b.ev.disparar('resbalonJefe', b.t), pisada = ib.peel, br = b.ev.disparar('barrendero', b.t);
  while (!br.done && b.t < 200000) run(b, b.t + 1000);
  const quedaSola = br.done && b.ev.getPeels().length === 1 && b.ev.getPeels()[0] === pisada;
  const rm = b.ev.disparar('resbalon', b.t); run(b, b.t + 20000);
  ok(quedaSola && rm && rm.done && b.ev.getPeels().includes(pisada), 'Reservada: el barrendero no se lleva la cáscara que el jefe va a pisar, ni la usa el resbalón de mono');
  // a mano desde «Probar eventos» sin cáscaras con dueño: un mono come una banana, la tira y el jefe sale
  const p = mundo2(23); run(p, 1000);
  const pre = p.ev.disparar('resbalonJefe', p.t, { preparar: true });
  run(p, p.t + 6000); const ip = p.ev.activo('resbalonJefe');
  ok(pre && pre.name === 'antojo' && ip && ip.dueno === pre.ids[0], `Probar eventos: sin cáscaras, el #${pre?.ids[0] + 1} come, la tira y el jefe sale por esa`);
  // tope: si el jefe no puede salir (sin la parte del jefe que lo lleva), se cancela y no echa a nadie
  const t = mundo2(24, { jefe: false }); t.ev.hayJefe = true; run(t, 1000); tirar(t, vis(9));
  const it = t.ev.disparar('resbalonJefe', t.t); run(t, t.t + CFG.resbalonJefe.topeMs + 1000);
  ok(it && it.done && t.slots[vis(9)].variant === slots0[vis(9)].variant && limpio(t) && t.ev.cascarasConDueno().length === 1, 'Tope: si el jefe nunca sale, se cancela; la cáscara sigue y nadie se va');
}

// ---- 5) Los otros eventos siguen andando (Quijote, resbalón de mono, barrendero, antojo) ----
{
  const w = mundo2(31); run(w, 1000);
  const q = w.ev.disparar('quijote', w.t, { via: 'jefe' }); run(w, w.t + 150000);
  ok(q && q.done && w.slots[q.escritor].variant !== slots0[q.escritor].variant, 'Quijote: el jefe lo corta, lo echa y entra otro con otro pelaje (con echarMono)');
  const rm = w.ev.disparar('resbalon', w.t); run(w, w.t + 20000);
  ok(rm && rm.done, 'Resbalón de mono: sigue igual');
  const an = w.ev.disparar('antojo', w.t); run(w, w.t + 25000);
  ok(an && an.done && w.ev.cascarasConDueno().some(p => p.dueno === an.ids[0]), 'Antojo: come y tira la cáscara (con dueño)');
  const br = w.ev.disparar('barrendero', w.t); run(w, w.t + 60000);
  ok(br && br.done && !w.ev.getPeels().length, 'Barrendero: barre todo');
  run(w, w.t + 30000);
  ok(limpio(w), 'Después de todo: nada ocupado ni con efectos');
}

// ---- 6) Al azar: 10 h a 1× con antojos que tiran cáscaras ----
{
  const w = mundo2(42, { auto: true }); w.ev.lastRare = Infinity;
  const H = 10, vistos = [];
  let malo = 0;
  run(w, H * 3600000, { step: 200, onFrame: () => { const i = w.ev.activo('resbalonJefe'); if (i && !vistos.includes(i)) { vistos.push(i); if (w.ev.duenoDe(i.peel) !== i.dueno) malo++; } } });
  const hechos = vistos.filter(i => i.done && i.variante != null);
  ok(vistos.length > 0 && malo === 0, `Al azar (10 h): ${vistos.length} resbalones del jefe (${f1(vistos.length / H)} por hora), siempre por la cáscara de su dueño`);
  const ultimo = new Map(); for (const p of w.pelajes) ultimo.set(p.id, p.v); // también el Quijote cambia pelajes: vale el último que se guardó
  ok(hechos.length > 0 && hechos.every(i => w.pelajes.some(p => p.id === i.dueno && p.v === i.variante)) && [...ultimo].every(([id, v]) => w.slots[id].variant === v),
    `Al azar (10 h): cada echado deja su lugar con otro pelaje, y cada lugar queda con el último que se guardó (${ultimo.size} lugares cambiaron)`);
  R.azar = { horas: H, resbalones: vistos.length, porHora: vistos.length / H, antojos: w.ev.historial.filter(h => h.name === 'antojo').length };
}

mkdirSync(new URL('../progreso/', import.meta.url), { recursive: true }); writeFileSync(new URL('../progreso/F12_tests_resbalon_jefe.json', import.meta.url), JSON.stringify(R, null, 1));
console.log(fallos ? `\n${fallos} FALLA(S)` : '\nTodo OK');
process.exit(fallos ? 1 : 0);
