// F13: revisión en el navegador después del dibujo incremental: botonera (Quijote con el botón), D (debug y su botón
// Medir), hover sobre una letra de la pantalla grande (tooltip y pantalla congelada) y consola sin errores.
//   node tools/verificar_f13.mjs [carpeta de capturas]
import { abrirChrome } from './cdp.mjs';
import { writeFileSync } from 'node:fs';
const dir = process.argv[2] || '.';
const c = await abrirChrome({ port: 9480, w: 1366, h: 768 });
const ok = [], mal = [];
const chk = (cond, txt) => (cond ? ok : mal).push(txt);
try {
  await c.ir(process.env.URL || 'http://localhost:8138/', 3000);
  await c.eval(`(async () => { for (let i = 0; i < 100 && !window.RM; i++) await new Promise(r => setTimeout(r, 100)); RM.eventos.auto = false; return true; })()`);
  await c.sleep(8000);
  // botonera: abrir y disparar el Quijote con su botón
  const q = await c.eval(`(async () => {
    document.querySelector('#prueba .pr-tit').click();
    const b = document.querySelector('#prueba button[data-ev="quijote"]'); if (!b) return { boton: false };
    b.click(); await new Promise(r => setTimeout(r, 6000));
    return { boton: true, activo: RM.eventos.activos.some(i => i.name === 'quijote'), enPantalla: !!RM.screen.quijote, letras: RM.screen.quijote?.k };
  })()`);
  chk(q.boton && q.activo && q.enPantalla, 'Quijote con el botón de la botonera: ' + JSON.stringify(q));
  writeFileSync(dir + '/F13_verif_quijote.png', await c.captura());
  // D: debug con el botón Medir
  const d = await c.eval(`(async () => { dispatchEvent(new KeyboardEvent('keydown', { key: 'd' })); await new Promise(r => setTimeout(r, 700));
    const root = document.getElementById('debug'); return { visible: !root.hidden, medir: !!root.querySelector('.dbg-medir'), fps: root.querySelector('.dbg-fps')?.textContent }; })()`);
  chk(d.visible && d.medir && /FPS/.test(d.fps), 'D abre el debug con «Medir 60 s»: ' + JSON.stringify(d));
  await c.eval(`dispatchEvent(new KeyboardEvent('keydown', { key: 'd' })); true`);
  await c.sleep(9000); // que se vaya el Quijote o siga: el hover se prueba igual
  // hover sobre una letra: tooltip con el autor y pantalla congelada
  const h = await c.eval(`(async () => {
    const cv = document.getElementById('scene'), r = cv.getBoundingClientRect(), k = r.width / 640, g = RM.screen.g;
    const px = (g.x0 + g.tx + 3 * 6 * g.f + 2) / g.D, py = (g.y0 + g.ty + 2 * 8 * g.f + 3) / g.D;
    cv.dispatchEvent(new MouseEvent('mousemove', { clientX: r.left + px * k, clientY: r.top + py * k, bubbles: true }));
    const n0 = RM.engine.count; await new Promise(r => setTimeout(r, 1200));
    const tip = document.getElementById('tip');
    return { tip: tip.hidden ? '' : tip.textContent, congelada: RM.screen.frozen, n0, n1: RM.engine.count, mostradas: RM.screen.count };
  })()`);
  chk(/Mono #\d+ tecleó/.test(h.tip) && h.congelada, 'hover sobre una letra: ' + JSON.stringify(h));
  writeFileSync(dir + '/F13_verif_hover.png', await c.captura());
  await c.eval(`document.getElementById('scene').dispatchEvent(new MouseEvent('mouseleave')); true`);
  await c.sleep(1000);
  chk(!(await c.eval('RM.screen.frozen')), 'al salir el mouse la pantalla sigue');
  const errs = c.errores.filter(e => !/favicon|willReadFrequently/.test(e));
  chk(errs.length === 0, 'consola sin errores' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));
} finally { await c.cerrar(); }
for (const x of ok) console.log('OK  ', x);
for (const x of mal) console.log('MAL ', x);
process.exitCode = mal.length ? 1 : 0;
