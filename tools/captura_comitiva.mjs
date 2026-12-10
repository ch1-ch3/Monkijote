// F18b: capturas de la comitiva y de la reacción de la sala (Chrome sin ventana, con una partida de prueba propia: no
// toca la partida guardada de nadie). Eventos al azar apagados; los paseos se disparan a mano, de a uno.
//   URL=http://localhost:8139/ node tools/captura_comitiva.mjs carpeta
// Deja en la carpeta, para cada rango, la sala entera y un zoom en el momento justo: capataz (vigila y los de alrededor
// se hacen los apurados), mayordomo (con sus 2 capataces; la fila se endereza), virrey (con 2 mayordomos y 2 guardias,
// caminando; la sala de pie y el jefe en la reverencia).
import { abrirChrome } from './cdp.mjs';
import { writeFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';
const DIR = process.argv[2] || 'progreso/comitiva', URL = process.env.URL || 'http://localhost:8138/';
mkdirSync(DIR, { recursive: true });
const c = await abrirChrome({ port: 9472, w: 1366, h: 768 });
const guardar = (n, b) => { writeFileSync(path.join(DIR, n), b); console.log('  ', n); };
try {
  await c.ir(URL, 2500);
  await c.eval(`(async () => {
    const G = await import('./js/incremental/granja.js'), p = G.nuevaPartida();
    Object.assign(p.sec.plata.monos, { chimpance: 70, mandril: 12, capuchino: 10, macaco: 8 });
    Object.assign(p, { capataz: 3, capCompras: 3, gerente: 2, gerCompras: 2, virrey: 1, plata: 1e13 });
    localStorage.setItem('monkijote.incremental.v1', JSON.stringify({ p, diario: [], gags: {}, guardado: Date.now() }));
    const K = await import('./js/incremental/cartel.js'); for (const id of Object.keys(K.CARTELES)) K.marcarVisto(localStorage, id);
    return true; })()`);
  await c.ir(URL, 4000);
  await c.eval(`(async () => { for (let i = 0; i < 100 && !(window.RM && RM.granja); i++) await new Promise(r => setTimeout(r, 100));
    RM.eventos.auto = false; RM.eventos.nextG = RM.eventos.nextQ = RM.eventos.nextD = RM.eventos.nextTos = Infinity;
    const { TIT } = await import('./js/titere_arte.js'); await TIT.cargado;
    RM.granja.sala.prox = { capataz: Infinity, mayordomo: Infinity, virrey: Infinity };
    return true; })()`);
  await c.sleep(8000);
  // un punto de la pantalla (px CSS) desde uno lógico de la sala
  const css = q => c.eval(`(() => { const b = RM.scene.cv.getBoundingClientRect(), k = b.width / 640; return { x: b.left + ${q.x} * k, y: b.top + ${q.y} * k }; })()`);
  const zoom = async (n, q, w = 300, h = 240) => { const d = await css(q);
    guardar(n, await c.captura({ x: Math.max(0, d.x - w / 2), y: Math.max(0, d.y - h * 0.7), width: w, height: h, scale: 2 })); };
  // dispara un paseo y devuelve los instantes que importan (ms de performance.now) y el punto de la parada
  const disparar = r => c.eval(`(async () => { const { walkerPos } = await import('./js/eventos.js'); const now = performance.now(); RM.granja.sala.paseo('${r}', now); RM.granja.sala.prox['${r}'] = Infinity;
    const i = RM.eventos.activos.find(x => x.name === '${r}'); if (!i) return null; const w = i.w, q = w.pausas[0], para = walkerPos(w, w.t0 + q.at + 10);
    return { t0: w.t0, para: w.t0 + q.at, fin: w.end, x: para.x, y: para.y, jefe: i.jefe ? i.jefe.llega : null, mono: i.mono ?? null }; })()`);
  const hasta = async t => { const now = await c.eval('performance.now()'); if (t > now) await c.sleep(t - now); };
  const esperarFin = async () => { for (let i = 0; i < 120; i++) { if (!(await c.eval(`RM.eventos.walkers.some(w => w.recluta) || !!RM.scene.boss`))) return; await c.sleep(1000); } };

  const cp = await disparar('capataz'); console.log('capataz', !!cp);
  await hasta(cp.para + 1400); guardar('capataz.png', await c.captura()); await zoom('capataz_zoom.png', cp, 380, 260);
  await esperarFin();
  const my = await disparar('mayordomo'); console.log('mayordomo', !!my);
  await hasta(my.para - 2500); guardar('mayordomo_llega.png', await c.captura());
  await hasta(my.para + 1200); guardar('mayordomo.png', await c.captura()); await zoom('mayordomo_zoom.png', my, 420, 280);
  await esperarFin();
  const vr = await disparar('virrey'); console.log('virrey', !!vr, 'jefe', vr?.jefe);
  await hasta(vr.t0 + 6000); guardar('virrey_entra.png', await c.captura());
  await hasta((vr.jefe ?? vr.para) + 700); guardar('virrey.png', await c.captura()); await zoom('virrey_zoom.png', vr, 360, 300);
  await hasta(vr.para + 9000); guardar('virrey_vuelta.png', await c.captura());
  console.log('errores:', c.errores.slice(0, 5));
} finally { await c.cerrar(); }
