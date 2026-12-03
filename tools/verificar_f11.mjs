// Verificación de la F11 (evento «Quijote») en Chrome (CDP, sin ventana y sin sonido afuera), a 1280×720:
//   node tools/serve.mjs   y después   node tools/verificar_f11.mjs
// Con el botón «Quijote» de Probar eventos: color propio de las letras en la pantalla, La ley con k y 1/33^k en vivo,
// globo del jefe, «ahem» (carraspeo), el mono que sale y el nuevo que entra; consola limpia y fps durante el evento.
// Guarda entregables/F11_quijote.png, entregables/F11_jefe.png y progreso/F11_navegador.json.
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { abrirChrome } from './cdp.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const URL = process.env.URL || 'http://localhost:8138/';
const c = await abrirChrome({ port: 9351, w: 1280, h: 720 });
let fallos = 0; const out = {};
const ok = (cond, msg) => { console.log((cond ? 'OK   ' : 'FALLA') + ' ' + msg); if (!cond) fallos++; };
const shot = async name => { writeFileSync(path.join(root, 'entregables', name), await c.captura()); console.log('guardada', name); };
const wait = ms => c.sleep(ms);
async function clic(sel) {
  const r = await c.eval(`(() => { const e = document.querySelector('${sel}'); if (!e || e.hidden) return null; const b = e.getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; })()`);
  if (!r) return false;
  for (const type of ['mousePressed', 'mouseReleased']) await c.send('Input.dispatchMouseEvent', { type, x: r.x, y: r.y, button: 'left', clickCount: 1 });
  return true;
}
const hasta = (expr, ms = 60000) => c.eval(`(async () => { const t0 = performance.now(); while (performance.now() - t0 < ${ms}) { if (${expr}) return true; await new Promise(r => setTimeout(r, 50)); } return false; })()`);
const Q = `RM.eventos.activo('quijote')`;

try {
  await c.ir(URL, 2500);
  await c.eval(`(async () => { for (let i = 0; i < 50 && !window.RM; i++) await new Promise(r => setTimeout(r, 100)); })()`);
  await c.eval(`localStorage.clear()`);
  await clic('.snd-act'); await wait(2500);
  ok(await c.eval(`RM.audio?.ctx.state === 'running'`), 'Sonido activado');
  // sin eventos al azar durante la prueba
  await c.eval(`RM.eventos.auto = false; RM.eventos.nextG = RM.eventos.nextQ = Infinity`);
  // 1) el botón (antes de abrir La ley: la ventana del panel tapa la botonera)
  ok(await clic('#prueba button[data-ev="quijote"]'), 'Probar eventos: botón «Quijote»');
  await wait(300);
  await clic('.tab[data-panel="ley"]'); await wait(300);
  const ini = await c.eval(`(() => { const i = ${Q}; return i && { id: i.escritor, kc: i.kc, L: i.L, var0: i.variante0, mirones: [...i.mirones.keys()] }; })()`);
  ok(!!ini, `Arrancó: el mono #${ini?.id + 1} escribe; el jefe lo va a cortar en la letra ${ini?.kc} de ${ini?.L}; miran #${ini?.mirones.map(x => x + 1).join(', #')}`);
  out.inicio = ini;

  // 2) La ley en vivo (dos lecturas) y fps durante el evento
  const ley = () => c.eval(`document.querySelector('[data-f="ev"]').textContent`);
  await wait(2500);
  const l1 = await ley();
  const fps = await c.eval(`(async () => RM.debug.measure(6000))()`);
  const l2 = await ley();
  const num = s => { const m = s.match(/escribe el Quijote: (\d+) letras seguidas, P\(azar\) = 1\/33\^(\d+)/); return m && +m[1] === +m[2] ? +m[1] : null; };
  ok(num(l1) != null && num(l2) > num(l1), `La ley en vivo: «${l1}» → ${num(l2)} letras unos segundos después`);
  ok(fps.avg >= 50, `Fps durante el Quijote: ${fps.avg.toFixed(1)} promedio, mín. ${fps.min.toFixed(1)}, 1 % peor ${fps.p1.toFixed(1)}`);
  out.ley = [l1, l2]; out.fps = fps;

  // 3) color propio en la pantalla y los vecinos mirando
  const color = await c.eval(`(() => { const cv = RM.screen.cv, d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data; let n = 0;
    for (let i = 0; i < d.length; i += 4) if (d[i] === 0xd5 && d[i + 1] === 0x9b && d[i + 2] === 0xff) n++; return n; })()`);
  const forz = await c.eval(`(() => { let n = 0, t = ''; for (let i = RM.engine.count - 1; i >= 0 && RM.engine.count - i < 4000; i--) if (RM.engine.forcedAt(i)) { n++; t = RM.KEYS[RM.engine.keyAt(i)] + t; } return { n, t }; })()`);
  ok(color > 100 && forz.t && 'EN UN LUGAR DE LA MANCHA, DE CUYO NOMBRE'.startsWith(forz.t.slice(0, 40)), `Pantalla: ${forz.n} letras del Quijote en el flujo («${forz.t.slice(0, 32)}…»), ${color} píxeles con su color (#d59bff)`);
  const dib = await c.eval(`(() => { const i = ${Q}; return { escritor: RM.scene.drawn[i.escritor], mirones: [...i.mirones.keys()].map(v => RM.scene.drawn[v]) }; })()`);
  ok(dib.escritor === 'teclear' && dib.mirones.every(s => s === 'aplaudir'), `Escena: el del Quijote teclea («${dib.escritor}») y los vecinos están de pie mirando (${dib.mirones.join(', ')})`);
  await shot('F11_quijote.png');

  // 4) el jefe llega, globo y «ahem»
  ok(await hasta(`${Q}?.fase === 'pillado'`, 60000), 'El jefe llega al escritorio');
  await wait(200);
  const corte = await c.eval(`(() => { const i = ${Q}; return { cortado: i.cortado, kc: i.kc, globo: RM.eventos.bubbles.some(b => b.who === 'jefe' && b.text === '¡UH UH! ¡AH AH!'), ahem: RM.audio.registro.filter(x => x.nombre === 'ahem').map(x => x.archivos), ley: document.querySelector('[data-f="ev"]').textContent }; })()`);
  ok(corte.globo, 'Globo «¡UH UH! ¡AH AH!» sobre el jefe');
  ok(corte.ahem.length === 1 && corte.ahem[0]?.includes('carraspeo'), `Suena el «ahem»: cue "ahem" → ${corte.ahem[0]}`);
  ok(corte.cortado === corte.kc && corte.cortado / ini.L >= 0.4 && corte.cortado / ini.L <= 0.6, `Corte en la letra ${corte.cortado} de ${ini.L} (${(corte.cortado / ini.L * 100).toFixed(1).replace('.', ',')} %)`);
  out.corte = corte;

  // 5) se lo lleva
  ok(await hasta(`${Q}?.fase === 'sale'`, 10000), 'El jefe se lo lleva');
  await wait(1100);
  const sale = await c.eval(`(() => { const w = RM.eventos.walkers.find(w => w.quijote === 'sale'), b = RM.scene.boss; return { walker: !!w, variant: w?.variant, boss: b && { x: Math.round(b.x), y: Math.round(b.y) }, desk: RM.scene.drawn[${ini.id}] }; })()`);
  ok(sale.walker && sale.boss && sale.desk === 'vacio' && sale.variant === ini.var0, `Sale caminando detrás del jefe (jefe en ${sale.boss?.x}, ${sale.boss?.y}); escritorio vacío`);
  await shot('F11_jefe.png');

  // 6) entra el nuevo
  ok(await hasta(`${Q}?.fase === 'entra'`, 20000), 'Entra un mono nuevo');
  const entra = await c.eval(`RM.eventos.walkers.find(w => w.quijote === 'entra')?.variant`);
  ok(await hasta(`!${Q}`, 20000), 'Se sienta y el evento termina');
  await wait(500);
  const fin = await c.eval(`({ variant: RM.scene.slots[${ini.id}].variant, guardado: JSON.parse(localStorage.getItem('randomMonkeys.ui') || '{}').pelajes, mods: RM.engine.monkeys[${ini.id}].mods.length, rate: RM.engine.monkeys[${ini.id}].rate, base: RM.engine.monkeys[${ini.id}].baseRate * RM.engine.speed, taken: RM.eventos.taken.size, bit: RM.eventos.log.slice(-6).map(l => l.text) })`);
  ok(entra !== ini.var0 && fin.variant === entra && fin.mods === 0 && Math.abs(fin.rate - fin.base) < 1e-9 && fin.taken === 0,
    `Mono nuevo con otro pelaje (${ini.var0} → ${fin.variant}) en el lugar #${ini.id + 1}, ritmo base, sin modificadores`);
  ok(fin.guardado && fin.guardado[ini.id] === fin.variant, `El pelaje nuevo queda guardado por lugar (${JSON.stringify(fin.guardado)})`);
  ok(fin.bit.some(t => t.includes('Quijote')), 'Bitácora: ' + fin.bit.filter(t => /Quijote|jefe|nuevo/.test(t)).join(' · '));
  out.fin = fin;

  // 7) consola
  const errores = c.errores.filter(e => !e.includes('favicon.ico'));
  ok(errores.length === 0, `Consola limpia (${errores.length} errores o avisos)`);
  out.errores = c.errores;
} finally {
  writeFileSync(path.join(root, 'progreso', 'F11_navegador.json'), JSON.stringify(out, null, 1));
  await c.eval(`localStorage.clear()`).catch(() => {});
  await c.cerrar();
}
console.log(fallos ? `\n${fallos} FALLA(S)` : '\nTodo OK');
process.exit(fallos ? 1 : 0);
