// F6: imprime la envolvente (RMS cada 100 ms, en dB) de cada archivo de audio de una carpeta, para elegir los cortes.
// Uso: node tools/analizar_sonidos.mjs <carpeta> [filtro]   (decodifica con Chrome; no modifica nada)
import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { abrirChrome } from './cdp.mjs';

const dir = process.argv[2], filtro = process.argv[3] || '';
const files = readdirSync(dir, { recursive: true }).map(f => path.join(dir, f))
  .filter(f => /\.(ogg|oga|wav|mp3)$/i.test(f) && f.includes(filtro) && statSync(f).isFile());
const c = await abrirChrome({ port: 9341 });
await c.ir('about:blank', 200);
for (const f of files) {
  const b64 = readFileSync(f).toString('base64');
  const r = await c.eval(`(async () => {
    const bytes = Uint8Array.from(atob('${b64}'), ch => ch.charCodeAt(0));
    const ctx = new OfflineAudioContext(1, 1, 48000);
    const buf = await ctx.decodeAudioData(bytes.buffer);
    const n = buf.length, mono = new Float32Array(n);
    for (let ch = 0; ch < buf.numberOfChannels; ch++) { const d = buf.getChannelData(ch); for (let i = 0; i < n; i++) mono[i] += d[i] / buf.numberOfChannels; }
    const W = 4800, env = []; let peak = 0;
    for (let i = 0; i < n; i += W) { let s = 0, m = Math.min(n, i + W); for (let j = i; j < m; j++) { s += mono[j] * mono[j]; peak = Math.max(peak, Math.abs(mono[j])); } env.push(Math.round(10 * Math.log10(s / (m - i) + 1e-12))); }
    return { dur: n / 48000, ch: buf.numberOfChannels, sr: buf.sampleRate, peak, env };
  })()`);
  // envolvente compacta: un carácter por 100 ms ( . <-50, - <-40, = <-30, # <-20, @ ≥-20 )
  const g = r.env.map(d => d < -50 ? '.' : d < -40 ? '-' : d < -30 ? '=' : d < -20 ? '#' : '@').join('');
  console.log(`\n${path.relative(dir, f)} · ${r.dur.toFixed(2)} s · ${r.ch} can. · pico ${(20 * Math.log10(r.peak)).toFixed(1)} dB`);
  for (let i = 0; i < g.length; i += 100) console.log(`  ${String(i / 10).padStart(5)}s ${g.slice(i, i + 100)}`);
}
await c.cerrar();
