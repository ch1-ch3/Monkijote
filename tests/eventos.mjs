// Prueba de los eventos al azar (F4) sobre el motor real, con tiempo virtual:  node tests/eventos.mjs
import { Engine, KEYS, KEY_INDEX } from '../js/engine.js';
import { banana, molestar, lawNumbers } from '../js/interacciones.js';
import { Jefe, JEFE_VISITA, ruta, puntoEscritorio } from '../js/herramientas.js';
import { camino, enPiso, enParada, FILAS } from '../js/sala.js';
const FRENTE = FILAS - 1, MEDIO = Math.floor(FILAS / 2); // F10 (D49): 13 filas (0 = fondo)
import { JEFE } from '../js/interacciones.js';
import { buildSlots } from '../js/scene.js';
import { Eventos, PROGRAMADOR, CFG, LISTA, walkerPos, GLOBO_EY } from '../js/eventos.js';
import { TARGET } from '../js/law.js';
import { WordDetector } from '../js/words.js';
import { PALABRAS } from '../js/palabras.js';
import { writeFileSync, mkdirSync } from 'node:fs';

let fallos = 0;
const ok = (c, msg) => { console.log((c ? 'OK   ' : 'FALLA') + ' ' + msg); if (!c) fallos++; };
const STEP = 16;
const f1 = x => x.toFixed(1).replace('.', ',');
function mulberry(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const slots = buildSlots();
const sceneFake = () => ({ slots, boss: null, center(id) { const s = slots[id]; return { x: s.x + 8 * s.k, y: s.y + 10 * s.k, k: s.k }; } });

// F5: speed = velocidad global (D22). Las pruebas que cuentan letras de un mono en una ventana fija usan 3x, el ritmo
// de la F4, para juntar la misma cantidad de letras sin aflojar lo que verifican.
// F7: cada mundo trae al jefe (con el gancho onBossNear real y la visita a los dormidos), salvo { jefe: false }.
function mundo(seed = 1, auto = false, speed = 1, { jefe = true } = {}) {
  const eng = new Engine({ now: 0, speed }), scene = sceneFake();
  const ev = new Eventos(eng, { slots, rng: mulberry(seed), now: 0, auto, getBoss: () => scene.boss });
  const w = { eng, ev, t: 0, scene, jefe: null };
  if (jefe) w.jefe = new Jefe(eng, scene, { onBossNear: x => ev.onBossNear(x, w.t), eventos: ev });
  return w;
}
// Avanza el mundo hasta t1: eventos primero (agregan/quitan modificadores), después el motor y al final onFrame (mide el estado ya actualizado).
function run(w, t1, { step = STEP, onFrame } = {}) {
  const out = [];
  for (let t = w.t + step; t <= t1; t += step) { w.t = t; w.ev.update(t); if (w.jefe) w.jefe.update(t); for (const e of w.eng.update(t)) out.push(e); if (onFrame) onFrame(t); }
  return out;
}
// Estado base: ningún modificador, ritmo base, pesos uniformes, nadie tomado por un evento.
function limpio(w) {
  const bad = w.eng.monkeys.filter(m => m.mods.length || Math.abs(m.rate - m.baseRate * w.eng.speed) > 1e-9 || !m.uniform);
  return { ok: bad.length === 0 && w.ev.taken.size === 0 && w.ev.activos.length === 0, bad: bad.length, taken: w.ev.taken.size, activos: w.ev.activos.map(i => i.name) };
}
const resumen = {};

// 1) Dormido: 100 % Z; despierta cuando pasa el jefe que llamó el usuario (gancho real onBossNear) y al molestarlo
{
  const w = mundo(11, false, 3);
  run(w, 3000);
  // un mono cerca del pasillo, para que el jefe pase al lado
  const id = slots.filter(s => s.row === MEDIO).sort((a, b) => Math.abs(a.wx) - Math.abs(b.wx))[0].id;
  const inst = w.ev.disparar('dormido', w.t, { id });
  ok(inst && w.eng.monkeys[id].mods.some(x => x.type === 'dormido'), `Dormido: el mono #${id + 1} tiene el modificador "dormido"`);
  const evs = run(w, w.t + 9000).filter(e => e.monkeyId === id); // antes de que llegue el jefe despertador
  const z = evs.filter(e => KEYS[e.key] === 'Z').length;
  ok(evs.length > 10 && z === evs.length, `Dormido: ${z}/${evs.length} letras son Z (100 %)`);
  const pz = w.eng.effective()[KEY_INDEX.get('Z')];
  ok(pz > 1 / 33 + 0.005, `Dormido: La ley ve más Z en la distribución efectiva (${f1(pz * 100)} % frente a 3,0 %)`);
  // el usuario llama al jefe enseguida de dormirse otro: la recorrida pasa al lado y lo despierta (antes de los 10 s)
  const w1 = mundo(21, false, 3); run(w1, 2000);
  w1.ev.disparar('dormido', w1.t, { id });
  const jefe = w1.jefe; jefe.call(w1.t);
  let wake = null;
  run(w1, w1.t + 11000, { onFrame: t => { if (wake === null && !w1.ev.activo('dormido')) wake = t; } });
  const line = w1.ev.log.find(l => l.text.includes('se despertó'));
  ok(wake !== null && line && line.text.includes('jefe') && wake - jefe.t0 < JEFE_VISITA.esperaMs, `Dormido: despierta cuando pasa el jefe (a los ${f1((wake - jefe.t0) / 1000)} s de llamarlo) — «${line && line.text}»`);
  run(w1, w1.t + 1000);
  ok(limpio(w1).ok, 'Dormido: después queda en estado base (sin modificadores, pesos uniformes)');
  const after = run(w1, w1.t + 20000).filter(e => e.monkeyId === id);
  ok(after.filter(e => KEYS[e.key] === 'Z').length < after.length * 0.2, `Dormido: despierto vuelve a teclear de todo (${after.filter(e => KEYS[e.key] === 'Z').length}/${after.length} Z)`);
  // molestar también lo despierta
  const id2 = 40; w1.ev.disparar('dormido', w1.t, { id: id2 }); run(w1, w1.t + 2000);
  molestar(w1.eng, id2, w1.t); w1.ev.onMolestar(id2, w1.t);
  ok(!w1.ev.activo('dormido') && w1.eng.monkeys[id2].mods.every(x => x.type === 'molestar'), 'Dormido: molestarlo lo despierta (queda solo el "molestar")');
  resumen.dormido = { letrasZ: z, letras: evs.length, despiertaJefeLlamadoS: (wake - jefe.t0) / 1000 };
}

// 1b) F7 (D30): el jefe despertador
{
  const R = resumen.jefeDespertador = {};
  // caminata de ida desde la entrada hasta cada uno de los 100 escritorios (el tope del criterio)
  const idas = slots.map(sl => ruta(camino(enPiso(JEFE_VISITA.entrada), enParada(sl)), 0).fin); // por los pasillos, como camina
  const maxIda = Math.max(...idas);
  ok(maxIda <= JEFE_VISITA.tope, `Jefe despertador: ida de la entrada a cualquier escritorio ${f1(Math.min(...idas) / 1000)}–${f1(maxIda / 1000)} s (tope ${f1(JEFE_VISITA.tope / 1000)} s)`);
  // un dormido por corrida, 40 corridas con monos y momentos al azar
  const res = [];
  for (let k = 0; k < 40; k++) {
    const w = mundo(300 + k); run(w, 1000 + 37 * k);
    const rnd = mulberry(900 + k), id = Math.floor(rnd() * 100), t0 = w.t;
    w.ev.disparar('dormido', t0, { id });
    let sale = null, llega = null, fuera = null, dest = null;
    run(w, t0 + 30000, { onFrame: t => {
      if (sale === null && w.jefe.visitando === id) sale = t;
      if (llega === null && sale !== null && !w.ev.dormido(id)) { llega = t; const b = w.scene.boss; dest = b && { x: b.x, y: b.y }; }
      if (llega !== null && fuera === null && !w.scene.boss) fuera = t;
    } });
    const linea = w.ev.log.find(l => l.text === `El jefe despertó al Mono #${id + 1}`);
    const pe = puntoEscritorio(slots[id]);
    res.push({ id, sale: (sale - t0) / 1000, ida: (llega - sale) / 1000, total: (llega - t0) / 1000, fuera: fuera && (fuera - t0) / 1000, linea: !!linea,
      enEscritorio: dest && Math.hypot(dest.x - pe.x, dest.y - pe.y) < 1, limpio: limpio(w).ok, cd: w.jefe.cooldownUntil });
  }
  const mn = (a, f) => Math.min(...a.map(f)), mx = (a, f) => Math.max(...a.map(f));
  ok(res.every(r => r.sale >= 9 && r.sale <= 11), `Jefe despertador: sale a buscarlo a los ${f1(mn(res, r => r.sale))}–${f1(mx(res, r => r.sale))} s de dormirse (pedido: 10 ± 1 s) en 40 corridas`);
  ok(res.every(r => r.ida <= JEFE_VISITA.tope / 1000), `Jefe despertador: llega en ${f1(mn(res, r => r.ida))}–${f1(mx(res, r => r.ida))} s de caminata (tope ${f1(JEFE_VISITA.tope / 1000)}); lo despierta a los ${f1(mn(res, r => r.total))}–${f1(mx(res, r => r.total))} s`);
  ok(res.every(r => r.enEscritorio), 'Jefe despertador: lo despierta parado delante del escritorio correcto (±1 px)');
  ok(res.every(r => r.linea), 'Jefe despertador: la bitácora dice «El jefe despertó al Mono #N»');
  ok(res.every(r => r.fuera !== null && r.limpio), `Jefe despertador: después se va (fuera de escena a los ${f1(mn(res, r => r.fuera))}–${f1(mx(res, r => r.fuera))} s) y todo queda en base`);
  ok(res.every(r => r.cd === 0), 'Jefe despertador: las visitas no tocan el enfriamiento del botón (cooldownUntil sigue en 0)');
  R.una = { corridas: res.length, saleS: [mn(res, r => r.sale), mx(res, r => r.sale)], idaS: [mn(res, r => r.ida), mx(res, r => r.ida)], despiertaS: [mn(res, r => r.total), mx(res, r => r.total)], idaMaxTodosS: maxIda / 1000 };

  // el "¡EY!", el carraspeo y el sobresalto
  {
    const w = mundo(77); const cues = []; w.ev.cue = (n, id) => cues.push([n, id]); run(w, 1000);
    w.ev.disparar('dormido', w.t, { id: 55 });
    let ey = null, susto = false;
    run(w, w.t + 25000, { onFrame: t => { if (!ey) ey = w.ev.bubbles.find(b => b.who === 'jefe' && b.text === GLOBO_EY); if (w.eng.monkeys[55].mods.some(x => x.type === 'susto' && x.from <= t && t < x.until)) susto = true; } });
    ok(ey && susto && cues.some(c => c[0] === 'ey' && c[1] === 55) && cues.some(c => c[0] === 'despertar'), 'Jefe despertador: globo «¡EY!» del jefe, cue "ey" (carraspeo) y el mono se sobresalta un instante');
  }

  // 3 dormidos a la vez (lejos entre sí, para que no se despierten al pasar): los visita del más viejo al más nuevo
  {
    const w = mundo(88); run(w, 1000);
    const izqFondo = slots.find(s => s.row === 0).id, derFrente = slots.filter(s => s.row === FRENTE).slice(-1)[0].id, izqMedio = slots.find(s => s.row === MEDIO).id;
    const orden = [derFrente, izqFondo, izqMedio];
    for (const [i, id] of orden.entries()) { w.ev.disparar('dormido', w.t, { id }); run(w, w.t + 300 * (i < 2 ? 1 : 0)); }
    const t0 = w.t;
    run(w, t0 + 60000);
    const vis = w.jefe.visitas.map(v => v.id), lineas = orden.map(id => w.ev.log.some(l => l.text === `El jefe despertó al Mono #${id + 1}`));
    const llegadas = w.jefe.visitas.map(v => v.llega);
    ok(JSON.stringify(vis) === JSON.stringify(orden) && lineas.every(Boolean) && llegadas.every((x, i) => i === 0 || x > llegadas[i - 1]),
      `Jefe despertador: con 3 dormidos los despierta a los 3 en orden de antigüedad (#${orden.map(x => x + 1).join(', #')}): visitas #${vis.map(x => x + 1).join(', #')}, último a los ${f1((llegadas[2] - t0) / 1000)} s`);
    ok(!w.scene.boss && limpio(w).ok && w.jefe.cooldownUntil === 0, 'Jefe despertador: después de los 3 se va; todo en base; enfriamiento intacto');
    R.tres = { orden: orden.map(x => x + 1), visitas: vis.map(x => x + 1), llegadasS: llegadas.map(x => (x - t0) / 1000) };
  }

  // si el usuario ya lo llamó, se desvía y después sigue la recorrida; el enfriamiento es el del botón
  {
    const w = mundo(99); run(w, 1000);
    const id = slots.filter(s => s.row === MEDIO + 2)[0].id;
    w.ev.disparar('dormido', w.t, { id }); run(w, w.t + 9000);
    const tc = w.t; w.jefe.call(tc);
    let desvio = false, retoma = false;
    run(w, tc + 40000, { onFrame: () => { if (w.jefe.visitando === id && w.jefe.patrulla) desvio = true; if (desvio && !w.jefe.visita && w.jefe.patrulla) retoma = true; } });
    ok(desvio && retoma && w.ev.log.some(l => l.text === `El jefe despertó al Mono #${id + 1}`), 'Jefe despertador: si ya estaba recorriendo, se desvía, lo despierta y retoma la recorrida');
    ok(w.jefe.cooldownUntil === tc + JEFE.cooldownMs && !w.scene.boss, `Jefe despertador: el enfriamiento sigue siendo el del botón (${JEFE.cooldownMs / 1000} s desde que lo llamaron)`);
  }

  // sin jefe, el dormido ya no se despierta solo; molestarlo sí
  {
    const w = mundo(66, false, 1, { jefe: false }); run(w, 1000);
    w.ev.disparar('dormido', w.t, { id: 12 }); run(w, w.t + 120000, { step: 50 });
    const sigue = w.ev.dormido(12);
    molestar(w.eng, 12, w.t); w.ev.onMolestar(12, w.t);
    ok(sigue && !w.ev.dormido(12), 'Dormido: sin jefe, a los 120 s sigue dormido (ya no se despierta solo); molestarlo lo despierta');
  }
}

// 2) Corte de luz: ritmo total 0 (tiempo esperado ∞) y después ritmo base
{
  const w = mundo(12);
  run(w, 3000);
  const base = w.eng.totalBaseRate, inst = w.ev.disparar('apagon', w.t);
  let maxRate = 0, letras = 0, etaInf = true, pFin = true, frames = 0;
  const evs = run(w, inst.oscuroHasta - 1, { onFrame: () => {
    frames++; maxRate = Math.max(maxRate, w.eng.totalRate);
    const pe = w.eng.effective(), L = lawNumbers(pe, w.eng.totalRate, TARGET);
    if (L.lgEta !== Infinity) etaInf = false;
    if (![...pe].every(Number.isFinite)) pFin = false;
  } });
  letras = evs.length;
  ok(maxRate === 0 && letras === 0, `Corte de luz: ritmo total 0 en ${frames} cuadros (${f1((inst.oscuroHasta - inst.t0) / 1000)} s), 0 letras`);
  ok(etaInf && pFin, 'Corte de luz: La ley da tiempo esperado ∞ y la distribución sigue siendo válida (sin NaN)');
  run(w, inst.oscuroHasta + 50);
  ok(Math.abs(w.eng.totalRate - base) < 1e-9, `Corte de luz: al volver la luz, ritmo ${f1(w.eng.totalRate)} = base ${f1(base)}`);
  run(w, inst.end + 50);
  ok(limpio(w).ok && w.ev.dark === null, 'Corte de luz: después del parpadeo, todos en estado base');
  const r = run(w, w.t + 5000).length / 5;
  ok(Math.abs(r - base) / base < 0.1, `Corte de luz: ritmo medido después ${f1(r)} letras/s`);
  resumen.apagon = { duracionS: (inst.oscuroHasta - inst.t0) / 1000, ritmoBase: base };
}

// 3) Paignton: S, piedra, teclado roto (ritmo 0), teclado nuevo
{
  const w = mundo(13, false, 3);
  run(w, 3000);
  const id = 90, base = w.eng.speedRate(id), inst = w.ev.disparar('paignton', w.t, { id });
  ok(Math.abs(w.eng.monkeys[id].rate - base * CFG.paignton.rateMul) < 1e-9, `Paignton: aporrea a ×${CFG.paignton.rateMul} (${f1(w.eng.monkeys[id].rate)} teclas/s)`);
  const s = run(w, inst.golpe - 1).filter(e => e.monkeyId === id);
  ok(s.length > 5 && s.every(e => KEYS[e.key] === 'S'), `Paignton: escribe ${s.length} letras, todas S`);
  // F10 (D50): sin teclado hasta que llega uno nuevo (el jefe lo trae de la mesa de insumos; sin jefe, a los rotoMs)
  let maxR = 0, nuevo = null;
  const roto = run(w, inst.end - 1, { onFrame: t => { if (nuevo == null && inst.fase === 'listo') nuevo = t; if (t > inst.golpe && nuevo == null) maxR = Math.max(maxR, w.eng.monkeys[id].rate); } }).filter(e => e.monkeyId === id && e.t > inst.golpe && e.t < nuevo);
  ok(nuevo != null && maxR === 0 && roto.length === 0, `Paignton: teclado roto ${f1((nuevo - inst.golpe) / 1000)} s con ritmo 0 y 0 letras, hasta que le dan uno nuevo`);
  ok(w.ev.log.some(l => l.text.startsWith('Pasó de verdad: Paignton Zoo, 2003')), 'Paignton: la bitácora dice «Pasó de verdad: Paignton Zoo, 2003»');
  run(w, inst.end + 50);
  ok(limpio(w).ok && w.eng.monkeys[id].rate === base, 'Paignton: con el teclado nuevo vuelve a ritmo base y pesos uniformes');
}

// 4) Gritadera (F6, D24: montaña rusa): la sala entera se contagia a ≥90, termina en tiempo acotado y deja todo en base.
//    Los otros niveles y la forma de la curva se prueban en tests/gritadera.mjs.
{
  const res = [], G = CFG.gritadera, S = G.niveles.sala;
  const maxS = (G.inicioMs[1] + S.subidaMs[1] + S.picoMs[1] + S.bajadaMs[1] + G.descansoMs[1]) / 1000;
  for (let k = 0; k < 40; k++) {
    const w = mundo(100 + k);
    run(w, 2000, { step: 50 });
    const base = w.eng.totalRate, inst = w.ev.disparar('gritadera', w.t, { nivel: 'sala' });
    let minRate = Infinity;
    run(w, inst.tFin + 1000, { step: 50, onFrame: () => { minRate = Math.min(minRate, w.eng.totalRate); } });
    res.push({ pico: inst.pico, alguna: inst.alguna.size, dur: (inst.fin - inst.t0) / 1000, minRate, base, limpio: limpio(w).ok, aPico: (inst.tPico - inst.t0) / 1000 });
  }
  const min = a => Math.min(...a), max = a => Math.max(...a), avg = a => a.reduce((x, y) => x + y, 0) / a.length;
  const picos = res.map(r => r.pico), durs = res.map(r => r.dur);
  ok(min(picos) >= 90, `Gritadera (sala entera): pico de gritones a la vez ${min(picos)}–${max(picos)} (prom. ${f1(avg(picos))}) en 40 corridas; siempre ≥ 90`);
  ok(max(durs) <= maxS, `Gritadera (sala entera): dura ${f1(min(durs))}–${f1(max(durs))} s (prom. ${f1(avg(durs))}), tope ${f1(maxS)} s`);
  ok(res.every(r => r.limpio), 'Gritadera: al terminar, los 100 monos en estado base (sin modificadores, nadie tomado)');
  ok(res.every(r => r.minRate < r.base * 0.5), `Gritadera: mientras gritan, el ritmo total baja (mín. ${f1(avg(res.map(r => r.minRate)))} frente a ${f1(avg(res.map(r => r.base)))} letras/s)`);
  resumen.gritadera = { nivel: 'sala', corridas: res.length, picoMin: min(picos), picoMax: max(picos), picoProm: avg(picos), durMin: min(durs), durMax: max(durs), durProm: avg(durs), segundosHastaPico: avg(res.map(r => r.aPico)) };
}

// 5) Grito + shhh, resbalón, mono crítico y bollo: terminan y dejan todo en base
{
  const w = mundo(14);
  run(w, 2000);
  const g = w.ev.disparar('grito', w.t, { id: 50 });
  run(w, g.end + 50);
  ok(g.shh != null && limpio(w).ok, `Grito: el #51 gritó, ${g.shh === 'jefe' ? 'el jefe' : 'el #' + (g.shh + 1)} le hizo SHHH; todo en base`);
  // con el jefe en escena, el que calla es el jefe
  const sc = sceneFake(); const w2 = mundo(15); w2.ev.getBoss = () => sc.boss; sc.boss = { x: 320, y: 200, k: 2 };
  run(w2, 1000); const g2 = w2.ev.disparar('grito', w2.t, { id: 3 }); run(w2, g2.end + 50);
  ok(g2.shh === 'jefe' && limpio(w2).ok, 'Grito: si el jefe está en escena, lo calla el jefe');
  // resbalón sin cáscaras: aparece una; con cáscaras, usa una de las bananas
  const r = w.ev.disparar('resbalon', w.t);
  ok(w.ev.peels.length === 1 && w.eng.monkeys[r.ids[0]].rate === 0, 'Resbalón: sin cáscaras, aparece una; el mono deja el escritorio (ritmo 0)');
  const wk = w.ev.walkers[0], p0 = walkerPos(wk, r.t0), pc = walkerPos(wk, wk.fallAt + 10), pf = walkerPos(wk, r.end - 1);
  ok(pc.estado === 'caido' && Math.hypot(p0.x - pf.x, p0.y - pf.y) < 2, `Resbalón: camina, se cae en la cáscara (${Math.round(pc.x)}, ${Math.round(pc.y)}) y vuelve a su lugar`);
  run(w, r.end + 50);
  ok(limpio(w).ok && w.ev.peels.length === 0, 'Resbalón: la cáscara se usa y el mono vuelve a estado base');
  w.ev.peels.push({ x: 200, y: 230, k: 2 });
  const r2 = w.ev.disparar('resbalon', w.t); run(w, r2.end + 50);
  ok(w.ev.peels.length === 0 && limpio(w).ok, 'Resbalón: con cáscaras de banana, usa una de esas');
  w.ev.auto = true; const c = w.ev.onWord('MANCHA', w.t); w.ev.auto = false;
  ok(c && c.name === 'critico' && w.eng.monkeys[c.ids[0]].rate === 0, `Crítico: con «MANCHA» (6 letras) el #${c && c.ids[0] + 1} se para y aplaude`);
  ok(w.ev.onWord('CASA', w.t) === null, 'Crítico: con una palabra de 4 letras no aplaude nadie');
  run(w, c.end + 50);
  ok(limpio(w).ok, 'Crítico: después del aplauso, todo en base');
  const b = w.ev.disparar('bollo', w.t); run(w, b.end + 50);
  ok(b && limpio(w).ok && w.ev.props.length === 0, 'Bollo: el bollo vuela a la pantalla y el mono vuelve a base');
}

// 6) Un mono ocupado no entra en un evento nuevo
{
  const w = mundo(16); run(w, 1000);
  banana(w.eng, 5, w.t); molestar(w.eng, 6, w.t);
  ok(w.ev.disparar('dormido', w.t, { id: 5 }) === null && w.ev.disparar('paignton', w.t, { id: 6 }) === null, 'Ocupado: un mono comiendo o molestado no entra en un evento');
  w.ev.disparar('dormido', w.t, { id: 7 });
  ok(w.ev.disparar('grito', w.t, { id: 7 }) === null, 'Ocupado: un mono dormido no entra en otro evento');
  const g = w.ev.disparar('gritadera', w.t, { id: 30 });
  run(w, w.t + 3000, { step: 50 });
  ok(![5, 6, 7].some(id => g.set.has(id)) && w.ev.disparar('apagon', w.t) === null, 'Ocupado: los ocupados no se contagian; no hay apagón durante la gritadera');
}

// 7) Programador: 1 h simulada (y 10 h solo con el programador) con detector de palabras real
{
  const w = mundo(17, true), det = new WordDetector(w.eng, PALABRAS);
  const cues = []; w.ev.cue = (n, id) => cues.push(n);
  let palabras = 0;
  run(w, 3600000, { step: 50, onFrame: t => { for (const h of det.poll()) { palabras++; w.ev.onWord(h.palabra, t); } } });
  const H = w.ev.historial, comunes = H.filter(h => h.name in PROGRAMADOR.pesos), gr = H.filter(h => h.name === 'gritadera');
  const gaps = a => a.slice(1).map((h, i) => (h.t - a[i].t) / 1000);
  const gc = gaps(comunes), avgc = gc.reduce((a, b) => a + b, 0) / gc.length;
  const firstG = gr.length ? gr[0].t / 60000 : null, gg = gaps(gr).map(x => x / 60);
  const cuenta = {}; for (const h of H) cuenta[h.name] = (cuenta[h.name] || 0) + 1;
  ok(avgc >= 30 && avgc <= 90, `Programador (1 h): ${comunes.length} eventos comunes, uno cada ${f1(avgc)} s en promedio (mín ${f1(Math.min(...gc))}, máx ${f1(Math.max(...gc))})`);
  const allG = [firstG, ...gg];
  ok(gr.length >= 4 && gr.length <= 8 && allG.every(x => x >= 8 && x <= 12.5), `Programador (1 h): ${gr.length} gritaderas, a los ${allG.map(f1).join(' / ')} min`);
  console.log('      eventos en 1 h: ' + Object.entries(cuenta).map(([k, v]) => `${k} ${v}`).join(', ') + ` · palabras detectadas ${palabras} · cues ${cues.length}`);
  w.ev.auto = false; run(w, w.t + 70000, { step: 50 });
  ok(limpio(w).ok, 'Programador: tras 1 h de eventos mezclados (más 70 s de cierre) no queda ningún modificador colgado');
  // 10 h: solo el programador (sin detector), para afinar promedios
  const w10 = mundo(18, true); w10.ev.lastRare = Infinity; // sin bollos (no hay detector)
  run(w10, 36000000, { step: 200 });
  const H10 = w10.ev.historial, c10 = H10.filter(h => h.name in PROGRAMADOR.pesos), g10 = H10.filter(h => h.name === 'gritadera');
  const gc10 = gaps(c10), a10 = gc10.reduce((a, b) => a + b, 0) / gc10.length, gg10 = gaps(g10).map(x => x / 60), ag10 = gg10.reduce((a, b) => a + b, 0) / gg10.length;
  ok(a10 >= 30 && a10 <= 90 && ag10 >= 8 && ag10 <= 12, `Programador (10 h): evento común cada ${f1(a10)} s; gritadera cada ${f1(ag10)} min (${f1(Math.min(...gg10))}–${f1(Math.max(...gg10))})`);
  w10.ev.auto = false; run(w10, w10.t + 70000, { step: 200 });
  ok(limpio(w10).ok, 'Programador (10 h): ningún modificador colgado al final');
  const c10n = {}; for (const h of H10) c10n[h.name] = (c10n[h.name] || 0) + 1;
  resumen.programador = { h1: { comunes: comunes.length, promedioS: avgc, minS: Math.min(...gc), maxS: Math.max(...gc), gritaderas: gr.length, gritaderaMin: allG, cuenta, palabras },
    h10: { comunes: c10.length, promedioS: a10, gritaderas: g10.length, gritaderaPromMin: ag10, cuenta: c10n } };
}

// 8) Cada evento disparado a mano, uno tras otro, termina limpio
{
  const w = mundo(19); run(w, 1000);
  const fin = [];
  for (const name of LISTA) {
    const inst = w.ev.disparar(name, w.t, name === 'critico' ? { palabra: 'PRUEBA' } : name === 'resbalonJefe' ? { preparar: true } : {}); // F12: sin cáscaras, primero un mono come una banana
    if (!inst) { fin.push(name + ': no arrancó'); continue; }
    // el dormido no tiene fin fijo (lo despierta el jefe) y el bostezo se alarga con cada contagio: se corre hasta que termina
    while ((!inst.done || w.scene.boss || w.ev.activos.length) && w.t < inst.t0 + 120000) run(w, w.t + 500, { step: 50 }); // y que el jefe ya se haya ido
    // la guerra de aviones (también la que sale de la impresora) deja a los que jugaron más rápidos un rato: se espera a que pase
    run(w, w.t + 2000 + (w.eng.monkeys.some(m => m.mods.some(x => x.type === 'divertido')) ? CFG.avion.divertidoMs[1] : 0), { step: 50 });
    const l = limpio(w); fin.push(`${name}: ${l.ok ? 'limpio' : JSON.stringify(l)}`);
  }
  ok(fin.every(x => x.endsWith('limpio')), 'Cada evento termina sin modificadores colgados: ' + fin.join(' · '));
}

// 9) F18b (DISENO §10.1): los reclutadores pasean, con más comitiva y más reacción cuanto más alto el rango. Capataz
// (solo): se para atrás de un mono y lo vigila (el mono sigue tecleando) y los de alrededor se hacen los apurados (x1);
// mayordomo (con 2 capataces): su fila se endereza y no teclea mientras él mira; virrey (con 2 mayordomos y 2
// guardias): toda la sala se para a aplaudir, sin teclear, y después vuelven solos. La comitiva va en fila sin cruzarse;
// todos entran y salen por la puerta.
{
  const w = mundo(31, false, 3, { jefe: false }); run(w, 1000);
  const c = w.ev.disparar('capataz', w.t), id = c?.mono, wc = c?.w, q = wc?.pausas[0];
  const enPausa = q && walkerPos(wc, wc.t0 + q.at + 500), s = slots[id];
  ok(c && enPausa?.pausa && Math.hypot(enPausa.x - s.parada.x, enPausa.y - s.parada.y) < 1, `Capataz: va hasta el mono #${id + 1} y se para atrás de él a anotar`);
  const letras = run(w, wc.t0 + q.at + q.ms).filter(e => e.monkeyId === id && e.t > wc.t0 + q.at).length;
  ok(letras > 0 && !w.eng.monkeys[id].mods.length, `Capataz: el mono anotado sigue tecleando (${letras} letras mientras anota)`);
  run(w, c.end + 500, { step: 50 });
  const fin = walkerPos(wc, wc.end);
  ok(c.done && limpio(w).ok && Math.hypot(fin.x - wc.pts[0].x, fin.y - wc.pts[0].y) < 1, 'Capataz: vuelve a la puerta y no deja nada colgado');
  const apu = c.mods.map(x => x.id), apuM = [...new Set(apu)];
  ok(apuM.length >= 2 && apuM.includes(id) && apuM.every(i => Math.abs(slots[i].wx - s.wx) <= CFG.reclutas.capataz.apuro.x && Math.abs(slots[i].wz - s.wz) <= CFG.reclutas.capataz.apuro.z)
    && !c.comitiva.length, `Capataz (solo): ${apuM.length} monos de alrededor se hacen los apurados (x1: no cambia el número)`);
  // la comitiva: en fila detrás del que sigue (y adelante a la vuelta), siempre en el mismo orden y separados
  // (de a dos: los de la misma fila de la comitiva van lado a lado; malos: alguna fila no está detrás de la anterior)
  const enCuadro = p => p.y < 355, filas = inst => { const g = new Map([[0, [inst.w]]]); for (const x of inst.comitiva) g.set(x.g, [...(g.get(x.g) || []), x]); return [...g.values()]; };
  const enFila = (inst, t0, t1) => { let malos = 0, minSep = Infinity, n = 0; const G = filas(inst);
    for (let t = t0; t <= t1; t += 100) { const ps = G.map(f => f.map(x => walkerPos(x, t))); if (!ps.flat().every(enCuadro)) continue; n++;
      const ym = ps.map(f => f.reduce((a, p) => a + p.y, 0) / f.length);
      for (let i = 1; i < ym.length; i++) if (ym[i] <= ym[i - 1]) malos++;
      const todos = ps.flat(); for (let i = 0; i < todos.length; i++) for (let j = i + 1; j < todos.length; j++) minSep = Math.min(minSep, Math.hypot(todos[i].x - todos[j].x, todos[i].y - todos[j].y)); }
    return { malos, minSep, n }; };
  const v = w.ev.disparar('virrey', w.t), vistos = new Set(); let maxPie = 0, tecleanDePie = 0;
  const fv = enFila(v, v.w.t0, v.w.end), quienes = v.comitiva.map(x => x.recluta).join(',');
  ok(quienes === 'mayordomo,mayordomo,guardia,guardia' && fv.n > 100 && fv.malos === 0 && fv.minSep > 2,
    `Virrey: lo siguen 2 mayordomos y 2 guardias de a dos, sin cruzarse ni a la ida ni a la vuelta (${fv.n} cuadros; separados ${f1(fv.minSep)} px o más)`);
  const libres = w.eng.monkeys.filter(m => !w.ev.ocupado(m.id, w.t)).length;
  const de = run(w, v.end + 500, { step: 50, onFrame: t => {
    let n = 0; for (const m of w.eng.monkeys) if (m.mods.some(x => x.type === 'virrey' && x.from <= t && x.until > t)) { vistos.add(m.id); n++; }
    maxPie = Math.max(maxPie, n);
  } });
  for (const e of de) { const m = w.eng.monkeys[e.monkeyId]; if (m.mods.some(x => x.type === 'virrey' && x.from <= e.t && x.until > e.t)) tecleanDePie++; }
  ok(vistos.size >= libres * 0.95, `Virrey: toda la sala se para a aplaudir (${vistos.size} de ${libres} monos libres; a la vez, hasta ${maxPie})`);
  ok(tecleanDePie === 0 && v.done && limpio(w).ok, 'Virrey: mientras aplauden no teclean, y después vuelven todos a su lugar');
  const m = w.ev.disparar('mayordomo', w.t), fm = enFila(m, m.w.t0, m.w.end), tl = m.w.t0 + m.w.pausas[0].at;
  const erg = new Set(); let tecleanErguidos = 0;
  const dm = run(w, m.end + 500, { step: 50, onFrame: t => { for (const x of w.eng.monkeys) if (x.mods.some(y => y.type === 'erguido' && y.from <= t && y.until > t)) erg.add(x.id); } });
  for (const e of dm) if (w.eng.monkeys[e.monkeyId].mods.some(x => x.type === 'erguido' && x.from <= e.t && x.until > e.t)) tecleanErguidos++;
  const filaM = new Set([...erg].map(i => slots[i].fila));
  ok(m.comitiva.map(x => x.recluta).join(',') === 'capataz,capataz' && fm.malos === 0 && fm.minSep > 2 && fm.n > 50, `Mayordomo: lo siguen 2 capataces en fila, sin pisarse (${fm.n} cuadros; separados ${f1(fm.minSep)} px o más)`);
  ok(erg.size >= 4 && filaM.size === 1 && tecleanErguidos === 0 && m.done && limpio(w).ok && m.w.pausas.length === 1,
    `Mayordomo: su fila se endereza (${erg.size} monos de la fila ${[...filaM][0] + 1}) y no teclea mientras él mira; después, todo limpio`);
  ok(w.ev.disparar('apagon', w.t) && !w.ev.disparar('virrey', w.t + 100), 'Con un apagón no entra ningún reclutador');
}

// 10) F18b: el jefe recibe al virrey: sale cuando entra el virrey (más rápido: va adelante), lo espera una fila más atrás de donde se para, le hace la
// reverencia cuando llega y se va recién cuando la comitiva sale (no la cruza en el pasillo).
{
  const w = mundo(32, false, 1); run(w, 1000);
  const v = w.ev.disparar('virrey', w.t), q = v.jefe; let rev = null, cruza = 0, visto = 0;
  run(w, v.end + 12000, { step: 50, onFrame: t => {
    const b = w.scene.boss; if (!b) return; visto++;
    const pv = walkerPos(v.w, t);
    if (b.accion === 'reverencia' && rev == null) rev = { t, pausa: !!walkerPos(v.w, t + 400).pausa, delante: b.y < pv.y };
    if (!v.done && pv.y < 355 && b.y >= pv.y - 1) cruza++;
  } });
  ok(q.va && rev && rev.pausa && rev.delante && Math.abs(rev.t - q.llega) <= 100, `Jefe: recibe al virrey con una reverencia cuando llega (${rev ? f1((rev.t - v.w.t0) / 1000) : '–'} s después de que entra), una fila más atrás`);
  ok(cruza === 0 && visto > 0 && !w.scene.boss && limpio(w).ok, 'Jefe: no cruza la comitiva en el pasillo y se va cuando el virrey salió; todo limpio');
}

mkdirSync(new URL('../progreso/', import.meta.url), { recursive: true }); writeFileSync(new URL('../progreso/F7_tests_eventos.json', import.meta.url), JSON.stringify(resumen, null, 1));
console.log(fallos ? `\n${fallos} FALLA(S)` : '\nTodo OK');
process.exit(fallos ? 1 : 0);
