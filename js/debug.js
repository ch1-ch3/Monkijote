// Modo debug (tecla D): fps y frecuencia observada por tecla contra la esperada.
import { KEYS, N } from './engine.js';
const es = (x, d = 2) => x.toLocaleString('es-AR', { minimumFractionDigits: d, maximumFractionDigits: d });

export class Debug {
  constructor(root, engine) {
    this.root = root; this.engine = engine; this.on = false;
    this.times = []; this.acc = 0; this.frames = 0; this.fps = 0; this.minFps = 0; this.lastDraw = 0;
    this.sample = null; // medición en curso
    this.fpsEl = document.createElement('div'); this.tbl = document.createElement('div');
    this.fpsEl.className = 'dbg-fps'; this.tbl.className = 'dbg-tbl';
    root.append(this.fpsEl, this.tbl);
  }
  toggle() { this.on = !this.on; this.root.hidden = !this.on; this.alCambiar?.(this.on); }

  // F4: menú para disparar cada evento a mano. fire(nombre) devuelve true si arrancó.
  eventMenu(nombres, fire, info = () => '') {
    const box = document.createElement('div'); box.className = 'dbg-ev';
    const lab = document.createElement('span'); lab.textContent = 'Eventos:'; box.append(lab);
    const msg = document.createElement('span'); msg.className = 'dbg-msg';
    for (const [name, label] of Object.entries(nombres)) {
      const b = document.createElement('button'); b.type = 'button'; b.textContent = label; b.dataset.ev = name;
      b.addEventListener('click', () => { msg.textContent = fire(name) ? '' : '«' + label + '» no pudo arrancar (monos ocupados u otro evento global en curso)'; });
      box.append(b);
    }
    this.evInfo = document.createElement('div'); this.evInfoFn = info;
    box.append(msg); this.root.insertBefore(box, this.tbl); this.root.insertBefore(this.evInfo, this.tbl);
  }

  // Llamar en cada cuadro con el dt en ms.
  frame(dt, now) {
    this.acc += dt; this.frames++;
    if (this.sample) this.sample.dts.push(dt);
    if (this.acc >= 500) { this.fps = this.frames / (this.acc / 1000); this.acc = 0; this.frames = 0; }
    if (!this.on || now - this.lastDraw < 500) return;
    this.lastDraw = now; this._draw();
  }
  // Mide durante ms milisegundos; devuelve {avg, min, p1, frames}.
  measure(ms) {
    this.sample = { dts: [] };
    return new Promise(res => setTimeout(() => {
      const d = this.sample.dts; this.sample = null;
      const tot = d.reduce((a, b) => a + b, 0), s = [...d].sort((a, b) => b - a);
      res({ frames: d.length, seconds: tot / 1000, avg: d.length / (tot / 1000), min: 1000 / s[0], p1: 1000 / s[Math.floor(s.length * 0.01)] });
    }, ms));
  }
  _draw() {
    const e = this.engine, n = e.count, pe = e.effective();
    this.fpsEl.textContent = `FPS ${es(this.fps, 0)} · letras ${n.toLocaleString('es-AR')}`;
    if (this.evInfo) this.evInfo.textContent = this.evInfoFn();
    let chi = 0, rows = [], maxd = 0;
    for (let k = 0; k < N; k++) {
      const ex = pe[k] * n, ob = e.observed[k], dev = ex > 0 ? (ob - ex) / ex * 100 : 0;
      if (ex > 0) chi += (ob - ex) ** 2 / ex; if (Math.abs(dev) > maxd && n > 1000) maxd = Math.abs(dev);
      rows.push(`<tr class="${Math.abs(dev) > 5 && n > 1000 ? 'bad' : ''}"><td>${KEYS[k] === ' ' ? '_' : KEYS[k]}</td><td>${es(ob / (n || 1) * 100, 2)}%</td><td>${es(pe[k] * 100, 2)}%</td><td>${dev >= 0 ? '+' : ''}${es(dev, 1)}%</td></tr>`);
    }
    this.tbl.innerHTML = `<div class="dbg-sum">chi² = ${es(chi, 1)} (crítico 1 %, 32 g.l.: 53,5) · desvío máx ${es(maxd, 1)} %${e.modifiers && e.modifiers().length ? ' · hay modificadores: el acumulado se compara con la distribución de AHORA (el chi² no aplica)' : ''}</div>
      <div class="dbg-cols">${[0, 11, 22].map(a => `<table><thead><tr><th>tecla</th><th>obs.</th><th>esp.</th><th>desv.</th></tr></thead><tbody>${rows.slice(a, a + 11).join('')}</tbody></table>`).join('')}</div>`;
  }
}
