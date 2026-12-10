// F10 (D46): el títere 3D horneado en la sala:  node tests/titere.mjs
// 1) Cada pose que la escena puede pedir (cada modificador, en distintos momentos, con cada especie) está en el atlas,
//    y cada cuadro cae dentro de su página. 2) El jefe y los que caminan tienen todas sus poses y direcciones.
// 3) Especies por lugar: al azar pero siempre las mismas, parejas (16–17 de cada una) y sin dos iguales seguidas en
//    una fila. 4) Los cuadros repetidos se guardan una sola vez y la página «base» (lo que se ve al entrar) es chica.
import { readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Scene, buildSlots, PRI } from '../js/scene.js';
import { TIT } from '../js/titere_arte.js';
import { VARIANTS } from '../js/sprites.js';

let fallos = 0;
const ok = (c, msg) => { console.log((c ? 'OK   ' : 'FALLA') + ' ' + msg); if (!c) fallos++; };
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIR = path.join(root, 'assets', 'titere');
const meta = JSON.parse(readFileSync(path.join(DIR, 'titere.json'), 'utf8'));
TIT.meta = meta; TIT.pag = meta.paginas.map(() => ({})); TIT.listo = true;

// 1) poses de los monos sentados
{
  const slots = buildSlots(), pedidas = new Set(), faltan = new Set();
  const fake = { _activo: Scene.prototype._activo, mon: slots.map(() => ({ last: -1e9, phase: 0 })), engine: { monkeys: slots.map(() => ({ mods: [], forced: false })) } };
  const pedir = (id, now) => {
    const p = Scene.prototype._pose.call(fake, id, now);
    for (const e of meta.especies) for (const o of ['c', 'e']) { const n = p.a === 'vacio' ? o + '/vacio' : `${e}/${o}/${p.a}`; pedidas.add(n); if (!meta.anims[n]) faltan.add(n); }
  };
  for (const type of Object.keys(PRI)) for (const id of [0, 1, 2, 3, 41, 77]) for (const forced of [false, true]) for (const dt of [0, 100, 500, 900, 1300, 2500, 3500, 6000]) {
    fake.engine.monkeys[id] = { forced, mods: [{ type, from: 1000, until: type === 'paignton' ? 1000 + 1000 + 3000 : 1000 + 4000 }] };
    pedir(id, 1000 + dt);
  }
  for (const id of [0, 5]) { fake.engine.monkeys[id] = { mods: [] }; fake.mon[id].last = 0; pedir(id, 50); pedir(id, 1000); pedir(id, 9000); }
  ok(!faltan.size, `Atlas: las ${pedidas.size} animaciones que pide la escena (${Object.keys(PRI).length} modificadores × 6 especies × de cara y de espaldas, más teclear y parado) están` + (faltan.size ? ': faltan ' + [...faltan].slice(0, 6).join(', ') : ''));
}
// 2) jefe y los que caminan
{
  const pedidas = [...['jcaminar', 'llevar'].flatMap(a => ['frente', 'espalda', 'der'].map(d => `jefe/${a}/${d}`)), 'jefe/jparado', 'jefe/reta', 'jefe/jcomer',
    ...meta.especies.flatMap(e => [...['frente', 'espalda', 'der'].map(d => `${e}/caminar/${d}`), `${e}/caido/frente`])];
  const faltan = pedidas.filter(n => !meta.anims[n]);
  ok(!faltan.length, `Atlas: jefe (caminar, llevar × 3 direcciones, parado, reta, comer) y los que caminan (6 especies × caminar × 3 direcciones y caído) están` + (faltan.length ? ': faltan ' + faltan.join(', ') : ''));
  const malos = meta.cuadros.filter(([p, x, y, w, h]) => !meta.paginas[p] || x < 0 || y < 0 || x + w > meta.paginas[p].w || y + h > meta.paginas[p].h || w < 1 || h < 1);
  ok(!malos.length, `Atlas: los ${meta.cuadros.length} cuadros caen dentro de sus ${meta.paginas.length} páginas`);
  const usados = new Set([...Object.values(meta.anims).flatMap(a => a.seq), ...Object.values(meta.bajo || {})]), pasos = Object.values(meta.anims).reduce((s, a) => s + a.seq.length, 0);
  ok(usados.size === meta.cuadros.length, `Atlas: ${pasos} pasos de animación usan ${meta.cuadros.length} cuadros distintos, contando la capa de abajo de la mesa (los repetidos, una sola vez)`);
}
// 3) especies por lugar
{
  const a = buildSlots(), b = buildSlots(), cuenta = Array(VARIANTS).fill(0);
  for (const s of a) cuenta[s.variant]++;
  ok(a.every((s, i) => s.variant === b[i].variant), 'Especies: cada lugar tiene siempre la misma (misma semilla)');
  ok(Math.min(...cuenta) >= 16 && Math.max(...cuenta) <= 17, `Especies: parejas por la sala (${cuenta.join(' / ')})`);
  const seguidas = a.filter((s, i) => i && a[i - 1].row === s.row && a[i - 1].variant === s.variant).length;
  ok(seguidas === 0, `Especies: ninguna repetida al lado en la misma fila (${seguidas})`);
  const viejo = a.filter(s => s.variant === (s.id * 5 + (s.id >> 3)) % VARIANTS).length;
  ok(viejo < 40, `Especies: al azar, no el patrón fijo de antes (coinciden ${viejo} de 100, al azar ~17)`);
}
// 4) peso
{
  const kb = f => statSync(path.join(DIR, f)).size / 1024;
  const base = meta.paginas.filter(p => p.grupo === 'base').reduce((s, p) => s + kb(p.src), 0), tot = meta.paginas.reduce((s, p) => s + kb(p.src), 0) + kb('titere.json');
  ok(base < 120 && tot < 2050, `Peso: página base ${base.toFixed(0)} KB (carga primero), todo ${tot.toFixed(0)} KB`); // 1950: + la pose 'atento' (2026-12-07); 2000: + capataz, mayordomo y virrey (F18b, +49 KB); 2050: + el guardia y la reverencia del jefe (comitiva, +20 KB)
}
console.log(fallos ? `${fallos} FALLAS` : 'Todo OK');
process.exit(fallos ? 1 : 0);
