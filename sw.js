// SQUELCH works offline. Network first (so an update is never mixed with old files), cache as fallback.
const V = 'squelch-2';
const FILES = ['./', 'index.html', 'style.css', 'js/main.js', 'js/audio.js', 'js/critters.js', 'js/install.js', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'icon-maskable-192.png', 'icon-maskable-512.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(V).then(c => c.addAll(FILES)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('squelch') && k !== V).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  const fromNet = fetch(e.request, { cache: 'no-cache' }).then(r => { if (r && r.ok) { const copy = r.clone(); caches.open(V).then(c => c.put(e.request, copy)); } return r; });
  const timeout = new Promise((_, rej) => setTimeout(() => rej(new Error('slow')), 4000));
  e.respondWith(Promise.race([fromNet, timeout]).catch(() => caches.match(e.request, { ignoreSearch: true }).then(m => m || fromNet)));
});
