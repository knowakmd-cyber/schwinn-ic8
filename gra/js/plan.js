// Urozmaicenie tras: figury terenu, bruk i szuter, mosty, budowle nad drogą, okolica i pogoda.
// Wszystko wynika z ziarna trasy, więc ta sama trasa zawsze wygląda i jedzie się tak samo.

import { clamp, smooth } from './util.js';
import { AURAS, SCENES } from './look.js';
import { LANDMARKS, RIVERS, isCity, landmarksOf } from './miasta.js';

/** Nawierzchnie: ile razy większy opór toczenia niż na asfalcie. */
export const SURFACES = {
  bruk: { name: 'Bruk', where: 'po bruku', crr: 2.4 },
  szuter: { name: 'Szuter', where: 'po szutrze', crr: 1.9 },
  snieg: { name: 'Ubity śnieg', where: 'po ubitym śniegu', crr: 1.8 },
};
const SURFACE_OF = { laki: 'bruk', tatry: 'szuter', wybrzeze: 'bruk', jesien: 'szuter', kanion: 'szuter', zima: 'snieg', miasto: 'bruk', sady: 'bruk', wroclaw: 'bruk', paryz: 'bruk', nowyjork: 'bruk', tokio: 'bruk' };
const SECTORS = ['Piekielna Kostka', 'Stary Trakt', 'Trzęsące Zęby', 'Droga Furmanów', 'Zgubiony Bidon', 'Kocie Łby', 'Luźna Śruba', 'Pocztowy Skrót', 'Tarka', 'Droga Młynarza'];

/** Budowle nad drogą. any: stoją w poprzek całej doliny. city: zabytki, które zwykle stoją obok drogi. */
export const SIGHTS = {
  wiadukt: { name: 'wiadukt kolejowy', any: 7 }, galeria: { name: 'galeria przeciwśnieżna' }, luk: { name: 'skalny łuk' },
  estakada: { name: 'estakada', any: 9 }, brama: { name: 'czerwona brama' }, ...LANDMARKS,
};
const SIGHT_OF = { laki: 'wiadukt', tatry: 'galeria', wybrzeze: 'luk', jesien: 'wiadukt', kanion: 'luk', zima: 'galeria', miasto: 'estakada', sady: 'brama' };

const DECKS = {
  plaska: ['rowno', 'kreto', 'rowno', 'hopka', 'rowno', 'fale', 'kreto'],
  pagorki: ['podjazd', 'fale', 'podjazd', 'schody', 'kreto', 'podjazd', 'hopka', 'scianka'],
  gory: ['przelecz', 'schody', 'przelecz', 'serpentyny'],
  scianki: ['scianka', 'scianka', 'fale', 'scianka', 'schody', 'scianka', 'kreto'],
  serpentyny: ['kreto', 'serpentyny'],
  wyprawa: ['rowno', 'fale', 'podjazd', 'serpentyny', 'scianka', 'kreto', 'schody', 'hopka', 'przelecz'],
};
/** W mieście wyprawa obywa się bez przełęczy i zakosów. */
const TOWN = ['rowno', 'fale', 'podjazd', 'scianka', 'kreto', 'schody', 'hopka', 'rowno'];

/** Układa trasę z figur. Każda talia jest tasowana, więc figura nie wraca, dopóki nie przejdą inne. */
export function figures(kind, meters, steep, r, town = false) {
  const out = [], big = clamp(meters * (kind === 'serpentyny' ? 0.42 : 0.3), 700, kind === 'serpentyny' ? 6500 : 3800);
  let left = meters, high = 0, climbs = 0;
  const add = (len, grade, type, more) => {
    len = Math.min(len, left);
    if (len < 40) { left = 0; return; }
    grade = clamp(grade, -0.08, 0.09);
    out.push({ len, grade, type, ...more });
    left -= len; high += len * grade;
  };
  const flat = (a, b, more) => add(r.range(a, b), r.range(-0.004, 0.006), 'plasko', more);
  const up = (a, b, lo, hi, more) => add(r.range(a, b), r.range(lo, hi) * steep, 'podjazd', { climb: ++climbs, ...more });
  const down = (a, b, lo, hi, more) => { const len = r.range(a, b), g = r.range(lo, hi); if (high >= 8) add(Math.min(len, (high * 0.95) / g), -g, 'zjazd', more); };
  const winding = { turn: 'wije' }, zigzag = { turn: 'zakosy' };
  const F = {
    rowno() { flat(600, 1500); },
    kreto() { flat(500, 1000, winding); },
    hopka() { up(220, 420, 0.025, 0.04); flat(60, 140); down(200, 450, 0.022, 0.035); flat(150, 400); },
    fale() { for (let i = r.int(3, 5); i > 0; i--) { add(r.range(130, 220), r.range(0.032, 0.052) * steep, 'fala'); add(r.range(110, 190), -r.range(0.03, 0.045), 'fala'); } flat(150, 350); },
    podjazd() { up(450, 1200, 0.032, 0.058); flat(80, 240); down(350, 1100, 0.03, 0.05, r() < 0.5 ? winding : {}); flat(350, 850); },
    schody() {
      const climb = ++climbs, n = r.int(3, 4);
      for (let i = 0; i < n; i++) { add(r.range(190, 330), r.range(0.055, 0.08) * steep, 'podjazd', { climb }); if (i < n - 1) add(r.range(70, 130), 0.008, 'podjazd', { climb }); }
      flat(90, 200); down(500, 1300, 0.035, 0.055, winding); flat(250, 600);
    },
    scianka() { flat(220, 520); up(200, 400, 0.074, 0.092); flat(60, 140); down(260, 520, 0.045, 0.065); },
    przelecz() { up(big * 0.55, big, 0.045, 0.068); flat(120, 300); down(big * 0.4, big * 0.75, 0.04, 0.058, winding); flat(400, 800); },
    serpentyny() { up(big * 0.6, big, 0.05, 0.068, zigzag); flat(130, 300); down(big * 0.45, big * 0.8, 0.045, 0.06, r() < 0.5 ? zigzag : winding); flat(300, 700); },
  };
  add(r.range(260, 420), 0.002, 'plasko');
  let deck = [];
  while (left > 0) { if (!deck.length) deck = kind === 'serpentyny' ? [...DECKS[kind]] : r.shuffle(town && kind === 'wyprawa' ? TOWN : DECKS[kind]); F[deck.pop()](); }
  return out;
}

/** Odcinki po bruku, szutrze albo śniegu, tylko na płaskim i z dala od sprintów. */
export function planSectors(route, parts, r) {
  const surface = SURFACE_OF[route.biome], names = r.shuffle(SECTORS), out = [], limit = Math.max(1, Math.round(route.length / 4000));
  for (const p of parts) {
    if (p.type !== 'plasko' || p.len < 340 || out.length >= limit) continue;
    const len = Math.round(clamp(p.len * r.range(0.4, 0.62), 160, 420)), s0 = Math.round(p.s0 + (p.len - len) * r.range(0.3, 0.7)), s1 = s0 + len, wants = r() < 0.85;
    if (route.forks.some(f => s1 > f.s - 460 && s0 < f.s + 200)) continue;
    if (!wants || s0 < 520 || s1 > route.length - 420 || (out.length && s0 - out.at(-1).s1 < 900)) continue;
    if (route.sprints.some(q => s1 > q.s0 - 160 && s0 < q.s1 + 120)) continue;
    out.push({ type: 'bruk', surface, s0, s1, name: names[out.length % names.length] });
  }
  return out;
}

/** Zakole rzeki: o ile koryto odsuwa się od prostej w odległości v od mostu. */
export const riverBend = (q, v) => 15 * Math.sin(v / 95 + q.phase) * smooth(25, 150, Math.abs(v));

/** Zabytki miasta w losowej kolejności: przy drodze, nad nią albo jako most. Dłuższa trasa pokazuje ich więcej. */
function planLandmarks(route, r, clear, spots) {
  const out = [], p = {}, all = r.shuffle(landmarksOf(route.biome)), want = clamp(Math.round(route.length / 1400) + 1, 2, all.length);
  const apart = s => out.every(q => Math.abs(q.s - s) > 420), put = (q, s, more) => { const o = route.at(s); out.push({ type: q.id, s, x: o.x, z: o.z, y: o.y, sin: Math.sin(o.heading), cos: Math.cos(o.heading), ...more }); };
  for (const q of all) {
    if (out.length >= want) break;
    if (q.how === 'most') { const o = route.rivers.find(o => apart(o.s)); if (o) { o.style = q.id; put(q, o.s, { len: Math.round(o.span * 2) }); } continue; }
    const gate = q.how === 'brama', reach = gate ? 14 : q.size + 8, open = r.shuffle(spots).filter(s => apart(s) && clear(s, gate ? 75 : q.size + 24) && !route.rivers.some(o => Math.abs(o.s - s) < o.span + q.size + 14));
    // Plac przed zabytkiem jest prawie płaski, a droga nie zakręca prosto w mury.
    const fits = (s, side, grade) => {
      const o = { ...route.at(s) }, X = o.x - Math.sin(o.heading) * (q.at ?? 0) * side, Z = o.z + Math.cos(o.heading) * (q.at ?? 0) * side;
      for (let k = -reach; k <= reach; k += 6) { route.at(s + k, p); if (Math.abs(p.heading - o.heading) > 0.26 || Math.abs(p.grade) > grade) return false; }
      if (!gate) for (let k = -reach - 70; k <= reach + 70; k += 6) { route.at(s + k, p); if (Math.hypot(p.x - X, p.z - Z) < q.at * 0.9) return false; }
      return true;
    };
    // Najlepsze jest miejsce, które widać z daleka na wprost, bo ulica skręca dopiero przed zabytkiem.
    const vista = (s, side) => {
      const o = { ...route.at(s) }, X = o.x - Math.sin(o.heading) * q.at * side, Z = o.z + Math.cos(o.heading) * q.at * side; let score = 0;
      for (const far of [280, 210, 140]) {
        const v = { ...route.at(s - far) }, L = Math.hypot(X - v.x, Z - v.z), ux = (X - v.x) / L, uz = (Z - v.z) / L; let free = Math.abs(Math.atan2(Math.cos(v.heading) * uz - Math.sin(v.heading) * ux, Math.cos(v.heading) * ux + Math.sin(v.heading) * uz)) < 0.45;
        for (let k = 25; free && k < far - 70; k += 25) { route.at(s - far + k, p); if (Math.abs((v.x + ux * k - p.x) * Math.sin(p.heading) - (v.z + uz * k - p.z) * Math.cos(p.heading)) > 9) free = false; }
        if (free) score++;
      }
      return score;
    };
    for (const grade of [0.028, 0.055]) {
      const list = [];
      for (const s of open) { const first = r() < 0.5 ? -1 : 1; for (const side of gate ? [0] : [first, -first]) if (list.length < 24 && fits(s, side, grade)) list.push([s, side, gate ? 0 : vista(s, side)]); }
      if (!list.length) continue;
      const [s, side] = list.reduce((a, b) => (b[2] > a[2] ? b : a));
      put(q, s, { len: gate ? 26 : 20 }); const o = out.at(-1);
      if (side) { o.side = side; o.x -= o.sin * q.at * side; o.z += o.cos * q.at * side; }
      break;
    }
  }
  return out;
}

/** Dzielnice miasta. Przy zabytku okolica pasuje do niego: katedra stoi na Ostrowie Tumskim, a wieża Eiffla w ogrodach. */
function planDistricts(route, r, ids) {
  const out = route.scenes, end = route.length + 400; let s = r.range(120, 200);
  const add = (id, to) => { const last = out.at(-1); if (last?.id === id && last.s1 === s) last.s1 = to; else out.push({ id, s0: s, s1: to }); s = to; };
  for (const q of [...route.sights, null]) {
    const stop = q ? q.s - 230 : end, next = q && LANDMARKS[q.type].scene;
    while (stop - s > 380) {
      const len = stop - s < 900 ? stop - s : r.range(380, 760);
      if (len < 620 && r() < 0.25) s += len; else add(r.pick(ids.filter(i => i !== next && i !== out.at(-1)?.id)), s + len);
    }
    if (q) add(next, q.s + 180);
  }
}

/** Rzeki z mostami, budowle nad drogą, zmieniająca się okolica i pogoda. Wpływają tylko na widoki. */
export function planViews(route, r) {
  const { biome, length } = route, km = length / 1000, sea = biome === 'wybrzeze', city = isCity(biome);
  const gates = [0, length, ...route.forks.flatMap(f => [-120, -60, 0, 60, 120, 180, 240].map(d => f.s + d)), ...route.sprints.flatMap(q => [q.s0, q.s1]), ...route.climbs.map(q => q.s1)];
  const clear = (s, gap) => gates.every(g => Math.abs(g - s) > gap);
  // Miejsca, w których droga jest dość prosta, żeby coś ją przecinało i nie trafiło na nią drugi raz.
  const straight = (s, reach, grade) => {
    const h = route.at(s).heading;
    if (Math.abs(h) > 0.42) return false;
    for (let k = -reach; k <= reach; k += 6) { const p = route.at(s + k); if (Math.abs(p.heading - h) > 0.15 || Math.abs(p.grade) > grade) return false; }
    return true;
  };
  // Rzeka biegnie w poprzek całej doliny, więc droga przed mostem i za nim musi się od niej oddalać.
  const leaves = s => {
    const o = { ...route.at(s) }, cos = Math.cos(o.heading), sin = Math.sin(o.heading), p = {};
    for (let k = 40; k <= 560; k += 10) for (const side of [-1, 1]) {
      route.at(s + k * side, p);
      if (((p.x - o.x) * cos + (p.z - o.z) * sin) * side < Math.min(k * 0.72, 64)) return false;
    }
    return true;
  };
  const spots = [];
  for (let s = 420; s < length - 320; s += 20) spots.push(s);

  route.rivers = [];
  const want = clamp(Math.round(km / 4.5), 1, 8);
  for (const s of r.shuffle(spots)) {
    if (route.rivers.length >= want) break;
    const o = route.at(s);
    if (sea && o.y > 3.4) continue;
    if (!clear(s, 130) || !straight(s, 26, 0.034) || route.rivers.some(q => Math.abs(q.s - s) < 1000) || !leaves(s)) continue;
    const depth = sea ? o.y + 4.95 : biome === 'kanion' ? r.range(7.5, 9.5) : r.range(4.6, 6.8), half = city ? r.range(12, 17) : r.range(8, 13);
    route.rivers.push({ s, x: o.x, z: o.z, y: o.y - depth, half, depth, sin: Math.sin(o.heading), cos: Math.cos(o.heading), heading: o.heading, phase: r.range(0, 6), span: half + 3 + (Math.sqrt(0.25 + 0.016 * depth) - 0.5) / 0.008 });
  }
  route.rivers.sort((a, b) => a.s - b.s);

  route.sights = city ? planLandmarks(route, r, clear, spots) : [];
  const type = SIGHT_OF[biome], often = biome === 'sady' ? 3 : 5.5, limit = city ? 0 : Math.max(km >= 3.5 ? 1 : 0, Math.round(km / often));
  for (const s of r.shuffle(spots)) {
    if (route.sights.length >= limit) break;
    const len = type === 'galeria' ? r.int(7, 13) * 8 : 6;
    if (!clear(s, 60 + len / 2) || route.rivers.some(q => Math.abs(q.s - s) < 90 + len) || route.sights.some(q => Math.abs(q.s - s) < 1100)) continue;
    if (type !== 'galeria' && !straight(s, 12, 0.06)) continue;
    const o = route.at(s);
    route.sights.push({ type, s, len, x: o.x, z: o.z, sin: Math.sin(o.heading), cos: Math.cos(o.heading) });
  }
  route.sights.sort((a, b) => a.s - b.s);

  route.scenes = [];
  const ids = Object.keys(SCENES[biome]);
  let before = null, s = r.range(120, 340);
  if (city) planDistricts(route, r, ids);
  while (!city && s < length + 400) {
    const id = r.pick(ids.filter(i => i !== before)), len = r.range(380, 900);
    route.scenes.push({ id, s0: s, s1: s + len }); before = id;
    s += len + (r() < 0.35 ? r.range(120, 340) : 0);
  }

  const auras = Object.entries(AURAS[biome]), total = auras.reduce((a, [, w]) => a + w, 0);
  let roll = r() * total;
  route.aura = auras.find(([, w]) => (roll -= w) < 0)?.[0] ?? auras[0][0];
}

/** Co zobaczysz po drodze, w kolejności, bez powtórzeń. */
export function highlights(route) {
  if (route.place) { const big = route.sights.map(q => [q.s, SIGHTS[q.type].name]); return [...route.marks.filter(q => !big.some(v => v[1].includes(q.name))).map(q => [q.s, q.name]), ...big].sort((a, b) => a[0] - b[0]).map(q => q[1]); }
  const list = [...route.scenes.filter(q => q.s0 < route.length - 150).map(q => [q.s0, SCENES[route.biome][q.id].name]), ...route.sights.map(q => [q.s, SIGHTS[q.type].name]), ...(RIVERS[route.biome] ? route.rivers.filter(q => !q.style).map(q => [q.s, `most nad ${RIVERS[route.biome]}`]) : [])].sort((a, b) => a[0] - b[0]);
  return [...new Set(list.map(q => q[1]))];
}
