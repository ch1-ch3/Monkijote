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

// 6) Reparto (D66): los contratos se reparten según los pesos, a precio base.
{
  const guardado = { reparto: G.CONF.reparto, valor: G.CONF.valor };
  G.configurar({ reparto: true, valor: 0.5 });
  const p = G.nuevaPartida(); p.capataz = 40; p.plata = 1e9; p.rep = { chimpance: 3, mandril: 1, capuchino: 0, aullador: 0 }; // con plata: sin huelga
  const v = G.contratosPorSeg(p), trae = G.traePorSeg(p);
  ok(cerca(v, 40 * 0.5 * G.reclut(p)), 'contratos = capataces · valor · silbato (maravedís de precio base por segundo)');
  ok(cerca(trae.chimpance, v * 0.75 / M.TIPOS.chimpance.precio) && cerca(trae.mandril, v * 0.25 / M.TIPOS.mandril.precio) &&
    trae.capuchino === 0 && trae.aullador === 0, 'cada especie recibe su parte del valor / su precio base');
  let s = 1; const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) + 0.5) / 4294967296;
  const ch0 = p.sec.plata.monos.chimpance, T = 3600;
  for (let i = 0; i < T; i++) G.avanzar(p, 1, rnd);
  const ch = p.sec.plata.monos.chimpance - ch0, ma = p.sec.plata.monos.mandril || 0;
  ok(Math.abs(ch - trae.chimpance * T) <= 1 && Math.abs(ma - trae.mandril * T) <= 1 && !p.sec.plata.monos.capuchino && !p.sec.palabras.monos.aullador,
    `en 1 h llegan ${ch} chimpancés y ${ma} mandriles (esperados ${(trae.chimpance * T).toFixed(1)} y ${(trae.mandril * T).toFixed(1)}); peso 0 no trae`);
  p.rep = { chimpance: 0, mandril: 0, capuchino: 0, aullador: 0 };
  ok(Object.values(G.traePorSeg(p)).every(x => x === 0), 'con todo en cero no llega nadie');
  G.configurar(guardado);
}

// 7) Jefe de fila y capuchino aplican sus exponentes; el ritmo no toca P (regla 1).
{
  const guardado = { jefeFila: G.CONF.jefeFila, capuExp: G.CONF.capuExp };
  const p = G.nuevaPartida(); p.sec.plata.monos.chimpance = 100; p.sec.plata.monos.mandril = 7; p.sec.plata.monos.capuchino = 15;
  G.configurar({ jefeFila: 0, capuExp: 0 });
  const h0 = G.hojas(p)[0], P0 = lgPLetras(p);
  G.configurar({ jefeFila: 0.3, capuExp: 0.2 });
  const h1 = G.hojas(p)[0];
  ok(cerca(h1.R, h0.R * Math.pow(8, 0.3)), 'jefe de fila: ritmo del sector ×(1 + mandriles)^a');
  ok(cerca(h1.plata, Math.pow(16, 0.2)) && cerca(M.plataPorSeg(h1), M.plataPorSeg(h0) * Math.pow(8, 0.3) * Math.pow(16, 0.2)),
    'capuchino: maravedís del sector ×(1 + capuchinos)^c');
  ok(lgPLetras(p) === P0, 'el jefe de fila no cambia P por posición');
  G.configurar(guardado);
}

// 8) Una partida guardada sin p.rep (de antes del Reparto) carga con el reparto por defecto y sigue andando.
{
  const vieja = JSON.parse(JSON.stringify(G.nuevaPartida())); delete vieja.rep; delete vieja.repFrac; vieja.capataz = 5;
  const p = G.prepararPartida(vieja);
  ok(JSON.stringify(p.rep) === JSON.stringify(G.CONF.repDefecto) && p.repFrac && typeof p.repFrac === 'object', 'sin p.rep: toma CONF.repDefecto');
  let s = 7; const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) + 0.5) / 4294967296;
  for (let i = 0; i < 600; i++) G.avanzar(p, 1, rnd);
  ok(Object.values(p.sec).every(x => Object.values(x.monos).every(n => Number.isFinite(n))) && Number.isFinite(p.plata), 'y avanza sin NaN');
  const nueva = G.prepararPartida(G.nuevaPartida());
  ok(JSON.stringify(nueva.rep) === JSON.stringify(G.CONF.repDefecto), 'una partida nueva arranca con el mismo reparto');
}

// 9) El cartel de primera vez se marca como visto (clave base del juego + .carteles).
{
  const { CLAVE_BASE, yaVisto, marcarVisto, CARTELES } = await import('../js/incremental/cartel.js');
  const datos = {}, almacen = { getItem: k => datos[k] ?? null, setItem: (k, v) => { datos[k] = String(v); } };
  ok(CARTELES.reparto && !yaVisto(almacen, 'reparto'), 'el cartel del Reparto existe y al principio no está visto');
  marcarVisto(almacen, 'reparto');
  ok(yaVisto(almacen, 'reparto') && Object.keys(datos).join() === `${CLAVE_BASE}.carteles`, 'marcado: queda guardado con la clave base del juego');
  ok(!yaVisto(almacen, 'otro'), 'marcar uno no marca los demás');
  datos[`${CLAVE_BASE}.carteles`] = '{roto'; ok(!yaVisto(almacen, 'reparto'), 'un guardado roto no rompe (se vuelve a mostrar)');
}

// 10) F19: formato de números chicos (el resumen del Reparto con 1 capataz) y el papel del capuchino (DISENO §7.8).
{
  const { fmtNum } = await import('../js/incremental/formato.js');
  ok(fmtNum(0.03) === '0,03' && fmtNum(0.015) === '0,015', `números chicos con su valor real: 0,03 → «${fmtNum(0.03)}», 0,015 → «${fmtNum(0.015)}»`);
  const p = G.nuevaPartida(); p.capataz = 1;
  ok(fmtNum(G.contratosPorSeg(p)) !== '0' && fmtNum(G.contratosPorSeg(p)) === fmtNum(G.CONF.valor), `1 capataz: contratos por «${fmtNum(G.contratosPorSeg(p))}» (no «0»)`);
  ok(fmtNum(0) === '0' && fmtNum(1234) === '1.234' && fmtNum(12.34) === '12,3' && fmtNum(2.5e7) === '2,50e7' && fmtNum(Infinity) === '∞',
    'el resto de los formatos no cambia (0, miles, decimales, científica, ∞)');
  const satMac = M.plataPorLetra(M.qMacacos(40), null) / M.plataPorLetra(0, null);
  const nCap = Math.ceil(Math.pow(satMac, 1 / G.CONF.capuExp) - 1);
  ok(satMac > 1 && satMac < 9, `el macaco satura: plata ×${satMac.toFixed(2)} con el cartel lleno (matemática real, no se toca)`);
  ok(nCap < 1000, `con capuExp ${G.CONF.capuExp} bastan ${nCap} capuchinos para pasar a todos los macacos (con 0,2 hacían falta ${Math.ceil(Math.pow(satMac, 5) - 1)})`);
}

// 11) Panfletos de ayuda («?»): cada id que usa la interfaz existe y su texto sale entero, con los números de CONF.
{
  const fs = await import('node:fs');
  const { AYUDAS, cuerpo } = await import('../js/incremental/ayudas.js');
  const { CARTELES } = await import('../js/incremental/cartel.js');
  const fuente = fs.readFileSync(new URL('../js/incremental/juego.js', import.meta.url), 'utf8') + fs.readFileSync(new URL('../juego.html', import.meta.url), 'utf8');
  const ids = new Set([...fuente.matchAll(/data-ayuda="(\w+)"|botonAyuda\('(\w+)'/g)].map(m => m[1] || m[2]));
  for (const t of G.REPARTIBLES.concat('macaco')) ids.add(t);   // los «?» de cada mono en «Monos»
  { const q = G.nuevaPartida(); q.capataz = 5; q.gerente = 5; for (const o of G.opciones(q)) ids.add(o.tipo || o.id); }   // los «?» de la tienda
  G.configurar({ reparto: false }); for (const o of G.opciones(G.nuevaPartida())) ids.add(o.tipo || o.id); G.configurar({ reparto: true });
  const faltan = [...ids].filter(id => !AYUDAS[id] && !CARTELES[id]);
  ok(ids.size >= 12 && !faltan.length, `los ${ids.size} «?» de la interfaz tienen panfleto${faltan.length ? ' (faltan: ' + faltan.join(', ') + ')' : ''}`);
  const p = G.nuevaPartida(); p.sec.palabras.monos.aullador = 2;
  const malos = Object.entries(AYUDAS).filter(([k, a]) => [a.titulo, a.corto, ...a.puntos(p), ...a.puntos(), cuerpo(k, p), cuerpo(k)]
    .some(x => typeof x !== 'string' || !x || /\$\{|undefined|NaN|null/.test(x))).map(([k]) => k);
  ok(!malos.length, `todos los panfletos salen enteros, con y sin partida${malos.length ? ' (rotos: ' + malos.join(', ') + ')' : ''}`);
  const txt = id => cuerpo(id, p);
  const x11 = e => '×' + Math.pow(11, e).toFixed(2).replace('.', ',');
  ok(txt('mandril').includes(x11(G.CONF.jefeFila)) && txt('capuchino').includes(x11(G.CONF.capuExp)),
    `mandril y capuchino dan ejemplos con los exponentes de CONF (10 mandriles ${x11(G.CONF.jefeFila)}, 10 capuchinos ${x11(G.CONF.capuExp)})`);
  const largos = Object.entries(AYUDAS).filter(([, a]) => { const ps = a.puntos(p), pal = x => x.replace(/<[^>]+>/g, '').split(/\s+/).length;
    return pal(a.corto) > 16 || ps.length < 1 || ps.length > 4 || ps.some(x => pal(x) > 22); }).map(([k]) => k);
  ok(!largos.length, `formato simple: una frase de ≤16 palabras y 1 a 4 puntos de ≤22${largos.length ? ' (largos: ' + largos.join(', ') + ')' : ''}`);
  const atlas = JSON.parse(fs.readFileSync(new URL('../assets/titere/titere.json', import.meta.url), 'utf8'));
  const { variedad, nombre } = await import('../js/incremental/retrato.js');
  const sinPose = Object.entries(AYUDAS).flatMap(([k, { mono: m }]) => !m ? [k] : [m.anim, m.luego, ...(m.variar ? variedad(m.esp) : [])].filter(Boolean)
    .map(x => nombre(m.esp, x)).filter(x => !atlas.anims[x]).map(x => `${k}: ${x}`));
  // F18b: cada reclutador muestra su propio títere en el «?» (no el jefe)
  const suyo = { capataz: 'capataz', capatazP: 'capataz', gerente: 'mayordomo', virrey: 'virrey' };
  ok(Object.entries(suyo).every(([k, e]) => AYUDAS[k]?.mono?.esp === e), 'el «?» de capataz, mayordomo y virrey muestra a cada uno su títere');
  ok(!sinPose.length, `cada panfleto tiene su mono del títere y todas sus poses (las que va variando incluidas) existen en assets/titere/${sinPose.length ? ' (faltan: ' + sinPose.join(', ') + ')' : ''}`);
  ok(txt('secPalabras').includes('2 aulladores') && txt('secPlata').includes('1 chimpancé'), 'el renglón «Ahora» dice qué monos hay en cada sector');
}

// 12. Sin blanca no se traba (pedido del usuario, 2026-12-08: plata en 0 con −0,31/s y sin poder comprar nada).
{
  console.log('\n12. Sin blanca: renuncian hasta volver a positivo');
  const q = G.nuevaPartida(); q.plata = 0; q.sec.plata.monos.macaco = 3; q.capataz = 2; q.sec.palabras.monos.aullador = 1;
  ok(G.ingreso(q) < 0, `la granja de prueba arranca perdiendo (${G.ingreso(q).toFixed(2)}/s)`);
  let r = 7; const rnd = () => (r = (r * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 600; i++) G.avanzar(q, 1, rnd);
  ok(G.ingreso(q) >= 0, `en 10 minutos vuelve a cerrar en positivo (${G.ingreso(q).toFixed(3)}/s; renunciaron: ${(q.renuncias || []).join(', ')})`);
  ok(q.sec.plata.monos.chimpance >= 1, 'el último chimpancé nunca renuncia');
  for (let i = 0; i < 3600; i++) G.avanzar(q, 1, rnd);
  ok(q.plata > 0, `después junta plata otra vez (${q.plata.toFixed(1)} en una hora)`);
  const sana = G.nuevaPartida(); for (let i = 0; i < 3600; i++) G.avanzar(sana, 1, rnd);
  ok(!sana.renuncias?.length, 'una granja que gana no pierde a nadie');
}

// 13. F18a (D70, D58): el antes → después de cada compra sale de la misma fórmula que la ley, exacto.
{
  console.log('\n13. Compras que se sienten: el antes → después es el de la fórmula');
  const { efectoCompra } = await import('../js/incremental/compra.js');
  const F = await import('../js/incremental/formato.js');
  const op = (p, id) => G.opciones(p).find(o => o.id === id);
  // tiempo esperado de la línea según modelo.js, sin pasar por compra.js: 1/λ con λ = Σ sectores R·P (lgTasaPrefijo)
  const espera = p => { let lg = -Infinity; for (const h of G.hojas(p)) lg = M.lgSuma(lg, M.lgTasaPrefijo(h, L)); return F.esperaLg(lg); };
  const muestra = e => { const t = e.cambios[0].txt; return e.cambios[0].clave === 'linea' && ([0, 1, 2, 3, 4].some(x => t === `línea: ${F.fmtEsperaLg(e.linea.lgAntes, x)} → ${F.fmtEsperaLg(e.linea.lgDespues, x)}`) || t === `línea: igual (${F.fmtEsperaLg(e.linea.lgAntes)})`); };
  const caso = (nombre, p, id, comprobar) => {
    const antes = espera(p), e = efectoCompra(p, op(p, id)), q = JSON.parse(JSON.stringify(p));
    ok(G.comprar(q, op(q, id)), `${nombre}: se puede comprar`);
    const despues = espera(q);
    ok(e.linea.antes === antes && e.linea.despues === despues, `${nombre}: lo que se muestra = modelo.js antes y después (${F.fmtT(antes)} → ${F.fmtT(despues)})`);
    ok(muestra(e), `${nombre}: el texto es ese número formateado («${e.cambios[0].txt}»)`);
    comprobar(e, p, q, antes, despues);
  };
  // a) el primer chimpancé comprado: R pasa de 1 a 2 letras por segundo y P = (1/33)^24 queda igual → 33^24 s → 33^24/2 s
  caso('primer chimpancé', G.nuevaPartida(), 'chimpance@plata', (e, p, q, a, d) => {
    ok(cerca(a, Math.pow(33, L), 1e-12) && cerca(d, Math.pow(33, L) / 2, 1e-12), 'primer chimpancé: 33^24 s → 33^24/2 s, la fórmula a mano');
    ok(e.cambios[0].mejora && e.cambios.some(c => c.clave === 'ingreso'), 'primer chimpancé: la línea mejora y también se muestran los maravedís');
  });
  // b) un capuchino: no teclea ni toca P → la línea queda igual; cambian los maravedís, con la fórmula de CONF
  {
    const p = G.nuevaPartida(); p.plata = 1e4; p.sec.plata.monos.chimpance = 30; p.sec.plata.monos.capuchino = 2;
    caso('capuchino', p, 'capuchino@plata', (e, p, q, a, d) => {
      ok(a === d && e.cambios[0].txt.startsWith('línea: igual'), 'capuchino: la línea queda igual y lo dice («igual», no un número inventado)');
      const ing = e.cambios.find(c => c.clave === 'ingreso');
      const esperado = G.bruto(p) * Math.pow(4 / 3, G.CONF.capuExp) - G.sueldos(p) - M.TIPOS.capuchino.sueldo;
      ok(ing && cerca(ing.antes, G.ingreso(p)) && cerca(ing.despues, esperado, 1e-12), `capuchino: maravedís ${ing?.txt} = bruto·(4/3)^${G.CONF.capuExp} − sueldos`);
    });
  }
  // c) un capataz: no cambia P ni el ritmo de hoy; trae contratos (monos por venir). La línea igual, los contratos exactos.
  {
    const p = G.nuevaPartida(); p.plata = 1e6; p.sec.plata.monos.chimpance = 50;
    caso('capataz', p, 'capataz', (e, p, q, a, d) => {
      ok(a === d, 'capataz: la línea de hoy no cambia (no teclea: trae monos con el tiempo)');
      const c = e.cambios.find(x => x.clave === 'contratos');
      ok(c && c.antes === 0 && cerca(c.despues, G.CONF.valor * G.reclut(p)), `capataz: contratos ${c?.txt} (= valor · silbato de CONF)`);
    });
  }
  // d) el redondeo nunca esconde una diferencia real: se agregan decimales
  {
    const p = G.nuevaPartida(); p.sec.plata.monos.chimpance = 5000; p.plata = 1e9;
    const e = efectoCompra(p, op(p, 'chimpance@plata')), t = e.cambios[0].txt, [x, y] = t.replace('línea: ', '').split(' → ');
    ok(e.linea.antes !== e.linea.despues && x !== y, `el chimpancé 5001 cambia poco y con decimales de más se ve la diferencia: «${t}»`);
  }
  // e) la granja de afuera: adentro + afuera = la granja, 100 lugares
  {
    const { repartir } = await import('../js/incremental/asientos.js');
    const p = G.nuevaPartida(); Object.assign(p.sec.plata.monos, { chimpance: 120, mandril: 20, capuchino: 6, macaco: 2 }); p.sec.palabras.monos.aullador = 2;
    const r = repartir(p), suma = o => Object.values(o).reduce((a, b) => a + b, 0);
    ok(r.total === 150 && suma(r.adentro) === 100 && r.totalAfuera === 50 && suma(r.afuera) === 50, `150 monos: 100 adentro y 50 afuera (${JSON.stringify(r.adentro)})`);
    ok(Object.keys(r.adentro).every(t => r.adentro[t] + r.afuera[t] === (t === 'aullador' ? 2 : p.sec.plata.monos[t] || 0)), 'por especie, adentro + afuera = lo que hay');
    const q = G.nuevaPartida(); q.sec.plata.monos.chimpance = 37;
    ok(repartir(q).adentro.chimpance === 37 && repartir(q).totalAfuera === 0, 'con 37 se ven los 37 y no hay afuera');
  }
  // f) la tienda de la sala y la de juego.html son la misma: mismos ids y mismos «?»
  {
    const { readFileSync: leer } = await import('node:fs');
    const html = leer(new URL('../juego.html', import.meta.url), 'utf8'), js = leer(new URL('../js/incremental/tienda.js', import.meta.url), 'utf8');
    const plantilla = js.slice(js.indexOf('export const HTML = `'), js.indexOf('</footer>`'));
    const marcas = s => [...s.matchAll(/id="(\w+)"|data-ayuda="(\w+)"/g)].map(m => m[1] || 'ayuda:' + m[2]).sort().join(',');
    ok(marcas(plantilla) === marcas(html.slice(html.indexOf('<header'), html.indexOf('</footer>'))), 'la plantilla de tienda.js y juego.html tienen los mismos ids y «?»');
  }
}

// 14. F18b (DISENO §10.1): los reclutadores pasean solo si la partida tiene alguno de su rango, y más seguido cuantos más hay.
{
  const { PASEOS, cuantos, esperaPaseo } = await import('../js/granja_sala.js');
  const p = G.nuevaPartida();
  ok(['capataz', 'mayordomo', 'virrey'].every(r => cuantos(p, r) === 0), 'partida nueva: no pasa ningún reclutador');
  p.capataz = 3; p.capP = 1; p.gerente = 2; p.virrey = 1;
  ok(cuantos(p, 'capataz') === 4 && cuantos(p, 'mayordomo') === 2 && cuantos(p, 'virrey') === 1, 'cuenta capataces (los dos tipos), mayordomos (gerente) y virreyes');
  const rango = (r, n) => [esperaPaseo(r, n, 0), esperaPaseo(r, n, 1)].map(x => x / 60000);
  const [c1, c2] = rango('capataz', 1), [v1, v2] = rango('virrey', 1), [d1, d2] = rango('capataz', 10);
  ok(c1 === 1 && c2 === 2 && v1 === 5 && v2 === 10, `con uno: el capataz cada ${c1}–${c2} min y el virrey cada ${v1}–${v2} min`);
  ok(d1 === c1 / 2 && esperaPaseo('capataz', 100, 0) < esperaPaseo('capataz', 10, 0), `con 10 capataces pasa el doble de seguido (cada ${d1}–${d2} min), con 100 más todavía`);
  ok(Object.keys(PASEOS).length === 3, 'los tres rangos: capataz, mayordomo y virrey');
}

console.log(fallas ? `\n${fallas} FALLA(S)` : '\nTodo bien');
process.exit(fallas ? 1 : 0);
