// Ulice miast: rodzaje jezdni, skrzyżowania z bocznymi ulicami, zatoki parkingowe, szyldy i rzeczy na chodniku.
// To tylko wygląd. Plan ulic ma własne losowanie, więc trasy, rekordy i opór roweru zostają takie same.

import * as THREE from 'three';
import { clamp, hash, rng, smooth } from './util.js';
import { addModels, ball, box, cone, cyl, tube } from './props.js';
import { LINE, label } from './auta.js';
import './zabytki.js';
import './fasady.js';

export const EDGE = 3.8, BAY = 2.15, SLOT = 6; // krawężnik zwykle, o ile dalej jest przy zatoce, długość miejsca parkingowego

/**
 * Rodzaje ulic. road: [linia w osi: 1 przerywana, 2 podwójna żółta, 3 ciągła, 4 żółta; linie przy krawędzi; tory: 1 na środku, więcej niż 1 to odległość na lewo od osi; droga rowerowa: 1 czerwona, 2 zielona, 3 niebieskie strzałki],
 * look: [jasność asfaltu, płyty, miejsca parkingowe: 2 z liniami, 1 szeroka boczna ulica; przejście: 1 pasy, 2 nowojorska drabinka, 3 na ukos].
 * park: jaka część krawężnika to zatoki, cobble: kostka zamiast asfaltu (tylko boczne ulice).
 */
const TOWN = {
  wroclaw: {
    streets: {
      zwykla: { road: [1, 0, 0, 0], look: [1, 0, 2, 1], park: 0.8 }, tory: { road: [0, 0, 2.15, 0], look: [0.94, 0, 2, 1], park: 0.6 }, stara: { road: [0, 0, 0, 0], look: [1.32, 1, 0, 1], park: 0 },
      rowerowa: { road: [1, 0, 0, 1], look: [1.05, 0, 0, 1], park: 0 }, park: { road: [0, 1, 0, 0], look: [1.14, 0, 0, 1], park: 0 }, boczna: { road: [0, 0, 0, 0], look: [0.92, 0, 0, 1], cobble: true }, szyny: { road: [0, 0, 1, 0], look: [0.9, 0, 0, 1], tram: true },
    },
    main: 'zwykla', scenes: { rynek: 'tory', ostrow: 'stara', bulwar: 'rowerowa', szczytnicki: 'park' }, side: ['boczna', 'szyny', 'boczna'], every: [70, 125], half: 3,
    cars: { hatch: 5, kombi: 3.5, suv: 2, van: 1, skuter: 0.6, rowery: 1 }, bus: [0xf0b323], tram: [0x2a5fa8, 0xe9e4d6],
    paint: [0x2f6fc0, 0xc8372f, 0xeceeed, 0x3a3f46, 0x8f979e, 0x3f7f62, 0xd9ac45, 0x7b2d36, 0x20242a],
  },
  paryz: {
    streets: {
      zwykla: { road: [1, 0, 0, 2], look: [1, 0, 2, 1], park: 0.75 }, bulwar: { road: [3, 1, 0, 0], look: [0.9, 0, 2, 1], park: 0.7 }, stara: { road: [0, 0, 0, 0], look: [1.3, 1, 0, 1], park: 0.5 },
      nabrzeze: { road: [1, 0, 0, 2], look: [1.1, 0, 0, 1], park: 0 }, ogrod: { road: [0, 1, 0, 0], look: [1.28, 0, 0, 1], park: 0 }, boczna: { road: [0, 0, 0, 0], look: [0.95, 0, 1, 1], cobble: true }, uliczka: { road: [0, 0, 0, 2], look: [1, 0, 0, 1] },
    },
    main: 'zwykla', scenes: { bulwary: 'bulwar', montmartre: 'stara', nabrzeze: 'nabrzeze', ogrody: 'ogrod' }, side: ['boczna', 'boczna', 'uliczka'], every: [84, 150], half: 4.2,
    cars: { hatch: 4, maluch: 2.6, suv: 1.2, van: 1.2, skuter: 2.2, rowery: 1.4 }, bus: [0x3fa98a, 0xe8efe9],
    paint: [0xeceeed, 0x3a3f46, 0x9aa3aa, 0x3d6f9e, 0xb5382f, 0xd8c9a4, 0x7fa9a0, 0x22262c, 0xe3c25a],
  },
  nowyjork: {
    streets: {
      aleja: { road: [2, 0, 0, 0], look: [0.96, 0, 2, 2], park: 0.85 }, times: { road: [4, 1, 0, 0], look: [0.84, 0, 0, 2], park: 0.45 }, brooklyn: { road: [4, 0, 0, 2], look: [1.06, 0, 2, 2], park: 0.8 },
      park: { road: [0, 1, 0, 1], look: [0.92, 0, 0, 2], park: 0 }, przecznica: { road: [0, 0, 0, 0], look: [1.04, 0, 1, 2] }, zaulek: { road: [2, 0, 0, 0], look: [0.9, 1, 1, 2] },
    },
    main: 'aleja', scenes: { times: 'times', brooklyn: 'brooklyn', centralpark: 'park' }, side: ['przecznica', 'zaulek'], every: [90, 150], half: 5,
    cars: { taxi: 3.2, sedan: 3, suv: 2.6, pickup: 1.2, dostawczak: 0.9, rowery: 0.4 }, bus: [0x2c5aa0, 0xe8ecef],
    paint: [0x1f2328, 0xeceeed, 0x8f979e, 0x4b5560, 0x2b4a78, 0x8a2d2a, 0xb9b2a4, 0x37503f],
  },
  tokio: {
    left: true, streets: {
      zwykla: { road: [3, 1, 0, 0], look: [0.95, 0, 2, 1], park: 0.65 }, shibuya: { road: [4, 0, 0, 0], look: [0.88, 0, 0, 3], park: 0.4 }, uliczka: { road: [0, 1, 0, 3], look: [1.12, 0, 0, 1], park: 0 },
      sakury: { road: [1, 1, 0, 3], look: [1.06, 0, 0, 1], park: 0 }, boczna: { road: [0, 1, 0, 0], look: [1.08, 0, 0, 1] }, skos: { road: [0, 1, 0, 0], look: [0.88, 0, 0, 3] },
    },
    main: 'zwykla', scenes: { shibuya: 'shibuya', uliczki: 'uliczka', sakury: 'sakury' }, side: ['boczna'], every: [72, 120], half: 3.5,
    cars: { kei: 5, taksi: 1.8, hatch: 2, dostawczak: 0.7, skuter: 1.2, rowery: 1.6 }, bus: [0x6fb04a, 0xf0f1ec],
    paint: [0xf4f4f2, 0xe9ebec, 0x2d3138, 0x9fb4c6, 0xe6b8c4, 0xb8d0a8, 0xe9dcae, 0x86c2c0],
  },
  miasto: {
    streets: {
      zwykla: { road: [1, 0, 0, 3], look: [0.95, 0, 2, 1], park: 0.7 }, neonowa: { road: [4, 1, 0, 0], look: [0.84, 0, 0, 2], park: 0.45 }, alejka: { road: [0, 1, 0, 3], look: [1.12, 0, 0, 1], park: 0 },
      aleja: { road: [3, 1, 0, 0], look: [0.92, 0, 2, 1], park: 0.7 }, boczna: { road: [0, 0, 0, 0], look: [0.95, 0, 1, 1] }, pasaz: { road: [0, 1, 0, 0], look: [1.15, 1, 0, 1] },
    },
    main: 'zwykla', scenes: { neony: 'neonowa', park: 'alejka', aleja: 'aleja' }, side: ['boczna', 'pasaz', 'boczna'], every: [84, 140], half: 4,
    cars: { sedan: 3, suv: 2.2, hatch: 2, taksi: 1.6, van: 0.6, skuter: 1.6, rowery: 1.2 }, bus: [0x7a4dff, 0x19b8d8],
    paint: [0x2b2f4a, 0x8a3df0, 0x19b8d8, 0xff4f9a, 0xe9ecff, 0x3f56c8, 0xffb52e, 0x1c1f30],
  },
};
export const STOCK = Object.fromEntries(Object.entries(TOWN).map(([id, T]) => [id, { ...Object.fromEntries(Object.keys(T.cars).map(kind => [kind, kind === 'skuter' ? 34 : 24])), autobus: 3, ...(T.tram ? { tramwaj: 2 } : {}), sygnalizator: 8, znak: 8, przystanek: 3 }]));
export const isVehicle = new Set([...new Set(Object.values(TOWN).flatMap(T => Object.keys(T.cars))), 'autobus', 'tramwaj']);

/** Ustawia rodzaje ulic miasta w shaderze. */
export function paintStreets(biome, uniform) {
  const T = TOWN[biome]; if (!T) return;
  Object.values(T.streets).forEach(({ road, look }, i) => { uniform[i * 2].set(...road); uniform[i * 2 + 1].set(look[0] * (T.left ? -1 : 1), look[1], look[2], look[3]); });
}

/**
 * Plan ulic na całej trasie. probe(x, z, s) zwraca odległość od drogi i od rzeki, busy(s, pad, side) mówi, czy coś ważnego już tu stoi.
 * Skrzyżowanie: s, x, half (połowa jezdni), gap (przerwa między domami), reach[side] (jak daleko sięga boczna ulica, 0 gdy jej nie ma).
 */
export class Town {
  constructor(route, blocks, { probe, busy }) {
    const T = this.T = TOWN[route.biome], names = this.names = Object.keys(T.streets), r = rng(hash(`${route.seed}/ulice`)), p = {}; this.blocks = blocks; this.cross = []; this.bays = { 1: new Set(), [-1]: new Set() }; this.stops = new Map();
    for (const b of blocks) { b.street = T.scenes[b.id] ?? T.main; b.code = names.indexOf(b.street); }
    this.rails = []; for (const { street, s0, s1 } of blocks) if (T.streets[street].road[2]) { const q = this.rails.at(-1); if (q && s0 - q[1] < 1) q[1] = s1; else this.rails.push([s0, s1]); }
    let last = -1e9, turn = 0;
    for (const b of blocks) {
      const front = b.rows[0], n = front ? Math.floor((b.s1 - b.s0) / front.w) : 0; if (!front || front.at > 20 || n < 3) continue;
      const w = (b.s1 - b.s0) / n, back = b.rows[1]; let next = Math.max(last + r.range(...T.every), b.s0 + r.range(w, 60));
      for (let k = 1; k < n - 1; k++) {
        const s = b.s0 + (k + 0.5) * w; if (s < next || s < 90 || s > route.length - 130) continue;
        route.at(s, p); const { x, z, heading: h, grade } = p, mod = ((x % 96) + 96) % 96; if (mod < 15 || mod > 81 || Math.abs(grade) > 0.055 || busy(s, 17, 0)) continue;
        if (Math.abs(route.at(s + 14, p).heading - route.at(s - 14, p).heading) > 0.17) continue;
        const street = b.street === 'shibuya' ? 'skos' : T.side[turn % T.side.length], tram = Boolean(T.streets[street].tram), far = tram ? 64 : (back?.at ?? 60) - 0.6, reach = { 1: 0, [-1]: 0 };
        for (const side of [-1, 1]) for (let d = 16; ; d += 8) { const e = Math.min(d, far), ok = probe(x - Math.sin(h) * side * e, z + Math.cos(h) * side * e, s); if (!ok || ok.d < e * 0.86 || ok.river < 16 || busy(s, 17, side)) break; if (e >= far) { reach[side] = far; break; } }
        if (!reach[1] && !reach[-1]) continue;
        this.cross.push({ s, x, z, h, half: T.half, gap: w, reach, front, back: tram ? null : back ?? { ...front, at: 60 }, street, code: names.indexOf(street), tram, seed: hash(`${route.seed}/${Math.round(s)}/przecznica`) });
        last = s; turn++; next = s + r.range(...T.every);
      }
    }
    // Zatoki parkingowe między skrzyżowaniami, przedzielone poszerzonym chodnikiem. Przystanki są co najmniej 160 metrów od siebie.
    const seen = { 1: -99, [-1]: -99 };
    for (const b of blocks) {
      const { park = 0 } = T.streets[b.street]; if (!park || !b.rows[0] || b.rows[0].at > 20) continue;
      for (const side of [-1, 1]) {
        let run = 0, rest = r.int(0, 2), start = 0;
        const end = i => { if (run > 4 && r() < 0.6 && i - 2 > start && i - seen[side] > 160 / SLOT) { this.stops.set(side * (i - 1), side); seen[side] = i; } run = 0; };
        for (let i = Math.ceil((b.s0 + 2) / SLOT); (i + 1) * SLOT < b.s1 - 2; i++) {
          const s = (i + 0.5) * SLOT, free = !busy(s, 7, side) && !this.cross.some(o => Math.abs(o.s - s) < 16.5);
          if (!free || rest > 0) { if (run) end(i); if (free) rest--; else rest = 0; continue; }
          if (!run) { start = i; run = 0; } this.bays[side].add(i); run++;
          if (run > 3 && r() < 0.2 + (1 - park) * 0.5) { end(i + 1); rest = 1 + Math.floor((1 - park) * 8 * r()); }
        }
        if (run) end(Math.floor((b.s1 - 2) / SLOT));
      }
    }
  }
  block(s) { return this.blocks.find(o => s >= o.s0 && s < o.s1) ?? this.blocks.at(-1); }
  /** Ile metrów od osi naprawdę jedzie ktoś, kto trzyma się pasa w. Tam, gdzie po lewej biegną tory, wszyscy łagodnie zjeżdżają na asfalt po prawej. */
  ride(s, w) { let k = 0; for (const [a, b] of this.rails) k = Math.max(k, smooth(a - 45, a - 5, s) * (1 - smooth(b + 5, b + 45, s))); return w + k * (1.3 - 0.14 * w); }
  /** Odległość krawężnika od osi drogi. */
  kerb(s, side) {
    const B = this.bays[side < 0 ? -1 : 1], i = Math.floor(s / SLOT), u = s - i * SLOT; if (B.has(i)) return EDGE + BAY;
    return EDGE + BAY * Math.max(0, B.has(i - 1) ? 1 - u / 1.5 : 0, B.has(i + 1) ? 1 - (SLOT - u) / 1.5 : 0);
  }
  /** Najbliższe skrzyżowanie. */
  near(s) { let best = null, d = 1e9; for (const o of this.cross) { const e = Math.abs(o.s - s); if (e < d) { d = e; best = o; } else if (o.s > s) break; } return best; }
  /** Czy w tym miejscu jest wylot bocznej ulicy. */
  opening(s, side, pad = 0.6) { const o = this.near(s); return Boolean(o && o.reach[side < 0 ? -1 : 1] && Math.abs(o.s - s) < o.half + pad); }

  /** Pojazdy i znaki między s0 a s1: add(rodzaj, s, w, obrót względem jazdy, kolor, na chodniku). */
  furnish(seed, s0, s1, add) {
    const { T } = this, kinds = Object.entries(T.cars), total = kinds.reduce((sum, [, v]) => sum + v, 0), ahead = side => ((side > 0) !== Boolean(T.left) ? 0 : Math.PI);
    for (const side of [-1, 1]) for (let i = Math.floor(s0 / SLOT) - 1; i * SLOT < s1 + SLOT; i++) {
      if (!this.bays[side].has(i)) continue;
      const r = rng(hash(`${seed}/auta/${i}/${side}`)), s = (i + 0.5) * SLOT, w = side * (EDGE + BAY / 2 + 0.04);
      const stop = [0, 1, 2].find(k => this.stops.get(side * (i + k)) === side);
      if (stop !== undefined) { if (stop === 1) { add('przystanek', s, side * (EDGE + BAY + 1.75), side, 0xffffff, true); if (hash(`${seed}/bus/${i}`) % 3) add('autobus', s, side * (EDGE + BAY / 2 + 0.32), ahead(side), r.pick(T.bus)); } continue; }
      if (r() > 0.8) continue;
      let pick = r() * total, kind; for (const [id, v] of kinds) { kind = id; if ((pick -= v) < 0) break; }
      if (kind === 'skuter') { const n = r.int(2, 4); for (let k = 0; k < n; k++) add(kind, s - 2 + k * 1.15 + r() * 0.2, w, Math.PI / 2 * -side + 0.35 + r() * 0.12, r.pick(T.paint)); }
      else if (kind === 'rowery') for (const k of [-1.35, 1.35]) add(kind, s + k, w, side > 0 ? 0 : Math.PI, 0xffffff);
      else add(kind, s + (r() - 0.5) * 0.24, w + (r() - 0.5) * 0.14, ahead(side) + (r() - 0.5) * 0.03, r.pick(T.paint));
    }
  }
  /** To samo dla bocznej ulicy: add(rodzaj, metry wzdłuż głównej od środka skrzyżowania, w, obrót, kolor, na chodniku). */
  corner(o, add) {
    const { T } = this, r = rng(o.seed), hand = T.left ? -1 : 1, cars = Object.entries(T.cars).filter(([k]) => k !== 'skuter' && k !== 'rowery').flatMap(([k, v]) => Array(Math.ceil(v)).fill(k));
    for (const e of [-1, 1]) add('sygnalizator', 9.7 * e, -e * hand * (EDGE + 0.62), -e * hand, 0xffffff, true);
    for (const side of [-1, 1]) {
      if (!o.reach[side]) continue; const L = o.reach[side], lane = Math.min(1.9, o.half * 0.5);
      add('znak', -(o.half + 0.75), side * (EDGE + 1), side, 0xffffff, true);
      if (o.tram) { if (side === 1 || !o.reach[1]) add('tramwaj', 0, side * 24.6, side * Math.PI / 2, r.pick(T.tram)); continue; }
      // Auto czekające na światłach i kilka zaparkowanych dalej. Przodem do głównej ulicy stoi się po swojej prawej stronie, a w Tokio po lewej.
      if (r() < 0.65) add(r.pick(cars), side * hand * lane, side * (13.4 + r()), side * Math.PI / 2, r.pick(T.paint));
      for (let d = 19; d < L - 5; d += 6.2) if (r() < 0.6) add(r.pick(cars), -side * hand * (o.half - 1.02), side * d, -side * Math.PI / 2, r.pick(T.paint));
    }
  }
}

/** Boczna ulica jako siatka: jezdnia od końca do końca przez skrzyżowanie i chodniki z krawężnikiem po obu stronach. at(t) zwraca wysokość jezdni. */
export function crossRoad(o, { wide, height, cobble }) {
  const { half: H, reach } = o, sin = Math.sin(o.h), cos = Math.cos(o.h), stops = [1.9, EDGE, 5.5, 10.2, 11.2, 16, 22, 28, 34, 40, 46, 52, 58, 64], lane = side => (reach[side] ? [3.4, ...stops.filter(v => v > 3.4 && v < reach[side] - 1), reach[side]] : []);
  const W = [...lane(-1).reverse().map(v => -v), ...lane(1)], crown = w => { const a = Math.abs(w); return a < EDGE ? 0.032 - 0.08 * (a / EDGE) : a < 5.5 ? -0.048 + 0.04 * ((a - EDGE) / 1.7) : -0.008; };
  const sheet = (rows, cols, names, fill) => {
    const n = rows.length, m = cols, g = new THREE.BufferGeometry(), A = {}, index = []; for (const [name, size] of [['position', 3], ['normal', 3], ['uv', 2], ['pave', 1], ...names]) g.setAttribute(name, A[name] = new THREE.BufferAttribute(new Float32Array(n * m * size), size));
    rows.forEach((w, i) => { for (let j = 0; j < m; j++) { const k = i * m + j, { t, y, v = w } = fill(A, k, w, j); A.position.setXYZ(k, cos * t - sin * v, y, sin * t + cos * v); A.normal.setXYZ(k, 0, 1, 0); if (i && j && rows[i - 1] * rows[i] > 0) index.push(k - m - 1, k - 1, k - m, k - m, k - 1, k); } });
    g.setIndex(index); g.computeBoundingSphere(); return g;
  };
  const T = [-H, -H / 2, 0, H / 2, H], way = sheet(W, 5, [['street', 2], ['plan', 2]], (A, k, w, j) => { const t = T[j]; A.uv.setXY(k, (t + 4) / 8, w / 12); A.pave.setX(k, cobble && Math.abs(w) > 10.5 ? 1 : 0); A.street.setXY(k, t, w); A.plan.setXY(k, 0, o.code); return { t, y: height(t) + crown(w) }; });
  const walks = []; for (const side of [-1, 1]) if (reach[side]) for (const e of [-1, 1]) {
    const rows = [EDGE + 0.02, wide - 0.02, wide, ...stops.filter(v => v > wide + 2 && v < reach[side] - 1), reach[side]].map(v => v * side), flip = side * e < 0;
    walks.push(sheet(rows, 3, [], (A, k, w, q) => { const j = flip ? 2 - q : q, narrow = Math.abs(w) < wide - 0.01, t = e * (j < 2 ? H + j * 0.02 : narrow ? H + 0.32 : o.gap / 2 + 0.3), up = j ? 0.09 + (narrow ? 0.006 : 0) : -0.12; A.uv.setXY(k, (Math.abs(t) - H) / 8, w / 12); return { t, y: height(t) + up }; }));
  }
  // Cztery chodniki w jednej siatce, żeby karta graficzna rysowała je jednym poleceniem
  const walk = new THREE.BufferGeometry(); if (walks.length) { const index = []; let from = 0; for (const g of walks) { for (const i of g.index.array) index.push(i + from); from += g.attributes.position.count; } for (const name of ['position', 'normal', 'uv', 'pave']) { const all = walks.flatMap(g => [...g.attributes[name].array]); walk.setAttribute(name, new THREE.Float32BufferAttribute(all, walks[0].attributes[name].itemSize)); } walk.setIndex(index); walk.computeBoundingSphere(); }
  return { way, walk };
}

// ---------- rzeczy na chodniku ----------
const PI = Math.PI, plane = (w, h) => new THREE.PlaneGeometry(w, h), IRON = 0x2a3134;
const FULL = [0, 0, 1, 1];
addModels({
  /** Światła: zielone dla głównej ulicy (wzdłuż X), czerwone dla bocznej. */
  sygnalizator(b) {
    const head = (y, z) => {
      b.add(box(0.26, 0.86, 0.3), 0x1b1f22, { at: [0, y, z] });
      for (const s of [-1, 1]) [[0.26, 0x3a1412, 0], [0, 0x3a2c10, 0], [-0.26, 0x2fe07a, 1]].forEach(([dy, c, glow]) => b.add(new THREE.CircleGeometry(0.095, 10), c, { at: [s * 0.135, y + dy, z], rot: [0, (s * PI) / 2, 0], glow }).add(box(0.12, 0.02, 0.2), 0x1b1f22, { at: [s * 0.18, y + dy + 0.1, z] }));
      for (const s of [-1, 1]) [[0.26, 0xff3b2c, 1], [-0.26, 0x123a22, 0]].forEach(([dy, c, glow]) => b.add(new THREE.CircleGeometry(0.095, 10), c, { at: [0, y + dy, z + s * 0.155], rot: [0, s > 0 ? 0 : PI, 0], glow }));
    };
    b.add(cyl(0.07, 0.1, 5.7, 8), IRON, { at: [0, 2.85, 0], soft: 'gladko', gloss: 0.3 }).add(cyl(0.17, 0.2, 0.3, 8), IRON, { at: [0, 0.15, 0] }); tube(b, [0, 5.45, 0], [0, 5.75, -3.4], 0.05, 0.04, IRON, { sides: 6 });
    head(3, -0.02); head(5.35, -3.2); b.add(box(0.12, 0.2, 0.14), 0xe8b52a, { at: [0, 1.15, -0.12] });
  },
  /** Znak przejścia dla pieszych i tabliczka z nazwą ulicy. */
  znak(b) {
    b.add(cyl(0.035, 0.035, 3.2, 6), 0x8d959b, { at: [0, 1.6, 0], soft: 'gladko', gloss: 0.4 });
    for (const s of [-1, 1]) {
      const rot = [0, (s * PI) / 2, 0]; b.add(plane(0.62, 0.62), 0x1f62b8, { at: [s * 0.045, 2.35, 0], rot }).add(new THREE.CircleGeometry(0.24, 3, PI / 2), 0xffffff, { at: [s * 0.05, 2.32, 0], rot }).add(box(0.012, 0.2, 0.06), 0x14181b, { at: [s * 0.05, 2.3, 0] }).add(new THREE.CircleGeometry(0.035, 6), 0x14181b, { at: [s * 0.057, 2.43, 0], rot });
      label(b, FULL, 1.1, 0.27, { at: [s * 0.045, 2.92, 0], ry: rot[1], grain: 'nazwa' });
    }
    b.add(box(0.05, 0.31, 1.16), 0xdfe3e5, { at: [0, 2.92, 0] });
  },
  /** Wiata przystanku z plakatem. */
  przystanek(b) {
    for (const x of [-1.9, 1.9]) for (const z of [-0.5, 0.6]) b.add(box(0.07, 2.4, 0.07), IRON, { at: [x, 1.2, z] });
    b.add(box(4.2, 0.1, 1.6), 0x39454a, { at: [0, 2.45, 0], gloss: 0.3 }).add(box(4.24, 0.16, 0.05), 0xe8b52a, { at: [0, 2.44, -0.82] }); b.add(plane(3.7, 1.8), 0x8fb0bd, { at: [0, 1.4, 0.58], rot: [0, PI, 0], gloss: 0.9, shade: [0.75, 1.1] }).add(plane(3.7, 1.8), 0x8fb0bd, { at: [0, 1.4, 0.62], gloss: 0.9 });
    b.add(box(2.2, 0.06, 0.36), 0x8a5d3a, { at: [-0.5, 0.5, 0.32] }); for (const x of [-1.4, 0.4]) b.add(box(0.06, 0.5, 0.3), IRON, { at: [x, 0.25, 0.32] });
    b.add(box(0.12, 2, 1.1), 0x20272b, { at: [1.92, 1.25, 0.05] }); for (const s of [-1, 1]) label(b, FULL, 0.94, 1.8, { at: [1.92 + s * 0.068, 1.27, 0.05], ry: (s * PI) / 2, grain: 'plakat' });
    b.add(cyl(0.04, 0.04, 3.1, 6), 0x8d959b, { at: [-2.5, 1.55, -0.5] }).add(box(0.07, 0.3, 1.04), 0x20272b, { at: [-2.5, 2.95, -0.5] }); for (const s of [-1, 1]) label(b, LINE, 1, 0.26, { at: [-2.5 + s * 0.04, 2.95, -0.5], ry: (s * PI) / 2, glow: -0.5 });
  },
  /** Kiosk z gazetami. */
  kiosk(b) {
    b.add(box(2.7, 2.35, 1.9), 0x2f5f4c, { at: [0, 1.2, 0.2], shade: [0.8, 1.05], grain: 'pion' }).add(box(3.1, 0.14, 2.4), 0x24463a, { at: [0, 2.45, 0.1] }).add(cone(1.75, 0.6, 4), 0x2f6a54, { at: [0, 2.82, 0.15], rot: [0, PI / 4, 0], scale: [1.1, 1, 0.8] }).add(plane(1.9, 1.05), 0xffffff, { at: [0, 1.5, -0.77], rot: [0, PI, 0], grain: 'witryna', cells: [1, 1] });
    b.add(box(2.1, 0.06, 0.5), 0xb9a98c, { at: [0, 0.92, -0.95] }); for (let i = 0; i < 7; i++) b.add(box(0.24, 0.02, 0.34), [0xd8463a, 0xf2efe6, 0x3b78b8, 0xe8b52a, 0x5a9a58, 0xf2efe6, 0x8a4a86][i], { at: [-0.87 + i * 0.29, 0.965, -0.95], rot: [0.2, 0, 0] });
    label(b, FULL, 2.6, 0.34, { at: [0, 2.24, -0.79], ry: PI, grain: 'szyld' }); for (const s of [-1, 1]) label(b, FULL, 0.85, 1.6, { at: [s * 1.36, 1.35, 0.2], ry: (s * PI) / 2, grain: 'plakat', slot: s > 0 ? 1 : 0 });
  },
  kosz(b) { b.add(cyl(0.26, 0.22, 0.8, 10), 0x35534a, { at: [0, 0.45, 0], soft: 'gladko', shade: [0.75, 1.05] }).add(cyl(0.28, 0.28, 0.06, 10), 0x24312e, { at: [0, 0.88, 0] }).add(cyl(0.17, 0.17, 0.03, 8), 0x0d1112, { at: [0, 0.915, 0] }).add(cyl(0.045, 0.045, 0.1, 5), 0x24312e, { at: [0, 0.05, 0] }); },
  donica(b) { b.add(box(1.5, 0.52, 0.6), 0x9b9184, { at: [0, 0.28, 0], shade: [0.75, 1.05], grain: 'tynk' }).add(box(1.36, 0.04, 0.46), 0x4a3524, { at: [0, 0.54, 0] }); for (let i = 0; i < 9; i++) b.add(ball(0.16 + b.r() * 0.07, 1), [0x4f8f3a, 0x5fa044, 0xd8463a, 0xf0b93a, 0xe67fa8][i % 5], { at: [-0.58 + (i % 5) * 0.29, 0.62 + b.r() * 0.12, i < 5 ? -0.1 : 0.12], jitter: 0.03, soft: true, shade: [0.6, 1.1] }); },
  slupki(b) { for (const x of [-1.6, 0, 1.6]) b.add(cyl(0.06, 0.08, 0.86, 8), 0x2a3134, { at: [x, 0.43, 0], soft: 'gladko', gloss: 0.3 }).add(ball(0.085, 1), 0x2a3134, { at: [x, 0.9, 0], soft: 'gladko', gloss: 0.4 }).add(cyl(0.082, 0.082, 0.07, 8), 0xe9ecec, { at: [x, 0.7, 0] }); },
  parkometr(b) { b.add(box(0.34, 1.45, 0.3), 0x2f4a66, { at: [0, 0.78, 0], shade: [0.85, 1.05], gloss: 0.3 }).add(box(0.24, 0.2, 0.02), 0xbfe0ea, { at: [0, 1.28, -0.16], glow: -0.6 }).add(box(0.36, 0.06, 0.34), 0x9fc3d0, { at: [0, 1.53, 0], rot: [0.12, 0, 0] }).add(plane(0.3, 0.3), 0x1f62b8, { at: [0, 0.8, -0.156], rot: [0, PI, 0] }).add(box(0.04, 0.2, 0.01), 0xffffff, { at: [0.05, 0.8, -0.16] }).add(cyl(0.055, 0.055, 0.012, 8), 0xffffff, { at: [0.01, 0.85, -0.16], rot: [PI / 2, 0, 0] }); },
});

// ---------- szyldy ----------
const WORDS = {
  wroclaw: { font: 'Georgia, serif', signs: ['PIEKARNIA', 'KWIATY', 'KSIĘGARNIA', 'KAWIARNIA', 'APTEKA', 'ROWERY', 'LODY', 'PIEROGARNIA', 'ANTYKWARIAT', 'FRYZJER', 'SZEWC', 'GALERIA', 'HERBACIARNIA', 'ZEGARMISTRZ', 'NALEŚNIKI', 'WINIARNIA', 'ZABAWKI', 'OPTYK', 'WARZYWA', 'BAR MLECZNY'], street: ['ul. Rowerowa', 'ul. Krasnali', 'ul. Kolorowa', 'ul. Mostowa'], line: '10  RYNEK', plate: 'DW 7K15', name: ['#1f4f8f', '#ffffff'], posters: ['KONCERT', 'WYŚCIG', 'KINO', 'LATO', 'TEATR', 'JAZZ', 'ZOO', 'TARGI'] },
  paryz: { font: 'Georgia, serif', signs: ['BOULANGERIE', 'CAFÉ', 'FROMAGERIE', 'LIBRAIRIE', 'FLEURS', 'BISTROT', 'PÂTISSERIE', 'PHARMACIE', 'CHOCOLATIER', 'VÉLOS', 'BRASSERIE', 'TABAC', 'ÉPICERIE', 'COIFFEUR', 'CRÊPERIE', 'ANTIQUITÉS', 'GLACIER', 'PARFUMERIE', 'CAVE À VINS', 'OPTICIEN'], street: ['RUE DU VÉLO', 'RUE DES LILAS', 'RUE DU SOLEIL', 'RUE DE LA ROUE'], line: '24  OPÉRA', plate: 'AV-215-VL', name: ['#14407c', '#ffffff'], posters: ['CONCERT', 'LE TOUR', 'CINÉMA', 'ÉTÉ', 'THÉÂTRE', 'JAZZ', 'CIRQUE', 'EXPO'] },
  nowyjork: { font: 'Arial, sans-serif', signs: ['DELI', 'PIZZA', 'BAGELS', 'BOOKS', 'DINER', 'COFFEE', 'LAUNDROMAT', 'FLOWERS', 'BARBER SHOP', 'BIKE SHOP', 'HOT DOGS', 'DONUTS', 'RECORDS', 'HARDWARE', 'GROCERY', 'PHARMACY', 'JAZZ CLUB', 'TAILOR', 'SNEAKERS', 'ICE CREAM'], street: ['W 42 ST', 'PEDAL ST', 'E 9 ST', 'MAPLE ST'], line: 'M15  CROSSTOWN', plate: 'RDE 2026', name: ['#0f6b45', '#ffffff'], posters: ['LIVE', 'RACE DAY', 'MOVIE', 'SUMMER', 'MUSICAL', 'JAZZ', 'COMEDY', 'EXPO'] },
  tokio: { font: '"Noto Sans JP", "Noto Sans CJK JP", "Yu Gothic", Meiryo, sans-serif', signs: ['ラーメン', '居酒屋', 'カフェ', 'ホテル', '寿司', '歯科', '本屋', '書店', '薬局', '喫茶店', '花屋', '天ぷら', '自転車', '銭湯', 'カラオケ', 'ゲーム', 'パン屋', '焼き鳥', 'うどん', '抹茶'], street: ['桜通り', '自転車通り', '駅前通り', '寺町通り'], line: '01  駅前', plate: 'さ 12-34', name: ['#1c4fa0', '#ffffff'], posters: ['祭', '花火', '映画', '夏', '相撲', '音楽', '抹茶', '猫'] },
  miasto: { font: 'Arial, sans-serif', signs: ['NEON', 'KOSMOS', 'ARKADA', 'LASER', 'ROWERY', 'HOLOBAR', 'KINO NOCNE', 'ORBITA', 'PIEROGI', 'KAWA 24H', 'ROBOTY', 'NOCNY BAR', 'SATURN', 'TRANZYT', 'FALA', 'GALAKTYKA', 'SYNTEZATORY', 'KOMETA', 'SOKI', 'ATOM'], street: ['ul. Neonowa', 'ul. Księżycowa', 'al. Gwiezdna', 'ul. Satelitów'], line: 'N7  CENTRUM', plate: 'NE 0N25', name: ['#3a1f7a', '#9af6ff'], posters: ['KONCERT', 'WYŚCIG', 'KINO', 'LASERY', 'ROBOTY', 'JAZZ', 'KOSMOS', 'NOC'] },
};
const BOARDS = { wroclaw: [['#2f4a3d', '#f3e3b8'], ['#6b2a2c', '#f7ecd4'], ['#20344f', '#f1e2b4'], ['#efe6d0', '#3a2a20'], ['#7a5a24', '#fff6de']], paryz: [['#6e2430', '#f4e2b0'], ['#1f4438', '#f4e2b0'], ['#1d2f4c', '#f7efdc'], ['#26221f', '#e9c877'], ['#efe6d2', '#5a2028']], nowyjork: [['#c8322a', '#ffffff'], ['#f2c12e', '#1c1c1c'], ['#1c5fa8', '#ffffff'], ['#1f1f22', '#ffcf3a'], ['#1f7a4c', '#ffffff']], tokio: [['#d5202c', '#ffffff'], ['#ffffff', '#c4161f'], ['#1a4fb0', '#ffffff'], ['#ffd21f', '#1c1c1c'], ['#17181c', '#ff9ad0'], ['#0f8a58', '#ffffff']], miasto: [['#1a1238', '#ff7cc4'], ['#0c1c38', '#6ff0ff'], ['#2a1030', '#ffd84a'], ['#0e2a2c', '#9dffb8'], ['#ff2f8e', '#ffffff'], ['#3a1a80', '#e0c8ff'], ['#0fb6d6', '#0c1430']] };

/** Wszystkie napisy miasta na jednym obrazku: 20 szyldów, tabliczki, nazwy ulic i 8 plakatów. */
export function signsTexture(city) {
  const W = WORDS[city] ?? WORDS.wroclaw, ink = BOARDS[city] ?? BOARDS.wroclaw, N = 1024, c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d'), r = rng(hash(`${city}/szyldy`)); g.textAlign = 'center'; g.textBaseline = 'middle';
  const text = (s, x, y, max, size, font = W.font, weight = 'bold') => { g.font = `${weight} ${size}px ${font}`; const w = g.measureText(s).width; if (w > max) g.font = `${weight} ${Math.floor(size * max / w)}px ${font}`; g.fillText(s, x, y); };
  W.signs.forEach((s, i) => {
    const x = (i % 2) * 512, y = Math.floor(i / 2) * 64, [back, front] = ink[(i * 3 + Math.floor(i / 5)) % ink.length]; g.fillStyle = back; g.fillRect(x, y, 512, 64); g.fillStyle = 'rgba(255,255,255,0.08)'; g.fillRect(x, y, 512, 22); g.strokeStyle = front; g.globalAlpha = 0.75; g.lineWidth = 2.5; g.strokeRect(x + 7, y + 7, 498, 50); g.globalAlpha = 1; g.fillStyle = front;
    if (city === 'tokio' && i % 2) [...s].forEach((q, k, all) => { g.save(); g.translate(x + 256 + (k - (all.length - 1) / 2) * Math.min(112, 440 / all.length), y + 33); g.rotate(-Math.PI / 2); g.font = `bold 52px ${W.font}`; g.fillText(q === 'ー' ? '｜' : q, 0, 0); g.restore(); });
    else { text(city === 'tokio' ? s : [...s].join('\u200a'), x + 256, y + 34, 350, 44); g.beginPath(); for (const e of [-1, 1]) { g.moveTo(x + 256 + e * 236, y + 32); g.arc(x + 256 + e * 226, y + 32, 7, 0, 7); } g.fill(); }
  });
  const cell = (i, back, front, s, size, font) => { g.fillStyle = back; g.fillRect(i * 256, 640, 256, 64); g.fillStyle = front; text(s, i * 256 + 128, 673, 232, size, font); };
  cell(0, '#fff3c4', '#1a1a1a', 'TAXI', 48, 'Arial, sans-serif'); cell(1, '#14171a', '#ffb52e', W.line, 40, city === 'tokio' ? W.font : 'Arial, sans-serif'); cell(2, '#f4f5f2', '#15181c', W.plate, 46, city === 'tokio' ? W.font : 'Arial, sans-serif'); cell(3, '#e9ecec', '#1c1c1c', '', 40); g.strokeStyle = '#30363a'; g.lineWidth = 4; g.strokeRect(515, 643, 250, 58);
  W.street.forEach((s, i) => { const x = i * 256; g.fillStyle = W.name[0]; g.fillRect(x, 704, 256, 64); g.strokeStyle = W.name[1]; g.lineWidth = 3; g.strokeRect(x + 5, 709, 246, 54); g.fillStyle = W.name[1]; text(s, x + 128, 738, 222, 36, city === 'tokio' ? W.font : 'Arial, sans-serif'); });
  // Plakaty: proste kompozycje z kół, pasów i rowerów
  const TONES = [['#f2b33d', '#c8362c', '#fff4dc'], ['#1f5c8c', '#f6d24a', '#ffffff'], ['#e9e1cf', '#1f1f24', '#c8362c'], ['#3aa39a', '#ffe3a0', '#17343a'], ['#7a2f56', '#f5a6b8', '#fff0e0'], ['#22242c', '#f0862e', '#f8ead0'], ['#5f9a48', '#f7e08a', '#1f3a22'], ['#d9532c', '#fbe6c8', '#2a2030']];
  TONES.forEach(([a, b, d], i) => {
    const x = i * 128, y = 768, cx = x + 64; g.save(); g.beginPath(); g.rect(x, y, 128, 256); g.clip(); g.fillStyle = a; g.fillRect(x, y, 128, 256); g.fillStyle = b; g.strokeStyle = d;
    if (i % 4 === 0) { g.beginPath(); g.arc(cx, y + 96, 46, 0, 7); g.fill(); g.fillStyle = d; for (let k = 0; k < 5; k++) g.fillRect(x + 22 + k * 18, y + 70 + (k % 2) * 14, 9, 62); }
    else if (i % 4 === 1) { g.lineWidth = 6; for (const e of [-1, 1]) { g.beginPath(); g.arc(cx + e * 28, y + 122, 22, 0, 7); g.stroke(); } g.strokeStyle = b; g.beginPath(); g.moveTo(cx - 28, y + 122); g.lineTo(cx - 8, y + 88); g.lineTo(cx + 20, y + 88); g.lineTo(cx, y + 122); g.closePath(); g.moveTo(cx + 28, y + 122); g.lineTo(cx + 17, y + 76); g.lineTo(cx + 30, y + 72); g.stroke(); g.beginPath(); g.arc(cx + 6, y + 48, 15, 0, 7); g.fill(); }
    else if (i % 4 === 2) { for (let k = 0; k < 6; k++) { g.globalAlpha = 0.35 + k * 0.12; g.fillRect(x, y + 30 + k * 22, 128, 12); } g.globalAlpha = 1; g.fillStyle = d; g.beginPath(); g.moveTo(x + 24, y + 150); g.lineTo(cx, y + 44); g.lineTo(x + 104, y + 150); g.fill(); }
    else { g.beginPath(); g.arc(cx, y + 88, 34, 0, 7); g.fill(); g.lineWidth = 5; g.strokeStyle = b; for (let k = 0; k < 12; k++) { const q = (k / 12) * 6.283; g.beginPath(); g.moveTo(cx + Math.cos(q) * 42, y + 88 + Math.sin(q) * 42); g.lineTo(cx + Math.cos(q) * 56, y + 88 + Math.sin(q) * 56); g.stroke(); } g.fillStyle = d; for (let k = 0; k < 4; k++) g.fillRect(x, y + 142 + k * 9, 128, 4); }
    g.fillStyle = d; text(W.posters[i], cx, y + 194, 108, 32); g.globalAlpha = 0.85; for (let k = 0; k < 3; k++) g.fillRect(x + 24 + k * 6, y + 218 + k * 10, 80 - k * 12, 4); g.globalAlpha = 1; g.lineWidth = 3; g.strokeStyle = 'rgba(0,0,0,0.35)'; g.strokeRect(x + 1.5, y + 1.5, 125, 253); g.restore();
  });
  // Lekkie zabrudzenie, żeby napisy nie wyglądały jak z drukarki
  for (let i = 0; i < 260; i++) { g.fillStyle = `rgba(30,24,18,${0.02 + r() * 0.05})`; g.fillRect(r() * N, r() * 640, 10 + r() * 90, 1 + r() * 3); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
