// F13: mide fps con ?medir (pantalla grande llena, 60 s) en Chrome con ventana (usa la GPU), y después 10 s de
// desglose del render por parte (pantalla grande, resto de la capa de texto, sala).
//   node tools/medir_fps.mjs 1366 768 1      (ancho alto dpr; con node tools/serve.mjs andando; VISTA=1: con la vista grande abierta)
import { abrirChrome } from './cdp.mjs';
const [w = 1366, h = 768, dpr = 1] = process.argv.slice(2).map(Number);
const URL = (process.env.URL || 'http://localhost:8138/') + '?medir';
const c = await abrirChrome({ port: 9400 + Math.floor(Math.random() * 50), w, h, dpr, headless: false });
try {
  await c.ir(URL, 3000);
  await c.eval(`(async () => { for (let i = 0; i < 100 && !window.RM; i++) await new Promise(r => setTimeout(r, 100)); })()`);
  // el puntero real puede quedar sobre la ventana: el hover congela la pantalla grande y la medición no vale
  await c.eval(`addEventListener('mousemove', e => e.stopPropagation(), true); document.getElementById('scene').dispatchEvent(new MouseEvent('mouseleave')); if (${!!process.env.VISTA}) RM.vista.abrir(); true`);
  // espera el resultado del medidor (espera a que se llene + 60 s)
  let r = null;
  for (let i = 0; i < 400 && !r; i++) { await c.sleep(1000); r = await c.eval(`RM.medidor.resultado || null`); }
  // desglose: 10 s envolviendo las partes del cuadro
  const p = await c.eval(`(async () => {
    const sc = RM.scene, scr = RM.screen, t = { update: [], texto: [], sala: [], cuadro: [], vista: [] }, V = RM.vista, oV = V.cuadro.bind(V);
    V.cuadro = (...a) => { const t0 = performance.now(); oV(...a); t.vista.push(performance.now() - t0); };
    const oU = scr.update.bind(scr), oT = sc.renderText.bind(sc), oR = sc.render.bind(sc);
    scr.update = (...a) => { const t0 = performance.now(); const v = oU(...a); t.update.push(performance.now() - t0); return v; };
    sc.renderText = n => { const t0 = performance.now(); oT(n); t.texto.push(performance.now() - t0); };
    sc.render = n => { const t0 = performance.now(); oR(n); t.cuadro.push(performance.now() - t0); };
    const t0 = performance.now(), gaps = []; let last = t0;
    while (performance.now() - t0 < 10000) { await new Promise(r => requestAnimationFrame(r)); const n = performance.now(); gaps.push(n - last); last = n; }
    scr.update = oU; sc.renderText = oT; sc.render = oR; V.cuadro = oV;
    const med = a => { const s = [...a].sort((x, y) => x - y); return +s[s.length >> 1].toFixed(2); };
    const avg = a => +(a.reduce((x, y) => x + y, 0) / a.length).toFixed(2);
    t.sala = t.cuadro.map((x, i) => x - (t.texto[i] || 0));
    const out = {}; for (const k of ['update', 'texto', 'sala', 'cuadro', 'vista']) out[k] = { med: med(t[k]), prom: avg(t[k]), max: +Math.max(...t[k]).toFixed(1) };
    out.fps10s = +(gaps.length / ((last - t0) / 1000)).toFixed(1); out.letras = RM.engine.count; out.celdas = scr.rows * scr.cols;
    return out;
  })()`);
  console.log(JSON.stringify({ ventana: `${w}x${h}@${dpr}`, vista: !!process.env.VISTA, medidor: r && { avg: +r.avg.toFixed(1), min: +r.min.toFixed(1), p1: +r.p1.toFixed(1), frames: r.frames, k: r.k, hud: r.hudW + 'x' + r.hudH, oculto: r.oculto }, perfil: p, errores: c.errores.slice(0, 5) }));
} finally { await c.cerrar(); }
