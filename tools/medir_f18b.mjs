// F18b: ¿cuánto cuestan los paseos de los reclutadores? Mide fps (el medidor de ?medir: espera que se llene la pantalla
// grande y mide 60 s) en el mismo Chrome, con la misma partida de prueba (100 sentados, 3 capataces, 2 mayordomos,
// 1 virrey) y la pestaña Granja abierta: A) sin paseos; B) con los tres paseando todo el tiempo (apenas termina uno,
// sale de nuevo: mucho más seguido que en el juego). Eventos al azar apagados en los dos.
//   URL=http://localhost:8139/ node tools/medir_f18b.mjs [ancho alto dpr] [--ventana]
import { abrirChrome } from './cdp.mjs';
const args = process.argv.slice(2), [w = 1366, h = 768, dpr = 1] = args.filter(x => !x.startsWith('--')).map(Number);
const URL = process.env.URL || 'http://localhost:8138/', ventana = args.includes('--ventana');
const c = await abrirChrome({ port: 9480 + Math.floor(Math.random() * 20), w, h, dpr, headless: !ventana });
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
  await c.eval(`(async () => { for (let i = 0; i < 100 && !(window.RM && RM.granja && RM.medidor); i++) await new Promise(r => setTimeout(r, 100));
    addEventListener('mousemove', e => e.stopPropagation(), true); document.getElementById('scene').dispatchEvent(new MouseEvent('mouseleave'));
    RM.eventos.auto = false; RM.eventos.nextG = RM.eventos.nextQ = RM.eventos.nextD = RM.eventos.nextTos = Infinity;
    const { TIT } = await import('./js/titere_arte.js'); await TIT.cargado;
    [...document.querySelectorAll('button')].find(b => b.textContent.trim() === 'Granja')?.click(); // la pestaña Granja abierta
    RM.granja.sala.prox = { capataz: Infinity, mayordomo: Infinity, virrey: Infinity };
    return true; })()`);
  await c.sleep(8000);
  const medir = async () => { await c.eval(`RM.medidor.resultado = null; RM.medidor.medir(); true`); let r = null;
    for (let i = 0; i < 400 && !r; i++) { await c.sleep(1000); r = await c.eval(`RM.medidor.resultado || null`); } return r; };
  const res = {};
  res.sinPaseos = await medir();
  await c.eval(`window._paseos = setInterval(() => { for (const r of ['capataz', 'mayordomo', 'virrey']) RM.granja.sala.paseo(r); }, 500); true`);
  res.conPaseos = await medir();
  res.vistos = await c.eval(`RM.eventos.historial.filter(x => ['capataz','mayordomo','virrey'].includes(x.name)).length`);
  const f = r => (r ? `${r.avg.toFixed(1)} fps (mín ${r.min.toFixed(1)}, p1 ${r.p1.toFixed(1)}, ${r.frames} cuadros)` : "sin dato");
  console.log(JSON.stringify(res, null, 1));
  console.log('sin paseos:', f(res.sinPaseos), '· con paseos:', f(res.conPaseos), '· paseos durante la medición:', res.vistos, '· errores:', c.errores.slice(0, 3));
} finally { await c.cerrar(); }
