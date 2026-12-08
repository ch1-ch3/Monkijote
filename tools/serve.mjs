// Servidor estático mínimo para probar el sitio en local:  node tools/serve.mjs [página]  (http://localhost:8138)
// Con [página] (index.html, juego.html) abre el navegador recién cuando el servidor ya escucha: si se abría antes, la
// primera carga fallaba. Si el puerto ya está ocupado (otro servidor abierto), abre la página igual y avisa.
import http from 'node:http'; import { exec } from 'node:child_process'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.webp': 'image/webp', '.json': 'application/json', '.woff': 'font/woff', '.woff2': 'font/woff2', '.ogg': 'audio/ogg', '.svg': 'image/svg+xml', '.txt': 'text/plain; charset=utf-8' };
const servidor = http.createServer((q, r) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p.endsWith('/')) p += 'index.html';
  const f = path.join(root, p);
  if (!f.startsWith(root)) { r.writeHead(403); return r.end(); }
  fs.readFile(f, (e, d) => {
    if (e) { r.writeHead(404); return r.end('no'); }
    r.writeHead(200, { 'Content-Type': types[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); r.end(d);
  });
});
const PUERTO = +process.env.PORT || 8138, pagina = process.argv[2];
const abrir = () => { if (!pagina) return; const url = `http://localhost:${PUERTO}/${pagina}`;
  exec(process.platform === 'win32' ? `start "" "${url}"` : process.platform === 'darwin' ? `open "${url}"` : `xdg-open "${url}"`); };
servidor.on('error', e => {
  if (e.code !== 'EADDRINUSE') throw e;
  console.log(`Ya hay un servidor en el puerto ${PUERTO} (otra ventana de Monkijote abierta). Abro la página con ese.`);
  abrir(); setTimeout(() => process.exit(0), 1500);
});
servidor.listen(PUERTO, () => { console.log(`Monkijote en http://localhost:${PUERTO}/ (cerrá esta ventana para apagarlo)`); abrir(); });
