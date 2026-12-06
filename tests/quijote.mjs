// F11 (D37): prueba del evento «Quijote» sobre el motor real, con tiempo virtual:  node tests/quijote.mjs
import { Engine, KEYS, KEY_INDEX, N } from '../js/engine.js';
import { buildSlots } from '../js/scene.js';
import { Eventos, PROGRAMADOR, CFG, TIPOS, NOMBRES, TINTA_QUIJOTE, GLOBO_JEFE_QUIJOTE } from '../js/eventos.js';
import { Jefe, JEFE_VISITA, puntoEscritorio } from '../js/herramientas.js';
import { WordDetector, PrefixTracker } from '../js/words.js';
import { PALABRAS } from '../js/palabras.js';
import { TARGET } from '../js/law.js';
import { VARIANTS } from '../js/sprites.js';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';

let fallos = 0;
const ok = (c, msg) => { console.log((c ? 'OK   ' : 'FALLA') + ' ' + msg); if (!c) fallos++; };
const f1 = x => x.toFixed(1).replace('.', ','), f2 = x => x.toFixed(2).replace('.', ','), pct = x => f1(x * 100) + ' %';
function mulberry(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const rngMotor = seed => { const r = mulberry(seed); return { randFloat: r, randInt: n => Math.floor(r() * n) }; };
const slots0 = buildSlots();
const TEXTO = 'EN UN LUGAR DE LA MANCHA, DE CUYO NOMBRE NO QUIERO ACORDARME, NO HA MUCHO TIEMPO QUE VIVIA UN HIDALGO DE LOS DE LANZA EN ASTILLERO, ADARGA ANTIGUA, ROCIN FLACO Y GALGO CORREDOR.';
const L = TEXTO.length;
const R = {};

// Mundo con motor, eventos y jefe (el mismo armado que tests/eventos.mjs). Cada mundo tiene sus lugares (el pelaje cambia).
function mundo(seed = 1, { auto = false, speed = 1, jefe = true, cfg = CFG } = {}) {
  const slots = slots0.map(s => ({ ...s }));
  const eng = new Engine({ now: 0, speed, rng: rngMotor(seed * 7 + 1) });
  const scene = { slots, boss: null, center(id) { const s = slots[id]; return { x: s.x + 8 * s.k, y: s.y + 10 * s.k, k: s.k }; } };
  const ev = new Eventos(eng, { slots, rng: mulberry(seed), now: 0, auto, cfg, getBoss: () => scene.boss });
  const w = { eng, ev, t: 0, scene, slots, jefe: null, cues: [] };
  ev.cue = (n, id) => w.cues.push({ t: w.t, n, id });
  if (jefe) w.jefe = new Jefe(eng, scene, { onBossNear: x => ev.onBossNear(x, w.t), eventos: ev });
  return w;
}
// Mismo orden que el bucle de main.js: eventos, motor, jefe (el jefe llega con las letras del cuadro ya emitidas).
function run(w, t1, { step = 16, onFrame } = {}) {
  const out = [];
  for (let t = w.t + step; t <= t1; t += step) { w.t = t; w.ev.update(t); for (const e of w.eng.update(t)) out.push(e); if (w.jefe) w.jefe.update(t); if (onFrame) onFrame(t); }
  return out;
}
const limpio = w => w.eng.monkeys.every(m => !m.mods.length && m.uniform && !m.forced && Math.abs(m.rate - m.baseRate * w.eng.speed) < 1e-9) && !w.ev.taken.size && !w.ev.activos.length;

// Corre un Quijote de punta a punta (hasta que se sienta el nuevo) y mide todo lo que pide el criterio.
function quijote(w, opts = {}) {
  const inst = w.ev.disparar('quijote', w.t, opts); if (!inst) return null;
  const id = inst.escritor, r = { inst, id, letras: [], mirando: new Map(), fases: {}, jefePos: null, globo: false, salida: null, varSale: null, varEntra: null, globosTxt: [] };
  while (!inst.done && w.t < inst.t0 + 180000) {
    for (const e of run(w, w.t + 100, { onFrame: t => {
      if (!r.fases[inst.fase]) r.fases[inst.fase] = t;
      for (const [v] of inst.mirones) { const m = w.eng.monkeys[v].mods.find(x => x.type === 'mirar'); if (m && m.from <= t) { const a = r.mirando.get(v) || { from: m.from, hasta: t }; a.hasta = t; r.mirando.set(v, a); } }
      if (inst.fase === 'pillado' && !r.jefePos && w.jefe.pos) r.jefePos = { ...w.jefe.pos };
      if (!r.globo) r.globo = w.ev.bubbles.some(b => b.who === 'jefe' && b.text === GLOBO_JEFE_QUIJOTE);
      for (const b of w.ev.bubbles) if (b.inst === inst && !r.globosTxt.includes(b.text)) r.globosTxt.push(b.text);
      for (const wk of w.ev.walkers) if (wk.inst === inst) { if (wk.quijote === 'sale') { r.varSale = wk.variant; r.salida = wk.pts[wk.pts.length - 1]; } else r.varEntra = wk.variant; }
    } })) r.letras.push(e);
  }
  return r;
}

// ---- 0) Texto (S15) ----
{
  ok(CFG.quijote.texto === TEXTO, `Texto: la primera oración del Quijote, exacta (${L} letras), más allá de «${TARGET}»`);
  ok([...TEXTO].every(c => KEY_INDEX.has(c)), 'Texto: mayúsculas, sin tildes y solo con las 33 teclas del motor');
  ok(TEXTO.startsWith(TARGET) && L > TARGET.length * 2, `Texto: empieza con el objetivo de La ley y sigue (${L} frente a ${TARGET.length} letras)`);
}

// ---- 1) Motor (D11: solo se amplía) y exclusión mínima (S13) ----
{
  const e = new Engine({ now: 0, rng: rngMotor(5) });
  let tiro = false; try { e.forzar(3, 'HOLA á'); } catch { tiro = true; }
  ok(tiro && !e.monkeys[3].forced, 'Motor: forzar() rechaza letras que no son de las 33 teclas');
  e.addModifier(3, { type: 'quijote', rateMul: 0, from: 0 });
  const ts = e.forzar(3, TARGET, { from: 0, rate: 3 });
  const tr = new PrefixTracker(e, TARGET, { from: 0 }), det = new WordDetector(e, PALABRAS, { from: 0 });
  const obs0 = Array.from(e.observed), evs = [];
  let t = 0; while (t < ts[ts.length - 1] + 500) { t += 16; for (const x of e.update(t)) evs.push(x); tr.poll(); det.poll(); }
  const forz = evs.filter(x => x.forced), azar = evs.filter(x => !x.forced);
  const obsD = Array.from(e.observed).reduce((a, x, k) => a + x - obs0[k], 0);
  ok(forz.map(x => KEYS[x.key]).join('') === TARGET && forz.every(x => x.monkeyId === 3) && azar.every(x => x.monkeyId !== 3),
    `Motor: el mono #4 teclea «${TARGET}» exacto (letras forzadas) y ninguna al azar (×0)`);
  ok(obsD === azar.length && e.forcedCount === forz.length && e.stats().letters === e.count - forz.length,
    `Exclusión: observed suma ${obsD} = solo las al azar (${forz.length} forzadas afuera); stats().letters = ${e.stats().letters} de ${e.count} en el flujo`);
  ok(tr.best < TARGET.length && tr.autores.every(m => m !== 3), `Exclusión: el "Mejor" no lo ve (queda en ${tr.best}/${TARGET.length}, sin el mono #4 como autor)`);
  // soltar(): las letras con instante ≤ t salen aunque el motor se actualice después; el resto no
  const e2 = new Engine({ now: 0, rng: rngMotor(6) }); e2.addModifier(0, { type: 'quijote', rateMul: 0, from: 0 });
  const t2 = e2.forzar(0, 'ABCDEFGHIJ', { from: 0 }); e2.update(t2[2] + 1);
  const n = e2.soltar(0, t2[4]); const resto = []; for (let tt = t2[2]; tt < 10000; tt += 16) for (const x of e2.update(tt)) if (x.forced) resto.push(KEYS[x.key]);
  ok(n === 5 && resto.join('') === 'DE' && !e2.monkeys[0].forced, `Motor: soltar() corta justo en el instante pedido (quedan ${n} letras: ABC + ${resto.join('')})`);
  // sin forzadas, el motor emite exactamente lo mismo que antes (mismo azar, misma secuencia)
  const a = new Engine({ now: 0, rng: rngMotor(9) }), b = new Engine({ now: 0, rng: rngMotor(9) });
  let igual = true; for (let tt = 16; tt < 20000 && igual; tt += 16) { const x = a.update(tt), y = b.update(tt); igual = x.length === y.length && x.every((q, i) => q.key === y[i].key && q.monkeyId === y[i].monkeyId && q.t === y[i].t && !q.forced); }
  ok(igual && a.forcedCount === 0, 'Motor: sin letras forzadas, el flujo es idéntico (D11)');
}

// ---- 2) Un Quijote de punta a punta, mirado de cerca ----
{
  const w = mundo(3); run(w, 2000);
  const nuevos = [];
  const r = quijote(w, { via: 'jefe' });
  const i = r.inst, s = w.slots[r.id];
  const txt = r.letras.filter(e => e.forced).map(e => KEYS[e.key]).join('');
  ok(txt === TEXTO.slice(0, txt.length) && txt.length === i.kc, `Escena: el mono #${r.id + 1} escribe «${txt.slice(0, 40)}…» (${txt.length} letras, exacto)`);
  ok(r.mirando.size >= 2 && r.mirando.size <= 4, `Escena: ${r.mirando.size} vecinos se dan vuelta a mirar (#${[...r.mirando.keys()].map(x => x + 1).join(', #')})`);
  ok(r.globo && w.cues.some(c => c.n === 'ahem' && c.id === r.id), 'Escena: globo de sonidos de mono del jefe («¡UH UH! ¡AH AH!») y cue "ahem" (el carraspeo)');
  ok(r.salida && Math.hypot(r.salida.x - JEFE_VISITA.entrada.x, r.salida.y - JEFE_VISITA.entrada.y) < 1 && r.varSale === i.variante0,
    'Escena: el mono sale caminando detrás del jefe hasta la puerta, con su pelaje');
  ok(r.varEntra != null && r.varEntra !== i.variante0 && s.variant === r.varEntra, `Escena: entra uno con otro pelaje (${i.variante0} → ${r.varEntra}) y el lugar #${r.id + 1} queda con el nuevo`);
  const lin = ['escribe sin errores el comienzo del Quijote', 'El jefe cortó', 'El jefe echa', 'Entró un mono nuevo'];
  ok(lin.every(x => w.ev.log.some(l => l.text.includes(x))), `Bitácora: ${w.ev.log.filter(l => /Quijote|jefe|nuevo/.test(l.text)).map(l => '«' + l.text + '»').join(' · ')}`);
  ok(NOMBRES.quijote === 'Quijote' && TIPOS.quijote && TIPOS.mirar, `Nombres: «${NOMBRES.quijote}»; tipos para La ley «${TIPOS.quijote}», «${TIPOS.mirar}»`);
  const prueba = readFileSync(new URL('../js/prueba.js', import.meta.url), 'utf8');
  ok(/\['quijote', 'Quijote'/.test(prueba), 'Botón «Quijote» en Probar eventos (js/prueba.js)');
  ok(w.ev.tintas().get('forzadas') === TINTA_QUIJOTE, `Pantalla: tintas() trae el color de las letras forzadas (${TINTA_QUIJOTE})`);
  // después: limpio y el nuevo teclea con el ritmo base
  run(w, w.t + 1000);
  ok(limpio(w), 'Final: todo en la base (sin modificadores, sin cola forzada, nadie tomado, sin eventos)');
  const m = w.eng.monkeys[r.id], t0 = w.t, desp = run(w, w.t + 300000).filter(e => e.monkeyId === r.id);
  const esperado = m.baseRate * w.eng.speed * 300, z = (desp.length - esperado) / Math.sqrt(esperado);
  ok(desp.every(e => !e.forced) && Math.abs(z) < 4, `Mono nuevo: teclea al azar a su ritmo base (${desp.length} letras en 5 min; esperado ${f1(esperado)}, z = ${f2(z)})`);
  R.una = { id: r.id, kc: i.kc, mirones: r.mirando.size, variantes: [i.variante0, r.varEntra], fases: Object.fromEntries(Object.entries(r.fases).map(([k, v]) => [k, (v - i.t0) / 1000])) };
}

// ---- 3) 40 corridas con semilla ----
{
  const res = [];
  for (let k = 0; k < 40; k++) {
    const w = mundo(100 + k, { speed: [0.5, 1, 2, 3][k % 4] }); run(w, 1000 + (k % 9) * 137);
    // detector y "Mejor" sobre el flujo real (como main.js), y un aplauso por palabra rara (auto apagado: se cuentan)
    const det = new WordDetector(w.eng, PALABRAS), tr = new PrefixTracker(w.eng, TARGET), c0 = w.eng.count, obs0 = Array.from(w.eng.observed);
    const hits = [];
    const r = quijote(w, { via: 'jefe' }); const i = r.inst;
    for (const h of det.poll()) hits.push(h); tr.poll();
    run(w, w.t + 1000); for (const h of det.poll()) hits.push(h); tr.poll();
    const forz = r.letras.filter(e => e.forced), txt = forz.map(e => KEYS[e.key]).join('');
    const ivs = forz.map((e, j) => j ? e.t - forz[j - 1].t : null).slice(1), ritmo = (forz.length - 1) / (forz[forz.length - 1].t - forz[0].t) * 1000;
    // vecinos: ninguna letra mientras miran
    const durante = r.letras.filter(e => { const a = r.mirando.get(e.monkeyId); return a && e.t >= a.from && e.t < (i.fase === 'escribe' ? Infinity : r.fases.sale); }).length;
    // el flujo sin las forzadas, a mano: lo que tiene que ver la estadística
    const idx = []; for (let j = c0; j < w.eng.count; j++) if (!w.eng.forcedAt(j)) idx.push(j);
    const limpioEng = { count: idx.length, cap: 1 << 20, keyBuf: new Uint8Array(idx.length), idBuf: new Uint16Array(idx.length), tBuf: new Float64Array(idx.length),
      keyAt(j) { return this.keyBuf[j]; }, monkeyAt(j) { return this.idBuf[j]; }, get(j) { return { t: this.tBuf[j] }; } };
    idx.forEach((j, n) => { limpioEng.keyBuf[n] = w.eng.keyAt(j); limpioEng.idBuf[n] = w.eng.monkeyAt(j); limpioEng.tBuf[n] = w.eng.get(j).t; });
    const det2 = new WordDetector(limpioEng, PALABRAS, { from: 0 }), hits2 = det2.poll(); det2._flush(hits2);
    det._flush(hits);
    const firma = h => h.palabra + ':' + h.autores.join(',');
    const tr2 = new PrefixTracker(limpioEng, TARGET, { from: 0 }); tr2.poll();
    const obsD = Array.from(w.eng.observed).map((x, k2) => x - obs0[k2]), obsLimpio = new Array(N).fill(0); for (let n = 0; n < idx.length; n++) obsLimpio[limpioEng.keyBuf[n]]++;
    const sl = w.slots[r.id], pe = puntoEscritorio(sl);
    res.push({
      k, id: r.id, kc: i.kc, letras: txt.length, exacto: txt === TEXTO.slice(0, txt.length), frac: txt.length / L, ritmo, ivMin: Math.min(...ivs), ivMax: Math.max(...ivs),
      mirones: r.mirando.size, durante, llegaCorte: i.tLlega - i.tCorte, cortado: i.cortado,
      enEscritorio: r.jefePos && Math.hypot(r.jefePos.x - pe.x, r.jefePos.y - pe.y) < 1,
      obsOk: obsD.every((x, k2) => x === obsLimpio[k2]), palabras: hits.length, palabrasIguales: hits.map(firma).join('|') === hits2.map(firma).join('|'),
      autorForzado: hits.some(h => h.autores.length !== h.palabra.length), mejor: tr.best, mejorIgual: tr.best === tr2.best,
      nuevo: w.slots[r.id].variant !== i.variante0, limpio: (run(w, w.t + 500), limpio(w)), speed: w.eng.speed,
    });
  }
  const mn = (f) => Math.min(...res.map(f)), mx = (f) => Math.max(...res.map(f));
  ok(res.every(r => r.exacto), 'Letras (40 corridas): siempre coinciden exactamente con el prefijo del texto');
  ok(res.every(r => r.frac >= 0.4 && r.frac <= 0.6 && r.letras < L), `Corte (40): entre ${pct(mn(r => r.frac))} y ${pct(mx(r => r.frac))} del texto (${mn(r => r.letras)}–${mx(r => r.letras)} de ${L}); nunca lo termina`);
  ok(res.every(r => r.cortado === r.kc && r.llegaCorte >= 0 && r.llegaCorte < 40), `Jefe (40): llega en la letra del corte (${f1(mn(r => r.llegaCorte))}–${f1(mx(r => r.llegaCorte))} ms después de la última letra)`);
  ok(res.every(r => r.enEscritorio), 'Jefe (40): llega parado delante del escritorio correcto (±1 px)');
  ok(res.every(r => Math.abs(r.ritmo - 3) <= 0.6), `Ritmo (40): ${f2(mn(r => r.ritmo))}–${f2(mx(r => r.ritmo))} teclas/s (pedido ~3 ± 20 %), a cualquier velocidad (½x–3x); intervalos ${Math.round(mn(r => r.ivMin))}–${Math.round(mx(r => r.ivMax))} ms`);
  ok(res.every(r => r.mirones >= 2 && r.mirones <= 4 && r.durante === 0), `Vecinos (40): ${mn(r => r.mirones)}–${mx(r => r.mirones)} miran y no teclean mientras miran (0 letras)`);
  ok(res.every(r => r.obsOk), 'Estadística (40): observed suma exactamente las letras al azar (las del Quijote no)');
  ok(res.every(r => r.palabrasIguales && !r.autorForzado), `Palabras (40): el detector encuentra lo mismo que en el flujo sin el Quijote (${res.reduce((a, r) => a + r.palabras, 0)} palabras de los otros monos; ninguna del Quijote)`);
  ok(res.every(r => r.mejorIgual && r.mejor < TARGET.length), `"Mejor" (40): igual que sin el Quijote (máx. ${mx(r => r.mejor)}/${TARGET.length}); el mono no lo completa aunque lo escribió entero`);
  ok(res.every(r => r.nuevo && r.limpio), 'Final (40): otro pelaje en el mismo lugar y todo en la base');
  R.corridas = res;
}

// ---- 4) No sale con el jefe ocupado ni en un apagón; aplausos ----
{
  const w = mundo(51); run(w, 1000);
  w.jefe.call(w.t); run(w, w.t + 500);
  ok(w.ev.disparar('quijote', w.t) === null, 'Jefe ocupado (recorriendo): el Quijote no sale');
  run(w, w.t + 15000);
  w.ev.disparar('apagon', w.t); run(w, w.t + 200);
  ok(w.ev.disparar('quijote', w.t) === null, 'Apagón: el Quijote no sale');
  run(w, w.t + 8000);
  const i = w.ev.disparar('quijote', w.t);
  ok(i && w.ev.disparar('apagon', w.t) === null, 'Con el Quijote en curso no empieza un apagón (no teclea a oscuras)');
  // aplausos: con auto encendido, el mono crítico solo aplaude palabras de los monos al azar
  // (acá aplaude desde 4 letras, para que en ~35 s haya aplausos de los otros monos)
  const v = mundo(77, { auto: true, speed: 3, cfg: { ...CFG, critico: { ...CFG.critico, minLen: 4 } } }); v.ev.lastRare = Infinity; v.ev.nextT = v.ev.nextG = v.ev.nextTos = v.ev.nextQ = Infinity; run(v, 1000);
  const det = new WordDetector(v.eng, PALABRAS); let aplausos = 0, aplQ = 0;
  const q = v.ev.disparar('quijote', v.t, { corte: 106 });
  while (!q.done) { run(v, v.t + 100); for (const h of det.poll()) { const a = v.ev.onWord(h.palabra, v.t); if (a) { aplausos++; if (h.autores.every(m => m === q.escritor)) aplQ++; } } }
  ok(aplQ === 0 && aplausos > 0, `Aplausos: ninguno por palabras del Quijote (LUGAR, MANCHA, NOMBRE, QUIERO, ACORDARME, MUCHO, TIEMPO…); ${aplausos} por palabras al azar`);
}

// ---- 5) Sin jefe no sale (nunca se va solo: siempre lo echa el jefe) ----
{
  const w = mundo(61, { jefe: false }); run(w, 1000);
  ok(w.ev.disparar('quijote', w.t) === null, 'Sin jefe: el Quijote no sale (nunca se va solo; siempre lo echa el jefe)');
}

// ---- 5b) Lo frena un compañero y le avisa al jefe (40 corridas) ----
{
  const res = [];
  for (let k = 0; k < 40; k++) {
    const w = mundo(300 + k, { speed: [0.5, 1, 2, 3][k % 4] }); run(w, 1000 + (k % 7) * 151);
    let aviso = null, jefeSale = null, frenado = null, globos = new Set(), avisadorLibre = null;
    const r = quijote(w, { via: 'companero' }); const i = r.inst;
    // repaso con los datos que quedaron
    const forz = r.letras.filter(e => e.forced), txt = forz.map(e => KEYS[e.key]).join('');
    const q = w.jefe.quijotes[w.jefe.quijotes.length - 1];
    const v = i.avisador, letrasAvisador = r.letras.filter(e => e.monkeyId === v && e.t >= i.tCorte && e.t < i.avisadoEn).length;
    res.push({ k, via: i.via, exacto: txt === TEXTO.slice(0, i.kc), cortado: i.cortado, kc: i.kc, avisador: v, esVecino: w.ev.vec[i.escritor].includes(v),
      avisado: i.avisadoEn, jefeSale: q?.sale, jefeLlega: q?.llega, letrasAvisador,
      uhuh: w.cues.filter(c => c.n === 'uhuh' && c.id === v).length, globosTxt: r.globosTxt,
      log: ['delató al', 'le avisó al jefe', 'El jefe llegó', 'El jefe echa', 'Entró un mono nuevo'].every(x => w.ev.log.some(l => l.text.includes(x))),
      limpio: (run(w, w.t + 500), limpio(w)), nuevo: w.slots[i.escritor].variant !== i.variante0 });
  }
  const mn = f => Math.min(...res.map(f)), mx = f => Math.max(...res.map(f));
  ok(res.every(r => r.via === 'companero' && r.exacto && r.cortado === r.kc), 'Compañero (40): lo frena justo en la letra del corte; letras exactas');
  ok(res.every(r => r.avisador != null && r.esVecino && r.letrasAvisador === 0), 'Compañero (40): el que frena es un vecino que miraba, y no teclea mientras va a avisar');
  ok(res.every(r => r.jefeSale != null && r.jefeSale >= r.avisado && r.jefeSale - r.avisado < 40 && r.jefeLlega > r.jefeSale),
    `Compañero (40): el jefe sale recién cuando le avisan (${f1(mn(r => r.jefeSale - r.avisado))}–${f1(mx(r => r.jefeSale - r.avisado))} ms) y llega al escritorio`);
  ok(res.every(r => r.uhuh >= 3), `Compañero (40): delata con sonidos de mono (${mn(r => r.uhuh)}–${mx(r => r.uhuh)} «uh uh» por vez)`);
  ok(res.every(r => r.globosTxt.every(t => /^[¡¿]?[UHAOI !¿?¡]+[!?]?$/.test(t))), `Globos (40): solo sonidos de mono (${[...new Set(res.flatMap(r => r.globosTxt))].join(' · ')})`);
  ok(res.every(r => r.log), 'Compañero (40): Bitácora «delató al… / le avisó al jefe / El jefe llegó / El jefe echa / Entró un mono nuevo»');
  ok(res.every(r => r.limpio && r.nuevo), 'Compañero (40): siempre se lo lleva el jefe; entra el nuevo y todo vuelve a la base');
  // al azar, la mitad de las veces cada camino
  let comp = 0; for (let k = 0; k < 200; k++) { const w = mundo(900 + k); run(w, 1000); const i = w.ev.disparar('quijote', w.t); if (i.via === 'companero') comp++; }
  ok(comp > 70 && comp < 130, `Quién lo corta (200): compañero ${comp}, jefe ${200 - comp} (pedido ~50 %)`);
}

// ---- 6) Frecuencia (S16): 10 h a 1× con los eventos al azar y el jefe ----
{
  const w = mundo(42, { auto: true }); w.ev.lastRare = Infinity;
  const H = 10, quijotes = [];
  run(w, H * 3600000, { step: 200, onFrame: t => { const i = w.ev.activo('quijote'); if (i && !quijotes.includes(i)) quijotes.push(i); } });
  const n = quijotes.length, entre = quijotes.slice(1).map((q, j) => (q.t0 - quijotes[j].t0) / 60000), media = H * 60 / n;
  const malos = quijotes.filter(q => q.done && !(q.cortado / L >= 0.4 && q.cortado / L <= 0.6)).length;
  ok(media >= 20 && media <= 40 && Math.min(...entre) >= 20 && Math.max(...entre) <= 41, `Frecuencia (10 h): ${n} Quijotes, 1 cada ${f1(media)} min en promedio (entre uno y otro ${f1(Math.min(...entre))}–${f1(Math.max(...entre))} min)`);
  ok(malos === 0 && quijotes.slice(0, -1).every(q => q.done), 'Frecuencia (10 h): todos terminan, siempre cortados entre el 40 y el 60 %');
  R.frecuencia = { horas: H, n, mediaMin: media, entreMin: [Math.min(...entre), Math.max(...entre)] };
}

mkdirSync(new URL('../progreso/', import.meta.url), { recursive: true }); writeFileSync(new URL('../progreso/F11_tests_quijote.json', import.meta.url), JSON.stringify(R, null, 1));
console.log(fallos ? `\n${fallos} FALLA(S)` : '\nTodo OK');
process.exit(fallos ? 1 : 0);
