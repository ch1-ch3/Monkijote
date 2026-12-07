// Simulador de partida del modo incremental: un jugador automático (codicioso) compra y mide cuándo llega cada
// letra del mejor comienzo y la línea entera. Sirve para ajustar precios con números (DISENO_INCREMENTAL.md §6).
// Uso: node tools/simular_partida.mjs [corridas=5] [días=30]
// El azar de los hitos es exacto: con tasas λ_k (apariciones/s del comienzo de largo k, decrecientes en k) el mejor
// comienzo nuevo en un paso dt es max{k : U < 1 - e^(-λ_k·dt)} con un único U (acoplamiento monótono: ver un comienzo
// de largo k implica ver todos los más cortos). La plata usa su valor esperado (son miles de palabras por paso).
import * as M from '../js/incremental/modelo.js';

const corridas = +process.argv[2] || 5, dias = +process.argv[3] || 30;
const L = M.LINEA.length;

// Mejoras globales (precio inicial, crecimiento): bananas = ritmo x1,5 a todos; memoria = +1 letra al orangután.
const BANANA = { precio: 2000, crece: 12 };
const MEMORIA = [5e4, 5e6, 5e8, 5e10];
// Reclutadores (como las dimensiones de Antimatter Dimensions): capataz contrata chimpancés; gerente, capataces.
const CAPATAZ = { precio: 2e4, crece: 1.4, sueldo: 2, tasa: 0.05 }, CAPATAZ_P = { precio: 5e6, crece: 1.5, sueldo: 50, tasa: 0.00012 }, GERENTE = { precio: 2e7, crece: 1.6, sueldo: 200, tasa: 0.02 };

function nuevaPartida() {
  return {
    t: 0, plata: 20, mejor: 0, linea: null, hitos: [],
    sec: { plata: { monos: { chimpance: 1 } }, palabras: { monos: {} }, biblioteca: { monos: {}, memoria: 0 } },
    compras: {}, bananas: 0, capataz: 0, gerente: 0, chimpFrac: 0, capFrac: 0, capP: 0, aullFrac: 0,
  };
}
const nCompras = (p, k) => p.compras[k] || 0;
const precioMono = (p, t) => M.TIPOS[t].precio * Math.pow(M.TIPOS[t].crece, nCompras(p, t));
const mult = p => Math.pow(1.5, p.bananas);
const hojas = p => Object.values(p.sec).map(s => M.hoja(s, { bananas: mult(p) }));
function ingreso(p) {
  let s = 0; for (const h of hojas(p)) s += M.plataPorSeg(h);
  let sueldo = 0; for (const x of Object.values(p.sec)) sueldo += M.SUELDO(x);
  return s - sueldo - p.capataz * CAPATAZ.sueldo - p.capP * CAPATAZ_P.sueldo - p.gerente * GERENTE.sueldo;
}
function lgTasa(p, k) { let lg = -Infinity; for (const h of hojas(p)) lg = M.lgSuma(lg, M.lgTasaPrefijo(h, k)); return lg; }

// Compras posibles: { nombre, precio, aplicar(p) } sobre una copia.
function opciones(p) {
  const o = [];
  const mono = (t, sec) => ({ nombre: `${t}→${sec}`, precio: precioMono(p, t), aplicar: q => {
    q.sec[sec].monos[t] = (q.sec[sec].monos[t] || 0) + 1; q.compras[t] = nCompras(q, t) + 1; } });
  o.push(mono('chimpance', 'plata'), mono('mandril', 'plata'), mono('capuchino', 'plata'), mono('macaco', 'plata'));
  o.push(mono('aullador', 'palabras'), mono('macaco', 'palabras'), mono('orangutan', 'biblioteca'));
  o.push({ nombre: 'banana', precio: BANANA.precio * Math.pow(BANANA.crece, p.bananas), aplicar: q => { q.bananas++; } });
  const m = p.sec.biblioteca.memoria;
  // el primer orangután se evalúa junto con su primera memoria (solo, sin memoria, no mueve nada)
  if (!p.sec.biblioteca.monos.orangutan) o.push({ nombre: 'orangutan+memoria 1', precio: precioMono(p, 'orangutan') + MEMORIA[0], aplicar: q => {
    q.sec.biblioteca.monos.orangutan = 1; q.compras.orangutan = nCompras(q, 'orangutan') + 1; q.sec.biblioteca.memoria = 1; } });
  if (m < 4 && p.sec.biblioteca.monos.orangutan) o.push({ nombre: `memoria ${m + 1}`, precio: MEMORIA[m], aplicar: q => { q.sec.biblioteca.memoria++; } });
  o.push({ nombre: 'capataz', precio: CAPATAZ.precio * Math.pow(CAPATAZ.crece, p.capataz), aplicar: q => { q.capataz++; } });
  // capataz de palabras: contrata aulladores (con su sueldo); se valora por los que trae en 1 h
  o.push({ nombre: 'capataz palabras', precio: CAPATAZ_P.precio * Math.pow(CAPATAZ_P.crece, p.capP), aplicar: q => { q.capP++;
    q.sec.palabras.monos.aullador = (q.sec.palabras.monos.aullador || 0) + CAPATAZ_P.tasa * 3600; } });
  if (p.capataz >= 5) o.push({ nombre: 'gerente', precio: GERENTE.precio * Math.pow(GERENTE.crece, p.gerente), aplicar: q => { q.gerente++; } });
  return o;
}
const copia = p => JSON.parse(JSON.stringify(p));

// Jugador codicioso: primero lo que se paga solo en menos de 10 min; si no, lo que más baja el tiempo esperado de
// la línea por cada peso (en logaritmos). Los reclutadores se valoran por los chimpancés que van a traer en 10 min.
function decidir(p) {
  const base = ingreso(p), lgL = lgTasa(p, L);
  let mejorPlata = null, mejorCaza = null;
  for (const op of opciones(p)) {
    if (op.precio > p.plata) continue;
    const q = copia(p); op.aplicar(q);
    let dI = ingreso(q) - base;
    if (op.nombre === 'capataz') dI += CAPATAZ.tasa * 3600 * mult(p) * M.plataPorLetra(0, null) / 2;
    if (op.nombre === 'gerente') dI += GERENTE.tasa * 3600 * CAPATAZ.tasa * 1800 * mult(p) * M.plataPorLetra(0, null) / 4;
    if (dI > 0 && op.precio / dI < 3600 && (!mejorPlata || op.precio / dI < mejorPlata.pb)) mejorPlata = { op, pb: op.precio / dI };
    const dL = lgTasa(q, L) - lgL;
    if (dL > 0.002 && ingreso(q) > 0) { const v = dL / Math.log10(op.precio + 10); if (!mejorCaza || v > mejorCaza.v) mejorCaza = { op, v }; }
  }
  const el = mejorPlata?.op ?? mejorCaza?.op;
  if (!el) return false;
  p.plata -= el.precio; el.aplicar(p); return el.nombre;
}

function correr(semilla) {
  let s = semilla >>> 0; const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) + 0.5) / 4294967296;
  const p = nuevaPartida(), fin = dias * 86400;
  let dt = 1, proxLog = 0; const log = [];
  while (p.t < fin && !p.linea) {
    for (let i = 0; i < 20 && decidir(p); i++);
    // reclutadores: los gerentes contratan capataces y los capataces, chimpancés (con su sueldo)
    p.capFrac += p.gerente * GERENTE.tasa * dt; const nc = Math.floor(p.capFrac); p.capFrac -= nc; p.capataz += nc;
    p.chimpFrac += p.capataz * CAPATAZ.tasa * dt; const nch = Math.floor(p.chimpFrac); p.chimpFrac -= nch;
    p.sec.plata.monos.chimpance += nch;
    p.aullFrac += p.capP * CAPATAZ_P.tasa * dt; const na = Math.floor(p.aullFrac); p.aullFrac -= na;
    p.sec.palabras.monos.aullador = (p.sec.palabras.monos.aullador || 0) + na;
    p.plata = Math.max(0, p.plata + ingreso(p) * dt);
    // hitos: un solo U para todos los largos (exacto, ver arriba)
    const U = rnd();
    for (let k = L; k > p.mejor; k--) {
      const lam = Math.pow(10, lgTasa(p, k));
      if (U < -Math.expm1(-lam * dt)) { for (let j = p.mejor + 1; j <= k; j++) p.hitos[j] = p.t; p.mejor = k; break; }
    }
    if (p.mejor === L) p.linea = p.t;
    if (p.t >= proxLog) { log.push({ t: p.t, plata: p.plata, ing: ingreso(p), lgL: lgTasa(p, L), mejor: p.mejor,
      m: JSON.stringify(Object.fromEntries(Object.entries(p.sec).map(([k, v]) => [k, v.monos]))), b: p.bananas, mem: p.sec.biblioteca.memoria, cap: p.capataz, ger: p.gerente, cp: p.capP }); proxLog += 6 * 3600; }
    p.t += dt; dt = p.t < 600 ? 1 : p.t < 7200 ? 10 : 60;
  }
  return { p, log };
}

const fmt = t => t == null ? '—' : t < 3600 ? (t / 60).toFixed(1) + ' min' : t < 172800 ? (t / 3600).toFixed(1) + ' h' : (t / 86400).toFixed(1) + ' d';
const res = [];
for (let c = 0; c < corridas; c++) {
  const { p, log } = correr(12345 + c * 7919);
  res.push(p);
  if (c === 0) {
    console.log('Corrida 1, cada 6 h: tiempo | plata | ingreso/s | log10 λ línea | mejor | bananas, memoria, capataces, gerentes | monos');
    for (const x of log) console.log(`${fmt(x.t).padStart(8)} | ${x.plata.toExponential(1).padStart(8)} | ${x.ing.toExponential(1).padStart(8)} | ${x.lgL.toFixed(1).padStart(6)} | «${M.LINEA.slice(0, x.mejor)}» | b${x.b} k${x.mem} c${x.cap} g${x.ger} cp${x.cp} | ${x.m}`);
  }
}
console.log(`\nHitos del mejor comienzo (${corridas} corridas, máx ${dias} días):`);
const med = a => { const v = a.map(x => x ?? Infinity).sort((x, y) => x - y); return v[Math.floor(v.length / 2)]; };
for (let k = 1; k <= L; k++) console.log(`${String(k).padStart(2)} «${M.LINEA.slice(0, k)}»`.padEnd(32) + res.map(p => fmt(p.hitos[k]).padStart(9)).join('') + '  | mediana ' + (isFinite(med(res.map(p => p.hitos[k]))) ? fmt(med(res.map(p => p.hitos[k]))) : '—'));
const llegan = res.filter(p => p.linea != null).length;
console.log(`
Línea entera: ${llegan}/${corridas} partidas; mediana ${isFinite(med(res.map(p => p.linea))) ? fmt(med(res.map(p => p.linea))) : 'más de ' + dias + ' d'}`);
