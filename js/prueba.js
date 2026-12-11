// MODO PRUEBA (temporal): botones para disparar cada evento al toque y ver/oír cómo se desenvuelve, sin esperar.
// Se enciende y apaga con MODO_PRUEBA en js/main.js. Para sacarlo del todo: poner MODO_PRUEBA = false
// (o borrar esa línea, la importación y este archivo, más el bloque "MODO PRUEBA" de css/style.css).
// También se puede forzar con la dirección: ?prueba=1 la muestra y ?prueba=0 la oculta.

// [evento, texto del botón, explicación]
const EVENTOS = [
  ['dormido', 'Dormido', 'Un mono se duerme: escribe ZZZZ y ronca'], ['apagon', 'Apagón', 'Corte de luz: ritmo 0 para todos'],
  ['paignton', 'Paignton', 'Escribe SSSSS y rompe el teclado con una piedra'], ['grito', 'Grito+shhh', 'Un mono grita y otro (o el jefe) lo calla'],
  ['resbalon', 'Resbalón', 'Se levanta, se resbala con una cáscara y vuelve'], ['critico', 'Aplauso', 'Mono crítico: aplaude una palabra rara'],
  ['bollo', 'Bollo', 'Mono crítico: tira un bollo de papel a la pantalla'],
  ['bostezo', 'Bostezo', 'Un mono bosteza y se estira; se contagia a 0–4 vecinos'],
  ['tos', 'Tos', 'Un mono tose un momento y no teclea'],
  ['robo', 'Robo', 'Un mono saca una banana; el jefe se la roba y se la come, y el mono queda enojado y más lento'],
  ['quijote', 'Quijote', 'Un mono escribe el Quijote sin errores; el jefe (o un compañero que le avisa) lo corta, lo echa y entra otro'],
  ['avion', 'Aviones', 'Guerra de aviones de papel (tamaño al azar): uno tira, el otro contesta, se suman otros y el jefe la corta'],
  ['papel', 'Papel x7', 'Un mono dobla una hoja 7 veces (2^7 = 128 capas); el octavo doblez no sale y la tira'],
  ['rubik', 'Rubik', 'Un mono gira un cubo de Rubik al azar; casi siempre lo revolea (muy rara vez lo arma)'],
  ['impresora', 'Impresora', 'La impresora imprime lo último que tecleó la sala; a veces se traba y un mono le pega'],
  ['casillero', 'Casillero', 'Un mono va a su casillero: avalancha de bananas, pollo de goma o almohadón pedorro'],
  ['antojo', 'Banana', 'Un mono saca una banana, se la come y tira la cáscara al piso'],
  ['barrendero', 'Barrendero', 'Entra el mono barrendero: barre todas las cáscaras, bananas y cosas tiradas y las saca de la sala'],
  ['resbalonJefe', 'Jefe resbala', 'El jefe pisa la cáscara que tiró un mono, se cae, se levanta rugiendo y echa al que la tiró; entra otro (si no hay cáscaras con dueño, primero un mono come una banana)'],
  ['desmayo', 'Ambulancia', 'Un mono se desmaya sobre el teclado y lo rescatan dos monos médicos con una camilla (a veces se les cae)'],
];
const AVIONES = [['grupito', 'Grupito', 'entre vecinos'], ['media', 'Media sala', 'se desparrama por media sala'], ['sala', 'Sala', 'toda la sala, de punta a punta'], ['super', 'Súper', 'arranca con el avión súper: cruza la sala, dos loops, planea y baja']];
const GRITADERA = [['grupito', 'Grupito', '5 a 15 monos'], ['media', 'Media sala', '40 a 60 monos'], ['sala', 'Sala', 'Sala entera: 90 a 100 monos']];

export function modoPrueba(porDefecto) {
  const q = new URLSearchParams(location.search).get('prueba');
  return q === null ? porDefecto : q !== '0';
}

export class PanelPrueba {
  // fire(nombre, opts) → true si arrancó; info() → texto de estado (eventos en curso, últimos sonidos)
  constructor(root, eventos, { fire, info = () => '' }) {
    this.eventos = eventos; this.info = info; this.msg = ''; this.msgHasta = 0; this.ult = 0;
    const box = document.createElement('div'); box.id = 'prueba'; box.setAttribute('role', 'group'); box.setAttribute('aria-label', 'Probar eventos');
    const head = document.createElement('div'); head.className = 'pr-head';
    // plegable: cerrado es una solapa más debajo de las pestañas y no tapa la pantalla (se recuerda abierto/cerrado)
    this.bTit = document.createElement('button'); this.bTit.type = 'button'; this.bTit.className = 'pr-tit';
    this.bTit.title = 'Mostrar u ocultar la botonera de prueba';
    let abierto = false; try { abierto = localStorage.getItem('rm.prueba.abierto') === '1'; } catch { /* sin almacenamiento */ }
    this.bTit.addEventListener('click', () => { this.abrir(this.box.classList.contains('pr-cerrado')); });
    head.append(this.bTit);
    this.bAuto = document.createElement('button'); this.bAuto.type = 'button'; this.bAuto.className = 'pr-auto';
    this.bAuto.title = 'Pausar o reanudar los eventos que salen solos (para mirar uno sin que se cruce otro)';
    this.bAuto.addEventListener('click', () => { eventos.auto = !eventos.auto; this.render(); });
    head.append(this.bAuto);
    // tres secciones con su título: los eventos sueltos, las guerras de aviones (2 × 2) y la gritadera (una fila de 3)
    const cuerpo = document.createElement('div'); cuerpo.className = 'pr-cuerpo';
    const seccion = (titulo, cls) => {
      const t = document.createElement('div'); t.className = 'pr-lab'; t.textContent = titulo;
      const g = document.createElement('div'); g.className = 'pr-grid ' + cls; cuerpo.append(t, g); return g;
    };
    const boton = (grid, label, title, ev, opts, cls = '') => {
      const b = document.createElement('button'); b.type = 'button'; b.textContent = label; b.title = title; b.dataset.ev = ev + (opts.super ? ':super' : opts.nivel ? ':' + opts.nivel : '');
      if (cls) b.className = cls;
      b.addEventListener('click', () => {
        const ok = fire(ev, opts);
        this.msg = ok ? '' : `«${label}» no arrancó: hay otro evento grande en curso o los monos están ocupados`;
        this.msgHasta = performance.now() + 3000; this.render();
      });
      grid.append(b);
    };
    const gEv = seccion('Eventos', 'pr-g3');
    for (const [ev, label, title] of EVENTOS) boton(gEv, label, title, ev, ev === 'critico' ? { palabra: 'BANANA' } : ev === 'resbalonJefe' ? { preparar: true } : {});
    const gAv = seccion('Aviones de papel', 'pr-g2');
    for (const [nivel, label, title] of AVIONES) boton(gAv, label, 'Guerra de aviones: ' + title, 'avion', nivel === 'super' ? { super: true } : { nivel }, 'pr-avion');
    const gGr = seccion('Gritadera', 'pr-g3');
    for (const [nivel, label, title] of GRITADERA) boton(gGr, label, 'Gritadera: ' + title, 'gritadera', { nivel }, 'pr-grit');
    this.estado = document.createElement('div'); this.estado.className = 'pr-estado';
    box.append(head, cuerpo, this.estado); root.append(box); this.box = box;
    this.abrir(abierto, false);
    this.render();
  }
  abrir(on, guardar = true) {
    this.box.classList.toggle('pr-cerrado', !on);
    this.bTit.textContent = (on ? '▾ ' : '▸ ') + 'Probar eventos'; this.bTit.setAttribute('aria-expanded', String(on));
    if (guardar) try { localStorage.setItem('rm.prueba.abierto', on ? '1' : '0'); } catch { /* sin almacenamiento */ }
  }
  render() {
    this.bAuto.textContent = this.eventos.auto ? 'Al azar: sí' : 'Al azar: no';
    this.bAuto.setAttribute('aria-pressed', String(this.eventos.auto));
    const err = !!this.msg && performance.now() < this.msgHasta, txt = err ? this.msg : this.info();
    if (this.estado.textContent !== txt) { this.estado.textContent = txt; this.estado.title = txt; }
    this.estado.classList.toggle('pr-error', err);
  }
  // cada cuadro; refresca el estado 4 veces por segundo
  update(now) { if (now - this.ult > 250) { this.ult = now; this.render(); } }
}
