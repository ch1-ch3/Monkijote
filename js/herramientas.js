// F3: barra de herramientas (molestar / banana / jefe), cursores pixel y el jefe que recorre el pasillo.
import { banana, molestar, jefeCerca, JEFE, BANANA } from './interacciones.js';
import { drawSprite, BOSS } from './sprites.js';
import { kDeY, camino, tiempos, enPiso, enParada, mundo, piso, PILA, RECOGER } from './sala.js';

// Íconos pixel 12×12 dibujados en código (mismo estilo que el atlas).
const ICONS = {
  molestar: ['....##......', '...#..#.##..', '...#..##..#.', '.###..#...#.', '#..#..#...#.', '#..#......#.', '#.........#.', '#.........#.', '.#.......#..', '..#.....#...', '...#####....', '............'],
  banana: ['.........##.', '.........#..', '........##..', '.......###..', '......###...', '.....####...', '...#####....', '.######.....', '#####.......', '.##.........', '............', '............'],
  jefe: ['.....##.....', '....####....', '...######...', '...######...', '...######...', '..########..', '..########..', '.##########.', '############', '.....##.....', '............', '............'],
};
const ICON_COL = { molestar: ['#e2b48a', '#5b3a24'], banana: ['#f5d63d', '#8a6d12'], jefe: ['#ffd966', '#8a6d12'] };

function iconCanvas(name, scale = 1) {
  const rows = ICONS[name], [fill, edge] = ICON_COL[name];
  const cv = document.createElement('canvas'); cv.width = 12 * scale + 2 * scale; cv.height = cv.width;
  const c = cv.getContext('2d');
  // contorno oscuro para que el cursor se vea sobre cualquier fondo
  c.fillStyle = '#111';
  for (let y = 0; y < 12; y++) for (let x = 0; x < 12; x++) if (rows[y][x] === '#')
    for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) c.fillRect((x + 1 + dx) * scale, (y + 1 + dy) * scale, scale, scale);
  for (let y = 0; y < 12; y++) for (let x = 0; x < 12; x++) if (rows[y][x] === '#') {
    const border = [[-1, 0], [1, 0], [0, -1], [0, 1]].some(([dx, dy]) => (rows[y + dy] || '')[x + dx] !== '#');
    c.fillStyle = border ? edge : fill; c.fillRect((x + 1) * scale, (y + 1) * scale, scale, scale);
  }
  return cv;
}

// F7 (D30): además de la recorrida que pide el usuario, el jefe va solo a despertar a cada mono que lleva
// JEFE_VISITA.esperaMs dormido: entra (o se desvía si ya está recorriendo), va por el pasillo hasta la fila, se para
// al lado del escritorio, lo despierta ("¡EY!" + carraspeo) y se va (o sigue la recorrida donde la dejó).
// Las visitas no tocan el enfriamiento del botón. Puro (sin DOM): se prueba con Node (tests/eventos.mjs).
export const JEFE_VISITA = { esperaMs: 10000, vel: 60, pausaMs: 1300, entrada: { x: 320, y: 372 }, tope: 9000 };
const PASILLO = 320;
const kDe = kDeY; // F10 (D49): perspectiva continua (js/sala.js)
const CERCA = { x: 60, z: 36 };
export const VIRREY_JEFE = { margenMs: 800 }; // F18b: sale a recibir al virrey si está libre hasta 0,8 s después de que el virrey entra
export const TECLADO = { agarraMs: 800, darMs: 900, retaMs: 1500 }; // F10 (D50): agarra el repuesto, se lo da, lo reta  // unidades del mundo: de un pasillo llega a los dos monos de cada lado; ±1 fila
// Recorrida del usuario: entra por adelante, sube por el pasillo hasta el fondo y vuelve (más lento al fondo).
// s se acota a [0, 1]: con s < 0 (el botón anota la hora del clic y el cuadro siguiente puede traer una hora unos ms
// anterior) la potencia daba NaN, la sombra del jefe tiraba un error y la animación se tildaba.
const yPatrulla = s => { s = Math.min(1, Math.max(0, s || 0)); const u = s < 0.5 ? s * 2 : (1 - s) * 2; return 372 - 252 * Math.pow(u, 0.8); };
// s de la ida de la recorrida que pasa por la altura y (para retomarla desde ahí)
const sPatrulla = y => Math.min(0.5, Math.max(0, Math.pow(Math.max(0, (372 - y) / 252), 1 / 0.8) / 2));
// Tramos rectos en el piso, a vel px/s cuando k = 1 (parejo en el mundo: más lento en pantalla cuanto más al fondo).
export function ruta(pts, t0, vel = JEFE_VISITA.vel) {
  const r = tiempos(pts, vel);
  return { pts: r.pts, cum: r.cum, t0, fin: t0 + r.cum[r.cum.length - 1] };
}
// F10 (D49): de un punto del piso a otro por los pasillos (el de su lado, el cruzado de adelante y el del otro)
const porPasillos = (a, b) => camino(enPiso(a), b.carril != null ? b : enPiso(b));
export function enRuta(r, now) {
  const t = now - r.t0, { pts, cum } = r;
  if (t <= 0) return { ...pts[0] };
  for (let i = 1; i < pts.length; i++) if (t <= cum[i]) { const u = (t - cum[i - 1]) / (cum[i] - cum[i - 1] || 1), p = pts[i - 1], q = pts[i]; return { x: p.x + (q.x - p.x) * u, y: p.y + (q.y - p.y) * u }; }
  return { ...pts[pts.length - 1] };
}
// Dónde se para el jefe para despertar al mono del lugar sl: en el pasillo, detrás de la silla.
export function puntoEscritorio(sl) { return { ...sl.parada }; }

export class Jefe {
  constructor(engine, scene, { onBossNear = () => {}, eventos = null } = {}) {
    this.engine = engine; this.scene = scene; this.onBossNear = onBossNear; // gancho para F4: despertar dormidos
    this.eventos = eventos; // F7: si está, el jefe despierta a los dormidos (eventos.dormidosPendientes / despertarPorJefe)
    this.t0 = -1e9; this.cooldownUntil = 0; this.near = new Set(); this.log = [];
    this.patrulla = null;   // { hecho: ms de recorrida ya hechos, desde: instante en que la retomó } mientras recorre
    this.visita = null;     // { id, fase: 'ida' | 'pausa' | 'vuelta', r: ruta, hasta }
    this.pos = null; this.visitas = [];
    this.quijotes = []; // F11: { id, sale, llega } de cada vez que fue a cortar al del Quijote
    this.robos = [];    // F10: { id, sale, llega } de cada banana que fue a robar
    this.teclados = []; // F10 (D50): { id, sale, agarra, llega } de cada teclado de repuesto que llevó
    this.guerras = [];  // { id, sale, llega } de cada guerra de aviones que fue a cortar
    this.resbalones = []; // F12: { id, sale, cae, llega } de cada cáscara que pisó (id: el dueño, al que echa)
  if (eventos) eventos.hayJefe = true; // el Quijote solo sale si hay jefe: siempre lo echa él
  }
  get active() { return this.scene.boss !== null; }
  get visitando() { return this.visita ? this.visita.id : null; }
  cooldown(now) { return Math.max(0, this.cooldownUntil - now); }
  call(now) {
    if (now < this.cooldownUntil || this.patrulla) return false;
    this.t0 = now; this.cooldownUntil = now + JEFE.cooldownMs; this.near.clear();
    // si está en una visita, la recorrida arranca desde la altura de esa fila cuando termine
    this.patrulla = { hecho: this.visita && this.pos ? sPatrulla(this.pos.y) * JEFE.walkMs : 0, desde: now };
    if (this.visita?.fase === 'vuelta' && this.pos) this._volver(this.pos, now); // ya se iba: ahora vuelve a la recorrida
    this.log.push({ t: now, ev: 'llamado' });
    return true;
  }
  _pendiente(now) {
    if (!this.eventos) return null;
    for (const d of this.eventos.dormidosPendientes(now, JEFE_VISITA.esperaMs)) if (d.id !== this.visita?.id) return d.id;
    return null;
  }
  _pts(id, desde) {
    return porPasillos(desde, enParada(this.scene.slots[id]));
  }
  _irA(id, desde, now, kind = 'dormido') {
    if (this.visita?.kind === 'teclado' && !this.visita.dado) this.eventos?.tecladoDevuelto?.(this.visita.id); // lo deja para después
    this.visita = { id, fase: 'ida', r: ruta(this._pts(id, desde), now), desde: now, kind };
    if (kind === 'quijote') { this.quijotes.push({ id, sale: now }); this.log.push({ t: now, ev: 'quijote', id }); return; }
    if (kind === 'robo') { this.robos.push({ id, sale: now }); this.log.push({ t: now, ev: 'robo', id }); return; }
    if (kind === 'guerra') { this.guerras.push({ id, sale: now }); this.log.push({ t: now, ev: 'guerra', id }); return; }
    this.visitas.push({ id, sale: now }); this.log.push({ t: now, ev: 'visita', id });
  }
  // F11 (D37): ¿hay que salir ya a cortar al del Quijote? Sale cuando la caminata desde donde está (o desde la entrada)
  // lo hace llegar justo en la letra del corte. Tiene prioridad sobre los dormidos y la recorrida (las retoma después).
  _quijoteYa(now) {
    const q = this.eventos?.quijotePendiente?.();
    if (!q || this.visita?.kind === 'quijote') return null;
    const desde = this.pos ? { x: this.pos.x, y: this.pos.y } : { ...JEFE_VISITA.entrada };
    if (q.aviso) return q.avisadoEn != null && now >= q.avisadoEn ? { ...q, desde } : null; // lo frenó un compañero: sale cuando le avisan
    return now + ruta(this._pts(q.id, desde), 0).fin >= q.tCorte ? { ...q, desde } : null;
  }
  _moverQuijote(v, now) {
    if (v.fase === 'ida') {
      if (!this.eventos.quijoteActivo(v.id)) { this._volver(enRuta(v.r, now), now); return this._mover(now); } // ya no está
      if (now >= v.r.fin) {
        v.fase = 'pausa'; v.hasta = now + (this.eventos.cfg?.quijote?.pausaMs ?? JEFE_VISITA.pausaMs);
        this.quijotes[this.quijotes.length - 1].llega = now;
        this.eventos.jefeLlegaQuijote(v.id, now);
      }
      return { ...enRuta(v.r, now), parado: v.fase === 'pausa' };
    }
    if (v.fase === 'pausa') {
      const p = enRuta(v.r, now);
      if (now < v.hasta) return { ...p, parado: true };
      // se lo lleva: por el pasillo hasta la salida (la entrada, abajo); el mono camina detrás
      const r = ruta(porPasillos(p, JEFE_VISITA.entrada), now);
      this.visita = { id: v.id, fase: 'llevar', r, kind: 'quijote' };
      this.eventos.quijoteSeVa(v.id, r, now);
      return this._mover(now);
    }
    return this._llevarAfuera(v, now);
  }
  // Se lleva a un mono hasta la salida (visita.r); ahí el mono se va y él sigue la recorrida, si estaba en una (D54).
  _llevarAfuera(v, now) {
    if (now < v.r.fin) return enRuta(v.r, now);
    const fin = enRuta(v.r, now);
    this.visita = null;
    if (this.patrulla) { this._volver(fin, now); return this._mover(now); } // vuelve a la recorrida desde la puerta
    return this._mover(now);
  }
  // F12 (D54): ruta desde donde está (o desde la puerta, si no está en la sala) hasta un punto del piso, por los pasillos.
  caminarA(punto, now, desde = null) {
    return ruta(porPasillos(desde ?? (this.pos ? { x: this.pos.x, y: this.pos.y } : { ...JEFE_VISITA.entrada }), punto), now);
  }
  // F12: sale de la puerta hacia la cáscara del dueño, la pisa, se cae, se levanta, ruge, va al lugar del que la tiró y se lo lleva.
  _irAResbalon(q, now) {
    if (this.patrulla) this.patrulla.hecho += now - this.patrulla.desde;
    this.visita = { id: q.id, fase: 'ida', r: this.caminarA(q.punto, now), kind: 'resbalon' };
    this.resbalones.push({ id: q.id, sale: now }); this.log.push({ t: now, ev: 'resbalon', id: q.id });
    this.eventos.jefeSaleResbalon(now);
  }
  _moverResbalon(v, now) {
    const c = this.eventos.cfg?.resbalonJefe ?? { caidaMs: 2600, levantaMs: 900, rugeMs: 1700, pausaMs: 1500 }, reg = this.resbalones[this.resbalones.length - 1];
    if (v.fase === 'ida') {
      if (!this.eventos.resbalonEnCurso()) { this._volver(enRuta(v.r, now), now); return this._mover(now); } // se canceló
      if (now < v.r.fin) return enRuta(v.r, now);
      v.fase = 'cae'; v.t0 = now; reg.cae = now; this.eventos.jefePisaCascara(now);
    }
    if (v.fase === 'cae') {
      const p = enRuta(v.r, now), d = now - v.t0;
      if (d < c.caidaMs) return { ...p, parado: true, accion: 'cae', accionT: d };
      if (d < c.caidaMs + c.levantaMs) return { ...p, parado: true, accion: 'levanta', accionT: d - c.caidaMs };
      v.fase = 'ruge'; v.t1 = now; this.eventos.jefeRugeResbalon(now);
    }
    if (v.fase === 'ruge') {
      const p = enRuta(v.r, now);
      if (now - v.t1 < c.rugeMs) return { ...p, parado: true, accion: 'ruge', accionT: now - v.t1 };
      v.fase = 'va'; v.r = this.caminarA(enParada(this.scene.slots[v.id]), now, p);
    }
    if (v.fase === 'va') {
      if (now < v.r.fin) return enRuta(v.r, now);
      v.fase = 'pausa'; v.hasta = now + c.pausaMs; reg.llega = now; this.eventos.jefeLlegaDueno(v.id, now);
    }
    if (v.fase === 'pausa') {
      const p = enRuta(v.r, now);
      if (now < v.hasta) return { ...p, parado: true }; // lo señala y le grita (reta)
      const r = ruta(porPasillos(p, JEFE_VISITA.entrada), now);
      this.visita = { id: v.id, fase: 'llevar', r, kind: 'resbalon' };
      this.eventos.jefeEchaDueno(v.id, r, now);
      return this._mover(now);
    }
    return this._llevarAfuera(v, now);
  }
  // F18b: recibe al virrey. Sale cuando el virrey entra (va más rápido: siempre adelante de la comitiva) a su lugar, una
  // fila más atrás de donde el virrey se para; lo espera acomodándose el saco, le hace la reverencia cuando llega y se
  // queda hasta que la comitiva sale (así no la cruza en el pasillo). Si está ocupado cuando el virrey entra, no va.
  _irAVirrey(q, now) {
    const r = this.caminarA(q.punto, now);
    if (now > q.sale + VIRREY_JEFE.margenMs || r.fin > q.llega - VIRREY_JEFE.margenMs) { this.eventos.jefeSaleVirrey(q, now, false); return; } // ya no llega antes: no va
    if (this.patrulla) this.patrulla.hecho += now - this.patrulla.desde;
    this.visita = { id: null, fase: 'ida', r, kind: 'virrey', q };
    this.log.push({ t: now, ev: 'virrey' }); this.eventos.jefeSaleVirrey(q, now);
  }
  _moverVirrey(v, now) {
    const q = v.q, p = enRuta(v.r, now);
    if (v.fase === 'ida') {
      if (now < v.r.fin) return p;
      v.fase = 'espera'; v.vuelta = Math.max(q.hasta + 1500, q.fin + 1500 - ruta(porPasillos(p, JEFE_VISITA.entrada), 0).fin);
    }
    if (now < q.llega) return { ...p, parado: true };
    if (now < q.llega + q.reverenciaMs) return { ...p, parado: true, accion: 'reverencia', accionT: now - q.llega };
    if (now < v.vuelta) return { ...p, parado: true };
    this._volver(p, now); return this._mover(now);
  }
  // F10 (D48): va al escritorio del que saca la banana, se la roba y se la come ahí parado (comerMs); después se va.
  _moverRobo(v, now) {
    if (v.fase === 'ida') {
      if (!this.eventos.roboPendiente()) { this._volver(enRuta(v.r, now), now); return this._mover(now); } // ya no está
      if (now >= v.r.fin) {
        v.fase = 'pausa'; v.hasta = now + (this.eventos.cfg?.robo?.comerMs ?? 4000);
        this.robos[this.robos.length - 1].llega = now;
        this.eventos.jefeRoba(v.id, now);
      }
      return { ...enRuta(v.r, now), parado: v.fase === 'pausa', comiendo: v.fase === 'pausa' };
    }
    const p = enRuta(v.r, now);
    if (now < v.hasta) return { ...p, parado: true, comiendo: true };
    if (!v.cascara) { v.cascara = true; this._tiraCascara(p, now); } // terminó: la cáscara por encima del hombro, al piso
    const sig = this._pendiente(now);
    if (sig != null) this._irA(sig, p, now); else this._volver(p, now);
    return this._mover(now);
  }
  _tiraCascara(p, now) {
    const sc = this.scene; if (!sc.vuelaCascara) return;
    const k = kDe(p.y), y = Math.min(350, p.y + 4 + Math.random() * 14), a = { x: p.x + (Math.random() < 0.5 ? -1 : 1) * (10 + Math.random() * 12) * k, y, k: kDe(y) };
    sc.vuelaCascara({ x: p.x, y: p.y - 30 * k }, a, now, a.x < p.x ? -1 : 1);
  }
  // Guerra de aviones: va hasta uno de los que tiran, la corta y los reta (retoMs); después sigue con lo suyo.
  _moverGuerra(v, now) {
    if (v.fase === 'ida') {
      if (!this.eventos.guerraPendiente()) { this._volver(enRuta(v.r, now), now); return this._mover(now); } // ya terminó
      if (now >= v.r.fin) {
        v.fase = 'pausa'; v.hasta = now + (this.eventos.cfg?.avion?.retoMs ?? 1800);
        this.guerras[this.guerras.length - 1].llega = now;
        this.eventos.jefeCortaGuerra(v.id, now);
      }
      return { ...enRuta(v.r, now), parado: v.fase === 'pausa' };
    }
    const p = enRuta(v.r, now);
    if (now < v.hasta) return { ...p, parado: true };
    const sig = this._pendiente(now);
    if (sig != null) this._irA(sig, p, now); else this._volver(p, now);
    return this._mover(now);
  }
  // F10 (D50): al que rompió el teclado: va a la pila de repuestos de su lado, agarra uno, se lo lleva y lo reta.
  _irATeclado(id, desde, now) {
    const sl = this.scene.slots[id], lado = sl.wx < 0 ? 0 : 1;
    this.eventos.jefeVaConTeclado(id);
    this.visita = { id, fase: 'ida', r: ruta(porPasillos(desde, RECOGER[lado]), now), kind: 'teclado', lado };
    this.teclados.push({ id, sale: now }); this.log.push({ t: now, ev: 'teclado', id });
  }
  _moverTeclado(v, now) {
    const pila = piso(PILA[v.lado].X, PILA[v.lado].Z).x, reg = this.teclados[this.teclados.length - 1];
    if (v.fase === 'ida') {
      if (now < v.r.fin) return enRuta(v.r, now);
      v.fase = 'agarra'; v.hasta = now + TECLADO.agarraMs; reg.agarra = now; this.scene.sacarTeclado?.(v.lado, now);
    }
    if (v.fase === 'agarra') {
      const p = enRuta(v.r, now);
      if (now < v.hasta) return { ...p, parado: true, accion: 'agarra', mira: pila };
      v.fase = 'lleva'; v.r = ruta(porPasillos(p, enParada(this.scene.slots[v.id])), now);
    }
    if (v.fase === 'lleva') {
      if (now < v.r.fin) return { ...enRuta(v.r, now), accion: 'lleva' };
      v.fase = 'da'; v.llega = now; reg.llega = now;
    }
    const p = enRuta(v.r, now);
    if (!v.dado && now - v.llega >= TECLADO.darMs) { v.dado = true; this.eventos.jefeDaTeclado(v.id, now); }
    if (now - v.llega < TECLADO.darMs + TECLADO.retaMs) return { ...p, parado: true, accion: v.dado ? 'reta' : 'da' };
    const sig = this._pendiente(now);
    if (sig != null) this._irA(sig, p, now); else this._volver(p, now);
    return this._mover(now);
  }
  _volver(desde, now) {
    const fin = this.patrulla ? { x: PASILLO, y: yPatrulla(this.patrulla.hecho / JEFE.walkMs) } : { ...JEFE_VISITA.entrada };
    this.visita = { id: null, fase: 'vuelta', r: ruta(porPasillos(desde, fin), now) };
  }
  // Posición del jefe en este cuadro (null = fuera de escena).
  _mover(now) {
    const q = this._quijoteYa(now);
    if (q) {
      if (this.patrulla && !this.visita) this.patrulla.hecho += now - this.patrulla.desde; // guarda la recorrida
      this._irA(q.id, q.desde, now, 'quijote');
    }
    if (!this.visita && this.eventos?.roboPendiente?.()) { // F10: la banana, si no está ocupado con otra visita
      if (this.patrulla) this.patrulla.hecho += now - this.patrulla.desde;
      const p = this.pos ? { x: this.pos.x, y: this.pos.y } : { ...JEFE_VISITA.entrada };
      this._irA(this.eventos.roboPendiente().id, p, now, 'robo');
    }
    if (!this.visita && this.eventos?.guerraPendiente?.()) { // guerra de aviones, si no está ocupado con otra visita
      if (this.patrulla) this.patrulla.hecho += now - this.patrulla.desde;
      const p = this.pos ? { x: this.pos.x, y: this.pos.y } : { ...JEFE_VISITA.entrada };
      this._irA(this.eventos.guerraPendiente().id, p, now, 'guerra');
    }
    if (!this.visita && this.eventos?.resbalonPendiente?.()) this._irAResbalon(this.eventos.resbalonPendiente(), now); // F12
    if (!this.visita && this.eventos?.virreyPendiente?.()) this._irAVirrey(this.eventos.virreyPendiente(), now); // F18b
    const tp = this.eventos?.tecladoPendiente?.();
    if (tp && (!this.visita || this.visita.fase === 'vuelta')) { // F10 (D50): un teclado roto, si no está ocupado con otra visita
      if (this.patrulla && !this.visita) this.patrulla.hecho += now - this.patrulla.desde;
      this._irATeclado(tp.id, this.pos ? { x: this.pos.x, y: this.pos.y } : { ...JEFE_VISITA.entrada }, now);
    }
    const v = this.visita;
    if (v && v.kind === 'teclado') return this._moverTeclado(v, now);
    if (v && v.kind === 'quijote') return this._moverQuijote(v, now);
    if (v && v.kind === 'robo') return this._moverRobo(v, now);
    if (v && v.kind === 'guerra') return this._moverGuerra(v, now);
    if (v && v.kind === 'resbalon') return this._moverResbalon(v, now);
    if (v && v.kind === 'virrey') return this._moverVirrey(v, now);
    if (v) {
      if (v.fase === 'ida') {
        if (!this.eventos.dormido(v.id)) { this._volver(enRuta(v.r, now), now); return this._mover(now); } // ya lo despertaron
        if (now >= v.r.fin) {
          v.fase = 'pausa'; v.hasta = now + JEFE_VISITA.pausaMs;
          const vis = this.visitas[this.visitas.length - 1]; vis.llega = now;
          this.eventos.despertarPorJefe(v.id, now);
        }
        return { ...enRuta(v.r, now), parado: v.fase === 'pausa' };
      }
      if (v.fase === 'pausa') {
        const p = enRuta(v.r, now);
        if (now < v.hasta) return { ...p, parado: true };
        const sig = this._pendiente(now);
        if (sig != null) this._irA(sig, p, now); else this._volver(p, now);
        return this._mover(now);
      }
      // vuelta
      if (now < v.r.fin) return enRuta(v.r, now);
      this.visita = null;
      if (this.patrulla) this.patrulla.desde = now;
      else return null;
    }
    const sig = this._pendiente(now);
    if (this.patrulla) {
      const hecho = this.patrulla.hecho + (now - this.patrulla.desde);
      if (hecho >= JEFE.walkMs) { this.patrulla = null; return sig != null ? (this._irA(sig, { ...JEFE_VISITA.entrada }, now), this._mover(now)) : null; }
      const p = { x: PASILLO, y: yPatrulla(hecho / JEFE.walkMs) };
      if (sig != null) { this.patrulla.hecho = hecho; this._irA(sig, p, now); return this._mover(now); }
      return p;
    }
    if (sig != null) { this._irA(sig, { ...JEFE_VISITA.entrada }, now); return this._mover(now); }
    return null;
  }
  update(now) {
    const p = this._mover(now);
    if (!p) { if (this.active) { this.scene.boss = null; this.near.clear(); this.log.push({ t: now, ev: 'salió' }); } this.pos = null; return; }
    this.pos = p;
    const k = kDe(p.y - 1), x = p.parado ? p.x : p.x + Math.sin(now / 260) * k;
    const mp = mundo(p), radius = { rx: CERCA.x * 0.58 * k, ry: CERCA.z * k * 100 / mp.Z }; // la zona de CERCA, vista en el piso
    this.scene.boss = { x, y: p.y, k, frame: p.parado ? 0 : Math.floor(now / 140) % 4, radius, visita: this.visitando, parado: !!p.parado, comiendo: !!p.comiendo, lleva: this.visita?.fase === 'llevar', accion: p.accion || null, accionT: p.accionT ?? 0, mira: p.mira ?? null };
    const now2 = new Set(), m = mundo(p); // F10 (D49): cerca = en el mundo (los de al lado del pasillo por donde pasa, ±1 fila)
    for (const sl of this.scene.slots) {
      const dx = sl.wx != null ? (sl.wx - m.X) / CERCA.x : (this.scene.center(sl.id).x - x) / radius.rx, dy = sl.wx != null ? (sl.wz - m.Z) / CERCA.z : (this.scene.center(sl.id).y - p.y) / radius.ry;
      if (dx * dx + dy * dy <= 1) {
        now2.add(sl.id); jefeCerca(this.engine, sl.id, now);
        // al que va a despertar lo despierta él al llegar ("¡EY!"), no al pasar cerca
        if (!this.near.has(sl.id) && !(sl.id === this.visitando && this.visita.fase === 'ida')) this.onBossNear(sl.id);
      }
    }
    this.near = now2;
  }
}

export class Herramientas {
  constructor(root, canvas, engine, scene, { onApply = () => {} } = {}) {
    this.root = root; this.canvas = canvas; this.engine = engine; this.scene = scene; this.onApply = onApply;
    this.tool = null; this.pendingPeels = []; this.applied = [];
    this.jefe = new Jefe(engine, scene, { onBossNear: id => this.onBossNear(id) });
    this.cursors = {};
    for (const n of ['molestar', 'banana']) this.cursors[n] = `url(${iconCanvas(n, 2).toDataURL()}) 14 14, pointer`;
    const btn = (name, label, key) => {
      const b = document.createElement('button'); b.type = 'button'; b.dataset.tool = name;
      b.append(iconCanvas(name, 1)); const sp = document.createElement('span'); sp.textContent = label; b.append(sp);
      const k = document.createElement('span'); k.className = 'kbd'; k.textContent = key; b.append(k);
      root.append(b); return b;
    };
    this.bMol = btn('molestar', 'Molestar', '1'); this.bBan = btn('banana', 'Banana', '2'); this.bJefe = btn('jefe', 'Llamar al jefe', '3');
    this.cd = document.createElement('div'); this.cd.className = 'cd'; this.bJefe.append(this.cd);
    this.jefeLabel = this.bJefe.querySelector('span');
    for (const b of [this.bMol, this.bBan]) b.addEventListener('click', () => this.select(this.tool === b.dataset.tool ? null : b.dataset.tool));
    this.bJefe.addEventListener('click', () => this.callBoss());
    addEventListener('keydown', e => {
      if (e.key === 'Escape') this.select(null);
      else if (e.key === '1') this.select(this.tool === 'molestar' ? null : 'molestar');
      else if (e.key === '2') this.select(this.tool === 'banana' ? null : 'banana');
      else if (e.key === '3') this.callBoss();
    });
    canvas.addEventListener('contextmenu', e => { if (this.tool) { e.preventDefault(); this.select(null); } });
    this.select(null);
  }
  onBossNear(id) { /* F4: despertar al mono si está dormido */ }
  select(tool) {
    this.tool = tool;
    this.bMol.setAttribute('aria-pressed', String(tool === 'molestar'));
    this.bBan.setAttribute('aria-pressed', String(tool === 'banana'));
    this.canvas.style.cursor = tool ? this.cursors[tool] : '';
    this.scene.toolHover = !!tool;
  }
  callBoss(now = performance.now()) { return this.jefe.call(now); }
  // Aplica la herramienta elegida al mono id. Devuelve true si hizo algo.
  apply(id, now = performance.now()) {
    if (!this.tool || id < 0) return false;
    if (this.tool === 'banana') { banana(this.engine, id, now); this.pendingPeels.push({ id, at: now + BANANA.eatMs }); }
    else if (this.tool === 'molestar') molestar(this.engine, id, now);
    this.applied.push({ t: now, tool: this.tool, id });
    this.onApply(this.tool, id);
    return true;
  }
  update(now) {
    this.jefe.update(now);
    while (this.pendingPeels.length && this.pendingPeels[0].at <= now) this.scene.addPeel(this.pendingPeels.shift().id);
    const cd = this.jefe.cooldown(now), busy = !!this.jefe.patrulla, vis = this.jefe.visitando, quij = this.jefe.visita?.kind === 'quijote' || this.jefe.visita?.kind === 'resbalon', robo = this.jefe.visita?.kind === 'robo', guerra = this.jefe.visita?.kind === 'guerra';
    const dis = cd > 0 || busy;
    if (this.bJefe.disabled !== dis) this.bJefe.disabled = dis;
    const txt = busy ? 'El jefe está recorriendo...' : guerra ? 'El jefe va a cortar la guerra de aviones' : robo ? `El jefe va por la banana del #${vis + 1}` : quij ? `El jefe va a buscar al #${vis + 1}` : vis != null ? `El jefe va a despertar al #${vis + 1}` : cd > 0 ? `Jefe en ${Math.ceil(cd / 1000)} s` : 'Llamar al jefe';
    if (this.jefeLabel.textContent !== txt) this.jefeLabel.textContent = txt;
    this.cd.style.width = (cd > 0 ? (1 - cd / JEFE.cooldownMs) * 100 : 0) + '%';
  }
}

// Atlas del jefe como imagen (para revisar el sprite nuevo).
export function bossPreview(k = 4) {
  const cv = document.createElement('canvas'); cv.width = 4 * 16 * k; cv.height = 16 * k;
  const c = cv.getContext('2d'); c.imageSmoothingEnabled = false;
  for (let f = 0; f < 4; f++) drawSprite(c, BOSS, 'caminar', f, f * 16 * k, 0, k);
  return cv;
}

// F5 (D22): selector de velocidad en la barra: ½x, 1x, 2x, 3x. Multiplica el ritmo base de todos los monos
// (engine.setSpeed); banana, jefe y eventos siguen multiplicando encima. onChange guarda la elección.
export const VELOCIDADES = [0.5, 1, 2, 3];
export class Velocidad {
  constructor(root, engine, { inicial = 1, onChange = () => {} } = {}) {
    this.engine = engine; this.onChange = onChange;
    const box = document.createElement('div'); box.className = 'vel'; box.setAttribute('role', 'group'); box.setAttribute('aria-label', 'Velocidad');
    const lab = document.createElement('span'); lab.className = 'vel-lab'; lab.textContent = 'Velocidad'; box.append(lab);
    this.btns = VELOCIDADES.map(v => {
      const b = document.createElement('button'); b.type = 'button'; b.dataset.vel = v;
      b.textContent = (v === 0.5 ? '½' : v) + 'x'; b.title = v === 1 ? '1x: ~1 tecla/s por mono (~100 letras/s)' : `${b.textContent}: ritmo base por ${String(v).replace('.', ',')}`;
      b.addEventListener('click', () => this.set(v));
      box.append(b); return b;
    });
    root.append(box);
    this.set(VELOCIDADES.includes(inicial) ? inicial : 1, false);
  }
  set(v, notify = true) {
    this.engine.setSpeed(v); // en el reloj del motor: no se pierde ni se adelanta ninguna letra
    for (const b of this.btns) b.setAttribute('aria-pressed', String(Number(b.dataset.vel) === v));
    if (notify) this.onChange(v);
  }
}
