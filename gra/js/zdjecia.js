// Zdjęcia z trasy: fotograf przy drodze, zapis w pamięci urządzenia, album i podgląd.
// Zapis, udostępnianie i pobieranie są tylko tutaj, więc przyszła aplikacja na Androida podmieni jeden plik.

import { clamp, num } from './util.js';
import { h, icon, popup } from './ui.js';
import { BIOMES } from './route.js';
import { LANDMARKS } from './miasta.js';

export const LIMIT = 80; // tyle zdjęć mieści album jednej osoby
const LONG = 1440, SMALL = 420;

// ---------- kadr ----------
/** Zdjęcie jest poziome 3:2 albo pionowe 4:5. Reszta ekranu się nie mieści. */
export function cropOf(w, h) {
  const want = w >= h ? 1.5 : 0.8, cw = Math.min(w, Math.round(h * want)), ch = Math.min(h, Math.round(w / want));
  return { x: Math.floor((w - cw) / 2), y: Math.floor((h - ch) / 2), w: cw, h: ch };
}
function sheetOf(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; }
/** Trzeba to wołać od razu po narysowaniu klatki, bo potem płótno jest puste. */
export function develop(canvas) {
  const q = cropOf(canvas.width, canvas.height), k = Math.min(1, LONG / Math.max(q.w, q.h)), [big, a] = sheetOf(Math.round(q.w * k), Math.round(q.h * k)), t = SMALL / Math.max(q.w, q.h), [mini, b] = sheetOf(Math.round(q.w * t), Math.round(q.h * t));
  a.imageSmoothingQuality = b.imageSmoothingQuality = 'high';
  a.drawImage(canvas, q.x, q.y, q.w, q.h, 0, 0, big.width, big.height); b.drawImage(big, 0, 0, mini.width, mini.height);
  return { w: big.width, h: big.height, thumb: mini.toDataURL('image/jpeg', 0.78), pic: new Promise(ok => big.toBlob(ok, 'image/jpeg', 0.87)) };
}

// ---------- pamięć ----------
const db = () => new Promise((ok, fail) => {
  const q = indexedDB.open('szprycha-zdjecia', 1);
  q.onupgradeneeded = () => q.result.createObjectStore('zdjecia', { keyPath: 'id' }).createIndex('who', 'who');
  q.onsuccess = () => ok(q.result); q.onerror = () => fail(q.error);
});
async function run(mode, fn) {
  const d = await db();
  return new Promise((ok, fail) => { const tx = d.transaction('zdjecia', mode), q = fn(tx.objectStore('zdjecia')); tx.oncomplete = () => { d.close(); ok(q?.result); }; tx.onabort = tx.onerror = () => { d.close(); fail(tx.error); }; });
}
/** Zdjęcia, które muszą ustąpić miejsca nowym: najpierw najstarsze automatyczne, potem najstarsze z pozostałych. */
export const surplus = (list, limit = LIMIT) => [...list].sort((a, b) => b.auto - a.auto || a.id - b.id).slice(0, Math.max(0, list.length - limit));
let shown = []; // pokaz trzyma zdjęcia tylko do zamknięcia gry
/** who: czyj to album, null oznacza pokaz. */
export const photos = {
  async list(who) { return (who === null ? [...shown] : await run('readonly', s => s.index('who').getAll(who))).sort((a, b) => b.id - a.id); },
  async add(rec) {
    if (rec.who === null) { shown.push(rec); return; }
    await run('readwrite', s => s.put(rec));
    if ((await run('readonly', s => s.index('who').count(rec.who))) > LIMIT) { const old = surplus(await photos.list(rec.who)); await run('readwrite', s => { for (const q of old) s.delete(q.id); }); }
  },
  async drop(rec) { if (rec.who === null) shown = shown.filter(q => q !== rec); else await run('readwrite', s => s.delete(rec.id)); },
  async clear(who) { const all = await photos.list(who); if (who === null) shown = []; else if (all.length) await run('readwrite', s => { for (const q of all) s.delete(q.id); }); },
};

// ---------- fotograf ----------
const GAP = 45, MOST = 8;
/** Miejsce, które właśnie widać: zabytek, podjazd albo kraina. */
export function placeOf({ route, me, segment }) {
  const q = route.sights.find(o => LANDMARKS[o.type] && o.s > me.s - 40 && o.s - me.s < 170);
  return q ? LANDMARKS[q.type].name : segment?.seg.name ?? route.place?.name ?? BIOMES[route.biome].name;
}
/**
 * Fotograf stoi przy drodze i sam robi zdjęcia: przy zabytkach, na szczytach, po złotym sprincie, na kawie i na mecie.
 * shoot(ujęcie, { key, title }) robi zdjęcie. known: klucze ujęć, które są już w albumie, więc drugi raz nie powstają.
 */
export class Photographer {
  constructor(ride, shoot, known = new Set()) {
    Object.assign(this, { ride, shoot, known, taken: 0, last: -GAP, time: 0, soon: [] });
    const { route } = ride, gate = s => { const p = route.at(s, {}); return { x: p.x, y: p.y, z: p.z, tall: 6.7 }; };
    for (const q of route.sights) if (LANDMARKS[q.type] && q.side) this.soon.push({ key: `zabytek/${q.type}`, title: LANDMARKS[q.type].name, sight: q });
    ride.on('medal', m => {
      if (m.type !== 'podjazd' && !(m.type === 'sprint' && m.medal === 3)) return;
      this.soon.push({ key: `${m.type}/${route.key}/${Math.round(m.s0 ?? ride.me.s)}`, title: m.type === 'sprint' ? `Złoty sprint: ${m.name}` : `Na szczycie: ${m.name}`, after: 0.5, gate: gate(ride.me.s) });
    });
    ride.on('kawa', e => { if (e.on && !e.last) this.soon.push({ key: `kawa/${ride.group.info.id}`, title: 'Kawa z grupą', after: 7 }); });
    ride.on('skok', () => { this.soon.push({ key: 'skok', title: 'Skok na torze', after: 0.38, quick: true }); });
    ride.on('meta', r => { if (r.reason !== 'przerwana') this.soon.push({ title: `Meta: ${route.name}`, after: 0.9, end: true, gate: ride.me.s >= route.length - 2 ? gate(route.length) : null }); });
  }
  tick(dt) {
    this.time += dt;
    for (const q of [...this.soon]) {
      if (q.key && this.known.has(q.key)) { this.#drop(q); continue; }
      if (q.after !== undefined && (q.after -= dt) > 0) continue;
      const pose = q.sight ? this.#beside(q) : this.#ahead(q);
      if (pose === undefined) { this.#drop(q); continue; }
      if (!pose || (!q.end && (this.taken >= MOST || this.time - this.last < GAP))) { if (q.quick) this.#drop(q); continue; }
      this.#drop(q); this.taken++; this.last = this.time; if (q.key) this.known.add(q.key);
      return this.shoot(pose, { key: q.key ?? null, title: q.title });
    }
  }
  #drop(q) { this.soon.splice(this.soon.indexOf(q), 1); }
  /** Nikt nie może stać między aparatem a kolarzem. */
  #clear(s, lane) {
    const { me, riders } = this.ride, at = r => r.axis ?? r.lane, dx = me.s - s, dy = at(me) - lane, len = Math.hypot(dx, dy);
    return riders.every(r => { if (r.me || r === me) return true; const a = r.s - s, b = at(r) - lane, t = (a * dx + b * dy) / len; return t < 0 || t > len + 0.5 || Math.abs(a * dy - b * dx) / len > 0.75; });
  }
  /** Z drugiej strony drogi, tak żeby zabytek stał za kolarzem. Undefined: okazja minęła, null: jeszcze nie teraz. */
  #beside({ sight }) {
    const { route, me } = this.ride, p = route.at(sight.s, {}), side = -Math.sin(p.heading) * (sight.x - p.x) + Math.cos(p.heading) * (sight.z - p.z), wide = Math.abs(side), at = sight.s + wide * 0.32;
    if (me.s < at) return null;
    if (me.s > at + 45) return undefined;
    const lane = -Math.sign(side) * 5.2, w = me.axis ?? me.lane, s = me.s + ((lane - w) * (sight.s - me.s)) / (side - w) + 1.1;
    return this.#clear(s, lane) ? { s, lane, up: 0.85, sight } : null;
  }
  /** Z przodu, przy krawędzi drogi, z bramą w tle. */
  #ahead(q) {
    const { me } = this.ride, w = me.axis ?? me.lane, lane = (w > 0 ? 1 : -1) * Math.min(3.6, Math.max(3, Math.abs(w) + 1.4)), s = me.s + 6.5;
    q.tries = (q.tries ?? 0) + 1;
    return this.#clear(s, lane) || q.tries > 90 ? { s, lane, up: 0.95, sight: q.gate ?? null } : null;
  }
}

// ---------- album ----------
const dayOf = q => new Date(q.id).toLocaleDateString('pl-PL', { day: 'numeric', month: 'long', year: 'numeric' });
const factsOf = q => [`${num(q.watts)} W`, `${num(q.kmh)} km/h`, `${num(q.km, 1)} km trasy`].join(', ');
export const photoGrid = (list, open) => h('div.fotki', list.map((q, i) => h('button.fotka', { onclick: () => open(list, i), 'aria-label': `Otwórz zdjęcie: ${q.title}` }, h('img', { src: q.thumb, alt: '', width: String(q.w), height: String(q.h) }), h('b', q.title), h('small', dayOf(q)))));

/** Odbitka z białą ramką i podpisem, do pobrania i wysłania znajomym. */
export async function framed(q) {
  await Promise.all([500, 700].map(w => document.fonts.load(`${w} 20px "Barlow Condensed"`, 'ąęł'))).catch(() => {});
  const img = await createImageBitmap(q.pic), pad = Math.round(Math.max(q.w, q.h) * 0.028), foot = pad * 4, [c, g] = sheetOf(q.w + pad * 2, q.h + pad * 2 + foot - pad), y = pad + q.h;
  g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, pad, pad); img.close?.();
  const text = (t, x, at, size, weight, color, align = 'left', wide = undefined) => { g.font = `${weight} ${size}px "Barlow Condensed", sans-serif`; g.fillStyle = color; g.textAlign = align; g.textBaseline = 'alphabetic'; g.fillText(t, x, at, wide); };
  const right = c.width - pad; text('Szprycha', right, y + foot * 0.42, pad * 1.35, 700, '#1f8a4c', 'right'); text(dayOf(q), right, y + foot * 0.76, pad * 0.92, 500, '#53635d', 'right');
  const room = c.width - pad * 3 - pad * 7; text(q.title, pad, y + foot * 0.42, pad * 1.5, 700, '#14211d', 'left', room); text(`${q.trip}. ${factsOf(q)}`, pad, y + foot * 0.76, pad * 0.92, 500, '#53635d', 'left', room);
  return new Promise(ok => c.toBlob(ok, 'image/jpeg', 0.9));
}
const fileOf = async q => new File([await framed(q)], `szprycha-${new Date(q.id).toISOString().slice(0, 10)}-${q.id % 100000}.jpg`, { type: 'image/jpeg' });
const canShare = () => { try { return Boolean(navigator.canShare?.({ files: [new File([''], 'a.jpg', { type: 'image/jpeg' })] })); } catch { return false; } };
function save(file) { const url = URL.createObjectURL(file), a = h('a', { href: url, download: file.name }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 30000); }

/** Duże zdjęcie. gone(q): co zrobić po usunięciu. */
export function viewer(list, i, gone = null) {
  const box = h('div.dialog.foto', { role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Zdjęcie z trasy' }); let url = null;
  const free = () => { if (url) URL.revokeObjectURL(url); url = null; }, close = popup(box, () => free()), end = () => { free(); close(); };
  const draw = (sure = false) => {
    const q = list[i], go = d => () => { i = (i + d + list.length) % list.length; draw(); }, img = h('img', { src: q.thumb, alt: q.title, width: String(q.w), height: String(q.h) }), note = h('small', ''); free();
    Promise.resolve(q.pic).then(b => { if (b && list[i] === q && box.isConnected) { url = URL.createObjectURL(b); img.src = url; } });
    const share = () => fileOf(q).then(f => navigator.share({ files: [f], title: q.title })).catch(e => { if (e.name !== 'AbortError') note.textContent = 'Nie udało się udostępnić zdjęcia. Możesz je pobrać.'; }), take = () => fileOf(q).then(save).catch(() => { note.textContent = 'Nie udało się przygotować pliku.'; });
    const drop = async () => { await photos.drop(q).catch(() => {}); list.splice(i, 1); gone?.(q); if (!list.length) return end(); i %= list.length; draw(); };
    box.replaceChildren(h('div', h('div.kadr', img, list.length > 1 ? [h('button.btn.dalej.lewo', { onclick: go(-1), 'aria-label': 'Poprzednie zdjęcie' }, icon('wstecz')), h('button.btn.dalej', { onclick: go(1), 'aria-label': 'Następne zdjęcie' }, icon('wstecz'))] : null),
      h('div.podpis', h('div', h('h2', q.title), h('p', `${q.trip}, ${dayOf(q)}. ${factsOf(q)}.`), note),
        h('div.actions', sure ? [h('button.btn', { onclick: () => draw() }, 'Zostaw'), h('button.btn.warn', { onclick: drop }, 'Usuń zdjęcie')] : [canShare() ? h('button.btn', { onclick: share }, 'Udostępnij') : null, h('button.btn', { onclick: take }, 'Pobierz'), h('button.btn', { onclick: () => draw(true) }, 'Usuń'), h('button.btn.main', { onclick: end }, 'Zamknij')]))));
  };
  draw(); box.querySelector('.btn.main')?.focus({ preventScroll: true });
}

/** Zakładka ze zdjęciami. Lista przychodzi z pamięci urządzenia, więc pojawia się chwilę po otwarciu. */
export function gallery(who) {
  const box = h('div.sec', h('p', 'Wczytuję zdjęcia…'));
  const draw = list => box.replaceChildren(
    h('p', list.length ? `Zdjęcia robi fotograf przy trasie, a w czasie jazdy możesz też robić je przyciskiem z aparatem. Album mieści ${LIMIT} zdjęć, potem znikają najstarsze z tych od fotografa.` : 'Album jest pusty. Fotograf czeka przy zabytkach, na szczytach i na mecie, a w czasie jazdy zdjęcie zrobisz też przyciskiem z aparatem.'),
    ...(list.length ? [photoGrid(list, (l, i) => viewer(l, i, () => draw(list)))] : []));
  photos.list(who).then(draw, () => box.replaceChildren(h('p', 'Nie udało się wczytać zdjęć z pamięci tej przeglądarki.')));
  return box;
}
/** Wszystko, co trafia do albumu razem z obrazem. */
export const describe = (ride, who, trip, { title, key = null, auto }) => ({ id: Date.now(), who, auto, key, title, trip, km: Math.round(ride.me.s / 100) / 10, watts: Math.round(ride.me.power), kmh: Math.round(clamp(ride.me.v, 0, 40) * 3.6) });
