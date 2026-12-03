// F6: arma un archivo .ogg (Ogg Opus, RFC 7845) con los paquetes Opus que da WebCodecs (AudioEncoder) en Chrome.
// Sin dependencias: páginas Ogg con CRC propio.
const CRC = (() => {
  const t = new Uint32Array(256);
  for (let i = 0; i < 256; i++) { let r = i << 24; for (let k = 0; k < 8; k++) r = r & 0x80000000 ? (r << 1) ^ 0x04c11db7 : r << 1; t[i] = r >>> 0; }
  return t;
})();
function crc(buf) { let c = 0; for (const b of buf) c = ((c << 8) ^ CRC[((c >>> 24) ^ b) & 0xff]) >>> 0; return c; }

function pagina(serial, seq, granule, tipo, paquetes) {
  const lacing = [];
  for (const p of paquetes) { let n = p.length; while (n >= 255) { lacing.push(255); n -= 255; } lacing.push(n); }
  const head = Buffer.alloc(27 + lacing.length);
  head.write('OggS', 0); head[4] = 0; head[5] = tipo;
  head.writeBigInt64LE(BigInt(granule), 6); head.writeUInt32LE(serial, 14); head.writeUInt32LE(seq, 18); head.writeUInt32LE(0, 22);
  head[26] = lacing.length; lacing.forEach((v, i) => { head[27 + i] = v; });
  const page = Buffer.concat([head, ...paquetes]);
  page.writeUInt32LE(crc(page), 22);
  return page;
}

// paquetes: Buffer[] de 20 ms (960 muestras a 48 kHz) cada uno; muestras: largo real del audio; preskip: retardo del codificador.
export function oggOpus(paquetes, { muestras, canales = 1, preskip = 312, frame = 960, serial = 0x524d4f4b } = {}) {
  const head = Buffer.alloc(19);
  head.write('OpusHead', 0); head[8] = 1; head[9] = canales; head.writeUInt16LE(preskip, 10); head.writeUInt32LE(48000, 12); head.writeInt16LE(0, 16); head[18] = 0;
  const vendor = Buffer.from('Random Monkeys F6 (WebCodecs)');
  const tags = Buffer.alloc(8 + 4 + vendor.length + 4);
  tags.write('OpusTags', 0); tags.writeUInt32LE(vendor.length, 8); vendor.copy(tags, 12); tags.writeUInt32LE(0, 12 + vendor.length);
  const out = [pagina(serial, 0, 0, 2, [head]), pagina(serial, 1, 0, 0, [tags])];
  const fin = preskip + muestras;
  let seq = 2, gran = 0;
  for (let i = 0; i < paquetes.length; i += 50) {
    const grupo = paquetes.slice(i, i + 50), ultimo = i + 50 >= paquetes.length;
    gran = Math.min(fin, gran + grupo.length * frame);
    if (ultimo) gran = fin;
    out.push(pagina(serial, seq++, gran, ultimo ? 4 : 0, grupo));
  }
  return Buffer.concat(out);
}
