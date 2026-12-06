// F10 (D49): perfil de la gritadera de sala entera: tiempo de render por cuadro y cuadros del títere escalados por
// cuadro de pantalla (los que no estaban en la caché).  node tools/perfil_sala.mjs   (con node tools/serve.mjs andando)
import { abrirChrome } from './cdp.mjs';
const URL = process.env.URL || 'http://localhost:8138/';
const c = await abrirChrome({ port: 9391, w: 1280, h: 720, dpr: 1 });
try {
  await c.ir(URL, 2500);
  await c.eval(`(async () => { for (let i = 0; i < 50 && !window.RM; i++) await new Promise(r => setTimeout(r, 100)); const TA = await import('./js/titere_arte.js'); await TA.TIT.cargado;
    // espera a que termine el precalentado de cuadros escalados (en la página real hay minutos antes de la gritadera)
    for (let i = 0; i < 200 && TA.precalentando?.(); i++) await new Promise(r => setTimeout(r, 50)); })()`);
  await c.eval(`RM.eventos.auto = false; RM.eventos.nextG = RM.eventos.nextQ = Infinity`);
  await c.sleep(800);
  const r = await c.eval(`(async () => {
    const TA = await import('./js/titere_arte.js'), sc = RM.scene, orig = sc.render.bind(sc), m = [];
    sc.render = now => { const t = performance.now(); orig(now); m.push({ ms: performance.now() - t, nuevos: TA.PRESUPUESTO ? TA.PRESUPUESTO.porCuadro - TA.PRESUPUESTO.quedan : 0 }); };
    RM.eventos.disparar('gritadera', performance.now(), { nivel: 'sala' });
    const t0 = performance.now(), gaps = []; let last = t0;
    while (performance.now() - t0 < 9000) { await new Promise(r => requestAnimationFrame(r)); const t = performance.now(); gaps.push(t - last); last = t; }
    sc.render = orig;
    const s = m.map(x => x.ms).sort((a, b) => b - a), g = gaps.sort((a, b) => b - a);
    return { n: m.length, renderMax: s.slice(0, 8).map(x => +x.toFixed(1)), renderMed: +s[s.length >> 1].toFixed(2), nuevos: m.reduce((a, x) => a + (x.nuevos || 0), 0), conNuevos: m.filter(x => x.nuevos).length, peoresGaps: g.slice(0, 10).map(x => +x.toFixed(1)), memoria: TA.memoria?.() };
  })()`);
  console.log(JSON.stringify(r));
} finally { await c.cerrar(); }
