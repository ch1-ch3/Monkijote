// Chrome sin ventana por CDP, para las herramientas de la F6 (procesar sonidos, render de audio, gráficos).
// Uso: const c = await abrirChrome({ audio: true }); await c.ir(url); await c.eval('1+1'); await c.cerrar();
import { spawn } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const CHROME = process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const sleep = ms => new Promise(r => setTimeout(r, ms));

export async function abrirChrome({ port = 9340, w = 1280, h = 720, headless = true, mute = true, dpr = 1 } = {}) {
  const prof = mkdtempSync(path.join(tmpdir(), 'rm-cdp-'));
  const flags = [`--remote-debugging-port=${port}`, `--user-data-dir=${prof}`, `--window-size=${w},${h}`, '--hide-scrollbars', '--no-first-run',
    '--autoplay-policy=no-user-gesture-required', '--disable-background-timer-throttling', '--disable-renderer-backgrounding',
    '--disable-backgrounding-occluded-windows', 'about:blank'];
  if (mute) flags.push('--mute-audio');
  if (headless) flags.unshift('--headless=new');
  const chrome = spawn(CHROME, flags, { stdio: 'ignore' });
  let target;
  for (let i = 0; i < 50 && !target; i++) { await sleep(200); try { target = await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: 'PUT' })).json(); } catch {} }
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise(r => ws.addEventListener('open', r, { once: true }));
  let seq = 0; const pend = new Map(), errores = [], consola = [];
  ws.addEventListener('message', ev => {
    const m = JSON.parse(ev.data);
    if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id); }
    if (m.method === 'Runtime.exceptionThrown') errores.push(m.params.exceptionDetails.text + ' ' + (m.params.exceptionDetails.exception?.description || ''));
    if (m.method === 'Runtime.consoleAPICalled') {
      const txt = m.params.args.map(a => a.value ?? a.description).join(' ');
      consola.push(m.params.type + ': ' + txt);
      if (['error', 'warning'].includes(m.params.type)) errores.push(m.params.type + ': ' + txt);
    }
    if (m.method === 'Log.entryAdded' && ['error', 'warning'].includes(m.params.entry.level)) errores.push('log: ' + m.params.entry.text + ' ' + (m.params.entry.url || ''));
  });
  const send = (method, params = {}) => new Promise(r => { const id = ++seq; pend.set(id, r); ws.send(JSON.stringify({ id, method, params })); });
  await send('Runtime.enable'); await send('Page.enable'); await send('Log.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: dpr, mobile: false });
  const evaluar = async expr => {
    const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true, userGesture: true });
    if (r.result.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails).slice(0, 2000));
    return r.result.result.value;
  };
  return {
    send, eval: evaluar, errores, consola, sleep,
    async ir(url, espera = 1500) { await send('Page.navigate', { url }); await sleep(espera); },
    async captura(clip) { const r = await send('Page.captureScreenshot', { format: 'png', ...(clip ? { clip } : {}) }); return Buffer.from(r.result.data, 'base64'); },
    async cerrar() { try { ws.close(); } catch {} chrome.kill(); },
  };
}
