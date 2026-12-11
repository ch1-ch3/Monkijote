// Simulador de partida del modo incremental: un jugador automático (codicioso) compra y mide cuándo llega cada
// letra del mejor comienzo y la línea entera. Sirve para ajustar precios con números (DISENO_INCREMENTAL.md §6).
// Uso: node tools/simular_partida.mjs [corridas=5] [días=30] [--sin-borradores] [--detalle]
// Cobro por palabra (2026-12-11, js/granja_sala.js): los monos de la sala (hasta VISIBLES=100 de los que teclean)
// cobran cada palabra real; acá se sortea con Poisson por largo de palabra (exacto con letras independientes).
// POR_PALABRA=0 vuelve al promedio para todos. Al final, «PRIMEROS MINUTOS»: cuándo llega cada compra.
// El azar de los hitos es exacto: con tasas λ_k (apariciones/s del comienzo de largo k, decrecientes en k) el mejor
// comienzo nuevo en un paso dt es max{k : U < 1 - e^(-λ_k·dt)} con un único U (acoplamiento monótono: ver un comienzo
// de largo k implica ver todos los más cortos). La plata usa su valor esperado (son miles de palabras por paso).
//
// La economía (precios, Borradores, el paso del tiempo) está en js/incremental/granja.js, la misma que usa el juego.
// Acá quedan el jugador automático y los informes. Los modos de tinta que se descartaron en F16 (tinta exponencial
// tipo Infinity Points, precios geométricos) están descritos en DISENO §7.5.
import * as M from '../js/incremental/modelo.js';
import * as G from '../js/incremental/granja.js';

const args = process.argv.slice(2), flags = new Set(args.filter(a => a.startsWith('--')));
const nums = args.filter(a => !a.startsWith('--'));
const corridas = +nums[0] || 5, dias = +nums[1] || 30;
const CON_BORRADORES = !flags.has('--sin-borradores');
const L = G.L, E = process.env, num = (k, d) => (E[k] != null ? +E[k] : d);

// Los parámetros viven en js/incremental/granja.js (los del juego). Acá solo se pueden pisar para probar
// (variables de entorno), sin tocar el juego.
const C = G.CONF;
G.configurar({
  banana: { crece: num('B_CRECE', C.banana.crece) },
  capataz: { crece: num('C_CRECE', C.capataz.crece), precio: num('C_PRECIO', C.capataz.precio) },
  capatazP: { crece: num('CP_CRECE', C.capatazP.crece), tasa: num('CP_TASA', C.capatazP.tasa) },
  gerente: { crece: num('G_CRECE', C.gerente.crece) },
  virrey: { precio: num('V_PRECIO', C.virrey.precio), crece: num('V_CRECE', C.virrey.crece), tasa: num('V_TASA', C.virrey.tasa) },
  conVirrey: E.CON_VIRREY !== '0',
  tinta: { desde: num('T_DESDE', C.tinta.desde), paso: num('T_PASO', C.tinta.paso) },
  releer: num('RELEER', C.releer),
  pluma: { efecto: num('P_EF', C.pluma.efecto) }, silbato: { efecto: num('S_EF', C.silbato.efecto) },
  imprenta: { efecto: num('I_EF', C.imprenta.efecto) },
  reparto: E.REP === '0' ? false : E.REP ? true : C.reparto, valor: num('VALOR', C.valor), jefeFila: num('JEFE', C.jefeFila),
  capuExp: E.CAPU != null ? +E.CAPU : C.capuExp, plataInicial: num('PLATA0', C.plataInicial), jornal: num('JORNAL', C.jornal),
});
// Precios de los monos (js/incremental/modelo.js, los mismos del juego): PRECIO_macaco=400, CRECE_macaco=1.2, etc.
for (const [k, v] of Object.entries(E)) {
  const m = /^(PRECIO|CRECE)_(\w+)$/.exec(k); if (m && M.TIPOS[m[2]]) M.TIPOS[m[2]][m[1].toLowerCase()] = +v;
}
// Reparto (D66): por defecto el del juego (CONF.repDefecto, si CONF.reparto está prendido). REP="chimpance:6,mandril:2"
// pisa los pesos; REP=0 lo apaga. REP2 y CAMBIO (horas de borrador) para cambiar de reparto a mitad de cada borrador.
const leerRep = x => Object.fromEntries(x.split(',').map(y => y.split(':')).map(([t, w]) => [t, +w]));
const REP = !C.reparto ? null : E.REP && E.REP !== '0' && E.REP !== '1' ? leerRep(E.REP) : { ...C.repDefecto }, REP2 = E.REP2 ? leerRep(E.REP2) : null, CAMBIO = num('CAMBIO', 1e9) * 3600;
// El jugador automático reparte la tinta en ciclo (i imprenta, p pluma, s silbato).
const POR_PALABRA = E.POR_PALABRA !== '0', VISIBLES = num('VISIBLES', 100);
let s2 = 987654321; // mulberry32: un generador malo (LCG con inversión de Poisson) se quedaba en un ciclo y trababa la partida
const rnd2 = () => { s2 = (s2 + 0x6D2B79F5) >>> 0; let t = s2; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return (((t ^ (t >>> 14)) >>> 0) + 0.5) / 4294967296; };
const porLargoQ = new Map();
function porLargo(q) { // [[largo, apariciones esperadas por letra, valor]] para el cartel q
  if (porLargoQ.has(q)) return porLargoQ.get(q);
  const by = {}; for (const w of M.DICC) { let lp = 1; for (const ch of w) lp *= M.pTecla(ch, q, null); by[w.length] = (by[w.length] || 0) + lp; }
  const r = Object.entries(by).map(([l, P]) => [+l, P, M.valor(+l)]); porLargoQ.set(q, r); return r;
}
const gauss = () => Math.sqrt(-2 * Math.log(rnd2())) * Math.cos(2 * Math.PI * rnd2());
function poisson(m) { if (m > 50) return Math.max(0, Math.round(m + Math.sqrt(m) * gauss())); const L = Math.exp(-m); let k = 0, pr = 1; do { k++; pr *= rnd2(); } while (pr > L); return k - 1; }
// Después de G.avanzar (que pagó el promedio de todos): la parte de los de la sala, cambiada por lo que salió.
function porPalabra(p, dt) {
  let N = 0; for (const s of Object.values(p.sec)) N += (s.monos.chimpance || 0) + (s.monos.mandril || 0);
  const share = N > 0 ? Math.min(1, VISIBLES / N) : 0, mp = G.multPlata(p);
  let delta = 0;
  for (const h of G.hojas(p)) {
    let R = 0; for (const m of h.letras) if (m.t !== 'orangutan') R += m.r;
    const Rv = R * share; if (!(Rv > 0)) continue;
    let real = 0; for (const [, P, v] of porLargo(h.q)) { const n = poisson(Rv * P * dt); if (n) real += n * v; }
    delta += (real - Rv * M.plataPorLetra(h.q, h.teclado) * dt) * h.plata * mp;
  }
  p.plata = Math.max(0, p.plata + delta); p.ganado += delta;
}
const CICLO = E.CICLO ?? 'ipis';
const { ingreso, lgTasa, mult, reclut } = G;

const copia = p => { const { acciones, borradores, hitos, horas, alFinal, ...r } = p; const q = JSON.parse(JSON.stringify(r)); q.borradores = borradores; return q; };
const todas = p => [...G.opciones(p), ...G.opcionesOrangutan(p)];

// Jugador codicioso: primero lo que se paga solo en menos de 1 h (o de la mitad de lo que lleva el borrador, si es
// más: una compra que se paga antes de tirarlo conviene); si no, lo que más baja el tiempo esperado de la línea por
// cada maravedí (en logaritmos). Los reclutadores se valoran por los monos que van a traer.
// valorar: lo que el jugador ve en una compra, le alcance o no. pb = segundos en pagarse (null si no rinde plata);
// v = baja del tiempo esperado de la línea por cada maravedí (null si no la mueve). quiere = la compraría si le alcanzara.
function valorar(p, op, base = ingreso(p), lgL = lgTasa(p, L), plazo = Math.max(3600, 0.5 * (p.t - p.tBorr))) {
  const ppl = M.plataPorLetra(0, null) * G.multPlata(p);
  const q = copia(p); op.aplicar(q);
  // los reclutadores se valoran por lo que traen en 1 h (sobre la copia: no cambia la partida)
  if (op.id === 'capatazP') q.sec.palabras.monos.aullador = (q.sec.palabras.monos.aullador || 0) + C.capatazP.tasa * reclut(q) * 3600;
  let dI = ingreso(q) - base;
  if (op.id === 'capataz') dI += C.capataz.tasa * reclut(p) * 3600 * mult(p) * ppl / 2;
  if (op.id === 'gerente') dI += C.gerente.tasa * C.capataz.tasa * reclut(p) ** 2 * 3600 * 1800 * mult(p) * ppl / 4;
  if (op.id === 'virrey') dI += C.virrey.tasa * C.gerente.tasa * C.capataz.tasa * reclut(p) ** 3 * 3600 * 1800 * 1200 * mult(p) * ppl / 8;
  const pb = dI > 0 && op.precio / dI < plazo ? op.precio / dI : null;
  const dL = lgTasa(q, L) - lgL, v = dL > 0.002 && ingreso(q) > 0 ? dL / Math.log10(op.precio + 10) : null;
  return { pb, v, quiere: pb != null || v != null };
}
function decidir(p) {
  const base = ingreso(p), lgL = lgTasa(p, L), plazo = Math.max(3600, 0.5 * (p.t - p.tBorr));
  let mejorPlata = null, mejorCaza = null;
  const libre = p.plata - G.jornalProx(p); // guarda lo del próximo jornal (lo que muestra la tienda)
  for (const op of todas(p)) {
    if (op.precio > libre) continue;
    const { pb, v } = valorar(p, op, base, lgL, plazo);
    if (pb != null && (!mejorPlata || pb < mejorPlata.pb)) mejorPlata = { op, pb };
    if (v != null && (!mejorCaza || v > mejorCaza.v)) mejorCaza = { op, v };
  }
  const el = mejorPlata?.op ?? mejorCaza?.op;
  if (!el) return false;
  G.comprar(p, el); return el.id;
}

// Cuándo tirar el borrador: ya cumple el requisito y ganar un orden de magnitud más tardaría (al ingreso de ahora,
// que es pesimista) más de la mitad de lo que lleva este borrador.
function quiereTirar(p) {
  if (!G.puedeTirar(p)) return false;
  const dur = p.t - p.tBorr, ing = ingreso(p);
  const falta = Math.pow(10, G.requisito(p) + 99) - p.ganado;
  return ing <= 0 || falta / ing > 0.5 * dur;
}
function tirar(p) {
  G.tirarBorrador(p);
  const nom = { i: 'imprenta', p: 'pluma', s: 'silbato' };
  while (p.tinta >= 1) { G.gastarTinta(p, nom[CICLO[(p.gastos = p.gastos || 0) % CICLO.length]]); p.gastos++; }
}

// F19 (DISENO §7.8). Sobrante (S27): maravedís sin gastar (después de que el jugador automático compró lo que quiso)
// ÷ precio de la compra más cara que el jugador haría (la que valora, le alcance o no). Sin ninguna que quiera: ∞
// (la plata no tiene destino). ≤ 10 es sano. sobrAlc: la medida ingenua (÷ la más cara que le alcanza, aunque no la
// quiera: un chimpancé suelto entre mil millones cuesta poco y no sirve). horasIng: la plata en horas de ingreso.
function sobrante(p) {
  const base = ingreso(p), lgL = lgTasa(p, L), ops = todas(p);
  const q = ops.filter(o => valorar(p, o, base, lgL).quiere).map(o => o.precio);
  const pr = ops.map(o => o.precio), ok = pr.filter(x => x <= p.plata);
  return { sobr: q.length ? p.plata / Math.max(...q) : Infinity, sobrAlc: p.plata / (ok.length ? Math.max(...ok) : Math.min(...pr)) };
}
const horasIng = p => { const i = ingreso(p); return i > 0 ? p.plata / (i * 3600) : NaN; };
// Multiplicadores de plata del sector de letras: los macacos (por el cartel, plataPorLetra(q)/plataPorLetra(0)) y los
// capuchinos (el que use la hoja: (1+n)^capuExp o 1 + 0,5·n).
function multsPlata(p) {
  const s = p.sec.plata, h = G.hojas(p)[0];
  return { mac: M.plataPorLetra(M.qMacacos(s.monos.macaco || 0), null) / M.plataPorLetra(0, null), cap: h.plata };
}

function correr(semilla) {
  let s = semilla >>> 0; const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) + 0.5) / 4294967296;
  const p = G.nuevaPartida(); p.acciones = []; p.horas = [];
  const fin = dias * 86400;
  let dt = 1, proxLog = 0, proxHora = 3600; const log = [];
  while (p.t < fin && !p.linea) {
    if (CON_BORRADORES && quiereTirar(p)) { tirar(p); p.acciones.push(p.t); }
    let compro = false;
    for (let i = 0; i < 20; i++) { const id = decidir(p); if (!id) break; compro = true; (p.tc ||= []).push(p.t); }
    if (compro) p.acciones.push(p.t);
    if (p.t >= proxHora) { p.horas.push({ t: p.t, ...sobrante(p), hi: horasIng(p), plata: p.plata, ...multsPlata(p) }); proxHora += 3600; }
    if (p.t >= proxLog) { log.push({ t: p.t, plata: p.plata, ing: ingreso(p), lgL: lgTasa(p, L), mejor: p.mejor,
      m: JSON.stringify(Object.fromEntries(Object.entries(p.sec).map(([k, v]) => [k, v.monos]))), b: p.bananas, mem: p.sec.biblioteca.memoria, cap: p.capataz, ger: p.gerente, cp: p.capP,
      nb: p.borradores.length, pl: p.pluma, si: p.silbato, rel: p.releidas }); proxLog += num("LOG_MIN", 360) * 60; }
    const tr = p.t - p.tBorr;
    if (REP) p.rep = REP2 && tr >= CAMBIO ? REP2 : REP;
    G.avanzar(p, dt, rnd); if (POR_PALABRA) porPalabra(p, dt);
    dt = tr < 600 ? 1 : tr < 7200 ? 10 : 60;
  }
  p.alFinal = multsPlata(p);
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
console.log((REP ? `Reparto ${JSON.stringify(REP)} · valor ${C.valor} · jefe de fila ^${C.jefeFila} · capuchino ^${C.capuExp}\n` : 'Sin reparto\n') + (CON_BORRADORES ? `Con borradores · requisito 10^(${C.tinta.desde} + ${C.tinta.paso}·n), 1 tinta por borrador · releer ×${C.releer} · ciclo ${CICLO}: pluma ritmo ×${C.pluma.efecto} · silbato reclutadores ×${C.silbato.efecto} · imprenta maravedís ×${C.imprenta.efecto}${C.conVirrey ? ' · con virrey' : ''}` : 'Sin borradores'));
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

// F19: sobrante por hora y multiplicadores de plata (DISENO §7.8).
{ const q = (a, f) => { const v = [...a].sort((x, y) => x - y); return v.length ? v[Math.min(v.length - 1, Math.floor(f * v.length))] : NaN; };
  const e = x => !isFinite(x) ? String(x) : x >= 1e4 || (x > 0 && x < 1e-2) ? x.toExponential(1) : x.toFixed(2);
  const linSob = (nom, k) => { const d3 = res.flatMap(p => p.horas.filter(h => h.t >= 3 * 86400).map(h => h[k]));
    console.log(`${nom}, horas del día 3 en adelante (${d3.length} horas): mediana ${e(q(d3, 0.5))} · p25 ${e(q(d3, 0.25))} · p75 ${e(q(d3, 0.75))} · p90 ${e(q(d3, 0.9))} · máx ${e(q(d3, 1))} · horas >10: ${(100 * d3.filter(x => x > 10).length / Math.max(1, d3.length)).toFixed(1)} %`); };
  console.log('');
  linSob('Sobrante S27 (plata ÷ compra más cara que el jugador haría)', 'sobr');
  linSob('Sobrante ingenuo (plata ÷ compra más cara que le alcanza, la quiera o no)', 'sobrAlc');
  const hi3 = res.flatMap(p => p.horas.filter(h => h.t >= 3 * 86400 && isFinite(h.hi)).map(h => h.hi)), pl3 = res.flatMap(p => p.horas.filter(h => h.t >= 3 * 86400).map(h => h.plata));
  console.log(`Plata sin gastar en horas de ingreso (día 3+): mediana ${e(q(hi3, 0.5))} · p90 ${e(q(hi3, 0.9))} · máx ${e(q(hi3, 1))} · plata máx ${e(q(pl3, 1))}`);
  console.log('Sobrante mediano por día (todas las partidas): ' + Array.from({ length: dias }, (_, d) => res.flatMap(p => p.horas.filter(h => Math.floor(h.t / 86400) === d).map(h => h.sobr))).map((a, d) => a.length ? `d${d} ${e(q(a, 0.5))}` : null).filter(Boolean).join(' · '));
  // Cuándo pasan los capuchinos a los macacos (cada borrador vuelve a empezar: se mide la última vez que cruzan) y
  // cuánto del tiempo de juego los macacos multiplican más la plata.
  const cruce = res.map(p => { let u = null; for (let i = 0; i < p.horas.length; i++) if (p.horas[i].cap >= p.horas[i].mac && (i === 0 || p.horas[i - 1].cap < p.horas[i - 1].mac)) u = p.horas[i].t; return u; });
  const macGana = res.flatMap(p => p.horas.map(h => h.mac > h.cap ? 1 : 0));
  console.log(`Horas en que macacos > capuchinos: ${(100 * macGana.reduce((a, b) => a + b, 0) / Math.max(1, macGana.length)).toFixed(1)} % · último cruce (capuchinos pasan) mediana ${fmt(med(cruce))}`);
  const orden = [...res].sort((a, b) => (a.linea ?? Infinity) - (b.linea ?? Infinity)), pm = orden[Math.floor(orden.length / 2)];
  console.log(`Multiplicador de plata al final (línea o fin): macacos ×mediana ${e(q(res.map(p => p.alFinal.mac), 0.5))} (máx ${e(q(res.map(p => p.alFinal.mac), 1))}) · capuchinos ×mediana ${e(q(res.map(p => p.alFinal.cap), 0.5))}`);
  console.log(`Partida mediana (línea ${fmt(pm.linea)}): macacos ×${e(pm.alFinal.mac)} · capuchinos ×${e(pm.alFinal.cap)} · ${pm.alFinal.mac <= pm.alFinal.cap ? 'macacos ≤ capuchinos' : 'MACACOS > CAPUCHINOS'} · monos del sector ${JSON.stringify(pm.sec.plata.monos)}`); }

// Primeros minutos: cuándo llega cada compra (mediana y p10–p90 entre partidas) y la peor espera de la primera hora.
{ const q = (a, f) => { const v = [...a].sort((x, y) => x - y); return v[Math.min(v.length - 1, Math.floor(f * v.length))]; };
  console.log(`\nPRIMEROS MINUTOS (${POR_PALABRA ? 'la sala cobra por palabra' : 'todo en promedio'}):`);
  console.log([1, 2, 3, 5, 10, 20].map(k => { const t = res.map(p => p.tc?.[k - 1] ?? Infinity); return `compra ${k}: ${fmt(q(t, .5))} [${fmt(q(t, .1))}–${fmt(q(t, .9))}]`; }).join(' · '));
  const gaps = res.map(p => { let g = 0, a = 0; for (const t of (p.tc || []).filter(t => t < 3600)) { g = Math.max(g, t - a); a = t; } return g; });
  console.log(`peor espera entre compras en la 1.ª hora: mediana ${fmt(q(gaps, .5))} · p90 ${fmt(q(gaps, .9))}`); }
