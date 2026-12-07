// Carteles de primera vez (D66, D67): cada mecánica nueva abre un pergamino sellado la primera vez que aparece.
// Arriba una línea de época («Por cuanto…»); abajo, en criollo, qué es, para qué sirve y qué hacer. Un mono
// escribano (el mismo sprite de la sala, D63) pone el sello y grita «¡uh-uh!». Los monos no dicen palabras.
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
export const CARTELES = {
  reparto: {
    titulo: 'El Reparto',
    epoca: 'Por cuanto los capataces de esta granja traen monos sin mirar cuáles, y conviene que no falten jefes de fila ni economistas, mando que de aquí en adelante se haga el Reparto.',
    que: 'Cada capataz trae <b>contratos</b>: maravedís de precio base por segundo. Vos decidís a qué especie van.',
    para: 'Cada especie hace otra cosa: el <b>mandril</b> es jefe de fila (su sector teclea más rápido cuantos más mandriles hay), el <b>capuchino</b> multiplica los maravedís, el <b>aullador</b> grita palabras enteras y el <b>chimpancé</b> es barato y teclea parejo. Una sola especie sola anda mucho más lento que la mezcla.',
    hacer: 'Mové las barras del Reparto (en la tienda). Lo que no reparte una especie se lo llevan las otras; con todo en cero, los contratos se pierden.',
  },
};

// Muestra el cartel `id` si nunca se vio. Devuelve true si lo mostró. `alCerrar` corre al cerrarlo.
export function mostrarCartel(id, { almacen = globalThis.localStorage, base = CLAVE_BASE, alCerrar } = {}) {
  const c = CARTELES[id];
  if (!c || yaVisto(almacen, id, base) || document.querySelector('.cartel-fondo')) return false;
  const fondo = document.createElement('div');
  fondo.className = 'cartel-fondo';
  fondo.innerHTML = `
    <div class="pergamino" role="dialog" aria-modal="true" aria-labelledby="cartel-titulo">
      <div class="rollo arriba"></div>
      <h2 id="cartel-titulo">${c.titulo}</h2>
      <p class="epoca">${c.epoca}</p>
      <hr>
      <p><span class="pregunta">Qué es.</span> ${c.que}</p>
      <p><span class="pregunta">Para qué.</span> ${c.para}</p>
      <p><span class="pregunta">Qué hacer.</span> ${c.hacer}</p>
      <div class="pie">
        <div class="escribano" aria-hidden="true"><span class="globo">¡uh-uh!</span></div>
        <div class="sello" aria-hidden="true">M</div>
        <button type="button" class="entendido">Acatar</button>
      </div>
      <div class="rollo abajo"></div>
    </div>`;
  document.body.appendChild(fondo);
  const boton = fondo.querySelector('.entendido');
  // el mono teclea, pone el sello y grita (todo con CSS: ver css/juego.css, «Cartel pergamino»)
  requestAnimationFrame(() => fondo.classList.add('abierto'));
  setTimeout(() => fondo.classList.add('sellado'), 1400);
  marcarVisto(almacen, id, base);
  const cerrar = () => { fondo.remove(); removeEventListener('keydown', tecla); alCerrar?.(); };
  const tecla = e => { if (e.key === 'Escape' || e.key === 'Enter') cerrar(); };
  boton.addEventListener('click', cerrar);
  addEventListener('keydown', tecla);
  boton.focus();
  return true;
}
