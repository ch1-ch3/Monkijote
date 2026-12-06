// F12: el jefe se resbala, en el navegador. Con la pantalla grande llena (?medir), dispara el evento con su botón de
// «Probar eventos» y (A) saca capturas del ciclo (cae, ruge, lo echa, entra el nuevo) y revisa que eche al dueño, o
// (B) mide los fps de cada cuadro mientras dura el evento, sin capturas.
//   node tools/verificar_f12.mjs capturas [carpeta]     ·     node tools/verificar_f12.mjs fps
// (con node tools/serve.mjs andando; ANCHO, ALTO y DPR por variables de entorno: 1536 695 1.25 por defecto)
import { abrirChrome } from './cdp.mjs';
import { writeFileSync } from 'node:fs';
const modo = process.argv[2] || 'capturas', dir = process.argv[3] || 'entregables';
const W = +(process.env.ANCHO || 1536), H = +(process.env.ALTO || 695), DPR = +(process.env.DPR || 1.25);
const c = await abrirChrome({ port: 9500 + Math.floor(Math.random() * 50), w: W, h: H, dpr: DPR, headless: false });
const out = { modo, ventana: `${W}x${H}@${DPR}` };
try {
  await c.ir((process.env.URL || 'http://localhost:8138/') + '?medir&prueba=1', 3000);
  await c.eval(`(async () => { for (let i = 0; i < 100 && !window.RM; i++) await new Promise(r => setTimeout(r, 100)); RM.eventos.auto = false; return true; })()`);
  // el puntero real puede quedar sobre la ventana: el hover congela la pantalla grande y falsea los fps
  await c.eval(`addEventListener('mousemove', e => e.stopPropagation(), true); document.getElementById('scene').dispatchEvent(new MouseEvent('mouseleave')); true`);
  // espera a que la pantalla grande esté llena (el medidor arranca solo entonces)
  for (let i = 0; i < 600; i++) { if (await c.eval(`RM.medidor.lleno() >= 1`)) break; await c.sleep(1000); }
  out.llena = await c.eval(`RM.medidor.lleno()`);
  // el botón de la botonera (sin cáscaras con dueño: primero un mono come una banana y la tira)
  out.boton = await c.eval(`(() => { const t = document.querySelector('#prueba .pr-tit'); if (document.querySelector('#prueba.pr-cerrado')) t.click();
    const b = document.querySelector('#prueba button[data-ev="resbalonJefe"]'); if (!b) return false; b.click(); return true; })()`);
  if (modo === 'fps') {
    out.fps = await c.eval(`(async () => {
      const ev = RM.eventos, t0 = performance.now(), gaps = [], porFase = {}; let last = t0, inst = null;
      while (performance.now() - t0 < 90000) {
        await new Promise(r => requestAnimationFrame(r)); const n = performance.now(), g = n - last; last = n; gaps.push(g);
        inst = inst || ev.activo('resbalonJefe'); const f = inst ? inst.fase : 'banana'; (porFase[f] = porFase[f] || []).push(g);
        if (inst && inst.done) break;
      }
      const res = a => { const s = [...a].sort((x, y) => y - x), tot = a.reduce((x, y) => x + y, 0); return { cuadros: a.length, s: +(tot / 1000).toFixed(1), prom: +(a.length / (tot / 1000)).toFixed(1), min: +(1000 / s[0]).toFixed(1), p1: +(1000 / s[Math.floor(s.length * 0.01)]).toFixed(1) }; };
      const fases = {}; for (const [k, a] of Object.entries(porFase)) fases[k] = res(a);
      return { todo: res(gaps), fases, termino: !!inst?.done, dueno: inst?.dueno, celdas: RM.screen.rows * RM.screen.cols, letras: RM.engine.count };
    })()`);
  } else {
    const fotos = [['cae', 700, 'cae'], ['ruge', 600, 'ruge'], ['pillado', 500, 'echa'], ['sale', 350, 'sale'], ['entra', 450, 'entra']];
    const info = [];
    for (const [fase, ms, nombre] of fotos) {
      const r = await c.eval(`(async () => { const t0 = performance.now(); while (performance.now() - t0 < 90000) { const i = RM.eventos.activo('resbalonJefe'); if (i && i.fase === '${fase}') break; await new Promise(r => setTimeout(r, 50)); }
        await new Promise(r => setTimeout(r, ${ms})); const i = RM.eventos.activo('resbalonJefe'), b = RM.scene.boss;
        return { fase: i?.fase, dueno: i?.dueno, jefe: b && { x: Math.round(b.x), y: Math.round(b.y), accion: b.accion, lleva: b.lleva }, globos: RM.eventos.bubbles.map(x => x.text) }; })()`);
      info.push({ foto: nombre, ...r });
      writeFileSync(`${dir}/F12_${nombre}.png`, await c.captura());
    }
    // espera a que se siente el nuevo y revisa: echó al dueño de la cáscara pisada y el lugar quedó con otro pelaje
    out.fin = await c.eval(`(async () => { const ev = RM.eventos; let i = null; const t0 = performance.now();
      while (performance.now() - t0 < 60000) { i = [...ev.activos].find(x => x.name === 'resbalonJefe') || i; if (!ev.activo('resbalonJefe')) break; await new Promise(r => setTimeout(r, 100)); }
      return true; })()`);
    await c.sleep(600);
    writeFileSync(`${dir}/F12_nuevo.png`, await c.captura());
    const dueno = info.find(x => x.dueno != null)?.dueno;
    out.revision = await c.eval(`(() => { const ev = RM.eventos, id = ${dueno ?? -1};
      return { dueno: id, pelaje: RM.scene.slots[id]?.variant, guardado: JSON.parse(localStorage.getItem('randomMonkeys.ui') || '{}').pelajes?.[id] ?? null,
        bitacora: ev.log.slice(-9).map(l => l.text), cascarasDelEchado: RM.scene.peels.filter(p => p.dueno === id).length }; })()`);
    out.info = info;
    // los otros eventos siguen andando (con sus botones)
    out.otros = await c.eval(`(async () => { const r = {}; for (const n of ['quijote', 'resbalon', 'antojo', 'barrendero']) {
      const b = document.querySelector('#prueba button[data-ev="' + n + '"]'); b.click(); await new Promise(r => setTimeout(r, 400));
      r[n] = RM.eventos.activos.some(i => i.name === n); } return r; })()`);
    await c.sleep(6000);
    writeFileSync(`${dir}/F12_otros.png`, await c.captura());
  }
  out.errores = c.errores.slice(0, 10);
  console.log(JSON.stringify(out, null, 1));
} finally { await c.cerrar(); }
