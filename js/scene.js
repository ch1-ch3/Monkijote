// Escena: sala prerenderizada + 100 monos + pantalla. No genera letras; solo dibuja el estado del motor.
import { drawSprite, VARIANTS, CELL, BOSS, drawProp, drawBubble, bubbleSize } from './sprites.js';
import { drawText, GW, GH } from './font.js';
import { PAL } from './paleta.js';
import { MOLESTAR } from './interacciones.js';
import { CFG as EV, walkerPos, bolloPos } from './eventos.js';

export const W = 640, H = 360;
export const ROWS = [ // escala del sprite, y (arriba del cuadro), monos en la fila, mitad del pasillo
  { k: 1, y: 106, n: 20, aisle: 30 }, { k: 1, y: 120, n: 20, aisle: 32 }, { k: 1, y: 134, n: 20, aisle: 34 },
  { k: 2, y: 152, n: 12, aisle: 44 }, { k: 2, y: 192, n: 12, aisle: 52 },
  { k: 3, y: 240, n: 8, aisle: 64 }, { k: 3, y: 296, n: 8, aisle: 76 },
];
// Ubicación de los 100 monos (puro, sin DOM: lo usan los eventos y las pruebas de Node).
export function buildSlots() {
  const out = []; let id = 0;
  for (let ri = 0; ri < ROWS.length; ri++) {
    const R = ROWS[ri], size = CELL * R.k, per = R.n / 2;
    for (const side of [-1, 1]) {
      const inner = 320 + side * R.aisle, outer = side < 0 ? 6 : W - 6;
      const span = Math.abs(outer - inner), step = Math.min(span / per, size + 6);
      const start = side < 0 ? inner - step : inner;
      for (let j = 0; j < per; j++) {
        const x = Math.round(side < 0 ? inner - (j + 1) * step + (step - size) / 2 : inner + j * step + (step - size) / 2);
        out.push({ id: id++, x, y: R.y, k: R.k, row: ri, variant: (id * 5 + (id >> 3)) % VARIANTS });
      }
    }
  }
  out.sort((a, b) => a.row - b.row || a.x - b.x); out.forEach((s, i) => (s.id = i));
  return out;
}

const ANIM_MS = 110;
// F4: prioridad de dibujo cuando un mono tiene varios efectos; tipos sin cartel de ritmo (son visuales); parpadeo de la luz
const PRI = { comer: 9, caminar: 8, roto: 7, paignton: 6, susto: 6, dormido: 5, quijote: 5, bostezo: 4, mirar: 4, grito: 4, tos: 3, shh: 3, critico: 2, bollo: 2, molestar: 1 };
const NO_LABEL = new Set(['grito', 'shh', 'susto', 'bostezo', 'tos', 'caminar', 'critico', 'bollo', 'apagon', 'jefe', 'quijote', 'mirar']);
const FLICKER = [1, 0, 1, 1, 0, 0, 1, 0];
const BUB_COL = { normal: '#1b2230', grito: '#c0262d', zzz: '#3a5bc7', golpe: '#a0430a' };
export const MAX_PEELS = 40;
// F5: escala de la capa de texto. D = píxeles de dispositivo por píxel lógico; f = escala entera de los glifos 8×16.
export const escalaTexto = D => (D >= 4 ? Math.floor(D / 2) : 1);

export class Scene {
  constructor(canvas, engine, screen) {
    this.cv = canvas; this.ctx = canvas.getContext('2d'); this.ctx.imageSmoothingEnabled = false;
    this.engine = engine; this.screen = screen;
    this.bg = this._buildBackground();
    this.slots = this._buildSlots();
    this.mon = this.slots.map(() => ({ last: -1e9, phase: 0 }));
    this.hoverMonkey = -1; this.hoverCell = null;
    this.strip = null;      // franja de hallazgos (Hallazgos), la pone main.js
    this.peels = [];        // cáscaras en el piso: {x, y, k}
    this.boss = null;       // {x, y (pies), k, frame} mientras el jefe está en escena
    this.toolHover = false; // hay una herramienta elegida: resaltar el mono bajo el cursor
    this.eventos = null;    // F4: eventos (globos, caminantes, oscuridad, bitácora); lo pone main.js
    this.drawn = new Array(this.slots.length).fill('teclear'); // estado dibujado en el último cuadro
    this.hud = null; this.hc = null; this.D = 2; this.f = 1; // F5: capa de texto en píxeles reales (la pone main.js)
  }
  // F5: la capa de texto (canvas del tamaño real en píxeles del dispositivo) y su escala.
  setHud(canvas, D) {
    this.hud = canvas; this.D = D; this.f = escalaTexto(D);
    canvas.width = Math.round(W * D); canvas.height = Math.round(H * D);
    this.hc = canvas.getContext('2d'); this.hc.imageSmoothingEnabled = false;
    this.screen.setScale(D, this.f); if (this.strip) this.strip.setScale(D, this.f);
  }
  // Centro aproximado del mono (para distancias y efectos).
  center(id) { const s = this.slots[id], sz = CELL * s.k; return { x: s.x + sz / 2, y: s.y + 10 * s.k, k: s.k }; }
  // Tira una cáscara al piso cerca del mono (tope: las más viejas se van).
  addPeel(id, rnd = Math.random) {
    const s = this.slots[id], sz = CELL * s.k;
    this.peels.push({ x: Math.round(s.x + rnd() * (sz - 7 * s.k)), y: Math.round(s.y + sz + 1 + rnd() * 3 * s.k), k: s.k });
    if (this.peels.length > MAX_PEELS) this.peels.shift();
  }

  _buildSlots() { return buildSlots(); }

  _buildBackground() {
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const c = cv.getContext('2d'); c.imageSmoothingEnabled = false;
    const R = (x, y, w, h, col) => { c.fillStyle = col; c.fillRect(x, y, w, h); };
    R(0, 0, W, 104, '#c3ccd9');                                 // pared
    R(0, 0, W, 8, '#e4eaf2');                                    // cielo raso
    for (const x of [30, 150, 276, 402, 528]) { R(x, 1, 80, 4, '#ffffff'); R(x, 5, 80, 1, '#aab6c6'); }
    for (let i = 0; i < 6; i++) { R(0, 8 + i * 2, 36, 1, '#5b6a82'); R(W - 36, 8 + i * 2, 36, 1, '#5b6a82'); }
    R(0, 104, W, H - 104, '#a7b2c2');                            // piso
    // baldosas en perspectiva
    c.strokeStyle = '#97a3b5'; c.lineWidth = 1;
    for (let i = -14; i <= 14; i++) { c.beginPath(); c.moveTo(320 + i * 14, 104); c.lineTo(320 + i * 90, H); c.stroke(); }
    for (let j = 0, y = 108; y < H; j++) { R(0, Math.round(y), W, 1, '#97a3b5'); y += 6 + j * 3.4; }
    // pasillo central
    c.fillStyle = '#bcc6d3'; c.beginPath(); c.moveTo(320 - 28, 104); c.lineTo(320 + 28, 104); c.lineTo(320 + 78, H); c.lineTo(320 - 78, H); c.fill();
    R(320 - 29, 104, 1, 8, '#7d8aa0');
    // racks de servidores
    for (const x0 of [0, W - 32]) {
      R(x0, 24, 32, 80, '#3b4658');
      for (let i = 0; i < 4; i++) {
        const x = x0 + 1 + i * 8; R(x, 26, 7, 76, '#58657b'); R(x, 26, 7, 1, '#7d8aa0');
        for (let y = 30; y < 100; y += 6) { R(x + 1, y, 5, 3, '#2a3345'); R(x + 1, y + 1, 1, 1, (i + y) % 3 ? '#4be07a' : '#e0b84b'); R(x + 3, y + 1, 1, 1, '#4be07a'); }
      }
    }
    // pantalla grande (F3: varias líneas) y franja de hallazgos debajo
    // F5: marco tipo ventana de terminal (1–2 px), fondo azul pizarra de la imagen de referencia
    R(30, 0, 440, 93, PAL.marco); R(31, 1, 438, 91, PAL.borde); R(32, 2, 436, 89, PAL.panelOsc);
    R(30, 92, 440, 13, PAL.marco); R(31, 93, 438, 11, PAL.panel);
    // cartel de la pared izquierda (el texto va en la capa de texto)
    R(1, 12, 29, 10, PAL.etiquetaSombra); R(0, 11, 29, 10, PAL.etiqueta);
    // cables y bananas
    c.strokeStyle = '#2a3345'; c.lineWidth = 1;
    for (const [x1, x2] of [[300, 250], [345, 410], [296, 190]]) { c.beginPath(); c.moveTo(x1, 330); c.quadraticCurveTo((x1 + x2) / 2, 350, x2, H); c.stroke(); }
    for (const [x, y] of [[308, 152], [336, 178], [300, 214], [344, 258], [312, 322], [352, 340], [330, 128]]) this._banana(c, x, y);
    return cv;
  }
  _banana(c, x, y) {
    const px = (dx, dy, col) => { c.fillStyle = col; c.fillRect(x + dx, y + dy, 1, 1); };
    for (const [dx, dy] of [[0,1],[1,2],[2,2],[3,2],[4,2],[5,1],[6,0],[1,1],[2,1],[3,1],[4,1],[5,0]]) px(dx, dy, '#f1d03a');
    px(0, 1, '#a7741c'); px(6, 0, '#7a5a14'); px(2, 3, '#c9a226'); px(3, 3, '#c9a226');
  }

  onEvents(events) {
    for (const e of events) { const m = this.mon[e.monkeyId]; m.last = e.t; m.phase ^= 1; }
  }

  slotAt(px, py) {
    for (let i = this.slots.length - 1; i >= 0; i--) {
      const s = this.slots[i], sz = CELL * s.k;
      if (px >= s.x && px < s.x + sz && py >= s.y && py < s.y + sz) return s.id;
    }
    return -1;
  }

  // Estado de dibujo de un mono según sus modificadores reales en el motor (F4: también los de los eventos).
  _state(id, now) {
    const mods = this.engine.monkeys[id].mods; let st = null, from = 0, until = 0, best = 0;
    for (const x of mods) {
      if (x.from > now || now >= x.until) continue;
      const p = PRI[x.type] || 0; if (p > best) { best = p; st = x.type; from = x.from; until = x.until; }
    }
    const m = this.mon[id], typing = now - m.last < ANIM_MS;
    switch (st) {
      case 'comer': return ['comer', Math.floor(now / 260) & 1];
      case 'caminar': return ['vacio', 0];
      case 'roto': return now - from < EV.paignton.golpeMs ? ['enojado', now - from < EV.paignton.golpeMs / 2 ? 0 : 1] : ['roto', Math.floor(now / 700) & 1];
      case 'paignton': return ['enojado', typing ? m.phase : 0];
      case 'dormido': return ['dormir', Math.floor(now / 900) & 1];
      case 'grito': return ['gritar', Math.floor(now / 120) & 1];
      case 'shh': return ['parado', 0];
      case 'susto': return ['gritar', 1];
      case 'bostezo': { const u = (now - from) / (until - from); return ['estirarse', u > 0.3 && u < 0.85 ? 1 : 0]; } // F7: bosteza, se estira, baja             // F7: el "¡EY!" del jefe lo sobresalta
      case 'tos': return Math.floor((now - from) / 180) & 1 ? ['parado', 0] : ['gritar', 1]; // F7b: sacudones de tos
      // F11: el del Quijote teclea sin parar (más rápido que el resto) mientras le quedan letras; los vecinos, de pie, lo miran
      case 'quijote': return this.engine.monkeys[id].forced ? ['teclear', Math.floor(now / 80) % 4] : ['parado', 0];
      case 'mirar': return ['aplaudir', 0];
      case 'critico': return ['aplaudir', now - from < EV.critico.mirarMs ? 0 : Math.floor(now / 160) & 1];
      case 'bollo': return ['gritar', 1];
      case 'molestar': return now - from < MOLESTAR.shoutMs ? ['gritar', Math.floor(now / 120) & 1] : ['enojado', typing ? m.phase : 0];
    }
    return typing ? ['teclear', m.phase] : ['parado', 0];
  }

  // ¿Está oscuro? Durante el corte de luz y, al volver, un parpadeo.
  _isDark(now) {
    const d = this.eventos && this.eventos.dark;
    if (!d || now < d.from) return false;
    if (now < d.until) return true;
    const i = Math.floor((now - d.until) / 100);
    return i < FLICKER.length && FLICKER[i] === 1;
  }

  render(now) {
    const c = this.ctx, eng = this.engine, ev = this.eventos;
    c.drawImage(this.bg, 0, 0);
    for (const p of this.peels) this._peel(c, p.x, p.y, p.k);
    // actores que caminan (jefe y monos del resbalón), ordenados por la altura de los pies
    const actors = [];
    if (this.boss) actors.push({ y: this.boss.y, draw: () => this._drawBoss(c) });
    if (ev) for (const w of ev.walkers) { const p = walkerPos(w, now); actors.push({ y: p.y, draw: () => this._drawWalker(c, w, p) }); }
    actors.sort((a, b) => a.y - b.y);
    let ai = 0, last = -1;
    const labels = this.labels = [], rocks = [];
    for (const s of this.slots) {
      if (s.row !== last) { last = s.row; const R = ROWS[s.row], sz = CELL * R.k;
        while (ai < actors.length && actors[ai].y < R.y + sz) actors[ai++].draw();
        for (const side of [-1, 1]) {
          const a = side < 0 ? 4 : 320 + R.aisle, b = side < 0 ? 320 - R.aisle : W - 4;
          c.fillStyle = '#c9d3e0'; c.fillRect(a, R.y + 10 * R.k, b - a, 2 * R.k);
          c.fillStyle = '#8d9db3'; c.fillRect(a, R.y + 12 * R.k, b - a, 3 * R.k);
          c.fillStyle = '#5d6c84'; c.fillRect(a, R.y + 15 * R.k, b - a, R.k);
        }
      }
      const [st, fr] = this._state(s.id, now);
      this.drawn[s.id] = st;
      drawSprite(c, s.variant, st, fr, s.x, s.y, s.k);
      const m = eng.monkeys[s.id];
      if (m.mods.length) {
        if (m.rate !== m.baseRate * (eng.speed || 1) && m.mods.some(x => x.from <= now && now < x.until && !NO_LABEL.has(x.type))) labels.push(s);
        const r = m.mods.find(x => (x.type === 'roto' && now - x.from < EV.paignton.golpeMs && now >= x.from) || (x.type === 'paignton' && x.until - now < 1200 && now >= x.from));
        if (r) rocks.push({ s, x: r, now });
      }
    }
    while (ai < actors.length) actors[ai++].draw();
    for (const r of rocks) this._rock(c, r.s, r.x, now);
    if (ev) for (const p of ev.props) if (p.kind === 'bollo') { const b = bolloPos(p, now); drawProp(c, 'bollo', b.frame, Math.round(b.x - 8 * b.k), Math.round(b.y - 8 * b.k), b.k); }
    const dark = this.dark = this._isDark(now);
    if (dark) {
      c.fillStyle = '#05070c'; c.fillRect(32, 2, 436, 89); c.fillRect(31, 93, 438, 11); // la pantalla se apaga
      c.fillStyle = 'rgba(2,4,9,.94)'; c.fillRect(0, 0, W, H);
      for (const s of this.slots) {
        const st = this.drawn[s.id]; if (st === 'vacio' || st === 'dormir') continue;
        drawProp(c, 'ojos', ((s.id * 7919 + Math.floor(now / 160)) % 19) === 0 ? 1 : 0, s.x, s.y, s.k);
      }
    }
    const hm = this.hoverMonkey;
    if (hm >= 0 && !dark) {
      const s = this.slots[hm], sz = CELL * s.k;
      c.strokeStyle = this.toolHover ? '#ff9f43' : '#ffe14d'; c.lineWidth = 1; c.strokeRect(s.x - 0.5, s.y - 0.5, sz + 1, sz + 1);
    }
    this.renderText(now);
  }

  // F5: capa de texto (VGA en píxeles reales): pantalla grande, hallazgos, cartel, multiplicadores y globos.
  renderText(now) {
    const c = this.hc; if (!c) return;
    const D = this.D, f = this.f, eng = this.engine, ev = this.eventos, cw = GW * f;
    c.clearRect(0, 0, this.hud.width, this.hud.height);
    if (!this.dark) {
      const tint = ev ? ev.tintas(now) : null, g = this.screen.g;
      this.screen.quijote = ev && ev.quijotePantalla ? ev.quijotePantalla() : null; // F11: el Quijote, grande en la pantalla
      c.drawImage(this.screen.update(this.hoverCell, now, tint, ev ? ev.ver : 0), g.x0, g.y0);
      if (this.strip) { const s = this.strip; c.drawImage(s.update(now, this.screen.frozen), s.x0, s.y0); }
      const sy = Math.round(11 * D) + Math.max(0, Math.floor((Math.round(10 * D) - GH * f) / 2));
      drawText(c, 'MONOS', Math.round(14.5 * D) - 2.5 * cw, sy, PAL.etiquetaTexto, f);
      // multiplicador de ritmo real sobre cada mono con modificadores (sale del motor; la velocidad global no cuenta)
      for (const s of this.labels || []) {
        const m = eng.monkeys[s.id], ref = m.baseRate * (eng.speed || 1), mul = m.rate / ref, sz = CELL * s.k;
        const txt = mul === 0 ? '0' : 'x' + (Math.round(mul * 100) / 100).toString().replace('.', ',');
        const types = new Set(m.mods.filter(x => x.from <= now && now < x.until).map(x => x.type));
        const col = types.has('molestar') ? '#ff6b5b' : types.has('banana') || types.has('comer') ? PAL.banana : types.has('roto') || types.has('paignton') ? PAL.naranja : PAL.azul;
        const w = txt.length * cw, x = Math.round((s.x + sz / 2) * D - w / 2), y = Math.max(0, Math.round(s.y * D) - (s.k === 1 ? GH * f - 2 * f : GH * f + f));
        c.fillStyle = 'rgba(15,20,27,.8)'; c.fillRect(x - f, y, w + 2 * f, GH * f);
        drawText(c, txt, x, y, col, f);
      }
    }
    if (ev) this._drawBubbles(c, ev, now);
  }

  _drawBoss(c) {
    const b = this.boss, sz = CELL * b.k;
    c.fillStyle = 'rgba(40,50,70,.35)'; c.fillRect(Math.round(b.x - 5 * b.k), Math.round(b.y - b.k), 10 * b.k, 2 * b.k); // sombra
    drawSprite(c, BOSS, 'caminar', b.frame, Math.round(b.x - sz / 2), Math.round(b.y - sz), b.k);
    if (b.radius) { c.strokeStyle = 'rgba(143,208,255,.35)'; c.beginPath(); c.ellipse(b.x, b.y, b.radius.rx, b.radius.ry, 0, 0, Math.PI * 2); c.stroke(); }
  }
  _drawWalker(c, w, p) {
    const s = this.slots[w.id], sz = CELL * p.k;
    if (p.estado === 'caminar') { c.fillStyle = 'rgba(40,50,70,.35)'; c.fillRect(Math.round(p.x - 5 * p.k), Math.round(p.y - p.k), 10 * p.k, 2 * p.k); }
    drawSprite(c, w.variant ?? s.variant, p.estado, p.frame, Math.round(p.x - sz / 2), Math.round(p.y - sz), p.k); // F11: el que se va y el nuevo tienen su pelaje
  }
  // Piedra de Paignton: la saca (último segundo de SSSS), la levanta y la baja sobre el teclado.
  _rock(c, s, mod, now) {
    const k = s.k; let cx, cy;
    if (mod.type === 'paignton') { cx = s.x + 1 * k; cy = s.y + 8 * k; }
    else if (now - mod.from < EV.paignton.golpeMs / 2) { cx = s.x + 7 * k; cy = s.y + 1 * k; }
    else { cx = s.x + 5 * k; cy = s.y + 8 * k; }
    drawProp(c, 'piedra', 0, Math.round(cx - 8 * k), Math.round(cy - 8 * k), k);
  }
  _anchor(ev, who, now) {
    if (who === 'jefe') { const b = this.boss; return b ? { x: b.x - 2 * b.k, y: b.y - 15 * b.k, k: b.k } : null; }
    if (typeof who === 'object') { const p = walkerPos(who.walker, now); return { x: p.x - 3 * p.k, y: p.y - 15 * p.k, k: p.k }; }
    const s = this.slots[who];
    return { x: s.x + 3 * s.k, y: s.y + (this.drawn[who] === 'dormir' ? 4 : 1) * s.k, k: s.k };
  }
  _drawBubbles(c, ev, now) {
    const D = this.D, f = this.f;
    for (const b of ev.bubbles) {
      if (now < b.from) continue;
      const a = this._anchor(ev, b.who, now); if (!a) continue;
      const { w, h } = bubbleSize(b.text, f);
      const x = Math.max(0, Math.min(this.hud.width - w, Math.round(a.x * D - 4 * f))), y = Math.max(0, Math.round(a.y * D) - h);
      drawBubble(c, b.text, x, y, f, BUB_COL[b.kind] || BUB_COL.normal);
    }
  }
  _peel(c, x, y, k) {
    const px = (dx, dy, col) => { c.fillStyle = col; c.fillRect(x + dx * k, y + dy * k, k, k); };
    for (const [dx, dy] of [[0, 1], [1, 0], [2, 1], [3, 1], [4, 1], [5, 0], [6, 1], [1, 2], [2, 2], [3, 2], [4, 2], [5, 2]]) px(dx, dy, '#e2c13a');
    px(3, 1, '#7a5a14'); px(0, 1, '#9b7b1f'); px(6, 1, '#9b7b1f'); px(2, 2, '#b99a1f');
  }
}

