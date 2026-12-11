// La granja del modo incremental: estado, precios, compras, Borradores y el paso del tiempo. Sin DOM.
// La usan el juego (js/incremental/juego.js) y el simulador (tools/simular_partida.mjs): así el juego tiene
// exactamente los números que se midieron (DISENO_INCREMENTAL.md §7.5–7.6).
// Rigor (DISENO §1): ninguna mejora fija letras; todo cambia ritmo, reclutamiento, maravedís o una distribución, y
// los hitos se sortean con las tasas exactas de modelo.js.
import * as M from './modelo.js';

export const L = M.LINEA.length;

// Parámetros (los que dejó F16). `configurar` los cambia para el simulador.
export const CONF = {
  banana: { precio: 2000, crece: 12, efecto: 1.5 },        // ritmo ×1,5 a todos
  memoria: [5e4, 5e6, 5e8, 5e10],
  capataz: { precio: 2e4, crece: 1.4, sueldo: 2, tasa: 0.05 },          // contrata chimpancés
  capatazP: { precio: 5e6, crece: 1.5, sueldo: 50, tasa: 0.00012 },     // contrata aulladores
  gerente: { precio: 2e7, crece: 1.6, sueldo: 200, tasa: 0.02 },        // contrata capataces
  virrey: { precio: 2e11, crece: 1.8, sueldo: 5000, tasa: 0.01 },       // contrata gerentes
  conVirrey: true,
  // Borrador n (desde 0): hay que haber ganado 10^(desde + paso·n) maravedís en él. Da 1 tinta.
  tinta: { desde: 9, paso: 1 },                             // F17 (D66): 0,7 → 1 con el Reparto
  releer: 1.02,                                             // ritmo por cada letra del mejor comienzo ya releída
  pluma: { efecto: 1.1 },                                   // ritmo de todos los monos
  silbato: { efecto: 1.3 },                                 // ritmo de los reclutadores
  imprenta: { efecto: 2 },                                  // maravedís (no toca ritmo ni P)
  plataInicial: 60, // 20 → 60 (2026-12-11): con el cobro por palabra el arranque va a saltos; así la compra 10 sigue a ~6 min
  jornal: 300,      // (2026-12-11, pedido del usuario) los sueldos se juntan y se pagan todos juntos cada tantos segundos
  // Reparto (D66, ajustado en F17: DISENO §7.7): los capataces traen contratos por valor (maravedís de precio base por
  // segundo, `valor` por capataz) y el jugador los reparte entre especies (p.rep). jefeFila: el mandril multiplica el
  // ritmo de su sector por (1 + mandriles)^jefeFila (0 = como siempre). capuExp: plata del sector ×(1 + capuchinos)^capuExp
  // (null = +50 % lineal, el de modelo.js). Con reparto: false vuelve el capataz de chimpancés y el de aulladores.
  reparto: true, valor: 0.015, jefeFila: 0.15, capuExp: 0.35,      // F19 (§7.8): valor 0,03 → 0,015, capuExp 0,2 → 0,35
  repDefecto: { chimpance: 1, mandril: 1, capuchino: 1, aullador: 1 },   // el de partidas nuevas y guardadas sin p.rep
};
export function configurar(c) {
  for (const [k, v] of Object.entries(c)) {
    if (v && typeof v === 'object' && !Array.isArray(v)) Object.assign(CONF[k], v); else CONF[k] = v;
  }
}

// ---------------- Estado ----------------
export function nuevaGranja(p) {
  Object.assign(p, {
    plata: CONF.plataInicial, ganado: 0, tBorr: p.t || 0,
    sec: { plata: { monos: { chimpance: 1 } }, palabras: { monos: {} }, biblioteca: { monos: {}, memoria: 0 } },
    compras: {}, bananas: 0, capataz: 0, capCompras: 0, gerente: 0, gerCompras: 0, virrey: 0, capP: 0,
    gerFrac: 0, capFrac: 0, chimpFrac: 0, aullFrac: 0, repFrac: {}, deuda: 0, jornalT: (p.t || 0) + CONF.jornal,
  });
  return p;
}
// Las especies que traen los contratos del Reparto (el macaco se compra a mano: se satura en ~20).
export const REPARTIBLES = ['chimpance', 'mandril', 'capuchino', 'aullador'];
// Completa una partida (nueva o guardada antes del Reparto, sin p.rep) con lo que falte. Devuelve la misma.
export function prepararPartida(p) {
  if (!p.rep || typeof p.rep !== 'object') p.rep = { ...CONF.repDefecto };
  for (const t of REPARTIBLES) if (!(p.rep[t] >= 0)) p.rep[t] = 0;
  if (!p.repFrac || typeof p.repFrac !== 'object') p.repFrac = {};
  if (!(p.deuda >= 0)) p.deuda = 0;
  if (!(p.jornalT > 0)) p.jornalT = (p.t || 0) + CONF.jornal;
  delete p.sinPaga;
  return p;
}
// Partida de quien entra por primera vez: la sala vacía y la plata justa para comprar el primer chimpancé (más los 20 de
// siempre). Ese primer mono no cuenta como compra (regalo): después de comprarlo, la partida es igual a nuevaPartida().
export function primeraPartida() {
  const p = nuevaPartida(); p.sec.plata.monos.chimpance = 0; p.plata += precioMono(p, 'chimpance'); p.regalo = 'chimpance';
  return p;
}
export function nuevaPartida() {
  return nuevaGranja({ t: 0, mejor: 0, linea: null, hitos: [], tinta: 0, pluma: 0, silbato: 0, imprenta: 0,
    releidas: 0, borradores: [], rep: { ...CONF.repDefecto } });
}

// ---------------- Multiplicadores y tasas ----------------
const nCompras = (p, k) => p.compras[k] || 0;
export const precioMono = (p, t) => M.TIPOS[t].precio * Math.pow(M.TIPOS[t].crece, nCompras(p, t));
export const ritmoPerm = p => Math.pow(CONF.pluma.efecto, p.pluma) * Math.pow(CONF.releer, p.releidas);
export const reclut = p => Math.pow(CONF.silbato.efecto, p.silbato);
// Reparto: maravedís de precio base por segundo que traen los capataces, y monos por segundo de cada especie.
export const contratosPorSeg = p => p.capataz * CONF.valor * reclut(p);
export function traePorSeg(p) {
  const rep = p.rep || CONF.repDefecto, tot = REPARTIBLES.reduce((a, t) => a + (rep[t] || 0), 0), v = contratosPorSeg(p), o = {};
  for (const t of REPARTIBLES) o[t] = tot > 0 ? v * (rep[t] || 0) / tot / M.TIPOS[t].precio : 0;
  return o;
}
export const mult = p => Math.pow(CONF.banana.efecto, p.bananas) * ritmoPerm(p);
export const multPlata = p => Math.pow(CONF.imprenta.efecto, p.imprenta);
export const hojas = p => Object.values(p.sec).map(s => {
  const h = M.hoja(s, { bananas: mult(p) }), c = s.monos;
  if (CONF.jefeFila && c.mandril) {
    const f = Math.pow(1 + c.mandril, CONF.jefeFila);
    h.R *= f; h.Rw *= f; for (const m of h.letras) m.r *= f;
  }
  if (CONF.capuExp != null) h.plata = Math.pow(1 + (c.capuchino || 0), CONF.capuExp);
  return h;
});

export function sueldos(p) {
  let s = 0; for (const x of Object.values(p.sec)) s += M.SUELDO(x);
  return s + p.capataz * CONF.capataz.sueldo + p.capP * CONF.capatazP.sueldo + p.gerente * CONF.gerente.sueldo +
    p.virrey * CONF.virrey.sueldo;
}
export function bruto(p) { let s = 0; for (const h of hojas(p)) s += M.plataPorSeg(h); return s * multPlata(p); }
export const ingreso = p => bruto(p) - sueldos(p);
// Jornal: lo que se va a pagar en el próximo (lo ya juntado más los sueldos de ahora hasta esa hora) y cuánto falta.
export const jornalProx = p => (p.deuda || 0) + sueldos(p) * Math.max(0, (p.jornalT ?? 0) - p.t);
// Quién cobra cuánto: [{ quien (especie o reclutador, como en TIPOS/CONF), n, jornal (lo de todos ellos por jornal) }],
// de mayor a menor. Suma lo mismo que sueldos(p) × CONF.jornal.
export function sueldosDetalle(p) {
  const n = {}, porSeg = {};
  for (const x of Object.values(p.sec)) for (const [t, k] of Object.entries(x.monos)) if (k > 0) { n[t] = (n[t] || 0) + k; porSeg[t] = M.TIPOS[t].sueldo; }
  for (const [k, c] of [['capataz', 'capataz'], ['capP', 'capatazP'], ['gerente', 'gerente'], ['virrey', 'virrey']]) if (p[k] > 0) { n[c] = p[k]; porSeg[c] = CONF[c].sueldo; }
  return Object.keys(n).map(q => ({ quien: q, n: n[q], jornal: n[q] * porSeg[q] * CONF.jornal })).filter(x => x.jornal > 0).sort((a, b) => b.jornal - a.jornal);
}
export const jornalFalta = p => Math.max(0, (p.jornalT ?? 0) - p.t);
// Paga el jornal. Si no alcanza, se paga lo que hay, el resto se pierde y renuncia el que más cobra (y siguen, de a
// uno, mientras la granja pierda plata: «huelga del sindicato simio», §5.1). Así una compra de más nunca la traba.
function pagarJornal(p) {
  const monto = p.deuda; p.deuda = 0;
  if (p.plata >= monto) { p.plata -= monto; p.ultimoJornal = { t: p.t, monto, pago: true }; return; }
  p.plata = 0; p.ultimoJornal = { t: p.t, monto, pago: false };
  if (renunciar(p)) while (ingreso(p) < 0 && renunciar(p));
}
// El que más cobra deja la granja (nunca el último chimpancé). Lo anota en p.renuncias (el juego lo pasa a la bitácora).
const RECLUTADORES = { virrey: 'virrey', gerente: 'gerente', capP: 'capatazP', capataz: 'capataz' };
export function renunciar(p) {
  let mejor = null;
  for (const [k, c] of Object.entries(RECLUTADORES)) if (p[k] > 0 && (!mejor || CONF[c].sueldo > mejor.s)) mejor = { s: CONF[c].sueldo, quien: c, k };
  for (const [sec, x] of Object.entries(p.sec)) for (const [t, n] of Object.entries(x.monos)) {
    if (!(n > 0) || (t === 'chimpance' && sec === 'plata' && n <= 1)) continue;
    if (!mejor || M.TIPOS[t].sueldo > mejor.s) mejor = { s: M.TIPOS[t].sueldo, quien: t, sec };
  }
  if (!mejor) return false;
  if (mejor.k) p[mejor.k]--; else p.sec[mejor.sec].monos[mejor.quien]--;
  (p.renuncias ||= []).push(mejor.quien);
  return true;
}
// log10 de la tasa (apariciones por segundo) del comienzo de largo k en toda la granja (las tasas de los sectores se suman).
export function lgTasa(p, k) { let lg = -Infinity; for (const h of hojas(p)) lg = M.lgSuma(lg, M.lgTasaPrefijo(h, k)); return lg; }

// ---------------- Compras ----------------
// Cada opción: { id, nombre, precio, visible, aplicar(q) }. `id` es estable (lo usa el juego para los botones).
export function opciones(p) {
  const o = [];
  const mono = (t, sec, nombre) => ({ id: `${t}@${sec}`, nombre, tipo: t, sec, precio: precioMono(p, t), aplicar: q => {
    q.sec[sec].monos[t] = (q.sec[sec].monos[t] || 0) + 1;
    if (q.regalo === t) delete q.regalo; else q.compras[t] = nCompras(q, t) + 1; } }); // el primero (partida nueva) no encarece el siguiente
  o.push(mono('chimpance', 'plata', 'Chimpancé'), mono('mandril', 'plata', 'Mandril'),
    mono('capuchino', 'plata', 'Capuchino'), mono('macaco', 'plata', 'Macaco (cartel)'));
  o.push(mono('aullador', 'palabras', 'Aullador'), mono('macaco', 'palabras', 'Macaco (cartel de palabras)'));
  o.push({ id: 'banana', nombre: 'Banana', precio: CONF.banana.precio * Math.pow(CONF.banana.crece, p.bananas), aplicar: q => { q.bananas++; } });
  o.push({ id: 'capataz', nombre: 'Capataz', precio: CONF.capataz.precio * Math.pow(CONF.capataz.crece, p.capCompras), aplicar: q => { q.capataz++; q.capCompras++; } });
  if (!CONF.reparto) o.push({ id: 'capatazP', nombre: 'Capataz de aulladores', precio: CONF.capatazP.precio * Math.pow(CONF.capatazP.crece, p.capP), aplicar: q => { q.capP++; } });
  if (p.capataz >= 5 || p.gerente > 0) o.push({ id: 'gerente', nombre: 'Mayordomo', precio: CONF.gerente.precio * Math.pow(CONF.gerente.crece, p.gerCompras), aplicar: q => { q.gerente++; q.gerCompras++; } });
  if (CONF.conVirrey && (p.gerente >= 5 || p.virrey > 0)) o.push({ id: 'virrey', nombre: 'Virrey', precio: CONF.virrey.precio * Math.pow(CONF.virrey.crece, p.virrey), aplicar: q => { q.virrey++; } });
  return o;
}
// Opciones del orangután (fuera de la primera versión jugable; las usa el simulador).
export function opcionesOrangutan(p) {
  const o = [], m = p.sec.biblioteca.memoria;
  if (!p.sec.biblioteca.monos.orangutan) o.push({ id: 'orangutan+memoria', nombre: 'Orangután + memoria 1', precio: precioMono(p, 'orangutan') + CONF.memoria[0], aplicar: q => {
    q.sec.biblioteca.monos.orangutan = 1; q.compras.orangutan = nCompras(q, 'orangutan') + 1; q.sec.biblioteca.memoria = 1; } });
  if (m < 4 && p.sec.biblioteca.monos.orangutan) o.push({ id: 'memoria', nombre: `Memoria ${m + 1}`, precio: CONF.memoria[m], aplicar: q => { q.sec.biblioteca.memoria++; } });
  return o;
}
export function comprar(p, op) {
  if (!op || op.precio > p.plata) return false;
  p.plata -= op.precio; op.aplicar(p); return true;
}

// ---------------- Borradores ----------------
export const requisito = p => CONF.tinta.desde + CONF.tinta.paso * p.borradores.length; // log10 de los maravedís a ganar
export const puedeTirar = p => p.ganado > 0 && Math.log10(p.ganado) >= requisito(p);
export function tirarBorrador(p) {
  if (!puedeTirar(p)) return false;
  p.borradores.push({ t: p.t, durac: p.t - p.tBorr, mejor: p.mejor });
  p.tinta += 1; p.releidas = p.mejor;
  nuevaGranja(p);
  return true;
}
export const MEJORAS_TINTA = {
  pluma: { nombre: 'Pluma', desc: () => `ritmo ×${CONF.pluma.efecto} a todos los monos` },
  imprenta: { nombre: 'Imprenta', desc: () => `maravedís ×${CONF.imprenta.efecto} (no toca la probabilidad)` },
  silbato: { nombre: 'Silbato', desc: () => `reclutadores ×${CONF.silbato.efecto}` },
};
export function gastarTinta(p, cual) {
  if (p.tinta < 1 || !MEJORAS_TINTA[cual]) return false;
  p.tinta -= 1; p[cual]++; return true;
}

// ---------------- El tiempo ----------------
// Avanza dt segundos: reclutadores, maravedís y el sorteo exacto del mejor comienzo (un solo U para todos los largos:
// ver un comienzo de largo k implica ver todos los más cortos). Devuelve las letras nuevas (0 si ninguna).
export function avanzar(p, dt, rnd) {
  const r = reclut(p);
  p.gerFrac += p.virrey * CONF.virrey.tasa * r * dt; const ng = Math.floor(p.gerFrac); p.gerFrac -= ng; p.gerente += ng;
  p.capFrac += p.gerente * CONF.gerente.tasa * r * dt; const nc = Math.floor(p.capFrac); p.capFrac -= nc; p.capataz += nc;
  if (CONF.reparto) {
    const trae = traePorSeg(p); p.repFrac ||= {};
    for (const t of REPARTIBLES) {
      const fr = (p.repFrac[t] || 0) + trae[t] * dt, n = Math.floor(fr); p.repFrac[t] = fr - n;
      const m = p.sec[t === 'aullador' ? 'palabras' : 'plata'].monos; m[t] = (m[t] || 0) + n;
    }
  } else {
  p.chimpFrac += p.capataz * CONF.capataz.tasa * r * dt; const nch = Math.floor(p.chimpFrac); p.chimpFrac -= nch;
  p.sec.plata.monos.chimpance += nch;
  }
  p.aullFrac += p.capP * CONF.capatazP.tasa * r * dt; const na = Math.floor(p.aullFrac); p.aullFrac -= na;
  p.sec.palabras.monos.aullador = (p.sec.palabras.monos.aullador || 0) + na;
  // Las palabras pagan ahora; los sueldos se juntan y se pagan en el jornal (cada CONF.jornal s): mismo total, otro
  // momento. ganado (para tirar el borrador) cuenta lo neto, como antes.
  const b = bruto(p), s = sueldos(p);
  p.plata += b * dt; p.deuda = (p.deuda || 0) + s * dt; if (b > s) p.ganado += (b - s) * dt;
  for (const fin = p.t + dt; p.jornalT <= fin; p.jornalT += CONF.jornal) pagarJornal(p);
  const antes = p.mejor, U = rnd();
  for (let k = L; k > p.mejor; k--) {
    const lam = Math.pow(10, lgTasa(p, k));
    if (U < -Math.expm1(-lam * dt)) { for (let j = p.mejor + 1; j <= k; j++) p.hitos[j] = p.t; p.mejor = k; break; }
  }
  if (p.mejor === L && p.linea == null) p.linea = p.t;
  p.t += dt;
  return p.mejor - antes;
}

// Índice Cervantes = −log10(tiempo esperado de la línea, en años) = log10(λ_línea · segundos por año).
export const indiceCervantes = p => lgTasa(p, L) + Math.log10(365.25 * 86400);
