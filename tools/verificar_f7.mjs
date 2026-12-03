// Verificación de la F7 en Chrome (CDP, sin ventana y sin sonido afuera), a 1280×720:
//   node tools/serve.mjs   y después   node tools/verificar_f7.mjs
// Recorre: sonidos del usuario cargados y elegidos en cada cue (grito, shhh, molestar, apagón, uh uh), el jefe que
// camina hasta el escritorio del dormido y lo despierta, el bostezo con los brazos arriba, créditos de Pixabay,
// fps con una gritadera de sala entera y consola limpia. Guarda las capturas y progreso/F7_navegador.json.
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { abrirChrome } from './cdp.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const URL = process.env.URL || 'http://localhost:8138/';
const c = await abrirChrome({ port: 9347, w: 1280, h: 720 });
let fallos = 0; const out = {};
const ok = (cond, msg) => { console.log((cond ? 'OK   ' : 'FALLA') + ' ' + msg); if (!cond) fallos++; };
const shot = async (name, clip) => { writeFileSync(path.join(root, 'entregables', name), await c.captura(clip)); console.log('guardada', name); };
const wait = ms => c.sleep(ms);
async function clic(sel) {
  const r = await c.eval(`(() => { const e = document.querySelector('${sel}'); if (!e || e.hidden) return null; const b = e.getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; })()`);
  if (!r) return false;
  for (const type of ['mousePressed', 'mouseReleased']) await c.send('Input.dispatchMouseEvent', { type, x: r.x, y: r.y, button: 'left', clickCount: 1 });
  return true;
}
// espera hasta que la expresión dé verdadero (o vence)
const hasta = (expr, ms = 30000) => c.eval(`(async () => { const t0 = performance.now(); while (performance.now() - t0 < ${ms}) { if (${expr}) return true; await new Promise(r => setTimeout(r, 50)); } return false; })()`);
// archivos tocados por el último cue de un nombre (js/audio.js los guarda en registro[].archivos)
const archivos = (nombre, id) => c.eval(`(() => { const r = RM.audio.registro.filter(x => x.nombre === '${nombre}'${id != null ? ` && x.id === ${JSON.stringify(id)}` : ''}); return r.length ? r[r.length - 1].archivos : null; })()`);

await c.ir(URL, 2500);
await c.eval(`(async () => { for (let i = 0; i < 50 && !window.RM; i++) await new Promise(r => setTimeout(r, 100)); })()`);
await clic('.snd-act'); await wait(3000);
const act = await c.eval(`({ estado: RM.audio?.ctx.state, n: RM.audio && Object.keys(RM.audio.buf).length, nuevos: RM.audio && ['grito1','grito10','uhuh1','uhuh3','shh1','shh4','bostezo5','tos1','tos4'].every(n => RM.audio.buf[n]), viejos: RM.audio && ['uhuh','shh','hm'].some(n => RM.audio.buf[n]) })`);
ok(act.estado === 'running' && act.n === 47 && act.nuevos && !act.viejos, `Sonido activado: ${act.n} sonidos cargados, con los del usuario (grito1–10, uhuh1–3, shh1–4, bostezo1–5, tos1–4) y sin los "uhuh"/"shh"/"hm" viejos`);
await c.eval(`RM.eventos.auto = false; RM.eventos.nextG = Infinity`); // sin eventos al azar durante la prueba
const fin = () => c.eval(`(() => { for (const i of [...RM.eventos.activos]) RM.eventos._end(i, performance.now()); })()`);

// 1) Gritos y shhh nuevos
const reg = {};
await c.eval(`RM.eventos.disparar('grito', performance.now(), { id: 50 })`); await wait(3000);
reg.grito = await archivos('grito', 50); reg.shh = await archivos('shh');
ok(/^grito\d+$/.test(reg.grito?.[0]) && /^shh[234]$/.test(reg.shh?.[0]), `Grito + shhh: cue "grito" → ${reg.grito}, cue "shh" (lo calla un mono) → ${reg.shh}`);
// con el jefe en escena, el shhh es el de hombre (shh1)
await c.eval(`RM.tools.callBoss()`); await wait(800);
await c.eval(`RM.eventos.disparar('grito', performance.now(), { id: 77 })`); await wait(2200);
reg.shhJefe = await archivos('shh', 'jefe');
ok(reg.shhJefe?.[0] === 'shh1', `Grito con el jefe en escena: el jefe lo calla con ${reg.shhJefe}`);
await hasta('!RM.scene.boss', 15000);
// molestar
await c.eval(`RM.tools.select('molestar'); RM.tools.apply(30); RM.tools.select(null)`); await wait(600);
reg.molestar = await archivos('interaccion:molestar', 30);
ok(reg.molestar?.includes('pinchazo') && reg.molestar.some(n => /^grito\d+$/.test(n)), `Molestar: ${reg.molestar}`);
// apagón: los gritos en la oscuridad
await fin(); await c.eval(`RM.audio.registro.length = 0; RM.eventos.disparar('apagon', performance.now())`); await wait(6500);
reg.apagon = await c.eval(`RM.audio.registro.filter(x => x.nombre === 'grito').map(x => x.archivos[0])`);
ok(reg.apagon.length >= 2 && reg.apagon.every(n => /^grito\d+$/.test(n)), `Apagón: ${reg.apagon.length} gritos en la oscuridad → ${reg.apagon.join(', ')}`);
// uh uh (los toca el descanso de la gritadera; acá directo)
await c.eval(`RM.audio.registro.length = 0; for (let i = 0; i < 6; i++) RM.audio.cue('uhuh', 12)`);
reg.uhuh = await c.eval(`RM.audio.registro.map(x => x.archivos[0])`);
ok(reg.uhuh.some(n => /^uhuh[123]$/.test(n)), `"Uh uh": 6 cues → ${reg.uhuh.join(', ')} (75 % los del usuario, el resto el "hoo" de la F6)`);
// la gritadera reparte las variantes: 40 gritos seguidos sin repetir el anterior y con las 10 variantes
await c.eval(`RM.audio.registro.length = 0; for (let i = 0; i < 40; i++) RM.audio.grito(5)`);
const bolsa = await c.eval(`(() => { const a = RM.audio, sal = []; const t0 = a.tocar.bind(a); a.tocar = (n, o) => { sal.push(n); return t0(n, o); }; for (let i = 0; i < 40; i++) a.grito(5); a.tocar = t0; return sal; })()`);
const seguidas = bolsa.filter((n, i) => i && n === bolsa[i - 1]).length, distintas = new Set(bolsa).size;
ok(seguidas === 0 && distintas === 10, `Gritadera: 40 gritos seguidos usan las ${distintas} variantes, ${seguidas} repeticiones seguidas`);
out.cues = reg; out.bolsa = bolsa;
await wait(1500);

// 2) El jefe despertador: camina hasta el escritorio correcto, "¡EY!" y carraspeo
await fin(); await hasta('!RM.scene.boss', 15000);
const J = await c.eval(`(async () => {
  const { puntoEscritorio } = await import('/js/herramientas.js');
  const s = RM.scene.slots.filter(x => x.row === 5)[2], p = puntoEscritorio(s);
  RM.audio.registro.length = 0;
  const t0 = performance.now(); RM.eventos.disparar('dormido', t0, { id: s.id });
  return { id: s.id, p, t0 };
})()`);
const llego = await hasta(`RM.tools.jefe.visita && RM.tools.jefe.visita.fase === 'pausa'`, 25000);
await wait(250);
const jf = await c.eval(`(() => { const b = RM.scene.boss, v = RM.tools.jefe.visitas.at(-1);
  return { boss: b && { x: b.x, y: b.y, k: b.k }, sale: v.sale - ${J.t0}, llega: v.llega - ${J.t0}, dormido: RM.eventos.dormido(${J.id}),
    ey: RM.eventos.bubbles.some(x => x.who === 'jefe' && x.text === '¡EY!'), dibujo: RM.scene.drawn[${J.id}],
    log: RM.eventos.log.some(l => l.text === 'El jefe despertó al Mono #${J.id + 1}'), boton: document.querySelector('[data-tool="jefe"]').textContent }; })()`);
await shot('F7_jefe.png');
const ey = await archivos('ey', J.id), desp = await archivos('despertar', J.id);
ok(llego && jf.boss && Math.abs(jf.boss.x - J.p.x) < 1 && Math.abs(jf.boss.y - J.p.y) < 1,
  `Jefe: sale a los ${(jf.sale / 1000).toFixed(1)} s de dormirse el #${J.id + 1} y llega a su escritorio a los ${(jf.llega / 1000).toFixed(1)} s (parado en ${Math.round(jf.boss?.x)}, ${Math.round(jf.boss?.y)}; esperado ${J.p.x}, ${J.p.y})`);
ok(!jf.dormido && jf.ey && jf.log && jf.dibujo === 'gritar', `Jefe: globo «¡EY!», el mono se sobresalta (dibujo "${jf.dibujo}") y la bitácora dice «El jefe despertó al Mono #${J.id + 1}»; botón: «${jf.boton}»`);
ok(ey?.includes('carraspeo') && desp?.includes('hoo'), `Jefe: cue "ey" → ${ey}; cue "despertar" → ${desp}`);
const sevaa = await hasta('!RM.scene.boss', 20000);
const cd = await c.eval(`RM.tools.jefe.cooldown(performance.now())`);
ok(sevaa && cd === 0, `Jefe: después se va; el botón no quedó en enfriamiento (${cd} ms)`);
out.jefe = { ...J, ...jf };

// 3) Bostezo: varios monos estirándose con los brazos arriba
await fin(); await wait(500);
const B = await c.eval(`(() => { RM.audio.registro.length = 0; const fila = RM.scene.slots.filter(x => x.row === 6), ids = [fila[1].id, fila[2].id, fila[5].id], now = performance.now();
  const r = ids.map((id, i) => !!RM.eventos.disparar('bostezo', now - i * 150, { id }));
  return { ids, r, base: RM.engine.totalBaseRate * RM.engine.speed }; })()`);
await wait(1900);
const bz = await c.eval(`(() => { const est = RM.scene.drawn.map((d, i) => d === 'estirarse' ? i : -1).filter(i => i >= 0);
  return { est, rate: RM.engine.totalRate, ley: RM.eventos.resumen(performance.now()), arriba: ${JSON.stringify(B.ids)}.filter(id => RM.scene.drawn[id] === 'estirarse') }; })()`);
await shot('F7_bostezo.png');
const bost = await c.eval(`RM.audio.registro.filter(x => x.nombre === 'bostezar').map(x => x.archivos[0])`);
ok(B.r.every(Boolean) && bz.est.length >= 3 && bz.arriba.length === 3, `Bostezo: ${bz.est.length} monos dibujados "estirarse" (#${bz.est.map(i => i + 1).join(', #')})`);
ok(bz.rate < B.base - 2 && bz.ley.some(l => l.includes('bosteza')), `Bostezo: ritmo ${bz.rate.toFixed(1)} frente a ${B.base.toFixed(1)} letras/s; La ley: «${bz.ley.filter(l => l.includes('bosteza')).join(' · ')}»`);
ok(bost.length >= 3 && bost.every(n => /^bostezo[1-5]$/.test(n)), `Bostezo: cue "bostezar" → ${bost.join(', ')} (los del usuario, en bolsa y con variación de tono)`);
await hasta('!RM.eventos.activo("bostezo")', 20000); await wait(600);
const sus = await c.eval(`RM.audio.registro.filter(x => x.nombre === 'suspiro').length`);
const basePost = await c.eval(`RM.engine.monkeys.filter(m => m.mods.some(x => x.type === 'bostezo')).length`);
ok(sus >= 3 && basePost === 0, `Bostezo: ${sus} suspiros al terminar y nadie queda bostezando`);
out.bostezo = { ...B, ...bz, cues: bost, suspiros: sus };
// F7b) Tos: globo, dibujo con sacudones, no teclea, toses del usuario en bolsa; el "ahem" del jefe ya se chequeó arriba (cue "ey")
await wait(300);
const T = await c.eval(`(() => { RM.audio.registro.length = 0; const fila = RM.scene.slots.filter(x => x.row === 4), now = performance.now();
  const r = [fila[2].id, fila[6].id, fila[9].id].map((id, i) => !!RM.eventos.disparar('tos', now - i * 50, { id }));
  return { r, ids: [fila[2].id, fila[6].id, fila[9].id] }; })()`);
await wait(400);
const tz = await c.eval(`(() => ({ dib: ${JSON.stringify(T.ids)}.map(id => RM.scene.drawn[id]), globos: RM.eventos.bubbles.filter(b => b.text === 'COF COF').length,
  ley: RM.eventos.resumen(performance.now()).filter(l => l.includes('tose')), nombres: RM.audio.registro.filter(x => x.nombre === 'tos').map(x => x.archivos[0]) }))()`);
await shot('F7b_tos.png');
ok(T.r.every(Boolean) && tz.globos === 3 && tz.dib.every(d => d === 'gritar' || d === 'parado') && tz.ley.length === 3, `Tos: 3 monos con «COF COF» (dibujo ${tz.dib.join('/')}); La ley: «${tz.ley.join(' · ')}»`);
ok(tz.nombres.length === 3 && new Set(tz.nombres).size === 3 && tz.nombres.every(n => /^tos[1-4]$/.test(n)), `Tos: cue "tos" → ${tz.nombres.join(', ')} (las del usuario, sin repetir)`);
await hasta('!RM.eventos.activo("tos")', 5000);
const tosPost = await c.eval(`RM.engine.monkeys.filter(m => m.mods.some(x => x.type === 'tos')).length`);
ok(tosPost === 0, 'Tos: termina sola y no deja modificadores');
const btnT = await c.eval(`[...document.querySelectorAll('button')].some(b => /^Tos$/.test(b.textContent.trim()))`);
ok(btnT, 'Probar eventos: hay un botón "Tos"');
out.tos = { ...T, ...tz };
// botón en "Probar eventos"
const btn = await c.eval(`[...document.querySelectorAll('button')].some(b => /Bostezo/.test(b.textContent))`);
ok(btn, 'Probar eventos: hay un botón "Bostezo"');

// 4) Créditos con los autores de Pixabay
await clic('.tab[data-panel="creditos"]'); await wait(500);
const cred = await c.eval(`(() => { const p = document.querySelector('#panel-creditos'); return { visible: !p.hidden, n: p.querySelectorAll('.snd-cred').length, txt: p.textContent, links: [...p.querySelectorAll('a')].map(a => a.href).filter(h => h.includes('pixabay')).length } })()`);
const autores = ['u_06g1qv0os0', 'u_5cr518l76d', 'u_cs6o615ob2', 'ribhavagrawal', 'freesound_community', 'u_xg7ssi08yr', 'feedthestraycats', 'hjortronkakadua'];
ok(cred.visible && autores.every(a => cred.txt.includes(a)) && cred.links >= 8 && !cred.txt.includes('Pant-hoot') && !cred.txt.includes('Antefasy'),
  `Créditos: ${cred.n} filas; los 8 autores de Pixabay con ${cred.links} enlaces a pixabay.com; ya no figuran las fuentes reemplazadas`);
await clic('.tab[data-panel="creditos"]'); await wait(300);

// 5) fps con una gritadera de sala entera (con audio)
await fin();
const g = await c.eval(`(() => { const g = RM.eventos.disparar('gritadera', performance.now(), { nivel: 'sala' }); return { meta: g.meta, dur: g.tFin - g.t0, pico: g.tPico - g.t0 }; })()`);
await wait(Math.max(0, g.pico - 3000));
const fps = await c.eval(`(async () => { const m = await RM.debug.measure(8000); return { ...m, voces: RM.audio.vocesMax, gritones: RM.eventos.activo('gritadera')?.set.size, fase: RM.eventos.activo('gritadera')?.fase }; })()`);
ok(fps.avg >= 50, `Gritadera sala entera (${g.meta} monos) con audio: ${fps.avg.toFixed(1)} fps promedio, mín. ${fps.min.toFixed(1)}, 1 % peor ${fps.p1.toFixed(1)} (fase ${fps.fase}, ${fps.gritones} gritando, máx. ${fps.voces} voces)`);
out.fps = fps;
await fin();

// 6) Consola
const errores = c.errores.filter(e => !e.includes('favicon.ico'));
ok(errores.length === 0, `Consola limpia (${errores.length} errores o avisos)`);
out.errores = c.errores;
writeFileSync(path.join(root, 'progreso', 'F7_navegador.json'), JSON.stringify(out, null, 1));
await c.cerrar();
console.log(fallos ? `\n${fallos} FALLA(S)` : '\nTodo OK');
process.exit(fallos ? 1 : 0);
