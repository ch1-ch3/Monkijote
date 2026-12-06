// Vista grande del monitor: botón en el marco, abrir, letras ×2 con más filas, hover con el autor (pausa), Quijote,
// cerrar con Esc, con el botón y tocando afuera; también en tamaño celu. Deja capturas en la carpeta dada.
//   node tools/verificar_vista.mjs [carpeta]
import { abrirChrome } from './cdp.mjs';
import { writeFileSync } from 'node:fs';
const dir = process.argv[2] || '.';
const ok = [], mal = [];
const chk = (cond, txt) => (cond ? ok : mal).push(txt);
for (const [w, h, dpr, nom, mobile] of [[1366, 768, 1, 'pc', false], [745, 360, 3, 'celu', true]]) {
  const c = await abrirChrome({ port: 9490 + (mobile ? 1 : 0), w, h, dpr });
  try {
    if (mobile) await c.send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: dpr, mobile: true });
    if (mobile) await c.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 }); // pointer: coarse, toques con el dedo
    await c.ir(process.env.URL || 'http://localhost:8138/', 3000);
    await c.eval(`(async () => { for (let i = 0; i < 100 && !window.RM; i++) await new Promise(r => setTimeout(r, 100)); RM.eventos.auto = false; return true; })()`);
    await c.sleep(6000);
    const b = await c.eval(`(() => { const b = document.querySelector('.vg-abrir'), r = b.getBoundingClientRect(), s = document.getElementById('scene').getBoundingClientRect(), k = s.width / 640;
      return { x: (r.left - s.left) / k, y: (r.top - s.top) / k, x2: (r.right - s.left) / k, y2: (r.bottom - s.top) / k, w: r.width, h: r.height, visible: r.width > 0 }; })()`);
    chk(b.visible && b.x2 <= 538 && b.x >= 400 && b.y >= 100 && b.y <= 108, `${nom}: botón en el marco abajo a la derecha (lógicos ${b.x.toFixed(0)},${b.y.toFixed(0)}–${b.x2.toFixed(0)},${b.y2.toFixed(0)}; ${b.w.toFixed(0)}×${b.h.toFixed(0)} px)`);
    writeFileSync(`${dir}/vista_${nom}_sala.png`, await c.captura());
    // abrir con el botón (clic real por CDP en su centro)
    const bc = await c.eval(`(() => { const r = document.querySelector('.vg-abrir').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`);
    const clic = async (x, y) => { if (mobile) { await c.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] }); await c.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); return; }
      for (const type of ['mousePressed', 'mouseReleased']) await c.send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 }); };
    await clic(bc.x, bc.y); await c.sleep(800);
    const v = await c.eval(`(() => { const s = RM.screen, g = RM.vista.big.g; return { abierta: RM.vista.abierta, visible: !document.getElementById('vista').hidden, f: g.f, fMon: s.g.f, cols: g.cols, rows: g.rows, colsMon: s.cols, rowsMon: s.rows }; })()`);
    chk(v.abierta && v.visible && v.f === 2 * v.fMon || (mobile && v.f >= 2 * v.fMon), `${nom}: abre con el botón; letras f=${v.f} (monitor ${v.fMon}), grilla ${v.cols}×${v.rows} (monitor ${v.colsMon}×${v.rowsMon})`);
    // Quijote encima (botonera) y captura
    await c.eval(`RM.eventos.disparar('quijote', performance.now()); true`); await c.sleep(4000);
    writeFileSync(`${dir}/vista_${nom}_abierta.png`, await c.captura());
    const q = await c.eval(`({ q: !!RM.vista.big.quijote, fps: RM.debug.fps })`);
    chk(q.q, `${nom}: el Quijote se ve en la vista grande; fps ${q.fps.toFixed(0)}`);
    // hover sobre una letra: autor y pausa
    if (!mobile) {
      const p = await c.eval(`(() => { const V = RM.vista, g = V.big.g; return { x: (V.gx + g.tx + 5 * 6 * g.f + 3) / V.dpr, y: (V.gy + g.ty + 1 * 8 * g.f + 3) / V.dpr }; })()`);
      await c.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: p.x, y: p.y }); await c.sleep(700);
      const hv = await c.eval(`({ tip: document.querySelector('.vg-tip').hidden ? '' : document.querySelector('.vg-tip').textContent, congelada: RM.screen.frozen })`);
      chk(/Mono #\d+ tecleó/.test(hv.tip) && hv.congelada, `${nom}: hover en la vista grande: «${hv.tip}», pantalla en pausa: ${hv.congelada}`);
      writeFileSync(`${dir}/vista_${nom}_hover.png`, await c.captura());
      await c.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
      await c.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 }); await c.sleep(500);
      const e = await c.eval(`({ abierta: RM.vista.abierta, congelada: RM.screen.frozen })`);
      chk(!e.abierta && !e.congelada, `${nom}: Esc cierra (y la pantalla sigue)`);
      await clic(bc.x, bc.y); await c.sleep(500);
    }
    // cerrar con el botón de la vista
    const cb = await c.eval(`(() => { const r = document.querySelector('.vg-cerrar').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height }; })()`);
    await clic(cb.x, cb.y); await c.sleep(500);
    chk(!(await c.eval('RM.vista.abierta')), `${nom}: el botón de la esquina cierra (${cb.w.toFixed(0)}×${cb.h.toFixed(0)} px)`);
    // tocar afuera del monitor
    await clic(bc.x, bc.y); await c.sleep(500);
    await clic(3, 3); await c.sleep(500);
    chk(!(await c.eval('RM.vista.abierta')), `${nom}: tocar afuera del monitor cierra`);
    const errs = c.errores.filter(e => !/favicon|willReadFrequently/.test(e));
    chk(errs.length === 0, `${nom}: consola sin errores` + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));
  } finally { await c.cerrar(); }
}
for (const x of ok) console.log('OK  ', x);
for (const x of mal) console.log('MAL ', x);
process.exitCode = mal.length ? 1 : 0;
