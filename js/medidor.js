// F9: medidor de fps de 60 s. Botón "Medir 60 s" en el debug (tecla D) y arranque solo con ?medir en la dirección
// (sirve en el celu, que no tiene tecla D). Solo lee el dt de cada cuadro (Debug.measure): no toca el motor ni la estadística.
const es = (x, d = 1) => x.toLocaleString('es-AR', { minimumFractionDigits: d, maximumFractionDigits: d });
const SEG = 60, ESPERA = 3, ESPERA_MAX = 150; // segundos: medición, espera mínima (que termine de cargar) y tope de espera
// Antes de medir espera a que se llene la pantalla grande de letras: es el estado de régimen y el más caro de dibujar
// (con la pantalla a medio llenar los fps salen más altos de lo que se ve después).

// "Chrome 131 · Windows" a partir del userAgent (sin pedir permisos ni datos extra)
export function navegador(ua = navigator.userAgent) {
  const m = re => (ua.match(re) || [])[1];
  const nav = m(/Edg\w*\/(\d+)/) ? 'Edge ' + m(/Edg\w*\/(\d+)/) : m(/OPR\/(\d+)/) ? 'Opera ' + m(/OPR\/(\d+)/)
    : m(/SamsungBrowser\/(\d+)/) ? 'Samsung Internet ' + m(/SamsungBrowser\/(\d+)/) : m(/Firefox\/(\d+)/) ? 'Firefox ' + m(/Firefox\/(\d+)/)
    : m(/CriOS\/(\d+)/) ? 'Chrome ' + m(/CriOS\/(\d+)/) : m(/Chrome\/(\d+)/) ? 'Chrome ' + m(/Chrome\/(\d+)/)
    : m(/Version\/(\d+).*Safari/) ? 'Safari ' + m(/Version\/(\d+).*Safari/) : 'otro';
  const so = /Android/.test(ua) ? 'Android ' + (m(/Android (\d+)/) || '') : /iPhone|iPad|iPod/.test(ua) ? 'iOS ' + (m(/OS (\d+)_/) || '')
    : /Windows/.test(ua) ? 'Windows' : /CrOS/.test(ua) ? 'ChromeOS' : /Mac OS X/.test(ua) ? 'macOS' : /Linux/.test(ua) ? 'Linux' : 'otro';
  return `${nav} · ${so.trim()}${/Mobi/.test(ua) ? ' (celu)' : ''}`;
}

// El texto del recuadro (se copia tal cual). r = resultado de Debug.measure; p = datos de pantalla.
export function textoMedicion(r, p) {
  const d = new Date(), f = n => String(n).padStart(2, '0');
  return [
    `Random Monkeys · medición de fps (${es(r.seconds, 0)} s)`,
    `Promedio: ${es(r.avg)} fps · mínimo: ${es(r.min)} · p1: ${es(r.p1)}`,
    `Cuadros: ${r.frames} en ${es(r.seconds)} s${r.oculto ? ' · OJO: la pestaña quedó atrás un rato (repetir con la pestaña al frente)' : ''}`,
    `Escena: ${p.W}×${p.H} a ×${es(p.k, 2)} (${Math.round(p.W * p.k)}×${Math.round(p.H * p.k)}) · capa de texto ${p.hudW}×${p.hudH}`,
    `Ventana: ${p.winW}×${p.winH} · devicePixelRatio ${es(p.dpr, 2)} · núcleos ${p.nucleos || '?'}`,
    `Navegador: ${p.nav}`,
    `Fecha: ${d.getFullYear()}-${f(d.getMonth() + 1)}-${f(d.getDate())} ${f(d.getHours())}:${f(d.getMinutes())}`,
  ].join('\n');
}

export class Medidor {
  // root: #stage; debug: el Debug (measure y su panel); pantalla(): {W, H, k, hudW, hudH}; lleno(): 0..1 de la pantalla grande
  constructor(root, debug, pantalla, lleno = () => 1) {
    this.debug = debug; this.pantalla = pantalla; this.lleno = lleno; this.midiendo = false; this.texto = '';
    this.box = document.createElement('div'); this.box.id = 'medidor'; this.box.hidden = true;
    this.box.setAttribute('role', 'dialog'); this.box.setAttribute('aria-label', 'Medición de fps');
    this.pre = document.createElement('pre'); this.pre.className = 'med-txt';
    const fila = document.createElement('div'); fila.className = 'med-botones';
    const boton = (txt, fn) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = txt; b.addEventListener('click', fn); fila.append(b); return b; };
    this.bCopiar = boton('Copiar', () => this.copiar());
    this.bOtra = boton('Medir de nuevo', () => this.medir());
    boton('Cerrar', () => { this.box.hidden = true; });
    this.box.append(this.pre, fila); root.append(this.box);
    // botón dentro del debug (arriba de todo)
    this.bDebug = document.createElement('button'); this.bDebug.type = 'button'; this.bDebug.className = 'dbg-medir';
    this.bDebug.textContent = `Medir ${SEG} s`; this.bDebug.addEventListener('click', () => this.medir());
    debug.root.prepend(this.bDebug);
    if (new URLSearchParams(location.search).has('medir')) this.medir();
  }

  _mostrar(txt, final) {
    this.box.hidden = false; this.box.classList.toggle('med-final', final); this.pre.textContent = txt;
    this.bCopiar.hidden = this.bOtra.hidden = !final;
  }

  async medir() {
    if (this.midiendo) return; this.midiendo = true; this.bDebug.disabled = true;
    let oculto = document.hidden, fin = 0;
    const vis = () => { if (document.hidden) oculto = true; };
    document.addEventListener('visibilitychange', vis);
    const t0 = performance.now();
    const tic = () => {
      if (!fin) this._mostrar(`Medición de fps: esperando que se llene la pantalla (${Math.round(Math.min(1, this.lleno()) * 100)} %)… dejá la pestaña al frente`, false);
      else this._mostrar(`Midiendo fps… faltan ${Math.max(0, Math.ceil((fin - performance.now()) / 1000))} s (dejá la pestaña al frente)`, false);
    };
    tic(); const iv = setInterval(tic, 500);
    while (performance.now() - t0 < ESPERA * 1000 || (this.lleno() < 1 && performance.now() - t0 < ESPERA_MAX * 1000)) await new Promise(r => setTimeout(r, 250));
    fin = performance.now() + SEG * 1000; tic();
    const r = await this.debug.measure(SEG * 1000);
    clearInterval(iv); document.removeEventListener('visibilitychange', vis);
    const p = { ...this.pantalla(), winW: innerWidth, winH: innerHeight, dpr: devicePixelRatio || 1, nucleos: navigator.hardwareConcurrency, nav: navegador() };
    this.texto = textoMedicion({ ...r, oculto }, p); this.resultado = { ...r, oculto, ...p };
    this._mostrar(this.texto, true); this.bCopiar.textContent = 'Copiar';
    this.midiendo = false; this.bDebug.disabled = false;
    return this.resultado;
  }

  async copiar() {
    let ok = false;
    try { await navigator.clipboard.writeText(this.texto); ok = true; } catch { /* sin permiso: a mano */ }
    if (!ok) { // respaldo: seleccionar el texto y copiar
      const sel = getSelection(), rango = document.createRange(); rango.selectNodeContents(this.pre);
      sel.removeAllRanges(); sel.addRange(rango);
      try { ok = document.execCommand('copy'); } catch { ok = false; }
    }
    this.bCopiar.textContent = ok ? '¡Copiado!' : 'Seleccionado: copialo a mano';
  }
}
