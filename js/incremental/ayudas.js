// Panfletos de ayuda: el botón «?» al lado de cada cosa técnica (λ, Índice Cervantes, sectores, cada mono) abre un
// pergamino (el mismo molde que los carteles de primera vez, js/incremental/cartel.js) que lo explica para alguien
// que no sabe de probabilidades. Se abren todas las veces que se quiera. Los números salen de CONF y del modelo: si
// cambia un precio o un exponente, el panfleto dice el nuevo (DISENO §1, regla 5).
// Cada entrada: mono (el títere que se ve abajo, ver retrato.js), titulo, epoca (la línea de bando de arriba) y partes(p) → [[rótulo, html], ...]; p es la partida
// (para el renglón «Ahora», que muestra lo que pasa en esta granja). Sin p, el renglón «Ahora» no sale.
import * as M from './modelo.js';
import * as G from './granja.js';
import { abrirPergamino, CARTELES, mostrarCartel } from './cartel.js';
import { coma, fmtNum } from './formato.js';
import { N } from '../engine.js';

const c2 = x => coma(x.toFixed(2));
const n = (x, d = 0) => coma(x.toFixed(d));
const SIM = new Set(M.LINEA).size;
const porSector = (p, sec) => Object.entries(p.sec[sec].monos).filter(([, k]) => k >= 1)
  .map(([t, k]) => `${fmtNum(Math.floor(k))} ${M.TIPOS[t].nombre.toLowerCase()}${k >= 2 ? (t === 'mandril' || t === 'aullador' ? 'es' : 's') : ''}`).join(', ') || 'nadie todavía';

export const AYUDAS = {
  mejor: {
    mono: { esp: 'chimpance', anim: 'pantalla#0', luego: 'aplaudir#0' },
    titulo: 'Mejor comienzo',
    epoca: 'Se hace saber que el escribano no inventa: anota solamente lo que los monos teclearon de verdad.',
    partes: () => [
      ['Qué es.', 'El pedazo más largo del principio de la frase que algún mono ya tecleó, entero, letra por letra y en orden, en alguna hoja de la granja.'],
      ['Cómo crece.', 'Los monos teclean al azar todo el tiempo. Si en algún lugar sale «EN UN», el mejor comienzo pasa a «EN UN». No se guardan letras sueltas: el pedazo tiene que salir de un tirón.'],
      ['Lo que nunca pasa.', 'Ninguna letra se fija. Las mejoras cambian cuántas teclas aprietan los monos o hacia qué teclas tiran, nunca el resultado.'],
    ],
  },
  lambda: {
    mono: { esp: 'chimpance', anim: 'atento', luego: 'gritar#0' },
    titulo: 'Tasa λ (lambda)',
    epoca: 'Se hace saber que λ es una letra griega y no muerde.',
    partes: () => [
      ['Qué es.', 'Cuántas veces por segundo, en promedio, aparece ese pedazo de la frase en toda la granja.'],
      ['Cómo se lee.', 'λ = 2: sale unas dos veces por segundo. λ = 0,00001: sale una vez cada 100 000 segundos (más o menos un día). Los números como <b>3,5e-37</b> quieren decir «3,5 dividido por un 1 con 37 ceros»: muchísimo menos que uno.'],
      ['Qué la sube.', 'Más monos, monos más rápidos (bananas, pluma, mandriles) y el cartel del macaco, que hace que los monos tiren hacia las teclas de la frase. Cada letra de más divide λ por mucho: por eso cada letra nueva cuesta más que la anterior.'],
    ],
  },
  espera: {
    mono: { esp: 'chimpance', anim: 'dormir', luego: 'estirarse' },
    titulo: 'Se espera en',
    epoca: 'Se hace saber que esperar no es lo mismo que merecer.',
    partes: () => [
      ['Qué es.', 'El tiempo promedio hasta verlo: 1 dividido λ.'],
      ['Cómo se lee.', 'Es un promedio, no una cita: puede salir mucho antes (suerte) o mucho después. <b>10^29 años</b> quiere decir un 1 con 29 ceros de años: hoy es imposible, y sirve para ver cuánto falta.'],
      ['El truco.', 'Como en la lotería, haber esperado no acerca el premio: cada segundo es un sorteo nuevo. Lo único que lo acerca es subir λ.'],
    ],
  },
  cervantes: {
    mono: { esp: 'chimpance', anim: 'aplaudir#0', luego: 'gritar#0' },
    titulo: 'Índice Cervantes',
    epoca: 'Se hace saber que don Miguel tardó unos diez años en escribir la Primera Parte, y sin monos.',
    partes: () => [
      ['Qué es.', 'Un solo número para saber qué tan lejos está la línea entera. Cuenta cuántos ceros tiene el tiempo que se espera para escribirla, en años, con el signo dado vuelta.'],
      ['Cómo se lee.', 'Índice <b>−29</b>: se esperan unos 10^29 años (un 1 con 29 ceros). Índice <b>0</b>: un año. Índice <b>1</b>: 36 días. Índice <b>2</b>: tres días y medio. Cada punto que sube, la espera se divide por 10.'],
      ['Para qué.', 'Sube con cada compra que acerca la frase y no le importa la plata: es la mejor forma de ver si una compra sirvió para escribir.'],
    ],
  },
  letras: {
    mono: { esp: 'chimpance', anim: 'teclear', luego: 'gritar#0' },
    titulo: 'Letras por segundo',
    epoca: 'Se hace saber que un mono que no teclea no escribe.',
    partes: p => [
      ['Qué es.', 'Cuántas teclas aprietan por segundo, entre todos, los monos que teclean letras (chimpancés y mandriles, en el sector de letras).'],
      ['Para qué.', 'Cada tecla es una oportunidad nueva de que ahí empiece la frase. λ = letras por segundo × probabilidad de que la frase salga en un lugar dado. Más letras por segundo es más λ, sin tocar la probabilidad.'],
      ...(p ? [['Ahora.', `Teclean en esta granja: ${porSector(p, 'plata')}.`]] : []),
    ],
  },
  palabrasSeg: {
    mono: { esp: 'aullador', anim: 'gritar#0', luego: 'gritar#1' },
    titulo: 'Palabras gritadas por segundo',
    epoca: 'Se hace saber que en el sector de palabras se grita, y se grita mucho.',
    partes: () => [
      ['Qué es.', 'Cuántas palabras enteras gritan por segundo los aulladores, entre todos.'],
      ['Para qué.', 'Cada palabra gritada es una oportunidad de que ahí empiece la frase, pero de a palabras. Su λ se suma a la del sector de letras: la frase puede salir en cualquiera de las dos hojas.'],
    ],
  },
  secPlata: {
    mono: { esp: 'mandril', anim: 'teclear', luego: 'gritar#0' },
    titulo: 'Sector de letras',
    epoca: 'Se hace saber que cada sector escribe en su propia hoja y no copia de la del vecino.',
    partes: p => [
      ['Qué es.', 'La hoja donde se teclea letra por letra. Ahí trabajan el <b>chimpancé</b> y el <b>mandril</b> (teclean), el <b>capuchino</b> (cobra) y el <b>macaco</b> (muestra el cartel).'],
      ['«Su sector».', 'Cuando un mono de acá dice «su sector», es esta hoja: el mandril apura a todos los que teclean en ella, el capuchino multiplica lo que cobra ella y el macaco les muestra el cartel a los de ella.'],
      ...(p ? [['Ahora.', `${porSector(p, 'plata')}. Se ve en «Monos», debajo de la tienda.`]] : []),
    ],
  },
  secPalabras: {
    mono: { esp: 'aullador', anim: 'gritar#0', luego: 'gritar#1' },
    titulo: 'Sector de palabras',
    epoca: 'Se hace saber que los aulladores no saben deletrear, pero saben gritar.',
    partes: p => [
      ['Qué es.', 'La hoja de los <b>aulladores</b>. No teclean letras: gritan palabras enteras y el escribano las anota con un espacio después.'],
      ['Con cartel.', 'El <b>macaco de palabras</b> les muestra el cartel: el que lo mira grita solo palabras que se pueden armar con las letras de la frase.'],
      ...(p ? [['Ahora.', `${porSector(p, 'palabras')}.`]] : []),
    ],
  },
  chimpance: {
    mono: { esp: 'chimpance', anim: 'teclear', luego: 'gritar#0' },
    titulo: 'Chimpancé',
    epoca: 'Se hace saber que este es el mono del teorema: con tiempo infinito, lo escribe todo.',
    partes: () => [
      ['Qué hace.', `Teclea en el sector de letras, una tecla por segundo (con una banana), parejo entre las ${N} teclas: cada una tiene la misma chance.`],
      ['Plata.', 'Cobra maravedís cada vez que, por azar, le sale una palabra del diccionario: más larga, más paga.'],
      ['Para qué.', `Es barato y llega de a millones con los capataces. Solo no alcanza: la frase tiene ${M.LINEA.length} teclas (espacios incluidos) y cada una le sale 1 vez de cada ${N}.`],
    ],
  },
  mandril: {
    mono: { esp: 'mandril', anim: 'teclear', luego: 'gritar#0' },
    titulo: 'Mandril',
    epoca: 'Se hace saber que el mandril no es más listo: es más rápido y más mandón.',
    partes: () => {
      const a = G.CONF.jefeFila;
      return [
        ['Qué hace.', `Teclea como el chimpancé, en el sector de letras, pero ${M.TIPOS.mandril.ritmo} veces más rápido.`],
        ['Jefe de fila.', a ? `Además apura a <b>todos</b> los que teclean en su sector (chimpancés incluidos): ritmo ×(1 + mandriles)^${n(a, 2)}. Con 10 mandriles, ×${c2(Math.pow(11, a))}; con 1000, ×${c2(Math.pow(1001, a))}.` : 'Sin efecto extra en esta versión.'],
        ['Lo que no hace.', 'No cambia la probabilidad de ninguna letra: todos teclean más seguido, nada más. La ley lo muestra en «Letras por segundo».'],
      ];
    },
  },
  capuchino: {
    mono: { esp: 'capuchino', anim: 'parado', luego: 'aplaudir#0' },
    titulo: 'Capuchino',
    epoca: 'Se hace saber que el capuchino no escribe una palabra, pero las cobra todas.',
    partes: () => {
      const c = G.CONF.capuExp;
      return [
        ['Qué hace.', 'No teclea. Es el economista: multiplica los maravedís que gana su sector (el de letras).'],
        ['Cuánto.', c != null ? `Maravedís ×(1 + capuchinos)^${n(c, 2)}. Con 10, ×${c2(Math.pow(11, c))}; con 1000, ×${c2(Math.pow(1001, c))}.` : 'Cada uno suma +50 % a los maravedís.'],
        ['Lo que no hace.', 'No acerca la frase ni un poquito: da plata para comprar lo que sí la acerca.'],
      ];
    },
  },
  macaco: {
    mono: { esp: 'macaco', anim: 'parado', luego: 'gritar#0' },
    titulo: 'Macaco',
    epoca: 'Se hace saber que el macaco sabe leer un solo cartel, y lo cuelga.',
    partes: () => [
      ['Qué hace.', `No teclea. Cuelga un cartel con la frase. En cada tecla, cada mono de su sector mira el cartel con probabilidad <b>q</b>: si lo mira, elige al azar entre las ${SIM} teclas de la frase (sin saber el orden); si no, teclea parejo.`],
      ['Cuánto.', `Cada macaco convence al 35 % de los que faltan: 1 macaco, q = 35 %; 3, q = ${n(100 * M.qMacacos(3))} %; 5, q = ${n(100 * M.qMacacos(5))} %. Con más de 10 ya casi no suma.`],
      ['De yapa.', `Como con las letras de la frase se arman muchas palabras, también sube la plata del sector (hasta ×${c2(M.plataPorLetra(M.qMacacos(40), null) / M.plataPorLetra(0, null))}). Es matemática real, no un premio.`],
    ],
  },
  aullador: {
    mono: { esp: 'aullador', anim: 'gritar#0', luego: 'gritar#1' },
    titulo: 'Aullador',
    epoca: 'Se hace saber que el aullador no sabe qué grita, pero lo grita entero.',
    partes: () => [
      ['Qué hace.', `Vive en el sector de palabras. No teclea letras: grita una palabra entera al azar entre las ${fmtNum(M.DICC.length)} del diccionario (una cada ${n(1 / M.TIPOS.aullador.ritmo)} segundos) y el escribano la anota con un espacio.`],
      ['Cómo escribe la frase.', 'Si grita «EN», después «UN», después «LUGAR»… la frase se arma de a palabras. Cada palabra sale poco (1 en miles), pero son 6 palabras en vez de 24 teclas: por cada tiro, en los comienzos largos le gana lejos al mono de letras.'],
      ['Con cartel.', `Con el macaco de palabras, el que mira el cartel elige solo entre las ${M.FILTRADO.length} palabras que se arman con las letras de la frase. No cobra maravedís.`],
    ],
  },
  banana: {
    mono: { esp: 'chimpance', anim: 'comer', luego: 'gritar#0' },
    titulo: 'Banana',
    epoca: 'Se hace saber que mono comido teclea más ligero.',
    partes: () => [
      ['Qué hace.', `Todos los monos de la granja, en todos los sectores, teclean ×${coma(String(G.CONF.banana.efecto))} más seguido. Se acumula: 2 bananas, ×${c2(G.CONF.banana.efecto ** 2)}; 3, ×${c2(G.CONF.banana.efecto ** 3)}.`],
      ['Lo que no hace.', 'No cambia hacia qué teclas tiran: más intentos por segundo, la misma suerte en cada uno. Sube λ y también la plata.'],
      ['Precio.', `Cada banana cuesta ${G.CONF.banana.crece} veces la anterior: las primeras rinden mucho, después conviene otra cosa.`],
    ],
  },
  capataz: {
    mono: { esp: 'jefe', anim: 'reta', luego: 'jparado' },
    titulo: 'Capataz',
    epoca: 'Se hace saber que el capataz no teclea: silba, y los monos vienen.',
    partes: () => [
      ['Qué hace.', G.CONF.reparto
        ? `Trae monos solo, sin que los compres. Cada capataz trae <b>contratos</b> por ${fmtNum(G.CONF.valor)} maravedís de precio base por segundo, y vos decidís en el Reparto a qué especie van.`
        : `Contrata ${fmtNum(G.CONF.capataz.tasa)} chimpancés por segundo.`],
      ['Cuánto rinde.', 'Un contrato por un mono caro (un aullador) trae pocos; por uno barato (un chimpancé), muchos. Por eso conviene mezclar en el Reparto.'],
      ['Sueldo.', `Cobra ${G.CONF.capataz.sueldo} maravedís por segundo: con pocos monos puede no convenir todavía.`],
    ],
  },
  capatazP: {
    mono: { esp: 'jefe', anim: 'reta', luego: 'jparado' },
    titulo: 'Capataz de aulladores',
    epoca: 'Se hace saber que hay capataces que solo saben gritar.',
    partes: () => [
      ['Qué hace.', `Contrata aulladores solo, para el sector de palabras (${fmtNum(G.CONF.capatazP.tasa * 3600)} por hora cada uno).`],
    ],
  },
  gerente: {
    mono: { esp: 'jefe', anim: 'jparado', luego: 'reta' },
    titulo: 'Mayordomo',
    epoca: 'Se hace saber que el mayordomo manda en la hacienda y no se ensucia las manos.',
    partes: () => [
      ['Qué hace.', `Contrata capataces solo: ${fmtNum(G.CONF.gerente.tasa)} por segundo cada mayordomo (uno cada ${n(1 / G.CONF.gerente.tasa)} segundos).`],
      ['Para qué.', 'Es la cadena: el mayordomo trae capataces, los capataces traen monos. Rinde de a poco al principio y mucho después.'],
      ['Cuándo.', 'Aparece cuando tenés 5 capataces.'],
    ],
  },
  virrey: {
    mono: { esp: 'jefe', anim: 'jparado', luego: 'jruge' },
    titulo: 'Virrey',
    epoca: 'Se hace saber que el rey no puede estar en todas partes, y para eso tiene virreyes.',
    partes: () => [
      ['Qué hace.', `Contrata mayordomos solo: ${fmtNum(G.CONF.virrey.tasa)} por segundo cada virrey (uno cada ${n(1 / G.CONF.virrey.tasa)} segundos).`],
      ['Para qué.', 'Un piso más de la cadena: virrey → mayordomos → capataces → monos. Caro, lento al empezar y enorme al final.'],
      ['Cuándo.', 'Aparece cuando tenés 5 mayordomos.'],
    ],
  },
  borrador: {
    mono: { esp: 'chimpance', anim: 'tirar#bollo', luego: 'gritar#0' },
    titulo: 'Borrador',
    epoca: 'Se hace saber que el que tacha también escribe.',
    partes: () => [
      ['Qué es.', 'Tirar el borrador es empezar la granja de nuevo, pero con experiencia. Se pierden maravedís, monos, bananas y reclutadores.'],
      ['Qué queda.', `El mejor comienzo y 1 tinta, que compra para siempre: pluma (ritmo ×${coma(String(G.CONF.pluma.efecto))}), imprenta (maravedís ×${G.CONF.imprenta.efecto}) o silbato (reclutadores ×${coma(String(G.CONF.silbato.efecto))}). Además, al releer, cada letra del mejor comienzo da ritmo ×${coma(String(G.CONF.releer))}.`],
      ['Cuándo.', 'Cuando la granja ya va lenta. Cada borrador pide 10 veces más maravedís que el anterior.'],
    ],
  },
};

// Abre el panfleto `id` (o el cartel de primera vez con ese id, de nuevo). p: la partida, para el renglón «Ahora».
export function mostrarAyuda(id, p) {
  const a = AYUDAS[id];
  if (!a) return CARTELES[id] ? mostrarCartel(id, { forzar: true }) : false;
  return !!abrirPergamino({ titulo: a.titulo, epoca: a.epoca, partes: a.partes(p), globo: '¿uh?', boton: 'Entendido', clase: 'panfleto', demora: 500, mono: a.mono });
}
// El botón: <button class="ayuda" data-ayuda="id">?</button> (juego.js escucha los clics de todos).
export const botonAyuda = (id, que = '') => `<button type="button" class="ayuda" data-ayuda="${id}" aria-label="Qué es${que ? ' ' + que : ''}">?</button>`;
