// F13: compara, píxel por píxel, la pantalla grande vieja (redibujo completo) con la nueva (incremental), con el mismo
// motor de prueba (semilla fija) cuadro por cuadro: letras nuevas, golpe, subidas de fila, marcas (palabras y raras,
// sobre espacios y letras forzadas), tinte, hover congelado, cursor y el Quijote; en varias escalas.
//   node tools/comparar_pantalla.mjs      (con node tools/serve.mjs andando; VIEJO = ruta del screen.js de referencia)
import { abrirChrome } from './cdp.mjs';
const BASE = process.env.URL || 'http://localhost:8138/';
const VIEJO = process.env.VIEJO || '/progreso/F13_ref/screen_viejo.js';
const c = await abrirChrome({ port: 9460, w: 800, h: 600 });
try {
  await c.ir(BASE + 'manifest.json', 800);
  await c.eval(`(async () => { const ff = new FontFace('VGA', 'url(/assets/fonts/Web437_IBM_VGA_8x16.woff)'); document.fonts.add(await ff.load()); return true; })()`);
  const r = [];
  for (const conf of [[2, 1, 1e6], [2.4125, 1, 1e6], [3, 1, 1e6], [4.5, 2, 1e6], [6, 3, 1e6], [2, 1, 1500]].filter(x => !process.env.SOLO || String(x[0]) === process.env.SOLO)) {
  const t0 = Date.now();
  const x = await c.eval(`(async () => {
    const V = await import('${VIEJO}'), Nu = await import('/js/screen.js');
    let seed = 12345; const rnd = () => (seed = (seed * 1103515245 + 12345) >>> 0) / 4294967296;
    const SP = 0; // índice de la tecla espacio en KEYS
    const { KEY_INDEX } = await import('/js/engine.js'); const ESP = KEY_INDEX.get(' ');
    const salida = [];
    for (const [D, f, cap] of [${JSON.stringify(conf)}]) {
      const cap2 = cap, eng = { count: 0, cap: cap2, tBuf: new Float64Array(cap2), k: new Uint8Array(cap2), m: new Uint8Array(cap2), fz: new Uint8Array(cap2),
        available(i) { return i >= 0 && i < this.count && this.count - i <= this.cap; }, keyAt(i) { return this.k[i % this.cap]; },
        monkeyAt(i) { return this.m[i % this.cap]; }, forcedAt(i) { return this.fz[i % this.cap] === 1; } };
      const a = new V.Screen(eng), b = new Nu.Screen(eng);
      a.setScale(D, f); b.setScale(D, f);
      const celdas = a.rows * a.cols;
      let now = 1000, dif = 0, cuadros = 0, comparados = 0, peor = 0, subidas = 0, hoverN = 0, tintN = 0, marcasN = 0, quijN = 0, golpeN = 0;
      let hover = null, tint = new Map([['forzadas', '#d59bff']]), tintVer = 0, quij = null, firstPrev = 0;
      const total = celdas + 8 * a.cols; // se llena y sube 8 filas o más (con hover congelado, más cuadros)
      while ((eng.count < total || cuadros < 400) && cuadros < (+"${process.env.CUADROS || 1600}")) {
        cuadros++; now += 16.7 * (rnd() < 0.1 ? 3 : 1);
        // letras: 0..12 por cuadro (como a 3x), con su instante dentro del cuadro; a veces una ráfaga forzada (Quijote)
        if (!a.frozen) { const nn = Math.floor(rnd() * 13), forz = rnd() < 0.03;
          for (let j = 0; j < nn; j++) { const i = eng.count % eng.cap; eng.k[i] = rnd() < 0.18 ? ESP : Math.floor(rnd() * 32); eng.m[i] = Math.floor(rnd() * 100); eng.fz[i] = forz ? 1 : 0; eng.tBuf[i] = now - rnd() * 16; eng.count++; } }
        // marcas: palabras (1) y raras (2) que pueden cubrir espacios y forzadas
        if (rnd() < 0.08 && eng.count > 10) { const fin = eng.count - 1 - Math.floor(rnd() * 40), ini = fin - 2 - Math.floor(rnd() * 6), kind = rnd() < 0.3 ? 2 : 1; a.mark(ini, fin, kind, now); b.mark(ini, fin, kind, now); marcasN++; }
        // tinte: monos que se pintan y se despintan
        if (rnd() < 0.02) { tint = new Map(tint); const id = Math.floor(rnd() * 100); if (tint.has(id)) tint.delete(id); else tint.set(id, ['#7fb4ff', '#ffa24d', '#ff7b7b'][Math.floor(rnd() * 3)]); tintVer++; tintN++; }
        // hover: el mouse sobre una celda congela la pantalla (como main.js)
        if (rnd() < 0.03) { if (hover) { hover = null; a.freeze(false); b.freeze(false); } else { const r0 = Math.floor(rnd() * a.rows), c0 = Math.floor(rnd() * a.cols); hover = { r: r0, c: c0, index: a.indexAt(r0, c0) }; a.freeze(true); b.freeze(true); hoverN++; } }
        else if (hover && rnd() < 0.2) { const r0 = Math.max(0, Math.min(a.rows - 1, hover.r + Math.floor(rnd() * 3) - 1)), c0 = Math.max(0, Math.min(a.cols - 1, hover.c + Math.floor(rnd() * 3) - 1)); hover = { r: r0, c: c0, index: a.indexAt(r0, c0) }; }
        // Quijote: aparece, avanza, lo cortan, se va
        if (!quij && rnd() < 0.004) quij = { autor: 41, k: 0, L: 300, texto: '', fase: 'escribe', via: 'jefe', avisador: 3 };
        else if (quij) { quijN++; const T = 'EN UN LUGAR DE LA MANCHA, DE CUYO NOMBRE NO QUIERO ACORDARME, NO HA MUCHO TIEMPO QUE VIVIA UN HIDALGO DE LOS DE LANZA EN ASTILLERO';
          if (quij.fase === 'escribe' && rnd() < 0.5) { quij.k++; quij.texto = T.slice(0, quij.k % T.length); }
          if (quij.fase === 'escribe' && rnd() < 0.01) { quij.fase = rnd() < 0.5 ? 'pillado' : 'frenado'; quij.via = rnd() < 0.5 ? 'companero' : 'jefe'; }
          else if (quij.fase !== 'escribe' && rnd() < 0.02) quij = null; }
        a.quijote = b.quijote = quij ? { ...quij } : null;
        const ca = a.update(hover, now, tint, tintVer), cb = b.update(hover, now, tint, tintVer);
        if (a.first !== firstPrev) { subidas++; firstPrev = a.first; }
        const ga = a.shown.split('|')[4]; if (ga !== '0') golpeN++;
        const da = new Uint32Array(ca.getContext('2d').getImageData(0, 0, ca.width, ca.height).data.buffer), db = new Uint32Array(cb.getContext('2d').getImageData(0, 0, cb.width, cb.height).data.buffer);
        comparados++; let d = 0;
        if (ca.width !== cb.width || ca.height !== cb.height) d = da.length;
        else for (let i = 0; i < da.length; i++) if (da[i] !== db[i]) d++;
        dif += d; if (d > peor) peor = d;
      }
      salida.push({ D, f, cap, lienzo: a.g.w + 'x' + a.g.h, grilla: a.cols + 'x' + a.rows, cuadros, comparados, letras: eng.count, subidasDeFila: subidas, conGolpe: golpeN, marcas: marcasN, cambiosDeTinte: tintN, hovers: hoverN, cuadrosConQuijote: quijN, pixelesDistintos: dif, peorCuadro: peor });
    }
    return salida[0];
  })()`);
  x.segundos = Math.round((Date.now() - t0) / 1000); r.push(x); console.log(JSON.stringify(x));
  }
  const tot = r.reduce((s, x) => s + x.pixelesDistintos, 0);
  console.log(tot === 0 ? 'RESULTADO: 0 píxeles distintos en todos los cuadros comparados' : 'RESULTADO: ' + tot + ' píxeles distintos');
  if (c.errores.length) console.log('errores:', c.errores.slice(0, 5));
  process.exitCode = tot === 0 ? 0 : 1;
} finally { await c.cerrar(); }
