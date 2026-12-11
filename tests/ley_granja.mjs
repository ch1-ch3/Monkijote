// La ley en modo granja (pedido del usuario, 2026-12-09): la pizarra y la tienda tienen que decir el mismo tiempo
// esperado. Antes la pizarra calculaba con los 100 de la sala (3,46e15 años) y la tienda con la granja (10^2,6 años).
// Se compara la pizarra (LawPanel.resumen con this.granja) con el antes → después de compra.js, que es lo que muestra
// la tienda, en varias partidas y compras. Sin granja, la pizarra sigue con el motor de la sala.
import { LawPanel, TARGET, fmtSeg, comparacion, avance, LIBRO_LG, inicioGranjaLg } from '../js/law.js';
import * as G from '../js/incremental/granja.js';
import { efectoCompra } from '../js/incremental/compra.js';
import { fmtEsperaLg } from '../js/incremental/formato.js';
import { KEYS } from '../js/engine.js';

let fallas = 0;
const ok = (cond, msg) => { console.log((cond ? 'OK   ' : 'FALLA ') + msg); if (!cond) fallas++; };
const igual = (a, b) => Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(b));

// una pizarra sin DOM, con la partida p
const pizarra = (p, engine = null) => Object.assign(Object.create(LawPanel.prototype), { target: TARGET, engine, granja: () => p, getNow: () => 0 });

// partidas de prueba: la del principio, una a mitad de camino y una grande con aulladores y orangután
const partidas = {
  inicio: G.nuevaPartida(),
  mitad: (() => { const p = G.nuevaPartida(); Object.assign(p.sec.plata.monos, { chimpance: 60, mandril: 8, capuchino: 6, macaco: 5 }); p.capataz = 2; p.plata = 5e6; return p; })(),
  grande: (() => { const p = G.nuevaPartida(); Object.assign(p.sec.plata.monos, { chimpance: 4000, mandril: 300, capuchino: 200, macaco: 20 });
    p.sec.palabras.monos = { aullador: 40, macaco: 10 }; p.sec.biblioteca.monos = { orangutan: 3 }; p.sec.biblioteca.memoria = 2;
    Object.assign(p, { bananas: 3, pluma: 2, releidas: 6, capataz: 30, gerente: 3, plata: 1e12 }); return p; })(),
};
const copia = p => JSON.parse(JSON.stringify(p));

for (const [nombre, p0] of Object.entries(partidas)) {
  const ops = G.opciones(p0);
  ok(ops.length >= 3, `${nombre}: hay compras para probar (${ops.length})`);
  for (const op of ops) {
    const p = copia(p0), ef = efectoCompra(p, op);
    const antes = pizarra(p).resumen();
    op.aplicar(p);
    const despues = pizarra(p).resumen();
    const bien = antes.modo === 'granja' && igual(antes.lgSeg, -ef.linea.lgAntes) && igual(despues.lgSeg, -ef.linea.lgDespues);
    // el texto también: la pizarra y la tienda usan el mismo formato
    const txt = fmtSeg(despues.lgSeg) === fmtEsperaLg(G.lgTasa(p, G.L));
    if (!bien || !txt) ok(false, `${nombre} · ${op.id}: pizarra ${fmtSeg(antes.lgSeg)} → ${fmtSeg(despues.lgSeg)} · tienda ${fmtEsperaLg(ef.linea.lgAntes)} → ${fmtEsperaLg(ef.linea.lgDespues)}`);
  }
  ok(true, `${nombre}: en las ${ops.length} compras, la pizarra da el mismo tiempo que la tienda (antes y después)`);
  const r = pizarra(p0).resumen();
  ok(igual(r.unoEnLg - Math.log10(r.intentosSeg), r.lgSeg), `${nombre}: la cuenta cierra: 1 en 10^${r.unoEnLg.toFixed(2)} ÷ ${r.intentosSeg.toFixed(1)}/s = ${fmtSeg(r.lgSeg)}`);
}

// la del enunciado: con granja, la pizarra NO usa los 100 de la sala (un motor con otra respuesta)
const motor = { stats: () => ({ N: KEYS.length, letters: 0, pEff: new Array(KEYS.length).fill(1 / KEYS.length), totalRate: 100, uniform: true, monkeys: 100 }), recentRate: () => 100, totalBaseRate: 100 };
const conGranja = pizarra(partidas.mitad, motor).resumen(), sinGranja = Object.assign(pizarra(null, motor), { granja: () => null }).resumen();
ok(conGranja.modo === 'granja' && igual(conGranja.lgSeg, -G.lgTasa(partidas.mitad, G.L)), `con granja: ${fmtSeg(conGranja.lgSeg)} (la granja), no los 100 de la sala`);
ok(sinGranja.modo === 'sala' && igual(sinGranja.lgSeg, 24 * Math.log10(33) - 2), `sin granja: la sala de siempre, 33^24 / 100 por s = ${fmtSeg(sinGranja.lgSeg)}`);

// el camino del mono: 0 al empezar la partida, 1 en el libro, en el medio en escala log
ok(igual(avance(inicioGranjaLg(), inicioGranjaLg()), 0) && avance(LIBRO_LG, inicioGranjaLg()) === 1 && avance(LIBRO_LG - 5, inicioGranjaLg()) === 1, 'camino: 0 al empezar, 1 en el libro (y no se pasa)');
ok(igual(avance((inicioGranjaLg() + LIBRO_LG) / 2, inicioGranjaLg()), 0.5), 'camino: a mitad de las potencias de 10, a mitad del camino');

// la comparación: exacta y según el tamaño
const LA = Math.log10(365.25 * 86400);
ok(comparacion(Math.log10(1.38e10 * 2) + LA) === '2,0 veces la edad del universo (13.800 millones de años)', 'comparación: el doble de la edad del universo');
ok(comparacion(Math.log10(842) + LA, 2026).startsWith('2,0 veces los 421 años del Quijote'), 'comparación: 842 años = 2 veces el Quijote (en 2026)');
ok(comparacion(Math.log10(5400 * 3)).startsWith('3,0 partidos de fútbol'), 'comparación: 4 h 30 min = 3 partidos de fútbol');

console.log(fallas ? `\n${fallas} fallas` : '\nTodo OK');
process.exit(fallas ? 1 : 0);
