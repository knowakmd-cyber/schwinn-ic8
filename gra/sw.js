// Gra działa też bez internetu. Pliki gry zawsze najpierw z sieci, żeby poprawki docierały od razu;
// biblioteka 3D i czcionki mają stałe adresy, więc wystarczy pobrać je raz.
const CACHE = 'szprycha-12';
const FILES = ['./', 'style.css', 'manifest.webmanifest', 'ikona.svg', '../bike.js',
  ...['main', 'audio', 'budowle', 'cyclists', 'demo', 'domy', 'gotowosc', 'halina', 'hud', 'kalibracja', 'look', 'materials', 'miasta', 'opor', 'physics', 'plan', 'pocztowki', 'postacie', 'poswiata', 'profile', 'props', 'rivals', 'ride', 'route', 'screens', 'stage', 'training', 'trener', 'trenerka', 'ui', 'util', 'world', 'zabytki', 'zegarek', 'zwierzeta'].map(f => `js/${f}.js`)];
const CDN = ['https://cdn.jsdelivr.net/npm/three@0.188.0/build/three.module.min.js', 'https://cdn.jsdelivr.net/npm/three@0.188.0/build/three.core.min.js'];
const FIXED = ['cdn.jsdelivr.net', 'fonts.googleapis.com', 'fonts.gstatic.com'];

self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll([...FILES, ...CDN])).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys()
  .then(keys => Promise.all(keys.filter(k => k.startsWith('szprycha-') && k !== CACHE).map(k => caches.delete(k))))
  .then(() => self.clients.claim())));

self.addEventListener('fetch', e => {
  const url = new URL(e.request.url), fixed = FIXED.includes(url.hostname);
  if (e.request.method !== 'GET' || (!fixed && url.origin !== location.origin)) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE), saved = await cache.match(e.request, { ignoreSearch: !fixed });
    if (fixed && saved) return saved;
    try {
      const fresh = await fetch(e.request, fixed ? {} : { cache: 'no-cache' });
      if (fresh.ok || fresh.type === 'opaque') cache.put(e.request, fresh.clone());
      return fresh;
    } catch (error) {
      if (saved) return saved;
      throw error;
    }
  })());
});
