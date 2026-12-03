// Lista los caracteres Unicode que cubre la fuente VGA (lee la tabla cmap del .woff):  node tools/cobertura_fuente.mjs
// Sirve para no usar en la interfaz ningún carácter que el navegador tendría que sacar de otra fuente.
import { readFileSync } from 'node:fs';
import { inflateSync } from 'node:zlib';
const buf = readFileSync(new URL('../assets/fonts/Web437_IBM_VGA_8x16.woff', import.meta.url));
const n = buf.readUInt16BE(12); let cmap = null;
for (let i = 0; i < n; i++) {
  const o = 44 + i * 20, tag = buf.toString('latin1', o, o + 4);
  const off = buf.readUInt32BE(o + 4), comp = buf.readUInt32BE(o + 8), orig = buf.readUInt32BE(o + 12);
  if (tag === 'cmap') { const raw = buf.subarray(off, off + comp); cmap = comp < orig ? inflateSync(raw) : raw; }
}
const cps = new Set();
const nt = cmap.readUInt16BE(2);
for (let i = 0; i < nt; i++) {
  const off = cmap.readUInt32BE(4 + i * 8 + 4), fmt = cmap.readUInt16BE(off);
  if (fmt === 4) {
    const seg = cmap.readUInt16BE(off + 6) / 2, ends = off + 14, starts = ends + seg * 2 + 2, deltas = starts + seg * 2, ranges = deltas + seg * 2;
    for (let s = 0; s < seg; s++) {
      const e = cmap.readUInt16BE(ends + s * 2), st = cmap.readUInt16BE(starts + s * 2), d = cmap.readInt16BE(deltas + s * 2), ro = cmap.readUInt16BE(ranges + s * 2);
      for (let c = st; c <= e && c !== 0xffff; c++) {
        let g = ro === 0 ? (c + d) & 0xffff : cmap.readUInt16BE(ranges + s * 2 + ro + (c - st) * 2);
        if (ro && g) g = (g + d) & 0xffff;
        if (g) cps.add(c);
      }
    }
  } else if (fmt === 12) {
    const ng = cmap.readUInt32BE(off + 12);
    for (let j = 0; j < ng; j++) { const a = cmap.readUInt32BE(off + 16 + j * 12), b = cmap.readUInt32BE(off + 20 + j * 12); for (let c = a; c <= b; c++) cps.add(c); }
  }
}
const chars = [...cps].sort((a, b) => a - b).filter(c => c >= 0x20).map(c => String.fromCodePoint(c)).join('');
if (process.argv[2] === '--json') console.log(JSON.stringify(chars)); else { console.log(cps.size + ' caracteres'); console.log(chars); }
