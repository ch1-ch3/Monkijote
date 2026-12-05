// Verificación de la guerra de aviones en Chrome (CDP, sin ventana), a 1280×720:
//   node tools/serve.mjs   y después   node tools/verificar_aviones.mjs
// 1) Botón «Súper»: capturas del avión súper en su vuelo (sale, primer loop, cruza, segundo loop, planea, baja).
// 2) Botón «Sala»: la guerra de toda la sala con aviones comunes cruzando. 3) Al final, los que jugaron van más rápido.
// Guarda entregables/aviones_*.png.
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { abrirChrome } from './cdp.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const URL = process.env.URL || 'http://localhost:8138/';
const c = await abrirChrome({ port: 9354, w: 1280, h: 720 });
let fallos = 0;
const ok = (cond, msg) => { console.log((cond ? 'OK   ' : 'FALLA') + ' ' + msg); if (!cond) fallos++; };
const hasta = (expr, ms = 60000) => c.eval(`(async () => { const t0 = performance.now(); while (performance.now() - t0 < ${ms}) { if (${expr}) return true; await new Promise(r => setTimeout(r, 30)); } return false; })()`);
async function clic(sel) {
  const r = await c.eval(`(() => { const e = document.querySelector('${sel}'); if (!e || e.hidden) return null; const b = e.getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; })()`);
  if (!r) return false;
  for (const type of ['mousePressed', 'mouseReleased']) await c.send('Input.dispatchMouseEvent', { type, x: r.x, y: r.y, button: 'left', clickCount: 1 });
  return true;
}
async function shot(nombre, foco = null) {
  writeFileSync(path.join(root, 'entregables', `aviones_${nombre}.png`), await c.captura());
  if (foco) {
    const r = await c.eval(`(() => { const b = RM.scene.cv.getBoundingClientRect(); return { x: b.x, y: b.y, s: b.width / 640 }; })()`);
    const w = 200, h = 112, x = Math.max(0, Math.min(640 - w, foco.x - w / 2)), y = Math.max(0, Math.min(360 - h, foco.y - h / 2));
    writeFileSync(path.join(root, 'entregables', `aviones_${nombre}_zoom.png`), await c.captura({ x: r.x + x * r.s, y: r.y + y * r.s, width: w * r.s, height: h * r.s, scale: 2 }));
  }
  console.log('      guardada aviones_' + nombre + '.png');
}
const I = `RM.eventos.activo('avion')`;
// dónde está el súper ahora (en coordenadas lógicas), con la misma cuenta que la escena
const posSuper = () => c.eval(`(() => { const p = RM.eventos.props.find(p => p.obj === 'avionSuper'); if (!p) return null;
  const pto = id => { const h = RM.scene._cabeza(id), s = RM.scene.slots[id]; return h ? { x: h.x, y: h.y, k: s.k } : { ...RM.scene.center(id), k: s.k }; };
  const f = (performance.now() - p.t0) / (p.t1 - p.t0); if (f < 0 || f > 1) return null;
  const q = RM.vueloSuper(p.ruta, pto(p.de), pto(p.a), f); return { x: q.x, y: q.y, f, T: p.t1 - p.t0, t0: p.t0 }; })()`);

try {
  await c.ir(URL, 2500);
  await c.eval(`(async () => { for (let i = 0; i < 80 && !window.RM; i++) await new Promise(r => setTimeout(r, 100)); })()`);
  await c.eval(`RM.eventos.auto = false; RM.eventos.nextG = RM.eventos.nextQ = RM.eventos.nextD = Infinity`);
  await c.eval(`(async () => { const { TIT } = await import('./js/titere_arte.js'); await TIT.cargado; const { vueloSuper } = await import('./js/eventos.js'); RM.vueloSuper = vueloSuper; })()`);
  ok(await hasta(`(async () => { const { ARTE } = await import('./js/arte.js'); return !!ARTE.avionComun && !!ARTE.avionSuper; })()`, 5000), 'Cargan los dos aviones recortados (común y súper)');

  // 1) el súper
  ok(await clic('#prueba button[data-ev="avion:super"]'), 'Probar eventos: botón «Súper»');
  ok(await hasta(`RM.eventos.props.some(p => p.obj === 'avionSuper')`, 3000), 'Sale el avión súper');
  await c.eval(`document.querySelector('#prueba').style.visibility = 'hidden'`); // que no tape la sala en las capturas
  const p0 = await c.eval(`(() => { const p = RM.eventos.props.find(p => p.obj === 'avionSuper'); return { t0: p.t0, T: p.t1 - p.t0 }; })()`);
  for (const [nombre, f] of [['1_sale', 0.07], ['2_loop1', 0.215], ['3_cruza', 0.36], ['4_loop2', 0.51], ['5_planea', 0.75], ['6_baja', 0.95]]) {
    await c.eval(`(async () => { while (performance.now() < ${p0.t0 + f * p0.T}) await new Promise(r => setTimeout(r, 10)); })()`);
    const q = await posSuper(); await shot(nombre, q);
  }
  ok(p0.T >= 6000, `El súper estuvo ${(p0.T / 1000).toFixed(1)} s en el aire`);
  ok(await hasta(`!${I}`, 120000), 'Termina la guerra');
  const div = await c.eval(`RM.engine.monkeys.filter(m => m.mods.some(x => x.type === 'divertido')).map(m => m.mods.find(x => x.type === 'divertido').rateMul.toFixed(2))`);
  ok(div.length >= 2 && div.every(r => r === '1.50'), `Después: ${div.length} monos contentos tecleando x1,5`);

  // 2) toda la sala (espera a que el jefe se vaya de la guerra anterior)
  await c.sleep(6000);
  await c.eval(`RM.eventos.cfg.avion.pSuper = 0; document.querySelector('#prueba').style.visibility = ''`); // solo comunes, para ver cómo cruzan
  ok(await clic('#prueba button[data-ev="avion:sala"]'), 'Probar eventos: botón «Sala»');
  await c.eval(`document.querySelector('#prueba').style.visibility = 'hidden'`);
  let n = null;
  for (let i = 0; i < 24; i++) { await c.sleep(500); const m = await c.eval(`(() => { const i = ${I}; return i ? { monos: i.maxMonos, filas: new Set(i.ids.map(id => RM.scene.slots[id].fila)).size, aire: RM.eventos.props.filter(p => p.obj === 'avion' && performance.now() < p.t1).length } : null; })()`);
    if (m && m.aire >= (n?.aire ?? 0) && m.monos >= 15 && !n) { n = m; await shot('7_sala'); } if (m) n = n ? { ...n, monos: Math.max(n.monos, m.monos), filas: Math.max(n.filas, m.filas) } : n; }
  ok(n && n.monos >= 15, `Guerra de toda la sala: hasta ${n?.monos} monos en ${n?.filas} filas, ${n?.aire} aviones en el aire a la vez`);
  await shot('8_sala_mas');
  const log = await c.eval(`RM.eventos.log.slice(-6).map(l => l.short).join(' | ')`);
  console.log('      bitácora: ' + log);
  ok(c.errores.length === 0, 'Consola limpia' + (c.errores.length ? ': ' + c.errores.slice(0, 3).join(' / ') : ''));
} catch (e) { console.error(e); fallos++; }
await c.cerrar();
console.log(fallos ? `\n${fallos} FALLA(S)` : '\nTodo OK');
process.exitCode = fallos ? 1 : 0;
