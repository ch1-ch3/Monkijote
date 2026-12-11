import { Engine, KEYS } from './engine.js';
import { Screen, Hallazgos } from './screen.js';
import { Scene, W, H, escalaTexto } from './scene.js';
import { LawPanel, TARGET, velTxt } from './law.js';
import { WordDetector, PrefixTracker } from './words.js';
import { PALABRAS } from './palabras.js';
import { WordsPanel, loadState, saveState } from './historial.js';
import { Debug } from './debug.js';
import { Herramientas, Velocidad } from './herramientas.js';
import * as INTER from './interacciones.js';
import { Eventos, NOMBRES } from './eventos.js';
import { MAX_PEELS } from './scene.js';
import { cargarArte } from './arte.js';
import { cargarTitere, TIT } from './titere_arte.js';
import { aplicarCSS, PAL } from './paleta.js';
import { cargarFuente, vga, faltantes } from './font.js';
import { Paneles, BitacoraPanel, creditos, loadUI, saveUI } from './paneles.js';
import { Audio, ControlesAudio, loadAudioPrefs, saveAudioPrefs } from './audio.js';
import { PanelPrueba, modoPrueba } from './prueba.js';
import { botonPantalla } from './pantalla.js';
import { Medidor } from './medidor.js';
import { VistaGrande } from './vista.js';
import { montarTienda, leerGuardado } from './incremental/tienda.js';
import { GranjaSala } from './granja_sala.js';
import { iniciarMedicion } from './medir.js';
iniciarMedicion();

// MODO PRUEBA (temporal): botonera para disparar los eventos al toque. Para sacarla: false.
const MODO_PRUEBA = true;

// F10 (D46): monos y jefe títere 3D (horneados en assets/titere): arranca a bajar ya, en paralelo con la fuente.
const titere = cargarTitere();
// F5: paleta como variables CSS y fuente VGA lista antes de armar el atlas de glifos.
aplicarCSS();
const fuenteOk = await cargarFuente().catch(() => false);
if (!fuenteOk) console.warn('No se pudo cargar la fuente VGA');

const stage = document.getElementById('stage');
const canvas = document.getElementById('scene');
const hud = document.getElementById('hud');
const tip = document.getElementById('tip');
canvas.width = W; canvas.height = H;

const ui = loadUI();
const engine = new Engine({ now: performance.now(), speed: ui.velocidad });
const screen = new Screen(engine);
const scene = new Scene(canvas, engine, screen);
// precalienta los cuadros escalados de los monos (con lo base, y de nuevo cuando bajó todo el títere)
titere.then(() => { scene.precalentar(); return TIT.cargado; }).then(() => scene.precalentar());
const hallazgos = new Hallazgos(); scene.strip = hallazgos;
const debug = new Debug(document.getElementById('debug'), engine);
debug.alCambiar = on => { scene.ritmos = on; }; // con el debug, el cartel de ritmo sobre todos los monos
// F4: eventos al azar (las cáscaras son las de la escena: las bananas y el resbalón comparten piso)
const eventos = new Eventos(engine, { slots: scene.slots, now: performance.now(), getBoss: () => scene.boss, getPeels: () => scene.peels,
  addPeel: (x, y, k, dueno = null) => { const p = { x, y, k, dueno }; scene.peels.push(p); if (scene.peels.length > MAX_PEELS) scene.peels.shift(); return p; },
  removePeel: p => { const i = scene.peels.indexOf(p); if (i >= 0) scene.peels.splice(i, 1); } });
scene.eventos = eventos;
cargarArte().then(ok => { if (ok) scene.arteListo(); }); // F10: pared de Gemini (si no carga, queda la de prueba)
// F11: el lugar del mono echado por el Quijote queda con el pelaje del nuevo (se guarda por lugar)
for (const [id, v] of Object.entries(ui.pelajes || {})) if (scene.slots[id]) scene.slots[id].variant = v;
let granja = null; // F18a (D65): la granja dentro de la sala (más abajo)
eventos.onPelaje = (id, v) => { if (granja?.activo) return; ui.pelajes = { ...(ui.pelajes || {}), [id]: v }; saveUI(ui); };

// F5 (D20): paneles desplegables, cerrados al inicio (o como se dejaron la última vez)
const el = (tag, id) => { const e = document.createElement(tag); if (id) e.id = id; return e; };
const granjaEl = el('aside', 'granja'), lawEl = el('aside', 'law'), wordsEl = el('aside', 'words'), bitEl = el('aside', 'bitacora'), credEl = el('aside', 'creditos');
const law = new LawPanel(lawEl, engine);
law.eventos = now => eventos.resumen(now);
const bitacora = new BitacoraPanel(bitEl, eventos);
creditos(credEl);

const tools = new Herramientas(document.getElementById('tools'), canvas, engine, scene, {
  onApply: (tool, id) => { if (tool === 'molestar') eventos.onMolestar(id, performance.now()); law.update();
    cues.push({ t: Math.round(performance.now()), nombre: 'interaccion:' + tool, id }); audio?.onInteraccion(tool, id); } });
tools.onBossNear = id => eventos.onBossNear(id, performance.now()); // gancho del jefe: despierta a los dormidos
tools.jefe.eventos = eventos; eventos.hayJefe = true; // F7 (D30): el jefe va solo a despertar a los que llevan 10 s dormidos · F11: el Quijote solo sale con jefe
// F5 (D22): velocidad ½x–3x; se guarda y La ley se actualiza al toque
const velocidad = new Velocidad(document.getElementById('tools'), engine, { inicial: ui.velocidad,
  onChange: v => { ui.velocidad = v; saveUI(ui); law.update(); } });

// F6: sonido. El navegador exige un clic: botón "Activar sonido" (o, si ya se activó otra vez, el primer clic o
// tecla en la página). Silencio (M) y volumen se guardan. Todos los cue quedan registrados (debug) aunque no suene.
const audioPrefs = loadAudioPrefs();
let audio = null, activando = null;
const cues = [];
eventos.tiraCascara = id => scene.addPeel(id); // se comió la banana solo (el jefe no llegó): tira la cáscara
eventos.voz = (b, t) => audio?.voz(b); // cada globo con su sonido de mono
eventos.cue = (nombre, id) => { cues.push({ t: Math.round(performance.now()), nombre, id }); if (cues.length > 300) cues.shift(); audio?.cue(nombre, id); };
const volReal = () => (audioPrefs.mute ? 0 : audioPrefs.vol);
const controlesAudio = new ControlesAudio(document.getElementById('tools'), { prefs: audioPrefs,
  onActivar: () => activarSonido(), onMute: () => audio?.setVol(volReal()), onVol: () => audio?.setVol(volReal()) });
function activarSonido() {
  if (activando) return activando;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) { console.info('Este navegador no tiene Web Audio: la página sigue sin sonido'); return null; }
  controlesAudio.render(false, true);
  const ctx = new AC({ latencyHint: 'interactive' });
  const a = new Audio(ctx, { engine, eventos, scene, vol: volReal() });
  // Al salir del juego (otra app, celu bloqueado, otra pestaña) el sonido se pausa; al volver, sigue. Sin esto, en el
  // celu los ronquidos y el ambiente seguían sonando con la pantalla apagada. Si el navegador no deja reanudar solo
  // (Safari), vuelve con el primer toque.
  const enPantalla = () => document.visibilityState === 'visible';
  const pausar = () => { if (enPantalla()) ctx.resume().catch(() => {}); else ctx.suspend().catch(() => {}); };
  document.addEventListener('visibilitychange', pausar);
  addEventListener('pagehide', () => ctx.suspend().catch(() => {}));
  addEventListener('pageshow', pausar);
  addEventListener('pointerdown', () => { if (enPantalla() && ctx.state === 'suspended') ctx.resume().catch(() => {}); });
  activando = (async () => {
    try { await ctx.resume(); await a.cargar(); } catch (e) { console.info('No se pudo cargar el sonido:', e.message); activando = null; controlesAudio.render(false); return null; }
    audio = a; window.RM.audio = a;
    audioPrefs.activado = true; saveAudioPrefs(audioPrefs);
    controlesAudio.render(true);
    return a;
  })();
  return activando;
}
if (audioPrefs.activado) { // ya lo había activado: arranca con el primer gesto
  const go = () => { removeEventListener('pointerdown', go, true); removeEventListener('keydown', go, true); activarSonido(); };
  addEventListener('pointerdown', go, true); addEventListener('keydown', go, true);
}
const origCallBoss = tools.callBoss.bind(tools);
tools.callBoss = (now = performance.now()) => { const ok = origCallBoss(now); if (ok) { cues.push({ t: Math.round(now), nombre: 'interaccion:jefe', id: null }); audio?.onInteraccion('jefe', null); } return ok; };

// MODO PRUEBA: un botón por evento (y por nivel de gritadera), pausa de los eventos al azar y estado en vivo.
const NOM_FASE = { inicio: 'arranca', subida: 'sube', pico: 'PICO', bajada: 'baja', descanso: 'descanso' };
const prueba = modoPrueba(MODO_PRUEBA) ? new PanelPrueba(stage, eventos, {
  fire: (name, opts) => !!eventos.disparar(name, performance.now(), opts),
  info: () => { // una línea: qué está pasando y qué sonó en los últimos 4 s (agrupado)
    const ahora = performance.now();
    const enCurso = eventos.activos.map(i => i.name === 'gritadera' ? `gritadera ${i.nivel}, ${NOM_FASE[i.fase]} (${i.set.size})` : i.name === 'quijote' ? `quijote ${i.fase} (${eventos.quijoteLetras(i)}/${i.L})` : i.name).join(', ') || 'nada';
    const n = {}; for (const x of cues) if (ahora - x.t < 4000 && !x.nombre.startsWith('gritadera_')) n[x.nombre] = (n[x.nombre] || 0) + 1;
    const son = Object.entries(n).map(([k, v]) => v > 1 ? k + ' ×' + v : k).join(', ') || '—';
    return audio ? `Ahora: ${enCurso} · Sonó: ${son}` : `Ahora: ${enCurso} · (activá el sonido abajo)`;
  } }) : null;
// F6: además de la gritadera al azar, un botón por nivel (gritadera:grupito | media | sala)
const MENU = { ...NOMBRES, 'gritadera:grupito': 'Gritadera: grupito', 'gritadera:media': 'Gritadera: media sala', 'gritadera:sala': 'Gritadera: sala entera' };
debug.eventMenu(MENU, name => { const [ev, nivel] = name.split(':'); return !!eventos.disparar(ev, performance.now(), nivel ? { nivel } : {}); }, () => {
  const now = performance.now(), s = x => Math.max(0, Math.round((x - now) / 1000));
  return `Próximo evento en ${s(eventos.nextT)} s · gritadera en ${(s(eventos.nextG) / 60).toFixed(1).replace('.', ',')} min · bollo tras ${(eventos.umbralBollo() / 60000).toFixed(1).replace('.', ',')} min sin raras · en curso: ${eventos.activos.map(i => i.name).join(', ') || 'nada'} · sonido: ${audio ? (audioPrefs.mute ? 'silenciado' : 'activo') + ', ' + audio.voces + ' voces (máx. ' + audio.vocesMax + ')' : 'sin activar'} · cues: ${cues.slice(-5).map(c => c.nombre + (c.id != null ? ' #' + (typeof c.id === 'number' ? c.id + 1 : c.id) : '')).join(', ') || '—'}`;
});

// F2: palabras, historial, récord y absurdo. Umbrales medidos en tests/tasa_palabras.mjs.
const RARE_LEN = 5; // ≥5 letras: palabra rara (con 1x, 1 cada ~9 min); las de 4 letras (1 cada ~36 s) ya se destacan
const state = loadState();
const detector = new WordDetector(engine, PALABRAS);
const quijote = new PrefixTracker(engine, TARGET, { best: state.quijote.best, autores: state.quijote.autores });
const wordsPanel = new WordsPanel(wordsEl, state, {
  onReset: () => { state.quijote = { best: 0, autores: [] }; quijote.best = 0; quijote.autores = []; state.letras = 0; lettersOffset = engine.count; save(); },
});
let lettersOffset = 0; // letras de esta visita que ya están sumadas en state.letras
const totalLetters = () => state.letras + (engine.count - lettersOffset);
function save() {
  state.letras = totalLetters(); lettersOffset = engine.count;
  state.quijote = { best: quijote.best, autores: quijote.autores };
  saveState(state);
}
law.extra = () => ({ letrasTotales: totalLetters(), best: quijote.best, prefix: quijote.prefix, autores: quijote.autores });
addEventListener('pagehide', save);
setInterval(save, 10000);

const paneles = new Paneles(document.getElementById('tabs'), document.getElementById('panels'), [
  { id: 'granja', titulo: 'Granja', el: granjaEl },
  { id: 'ley', titulo: 'La ley', el: lawEl },
  { id: 'palabras', titulo: 'Palabras', el: wordsEl },
  { id: 'bitacora', titulo: 'Bitácora', el: bitEl },
  { id: 'creditos', titulo: 'Créditos', el: credEl },
], ui, { onChange: id => { if (id === 'granja') queueMicrotask(abrirGranja); if (id === 'ley') law.update(); if (id === 'palabras') { wordsPanel.dirty = true; wordsPanel.render(); } if (id === 'bitacora') bitacora.render(); } });

// F18a (D65, D70): la granja dentro de la sala. La tienda es la de juego.html (js/incremental/tienda.js), con la misma
// partida guardada. Modo granja: si ya hay partida, desde el arranque (los monos aparecen sentados); si no, al abrir la
// pestaña Granja (la sala se vacía y queda el chimpancé del principio). Sin partida, la sala de siempre con sus 100.
granja = new GranjaSala({ engine, scene, eventos, stage, screen, cue: (n, id) => eventos.cue(n, id) });
let tienda = null;
// La ley: con la granja activa, la pizarra calcula con la granja entera (el mismo modelo que la tienda); si no, la sala.
law.granja = () => (granja?.activo && tienda ? tienda.p : null);
function abrirGranja(animar) {
  if (tienda) return tienda;
  const habia = !!leerGuardado();
  tienda = montarTienda(granjaEl, {
    alComprar: (op, efecto) => {
      if (!audio && !audioPrefs.mute) activarSonido(); // el clic de comprar vale como el gesto que pide el navegador
      eventos.cue(op.precio >= 1e6 ? 'compraGrande' : 'compra', null);
      granja.sincronizar(tienda.p);                   // el mono que se compró ya sale a caminar
      granja.respuesta(op, efecto);
    },
    alTinta: (k, efecto) => { eventos.cue('compraGrande', null); granja.respuesta({ nombre: { pluma: 'Pluma', imprenta: 'Imprenta', silbato: 'Silbato' }[k] }, efecto); },
    alTirar: () => granja.sincronizar(tienda.p),
    alBorrar: () => granja.sincronizar(tienda.p),
    alTic: () => granja.sincronizar(tienda.p),
    cobroSala: () => granja.cobro(),
  });
  granja.activar(tienda.p, { animar: animar ?? !habia });
  if (window.RM) window.RM.granja = { tienda, sala: granja };
  return tienda;
}

// Escalado: entero desde x2; entre x1 y x2 (notebooks con 1366–1536 px), fraccionario para no quedar diminuto (F4).
// F5: la capa de texto va en píxeles reales del dispositivo (D = k · devicePixelRatio) con glifos a escala entera f.
let k = 1;
function resize() {
  // en el celu, el lugar que de verdad se ve (sin la barra del navegador)
  const vv = globalThis.visualViewport, innerWidth = vv ? Math.min(vv.width, globalThis.innerWidth) : globalThis.innerWidth, innerHeight = vv ? Math.min(vv.height, globalThis.innerHeight) : globalThis.innerHeight;
  const ratio = Math.min(innerWidth / W, innerHeight / H), dpr = devicePixelRatio || 1;
  k = ratio >= 2 ? Math.floor(ratio) : Math.max(0.3, Math.floor(ratio * 100) / 100); // en el celu, más chico que 1: que entre entera
  // Celu: se juega solo acostado (parado, un cartel pide girarlo). Acostado, el texto y los botones van a 0,6 px CSS por
  // «píxel de texto» (letra de ~10 px), en vez de 1 píxel del dispositivo (con dpr 3 quedaba en letra de 5 px). 1 px era demasiado.
  const celu = matchMedia('(pointer: coarse)').matches && Math.min(innerWidth, innerHeight) < 600;
  const parado = celu && innerHeight > innerWidth;
  stage.classList.toggle('celu', celu && !parado);
  document.body.classList.toggle('girar', parado);
  const D = k * dpr, f = celu && !parado ? 0.6 * dpr : escalaTexto(D);
  const sw = W * k, sh = H * k;
  // el escenario arranca en un píxel entero del dispositivo: así la capa de texto no se remuestrea (nítida)
  const left = Math.round((innerWidth - sw) / 2 * dpr) / dpr, top = Math.round((innerHeight - sh) / 2 * dpr) / dpr;
  Object.assign(stage.style, { width: sw + 'px', height: sh + 'px', left: Math.max(0, left) + 'px', top: Math.max(0, top) + 'px' });
  stage.style.setProperty('--k', k);
  stage.style.setProperty('--u', f / dpr + 'px'); // un "píxel de texto": 1/16 del alto de una letra VGA
  scene.setHud(hud, D);
  hud.style.width = hud.width / dpr + 'px'; hud.style.height = hud.height / dpr + 'px';
}
addEventListener('resize', resize); globalThis.visualViewport?.addEventListener('resize', resize); resize();
botonPantalla(document.getElementById('arriba'));
// Vista grande del monitor: botón abajo a la derecha del marco (Esc o tocar afuera para volver)
const vista = new VistaGrande(stage, screen, scene);
// F9: medidor de fps de 60 s (D → «Medir 60 s», o solo con ?medir en la dirección)
const medidor = new Medidor(stage, debug, () => ({ W, H, k, hudW: hud.width, hudH: hud.height }),
  () => engine.count / Math.max(1, (screen.rows - 1) * screen.cols)); // espera a que la pantalla grande esté llena
matchMedia(`(resolution: ${devicePixelRatio}dppx)`).addEventListener?.('change', resize);

// Mouse: tooltip con el mono autor de la letra; pausa la pantalla mientras se mira
let mx = -1, my = -1;
canvas.addEventListener('mousemove', e => {
  const r = canvas.getBoundingClientRect(); mx = (e.clientX - r.left) / k; my = (e.clientY - r.top) / k;
  tipAt(e.clientX - r.left, e.clientY - r.top);
});
canvas.addEventListener('mouseleave', () => { mx = my = -1; tipAt(0, 0); });
function tipAt(sx, sy) {
  const cell = mx >= 0 && !scene.dark ? screen.cellAtPixel(mx, my) : null;
  screen.freeze(!!cell);
  scene.hoverCell = cell;
  let text = '', mk = -1;
  if (cell && cell.index >= 0) {
    mk = engine.monkeyAt(cell.index);
    const ch = KEYS[engine.keyAt(cell.index)];
    text = `Mono #${mk + 1} tecleó «${ch === ' ' ? 'espacio' : ch}»`;
  } else if (mx >= 0) {
    mk = scene.slotAt(mx, my);
    if (mk >= 0) {
      // el ritmo sin 'atento' (mientras lo mirás no teclea, pero el número es el suyo)
      const m = engine.monkeys[mk], r = x => x.toFixed(1).replace('.', ','), ref = m.baseRate * engine.speed, t = performance.now();
      const rate = ref * m.mods.reduce((a, x) => (x.type !== 'atento' && x.from <= t && t < x.until ? a * x.rateMul : a), 1);
      text = `Mono #${mk + 1} · ${r(rate)} teclas/s` + (Math.abs(rate - ref) > 1e-9 ? ` (sin interacciones ${r(ref)})` : '');
      if (tools.tool) text = (tools.tool === 'banana' ? 'Clic: darle una banana al ' : 'Clic: molestar al ') + `mono #${mk + 1}`;
    }
  }
  scene.hoverMonkey = mk; atencion = cell ? -1 : mk; // te mira solo si el mouse está sobre el mono (no sobre su letra)
  tip.hidden = !text; if (text) { tip.textContent = vga(text); tip.classList.toggle('long', text.length > 70); tip.style.left = Math.max(0, Math.min(sx + 14, stage.clientWidth - tip.offsetWidth - 4)) + 'px'; tip.style.top = sy + 16 + 'px'; }
}

addEventListener('keydown', e => { if (e.key === 'd' || e.key === 'D') debug.toggle(); });
canvas.addEventListener('click', e => {
  const r = canvas.getBoundingClientRect(), x = (e.clientX - r.left) / k, y = (e.clientY - r.top) / k;
  if (tools.tool) tools.apply(scene.slotAt(x, y), performance.now());
});

// Estado en verde LED en la etiqueta de la pantalla: velocidad y ritmo real del motor.
function status(now) {
  const r = engine.totalRate;
  screen.status = `${velTxt(engine.speed)} · ${r.toFixed(0)} letras/s`;
}

let prev = performance.now(), lawT = 0, wordsT = 0, stT = 0;
// Si un cuadro tira un error, el siguiente se pide igual (antes la animación quedaba tildada para siempre).
let errores = 0;
function loop(now) {
  requestAnimationFrame(loop);
  try { cuadro(now); } catch (e) {
    if (errores++ < 5) console.error('Error en un cuadro (la sala sigue):', e);
    for (const c of [scene.ctx, scene.hc]) if (c?.reset) { c.reset(); c.imageSmoothingEnabled = false; } // sin save() colgados ni transformaciones raras
  }
}
// El mono bajo el mouse deja de teclear y mira a la cámara, esperando (si no está en otra cosa: un evento, comiendo, la
// banana que le dura, letras del Quijote). Es un modificador del motor con ritmo 0: no teclea de verdad.
let atencion = -1, atendido = -1;
function atender(now) {
  const id = atencion, m = id >= 0 ? engine.monkeys[id] : null;
  const libre = m && !scene._activo(id, now).st && !scene.tiros?.has(id) && !m.forced && !m.mods.some(x => x.type === 'banana' && x.from <= now && now < x.until);
  if (atendido >= 0 && (atendido !== id || !libre)) { engine.removeModifiers(atendido, { tag: 'atento' }); atendido = -1; }
  if (libre && atendido !== id) { engine.addModifier(id, { type: 'atento', tag: 'atento', rateMul: 0, now }); atendido = id; }
}
function cuadro(now) {
  const dt = now - prev; prev = now;
  eventos.update(now);
  atender(now);
  const letras = engine.update(now);
  scene.onEvents(letras);
  if (audio) { audio.onLetras(letras); audio.paso(now); }
  tools.update(now);
  for (const h of detector.poll()) {
    const rare = h.palabra.length >= RARE_LEN;
    if (!granja?.activo) screen.mark(h.inicio, h.fin, rare ? 2 : 1, now); // con la granja, la pantalla marca las cobradas (granja_sala.js) // F11: fin real (si en el medio cayó una letra forzada, la saltea)
    wordsPanel.add(h); hallazgos.add(h, rare, now);
    eventos.onWord(h.palabra, now);
  }
  if (quijote.poll()) save();
  if (now - stT > 250) { stT = now; status(now); }
  if (paneles.abierto === 'palabras' && wordsPanel.dirty && now - wordsT > 250) { wordsT = now; wordsPanel.render(); }
  if (paneles.abierto === 'bitacora') bitacora.render();
  granja.cuadro(now);
  scene.render(now);
  vista.cuadro(now, eventos);
  prueba?.update(now);
  debug.frame(dt, now);
  if (paneles.abierto === 'ley' && now - lawT > 250) { lawT = now; law.update(now); }
  if (paneles.abierto === 'ley') law.cuadro(now); // el mono del camino camina en cada cuadro
}
law.update(performance.now()); status(performance.now());
requestAnimationFrame(loop);

window.RM = { engine, scene, screen, law, debug, KEYS, detector, quijote, wordsPanel, state, save, tools, hallazgos, INTER, eventos,
  paneles, velocidad, bitacora, ui, PAL, faltantes, fuenteOk, audio: null, cues, activarSonido, audioPrefs, controlesAudio, prueba, medidor, vista };
// Siempre en modo granja (la sala clásica quedó en la rama estatico). Quien entra por primera vez: la sala vacía, la
// tienda abierta y la plata justa para su primer chimpancé (G.primeraPartida); sin animar, así no se ven irse los 100.
if (leerGuardado()) abrirGranja(); else { abrirGranja(false); paneles.open('granja'); }
