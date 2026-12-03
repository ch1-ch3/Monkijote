// F5 (D20): paneles desplegables. Arrancan cerrados como pestañas (etiquetas blancas) en la pared de arriba a la
// derecha, donde no hay monos. Un clic abre el panel y otro lo cierra; abrir uno cierra el que estaba abierto.
// Se recuerda en localStorage cuál quedó abierto (y la velocidad, que la usa herramientas.js).
import { vga } from './font.js';
import { CREDITOS } from './audio.js';

const KEY = 'randomMonkeys.ui';
export function loadUI(storage = globalThis.localStorage) {
  const d = { v: 1, abierto: null, velocidad: 1 };
  try { const s = JSON.parse(storage.getItem(KEY)); if (s && s.v === 1) return { ...d, ...s }; } catch { /* sin acceso o datos rotos */ }
  return d;
}
export function saveUI(ui, storage = globalThis.localStorage) { try { storage.setItem(KEY, JSON.stringify(ui)); return true; } catch { return false; } }

export class Paneles {
  // defs: [{ id, titulo, el }]; el = el contenido del panel (se envuelve en una ventana con encabezado)
  constructor(tabsRoot, panelsRoot, defs, ui, { onChange = () => {} } = {}) {
    this.ui = ui; this.onChange = onChange; this.items = new Map();
    for (const d of defs) {
      const tab = document.createElement('button'); tab.type = 'button'; tab.className = 'tab'; tab.dataset.panel = d.id;
      tab.setAttribute('aria-expanded', 'false'); tab.setAttribute('aria-controls', 'panel-' + d.id);
      tab.innerHTML = `<span>${d.titulo}</span><span class="tab-ico">►</span>`;
      tab.addEventListener('click', () => this.toggle(d.id));
      tabsRoot.append(tab);
      const win = document.createElement('section'); win.className = 'panel'; win.id = 'panel-' + d.id; win.hidden = true;
      win.setAttribute('aria-label', d.titulo);
      const head = document.createElement('div'); head.className = 'panel-head';
      head.innerHTML = `<span class="etq">${d.titulo}</span>`;
      const x = document.createElement('button'); x.type = 'button'; x.className = 'panel-x'; x.textContent = 'x'; x.title = 'Cerrar';
      x.addEventListener('click', () => this.open(null)); head.append(x);
      d.el.classList.add('panel-body');
      win.append(head, d.el); panelsRoot.append(win);
      this.items.set(d.id, { tab, win });
    }
    addEventListener('keydown', e => { if (e.key === 'Escape' && this.abierto) this.open(null); });
    this.open(this.items.has(ui.abierto) ? ui.abierto : null, false);
  }
  get abierto() { return this.ui.abierto; }
  toggle(id) { this.open(this.ui.abierto === id ? null : id); }
  open(id, save = true) {
    this.ui.abierto = id;
    for (const [k, { tab, win }] of this.items) {
      const on = k === id; win.hidden = !on;
      tab.setAttribute('aria-expanded', String(on)); tab.classList.toggle('on', on);
      tab.querySelector('.tab-ico').textContent = on ? '▼' : '►';
    }
    if (save) saveUI(this.ui);
    this.onChange(id);
  }
}

// Bitácora de eventos (antes un pizarrón en la pared): la más nueva arriba, con la hora.
export class BitacoraPanel {
  constructor(root, eventos) {
    this.root = root; this.eventos = eventos; this.shown = -1;
    root.innerHTML = '<div class="b-list"></div>';
    this.list = root.firstChild;
  }
  render() {
    const ev = this.eventos; if (ev.logVer === this.shown && ev.log.length === this.n) return;
    this.shown = ev.logVer; this.n = ev.log.length;
    const esc = s => s.replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
    const hm = ts => new Date(ts).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit', hour12: false });
    this.list.innerHTML = ev.log.length ? ev.log.slice().reverse().map((e, i) =>
      `<div class="b-item${i === 0 ? ' b-new' : ''}${e.text.includes('verdad') ? ' b-real' : ''}"><span class="b-time">${hm(e.ts)}</span><span>${esc(vga(e.text))}</span></div>`).join('')
      : '<div class="w-dim">Todavía nada. Los eventos llegan solos (uno cada 30 a 90 s).</div>';
  }
}

// Créditos y ayuda.
export function creditos(root) {
  root.innerHTML = `
    <div class="law-sec">Cómo se usa</div>
    <div class="law-row f2"><span class="k">Mouse</span><span class="v">sobre una letra: qué mono la tecleó (pausa la pantalla)</span></div>
    <div class="law-row f2"><span class="k">1 / 2 / 3</span><span class="v">molestar · banana · llamar al jefe</span></div>
    <div class="law-row f2"><span class="k">Velocidad</span><span class="v">½x a 3x, en la barra de abajo</span></div>
    <div class="law-row f2"><span class="k">Esc</span><span class="v">soltar la herramienta o cerrar el panel</span></div>
    <div class="law-row f2"><span class="k">M</span><span class="v">silenciar el sonido (después de activarlo abajo)</span></div>
    <div class="law-row f2"><span class="k">D</span><span class="v">modo debug (fps y frecuencias)</span></div>
    <div class="law-sec">Créditos</div>
    <div class="law-row"><b>Fuente:</b> Px437 IBM VGA 8x16, de «The Ultimate Oldschool PC Font Pack», por VileR
      (<a href="https://int10h.org/oldschool-pc-fonts/" target="_blank" rel="noopener">int10h.org</a>).
      Licencia <a href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noopener">CC BY-SA 4.0</a>
      (<a href="assets/fonts/LICENSE.TXT" target="_blank">texto</a>).</div>
    <div class="law-row"><b>Sonidos</b> (recortados, normalizados y pasados a Opus; detalle en
      <a href="assets/sonidos/CREDITOS.md" target="_blank">assets/sonidos/CREDITOS.md</a>):</div>
    ${CREDITOS.map(([uso, obra, autor, lic, url]) => `<div class="law-row f2 snd-cred"><span class="k">${uso}</span><span class="v">«${obra}», ${autor} · <a href="${url}" target="_blank" rel="noopener">${lic}</a></span></div>`).join('')}
    <div class="law-row"><b>Paleta:</b> tomada de la imagen de referencia del proyecto.</div>
    <div class="law-row"><b>Récord real:</b> Monkey Shakespeare Simulator (2005), 30 caracteres. <b>Paignton Zoo</b> (2003): seis macacos, cinco páginas, casi todo S.</div>
    <div class="law-row law-dim">Random Monkeys · el teorema del mono infinito, con monos de verdad (bueno, de píxeles).</div>`;
}
