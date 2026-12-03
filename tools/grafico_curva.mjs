// F6: gráfico de la curva "montaña rusa" de los 3 niveles → entregables/F6_curva.png
// Arriba: gritones a la vez (la corrida del render en azul; otras dos corridas de tests/gritadera.mjs en gris).
// Abajo: RMS de la salida de audio del render offline (tools/render_audio.mjs). Fases sombreadas.
// Uso: node tests/gritadera.mjs && node tools/render_audio.mjs && node tools/grafico_curva.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { abrirChrome } from './cdp.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const G = JSON.parse(readFileSync(path.join(root, 'progreso', 'F6_gritadera.json'), 'utf8'));
const R = JSON.parse(readFileSync(path.join(root, 'progreso', 'F6_render_audio.json'), 'utf8'));
const NIV = [['grupito', 'Grupito (5–15)', 20, [0, 5, 10, 15, 20]], ['media', 'Media sala (40–60)', 70, [0, 20, 40, 60]], ['sala', 'Sala entera (90–100)', 100, [0, 25, 50, 75, 100]]];
const FASES = ['inicio', 'subida', 'pico', 'bajada', 'descanso'];
const Wp = 400, Hp = 230, ML = 64, MT = 140, GAPX = 36, GAPY = 70, W = ML + 3 * Wp + 2 * GAPX + 24, H = MT + 2 * Hp + GAPY + 70;
const XMAX = 40, BLUE = '#257de0', GRIS = '#c4c4c4', TXT = '#191919', TXT2 = '#666666', GRID = '#ececec';
const fmt = x => String(x).replace('.', ',');
let svg = '';
const T = (x, y, s, { size = 13, fill = TXT2, anchor = 'start', weight = 400 } = {}) => { svg += `<text x="${x}" y="${y}" font-size="${size}" fill="${fill}" text-anchor="${anchor}" font-weight="${weight}">${s}</text>`; };

svg += `<rect width="${W}" height="${H}" fill="#ffffff"/>`;
T(ML, 34, 'Gritadera "montaña rusa": la misma curva en los gritones y en el sonido', { size: 20, fill: TXT, weight: 600 });
T(ML, 58, 'Tiempo desde que grita el primer mono; fases sombreadas (en el grupito, subida y bajada duran 3–5 s). Arriba (cada panel con su escala), monos gritando a la vez: azul, la corrida renderizada; gris, otras 2.', { size: 13 });
T(ML, 76, 'Abajo, RMS de la salida de audio (OfflineAudioContext, ventanas de 250 ms, después del compresor y el limitador). Pico de muestra ≤ 0,73 en los 3 niveles.', { size: 13 });

NIV.forEach(([k, titulo, gmax, gticks], col) => {
  const x0 = ML + col * (Wp + GAPX), r = R[k], pre = r.tPRE, F = r.fases;
  const fz = { inicio: [0, F.subida - pre], subida: [F.subida - pre, F.pico - pre], pico: [F.pico - pre, F.bajada - pre], bajada: [F.bajada - pre, F.descanso - pre], descanso: [F.descanso - pre, F.fin - pre] };
  const sx = t => x0 + (t / XMAX) * Wp;
  for (let row = 0; row < 2; row++) {
    const y0 = MT + row * (Hp + GAPY), ymax = row === 0 ? gmax : -10, ymin = row === 0 ? 0 : -40;
    const sy = v => y0 + Hp - ((v - ymin) / (ymax - ymin)) * Hp;
    // fases
    FASES.forEach((f, i) => { const [a, b] = fz[f]; if (i % 2 === 1) svg += `<rect x="${sx(a)}" y="${y0}" width="${sx(b) - sx(a)}" height="${Hp}" fill="#f4f6f9"/>`; });
    if (row === 0) for (const f of ['subida', 'pico', 'bajada', 'descanso']) { const [a, b] = fz[f]; if (sx(b) - sx(a) >= f.length * 6.5) T((sx(a) + sx(b)) / 2, y0 - 6, f, { size: 11, anchor: 'middle' }); }
    // grilla y ejes
    const ticks = row === 0 ? gticks : [-40, -30, -20, -10];
    for (const v of ticks) { svg += `<line x1="${x0}" x2="${x0 + Wp}" y1="${sy(v)}" y2="${sy(v)}" stroke="${GRID}" stroke-width="1"/>`; if (col === 0 || row === 0) T(x0 - 8, sy(v) + 4, fmt(v), { anchor: 'end', size: 12 }); }
    svg += `<line x1="${x0}" x2="${x0 + Wp}" y1="${y0 + Hp}" y2="${y0 + Hp}" stroke="#bdbdbd" stroke-width="1"/>`;
    for (let t = 0; t <= XMAX; t += 10) { T(sx(t), y0 + Hp + 16, t + ' s', { anchor: 'middle', size: 12 }); }
    if (row === 0) {
      T(x0, y0 - 30, titulo, { size: 15, fill: TXT, weight: 600 });
      for (const c of G.curvas[k].slice(1, 3)) svg += `<polyline fill="none" stroke="${GRIS}" stroke-width="1.5" stroke-linejoin="round" points="${c.puntos.map(([t, n]) => `${sx(t / 1000)},${sy(n)}`).join(' ')}"/>`;
      const pts = r.curva.filter(([t]) => t >= pre && t <= F.fin + 0.5).map(([t, n]) => `${sx(t - pre)},${sy(n)}`);
      svg += `<polyline fill="none" stroke="${BLUE}" stroke-width="2" stroke-linejoin="round" points="${pts.join(' ')}"/>`;
      T(sx(fz.pico[0]) + 4, r.meta / gmax > 0.85 ? sy(r.meta) + 18 : sy(r.meta) - 8, `pico ${r.meta}`, { size: 12, fill: TXT });
    } else {
      const pts = r.rms.filter(([t]) => t >= pre - 0.01 && t <= F.fin + 0.5).map(([t, v]) => `${sx(t - pre)},${sy(Math.max(ymin, 20 * Math.log10(Math.max(v, 1e-6))))}`);
      svg += `<polyline fill="none" stroke="${BLUE}" stroke-width="2" stroke-linejoin="round" points="${pts.join(' ')}"/>`;
      const d = r.rmsDb;
      T(x0 + Wp, y0 + 14, `antes ${fmt(d.antes.toFixed(1))} dB · pico ${fmt(d.pico.toFixed(1))} dB · descanso ${fmt(d.descanso.toFixed(1))} dB`, { size: 11, anchor: 'end', fill: TXT });
    }
    if (col === 0) T(14, y0 + Hp / 2, row === 0 ? 'monos gritando' : 'RMS salida (dBFS)', { size: 12, anchor: 'middle', fill: TXT2 });
  }
});
// rótulos verticales de los ejes y
svg = svg.replace(/<text x="14" y="([\d.]+)"([^>]*)>([^<]*)<\/text>/g, (_, y, rest, s) => `<text x="18" y="${y}"${rest} transform="rotate(-90 18 ${y})">${s}</text>`);
T(ML, H - 18, 'Datos: progreso/F6_gritadera.json (tests/gritadera.mjs) y progreso/F6_render_audio.json (tools/render_audio.mjs).', { size: 11 });

const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><style>html,body{margin:0;background:#fff}svg{display:block;font-family:"Segoe UI",system-ui,sans-serif}</style></head>
<body><svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${svg}</svg></body></html>`;
writeFileSync(path.join(root, 'progreso', 'F6_curva.html'), html);
const c = await abrirChrome({ port: 9347, w: W, h: H });
await c.ir('about:blank', 200);
const { frameTree } = (await c.send('Page.getFrameTree')).result;
await c.send('Page.setDocumentContent', { frameId: frameTree.frame.id, html });
await c.sleep(400);
writeFileSync(path.join(root, 'entregables', 'F6_curva.png'), await c.captura({ x: 0, y: 0, width: W, height: H, scale: 1 }));
await c.cerrar();
console.log('guardada entregables/F6_curva.png', W, 'x', H);
