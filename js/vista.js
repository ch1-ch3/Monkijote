// Vista grande del monitor (pedido del usuario, después de la F13): una tecla colgada abajo a la derecha del marco del
// monitor (del mismo color que el marco, no tapa el vidrio) abre las letras ocupando toda la ventana, como si fuera el monitor de la compu. Es la misma pantalla (mismo
// dibujo incremental de screen.js, con letras ×2 y por eso otro ancho de fila y más filas): mismos colores de golpe,
// texto y viejo, marcas de palabras, tinte, cursor, Quijote y hover con el autor. La sala sigue corriendo detrás.
// Se cierra con el mismo botón (en la misma esquina), con Esc o tocando afuera del monitor.
import { Screen } from './screen.js';
import { KEYS } from './engine.js';
import { vga } from './font.js';

const MARCO = '#3a3848', MARCO_OSC = '#16141d', MARCO_LUZ = '#5c5970', VIDRIO = '#0b1a12', FONDO = 'rgba(8,10,14,.94)';

// Íconito 14×14 del botón: un monitor con dos renglones; abierto, cuatro esquinas hacia adentro (achicar).
function icono(g, abierta, tinta = '#2a2433', verde = '#2f8a4a') {
  g.clearRect(0, 0, 14, 14); g.fillStyle = tinta;
  if (abierta) {
    for (const [x, y, sx, sy] of [[4, 4, -1, -1], [9, 4, 1, -1], [4, 9, -1, 1], [9, 9, 1, 1]]) { g.fillRect(Math.min(x, x + sx * 3), y, 4, 1); g.fillRect(x, Math.min(y, y + sy * 3), 1, 4); }
    return;
  }
  g.fillRect(1, 2, 12, 1); g.fillRect(1, 10, 12, 1); g.fillRect(1, 2, 1, 9); g.fillRect(12, 2, 1, 9); g.fillRect(5, 11, 4, 1); g.fillRect(4, 12, 6, 1);
  g.fillStyle = verde; g.fillRect(3, 4, 6, 1); g.fillRect(3, 6, 8, 1); g.fillRect(3, 8, 4, 1);
}
// tinta/verde: el de la sala es una tecla del marco (oscura), así que su ícono va claro
function boton(clase, alAbrir, tinta, verde) {
  const b = document.createElement('button'); b.type = 'button'; b.className = clase;
  const ico = document.createElement('canvas'); ico.width = ico.height = 14; b.append(ico);
  b.pintar = abierta => { icono(ico.getContext('2d'), abierta, tinta, verde); b.title = abierta ? 'Volver a la sala (Esc)' : 'Ver la pantalla en grande';
    b.setAttribute('aria-label', b.title); b.setAttribute('aria-pressed', String(abierta)); };
  b.addEventListener('click', e => { e.stopPropagation(); alAbrir(); });
  b.pintar(false); return b;
}

export class VistaGrande {
  // stage: #stage (para el botón sobre el marco); screen: la del monitor; scene: para saber si está oscuro
  constructor(stage, screen, scene) {
    this.screen = screen; this.scene = scene; this.abierta = false; this.hover = null; this.dibujado = '';
    this.big = new Screen(screen.engine); this.big.espejo = screen;
    this.bSala = boton('vg-abrir', () => this.alternar(), '#d6d3e4', '#5fe08f'); stage.append(this.bSala);
    this.root = document.createElement('div'); this.root.id = 'vista'; this.root.hidden = true;
    this.root.setAttribute('role', 'dialog'); this.root.setAttribute('aria-label', 'Pantalla en grande');
    this.cv = document.createElement('canvas'); this.c = this.cv.getContext('2d');
    this.tip = document.createElement('div'); this.tip.className = 'vg-tip'; this.tip.hidden = true;
    this.bVista = boton('vg-cerrar', () => this.alternar());
    this.root.append(this.cv, this.tip, this.bVista); document.body.append(this.root);
    // tocar afuera del monitor cierra; el mouse sobre una letra muestra el autor y pausa la pantalla (como en la sala)
    this.root.addEventListener('click', e => { if (!this._dentro(e)) this.cerrar(); });
    this.root.addEventListener('mousemove', e => this._mouse(e));
    this.root.addEventListener('mouseleave', () => this._mouse(null));
    addEventListener('keydown', e => { if (e.key === 'Escape' && this.abierta) this.cerrar(); });
    addEventListener('resize', () => { if (this.abierta) this._layout(); });
    globalThis.visualViewport?.addEventListener('resize', () => { if (this.abierta) this._layout(); });
  }
  alternar() { if (this.abierta) this.cerrar(); else this.abrir(); }
  abrir() {
    this.abierta = true; this.root.hidden = false; this.bSala.pintar(true); this.bVista.pintar(true);
    this._layout(); this.bVista.focus({ preventScroll: true });
  }
  cerrar() {
    this.abierta = false; this.root.hidden = true; this.bSala.pintar(false); this._mouse(null); this.bSala.focus({ preventScroll: true });
  }
  // Tamaños en píxeles del dispositivo: marco con un margen, vidrio adentro y la grilla centrada en el vidrio.
  _layout() {
    const vv = globalThis.visualViewport, cw = vv ? Math.min(vv.width, innerWidth) : innerWidth, ch = vv ? Math.min(vv.height, innerHeight) : innerHeight;
    const dpr = devicePixelRatio || 1, W = Math.round(cw * dpr), H = Math.round(ch * dpr);
    this.cv.width = W; this.cv.height = H; this.cv.style.width = W / dpr + 'px'; this.cv.style.height = H / dpr + 'px';
    const fMon = this.screen.g.f, f = Math.max(2 * fMon, Math.round(dpr * 4 / 3)); // letras ×2 (en el celu, de unos 8×11 px para que se lean)
    const pad = Math.round(Math.min(W, H) * 0.03), borde = Math.max(3 * f, Math.round(Math.min(W, H) * 0.018));
    const m = { x: pad, y: pad, w: W - 2 * pad, h: H - 2 * pad };
    this.big.setVista(m.w - 2 * borde, m.h - 2 * borde, f);
    const g = this.big.g;
    this.m = m; this.borde = borde; this.dpr = dpr;
    this.gx = Math.round(m.x + (m.w - g.w) / 2); this.gy = Math.round(m.y + (m.h - g.h) / 2);
    this.vid = null; this.dibujado = '';
    // botón de cerrar: en el rincón de abajo a la derecha del marco (como el de la sala), siempre adentro de la ventana
    Object.assign(this.bVista.style, { right: Math.max(4, pad / dpr + 2) + 'px', bottom: Math.max(4, pad / dpr + 2) + 'px' });
  }
  _dentro(e) {
    const r = this.cv.getBoundingClientRect(), x = (e.clientX - r.left) * this.dpr, y = (e.clientY - r.top) * this.dpr, m = this.m;
    return x >= m.x && y >= m.y && x < m.x + m.w && y < m.y + m.h;
  }
  _mouse(e) {
    let cell = null;
    if (e && this.abierta && !this.scene.dark) {
      const r = this.cv.getBoundingClientRect();
      cell = this.big.cellAtCanvas((e.clientX - r.left) * this.dpr - this.gx, (e.clientY - r.top) * this.dpr - this.gy);
    }
    this.screen.freeze(!!cell); this.hover = cell;
    let txt = '';
    if (cell && cell.index >= 0) { const eng = this.screen.engine, ch = KEYS[eng.keyAt(cell.index)]; txt = `Mono #${eng.monkeyAt(cell.index) + 1} tecleó «${ch === ' ' ? 'espacio' : ch}»`; }
    this.tip.hidden = !txt;
    if (txt) { this.tip.textContent = vga(txt); this.tip.style.left = Math.min(e.clientX + 14, innerWidth - this.tip.offsetWidth - 4) + 'px'; this.tip.style.top = e.clientY + 16 + 'px'; }
  }
  // Una vez por cuadro (main.js), después de la sala. Solo trabaja con la vista abierta y solo pinta si algo cambió.
  cuadro(now, eventos) {
    if (!this.abierta) return;
    const c = this.c, m = this.m, b = this.borde, dark = this.scene.dark;
    let cv = null;
    if (!dark) cv = this.big.update(this.hover, now, eventos ? eventos.tintas(now) : null, eventos ? eventos.ver : 0);
    const clave = dark ? 'oscuro' : this.big.shown;
    if (clave === this.dibujado) return;
    this.dibujado = clave;
    c.clearRect(0, 0, this.cv.width, this.cv.height);
    // marco (los mismos tonos que el monitor de la sala) y vidrio
    c.fillStyle = MARCO_OSC; c.fillRect(m.x, m.y, m.w, m.h);
    const p = Math.max(1, Math.round(b / 6));
    c.fillStyle = MARCO; c.fillRect(m.x + p, m.y + p, m.w - 2 * p, m.h - 2 * p);
    c.fillStyle = MARCO_LUZ; c.fillRect(m.x + p, m.y + p, m.w - 2 * p, p);
    c.fillStyle = dark ? '#05070c' : VIDRIO; c.fillRect(m.x + b, m.y + b, m.w - 2 * b, m.h - 2 * b);
    if (cv) { c.drawImage(cv, this.gx, this.gy); c.drawImage(this._vidrio(), m.x + b, m.y + b); }
  }
  // Vidrio con las mismas líneas de barrido, reflejo y bordes que el monitor de la sala (scene.js: _vidrio).
  _vidrio() {
    if (this.vid) return this.vid;
    const g = { w: this.m.w - 2 * this.borde, h: this.m.h - 2 * this.borde };
    this.vid = this.scene._vidrio.call({}, g, this.big.g.f); return this.vid;
  }
}
