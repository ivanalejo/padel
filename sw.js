// Guarda la app entera por versión: todos los archivos son siempre de la misma.
// IMPORTANTE: subir V en cada cambio publicado; si no, los móviles siguen con la versión anterior.
const V = 'padel-10';
const APP = ['./', 'index.html', 'estilo.css', 'app.js', 'datos.js', 'logica.js', 'pistas.js', 'config.js', 'manifest.json', 'iconos/192.png', 'iconos/512.png'];
const EXTRA = 'padel-extra'; // Firebase y letras: llevan la versión en la dirección

self.addEventListener('install', e => e.waitUntil(
  caches.open(V).then(c => c.addAll(APP.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(
  caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('padel-') && x !== V && x !== EXTRA).map(x => caches.delete(x)))).then(() => clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  if (u.origin === location.origin) e.respondWith(caches.open(V).then(c => c.match(e.request, { ignoreSearch: true })).then(r => r || fetch(e.request)));
  else if ((u.hostname === 'www.gstatic.com' && u.pathname.startsWith('/firebasejs/')) || /^fonts\.(googleapis|gstatic)\.com$/.test(u.hostname))
    e.respondWith(caches.open(EXTRA).then(c => c.match(e.request).then(r => r || fetch(e.request).then(n => { if (n.ok) c.put(e.request, n.clone()); return n; }))));
});
