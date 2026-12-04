// Siempre la versión más nueva: cada archivo del sitio se le pide primero a la red (preguntando si cambió, así que
// lo que no cambió vuelve enseguida sin bajarse de nuevo). Lo bajado se guarda y se usa solo si no hay conexión.
// GitHub Pages deja guardar cada archivo 10 minutos; con esto el celu no se queda con una versión vieja.
const CACHE = 'random-monkeys';

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  e.respondWith((async () => {
    try {
      const red = await fetch(req, { cache: 'no-cache' });
      if (red.status !== 200 || red.type !== 'basic') return red;
      // A la página se la da marcada "preguntar antes de reusar": si no, la pestaña abierta se queda con lo que tiene
      // en memoria (GitHub lo marca válido por 10 minutos) y ni siquiera le pregunta a este service worker.
      const h = new Headers(red.headers); h.set('Cache-Control', 'no-cache');
      const res = new Response(red.body, { status: red.status, statusText: red.statusText, headers: h });
      const copia = res.clone(); caches.open(CACHE).then(c => c.put(req, copia)).catch(() => {});
      return res;
    } catch (err) {
      const guardada = await caches.match(req, { ignoreSearch: req.mode === 'navigate' });
      if (guardada) return guardada;
      throw err;
    }
  })());
});
