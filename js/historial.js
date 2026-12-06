// Panel "Palabras": historial, récord y persistencia en localStorage. La lógica de detección vive en words.js.
const KEY = 'randomMonkeys.f2';
export const RECORD_HISTORICO = { largo: 30, texto: 'Récord histórico: 30 caracteres (Monkey Shakespeare Simulator, 2005)' };
const MAX_HIST = 40;
const hms = ts => new Date(ts).toLocaleTimeString('es-AR', { hour12: false });
const ids = a => a.map(m => '#' + (m + 1)).join(' ');
const esc = s => s.replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));

export function loadState(storage = globalThis.localStorage) {
  const empty = { v: 1, hist: [], total: 0, record: null, quijote: { best: 0, autores: [] }, letras: 0 };
  try { const s = JSON.parse(storage.getItem(KEY)); if (s && s.v === 1) return { ...empty, ...s }; } catch { /* sin acceso o datos rotos */ }
  return empty;
}
export function saveState(state, storage = globalThis.localStorage) { try { storage.setItem(KEY, JSON.stringify(state)); return true; } catch { return false; } }

export class WordsPanel {
  constructor(root, state, { onReset = () => {}, minHist = 4 } = {}) {
    this.root = root; this.state = state; this.onReset = onReset; this.minHist = minHist; this.dirty = true;
    root.innerHTML = `
      <div class="w-body">
        <div class="w-row f2"><span class="k">Halladas</span><span class="v"><b data-w="total"></b> palabras de ≥4 letras</span></div>
        <div class="w-row w-dim">Cuentan aunque estén pegadas a otras letras (CASA en XXCASAXX); si una contiene a otra, cuenta la más larga.</div>
        <div class="w-sec">Récord: la más larga</div>
        <div class="w-row"><b data-w="rec"></b></div>
        <div class="w-row w-dim" data-w="recHist"></div>
        <div class="w-sec">Las últimas</div>
        <div class="w-list" data-w="list"></div>
        <button class="w-reset" type="button">Reiniciar historial y récord</button>
      </div>`;
    this.f = {}; root.querySelectorAll('[data-w]').forEach(el => (this.f[el.dataset.w] = el));
    root.querySelector('.w-reset').addEventListener('click', () => {
      this.state.hist = []; this.state.total = 0; this.state.record = null; this.onReset(); this.dirty = true; this.render();
    });
    this.render();
  }
  // hit: {palabra, autores, ...}; ts: hora real. Devuelve true si es récord nuevo.
  add(hit, ts = Date.now()) {
    const s = this.state; s.total++;
    let rec = false;
    if (hit.palabra.length >= this.minHist) {
      s.hist.unshift({ p: hit.palabra, a: hit.autores, ts }); if (s.hist.length > MAX_HIST) s.hist.length = MAX_HIST;
    }
    if (!s.record || hit.palabra.length > s.record.p.length) { s.record = { p: hit.palabra, a: hit.autores, ts }; rec = true; }
    this.dirty = true; return rec;
  }
  render() {
    if (!this.dirty) return; this.dirty = false;
    const s = this.state, f = this.f;
    f.total.textContent = s.total.toLocaleString('es-AR');
    f.rec.innerHTML = s.record ? `${esc(s.record.p)} · ${s.record.p.length} letras <span class="w-dim">${ids(s.record.a)}</span>` : '- todavía ninguna';
    f.recHist.textContent = `${RECORD_HISTORICO.texto}${s.record ? ` · ${(s.record.p.length / RECORD_HISTORICO.largo * 100).toFixed(0)} %` : ''}`;
    f.list.innerHTML = s.hist.length ? s.hist.slice(0, 12).map(h =>
      `<div class="w-item"><span class="w-time">${hms(h.ts)}</span> <b>${esc(h.p)}</b> <span class="w-dim">${ids(h.a)}</span></div>`).join('')
      : '<div class="w-dim">Esperando la primera palabra...</div>';
  }
}

// Cartel breve sobre la pantalla: "¡CASA! — #12 #47 #3 #88".
export class Cartel {
  constructor(el) { this.el = el; this.until = 0; this.rare = false; }
  show(hit, now, rare) {
    if (this.until > now && this.rare && !rare) return; // no pisar un cartel de palabra rara
    this.el.textContent = `¡${hit.palabra}! - ${ids(hit.autores)}`;
    this.el.classList.toggle('rare', rare); this.el.hidden = false;
    this.until = now + (rare ? 5000 : 3000); this.rare = rare;
  }
  tick(now) { if (!this.el.hidden && now > this.until) this.el.hidden = true; }
}
