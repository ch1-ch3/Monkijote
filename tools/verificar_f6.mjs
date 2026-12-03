// Verificación de la F6 en Chrome (CDP), a 1280×720:  node tools/serve.mjs  y después  node tools/verificar_f6.mjs
// Recorre: activar sonido, silencio y volumen (y que se recuerden al recargar), que cada evento e interacción dispare
// su sonido (cue registrado + voz creada), créditos visibles, fps y pico del maestro durante una gritadera de sala
// entera con audio, controles sin tapar nada, consola limpia. Guarda capturas y progreso/F6_navegador.json.
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { abrirChrome } from './cdp.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const URL = process.env.URL || 'http://localhost:8138/';
const c = await abrirChrome({ port: 9346, w: 1280, h: 720 });
let fallos = 0; const out = {};
const ok = (cond, msg) => { console.log((cond ? 'OK   ' : 'FALLA') + ' ' + msg); if (!cond) fallos++; };
const shot = async (name, clip) => { writeFileSync(path.join(root, 'entregables', name), await c.captura(clip)); console.log('guardada', name); };
const load = async () => { await c.ir(URL, 2500); await c.eval(`(async () => { for (let i = 0; i < 50 && !window.RM; i++) await new Promise(r => setTimeout(r, 100)); })()`); };
const wait = ms => c.sleep(ms);
// clic real (Input.dispatchMouseEvent: cuenta como gesto del usuario para Web Audio)
async function clic(sel) {
  const r = await c.eval(`(() => { const e = document.querySelector('${sel}'); if (!e || e.hidden) return null; const b = e.getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; })()`);
  if (!r) return false;
  for (const type of ['mousePressed', 'mouseReleased']) await c.send('Input.dispatchMouseEvent', { type, x: r.x, y: r.y, button: 'left', clickCount: 1 });
  return true;
}

await load();
// 1) Antes del clic no hay audio; el botón está
const antes = await c.eval(`({ boton: !document.querySelector('.snd-act').hidden, texto: document.querySelector('.snd-act').textContent, audio: !!RM.audio })`);
ok(antes.boton && !antes.audio, `Sin clic no suena: se ve «${antes.texto}» y no hay AudioContext`);
await clic('.snd-act'); await wait(2500);
const act = await c.eval(`({ audio: !!RM.audio, estado: RM.audio && RM.audio.ctx.state, buffers: RM.audio && Object.keys(RM.audio.buf).length, mute: !document.querySelector('.snd-mute').hidden, vol: !document.querySelector('.snd-vol').hidden })`);
ok(act.audio && act.estado === 'running' && act.buffers === 32 && act.mute && act.vol, `«Activar sonido» (clic real): AudioContext ${act.estado}, ${act.buffers} sonidos cargados, aparecen silencio y volumen`);
await shot('F6_controles.png', { x: 0, y: 640, width: 1280, height: 80, scale: 1 });

// 2) Volumen y silencio, y que se recuerden
await c.eval(`(() => { const v = document.querySelector('.snd-vol'); v.value = 40; v.dispatchEvent(new Event('input')); })()`); await wait(300);
const v40 = await c.eval(`RM.audio.master.gain.value`);
await clic('.snd-mute'); await wait(300);
const m1 = await c.eval(`({ g: RM.audio.master.gain.value, txt: document.querySelector('.snd-mute').textContent, ls: localStorage.getItem('randomMonkeys.audio') })`);
ok(Math.abs(v40 - 0.4) < 0.02 && m1.g < 0.01 && m1.txt.includes('no'), `Volumen 40 → ganancia ${v40.toFixed(2)}; silencio → ganancia ${m1.g.toFixed(3)} («${m1.txt}»)`);
await c.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'm', text: 'm' }); await c.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'm' }); await wait(300);
const m2 = await c.eval(`({ g: RM.audio.master.gain.value, txt: document.querySelector('.snd-mute').textContent })`);
ok(Math.abs(m2.g - 0.4) < 0.02 && m2.txt.includes('sí'), `Tecla M vuelve a activar: ganancia ${m2.g.toFixed(2)} («${m2.txt}»)`);
await clic('.snd-mute'); await wait(200); // queda silenciado para probar que se recuerda
await load();
const rec = await c.eval(`({ ls: JSON.parse(localStorage.getItem('randomMonkeys.audio')), audio: !!RM.audio, act: !document.querySelector('.snd-act').hidden })`);
await clic('#scene'); await wait(2500); // el primer clic en la página reactiva el sonido
const rec2 = await c.eval(`({ audio: !!RM.audio, g: RM.audio && RM.audio.master.gain.value, txt: document.querySelector('.snd-mute').textContent, vol: document.querySelector('.snd-vol').value })`);
ok(rec.ls.activado && rec.ls.mute && Math.abs(rec.ls.vol - 0.4) < 0.01 && !rec.audio && rec.act, `Al recargar se recuerda (activado, silencio, volumen 40) y espera un gesto (el navegador lo exige)`);
ok(rec2.audio && rec2.g < 0.01 && rec2.txt.includes('no') && rec2.vol === '40', `Con el primer clic en la escena vuelve solo, silenciado y con el volumen 40`);
await clic('.snd-mute'); await c.eval(`(() => { const v = document.querySelector('.snd-vol'); v.value = 70; v.dispatchEvent(new Event('input')); })()`); await wait(300);

// 3) Cada evento e interacción dispara su sonido: cue registrado y voces creadas por js/audio.js
await c.eval(`(() => { RM.voz = []; const a = RM.audio, t0 = a.tocar.bind(a), ch = a.chirrido.bind(a);
  a.tocar = (n, o) => { RM.voz.push({ n, t: performance.now() }); return t0(n, o); }; a.chirrido = x => { RM.voz.push({ n: 'chirrido(sintético)', t: performance.now() }); return ch(x); }; })()`);
const pruebas = [['dormido', 3000], ['grito', 3000], ['paignton', 28000], ['resbalon', 16000], ['critico', 5000], ['bollo', 2500], ['apagon', 6500], ['gritadera:grupito', 25000]];
const porEvento = {};
for (const [ev, ms] of pruebas) {
  const [name, nivel] = ev.split(':');
  const n0 = await c.eval(`RM.voz.length`), k0 = await c.eval(`RM.cues.length`);
  const arr = await c.eval(`!!RM.eventos.disparar('${name}', performance.now(), ${nivel ? `{ nivel: '${nivel}' }` : name === 'critico' ? `{ palabra: 'PRUEBA' }` : '{}'})`);
  await wait(ms);
  if (name === 'dormido') { await c.eval(`(() => { const i = RM.eventos.activo('dormido'); if (i) RM.eventos.onMolestar(i.ids[0], performance.now()); })()`); await wait(800); }
  const r = await c.eval(`({ cues: RM.cues.slice(${k0}).map(x => x.nombre), voces: RM.voz.slice(${n0}).map(x => x.n) })`);
  const cuesU = [...new Set(r.cues)], vocesU = [...new Set(r.voces)];
  porEvento[ev] = { cues: cuesU, sonidos: vocesU, n: r.voces.length };
  ok(arr && r.voces.length > 0, `${ev}: cues ${cuesU.join(', ')} → ${r.voces.length} sonidos (${vocesU.join(', ')})`);
}
// interacciones
for (const [tool, extra] of [['banana', 2600], ['molestar', 1500]]) {
  const n0 = await c.eval(`RM.voz.length`);
  await c.eval(`(() => { RM.tools.select('${tool}'); const id = RM.scene.slots.filter(s => s.k === 3)[${tool === 'banana' ? 2 : 5}].id; RM.tools.apply(id, performance.now()); RM.tools.select(null); })()`);
  await wait(extra);
  const r = await c.eval(`RM.voz.slice(${n0}).map(x => x.n)`); porEvento[tool] = { sonidos: [...new Set(r)] };
  ok(r.length > 0, `${tool}: ${[...new Set(r)].join(', ')}`);
}
{
  const n0 = await c.eval(`RM.voz.length`);
  await clic('#tools button[data-tool="jefe"]'); await wait(4000);
  const r = await c.eval(`({ v: RM.voz.slice(${n0}).map(x => x.n), pasando: !!RM.audio.pasosSrc })`);
  await wait(7000); const fin = await c.eval(`!RM.audio.pasosSrc`);
  porEvento.jefe = { sonidos: [...new Set(r.v)] };
  ok(r.v.includes('carraspeo') && r.v.includes('pasos') && r.pasando && fin, `jefe: ${[...new Set(r.v)].join(', ')}; pasos en bucle mientras camina y se cortan al salir`);
}
out.porEvento = porEvento;
const cuesTodos = await c.eval(`[...new Set(RM.cues.map(x => x.nombre))]`);
out.cuesRegistrados = cuesTodos;
ok(await c.eval(`document.querySelector('#debug') && RM.debug.evInfoFn().includes('cues:')`), 'Debug muestra el estado del sonido y los últimos cue');

// 4) Créditos visibles
await clic('.tab[data-panel="creditos"]'); await wait(500);
const cred = await c.eval(`(() => { const p = document.querySelector('#panel-creditos'); return { visible: !p.hidden, n: p.querySelectorAll('.snd-cred').length, txt: p.textContent } })()`);
ok(cred.visible && cred.n === 11 && cred.txt.includes('Pant-hoot') && cred.txt.includes('Kenney') && cred.txt.includes('CC BY 4.0'), `Créditos: panel abierto con ${cred.n} filas de sonidos (autor, licencia y enlace)`);
await c.eval(`document.querySelector('#panel-creditos .panel-body').scrollTop = document.querySelector('#panel-creditos .snd-cred').offsetTop - 40`);
await shot('F6_creditos.png');
await clic('.tab[data-panel="creditos"]'); await wait(300);

// 5) Controles: no se pisan con el resto de la barra ni con la pista de abajo a la derecha
const lay = await c.eval(`(() => { const r = s => document.querySelector(s).getBoundingClientRect(); const t = r('#tools'), h = r('#hint'), st = r('#stage');
  return { toolsR: t.right, hintL: h.left, dentro: t.right <= st.right && t.bottom <= st.bottom }; })()`);
ok(lay.toolsR < lay.hintL && lay.dentro, `Barra de abajo: termina en x=${Math.round(lay.toolsR)}, la pista empieza en x=${Math.round(lay.hintL)} (no se pisan)`);

// 6) Gritadera de sala entera con audio: fps y pico del maestro (analizador sobre la salida)
await c.eval(`(() => { const a = RM.audio, an = a.ctx.createAnalyser(); an.fftSize = 2048; a.salida.connect(an); const buf = new Float32Array(an.fftSize);
  RM.pk = { max: 0, n: 0 }; const loop = () => { an.getFloatTimeDomainData(buf); for (const v of buf) if (Math.abs(v) > RM.pk.max) RM.pk.max = Math.abs(v); RM.pk.n++; if (RM.pk.on) requestAnimationFrame(loop); };
  RM.pk.on = true; requestAnimationFrame(loop); })()`);
const g = await c.eval(`(() => { for (const i of [...RM.eventos.activos]) RM.eventos._end(i, performance.now()); const g = RM.eventos.disparar('gritadera', performance.now(), { nivel: 'sala' }); RM.gInst = g; return { meta: g.meta, dur: g.tFin - g.t0, pico: g.tPico - g.t0 }; })()`);
await wait(Math.max(0, g.pico - 3000));
const fps = await c.eval(`(async () => { const m = await RM.debug.measure(8000); return { ...m, voces: RM.audio.vocesMax, gritones: RM.eventos.activo('gritadera')?.set.size, fase: RM.eventos.activo('gritadera')?.fase }; })()`);
await shot('F6_gritadera_sala.png');
await wait(Math.max(0, g.dur - g.pico - 5000) + 1500);
const pk = await c.eval(`(() => { RM.pk.on = false; return RM.pk; })()`);
ok(fps.avg >= 50, `Gritadera sala entera (${g.meta} monos) con audio: ${fps.avg.toFixed(1)} fps promedio, mín. ${fps.min.toFixed(1)}, 1 % peor ${fps.p1.toFixed(1)} (${fps.frames} cuadros, fase ${fps.fase}, máx. ${fps.voces} voces a la vez)`);
ok(pk.max <= 1.0 && pk.n > 100, `Pico de muestra a la salida del maestro durante la gritadera: ${pk.max.toFixed(3)} (${pk.n} lecturas del analizador) ≤ 1,0`);
const limpio = await c.eval(`(() => { const g = RM.gInst, pre = 'ev' + g.n + ':'; return g.done && !RM.eventos.activo('gritadera') && g.set.size === 0 && RM.engine.monkeys.every(m => !m.mods.some(x => x.tag && x.tag.startsWith(pre))) && [...g.alguna].every(id => !RM.eventos.taken.has(id) || RM.eventos.activos.some(i => i.ids.includes(id))); })()`);
ok(limpio, 'Al terminar la gritadera no queda ningún gritón ni descansando');
out.fps = fps; out.picoMaestro = pk.max; out.gritadera = g;

// 7) Consola limpia
ok(c.errores.length === 0, `Consola limpia (${c.errores.length} errores o avisos)${c.errores.length ? ': ' + c.errores.slice(0, 5).join(' | ') : ''}`);
out.errores = c.errores; out.fallos = fallos;
writeFileSync(path.join(root, 'progreso', 'F6_navegador.json'), JSON.stringify(out, null, 1));
await c.cerrar();
console.log(fallos ? `\n${fallos} FALLA(S)` : '\nTodo OK');
process.exit(fallos ? 1 : 0);
