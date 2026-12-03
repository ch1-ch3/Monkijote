// Genera js/palabras.js desde tools/gen_palabras_datos.mjs:  node tools/gen_palabras.mjs
import { NOMBRES, VERBOS, EXTRA } from './gen_palabras_datos.mjs';
import { writeFileSync } from 'node:fs';

const out = new Set();
const add = w => { if (w.length >= 4 && /^[A-ZÑ]+$/.test(w)) out.add(w); };
const plural = w => {
  if (/S$/.test(w)) return w;
  if (/Z$/.test(w)) return w.slice(0, -1) + 'CES';
  if (/[AEIOU]$/.test(w)) return w + 'S';
  return w + 'ES';
};
for (const tok of NOMBRES.split(/\s+/).filter(Boolean)) {
  if (tok[0] === '!') { add(tok.slice(1)); continue; }
  const [base, fem] = tok.split('/');
  const forms = [base];
  if (fem) forms.push(fem === 'AS' ? base.slice(0, -2) + 'AS' : /(OR|ON|IN)$/.test(base) ? base + 'A' : base.replace(/[OE]$/, '') + 'A');
  for (const f of forms) { add(f); add(plural(f)); }
}
const STEM = new Set('PERDER CONTAR PROBAR MOSTRAR OBTENER DETENER ATENDER VOLVER SEGUIR SERVIR COLGAR DESPERTAR PENSAR EMPEZAR COMENZAR ENCONTRAR RECORDAR SOÑAR JUGAR MOVER DORMIR MORIR PEDIR ELEGIR REPETIR CONSEGUIR CERRAR ENCENDER ENTENDER DEFENDER ASCENDER DESCENDER RESOLVER SOSTENER MANTENER CONTENER VOLAR COMPROBAR DEMOSTRAR ACOSTAR SENTAR TENER CONSTRUIR DESTRUIR SOLTAR REIR SONREIR HUIR CAER CREER LEER OLER PODER ENVOLVER DEVOLVER CORRESPONDER MERECER PARECER APARECER DESAPARECER CONOCER RECONOCER AGRADECER OFRECER NACER CRECER CURAR'.split(' '));
const AR = ['AR', 'A', 'ABA', 'ARON', 'ANDO', 'ADO', 'ADA'];
const ER = ['ER', 'E', 'IA', 'IERON', 'IENDO', 'IDO', 'IDA'];
const IR = ['IR', 'E', 'IA', 'IERON', 'IENDO', 'IDO', 'IDA'];
for (const v of VERBOS.split(/\s+/).filter(Boolean)) {
  const t = v.slice(-2), stem = v.slice(0, -2), set = t === 'AR' ? AR : t === 'ER' ? ER : IR;
  const stemCh = STEM.has(v); for (const s of set) { if (stemCh && (s === 'A' || s === 'E')) continue; if (stemCh && t === 'IR' && (s === 'IERON' || s === 'IENDO')) continue; add(stem + s); }
}
for (const w of EXTRA.split(/\s+/).filter(Boolean)) add(w);
const BANNED = new Set([]); for (const b of BANNED) out.delete(b);
const arr = [...out].sort((a, b) => a.length - b.length || a.localeCompare(b, 'es'));
const lines = []; let cur = '';
for (const w of arr) { if ((cur + ' ' + w).length > 110) { lines.push(cur); cur = w; } else cur = cur ? cur + ' ' + w : w; }
lines.push(cur);
writeFileSync(new URL('../js/palabras.js', import.meta.url),
`// Lista propia de palabras del español (D8): mayúsculas, sin tildes, Ñ incluida, ≥4 letras, sin duplicados.
// Generada con tools/gen_palabras.mjs a partir de datos escritos a mano; no se descargó nada.
export const PALABRAS = \`
${lines.join('\n')}
\`.trim().split(/\\s+/);
`);
const byLen = {}; for (const w of arr) byLen[w.length] = (byLen[w.length] || 0) + 1;
console.log('total', arr.length, JSON.stringify(byLen));
