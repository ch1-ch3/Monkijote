// F18b: mira a capataz, mayordomo, virrey y el guardia (sin hornear), al lado del jefe (y su reverencia): caminando en las tres direcciones y en su
// pose de parado → progreso/reclutadores.png (o la ruta que se pase).  node tools/ver_reclutadores.mjs [salida.png] [q]
import { writeFileSync } from 'node:fs';
import { deflateSync, crc32 } from 'node:zlib';
globalThis.ImageData = class { constructor(data, width, height) { Object.assign(this, { data, width, height }); } };
const { puesto, rasterizar, encuadre, CAM } = await import('../js/titere3d.js');
const sal = process.argv[2] || new URL('../progreso/reclutadores.png', import.meta.url), q = +(process.argv[3] || 6);
CAM.yaw = 0;
const FIG = [['jefe', 'jcaminar', 'jparado', 0], ['capataz', 'ccaminar', 'anota', 0], ['mayordomo', 'mcaminar', 'mparado', 0], ['virrey', 'vcaminar', 'vparado', 2200], ['guardia', 'gcaminar', 'gparado', 0]];
const celdas = [];
for (const [esp, cam, par, tp] of FIG) {
  for (const [ang, cab] of [[0, 0.45], [90, 0], [-90, 0]]) celdas.push(puesto(esp, cam, 140, { ang, cabeza: cab, mesa: false }));
  celdas.push(puesto(esp, par, tp, { ang: 0, cabeza: 0.45, mesa: false }));
}
// la reverencia del jefe al virrey (de tres cuartos, como lo hornea hornear_titere.mjs)
for (const t of [0, 500, 800]) celdas.push(puesto('jefe', 'jreverencia', t, { ang: 55, cabeza: 0.45, mesa: false }));
celdas.push(puesto('jefe', 'jreverencia', 800, { ang: 0, cabeza: 0.45, mesa: false }));
const imgs = celdas.map(L => rasterizar(L, encuadre(L, 1.5), q, []));
const CW = Math.max(...imgs.map(i => i.width)), CH = Math.max(...imgs.map(i => i.height)), cols = 4, rows = Math.ceil(imgs.length / cols);
const W = CW * cols, H = CH * rows, buf = Buffer.alloc(W * H * 4);
for (let i = 0; i < W * H; i++) buf.set([226, 230, 236, 255], i * 4);
imgs.forEach((im, n) => { const ox = (n % cols) * CW + ((CW - im.width) >> 1), oy = Math.floor(n / cols) * CH + (CH - im.height);
  for (let y = 0; y < im.height; y++) for (let x = 0; x < im.width; x++) { const s = (y * im.width + x) * 4; if (im.data[s + 3]) buf.set(im.data.subarray(s, s + 4), ((oy + y) * W + ox + x) * 4); } });
const raw = Buffer.alloc((W * 4 + 1) * H); for (let y = 0; y < H; y++) buf.copy(raw, y * (W * 4 + 1) + 1, y * W * 4, (y + 1) * W * 4);
const chunk = (t, d) => { const b = Buffer.alloc(12 + d.length); b.writeUInt32BE(d.length, 0); b.write(t, 4, 'ascii'); d.copy(b, 8); b.writeUInt32BE(crc32(Buffer.concat([Buffer.from(t, 'ascii'), d])) >>> 0, 8 + d.length); return b; };
const ih = Buffer.alloc(13); ih.writeUInt32BE(W, 0); ih.writeUInt32BE(H, 4); ih[8] = 8; ih[9] = 6;
writeFileSync(sal, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ih), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]));
console.log('ok', W, H);
