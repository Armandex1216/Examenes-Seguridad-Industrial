/* Service worker: permite abrir el examen aunque la señal sea mala o se corte.
   Primero intenta la red (para tener siempre la última versión) y, si tarda o no hay señal,
   usa la copia guardada en el celular. No guarda nada de la base de datos (Supabase). */
const CACHE = "examen-v3";
const BASE = [
  "/", "/css/app.css", "/js/core.js", "/js/examen.js", "/js/banco_v1.js", "/js/banco_v2.js",
  "/assets/img/logo-hochschild-blanco.png", "/assets/img/icono-examen.svg", "/assets/img/icono-examen-180.png",
  "/assets/fonts/montserrat-latin-400-normal.woff2", "/assets/fonts/montserrat-latin-600-normal.woff2",
  "/assets/fonts/montserrat-latin-700-normal.woff2", "/assets/fonts/montserrat-latin-800-normal.woff2",
  "/assets/fonts/oswald-latin-700-normal.woff2"
];

self.addEventListener("install", e => {
  e.waitUntil(caches.open(CACHE).then(c => Promise.all(BASE.map(u => c.add(u).catch(() => {})))).then(() => self.skipWaiting()));
});
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

const conTiempo = (p, ms) => new Promise((ok, no) => { const t = setTimeout(() => no(new Error("lento")), ms); p.then(r => { clearTimeout(t); ok(r); }, e => { clearTimeout(t); no(e); }); });

self.addEventListener("fetch", e => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== "GET" || url.origin !== location.origin) return;     // Supabase y otros: sin tocar
  if (url.pathname.startsWith("/admin") || url.pathname.startsWith("/lib/")) return;  // panel: siempre red
  const clave = req.mode === "navigate" ? "/" : url.pathname;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const red = fetch(req).then(r => { if (r.ok) cache.put(clave, r.clone()); return r; });
    try { return await conTiempo(red, req.mode === "navigate" ? 5000 : 7000); }
    catch (err) {
      const guardado = await cache.match(clave);
      if (guardado) { red.catch(() => {}); return guardado; }
      return red;
    }
  })());
});
