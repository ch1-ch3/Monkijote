// Simulador de partida del modo incremental: un jugador automático (codicioso) compra y mide cuándo llega cada
// letra del mejor comienzo y la línea entera. Sirve para ajustar precios con números (DISENO_INCREMENTAL.md §6).
// Uso: node tools/simular_partida.mjs [corridas=5] [días=30] [--sin-borradores] [--detalle]
// El azar de los hitos es exacto: con tasas λ_k (apariciones/s del comienzo de largo k, decrecientes en k) el mejor
// comienzo nuevo en un paso dt es max{k : U < 1 - e^(-λ_k·dt)} con un único U (acoplamiento monótono: ver un comienzo
// de largo k implica ver todos los más cortos). La plata usa su valor esperado (son miles de palabras por paso).
//
// Borradores (DISENO §6.2): tirar el borrador reinicia plata, monos y mejoras de la granja; quedan el mejor comienzo,
// la tinta y lo que se compró con tinta. Rigor: todo lo que da la tinta es RITMO (tiros por segundo) o reclutamiento,
// nunca la probabilidad de una letra.
import * as M from '../js/incremental/modelo.js';

const args = process.argv.slice(2), flags = new Set(args.filter(a => a.startsWith('--')));
const nums = args.filter(a => !a.startsWith('--'));
const corridas = +nums[0] || 5, dias = +nums[1] || 30;
const CON_BORRADORES = !flags.has('--sin-borradores');
const L = M.LINEA.length;

// Mejoras globales (precio inicial, crecimiento): bananas = ritmo x1,5 a todos; memoria = +1 letra al orangután.
const BANANA = { precio: 2000, crece: +(process.env.B_CRECE ?? 12) };
const MEMORIA = [5e4, 5e6, 5e8, 5e10];
// Reclutadores (como las dimensiones de Antimatter Dimensions): capataz contrata chimpancés; gerente, capataces;
// virrey, gerentes (CON_VIRREY=0 lo saca).
const CAPATAZ = { precio: 2e4, crece: +(process.env.C_CRECE ?? 1.4), sueldo: 2, tasa: 0.05 }, CAPATAZ_P = { precio: 5e6, crece: +(process.env.CP_CRECE ?? 1.5), sueldo: 50, tasa: +(process.env.CP_TASA ?? 0.00012) }, GERENTE = { precio: 2e7, crece: +(process.env.G_CRECE ?? 1.6), sueldo: 200, tasa: 0.02 };
const VIRREY = { precio: +(process.env.V_PRECIO ?? 2e11), crece: +(process.env.V_CRECE ?? 1.8), sueldo: 5000, tasa: +(process.env.V_TASA ?? 0.01) };
const CON_VIRREY = process.env.CON_VIRREY !== '0';

// ---- Borradores: parámetros a ajustar ----
// Para tirar el borrador n (desde 0) hay que haber ganado 10^(desde + paso·n) de plata en él (como el costo creciente
// de los Dimension Boost). Tinta: 1 + una más por cada `raiz` órdenes de magnitud por encima del requisito.
const TINTA = { desde: +(process.env.T_DESDE ?? 9), paso: +(process.env.T_PASO ?? 0.7), raiz: +(process.env.T_RAIZ ?? 99) };
// Modo 'ad' (como los Infinity Points de Antimatter Dimensions): tinta = floor(10^((log10 ganado − desde)/raiz)), sin
// requisito creciente; el jugador tira cuando la tinta que ganaría es al menos FACTOR veces la que juntó en toda la partida.
const MODO = process.env.MODO ?? 'fijo', FACTOR = +(process.env.FACTOR ?? 1);
// Releer el borrador: cada letra del mejor comienzo que ya estaba al tirarlo multiplica el ritmo.
const RELEER = +(process.env.RELEER ?? 1.05);
// Mejoras de tinta: precio = base · crece^nivel.
const PLUMA = { base: 1, crece: +(process.env.P_CRECE ?? 3), efecto: +(process.env.P_EF ?? 1.1) };     // ritmo a todos los monos
const SILBATO = { base: 2, crece: +(process.env.S_CRECE ?? 4), efecto: +(process.env.S_EF ?? 1.3) };   // ritmo de los reclutadores
const IMPRENTA = { base: 1, crece: +(process.env.I_CRECE ?? 1.5), efecto: +(process.env.I_EF ?? 2) };
// Modo 'fijo': cada mejora cuesta siempre 1 tinta (como los Dimension Boost: el premio por borrador es parejo) y el
// jugador automático reparte en ciclo según CICLO (letras: i imprenta, p pluma, s silbato).
const CICLO = process.env.CICLO ?? 'ipis'; // plata ×2 (no toca ritmo ni P)

function nuevaGranja(p) {
  Object.assign(p, {
    plata: 20, ganado: 0, tBorr: 0,
    sec: { plata: { monos: { chimpance: 1 } }, palabras: { monos: {} }, biblioteca: { monos: {}, memoria: 0 } },
    compras: {}, bananas: 0, capataz: 0, gerente: 0, gerCompras: 0, virrey: 0, gerFrac: 0, chimpFrac: 0, capFrac: 0, capP: 0, aullFrac: 0, capCompras: 0,
  });
}
function nuevaPartida() {
  const p = { t: 0, mejor: 0, linea: null, hitos: [], tinta: 0, pluma: 0, silbato: 0, imprenta: 0, releidas: 0, borradores: [], acciones: [] };
  nuevaGranja(p); return p;
}
const nCompras = (p, k) => p.compras[k] || 0;
const precioMono = (p, t) => M.TIPOS[t].precio * Math.pow(M.TIPOS[t].crece, nCompras(p, t));
const ritmoPerm = p => Math.pow(PLUMA.efecto, p.pluma) * Math.pow(RELEER, p.releidas);
const reclut = p => Math.pow(SILBATO.efecto, p.silbato);
const mult = p => Math.pow(1.5, p.bananas) * ritmoPerm(p);
const hojas = p => Object.values(p.sec).map(s => M.hoja(s, { bananas: mult(p) }));
function ingreso(p) {
  let s = 0; for (const h of hojas(p)) s += M.plataPorSeg(h);
  s *= Math.pow(IMPRENTA.efecto, p.imprenta);
  let sueldo = 0; for (const x of Object.values(p.sec)) sueldo += M.SUELDO(x);
  return s - sueldo - p.capataz * CAPATAZ.sueldo - p.capP * CAPATAZ_P.sueldo - p.gerente * GERENTE.sueldo - p.virrey * VIRREY.sueldo;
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
  // el precio del capataz sube con los comprados, no con los que contrata el gerente
  o.push({ nombre: 'capataz', precio: CAPATAZ.precio * Math.pow(CAPATAZ.crece, p.capCompras), aplicar: q => { q.capataz++; q.capCompras++; } });
  // capataz de palabras: contrata aulladores (con su sueldo); se valora por los que trae en 1 h
  o.push({ nombre: 'capataz palabras', precio: CAPATAZ_P.precio * Math.pow(CAPATAZ_P.crece, p.capP), aplicar: q => { q.capP++;
    q.sec.palabras.monos.aullador = (q.sec.palabras.monos.aullador || 0) + CAPATAZ_P.tasa * reclut(q) * 3600; } });
  if (p.capataz >= 5) o.push({ nombre: 'gerente', precio: GERENTE.precio * Math.pow(GERENTE.crece, p.gerCompras), aplicar: q => { q.gerente++; q.gerCompras++; } });
  if (CON_VIRREY && p.gerente >= 5) o.push({ nombre: 'virrey', precio: VIRREY.precio * Math.pow(VIRREY.crece, p.virrey), aplicar: q => { q.virrey++; } });
  return o;
}
const copia = p => { const { acciones, borradores, hitos, ...r } = p; return JSON.parse(JSON.stringify(r)); };

// Jugador codicioso: primero lo que se paga solo en menos de 1 h (o de la mitad de lo que lleva el borrador, si es más:
// una compra que se paga antes de tirarlo conviene); si no, lo que más baja el tiempo esperado de
// la línea por cada peso (en logaritmos). Los reclutadores se valoran por los chimpancés que van a traer.
function decidir(p) {
  const base = ingreso(p), lgL = lgTasa(p, L), plazo = Math.max(3600, 0.5 * (p.t - p.tBorr));
  let mejorPlata = null, mejorCaza = null;
  for (const op of opciones(p)) {
    if (op.precio > p.plata) continue;
    const q = copia(p); op.aplicar(q);
    let dI = ingreso(q) - base;
    if (op.nombre === 'capataz') dI += CAPATAZ.tasa * reclut(p) * 3600 * mult(p) * M.plataPorLetra(0, null) / 2;
    if (op.nombre === 'virrey') dI += VIRREY.tasa * GERENTE.tasa * CAPATAZ.tasa * reclut(p) ** 3 * 3600 * 1800 * 1200 * mult(p) * M.plataPorLetra(0, null) / 8;
    if (op.nombre === 'gerente') dI += GERENTE.tasa * CAPATAZ.tasa * reclut(p) ** 2 * 3600 * 1800 * mult(p) * M.plataPorLetra(0, null) / 4;
    if (dI > 0 && op.precio / dI < plazo && (!mejorPlata || op.precio / dI < mejorPlata.pb)) mejorPlata = { op, pb: op.precio / dI };
    const dL = lgTasa(q, L) - lgL;
    if (dL > 0.002 && ingreso(q) > 0) { const v = dL / Math.log10(op.precio + 10); if (!mejorCaza || v > mejorCaza.v) mejorCaza = { op, v }; }
  }
  const el = mejorPlata?.op ?? mejorCaza?.op;
  if (!el) return false;
  p.plata -= el.precio; el.aplicar(p); return el.nombre;
}

// ---- Borradores ----
const requisito = p => TINTA.desde + TINTA.paso * p.borradores.length; // log10 de la plata a ganar
const tintaPorGanado = (p, g = p.ganado) => {
  if (!(g > 0)) return 0;
  if (MODO === 'ad') return Math.floor(Math.pow(10, (Math.log10(g) - TINTA.desde) / TINTA.raiz));
  const e = Math.log10(g) - requisito(p); return e >= 0 ? 1 + Math.floor(e / TINTA.raiz) : 0; };
function tirarBorrador(p) {
  const gana = tintaPorGanado(p);
  p.borradores.push({ t: p.t, gana, durac: p.t - p.tBorr, mejor: p.mejor });
  p.tinta += gana; p.tintaTotal = (p.tintaTotal || 0) + gana; p.releidas = p.mejor;
  nuevaGranja(p); p.tBorr = p.t;
  if (MODO === 'fijo') {
    const nom = { i: 'imprenta', p: 'pluma', s: 'silbato' };
    while (p.tinta >= 1) { p[nom[CICLO[p.gastos = (p.gastos || 0), p.gastos % CICLO.length]]]++; p.gastos++; p.tinta--; }
    return;
  }
  // gasta la tinta: lo más barato primero
  for (;;) {
    const ops = [['pluma', PLUMA], ['silbato', SILBATO], ['imprenta', IMPRENTA]].map(([k, c]) => [k, c.base * Math.pow(c.crece, p[k])]).sort((a, b) => a[1] - b[1]);
    if (ops[0][1] > p.tinta) break;
    p.tinta -= ops[0][1]; p[ops[0][0]]++;
  }
}
// Cuándo tirar: ya cumple el requisito y la próxima gota de tinta tardaría (al ingreso de ahora, que es pesimista)
// más de la mitad de lo que lleva este borrador.
function quiereTirar(p) {
  const dur = p.t - p.tBorr, gana = tintaPorGanado(p);
  if (gana < 1) return false;
  if (MODO === 'ad') return gana >= FACTOR * (p.tintaTotal || 0);
  const falta = Math.pow(10, requisito(p) + TINTA.raiz * gana) - p.ganado, ing = ingreso(p);
  return ing <= 0 || falta / ing > 0.5 * dur;
}

function correr(semilla) {
  let s = semilla >>> 0; const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) + 0.5) / 4294967296;
  const p = nuevaPartida(), fin = dias * 86400;
  let dt = 1, proxLog = 0; const log = [];
  while (p.t < fin && !p.linea) {
    if (CON_BORRADORES && quiereTirar(p)) { tirarBorrador(p); p.acciones.push(p.t); }
    let compro = false;
    for (let i = 0; i < 20 && decidir(p); i++) compro = true;
    if (compro) p.acciones.push(p.t);
    // reclutadores: los gerentes contratan capataces y los capataces, chimpancés (con su sueldo)
    const r = reclut(p);
    p.gerFrac += p.virrey * VIRREY.tasa * r * dt; const ng = Math.floor(p.gerFrac); p.gerFrac -= ng; p.gerente += ng;
    p.capFrac += p.gerente * GERENTE.tasa * r * dt; const nc = Math.floor(p.capFrac); p.capFrac -= nc; p.capataz += nc;
    p.chimpFrac += p.capataz * CAPATAZ.tasa * r * dt; const nch = Math.floor(p.chimpFrac); p.chimpFrac -= nch;
    p.sec.plata.monos.chimpance += nch;
    p.aullFrac += p.capP * CAPATAZ_P.tasa * r * dt; const na = Math.floor(p.aullFrac); p.aullFrac -= na;
    p.sec.palabras.monos.aullador = (p.sec.palabras.monos.aullador || 0) + na;
    const ing = ingreso(p);
    p.plata = Math.max(0, p.plata + ing * dt); if (ing > 0) p.ganado += ing * dt;
    // hitos: un solo U para todos los largos (exacto, ver arriba)
    const U = rnd();
    for (let k = L; k > p.mejor; k--) {
      const lam = Math.pow(10, lgTasa(p, k));
      if (U < -Math.expm1(-lam * dt)) { for (let j = p.mejor + 1; j <= k; j++) p.hitos[j] = p.t; p.mejor = k; break; }
    }
    if (p.mejor === L) p.linea = p.t;
    if (p.t >= proxLog) { log.push({ t: p.t, plata: p.plata, ing: ingreso(p), lgL: lgTasa(p, L), mejor: p.mejor,
      m: JSON.stringify(Object.fromEntries(Object.entries(p.sec).map(([k, v]) => [k, v.monos]))), b: p.bananas, mem: p.sec.biblioteca.memoria, cap: p.capataz, ger: p.gerente, cp: p.capP,
      nb: p.borradores.length, pl: p.pluma, si: p.silbato, rel: p.releidas }); proxLog += 6 * 3600; }
    const tr = p.t - p.tBorr;
    p.t += dt; dt = tr < 600 ? 1 : tr < 7200 ? 10 : 60;
  }
  return { p, log };
}

// Huecos sin nada que hacer: horas (desde la primera) en las que el jugador no compró ni tiró un borrador.
function huecos(p) {
  const fin = p.linea ?? dias * 86400, horas = Math.floor(fin / 3600);
  const con = new Set(p.acciones.map(t => Math.floor(t / 3600)));
  let vacias = 0, peor = 0, ant = 0;
  for (let h = 1; h < horas; h++) if (!con.has(h)) vacias++;
  for (const t of p.acciones) { peor = Math.max(peor, t - ant); ant = t; }
  peor = Math.max(peor, fin - ant);
  // por día: horas vacías
  const porDia = []; for (let h = 1; h < horas; h++) { const d = Math.floor(h / 24); porDia[d] = (porDia[d] || 0) + (con.has(h) ? 0 : 1); }
  // horas vacías según cuánto llevaba el borrador
  const inicios = [0, ...p.borradores.map(b => b.t)], cubo = [0, 0, 0, 0];
  for (let h = 1; h < horas; h++) if (!con.has(h)) {
    const t = h * 3600; let ini = 0; for (const x of inicios) if (x <= t) ini = x;
    const tr = t - ini; cubo[tr < 6 * 3600 ? 0 : tr < 86400 ? 1 : tr < 3 * 86400 ? 2 : 3]++;
  }
  return { cubo, vacias, horas: horas - 1, peor, diasConHueco: porDia.filter(x => x > 0).length, dias: porDia.length };
}

const fmt = t => t == null ? '—' : t < 3600 ? (t / 60).toFixed(1) + ' min' : t < 172800 ? (t / 3600).toFixed(1) + ' h' : (t / 86400).toFixed(1) + ' d';
console.log(CON_BORRADORES ? `Con borradores · requisito 10^(${TINTA.desde} + ${TINTA.paso}·n), +1 tinta cada ${TINTA.raiz} órdenes · releer ×${RELEER} · ` + (MODO === 'fijo' ? `modo fijo (1 tinta cada mejora, ciclo ${CICLO}): pluma ritmo ×${PLUMA.efecto} · silbato reclutadores ×${SILBATO.efecto} · imprenta plata ×${IMPRENTA.efecto}` : `modo ${MODO}: precios pluma ×${PLUMA.crece} · silbato ×${SILBATO.crece} · imprenta ×${IMPRENTA.crece}`) : 'Sin borradores');
const res = [];
for (let c = 0; c < corridas; c++) {
  const { p, log } = correr(12345 + c * 7919);
  res.push(p);
  if (c === 0 && flags.has('--detalle')) {
    console.log('Corrida 1, cada 6 h: tiempo | plata | ingreso/s | log10 λ línea | mejor | borradores, pluma, silbato, releídas | bananas, memoria, capataces, gerentes | monos');
    for (const x of log) console.log(`${fmt(x.t).padStart(8)} | ${x.plata.toExponential(1).padStart(8)} | ${x.ing.toExponential(1).padStart(8)} | ${x.lgL.toFixed(1).padStart(6)} | «${M.LINEA.slice(0, x.mejor)}» | B${x.nb} p${x.pl} s${x.si} r${x.rel} | b${x.b} k${x.mem} c${x.cap} g${x.ger} cp${x.cp} | ${x.m}`);
  }
}
console.log(`\nHitos del mejor comienzo (${corridas} corridas, máx ${dias} días):`);
const med = a => { const v = a.map(x => x ?? Infinity).sort((x, y) => x - y); return v[Math.floor(v.length / 2)]; };
for (let k = 1; k <= L; k++) console.log(`${String(k).padStart(2)} «${M.LINEA.slice(0, k)}»`.padEnd(32) + res.map(p => fmt(p.hitos[k]).padStart(9)).join('') + '  | mediana ' + (isFinite(med(res.map(p => p.hitos[k]))) ? fmt(med(res.map(p => p.hitos[k]))) : '—'));
const llegan = res.filter(p => p.linea != null).length;
const lineas = res.map(p => p.linea).filter(x => x != null).sort((a, b) => a - b);
console.log(`\nLínea entera: ${llegan}/${corridas} partidas; mediana ${isFinite(med(res.map(p => p.linea))) ? fmt(med(res.map(p => p.linea))) : 'más de ' + dias + ' d'}` +
  (lineas.length ? `; de ${fmt(lineas[0])} a ${fmt(lineas.at(-1))}` : ''));
console.log('\nPor partida: borradores | primero | último | pluma, silbato | horas sin nada que hacer | peor espera | días con alguna hora vacía');
for (const p of res) {
  const h = huecos(p), b = p.borradores;
  console.log(`${String(b.length).padStart(4)} | ${fmt(b[0]?.t).padStart(8)} | ${fmt(b.at(-1)?.t).padStart(8)} | p${p.pluma} s${p.silbato} i${p.imprenta} | ${h.vacias}/${h.horas} (${(100 * h.vacias / Math.max(1, h.horas)).toFixed(1)} %) | ${fmt(h.peor)} | ${h.diasConHueco}/${h.dias}`);
}

{ const hs = res.map(huecos), vac = hs.reduce((a, h) => a + h.vacias, 0), tot = hs.reduce((a, h) => a + h.horas, 0);
  const pb = res.map(p => p.borradores[0]?.t ?? Infinity).sort((a, b) => a - b);
  console.log(`RESUMEN línea ${llegan}/${corridas} mediana ${isFinite(med(res.map(p => p.linea))) ? fmt(med(res.map(p => p.linea))) : '>' + dias + ' d'}` +
    ` · horas vacías ${(100 * vac / Math.max(1, tot)).toFixed(1)} % · peor espera ${fmt(Math.max(...hs.map(h => h.peor)))}` +
    ` · vacías por edad del borrador <6h/6-24h/1-3d/>3d ${[0,1,2,3].map(i => hs.reduce((a, h) => a + h.cubo[i], 0)).join('/')}` +
    ` · borradores med ${med(res.map(p => p.borradores.length))} · primero ${fmt(pb[0])}–${fmt(pb.at(-1))}`); }
