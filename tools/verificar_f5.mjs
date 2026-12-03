// Verificación de la F5 en Chrome (CDP), a 1280×720:  node tools/serve.mjs  y después  node tools/verificar_f5.mjs
// Recorre: fuente VGA en toda la interfaz, paneles cerrados al inicio sin tapar monos, que se recuerden, máquina de
// escribir con cursor, selector de velocidad en La ley, fps con 3x + gritadera, consola limpia. Guarda las capturas.
// Opciones (variables de entorno): CHROME, URL, HEADLESS=0 (ventana visible), DPR (deviceScaleFactor), W, H.
import { spawn } from 'node:child_process';
import { writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CHROME = process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const PORT = 9334, URL = process.env.URL || 'http://localhost:8138/';
const VW = Number(process.env.W || 1280), VH = Number(process.env.H || 720), DPR = Number(process.env.DPR || 1);
const SHOTS = process.env.SHOTS !== '0';
const sleep = ms => new Promise(r => setTimeout(r, ms));

const prof = mkdtempSync(path.join(tmpdir(), 'rm-chrome-'));
const flags = [`--remote-debugging-port=${PORT}`, `--user-data-dir=${prof}`, `--window-size=${VW},${VH}`, '--hide-scrollbars', '--mute-audio', '--no-first-run',
  '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows', 'about:blank'];
if (process.env.HEADLESS !== '0') flags.unshift('--headless=new');
const chrome = spawn(CHROME, flags, { stdio: 'ignore' });
let target;
for (let i = 0; i < 50 && !target; i++) { await sleep(200); try { target = await (await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`, { method: 'PUT' })).json(); } catch {} }
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise(r => ws.addEventListener('open', r, { once: true }));
let seq = 0; const pend = new Map(); const errores = [];
ws.addEventListener('message', ev => {
  const m = JSON.parse(ev.data);
  if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id); }
  if (m.method === 'Runtime.exceptionThrown') errores.push(m.params.exceptionDetails.text + ' ' + (m.params.exceptionDetails.exception?.description || ''));
  if (m.method === 'Runtime.consoleAPICalled' && ['error', 'warning'].includes(m.params.type)) errores.push(m.params.type + ': ' + m.params.args.map(a => a.value ?? a.description).join(' '));
  if (m.method === 'Log.entryAdded' && ['error', 'warning'].includes(m.params.entry.level)) errores.push('log: ' + m.params.entry.text + ' ' + (m.params.entry.url || ''));
});
const send = (method, params = {}) => new Promise(r => { const id = ++seq; pend.set(id, r); ws.send(JSON.stringify({ id, method, params })); });
const evaluate = async expr => { const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true }); if (r.result.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails)); return r.result.result.value; };
const shot = async (name, clip) => { if (!SHOTS) return; const r = await send('Page.captureScreenshot', { format: 'png', ...(clip ? { clip } : {}) }); writeFileSync(path.join(root, 'entregables', name), Buffer.from(r.result.data, 'base64')); console.log('guardada', name); };
const wait = ms => `await new Promise(r => setTimeout(r, ${ms}));`;
const load = async () => { await send('Page.navigate', { url: URL }); await sleep(2500); await evaluate(`(async () => { for (let i = 0; i < 50 && !window.RM; i++) ${wait(100)} })()`); };

await send('Runtime.enable'); await send('Page.enable'); await send('Log.enable');
await send('Emulation.setDeviceMetricsOverride', { width: VW, height: VH, deviceScaleFactor: DPR, mobile: false });
await load();
const out = { viewport: { VW, VH, DPR } }; let fallos = 0;
const ok = (c, msg) => { console.log((c ? 'OK   ' : 'FALLA') + ' ' + msg); if (!c) fallos++; };

// Funciones de ayuda dentro de la página
const HELP = `
  const tabs = () => [...document.querySelectorAll('#tabs .tab')];
  const abiertos = () => [...document.querySelectorAll('.panel')].filter(p => !p.hidden).map(p => p.id);
  const fam = el => getComputedStyle(el).fontFamily.split(',')[0].replace(/["']/g, '').trim();
  function textos() { // elementos con texto visible propio
    const out = []; const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let n; (n = w.nextNode());) { const t = n.textContent.trim(); if (!t) continue; const el = n.parentElement;
      if (el.closest('[hidden]') || el.closest('script,style')) continue; out.push({ t, fam: fam(el), tag: el.tagName }); }
    return out;
  }
  function tapados() { // monos (en px CSS) que se cruzan con algún elemento de interfaz visible
    const st = document.getElementById('stage').getBoundingClientRect(), k = st.width / 640;
    const ui = ['#tabs', '#tools', '#hint', ...abiertos().map(id => '#' + id), '#debug:not([hidden])'].map(s => document.querySelector(s)).filter(Boolean).map(e => e.getBoundingClientRect());
    const res = [];
    for (const s of RM.scene.slots) { const sz = 16 * s.k * k, x = st.left + s.x * k, y = st.top + s.y * k;
      for (const r of ui) if (x < r.right && x + sz > r.left && y < r.bottom && y + sz > r.top) { res.push(s.id + 1); break; } }
    return res;
  }`;
const inPage = body => evaluate(`(async () => { ${HELP} ${body} })()`);

// 1) Arranque: fuente, paneles cerrados, nada tapado
out.inicio = await inPage(`return { fuenteOk: RM.fuenteOk, fontsCheck: document.fonts.check('16px VGA', 'AÑ¿'), abiertos: abiertos(), tapados: tapados(),
  k: getComputedStyle(document.getElementById('stage')).getPropertyValue('--k'), u: getComputedStyle(document.getElementById('stage')).getPropertyValue('--u'),
  hud: [RM.scene.hud.width, RM.scene.hud.height, RM.scene.f], grilla: [RM.screen.cols, RM.screen.rows], velocidad: RM.engine.speed };`);
ok(out.inicio.fuenteOk && out.inicio.fontsCheck, 'Fuente VGA cargada (document.fonts)');
ok(out.inicio.abiertos.length === 0, 'Paneles cerrados al inicio');
ok(out.inicio.tapados.length === 0, `Paneles cerrados: ningún mono tapado (${out.inicio.tapados.length})`);

// 2) Toda la interfaz en VGA y sin caracteres que la fuente no tenga (cada panel abierto por turno, más debug y tooltip)
out.fuente = await inPage(`const malos = new Set(), otras = new Set(), falt = new Set(); const vistos = [];
  for (const t of [null, ...tabs()]) { if (t) t.click(); ${wait(400)} RM.law.update(); RM.bitacora.render();
    for (const x of textos()) { vistos.push(x.t); if (x.fam !== 'VGA') { otras.add(x.fam); malos.add(x.tag + ': ' + x.t.slice(0, 40)); } for (const c of RM.faltantes(x.t)) falt.add(c); }
    if (t) t.click(); }
  RM.debug.toggle(); ${wait(700)} for (const x of textos()) { if (x.fam !== 'VGA') { otras.add(x.fam); malos.add(x.tag + ': ' + x.t.slice(0, 40)); } for (const c of RM.faltantes(x.t)) falt.add(c); } RM.debug.toggle();
  const tip = document.getElementById('tip'); tip.hidden = false; tip.textContent = 'Mono #12 tecleó «Ñ»'; const tf = fam(tip); tip.hidden = true;
  const cred = document.querySelector('#creditos').innerText;
  return { textos: vistos.length, otrasFuentes: [...otras], ejemplos: [...malos].slice(0, 8), faltantes: [...falt], tooltip: tf,
    credito: /Px437 IBM VGA 8x16/.test(cred) && /VileR/.test(cred) && /CC BY-SA 4\\.0/.test(cred) };`);
ok(out.fuente.otrasFuentes.length === 0 && out.fuente.tooltip === 'VGA', `Todo el texto del DOM usa VGA (${out.fuente.textos} textos revisados, con los 4 paneles, debug y tooltip)`);
ok(out.fuente.faltantes.length === 0, `Ningún carácter fuera de la fuente (faltantes: ${out.fuente.faltantes.join(' ') || 'ninguno'})`);
ok(out.fuente.credito, 'Créditos: fuente, autor y licencia CC BY-SA 4.0 visibles');

// 3) Los paneles se abren, se cierran, uno a la vez, y se recuerda cuál quedó abierto
out.paneles = await inPage(`const r = [];
  for (const t of tabs()) { t.click(); ${wait(150)} const a = abiertos(); t.click(); ${wait(150)} r.push({ tab: t.dataset.panel, abierto: a, cerrado: abiertos().length === 0 }); }
  tabs()[0].click(); ${wait(100)} tabs()[1].click(); ${wait(100)} const uno = abiertos();
  tabs()[0].click(); ${wait(100)} return { r, uno, guardado: JSON.parse(localStorage.getItem('randomMonkeys.ui')).abierto, tapadosLey: tapados().length };`);
ok(out.paneles.r.every(x => x.abierto.length === 1 && x.abierto[0] === 'panel-' + x.tab && x.cerrado), 'Cada pestaña abre su panel y un segundo clic lo cierra');
ok(out.paneles.uno.length === 1 && out.paneles.uno[0] === 'panel-palabras', 'Abrir otro panel cierra el anterior');
await load();
out.recuerda = await inPage(`const a = abiertos(); tabs()[0].click(); ${wait(100)} return { tras: a };`);
await load();
out.recuerda.cerrado = await inPage(`return abiertos();`);
ok(out.recuerda.tras[0] === 'panel-ley' && out.recuerda.cerrado.length === 0, `Se recuerda al recargar: «${out.recuerda.tras}» abierto; después de cerrarlo, arranca cerrado`);

// 4) Máquina de escribir: letra por letra, en el cuadro real, con cursor de bloque parpadeante
out.maquina = await inPage(`const per = [], cur = []; let last = RM.engine.count;
  const s = RM.screen, g = s.g, f = g.f, rd = document.createElement('canvas').getContext('2d', { willReadFrequently: true }); const dts = []; let pt = performance.now();
  await new Promise(res => { let n = 0; function fr(now) { const k = RM.engine.count; per.push(k - last); last = k; dts.push(now - pt); pt = now;
    const nn = s.count, r = Math.floor(nn / g.cols) - s.first, col = nn % g.cols;
    rd.clearRect(0, 0, 1, 1); rd.drawImage(RM.scene.hud, g.x0 + g.tx + col * 8 * f + 4 * f, g.y0 + g.ty + r * 16 * f + 8 * f, 1, 1, 0, 0, 1, 1); const px = rd.getImageData(0, 0, 1, 1).data;
    cur.push(px[0] + ',' + px[1] + ',' + px[2] + ',' + px[3]);
    if (++n < 150) requestAnimationFrame(fr); else res(); } requestAnimationFrame(fr); });
  // el texto en pantalla es exactamente el flujo del motor: la última letra dibujada es la última emitida
  const visibles = [], n = s.count; for (let i = Math.max(0, n - 20); i < n; i++) visibles.push(RM.KEYS[RM.engine.keyAt(i)]);
  const led = [95, 224, 143].join(',');
  const dtm = dts.slice(1).reduce((a, b) => a + b, 0) / (dts.length - 1), esperado = RM.engine.totalRate * dtm / 1000;
  return { cuadros: per.length, msPorCuadro: dtm, esperadoPorCuadro: esperado, letrasPorCuadro: { max: Math.max(...per), media: per.reduce((a, b) => a + b, 0) / per.length, ceros: per.filter(x => x === 0).length },
    cursorEncendido: cur.filter(x => x.startsWith(led)).length, cursorApagado: cur.filter(x => !x.startsWith(led)).length, ultimas: visibles.join('') };`);
ok(Math.abs(out.maquina.letrasPorCuadro.media / out.maquina.esperadoPorCuadro - 1) < 0.3, `Letras por cuadro con 1x: media ${out.maquina.letrasPorCuadro.media.toFixed(2)} con cuadros de ${out.maquina.msPorCuadro.toFixed(1)} ms = ritmo × tiempo (${out.maquina.esperadoPorCuadro.toFixed(2)}): cada letra sale en su cuadro, sin tandas ni demoras`);
ok(out.maquina.cursorEncendido > 10 && out.maquina.cursorApagado > 10, `Cursor de bloque parpadea (${out.maquina.cursorEncendido} cuadros encendido, ${out.maquina.cursorApagado} apagado de ${out.maquina.cuadros})`);

// 5) Selector de velocidad: cambia el ritmo y La ley; se guarda
out.velocidad = await inPage(`tabs()[0].click(); const r = [];
  for (const v of [0.5, 1, 2, 3]) { document.querySelector('#tools .vel button[data-vel="' + v + '"]').click(); ${wait(2600)} RM.law.update();
    r.push({ v, motor: RM.engine.speed, ley: document.querySelector('[data-f="vel"]').textContent, ritmo: document.querySelector('[data-f="rate"]').textContent,
      medido: document.querySelector('[data-f="rate2"]').textContent, eta: document.querySelector('[data-f="eta"]').textContent, estado: RM.screen.status }); }
  tabs()[0].click(); return { r, guardada: JSON.parse(localStorage.getItem('randomMonkeys.ui')).velocidad };`);
const num = s => Number(s.replace(/\./g, '').replace(',', '.'));
ok(out.velocidad.r.every(x => x.motor === x.v && x.ley === (x.v === 0.5 ? '½' : x.v) + 'x' && Math.abs(num(x.medido) / num(x.ritmo) - 1) < 0.25 && Math.abs(num(x.ritmo) / (100 * x.v) - 1) < 0.1),
  'Selector: ' + out.velocidad.r.map(x => `${x.ley} → ${x.ritmo} letras/s (medido ${x.medido}), tiempo ${x.eta}`).join(' · '));
ok(out.velocidad.guardada === 3, 'La velocidad elegida se guarda (3x)');

// 6) Capturas
await inPage(`document.querySelector('#tools .vel button[data-vel="1"]').click(); RM.eventos.auto = false; ${wait(200)}`);
await load(); // con 1x guardado, todo cerrado
await inPage(`RM.eventos.auto = false; for (let i = 0; i < 120 && RM.hallazgos.items.length < 2; i++) ${wait(1000)} ${wait(1500)}`);
// una palabra resaltada en la escena, si no salió sola: se marca la última de 4 letras que haya (solo para la foto)
out.capturas = { cerrado: await inPage(`return { hallazgos: RM.hallazgos.items.map(i => i.palabra), abiertos: abiertos(), tapados: tapados().length };`) };
await shot('F5_cerrado.png');
await inPage(`tabs()[0].click(); ${wait(400)} RM.law.update();`);
await shot('F5_ley.png');
out.capturas.ley = await inPage(`const b = document.querySelector('#panel-ley .panel-body'); return { scroll: b.scrollHeight > b.clientHeight, alto: b.scrollHeight, visible: b.clientHeight, texto: b.innerText.split('\\n').length };`);
ok(!out.capturas.ley.scroll, `La ley entra entera sin scroll (${out.capturas.ley.alto} px de ${out.capturas.ley.visible})`);
await inPage(`tabs()[0].click(); ${wait(300)}`);
const g = await inPage(`const g = RM.screen.g, dpr = devicePixelRatio, st = document.getElementById('stage').getBoundingClientRect(); return { x: st.left + g.x0 / dpr, y: st.top + g.y0 / dpr, w: g.w / dpr, h: (RM.hallazgos.y0 + RM.hallazgos.h - g.y0) / dpr };`);
// zoom ×2 a la mitad izquierda de la pantalla, en un cuadro con el cursor encendido
await inPage(`while (Math.floor(performance.now() / 530) & 1) ${wait(20)}`);
await shot('F5_pantalla.png', { x: g.x, y: g.y, width: g.w / 2, height: g.h, scale: 2 });

// 7) fps con 3x y una gritadera (cuadros medidos por el modo debug, rAF real)
out.fps = await inPage(`document.querySelector('#tools .vel button[data-vel="3"]').click(); RM.eventos.auto = false; ${wait(1500)}
  const base = await RM.debug.measure(4000);
  const inst = RM.eventos.disparar('gritadera', performance.now()); const m = await RM.debug.measure(12000);
  const pico = inst ? inst.pico : null; const gritando = inst ? inst.set.size : 0;
  // costo de dibujar: escena + capa de texto, promedio de 120 llamadas
  let t = performance.now(); for (let i = 0; i < 120; i++) RM.scene.render(performance.now() + i); const render = (performance.now() - t) / 120;
  document.querySelector('#tools .vel button[data-vel="1"]').click();
  return { sinEvento: base, gritadera: m, pico, gritando, renderMs: render, ritmo: RM.engine.totalRate };`);
ok(out.fps.gritadera.avg >= 50 && out.fps.sinEvento.avg >= 50, `fps con 3x: ${out.fps.sinEvento.avg.toFixed(1)} sin evento; ${out.fps.gritadera.avg.toFixed(1)} durante la gritadera (p1 ${out.fps.gritadera.p1.toFixed(1)}, pico ${out.fps.pico})`);
ok(errores.length === 0, `Consola limpia (${errores.length} errores/avisos)`);
out.errores = errores; out.fallos = fallos;
console.log(JSON.stringify(out, null, 1));
writeFileSync(path.join(root, 'progreso', `F5_navegador_${VW}x${VH}@${DPR}.json`), JSON.stringify(out, null, 1));
ws.close(); chrome.kill();
process.exit(fallos ? 1 : 0);
