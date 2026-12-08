// Formatos de números del juego (sin DOM, para poder testearlos: tests/granja.mjs).
export const coma = s => s.replace('.', ',');
// Hasta 10^6 con separador de miles; los menores que 1 con 2 cifras significativas (F19: con 1 capataz los contratos
// valen 0,015 y antes se mostraba «0»); de 10^6 para arriba, notación científica.
export function fmtNum(x) {
  if (!isFinite(x)) return '∞';
  const a = Math.abs(x);
  if (a > 0 && a < 1) return x.toLocaleString('es-AR', { maximumSignificantDigits: 2 });
  if (a < 1e6) return x.toLocaleString('es-AR', { maximumFractionDigits: a < 100 ? 1 : 0 });
  const e = Math.floor(Math.log10(a)), m = x / Math.pow(10, e);
  return `${coma(m.toFixed(2))}e${e}`;
}
