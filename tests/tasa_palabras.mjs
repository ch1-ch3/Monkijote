// Prueba de la lista, del detector y de la tasa de palabras:  node tests/tasa_palabras.mjs [horas]
// Usa el motor y el detector reales, con tiempo virtual (sin navegador).
import { Engine, KEYS, KEY_INDEX } from '../js/engine.js';
import { WordDetector, MIN_LEN } from '../js/words.js';
import { PALABRAS } from '../js/palabras.js';
import { writeFileSync, mkdirSync } from 'node:fs';

let fallos = 0;
const ok = (c, msg) => { console.log((c ? 'OK   ' : 'FALLA') + ' ' + msg); if (!c) fallos++; };
const HORAS = Number(process.argv[2] || 2);

// ---- 1) La lista
{
  ok(PALABRAS.length >= 3000 && PALABRAS.length <= 5000, `Lista: ${PALABRAS.length} palabras (entre 3.000 y 5.000)`);
  ok(new Set(PALABRAS).size === PALABRAS.length, 'Lista: sin duplicados');
  ok(PALABRAS.every(w => /^[A-ZÑ]+$/.test(w)), 'Lista: solo A–Z y Ñ en mayúsculas (sin tildes, sin diéresis)');
  ok(PALABRAS.every(w => w.length >= MIN_LEN), 'Lista: todas de 4 letras o más');
  ok(PALABRAS.every(w => [...w].every(c => KEY_INDEX.has(c))), 'Lista: todas se pueden escribir con las 33 teclas');
  for (const w of ['MONO', 'BANANA', 'QUIJOTE', 'MANCHA', 'SANCHO', 'HIDALGO', 'TECLA', 'CASA', 'CASAS', 'NIÑO', 'CANCION'])
    ok(PALABRAS.includes(w), `Lista incluye ${w}`);
}

// Motor con letras escritas a mano: texto y autores por letra.
function engineWith(text, ids) {
  const e = new Engine({ now: 0 });
  for (let i = 0; i < text.length; i++) {
    e.keyBuf[i] = KEY_INDEX.get(text[i]); e.idBuf[i] = ids ? ids[i] : (i * 7) % 100; e.tBuf[i] = i; e.count++;
  }
  return e;
}
const run = (text, ids) => { const e = engineWith(text, ids); const d = new WordDetector(e, PALABRAS, { from: 0 }); const r = d.poll(); r.push(...(d._flush(r), [])); return { e, r }; };

// ---- 2) Detector: casos a mano
{
  const ids = [12, 47, 3, 88, 5];
  const a = run('XXCASAXX', [0, 0, ...ids.slice(0, 4), 0, 0]);
  ok(a.r.length === 1 && a.r[0].palabra === 'CASA' && a.r[0].inicio === 2 && JSON.stringify(a.r[0].autores) === '[12,47,3,88]',
    'CASA con 4 autores (#12 #47 #3 #88) detectada una vez, con inicio y autores correctos');
  const b = run('XXCASAS XX', [0, 0, 12, 47, 3, 88, 5, 0, 0, 0]);
  ok(b.r.length === 1 && b.r[0].palabra === 'CASAS', 'CASAS no deja registrada también CASA (coincidencia más larga)');
  const c = run('CASA CASAS', undefined);
  ok(c.r.map(x => x.palabra).join() === 'CASA,CASAS', 'Espacio entre medio: CASA y CASAS son dos hallazgos');
  const d = run('QWRTMONOSZ', undefined);
  ok(d.r.map(x => x.palabra).join() === 'MONOS', 'Subcadena sin espacios alrededor (D10): MONOS dentro de QWRTMONOSZ');
  const f = run('CASAÑO', undefined);
  ok(f.r.length >= 1 && f.r[0].palabra.startsWith('CASA'), 'La Ñ cuenta como letra');
}

// ---- 3) Detector contra fuerza bruta en un flujo real (maximales: no contenidas en otra)
function bruto(e) {
  const hits = []; let i = 0; const n = e.count;
  const max = Math.max(...PALABRAS.map(w => w.length)), S = new Set(PALABRAS);
  while (i < n) {
    if (!/[A-ZÑ]/.test(KEYS[e.keyAt(i)])) { i++; continue; }
    let j = i; let s = '';
    while (j < n && /[A-ZÑ]/.test(KEYS[e.keyAt(j)])) { s += KEYS[e.keyAt(j)]; j++; }
    const occ = [];
    for (let a = 0; a < s.length; a++) for (let l = MIN_LEN; l <= Math.min(max, s.length - a); l++) if (S.has(s.substr(a, l))) occ.push([a, a + l - 1]);
    for (const [a, b] of occ) if (!occ.some(([c, d]) => (c <= a && d >= b) && (c !== a || d !== b))) hits.push(`${s.substr(a, b - a + 1)}@${i + a}`);
    i = j;
  }
  return hits;
}
{
  const e = new Engine({ now: 0 }); let t = 0;
  while (e.count < 60000) { t += 50; e.update(t); }
  const d = new WordDetector(e, PALABRAS, { from: 0 }); const r = d.poll(); d._flush(r);
  const got = r.map(x => `${x.palabra}@${x.inicio}`).sort(), want = bruto(e).sort();
  ok(got.join('|') === want.join('|'), `Detector = fuerza bruta en ${e.count} letras reales (${got.length} hallazgos)`);
  ok(r.every(h => h.autores.length === h.palabra.length && h.autores.every((m, k) => m === e.monkeyAt(h.inicio + k))
      && [...h.palabra].every((c, k) => KEYS[e.keyAt(h.inicio + k)] === c)),
    'Cada hallazgo: letras y autores coinciden con keyAt/monkeyAt del motor');
  ok(r.some(h => new Set(h.autores).size > 1), 'Hay palabras armadas entre varios monos');
}

// ---- 4) Simulación larga por velocidad (F5, D22): ½×, 1×, 2×, 3×
function simular(speed) {
  const e = new Engine({ now: 0, speed }); const d = new WordDetector(e, PALABRAS, { from: 0 });
  const T = HORAS * 3600 * 1000, byLen = {}, times = [];
  let t = 0;
  const t0 = Date.now();
  while (t < T) {
    t += 50; e.update(t);
    for (const h of d.poll()) { const L = h.palabra.length; byLen[L] = (byLen[L] || 0) + 1; times.push([L, h.t]); }
  }
  return { speed, e, byLen, times, secs: t / 1000, wall: (Date.now() - t0) / 1000 };
}
const VELOCIDADES = [0.5, 1, 2, 3], resumen = [];
for (const v of VELOCIDADES) {
  const sim = simular(v), { e, byLen, times, secs } = sim;
  const lens = Object.keys(byLen).map(Number).sort((a, b) => a - b);
  const cumAt = L => lens.filter(x => x >= L).reduce((s, x) => s + byLen[x], 0);
  const fila = { velocidad: v, letrasPorSeg: e.count / secs, ritmoConfig: e.totalRate, cada4: secs / cumAt(4), cada5: secs / cumAt(5), porHora4: cumAt(4) / HORAS, porHora5: cumAt(5) / HORAS };
  resumen.push(fila);
  console.log(`
[${String(v).replace('.', ',')}×] ${(secs / 3600).toFixed(2)} h virtuales, ${e.count} letras (${(e.count / secs).toFixed(1)}/s; configurado ${e.totalRate.toFixed(1)}), ${sim.wall.toFixed(1)} s reales`);
  console.log(`   ≥4 letras: una cada ${fila.cada4.toFixed(1)} s (${fila.porHora4.toFixed(0)}/h) · ≥5 ("raras"): una cada ${(fila.cada5 / 60).toFixed(1)} min (${fila.porHora5.toFixed(1)}/h)`);
  ok(Math.abs(e.count / secs - e.totalRate) / e.totalRate < 0.01, `[${v}×] ritmo medido = configurado (±1 %)`);
  if (v !== 1) continue;
  // detalle por largo y umbrales, con la velocidad por defecto
  console.log('largo | hallazgos | por hora | cada (s)');
  for (const L of lens) console.log(`${String(L).padStart(5)} | ${String(byLen[L]).padStart(9)} | ${(byLen[L] / HORAS).toFixed(1).padStart(8)} | ${(secs / byLen[L]).toFixed(1).padStart(8)}`);
  ok(e.totalRate >= 90 && e.totalRate <= 110, `1×: ~1 tecla/s por mono → ${e.totalRate.toFixed(1)} letras/s en total (90–110)`);
  ok(fila.cada4 >= 10 && fila.cada4 <= 60, `1×: una palabra de ≥4 letras cada ${fila.cada4.toFixed(1)} s (criterio 10–60 s)`);
  let hist = 4; while (hist < 16 && secs / cumAt(hist) < 2) hist++;
  ok(hist <= 5, `Historial: con ≥${hist} letras entra 1 cada ${(secs / cumAt(hist)).toFixed(2)} s (límite 2 s)`);
  const hs = times.filter(([L]) => L >= 4).map(x => x[1]).sort((a, b) => a - b);
  let burst = 0; for (let i = 0, j = 0; i < hs.length; i++) { while (hs[i] - hs[j] > 2000) j++; burst = Math.max(burst, i - j + 1); }
  console.log(`Máximo de palabras ≥4 en una ventana de 2 s (1×): ${burst}`);
  fila.porLargo = lens.map(L => ({ L, n: byLen[L], cada: secs / byLen[L] })); fila.rafagaMax2s = burst;
}
// la tasa de palabras escala con la velocidad: misma probabilidad por letra.
// Se compara cada velocidad con la probabilidad combinada de todas, usando el ruido de un conteo de Poisson
// (|z| < 3,5 → falso fallo ≈ 0,2 % por corrida con 4 velocidades). Antes: ±15 % contra 1×, que fallaba por azar.
{
  const hits = x => x.porHora4 * HORAS, letras = x => x.letrasPorSeg * HORAS * 3600;
  const p = resumen.reduce((s, x) => s + hits(x), 0) / resumen.reduce((s, x) => s + letras(x), 0);
  for (const x of resumen) {
    const esp = p * letras(x), z = (hits(x) - esp) / Math.sqrt(esp);
    ok(Math.abs(z) < 3.5, `[${x.velocidad}×] ${hits(x)} palabras ≥4 en ${Math.round(letras(x))} letras; esperado ${esp.toFixed(0)} con la misma probabilidad por letra (z=${z.toFixed(2)}, límite 3,5)`);
  }
}
mkdirSync(new URL('../progreso/', import.meta.url), { recursive: true }); writeFileSync(new URL('../progreso/F5_tasa.json', import.meta.url), JSON.stringify({ horas: HORAS, resumen }, null, 1));
console.log(fallos ? `\n${fallos} FALLO(S)` : '\nTodo OK');
process.exit(fallos ? 1 : 0);
