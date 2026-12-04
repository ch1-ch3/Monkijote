// F10 (D46): el títere 3D en la sala real. Chrome sin ventana (CDP) a 1536×730 con densidad 1,25 (la notebook del
// usuario: 1920×1080 al 125 %; la escena queda a 2,5 píxeles reales por píxel lógico):
//   node tools/serve.mjs   y después   node tools/verificar_titere.mjs [carpeta de salida]
// 1) Carga: cuándo está lista la página base del títere (monos tecleando) y cuándo todo; bytes bajados.
// 2) Cada evento con los botones de «Probar eventos» (y las 3 herramientas): recortes en los momentos clave.
// 3) Consola limpia. Los recortes van a la carpeta pedida (por defecto entregables/F10_titere/).
import { writeFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { abrirChrome } from './cdp.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const URL = process.env.URL || 'http://localhost:8138/';
const OUT = path.resolve(process.argv[2] || path.join(root, 'entregables', 'F10_titere'));
const SOLO = process.env.SOLO ? process.env.SOLO.split(',') : null;
mkdirSync(OUT, { recursive: true });
let fallos = 0; const res = {};
const ok = (cond, msg) => { console.log((cond ? 'OK   ' : 'FALLA') + ' ' + msg); if (!cond) fallos++; };

const c = await abrirChrome({ port: 9390, w: +(process.env.W || 1536), h: +(process.env.H || 730), dpr: +(process.env.DPR || 1.25) });
let R = { x: 0, y: 0, k: 2 }; // dónde quedó la escena (px CSS) y cuántos px CSS mide un píxel lógico
const shot = async (nombre, clip) => writeFileSync(path.join(OUT, nombre + '.png'), await c.captura(clip && { ...clip, scale: 2 }));
const alrededor = (x, y, w = 110, h = 80) => ({ x: R.x + Math.max(0, Math.min(640 - w, x - w / 2)) * R.k, y: R.y + Math.max(0, Math.min(360 - h, y - h * 0.68)) * R.k, width: w * R.k, height: h * R.k });
const espera = ms => c.sleep(ms);
try {
  // ---- 1) carga ----
  await c.send('Network.enable'); await c.send('Network.setCacheDisabled', { cacheDisabled: true });
  await c.ir(URL, 200);
  const carga = await c.eval(`(async () => {
    const T = (await import('./js/titere_arte.js')).TIT;
    for (let i = 0; i < 300 && !T.listo; i++) await new Promise(r => setTimeout(r, 10));
    const base = performance.now(); await T.cargado; const todo = performance.now();
    const rs = performance.getEntriesByType('resource');
    const kb = rs.reduce((s, r) => s + (r.transferSize || r.encodedBodySize || 0), 0) / 1024, kbT = rs.filter(r => r.name.includes('titere')).reduce((s, r) => s + (r.encodedBodySize || 0), 0) / 1024;
    const nav = performance.getEntriesByType('navigation')[0];
    return { base: Math.round(base), todo: Math.round(todo), kb: Math.round(kb), kbTitere: Math.round(kbT), dcl: Math.round(nav.domContentLoadedEventEnd) };
  })()`);
  res.carga = carga;
  ok(carga.base < 1500, `Carga: monos tecleando a los ${carga.base} ms (DOMContentLoaded ${carga.dcl} ms); todas las poses a los ${carga.todo} ms; ${carga.kb} KB en total, ${carga.kbTitere} KB del títere`);
  await c.eval(`RM.eventos.auto = false; RM.eventos.nextG = RM.eventos.nextQ = RM.eventos.nextTos = Infinity; RM.eventos.nextT = Infinity; localStorage.clear()`);
  await espera(600);
  R = await c.eval(`(() => { const r = RM.scene.cv.getBoundingClientRect(); return { x: r.left, y: r.top, k: r.width / 640 }; })()`);
  await shot('sala');

  const boton = async txt => c.eval(`(() => { const b = [...document.querySelectorAll('#prueba button')].find(b => b.textContent.trim() === ${JSON.stringify(txt)}); if (!b) return false; b.click(); return true; })()`);
  const inst = nombre => c.eval(`(() => { const i = RM.eventos.activos.filter(i => i.name === ${JSON.stringify(nombre)}).pop(); return i ? { ids: i.ids, golpe: i.golpe, t0: i.t0, end: i.end, escritor: i.escritor } : null; })()`);
  const centro = id => c.eval(`RM.scene.center(${id})`);
  const limpiar = async () => { await c.eval(`(() => { const now = performance.now(); for (const i of [...RM.eventos.activos]) RM.eventos._end(i, now); RM.eventos.dark = null; })()`); await espera(400); };
  const caso = n => !SOLO || SOLO.includes(n);
  const SIGUE = {
    walker: `(async () => { const { walkerPos } = await import('./js/eventos.js'); const w = RM.eventos.walkers[0]; if (!w) return null; const p = walkerPos(w, performance.now()); return { x: p.x, y: p.y - 10 }; })()`,
    jefe: `RM.scene.boss && { x: RM.scene.boss.x, y: RM.scene.boss.y - 12 }`,
  };
  const eventoMono = async (nombre, btn, tiempos, opts = {}) => {
    if (!caso(nombre)) return;
    await limpiar();
    if (opts.id != null) await c.eval(`RM.eventos.disparar(${JSON.stringify(nombre)}, performance.now(), { id: ${opts.id} })`); // un mono de adelante, para ver el detalle
    else if (!(await boton(btn))) { ok(false, `${nombre}: no está el botón «${btn}»`); return; }
    await espera(50);
    const i = await inst(opts.inst || nombre); if (!i) { ok(false, `${nombre}: no arrancó`); return; }
    const id = i.ids[0], p = await centro(id), base = opts.desde ? opts.desde(i) : await c.eval('performance.now()');
    for (const [n, t] of tiempos) {
      const falta = base + t - (await c.eval('performance.now()')); if (falta > 0) await espera(falta);
      const q = opts.sigue ? (await c.eval(SIGUE[opts.sigue])) || p : p; // el que camina o el jefe, si hay
      await shot(`${nombre}_${n}`, opts.sala ? null : alrededor(q.x, q.y, opts.w, opts.h));
    }
    ok(true, `${nombre}: ${tiempos.length} recortes (mono #${id + 1})`);
  };
  // ---- 2) eventos ----
  await eventoMono('dormido', 'Dormido', [['a', 800], ['b', 1700]], { id: 86 });
  await eventoMono('bostezo', 'Bostezo', [['a', 600], ['b', 1500], ['c', 2400]], { id: 66, w: 200, h: 110 });
  await eventoMono('tos', 'Tos', [['a', 200], ['b', 400]], { id: 90 });
  await eventoMono('grito', 'Grito+shhh', [['a', 300], ['b', 1200]], { id: 85, w: 200, h: 110 });
  await eventoMono('paignton', 'Paignton', [['a', -1500], ['b', -700], ['c', -300], ['d', 100], ['e', 450], ['f', 900], ['g', 3000]], { desde: i => i.golpe, id: 87 });
  // F10 (D50): el jefe agarra un teclado de la mesa de insumos y se lo lleva al que rompió el suyo
  if (caso('teclado')) {
    await limpiar(); await c.eval(`(async () => { const t0 = performance.now(); while (RM.scene.boss && performance.now() - t0 < 40000) await new Promise(r => setTimeout(r, 200)); })()`);
    await c.eval(`RM.eventos.disparar('paignton', performance.now(), { id: 81 })`);
    const vistos = new Set();
    for (let n = 0; n < 60; n++) {
      await espera(250);
      const b = await c.eval(`RM.scene.boss && { x: RM.scene.boss.x, y: RM.scene.boss.y - 12, a: RM.scene.boss.accion }`);
      const a = b && b.a; if (!a || vistos.has(a)) { if (vistos.has('reta')) break; continue; }
      vistos.add(a); await shot('teclado_' + vistos.size + '_' + a, alrededor(b.x, b.y, 150, 100));
    }
    ok(['agarra', 'lleva', 'da', 'reta'].every(a => vistos.has(a)), `teclado: el jefe agarra, lleva, da y reta (${[...vistos].join(', ')})`);
  }
  await eventoMono('critico', 'Aplauso', [['a', 400], ['b', 1600], ['c', 2600]], { sala: true });
  await eventoMono('bollo', 'Bollo', [['a', 300], ['b', 700]], { id: 93 });
  await eventoMono('resbalon', 'Resbalón', [['a', 800], ['b', 2500], ['c', 4500], ['d', 6500]], { id: 84, sigue: 'walker', w: 90, h: 70 });
  await eventoMono('apagon', 'Apagón', [['a', 1200]], { sala: true });
  await eventoMono('robo', 'Robo', [['a', 1000], ['b', 3000], ['c', 5000], ['d', 7000], ['e', 9000], ['f', 12000]], { id: 91, w: 160, h: 110 });
  if (caso('gritadera')) {
    await limpiar(); await boton('Sala'); await espera(11000); await shot('gritadera_sala'); ok(true, 'gritadera: sala entera');
  }
  if (caso('herramientas')) {
    await limpiar();
    const id = 92, p = await centro(id);
    await c.eval(`RM.tools.tool = 'banana'; RM.tools.apply(${id}, performance.now()); RM.tools.tool = null`);
    for (const [n, t] of [['a', 100], ['b', 500], ['c', 500], ['d', 500], ['e', 900]]) { await espera(t); await shot('banana_' + n, alrededor(p.x, p.y, 120, 90)); }
    const peels = await c.eval('RM.scene.peels.length'); ok(peels > 0, `banana: come y tira la cáscara (${peels} en el piso)`);
    await c.eval(`RM.tools.tool = 'molestar'; RM.tools.apply(${id - 1}, performance.now()); RM.tools.tool = null`);
    await espera(300); await shot('molestar_a', alrededor(p.x, p.y, 120, 90)); await espera(1500); await shot('molestar_b', alrededor(p.x, p.y, 120, 90));
    await c.eval('RM.tools.callBoss(performance.now())');
    for (const n of ['a', 'b', 'c', 'd', 'e', 'f']) { await espera(1300); const q = await c.eval(SIGUE.jefe); await shot('jefe_' + n, q && alrededor(q.x, q.y, 90, 70)); }
    ok(true, 'herramientas: banana, molestar, jefe');
  }
  if (caso('quijote')) {
    await limpiar();
    await c.eval(`(async () => { const t0 = performance.now(); while (RM.scene.boss && performance.now() - t0 < 40000) await new Promise(r => setTimeout(r, 200)); })()`); // el Quijote sale sin el jefe en la sala
    await boton('Quijote');
    for (let n = 0; n < 16; n++) { await espera(2500); const f = await c.eval(`(RM.eventos.activos.find(i => i.name === 'quijote') || {}).fase || 'fin'`); const q = await c.eval(SIGUE.jefe); await shot(`quijote_${String(n).padStart(2, '0')}_${f}`, q && alrededor(q.x, q.y, 140, 100)); if (f === 'fin') break; }
    ok(true, 'quijote');
  }
  ok(c.errores.length === 0, 'Consola limpia' + (c.errores.length ? ': ' + c.errores.slice(0, 3).join(' | ') : ''));
} finally { await c.cerrar(); }
writeFileSync(path.join(OUT, 'resultado.json'), JSON.stringify(res, null, 1));
console.log(fallos ? `${fallos} FALLAS` : 'Todo OK');
process.exit(fallos ? 1 : 0);
