// Captura de la interfaz para revisar el estilo de textos, globos, pantalla y paneles (Chrome sin ventana, 1280×720):
//   node tools/serve.mjs   y después   node tools/captura_ui.mjs [carpeta]
// Dispara algunos eventos con globos, abre La ley y la Bitácora y guarda capturas en entregables/UI_*.png (o la carpeta).
import { writeFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { abrirChrome } from './cdp.mjs';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = process.argv[2] ? path.resolve(process.argv[2]) : path.join(root, 'entregables');
mkdirSync(OUT, { recursive: true });
const c = await abrirChrome({ port: 9377, w: 1280, h: 720, dpr: 1 });
const shot = async (name, clip) => { writeFileSync(path.join(OUT, name), await c.captura(clip)); console.log('guardada', name); };
try {
  await c.ir('http://localhost:8138/?prueba=0', 2500);
  await c.eval(`(async () => { for (let i = 0; i < 50 && !window.RM; i++) await new Promise(r => setTimeout(r, 100)); })()`);
  await c.eval(`(async () => { const T = (await import('./js/titere_arte.js')).TIT; for (let i = 0; i < 80 && !(T.listo && T.n >= 5); i++) await new Promise(r => setTimeout(r, 100)); })()`);
  await c.eval(`(async () => { const ev = RM.eventos; ev.auto = false; ev.nextG = ev.nextQ = Infinity; const n = performance.now();
    ev.disparar('grito', n); ev.disparar('dormido', n); ev.disparar('avion', n, { id: 96 }); ev.disparar('papel', n, { id: 60 }); ev.disparar('paignton', n);
    for (const w of ['MONO', 'BANANA', 'SALA', 'TECLA']) {} await new Promise(r => setTimeout(r, 1800)); })()`);
  await shot('UI_sala.png');
  await shot('UI_pantalla.png', { x: 0, y: 0, width: 960, height: 260, scale: 2 });
  await shot('UI_globos.png', { x: 380, y: 180, width: 520, height: 300, scale: 2 });
  await c.eval(`document.querySelectorAll('.tab')[0].click()`); await new Promise(r => setTimeout(r, 600));
  await shot('UI_ley.png', { x: 780, y: 0, width: 500, height: 720, scale: 1.5 });
  await c.eval(`document.querySelectorAll('.tab')[2].click()`); await new Promise(r => setTimeout(r, 600));
  await shot('UI_bitacora.png', { x: 780, y: 0, width: 500, height: 720, scale: 1.5 });
  await c.eval(`document.querySelectorAll('.tab')[1].click()`); await new Promise(r => setTimeout(r, 600));
  await shot('UI_palabras.png', { x: 780, y: 0, width: 500, height: 720, scale: 1.5 });
  await c.eval(`document.querySelectorAll('.tab')[3].click()`); await new Promise(r => setTimeout(r, 600));
  await shot('UI_creditos.png', { x: 780, y: 0, width: 500, height: 720, scale: 1.5 });
  await shot('UI_barra.png', { x: 0, y: 660, width: 1280, height: 60, scale: 2 });
} finally { await c.cerrar(); }
