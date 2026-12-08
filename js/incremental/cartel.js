// Carteles de primera vez (D66, D67): cada mecánica nueva abre un pergamino sellado la primera vez que aparece.
// Arriba una línea de época («Por cuanto…»); abajo, en criollo, qué es, para qué sirve y qué hacer. Un mono
// escribano (el títere de la sala, js/incremental/retrato.js) pone el sello y grita «¡uh-uh!». Los monos no dicen palabras.
// Lo visto se guarda en localStorage con la clave base del juego + '.carteles', para que salga una sola vez.
// La parte sin DOM (vistos, yaVisto, marcarVisto) la usan los tests con un almacén falso.

export const CLAVE_BASE = 'monkijote.incremental.v1';
const claveDe = base => `${base}.carteles`;

export function vistos(almacen, base = CLAVE_BASE) {
  try { return JSON.parse(almacen.getItem(claveDe(base))) || {}; } catch { return {}; }
}
export const yaVisto = (almacen, id, base = CLAVE_BASE) => !!vistos(almacen, base)[id];
export function marcarVisto(almacen, id, base = CLAVE_BASE) {
  const v = vistos(almacen, base); v[id] = Date.now();
  try { almacen.setItem(claveDe(base), JSON.stringify(v)); } catch {}
}

// Los textos de cada cartel. Para una mecánica nueva: agregar una entrada y llamar a mostrarCartel('id').
// Mismo formato que los panfletos de ayuda (ayudas.js): una frase corta y 2 a 4 puntos; epoca, la línea de bando.
export const CARTELES = {
  reparto: {
    titulo: 'El Reparto',
    epoca: 'Por cuanto los capataces traen monos sin mirar cuáles, mando que de aquí en adelante se haga el Reparto.',
    corto: 'Los capataces traen contratos, y vos decidís para qué especie.',
    puntos: [
      'Mové las barras del Reparto, en la tienda.',
      'El <b>mandril</b> apura, el <b>capuchino</b> da plata, el <b>aullador</b> grita palabras y el <b>chimpancé</b> es barato.',
      'Mezclá: una especie sola anda mucho más lento.',
    ],
  },
};
const cuerpoCartel = c => `<p class="corto">${c.corto}</p><ul class="puntos">${c.puntos.map(x => `<li>${x}</li>`).join('')}</ul>`;

// El sello: tinta vieja sobre el papel (no un botón). Doble anillo, leyenda alrededor y la M; el filtro le come tinta
// en partes y le tiembla el borde, como un sello de madera gastado. Cada sello sale un poco distinto (semilla al azar).
let nSello = 0;
function sello() {
  const k = ++nSello, semilla = 1 + Math.floor(Math.random() * 90);
  return `<svg class="sello" viewBox="0 0 100 100" aria-hidden="true">
    <defs>
      <filter id="tinta${k}" x="-10%" y="-10%" width="120%" height="120%">
        <feTurbulence type="fractalNoise" baseFrequency="0.035" numOctaves="2" seed="${semilla}" result="ondas"/>
        <feDisplacementMap in="SourceGraphic" in2="ondas" scale="2.6" result="temblor"/>
        <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="1" seed="${semilla + 7}" result="grano"/>
        <feColorMatrix in="grano" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -1.7 1.75" result="huecos"/>
        <feComposite in="temblor" in2="huecos" operator="in"/>
      </filter>
      <path id="giro${k}" d="M50,50 m-34,0 a34,34 0 1,1 68,0 a34,34 0 1,1 -68,0"/>
    </defs>
    <g filter="url(#tinta${k})" fill="none" stroke="currentColor">
      <circle cx="50" cy="50" r="45" stroke-width="4"/>
      <circle cx="50" cy="50" r="40" stroke-width="1.2"/>
      <circle cx="50" cy="50" r="26" stroke-width="1.2"/>
      <text font-size="10.5" letter-spacing="1.4" fill="currentColor" stroke="none" font-family="Georgia, 'Times New Roman', serif">
        <textPath href="#giro${k}">MONKIJOTE · LA GRANJA · 1605 ·</textPath></text>
      <text x="50" y="61" text-anchor="middle" font-size="32" fill="currentColor" stroke="none" font-family="Georgia, 'Times New Roman', serif" font-weight="bold">M</text>
    </g>
  </svg>`;
}

// El pergamino en sí (lo usan los carteles de primera vez y los panfletos de ayuda de js/incremental/ayudas.js).
// Siempre del mismo tamaño: el texto arriba (con barra si no entra) y el pie abajo, con el mono, su globo, el sello y
// el botón siempre en el mismo lugar. html: el cuerpo ya armado. Devuelve el fondo, o null si ya hay uno abierto.
// mono: qué mono se ve abajo (ver retrato.js; sin mono, el escribano). globo: lo que grita (null: nada).
export function abrirPergamino({ titulo, epoca = '', html, globo = '¡uh-uh!', boton = 'Acatar', clase = '', demora = 1400, alCerrar, mono }) {
  if (document.querySelector('.cartel-fondo')) return null;
  const fondo = document.createElement('div');
  fondo.className = `cartel-fondo ${clase}`.trim();
  fondo.innerHTML = `
    <div class="pergamino" role="dialog" aria-modal="true" aria-labelledby="cartel-titulo">
      <div class="rollo arriba"></div>
      <div class="texto">
        <h2 id="cartel-titulo">${titulo}</h2>
        ${epoca ? `<p class="epoca">${epoca}</p>` : ''}
        <hr>
        ${html}
      </div>
      <div class="pie">
        <div class="escribano" aria-hidden="true"><canvas></canvas>${globo ? `<span class="globo">${globo}</span>` : ''}</div>
        ${sello()}
        <button type="button" class="entendido">${boton}</button>
      </div>
      <div class="rollo abajo"></div>
    </div>`;
  document.body.appendChild(fondo);
  const btn = fondo.querySelector('.entendido');
  // el mono teclea, pone el sello y grita (todo con CSS: ver css/juego.css, «Cartel pergamino»)
  requestAnimationFrame(() => fondo.classList.add('abierto'));
  setTimeout(() => fondo.classList.add('sellado'), demora);
  import('./retrato.js').then(r => r.retrato(fondo.querySelector('.escribano canvas'), mono ?? r.ESCRIBANO, fondo)).catch(() => {});
  const cerrar = () => { fondo.remove(); removeEventListener('keydown', tecla); alCerrar?.(); };
  const tecla = e => { if (e.key === 'Escape' || e.key === 'Enter') cerrar(); };
  btn.addEventListener('click', cerrar);
  fondo.addEventListener('click', e => { if (e.target === fondo) cerrar(); });
  addEventListener('keydown', tecla);
  btn.focus();
  return fondo;
}

// Muestra el cartel `id` si nunca se vio (o siempre, con forzar: el «?» lo vuelve a abrir). Devuelve true si lo mostró.
export function mostrarCartel(id, { almacen = globalThis.localStorage, base = CLAVE_BASE, alCerrar, forzar = false } = {}) {
  const c = CARTELES[id];
  if (!c || (!forzar && yaVisto(almacen, id, base))) return false;
  const f = abrirPergamino({ titulo: c.titulo, epoca: c.epoca, html: cuerpoCartel(c), alCerrar });
  if (!f) return false;
  marcarVisto(almacen, id, base);
  return true;
}
