// F13: sondeo de dónde se va el tiempo cuando el JS ya es rápido (GPU / composición): con la pantalla llena, mide 5 s
// de fps con partes del dibujo apagadas a propósito (solo para medir; la página no cambia).
//   node tools/sondear_fps.mjs 1920 1080 1
import { abrirChrome } from './cdp.mjs';
const [w = 1920, h = 1080, dpr = 1] = process.argv.slice(2).map(Number);
const c = await abrirChrome({ port: 9520 + Math.floor(Math.random() * 50), w, h, dpr, headless: false });
try {
  await c.ir(process.env.URL || 'http://localhost:8138/', 3000);
  await c.eval(`(async () => { for (let i = 0; i < 100 && !window.RM; i++) await new Promise(r => setTimeout(r, 100));
    addEventListener('mousemove', e => e.stopPropagation(), true); document.getElementById('scene').dispatchEvent(new MouseEvent('mouseleave'));
    while (RM.engine.count < (RM.screen.rows - 1) * RM.screen.cols) await new Promise(r => setTimeout(r, 500)); return true; })()`);
  const casos = process.env.CASOS ? process.env.CASOS.split(',') : ['normal', 'sinTexto', 'sinSala', 'nada', 'normal'];
  const out = {};
  for (const caso of casos) {
    out[caso + (out[caso] ? '2' : '')] = await c.eval(`(async () => {
      const sc = RM.scene, oR = sc.render, oT = sc.renderText;
      const caso = '${caso}';
      if (caso === 'sinTexto' || caso === 'nada') sc.renderText = () => {};
      if (caso === 'sinSala') sc.render = function (n) { this.renderText(n); };
      if (caso === 'nada') sc.render = () => {};
      await new Promise(r => setTimeout(r, 500));
      const t0 = performance.now(); let n = 0, js = 0;
      while (performance.now() - t0 < 5000) { await new Promise(r => requestAnimationFrame(r)); n++; }
      sc.render = oR; sc.renderText = oT;
      return +(n / ((performance.now() - t0) / 1000)).toFixed(1);
    })()`);
  }
  console.log(JSON.stringify({ ventana: `${w}x${h}@${dpr}`, ...out }));
} finally { await c.cerrar(); }
