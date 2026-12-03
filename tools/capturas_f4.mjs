// Capturas de la F4 con Chrome sin ventana (CDP), a 1280×720:  node tools/serve.mjs  y después  node tools/capturas_f4.mjs
// Dispara cada evento desde la consola de la página (RM.eventos) y guarda entregables/F4_*.png.
import { spawn } from 'node:child_process';
import { writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CHROME = process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const PORT = 9333, URL = process.env.URL || 'http://localhost:8138/';
const sleep = ms => new Promise(r => setTimeout(r, ms));

const prof = mkdtempSync(path.join(tmpdir(), 'rm-chrome-'));
const chrome = spawn(CHROME, ['--headless=new', `--remote-debugging-port=${PORT}`, `--user-data-dir=${prof}`, '--window-size=1280,720',
  '--hide-scrollbars', '--mute-audio', '--no-first-run', 'about:blank'], { stdio: 'ignore' });
let target;
for (let i = 0; i < 50 && !target; i++) { await sleep(200); try { target = await (await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`, { method: 'PUT' })).json(); } catch {} }
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise(r => ws.addEventListener('open', r, { once: true }));
let seq = 0; const pend = new Map(); const errores = [];
ws.addEventListener('message', ev => {
  const m = JSON.parse(ev.data);
  if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id); }
  if (m.method === 'Runtime.exceptionThrown') errores.push(m.params.exceptionDetails.text + ' ' + (m.params.exceptionDetails.exception?.description || ''));
  if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') errores.push(m.params.args.map(a => a.value ?? a.description).join(' '));
});
const send = (method, params = {}) => new Promise(r => { const id = ++seq; pend.set(id, r); ws.send(JSON.stringify({ id, method, params })); });
const evaluate = async expr => { const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true }); if (r.result.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails)); return r.result.result.value; };
const shot = async name => { const r = await send('Page.captureScreenshot', { format: 'png' }); writeFileSync(path.join(root, 'entregables', name), Buffer.from(r.result.data, 'base64')); console.log('guardada', name); };

await send('Runtime.enable'); await send('Page.enable');
await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });
await send('Page.navigate', { url: URL });
await sleep(3000);
const info = {};
const W = 'await new Promise(r => setTimeout(r, ms));';
const wait = ms => `await new Promise(r => setTimeout(r, ${ms}));`;

// 1) dormido: un mono de la fila de adelante; esperar a que haya varias Z azules en la pantalla
info.dormido = await evaluate(`(async () => { RM.eventos.auto = false; const now = performance.now();
  const id = RM.scene.slots.filter(s => s.row === 5)[1].id; RM.eventos.disparar('dormido', now, { id }); ${wait(9000)}
  return { mono: id + 1, ley: document.querySelector('#law .law-mini').innerText }; })()`);
await shot('F4_dormido.png');
await evaluate(`(async () => { const i = RM.eventos.activo('dormido'); if (i) RM.eventos.onMolestar(i.ids[0], performance.now()); ${wait(1500)} })()`);

// 2) apagón: esperar a que alguien grite en la oscuridad
info.apagon = await evaluate(`(async () => { const inst = RM.eventos.disparar('apagon', performance.now());
  for (let i = 0; i < 40 && !RM.eventos.bubbles.some(b => b.from <= performance.now()); i++) ${wait(80)}
  ${wait(150)} RM.law.update(); return { ley: document.querySelector('#law .law-mini').innerText, ritmo: RM.engine.totalRate, duracion: inst.oscuroHasta - inst.t0 }; })()`);
await shot('F4_apagon.png');
await evaluate(`(async () => { ${wait(6000)} })()`);

// 3) Paignton: el momento del ¡PLAF! (piedra sobre el teclado), con las S naranjas en la pantalla
info.paignton = await evaluate(`(async () => { const id = RM.scene.slots.filter(s => s.row === 6)[5].id;
  const inst = RM.eventos.disparar('paignton', performance.now(), { id });
  while (performance.now() < inst.golpe + 620) ${wait(30)}
  RM.law.update(); return { mono: id + 1, ley: document.querySelector('#law .law-mini').innerText, bitacora: RM.eventos.log.slice(-3).map(l => l.text) }; })()`);
await shot('F4_paignton.png');
await evaluate(`(async () => { const i = RM.eventos.activo('paignton'); ${wait(1000)} })()`);

// 4) gritadera: en el pico
info.gritadera = await evaluate(`(async () => { const inst = RM.eventos.disparar('gritadera', performance.now());
  while (inst.fase === 'contagio' && !inst.done) ${wait(100)}
  ${wait(300)} RM.law.update(); return { pico: inst.pico, gritando: inst.set.size, ritmo: RM.engine.totalRate, ley: document.querySelector('#law .law-mini').innerText }; })()`);
await shot('F4_gritadera.png');

console.log(JSON.stringify(info, null, 1));
console.log('errores de consola:', errores.length ? errores : 'ninguno');
writeFileSync(path.join(root, 'progreso', 'F4_capturas.json'), JSON.stringify({ info, errores }, null, 1));
ws.close(); chrome.kill();
process.exit(0);
