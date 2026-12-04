// Verificación de la F10 (arte de Gemini) en Chrome (CDP, sin ventana), a 1280×720 con densidad 1 y 2:
//   node tools/serve.mjs   y después   node tools/verificar_f10.mjs
// El arte carga; la escena se dibuja en píxeles reales; el jefe cambia de tamaño sin saltos (muestras cada ~16 ms);
// fps con el jefe caminando y con la gritadera de sala entera; consola limpia.
// Guarda entregables/F10_sala.png, F10_sala_2x_detalle.png, F10_jefe_*.png y progreso/F10_navegador.json.
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { abrirChrome } from './cdp.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const URL = process.env.URL || 'http://localhost:8138/';
let fallos = 0; const out = {};
const ok = (cond, msg) => { console.log((cond ? 'OK   ' : 'FALLA') + ' ' + msg); if (!cond) fallos++; };

for (const dpr of [1, 2]) {
  const c = await abrirChrome({ port: 9360 + dpr, w: 1280, h: 720, dpr });
  const shot = async (name, clip) => { writeFileSync(path.join(root, 'entregables', name), await c.captura(clip)); console.log('guardada', name); };
  try {
    await c.ir(URL, 2500);
    await c.eval(`(async () => { for (let i = 0; i < 50 && !window.RM; i++) await new Promise(r => setTimeout(r, 100)); })()`);
    await c.eval(`localStorage.clear()`);
    const listo = await c.eval(`(async () => { const A = (await import('./js/arte.js')).ARTE; for (let i = 0; i < 60 && !A.listo; i++) await new Promise(r => setTimeout(r, 100)); return A.listo; })()`);
    ok(listo, `[${dpr}x] El arte cargó`);
    const tam = await c.eval(`({ w: RM.scene.cv.width, h: RM.scene.cv.height, css: RM.scene.cv.getBoundingClientRect().width, dpr: devicePixelRatio })`);
    ok(Math.abs(tam.w - tam.css * tam.dpr) <= 1, `[${dpr}x] Escena en píxeles reales: lienzo ${tam.w}×${tam.h} para ${tam.css} px CSS`);
    await c.eval(`RM.eventos.auto = false; RM.eventos.nextG = RM.eventos.nextQ = Infinity`);
    await c.sleep(800);
    if (dpr === 1) await shot('F10_sala.png');
    else await shot('F10_sala_2x_detalle.png', { x: 0, y: 330, width: 640, height: 390, scale: 1 });
    // el jefe: tamaño por cuadro mientras recorre el pasillo
    const r = await c.eval(`(async () => {
      const { kSuave } = await import('./js/scene.js');
      RM.tools.callBoss(performance.now());
      const m = []; const t0 = performance.now();
      while (performance.now() - t0 < 6000) { await new Promise(r => requestAnimationFrame(r)); const b = RM.scene.boss; if (b) m.push({ t: performance.now() - t0, y: b.y, k: kSuave(b.y), kv: b.k }); }
      let salto = 0, saltoViejo = 0;
      for (let i = 1; i < m.length; i++) { salto = Math.max(salto, Math.abs(m[i].k / m[i - 1].k - 1)); saltoViejo = Math.max(saltoViejo, Math.abs(m[i].kv / m[i - 1].kv - 1)); }
      return { n: m.length, salto, saltoViejo, ymin: Math.min(...m.map(x => x.y)), ymax: Math.max(...m.map(x => x.y)) };
    })()`);
    ok(r.n > 100 && r.salto < 0.03, `[${dpr}x] Jefe: ${r.n} cuadros, y ${r.ymin.toFixed(0)}–${r.ymax.toFixed(0)}; mayor cambio de tamaño entre cuadros ${(r.salto * 100).toFixed(2)} % (con las filas era ${(r.saltoViejo * 100).toFixed(0)} %)`);
    out['jefe' + dpr] = r;
    if (dpr === 1) {
      await c.eval(`(async () => { const t0 = performance.now(); while (performance.now() - t0 < 15000 && !(RM.scene.boss && RM.scene.boss.y > 200)) await new Promise(r => setTimeout(r, 30)); })()`);
      const b = await c.eval(`RM.scene.boss && { x: RM.scene.boss.x, y: RM.scene.boss.y }`);
      if (b) await shot('F10_jefe.png', { x: Math.max(0, b.x * 2 - 200), y: Math.max(0, b.y * 2 - 220), width: 400, height: 260, scale: 1 });
      const fps = await c.eval(`(async () => RM.debug.measure(5000))()`);
      ok(fps.avg >= 50, `[${dpr}x] Fps con el jefe: ${fps.avg.toFixed(1)} promedio, 1 % peor ${fps.p1.toFixed(1)}`);
      await c.eval(`RM.eventos.disparar('gritadera', performance.now(), { nivel: 'sala' })`);
      await c.sleep(4000);
      const fps2 = await c.eval(`(async () => RM.debug.measure(5000))()`);
      ok(fps2.avg >= 50, `[${dpr}x] Fps con la gritadera de sala entera: ${fps2.avg.toFixed(1)} promedio, 1 % peor ${fps2.p1.toFixed(1)}`);
      await shot('F10_gritadera.png');
      out.fps = { jefe: fps, gritadera: fps2 };
    } else {
      const fps = await c.eval(`(async () => RM.debug.measure(5000))()`);
      ok(fps.avg >= 50, `[${dpr}x] Fps (2560×1440 reales): ${fps.avg.toFixed(1)} promedio, 1 % peor ${fps.p1.toFixed(1)}`);
      out.fps2x = fps;
    }
    ok(c.errores.length === 0, `[${dpr}x] Consola limpia` + (c.errores.length ? ': ' + c.errores.slice(0, 3).join(' | ') : ''));
  } finally { await c.cerrar(); }
}
writeFileSync(path.join(root, 'progreso', 'F10_navegador.json'), JSON.stringify(out, null, 1));
console.log(fallos ? `${fallos} FALLAS` : 'Todo OK');
process.exit(fallos ? 1 : 0);
