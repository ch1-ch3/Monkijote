// F4: eventos al azar de la sala. Lógica sin DOM (se prueba con Node: tests/eventos.mjs).
// Todo efecto sobre ritmo o pesos va al motor como modificador con vencimiento (D2): La ley lo ve sola.
// La escena solo lee lo que queda acá (globos, caminantes, objetos, oscuridad) para dibujarlo.
import { VARIANTS } from './sprites.js';
import { kDeY, camino, tiempos, enLugar, enPiso, enParada, piso, zDeY, distLugares, OBJETOS, CARRILES, MESA, proy, CASILLEROS, ZX, zFila, mundo, U } from './sala.js';
import { KEYS } from './engine.js';
import { BANANA } from './interacciones.js';

// ---- Programador: frecuencias (S8: se ajustan acá) ----
export const PROGRAMADOR = {
  intervalo: [30000, 90000],          // un evento común cada 30–90 s (promedio 60 s)
  pesos: { dormido: 3, grito: 3, bostezo: 3, resbalon: 2, paignton: 1.5, apagon: 1.5, robo: 1, avion: 1.5, papel: 1.5, rubik: 1.5, impresora: 1.5, casillero: 2, antojo: 2.5, resbalonJefe: 1 }, // F7: bostezo con el peso del grito; F10: robo de banana, aviones, papel y Rubik
  gritadera: [8 * 60000, 12 * 60000], // la gritadera en cadena tiene su propio reloj: 1 cada 8–12 min
  tos: [40000, 100000],               // F7b: tos suelta de ambiente, con reloj propio (no le quita lugar a los otros)
  quijote: [20 * 60000, 40 * 60000],  // F11 (S16): el Quijote, con reloj propio: 1 cada 20–40 min (si no se puede, reintenta)
  desmayo: [10 * 60000, 15 * 60000],  // un mono se desmaya y lo rescatan: muy raro, con reloj propio (1 cada 10–15 min)
  barrendero: 3000,                   // cada cuánto se mira si hay mucha basura en el piso (CFG.barrendero.umbral)
  reintento: 5000,                    // si no se puede ahora (otro evento global en curso), reintenta
};

// ---- Parámetros de cada evento ----
export const CFG = {
  // F7 (D30): ya no se despierta solo; lo despierta el jefe (va a los 10 s: JEFE_VISITA en herramientas.js), molestarlo
  // o que el jefe pase cerca. sustoMs: el mono se sobresalta un instante al "¡EY!".
  dormido: { rateMul: 1, sustoMs: 600 },                             // mismo ritmo; los pesos van todos a la Z
  apagon: { ms: [3000, 5000], parpadeoMs: 800, gritones: [2, 5] },   // ritmo 0 para los 100
  paignton: { sMs: [4000, 6000], rateMul: 2, golpeMs: 900, rotoMs: 20000, avisoMs: 1500, topeMs: 45000 }, // F10 (D50): con jefe, él trae el repuesto (tope: si no vino, lo cambian igual)
  grito: { ms: 1500, shhMs: 1000 },
  tos: { ms: [1000, 1700] },                                         // F7b: tose y no teclea
  // F7 (D31): bostezo contagioso. Cada vecino (a ≤ radio cuadros) se contagia con p[0] si el que bosteza es el primero,
  // p[1] si es un contagiado; arranca retardoMs después. Nunca más de max contagiados (0–4, más peso en los bajos).
  bostezo: { ms: [3000, 5000], retardoMs: [500, 1500], radio: 1.6, p: [0.13, 0.05], max: 4, globoMs: 1500 },
  // F6 (D24): gritadera "montaña rusa". Se elige un nivel por peso; la curva de gritones es
  // inicio (uno solo) → subida (contagio que crece) → pico (todos, sin tope) → bajada → descanso (suspiros, bostezos).
  gritadera: {
    tickMs: 200, radio: 2.4, inicioMs: [1000, 1600], descansoMs: [5000, 10000], descansoMul: 0.3, vecinoPeso: 6,
    niveles: {
      grupito: { peso: 6, rango: [5, 15], subidaMs: [3000, 5000], picoMs: [1500, 2500], bajadaMs: [3000, 5000] },
      media: { peso: 3, rango: [40, 60], subidaMs: [6000, 9000], picoMs: [2500, 4000], bajadaMs: [5000, 7000] },
      sala: { peso: 1, rango: [90, 100], subidaMs: [9000, 12000], picoMs: [3500, 5000], bajadaMs: [6000, 9000] },
    },
  },
  resbalon: { vel: 30, caidaMs: 1800 },                               // vel: px/s a escala 1
  // F12: el jefe pisa una cáscara que tiene dueño, se cae (caidaMs en el piso), se levanta (levantaMs), ruge (rugeMs),
  // va al lugar del que la tiró y lo echa (como en el Quijote: pausaMs al lado y se lo lleva). rien: vecinos que se ríen.
  // topeMs: si el jefe no llegó a salir en ese tiempo (ocupado), se cancela y nadie se va.
  resbalonJefe: { caidaMs: 2600, levantaMs: 900, rugeMs: 1700, pausaMs: 1500, rien: [2, 3], topeMs: 60000 },
  // F11 (D37): un mono escribe sin errores el comienzo del Quijote (S15: mayúsculas, sin tildes, las 33 teclas) a ~3
  // teclas/s (S14). El jefe llega cuando va entre el 40 y el 60 % (corte), lo echa y entra un mono con otro pelaje.
  quijote: {
    texto: 'EN UN LUGAR DE LA MANCHA, DE CUYO NOMBRE NO QUIERO ACORDARME, NO HA MUCHO TIEMPO QUE VIVIA UN HIDALGO DE LOS DE LANZA EN ASTILLERO, ADARGA ANTIGUA, ROCIN FLACO Y GALGO CORREDOR.',
    rate: 3, jitter: 0.15, corte: [0.4, 0.6], vecinos: [2, 4], mirarMs: [700, 2500],
    pausaMs: 1800,          // el jefe se queda al lado (globo) antes de llevárselo
    vel: 60,                // px/s a escala 1 al salir (el paso del jefe: JEFE_VISITA.vel)
    velNuevo: 40,           // el mono nuevo entra caminando
    esperaNuevoMs: [2500, 4500],
    // Quién lo corta: el jefe (que llega justo en la letra del corte) o un compañero de los que miran, que lo frena
    // («¡UH UH AH AH!», sonidos de mono: los monos no hablan) y va corriendo a la puerta a avisarle al jefe. Nunca se va solo: siempre se lo lleva el jefe.
    pCompanero: 0.5, velAviso: 55, avisoMs: 700, // velAviso: px/s a escala 1 (corre); avisoMs: en la puerta, avisando
  },
  // F5: el bollo sale tras sinRarasFactor × (espera media entre "raras") sin ninguna. La espera media sale del ritmo
  // real (letrasPorRara ÷ letras/s sin modificadores), así se adapta a la velocidad: ~13 min con 1×, ~4,4 min con 3×.
  // letrasPorRara: medido en tests/tasa_palabras.mjs (12 h × 4 velocidades: 1 palabra de ≥5 cada ~53.000 letras).
  // F10 (D48, idea del usuario): un mono saca una banana para comer; el jefe la ve, va hasta el escritorio, se la roba y se
  // la come ahí delante (comerMs). El mono se queda enojado y teclea más lento (lentoMul) un rato (enojoMs). Si el jefe
  // no llega en topeMs (ocupado con otra cosa), el mono se la come solo, sin enojo.
  robo: { lentoMul: 0.5, enojoMs: [10000, 15000], comerMs: 4600, topeMs: 40000 },
  // Guerra de aviones de papel: uno le tira un avión a un vecino; el que recibe contesta (pResponde) y a veces se suma
  // otro vecino (pSuma). Con jefe: a los jefeTras tiros alguien lo llama sin querer (el ruido) y viene a cortarla; los
  // tiros siguen hasta que llega (tope: maxTiros; después esperan con el avión en la mano). Sin jefe, se apaga sola.
  avion: { maxTiros: [10, 16], pResponde: 0.85, pSuma: 0.45, pensarMs: [500, 1300], tirarMs: 800, soltarMs: 430, velVuelo: 0.16,
    caerMs: 380, golpeMs: 450, jefeTras: [5, 8], retoMs: 2600, topeMs: 45000, finSinJefeMs: 1500,
    // Niveles (pedido del usuario): la guerra puede crecer hasta ocupar toda la sala. radio: hasta dónde tiran y de dónde
    // se suma gente (en lugares; Infinity = cualquiera de la sala); suman: cuántos se pueden sumar por golpe.
    niveles: {
      grupito: { peso: 6, maxTiros: [10, 16], jefeTras: [5, 8], radio: 0, pSuma: 0.45, suman: 1, topeMs: 45000 },
      media: { peso: 3, maxTiros: [18, 26], jefeTras: [12, 17], radio: 6, pSuma: 0.6, suman: 2, topeMs: 70000 },
      sala: { peso: 1, maxTiros: [36, 48], jefeTras: [26, 34], radio: Infinity, pSuma: 0.75, suman: 3, topeMs: 100000 },
    },
    // El avión súper (el de la foto): de vez en cuando, uno a la vez. Cruza la sala alta, da dos loops, planea un rato
    // suspendido y baja sobre alguien lejos. pSuper: por tiro; maxSuper: por guerra. Los que lo ven: «¡OOOH!».
    pSuper: 0.02, maxSuper: 2, superMs: [6500, 8000],
    // Después de la guerra, los que jugaron vuelven contentos y teclean más rápido un rato (los retaran o no).
    divertidoMul: 1.5, divertidoMs: [20000, 30000] },
  // Papel: dobla una hoja por la mitad una y otra vez (2^n capas). Siete dobleces salen; el octavo no (forcejea y la tira).
  // Impresora: imprime las últimas letras de la sala. A veces se traba (pAtasco): un mono va, la mira, le pega y escupe
  // varias hojas al piso. Si no, un mono va a buscar la hoja y con ella hace un avión, la dobla o la hace un bollo.
  impresora: { imprimirMs: 2600, pAtasco: 0.35, vel: 34, salirMs: 500, mirarMs: 1300, pegarMs: 700, escupe: [5, 8], letras: 26 },
  // Casilleros: un mono va al suyo y saca algo. bananas: se le viene encima una avalancha; pollo: un pollo de goma que
  // chilla y hace reír a los vecinos; pedorro: mientras no está, el vecino le pone un almohadón pedorro en la silla.
  casillero: { vel: 34, abrirMs: 600, cosas: { bananas: 1, pollo: 1.3, pedorro: 1.1 }, avalancha: [8, 12], caidoMs: 1700,
    polloMs: [5000, 7500], chillidoMs: 600, rien: [2, 3], pTiraPollo: 0.45, reirMs: 2200 },
  // Desmayo: cae de cara al teclado y la tecla apretada se repite (burstMs a ×burstMul, solo esa letra); después no teclea.
  // Los vecinos se paran o gritan, el jefe (si está) toca el silbato, suena la sirena y entran dos monos médicos corriendo
  // con una camilla (vel: px/s a escala 1), lo cargan (cargaMs) y se lo llevan. A veces (pTorpe) se les cae la camilla
  // (cáscara o choque con una mesa: caeMs) pero siempre se lo llevan. La silla queda vacía ausenteMs; vuelve caminando con
  // una venda (velVuelta) que se saca a los vendaMs. Molestar al mismo mono molestias veces seguidas (cada una a menos de
  // ventanaMs de la anterior) también lo desmaya.
  desmayo: { burstMs: [2200, 3000], burstMul: 4, reaccionMs: 600, reaccionan: [2, 4], reaccionDur: [2400, 3600], sirenaMs: 1300, sirenaCadaMs: 1400,
    vel: 80, cargaMs: 2000, pTorpe: 0.22, caeMs: 2600, ausenteMs: [20000, 35000], velVuelta: 34, vendaMs: [60000, 90000], molestias: 6, ventanaMs: 5000 },
  // Barrendero (pedido del usuario, 2026-12-05): con umbral cosas en el piso (cáscaras, bananas, aviones, cubos, bollos)
  // entra por la puerta un mono con escoba, va de una a otra (barreMs en cada una) empujando el montón y lo saca por la
  // puerta. vel: px/s a escala 1. llamadoMs: lo que tarda en venir desde que se juntó la basura.
  barrendero: { umbral: 10, vel: 52, barreMs: 650, llamadoMs: [3000, 6000] },
  // F18b (DISENO §10.1): los reclutadores de la granja pasean por la sala (cuándo: js/granja_sala.js, solo si la partida
  // tiene alguno). vel: px/s a escala 1. Una escalera de mando: cuanto más alto el rango, más comitiva y más reacción
  // de la sala (gags visuales: el ritmo solo cambia donde la pose no deja teclear, como en todos los eventos).
  // Capataz (solo): va hasta un mono y lo vigila (anotaMs); los de alrededor (apuro: unidades del mundo) se hacen los
  // apurados (apuroMs; x1: es de mentira). Mayordomo, con 2 capataces detrás: por un pasillo hasta una fila; esa fila
  // se endereza (erguido: hasta esa distancia del pasillo; no teclean) mientras asiente. Virrey, con 2 mayordomos y 2
  // guardias detrás, de a dos: lento por el pasillo del medio hasta la fila del medio; toda la sala se para y lo aplaude
  // cuando llega a su fila y sigue de pie hasta que termina de saludar (aplaudeMs: lo mínimo; no teclean) y el jefe, si
  // está libre, lo espera al costado, una fila más atrás, y le hace una reverencia.
  // comitiva: quiénes lo siguen: [rango, fila (a fila·gap unidades del mundo detrás), corrimiento a lo ancho (X)].
  reclutas: {
    capataz: { vel: 40, anotaMs: 3600, apuro: { x: 80, z: 40 }, apuroMs: 2800 },
    mayordomo: { vel: 30, reverenciaMs: 3000, filas: [3, 10], erguido: 130, comitiva: [['capataz', 1, 0], ['capataz', 2, 0]] },
    virrey: { vel: 18, saludoMs: 3200, fila: 6, antes: 700, aplaudeMs: [2400, 3600], sentarseMs: 1200, pGlobo: 0.15,
      comitiva: [['mayordomo', 1, -10], ['mayordomo', 1, 10], ['guardia', 2, -10], ['guardia', 2, 10]], reverenciaMs: 1600, jefeAntes: 300, jefeX: 22 },
    gap: 24, velPropia: { capataz: 40, mayordomo: 30, virrey: 18, guardia: 26 },
  },
  papel: { tomarMs: 900, dobleMs: 650, dobleMasMs: 220, forcejeoMs: 2600, tirarMs: 800, grosorMm: 0.1 },
  // Cubo de Rubik: lo gira al azar un rato; casi nunca lo arma (pArma: no es azar, ese mono sabe) y si no, lo revolea.
  rubik: { ms: [6000, 10000], giroMs: 480, pArma: 0.05, festejoMs: 2800, enojoMs: 1300, tirarMs: 800, aplauden: [2, 4],
    posiciones: 43252003274489856000n, girosPorS: 2 },
  critico: { minLen: 5, mirarMs: 800, ms: 4200, sinPalabraMs: null, letrasPorRara: 53000, sinRarasFactor: 1.5, bolloMinLen: 5, volarMs: 1100,
    // F10 (D47): ya no aplaude uno solo: reacciona un grupo según el largo de la palabra (vecinos además del crítico).
    // La reacción arranca en el crítico y se contagia hacia afuera (el más cercano primero), con ondaMs entre uno y otro.
    // roles: proporción que mira sentado / se para a mirar / aplaude (con 7+ letras, ovación: muchos de pie).
    grupo: { 5: [3, 5], 6: [6, 10], 7: [15, 20] }, ondaMs: [120, 260], msUno: [3600, 5200],
    roles: { 5: [0.5, 0.25, 0.25], 6: [0.5, 0.25, 0.25], 7: [0.3, 0.4, 0.3] } },
};

export const NOMBRES = {
  dormido: 'Mono dormido', apagon: 'Corte de luz', paignton: 'Paignton', grito: 'Grito + shhh', bostezo: 'Bostezo contagioso', tos: 'Tos',
  gritadera: 'Gritadera en cadena', resbalon: 'Resbalón', critico: 'Mono crítico: aplauso', bollo: 'Mono crítico: bollo',
  quijote: 'Quijote', robo: 'El jefe roba una banana', avion: 'Guerra de aviones', papel: 'Papel: 7 dobleces', rubik: 'Cubo de Rubik', impresora: 'Impresora', casillero: 'Casillero',
  desmayo: 'Desmayo y rescate', antojo: 'Antojo de banana', barrendero: 'Mono barrendero', resbalonJefe: 'El jefe se resbala',
  capataz: 'Pasa el capataz', mayordomo: 'Pasa el mayordomo', virrey: 'Pasa el virrey',
};
export const LISTA = Object.keys(NOMBRES);
const GLOBALES = new Set(['apagon', 'gritadera']);
// Tipos de modificador que crea este módulo (para La ley).
export const TIPOS = {
  dormido: 'dormido (solo Z)', apagon: 'apagón x0', paignton: 'Paignton (solo S) x2', roto: 'teclado roto x0',
  grito: 'gritando x0', susto: 'sobresaltado x0', bostezo: 'bostezando x0', tos: 'tosiendo x0', descanso: 'descansando x0,3', shh:'haciendo shhh x0', caminar: 'fuera del escritorio x0', critico: 'aplaudiendo x0', pantalla: 'mirando la pantalla x0', pantallaPie: 'de pie mirando la pantalla x0', bollo: 'tirando un bollo x0',
  quijote: 'escribe el Quijote (no es azar: no cuenta) x0', mirar: 'mirando al del Quijote x0',
  merienda: 'por comerse una banana x0', robado: 'enojado: le robaron la banana x0,5',
  desmayo: 'desmayado sobre una tecla (solo esa)', desmayado: 'desmayado x0',
  avion: 'guerra de aviones x0', divertido: 'contento después de la guerra x1,5', papel: 'doblando un papel x0', rubik: 'con el cubo de Rubik x0',
  virrey: 'de pie aplaudiendo al virrey x0', apuro: 'haciéndose el apurado ante el capataz x1', erguido: 'derechito ante el mayordomo x0',
};
const CON_POSE = new Set(['avion', 'papel', 'rubik', 'impresora', 'casillero', 'desmayo']); // eventos que le dicen a la escena qué pose tiene cada mono (poseDe)
const MAX_TIRADOS = 30;
// F12: la cáscara (o el punto del piso, con k = 0) cae donde se ve bien: no en las puntas de la fila de adelante, que quedan al borde del cuadro
const seVe = (p, k = p.k) => { const x = p.x + 3.5 * k, y = p.y + 1.5 * k; return x >= 60 && x <= 580 && y > 125; };
const FUERA = new Set(['caminar', 'desmayo', 'desmayado', 'comer', 'merienda', 'quijote']); // F12: con estos no está (o no queda) en su lugar
// Los monos no hablan (usuario, 2026-12-03): todos los globos son sonidos de mono, también los del jefe.
export const GLOBO_JEFE_QUIJOTE = '¡UH UH! ¡AH AH!', GLOBO_EY = '¡AH AH!';
export const TINTA_QUIJOTE = '#d59bff'; // F11: color de las letras forzadas en la pantalla

const ZX_BASURA = ZX; // el pasillo cruzado de adelante (para cambiar de carril)
const CELL = 16, ENTRADA = { x: 320, y: 372 }; // ENTRADA: la puerta (abajo, fuera de cuadro), la del jefe
// F10 (D49): la sala en perspectiva (js/sala.js): tamaño continuo según la profundidad y caminos por los pasillos
export const kAt = kDeY;
// Camino caminable de un punto del mundo a otro ({ pts, cum, t0 }), parejo en el mundo a vel px/s cuando k = 1.
const caminar = (a, b, t0, vel) => ({ ...tiempos(camino(a, b), vel), t0 });
const center = s => ({ x: s.x + CELL * s.k / 2, y: s.y + 10 * s.k });
const pad2 = n => String(n).padStart(2, '0');
const hhmm = ts => { const d = new Date(ts); return pad2(d.getHours()) + ':' + pad2(d.getMinutes()); };
const mono = id => `Mono #${id + 1}`;

// Texto para la fuente pixel (mayúsculas, sin tildes; la Ñ se conserva).
export function pixelText(s) {
  return s.toUpperCase().replace(/Ñ/g, '\u0001').normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/\u0001/g, 'Ñ').replace(/[«»"]/g, '').replace(/…/g, '...');
}

// Vecinos para el contagio: centros a ≤ radio cuadros (medido en la escala de cada fila).
// ---- Vuelo del avión súper (lo usan eventos y la escena) ----
// Curva alta (Catmull-Rom en pantalla) que pasa por un punto bien al otro lado de la sala (W1) y después por el lado
// contrario (W2): sube, loop en W1, cruza, loop en W2, planea suspendido (lento, meciéndose) y baja en picada sobre el
// blanco. Fases: [tipo, u0, u1, fracción del tiempo]; u recorre A → W1 (1/3) → W2 (2/3) → B.
const FASES_SUPER = [['b', 0, 1 / 3, 0.15], ['loop', 1 / 3, 1 / 3, 0.13], ['b', 1 / 3, 2 / 3, 0.17], ['loop', 2 / 3, 2 / 3, 0.13], ['plana', 2 / 3, 0.88, 0.3], ['b', 0.88, 1, 0.12]];
export function rutaSuper(rnd, T, s0) {
  const c1 = s0.x < 320 ? 520 + rnd() * 80 : 40 + rnd() * 80; // del otro lado de la sala, cerca del borde
  return { T, c1, c2: 640 - c1 + (rnd() - 0.5) * 60, alto: 58 + rnd() * 14, r: 13 + rnd() * 5 };
}
// Posición en el vuelo a la fracción de tiempo f (0–1), de A (mano) a B (cabeza del blanco): { x, y, k, dir }
// (dir: hacia dónde va el avión en su tramo, para darlo vuelta solo de verdad en los loops).
export function vueloSuper(r, A, B, f) {
  const kM = (A.k + B.k) / 2, P = [A, { x: r.c1, y: r.alto, k: kM }, { x: r.c2, y: r.alto + 6, k: kM }, B];
  const cr = (a, b, c, d, t) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
  const curva = u => { const v = Math.max(0, Math.min(1, u)) * 3, i = Math.min(2, Math.floor(v)), t = v - i;
    const p0 = P[Math.max(0, i - 1)], p1 = P[i], p2 = P[i + 1], p3 = P[Math.min(3, i + 2)];
    return { x: cr(p0.x, p1.x, p2.x, p3.x, t), y: cr(p0.y, p1.y, p2.y, p3.y, t), k: p1.k + (p2.k - p1.k) * t }; };
  const dirEn = u => Math.sign(curva(u + 0.01).x - curva(u - 0.01).x) || 1;
  let acc = 0;
  for (let i = 0; i < FASES_SUPER.length; i++) {
    const [tipo, u0, u1, w] = FASES_SUPER[i];
    if (f > acc + w && i < FASES_SUPER.length - 1) { acc += w; continue; }
    const s = Math.max(0, Math.min(1, (f - acc) / w));
    if (tipo === 'loop') { // en W1 y W2 la curva va horizontal (Catmull-Rom entre lados opuestos): el loop empalma
      const p = curva(u0), dir = dirEn(u0), th = 2 * Math.PI * s, rr = r.r * Math.max(0.8, p.k / 1.4);
      return { x: p.x + dir * rr * Math.sin(th), y: p.y - rr * (1 - Math.cos(th)), k: p.k, dir };
    }
    const u = u0 + (u1 - u0) * s, p = curva(u);
    if (tipo === 'plana') p.y += Math.sin(s * Math.PI * 4) * 2.5 * Math.sin(s * Math.PI); // suspendido, se mece
    return { ...p, dir: dirEn(u) };
  }
  return { ...B, dir: 1 };
}

export function vecinos(slots, radio) {
  if (slots[0]?.wx != null) return slots.map(a => slots.filter(b => b !== a).map(b => ({ id: b.id, d: distLugares(a, b) })).filter(x => x.d <= radio).sort((x, y) => x.d - y.d).map(x => x.id));
  return slots.map(a => {
    const ca = center(a), out = [];
    for (const b of slots) {
      if (b === a) continue;
      const cb = center(b), u = CELL * (a.k + b.k) / 2, d = Math.hypot((ca.x - cb.x) / u, (ca.y - cb.y) / u);
      if (d <= radio) out.push({ id: b.id, d });
    }
    return out.sort((x, y) => x.d - y.d).map(x => x.id);
  });
}

// F6: nivel de gritadera al azar según los pesos (grupito el más común, sala entera el más raro).
export function elegirNivel(rnd, niveles = CFG.gritadera.niveles) {
  const e = Object.entries(niveles); let tot = 0; for (const [, n] of e) tot += n.peso;
  let u = rnd() * tot; for (const [k, n] of e) { if (u < n.peso) return k; u -= n.peso; }
  return e[e.length - 1][0];
}
const suave = u => { u = Math.min(1, Math.max(0, u)); return u * u * (3 - 2 * u); };
// Cantidad de gritones que pide la curva en el instante t (la misma curva maneja globos, ritmo y sonido).
export function curvaGritadera(g, t) {
  if (t < g.tSubida) return 1;
  if (t < g.tPico) return Math.max(1, Math.round(1 + (g.meta - 1) * suave((t - g.tSubida) / (g.tPico - g.tSubida))));
  if (t < g.tBajada) return g.meta;
  if (t < g.tDescanso) return Math.round(g.meta * (1 - suave((t - g.tBajada) / (g.tDescanso - g.tBajada))));
  return 0;
}

// Posición de un mono que camina (resbalón): pies en (x, y). Puro, para la escena y las pruebas.
export function walkerPos(w, now) {
  if (w.rescate || w.barre || w.recluta) return rescatePos(w, now);
  const along = t => { // t en ms desde que arrancó el tramo de ida
    const { pts, cum } = w;
    if (t <= 0) return { ...pts[0], seg: 0 };
    for (let i = 1; i < pts.length; i++) if (t <= cum[i]) {
      const u = (t - cum[i - 1]) / (cum[i] - cum[i - 1]), a = pts[i - 1], b = pts[i];
      return { x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u, seg: i };
    }
    return { ...pts[pts.length - 1], seg: pts.length - 1 };
  };
  let p, estado = 'caminar', flip = false;
  if (w.cae && now >= w.cae[0] && now < w.cae[1]) estado = 'caido'; // se cayó en el lugar (la avalancha de bananas)
  if (w.quieto && now >= w.fallAt && now < w.fallEnd) { p = along(w.cum[w.cum.length - 1]); return { x: p.x, y: p.y, k: kAt(p.y), estado, frame: 0, flip, quieto: estado !== 'caido', caeT: w.cae?.[0] }; }
  if (now < w.fallAt) p = along(now - w.t0);
  else if (now < w.fallEnd) { p = along(w.cum[w.cum.length - 1]); estado = w.aviso ? 'caminar' : 'caido'; } // F11: el que avisa al jefe no se cae
  else { p = along(w.end - now); flip = true; }
  return { x: p.x, y: p.y, k: kAt(p.y), estado, frame: estado === 'caido' ? (Math.floor((now - w.fallAt) / 300) & 1) : Math.floor(now / 140) % 4, flip };
}

// Los médicos con la camilla (desmayo): corren por el camino; en cada pausa ({ at: ms de camino, ms, tipo }) se quedan en el
// lugar con ese estado ('quieto' cargándolo, 'cae' se les cayó la camilla). Al final quedan quietos. pausaT: ms en la pausa.
export function rescatePos(w, now) {
  if (w.sigue) return seguidorPos(w, now);
  const { pts, cum } = w, tot = cum[cum.length - 1];
  let e = Math.max(0, now - w.t0), estado = 'corre', pausaT = 0, pausa = null;
  for (const q of w.pausas || []) {
    if (e < q.at) break;
    if (e < q.at + q.ms) { estado = q.tipo; pausaT = e - q.at; e = q.at; pausa = q; break; }
    e -= q.ms;
  }
  if (e >= tot) { e = tot; if (estado === 'corre') estado = 'quieto'; }
  const p = enCamino(pts, cum, e);
  if (w.recluta) return { x: p.x, y: p.y, k: kAt(p.y), estado: 'caminar', frame: 0, flip: false, quieto: !!pausa, pausa, pausaT }; // F18b: un reclutador (pausa: anota, reverencia, saluda)
  if (w.barre) { const barre = estado === 'barre'; return { x: p.x, y: p.y, k: kAt(p.y), estado: 'caminar', frame: 0, flip: false, quieto: barre, barre, pausaT, pausa }; } // el barrendero (pausa: la basura que barre)
  return { x: p.x, y: p.y, k: kAt(p.y), estado, frame: 0, flip: false, pausaT };
}
// F18b: uno de la comitiva va por el camino del que sigue (w.sigue), w.g ms de marcha detrás (y w.dx a un costado); mientras el otro se para,
// espera ahí (de pie, mirándolo) y a la vuelta va w.g adelante (el camino de vuelta es el de ida al revés: el que
// iba atrás queda adelante, sin cruzarse). Antes de entrar y después de salir queda en la puerta (fuera de cuadro).
function seguidorPos(w, now) {
  const L = w.sigue, tot = L.cum[L.cum.length - 1], q0 = L.pausas[0], s = q0 ? q0.at : tot;
  let e = Math.max(0, now - L.t0), pausa = null, pausaT = 0;
  for (const q of L.pausas) { if (e < q.at) break; if (e < q.at + q.ms) { pausa = q; pausaT = e - q.at; e = q.at; break; } e -= q.ms; }
  const ef = pausa ? s - w.g : e < s ? e - w.g : Math.min(tot, e + w.g), p0 = enCamino(L.pts, L.cum, ef), m = mundo(p0);
  const p = w.dx ? piso(m.X + w.dx, m.Z) : p0; // de a dos: corrido a lo ancho del pasillo
  const parada = pausa ? { x: enCamino(L.pts, L.cum, s).x } : null; // mira hacia el que sigue
  return { x: p.x, y: p.y, k: kAt(p.y), estado: 'caminar', frame: 0, flip: false, quieto: !!pausa, pausa: parada, pausaT };
}
// Punto del camino { pts, cum } a los e ms.
function enCamino(pts, cum, e) {
  if (e <= 0) return pts[0];
  for (let i = 1; i < pts.length; i++) if (e <= cum[i]) {
    const u = (e - cum[i - 1]) / ((cum[i] - cum[i - 1]) || 1), a = pts[i - 1], b = pts[i];
    return { x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u };
  }
  return pts[pts.length - 1];
}

// Posición del bollo de papel (parábola del mono a la pantalla).
export function bolloPos(p, now) {
  const u = Math.min(1, Math.max(0, (now - p.t0) / (p.t1 - p.t0)));
  const x = p.from.x + (p.to.x - p.from.x) * u, y = p.from.y + (p.to.y - p.from.y) * u - 70 * 4 * u * (1 - u);
  return { x, y, k: Math.max(1, Math.round(p.k * (1 - u) + u)), frame: Math.floor(now / 90) & 1, volando: now < p.t1 };
}

export class Eventos {
  // slots: ubicación de los monos (buildSlots). Las cáscaras son de la escena si se pasan sus funciones.
  constructor(engine, { slots, rng = Math.random, now = 0, clock = () => Date.now(), getPeels, addPeel, removePeel,
    getBoss = () => null, prog = PROGRAMADOR, cfg = CFG, auto = true } = {}) {
    this.engine = engine; this.slots = slots; this.rnd = rng; this.clock = clock; this.prog = prog; this.cfg = cfg; this.auto = auto;
    this.peels = [];
    this.getPeels = getPeels || (() => this.peels);
    this.addPeel = addPeel || ((x, y, k, dueno = null) => { const p = { x, y, k, dueno }; this.peels.push(p); return p; }); // F12: dueno
    this.removePeel = removePeel || (p => { const i = this.peels.indexOf(p); if (i >= 0) this.peels.splice(i, 1); });
    this.getBoss = getBoss;
    this.vec = vecinos(slots, cfg.gritadera.radio);
    this.vecB = vecinos(slots, cfg.bostezo.radio); // F7: vecinos cercanos para el contagio del bostezo
    this.vecT = vecinos(slots, Infinity);           // F10: todos, del más cercano al más lejano (la ovación llega lejos)
    this.queue = []; this.activos = []; this.taken = new Set(); this.n = 0;
    this.bubbles = []; this.walkers = []; this.props = []; this.dark = null;
    this.tirados = []; // aviones, cubos y bollos que quedaron en el piso: { obj, x, y, k }
    this.voz = () => {}; // gancho de sonido para cada globo que aparece (js/audio.js: un sonido de mono acorde)
    this.tiraCascara = () => {}; // el mono terminó una banana: la escena hace volar la cáscara
    this.log = []; this.logVer = 0; this.historial = []; this.ver = 0;
    this.cue = () => {}; // gancho de sonido (F6: js/audio.js): cue(nombre, monoId)
    this.last = now;
    this.nextT = now + this._u(prog.intervalo);
    this.nextG = now + this._u(prog.gritadera);
    this.nextTos = prog.tos ? now + this._u(prog.tos) : Infinity;
    this.nextQ = prog.quijote ? now + this._u(prog.quijote) : Infinity; // F11
    this.nextD = prog.desmayo ? now + this._u(prog.desmayo) : Infinity;  // desmayo y rescate
    this.nextB = prog.barrendero ? now + prog.barrendero : Infinity;     // barrendero: mira la basura cada tanto
    this.llamado = null;                                                // cuándo viene el barrendero (ya lo llamaron)
    this.vendas = new Map(); // id → { t0, hasta }: los que volvieron del desmayo con una venda en la cabeza
    this.molestias = { id: null, n: 0, t: -Infinity }; // molestias seguidas al mismo mono (muchas: se desmaya)
    this.onPelaje = () => {}; // F11: gancho para guardar el pelaje nuevo de un lugar (main.js)
    this.lastRare = now;
  }

  // F5: ms sin palabras "raras" antes del bollo (fijo si cfg.critico.sinPalabraMs tiene valor; si no, según la velocidad).
  umbralBollo() {
    const c = this.cfg.critico; if (c.sinPalabraMs) return c.sinPalabraMs;
    const r = this.engine.totalSpeedRate ?? this.engine.totalBaseRate;
    return r > 0 ? c.sinRarasFactor * c.letrasPorRara / r * 1000 : Infinity;
  }
  _u([a, b]) { return a + this.rnd() * (b - a); }
  _pick(a) { return a.length ? a[Math.floor(this.rnd() * a.length)] : null; }

  // Un mono está ocupado si participa de un evento o tiene un efecto activo o por venir (banana, molestar…).
  ocupado(id, now = this.last) {
    if (this.taken.has(id)) return true;
    for (const x of this.engine.monkeys[id].mods) if (x.until > now && x.type !== 'jefe' && x.type !== 'divertido' && x.type !== 'apoyo' && x.type !== 'apuro') return true; // F18a: 'apoyo' = mono de la granja que no teclea (capuchino, macaco, aullador)
    return false;
  }
  libres(now = this.last, filtro = null) {
    const out = [];
    for (const s of this.slots) if ((!filtro || filtro(s)) && !this.ocupado(s.id, now)) out.push(s.id);
    return out;
  }
  _libre(now, id, filtro) {
    if (id != null) return this.ocupado(id, now) ? null : id;
    return this._pick(this.libres(now, filtro)) ?? this._pick(this.libres(now));
  }
  globalActivo() { return this.activos.some(i => GLOBALES.has(i.name)); }
  activo(name) { return this.activos.find(i => i.name === name) || null; }

  // ---- infraestructura ----
  _start(name, ids, now, dur, take = true) {
    const inst = { n: ++this.n, name, ids: [...ids], t0: now, end: now + dur, done: false, take, mods: [] };
    this.activos.push(inst);
    if (take) for (const id of ids) this.taken.add(id);
    this.historial.push({ t: now, name });
    this.ver++;
    return inst;
  }
  _mod(inst, id, opts) {
    const tag = 'ev' + inst.n + ':' + inst.mods.length;
    inst.mods.push({ id, tag });
    return this.engine.addModifier(id, { ...opts, tag, now: opts.now ?? opts.from });
  }
  _end(inst, now) {
    if (inst.done) return;
    inst.done = true; inst.fin = now;
    if (inst.name === 'quijote') this.engine.soltar(inst.escritor, now); // F11: si se corta de golpe, no sigue tecleando
    this.activos = this.activos.filter(i => i !== inst);
    // F7: los que ya vencen (until ≤ now) se dejan vencer solos en el motor: quitarlos acá los cortaba con el reloj
    // del cuadro anterior y se colaba alguna letra en los últimos ms del efecto.
    for (const { id, tag } of inst.mods) if (this.engine.monkeys[id].mods.some(x => x.tag === tag && x.until > now)) this.engine.removeModifiers(id, { tag });
    if (inst.take) for (const id of inst.ids) this.taken.delete(id);
    this.bubbles = this.bubbles.filter(b => b.inst !== inst || b.keep);
    this.walkers = this.walkers.filter(w => w.inst !== inst);
    this.props = this.props.filter(p => p.inst !== inst);
    this.ver++;
  }
  _at(t, inst, fn) { this.queue.push({ t, inst, fn }); this.queue.sort((a, b) => a.t - b.t); }
  _bubble(inst, who, text, from, until, kind = 'normal', keep = false) {
    const b = { inst, who, text, from, until, kind, keep }; this.bubbles.push(b); return b;
  }
  _log(now, text, short = null) {
    const ts = this.clock();
    this.log.push({ ts, t: now, text, short: hhmm(ts) + ' ' + pixelText(short || text) });
    if (this.log.length > 60) this.log.shift();
    this.logVer++;
  }

  // ---- ciclo ----
  update(now) {
    this.last = now;
    while (this.queue.length && this.queue[0].t <= now) { const q = this.queue.shift(); if (!q.inst || !q.inst.done) q.fn(q.t); }
    for (const inst of [...this.activos]) if (inst.tick && !inst.done) inst.tick(now);
    if (this.bubbles.length) this.bubbles = this.bubbles.filter(b => b.until > now);
    for (const b of this.bubbles) if (!b.sono && b.from <= now) { b.sono = true; this.voz(b, now); }
    if (this.props.length) this.props = this.props.filter(p => p.until > now);
    if (this.dark && now >= this.dark.flickerUntil) this.dark = null;
    if (!this.auto) return;
    const umbral = this.umbralBollo();
    if (now - this.lastRare >= umbral) {
      if (this.disparar('bollo', now)) this.lastRare = now;
      else this.lastRare = now - umbral + this.prog.reintento;
    }
    if (now >= this.nextT) {
      if (this.globalActivo()) this.nextT = now + this.prog.reintento;
      else { this._sortear(now); this.nextT = now + this._u(this.prog.intervalo); }
    }
    if (now >= this.nextG) {
      if (this.globalActivo()) this.nextG = now + this.prog.reintento;
      else { this.disparar('gritadera', now); this.nextG = now + this._u(this.prog.gritadera); }
    }
    if (now >= this.nextTos) { this.disparar('tos', now); this.nextTos = now + this._u(this.prog.tos); }
    // F11 (S16): si el jefe está ocupado, hay un apagón o no hay a quién, reintenta en unos segundos
    if (now >= this.nextQ) this.nextQ = now + (this.disparar('quijote', now) ? this._u(this.prog.quijote) : this.prog.reintento);
    if (now >= this.nextD) this.nextD = now + (this.disparar('desmayo', now) ? this._u(this.prog.desmayo) : this.prog.reintento);
    if (now >= this.nextB) { // mucha basura: lo llaman y viene al rato (si hay apagón, espera a que vuelva la luz)
      this.nextB = now + this.prog.barrendero;
      if (this.llamado == null && !this.activo('barrendero') && this.basura().length >= this.cfg.barrendero.umbral) this.llamado = now + this._u(this.cfg.barrendero.llamadoMs);
      if (this.llamado != null && now >= this.llamado && !this.activo('apagon')) { this.llamado = null; this.disparar('barrendero', now); }
    }
  }
  _sortear(now) {
    const opts = Object.entries(this.prog.pesos);
    while (opts.length) {
      let tot = 0; for (const [, w] of opts) tot += w;
      let u = this.rnd() * tot, i = 0;
      while (i < opts.length - 1 && u >= opts[i][1]) { u -= opts[i][1]; i++; }
      const inst = this.disparar(opts[i][0], now);
      if (inst) return inst;
      opts.splice(i, 1);
    }
    return null;
  }

  // Dispara un evento a mano (debug) o desde el programador. opts.id elige el mono. Devuelve la instancia o null.
  disparar(name, now = this.last, opts = {}) {
    const f = this['_' + name];
    if (!f) throw new Error('evento desconocido: ' + name);
    return f.call(this, now, opts);
  }

  // ---- ganchos de la escena ----
  onBossNear(id, now = this.last) {
    const inst = this.activos.find(i => i.name === 'dormido' && i.ids[0] === id);
    if (inst) this._despertar(inst, now, 'jefe');
    return !!inst;
  }
  onMolestar(id, now = this.last) {
    const inst = this.activos.find(i => i.name === 'dormido' && i.ids[0] === id);
    if (inst) this._despertar(inst, now, 'molestar');
    // muchas molestias seguidas al mismo mono: se desmaya (no hay barra: lo aguanta hasta que no da más)
    const c = this.cfg.desmayo, m = this.molestias;
    if (m.id === id && now - m.t <= c.ventanaMs) m.n++; else { m.id = id; m.n = 1; }
    m.t = now;
    if (m.n >= c.molestias && this.disparar('desmayo', now, { id, via: 'molestar' })) m.n = 0;
    return !!inst;
  }
  // Cada palabra detectada: las raras (≥5) hacen aplaudir a un mono; el reloj del bollo se reinicia.
  onWord(palabra, now = this.last) {
    const c = this.cfg.critico;
    if (palabra.length >= c.bolloMinLen) this.lastRare = now;
    if (this.auto && palabra.length >= c.minLen) return this.disparar('critico', now, { palabra });
    return null;
  }

  // ---- 1. Mono dormido: pesos todos en Z ----
  _dormido(now, { id } = {}) {
    id = this._libre(now, id); if (id == null) return null;
    const c = this.cfg.dormido, inst = this._start('dormido', [id], now, Infinity);
    this._mod(inst, id, { type: 'dormido', rateMul: c.rateMul, weights: { Z: 1 }, from: now, until: inst.end });
    this._bubble(inst, id, 'ZZZ', now, inst.end, 'zzz');
    this._log(now, `${mono(id)} se durmió sobre el teclado: escribe ZZZZ`, `#${id + 1} se durmio: ZZZZ`);
    this.cue('dormido', id);
    return inst;
  }
  // F7 (D30): para el jefe despertador.
  dormido(id) { return this.activos.some(i => i.name === 'dormido' && i.ids[0] === id); }
  // Dormidos hace ≥ esperaMs, del más antiguo al más nuevo: [{ id, t0 }].
  dormidosPendientes(now = this.last, esperaMs = 10000) {
    const out = [];
    for (const i of this.activos) if (i.name === 'dormido' && now - i.t0 >= esperaMs) out.push({ id: i.ids[0], t0: i.t0 });
    return out.sort((a, b) => a.t0 - b.t0 || a.id - b.id);
  }
  // El jefe llegó al escritorio: "¡EY!", carraspeo, el mono se sobresalta y se despierta.
  despertarPorJefe(id, now = this.last) {
    const inst = this.activos.find(i => i.name === 'dormido' && i.ids[0] === id);
    if (!inst) return false;
    this._bubble(null, 'jefe', GLOBO_EY, now, now + 1300, 'grito', true);
    this.cue('ey', id);
    this._despertar(inst, now, 'visita');
    this.engine.addModifier(id, { type: 'susto', tag: 'susto', rateMul: 0, from: now, duration: this.cfg.dormido.sustoMs, now });
    return true;
  }
  _despertar(inst, t, motivo) {
    if (inst.done) return;
    const id = inst.ids[0];
    this._end(inst, t);
    if (motivo !== 'solo') this._bubble(null, id, '¿EH?', t, t + 1200, 'normal', true);
    if (motivo === 'visita') this._log(t, `El jefe despertó al ${mono(id)}`, `El jefe desperto a #${id + 1}`);
    else {
      const por = { jefe: 'pasó el jefe', molestar: 'lo molestaron', solo: 'solo' }[motivo];
      this._log(t, `${mono(id)} se despertó (${por})`, `#${id + 1} se desperto (${por})`);
    }
    this.cue('despertar', id);
  }

  // ---- 2. Corte de luz: ritmo 0 para todos ----
  _apagon(now) {
    if (this.globalActivo() || this.activo('quijote')) return null; // F11: el Quijote sigue tecleando aunque no haya luz: no se cruzan
    const c = this.cfg.apagon, dur = this._u(c.ms), ids = this.slots.map(s => s.id);
    const inst = this._start('apagon', ids, now, dur + c.parpadeoMs, false);
    inst.oscuroHasta = now + dur;
    for (const id of ids) this._mod(inst, id, { type: 'apagon', rateMul: 0, from: now, until: now + dur });
    this.dark = { from: now, until: now + dur, flickerUntil: now + dur + c.parpadeoMs };
    this._log(now, 'Corte de luz: ritmo 0, tiempo esperado ∞', 'Corte de luz: ritmo 0');
    this.cue('apagon', null);
    const n = Math.round(this._u([c.gritones[0], c.gritones[1] + 0.99]) - 0.49);
    for (let i = 0; i < n; i++) {
      const t = now + 300 + this.rnd() * Math.max(0, dur - 1300);
      this._at(t, inst, tt => {
        const id = this._pick(ids.filter(x => !this.taken.has(x)));
        if (id == null) return;
        this._bubble(inst, id, this._pick(['¡UUAAA!', '¡AAAH!', '¡UUU!']), tt, tt + 900, 'grito');
        this.cue('grito', id);
      });
    }
    this._at(now + dur, inst, t => { this._log(t, 'Volvió la luz'); this.cue('luz', null); });
    this._at(inst.end, inst, t => this._end(inst, t));
    return inst;
  }

  // ---- 3. Paignton: SSSSS, piedra, teclado roto ----
  _paignton(now, { id } = {}) {
    id = this._libre(now, id); if (id == null) return null;
    // F10 (D50): si hay jefe, va a la mesa de insumos, agarra un teclado de repuesto y se lo trae (tecladoPendiente →
    // jefeDaTeclado); el mono queda sin teclear hasta entonces. Sin jefe (o si no llega en topeMs), se lo cambian a los rotoMs.
    const c = this.cfg.paignton, golpe = now + this._u(c.sMs), conJefe = !!this.hayJefe, fin = golpe + c.golpeMs + (conJefe ? c.topeMs : c.rotoMs);
    const inst = this._start('paignton', [id], now, fin - now);
    inst.golpe = golpe; inst.fase = 'sss';
    this._mod(inst, id, { type: 'paignton', rateMul: c.rateMul, weights: { S: 1 }, from: now, until: golpe });
    inst.tagR = this._mod(inst, id, { type: 'roto', rateMul: 0, from: golpe, until: fin, now }).tag;
    if (conJefe) this._at(golpe + c.golpeMs + c.avisoMs, inst, () => { if (inst.fase === 'sss') inst.fase = 'sinTeclado'; });
    this._log(now, `${mono(id)} escribe SSSSS...`, `#${id + 1} escribe SSSSS...`);
    this.cue('paignton', id);
    this._at(golpe + c.golpeMs * 0.5, inst, t => {
      this._bubble(inst, id, '¡PLAF!', t, t + 1400, 'golpe');
      this.cue('piedra', id);
      this._log(t, `¡PLAF! ${mono(id)} rompió el teclado con una piedra`, `¡PLAF! #${id + 1} rompio el teclado`);
      this._log(t, 'Pasó de verdad: Paignton Zoo, 2003. Seis macacos escribieron cinco páginas, casi todo S, y golpearon el teclado con una piedra.',
        'Paso de verdad: Paignton Zoo, 2003');
    });
    this._at(fin, inst, t => this._tecladoNuevo(inst, id, t, false));
    return inst;
  }
  _tecladoNuevo(inst, id, t, jefe) {
    if (inst.fase === 'listo') return; inst.fase = 'listo';
    this.engine.removeModifiers(id, { tag: inst.tagR });
    this._end(inst, t);
    this._bubble(null, id, '¡UH AH!', t + (jefe ? 900 : 0), t + (jefe ? 2400 : 1500), 'normal', true);
    if (jefe) this._bubble(null, 'jefe', this._pick(['¡UUH UUH! ¡AH!', '¡AH AH! ¡GRRR!', '¡HUU HUU HUU!']), t, t + 1800, 'grito', true); // el jefe también es mono: sin palabras
    this._log(t, jefe ? `El jefe le trajo un teclado de repuesto al ${mono(id)} (y lo retó)` : `Le cambiaron el teclado al mono #${id + 1}`, jefe ? `El jefe repone el teclado de #${id + 1}` : `Teclado nuevo para #${id + 1}`);
    this.cue('teclado', id);
  }
  // F10 (D50) para el jefe: a quién le falta el teclado ({ id }) o null. En camino: ya lo vio y va (no lo vuelve a pedir).
  tecladoPendiente() { const i = this.activos.find(i => i.name === 'paignton' && i.fase === 'sinTeclado'); return i ? { id: i.ids[0] } : null; }
  jefeVaConTeclado(id) { const i = this.activos.find(i => i.name === 'paignton' && i.ids[0] === id && i.fase === 'sinTeclado'); if (i) i.fase = 'enCamino'; return !!i; }
  // El jefe tuvo que ir a otra cosa antes de llegar: el teclado vuelve a estar pendiente.
  tecladoDevuelto(id) { const i = this.activos.find(i => i.name === 'paignton' && i.ids[0] === id && i.fase === 'enCamino'); if (i) i.fase = 'sinTeclado'; }
  // Llegó con el teclado: el mono vuelve a teclear (y lo reta).
  jefeDaTeclado(id, now = this.last) {
    const i = this.activos.find(i => i.name === 'paignton' && i.ids[0] === id && (i.fase === 'enCamino' || i.fase === 'sinTeclado'));
    if (!i) return false; this._tecladoNuevo(i, id, now, true); return true;
  }

  // ---- 4. Grito + shhh ----
  _grito(now, { id } = {}) {
    id = this._libre(now, id); if (id == null) return null;
    const c = this.cfg.grito, inst = this._start('grito', [id], now, c.ms + c.shhMs);
    this._mod(inst, id, { type: 'grito', rateMul: 0, from: now, until: inst.end });
    this._bubble(inst, id, '¡UUAAA!', now, now + c.ms + c.shhMs * 0.4, 'grito');
    this.cue('grito', id);
    this._at(now + c.ms, inst, t => {
      if (this.getBoss()) {
        inst.shh = 'jefe';
        this._bubble(inst, 'jefe', 'SHHH', t, t + c.shhMs);
        this._log(t, `${mono(id)} gritó y el jefe lo hizo callar`, `#${id + 1} grito: el jefe lo callo`);
      } else {
        const v = this.vec[id].find(x => !this.ocupado(x, t)) ?? this._pick(this.libres(t));
        if (v == null) { this._log(t, `${mono(id)} gritó y nadie lo calló`); return; }
        inst.shh = v; inst.ids.push(v); this.taken.add(v);
        this._mod(inst, v, { type: 'shh', rateMul: 0, from: t, until: inst.end });
        this._bubble(inst, v, 'SHHH', t, inst.end);
        this._log(t, `${mono(id)} gritó y el #${v + 1} le hizo SHHH`, `#${id + 1} grito; #${v + 1}: SHHH`);
      }
      this.cue('shh', inst.shh);
    });
    this._at(inst.end, inst, t => this._end(inst, t));
    return inst;
  }

  // ---- 5. Gritadera "montaña rusa" (F6, D24) ----
  // opts: id (quién arranca), nivel ('grupito' | 'media' | 'sala'; si no, al azar por peso).
  _gritadera(now, { id, nivel } = {}) {
    if (this.globalActivo()) return null;
    id = this._libre(now, id); if (id == null) return null;
    const c = this.cfg.gritadera;
    nivel = nivel && c.niveles[nivel] ? nivel : elegirNivel(this.rnd, c.niveles);
    const L = c.niveles[nivel], [a, b] = L.rango;
    const meta = Math.min(this.libres(now).length, Math.floor(a + this.rnd() * (b - a + 1)));
    const tSubida = now + this._u(c.inicioMs), tPico = tSubida + this._u(L.subidaMs), tBajada = tPico + this._u(L.picoMs);
    const tDescanso = tBajada + this._u(L.bajadaMs), tFin = tDescanso + this._u(c.descansoMs);
    const inst = this._start('gritadera', [], now, tFin - now, false);
    Object.assign(inst, { nivel, meta, tSubida, tPico, tBajada, tDescanso, tFin, fase: 'inicio', set: new Map(), pico: 0,
      alguna: new Set(), descansan: new Set(), curva: [], next: now + c.tickMs });
    inst.tick = t => { while (!inst.done && inst.next <= t) { this._pasoGritadera(inst, inst.next); inst.next += c.tickMs; } };
    this._gritar(inst, id, now);
    inst.curva.push([0, 1]);
    const nom = { grupito: 'un grupito', media: 'media sala', sala: 'la sala entera' }[nivel];
    this._log(now, `Gritadera (${nom}): empezó el mono #${id + 1}`, `Gritadera ${nivel}: empezo #${id + 1}`);
    this.cue('gritadera_inicio', id);
    this._at(tFin, inst, t => this._finGritadera(inst, t));
    return inst;
  }
  _faseGritadera(inst, t) {
    return t < inst.tSubida ? 'inicio' : t < inst.tPico ? 'subida' : t < inst.tBajada ? 'pico' : t < inst.tDescanso ? 'bajada' : 'descanso';
  }
  _gritar(inst, id, t) {
    this.taken.add(id); inst.alguna.add(id);
    const mod = this._mod(inst, id, { type: 'grito', rateMul: 0, from: t, until: inst.tFin });
    const b = this._bubble(inst, id, this._pick(['¡UUAAA!', '¡AAAH!', '¡IIIH!', '¡UUU!', '¡OOOH!']), t, inst.tFin, 'grito');
    inst.set.set(id, { tag: mod.tag, b });
    this.cue('grito', id);
  }
  // Deja de gritar; si descansar, queda tecleando lento (descansoMul) hasta el final, sin entrar en otro evento.
  _callar(inst, id, t, descansar = true) {
    const g = inst.set.get(id); if (!g) return;
    this.engine.removeModifiers(id, { tag: g.tag });
    inst.set.delete(id);
    this.bubbles = this.bubbles.filter(b => b !== g.b);
    if (descansar && t < inst.tFin) {
      this._mod(inst, id, { type: 'descanso', rateMul: this.cfg.gritadera.descansoMul, from: t, until: inst.tFin });
      inst.descansan.add(id);
    } else { this.taken.delete(id); }
  }
  _pasoGritadera(inst, t) {
    const c = this.cfg.gritadera, fase = this._faseGritadera(inst, t);
    if (fase !== inst.fase) {
      inst.fase = fase;
      this.cue('gritadera_' + fase, null);
      if (fase === 'pico') this._log(t, `Gritadera: pico, ${inst.meta} monos gritan a la vez (no teclean)`, `Gritadera: pico de ${inst.meta}`);
      if (fase === 'descanso') this._descanso(inst, t);
    }
    const objetivo = curvaGritadera(inst, t);
    let n = inst.set.size;
    if (objetivo > n) {
      // contagio: los que tienen vecinos gritando tienen más chances; sin tope de voces
      const cand = [], w = [];
      for (const s of this.slots) {
        const id = s.id; if (inst.set.has(id) || this.ocupado(id, t)) continue;
        let k = 0; for (const v of this.vec[id]) if (inst.set.has(v)) k++;
        cand.push(id); w.push(1 + c.vecinoPeso * k);
      }
      for (let need = objetivo - n; need > 0 && cand.length; need--) {
        let tot = 0; for (const x of w) tot += x;
        let u = this.rnd() * tot, i = 0;
        while (i < cand.length - 1 && u >= w[i]) { u -= w[i]; i++; }
        this._gritar(inst, cand[i], t);
        cand.splice(i, 1); w.splice(i, 1);
      }
    } else if (objetivo < n) {
      const ids = [...inst.set.keys()];
      for (; n > objetivo; n--) { const i = Math.floor(this.rnd() * ids.length); this._callar(inst, ids[i], t); ids.splice(i, 1); }
    }
    inst.pico = Math.max(inst.pico, inst.set.size);
    inst.curva.push([t - inst.t0, inst.set.size]);
  }
  // Descanso: ya nadie grita; suspiros, bostezos y algún "uh uh" sueltos, y después vuelven a teclear.
  _descanso(inst, t) {
    for (const id of [...inst.set.keys()]) this._callar(inst, id, t);
    this._log(t, `Gritadera: se cansaron (${inst.alguna.size} gritaron); suspiros y bostezos`, 'Gritadera: suspiros y bostezos');
    const dur = inst.tFin - t, quienes = [...inst.descansan];
    const n = 2 + Math.min(6, Math.round(quienes.length / 8));
    const sonidos = [['UF...', 'suspiro'], ['¡AAAHM!', 'bostezo'], ['UH UH', 'uhuh']];
    for (let i = 0; i < n && quienes.length; i++) {
      const ti = t + 300 + this.rnd() * Math.max(0, dur - 1500);
      this._at(ti, inst, tt => {
        const id = this._pick(quienes), [txt, cue] = this._pick(sonidos);
        this._bubble(inst, id, txt, tt, tt + 1300);
        this.cue(cue, id);
      });
    }
  }
  _finGritadera(inst, t) {
    if (inst.done) return;
    for (const id of [...inst.set.keys()]) this._callar(inst, id, t, false);
    for (const id of inst.descansan) this.taken.delete(id);
    this._end(inst, t);
    inst.curva.push([t - inst.t0, 0]);
    this._log(t, `Se calmaron: vuelven a teclear (gritaron ${inst.alguna.size})`, `Se calmaron (gritaron ${inst.alguna.size})`);
    this.cue('calma', null);
  }

  // ---- 9. Tos (F7b): un mono libre tose 1–1,7 s y no teclea. Ambiente: si no hay nadie libre, no pasa nada. ----
  _tos(now, { id } = {}) {
    id = this._libre(now, id); if (id == null) return null;
    const c = this.cfg.tos, dur = this._u(c.ms), inst = this._start('tos', [id], now, dur);
    this._mod(inst, id, { type: 'tos', rateMul: 0, from: now, until: inst.end });
    this._bubble(inst, id, 'COF COF', now, inst.end);
    this._log(now, `${mono(id)} tose (no teclea)`, `#${id + 1} tose`);
    this.cue('tos', id);
    this._at(inst.end, inst, t => this._end(inst, t));
    return inst;
  }

  // ---- 8. Bostezo contagioso (F7, D31) ----
  // Un mono bosteza y se estira (ritmo 0, 3–5 s). Al empezar cada uno, sus vecinos cercanos se pueden contagiar
  // (con p[0] o p[1] según la generación) y arrancan 0,5–1,5 s después, si siguen libres. Tope: max contagiados.
  _bostezo(now, { id } = {}) {
    id = this._libre(now, id); if (id == null) return null;
    const c = this.cfg.bostezo, inst = this._start('bostezo', [id], now, c.ms[1]);
    Object.assign(inst, { gen: new Map(), activos: new Set(), pend: new Set(), contagiados: 0, primero: id });
    this._log(now, `${mono(id)} bosteza y se estira (no teclea)`, `#${id + 1} bosteza y se estira`);
    this._bostezar(inst, id, now, 0);
    return inst;
  }
  _bostezar(inst, id, t, gen) {
    const c = this.cfg.bostezo, dur = this._u(c.ms);
    if (!inst.ids.includes(id)) inst.ids.push(id);
    this.taken.add(id); inst.gen.set(id, gen); inst.activos.add(id);
    this._mod(inst, id, { type: 'bostezo', rateMul: 0, from: t, until: t + dur });
    this._bubble(inst, id, '¡AAAHM!', t, t + Math.min(dur, c.globoMs));
    this.cue('bostezar', id);
    // contagio: cada vecino libre, con la probabilidad de esta generación
    const p = c.p[Math.min(gen, c.p.length - 1)];
    for (const v of this.vecB[id]) {
      if (inst.contagiados + inst.pend.size >= c.max) break;
      if (inst.gen.has(v) || inst.pend.has(v) || this.ocupado(v, t)) continue;
      if (this.rnd() < p) {
        inst.pend.add(v);
        this._at(t + this._u(c.retardoMs), inst, tt => {
          inst.pend.delete(v);
          if (this.ocupado(v, tt)) { this._finBostezo(inst, tt); return; }
          inst.contagiados++;
          this._log(tt, `${mono(v)} se contagió el bostezo del #${id + 1}`, `#${v + 1} se contagio el bostezo`);
          this._bostezar(inst, v, tt, gen + 1);
        });
      }
    }
    inst.end = Math.max(inst.end, t + dur);
    this._at(t + dur, inst, tt => { // el modificador vence solo en t + dur
      inst.activos.delete(id); this.taken.delete(id);
      this._bubble(null, id, 'UF...', tt, tt + 1000, 'normal', true);
      this.cue('suspiro', id);
      this._finBostezo(inst, tt);
    });
  }
  _finBostezo(inst, t) {
    if (inst.done || inst.activos.size || inst.pend.size) return;
    inst.ids = inst.ids.filter(x => this.taken.has(x)); // ya liberados uno por uno
    this._end(inst, t);
    if (inst.contagiados) this._log(t, `Bostezo: se contagiaron ${inst.contagiados}`, `Bostezo: ${inst.contagiados} contagiados`);
  }

  // ---- 6. Resbalón ----
  _resbalon(now, { id } = {}) {
    id = this._libre(now, id, s => s.k >= 1.6); if (id == null) return null; // de las filas de adelante (se ve bien)
    const c = this.cfg.resbalon, s = this.slots[id];
    let peel = this._pick(this.getPeels().filter(p => p.y > 125 && !p.reservada)); // F12: la que va a pisar el jefe, no
    if (!peel) { const y = Math.round(150 + this.rnd() * 185), k = kAt(y), m = piso((this.rnd() - 0.5) * 16, zDeY(y)); peel = this.addPeel(Math.round(m.x - 3 * k), y, k); }
    const PP = { x: peel.x + 3 * peel.k, y: peel.y + 2 * peel.k };
    const { pts, cum } = caminar(enLugar(s), enPiso(PP), now, c.vel);
    const ida = cum[cum.length - 1], fallAt = now + ida, fallEnd = fallAt + c.caidaMs, end = fallEnd + ida;
    const inst = this._start('resbalon', [id], now, end - now);
    this._mod(inst, id, { type: 'caminar', rateMul: 0, from: now, until: end });
    const w = { inst, id, pts, cum, t0: now, fallAt, fallEnd, end, peel };
    this.walkers.push(w);
    this.cue('levantarse', id);
    this._at(fallAt, inst, t => {
      this.removePeel(peel);
      this._bubble(inst, { walker: w }, '¡IIIH!', t, t + 1300, 'golpe');
      this._log(t, `${mono(id)} se resbaló con una cáscara de banana`, `#${id + 1} se resbalo: cascara`);
      this.cue('resbalon', id);
    });
    this._at(end, inst, t => this._end(inst, t));
    return inst;
  }

  // ---- 7. Mono crítico: aplaude una palabra rara o tira un bollo si no salen ----
  _critico(now, { id, palabra = null } = {}) {
    if (this.activo('critico')) return null;
    id = this._libre(now, id, s => s.k >= 2); if (id == null) return null;
    const c = this.cfg.critico, n = this.reaccionan(palabra), inst = this._start('critico', [id], now, c.ms);
    inst.roles = new Map([[id, 'critico']]); inst.palabra = palabra;
    this._mod(inst, id, { type: 'critico', rateMul: 0, from: now, until: inst.end });
    this._bubble(inst, id, '¡UH UH AH AH!', now + c.mirarMs, inst.end);
    // el grupo: los vecinos libres más cercanos, cada uno un poco después del anterior (como una ola que sale del crítico)
    const reparto = c.roles[Math.min(7, Math.max(5, palabra ? palabra.length : 5))];
    let t = now + c.mirarMs, k = 0;
    for (const v of this.vecT[id]) {
      if (k >= n) break;
      if (this.ocupado(v, now)) continue;
      t += this._u(c.ondaMs); k++;
      const r = this.rnd(), rol = r < reparto[0] ? 'pantalla' : r < reparto[0] + reparto[1] ? 'pantallaPie' : 'critico', fin = t + this._u(c.msUno);
      inst.ids.push(v); this.taken.add(v); inst.roles.set(v, rol);
      this._mod(inst, v, { type: rol, rateMul: 0, from: t, until: fin, now });
      if (rol === 'critico') this._at(t, inst, tt => this.cue('aplauso', v));
      else if (this.rnd() < 0.25) this._bubble(inst, v, this._pick(['¡OOH!', '¡UH!', '¡AAH!']), t, t + 1100);
      inst.end = Math.max(inst.end, fin);
    }
    const quien = k ? `${mono(id)} y ${k} vecino${k > 1 ? 's' : ''}` : mono(id);
    this._log(now, palabra ? `${quien} festejan «${palabra}»` : `${quien} aplauden`, palabra ? `#${id + 1} aplaudio ${palabra}${k ? ` (+${k})` : ''}` : `#${id + 1} aplaudio`);
    this._at(now + c.mirarMs, inst, () => this.cue('aplauso', id));
    this._at(inst.end, inst, t => this._end(inst, t));
    return inst;
  }
  // Cuántos vecinos (además del crítico) reaccionan a una palabra de este largo (al azar dentro del rango).
  reaccionan(palabra) {
    const L = palabra ? palabra.length : 0, g = this.cfg.critico.grupo;
    const r = L >= 7 ? g[7] : L === 6 ? g[6] : L === 5 ? g[5] : [0, 0];
    return r[0] + Math.floor(this.rnd() * (r[1] - r[0] + 1));
  }
  _bollo(now, { id } = {}) {
    id = this._libre(now, id); if (id == null) return null;
    const c = this.cfg.critico, t0 = now + 300, t1 = t0 + c.volarMs;
    const inst = this._start('bollo', [id], now, t1 - now + 600);
    this._mod(inst, id, { type: 'bollo', rateMul: 0, from: now, until: inst.end });
    const s = this.slots[id], from = { x: s.x + 8 * s.k, y: s.y + 2 * s.k }, to = { x: 60 + this.rnd() * 380, y: 18 + this.rnd() * 60 };
    this.props.push({ inst, kind: 'bollo', from, to, t0, t1, k: s.k, until: t1 + 500 });
    this._bubble(inst, id, '¡BUUU!', now, now + 1000);
    this._log(now, `${mono(id)} le tiró un bollo de papel a la pantalla (${Math.round(this.umbralBollo() / 60000)} min sin palabras raras)`, `#${id + 1} tiro un bollo de papel`);
    this.cue('tirar', id);
    this._at(t1, inst, () => this.cue('bollo', id));
    this._at(inst.end, inst, t => this._end(inst, t));
    return inst;
  }

  // ---- 11. El jefe roba una banana (F10, D48) ----
  // Solo con jefe y con el jefe fuera de la sala (sale de la puerta a buscarla: herramientas.js, Jefe._moverRobo).
  _robo(now, { id } = {}) {
    if (!this.hayJefe || this.activo('robo') || this.activo('quijote') || this.getBoss()) return null;
    id = this._libre(now, id, s => s.k >= 2); if (id == null) return null;
    const c = this.cfg.robo, inst = this._start('robo', [id], now, Infinity);
    inst.fase = 'merienda'; inst.tagM = this._mod(inst, id, { type: 'merienda', rateMul: 0, from: now, until: Infinity }).tag;
    this._bubble(inst, id, '¡ÑAM!', now, now + 1200);
    this._log(now, `${mono(id)} saca una banana para comer... y el jefe la vio`, `#${id + 1} saca una banana`);
    this._at(now + c.topeMs, inst, t => { // el jefe no llegó: se la come él
      if (inst.fase !== 'merienda') return;
      inst.fase = 'comio'; this.engine.removeModifiers(id, { tag: inst.tagM });
      this._mod(inst, id, { type: 'comer', rateMul: 0, from: t, until: t + 2000 });
      inst.end = t + 2000; this._at(inst.end, inst, tt => { this._end(inst, tt); this.tiraCascara(id); });
    });
    return inst;
  }
  // Para el jefe: a quién tiene que ir a robarle la banana ({ id }), o null.
  roboPendiente() { const i = this.activo('robo'); return i && i.fase === 'merienda' ? { id: i.ids[0] } : null; }
  // El jefe llegó al escritorio: se la saca y el mono queda enojado y más lento.
  jefeRoba(id, now = this.last) {
    const inst = this.activo('robo');
    if (!inst || inst.fase !== 'merienda' || inst.ids[0] !== id) return false;
    const c = this.cfg.robo, fin = now + this._u(c.enojoMs);
    inst.fase = 'robado'; this.engine.removeModifiers(id, { tag: inst.tagM });
    this._mod(inst, id, { type: 'robado', rateMul: c.lentoMul, from: now, until: fin });
    this._bubble(inst, id, '¡UH UH! ¡GRRR!', now + 300, now + 2200, 'grito');
    this._bubble(inst, 'jefe', '¡ÑAM ÑAM!', now + 1200, now + 3400);
    this.cue('grito', id);
    this._log(now, `El jefe le robó la banana al ${mono(id)}: enojado, teclea a la mitad de ritmo`, `El jefe roba la banana de #${id + 1}`);
    inst.end = fin; this._at(fin, inst, t => this._end(inst, t));
    return true;
  }

  // ---- Antojo de banana (pedido del usuario, 2026-12-05) ----
  // Un mono saca una banana, se la come (como la herramienta Banana: no teclea y después ×2 un rato) y tira la cáscara.
  _antojo(now, { id } = {}) {
    id = this._libre(now, id); if (id == null) return null;
    const inst = this._start('antojo', [id], now, BANANA.eatMs + BANANA.boostMs);
    this._bubble(inst, id, '¡ÑAM!', now + 250, now + 1300);
    this._log(now, `${mono(id)} sacó una banana y se la come`, `#${id + 1} come una banana`);
    this._comeBanana(inst, id, now);
    return inst;
  }

  // ---- Mono barrendero (pedido del usuario, 2026-12-05) ----
  // Todo lo que hay en el piso: cáscaras (de la escena) y cosas tiradas (bananas, aviones, cubos, bollos), con el punto
  // de los pies de cada una.
  basura() {
    const out = [];
    for (const p of this.getPeels()) if (!p.reservada) out.push({ peel: p, x: p.x + 3.5 * p.k, y: p.y + 1.5 * p.k, tipo: 'cascara' });
    for (const o of this.tirados) out.push({ tirado: o, x: o.x, y: o.y, tipo: o.obj });
    return out;
  }
  _quitarBasura(b) {
    if (b.peel) this.removePeel(b.peel);
    else { const i = this.tirados.indexOf(b.tirado); if (i >= 0) this.tirados.splice(i, 1); }
  }
  // Entra por la puerta, recorre la basura (de la más cercana a la más cercana, contando que para cambiar de carril hay
  // que pasar por el pasillo de adelante), barre cada una y sale por la puerta con el montón. No le toca a ningún mono
  // de la sala: no frena a nadie (id -1).
  _barrendero(now) {
    if (this.activo('barrendero')) return null;
    const c = this.cfg.barrendero, todo = this.basura().map(b => ({ ...b, m: enPiso(b) }));
    if (!todo.length) { const p = piso((this.rnd() - 0.5) * 200, ZX_BASURA); todo.push({ x: p.x, y: p.y, tipo: null, m: enPiso(p) }); } // a mano y sin basura: barre un poco igual
    const costo = (a, b) => a.carril === b.carril ? Math.abs(a.Z - b.Z) + Math.abs(a.X - b.X) : Math.abs(a.Z - ZX_BASURA) + Math.abs(b.Z - ZX_BASURA) + Math.abs(a.X - b.X);
    const orden = [], quedan = [...todo]; let pos = enPiso(ENTRADA);
    while (quedan.length) { let j = 0; for (let i = 1; i < quedan.length; i++) if (costo(pos, quedan[i].m) < costo(pos, quedan[j].m)) j = i; pos = quedan[j].m; orden.push(quedan.splice(j, 1)[0]); }
    // el camino entero: un tramo por parada (con su pausa para barrer) y el de vuelta a la puerta
    const t0 = now + 400, pts = [], cum = [], pausas = []; let prev = enPiso(ENTRADA), acc = 0;
    for (const b of [...orden, null]) {
      const para = b ? enPiso({ x: b.x - 7.2 * kAt(b.y), y: b.y }) : null; // se para a la izquierda: la escoba (a su derecha) cae sobre la basura
      if (para) para.carril = b.m.carril;
      const r = tiempos(camino(prev, para || enPiso(ENTRADA)), c.vel);
      for (let i = pts.length ? 1 : 0; i < r.pts.length; i++) { pts.push(r.pts[i]); cum.push(acc + r.cum[i]); }
      acc = cum[cum.length - 1];
      if (b) { b.at = acc; pausas.push({ at: acc, ms: c.barreMs, tipo: 'barre', x: b.x, y: b.y }); prev = para; }
    }
    const tot = acc + pausas.length * c.barreMs;
    const inst = this._start('barrendero', [], now, t0 + tot - now, false);
    const w = { inst, id: -1, barre: true, pts, cum, t0, pausas, end: t0 + tot, variant: Math.floor(this.rnd() * VARIANTS), monton: [] };
    inst.w = w; inst.total = orden.filter(b => b.tipo).length;
    this.walkers.push(w);
    this.cue('entra', -1);
    this._bubble(inst, { walker: w }, '¡UH UH!', t0 + 600, t0 + 1700);
    this._log(now, inst.total ? `Hay mucha basura en el piso (${inst.total} cosas): viene el mono barrendero` : 'Viene el mono barrendero', inst.total ? `Barrendero: ${inst.total} cosas` : 'Viene el barrendero');
    orden.forEach((b, i) => {
      const tb = t0 + b.at + i * c.barreMs; // llega y barre
      this._at(tb, inst, () => this.cue('barrer', -1));
      this._at(tb + c.barreMs * 0.6, inst, t => { if (b.tipo) { this._quitarBasura(b); w.monton.push(b.tipo); } });
    });
    if (inst.total) { const tu = t0 + orden[orden.length - 1].at + orden.length * c.barreMs; this._at(tu, inst, t => this._bubble(inst, { walker: w }, '¡UH AH!', t, t + 1100)); } // terminó: contento
    this._at(t0 + tot, inst, t => { this._log(t, `El barrendero se llevó ${w.monton.length} cosas del piso`, `Barrendero: limpio (${w.monton.length})`); this._end(inst, t); });
    return inst;
  }

  // ---- F18b: los reclutadores de la granja pasean por la sala (DISENO §10.1) ----
  // Un paseo: entra por la puerta, va a cada parada (con su pausa) y vuelve a la puerta. paradas: [{ a: punto del
  // mundo, ms, ...datos de la pausa }]. Devuelve el caminante (id −1: no ocupa ningún lugar de la sala).
  _paseo(inst, recluta, paradas, vel, t0) {
    const pts = [], cum = [], pausas = []; let prev = enPiso(ENTRADA), acc = 0;
    for (const q of [...paradas, null]) {
      const r = tiempos(camino(prev, q ? q.a : enPiso(ENTRADA)), vel);
      for (let i = pts.length ? 1 : 0; i < r.pts.length; i++) { pts.push(r.pts[i]); cum.push(acc + r.cum[i]); }
      acc = cum[cum.length - 1];
      if (q) { const { a, ...pausa } = q; pausas.push({ at: acc, tipo: 'parado', ...pausa }); prev = a; }
    }
    const w = { inst, id: -1, variant: 0, recluta, pts, cum, t0, pausas, end: t0 + acc + pausas.reduce((s, q) => s + q.ms, 0) };
    inst.w = w; inst.end = w.end; this.walkers.push(w);
    // la comitiva, en fila detrás (cada uno con su paso al ritmo del que sigue: ritmo, para que no patine)
    const R = this.cfg.reclutas, gms = R.gap / (vel / U) * 1000;
    inst.comitiva = (R[recluta]?.comitiva || []).map(([r, fila, dx]) => {
      const f = { inst, id: -1, variant: 0, recluta: r, sigue: w, g: gms * fila, dx, ritmo: vel / (R.velPropia[r] || vel), pts, cum, t0, pausas: [], end: w.end };
      this.walkers.push(f); return f;
    });
    this._at(w.end, inst, t => this._end(inst, t));
    return w;
  }
  // Capataz: va hasta un mono (de las filas de adelante, que se vea), se para atrás de él y lo vigila con la vara. El mono
  // sigue tecleando (no se le toca el ritmo: solo se pone nervioso).
  _capataz(now, { id } = {}) {
    if (this.activo('capataz') || this.activo('apagon')) return null;
    id = this._libre(now, id, s => s.k >= 1.4); if (id == null) return null;
    const c = this.cfg.reclutas.capataz, s = this.slots[id], t0 = now + 300;
    const inst = this._start('capataz', [], now, Infinity, false); inst.mono = id;
    const w = this._paseo(inst, 'capataz', [{ a: enParada(s), ms: c.anotaMs, x: s.ax, y: s.ay }], c.vel, t0), q = w.pausas[0], tq = t0 + q.at;
    this.cue('entra', -1);
    this._at(tq, inst, t => {
      this._bubble(inst, { walker: w }, '¡HM HM!', t + 300, t + 1500); this._bubble(inst, id, '¡IH!', t + 1000, t + 1900);
      for (const o of this.slots) { // los de alrededor se hacen los apurados (x1: es de mentira; el número no cambia)
        if (Math.abs(o.wx - s.wx) > c.apuro.x || Math.abs(o.wz - s.wz) > c.apuro.z || (o.id !== id && this.ocupado(o.id, t))) continue;
        this._mod(inst, o.id, { type: 'apuro', rateMul: 1, from: t + 500, until: t + 500 + c.apuroMs, now: t });
      }
    });
    this._log(now, `Pasa el capataz y vigila al ${mono(id)}`, `Capataz: vigila a #${id + 1}`);
    return inst;
  }
  // Mayordomo: recorre un pasillo hasta una fila del medio, con el bastón de puño dorado, asiente mirando la fila y se va.
  _mayordomo(now) {
    if (this.activo('mayordomo') || this.activo('apagon')) return null;
    const c = this.cfg.reclutas.mayordomo, carril = this._pick(CARRILES.filter(x => Math.abs(x) <= 141)), fila = Math.floor(this._u(c.filas)), Z = zFila(fila);
    const inst = this._start('mayordomo', [], now, Infinity, false), t0 = now + 300;
    const w = this._paseo(inst, 'mayordomo', [{ a: { X: carril, Z, carril }, ms: c.reverenciaMs }], c.vel, t0), tl = t0 + w.pausas[0].at;
    this.cue('entra', -1);
    this._at(tl, inst, t => { // la fila se endereza (no teclea) mientras él la mira
      for (const o of this.slots) {
        if (o.fila !== fila || Math.abs(o.wx - carril) > c.erguido || this.ocupado(o.id, t)) continue;
        inst.ids.push(o.id); this.taken.add(o.id);
        this._mod(inst, o.id, { type: 'erguido', rateMul: 0, from: t + 200, until: t + c.reverenciaMs, now: t });
        this._at(t + c.reverenciaMs, inst, () => { this.taken.delete(o.id); inst.ids = inst.ids.filter(x => x !== o.id); });
      }
    });
    this._at(tl + 1800, inst, t => this._bubble(inst, { walker: w }, '¡HMM!', t, t + 1100));
    this._log(now, 'Pasa el mayordomo con dos capataces: la fila se endereza', 'Pasa el mayordomo');
    return inst;
  }
  // Virrey: entra lento por el pasillo del medio hasta la fila del medio con su comitiva, saluda y vuelve. Toda la sala
  // se para y aplaude cuando llega a su fila (un poco antes; los de más al fondo, cuando llega a su parada) y sigue de pie
  // hasta que termina de saludar; no teclean mientras aplauden (modificador 'virrey'). El jefe, si está libre, sale
  // cuando él entra, lo espera al costado una fila más atrás y le hace una reverencia (herramientas.js: Jefe, visita
  // 'virrey'; acá: virreyPendiente / jefeSaleVirrey).
  _virrey(now) {
    if (this.activo('virrey') || this.activo('apagon')) return null;
    const c = this.cfg.reclutas.virrey, Z = zFila(c.fila), t0 = now + 300;
    const inst = this._start('virrey', [], now, Infinity, true);
    const w = this._paseo(inst, 'virrey', [{ a: { X: 0, Z, carril: 0 }, ms: c.saludoMs }], c.vel, t0), ida = w.pausas[0].at;
    this.cue('entra', -1);
    // cuándo pasa por cada Z (camino de ida)
    const zs = w.pts.map(p => mundo(p).Z), cuando = z => { for (let i = 0; i < zs.length && w.cum[i] <= ida; i++) if (zs[i] >= z) return w.cum[i]; return ida; };
    let sono = -Infinity, n = 0;
    for (const s of this.slots) {
      const t = t0 + cuando(s.wz) - c.antes;
      this._at(t, inst, tt => {
        if (this.ocupado(s.id, tt)) return;
        const fin = Math.max(tt + this._u(c.aplaudeMs), t0 + ida + c.saludoMs + this.rnd() * c.sentarseMs); // de pie hasta que termina de saludar
        inst.ids.push(s.id); this.taken.add(s.id);
        this._mod(inst, s.id, { type: 'virrey', rateMul: 0, from: tt, until: fin, now: tt });
        if (this.rnd() < c.pGlobo) this._bubble(inst, s.id, this._pick(['¡UH UH!', '¡AH AH!', '¡IIH!']), tt + 200, tt + 1300);
        if (tt - sono > 700) { sono = tt; this.cue('aplauso', s.id); }
        this._at(fin, inst, () => { this.taken.delete(s.id); inst.ids = inst.ids.filter(x => x !== s.id); }); // vuelve a su lugar (libre para otros eventos)
      });
      n++;
    }
    this._at(t0 + ida + 600, inst, t => this._bubble(inst, { walker: w }, '¡OOH OOH!', t, t + 1500));
    inst.jefe = { punto: { X: c.jefeX, Z: zFila(c.fila + 1), carril: 0 }, sale: t0, llega: t0 + ida - c.jefeAntes, hasta: t0 + ida + c.saludoMs, fin: w.end, salio: false, reverenciaMs: c.reverenciaMs };
    this._log(now, `Pasa el virrey con su comitiva: toda la sala (${n} monos) se para a aplaudirlo`, 'Pasa el virrey');
    return inst;
  }

  // El jefe pregunta si tiene que ir a recibir al virrey (una vez por paseo) y avisa cuando sale (o que no llega).
  virreyPendiente() { const i = this.activos.find(x => x.name === 'virrey' && x.jefe && !x.jefe.salio); return i ? i.jefe : null; }
  jefeSaleVirrey(q, now, va = true) { q.salio = true; q.va = va; if (va) this._log(now, 'El jefe sale a recibir al virrey', 'Jefe: recibe al virrey'); }

  // ---- 10. Quijote (F11, D37) ----
  // Un mono libre (filas de adelante) teclea el comienzo del Quijote, exacto, a ~3 teclas/s: letras forzadas del motor
  // (no al azar: fuera de la estadística). 2–4 vecinos se dan vuelta a mirar y no teclean. El jefe sale con anticipación
  // (herramientas.js: Jefe) para llegar justo en la letra del corte (40–60 % del texto): globo «¡UH UH! ¡AH AH!», carraspeo,
  // se lo lleva a la salida y al rato entra un mono con otro pelaje que se sienta en el mismo lugar.
  // opts: id (quién escribe), corte (cuántas letras alcanza a escribir). No sale con el jefe en escena ni en un apagón.
  _quijote(now, { id, corte, via } = {}) {
    if (!this.hayJefe || this.activo('quijote') || this.activo('apagon') || this.getBoss()) return null; // sin jefe no hay quién lo eche
    id = this._libre(now, id, s => s.k >= 1.6); if (id == null) return null;
    const c = this.cfg.quijote, L = c.texto.length, a = Math.ceil(c.corte[0] * L), b = Math.floor(c.corte[1] * L);
    const kc = corte != null ? Math.max(1, Math.min(L - 1, Math.round(corte))) : a + Math.floor(this.rnd() * (b - a + 1));
    const inst = this._start('quijote', [id], now, Infinity);
    Object.assign(inst, { escritor: id, kc, L, fase: 'escribe', mirones: new Map(), variante0: this.slots[id].variant });
    inst.tagQ = this._mod(inst, id, { type: 'quijote', rateMul: 0, from: now, until: Infinity }).tag;
    inst.ts = this.engine.forzar(id, c.texto.slice(0, kc), { from: now, rate: c.rate, jitter: c.jitter });
    inst.tCorte = inst.ts[kc - 1];
    // los vecinos más cercanos que estén libres se dan vuelta a mirar (cada uno cuando se da cuenta)
    const nv = c.vecinos[0] + Math.floor(this.rnd() * (c.vecinos[1] - c.vecinos[0] + 1));
    for (const v of this.vec[id]) {
      if (inst.mirones.size >= nv) break;
      if (this.ocupado(v, now)) continue;
      const t = now + this._u(c.mirarMs);
      inst.ids.push(v); this.taken.add(v);
      inst.mirones.set(v, this._mod(inst, v, { type: 'mirar', rateMul: 0, from: t, until: Infinity, now }).tag);
      this._bubble(inst, v, this._pick(['¡UH?', '¡OOH!', '¿UH UH?']), t, t + 1200);
    }
    // quién lo corta: el jefe, o un compañero que lo frena y va a avisarle (si hay alguno mirando)
    inst.via = inst.mirones.size && (via === 'companero' || (via == null && this.rnd() < c.pCompanero)) ? 'companero' : 'jefe';
    this._log(now, `${mono(id)} escribe sin errores el comienzo del Quijote`, `#${id + 1} escribe el Quijote`);
    this.cue('quijote', id);
    if (inst.via === 'companero') this._at(inst.tCorte, inst, t => this._frenarQuijote(inst, t));
    return inst;
  }
  // Para el jefe: a quién tiene que ir a cortar y para cuándo ({ id, tCorte }), o null.
  // aviso: true si lo frena un compañero (el jefe sale recién cuando le avisan: avisadoEn).
  quijotePendiente() {
    const i = this.activo('quijote');
    return i && (i.fase === 'escribe' || i.fase === 'frenado') ? { id: i.escritor, tCorte: i.tCorte, aviso: i.via === 'companero', avisadoEn: i.avisadoEn ?? null } : null;
  }
  // Para la pantalla grande: lo que lleva escrito del Quijote, mientras el mono sigue en la sala (o null).
  quijotePantalla() {
    const i = this.activo('quijote');
    if (!i || !['escribe', 'frenado', 'pillado', 'sale'].includes(i.fase)) return null;
    const k = this.quijoteLetras(i);
    return { autor: i.escritor, k, L: i.L, texto: this.cfg.quijote.texto.slice(0, k), fase: i.fase, via: i.via, avisador: i.avisador ?? null };
  }
  quijoteActivo(id) { const i = this.activo('quijote'); return !!i && i.escritor === id && (i.fase === 'escribe' || i.fase === 'frenado'); }
  // Letras del Quijote que lleva escritas (en vivo).
  quijoteLetras(inst) {
    if (inst.cortado != null) return inst.cortado;
    let k = 0; while (k < inst.ts.length && inst.ts[k] <= this.last) k++;
    return Math.min(k, this.engine.forzadas(inst.escritor)?.tecleadas ?? k);
  }
  // El jefe llegó al escritorio: corta la cola en este instante, globo y carraspeo ("ahem").
  jefeLlegaQuijote(id, now = this.last) {
    const inst = this.activo('quijote');
    if (!inst || inst.escritor !== id || (inst.fase !== 'escribe' && inst.fase !== 'frenado')) return false;
    if (inst.fase === 'escribe') this._cortarQuijote(inst, now); else inst.fase = 'pillado'; // si lo frenó un compañero, ya está cortado
    this._bubble(inst, 'jefe', GLOBO_JEFE_QUIJOTE, now, now + this.cfg.quijote.pausaMs + 600, 'grito', true);
    this.cue('ahem', id);
    this._log(now, inst.via === 'companero' ? `El jefe llegó al ${mono(id)} (lo frenaron en la letra ${inst.cortado} de ${inst.L}) (no es al azar)`
      : `El jefe cortó al ${mono(id)} en la letra ${inst.cortado} de ${inst.L} (no es al azar)`, 'El jefe lo corta: no es azar');
    return true;
  }
  _cortarQuijote(inst, now) {
    const id = inst.escritor;
    inst.fase = 'pillado'; inst.tLlega = now;
    this.engine.soltar(id, now);
    let k = 0; while (k < inst.ts.length && inst.ts[k] <= now) k++;
    inst.cortado = k; // letras que alcanzó a escribir (las de instante ≤ now salen igual)
    this.engine.removeModifiers(id, { tag: inst.tagQ });
    inst.tagS = this._mod(inst, id, { type: 'susto', rateMul: 0, from: now, until: Infinity }).tag;
  }
  // El jefe arranca hacia la salida con el mono (r: su ruta { pts, cum, t0 }); el mono va detrás, al mismo paso.
  quijoteSeVa(id, r, now = this.last) {
    const inst = this.activo('quijote');
    if (!inst || inst.escritor !== id || inst.fase !== 'pillado') return false;
    inst.fase = 'sale';
    this.engine.removeModifiers(id, { tag: inst.tagS });
    this._mod(inst, id, { type: 'caminar', rateMul: 0, from: now, until: Infinity });
    // los que miraban vuelven a teclear
    for (const [v, tag] of inst.mirones) { this.engine.removeModifiers(v, { tag }); this.taken.delete(v); }
    inst.ids = inst.ids.filter(x => !inst.mirones.has(x));
    this.bubbles = this.bubbles.filter(b => !(b.inst === inst && inst.mirones.has(b.who)));
    this.echarMono(inst, id, r, now, this.cfg.quijote.vel);
    this._log(now, `El jefe echa al ${mono(id)} de la sala (no llegó a terminar el Quijote)`, `El jefe echa a #${id + 1}`);
    return true;
  }
  // Un compañero (el que mira más cerca) lo delata en la letra del corte con sonidos de mono. Después corre a la puerta
  // «¡JEFE!», le avisa y vuelve a su lugar; el jefe sale de la puerta recién entonces (herramientas.js: _quijoteYa).
  _frenarQuijote(inst, t) {
    if (inst.fase !== 'escribe') return;
    const id = inst.escritor, c = this.cfg.quijote;
    this._cortarQuijote(inst, t); inst.fase = 'frenado';
    const [v, tag] = [...inst.mirones][0];
    inst.mirones.delete(v); inst.avisador = v;
    this.engine.removeModifiers(v, { tag });
    this.bubbles = this.bubbles.filter(b => !(b.inst === inst && b.who === v));
    this._bubble(inst, v, '¡UH UH AH AH!', t, t + 900, 'grito');
    this.cue('uhuh', v); // delata al mono: sonidos de mono
    this._log(t, `${mono(v)} delató al ${mono(id)} en la letra ${inst.cortado} de ${inst.L} y fue a avisarle al jefe`, `#${v + 1} frena a #${id + 1}`);
    const s = this.slots[v], t0 = t + 900, r = caminar(enLugar(s), enPiso(ENTRADA), t0, c.velAviso), ida = r.cum[r.cum.length - 1];
    const w = { inst, id: v, pts: r.pts, cum: r.cum, t0, fallAt: t0 + ida, fallEnd: t0 + ida + c.avisoMs, end: t0 + 2 * ida + c.avisoMs, aviso: true };
    this._mod(inst, v, { type: 'caminar', rateMul: 0, from: t, until: Infinity });
    this.walkers.push(w);
    this._at(t0, inst, tt => { this._bubble(inst, { walker: w }, '¡UH UH! ¡AH AH!', tt, tt + 2200, 'grito'); this.cue('levantarse', v); });
    this._at(t0 + 1200, inst, () => this.cue('uhuh', v)); // sigue llamando mientras corre
    this._at(t0 + ida, inst, () => this.cue('uhuh', v));  // en la puerta, al jefe
    this._at(w.fallAt, inst, tt => { inst.avisadoEn = tt; this._log(tt, `${mono(v)} le avisó al jefe`, `#${v + 1} avisa al jefe`); });
    this._at(w.end, inst, tt => { // vuelve a sentarse y teclea al azar otra vez
      this.walkers = this.walkers.filter(x => x !== w);
      this.engine.removeModifiers(v, { type: 'caminar' }); this.taken.delete(v); inst.ids = inst.ids.filter(x => x !== v);
    });
  }
  // ---- F12 (D54): echar a un mono y que entre otro con otro pelaje (lo usan el Quijote y el resbalón del jefe) ----
  // El jefe arranca hacia la salida por la ruta r ({ pts, cum, t0 }) y el mono id va detrás, al mismo paso (vel: px/s a
  // escala 1 hasta alcanzar la ruta). Al salir, a los esperaNuevoMs entra uno con otro pelaje y se sienta en su lugar;
  // ahí termina inst. Sus cáscaras del piso quedan sin dueño (el que las tiró ya no está).
  echarMono(inst, id, r, now = this.last, vel = this.cfg.quijote.vel) {
    const s = this.slots[id], a = caminar(enLugar(s), enPiso(r.pts[0]), 0, vel), dt0 = a.cum[a.cum.length - 1];
    const pts = [...a.pts, ...r.pts.slice(1)], cum = [...a.cum];
    for (let i = 1; i < r.pts.length; i++) cum.push(dt0 + r.cum[i] - r.cum[0]);
    inst.echado = id; if (inst.variante0 == null) inst.variante0 = s.variant;
    const w = { inst, id, pts, cum, t0: r.t0 ?? now, fallAt: Infinity, fallEnd: Infinity, end: (r.t0 ?? now) + cum[cum.length - 1], variant: s.variant, quijote: 'sale' };
    this.walkers.push(w);
    for (const p of this.getPeels()) if (p.dueno === id) p.dueno = null;
    this._at(w.end, inst, t => this._monoFuera(inst, w, t));
    return w;
  }
  _monoFuera(inst, w, t) {
    this.walkers = this.walkers.filter(x => x !== w);
    inst.fase = 'espera';
    this._at(t + this._u(this.cfg.quijote.esperaNuevoMs), inst, tt => this._monoEntra(inst, tt));
  }
  // Entra un mono con otro pelaje desde la salida y camina hasta el escritorio vacío.
  _monoEntra(inst, t) {
    const id = inst.echado, s = this.slots[id];
    let nv = Math.floor(this.rnd() * (VARIANTS - 1)); if (nv >= inst.variante0) nv++;
    inst.fase = 'entra'; inst.variante = nv;
    const r = caminar(enPiso(ENTRADA), enLugar(s), t, this.cfg.quijote.velNuevo);
    const w = { inst, id, pts: r.pts, cum: r.cum, t0: t, fallAt: Infinity, fallEnd: Infinity, end: t + r.cum[r.cum.length - 1], variant: nv, quijote: 'entra' };
    this.walkers.push(w);
    this.cue('entra', id);
    this._at(w.end, inst, tt => this._monoSienta(inst, tt));
  }
  _monoSienta(inst, t) {
    const id = inst.echado;
    this.slots[id].variant = inst.variante; // el lugar queda con el pelaje nuevo
    // el ×0 de «fuera» vence justo ahora (en el motor): quitarlo lo cortaba con el reloj del cuadro anterior y se colaba una letra
    for (const x of this.engine.monkeys[id].mods) if (x.type === 'caminar' && x.until > t) this.engine.addModifier(id, { type: x.type, tag: x.tag, rateMul: x.rateMul, from: x.from, until: t, now: t });
    this._end(inst, t);
    this._bubble(null, id, '¡UH AH!', t, t + 1300, 'normal', true);
    this._log(t, `Entró un mono nuevo y se sentó en el lugar #${id + 1}: teclea al azar, como todos`, `Mono nuevo en el lugar #${id + 1}`);
    this.cue('sentarse', id);
    this.onPelaje(id, inst.variante);
  }

  // ---- F12: cáscaras con dueño (D54: lo pueden usar otros eventos) ----
  // Quién tiró la cáscara (id del mono) o null.
  duenoDe(peel) { return peel && Number.isInteger(peel.dueno) && peel.dueno >= 0 ? peel.dueno : null; }
  // Las cáscaras del piso que tienen dueño.
  cascarasConDueno() { return this.getPeels().filter(p => this.duenoDe(p) != null); }
  // El mono está sentado en su lugar (no camina, no se lo llevaron, no come) y no está en otro evento (salvo el antojo,
  // que después de comer solo lo deja tecleando más rápido).
  enSuLugar(id, now = this.last) {
    if (id == null || !this.slots[id] || this.walkers.some(w => w.id === id)) return false;
    if (this.engine.monkeys[id].mods.some(x => x.until > now && x.from <= now + 1 && FUERA.has(x.type))) return false;
    return !this.taken.has(id) || this.activos.every(i => !i.ids.includes(id) || (i.name === 'antojo' && !this.engine.monkeys[id].mods.some(x => x.type === 'comer' && x.until > now)));
  }
  // Lo saca de los eventos en que esté (solo el antojo, por enSuLugar): el efecto que tenga (la banana ×2) sigue hasta vencer.
  _sacarDeEventos(id, now = this.last) {
    for (const i of [...this.activos]) if (i.ids.includes(id)) { i.mods = i.mods.filter(m => m.id !== id); this._end(i, now); }
  }
  // Le saca todos los efectos (banana, molestar…; el del jefe cerca queda) y no teclea: se va.
  _vaciarMods(inst, id, now) {
    for (const x of [...this.engine.monkeys[id].mods]) if (x.type !== 'jefe') this.engine.removeModifiers(id, { tag: x.tag });
  }

  // ---- F12: el jefe se resbala con una cáscara y echa al que la tiró ----
  // Sale solo si hay jefe fuera de escena (sale de la puerta: herramientas.js, Jefe._moverResbalon), sin Quijote ni apagón,
  // y una cáscara con dueño cuyo dueño esté en su lugar. opts: id (el dueño), peel (la cáscara), preparar (a mano: si no hay
  // ninguna, un mono come una banana y tira la cáscara, y el jefe sale cuando cae).
  _resbalonJefe(now, { id = null, peel = null, preparar = false } = {}) {
    if (!this.hayJefe || this.activo('resbalonJefe') || this.activo('quijote') || this.activo('apagon') || this.getBoss()) return null;
    const cand = this.cascarasConDueno().filter(p => !p.reservada && seVe(p) && (peel == null || p === peel) && (id == null || p.dueno === id) && this.enSuLugar(p.dueno, now));
    if (!cand.length) return preparar ? this._prepararResbalonJefe(now, id) : null;
    peel = cand.reduce((a, b) => (b.y > a.y ? b : a)); id = peel.dueno; // la más cercana a la cámara: al jefe en el piso no lo tapa nadie
    this._sacarDeEventos(id, now);
    const inst = this._start('resbalonJefe', [id], now, Infinity);
    Object.assign(inst, { peel, dueno: id, fase: 'viene', variante0: this.slots[id].variant, pie: { x: peel.x + 3.5 * peel.k, y: peel.y + 1.5 * peel.k } });
    peel.reservada = inst;
    this._log(now, `El jefe sale de la oficina... y en el piso hay una cáscara que tiró el ${mono(id)}`, `Jefe: cascara de #${id + 1} en el piso`);
    this._at(now + this.cfg.resbalonJefe.topeMs, inst, t => { if (inst.fase === 'viene') this._cancelarResbalonJefe(inst, t); });
    return inst;
  }
  // A mano y sin cáscaras con dueño: un mono de adelante come una banana y la tira; el evento sale cuando cae.
  _prepararResbalonJefe(now, id) {
    id = this._libre(now, id, s => s.k >= 2.1 && seVe(piso(s.wx - s.mira * 18, s.wz), 0)); if (id == null) return null; // de las dos primeras filas: que la tire donde se vea
    const inst = this._antojo(now, { id }); if (!inst) return null;
    const t1 = now + BANANA.eatMs + 1800, intentar = t => {
      const p = this.cascarasConDueno().find(p => p.dueno === id && !p.reservada);
      if (p) this._resbalonJefe(t, { peel: p }); else if (t < t1 + 4000) this._at(t + 300, null, intentar);
    };
    this._at(t1, null, intentar);
    return inst;
  }
  _cancelarResbalonJefe(inst, t) {
    if (inst.peel?.reservada === inst) inst.peel.reservada = null;
    this._end(inst, t);
  }
  // Para el jefe: adónde ir a resbalarse ({ id: el dueño, punto: los pies de la cáscara }), o null.
  resbalonPendiente() { const i = this.activo('resbalonJefe'); return i && i.fase === 'viene' ? { id: i.dueno, punto: { ...i.pie } } : null; }
  resbalonEnCurso() { return this.activo('resbalonJefe'); }
  jefeSaleResbalon(now = this.last) { const i = this.activo('resbalonJefe'); if (i && i.fase === 'viene') { i.fase = 'camina'; i.sale = now; } return !!i; }
  // La pisó: la cáscara desaparece, se cae (golpe y chirrido) y los vecinos se ríen.
  jefePisaCascara(now = this.last) {
    const inst = this.activo('resbalonJefe'); if (!inst || inst.fase !== 'camina') return false;
    const c = this.cfg.resbalonJefe, id = inst.dueno;
    inst.fase = 'cae'; inst.cae = now;
    if (this.getPeels().includes(inst.peel)) this.removePeel(inst.peel);
    inst.peel.reservada = null;
    this._bubble(inst, 'jefe', '¡UUUH!', now, now + 1300, 'golpe', true);
    this.cue('resbalon', 'jefe');
    this._log(now, `¡El jefe se resbaló con la cáscara del ${mono(id)}!`, `El jefe se resbalo: cascara de #${id + 1}`);
    // los que están cerca de la cáscara se ríen (un momento, sin dejar de teclear)
    const P = enPiso(inst.pie), cerca = this.slots.filter(s => s.id !== id && !this.ocupado(s.id, now)).map(s => ({ id: s.id, d: Math.hypot(s.wx - P.X, s.wz - P.Z) })).sort((a, b) => a.d - b.d); // en el mundo
    const n = Math.round(this._u([c.rien[0], c.rien[1] + 0.99]) - 0.49);
    cerca.slice(0, n).forEach(({ id: v }, k) => this._at(now + 500 + k * 250, inst, tt => this._bubble(inst, v, '¡JI JI JI!', tt, tt + 1300)));
    return true;
  }
  // Se levantó y ruge: la sala tiembla; el dueño de la cáscara se asusta (ya no teclea: sabe que viene por él).
  jefeRugeResbalon(now = this.last) {
    const inst = this.activo('resbalonJefe'); if (!inst || inst.fase !== 'cae') return false;
    const id = inst.dueno;
    inst.fase = 'ruge';
    this.rugido = now; this.cue('rugido', 'jefe');
    this._bubble(inst, 'jefe', this._pick(['¡GRRRAAAAH!', '¡UUAAARGH!', '¡GRRROOAAH!']), now, now + this.cfg.resbalonJefe.rugeMs, 'grito', true);
    this._vaciarMods(inst, id, now);
    inst.tagS = this._mod(inst, id, { type: 'susto', rateMul: 0, from: now, until: Infinity }).tag;
    this._bubble(inst, id, '¿UH?', now + 400, now + 1600);
    this._log(now, `El jefe se levantó furioso y va a buscar al ${mono(id)}`, `El jefe va por #${id + 1}`);
    return true;
  }
  // Llegó al lugar del dueño: «¡UH UH! ¡AH AH!» y carraspeo.
  jefeLlegaDueno(id, now = this.last) {
    const inst = this.activo('resbalonJefe'); if (!inst || inst.fase !== 'ruge' || inst.dueno !== id) return false;
    inst.fase = 'pillado';
    this._bubble(inst, 'jefe', GLOBO_JEFE_QUIJOTE, now, now + this.cfg.resbalonJefe.pausaMs + 600, 'grito', true);
    this.cue('ahem', id);
    return true;
  }
  // Se lo lleva a la salida (r: la ruta del jefe); entra otro con otro pelaje.
  jefeEchaDueno(id, r, now = this.last) {
    const inst = this.activo('resbalonJefe'); if (!inst || inst.fase !== 'pillado' || inst.dueno !== id) return false;
    inst.fase = 'sale';
    this.engine.removeModifiers(id, { tag: inst.tagS });
    this._mod(inst, id, { type: 'caminar', rateMul: 0, from: now, until: Infinity });
    this.echarMono(inst, id, r, now, this.cfg.quijote.vel);
    this._log(now, `El jefe echa al ${mono(id)} de la sala (por tirar la cáscara)`, `El jefe echa a #${id + 1}`);
    return true;
  }

  // ---- 16. Desmayo y rescate ----
  // opts: id, via ('molestar': lo molestaron demasiado; si no, al azar), torpe (true / 'cascara' / 'mesa' / false: si no, al azar).
  _desmayo(now, { id, via = null, torpe = null } = {}) {
    if (this.activo('desmayo')) return null;
    if (via === 'molestar') { if (id == null || this.taken.has(id)) return null; this.engine.removeModifiers(id, { type: 'molestar' }); }
    else { id = this._libre(now, id); if (id == null) return null; }
    const c = this.cfg.desmayo, s = this.slots[id], tecla = this._pick([...'ABCDEFGHIJKLMNOPQRSTUVWXYZ']);
    const inst = this._start('desmayo', [id], now, Infinity);
    Object.assign(inst, { tecla, via, fase: 'desmayado', poses: new Map(), sirena: null });
    const fin = now + this._u(c.burstMs);
    this._mod(inst, id, { type: 'desmayo', rateMul: c.burstMul, weights: { [tecla]: 1 }, from: now, until: fin });
    inst.tagD = this._mod(inst, id, { type: 'desmayado', rateMul: 0, from: fin, until: Infinity, now }).tag;
    this._bubble(inst, id, '¡PUM!', now + 300, now + 1300, 'golpe');
    this.cue('desmayo', id);
    this._log(now, `${mono(id)} se desmayó sobre el teclado${via === 'molestar' ? ' (lo molestaron demasiado)' : ''}: escribe ${tecla.repeat(7)}`,
      `#${id + 1} se desmayo: ${tecla.repeat(5)}`);
    // los vecinos se paran o gritan; el jefe, si está, toca el silbato
    const n = Math.round(this._u(c.reaccionan)); let k = 0;
    for (const v of this.vec[id]) {
      if (k >= n) break; if (this.ocupado(v, now)) continue;
      const t1 = now + c.reaccionMs + k * 180, dur = this._u(c.reaccionDur); k++;
      inst.ids.push(v); this.taken.add(v);
      this._mod(inst, v, { type: 'juego', rateMul: 0, from: t1, until: t1 + dur, now });
      this._pone(inst, v, (v + k) % 2 ? 'gritar#1' : 'gritar#3', t1, t1 + dur);
      this._bubble(inst, v, this._pick(['¡UUH UUH!', '¡AAAH!', '¡UH UH AH AH!', '¡OOOH!']), t1, t1 + 1500, 'grito');
      this._at(t1, inst, () => this.cue('grito', v));
      this._at(t1 + dur, inst, () => { this.taken.delete(v); inst.ids = inst.ids.filter(x => x !== v); });
    }
    this._at(now + c.reaccionMs + 500, inst, t => {
      if (!this.getBoss()) return;
      this._bubble(inst, 'jefe', '¡FIIIP! ¡FIIIP!', t, t + 1600, 'grito');
      this.cue('silbato', null);
      this._log(t, 'El jefe tocó el silbato', 'El jefe toca el silbato');
    });
    // sirena (luces y sonido) y los médicos que entran corriendo por el pasillo con la camilla
    const tS = now + c.sirenaMs;
    this._at(tS, inst, t => { inst.sirena = { t0: t, t1: Infinity }; inst.nextSir = t; this._log(t, 'Suena la sirena: vienen los médicos', 'Sirena: vienen los medicos'); });
    inst.tick = t => { while (inst.sirena && t >= inst.nextSir && inst.nextSir < inst.sirena.t1) { this.cue('sirena', id); inst.nextSir += c.sirenaCadaMs; } };
    const tE = tS + 500, dest = enParada(s), r = caminar(enPiso(ENTRADA), dest, tE, c.vel), ida = r.cum[r.cum.length - 1];
    const w = { inst, id, rescate: true, carga: 'vacia', pts: r.pts, cum: r.cum, t0: tE, pausas: [], end: tE + ida + c.cargaMs, variant: s.variant };
    this._at(tE, inst, t => { this.walkers.push(w); inst.fase = 'vienen'; this._bubble(inst, { walker: w }, '¡IÚ IÚ!', t, t + 1600); });
    this._at(tE + ida, inst, t => { inst.fase = 'carga'; this._log(t, `Llegaron los médicos con la camilla al ${mono(id)}`, `Medicos en #${id + 1}`); });
    this._at(tE + ida + c.cargaMs * 0.45, inst, t => { // lo suben a la camilla: la silla queda vacía
      this.engine.removeModifiers(id, { tag: inst.tagD });
      inst.tagC = this._mod(inst, id, { type: 'caminar', rateMul: 0, from: t, until: Infinity }).tag;
      w.carga = 'llena'; this._bubble(inst, { walker: w }, '¡HNNG!', t, t + 1000);
      this.cue('camilla', id);
    });
    this._at(w.end, inst, t => this._rescateSale(inst, w, t, torpe));
    return inst;
  }
  // Se lo llevan por el mismo camino. Torpe: a mitad de camino se les cae la camilla (cáscara o mesa) y lo vuelven a cargar.
  _rescateSale(inst, w0, t, torpe) {
    const c = this.cfg.desmayo, id = inst.ids[0];
    this.walkers = this.walkers.filter(x => x !== w0);
    const r = caminar(enParada(this.slots[id]), enPiso(ENTRADA), t, c.vel), tot = r.cum[r.cum.length - 1];
    const tipo = torpe === false ? null : torpe === 'cascara' || torpe === 'mesa' ? torpe : (torpe || this.rnd() < c.pTorpe) ? (this.rnd() < 0.5 ? 'cascara' : 'mesa') : null;
    const w = { inst, id, rescate: true, carga: 'llena', pts: r.pts, cum: r.cum, t0: t, pausas: [], end: t + tot, variant: w0.variant };
    inst.fase = 'sale';
    this.walkers.push(w);
    this._bubble(inst, { walker: w }, '¡IÚ IÚ!', t + 200, t + 1800);
    this._log(t, `Los médicos se llevan al ${mono(id)} en la camilla`, `Se llevan a #${id + 1}`);
    if (tipo) {
      const at = tot * (0.3 + this.rnd() * 0.25), P = enCamino(r.pts, r.cum, at), tc = t + at;
      w.pausas.push({ at, ms: c.caeMs, tipo: 'cae' }); w.end += c.caeMs; w.torpe = tipo;
      let peel = null;
      if (tipo === 'cascara') { const k = kAt(P.y); peel = this.addPeel(Math.round(P.x - 3.5 * k), Math.round(P.y - 3 * k), k); }
      this._at(tc, inst, tt => {
        if (peel) this.removePeel(peel);
        this._bubble(inst, { walker: w }, tipo === 'cascara' ? '¡IIIH!' : '¡PUM!', tt, tt + 1200, 'golpe');
        this.cue(tipo === 'cascara' ? 'resbalon' : 'choque', id);
        this._log(tt, tipo === 'cascara' ? 'Un médico se resbaló con una cáscara: se les cayó la camilla' : 'Los médicos chocaron una mesa: se les cayó la camilla',
          tipo === 'cascara' ? 'Medico: cascara, cae la camilla' : 'Medicos: choque, cae la camilla');
      });
      this._at(tc + c.caeMs * 0.55, inst, tt => this._bubble(inst, { walker: w }, '¡UH UH! ¡AH!', tt, tt + 1100));
      this._at(tc + c.caeMs - 300, inst, tt => this.cue('camilla', id));
    }
    this._at(w.end, inst, tt => { // afuera: se apaga la sirena; la silla queda vacía un rato
      this.walkers = this.walkers.filter(x => x !== w);
      inst.sirena.t1 = tt; inst.fase = 'ausente';
      this._at(tt + this._u(c.ausenteMs), inst, t2 => this._desmayoVuelve(inst, t2));
    });
  }
  // Vuelve caminando con una venda en la cabeza, se sienta y sigue tecleando; la venda se la saca más tarde.
  _desmayoVuelve(inst, t) {
    const c = this.cfg.desmayo, id = inst.ids[0], s = this.slots[id], r = caminar(enPiso(ENTRADA), enLugar(s), t, c.velVuelta);
    const w = { inst, id, pts: r.pts, cum: r.cum, t0: t, fallAt: Infinity, fallEnd: Infinity, end: t + r.cum[r.cum.length - 1], venda: true };
    inst.fase = 'vuelve'; this.walkers.push(w);
    this.cue('entra', id);
    this._at(w.end, inst, tt => {
      this._end(inst, tt);
      const hasta = tt + this._u(c.vendaMs);
      this.vendas.set(id, { t0: tt, hasta });
      this._bubble(null, id, '¡UH AH!', tt, tt + 1300, 'normal', true);
      this.cue('sentarse', id);
      this._log(tt, `${mono(id)} volvió con una venda en la cabeza y sigue tecleando`, `#${id + 1} vuelve con venda`);
      this._at(hasta, null, t2 => {
        if (this.vendas.get(id)?.hasta !== hasta) return;
        this.vendas.delete(id);
        this._bubble(null, id, '¡AH AH!', t2, t2 + 1300, 'normal', true);
        this._log(t2, `${mono(id)} se sacó la venda: recuperado del todo`, `#${id + 1} se saca la venda`);
      });
    });
  }
  _pose_desmayo(inst, id, now) { return this._poseJuego(inst, id, now); }
  // Para la escena: intensidad de las luces de la sirena (0 apagadas → 1), con un fundido al prender y al apagar.
  sirena(now = this.last) {
    const i = this.activo('desmayo'); if (!i || !i.sirena) return 0;
    const { t0, t1 } = i.sirena; if (now < t0 || now >= t1 + 800) return 0;
    return Math.max(0, Math.min(1, (now - t0) / 500, (t1 + 800 - now) / 800));
  }

  // ---- cosas que vuelan y quedan en el piso (aviones, cubos, bollos) ----
  // Del mono `de` a la cabeza del mono `a` (id) o a un punto del piso ({ x, y, k }); al final cae al piso (piso: { x, y, k }).
  // ruta: solo el avión súper (vueloSuper), con su duración ruta.T.
  _vuela(inst, obj, de, a, t0, piso, golpe = null, ruta = null) {
    const sd = typeof de === 'number' ? this.slots[de] : null, pd = sd ? { x: sd.x + 8 * sd.k, y: sd.y + 4 * sd.k } : de;
    const sa = typeof a === 'number' ? this.slots[a] : null, pa = sa ? { x: sa.x + 8 * sa.k, y: sa.y + 4 * sa.k } : a;
    const d = Math.hypot(pa.x - pd.x, pa.y - pd.y);
    const t1 = t0 + (ruta ? ruta.T : 380 + d / this.cfg.avion.velVuelo * (obj === 'avion' ? 1 : 0.7)), t2 = t1 + (sa ? this.cfg.avion.caerMs : 0);
    const p = { inst: null, kind: 'vuela', obj, de, a, piso, t0, t1, t2, until: t2, ruta };
    this.props.push(p);
    if (golpe) this._at(t1, inst, golpe);
    const queda = obj === 'avionSuper' ? 'avion' : obj; // en el piso, el súper es un avión doblado más
    this._at(t2, null, () => { this.tirados.push({ obj: queda, ...piso }); if (this.tirados.length > MAX_TIRADOS) this.tirados.shift(); });
    return p;
  }
  // Un punto del piso cerca del mono id (en el pasillo de su lado, hacia donde mira o detrás).
  _pisoCerca(id, delante = 1) {
    const s = this.slots[id], X = s.wx != null ? s.wx + s.mira * delante * (6 + this.rnd() * 10) : null;
    if (X == null) { const y = s.y + 18 * s.k; return { x: s.x + 8 * s.k, y, k: kAt(y) }; }
    const p = piso(X, s.wz + (this.rnd() - 0.5) * 24); return { x: p.x, y: p.y, k: kAt(p.y) };
  }
  // Pose de un mono que está en uno de estos eventos (la escena la pide con poseDe): { a: animación, t | i }, o null.
  poseDe(id, now = this.last) {
    for (const i of this.activos) if (CON_POSE.has(i.name) && i.ids.includes(id)) return this['_pose_' + i.name](i, id, now);
    return null;
  }

  // ---- 12. Guerra de aviones de papel ----
  // nivel: grupito | media | sala (si no viene, al azar por peso): hasta dónde llega la guerra. super: el primer tiro es
  // el avión súper (para el botón de prueba; si no, sale solo de vez en cuando).
  _avion(now, { id, nivel, super: sup = false } = {}) {
    if (this.activo('avion')) return null;
    id = this._libre(now, id, s => s.k >= 1.6); if (id == null) return null;
    const c = this.cfg.avion, N = c.niveles;
    if (!N[nivel]) { let r = this.rnd() * Object.values(N).reduce((s, v) => s + v.peso, 0); nivel = Object.keys(N).find(k => (r -= N[k].peso) < 0) ?? 'grupito'; }
    const L = N[nivel], a = this._blanco(id, now, null, L); if (a == null) return null;
    const inst = this._start('avion', [], now, Infinity, false);
    Object.assign(inst, { nivel, L, fase: 'guerra', tiros: 0, max: Math.round(this._u(L.maxTiros)), jefeTras: Math.round(this._u(L.jefeTras)), tags: new Map(), lanza: new Map(), golpe: new Map(), espera: new Set(), primero: id,
      supers: 0, enAire: null, forzarSuper: sup, maxMonos: 0 });
    this._unir(inst, id, now); this._unir(inst, a, now);
    const de = nivel === 'sala' ? ' (va a ser de toda la sala)' : nivel === 'media' ? ' (va a ser de media sala)' : '';
    this._log(now, `${mono(id)} le tiró un avión de papel al #${a + 1}${de}`, `#${id + 1} tira un avion de papel`);
    this._tirar(inst, id, a, now);
    this._at(now + L.topeMs, inst, t => this._finGuerra(inst, t, false));
    return inst;
  }
  // A quién tirarle: en el grupito, un vecino cercano; en las guerras grandes, cualquiera dentro del radio del nivel
  // (en la de toda la sala, cualquiera: casi siempre cruza la sala). Libre o que ya esté en la guerra.
  _blanco(id, now, inst = null, L = inst?.L ?? this.cfg.avion.niveles.grupito) {
    const ok = v => v !== id && ((inst && inst.tags.has(v)) || !this.ocupado(v, now));
    if (!L.radio) { const cand = this.vec[id].filter(ok); return cand.length ? cand[Math.floor(this.rnd() * Math.min(cand.length, 5))] : null; }
    const s = this.slots[id], cand = this.slots.filter(o => ok(o.id) && distLugares(s, o) <= L.radio).map(o => o.id);
    return cand.length ? this._pick(cand) : this._blanco(id, now, inst, this.cfg.avion.niveles.grupito);
  }
  _unir(inst, id, t) {
    if (inst.tags.has(id)) return;
    inst.ids.push(id); this.taken.add(id);
    inst.tags.set(id, this._mod(inst, id, { type: 'avion', rateMul: 0, from: t, until: Infinity, now: t }).tag);
    inst.maxMonos = Math.max(inst.maxMonos, inst.tags.size);
  }
  _tirar(inst, de, a, t) {
    const c = this.cfg.avion;
    if (inst.done || inst.fase === 'cortada' || inst.tiros >= inst.max) { inst.espera.add(de); return; }
    inst.tiros++; inst.lanza.set(de, t); inst.espera.delete(de);
    if (inst.forzarSuper || (inst.supers < c.maxSuper && !inst.enAire && this.rnd() < c.pSuper)) this._tirarSuper(inst, de, t);
    else {
      if (this.rnd() < 0.35) this._bubble(inst, de, this._pick(['¡UH UH!', '¡JI JI!', '¡AH AH!']), t + 100, t + 1000);
      this._at(t + c.soltarMs, inst, tt => this.cue('tirar', de));
      const piso = this._pisoCerca(a, -1);
      this._vuela(inst, 'avion', de, a, t + c.soltarMs, piso, tt => this._pega(inst, de, a, tt));
    }
    if (inst.fase === 'guerra' && this.hayJefe && inst.tiros >= inst.jefeTras) { inst.fase = 'jefe'; this._log(t, 'Tanto ruido que el jefe se dio cuenta: viene para acá', 'El jefe oye la guerra'); }
  }
  // El avión súper: a alguien lejos (el tercio más lejano de la sala). Cruza la sala alto, dos loops, planea y baja.
  _tirarSuper(inst, de, t) {
    const c = this.cfg.avion, s0 = this.slots[de], t0 = t + c.soltarMs;
    inst.forzarSuper = false; inst.supers++;
    const lejos = this.slots.filter(o => o.id !== de && (inst.tags.has(o.id) || !this.ocupado(o.id, t))).sort((x, y) => distLugares(s0, y) - distLugares(s0, x));
    const a = lejos.length ? this._pick(lejos.slice(0, Math.ceil(lejos.length / 3))).id : this._otro(inst, de);
    const T = this._u(c.superMs), ruta = rutaSuper(this.rnd, T, s0), sa = this.slots[a];
    inst.enAire = { t0, t1: t0 + T, de, a };
    this._bubble(inst, de, '¡UH UH AH AH!', t + 100, t + 1300, 'grito');
    this._at(t0, inst, () => this.cue('avionSuper', de));
    this._log(t, `${mono(de)} tiró un avión súper: cruza la sala, da dos loops y planea`, `#${de + 1} tira un avion super`);
    this._vuela(inst, 'avionSuper', de, a, t0, this._pisoCerca(a, -1), tt => { inst.enAire = null; this._pega(inst, de, a, tt, true); }, ruta);
    // los que lo ven pasar se quedan con la boca abierta: cerca del segundo loop y mientras planea
    const A = { x: s0.x + 8 * s0.k, y: s0.y + 4 * s0.k, k: s0.k }, B = { x: sa.x + 8 * sa.k, y: sa.y + 4 * sa.k, k: sa.k }, vistos = new Set();
    for (const f of [0.42, 0.7]) {
      const p = vueloSuper(ruta, A, B, f), cerca = this.libres(t).filter(v => v !== a && !vistos.has(v))
        .sort((x, y) => Math.hypot(this.slots[x].x - p.x, (this.slots[x].y - p.y) * 0.6) - Math.hypot(this.slots[y].x - p.x, (this.slots[y].y - p.y) * 0.6)).slice(0, 6);
      for (let i = 0; i < 2 && cerca.length; i++) { const v = cerca.splice(Math.floor(this.rnd() * cerca.length), 1)[0]; vistos.add(v);
        this._bubble(inst, v, this._pick(['¡OOOH!', '¡OOOH!', '¡UUUH!']), t0 + f * T + i * 250, t0 + f * T + 1300 + i * 250, 'grito'); }
    }
  }
  // El avión le pega a `a`: se sobresalta y contesta; a veces se suman otros (vecinos de `a`, o de más lejos en las grandes).
  _pega(inst, de, a, t, sup = false) {
    if (inst.done) return;
    const c = this.cfg.avion, L = inst.L;
    inst.golpe.set(a, t);
    this._bubble(inst, a, sup ? '¡AAAH!' : this._pick(['¡UH!', '¡AAH!', '¡IIH!']), t, t + 900, sup || this.rnd() < 0.5 ? 'grito' : 'normal');
    this.cue('avionPega', a);
    if (inst.fase === 'cortada') return;
    this._unir(inst, a, t);
    let alguien = false;
    if (this.rnd() < c.pResponde) { alguien = true; this._at(t + this._u(c.pensarMs), inst, tt => this._tirar(inst, a, this.rnd() < 0.75 || inst.tags.size < 3 ? de : this._otro(inst, a), tt)); }
    if (this.rnd() < L.pSuma) {
      const n = 1 + Math.floor(this.rnd() * L.suman);
      for (let i = 0; i < n; i++) {
        const v = L.radio ? this._sumable(inst, a, t) : this.vec[a].find(x => !inst.tags.has(x) && !this.ocupado(x, t));
        if (v == null) break;
        alguien = true; this._unir(inst, v, t); this._bubble(inst, v, '¡UH UH AH AH!', t + 200 + i * 300, t + 1200 + i * 300, 'grito');
        this._log(t, `${mono(v)} se sumó a la guerra de aviones`, `#${v + 1} se suma a la guerra`);
        // en las grandes, el que se suma a veces le tira a alguien nuevo (así la guerra se desparrama por la sala)
        this._at(t + this._u(c.pensarMs) + 300 + i * 400, inst, tt => this._tirar(inst, v, L.radio && this.rnd() < 0.4 ? (this._blanco(v, tt, inst) ?? this._otro(inst, v)) : this._otro(inst, v), tt));
      }
    }
    if (!alguien) this._at(t + this._u(c.pensarMs), inst, tt => this._tirar(inst, de, a, tt)); // si nadie contesta, insiste el primero
    if (inst.tiros >= inst.max && (!this.hayJefe || inst.fase === 'guerra')) this._at(t + c.finSinJefeMs, inst, tt => this._finGuerra(inst, tt, false));
  }
  // Alguien libre que se suma: dentro del radio del nivel alrededor de `a` (en la de toda la sala, cualquiera).
  _sumable(inst, a, t) {
    const s = this.slots[a], cand = this.slots.filter(o => !inst.tags.has(o.id) && !this.ocupado(o.id, t) && distLugares(s, o) <= inst.L.radio).map(o => o.id);
    return cand.length ? this._pick(cand) : null;
  }
  _otro(inst, id) { const o = [...inst.tags.keys()].filter(x => x !== id); return o.length ? this._pick(o) : id; }
  // Para el jefe: a quién ir a retar ({ id }), o null.
  guerraPendiente() { const i = this.activo('avion'); return i && i.fase === 'jefe' ? { id: i.primero } : null; }
  // El jefe llegó: la corta, los reta a todos y vuelven a teclear.
  jefeCortaGuerra(id, now = this.last) {
    const inst = this.activo('avion'); if (!inst || inst.fase !== 'jefe') return false;
    inst.fase = 'cortada'; inst.cortadaEn = now;
    // rugido de gorila: la sala tiembla, todos se encogen del susto (no teclean) y después, callados, vuelven al teclado
    const reto = this.cfg.avion.retoMs;
    this.rugido = now; this.cue('rugido', 'jefe');
    this._bubble(inst, 'jefe', this._pick(['¡GRRRAAAAH!', '¡UUAAARGH!', '¡GRRROOAAH!']), now, now + reto, 'grito', true);
    for (const v of inst.tags.keys()) this._mod(inst, v, { type: 'susto', rateMul: 0, from: now, until: now + reto * 0.7 });
    for (const v of inst.tags.keys()) if (this.rnd() < 0.5) this._bubble(inst, v, 'uh...', now + reto * 0.7 + this.rnd() * 400, now + reto + 300);
    this._log(now, `El jefe cortó la guerra de aviones (${inst.tiros} aviones, ${inst.tags.size} monos)`, `El jefe corta la guerra: ${inst.tiros} aviones`);
    this._at(now + this.cfg.avion.retoMs, inst, t => this._finGuerra(inst, t, true));
    return true;
  }
  // Fin: vuelven a teclear y, como se divirtieron (los hayan retado o no), teclean más rápido un rato.
  _finGuerra(inst, t, jefe) {
    if (inst.done) return;
    if (!jefe && inst.fase === 'jefe' && t < inst.t0 + inst.L.topeMs) return; // el jefe ya viene: esperan
    if (!jefe && inst.enAire && t < inst.enAire.t1) { this._at(inst.enAire.t1 + 600, inst, tt => this._finGuerra(inst, tt, false)); return; } // miran al súper hasta que baja
    const c = this.cfg.avion, dur = this._u(c.divertidoMs);
    for (const [v, tag] of inst.tags) {
      this.engine.removeModifiers(v, { tag }); this.taken.delete(v);
      this.engine.addModifier(v, { type: 'divertido', rateMul: c.divertidoMul, from: t, until: t + dur, tag: 'divertido:' + v, now: t });
    }
    inst.mods = []; inst.divertidoHasta = t + dur;
    this._end(inst, t);
    const s = Math.round(dur / 1000);
    if (!jefe) this._log(t, `Terminó la guerra de aviones: ${inst.tiros} aviones, ${inst.tags.size} monos; contentos, teclean más rápido ${s} s`, `Fin de la guerra: ${inst.tiros} aviones`);
    else this._log(t, `Los ${inst.tags.size} de la guerra vuelven a teclear; se divirtieron y van más rápido ${s} s`, `Contentos: más rápido ${s} s`);
  }
  _pose_avion(inst, id, now) {
    const tl = inst.lanza.get(id), tg = inst.golpe.get(id), c = this.cfg.avion;
    if (tl != null && now - tl < c.tirarMs) return { a: 'tirar#avion', t: now - tl };
    if (tg != null && now - tg < c.golpeMs) return { a: 'gritar#3', i: 1 };
    if (inst.fase === 'cortada') return { a: 'roto', t: now };          // con las manos en la cabeza: lo retaron
    return { a: 'tirar#avion', i: 2 };                                    // con el avión listo para tirar
  }

  // ---- 13. Papel: siete dobleces y el octavo no sale ----
  _papel(now, { id } = {}) {
    id = this._libre(now, id, s => s.k >= 1.6); if (id == null) return null;
    const c = this.cfg.papel, inst = this._start('papel', [id], now, Infinity);
    inst.tags = [this._mod(inst, id, { type: 'papel', rateMul: 0, from: now, until: Infinity }).tag];
    // cuándo empieza cada doblez (el k-ésimo tarda más: cada vez son el doble de capas)
    inst.tDoblez = []; let t = now + c.tomarMs;
    for (let k = 1; k <= 7; k++) { inst.tDoblez.push(t); t += c.dobleMs + k * c.dobleMasMs; }
    inst.tForcejeo = t; inst.tTira = t + c.forcejeoMs; inst.end = inst.tTira + c.tirarMs;
    this._bubble(inst, id, '¿UH?', now, now + 900);
    this._log(now, `${mono(id)} agarra una hoja y la empieza a doblar por la mitad`, `#${id + 1} dobla una hoja`);
    inst.tDoblez.forEach((td, k) => this._at(td, inst, tt => {
      this.cue('doblez', id);
      if (k >= 4) this._bubble(inst, id, k >= 6 ? '¡UH! ¡UH!' : '¡UH!', tt + 100, tt + 800);
      if (k === 6) this._log(tt, `${mono(id)} lleva 7 dobleces: 2^7 = 128 capas`, `#${id + 1}: 7 dobleces, 128 capas`);
    }));
    this._at(inst.tForcejeo, inst, tt => {
      this._bubble(inst, id, '¡GRRR!', tt, tt + 1100, 'grito'); this.cue('grito', id);
      this._at(tt + 1300, inst, t2 => this._bubble(inst, id, '¡UUUH!', t2, t2 + 1000, 'grito'));
      this._log(tt, `${mono(id)} no puede con el octavo doblez: serían 256 capas`, `#${id + 1}: el 8.o no sale`);
    });
    this._at(inst.tTira, inst, tt => {
      this._bubble(inst, id, '¡UH UH! ¡AH!', tt, tt + 1100, 'grito');
      this._at(tt + this.cfg.avion.soltarMs, inst, t2 => this.cue('tirar', id));
      this._vuela(inst, 'bollo', id, this._pisoCerca(id, 1), tt + this.cfg.avion.soltarMs, this._pisoCerca(id, 1));
    });
    this._at(inst.end, inst, tt => {
      this._end(inst, tt);
      this._log(tt, 'Pasó de verdad: en 2002 Britney Gallivan dobló un papel 12 veces, con una tira de 1,2 km de largo', 'Paso de verdad: 12 dobleces (2002)');
    });
    return inst;
  }
  // Dobleces hechos en el instante now y si está apretando el siguiente.
  _doblez(inst, now) {
    let n = 0; while (n < 7 && now >= inst.tDoblez[n]) n++;
    const aprieta = n > 0 && now < inst.tDoblez[n - 1] + this.cfg.papel.dobleMs * 0.55;
    return { n: aprieta ? n - 1 : n, aprieta };
  }
  _pose_papel(inst, id, now) {
    if (now >= inst.tTira) return { a: 'tirar#bollo', t: now - inst.tTira };
    if (now >= inst.tForcejeo) return { a: 'forcejear', t: now };
    const { n, aprieta } = this._doblez(inst, now);
    return { a: 'doblar#' + n, i: aprieta ? 1 : 0 };
  }

  // ---- 14. Cubo de Rubik ----
  _rubik(now, { id, arma } = {}) {
    id = this._libre(now, id, s => s.k >= 1.6); if (id == null) return null;
    const c = this.cfg.rubik, inst = this._start('rubik', [id], now, Infinity);
    inst.tag = this._mod(inst, id, { type: 'rubik', rateMul: 0, from: now, until: Infinity }).tag;
    inst.tFin = now + this._u(c.ms); inst.arma = arma ?? this.rnd() < c.pArma;
    this._bubble(inst, id, '¿UH UH?', now + 200, now + 1100);
    this._log(now, `${mono(id)} agarró un cubo de Rubik y lo gira al azar`, `#${id + 1} gira un cubo de Rubik`);
    for (let t = now + 300; t < inst.tFin; t += c.giroMs) this._at(t, inst, () => this.cue('giro', id));
    this._at(inst.tFin, inst, t => inst.arma ? this._rubikArmado(inst, t) : this._rubikRevolea(inst, t));
    return inst;
  }
  _rubikArmado(inst, t) {
    const id = inst.ids[0], c = this.cfg.rubik; inst.fase = 'armado';
    this._bubble(inst, id, '¡UUH UUH! ¡AH AH!', t, t + c.festejoMs, 'grito'); this.cue('grito', id);
    this._log(t, `¡${mono(id)} armó el cubo de Rubik! No es azar: este mono sabe`, `#${id + 1} armo el Rubik`);
    const n = Math.round(this._u(c.aplauden)); let k = 0;
    for (const v of this.vecT[id]) {
      if (k >= n) break; if (this.ocupado(v, t)) continue; k++;
      const tv = t + 200 + k * 180; inst.ids.push(v); this.taken.add(v);
      this._mod(inst, v, { type: 'critico', rateMul: 0, from: tv, until: t + c.festejoMs, now: t });
      this._at(tv, inst, () => this.cue('aplauso', v));
    }
    inst.end = t + c.festejoMs; this._at(inst.end, inst, tt => this._end(inst, tt));
  }
  _rubikRevolea(inst, t) {
    const id = inst.ids[0], c = this.cfg.rubik; inst.fase = 'enojado';
    this._bubble(inst, id, '¡GRRR!', t, t + c.enojoMs, 'grito'); this.cue('grito', id);
    inst.tTira = t + c.enojoMs;
    this._at(inst.tTira, inst, tt => {
      this._at(tt + this.cfg.avion.soltarMs, inst, () => this.cue('tirar', id));
      const p = this._pisoCerca(id, 1); this._vuela(inst, 'rubik', id, p, tt + this.cfg.avion.soltarMs, p, null);
      this._at(tt + this.cfg.avion.soltarMs + 500, inst, () => this.cue('rubikCae', id));
      this._log(tt, `${mono(id)} se cansó y revoleó el cubo de Rubik`, `#${id + 1} revolea el Rubik`);
    });
    inst.end = inst.tTira + c.tirarMs; this._at(inst.end, inst, tt => this._end(inst, tt));
  }
  _pose_rubik(inst, id, now) {
    if (id !== inst.ids[0]) return null; // los que aplauden: la pose de 'critico'
    if (inst.fase === 'armado') return { a: 'rubikArmado', t: now };
    if (inst.fase === 'enojado') return now >= inst.tTira ? { a: 'tirar#rubik', t: now - inst.tTira } : { a: 'enojado', t: now };
    return { a: 'rubik', t: now - inst.t0 };
  }
  // ---- 15. Impresora y casilleros: caminar hasta una cosa de la sala y volver ----
  // Camina del lugar al punto del mundo dest, se queda quietoMs y vuelve. Devuelve el caminante (llega, sale, end).
  _irYVolver(inst, id, dest, t0, quietoMs, vel) {
    const s = this.slots[id], r = caminar(enLugar(s), dest, t0, vel), ida = r.cum[r.cum.length - 1];
    const w = { inst, id, pts: r.pts, cum: r.cum, t0, fallAt: t0 + ida, fallEnd: t0 + ida + quietoMs, end: t0 + 2 * ida + quietoMs, quieto: true, aviso: true };
    this.walkers.push(w);
    this._mod(inst, id, { type: 'caminar', rateMul: 0, from: t0, until: w.end });
    this._at(t0, inst, () => this.cue('levantarse', id));
    this._at(w.end, inst, () => { this.walkers = this.walkers.filter(x => x !== w); this.cue('sentarse', id); });
    return w;
  }
  // Los libres más cerca de un punto del mundo (X, Z), los n primeros.
  _cerca(X, Z, n, now, sin = []) {
    return this.libres(now).filter(i => !sin.includes(i)).map(i => [i, Math.hypot(this.slots[i].wx - X, this.slots[i].wz - Z)]).sort((a, b) => a[1] - b[1]).slice(0, n).map(x => x[0]);
  }
  _ultimas(n) {
    const e = this.engine, a = Math.max(0, e.count - n); let t = '';
    for (let i = a; i < e.count; i++) if (e.available(i)) t += KEYS[e.keyAt(i)];
    return t;
  }
  _pone(inst, id, a, t0, until = Infinity) { (inst.poses ??= new Map()).set(id, { a, t0, until }); }
  _pose_impresora(inst, id, now) { return this._poseJuego(inst, id, now); }
  _pose_casillero(inst, id, now) { return this._poseJuego(inst, id, now); }
  _poseJuego(inst, id, now) { const q = inst.poses?.get(id); return q && now >= q.t0 && now < q.until ? { a: q.a, t: now - q.t0 } : null; }
  // La pantalla del punto (X, alto, Z) del mundo con su k.
  _pto(X, Y, Z) { const p = proy(X, Y, Z); return { x: p.x, y: p.y, k: p.k }; }

  _impresora(now, { lado = null, atasco = null } = {}) {
    if (this.activo('impresora')) return null;
    const imps = OBJETOS.filter(o => o.nombre === 'impresora'), o = lado != null ? imps[lado] : this._pick(imps);
    const c = this.cfg.impresora, dir = o.X < 0 ? 1 : -1, dest = { X: o.X + dir * 15, Z: o.Z + 2 };
    dest.carril = CARRILES.reduce((a, b) => (Math.abs(b - dest.X) < Math.abs(a - dest.X) ? b : a));
    const id = this._pick(this._cerca(o.X, o.Z, 3, now)); if (id == null) return null;
    const traba = atasco ?? this.rnd() < c.pAtasco, texto = this._ultimas(c.letras);
    const inst = this._start('impresora', [id], now, Infinity);
    const hoja = { inst, kind: 'imprime', o, dir, t0: now, t1: now + c.imprimirMs, traba: traba ? now + c.imprimirMs * 0.45 : Infinity, until: Infinity };
    this.props.push(hoja);
    this.cue('impresora', id);
    this._log(now, `La impresora imprime lo último que tecleó la sala: «${texto.trim() || '...'}»`, `Impresora: ${texto.trim().slice(0, 14)}`);
    const sale = now + c.salirMs;
    if (traba) {
      const quieto = c.mirarMs + c.pegarMs + 1400, w = this._irYVolver(inst, id, dest, sale, quieto, c.vel);
      this._at(hoja.traba, inst, t => { this.cue('atasco', id); hoja.trabada = t; });
      this._at(w.fallAt, inst, t => this._bubble(inst, { walker: w }, '¿UH?', t, t + c.mirarMs));
      this._at(w.fallAt + c.mirarMs, inst, t => {
        this._bubble(inst, { walker: w }, '¡PLAF!', t, t + c.pegarMs, 'golpe'); this.cue('golpeImpresora', id);
        const n = Math.round(this._u(c.escupe)), de = this._pto(o.X + dir * 5, MESA.h + 2, o.Z);
        hoja.t1 = t; hoja.until = t; // la hoja trabada sale con las demás
        for (let i = 0; i < n; i++) {
          const pf = piso(o.X + dir * (12 + this.rnd() * 26), o.Z + (this.rnd() - 0.5) * 50), fin = { x: pf.x, y: pf.y, k: kAt(pf.y) };
          this._vuela(inst, 'hoja', de, fin, t + 120 + i * 140, fin);
          this._at(t + 120 + i * 140, inst, () => this.cue('doblez', id));
        }
        this._at(t + c.pegarMs, inst, t2 => this._bubble(inst, { walker: w }, '¡UUUH!', t2, t2 + 1200, 'grito'));
        this._log(t, `La impresora se trabó: el ${mono(id)} le pegó y escupió ${n} hojas al piso`, `Impresora trabada: ${n} hojas`);
      });
      this._at(w.end, inst, t => this._end(inst, t));
    } else {
      const w = this._irYVolver(inst, id, dest, Math.max(sale, now + c.imprimirMs - 2500), 900, c.vel);
      this._at(Math.max(w.fallAt, hoja.t1), inst, t => { hoja.until = t; this.props = this.props.filter(p => p !== hoja); w.lleva = 'hoja'; w.llevaDesde = t; this.cue('doblez', id); });
      this._at(w.fallAt + 300, inst, t => this._bubble(inst, { walker: w }, '¿UH?', t, t + 1000));
      this._at(w.end, inst, t => this._conLaHoja(inst, id, t));
    }
    return inst;
  }
  // De vuelta con la hoja impresa: un avión (si no hay guerra), los 7 dobleces, o un bollo al piso.
  _conLaHoja(inst, id, t) {
    this._end(inst, t);
    const r = this.rnd();
    if (r < 0.4 && !this.activo('avion') && this._avion(t, { id })) return;
    if (r < 0.75 && this._papel(t, { id })) return;
    const i2 = this._start('impresora', [id], t, 1600); i2.poses = new Map();
    this._mod(i2, id, { type: 'juego', rateMul: 0, from: t, until: i2.end });
    this._pone(i2, id, 'tirar#bollo', t + 300);
    this._bubble(i2, id, '¡BUUU!', t, t + 900);
    this._at(t + 300 + this.cfg.avion.soltarMs, i2, () => this.cue('tirar', id));
    this._vuela(i2, 'bollo', id, this._pisoCerca(id, 1), t + 300 + this.cfg.avion.soltarMs, this._pisoCerca(id, 1));
    this._at(i2.end, i2, tt => this._end(i2, tt));
  }

  _casillero(now, { id = null, cosa = null, cual = null } = {}) {
    const c = this.cfg.casillero, libres = CASILLEROS.filter(L => L.zc > 440 && L.zc < 610 && !this.activos.some(i => i.o === L));
    const o = cual != null ? CASILLEROS[cual] : this._pick(libres); if (!o) return null;
    id ??= this._pick(this._cerca(o.X, o.zc, 4, now)); if (id == null || this.ocupado(id, now)) return null;
    const lado = -o.lado, dest = { X: o.X + lado * 10, Z: o.zc };
    dest.carril = CARRILES.reduce((a, b) => (Math.abs(b - dest.X) < Math.abs(a - dest.X) ? b : a));
    if (!cosa) { const w = c.cosas, tot = Object.values(w).reduce((a, b) => a + b, 0); let x = this.rnd() * tot; cosa = Object.keys(w).find(k => (x -= w[k]) < 0) || 'pollo'; }
    let bromista = null;
    if (cosa === 'pedorro') { bromista = this.libres(now).filter(i => i !== id && distLugares(this.slots[i], this.slots[id]) < 1.7)[0] ?? null; if (bromista == null) cosa = 'pollo'; }
    const inst = this._start('casillero', bromista != null ? [id, bromista] : [id], now, Infinity);
    Object.assign(inst, { o, cosa, poses: new Map() });
    const quieto = c.abrirMs + (cosa === 'bananas' ? 600 + c.caidoMs + 600 : 1000);
    const w = this._irYVolver(inst, id, dest, now + 300, quieto, c.vel);
    inst.abre = w.fallAt + 200; inst.cierra = w.fallEnd - 200;
    this._at(inst.abre, inst, () => this.cue('casillero', id));
    this._at(inst.cierra, inst, () => this.cue('casillero', id));
    this._log(now, `${mono(id)} va a su casillero`, `#${id + 1} va al casillero`);
    const de = this._pto(o.X + lado * 3, 18, o.zc);
    if (cosa === 'bananas') {
      const tA = w.fallAt + c.abrirMs; w.cae = [tA + 350, tA + 350 + c.caidoMs];
      this._at(tA, inst, t => {
        const n = Math.round(this._u(c.avalancha));
        for (let i = 0; i < n; i++) {
          const pf = piso(dest.X + lado * (this.rnd() * 18 - 4), dest.Z + (this.rnd() - 0.5) * 26), fin = { x: pf.x, y: pf.y, k: kAt(pf.y) };
          this._vuela(inst, 'banana', de, fin, t + i * 60, fin);
        }
        this.cue('avalancha', id);
        this._bubble(inst, { walker: w }, '¡UAAAH!', t + 300, t + 1500, 'grito');
        this._log(t, `Al ${mono(id)} se le vino encima una avalancha de ${n} bananas del casillero`, `#${id + 1}: avalancha de bananas`);
      });
      this._at(w.cae[1], inst, t => { w.lleva = 'banana'; w.llevaDesde = t; this._bubble(inst, { walker: w }, '¡UH AH!', t, t + 1000); });
      this._at(w.end, inst, t => this._comeBanana(inst, id, t));
      return inst;
    }
    this._at(w.fallAt + c.abrirMs, inst, t => { w.lleva = cosa === 'pollo' ? 'pollo' : 'banana'; w.llevaDesde = t; });
    if (cosa === 'pollo') {
      this._at(w.fallAt + c.abrirMs + 200, inst, t => this._bubble(inst, { walker: w }, '¡UH UH!', t, t + 1000));
      this._at(w.end, inst, t => this._pollo(inst, id, t));
      return inst;
    }
    // pedorro: el bromista le pone el almohadón en la silla vacía y espera
    this._at(now + 1800, inst, t => {
      inst.cojin = { id, t0: t };
      this._bubble(inst, bromista, '¡JI JI!', t, t + 1100);
      this._pone(inst, bromista, 'aplaudir#1', t, t + 1100);
      this._log(t, `${mono(bromista)} le puso un almohadón pedorro en la silla al #${id + 1}`, `#${bromista + 1} pone un almohadon`);
    });
    this._mod(inst, bromista, { type: 'juego', rateMul: 0, from: now + 1800, until: now + 3000 });
    this._at(w.end, inst, t => {
      this.cue('pedo', id); inst.cojin = null;
      this._bubble(inst, id, '¡PRRRT!', t, t + 1300, 'golpe');
      this._mod(inst, id, { type: 'juego', rateMul: 0, from: t, until: t + 2600 });
      this._pone(inst, id, 'gritar#1', t + 150, t + 1300); this._pone(inst, id, 'enojado', t + 1300, t + 2600); // (gritar cuadros al reloj)
      const rien = [bromista, ...this._cerca(this.slots[id].wx, this.slots[id].wz, Math.round(this._u(c.rien)), t, [id, bromista])];
      rien.forEach((v, i) => {
        const t1 = t + 500 + i * 220;
        this._mod(inst, v, { type: 'juego', rateMul: 0, from: t1, until: t1 + c.reirMs });
        if (!inst.ids.includes(v)) { inst.ids.push(v); this.taken.add(v); }
        this._pone(inst, v, 'aplaudir#1', t1, t1 + c.reirMs);
        this._bubble(inst, v, '¡JI JI JI!', t1, t1 + c.reirMs - 400);
      });
      this._log(t, `¡PRRRT! El #${id + 1} se sentó en el almohadón pedorro; ${rien.length} se ríen`, `#${id + 1}: almohadon pedorro`);
      this._vuela(inst, 'pedorro', id, this._pisoCerca(id, -1), t + 1400, this._pisoCerca(id, -1));
      this._at(t + 2700, inst, t2 => this._comeBanana(inst, id, t2));
    });
    return inst;
  }
  // Un pollo de goma en el escritorio: lo aprieta (chilla), los vecinos se ríen; al final lo revolea o lo guarda.
  _pollo(inst, id, t) {
    const c = this.cfg.casillero, dur = this._u(c.polloMs); inst.o = null; // el casillero ya se cerró
    this._mod(inst, id, { type: 'juego', rateMul: 0, from: t, until: t + dur + 1000 });
    this._pone(inst, id, 'pollo', t, t + dur);
    for (let k = 0; t + 150 + k * c.chillidoMs < t + dur; k++) {
      const tk = t + 150 + k * c.chillidoMs;
      this._at(tk, inst, () => this.cue('pollo', id));
      if (k % 3 === 0) this._bubble(inst, id, '¡CUIC!', tk, tk + 450, 'golpe');
    }
    this._log(t, `${mono(id)} saca un pollo de goma del casillero y lo aprieta`, `#${id + 1}: pollo de goma`);
    const rien = this._cerca(this.slots[id].wx, this.slots[id].wz, Math.round(this._u(c.rien)), t, [id]);
    rien.forEach((v, i) => {
      const t1 = t + 1300 + i * 400;
      inst.ids.push(v); this.taken.add(v);
      this._mod(inst, v, { type: 'juego', rateMul: 0, from: t1, until: t1 + c.reirMs });
      this._pone(inst, v, 'aplaudir#1', t1, t1 + c.reirMs);
      this._bubble(inst, v, '¡JI JI JI!', t1, t1 + c.reirMs - 400);
    });
    const fin = t + dur, tira = this.rnd() < c.pTiraPollo;
    if (tira) {
      this._pone(inst, id, 'tirar#pollo', fin, fin + 800);
      this._at(fin + this.cfg.avion.soltarMs, inst, () => this.cue('tirar', id));
      const pf = this._pisoCerca(id, 1);
      this._vuela(inst, 'pollo', id, pf, fin + this.cfg.avion.soltarMs, pf);
      this._at(fin + this.cfg.avion.soltarMs + 500, inst, () => this.cue('pollo', id));
    } else this._bubble(inst, id, '¡UH AH!', fin, fin + 900);
    this._at(fin + 1000, inst, tt => this._end(inst, tt));
    return inst;
  }
  // Se come la banana que trajo (como la herramienta Banana: come y después teclea ×2 un rato); ahí termina el evento.
  _comeBanana(inst, id, t) {
    inst.o = null;
    this._mod(inst, id, { type: 'comer', rateMul: 0, from: t, until: t + BANANA.eatMs });
    this._mod(inst, id, { type: 'banana', rateMul: BANANA.rateMul, from: t + BANANA.eatMs, until: t + BANANA.eatMs + BANANA.boostMs });
    this._at(t + BANANA.eatMs, inst, () => this.tiraCascara(id));
    this._at(t + BANANA.eatMs + BANANA.boostMs, inst, tt => this._end(inst, tt));
  }
  // Los casilleros abiertos ahora (para la escena): { L, u } con u de 0 (cerrado) a 1 (abierto del todo).
  casillerosAbiertos(now = this.last) {
    const out = [];
    for (const i of this.activos) if (i.name === 'casillero' && i.o && now >= i.abre && now < i.cierra) {
      const u = Math.min(1, (now - i.abre) / 250, (i.cierra - now) / 250); out.push({ L: i.o, u });
    }
    return out;
  }
  cojines() { return this.activos.filter(i => i.cojin).map(i => i.cojin); }

  // Años que tardaría en promedio en armarlo girando al azar (~una posición nueva por giro).
  static aniosRubik(c = CFG.rubik) { return Number(c.posiciones) / c.girosPorS / (365.25 * 86400); }

  // ---- para La ley y la escena ----
  // Qué está pasando ahora y cómo toca la matemática (frases cortas).
  resumen(now = this.last) {
    const out = [];
    const orden = [...this.activos].sort((a, b) => GLOBALES.has(b.name) - GLOBALES.has(a.name)); // los globales primero
    let bostezan = null;
    for (const i of orden) {
      const id = i.ids[0];
      if (i.name === 'dormido') out.push(`${mono(id)} dormido: escribe solo Z`);
      else if (i.name === 'apagon') out.push(now < i.oscuroHasta ? 'Corte de luz: ritmo 0 → tiempo esperado ∞' : 'Vuelve la luz');
      else if (i.name === 'paignton') out.push(now < i.golpe ? `${mono(id)} escribe solo S (x2)` : `${mono(id)}: teclado roto, ritmo 0`);
      else if (i.name === 'gritadera') out.push(i.fase === 'descanso' ? `Gritadera (${i.nivel}): descansan, teclean x0,3` : `Gritadera (${i.nivel}, ${i.fase}): ${i.set.size} monos gritan y no teclean`);
      else if (i.name === 'grito') out.push(`${mono(id)} grita y no teclea`);
      else if (i.name === 'bostezo') { // varios bostezos a la vez (de contagios distintos) van en una sola línea
        if (bostezan) { for (const m of i.activos) bostezan.ids.add(m); continue; }
        bostezan = { pos: out.length, ids: new Set(i.activos.size ? i.activos : [id]) }; out.push('');
      }
      else if (i.name === 'tos') out.push(`${mono(id)} tose y no teclea`);
      else if (i.name === 'resbalon') out.push(`${mono(id)} fuera del escritorio`);
      else if (i.name === 'critico') out.push(i.ids.length > 1 ? `${i.ids.length} monos festejan «${i.palabra ?? ''}» y no teclean` : `${mono(id)} aplaude`);
      else if (i.name === 'bollo') out.push(`${mono(id)} tira un bollo`);
      else if (i.name === 'quijote') out.push(this._resumenQuijote(i));
      else if (i.name === 'avion') out.push(i.fase === 'cortada' ? `El jefe cortó la guerra de aviones (${i.tags.size} monos no teclean)` : `Guerra de aviones: ${i.tags.size} monos tiran aviones y no teclean (${i.tiros} aviones)`);
      else if (i.name === 'papel') out.push(this._resumenPapel(i, now));
      else if (i.name === 'rubik') out.push(this._resumenRubik(i));
      else if (i.name === 'desmayo') out.push(this._resumenDesmayo(i, now));
      else if (i.name === 'antojo') out.push(`${mono(id)} se come una banana`);
      else if (i.name === 'barrendero') out.push(`El barrendero limpia el piso (${i.w.monton.length}/${i.total})`);
      else if (i.name === 'resbalonJefe') out.push(this._resumenResbalonJefe(i));
      else if (i.name === 'robo') out.push(i.fase === 'robado' ? `${mono(id)} enojado: le robaron la banana (x0,5)` : `${mono(id)} saca una banana (el jefe va a buscarla)`);
    }
    if (bostezan) { const n = bostezan.ids.size;
      out[bostezan.pos] = n > 1 ? `${n} monos bostezan y no teclean` : `${mono([...bostezan.ids][0])} bosteza y no teclea`; }
    return out;
  }
  _resumenResbalonJefe(i) {
    const m = mono(i.dueno);
    if (i.fase === 'viene' || i.fase === 'camina') return `El jefe camina hacia una cáscara que tiró el ${m}`;
    if (i.fase === 'cae') return 'El jefe se resbaló con una cáscara';
    if (i.fase === 'ruge' || i.fase === 'pillado') return `${m}, asustado: no teclea (el jefe viene por él)`;
    if (i.fase === 'sale') return `El jefe se lleva al ${m}: su silla queda vacía, ritmo 0`;
    return `Lugar #${i.dueno + 1} vacío: llega un mono nuevo`;
  }
  _resumenDesmayo(i, now) {
    const id = i.ids[0], m = mono(id);
    if (i.fase === 'desmayado' && this.engine.monkeys[id].mods.some(x => x.type === 'desmayo' && x.from <= now && now < x.until)) return `${m} desmayado sobre la ${i.tecla}: escribe solo ${i.tecla}`;
    if (i.fase === 'desmayado' || i.fase === 'vienen') return `${m} desmayado: ritmo 0 (vienen los médicos)`;
    if (i.fase === 'carga' || i.fase === 'sale') return `Los médicos se llevan al ${m}: su silla queda vacía, ritmo 0`;
    if (i.fase === 'ausente') return `Lugar #${id + 1} vacío: el mono está en la enfermería`;
    return `${m} vuelve de la enfermería con una venda`;
  }
  _resumenPapel(i, now) {
    const id = i.ids[0], g = this.cfg.papel.grosorMm, mm = x => String(Math.round(x * 10) / 10).replace('.', ',');
    if (now >= i.tForcejeo) return `${mono(id)}: el 8.º doblez pediría 2^8 = 256 capas (${mm(256 * g)} mm): con una hoja común no sale`;
    const { n } = this._doblez(i, now);
    return `${mono(id)} dobla una hoja: ${n} ${n === 1 ? 'doblez' : 'dobleces'} = 2^${n} = ${2 ** n} capa${n ? 's' : ''} (${mm(2 ** n * g)} mm)`;
  }
  _resumenRubik(i) {
    const id = i.ids[0], a = Eventos.aniosRubik(this.cfg.rubik), e = Math.floor(Math.log10(a)), m = String(Math.round(a / 10 ** e * 10) / 10).replace('.', ',');
    if (i.fase === 'armado') return `${mono(id)} armó el cubo: no es azar (al azar, ~${m} × 10^${e} años)`;
    return `${mono(id)} gira un Rubik al azar: 43.252.003.274.489.856.000 posiciones → ~${m} × 10^${e} años para armarlo (${Math.round(a / 13.8e9)} veces la edad del universo)`;
  }
  // F11: P(azar) = 1/33^k en vivo (k = letras seguidas del texto; 33 = teclas del motor).
  _resumenQuijote(i) {
    const k = this.quijoteLetras(i), N = this.engine.N || 33, lg = Math.round(k * Math.log10(N));
    const p = `P(azar) = 1/${N}^${k}` + (k > 1 ? ` ≈ 10^-${lg}` : '');
    if (i.fase === 'escribe') return `${mono(i.escritor)} escribe el Quijote: ${k} letras seguidas, ${p} (no cuentan: no es azar)`;
    if (i.fase === 'frenado') return `${mono(i.avisador)} delató al ${mono(i.escritor)} en la letra ${k} y fue a buscar al jefe: ${p}`;
    if (i.fase === 'pillado') return `El jefe cortó al ${mono(i.escritor)} en la letra ${k} de ${i.L}: ${p}`;
    if (i.fase === 'sale') return `El jefe se lleva al ${mono(i.escritor)}: el Quijote quedó en ${k} de ${i.L} letras`;
    return `Lugar #${i.escritor + 1} vacío: llega un mono nuevo`;
  }
  // Color para resaltar en la pantalla las letras de los monos en un evento que cambia pesos.
  // F11: la clave 'forzadas' colorea las letras que no son al azar (las del Quijote), aunque el evento ya haya terminado.
  tintas(now = this.last) {
    const t = new Map([['forzadas', TINTA_QUIJOTE]]);
    for (const [k, c] of this.tintasExtra || []) t.set(k, c); // F18a: las palabras del aullador de la granja (js/granja_sala.js)
    for (const i of this.activos) {
      if (i.name === 'dormido') t.set(i.ids[0], '#7fb4ff');
      else if (i.name === 'paignton') t.set(i.ids[0], '#ffa24d');
      else if (i.name === 'desmayo') t.set(i.ids[0], '#ff7b7b');
    }
    return t;
  }
}
