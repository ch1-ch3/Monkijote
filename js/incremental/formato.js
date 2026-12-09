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
// Cantidades enteras exactas (la granja de afuera): con separador de miles hasta 10^15; más arriba, científica.
export const fmtEntero = n => n < 1e15 ? Math.floor(n).toLocaleString('es-AR', { maximumFractionDigits: 0 }) : fmtNum(n);

// ---------------- Tiempos (F18a: salen de juego.js para usarlos en la tienda, la sala y los tests) ----------------
// extra: decimales de más (el antes → después de una compra los sube hasta que se vea la diferencia real).
export const fmtLg = lg => !isFinite(lg) ? '0' : lg >= -1 && lg < 6 ? fmtNum(Math.pow(10, lg)) :
  `${coma(Math.pow(10, lg - Math.floor(lg)).toFixed(2))}e${Math.floor(lg)}`;
export function fmtT(s, extra = 0) {
  if (!isFinite(s)) return 'nunca';
  if (s < 60) return `${coma(Math.max(0, s).toFixed(extra))} s`;
  if (s < 3600) return `${coma((s / 60).toFixed(extra))} min`;
  if (s < 86400) return `${coma((s / 3600).toFixed(1 + extra))} h`;
  const d = s / 86400;
  if (d < 365.25) return `${coma(d.toFixed(1 + extra))} días`;
  const a = d / 365.25;
  return a < 1e6 ? (extra ? `${coma(a.toFixed(extra))} años` : `${Math.round(a).toLocaleString('es-AR')} años`)
    : `10^${coma(Math.log10(a).toFixed(1 + extra))} años`;
}
// Espera esperada a partir de log10 λ (apariciones por segundo): 1/λ, en segundos.
export const esperaLg = lg => lg === -Infinity ? Infinity : lg < -300 ? Infinity : Math.pow(10, -lg);
export function fmtEsperaLg(lg, extra = 0) {
  if (lg === -Infinity) return 'nunca (P = 0)';
  const s = -lg; // log10 de los segundos
  if (s < 9) return fmtT(Math.pow(10, s), extra);
  return `10^${coma((s - Math.log10(365.25 * 86400)).toFixed(1 + extra))} años`;
}
export const fmtDur = s => s < 60 ? `${Math.round(s)} s` : s < 3600 ? `${Math.floor(s / 60)} min` : s < 86400 ?
  `${Math.floor(s / 3600)} h ${Math.floor(s % 3600 / 60)} min` : `${Math.floor(s / 86400)} d ${Math.floor(s % 86400 / 3600)} h`;
