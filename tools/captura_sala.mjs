// F13: captura de la sala para comparar antes/después a simple vista (1366×768, eventos al azar apagados, un mono
// dormido para que se vea el tinte, 25 s de letras).   node tools/captura_sala.mjs salida.png
import { abrirChrome } from './cdp.mjs';
import { writeFileSync } from 'node:fs';
const c = await abrirChrome({ port: 9470, w: 1366, h: 768 });
try {
  await c.ir((process.env.URL || 'http://localhost:8138/'), 3000);
  await c.eval(`(async () => { for (let i = 0; i < 100 && !window.RM; i++) await new Promise(r => setTimeout(r, 100));
    RM.eventos.auto = false; RM.eventos.nextG = RM.eventos.nextQ = Infinity; RM.eventos.disparar('dormido', performance.now()); return true; })()`);
  await c.sleep(25000);
  writeFileSync(process.argv[2], await c.captura());
  console.log('ok', c.errores.slice(0, 3));
} finally { await c.cerrar(); }
