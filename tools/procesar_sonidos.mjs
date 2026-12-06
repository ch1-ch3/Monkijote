// F6: recorta, normaliza y codifica los sonidos aprobados (propuesta A) a Ogg Opus mono, en assets/sonidos/.
// Uso: node tools/procesar_sonidos.mjs <carpeta de descargas>   (F7: SOLO=grito1,... para rehacer solo algunos)
// Los de la F7 (@u/) se leen de assets/sonidos/usuario/ y no necesitan la carpeta de descargas.
// Necesita Chrome (decodifica y codifica con WebCodecs).
// La carpeta de descargas tiene commons/, bsb/ y kenney/x/Audio/ con los originales, tal como se bajaron.
// Escribe assets/sonidos/*.ogg y assets/sonidos/sonidos.json (duración, marcas de clics, bucles, pico y RMS medidos).
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { abrirChrome } from './cdp.mjs';
import { oggOpus } from './ogg_opus.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DL = process.argv[2];
if (!DL) { console.error('falta la carpeta de descargas'); process.exit(1); }
const OUT = path.join(root, 'assets', 'sonidos');
mkdirSync(OUT, { recursive: true });

const C = 'commons/', B = 'bsb/', K = 'kenney/x/Audio/';
const U = '@u/', MC = U + 'u_06g1qv0os0-monocantandomp3-110986.mp3';
// nombre: { src, cortes: [[ini, fin], ...] en s (se pegan con fundidos), tipo: voz | cama | golpe, loop: s de fundido cruzado, kbps }
const SPEC = {
  // F7 (D29): gritos, "uh uh" y shhh del usuario (MP3 de Pixabay en assets/sonidos/usuario/; @u/ = esa carpeta).
  // Cortes elegidos con tools/espectro_sonidos.mjs (ver progreso/F7_v1.md). Reemplazan a los de la F6.
  grito1: { src: MC, cortes: [[4.05, 4.58]], tipo: 'voz' },   // llamada que sube y baja
  grito2: { src: MC, cortes: [[11.45, 11.92]], tipo: 'voz' },  // (el de 4,6 s repetía grito1)
  grito3: { src: MC, cortes: [[6.82, 7.38]], tipo: 'voz' },   // llamada plana, larga
  grito4: { src: MC, cortes: [[9.17, 9.80]], tipo: 'voz' },   // dos llamadas cortas
  grito5: { src: MC, cortes: [[14.74, 15.14]], tipo: 'voz' },
  grito6: { src: U + 'u_cs6o615ob2-mono-505080.mp3', cortes: [[0.88, 1.26]], tipo: 'voz' }, // chillido rasposo
  grito7: { src: U + 'u_cs6o615ob2-mono-505080.mp3', cortes: [[1.95, 2.22]], tipo: 'voz' },
  grito8: { src: U + 'ribhavagrawal-monkey-noise-sound-effect-no-copyright-390900.mp3', cortes: [[2.55, 3.12]], tipo: 'voz' },
  grito9: { src: U + 'freesound_community-monkey2-75003.mp3', cortes: [[0.95, 1.95]], tipo: 'voz' },
  grito10: { src: U + 'u_5cr518l76d-kicks-337331.mp3', cortes: [[3.35, 4.58]], tipo: 'voz' },
  uhuh1: { src: U + 'ribhavagrawal-monkey-noise-sound-effect-no-copyright-390901.mp3', cortes: [[0.5, 1.8]], tipo: 'voz' }, // uh uh → AH AH
  uhuh2: { src: U + 'u_5cr518l76d-kicks-337331.mp3', cortes: [[0.6, 2.95]], tipo: 'voz' },
  uhuh3: { src: U + 'freesound_community-045210_littlemonkeywav-70406.mp3', cortes: [[7.4, 10.1]], tipo: 'voz' }, // parloteo
  shh1: { src: U + 'u_xg7ssi08yr-male-shh-1-369627.mp3', cortes: [[1.05, 1.75]], tipo: 'voz' }, // hombre: el del jefe
  shh2: { src: U + 'feedthestraycats-shh-sound-effect-354531.mp3', cortes: [[0.78, 1.62]], tipo: 'voz' },
  shh3: { src: U + 'feedthestraycats-shh-sound-effect-354531.mp3', cortes: [[3.02, 4.0]], tipo: 'voz' },
  shh4: { src: U + 'hjortronkakadua-ssssh-short-356690.mp3', cortes: [[0.2, 0.56]], tipo: 'voz' },
  hoo: { src: C + 'Chimpanzee-Alarm-Call-Production-Meets-Key-Criteria-for-Intentionality-pone.0076674.s004.oga', tipo: 'voz' },
  tecleo: { src: C + 'Keyboard_noise.ogg', cortes: [[1, 13.5]], tipo: 'cama', loop: 0.5, kbps: Number(process.env.KB || 32) },
  teclas: { src: C + 'IBM_M2_sound.ogg', tipo: 'golpe', marcas: true },
  mordida: { src: B + 'apple-crunched-2-s1114.ogg', cortes: [[0.1, 2.1]], tipo: 'golpe' },
  piedra: { src: K + 'impactMining_000.ogg', tipo: 'golpe' },
  plastico: { src: K + 'impactPlate_heavy_000.ogg', tipo: 'golpe' },
  pinchazo: { src: K + 'impactPunch_medium_000.ogg', tipo: 'golpe' },
  tecladoNuevo: { src: K + 'impactWood_light_000.ogg', tipo: 'golpe' },
  bolloPega: { src: K + 'impactSoft_medium_000.ogg', tipo: 'golpe' },
  apagon: { src: B + 'electric-circuit-breaker-s1092.ogg', cortes: [[0.2, 0.9]], tipo: 'golpe' },
  luzClac: { src: B + 'electric-circuit-breaker-s1092.ogg', cortes: [[2.3, 3.0]], tipo: 'golpe' },
  luzFoco: { src: B + 'flashing-light-bulb-4-s2146.ogg', tipo: 'golpe' },
  caida: { src: B + 'body-fall-1-s2452.ogg', tipo: 'golpe' },
  aplauso: { src: B + 'applause-concert-bar-4-s2482.ogg', tipo: 'golpe' },
  papel: { src: B + 'ball-paper-1-s1220.ogg', tipo: 'golpe' },
  ronquido: { src: C + 'Snoring_of_old_man.ogg', cortes: [[51.9, 54.9]], tipo: 'voz' }, // un ciclo (el ronquido más claro)
  suspiro1: { src: B + 'sigh-by-the-mouth-s1405.ogg', cortes: [[0.3, 4.6]], tipo: 'voz' },
  suspiro2: { src: C + 'Three_sighs.ogg', cortes: [[5.4, 7.6]], tipo: 'voz' },
  // F7b: bostezos, toses y "ahem" del usuario (Pixabay). Cortes según tools/espectro_sonidos.mjs (progreso/F7b_espectro.txt).
  bostezo1: { src: U + 'pwlpl-yawning-sound-effect-521103.mp3', cortes: [[0.4, 3.4]], tipo: 'voz' },
  bostezo2: { src: U + 'dragon-studio-male-yawn-376884.mp3', tipo: 'voz' },
  bostezo3: { src: U + 'dragon-studio-male-yawn-effect-376879.mp3', tipo: 'voz' },
  bostezo4: { src: U + 'freesound_community-yawning-6096.mp3', cortes: [[0.35, 3.05]], tipo: 'voz' },
  bostezo5: { src: U + 'freesound_community-bocejo_feminino-40775.mp3', tipo: 'voz' },
  tos1: { src: U + 'freesound_community-cough-82181.mp3', cortes: [[2.3, 3.4]], tipo: 'voz' },
  tos2: { src: U + 'lexieva-female-cough-149493.mp3', cortes: [[1.15, 2.0]], tipo: 'voz' },
  tos3: { src: U + 'lexieva-female-cough-149493.mp3', cortes: [[5.2, 6.25]], tipo: 'voz' },
  tos4: { src: U + 'lexieva-female-cough-149493.mp3', cortes: [[10.05, 11.7]], tipo: 'voz' },
  pasos: { src: B + 'man-footsteps-on-the-wooden-floor-s0165.ogg', cortes: [[0.9, 4.75]], tipo: 'golpe' },
  carraspeo: { src: U + 'freesound_community-ahem-1-47603.mp3', tipo: 'voz' }, // F7b: "ahem" del usuario (el del jefe)
  // Rugidos del jefe cuando reta (gorila) y un mono más para la bolsa de los "uh uh" (MP3 de Pixabay del usuario, 2026-12-05).
  rugido1: { src: U + 'flutie8211-gorilla-roar-523007.mp3', cortes: [[1.2, 3.4]], tipo: 'voz' },     // rugido grave: reta a la sala
  rugido2: { src: U + 'freesound_community-gorillaschrei-101222.mp3', cortes: [[0.15, 1.05]], tipo: 'voz' }, // grito corto: reta a uno
  uhuh4: { src: U + 'homemade_sfx-monkey-sound-295406.mp3', tipo: 'voz' },
  zumbido: { src: B + 'computer-1-ventilation-s0125.ogg', cortes: [[0, 9.9]], tipo: 'cama', loop: 1.0, kbps: 32 },
};
if (process.env.RONQUIDO) SPEC.ronquido.cortes = JSON.parse(process.env.RONQUIDO);
const SOLO = process.env.SOLO ? process.env.SOLO.split(',') : null;

const c = await abrirChrome({ port: 9343 });
await c.ir('http://localhost:8138/tools/', 600); // contexto seguro (WebCodecs)
await c.eval(`(() => {
  window.decodif = async b64 => {
    const bytes = Uint8Array.from(atob(b64), ch => ch.charCodeAt(0));
    const buf = await new OfflineAudioContext(1, 1, 48000).decodeAudioData(bytes.buffer);
    const n = buf.length, m = new Float32Array(n);
    for (let ch = 0; ch < buf.numberOfChannels; ch++) { const d = buf.getChannelData(ch); for (let i = 0; i < n; i++) m[i] += d[i] / buf.numberOfChannels; }
    // pasa-altos de 1 polo a 30 Hz: saca el corrimiento de continua (Opus lo filtra y falsea el RMS medido)
    const a = Math.exp(-2 * Math.PI * 30 / 48000); let px = 0, py = 0;
    for (let i = 0; i < n; i++) { const y = a * (py + m[i] - px); px = m[i]; py = y; m[i] = y; }
    return m;
  };
  window.medir = x => { // pico y RMS "activo" (cuadros de 20 ms a menos de 20 dB del más fuerte)
    const W = 960, fr = []; let pk = 0;
    for (let i = 0; i < x.length; i += W) { let s = 0, m = Math.min(x.length, i + W); for (let j = i; j < m; j++) { s += x[j] * x[j]; pk = Math.max(pk, Math.abs(x[j])); } fr.push(s / (m - i)); }
    const mx = Math.max(...fr), act = fr.filter(v => v >= mx / 100);
    return { pico: pk, rms: Math.sqrt(act.reduce((a, b) => a + b, 0) / act.length) };
  };
  window.procesar = async (b64, s) => {
    const R = 48000, src = await decodif(b64);
    const cortes = s.cortes || [[0, src.length / R]];
    const F = 0.006; // fundido mínimo en cada borde (s)
    let partes = cortes.map(([a, b]) => src.slice(Math.round(a * R), Math.min(src.length, Math.round(b * R))));
    let x;
    if (s.loop) { // bucle sin costura: el final se funde con el principio
      const p = partes[0], X = Math.round(s.loop * R), L = p.length - X; x = new Float32Array(L);
      for (let i = 0; i < L; i++) x[i] = p[i];
      for (let i = 0; i < X; i++) { const u = i / X; x[i] = p[i] * Math.sqrt(u) + p[L + i] * Math.sqrt(1 - u); }
    } else {
      x = new Float32Array(partes.reduce((a, p) => a + p.length, 0)); let o = 0;
      for (const p of partes) { const f = Math.min(Math.round(F * R), p.length >> 2); for (let i = 0; i < f; i++) { p[i] *= i / f; p[p.length - 1 - i] *= i / f; } x.set(p, o); o += p.length; }
      // recorta silencio de las puntas (por debajo de -50 dB respecto del pico)
      const pk = x.reduce((m, v) => Math.max(m, Math.abs(v)), 0), th = pk * 0.003;
      let i0 = 0, i1 = x.length - 1; while (i0 < i1 && Math.abs(x[i0]) < th) i0++; while (i1 > i0 && Math.abs(x[i1]) < th) i1--;
      x = x.slice(Math.max(0, i0 - 96), Math.min(x.length, i1 + 480));
      const f = Math.round(F * R); for (let i = 0; i < f && i < x.length; i++) { x[i] *= i / f; x[x.length - 1 - i] *= i / f; }
    }
    // normalizar: RMS activo a -16 dBFS (voces y golpes) o -20 dBFS (camas), con el pico tope en -2 dBFS (margen para el códec)
    const m0 = medir(x), objetivo = s.tipo === 'cama' ? 0.1 : 0.158;
    const g = Math.min(objetivo / m0.rms, 0.794 / m0.pico);
    for (let i = 0; i < x.length; i++) x[i] *= g;
    const m1 = medir(x);
    // marcas: comienzo de cada tecla (subida brusca de energía), para tocar clics sueltos de un mismo archivo
    let marcas = null;
    if (s.marcas) {
      marcas = []; const W = 240; let prev = 0, ult = -1;
      for (let i = 0; i + W <= x.length; i += W) { let e = 0; for (let j = i; j < i + W; j++) e += x[j] * x[j]; e /= W;
        if (e > 6 * prev && e > 1e-4 && i / R - ult > 0.07) { marcas.push(+(i / R).toFixed(3)); ult = i / R; } prev = e; }
    }
    // codificar Opus (con relleno al final para cubrir el retardo del codificador)
    const pre = 312, pad = new Float32Array(x.length + pre + 960); pad.set(x);
    const paquetes = []; let desc = null;
    const enc = new AudioEncoder({ output: (ch, meta) => { const b = new Uint8Array(ch.byteLength); ch.copyTo(b); paquetes.push(b); if (meta?.decoderConfig?.description) desc = new Uint8Array(meta.decoderConfig.description); }, error: e => { throw e; } });
    enc.configure({ codec: 'opus', sampleRate: R, numberOfChannels: 1, bitrate: (s.kbps || 48) * 1000, opus: { frameDuration: 20000, complexity: 10 } });
    const FR = 960;
    for (let i = 0; i < pad.length; i += FR) {
      const blk = new Float32Array(FR); blk.set(pad.subarray(i, i + FR));
      enc.encode(new AudioData({ format: 'f32-planar', sampleRate: R, numberOfFrames: FR, numberOfChannels: 1, timestamp: Math.round(i / R * 1e6), data: blk }));
    }
    await enc.flush(); enc.close();
    const b64s = paquetes.map(p => { let s = ''; for (const v of p) s += String.fromCharCode(v); return btoa(s); });
    let preskip = pre; if (desc && desc.length >= 12 && String.fromCharCode(...desc.slice(0, 8)) === 'OpusHead') preskip = desc[10] | (desc[11] << 8);
    return { paquetes: b64s, muestras: x.length, preskip, dur: x.length / R, pico: m1.pico, rms: m1.rms, ganancia: g, marcas };
  };
  window.verificar = async b64 => { const x = await decodif(b64); const m = medir(x); return { dur: x.length / 48000, pico: m.pico, rms: m.rms }; };
})()`);

const manifiesto = existsSync(path.join(OUT, 'sonidos.json')) ? JSON.parse(readFileSync(path.join(OUT, 'sonidos.json'), 'utf8')) : {};
const cache = new Map();
let total = 0;
for (const [nombre, s] of Object.entries(SPEC)) {
  if (SOLO && !SOLO.includes(nombre)) continue;
  if (s.cortes === null) { console.log(`(sin cortes todavía: ${nombre})`); continue; }
  const f = s.src.startsWith('@u/') ? path.join(OUT, 'usuario', s.src.slice(3)) : path.join(DL, s.src);
  if (!cache.has(f)) cache.set(f, readFileSync(f).toString('base64'));
  const r = await c.eval(`procesar('${cache.get(f)}', ${JSON.stringify(s)})`);
  const ogg = oggOpus(r.paquetes.map(p => Buffer.from(p, 'base64')), { muestras: r.muestras, preskip: r.preskip });
  writeFileSync(path.join(OUT, nombre + '.ogg'), ogg);
  const v = await c.eval(`verificar('${ogg.toString('base64')}')`);
  const db = x => (20 * Math.log10(x)).toFixed(1);
  console.log(`${nombre.padEnd(13)} ${r.dur.toFixed(2)} s → ${(ogg.length / 1024).toFixed(1)} KB · decodificado ${v.dur.toFixed(2)} s, pico ${db(v.pico)} dB, RMS ${db(v.rms)} dB (antes de codificar: pico ${db(r.pico)}, RMS ${db(r.rms)}, ganancia ${r.ganancia.toFixed(2)})${r.marcas ? ' · ' + r.marcas.length + ' marcas' : ''}`);
  manifiesto[nombre] = { archivo: nombre + '.ogg', dur: +v.dur.toFixed(3), tipo: s.tipo, loop: !!s.loop, pico: +v.pico.toFixed(3), rms: +v.rms.toFixed(4), ...(r.marcas ? { marcas: r.marcas } : {}) };
}
for (const n of Object.keys(manifiesto)) total += readFileSync(path.join(OUT, manifiesto[n].archivo)).length;
writeFileSync(path.join(OUT, 'sonidos.json'), JSON.stringify(manifiesto, null, 1));
console.log(`\n${Object.keys(manifiesto).length} sonidos · ${(total / 1024).toFixed(0)} KB en total`);
if (c.errores.length) console.log('errores en Chrome:', c.errores);
await c.cerrar();
