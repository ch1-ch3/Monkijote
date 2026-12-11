// La granja jugable (F17), extraída de juego.js en F18a para montarla también dentro de la sala (D65): la misma tienda,
// la misma partida guardada y la misma economía que mide el simulador. Todo número que se muestra sale del modelo
// (DISENO §1, regla 5). montarTienda(root, ganchos) arma el HTML dentro de root y busca todo dentro de root.
// ?vel=N acelera el tiempo N veces (para probar). ?nueva empieza sin cargar lo guardado.
import * as M from './modelo.js';
import * as G from './granja.js';
import { randFloat } from '../rng.js';
import { CLAVE_BASE, mostrarCartel, yaVisto } from './cartel.js';
import { coma, fmtNum, fmtLg, fmtT, fmtEsperaLg, fmtDur } from './formato.js';
import { botonAyuda, mostrarAyuda } from './ayudas.js';
import { efectoCompra, efectoTinta } from './compra.js';
import { medir } from '../medir.js';

export const CLAVE = CLAVE_BASE;
export const HTML = `
<header id="cabecera">
  <h1>MONKIJOTE <small>la granja</small></h1>
  <div id="caja">
    <div><span class="etq">Maravedís <button type="button" class="ayuda" data-ayuda="maravedis" aria-label="Qué son los maravedís">?</button></span> <b id="plata">0</b> <span id="ingreso" class="tenue"></span></div>
    <div><span class="etq">Tinta</span> <b id="tinta">0</b></div>
    <div id="jornal-fila" class="ancho"><span class="etq">Jornal <button type="button" class="ayuda" data-ayuda="jornal" aria-label="Qué es el jornal">?</button></span> <span id="jornal" class="tenue"></span><div id="sueldos" class="tenue"></div></div>
  </div>
</header>
<section id="hoja" aria-label="Mejor comienzo">
  <div class="etq">Mejor comienzo <button type="button" class="ayuda" data-ayuda="mejor" aria-label="Qué es el mejor comienzo">?</button></div>
  <div id="comienzo"></div>
  <div id="festejo" aria-live="polite"></div>
</section>
<main>
  <section id="tienda" aria-label="Comprar">
    <h2>Comprar</h2>
    <div id="compras"></div>
    <section id="reparto" aria-label="Reparto" hidden>
      <h2>Reparto <button type="button" class="ayuda" data-ayuda="reparto" aria-label="Qué es el Reparto">?</button></h2>
      <div class="resumen" id="repResumen"></div>
      <div id="repFilas"></div>
    </section>
    <h2>Monos</h2>
    <div id="monos"></div>
  </section>
  <section id="derecha">
    <section id="ley" aria-label="La ley"><h2>La ley</h2><div id="leyTexto"></div></section>
    <section id="borrador" aria-label="Borrador">
      <h2>Borrador <button type="button" class="ayuda" data-ayuda="borrador" aria-label="Qué es el borrador">?</button></h2>
      <div id="borrTexto"></div>
      <div class="barra"><div id="borrBarra"></div></div>
      <button id="tirar" type="button">Tirar el borrador</button>
      <div id="mejorasTinta"></div>
    </section>
    <section id="diario" aria-label="Diario"><h2>Diario</h2><ol id="eventos"></ol></section>
  </section>
</main>
<footer>
  <button id="borrarPartida" type="button">Empezar de cero</button>
  <span class="tenue">Se guarda solo. La granja sigue trabajando aunque cierres la pestaña.</span>
</footer>`;

// Partida guardada (o null): la usan la tienda y la sala para saber si arrancar en modo granja.
export function leerGuardado(almacen = globalThis.localStorage) {
  try { const g = JSON.parse(almacen.getItem(CLAVE)); return g && g.p ? g : null; } catch { return null; }
}

// ganchos: alComprar(op, efecto) tras cada compra (efecto: compra.js), alTinta(cual, efecto), alTirar(), alBorrar()
// (si no está, recarga la página), alTic(nuevas) en cada tic de 100 ms. cobroSala(): lo que los monos de la sala
// cobraron por palabra desde el último tic y lo que esos mismos monos habrían cobrado en promedio (js/granja_sala.js):
// se suma lo uno y se descuenta lo otro (la economía, G.avanzar, sigue pagando el promedio de todos).
export function montarTienda(root, ganchos = {}) {
  const qs = new URLSearchParams(location.search);
  const VEL = Math.max(0, +qs.get('vel') || 1);
  if (!root.querySelector('#compras')) root.innerHTML = HTML; // juego.html ya lo trae escrito; la sala no
  const ids = new Map();
  const $ = id => { let e = ids.get(id); if (!e) { e = root.querySelector('#' + id); ids.set(id, e); } return e; };

  // ---------------- Estado y guardado ----------------
  let p, diario = [], gags = {};
  function cargar() {
    if (qs.has('nueva')) return false;
    const g = leerGuardado(); if (!g) return false;
    try { p = G.prepararPartida(g.p); diario = g.diario || []; gags = g.gags || {}; return g.guardado; } catch { return false; }
  }
  function guardar() {
    try { localStorage.setItem(CLAVE, JSON.stringify({ p, diario: diario.slice(-80), gags, guardado: Date.now() })); } catch {}
  }
  function anotar(texto, clase = '') {
    diario.push({ t: p.t, texto, clase });
    if (diario.length > 120) diario.splice(0, diario.length - 120);
    dibujarDiario();
  }
  const gagUnaVez = (k, texto) => { if (gags[k]) return; gags[k] = true; anotar(texto, 'gag'); };

  // ---------------- El tiempo ----------------
  // Avanza s segundos en pasos de hasta `paso` s (el sorteo de los hitos es exacto con λ fija en cada paso).
  function correrTiempo(s, paso = 1) {
    let nuevas = 0;
    while (s > 1e-9) { const dt = Math.min(s, paso); nuevas += G.avanzar(p, dt, randFloat); s -= dt; }
    contarRenuncias();
    return nuevas;
  }
  // Los que renunciaron por falta de paga (G.avanzar): a la bitácora, juntos.
  const QUIEN = { chimpance: ['chimpancé', 'chimpancés'], mandril: ['mandril', 'mandriles'], capuchino: ['capuchino', 'capuchinos'],
    macaco: ['macaco', 'macacos'], aullador: ['aullador', 'aulladores'], orangutan: ['orangután', 'orangutanes'],
    capataz: ['capataz', 'capataces'], capatazP: ['capataz de aulladores', 'capataces de aulladores'],
    gerente: ['mayordomo', 'mayordomos'], virrey: ['virrey', 'virreyes'] };
  const nombreDe = (q, k) => (QUIEN[q] ?? [q, q])[k >= 2 ? 1 : 0];
  function contarRenuncias() {
    if (!p.renuncias?.length) return;
    const n = {}; for (const q of p.renuncias) n[q] = (n[q] || 0) + 1; p.renuncias = [];
    const lista = Object.entries(n).map(([q, k]) => `${fmtNum(k)} ${(QUIEN[q] ?? [q, q])[k > 1 ? 1 : 0]}`).join(', ');
    const tot = Object.values(n).reduce((a, b) => a + b, 0);
    anotar(`Huelga: no alcanzaba para los sueldos y ${tot > 1 ? 'renunciaron' : 'renunció'} ${lista}. ¡Uh-uh-uh!`, 'gag');
  }
  // Progreso sin conexión (regla 4): la granja siguió trabajando con lo que tenía; no compra sola.
  function ponerseAlDia(desde) {
    const fuera = (Date.now() - desde) / 1000;
    if (!(fuera > 5)) return;
    const antes = { plata: p.plata, mejor: p.mejor };
    const pasos = Math.min(20000, Math.ceil(fuera));
    correrTiempo(fuera, fuera / pasos);
    let txt = `Mientras no estabas (${fmtDur(fuera)}): ${p.plata >= antes.plata ? '+' : ''}${fmtNum(p.plata - antes.plata)} maravedís`;
    if (p.mejor > antes.mejor) txt += ` y el comienzo llegó a «${M.LINEA.slice(0, p.mejor)}»`;
    anotar(txt + '.');
  }

  // ---------------- Gags y festejos ----------------
  const HITOS = {
    2: 'Primera palabra: «EN». Cervantes tenía 57 años cuando publicó esta.',
    5: '«EN UN». Ya va un artículo indefinido. Muy indefinido.',
    11: '«EN UN LUGAR». ¿Cuál? No quiere acordarse.',
    14: '«EN UN LUGAR DE». Falta saber de dónde.',
    17: '«…DE LA». Media Mancha.',
  };
  let ultimaNueva = null;
  function festejar(nuevas) {
    const k = p.mejor, txt = `«${M.LINEA.slice(0, k)}» después de ${fmtDur(p.t)} de partida.`;
    anotar(nuevas > 1 ? `¡${nuevas} letras de golpe! ${txt}` : `Letra nueva: ${txt}`, 'bien');
    if (HITOS[k]) anotar(HITOS[k], 'gag');
    if (k === G.L) anotar('¡LA LÍNEA ENTERA! «EN UN LUGAR DE LA MANCHA». Escrita por monos, al azar, sin trampa. Lo que sigue: «de cuyo nombre no quiero acordarme».', 'gag');
    $('festejo').textContent = nuevas > 1 ? `¡${nuevas} letras de golpe!` : '¡Letra nueva!';
    ultimaNueva = { k, desde: k - nuevas, t: performance.now() };
  }
  function gagsDePlata() {
    if (p.ganado >= 34) gagUnaVez('real', 'Tu granja juntó un real (34 maravedís). Con medio real se compraban los cuadernos de Cide Hamete en Toledo.');
    if (p.plata >= 375) gagUnaVez('ducado', '¡Tu granja ya vale un ducado! (375 maravedís)');
    if (p.plata >= 290.5 && gags.ducado) gagUnaVez('tasa', 'La primera edición del Quijote se tasó en 290 maravedís y medio (83 pliegos a 3 y medio cada uno). Ya podés comprarte uno. No lo vas a leer: tenés monos que lo escriben.');
    if (p.plata < 1 && G.ingreso(p) <= 0) gagUnaVez('blanca' + p.borradores.length, 'Estás sin blanca: la blanca era medio maravedí, y no tenés ni eso.');
  }

  // ---------------- Tienda ----------------
  const DESC = {
    capataz: () => G.CONF.reparto ? `trae contratos por ${coma(String(G.CONF.valor))} maravedís de precio base por segundo (van según el Reparto)`
      : `contrata ${coma(String(G.CONF.capataz.tasa))} chimpancés por segundo`,
    capatazP: () => `contrata ${G.CONF.capatazP.tasa * 3600 < 1 ? coma((G.CONF.capatazP.tasa * 3600).toFixed(2)) : Math.round(G.CONF.capatazP.tasa * 3600)} aulladores por hora`,
    gerente: () => `contrata ${coma(String(G.CONF.gerente.tasa))} capataces por segundo (el que manda en la hacienda)`,
    virrey: () => `contrata ${coma(String(G.CONF.virrey.tasa))} mayordomos por segundo. El rey no puede estar en todas partes.`,
    banana: () => `ritmo ×${coma(String(G.CONF.banana.efecto))} a todos los monos`,
  };
  // Poderes que dependen de CONF (D66): el texto sale de los mismos números que usa la cuenta.
  const PODER = {
    mandril: () => G.CONF.jefeFila ? `Jefe de fila: 4 veces más rápido, y además el ritmo de todo su sector ×(1 + mandriles)^${coma(String(G.CONF.jefeFila))}.` : null,
    capuchino: () => G.CONF.capuExp != null ? `Economista: maravedís de su sector ×(1 + capuchinos)^${coma(String(G.CONF.capuExp))}. No toca la probabilidad.` : null,
  };
  function cuantos(op) {
    if (op.tipo) return p.sec[op.sec].monos[op.tipo] || 0;
    return { banana: p.bananas, capataz: p.capataz, capatazP: p.capP, gerente: p.gerente, virrey: p.virrey }[op.id] ?? 0;
  }
  // F18a (D70): el número que salta. Reinicia la animación CSS aunque se compre dos veces seguidas.
  function saltar(el) { if (!el) return; el.classList.remove('salta'); void el.offsetWidth; el.classList.add('salta'); }
  const botones = new Map();
  function dibujarTienda() {
    const ops = G.opciones(p), caja = $('compras');
    for (const op of ops) {
      let b = botones.get(op.id);
      if (!b) {
        b = document.createElement('button'); b.type = 'button'; b.className = 'compra';
        b.innerHTML = '<span class="nom"></span><span class="precio"></span><span class="desc"></span>';
        // el «?» va al costado (un botón no puede ir dentro de otro): la fila lleva los dos
        const fila = document.createElement('div'); fila.className = 'compraFila';
        fila.innerHTML = botonAyuda(op.tipo || op.id, op.nombre); fila.prepend(b); b.fila = fila;
        b.addEventListener('click', () => {
          const o = G.opciones(p).find(x => x.id === op.id);
          if (!o || o.precio > p.plata) return;
          const efecto = efectoCompra(p, o); // antes de comprar: la copia lleva la compra, p todavía no
          if (G.comprar(p, o)) {
            dibujar(); saltar(b.querySelector('.nom')); saltar($('plata')); medir('compra_' + o.id);
            ganchos.alComprar?.(o, efecto, b);
          }
        });
        caja.appendChild(fila); botones.set(op.id, b);
      }
      b.fila.hidden = false;
      b.querySelector('.nom').textContent = `${op.nombre} · ${fmtNum(cuantos(op))}`;
      b.querySelector('.precio').textContent = fmtNum(op.precio);
      const su = op.tipo ? M.TIPOS[op.tipo].sueldo : G.CONF[op.id]?.sueldo;
      const d = (op.tipo ? (PODER[op.tipo]?.() ?? M.TIPOS[op.tipo].poder) : DESC[op.id]?.() ?? '') + (su ? ` Sueldo: ${fmtNum(su * G.CONF.jornal)} cada ${G.CONF.jornal / 60} min.` : '');
      const desc = b.querySelector('.desc'); if (desc.textContent !== d) desc.textContent = d;
      b.disabled = op.precio > p.plata;
    }
    const vivos = new Set(ops.map(o => o.id));
    for (const [id, b] of botones) if (!vivos.has(id)) b.fila.hidden = true;
  }
  // ---------------- Reparto (D66) ----------------
  // Aparece con el primer capataz (o si ya se vio su cartel). Los pesos van de 0 a 10; lo que trae cada especie sale de
  // G.traePorSeg, la misma cuenta que usa G.avanzar.
  const verReparto = () => G.CONF.reparto && (p.capataz > 0 || yaVisto(localStorage, 'reparto'));
  function armarReparto() {
    $('repFilas').innerHTML = G.REPARTIBLES.map(t => `<div class="rep" data-t="${t}">
      <label for="rep-${t}">${M.TIPOS[t].nombre}</label><input id="rep-${t}" type="range" min="0" max="10" step="1">
      <span class="peso"></span><span class="trae"></span></div>`).join('');
    $('repFilas').addEventListener('input', e => {
      const fila = e.target.closest('[data-t]'); if (!fila) return;
      p.rep[fila.dataset.t] = +e.target.value; dibujarReparto(); guardar();
    });
  }
  function dibujarReparto() {
    const caja = $('reparto'), ver = verReparto();
    caja.hidden = !ver; if (!ver) return;
    if (!$('repFilas').firstChild) armarReparto();
    const v = G.contratosPorSeg(p), trae = G.traePorSeg(p), tot = G.REPARTIBLES.reduce((a, t) => a + (p.rep[t] || 0), 0);
    $('repResumen').innerHTML = `Tus ${fmtNum(p.capataz)} capataces traen contratos por <b>${fmtNum(v)}</b> maravedís de precio base por segundo.` +
      (tot ? '' : ' <span class="aviso">Con todo en cero, los contratos se pierden.</span>');
    for (const fila of $('repFilas').children) {
      const t = fila.dataset.t, w = p.rep[t] || 0, r = trae[t] || 0, inp = fila.querySelector('input');
      if (document.activeElement !== inp) inp.value = w;
      fila.querySelector('.peso').textContent = w;
      const falta = r > 0 ? (1 - ((p.repFrac || {})[t] || 0)) / r : Infinity;
      fila.querySelector('.trae').textContent = r <= 0 ? 'no trae ninguno' :
        `${tot ? Math.round(100 * w / tot) : 0} % · ${r * 3600 >= 1 ? fmtNum(r * 3600) + ' por hora' : 'uno cada ' + fmtT(1 / r)} · el próximo en ${fmtT(falta)}`;
    }
    if (!gags.cartelReparto) { gags.cartelReparto = true; mostrarCartel('reparto'); }
  }
  function dibujarMonos() {
    const filas = [];
    const nombre = { plata: 'Sector de letras', palabras: 'Sector de palabras' }, ayudaSec = { plata: 'secPlata', palabras: 'secPalabras' };
    for (const [k, s] of Object.entries(p.sec)) {
      const m = Object.entries(s.monos).filter(([, n]) => n >= 1);
      if (!m.length) continue;
      filas.push(`<div class="etq">${nombre[k] || k}${ayudaSec[k] ? botonAyuda(ayudaSec[k], nombre[k]) : ''}</div>` + m.map(([t, n]) => `<div class="fila"><span>${M.TIPOS[t].nombre}${botonAyuda(t, M.TIPOS[t].nombre)}</span><b>${fmtNum(Math.floor(n))}</b></div>`).join(''));
    }
    const html = filas.join('');
    if ($('monos').innerHTML !== html) $('monos').innerHTML = html;
  }

  // ---------------- La ley ----------------
  function dibujarLey() {
    const k = Math.min(p.mejor + 1, G.L), lgK = G.lgTasa(p, k), lgL = G.lgTasa(p, G.L);
    let R = 0, Rw = 0; for (const h of G.hojas(p)) { R += h.R; Rw += h.Rw; }
    const f = (a, b) => `<div class="fila"><span>${a}</span><b>${b}</b></div>`;
    const ic = G.indiceCervantes(p);
    const html =
      (p.mejor < G.L ? f(`Próximo comienzo «${M.LINEA.slice(0, k)}»${botonAyuda('espera', 'se espera en')}`, `se espera en ${fmtEsperaLg(lgK)}`) +
        f(`&nbsp;&nbsp;tasa λ${botonAyuda('lambda', 'la tasa λ')}`, `${fmtLg(lgK)} por segundo`) : f('La línea', '¡escrita!')) +
      f(`La línea entera${botonAyuda('espera', 'se espera en')}`, `se espera en ${fmtEsperaLg(lgL)}`) +
      f(`&nbsp;&nbsp;tasa λ${botonAyuda('lambda', 'la tasa λ')}`, `${fmtLg(lgL)} por segundo`) +
      f(`Letras por segundo${botonAyuda('letras', 'letras por segundo')}`, fmtNum(R)) +
      (Rw > 0 ? f(`Palabras gritadas por segundo${botonAyuda('palabrasSeg', 'palabras gritadas')}`, fmtNum(Rw)) : '') +
      f(`Índice Cervantes${botonAyuda('cervantes', 'el Índice Cervantes')}`, isFinite(ic) ? coma(ic.toFixed(2)) : '—') +
      `<div class="tenue">El tiempo esperado es 1/λ. Ninguna letra está fija: cada compra cambia el ritmo o el azar, y esto lo calcula con la fórmula exacta.</div>`;
    // solo si cambió: si se redibuja en cada cuadro, un clic en un «?» cae entre dos botones y se pierde
    if ($('leyTexto').dataset.html !== html) { $('leyTexto').innerHTML = html; $('leyTexto').dataset.html = html; }
  }

  // ---------------- Borrador ----------------
  const NOMBRE_ORD = ['primer', 'segundo', 'tercer', 'cuarto', 'quinto', 'sexto', 'séptimo', 'octavo', 'noveno', 'décimo'];
  function dibujarBorrador() {
    const req = G.requisito(p), lg = p.ganado > 0 ? Math.log10(p.ganado) : 0, n = p.borradores.length;
    const ord = NOMBRE_ORD[n] ?? `${n + 1}.º`;
    const txt = `<div>Para tirar el ${ord} borrador hay que ganar <b>${fmtLg(req)}</b> maravedís en él. Llevás <b>${fmtNum(p.ganado)}</b>.</div>` +
      `<div class="tenue">Tirarlo reinicia maravedís, monos, bananas y reclutadores. Quedan el mejor comienzo y la tinta (1 por borrador). ` +
      `Al releerlo, cada letra del mejor comienzo da ritmo ×${coma(String(G.CONF.releer))}` +
      (p.releidas ? ` (ahora ${p.releidas} letras: ×${coma(Math.pow(G.CONF.releer, p.releidas).toFixed(2))})` : '') + '.</div>';
    if ($('borrTexto').dataset.html !== txt) { $('borrTexto').innerHTML = txt; $('borrTexto').dataset.html = txt; }
    $('borrBarra').style.width = `${Math.min(100, 100 * lg / req)}%`;
    $('tirar').disabled = !G.puedeTirar(p);
    const mt = $('mejorasTinta');
    const html = Object.entries(G.MEJORAS_TINTA).map(([k, m]) =>
      `<button type="button" class="compra" data-mejora="${k}" ${p.tinta < 1 ? 'disabled' : ''}><span class="nom">${m.nombre} · nivel ${p[k]}</span><span class="precio">1 tinta</span><span class="desc">${m.desc()}</span></button>`).join('');
    const hay = p.tinta >= 1 || p.pluma + p.imprenta + p.silbato > 0;
    if (!hay) { mt.innerHTML = ''; mt.dataset.html = ''; return; }
    if (mt.dataset.html !== html) { mt.innerHTML = html; mt.dataset.html = html; }
  }
  // Los «?» (panfletos de ayuda, js/incremental/ayudas.js): uno solo escucha todos, aunque se redibujen. Con la tienda
  // en la sala escucha el documento entero: la sala también tiene sus «?» (la granja de afuera).
  document.addEventListener('click', e => {
    const b = e.target.closest('.ayuda[data-ayuda]'); if (!b) return;
    e.preventDefault(); e.stopPropagation(); mostrarAyuda(b.dataset.ayuda, p);
  });
  $('tirar').addEventListener('click', () => {
    if (!G.puedeTirar(p)) return;
    if (!gags.tiroAntes && !confirm('Tirar el borrador: se pierden los maravedís, los monos y los reclutadores. Quedan el mejor comienzo y 1 tinta. ¿Seguro?')) return;
    gags.tiroAntes = true;
    G.tirarBorrador(p); medir('borrador_tirado_' + p.borradores.length);
    anotar(`Borrador tirado (van ${p.borradores.length}). Una gota de tinta para la próxima versión.`, 'bien');
    if (p.borradores.length === 1) anotar('Cervantes también tachaba. Y escribía con la derecha: la izquierda le quedó inútil en Lepanto.', 'gag');
    dibujar(); guardar();
    ganchos.alTirar?.();
  });
  $('mejorasTinta').addEventListener('click', e => {
    const b = e.target.closest('[data-mejora]'); if (!b) return;
    const k = b.dataset.mejora;
    if (p.tinta < 1) return;
    const efecto = efectoTinta(p, k);
    if (!G.gastarTinta(p, k)) return;
    medir('tinta_' + k);
    if (k === 'imprenta') gagUnaVez('cuesta', 'Juan de la Cuesta, impresor, a su servicio. (Imprimió la primera edición del Quijote en Madrid, 1605.)');
    if (k === 'pluma') gagUnaVez('pluma', 'Pluma de ganso nueva. Los monos no saben escribir, pero ahora no saben escribir más rápido.');
    if (k === 'silbato') gagUnaVez('silbato', 'El silbato del capataz se oye hasta en el Toboso.');
    dibujar(); guardar();
    ganchos.alTinta?.(k, efecto);
  });
  $('borrarPartida').addEventListener('click', () => {
    if (!confirm('Borrar la partida guardada y empezar de cero. Esto no se puede deshacer. ¿Seguro?')) return;
    localStorage.removeItem(CLAVE); medir('partida_borrada');
    if (ganchos.alBorrar) { arrancar(true); ganchos.alBorrar(); } else location.replace(location.pathname);
  });

  // ---------------- Dibujo ----------------
  function dibujarComienzo() {
    const L = M.LINEA, k = p.mejor;
    const nueva = ultimaNueva && performance.now() - ultimaNueva.t < 1500 ? ultimaNueva : null;
    const ya = nueva ? L.slice(0, nueva.desde) : L.slice(0, k);
    const html = `<span class="ya">${ya}</span>` + (nueva ? `<span class="nueva">${L.slice(nueva.desde, k)}</span>` : '') +
      `<span class="falta">${L.slice(k).replace(/ /g, '·')}</span>`;
    if ($('comienzo').innerHTML !== html) $('comienzo').innerHTML = html;
    if (!nueva && ultimaNueva) { $('festejo').textContent = ''; ultimaNueva = null; }
  }
  function dibujarDiario() {
    const html = diario.slice().reverse().map(d => `<li class="${d.clase}"><span class="cuando">${fmtDur(d.t)}</span>${d.texto}</li>`).join('');
    $('eventos').innerHTML = html;
  }
  function dibujar() {
    $('plata').textContent = fmtNum(p.plata);
    const ing = G.ingreso(p);
    $('ingreso').textContent = `≈${ing >= 0 ? '+' : ''}${fmtNum(ing)}/s`; $('ingreso').title = 'En promedio: las palabras pagan a saltos y los sueldos se pagan juntos en el jornal';
    $('ingreso').className = ing >= 0 ? 'tenue' : 'mal';
    $('tinta').textContent = fmtNum(p.tinta);
    const j = $('jornal');
    if (j) { // «en 3:42: van 8,3 de 14» (lo juntado crece hasta el total; en rojo si hoy no alcanzaría) y quién cobra cuánto
      const f = Math.ceil(G.jornalFalta(p)), monto = G.jornalProx(p);
      j.textContent = `en ${Math.floor(f / 60)}:${String(f % 60).padStart(2, '0')}: van ${fmtNum(p.deuda || 0)} de ${fmtNum(monto)}`;
      j.className = p.plata < monto ? 'mal' : 'tenue';
      const txt = 'Sueldos por jornal: ' + G.sueldosDetalle(p).map(x => `${fmtNum(Math.floor(x.n))} ${nombreDe(x.quien, x.n)} ${fmtNum(x.jornal)}`).join(' · ');
      if ($('sueldos').textContent !== txt) $('sueldos').textContent = txt;
    }
    dibujarComienzo(); dibujarTienda(); dibujarReparto(); dibujarMonos(); dibujarLey(); dibujarBorrador();
  }

  // ---------------- Arranque ----------------
  function arrancar(deCero = false) {
    const guardado = !deCero && cargar();
    if (!guardado) {
      p = G.primeraPartida(); diario = []; gags = {}; medir('partida_iniciada');
      anotar(`Una sala vacía, una máquina de escribir y ${fmtNum(p.plata)} maravedís. Comprá el primer chimpancé: la meta es el Quijote entero. Empezamos por la primera línea.`);
    } else ponerseAlDia(guardado);
    dibujarDiario(); dibujar();
  }
  arrancar();

  let ult = performance.now();
  setInterval(() => {
    const ahora = performance.now(), dt = (ahora - ult) / 1000 * VEL; ult = ahora;
    // si la compu durmió, se pone al día igual (como sin conexión), en a lo sumo 20.000 pasos
    const nuevas = correrTiempo(dt, Math.max(0.1, Math.min(60, dt / 20), dt / 20000));
    const c = ganchos.cobroSala?.();
    if (c && (c.pagado || c.esperado)) { const d = c.pagado - c.esperado; p.plata = Math.max(0, p.plata + d); p.ganado += d; }
    if (nuevas > 0) festejar(nuevas);
    gagsDePlata();
    dibujar();
    ganchos.alTic?.(nuevas);
  }, 100);
  setInterval(guardar, 5000);
  // El títere de los pergaminos se carga en un rato libre, antes del primer «?» (si no, esa primera apertura se traba).
  (globalThis.requestIdleCallback ?? (f => setTimeout(f, 1500)))(() => import('./retrato.js').then(r => r.precargar()), { timeout: 4000 });
  addEventListener('pagehide', guardar);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') guardar(); });

  // Para la sala, los tests y la consola. cargarPartida: pone una partida (estado de prueba) y la guarda.
  return {
    get p() { return p; }, G, guardar, dibujar, anotar,
    cargarPartida(q) { p = G.prepararPartida(q); dibujar(); guardar(); },
  };
}
