// F18b: capturas de capataz, mayordomo y virrey paseando por la sala (Chrome sin ventana, con una partida de prueba
// propia: no toca la partida guardada de nadie). Eventos al azar apagados; los paseos se disparan a mano.
//   URL=http://localhost:8139/ node tools/captura_f18b.mjs carpeta
// Deja en la carpeta: juntos_<s>.png (los tres a la vez) y <rango>_<s>.png (cada uno solo), sala entera y un zoom
// alrededor del reclutador (_zoom).
import { abrirChrome } from './cdp.mjs';
import { writeFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';
const DIR = process.argv[2] || 'progreso/f18b_capturas', URL = process.env.URL || 'http://localhost:8138/';
mkdirSync(DIR, { recursive: true });
const c = await abrirChrome({ port: 9471, w: 1366, h: 768 });
const guardar = (n, b) => { writeFileSync(path.join(DIR, n), b); console.log('  ', n); };
try {
  await c.ir(URL, 2500);
  // la partida de prueba: 100 monos sentados (para que haya quién aplauda), 3 capataces, 2 mayordomos y 1 virrey
  await c.eval(`(async () => {
    const G = await import('./js/incremental/granja.js'), p = G.nuevaPartida();
    Object.assign(p.sec.plata.monos, { chimpance: 70, mandril: 12, capuchino: 10, macaco: 8 });
    Object.assign(p, { capataz: 3, capCompras: 3, gerente: 2, gerCompras: 2, virrey: 1, plata: 1e13 });
    localStorage.setItem('monkijote.incremental.v1', JSON.stringify({ p, diario: [], gags: {}, guardado: Date.now() }));
    const K = await import('./js/incremental/cartel.js'); for (const id of Object.keys(K.CARTELES)) K.marcarVisto(localStorage, id); // sin carteles de primera vez
    return true; })()`);
  await c.ir(URL, 4000);
  await c.eval(`(async () => { for (let i = 0; i < 100 && !(window.RM && RM.granja); i++) await new Promise(r => setTimeout(r, 100));
    RM.eventos.auto = false; RM.eventos.nextG = RM.eventos.nextQ = RM.eventos.nextD = RM.eventos.nextTos = Infinity;
    const { TIT } = await import('./js/titere_arte.js'); await TIT.cargado;
    RM.granja.sala.prox = { capataz: Infinity, mayordomo: Infinity, virrey: Infinity }; // solo los que se disparan acá
    return true; })()`);
  await c.sleep(8000); // que se sienten todos
  // dónde está un caminante en la pantalla (px CSS), para el zoom
  const donde = r => c.eval(`(async () => { const { walkerPos } = await import('./js/eventos.js'); const w = RM.eventos.walkers.find(x => x.recluta === '${r}'); if (!w) return null;
    const p = walkerPos(w, performance.now()), b = RM.scene.cv.getBoundingClientRect(), k = b.width / 640; return { x: b.left + p.x * k, y: b.top + p.y * k, k }; })()`);
  const zoom = async (n, r) => { const d = await donde(r); if (!d) return; const w = 260, h = 260;
    guardar(n, await c.captura({ x: Math.max(0, d.x - w / 2), y: Math.max(0, d.y - h * 0.8), width: w, height: h, scale: 2 })); };
  const disparar = rs => c.eval(`(() => { const now = performance.now(); return ${JSON.stringify(rs)}.map(r => !!RM.granja.sala.paseo(r, now)); })()`);
  const esperarFin = async () => { for (let i = 0; i < 120; i++) { if (!(await c.eval(`RM.eventos.walkers.some(w => w.recluta)`))) return; await c.sleep(1000); } };

  console.log('juntos', await disparar(['virrey', 'mayordomo', 'capataz']));
  for (const s of [5, 9, 13]) { await c.sleep(s === 5 ? 5000 : 4000); guardar(`juntos_${s}.png`, await c.captura()); }
  await esperarFin();
  for (const [r, tiempos] of [['capataz', [4, 8, 11]], ['mayordomo', [6, 12, 18]], ['virrey', [8, 14, 20, 26]]]) {
    console.log(r, await disparar([r]));
    let t = 0;
    for (const s of tiempos) { await c.sleep((s - t) * 1000); t = s; guardar(`${r}_${s}.png`, await c.captura()); await zoom(`${r}_${s}_zoom.png`, r); }
    await esperarFin();
  }
  console.log('errores:', c.errores.slice(0, 5));
} finally { await c.cerrar(); }
