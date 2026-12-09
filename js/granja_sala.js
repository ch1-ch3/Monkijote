// F18a (D65, D70): la granja dentro de la sala. Los monos de la partida se sientan en los 100 lugares: cada mono comprado
// entra caminando por la puerta, va a un lugar libre, se sienta y teclea letras de verdad. Pasados los 100, la sala se
// reparte en proporción a la granja y un cartel cuenta «la granja de afuera» (js/incremental/asientos.js).
// Además, la respuesta a cada compra: el papelito con el antes → después de la ley (js/incremental/compra.js).
//
// Cómo se apoya en lo que ya había:
// - Lugar vacío = modificador 'caminar' ×0 sin vencimiento: la escena lo dibuja como silla vacía y los eventos lo
//   saltean (está «ocupado»). El que entra es un caminante de los eventos (eventos.walkers), igual que el mono nuevo del
//   Quijote.
// - Teclean con el motor de siempre: chimpancé y mandril a su ritmo del juego (× bananas, pluma, releer y jefe de fila)
//   y con los pesos de tecla reales del cartel del macaco (modelo.pTecla). Capuchino, macaco y aullador no teclean letras
//   (en el juego tampoco): se sientan quietos con un modificador 'apoyo' ×0 que no los saca de los eventos.
import { KEYS } from './engine.js';
import { camino, tiempos, enLugar, enPiso } from './sala.js';
import * as M from './incremental/modelo.js';
import * as G from './incremental/granja.js';
import { repartir, ESPECIES_SALA, LUGARES } from './incremental/asientos.js';
import { fmtEntero } from './incremental/formato.js';
import { botonAyuda } from './incremental/ayudas.js';

const ENTRADA = { x: 320, y: 372 };          // la puerta (la misma de los eventos y del jefe)
const VEL = 30, ESCALON = 450;               // px/s a escala 1 (el mono nuevo del Quijote va a 28); ms entre uno y otro
const A_LA_VEZ = 6, MUCHOS = 24;             // caminantes a la vez; con más en la cola, el resto se sienta directo
const SALIDA_MS = 6000, SALE_MAX = 400;      // los que sobran se levantan de a uno: todos en ≤ 6 s (de a 0,4 s si son pocos)
const TOPE_RITMO = 8;                        // teclas/s por mono en la sala (con 10 bananas serían 57: la pantalla no se lee)
const FUERA = 'granja:fuera', APOYO = 'granja:apoyo';
const TECLEAN = new Set(['chimpance', 'mandril']);
// El orden en que se llenan los lugares: al azar pero fijo (si no, se llenan por filas y la sala queda torcida).
function orden(n) {
  let a = 1605; const rnd = () => { a = (a * 16807) % 2147483647; return a / 2147483647; };
  const o = [...Array(n).keys()];
  for (let i = n - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [o[i], o[j]] = [o[j], o[i]]; }
  return o;
}
const BANANA_GLOBOS = ['¡UH UH!', '¡AH AH!', '¡UUH!', '¡IH IH!'];
const JEFES = new Set(['capataz', 'capatazP', 'gerente', 'virrey']);

export class GranjaSala {
  constructor({ engine, scene, eventos, stage, cue = () => {}, llamarJefe = () => false }) {
    Object.assign(this, { engine, scene, eventos, stage, cue, llamarJefe });
    this.activo = false;
    this.orden = orden(scene.slots.length);
    this.lug = scene.slots.map(() => ({ esp: null, estado: 'vacio', w: null }));
    this.cola = [];            // lugares que esperan para entrar caminando
    this.clave = '';           // ritmo y pesos aplicados (si cambian, se recalculan)
    this.ultimo = null;        // el último reparto (para el cartel)
    // cartel de la granja de afuera
    const c = this.cartel = document.createElement('div');
    c.className = 'granja-afuera'; c.hidden = true;
    c.innerHTML = `La granja de afuera${botonAyuda('afuera', 'la granja de afuera')}<span class="n"></span><span class="m">monos</span>`;
    stage.append(c);
  }

  // Entra en modo granja con la partida p. animar: los que faltan entran caminando (si no, aparecen sentados).
  // Con animar, los 100 de la sala de siempre cuentan como sentados: los que la partida no tiene se levantan y se van.
  activar(p, { animar = false } = {}) {
    if (!this.activo) {
      this.activo = true;
      for (const s of this.scene.slots) {
        if (animar) { const L = this.lug[s.id]; L.esp = ESPECIES_SALA[s.variant % ESPECIES_SALA.length]; L.estado = 'sentado'; }
        else this._vaciar(s.id);
      }
    }
    this.sincronizar(p, performance.now(), animar);
  }

  // Lleva los lugares al reparto de la partida. Lo llama la tienda en cada tic (100 ms) y después de cada compra.
  sincronizar(p, now = performance.now(), animar = true) {
    if (!this.activo) return;
    const r = this.ultimo = repartir(p), quiere = r.adentro, hay = Object.fromEntries(ESPECIES_SALA.map(t => [t, 0]));
    for (const L of this.lug) if (L.esp) hay[L.esp]++;
    // sobran: se van (renuncias, borrador tirado). Primero los que todavía no llegaron a sentarse (esos desaparecen de
    // la cola o del pasillo); los sentados se levantan y salen caminando por la puerta, de a uno.
    const salen = [];
    for (const t of ESPECIES_SALA) {
      let n = hay[t] - quiere[t]; if (n <= 0) continue;
      const suyos = this.orden.filter(id => this.lug[id].esp === t).sort((a, b) => (this.lug[a].estado === 'sentado') - (this.lug[b].estado === 'sentado'));
      for (let i = 0; i < suyos.length && n > 0; i++, n--) {
        if (this.lug[suyos[i]].estado === 'sentado' && animar) salen.push(suyos[i]); else this._vaciar(suyos[i], now);
        hay[t]--;
      }
    }
    if (salen.length) {
      const paso = Math.min(SALE_MAX, SALIDA_MS / salen.length);
      let t0 = Math.max(now, this._proxSale || 0);
      for (const id of salen) { const L = this.lug[id]; L.sale = L.esp; L.esp = null; L.estado = 'sale'; L.tSale = t0; t0 += paso; }
      this._proxSale = t0;
    }
    // faltan: entran, a los lugares libres en el orden fijo (no los que se están yendo)
    const libres = this.orden.filter(id => !this.lug[id].esp && this.lug[id].estado !== 'sale');
    for (const t of ESPECIES_SALA) for (let n = quiere[t] - hay[t]; n > 0 && libres.length; n--) {
      const id = libres.shift(), L = this.lug[id];
      L.esp = t; L.estado = 'cola'; this.scene.slots[id].variant = ESPECIES_SALA.indexOf(t);
      if (animar) this.cola.push(id); else this._sentar(id, now, false);
    }
    this._ritmos(p);
    this._cartel(r);
  }

  // Cada cuadro: los que terminaron de caminar se sientan y salen los de la cola.
  cuadro(now) {
    if (!this.activo) return;
    let caminan = 0;
    for (const [id, L] of this.lug.entries()) {
      if (L.estado === 'sale') { // se levanta cuando le toca y, al llegar a la puerta, la silla queda libre
        if (!L.w && now >= L.tSale) this._salir(id, now);
        else if (L.w && now >= L.w.end) this._vaciar(id, now);
        continue;
      }
      if (L.estado !== 'entra') continue;
      if (now >= L.w.end) { this._sentar(id, now, true); continue; }
      caminan++;
    }
    if (this.cola.length > MUCHOS) { for (const id of this.cola.splice(0, this.cola.length - MUCHOS)) if (this.lug[id].estado === 'cola') this._sentar(id, now, false); }
    while (this.cola.length && caminan < A_LA_VEZ && now >= (this._proximo || 0)) {
      const id = this.cola.shift(); if (this.lug[id].estado !== 'cola') continue;
      this._entrar(id, now); caminan++; this._proximo = now + ESCALON;
    }
    // el pelaje lo pone la especie: si un evento (el Quijote) cambió el mono del lugar, al sentarse vuelve el de la granja
    if ((this._n = (this._n || 0) + 1) % 30 === 0) for (const [id, L] of this.lug.entries()) {
      if (L.estado !== 'sentado') continue;
      const v = ESPECIES_SALA.indexOf(L.esp);
      if (this.scene.slots[id].variant !== v && !this.eventos.walkers.some(w => w.id === id)) this.scene.slots[id].variant = v;
    }
  }

  // Cuántos se ven y cuántos están afuera (para las pruebas y la consola).
  estado() {
    const n = { sentados: 0, caminando: 0, cola: 0, saliendo: 0, vacios: 0 };
    for (const L of this.lug) n[L.estado === 'sentado' ? 'sentados' : L.estado === 'entra' ? 'caminando' : L.estado === 'cola' ? 'cola' : L.estado === 'sale' ? 'saliendo' : 'vacios']++;
    return { ...n, afuera: this.ultimo?.totalAfuera ?? 0, total: this.ultimo?.total ?? 0, cartel: this.cartel.hidden ? null : this.cartel.textContent };
  }

  // ---------------- La respuesta a la compra (D70) ----------------
  // efecto: compra.js. op: la opción comprada (o { nombre } para la tinta). En menos de 1 s: el papelito y, si no es un
  // mono (ese ya entra caminando), algo que se vea: el jefe pasa por los reclutadores y la banana se festeja.
  respuesta(op, efecto, now = performance.now()) {
    this.papelito(op.nombre, efecto);
    if (op.tipo) return;
    if (JEFES.has(op.id)) this.llamarJefe(now);
    else if (op.id === 'banana') {
      const sentados = this.lug.map((L, id) => (L.estado === 'sentado' ? id : -1)).filter(id => id >= 0 && !this.eventos.ocupado(id, now));
      for (let i = 0; i < Math.min(8, sentados.length); i++) {
        const j = i + Math.floor(Math.random() * (sentados.length - i)); [sentados[i], sentados[j]] = [sentados[j], sentados[i]];
        const t = now + i * 110;
        this.eventos._bubble(null, sentados[i], BANANA_GLOBOS[i % BANANA_GLOBOS.length], t, t + 1200, 'normal', true);
      }
      if (sentados.length) this.cue('aplauso', sentados[0]);
    }
  }
  // El papelito que sube: qué se compró y cómo cambió la ley (exacto; compra.js).
  papelito(que, efecto) {
    this._pap?.remove();
    const d = this._pap = document.createElement('div');
    d.className = 'granja-efecto'; d.setAttribute('role', 'status');
    const fila = c => `<div class="${c.clave === 'linea' && c.antes === c.despues ? 'igual' : c.mejora ? 'mejora' : 'peor'}">${c.txt}</div>`;
    const cambios = efecto.cambios.slice(0, 3);
    d.innerHTML = `<div><span class="que">${que}</span>${cambios[0]?.txt ?? ''}</div>` + cambios.slice(1).map(fila).join('');
    d.firstElementChild.className = cambios[0] && !(cambios[0].antes === cambios[0].despues) ? (cambios[0].mejora ? 'mejora' : 'peor') : 'igual';
    this.stage.append(d);
    setTimeout(() => { if (this._pap === d) { d.remove(); this._pap = null; } }, 3300);
  }

  // ---------------- Internos ----------------
  _vaciar(id, now = performance.now()) {
    const L = this.lug[id];
    if (L.w) this.eventos.walkers = this.eventos.walkers.filter(w => w !== L.w);
    L.esp = null; L.estado = 'vacio'; L.w = null; L.sale = null;
    this.engine.removeModifiers(id, { tag: APOYO });
    this.engine.addModifier(id, { type: 'caminar', tag: FUERA, rateMul: 0, now });
  }
  // Se levanta y camina hasta la puerta (el mismo caminante de los eventos, al revés que el que entra).
  _salir(id, now) {
    const L = this.lug[id], s = this.scene.slots[id];
    this.eventos._sacarDeEventos(id, now); // si estaba en un evento (comiendo, durmiendo…), lo deja
    for (const x of [...this.engine.monkeys[id].mods]) if (x.tag !== FUERA && x.type !== 'jefe') this.engine.removeModifiers(id, { tag: x.tag });
    this.engine.addModifier(id, { type: 'caminar', tag: FUERA, rateMul: 0, now });
    const { pts, cum } = tiempos(camino(enLugar(s), enPiso(ENTRADA)), VEL);
    L.w = { id, pts, cum, t0: now, fallAt: Infinity, fallEnd: Infinity, end: now + cum[cum.length - 1], variant: ESPECIES_SALA.indexOf(L.sale), granja: true };
    this.eventos.walkers.push(L.w);
    if (now - (this._sonoSale || -1e9) > 1500) { this._sonoSale = now; this.cue('entra', id); } // los pasos, no uno por mono
  }
  _entrar(id, now) {
    const L = this.lug[id], s = this.scene.slots[id];
    const { pts, cum } = tiempos(camino(enPiso(ENTRADA), enLugar(s)), VEL);
    L.w = { id, pts, cum, t0: now, fallAt: Infinity, fallEnd: Infinity, end: now + cum[cum.length - 1], variant: ESPECIES_SALA.indexOf(L.esp), granja: true };
    L.estado = 'entra';
    this.eventos.walkers.push(L.w);
    this.cue('entra', id);
  }
  _sentar(id, now, conGlobo) {
    const L = this.lug[id];
    if (L.w) this.eventos.walkers = this.eventos.walkers.filter(w => w !== L.w);
    L.w = null; L.estado = 'sentado';
    this.scene.slots[id].variant = ESPECIES_SALA.indexOf(L.esp);
    this.engine.removeModifiers(id, { tag: FUERA });
    if (TECLEAN.has(L.esp)) { this.engine.removeModifiers(id, { tag: APOYO }); this._ritmo(id, L.esp); }
    else this.engine.addModifier(id, { type: 'apoyo', tag: APOYO, rateMul: 0, now });
    if (conGlobo) {
      this.eventos._bubble(null, id, '¡UH AH!', now, now + 1300, 'normal', true);
      this.cue('sentarse', id);
    }
  }
  // Ritmo y pesos de tecla reales (los del sector de letras), recalculados solo si cambiaron.
  _ritmos(p) {
    const c = p.sec.plata.monos, f = G.CONF.jefeFila && c.mandril ? Math.pow(1 + c.mandril, G.CONF.jefeFila) : 1;
    const m = G.mult(p) * f, q = M.qMacacos(c.macaco || 0), clave = m + ':' + q;
    if (clave === this.clave) return;
    this.clave = clave; this.m = m; this.w = KEYS.map(ch => M.pTecla(ch, q, null));
    for (const [id, L] of this.lug.entries()) if (L.estado === 'sentado' && TECLEAN.has(L.esp)) this._ritmo(id, L.esp);
  }
  _ritmo(id, esp) {
    if (this.m == null) return;
    this.engine.setRate(id, Math.min(TOPE_RITMO, M.TIPOS[esp].ritmo * this.m));
    this.engine.setWeights(id, this.w);
  }
  _cartel(r) {
    const c = this.cartel, ver = r.totalAfuera > 0;
    if (c.hidden === ver) c.hidden = !ver;
    if (!ver) { this._afuera = 0; return; }
    const txt = fmtEntero(r.totalAfuera), n = c.querySelector('.n');
    if (n.textContent !== txt) {
      n.textContent = txt; c.querySelector('.m').textContent = r.totalAfuera === 1 ? 'mono' : 'monos';
      if (r.totalAfuera > (this._afuera || 0)) { c.classList.remove('salta-n'); void c.offsetWidth; c.classList.add('salta-n'); }
      this._afuera = r.totalAfuera;
    }
  }
}
export { LUGARES };
