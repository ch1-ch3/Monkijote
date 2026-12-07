// La granja del incremental (js/incremental/granja.js): rigor de las mejoras, Borradores y el sorteo exacto de hitos.
import * as M from '../js/incremental/modelo.js';
import * as G from '../js/incremental/granja.js';

let fallas = 0;
const ok = (cond, msg) => { console.log((cond ? 'OK   ' : 'FALLA ') + msg); if (!cond) fallas++; };
const cerca = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
const L = G.L;
// P por posición de la línea en el sector de letras (sin el ritmo): lo que la regla 1 prohíbe tocar con mejoras de ritmo
const lgPLetras = p => M.lgPrefijoLetras(G.hojas(p)[0], L);

// 1) Rigor: imprenta no toca ni ritmo ni P; pluma, bananas y releer tocan el ritmo, nunca P.
{
  const p = G.nuevaPartida(); p.sec.plata.monos.chimpance = 100; p.sec.plata.monos.macaco = 2;
  const lg0 = G.lgTasa(p, L), P0 = lgPLetras(p), plata0 = G.bruto(p);
  p.imprenta = 3;
  ok(G.lgTasa(p, L) === lg0 && cerca(G.bruto(p), plata0 * 8), 'imprenta ×2³: maravedís ×8, λ de la línea igual');
  p.imprenta = 0; p.pluma = 4; p.releidas = 10; p.bananas = 2;
  const m = G.mult(p);
  ok(cerca(m, 1.1 ** 4 * G.CONF.releer ** 10 * 1.5 ** 2), 'ritmo = pluma · releer · bananas');
  ok(lgPLetras(p) === P0, 'P por posición no cambia con el ritmo (regla 1)');
  ok(cerca(G.lgTasa(p, L), lg0 + Math.log10(m), 1e-12), 'λ de la línea sube exactamente log10(ritmo)');
}

// 2) Borradores: requisito, reinicio y lo que queda.
{
  const p = G.nuevaPartida();
  p.ganado = Math.pow(10, G.CONF.tinta.desde) * 0.99;
  ok(!G.puedeTirar(p) && !G.tirarBorrador(p), 'por debajo del requisito no se puede tirar');
  p.ganado = Math.pow(10, G.CONF.tinta.desde); p.mejor = 9; p.t = 5000; p.sec.plata.monos.chimpance = 500; p.capataz = 7; p.bananas = 3;
  ok(G.tirarBorrador(p), 'con el requisito se tira');
  ok(p.mejor === 9 && p.tinta === 1 && p.releidas === 9 && p.borradores.length === 1, 'quedan el mejor comienzo, 1 tinta y las letras releídas');
  ok(p.sec.plata.monos.chimpance === 1 && p.capataz === 0 && p.bananas === 0 && p.plata === G.CONF.plataInicial && p.ganado === 0 && p.tBorr === 5000,
    'se reinician monos, reclutadores, bananas y maravedís');
  ok(cerca(G.requisito(p), G.CONF.tinta.desde + G.CONF.tinta.paso), 'el requisito sube un paso');
  ok(G.gastarTinta(p, 'imprenta') && p.imprenta === 1 && p.tinta === 0 && !G.gastarTinta(p, 'pluma'), 'la tinta se gasta de a 1');
}

// 3) Comprar: precio, pago y crecimiento.
{
  const p = G.nuevaPartida(); p.plata = 1e6;
  const op = G.opciones(p).find(o => o.id === 'chimpance@plata'), pr = op.precio;
  ok(G.comprar(p, op) && p.sec.plata.monos.chimpance === 2 && cerca(p.plata, 1e6 - pr), 'comprar un chimpancé descuenta su precio');
  ok(cerca(G.opciones(p).find(o => o.id === 'chimpance@plata').precio, pr * M.TIPOS.chimpance.crece), 'el siguiente cuesta ×crece');
  const caro = G.opciones(p).find(o => o.id === 'aullador@palabras'); p.plata = 1;
  ok(!G.comprar(p, caro), 'sin maravedís no se compra');
}

// 4) El sorteo de hitos es exacto: con λ fija, la espera de la primera letra es exponencial de media 1/λ, sea cual sea dt.
{
  let s = 12345; const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) + 0.5) / 4294967296;
  const base = G.nuevaPartida(); base.sec.plata.monos.chimpance = 3;
  const lam = Math.pow(10, G.lgTasa(base, 1));
  for (const dt of [0.5, 5]) {
    let suma = 0; const veces = 20000;
    for (let v = 0; v < veces; v++) {
      const p = JSON.parse(JSON.stringify(base)); p.plata = 0;
      // nadie compra ni hay reclutadores: el ritmo queda fijo
      while (p.mejor < 1) G.avanzar(p, dt, rnd);
      suma += p.hitos[1] + dt / 2; // el hito cae en algún momento del paso: se toma el medio
    }
    const media = suma / veces;
    ok(Math.abs(media * lam - 1) < 0.03, `dt = ${dt} s: espera media de «E» ${media.toFixed(2)} s, 1/λ = ${(1 / lam).toFixed(2)} s`);
  }
}

// 5) Índice Cervantes = log10(λ_línea · segundos por año).
{
  const p = G.nuevaPartida();
  ok(cerca(G.indiceCervantes(p), G.lgTasa(p, L) + Math.log10(365.25 * 86400)), 'Índice Cervantes = −log10(años esperados)');
}

console.log(fallas ? `\n${fallas} FALLA(S)` : '\nTodo bien');
process.exit(fallas ? 1 : 0);
