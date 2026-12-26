// Gra działa też bez internetu. Pliki gry zawsze najpierw z sieci, żeby poprawki docierały od razu,
// a gdy sieć zwleka albo odpowiada błędem, z zapisanej kopii;
// biblioteka 3D i czcionki mają stałe adresy, więc wystarczy pobrać je raz.
const CACHE = 'szprycha-38';
const FILES = ['./', 'style.css', 'manifest.webmanifest', 'ikona.svg', '../bike.js',
  ...['main', 'audio', 'budowle', 'chmura', 'magazyn', 'zapis', 'cyclists', 'czesci', 'demo', 'domy', 'duchy', 'etapy', 'gory', 'gotowosc', 'grupa', 'halina', 'hud', 'kalibracja', 'look', 'materials', 'miasta', 'opor', 'physics', 'plan', 'pocztowki', 'postacie', 'poswiata', 'profile', 'props', 'przeszkody', 'opaska', 'przygody', 'rivals', 'ride', 'route', 'rower', 'rozjazdy', 'salon', 'screens', 'sily', 'smuga', 'stage', 'tor', 'training', 'trener', 'trening', 'trenerka', 'twarz', 'ui', 'util', 'world', 'zabytki', 'zdjecia', 'zegarek', 'zwierzeta', 'auta', 'ulice', 'fasady', 'kolizje', 'miejsca', 'mapka', 'dachy', 'okolica', 'okolica-rzeczy', 'okolica-modele', 'okolica-biskupin', 'okolica-odra', 'zoo', 'wyspa', 'wyspa-klocki', 'wyspa-mosty', 'wyspa-zoo'].map(f => `js/${f}.js`)];
const CDN = ['https://cdn.jsdelivr.net/npm/three@0.188.0/build/three.module.min.js', 'https://cdn.jsdelivr.net/npm/three@0.188.0/build/three.core.min.js'];
const FIXED = ['cdn.jsdelivr.net', 'fonts.googleapis.com', 'fonts.gstatic.com'];

self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll([...FILES.map(f => new Request(f, { cache: 'reload' })), ...CDN])).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys()
  .then(keys => Promise.all(keys.filter(k => k.startsWith('szprycha-') && k !== CACHE).map(k => caches.delete(k))))
  .then(() => self.clients.claim())));

// Kopia w pamięci to zawsze jeden komplet plików z tej samej wersji: powstaje przy instalacji i nie jest dopisywana po kawałku.
// O tym, czy sieć zwleka, decyduje wejście na stronę. Potem przez minutę całość idzie z kopii, żeby nie mieszać wersji.
const LATE = new Error('sieć zwleka');
const within = (job, ms) => Promise.race([job, new Promise((_, no) => setTimeout(() => no(LATE), ms))]);
let slowUntil = 0;

self.addEventListener('fetch', e => {
  const url = new URL(e.request.url), fixed = FIXED.includes(url.hostname);
  if (e.request.method !== 'GET' || (!fixed && url.origin !== location.origin)) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE), saved = await cache.match(e.request, { ignoreSearch: !fixed });
    if (saved && (fixed || Date.now() < slowUntil)) return saved;
    try {
      const job = fetch(e.request, fixed ? {} : { cache: 'no-cache' });
      const fresh = await (saved ? within(job, e.request.mode === 'navigate' ? 4000 : 15000) : job);
      if (saved) return fresh.ok ? fresh : saved;
      if (fresh.ok || fresh.type === 'opaque') cache.put(e.request, fresh.clone());
      return fresh;
    } catch (error) {
      if (!saved) throw error;
      slowUntil = Date.now() + 60e3;
      return saved;
    }
  })());
});
