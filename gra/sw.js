// Gra działa też bez internetu i wstaje z zapisanej kopii, a poprawki docierają od razu, bo przy wejściu sprawdza się numer wydania;
// biblioteka 3D i czcionki mają stałe adresy, więc wystarczy pobrać je raz.
const CACHE = 'szprycha-60'; // nowy numer przy każdym wydaniu, inaczej tablet nie zobaczy zmian. Ten sam numer jest w js/util.js
const FILES = ['./', 'style.css', 'manifest.webmanifest', 'ikona.svg', '../bike.js',
  ...['main', 'kamera', 'sezon', 'pogon', 'ciekawostki', 'druzyna', 'ranking', 'tabela', 'powtorka', 'fajerwerki', 'audio', 'budowle', 'chmura', 'magazyn', 'zapis', 'tempo', 'skrytka', 'dziennik', 'poza', 'dopisz', 'cyclists', 'czesci', 'demo', 'domy', 'duchy', 'etapy', 'gory', 'gotowosc', 'wysilek', 'badania', 'grupa', 'halina', 'hud', 'kalibracja', 'look', 'materials', 'miasta', 'opor', 'physics', 'plan', 'pocztowki', 'portret', 'postacie', 'poswiata', 'pogoda', 'opady', 'profile', 'props', 'przeszkody', 'opaska', 'przygody', 'rivals', 'ride', 'route', 'rower', 'rozjazdy', 'salon', 'screens', 'sily', 'smuga', 'stage', 'tor', 'training', 'trener', 'trening', 'trenerka', 'twarz', 'ui', 'util', 'world', 'zabytki', 'zdjecia', 'zegarek', 'zwierzeta', 'auta', 'ulice', 'fasady', 'kolizje', 'miejsca', 'mapka', 'dachy', 'okolica', 'okolica-rzeczy', 'okolica-modele', 'okolica-biskupin', 'okolica-odra', 'zoo', 'wyspa', 'wyspa-klocki', 'wyspa-mosty', 'wyspa-zoo'].map(f => `js/${f}.js`)];
const CDN = ['https://cdn.jsdelivr.net/npm/three@0.188.0/build/three.module.min.js', 'https://cdn.jsdelivr.net/npm/three@0.188.0/build/three.core.min.js'];
const FIXED = ['cdn.jsdelivr.net', 'fonts.googleapis.com', 'fonts.gstatic.com'];

self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll([...FILES.map(f => new Request(f, { cache: 'no-cache' })), ...CDN]).then(() => c.put('kontrola', new Response(String(Date.now() + 12e5))))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys()
  .then(keys => Promise.all(keys.filter(k => k.startsWith('szprycha-') && k !== CACHE).map(k => caches.delete(k))))
  .then(() => self.clients.claim())));

// Kopia w pamięci to zawsze jeden komplet plików z tej samej wersji: powstaje przy instalacji i nie jest dopisywana po kawałku.
// Wejście na stronę pyta sieć tylko o ten plik, bo zmienia się przy każdym wydaniu. Gdy numer jest ten sam albo sieć zwleka,
// cała gra idzie z kopii i wstaje od razu. Gdy jest nowszy, wszystko idzie z sieci, a nowa kopia powstaje w tle.
const LATE = new Error('sieć zwleka');
const within = (job, ms) => Promise.race([job, new Promise((_, no) => setTimeout(() => no(LATE), ms))]);
const same = async () => { const r = await fetch('sw.js', { cache: 'no-cache' }); return !r.ok || (await r.text()).includes(`const CACHE = '${CACHE}'`); };
let copyUntil = 0;

/** Najwyżej raz na dobę kopia jest porównywana z siecią, żeby żaden plik ze starszego wydania nie został w niej na stałe. Wymienia się cały komplet albo nic. */
async function refresh() {
  const c = await caches.open(CACHE), due = await c.match('kontrola');
  if (due && Date.now() < Number(await due.text())) return;
  const list = await Promise.all(FILES.map(async f => { const r = await fetch(f, { cache: 'no-cache' }); if (!r.ok) throw new Error(f); return [f, r]; }));
  if (!(await same())) return;
  for (const [f, r] of list) await c.put(f, r);
  await c.put('kontrola', new Response(String(Date.now() + 864e5)));
}

self.addEventListener('fetch', e => {
  const url = new URL(e.request.url), fixed = FIXED.includes(url.hostname), enter = e.request.mode === 'navigate';
  if (e.request.method !== 'GET' || (!fixed && url.origin !== location.origin)) return;
  if (enter) e.waitUntil(new Promise(go => setTimeout(go, 15000)).then(refresh).catch(() => {}));
  e.respondWith((async () => {
    const cache = await caches.open(CACHE), saved = await cache.match(e.request, { ignoreSearch: !fixed });
    if (enter && saved) copyUntil = (await within(same(), 2500).catch(() => true)) ? Date.now() + 60e3 : 0;
    if (saved && (fixed || Date.now() < copyUntil)) return saved;
    try {
      const job = fetch(e.request, fixed ? {} : { cache: 'no-cache' });
      const fresh = await (saved ? within(job, enter ? 4000 : 15000) : job);
      if (saved) return fresh.ok ? fresh : saved;
      if (fresh.ok || fresh.type === 'opaque') cache.put(e.request, fresh.clone());
      return fresh;
    } catch (error) {
      if (!saved) throw error;
      copyUntil = Date.now() + 60e3;
      return saved;
    }
  })());
});
