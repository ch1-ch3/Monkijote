// Panfletos de ayuda: el botón «?» al lado de cada cosa técnica (λ, Índice Cervantes, sectores, cada mono, la tienda)
// abre un pergamino (el mismo molde que los carteles de primera vez, js/incremental/cartel.js) que lo explica para
// alguien que no sabe de probabilidades. Se abren todas las veces que se quiera. Los números salen de CONF y del
// modelo: si cambia un precio o un exponente, el panfleto dice el nuevo (DISENO §1, regla 5).
//
// Formato fijo (pedido del usuario, 2026-12-08: «me pierdo en la forma en que está escrito»):
//   corto   una frase que lo dice todo (se lee sola);
//   puntos  2 a 4 renglones cortos, con ejemplos en vez de fórmulas;
//   ahora   (opcional) lo que pasa en esta granja, en un recuadro; necesita la partida p.
//   mono    el títere que se ve abajo (ver retrato.js).
import * as M from './modelo.js';
import * as G from './granja.js';
import { abrirPergamino, CARTELES, mostrarCartel } from './cartel.js';
import { coma, fmtNum } from './formato.js';
import { N } from '../engine.js';
import { repartir, ESPECIES_SALA, LUGARES } from './asientos.js';

const c2 = x => coma(x.toFixed(2));
const n = (x, d = 0) => coma(x.toFixed(d));
const SIM = new Set(M.LINEA).size;
const plural = (t, k) => M.TIPOS[t].nombre.toLowerCase() + (k >= 2 ? (t === 'mandril' || t === 'aullador' ? 'es' : 's') : '');
const porSector = (p, sec) => Object.entries(p.sec[sec].monos).filter(([, k]) => k >= 1)
  .map(([t, k]) => `${fmtNum(Math.floor(k))} ${plural(t, k)}`).join(', ') || 'nadie todavía';
const NOMBRE_RECL = { capataz: k => k >= 2 ? 'capataces' : 'capataz', capatazP: k => k >= 2 ? 'capataces de aulladores' : 'capataz de aulladores', gerente: k => k >= 2 ? 'mayordomos' : 'mayordomo', virrey: k => k >= 2 ? 'virreyes' : 'virrey' };
const nomDe = (q, k) => q in M.TIPOS ? plural(q, k) : NOMBRE_RECL[q](k);
const pot = (base, e) => c2(Math.pow(base, e));

export const AYUDAS = {
  mejor: {
    mono: { esp: 'chimpance', anim: 'pantalla#0', variar: true },
    titulo: 'Mejor comienzo',
    corto: 'Lo más largo del principio de la frase que tus monos ya escribieron.',
    puntos: () => [
      'Tiene que salir de un tirón: entero y en orden.',
      'Sale por azar. Ninguna compra pone letras: dan más intentos o mejor puntería.',
    ],
  },
  maravedis: {
    mono: { esp: 'capuchino', anim: 'atento', variar: true },
    titulo: 'Maravedís',
    corto: 'La plata de la granja: la ganan las palabras que salen por azar.',
    puntos: () => [
      'Cada palabra paga según su largo: 2 letras, <b>1</b>; 3 letras, <b>10</b>; 4, <b>100</b>; 5, <b>1.000</b>.',
      'Las largas salen muy de vez en cuando: por eso la plata llega a saltos.',
      'Los de la sala cobran cada palabra que escriben; los de afuera, lo que dan en promedio.',
      'Los sueldos se pagan juntos en el jornal. El «≈+…/s» es lo que queda por segundo, en promedio.',
    ],
  },
  jornal: {
    mono: { esp: 'chimpance', anim: 'atento', variar: true },
    titulo: 'Jornal',
    corto: `Cada ${G.CONF.jornal / 60} minutos se paga, todo junto, el sueldo de cada mono y de cada reclutador.`,
    puntos: () => [
      `Cada uno tiene su sueldo: lo dice su compra («Sueldo: ${fmtNum(M.TIPOS.chimpance.sueldo * G.CONF.jornal)} cada ${G.CONF.jornal / 60} min» el chimpancé).`,
      'Lo que debés se va juntando («van 8 de 14») y el reloj de la pared se pinta de rojo.',
      'Cuando se llena, suena y se paga. Si no alcanza, renuncia el que más cobra.',
    ],
    ahora: p => { const d = G.sueldosDetalle(p), tot = d.reduce((a, x) => a + x.jornal, 0);
      return d.map(x => `${fmtNum(Math.floor(x.n))} ${nomDe(x.quien, x.n)}: ${fmtNum(x.jornal)}`).join(' · ') +
        `. Total del jornal: ${fmtNum(tot)}. Ya van ${fmtNum(p.deuda || 0)}, faltan ${Math.ceil(G.jornalFalta(p))} s.`; },
  },
  lambda: {
    mono: { esp: 'chimpance', anim: 'atento', variar: true },
    titulo: 'Tasa λ',
    corto: 'Cuántas veces por segundo sale ese pedazo de la frase, en promedio.',
    puntos: () => [
      '<b>λ = 2</b>: sale dos veces por segundo.',
      '<b>λ = 0,00001</b>: sale más o menos una vez por día.',
      '<b>3,5e-37</b>: casi cero (la coma corrida 37 lugares).',
      'Sube con más monos, monos más rápidos y el cartel del macaco.',
    ],
  },
  espera: {
    mono: { esp: 'chimpance', anim: 'dormir', variar: true },
    titulo: 'Se espera en',
    corto: 'Cuánto falta, en promedio, para verlo.',
    puntos: () => [
      'Es un promedio: puede salir antes, o mucho después.',
      'Esperar no lo acerca: cada segundo es un sorteo nuevo.',
      '<b>10^29 años</b> = un 1 con 29 ceros: imposible por ahora.',
    ],
  },
  cervantes: {
    mono: { esp: 'chimpance', anim: 'aplaudir#0', variar: true },
    titulo: 'Índice Cervantes',
    corto: 'Una nota de qué tan cerca está la línea entera. Más alto, más cerca.',
    puntos: () => [
      '<b>0</b>: la escribirías en un año.',
      '<b>1</b>: en 36 días · <b>2</b>: en 3 días y medio.',
      '<b>−29</b>: en 10^29 años.',
      'Cada punto que sube, la espera se divide por 10.',
    ],
  },
  letras: {
    mono: { esp: 'chimpance', anim: 'teclear', variar: true },
    titulo: 'Letras por segundo',
    corto: 'Cuántas teclas aprietan por segundo tus monos de letras.',
    puntos: () => ['Cada tecla es un intento más de que ahí empiece la frase.', 'Más teclas por segundo, más λ.'],
    ahora: p => `Teclean ${porSector(p, 'plata')}.`,
  },
  palabrasSeg: {
    mono: { esp: 'aullador', anim: 'gritar#0', variar: true },
    titulo: 'Palabras gritadas',
    corto: 'Cuántas palabras enteras gritan por segundo tus aulladores.',
    puntos: () => ['Cada palabra es un intento de armar la frase de a palabras.', 'Se suma a lo que hacen los monos de letras.'],
  },
  // F18a (D65, regla 4): el cartel de la sala cuando la granja pasa de 100 monos.
  afuera: {
    mono: { esp: 'chimpance', anim: 'pantalla#0', variar: true },
    titulo: 'La granja de afuera',
    corto: 'Los monos que no entran en esta sala: trabajan en otras salas iguales.',
    puntos: () => [
      `En la sala hay ${LUGARES} lugares. Los demás teclean igual, en otras salas.`,
      'Cuentan todos: sus letras y sus maravedís suman como los de acá.',
      'Lo de afuera se calcula con la misma cuenta, sin mirar letra por letra.',
    ],
    ahora: p => {
      const r = repartir(p), lista = o => ESPECIES_SALA.filter(t => o[t] > 0).map(t => `${fmtNum(o[t])} ${plural(t, o[t])}`).join(', ') || 'nadie';
      return r.totalAfuera > 0 ? `Adentro: ${lista(r.adentro)}. Afuera: ${lista(r.afuera)}.` : `Entran todos: ${fmtNum(r.total)} de ${LUGARES} lugares.`;
    },
  },
  secPlata: {
    mono: { esp: 'mandril', anim: 'teclear', variar: true },
    titulo: 'Sector de letras',
    corto: 'La hoja donde se escribe letra por letra.',
    puntos: () => [
      'Teclean: <b>chimpancé</b> y <b>mandril</b>.',
      'Ayudan: <b>capuchino</b> (más plata) y <b>macaco</b> (el cartel).',
      'Cuando un mono dice «su sector», es esta hoja.',
    ],
    ahora: p => `Acá hay ${porSector(p, 'plata')}.`,
  },
  secPalabras: {
    mono: { esp: 'aullador', anim: 'gritar#0', variar: true },
    titulo: 'Sector de palabras',
    corto: 'La hoja donde se escribe de a palabras enteras.',
    puntos: () => ['Gritan: los <b>aulladores</b>.', 'Ayuda: el <b>macaco de palabras</b> (el cartel).'],
    ahora: p => `Acá hay ${porSector(p, 'palabras')}.`,
  },
  chimpance: {
    mono: { esp: 'chimpance', anim: 'teclear', variar: true },
    titulo: 'Chimpancé',
    corto: 'El mono básico: barato y teclea al azar.',
    puntos: () => [
      `Una tecla por segundo, cualquiera de las ${N}.`,
      'Gana plata cuando por azar le sale una palabra.',
      'Solo tardaría una eternidad: necesita ayuda.',
    ],
  },
  mandril: {
    mono: { esp: 'mandril', anim: 'teclear', variar: true },
    titulo: 'Mandril',
    corto: `Teclea ${M.TIPOS.mandril.ritmo} veces más rápido y apura a todo su sector.`,
    puntos: () => G.CONF.jefeFila ? [
      `Con 10 mandriles, todos los de su hoja van ×${pot(11, G.CONF.jefeFila)}; con 1000, ×${pot(1001, G.CONF.jefeFila)}.`,
      'No mejora la puntería: solo la velocidad.',
    ] : ['No mejora la puntería: solo la velocidad.'],
  },
  capuchino: {
    mono: { esp: 'capuchino', anim: 'parado', variar: true },
    titulo: 'Capuchino',
    corto: 'No teclea: multiplica la plata de su sector.',
    puntos: () => [
      G.CONF.capuExp != null ? `Con 10 capuchinos, plata ×${pot(11, G.CONF.capuExp)}; con 1000, ×${pot(1001, G.CONF.capuExp)}.` : 'Cada uno suma +50 % de plata.',
      'No acerca la frase: da plata para comprar lo que sí.',
    ],
  },
  macaco: {
    mono: { esp: 'macaco', anim: 'parado', variar: true },
    titulo: 'Macaco',
    corto: 'Cuelga un cartel con la frase: mejora la puntería.',
    puntos: () => [
      `El que mira el cartel tira solo a las ${SIM} teclas de la frase (sin saber el orden).`,
      `1 macaco: lo mira el 35 % · 5 macacos: el ${n(100 * M.qMacacos(5))} %. Pasados los 10, casi no suma.`,
      `De yapa sube la plata, hasta ×${c2(M.plataPorLetra(M.qMacacos(40), null) / M.plataPorLetra(0, null))}.`,
    ],
  },
  aullador: {
    mono: { esp: 'aullador', anim: 'gritar#0', variar: true },
    titulo: 'Aullador',
    corto: 'Grita palabras enteras al azar, no letras.',
    puntos: () => [
      `Una palabra cada ${n(1 / M.TIPOS.aullador.ritmo)} segundos, entre ${fmtNum(M.DICC.length)}.`,
      'Si grita «EN», «UN», «LUGAR»… en orden, arma la frase. Son 6 palabras en vez de 24 letras.',
      'No gana plata.',
    ],
  },
  banana: {
    mono: { esp: 'chimpance', anim: 'comer', variar: true },
    titulo: 'Banana',
    corto: `Todos los monos teclean ×${coma(String(G.CONF.banana.efecto))} más rápido.`,
    puntos: () => [
      `Se acumula: 2 bananas ×${c2(G.CONF.banana.efecto ** 2)} · 3 bananas ×${c2(G.CONF.banana.efecto ** 3)}.`,
      `Cada una cuesta ${G.CONF.banana.crece} veces la anterior.`,
    ],
  },
  capataz: {
    mono: { esp: 'capataz', anim: 'parado', variar: true },
    titulo: 'Capataz',
    corto: 'Te trae monos solo, sin que los compres.',
    puntos: () => [
      G.CONF.reparto ? 'Vos elegís qué especies trae, en el Reparto.' : `Trae ${fmtNum(G.CONF.capataz.tasa)} chimpancés por segundo.`,
    ],
  },
  capatazP: {
    mono: { esp: 'capataz', anim: 'parado', variar: true },
    titulo: 'Capataz de aulladores',
    corto: 'Te trae aulladores solo, sin que los compres.',
    puntos: () => [`${fmtNum(G.CONF.capatazP.tasa * 3600)} por hora cada uno.`],
  },
  gerente: {
    mono: { esp: 'mayordomo', anim: 'parado', variar: true },
    titulo: 'Mayordomo',
    corto: 'Te trae capataces solo.',
    puntos: () => [`Uno cada ${n(1 / G.CONF.gerente.tasa)} segundos por mayordomo.`, 'Aparece cuando tenés 5 capataces.'],
  },
  virrey: {
    mono: { esp: 'virrey', anim: 'parado', variar: true },
    titulo: 'Virrey',
    corto: 'Te trae mayordomos solo.',
    puntos: () => [
      `Uno cada ${n(1 / G.CONF.virrey.tasa)} segundos por virrey.`,
      'La cadena: virrey → mayordomo → capataz → monos.',
      'Aparece cuando tenés 5 mayordomos.',
    ],
  },
  // La ley (pizarra de la sala): un «?» por término, también en «Ver la cuenta completa».
  acertar: {
    mono: { esp: 'chimpance', anim: 'pantalla#0', variar: true },
    titulo: 'Acertar las letras',
    corto: '«1 en 10^34» quiere decir: de cada 10^34 intentos, uno sale bien.',
    puntos: () => [
      `Cada letra tiene que salir justo la de la frase entre ${N} teclas.`,
      'Un intento es cada lugar de la hoja donde podría empezar la frase.',
      'Con el cartel del macaco o el orangután, la puntería mejora (es un promedio de todos tus monos).',
    ],
  },
  prueban: {
    mono: { esp: 'chimpance', anim: 'teclear', variar: true },
    titulo: 'Prueban por segundo',
    corto: 'Cuántos intentos hacen tus monos en un segundo, todos juntos.',
    puntos: () => [
      'Cada letra nueva es un intento: ahí puede terminar la frase.',
      'Cada palabra que grita un aullador también es un intento.',
      'El tiempo esperado es: intentos que hacen falta ÷ intentos por segundo.',
    ],
  },
  camino: {
    mono: { esp: 'chimpance', anim: 'aplaudir#0', variar: true },
    titulo: 'El camino del mono',
    corto: 'Lo que tus compras ya acercaron la frase, en un dibujo.',
    puntos: () => [
      'A la izquierda, la espera al empezar la partida; a la derecha, el libro: 1 día.',
      'Cada marquita es dividir la espera por 10.',
      'Cuando una compra baja la espera, el mono da pasos hacia el libro.',
    ],
  },
  teclado: {
    mono: { esp: 'chimpance', anim: 'teclear', variar: true },
    titulo: 'El teclado iluminado',
    corto: 'Cuánto más seguido que al azar se aprieta cada tecla.',
    puntos: () => [
      'Borde y letra amarillos: la tecla es de la frase. Eso no cambia nunca.',
      'Relleno azul: cuánto más seguido que al azar la teclean. Apagado, tecleo parejo.',
      'El cartel del macaco rellena las de la frase; molestar a un mono, las de cerca de donde aporrea.',
    ],
  },
  entropia: {
    mono: { esp: 'chimpance', anim: 'enojado', variar: true },
    titulo: 'Entropía',
    corto: 'Qué tan parejo teclean: más bits, más al azar.',
    puntos: () => [
      `Con las ${N} teclas igual de seguidas, es la más alta: ${c2(Math.log2(N))} bits.`,
      'Si un mono aporrea siempre la misma zona, baja.',
      'Más baja no es mejor: solo ayuda si las que más salen son las de la frase.',
    ],
  },
  intentos: {
    mono: { esp: 'chimpance', anim: 'pantalla#1', variar: true },
    titulo: 'Intentos',
    corto: 'Cuántas veces ya pudo haber salido la frase en la pantalla.',
    puntos: () => [
      'Cada letra nueva cierra un intento: las últimas 24 letras.',
      'Los intentos se pisan (comparten letras), pero cuenta cada uno.',
    ],
  },
  noEscrito: {
    mono: { esp: 'chimpance', anim: 'dormir', variar: true },
    titulo: 'No escrito',
    corto: 'La chance de que, con todos los intentos que hubo, todavía no haya salido.',
    puntos: () => [
      'Empieza en 1 (seguro que no) y baja de a poquito con cada intento.',
      'Con la frase tan difícil, sigue pegado a 1 por muchísimo tiempo.',
    ],
  },
  ritmo: {
    mono: { esp: 'mandril', anim: 'teclear', variar: true },
    titulo: 'Ritmo',
    corto: 'Cuántas letras por segundo teclea la sala entera.',
    puntos: () => [
      'Con 1x, cada mono aprieta más o menos una tecla por segundo.',
      'La banana lo sube; dormir o comer lo baja un rato.',
      '«Medido» es lo que salió en los últimos segundos: se mueve por el azar.',
    ],
  },
  modificadores: {
    mono: { esp: 'chimpance', anim: 'comer', variar: true },
    titulo: 'Modificadores',
    corto: 'Lo que hoy cambia cómo teclea algún mono: banana, molestarlo, el jefe cerca, un evento.',
    puntos: () => [
      'Unos cambian la velocidad (la banana, ×2).',
      'Otros cambian qué teclas aprieta (molestarlo: aporrea una zona).',
      'Duran un rato y se van solos.',
    ],
  },
  probFrase: {
    mono: { esp: 'chimpance', anim: 'atento', variar: true },
    titulo: 'P de la frase',
    corto: 'La chance de que un intento salga justo la frase.',
    puntos: () => [
      `Con las teclas parejas: 1 en ${N} por letra, multiplicado 24 veces.`,
      'Si una letra de la frase sale más seguido, P sube; si alguna no sale nunca, P es 0.',
    ],
  },
  borrador: {
    mono: { esp: 'chimpance', anim: 'tirar#bollo', variar: true },
    titulo: 'Borrador',
    corto: 'Empezar de nuevo, pero más fuerte.',
    puntos: () => [
      '<b>Perdés</b>: plata, monos, bananas y capataces.',
      '<b>Guardás</b>: el mejor comienzo y 1 tinta.',
      'La tinta compra mejoras para siempre (pluma, imprenta, silbato).',
      'Cada borrador pide 10 veces más plata que el anterior.',
    ],
  },
};
// El sueldo de cada mono y reclutador, en su «?», igual para todos (pedido del usuario, 2026-12-11): el último renglón.
for (const k of ['chimpance', 'mandril', 'capuchino', 'macaco', 'aullador', 'capataz', 'capatazP', 'gerente', 'virrey']) {
  const a = AYUDAS[k]; if (!a) continue;
  const porSeg = () => M.TIPOS[k]?.sueldo ?? G.CONF[k].sueldo, antes = a.puntos;
  a.puntos = p => [...antes(p), `Sueldo: <b>${fmtNum(porSeg() * G.CONF.jornal)}</b> maravedís cada ${G.CONF.jornal / 60} minutos (se paga en el jornal).`];
}

// El cuerpo del panfleto en HTML (la frase, los puntos y el recuadro «Ahora»). Sin p, sin recuadro.
export function cuerpo(id, p) {
  const a = AYUDAS[id]; if (!a) return '';
  const ahora = p && a.ahora ? `<p class="ahora"><b>Ahora</b> ${a.ahora(p)}</p>` : '';
  return `<p class="corto">${a.corto}</p><ul class="puntos">${a.puntos(p).map(x => `<li>${x}</li>`).join('')}</ul>${ahora}`;
}

// Abre el panfleto `id` (o el cartel de primera vez con ese id, de nuevo). p: la partida, para el recuadro «Ahora».
export function mostrarAyuda(id, p) {
  const a = AYUDAS[id];
  if (!a) return CARTELES[id] ? mostrarCartel(id, { forzar: true }) : false;
  return !!abrirPergamino({ titulo: a.titulo, html: cuerpo(id, p), globo: null, boton: 'Entendido', clase: 'panfleto', demora: 450, mono: a.mono });
}
// El botón: <button class="ayuda" data-ayuda="id">?</button> (juego.js escucha los clics de todos).
export const botonAyuda = (id, que = '') => `<button type="button" class="ayuda" data-ayuda="${id}" aria-label="Qué es${que ? ' ' + que : ''}">?</button>`;
