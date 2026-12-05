// Verificación del desmayo y rescate en Chrome (CDP, sin ventana), a 1280×720:
//   node tools/serve.mjs   y después   node tools/verificar_desmayo.mjs
// 1) El botón «Ambulancia» de Probar eventos arranca el evento. 2) Un rescate torpe (cáscara) con capturas en los momentos
// clave: desmayo, llegada, carga, salida, la camilla que se cae, la vuelta con venda, ya sentado con la venda y sin ella.
// Para no esperar minutos, en la 2.ª corrida la ausencia y la venda duran poco. Guarda entregables/desmayo_*.png.
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { abrirChrome } from './cdp.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const URL = process.env.URL || 'http://localhost:8138/';
const c = await abrirChrome({ port: 9353, w: 1280, h: 720 });
let fallos = 0;
const ok = (cond, msg) => { console.log((cond ? 'OK   ' : 'FALLA') + ' ' + msg); if (!cond) fallos++; };
const hasta = (expr, ms = 60000) => c.eval(`(async () => { const t0 = performance.now(); while (performance.now() - t0 < ${ms}) { if (${expr}) return true; await new Promise(r => setTimeout(r, 30)); } return false; })()`);
async function clic(sel) {
  const r = await c.eval(`(() => { const e = document.querySelector('${sel}'); if (!e || e.hidden) return null; const b = e.getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; })()`);
  if (!r) return false;
  for (const type of ['mousePressed', 'mouseReleased']) await c.send('Input.dispatchMouseEvent', { type, x: r.x, y: r.y, button: 'left', clickCount: 1 });
  return true;
}
// captura: la sala entera y un recorte ampliado alrededor de (x, y) lógicos
async function shot(nombre, foco = null) {
  writeFileSync(path.join(root, 'entregables', `desmayo_${nombre}.png`), await c.captura());
  if (foco) {
    const r = await c.eval(`(() => { const b = RM.scene.cv.getBoundingClientRect(); return { x: b.x, y: b.y, s: b.width / 640 }; })()`);
    const w = 220, h = 130, x = Math.max(0, Math.min(640 - w, foco.x - w / 2)), y = Math.max(0, Math.min(360 - h, foco.y - h * 0.6));
    writeFileSync(path.join(root, 'entregables', `desmayo_${nombre}_zoom.png`), await c.captura({ x: r.x + x * r.s, y: r.y + y * r.s, width: w * r.s, height: h * r.s, scale: 2 }));
  }
  console.log('      guardada desmayo_' + nombre + '.png');
}
const I = `RM.eventos.activo('desmayo')`;
const pos = () => c.eval(`(() => { const i = ${I}, w = i && RM.eventos.walkers.find(x => x.inst === i && x.rescate); if (!w) return null;
  const p = RM.walkerPosDesmayo(w, performance.now()); return { x: p.x, y: p.y - 12 * p.k }; })()`);

try {
  await c.ir(URL, 2500);
  await c.eval(`(async () => { for (let i = 0; i < 80 && !window.RM; i++) await new Promise(r => setTimeout(r, 100)); })()`);
  await c.eval(`RM.eventos.auto = false; RM.eventos.nextG = RM.eventos.nextQ = RM.eventos.nextD = Infinity`);
  await c.eval(`(async () => { const { TIT } = await import('./js/titere_arte.js'); await TIT.cargado; const { walkerPos } = await import('./js/eventos.js'); RM.walkerPosDesmayo = walkerPos; })()`);

  // 1) el botón
  ok(await clic('#prueba button[data-ev="desmayo"]'), 'Probar eventos: botón «Ambulancia»');
  ok(await hasta(`!!${I}`, 2000), 'El botón arranca el desmayo');
  const id1 = await c.eval(`${I}.ids[0]`);
  ok(await hasta(`${I}?.fase === 'ausente'`, 60000), `Se llevan al #${id1 + 1} (salió del botón)`);
  await c.eval(`(() => { const i = ${I}; RM.eventos._end(i, performance.now()); })()`); // corto la espera de la primera corrida

  // 2) rescate torpe con capturas, un mono de una fila del medio que se vea bien
  await c.eval(`Object.assign(RM.eventos.cfg.desmayo, { ausenteMs: [2500, 2500], vendaMs: [7000, 7000] })`);
  const id = await c.eval(`RM.scene.slots.filter(s => s.fila === 3 && s.cara && Math.abs(s.wx) < 150)[0].id`);
  await c.eval(`RM.eventos.disparar('desmayo', performance.now(), { id: ${id}, torpe: 'cascara' })`);
  const s = await c.eval(`(() => { const s = RM.scene.slots[${id}]; return { x: s.ax, y: s.ay - 14 * s.k }; })()`);
  await c.sleep(1100);
  const d = await c.eval(`(() => { const i = ${I}; return { tecla: i.tecla, vecinos: i.ids.length - 1, pose: RM.scene.drawn[${id}], letras: RM.eventos.log.at(-1)?.text }; })()`);
  ok(d.vecinos >= 2, `Desmayo del #${id + 1}: cae sobre la ${d.tecla}; ${d.vecinos} vecinos reaccionan`);
  await shot('1_desmayo', s);
  const flujo = await c.eval(`(() => { const t0 = RM.eventos.activo('desmayo').t0; let t = ''; for (let i = RM.engine.count - 1; i >= 0 && RM.engine.count - i < 3000; i--) { const e = RM.engine.get(i); if (!e || e.t < t0) break; if (e.monkeyId === ${id}) t = e.char + t; } return t; })()`);
  ok(flujo.length >= 3 && [...flujo].every(ch => ch === d.tecla), `Pantalla: desde el desmayo el #${id + 1} escribió ${flujo}`);
  ok(await hasta(`${I}?.fase === 'carga'`, 30000), 'Los médicos llegan con la camilla');
  await c.sleep(300);
  const luz = await c.eval(`RM.eventos.sirena(performance.now())`);
  ok(luz > 0.5, `Luces de la sirena prendidas (${luz.toFixed(2)})`);
  await shot('2_llegada', await pos());
  ok(await hasta(`RM.eventos.walkers.some(w => w.rescate && w.carga === 'llena')`, 5000), 'Lo suben a la camilla');
  await c.sleep(250);
  ok(await c.eval(`RM.scene.drawn[${id}] === 'vacio'`), 'La silla queda vacía');
  await shot('3_carga', await pos());
  ok(await hasta(`${I}?.fase === 'sale'`, 5000), 'Se lo llevan');
  await c.sleep(900);
  await shot('4_salida', await pos());
  ok(await hasta(`(() => { const w = RM.eventos.walkers.find(w => w.rescate); return w && RM.walkerPosDesmayo(w, performance.now()).estado === 'cae'; })()`, 20000), 'Torpe: se resbalan con la cáscara y se les cae la camilla');
  await c.sleep(500);
  await shot('5_torpe', await pos());
  ok(await hasta(`${I}?.fase === 'vuelve'`, 40000), 'Vuelve caminando');
  await c.sleep(1200);
  const pv = await c.eval(`(() => { const w = RM.eventos.walkers.find(w => w.venda); const p = RM.walkerPosDesmayo(w, performance.now()); return { x: p.x, y: p.y - 16 * p.k }; })()`);
  await shot('6_vuelve', pv);
  ok(await hasta(`!${I}`, 30000) && await c.eval(`RM.eventos.vendas.has(${id})`), 'Se sienta con la venda y sigue tecleando');
  await c.sleep(1500);
  await shot('7_venda', s);
  ok(await hasta(`!RM.eventos.vendas.has(${id})`, 15000), 'Se saca la venda');
  await c.sleep(600);
  await shot('8_sin_venda', s);
  const log = await c.eval(`RM.eventos.log.slice(-12).map(l => l.short).join(' | ')`);
  console.log('      bitácora: ' + log);
  ok(c.errores.length === 0, 'Consola limpia' + (c.errores.length ? ': ' + c.errores.slice(0, 3).join(' / ') : ''));
} catch (e) { console.error(e); fallos++; }
await c.cerrar();
console.log(fallos ? `\n${fallos} FALLA(S)` : '\nTodo OK');
process.exitCode = fallos ? 1 : 0;
