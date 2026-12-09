// F18a (D65, regla 4): cuántos monos de cada especie se sientan en los 100 lugares de la sala y cuántos quedan en «la
// granja de afuera». Sin DOM: lo usan la sala (js/granja_sala.js), el panfleto «?» y tests/granja.mjs.
// Hasta 100 se ven todos, uno por uno. Con más, los 100 lugares se reparten en proporción a la granja (restos mayores,
// al menos uno de cada especie que haya) y el resto está afuera: adentro + afuera = la granja, exacto.

// Las 6 especies del títere, en el orden de su atlas (assets/titere/titere.json, «especies»): el índice es el pelaje.
export const ESPECIES_SALA = ['chimpance', 'capuchino', 'macaco', 'mandril', 'aullador', 'orangutan'];
export const LUGARES = 100;

// Monos de cada especie en toda la granja (sumando los sectores; enteros, como los muestra la tienda).
export function contar(p) {
  const n = Object.fromEntries(ESPECIES_SALA.map(t => [t, 0]));
  for (const s of Object.values(p.sec)) for (const [t, k] of Object.entries(s.monos)) if (t in n && k >= 1) n[t] += Math.floor(k);
  return n;
}
// { adentro: {especie: n}, afuera: {especie: n}, total, totalAfuera }.
export function repartir(p, lugares = LUGARES) {
  const tot = contar(p), total = ESPECIES_SALA.reduce((a, t) => a + tot[t], 0);
  const adentro = { ...tot };
  if (total > lugares) {
    const hay = ESPECIES_SALA.filter(t => tot[t] > 0);
    const resto = lugares - hay.length; // uno asegurado para cada especie que hay
    let usados = 0; const frac = [];
    for (const t of ESPECIES_SALA) {
      if (!tot[t]) { adentro[t] = 0; continue; }
      const ideal = (tot[t] - 1) / (total - hay.length) * resto;
      adentro[t] = 1 + Math.floor(ideal); usados += adentro[t]; frac.push([ideal - Math.floor(ideal), t]);
    }
    frac.sort((a, b) => b[0] - a[0] || ESPECIES_SALA.indexOf(a[1]) - ESPECIES_SALA.indexOf(b[1]));
    for (let i = 0; usados < lugares && i < frac.length; i++, usados++) adentro[frac[i][1]]++;
  }
  const afuera = Object.fromEntries(ESPECIES_SALA.map(t => [t, tot[t] - adentro[t]]));
  return { adentro, afuera, total, totalAfuera: Math.max(0, total - lugares) };
}
