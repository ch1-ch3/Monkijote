// F7: espectrograma (PNG) y rasgos por tramo de cada archivo de audio de una carpeta, para clasificarlos sin escucharlos.
// Uso: [RANGO=ini,fin] node tools/espectro_sonidos.mjs <carpeta> <salida PNG> [filtro]   (decodifica con Chrome; no modifica los audios)
// Por cada 250 ms imprime: nivel (dB), centroide espectral (kHz), f0 estimada (Hz) y periodicidad (0–1, autocorrelación):
//   voz de mono = periódica (≥0,5) con f0 300–2000 Hz; shhh = ruido (periodicidad baja) con centroide alto (≥2,5 kHz);
//   golpe/bombo = energía en graves (centroide bajo) y ataques secos.
import { readdirSync, readFileSync, statSync, writeFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { abrirChrome } from './cdp.mjs';

const [dir, outDir, filtro = ''] = process.argv.slice(2);
mkdirSync(outDir, { recursive: true });
const files = readdirSync(dir).map(f => path.join(dir, f)).filter(f => /\.(ogg|oga|wav|mp3)$/i.test(f) && f.includes(filtro) && statSync(f).isFile());
const c = await abrirChrome({ port: 9344 });
await c.ir('about:blank', 200);
await c.eval(`(() => {
  const fft = (re, im) => { const n = re.length;
    for (let i = 1, j = 0; i < n; i++) { let b = n >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; } }
    for (let len = 2; len <= n; len <<= 1) { const a = -2 * Math.PI / len, wr = Math.cos(a), wi = Math.sin(a);
      for (let i = 0; i < n; i += len) { let cr = 1, ci = 0; for (let k = 0; k < len / 2; k++) {
        const ur = re[i + k], ui = im[i + k], vr = re[i + k + len / 2] * cr - im[i + k + len / 2] * ci, vi = re[i + k + len / 2] * ci + im[i + k + len / 2] * cr;
        re[i + k] = ur + vr; im[i + k] = ui + vi; re[i + k + len / 2] = ur - vr; im[i + k + len / 2] = ui - vi; const t = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = t; } } } };
  window.espectro = async (b64, rango) => {
    const bytes = Uint8Array.from(atob(b64), ch => ch.charCodeAt(0));
    const buf = await new OfflineAudioContext(1, 1, 48000).decodeAudioData(bytes.buffer);
    const R = 48000; let n = buf.length, x = new Float32Array(n);
    for (let ch = 0; ch < buf.numberOfChannels; ch++) { const d = buf.getChannelData(ch); for (let i = 0; i < n; i++) x[i] += d[i] / buf.numberOfChannels; }
    if (rango) { x = x.slice(Math.round(rango[0] * R), Math.round(rango[1] * R)); n = x.length; }
    // rasgos cada 250 ms
    const T = 12000, N = 4096, filas = [];
    for (let i0 = 0; i0 + 2048 <= n; i0 += T) {
      let s = 0; const m = Math.min(n, i0 + T); for (let j = i0; j < m; j++) s += x[j] * x[j];
      const db = 10 * Math.log10(s / (m - i0) + 1e-12);
      const c0 = i0 + Math.max(0, Math.floor((m - i0 - N) / 2)), re = new Float64Array(N), im = new Float64Array(N);
      for (let k = 0; k < N; k++) re[k] = (x[c0 + k] || 0) * (0.5 - 0.5 * Math.cos(2 * Math.PI * k / N));
      fft(re, im); let num = 0, den = 0, lf = 0;
      for (let k = 1; k < N / 2; k++) { const p = re[k] * re[k] + im[k] * im[k], f = k * R / N; num += f * p; den += p; if (f < 200) lf += p; }
      // autocorrelación normalizada (f0 entre 150 y 2500 Hz) en 2048 muestras
      const L = 2048; let e0 = 0; for (let k = 0; k < L; k++) e0 += x[c0 + k] * x[c0 + k];
      let best = 0, lag = 0; for (let t = Math.floor(R / 2500); t <= Math.floor(R / 150); t++) { let a = 0, e1 = 0;
        for (let k = 0; k < L - t; k++) { a += x[c0 + k] * x[c0 + k + t]; e1 += x[c0 + k + t] * x[c0 + k + t]; }
        const r = a / Math.sqrt(e0 * e1 + 1e-12); if (r > best) { best = r; lag = t; } }
      filas.push({ t: i0 / R + (rango ? rango[0] : 0), db, cent: num / (den + 1e-12) / 1000, lf: lf / (den + 1e-12), per: best, f0: lag ? R / lag : 0 });
    }
    // espectrograma 0–12 kHz, 1024 puntos, ancho máx. 1400 px
    const H = 256, F = 1024, hop = Math.max(256, Math.ceil(n / 1400)), Wd = Math.max(1, Math.floor((n - F) / hop));
    const cv = new OffscreenCanvas(Wd, H), g = cv.getContext('2d'), img = g.createImageData(Wd, H);
    const P = []; let pmax = 1e-12;
    for (let w = 0; w < Wd; w++) { const re = new Float64Array(F), im = new Float64Array(F);
      for (let k = 0; k < F; k++) re[k] = x[w * hop + k] * (0.5 - 0.5 * Math.cos(2 * Math.PI * k / F)); fft(re, im);
      const col = new Float32Array(H); for (let h = 0; h < H; h++) { const k = Math.round((H - 1 - h) / H * (F / 4)); col[h] = re[k] * re[k] + im[k] * im[k]; pmax = Math.max(pmax, col[h]); } P.push(col); }
    // color relativo al máximo del archivo, 60 dB de rango
    for (let w = 0; w < Wd; w++) { const col = P[w];
      for (let h = 0; h < H; h++) { const p = col[h];
        const v = Math.max(0, Math.min(1, (10 * Math.log10(p / pmax + 1e-12) + 60) / 60)), o = (h * Wd + w) * 4;
        img.data[o] = 255 * Math.min(1, v * 1.8); img.data[o + 1] = 255 * Math.max(0, v * 1.8 - 0.8); img.data[o + 2] = 255 * Math.max(0, 1 - v * 2) * v * 2; img.data[o + 3] = 255; } }
    g.putImageData(img, 0, 0);
    const blob = await cv.convertToBlob({ type: 'image/png' }), ab = new Uint8Array(await blob.arrayBuffer());
    let bin = ''; for (let i = 0; i < ab.length; i += 8192) bin += String.fromCharCode(...ab.subarray(i, i + 8192));
    return { dur: n / R, filas, png: btoa(bin), segPorPx: hop / R };
  };
})()`);
for (const f of files) {
  const rango = process.env.RANGO ? JSON.stringify(process.env.RANGO.split(',').map(Number)) : 'null';
  const r = await c.eval(`espectro('${readFileSync(f).toString('base64')}', ${rango})`);
  const base = path.basename(f).replace(/\.\w+$/, '') + (process.env.RANGO ? '_' + process.env.RANGO.replace(',', '-') : '');
  writeFileSync(path.join(outDir, base + '.png'), Buffer.from(r.png, 'base64'));
  console.log(`\n${path.basename(f)} · ${r.dur.toFixed(2)} s · espectrograma 0–12 kHz (${(r.segPorPx * 1000).toFixed(1)} ms/px)`);
  console.log('     t    dB  cent kHz  graves  period   f0');
  for (const q of r.filas) if (q.db > -45) console.log(`${q.t.toFixed(2).padStart(6)} ${q.db.toFixed(0).padStart(5)} ${q.cent.toFixed(2).padStart(8)} ${q.lf.toFixed(2).padStart(7)} ${q.per.toFixed(2).padStart(7)} ${Math.round(q.f0).toString().padStart(5)}`);
}
await c.cerrar();
