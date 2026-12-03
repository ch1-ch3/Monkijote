// F6: render con OfflineAudioContext de una gritadera de cada nivel, con el motor y los eventos reales en tiempo
// virtual y la misma cadena de audio del sitio (js/audio.js: camas, gritos, compresor y limitador).
// Mide la envolvente RMS (cada 250 ms), el pico de muestra a la salida y la cantidad de voces sonando, y las compara
// con la curva de gritones.   Uso: node tools/serve.mjs  y después  node tools/render_audio.mjs
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { abrirChrome } from './cdp.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const URL = process.env.URL || 'http://localhost:8138/';
const c = await abrirChrome({ port: 9345 });
await c.ir(URL + 'tools/', 500); // contexto seguro, sin arrancar la página
const res = await c.eval(`(async () => {
  const { Engine } = await import('${URL}js/engine.js');
  const { Eventos } = await import('${URL}js/eventos.js');
  const { buildSlots } = await import('${URL}js/scene.js');
  const { Audio } = await import('${URL}js/audio.js');
  const mulberry = seed => () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const slots = buildSlots();
  const scene = { slots, boss: null, center(id) { const s = slots[id]; return { x: s.x + 8 * s.k, y: s.y + 10 * s.k, k: s.k }; } };
  const out = {};
  for (const [nivel, seed] of [['grupito', 3], ['media', 5], ['sala', 7]]) {
    const R = 48000, PRE = 3000, POST = 3000;
    const er = mulberry(seed + 200), eng = new Engine({ now: 0, rng: { randFloat: () => (er() * 4294967295 + 0.5) / 4294967296, randInt: n => Math.floor(er() * n) } }), ev = new Eventos(eng, { slots, rng: mulberry(seed), now: 0, auto: false });
    const rnd = mulberry(seed + 100);
    // la duración se conoce al disparar: primero se simula sin audio para saberla (misma semilla → misma corrida)
    const probe = new Eventos(new Engine({ now: 0 }), { slots, rng: mulberry(seed), now: 0, auto: false });
    for (let t = 50; t <= PRE; t += 50) { probe.update(t); probe.engine.update(t); }
    const pi = probe.disparar('gritadera', PRE, { nivel }), DUR = (pi.tFin - PRE) + PRE + POST;
    const ctx = new OfflineAudioContext(2, Math.ceil(DUR / 1000 * R), R);
    const a = new Audio(ctx, { engine: eng, eventos: ev, scene, rnd, vol: 0.7, base: '${URL}assets/sonidos/' });
    await a.cargar();
    // voces: se anotan los inicios y largos para contar cuántas suenan a la vez
    const voces = []; const tocar0 = a.tocar.bind(a);
    a.tocar = (n, o = {}) => { const r = tocar0(n, o); if (r && n.startsWith('grito') && !o.loop) voces.push([a.t + (o.cuando || 0), r.s.buffer.duration / r.s.playbackRate.value]); return r; };
    ev.cue = (n, id) => a.cue(n, id);
    let inst = null; const curva = [];
    for (let t = 50; t <= DUR; t += 50) {
      a.tAudio = t / 1000;
      if (t === PRE) inst = ev.disparar('gritadera', t, { nivel });
      ev.update(t); const letras = eng.update(t); a.onLetras(letras); a.paso(t);
      if (t % 250 === 0) curva.push([t / 1000, inst && !inst.done ? inst.set.size : 0, +eng.totalRate.toFixed(1)]);
    }
    const buf = await ctx.startRendering();
    const L = buf.getChannelData(0), Rr = buf.getChannelData(1);
    let pico = 0; for (let i = 0; i < L.length; i++) { const v = Math.max(Math.abs(L[i]), Math.abs(Rr[i])); if (v > pico) pico = v; }
    const W = R / 4, rms = [];
    for (let i = 0; i + W <= L.length; i += W) { let s = 0; for (let j = i; j < i + W; j++) s += (L[j] * L[j] + Rr[j] * Rr[j]) / 2; rms.push([+((i + W / 2) / R).toFixed(3), +Math.sqrt(s / W).toFixed(5)]); }
    const sonando = curva.map(([t]) => voces.filter(([t0, d]) => t0 <= t && t < t0 + d).length);
    out[nivel] = { meta: inst.meta, pico: inst.pico, tPRE: PRE / 1000, fases: { subida: inst.tSubida / 1000, pico: inst.tPico / 1000, bajada: inst.tBajada / 1000, descanso: inst.tDescanso / 1000, fin: inst.tFin / 1000 },
      picoMuestra: pico, rms, curva, sonando, voces: voces.length };
  }
  return out;
})()`);
await c.cerrar();

// ---- análisis: la envolvente sigue la curva ----
const db = x => 20 * Math.log10(Math.max(x, 1e-6));
const prom = a => a.reduce((x, y) => x + y, 0) / (a.length || 1);
let fallos = 0; const ok = (cond, msg) => { console.log((cond ? 'OK   ' : 'FALLA') + ' ' + msg); if (!cond) fallos++; };
const f1 = x => x.toFixed(1).replace('.', ',');
const resumen = {};
for (const [nivel, r] of Object.entries(res)) {
  const F = r.fases, en = (a, b) => r.rms.filter(([t]) => t >= a && t < b).map(([, v]) => v);
  const antes = prom(en(0.5, r.tPRE)), subida1 = prom(en(F.subida, (F.subida + F.pico) / 2)), subida2 = prom(en((F.subida + F.pico) / 2, F.pico));
  const pico = prom(en(F.pico, F.bajada)), bajada = prom(en(F.bajada, F.descanso)), descanso = prom(en(F.descanso + 1, F.fin));
  // correlación entre gritones y voces sonando, y entre gritones y RMS (de la gritadera)
  const corr = (x, y) => { const mx = prom(x), my = prom(y); let a = 0, b = 0, c2 = 0; for (let i = 0; i < x.length; i++) { a += (x[i] - mx) * (y[i] - my); b += (x[i] - mx) ** 2; c2 += (y[i] - my) ** 2; } return a / Math.sqrt(b * c2); };
  const idx = r.curva.map(([t], i) => i).filter(i => r.curva[i][0] >= r.tPRE && r.curva[i][0] < F.fin);
  const nG = idx.map(i => r.curva[i][1]), son = idx.map(i => r.sonando[i]);
  const rmsAt = t => { const m = r.rms.reduce((b, x) => Math.abs(x[0] - t) < Math.abs(b[0] - t) ? x : b); return m[1]; };
  const rG = idx.map(i => rmsAt(r.curva[i][0]));
  // series suavizadas con 1 s (4 puntos) para que pocas voces al azar no dominen
  const suav = a => a.map((_, i) => prom(a.slice(Math.max(0, i - 2), i + 2)));
  const cV = corr(suav(nG), suav(son)), cR = corr(suav(nG), suav(rG));
  console.log(`\n[${nivel}] meta ${r.meta} · RMS (dB): antes ${f1(db(antes))} · 1ª mitad subida ${f1(db(subida1))} · 2ª mitad ${f1(db(subida2))} · pico ${f1(db(pico))} · bajada ${f1(db(bajada))} · descanso ${f1(db(descanso))}`);
  ok(subida1 < subida2 && subida2 < pico, `[${nivel}] la envolvente sube: subida ${f1(db(subida1))} → ${f1(db(subida2))} → pico ${f1(db(pico))} dB`);
  ok(bajada < pico && descanso < bajada, `[${nivel}] baja después del pico: pico ${f1(db(pico))} → bajada ${f1(db(bajada))} → descanso ${f1(db(descanso))} dB`);
  ok(cV > 0.8, `[${nivel}] gritos sonando siguen a los gritones: correlación ${cV.toFixed(2)} (máx. ${Math.max(...son)} voces a la vez, ${r.voces} gritos en total)`);
  ok(cR > 0.6, `[${nivel}] RMS de la salida sigue a los gritones: correlación ${cR.toFixed(2)}`);
  ok(r.picoMuestra <= 1.0, `[${nivel}] pico de muestra a la salida ${r.picoMuestra.toFixed(3)} (${f1(db(r.picoMuestra))} dBFS) ≤ 1,0`);
  resumen[nivel] = { meta: r.meta, fases: F, rmsDb: { antes: db(antes), subida1: db(subida1), subida2: db(subida2), pico: db(pico), bajada: db(bajada), descanso: db(descanso) },
    correlacionVoces: cV, correlacionRms: cR, vocesMax: Math.max(...son), gritos: r.voces, picoMuestra: r.picoMuestra, rms: r.rms, curva: r.curva, sonando: r.sonando, tPRE: r.tPRE };
}
writeFileSync(path.join(root, 'progreso', 'F6_render_audio.json'), JSON.stringify(resumen));
console.log(fallos ? `\n${fallos} FALLA(S)` : '\nTodo OK');
process.exit(fallos ? 1 : 0);
