// Prawdziwe osiedle w 3D: teren, ulice, domy, drzewa i auta zbudowane z danych mapy (miejsca.js).
// Gdy trasa biegnie po prawdziwych ulicach, ten plik zastępuje kawałki świata z world.js. Teren i domy powstają w kaflach po 200 m, po trochu w każdej klatce.

import * as THREE from 'three';
import { clamp, hash, lerp, noise2, rng, smooth } from './util.js';
import { BANK, Ink } from './miejsca.js';
import { roof } from './dachy.js';
import { Herd, Sheet, solid } from './okolica-rzeczy.js';
import { Colliders } from './kolizje.js';
import { GRAIN, plotMaterial, plotTexture, shared } from './materials.js';
import { Builder, ball, box, cone, cyl, modelFor } from './props.js';
import { MAST, plateCell, platesTexture } from './okolica-modele.js';
import { landmarks } from './wyspa.js';

const TILE = 200, G = 25, N = TILE / G, VIEW = 700, PI = Math.PI;
const tint = new THREE.Color(), rgb = (hex, k = 1) => { tint.set(hex); return [tint.r * k, tint.g * k, tint.b * k]; };
const GRASS = [0x7fa254, 0x76994c, 0x8caa60].map(c => rgb(c));
/** Pola z mapy: kolor, warstwa faktury i kolejność malowania. */
const FIELD = { 1: [0x86ab58, 0, 1], 2: [0x6a8545, 0, 2], 11: [0x87a04e, 0, 1], 3: [0x74aa48, 0, 3], 4: [0xb4603f, 4, 3], 5: [0x5f8a72, 1, 3], 9: [0xdcc897, 4, 3], 10: [0x8a6d48, 4, 3], 8: [0x47767f, 5, 4], 6: [0x7d7f83, 1, 5], 7: [0xbfb6a6, 2, 5] };
/** Nawierzchnie dróg: asfalt, beton, płyty, kostka, żwir, ziemia. */
const SURF = [[0x77797d, 1], [0xaaa69c, 1], [0xc2baac, 2], [0x908c84, 3], [0xb9a888, 4], [0x9a8662, 4]];
/** Dachówka czerwona, ciemna i brązowa, dalej blacha, papa, jasna papa i miedź. */
const ROOF = [0xb85a3a, 0x914634, 0x74503d, 0x54575d, 0x85868a, 0xb9b7b0, 0x6fa892];
/** Tynki ze zdjęć osiedla: beże, szarości i przygaszona zieleń. Mapa ma jeden kolor dla całych szeregów (OCHRE), więc odcienie sąsiednich domów są dobrane dla urozmaicenia. */
const PLASTER = [0xd8cdb2, 0xcfc7b4, 0xc2bda9, 0xbfc2aa, 0xdcc595, 0xd9c9a8, 0xcdb9a0, 0xc9c6bd], OCHRE = 0xccb46e;
const isBrick = c => (c >> 16) > 1.45 * ((c >> 8) & 255);
/** Krzewy w ogródkach: liście i te, które akurat kwitną. */
const SHRUB = [0x5a8a3a, 0x6f9c45, 0x4c7a3a, 0x7fa650, 0x5f8f4a, 0xc9718f, 0xe6e2cf, 0xd9b83f], BINS = [0x2f6a42, 0x33383a, 0xc99a22, 0x2c5b94];
/** Jak gęsto stoją auta przy krawężniku: [po prawej, po lewej]. */
const PARKED = { Olszewskiego: [0.3, 0.12], Wróblewskiego: [0.1, 0], Wystawowa: [0.3, 0.3], Mickiewicza: [0.12, 0.06], '8 Maja': [0.7, 0.6], Dembowskiego: [0.55, 0.45], Partyzantów: [0.72, 0.62], Cassino: [0.6, 0.55], Bacciarellego: [0.62, 0.5], Wajdy: [0, 0], Gierymskich: [0, 0], Dąbska: [0, 0], Kopernika: [0.4, 0.3] };
/** Alejki, przy których stoją latarnie. Na wałach i w głębi parku ich nie ma. */
const LIT = new Set(['Pergola', 'Ogród Japoński', 'Hala Stulecia']);
const CARS = [['hatch', 5, 2], ['kombi', 3.5, 2.3], ['sedan', 2, 2.35], ['suv', 2.4, 2.3], ['van', 0.7, 2.7]], PAINT = [0x2f6fc0, 0xc8372f, 0xeceeed, 0xe6e8e8, 0x3a3f46, 0x20242a, 0x8f979e, 0xa9afb4, 0x3f7f62, 0xd9ac45, 0x7b2d36];
const BAY = 2.15; // szerokość zatoki postojowej
const CROWD = { meta: [-60, 14, 2.6], start: [-6, 40, 3.2], premia: [-40, 8, 3.4], sprint: [-10, 14, 4], koniec: [-26, 8, 4] };

/** Miasto na horyzoncie leży tam, gdzie naprawdę: katedra na zachodzie, a Sky Tower na południowym zachodzie. */
export const placeLook = (look, P) => ({ ...look, ...(P.skyline ? { line: { ...look.line, icons: P.skyline } } : {}), fog: [130, 900] });

/** Przycina wypukły wielokąt [x, z, x, z…] do półpłaszczyzny a·x + b·z <= c. */
function cut(p, a, b, c) {
  const out = [], n = p.length; let x0 = p[n - 2], z0 = p[n - 1], d0 = a * x0 + b * z0 - c;
  for (let i = 0; i < n; i += 2) {
    const x = p[i], z = p[i + 1], d = a * x + b * z - c;
    if ((d < 0) !== (d0 < 0) && Math.abs(d - d0) > 1e-9) { const t = d0 / (d0 - d); out.push(x0 + (x - x0) * t, z0 + (z - z0) * t); }
    if (d <= 0) out.push(x, z);
    x0 = x; z0 = z; d0 = d;
  }
  return out;
}
const flatArea = p => { let s = 0; for (let i = 0, n = p.length; i < n; i += 2) { const j = (i + 2) % n; s += p[i] * p[j + 1] - p[j] * p[i + 1]; } return s; };
/** Dzieli dowolny obrys na trójkąty. */
const pieces = (line, holes = []) => { const V = q => q.map(([x, z]) => new THREE.Vector2(x, z)), a = V(line), h = holes.map(V), all = [a, ...h].flat(); return THREE.ShapeUtils.triangulateShape(a, h).map(t => t.flatMap(i => [all[i].x, all[i].y])); };

/** Duży trawnik albo las: które kratki terenu przykrywa w całości. Tam wystarczy kopia siatki terenu zamiast setek skrawków. */
class Field {
  constructor(line, g) {
    this.e = line.map(([x, z], i) => { const [a, b] = line[(i + 1) % line.length]; return [x - g.x, z - g.z, a - g.x, b - g.z]; }).filter(([a, b, c, d]) => a !== c || b !== d); this.parts = new Map();
    const X = this.e.map(e => e[0]), Z = this.e.map(e => e[1]), low = a => Math.floor(a.reduce((p, q) => Math.min(p, q), Infinity) / G), top = a => Math.floor(a.reduce((p, q) => Math.max(p, q), -Infinity) / G);
    this.i = low(X); this.j = low(Z); this.w = top(X) - this.i + 1; this.h = top(Z) - this.j + 1; this.box = [g.x + this.i * G, g.x + (this.i + this.w) * G, g.z + this.j * G, g.z + (this.j + this.h) * G]; this.full = this.#fill(this.e, G, this.i, this.j, this.w, this.h);
  }
  whole(i, j) { i -= this.i; j -= this.j; return i >= 0 && j >= 0 && i < this.w && j < this.h && this.full[j * this.w + i] === 1; }
  /** To samo dla pól 5 m w jednej kratce. */
  part(i, j) { const k = j * 4096 + i; let m = this.parts.get(k); if (!m) { const a = j * G - 0.1, b = a + G + 0.2; this.parts.set(k, m = this.#fill(this.e.filter(e => Math.min(e[1], e[3]) < b && Math.max(e[1], e[3]) > a), G / 5, i * 5, j * 5, 5, 5)); } return m; }
  #fill(edges, size, i0, j0, w, h) {
    const m = new Uint8Array(w * h);
    for (const [x0, z0, x1, z1] of edges) { // kratki, przez które biegnie brzeg
      const a = Math.min(z0, z1), b = Math.max(z0, z1), at = z => (b - a < 1e-6 ? null : x0 + ((x1 - x0) * (z - z0)) / (z1 - z0));
      for (let j = Math.max(0, Math.floor((a - 0.01) / size) - j0); j <= Math.min(h - 1, Math.floor((b + 0.01) / size) - j0); j++) { const p = at(clamp((j + j0) * size - 0.01, a, b)) ?? x0, q = at(clamp((j + j0 + 1) * size + 0.01, a, b)) ?? x1; for (let i = Math.max(0, Math.floor((Math.min(p, q) - 0.01) / size) - i0); i <= Math.min(w - 1, Math.floor((Math.max(p, q) + 0.01) / size) - i0); i++) m[j * w + i] = 2; }
    }
    for (let j = 0; j < h; j++) { const z = (j + j0 + 0.5) * size, xs = []; for (const [x0, z0, x1, z1] of edges) if (z0 > z !== z1 > z) xs.push(x0 + ((x1 - x0) * (z - z0)) / (z1 - z0)); xs.sort((a, b) => a - b); for (let i = 0, k = 0; i < w; i++) { const x = (i + i0 + 0.5) * size; while (k < xs.length && xs[k] < x) k++; m[j * w + i] = !m[j * w + i] && k % 2 ? 1 : 0; } }
    return m;
  }
}

export class Place {
  constructor(world) {
    this.world = world; this.group = new THREE.Group(); this.group.visible = false; world.scene.add(this.group);
    shared.uPlot.value ??= plotTexture();
    this.landMat = plotMaterial(); this.paintMat = plotMaterial({ polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4, depthWrite: false });
    this.wave = null;
    this.markMat = plotMaterial({ polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -12, depthWrite: false });
    const base = new THREE.Mesh(new THREE.PlaneGeometry(4200, 4200).rotateX(-PI / 2), new THREE.MeshLambertMaterial({ color: 0x7f9f58 })); base.renderOrder = -8; base.frustumCulled = false; this.base = base; this.group.add(base);
  }

  // ---------- otwieranie ----------
  /** marks: bramy i kamienie z kilometrami, gotowe do postawienia. */
  open(route, marks) {
    if (this.P !== route.place) { this.#clear(); this.P = route.place; this.#read(); }
    this.route = route; this.group.visible = true; this.signs?.removeFromParent(); this.signs = new THREE.Group(); this.group.add(this.signs);
    for (const m of marks) {
      if (m.kind === 'km') { const w = this.P.half(m.s) + 0.75, p = this.foot(m.s, w, {}); m.body.position.set(p.x, p.y + 0.42, p.z); }
      this.signs.add(m.body);
    }
    const U = shared.uStreet.value; U[0].set(0, 0, 0, 0); U[1].set(1, 0, 0, 0); U[2].set(1, 0, 0, 0); U[3].set(1, 0, 0, 0); U[4].set(1, 1, 0, 0); U[5].set(1, 0, 0, 0); // 0 bez linii, 1 linia przerywana, 2 także przy krawędziach
    shared.uSigns.value = this.plates; this.#people(marks); this.trams ??= this.#rolling(); this.last = null; this.queue = []; this.now = null; this.at = null;
  }
  /** next: miejsce, do którego jedziemy dalej. Gdy inne, siatki znikają z pamięci karty. */
  close(next) { this.group.visible = false; this.signs?.removeFromParent(); this.signs = null; if (next !== this.P) this.#clear(); }
  #clear() {
    for (const t of this.tiles?.values() ?? []) for (const m of t.meshes) { m.removeFromParent(); m.geometry.dispose(); }
    for (const h of this.herds ?? []) h.dispose(); for (const m of this.fixed ?? []) { m.removeFromParent(); m.geometry.dispose(); }
    for (const h of this.crowd ?? []) h.dispose(); this.tiles = new Map(); this.herds = []; this.fixed = []; this.crowd = []; this.queue = []; this.now = null; this.P = null; this.plates?.dispose(); this.plates = null; if (this.trams) for (const { mesh } of this.trams.sets) { mesh.removeFromParent(); mesh.dispose(); } this.trams = null;
  }

  /** Dane z mapy rozłożone na kafle. */
  #read() {
    const { P } = this, D = P.data, g = P.grid, read = text => new Ink(text ?? '');
    this.knots = new Map(); this.fields = new Map(); this.banked = new Set(); for (const [a, b] of P.banks) for (let s = a; s < b; s += 5) for (let w = -18; w <= 18; w += 6) { const [x, z] = this.#side(s, w); this.banked.add(Math.floor((z - g.z) / G) * g.nx + Math.floor((x - g.x) / G)); }
    this.low = Math.min(2, P.land.reduce((a, b) => Math.min(a, b), 9) - 0.5);
    this.nx = Math.ceil((g.nx - 1) / N); this.nz = Math.ceil((g.nz - 1) / N); this.solid = solid();
    for (let j = 0; j < this.nz; j++) for (let i = 0; i < this.nx; i++) this.tiles.set(j * 64 + i, { i, j, x: g.x + (i + 0.5) * TILE, z: g.z + (j + 0.5) * TILE, houses: [], parts: [], sheds: [], bars: [], bridges: [], posts: [], flats: [], meshes: [], ready: false });
    const home = (x, z) => this.tiles.get(clamp(Math.floor((z - g.z) / TILE), 0, this.nz - 1) * 64 + clamp(Math.floor((x - g.x) / TILE), 0, this.nx - 1));
    // Światło na zboczach: normalna w każdym węźle siatki terenu.
    const slope = this.slope = new Float32Array(g.nx * g.nz * 2), H = (i, j) => P.land[clamp(j, 0, g.nz - 1) * g.nx + clamp(i, 0, g.nx - 1)];
    for (let j = 0; j < g.nz; j++) for (let i = 0; i < g.nx; i++) { slope[(j * g.nx + i) * 2] = (H(i - 1, j) - H(i + 1, j)) / (2 * G); slope[(j * g.nx + i) * 2 + 1] = (H(i, j - 1) - H(i, j + 1)) / (2 * G); }

    const walls = D.walls.map(c => c); let ink = read(D.houses); this.houses = [];
    while (ink.more) {
      const q = { g: ink.num() / 10, eave: ink.num() / 10, rise: ink.num() / 10, tone: ink.num(), wall: walls[ink.num()], levels: ink.num(), kind: ink.num(), loops: [] }; let n = ink.num(); q.g -= 110;
      while (n--) { const p = [], flag = []; let m = ink.num(); while (m--) { p.push(ink.pt()); flag.push(ink.num()); } q.loops.push({ p, flag }); }
      const c = q.loops[0].p.reduce((a, b) => [a[0] + b[0] / q.loops[0].p.length, a[1] + b[1] / q.loops[0].p.length], [0, 0]); q.x = c[0]; q.z = c[1]; q.far = P.near(c[0], c[1], 3)?.d ?? 200; q.id = this.houses.length; this.houses.push(q); home(...c).houses.push(q);
    }
    ink = read(D.parts); while (ink.more) { const q = { g: ink.num() / 10 - 110, low: ink.num() / 10, top: ink.num() / 10, rise: ink.num() / 10, type: ink.num(), p: ink.line() }; home(...q.p[0]).parts.push(q); }
    ink = read(D.sheds); while (ink.more) { const q = { g: ink.num() / 10 - 110, tall: ink.num() / 10, p: ink.line() }; home(...q.p[0]).sheds.push(q); }
    ink = read(D.bars); while (ink.more) { const kind = ink.num(), high = ink.num() / 10, tall = high > 10 ? high / 100 : high, p = ink.line(); for (let i = 0; i < p.length - 1; i++) for (const [a, b] of this.#gate(p[i], p[i + 1])) home(...a).bars.push({ kind, tall, a, b }); }
    ink = read(D.bridges); while (ink.more) { const q = { up: ink.num() / 10, wide: ink.num() / 10, p: ink.line() }; home(...q.p[0]).bridges.push(q); }

    // Wszystko, co leży płasko, od trawnika po linie na jezdni. Każdy kawałek trafia do kafli, które przecina.
    const put = (z, polys, color, layer, area = null) => { for (const p of polys) { if (flatArea(p) > 0) { const q = []; for (let i = p.length - 2; i >= 0; i -= 2) q.push(p[i], p[i + 1]); this.#share({ z, p: q, c: color, layer, area }); } else this.#share({ z, p, c: color, layer, area }); } if (area) { const [x0, x1, z0, z1] = area.box; this.#share({ z, p: [x0 + 1, z0 + 1, x1 - 1, z0 + 1, x1 - 1, z1 - 1, x0 + 1, z1 - 1], c: color, layer, area, whole: true }); } };
    ink = read(D.areas); this.lots = []; this.basins = [];
    while (ink.more) { const kind = ink.num(), p = ink.line(), f = FIELD[kind]; if (kind === 13 && p.length > 2) this.basins.push(p); if (!f || p.length < 3) continue; put(f[2] + (kind === 8 ? 0.5 : 0), pieces(p), rgb(f[0]), f[1], f[1] || Math.abs(flatArea(p.flat())) < 400 ? null : new Field(p, g)); if (kind === 6 || kind === 7) this.lots.push({ kind, p }); if (kind === 3) this.#pitch(put, p); }
    this.drive = solid(); // jezdnie bocznych ulic i podjazdy
    ink = read(D.tram); this.rails = []; while (ink.more) this.rails.push(ink.line());
    for (const p of this.rails) { put(6, this.#strip(p, 2.7), rgb(0x9a8f80), 4); for (const w of [-0.72, 0.72]) put(12, this.#strip(p, 0.16, w), rgb(0x3b3a3a), 5); for (const w of [-0.72, 0.72]) put(13, this.#strip(p, 0.07, w), rgb(0xb8bcc2), 5); }
    ink = read(D.ways); this.ways = []; this.paved = solid(); this.cycle = solid();
    while (ink.more) { const code = ink.num(), surf = ink.num(), wide = ink.num() / 10, p = ink.line(), [c, layer] = SURF[surf] ?? SURF[0]; put(code === 1 ? 7 : code === 2 ? 8 : 9, this.#strip(p, wide), code === 2 && !surf ? rgb(0x8d5a4c) : rgb(c, code === 1 && !surf ? 1.18 : 1), layer); if (code !== 1) this.ways.push({ code, wide, p }); const ground = code === 1 || code === 2 ? this.paved : this.drive; for (let i = 0; i < p.length - 1; i++) { const n = Math.ceil(Math.hypot(p[i + 1][0] - p[i][0], p[i + 1][1] - p[i][1]) / 1.2); for (let k = 0; k < n; k++) ground.add(lerp(p[i][0], p[i + 1][0], k / n), lerp(p[i][1], p[i + 1][1], k / n), wide / 2); if (code === 2) for (let k = 0; k < n; k++) this.cycle.add(lerp(p[i][0], p[i + 1][0], k / n), lerp(p[i][1], p[i + 1][1], k / n), wide / 2); } }
    this.#mouths(); this.#lake(); this.#dyke(); this.glade = solid();
    landmarks({ place: this, P, group: this.group, world: this.world, solid: this.solid, glade: this.glade, basins: this.basins, wave: this.#wave(), herds: this.herds, home, put, drop: (x, z, r) => { const out = q => Math.hypot(q.x - x, q.z - z) < r, part = q => Math.hypot(q.p[0][0] - x, q.p[0][1] - z) < r; this.houses = this.houses.filter(q => !out(q)); for (const t of this.tiles.values()) { t.houses = t.houses.filter(q => !out(q)); t.parts = t.parts.filter(q => !part(q)); t.sheds = t.sheds.filter(q => !part(q)); } }, keep: (mesh, view) => { if (mesh) { if (view) mesh.userData.view = view; this.#keep(mesh); } return mesh; } });
    ink = read(D.spots); this.spots = []; while (ink.more) { const kind = ink.num(), [x, z] = ink.pt(); this.spots.push({ kind, x, z }); if (kind === 10 || kind === 12) home(x, z).posts.push({ kind, x, z }); }
    this.#zebras(put); this.#plant(read(D.trees)); this.#fences(); this.chains = this.#link(); this.#wires(); this.#corners(home); this.#park(put); this.#gardens(put, home); this.#carriageway(put);
    for (const t of this.tiles.values()) t.flats.sort((a, b) => a.z - b.z);
  }
  /** Mur albo płot, który na mapie przecina naszą drogę, dostaje w tym miejscu przejazd. */
  #gate(a, b) {
    const { P } = this, L = Math.hypot(b[0] - a[0], b[1] - a[1]), q = {}, m = P.near((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 1, null, q); if (!m || q.d > L / 2 + 5) return [[a, b]];
    const n = Math.max(1, Math.ceil(L / 0.8)), at = k => [lerp(a[0], b[0], k / n), lerp(a[1], b[1], k / n)], out = []; let from = null; for (let k = 0; k <= n; k++) { const free = !P.near(...at(k), 1, null, q) || q.d > P.half(q.s) + 0.7; if (free) from ??= k; if ((!free || k === n) && from !== null) { const to = free ? k : k - 1; if (to > from) out.push([at(from), at(to)]); from = null; } } return out;
  }
  /** Zapisuje płaski kawałek w każdym kaflu, na który zachodzi. */
  #share(q) {
    const g = this.P.grid; let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity; for (let i = 0; i < q.p.length; i += 2) { x0 = Math.min(x0, q.p[i]); x1 = Math.max(x1, q.p[i]); z0 = Math.min(z0, q.p[i + 1]); z1 = Math.max(z1, q.p[i + 1]); }
    q.box = [x0, x1, z0, z1]; const T = v => Math.floor(v / TILE);
    for (let j = T(z0 - g.z); j <= T(z1 - g.z); j++) for (let i = T(x0 - g.x); i <= T(x1 - g.x); i++) this.tiles.get(j * 64 + i)?.flats.push(q);
  }
  /** Pas o stałej szerokości wzdłuż łamanej, przesunięty o `off` w bok. Na załamaniach klin wypełnia zewnętrzny róg. */
  #strip(line, wide, off = 0) {
    const out = [], h = wide / 2; let last = null;
    for (let i = 0; i < line.length - 1; i++) {
      const [x0, z0] = line[i], [x1, z1] = line[i + 1], L = Math.hypot(x1 - x0, z1 - z0); if (L < 0.05) continue;
      const nx = -(z1 - z0) / L, nz = (x1 - x0) / L, a = off - h, b = off + h; out.push([x0 + nx * a, z0 + nz * a, x1 + nx * a, z1 + nz * a, x1 + nx * b, z1 + nz * b, x0 + nx * b, z0 + nz * b]);
      if (last && Math.abs(last[0] * nz - last[1] * nx) > 0.03) for (const s of [a, b]) out.push([x0, z0, x0 + last[0] * s, z0 + last[1] * s, x0 + (last[0] + nx) * s * 0.52, z0 + (last[1] + nz) * s * 0.52, x0 + nx * s, z0 + nz * s]);
      last = [nx, nz];
    }
    return out;
  }
  /** Linie boiska: obwód i środek. */
  #pitch(put, p) { const c = rgb(0xe8ebe2); for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; if (Math.hypot(b[0] - a[0], b[1] - a[1]) > 8) put(3.5, this.#strip([a, b], 0.14, 1), c, 5); } }

  /** Wyloty bocznych ulic: tam nie ma krawężnika, latarni ani zaparkowanych aut. Osobno dla każdej strony, co metr trasy. */
  #mouths() {
    const { P } = this, L = P.length, q = {}; this.open1 = { 1: new Uint8Array(L + 2), [-1]: new Uint8Array(L + 2) };
    for (const { code, wide, p } of this.ways) {
      if (code === 3) continue; const pad = wide / 2 + (code === 2 ? 0.4 : 2);
      for (let i = 0; i < p.length - 1; i++) {
        const [x0, z0] = p[i], [x1, z1] = p[i + 1], len = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.ceil(len / 0.8)), h = Math.atan2(z1 - z0, x1 - x0);
        for (let k = 0; k <= n; k++) { const x = lerp(x0, x1, k / n), z = lerp(z0, z1, k / n); if (!P.near(x, z, 1, null, q) || q.d > 8) continue; const e = P.half(q.s); if (q.d < e - 1.2 || q.d > e + 1.6) continue; const turn = Math.abs(Math.sin(h - q.h)); if (turn < 0.34) continue; const side = Math.sign(q.w) || 1, w = Math.ceil(pad / Math.max(0.5, turn)); for (let s = Math.round(q.s) - w; s <= q.s + w; s++) this.open1[side][((s % L) + L) % L] = 1; }
      }
    }
  }
  #isOpen(s, side, pad = 0) { const { length: L } = this.P, a = this.open1[side]; for (let k = -pad; k <= pad; k++) if (a[(((Math.round(s) + k) % L) + L) % L]) return true; return false; }

  /** Przejścia dla pieszych: na trasie w poprzek naszej jezdni, a na innych ulicach w poprzek tamtej. */
  #zebras(put) {
    const { P } = this, q = {}, c = rgb(0xe9e9e4); this.cross = []; const main = [], roads = this.ways.filter(w => w.code === 0 && w.wide >= 4.5).flatMap(({ wide, p }) => p.slice(1).map(([x1, z1], i) => { const [x0, z0] = p[i]; return [x0, z0, x1, z1, wide, Math.min(x0, x1) - 4, Math.max(x0, x1) + 4, Math.min(z0, z1) - 4, Math.max(z0, z1) + 4]; }));
    for (const o of this.spots) {
      if (o.kind !== 1) continue;
      if (P.near(o.x, o.z, 1, null, q) && q.d < P.half(q.s) + 1.5) { if (!this.cross.some(s => Math.abs(s - q.s) < 5)) { this.cross.push(q.s); main.push(q.s); } continue; }
      let best = 4, hit = null; for (const [x0, z0, x1, z1, wide, a0, a1, b0, b1] of roads) { if (o.x < a0 || o.x > a1 || o.z < b0 || o.z > b1) continue; const ex = x1 - x0, ez = z1 - z0, L2 = ex * ex + ez * ez || 1, t = clamp(((o.x - x0) * ex + (o.z - z0) * ez) / L2, 0, 1), d = Math.hypot(o.x - x0 - ex * t, o.z - z0 - ez * t); if (d < best) { best = d; hit = { x: x0 + ex * t, z: z0 + ez * t, ux: ex / Math.sqrt(L2), uz: ez / Math.sqrt(L2), wide }; } }
      if (hit) for (let w = -hit.wide / 2 + 0.5; w < hit.wide / 2 - 0.2; w += 1) { const x = hit.x - hit.uz * w, z = hit.z + hit.ux * w; put(12, this.#strip([[x - hit.ux * 1.8, z - hit.uz * 1.8], [x + hit.ux * 1.8, z + hit.uz * 1.8]], 0.5), c, 5); }
    }
    const sheet = new Sheet(false), p = {};
    for (const s0 of main) { const e = P.half(s0); for (let w = -e + 0.5; w < e - 0.2; w += 1) { const R = [[-1.8, w - 0.25], [1.8, w - 0.25], [1.8, w + 0.25], [-1.8, w + 0.25]].map(([ds, dw]) => { const [x, z] = P.on(s0 + ds), [x2, z2] = P.on(s0 + ds + 0.5), h = Math.atan2(z2 - z, x2 - x); p.x = x - Math.sin(h) * dw; p.z = z + Math.cos(h) * dw; return sheet.v(p.x, P.height(p.x, p.z) + 0.034, p.z, 0, 1, 0, c, 5); }); sheet.quad(R[0], R[3], R[2], R[1]); } }
    const m = sheet.mesh(this.markMat); if (m) { m.renderOrder = -2; this.#keep(m); }
  }
  #keep(m) { this.fixed.push(m); this.group.add(m); return m; }
  /** Ścieżka bez krawężników: wał, żwir albo alejka. */
  #soft(s) { const q = this.P.street(s); return q.surface > 3 || q.wide <= 5 || this.P.onBank(s); }

  /** Ta sama tafla co w innych krainach, w kolorach Odry i prawie bez białych grzyw. */
  #wave() {
    if (this.wave) return this.wave; const { world } = this, m = this.wave = world.sea.material.clone(); for (const [a, b] of [['* 0.4 * calm', '* 0.03 * calm'], ['p + uTime * vec2(0.013, 0.008)', 'p * 2.3 + uTime * vec2(0.02, 0.012)'], ['p * 2.7 - uTime', 'p * 7.1 - uTime * 1.6'], ['smoothstep(0.35, 0.72, a * 0.6 + b * 0.4)', '0.3 + 0.36 * smoothstep(0.3, 0.75, a * 0.6 + b * 0.4)'], ['.g) * 0.6);', '.g) * 0.12);'], ['90.0) * 0.8', '90.0) * 0.4']]) m.fragmentShader = m.fragmentShader.replace(a, b);
    Object.assign(m.uniforms, { ...world.seaUniforms, shallow: { value: new THREE.Color(0x7d9a80) }, deep: { value: new THREE.Color(0x3f625a) } }); return m;
  }
  /** Rzeka, kanał i stawy: płaskie lustro na zmierzonym poziomie. Brzeg wyznacza grunt, który z niego wystaje. */
  #lake() {
    const blocks = new Map(); for (const [y, x, z, long] of this.P.pools) for (let a = x; a < x + long - 0.1;) { const b = Math.min(x + long, (Math.floor((a + 0.1) / 240) + 1) * 240), k = `${Math.floor((a + 0.1) / 240)}/${Math.floor(z / 240)}`; if (!blocks.has(k)) blocks.set(k, { p: [], i: [] }); const { p, i } = blocks.get(k), n = p.length / 3; p.push(a, y, z, b, y, z, b, y, z + 5, a, y, z + 5); i.push(n, n + 3, n + 1, n + 1, n + 3, n + 2); a = b; }
    for (const { p, i } of blocks.values()) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(p), 3)); g.setIndex(i); g.computeBoundingSphere(); const m = this.#keep(new THREE.Mesh(g, this.#wave())); m.renderOrder = -3.5; m.userData.view = 1000; }
  }
  /** Wał przeciwpowodziowy: płaska korona i trawiaste skarpy, które na dole wchodzą w ziemię. */
  #dyke() {
    const { P } = this, W = [-18, -12.5, -8, -5, -3.2, 0, 3.2, 5, 8, 12.5, 18];
    for (const [a, b] of P.banks) for (let from = a; from < b - 1; from += 160) {
      const to = Math.min(b, from + 160), n = Math.ceil((to - from) / 4), sheet = new Sheet(false); let last = null;
      for (let i = 0; i <= n; i++) {
        const s = lerp(from, to, i / n), [x, z] = P.on(s), [x0, z0] = P.on(s - 1.5), [x1, z1] = P.on(s + 1.5), h = Math.atan2(z1 - z0, x1 - x0), nx = -Math.sin(h), nz = Math.cos(h), y = P.high(s);
        const row = W.map(w => { const X = x + nx * w, Z = z + nz * w, off = Math.max(0, Math.abs(w) - BANK.top), k = off ? Math.sign(w) / BANK.slope : 0, c = this.#soil(X, Z, 0.12), dry = 0.35 + 0.3 * noise2(X / 9, Z / 9, 52); return sheet.v(X, y - off / BANK.slope, Z, nx * k, 1, nz * k, c.map((v, j) => lerp(v, HAY[j], dry) * (off ? 0.97 : 1)), 0); });
        if (last) for (let j = 1; j < W.length; j++) sheet.quad(last[j - 1], last[j], row[j], row[j - 1]); last = row;
      }
      const m = sheet.mesh(this.landMat); if (m) { m.receiveShadow = true; m.renderOrder = -6; this.#keep(m); }
    }
  }
  /** Kolor trawy w tym miejscu: łaty, pod drzewami ciemniej, a przy wodzie muł. */
  #soil(x, z, shade, y = 1e3) {
    const a = noise2(x / 70, z / 70, 31) * 0.5 + 0.5, b = (noise2(x / 23, z / 23, 77) * 0.12 + 1) * (1 - 0.34 * Math.min(1, shade)), c = [0, 1, 2].map(q => lerp(GRASS[0][q], (a > 0.5 ? GRASS[2] : GRASS[1])[q], Math.abs(a - 0.5) * 1.6) * b); if (y > 900) return c;
    const l = this.P.level(x, z); if (l === null) return c; const m = 1 - smooth(l + 0.12, l + 0.5, y), k = lerp(1, 0.55, smooth(l, l - 1.2, y)); return m <= 0 ? c : c.map((v, j) => lerp(v, MUD[j] * k, m));
  }
  /** Nachylenie gęstej siatki, do światła. */
  #tilt(x, z, f = this.P.ground) { return [(f(x - 2.5, z) - f(x + 2.5, z)) / 5, (f(x, z - 2.5) - f(x, z + 2.5)) / 5]; }

  /** Jezdnia, którą jedziesz, z krawężnikami. Kawałki po 160 m, żeby karta pomijała te za plecami. */
  #carriageway(put) {
    const { P } = this, cobble = rgb(0x938d84), L = P.length, M = Math.round(L / 4), step = L / M, pts = Array.from({ length: M }, (_, i) => P.on(i * step)), at = i => pts[((i % M) + M) % M], stone = rgb(0xb7b2a8), side = rgb(0x8d8980), verge = rgb(0x8f9b66);
    for (let from = 0; from < M; from += 40) {
      const n = Math.min(40, M - from), R = 5, count = (n + 1) * R, A = {}, kerb = new Sheet(true), index = [], gravel = new Sheet(false); let track = null;
      for (const [name, size] of [['position', 3], ['normal', 3], ['uv', 2], ['pave', 1], ['street', 2], ['plan', 2]]) A[name] = new THREE.BufferAttribute(new Float32Array(count * size), size);
      const zero = Math.floor((from * step) / 480) * 480; let before = null;
      for (let i = 0; i <= n; i++) {
        const s = (from + i) * step, [x, z] = at(from + i), a = at(from + i - 1), b = at(from + i + 1), h = Math.atan2(b[1] - a[1], b[0] - a[0]), nx = -Math.sin(h), nz = Math.cos(h), e = P.half(s), q = P.street(s + 0.5), kind = e > 3.55 ? 2 : e > 3.05 ? 1 : 0, bow = Math.abs(Math.atan2(Math.sin(Math.atan2(at(from + i + 3)[1] - z, at(from + i + 3)[0] - x) - Math.atan2(z - at(from + i - 3)[1], x - at(from + i - 3)[0])), Math.cos(Math.atan2(at(from + i + 3)[1] - z, at(from + i + 3)[0] - x) - Math.atan2(z - at(from + i - 3)[1], x - at(from + i - 3)[0]))));
        [-e, -e / 2, 0, e / 2, e].forEach((w, c) => {
          const k = i * R + c, X = x + nx * w, Z = z + nz * w; A.position.setXYZ(k, X, P.height(X, Z) + 0.03, Z); A.normal.setXYZ(k, 0, 1, 0); A.uv.setXY(k, (w + 4) / 8, s / 12); A.pave.setX(k, q.surface === 3 ? 1 : 0); A.street.setXY(k, w, s - zero); A.plan.setXY(k, -1e4, bow > 0.5 ? 0 : kind); // na ostrym zakręcie linii nie ma
          if (i && c && q.surface < 4) { const o = k - R; index.push(o - 1, o, k - 1, o, k, k - 1); }
        });
        if (q.surface > 3 || track) { // żwir: jaśniejsze koleiny, trawa pośrodku i nierówny brzeg
          const wild = P.onBank(s) || q.name.startsWith('Park') ? 1 : 0.35, tone = 0.9 + noise2(s / 19, 3, 12) * 0.12, row = [-1.14, -0.88, -0.5, -0.12, 0.12, 0.5, 0.88, 1.14].map((f, c) => { const w = f * e * 0.84 + (c % 7 ? 0 : noise2(s / 3, f * 9, 4) * 0.3), X = x + nx * w, Z = z + nz * w, g = c % 7 ? (c === 3 || c === 4 ? 0.45 * wild : c === 1 || c === 6 ? 0.25 : 0) : 0.92; return gravel.v(X, P.height(X, Z) + 0.03, Z, 0, 1, 0, [0, 1, 2].map(j => lerp(PATH[j] * tone, VERGE[j], g)), 4); });
          if (track) for (let c = 1; c < 8; c++) gravel.quad(track[c - 1], track[c], row[c], row[c - 1]); track = q.surface > 3 ? row : null;
        }
        // Krawężnik: niski kamień po obu stronach, z przerwą przy bocznej ulicy.
        const now = {}; for (const o of [-1, 1]) { const y = (w, up) => { const X = x + nx * w * o, Z = z + nz * w * o; return [X, P.height(X, Z) + up, Z]; }; const k = e + (this.bay[o][Math.round(s) % L] ? BAY : 0); now[o] = [y(k - 0.02, 0.02), y(k, 0.1), y(k + 0.14, 0.1), y(k + 0.42, 0.005)]; now[o].bay = k - e; now[o].edge = y(e - 0.1, 0); } // przy zatoce postojowej kamień biegnie za autami
        if (before && !this.#soft(s)) for (const o of [-1, 1]) if (!this.#isOpen(s - step / 2, o, 1)) { const f = before[o], t = now[o], q4 = (p1, p2, p3, p4, normal, c, k) => { const v = [p1, p2, p3, p4].map((v, i) => sheet4(kerb, v, normal, c, i, k)); if (o > 0) kerb.quad(v[0], v[3], v[2], v[1]); else kerb.quad(v[0], v[1], v[2], v[3]); }; q4(f[0], t[0], t[1], f[1], [nx * -o, 0.3, nz * -o], side, 0); q4(f[1], t[1], t[2], f[2], [0, 1, 0], stone, 0); q4(f[2], t[2], t[3], f[3], [nx * o * 0.35, 0.94, nz * o * 0.35], this.paved.hit((f[3][0] + t[3][0]) / 2, (f[3][2] + t[3][2]) / 2, 0.35) ? stone : verge, 0); }
        if (before) for (const o of [-1, 1]) { const f = before[o], t = now[o]; if (f.bay || t.bay) put(9.2, [[f.edge, t.edge, t[0], f[0]].flatMap(v => [v[0], v[2]])], cobble, 3); } // bruk zatoki kończy się dokładnie tam, gdzie krawężnik
        before = now;
      }
      const dust = gravel.mesh(this.paintMat); if (dust) { dust.receiveShadow = true; dust.renderOrder = -3; this.#keep(dust); }
      if (index.length) { const geo = new THREE.BufferGeometry(); for (const k in A) geo.setAttribute(k, A[k]); geo.setIndex(index); geo.computeBoundingSphere(); const m = this.#keep(new THREE.Mesh(geo, this.world.mats.street)); m.receiveShadow = true; m.renderOrder = -3; }
      const k = kerb.mesh(this.world.mats.prop); if (k) { k.receiveShadow = true; k.userData.view = 260; this.#keep(k); }
    }
  }

  // ---------- kafle ----------
  *#build(t) {
    const { P, world } = this, g = P.grid, sheet = new Sheet(false), roots = new Map(), top = new Map(), i0 = t.i * N, j0 = t.j * N, i1 = Math.min(g.nx - 1, i0 + N), j1 = Math.min(g.nz - 1, j0 + N), add = (s, mat, opt) => { const m = s.mesh(mat); if (!m) return; Object.assign(m, opt); t.meshes.push(m); this.group.add(m); };
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const x = g.x + i * G, z = g.z + j * G, k = j * g.nx + i, c = this.#soil(x, z, this.shade[k]);
      sheet.v(x, P.land[k], z, this.slope[k * 2], 1, this.slope[k * 2 + 1], c, 0);
      if (i > i0 && j > j0 && !P.fine.has(k - g.nx - 1)) { const w = i1 - i0 + 1, d = (j - j0) * w + i - i0, o = d - w - 1; sheet.tri(o, d, d - w); sheet.tri(o, d - 1, d); }
    }
    for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++) if (P.fine.has(j * g.nx + i)) { // brzeg rzeki i wał: siatka co 5 m
      const f = P.fine.get(j * g.nx + i), from = sheet.n; roots.set(j * g.nx + i, from); for (let b = 0; b < 6; b++) for (let a = 0; a < 6; a++) { const x = g.x + (i + a / 5) * G, z = g.z + (j + b / 5) * G, y = lerpCell(P.land, j * g.nx + i, g.nx, a / 5, b / 5) + f[b * 6 + a], [nx, nz] = this.#tilt(x, z); sheet.v(x, y, z, nx, 1, nz, this.#soil(x, z, this.#cover(x, z), y), 0); if (a && b) { const d = from + b * 6 + a; sheet.tri(d - 7, d, d - 6); sheet.tri(d - 7, d - 1, d); } }
    }
    add(sheet, this.landMat, { receiveShadow: true, renderOrder: -6 }); yield;
    const paint = new Sheet(false); let work = 0;
    for (const q of t.flats) if (q.whole) for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++) if (q.area.whole(i, j)) top.set(j * g.nx + i, q); // co leży na wierzchu i zasłania resztę
    for (const q of t.flats) { if (q.whole) this.#carpet(paint, q, sheet, roots, top, i0, i1, j0, j1); else this.#drape(paint, q, top, i0, i1, j0, j1); if (++work % 40 === 0) yield; }
    add(paint, this.paintMat, { receiveShadow: true, renderOrder: -4 }); if (paint.m) t.meshes.at(-1).userData.view = 480; yield; // dalej z wysokości siodła droga ma grubość piksela
    const homes = new Sheet(true), trim = new Sheet(true); work = 0;
    for (const q of t.houses) { this.#house(homes, trim, q); if (++work % 3 === 0) yield; }
    for (const q of t.parts) { this.#part(homes, q); if (++work % 8 === 0) yield; }
    add(homes, world.mats.prop, { receiveShadow: true, castShadow: true }); add(trim, world.mats.prop, { receiveShadow: true }); if (trim.m) t.meshes.at(-1).userData.view = 250; yield; // drzwi, rynny i gzymsy widać tylko z bliska
    const fine = new Sheet(true);
    for (const q of t.posts) this.#post(fine, q); for (const q of t.sheds) this.#shed(fine, q); for (const q of t.bridges) this.#bridge(fine, q); for (const q of t.bars) this.#bar(fine, q);
    add(fine, world.mats.prop, { receiveShadow: true, castShadow: true });
    if (t.meshes.length) for (const m of t.meshes) m.userData.tile = t; t.ready = true;
  }
  /** Kratki przykryte w całości: kopia siatki terenu w kolorze tego pola. */
  #carpet(paint, q, ground, roots, top, i0, i1, j0, j1) {
    const { P } = this, g = P.grid, { area, c } = q, B = ground.B, S = this.slope, sign = v => (v << 24) >> 24;
    const tone = (x, z) => { const m = 1 - 0.34 * this.#cover(x, z); return [c[0] * m, c[1] * m, c[2] * m]; }, copy = v => { const x = ground.P[v * 3], z = ground.P[v * 3 + 2], o = v * 8; return paint.v(x, ground.P[v * 3 + 1], z, sign(B[o]), sign(B[o + 1]), sign(B[o + 2]), tone(x, z), 0); }, node = k => { const x = g.x + (k % g.nx) * G, z = g.z + Math.floor(k / g.nx) * G; return paint.v(x, P.land[k], z, S[k * 2], 1, S[k * 2 + 1], tone(x, z), 0); };
    for (let j = Math.max(j0, area.j); j < Math.min(j1, area.j + area.h); j++) for (let i = Math.max(i0, area.i); i < Math.min(i1, area.i + area.w); i++) {
      const k = j * g.nx + i, over = top.get(k), all = area.whole(i, j); if (over && over !== q && (all || over.z > q.z)) continue; const root = roots.get(k);
      if (root === undefined) { if (all) { const a = node(k), b = node(k + 1), d = node(k + g.nx + 1), e = node(k + g.nx); paint.tri(a, d, b); paint.tri(a, e, d); } continue; }
      const mask = all ? null : area.part(i, j), id = new Map(), v = n => { let o = id.get(n); if (o === undefined) id.set(n, o = copy(root + n)); return o; };
      for (let b = 0; b < 5; b++) for (let a = 0; a < 5; a++) if (all || mask[b * 5 + a]) { const n = b * 6 + a; paint.tri(v(n), v(n + 7), v(n + 1)); paint.tri(v(n), v(n + 6), v(n + 7)); }
    }
  }
  /** Kładzie płaski kawałek na trójkątach terenu, więc nic nie lewituje i nic się nie zapada. */
  #drape(sheet, { z: order, p, c, layer, area, box: [x0, x1, z0, z1] }, top, i0, i1, j0, j1) {
    const { P } = this, g = P.grid, a0 = Math.max(i0, Math.floor((x0 - g.x) / G)), a1 = Math.min(i1 - 1, Math.floor((x1 - g.x) / G)), b0 = Math.max(j0, Math.floor((z0 - g.z) / G)), b1 = Math.min(j1 - 1, Math.floor((z1 - g.z) / G));
    for (let j = b0; j <= b1; j++) {
      const Z = g.z + j * G; let row = p; if (z0 < Z) row = cut(row, 0, -1, -Z); if (z1 > Z + G) row = cut(row, 0, 1, Z + G); if (row.length < 6) continue;
      for (let i = a0; i <= a1; i++) {
        if (area?.whole(i, j) || top.get(j * g.nx + i)?.z > order) continue; const X = g.x + i * G; let q = row; if (x0 < X) q = cut(q, -1, 0, -X); if (x1 > X + G) q = cut(q, 1, 0, X + G); if (q.length < 6) continue;
        if (P.fine.has(j * g.nx + i)) { this.#drapeFine(sheet, q, c, layer, X, Z, layer > 0 && this.banked.has(j * g.nx + i), area?.part(i, j)); continue; } // trawa zostaje na gruncie, bo wał ma własną
        for (const s of [cut(q, -1, 1, Z - X), cut(q, 1, -1, X - Z)]) {
          const n = s.length / 2; if (n < 3) continue; const from = sheet.n, k = j * g.nx + i;
          for (let e = 0; e < n; e++) { const x = s[e * 2], z = s[e * 2 + 1], u = (x - X) / G, v = (z - Z) / G, S = this.slope, w = o => { const A = S[k * 2 + o], C = S[(k + g.nx + 1) * 2 + o]; return u > v ? A + (S[(k + 1) * 2 + o] - A) * u + (C - S[(k + 1) * 2 + o]) * v : A + (S[(k + g.nx) * 2 + o] - A) * v + (C - S[(k + g.nx) * 2 + o]) * u; }; const m = layer ? 1 : 1 - 0.34 * this.#cover(x, z); sheet.v(x, P.height(x, z), z, w(0), 1, w(1), layer ? c : [c[0] * m, c[1] * m, c[2] * m], layer); }
          for (let e = 2; e < n; e++) sheet.tri(from, from + e - 1, from + e);
        }
      }
    }
  }
  /** Wysokość w węźle drobnej siatki na wale, liczona raz. */
  #corner(x, z, e) { const g = this.P.grid, k = Math.round((z - g.z) / e) * 65536 + Math.round((x - g.x) / e); let y = this.knots.get(k); if (y === undefined) this.knots.set(k, y = this.P.height(x, z)); return y; }
  /** Na jakie kwadraty podzielić pole 5 m na wale: gęsto tylko tam, gdzie zbocze się załamuje. Liczone raz na pole. */
  #squares(X, Z) {
    const g = this.P.grid, key = Math.round((Z - g.z) / 5) * 65536 + Math.round((X - g.x) / 5); let list = this.fields.get(key); if (list) return list;
    const H = []; for (let j = 0; j < 5; j++) for (let i = 0; i < 5; i++) H.push(this.#corner(X + i * 1.25, Z + j * 1.25, 1.25));
    const flat = (a, b, n) => { const p = H[b * 5 + a], q = H[b * 5 + a + n], r = H[(b + n) * 5 + a], t = H[(b + n) * 5 + a + n]; for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) { const u = i / n, v = j / n; if (Math.abs(H[(b + j) * 5 + a + i] - (u > v ? p + (q - p) * u + (t - q) * v : p + (r - p) * v + (t - r) * u)) > 0.025) return false; } return true; };
    const one = (a, b, n) => list.push([X + a * 1.25, Z + b * 1.25, n * 1.25, H[b * 5 + a], H[b * 5 + a + n], H[(b + n) * 5 + a], H[(b + n) * 5 + a + n]]); list = [];
    if (flat(0, 0, 4)) one(0, 0, 4); else for (const [a, b] of [[0, 0], [2, 0], [0, 2], [2, 2]]) if (flat(a, b, 2)) one(a, b, 2); else for (const [i, j] of [[0, 0], [1, 0], [0, 1], [1, 1]]) one(a + i, b + j, 1);
    this.fields.set(key, list); return list;
  }
  /** To samo na gęstej siatce. Drogi, które wchodzą na wał (bank), dzielą się drobniej i idą po jego skarpie. */
  #drapeFine(sheet, q, c, layer, X, Z, bank, done) {
    const f = this.P.ground, e = 5; let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity; for (let i = 0; i < q.length; i += 2) { x0 = Math.min(x0, q[i]); x1 = Math.max(x1, q[i]); z0 = Math.min(z0, q[i + 1]); z1 = Math.max(z1, q[i + 1]); }
    const lay = (one, A, B, e, t, up) => {
      const v = (x, z) => { const m = layer ? 1 : 1 - 0.34 * this.#cover(x, z); return sheet.v(x, up(x, z), z, t[0], 1, t[1], layer ? c : [c[0] * m, c[1] * m, c[2] * m], layer); };
      if (one.length === 8 && Math.abs(flatArea(one)) > 1.999 * e * e) { const a = v(A, B), b = v(A + e, B), d = v(A + e, B + e), g = v(A, B + e); sheet.tri(a, d, b); sheet.tri(a, g, d); return; } // całe pole: cztery wspólne rogi
      for (const s of [cut(one, -1, 1, B - A), cut(one, 1, -1, A - B)]) { const n = s.length / 2; if (n < 3) continue; const from = sheet.n; for (let k = 0; k < n; k++) v(s[k * 2], s[k * 2 + 1]); for (let k = 2; k < n; k++) sheet.tri(from, from + k - 1, from + k); }
    };
    for (let b = Math.floor((z0 - Z) / e + 1e-6); Z + b * e < z1 - 1e-6; b++) {
      const B = Z + b * e, row = cut(cut(q, 0, -1, -B), 0, 1, B + e); if (row.length < 6) continue;
      for (let a = Math.floor((x0 - X) / e + 1e-6); X + a * e < x1 - 1e-6; a++) {
        if (done?.[b * 5 + a]) continue; const A = X + a * e, one = cut(cut(row, -1, 0, -A), 1, 0, A + e); if (one.length < 6) continue; if (!bank) { lay(one, A, B, e, this.#tilt(A + e / 2, B + e / 2), f); continue; }
        for (const [A1, B1, w, h0, h1, h2, h3] of this.#squares(A, B)) { const part = w === e ? one : cut(cut(cut(cut(one, -1, 0, -A1), 1, 0, A1 + w), 0, -1, -B1), 0, 1, B1 + w); if (part.length < 6) continue; lay(part, A1, B1, w, [(h0 + h2 - h1 - h3) / (2 * w), (h0 + h1 - h2 - h3) / (2 * w)], (x, z) => { const u = (x - A1) / w, v = (z - B1) / w; return 0.13 + (u > v ? h0 + (h1 - h0) * u + (h3 - h1) * v : h0 + (h2 - h0) * v + (h3 - h2) * u); }); }
      }
    }
  }

  // ---------- domy ----------
  #house(sheet, trim, q) {
    const { g, eave, rise, tone, levels, kind, loops } = q, near = q.far < 110, r = rng(hash(`dom/${q.id}`)), brick = isBrick(q.wall), rough = brick ? GRAIN.cegielka : GRAIN.tynk, coats = [];
    // Każdy dom w szeregu ma trochę inny tynk, a mniej więcej co czwarty całkiem inny.
    const paint = u => { const own = hash(`${q.id}/${u}`) % 100; return rgb(brick ? q.wall : q.wall === OCHRE ? PLASTER[(own < 26 ? own : q.id * 5) % 8] : own < 15 && kind === 0 ? PLASTER[own % 8] : q.wall, 0.94 + (own % 9) / 80); };
    let unit = 0, wall = paint(0); const roofing = rgb(ROOF[tone] ?? ROOF[3], 0.9 + r() * 0.2), pitched = rise > 0.7;
    // Obrys w układzie z północą u góry, więc zewnętrzny biegnie przeciwnie do zegara.
    const rings = loops.map(({ p, flag }) => ({ p: p.map(([x, z]) => [x, -z]), gab: flag.map(f => f & 1) })), over = kind === 1 ? 0.2 : 0.38, top = pitched ? roof(rings, over) : null, slope = top ? clamp(rise / top.top, 0.1, 2.2) : 0, y0 = g - 0.9, up = top ? eave : eave + (kind === 1 ? 0.12 : 0.35), plinth = kind === 1 ? 0 : 0.45, floor = (eave - plinth) / Math.max(1, levels);
    const facade = kind === 1 || kind === 2 ? 0 : brick ? GRAIN.cegla : isOffice(q) ? GRAIN.biuro : GRAIN.gladka, wide = windowStep(q), pale = [0.6, 0.58, 0.52]; let shift = Math.floor(r() * 40);
    for (const [ring, { p, flag }] of loops.entries()) for (let i = 0, n = p.length; i < n; i++) {
      const a = p[i], b = p[(i + 1) % n], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (flag[i] & 2) { shift += 7 + Math.floor(r() * 9); if (i) wall = paint(++unit); } (coats[ring] ??= [])[i] = wall; if (L < 0.05) continue;
      const ux = (b[0] - a[0]) / L, uz = (b[1] - a[1]) / L, nx = -uz, nz = ux, cols = L < 2.1 ? 0 : Math.max(1, Math.round(L / wide)), yaw = Math.atan2(-nx, nz), at = (d, y, out = 0) => [a[0] + ux * d + nx * out, y, a[1] + uz * d + nz * out];
      const plate = S => (d0, d1, h0, h1, c, kindOf, u0, u1, v0, v1, gloss = 0.03, out = 0) => S.wall(at(d0, h0, out), at(d1, h0, out), at(d1, h1, out), at(d0, h1, out), nx, 0, nz, c, gloss, kindOf, u0, u1, v0, v1), panel = plate(sheet), extra = plate(trim);
      if (plinth) panel(0, L, y0, g + plinth, q.id % 4 === 1 ? rgb(0x8f8679) : wall.map(v => v * 0.55 + 0.03), q.id % 4 === 1 ? GRAIN.mur : GRAIN.tynk, 0, L, 1, 2.2, 0.03, 0.03);
      const shop = kind === 3 && cols > 1;
      if (facade && cols) {
        if (shop) { const h = Math.min(3.6, eave * 0.9); panel(0, L, g + plinth, g + h, wall, GRAIN.witryna, shift, shift + Math.max(1, Math.round(L / 3)), 0, 1, 0.2); if (up - h > 0.5) panel(0, L, g + h, g + up, wall, levels > 1 ? facade : GRAIN.tynk, levels > 1 ? shift : 0, levels > 1 ? shift + cols : L, levels > 1 ? 1 : 1, levels > 1 ? 1 + (up - h) / Math.max(2.6, (eave - h) / (levels - 1)) : 2); }
        else panel(0, L, g + plinth, g + eave, wall, facade, shift, shift + cols, 0, levels);
        if (!top && !shop) panel(0, L, g + eave, g + up, wall.map(v => v * 0.9), GRAIN.tynk, 0, L, 2, 2.4);
      } else panel(0, L, g + plinth - (kind === 1 ? 0.9 : 0), g + up, wall, rough, 0, L, kind === 1 ? -0.9 : plinth, up);
      if (kind === 2) for (let d = 3; d < L - 1.5; d += 4.2) panel(d - 0.55, d + 0.55, g + eave * 0.28, g + eave * 0.84, [0.05, 0.07, 0.1], 0, 0, 0, 0, 0, 0.6, 0.04);
      if (kind === 1 && L > 2.4 && L < 7.5 && i % 2 === 0) panel(L / 2 - 1.2, L / 2 + 1.2, g, g + Math.min(2.15, eave - 0.1), rgb([0x6f5a48, 0x8a8d90, 0x55694f][q.id % 3]), GRAIN.pion, 0, 2.4, 0, 2.1, 0.1, 0.03);
      if (near && facade && !shop && L > 2.1) {
        // Gzyms pod okapem, pas między piętrami i rura spustowa na styku domów.
        if (top) extra(0, L, g + eave - 0.34, g + eave + 0.02, brick ? wall.map(v => v * 0.8) : pale, 0, 0, 0, 0, 0, 0.03, 0.07); if (q.id % 3 === 0 && levels > 1 && !brick) extra(0, L, g + plinth + floor - 0.13, g + plinth + floor + 0.04, pale, 0, 0, 0, 0, 0, 0.03, 0.04);
        if (top && (flag[i] & 2 || L > 6)) { const s = at(0.3, 0, 0.1); trim.box(s[0], g + eave / 2 + 0.05, s[2], 0.1, eave - 0.1, 0.1, yaw, [0.34, 0.34, 0.33], 0, 0.35); }
        if (L > 4.2) this.#front(sheet, trim, q, { L, cols, floor, plinth, nx, nz, yaw, at, panel, extra, wall, rough, doors: this.#doors(q, ring, i) });
      }
    }
    if (!top) { this.#lid(sheet, loops, g + up - (kind === 1 ? 0 : 0.18), roofing); if (near && levels > 2) for (let k = 0; k < Math.min(6, levels); k++) { const p = loops[0].p, a = p[Math.floor(r() * p.length)], x = lerp(q.x, a[0], 0.5 * r()), z = lerp(q.z, a[1], 0.5 * r()); if (inside(x, z, loops)) sheet.box(x, g + up + 0.45, z, 0.9, 1.3, 0.7, 0, rgb(0xa9a49a), GRAIN.tynk); } return; }
    const high = t => g + eave + t * slope, run = Math.sqrt(1 + slope * slope), peaks = [];
    for (const f of top.faces) {
      const [ux, uy] = f.u, mx = -uy, my = ux, along = f.pts.map(([x, y]) => x * ux + y * uy);
      if (f.w) {
        const n = Math.hypot(slope, 1), N3 = [-mx * slope / n, 1 / n, my * slope / n], id = f.pts.map(([x, y, t], i) => sheet.v(x, high(t), -y, ...N3, roofing, 0.08, along[i], t * run, tone < 3 ? GRAIN.dachowka : GRAIN.pion));
        for (const [a, b, c] of fan(f.pts)) sheet.tri(id[a], id[b], id[c]);
        const [A, B] = f.pts, low = high(-over), dark = roofing.map(v => v * 0.45), white = [0.55, 0.52, 0.47];
        sheet.wall([A[0], low - 0.16, -A[1]], [B[0], low - 0.16, -B[1]], [B[0], low, -B[1]], [A[0], low, -A[1]], -mx, 0, my, dark, 0.2, 0, 0, 0, 0, 0); // rynna
        const ia = [A[0] + mx * over, A[1] + my * over], ib = [B[0] + mx * over, B[1] + my * over]; sheet.wall([ia[0], low - 0.15, -ia[1]], [ib[0], low - 0.15, -ib[1]], [B[0], low - 0.15, -B[1]], [A[0], low - 0.15, -A[1]], 0, -1, 0, white, 0, 0, 0, 0, 0, 0); // podbitka
        const tip = f.pts.filter(v => v[2] > top.top * 0.94); if (tip.length > 1) { const [s, e] = [tip[0], tip.at(-1)], len = Math.hypot(e[0] - s[0], e[1] - s[1]), n = Math.max(1, Math.round(len / 8.5)); for (let k = 0; k <= n; k++) { const m = clamp(k / n, Math.min(0.5, 0.9 / len), 1 - Math.min(0.5, 0.9 / len)); peaks.push([lerp(s[0], e[0], m), lerp(s[1], e[1], m), lerp(s[2], e[2], m), f.u]); } } else for (const v of tip) peaks.push([...v, f.u]);
        const attic = near && kind === 0 && slope > 0.55 && top.top > 2.6, dormer = attic && tone < 3 && levels < 5 && q.id % 5 < 3; if (dormer) this.#dormers(sheet, f, { along, slope, over, high, roofing, wall: coats[f.ring]?.[f.i] ?? wall, peak: top.top });
        // Okna dachowe na poddaszu.
        if (attic && !dormer) { const lo = Math.min(...along), hi = Math.max(...along), t = top.top * 0.42, base = f.pts[0][0] * mx + f.pts[0][1] * my + over; for (let d = lo + 2; d < hi - 2; d += 2.9) { if (r() > 0.4) continue; const P2 = (e, k) => [ux * (d + e) + mx * (base + k), uy * (d + e) + my * (base + k), k], C = [P2(-0.42, t), P2(0.42, t), P2(0.42, t + 1.15 / run), P2(-0.42, t + 1.15 / run)]; if (!C.every(c => within(c, f.pts))) continue; const L3 = ([x, y, k]) => [x + N3[0] * 0.06, high(k) + N3[1] * 0.06, -y + N3[2] * 0.06]; trim.wall(...C.map(L3), ...N3, [0.06, 0.085, 0.11], 0.9, 0, 0, 0, 0, 0); } }
      } else {
        const id = f.pts.map(([x, y, t], i) => sheet.v(x, high(t), -y, -mx, 0, my, coats[f.ring]?.[f.i] ?? wall, 0.03, along[i], 2 + t * slope, rough)); for (const [a, b, c] of fan(f.pts.map(([, , t], i) => [along[i], t]))) sheet.tri(id[a], id[b], id[c]);
        const mid = (Math.min(...along) + Math.max(...along)) / 2, span = Math.max(...along) - Math.min(...along), t1 = Math.max(...f.pts.map(v => v[2])) * slope; // okno na strychu
        if (near && kind !== 1 && t1 > 2.4 && span > 4) { const o = f.pts[0][0] * mx + f.pts[0][1] * my, W = (d, h, out) => [ux * d + mx * o - mx * out, g + eave + h, -(uy * d + my * o - my * out)]; for (const [e, h, out, c, gl] of [[0.62, 0.35, 0.03, [0.62, 0.6, 0.55], 0.05], [0.5, 0.47, 0.05, [0.05, 0.07, 0.09], 0.8]]) trim.wall(W(mid - e, h, out), W(mid + e, h, out), W(mid + e, h + e * 2.2, out), W(mid - e, h + e * 2.2, out), -mx, 0, my, c, gl, 0, 0, 0, 0, 0); }
      }
    }
    // Murowane kominy na kalenicy, w odstępach co najmniej 6 m, z betonową czapą.
    if (kind === 0 && q.far < 180) { const done = [], tall = 1.9 + (q.id % 3) * 0.25, clay = r() < 0.72; for (const [x, y, t, o] of peaks) { if (done.length > 13 || done.some(d => Math.hypot(d[0] - x, d[1] - y) < 6)) continue; done.push([x, y]); const X = x - o[1] * 0.3, Z = -(y + o[0] * 0.3), turn = Math.atan2(o[1], o[0]), long = 0.85 + r() * 0.5; sheet.box(X, high(t) - 1.3 + tall / 2, Z, 0.55, tall + 0.6, long, turn, rgb(clay ? 0xa3553d : 0xb8ada0, 0.9 + r() * 0.2), clay ? GRAIN.cegielka : GRAIN.tynk); if (near) { const y1 = high(t) - 1 + tall; trim.box(X, y1 + 0.05, Z, 0.7, 0.1, long + 0.15, turn, [0.5, 0.48, 0.45], 0); for (let k = 0; k < 2; k++) { const e = (k - 0.5) * long * 0.5; trim.box(X - o[1] * e, y1 + 0.2, Z - o[0] * e, 0.18, 0.22, 0.18, turn, rgb(0x9c5b42), 0); } } } }
  }
  /** Drewniana lukarna z oknem i blaszanym daszkiem, co drugie okno niżej. */
  #dormers(sheet, f, { along, slope, over, high, roofing, wall, peak }) {
    const [ux, uy] = f.u, mx = -uy, my = ux, base = f.pts[0][0] * mx + f.pts[0][1] * my + over, lo = Math.min(...along), hi = Math.max(...along), t0 = Math.max(0.7, 0.5 / slope), lean = 0.1, tall = 1.3, t1 = t0 + tall / (slope - lean); if (t1 > peak * 0.94 || hi - lo < 5) return;
    const n = Math.max(1, Math.round((hi - lo - 2) / 5.6)), step = (hi - lo) / n, dark = [0.13, 0.14, 0.15], white = [0.72, 0.71, 0.67], w = 0.72;
    for (let k = 0; k < n; k++) {
      const d = lo + (k + 0.5) * step, P2 = (e, t) => [ux * (d + e) + mx * (base + t), uy * (d + e) + my * (base + t), t]; if (![P2(-1, t0 - 0.3), P2(1, t0 - 0.3), P2(1, t1 + 0.1), P2(-1, t1 + 0.1)].every(c => within(c, f.pts))) continue;
      const at = (e, t, y) => { const [x, z] = P2(e, t); return [x, y, -z]; }, y0 = high(t0), y1 = y0 + tall, yb = high(t1), face = (e, h0, h1, c, out, gloss) => sheet.wall(at(-e, t0 - out, y0 + h0), at(e, t0 - out, y0 + h0), at(e, t0 - out, y0 + h1), at(-e, t0 - out, y0 + h1), -mx, 0, my, c, gloss, 0, 0, 0, 0, 0);
      face(w, 0, tall, wall, 0, 0.03); face(0.54, 0.16, tall - 0.12, white, 0.03, 0.1); for (const s of [-1, 1]) sheet.wall(at(s * 0.25 - 0.21, t0 - 0.05, y0 + 0.24), at(s * 0.25 + 0.21, t0 - 0.05, y0 + 0.24), at(s * 0.25 + 0.21, t0 - 0.05, y1 - 0.2), at(s * 0.25 - 0.21, t0 - 0.05, y1 - 0.2), -mx, 0, my, [0.05, 0.07, 0.095], 0.85, 0, 0, 0, 0, 0);
      const side = roofing.map(v => v * 0.8); for (const s of [-1, 1]) { const V = q => sheet.v(...q, ux * s, 0, -uy * s, side, 0.05, 0, 0, 0), a = V(at(s * w, t0, y0)), b = V(at(s * w, t1, yb)), c = V(at(s * w, t0, y1)); if (s > 0) sheet.tri(a, b, c); else sheet.tri(a, c, b); }
      const e = w + 0.14, tf = t0 - 0.24, yf = y1 + 0.03 - 0.24 * lean, N = Math.hypot(lean, 1); sheet.wall(at(-e, tf, yf), at(e, tf, yf), at(e, t1, yb + 0.03), at(-e, t1, yb + 0.03), (-mx * lean) / N, 1 / N, (my * lean) / N, dark, 0.3, 0, 0, 0, 0, 0); sheet.wall(at(-e, tf, yf - 0.14), at(e, tf, yf - 0.14), at(e, tf, yf), at(-e, tf, yf), -mx, 0, my, white, 0.05, 0, 0, 0, 0, 0);
    }
  }
  /** Gdzie w tej ścianie są drzwi: odległości od jej początku. Wejścia są od strony naszej ulicy, a z tyłu tylko niektóre. */
  #doors(q, ring, i) {
    const key = `${ring}/${i}`; if (q.doors?.[key]) return q.doors[key];
    const { p } = q.loops[ring], a = p[i], b = p[(i + 1) % p.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]), nx = -(b[1] - a[1]) / L, nz = (b[0] - a[0]) / L, x = (a[0] + b[0]) / 2, z = (a[1] + b[1]) / 2, cols = Math.max(1, Math.round(L / windowStep(q))), r = rng(hash(`drzwi/${q.id}/${key}`)), o = this.P.near(x + nx * 2, z + nz * 2, 3, null, NEAR), list = [];
    list.facing = Boolean(o) && o.d < (this.P.near(x - nx * 2, z - nz * 2, 3, null, NEAR2)?.d ?? 1e3) - 2.4;
    if (o && L > 4.2 && (list.facing || r() < 0.3)) for (let c = Math.min(cols - 1, Math.floor(r() * 3)); c < cols; c += Math.max(4, Math.round((13 * cols) / L))) list.push(((c + 0.5) * L) / cols);
    (q.doors ??= {})[key] = list; return list;
  }
  /** Drzwi z daszkiem i schodkiem, a w blokach balkony. */
  #front(sheet, trim, q, { L, cols, floor, plinth, at, yaw, panel, extra, wall, rough, doors }) {
    const { g, levels, kind } = q, w = L / cols, r = rng(hash(`front/${q.id}/${Math.round(L * 10)}`));
    for (const d of doors) {
      const tall = Math.min(2.55, floor + plinth - 0.25); panel(d - w * 0.47, d + w * 0.47, g + plinth, g + plinth + floor * 0.93, wall, rough, 0, w, 1.5, 3, 0.03, 0.02);
      extra(d - 0.68, d + 0.68, g, g + tall, [0.52, 0.5, 0.46], 0, 0, 0, 0, 0, 0.05, 0.05); extra(d - 0.54, d + 0.54, g + 0.12, g + tall - 0.12, rgb([0x5b3a28, 0x2f4a3c, 0x7a2f2a, 0x3b3f45, 0x8a6a48][Math.floor(r() * 5)]), GRAIN.pion, 0, 1.1, 0, 2.2, 0.25, 0.08);
      const s = at(d, 0, 0.55); trim.box(s[0], g + 0.02, s[2], 1.7, 0.28, 1.1, yaw, [0.42, 0.4, 0.37], GRAIN.tynk); const k = at(d, 0, 0.5); trim.box(k[0], g + tall + 0.12, k[2], 1.8, 0.1, 1, yaw, [0.3, 0.3, 0.31], 0);
      if (tall > 2.4) extra(d - 0.4, d + 0.4, g + tall - 0.62, g + tall - 0.22, [0.06, 0.08, 0.1], 0, 0, 0, 0, 0, 0.8, 0.1); // naświetle
    }
    if (kind === 0 && levels >= 4 && L > 9 && r() < 0.8) { const c = rgb([0xd8d2c4, 0xb7c4c9, 0xd9b48f, 0xa9b88f][q.id % 4]); for (let i = 1 + Math.floor(r() * 2); i < cols - 1; i += 3) for (let f = 1; f < levels; f++) { const y = g + plinth + f * floor, m = at((i + 0.5) * w, 0, 0.55); sheet.box(m[0], y - 0.02, m[2], Math.min(3, w * 1.25), 0.14, 1.1, yaw, [0.45, 0.44, 0.42], 0); const e = at((i + 0.5) * w, 0, 1.07); sheet.box(e[0], y + 0.5, e[2], Math.min(3, w * 1.25), 0.9, 0.06, yaw, c, 0); } }
  }
  #lid(sheet, loops, y, color, kind = GRAIN.tynk) {
    const ring = loops.map(l => l.p.map(([x, z]) => new THREE.Vector2(x, -z))), all = ring.flat(), id = all.map(v => sheet.v(v.x, y, -v.y, 0, 1, 0, color, 0.03, v.x, 3, kind)); for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(ring[0], ring.slice(1))) sheet.tri(id[a], id[b], id[c]);
  }
  /** Części budowli opisane na mapie osobno: stopnie kopuły Hali Stulecia, wieże kościołów, wykusze. */
  #part(sheet, { g, low, top, rise, type, p }) {
    if (type > 7) { this.#pergola(sheet, { g, low, top, type, p }); return; }
    const line = flatArea(p.flat()) > 0 ? [...p].reverse() : p, n = line.length, y0 = g + (low > 0.3 ? low : -0.8), y1 = g + top, red = type === 4 || type === 7, body = rgb(red ? 0xba7a5e : type === 5 ? 0xe9dcae : type === 6 ? 0x8d8f8a : type === 3 ? 0xd9cdb8 : 0xcfc2a4), cap = rgb(type === 2 ? 0x74a892 : type === 3 ? 0x74503d : type === 7 ? 0x4a4642 : type === 4 ? 0x77756f : 0xa9a598), tall = top - Math.max(0, low); let cx = 0, cz = 0; for (const [x, z] of line) { cx += x / n; cz += z / n; }
    // Płaszczyzny od zewnątrz: obrys biegnie przeciwnie do zegara, gdy północ jest u góry.
    if (tall > 0.05) for (let i = 0; i < n; i++) { const a = line[i], b = line[(i + 1) % n], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 0.05) continue; const nx = -(b[1] - a[1]) / L, nz = (b[0] - a[0]) / L, cols = Math.max(1, Math.round(L / 1.7)), glass = tall > 1.4 && L > 1.2 && (type < 3 || type === 6); sheet.wall([a[0], y0, a[1]], [b[0], y0, b[1]], [b[0], y1, b[1]], [a[0], y1, a[1]], nx, 0, nz, body, 0.05, glass ? GRAIN.biuro : red ? GRAIN.cegielka : GRAIN.tynk, 0, glass ? cols : L, glass ? 0 : 2, glass ? Math.max(1, Math.round(tall / 3.6)) : 2 + tall); }
    if (type === 4 || type === 7) this.#sacred(sheet, line, { g, top, tall, type, y1, cx, cz, rise }); if (type === 5 && low > 0.3) { this.#lid(sheet, [{ p: [...line].reverse() }], y0, body); if (low > 7.5) this.#zoo(sheet, line, y1); }
    if (rise < 0.4) { this.#lid(sheet, [{ p: line }], y1, cap); return; }
    const rows = type === 1 ? 6 : 1; let ring = line.map(([x, z]) => [x, z]);
    for (let k = 1; k <= rows; k++) { const a = (k / rows) * PI / 2, f = rows > 1 ? Math.cos(a) : 0, h = rows > 1 ? Math.sin(a) : 1, h0 = rows > 1 ? Math.sin(((k - 1) / rows) * PI / 2) : 0, next = line.map(([x, z]) => [lerp(cx, x, f), lerp(cz, z, f)]); for (let i = 0; i < n; i++) { const j = (i + 1) % n, A = [ring[i][0], y1 + rise * h0, ring[i][1]], B = [ring[j][0], y1 + rise * h0, ring[j][1]], C = [next[j][0], y1 + rise * h, next[j][1]], D = [next[i][0], y1 + rise * h, next[i][1]], ex = B[0] - A[0], ez = B[2] - A[2], fx = D[0] - A[0], fy = D[1] - A[1], fz = D[2] - A[2]; let nx = -ez * fy, ny = ez * fx - ex * fz, nz = ex * fy; const L = Math.hypot(nx, ny, nz) || 1; sheet.wall(A, B, C, D, nx / L, ny / L, nz / L, cap, 0.12, GRAIN.tynk, 0, 2, 2, 4); } ring = next; }
  }
  /** Pergola przy Hali Stulecia: cokoły, okrągłe słupy i belki porośnięte winoroślą. */
  #pergola(sheet, { g, low, top, type, p }) {
    const stone = rgb(0xc9c0ac);
    if (type === 8) { const [x, z] = p[0], n = 8, y0 = g + 0.5, y1 = g + top + 0.02, ivy = hash(`${Math.round(x * 10)}/${Math.round(z * 10)}`) % 5, c = ivy < 2 ? rgb(0x587f38) : stone, R = ivy < 2 ? 0.4 : 0.31; let last = null; for (let i = 0; i <= n; i++) { const a = (i / n) * 2 * PI, C = Math.cos(a), S = Math.sin(a), now = [sheet.v(x + C * R, y0, z + S * R, C, 0, S, c.map(v => v * 0.8), 0.03, i * 0.25, 0, ivy < 2 ? GRAIN.gaszcz : GRAIN.tynk), sheet.v(x + C * R * 0.92, y1, z + S * R * 0.92, C, 0, S, c, 0.03, i * 0.25, top, ivy < 2 ? GRAIN.gaszcz : GRAIN.tynk)]; if (last) sheet.quad(now[0], last[0], last[1], now[1]); last = now; } return; }
    const line = flatArea(p.flat()) > 0 ? [...p].reverse() : p, y0 = g + (type === 9 ? -0.4 : low), y1 = g + (type === 9 ? top : low + 0.42), side = (a, b, h0, h1, c, out, kind) => { const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / L, nz = (b[0] - a[0]) / L, P = (q, y) => [q[0] + nx * out, y, q[1] + nz * out]; sheet.wall(P(a, h0), P(b, h0), P(b, h1), P(a, h1), nx, 0, nz, c, 0.03, kind, a[0] + a[1], a[0] + a[1] + L, h0, h1); };
    for (let i = 0; i < line.length; i++) { const a = line[i], b = line[(i + 1) % line.length]; side(a, b, y0, y1, stone, 0, GRAIN.tynk); if (type === 10) { const L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(L / 1.1)); for (let k = 0; k < n; k++) { const A = [lerp(a[0], b[0], k / n), lerp(a[1], b[1], k / n)], B = [lerp(a[0], b[0], (k + 1) / n), lerp(a[1], b[1], (k + 1) / n)], h = hash(`${Math.round(A[0] * 9)}/${Math.round(A[1] * 9)}`) % 100 / 100; side(A, B, y1 - 0.15 - h * h * 1.3, g + top + 0.1 + h * 0.25, IVY[Math.floor(h * 97) % 3], 0.16, GRAIN.gaszcz); side(B, A, y1 - 0.15 - h * h * 1.3, g + top + 0.1 + h * 0.25, IVY[1].map(v => v * 0.6), -0.16, GRAIN.gaszcz); } } }
    this.#lid(sheet, [{ p: line }], type === 9 ? y1 : g + top, type === 9 ? stone : IVY[0], type === 9 ? GRAIN.tynk : GRAIN.gaszcz); if (type === 10) this.#lid(sheet, [{ p: [...line].reverse() }], y0, stone.map(v => v * 0.55));
  }
  /** Okna, zegar i gzyms ceglanych kościołów: Gustawa Adolfa i Świętej Rodziny. */
  #sacred(sheet, line, { g, top, tall, type, y1, cx, cz, rise }) {
    const n = line.length, dark = [0.045, 0.055, 0.07], gold = rgb(0xd9b765), stone = rgb(0x8c8a84);
    for (let i = 0; i < n; i++) {
      const a = line[i], b = line[(i + 1) % n], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 4) continue; const ux = (b[0] - a[0]) / L, uz = (b[1] - a[1]) / L, nx = -uz, nz = ux, at = (d, y, out) => [a[0] + ux * d + nx * out, g + y, a[1] + uz * d + nz * out], pane = (d, w, h0, h1, c, out = 0.05, gloss = 0.5) => sheet.wall(at(d - w / 2, h0, out), at(d + w / 2, h0, out), at(d + w / 2, h1, out), at(d - w / 2, h1, out), nx, 0, nz, c, gloss, 0, 0, 0, 0, 0);
      pane(L / 2, L + 0.2, top - 0.35, top, stone, 0.1, 0.05);
      if (type === 7) { // wieża z dzwonnicą i złotą tarczą zegara
        for (let k = -1; k <= 1; k++) pane(L / 2 + k * L * 0.24, L * 0.13, top - 4.6, top - 1.6, dark, 0.06, 0.1); const m = top - 7.2, R = L * 0.19;
        for (let k = 0; k < 12; k++) { const w = (k * PI) / 6, x = L / 2 + Math.sin(w) * R, y = m + Math.cos(w) * R; pane(x, k % 3 ? 0.18 : 0.3, y - 0.2, y + 0.2, gold, 0.07); } pane(L / 2, 0.18, m, m + R * 0.8, gold, 0.08); sheet.wall(at(L / 2, m - 0.06, 0.09), at(L / 2 + R * 0.55, m + R * 0.22, 0.09), at(L / 2 + R * 0.55, m + R * 0.22 + 0.13, 0.09), at(L / 2, m + 0.07, 0.09), nx, 0, nz, gold, 0.5, 0, 0, 0, 0, 0);
      } else if (tall > 20) for (const k of [-0.16, 0.16]) pane(L / 2 + k * L, 0.6, top - 8, top - 5, dark);
      else if (tall > 8) for (let d = 2.4; d < L - 1.6; d += 3.4) pane(d, 1, top - 5.2, top - 2, dark);
    }
    if (type === 7) for (const [w, h, y] of [[0.12, 1.7, 0.8], [0.8, 0.12, 1.05]]) sheet.box(cx, y1 + rise + y, cz, w, h, 0.12, 0.6, stone, 0, 0.5);
  }
  /** Zielony napis nad główną bramą zoo, czytelny od strony ulicy. */
  #zoo(sheet, line, y) {
    let k = 0, far = 0; line.forEach((a, i) => { const b = line[(i + 1) % line.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / L, uz = (b[1] - a[1]) / L, x = (a[0] + b[0]) / 2, z = (a[1] + b[1]) / 2, o = this.P.near(x - uz * 2, z + ux * 2, 3, null, NEAR), back = this.P.near(x + uz * 2, z - ux * 2, 3, null, NEAR2); if (L > far && o && back && o.d < back.d) { far = L; k = i; } });
    const a = line[k], b = line[(k + 1) % line.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / L, uz = (b[1] - a[1]) / L, c = rgb(0x2f8a62), at = (e, h) => [a[0] + ux * (L / 2 + e) + uz * 1.2, y + 0.15 + h, a[1] + uz * (L / 2 + e) - ux * 1.2], both = q => { sheet.wall(...q, -uz, 0, ux, c, 0.3, 0, 0, 0, 0, 0); sheet.wall(q[1], q[0], q[3], q[2], uz, 0, -ux, c, 0.3, 0, 0, 0, 0, 0); };
    for (const q of [[[-2.6, 0], [-1, 0], [-1, 0.4], [-2.6, 0.4]], [[-2.6, 1.6], [-1, 1.6], [-1, 2], [-2.6, 2]], [[-2.6, 0.4], [-2.05, 0.4], [-1, 1.6], [-1.55, 1.6]]]) both(q.map(v => at(...v)));
    for (const m of [0.1, 2.1]) for (let i = 0; i < 10; i++) { const p = (j, r) => at(m + Math.cos((j * PI) / 5) * r * 0.85, 1 + Math.sin((j * PI) / 5) * r); both([p(i, 0.6), p(i, 1), p(i + 1, 1), p(i + 1, 0.6)]); }
  }
  #shed(sheet, { g, tall, p }) {
    const line = flatArea(p.flat()) > 0 ? [...p].reverse() : p, y = g + tall, c = rgb(0x8f979c); this.#lid(sheet, [{ p: line }], y, c); this.#lid(sheet, [{ p: [...line].reverse() }], y - 0.18, rgb(0xc9c5bc));
    for (let i = 0; i < line.length; i++) { const a = line[i], b = line[(i + 1) % line.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / L, nz = (b[0] - a[0]) / L; sheet.wall([a[0], y - 0.18, a[1]], [b[0], y - 0.18, b[1]], [b[0], y, b[1]], [a[0], y, a[1]], nx, 0, nz, c, 0.2, 0, 0, 0, 0, 0); if (L > 1) sheet.box(a[0] - nx * 0.2, g + tall / 2 - 0.1, a[1] - nz * 0.2, 0.14, tall, 0.14, 0, rgb(0x6d7276), 0); }
  }
  /** Maszt z biało-czerwoną flagą albo pomnik na cokole. */
  #post(sheet, { kind, x, z, plates }) {
    if (kind === 20) { // słupek z tabliczkami: każda leży wzdłuż swojej ulicy, więc nazwę bocznej widać z jezdni
      const y = this.P.height(x, z), pole = rgb(0x24407a); sheet.box(x, y + 1.5, z, 0.075, 3.05, 0.075, 0, pole, 0, 0.4);
      plates.forEach(({ i, h }, k) => { const [u0, u1, v0, v1] = plateCell(i), ux = Math.cos(h), uz = Math.sin(h), Y = y + 2.88 - k * 0.37, W = 1.16, T = 0.29, X = x + ux * (W / 2 + 0.05), Z = z + uz * (W / 2 + 0.05); sheet.box(X, Y, Z, W + 0.03, T + 0.03, 0.025, -h, pole, 0, 0.2); for (const s of [1, -1]) { const nx = -uz * s, nz = ux * s, at = (e, v) => [X + ux * e * s * W / 2 + nx * 0.02, Y + (v * T) / 2, Z + uz * e * s * W / 2 + nz * 0.02]; sheet.wall(at(-1, -1), at(1, -1), at(1, 1), at(-1, 1), nx, 0, nz, [1, 1, 1], 0.2, GRAIN.napis, u0, u1, v0, v1); } }); return;
    }
    const o = this.P.near(x, z, 3, null, NEAR), apart = o ? this.P.half(o.s) + 1.9 : 0; if (kind !== 12 && o && o.d < apart) [x, z] = this.#side(o.s, (o.w < 0 ? -1 : 1) * apart);
    const y = this.P.height(x, z), yaw = o ? -o.h + (o.w < 0 ? PI : 0) : 0;
    if (kind === 12) { sheet.box(x, y + 4.5, z, 0.1, 9, 0.1, 0, rgb(0xd5d8da), 0, 0.4); for (const [h, c] of [[8.45, 0xf2f1ec], [7.85, 0xc8313c]]) sheet.box(x + 0.85, y + h, z, 1.6, 0.6, 0.03, 0, rgb(c), 0); }
    else for (const [h, w, d, up, c] of [[0.36, 3, 2.4, 0.1, 0x9d968a], [0.5, 2, 1.5, 0.45, 0xb3aa9b], [2.1, 1.1, 0.7, 1.7, 0x8c8478], [0.18, 1.3, 0.9, 2.82, 0xb3aa9b]]) sheet.box(x, y + up, z, w, h, d, yaw, rgb(c), GRAIN.mur); this.solid.add(x, z, kind === 12 ? 0.3 : 1.6);
  }
  /** Żywopłot z bliska: zaokrąglony z góry, trochę nierówny, u dołu ciemniejszy. */
  #hedge(sheet, a, b, tall, L) {
    const n = Math.max(1, Math.round(L / 1.7)), ux = (b[0] - a[0]) / L, uz = (b[1] - a[1]) / L, nx = -uz, nz = ux, id = hash(`${Math.round(a[0])}/${Math.round(b[1])}`), c = rgb([0x5c8a3c, 0x6a8f42, 0x527d38, 0x77934a][id % 4]), form = [[-0.36, 0, 0.5, -1, 0.1], [-0.42, 0.74, 0.92, -0.9, 0.5], [-0.24, 1, 1.12, -0.35, 1], [0.24, 1, 1.12, 0.35, 1], [0.42, 0.74, 0.92, 0.9, 0.5], [0.36, 0, 0.5, 1, 0.1]]; let last = null;
    for (let i = 0; i <= n; i++) {
      const d = (i * L) / n, x = a[0] + ux * d, z = a[1] + uz * d, g = this.P.height(x, z), end = i === 0 || i === n ? 0.9 : 1, row = form.map(([w, h, k, sn, up], j) => { const j1 = noise2(x * 0.9 + j * 3.1, z * 0.9, 5) * 0.07, W = w * end + (h ? j1 : 0), H = h * tall * (0.95 + 0.05 * end) + (h ? noise2(x * 0.7, z * 0.7 + j, 9) * 0.07 : -0.1); return [x + nx * W, g + H, z + nz * W, nx * sn, up, nz * sn, c.map(v => v * k), 0, d, W + H, GRAIN.gaszcz]; });
      const now = row.map(v => sheet.v(...v)); if (last) for (let j = 0; j < 5; j++) sheet.quad(last[j], last[j + 1], now[j + 1], now[j]);
      if (i === 0 || i === n) { const s = i ? 1 : -1, cap = row.map(v => sheet.v(v[0], v[1], v[2], ux * s, 0.2, uz * s, v[6], 0, v[9], v[1] - g, GRAIN.gaszcz)); for (let j = 1; j < 5; j++) if (s > 0) sheet.tri(cap[0], cap[j], cap[j + 1]); else sheet.tri(cap[0], cap[j + 1], cap[j]); } last = now;
    }
  }
  /** Ogrodzenie z paneli, przycięty żywopłot, murek albo niski płotek ze sztachet. */
  #bar(sheet, { kind, tall, a, b }) {
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 0.3) return; const yaw = -Math.atan2(b[1] - a[1], b[0] - a[0]), n = kind === 1 || kind === 4 ? Math.max(1, Math.round(L / 2.5)) : Math.max(1, Math.ceil(L / 12)), y = (x, z) => this.P.height(x, z), o = this.P.near((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 2, null, NEAR); if (o && o.d < this.P.half(o.s) + 0.3) return;
    if (kind === 1 && (!o || o.d > 60)) return; if (kind === 2 && o?.d < 60) { this.#hedge(sheet, a, b, tall, L); return; }
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n, x = lerp(a[0], b[0], t), z = lerp(a[1], b[1], t), w = L / n, g = y(x, z);
      if (kind === 2) sheet.box(x, g + tall / 2 - 0.1, z, w, tall + 0.2, 0.75, yaw, rgb(0x5c8a3c), GRAIN.gaszcz, -0.4); else if (kind === 3) sheet.box(x, g + tall / 2 - 0.2, z, w, tall + 0.4, 0.28, yaw, rgb(0xb9ae9c), GRAIN.mur);
      else if (kind === 4) { const c = rgb([0x6b4a33, 0x3f5a45, 0x8a7a66, 0x4c4f50][hash(`${Math.round(a[0])}`) % 4]); sheet.box(x, g + tall / 2 + 0.08, z, w - 0.06, tall - 0.1, 0.035, yaw, c, GRAIN.pion); const px = lerp(a[0], b[0], i / n), pz = lerp(a[1], b[1], i / n); sheet.box(px, y(px, pz) + tall / 2, pz, 0.09, tall + 0.12, 0.09, yaw, c.map(v => v * 0.8), 0); }
      else { const c = rgb(0x4d5a50); for (const h of [tall - 0.08, tall * 0.55, 0.16]) sheet.box(x, g + h, z, w, 0.05, 0.05, yaw, c, 0); sheet.box(lerp(a[0], b[0], i / n), y(lerp(a[0], b[0], i / n), lerp(a[1], b[1], i / n)) + tall / 2, lerp(a[1], b[1], i / n), 0.07, tall, 0.07, yaw, c, 0); }
    }
  }
  /** Kładka nad ulicą: pomost, poręcze i podpory na końcach. */
  #bridge(sheet, { up, wide, p }) {
    const c = rgb(0x9fa6a8), dark = rgb(0x44606e); let total = 0; const legs = [], base = Math.max(...p.map(([x, z]) => this.P.height(x, z))) + up;
    for (let i = 0; i < p.length - 1; i++) { const [x0, z0] = p[i], [x1, z1] = p[i + 1], L = Math.hypot(x1 - x0, z1 - z0); if (L < 0.1) continue; const yaw = -Math.atan2(z1 - z0, x1 - x0), x = (x0 + x1) / 2, z = (z0 + z1) / 2, nx = -(z1 - z0) / L, nz = (x1 - x0) / L; sheet.box(x, base - 0.35, z, L + 0.1, 0.5, wide, yaw, c, GRAIN.tynk); for (const o of [-1, 1]) for (const h of [0.35, 0.7, 1.08]) sheet.box(x + nx * o * (wide / 2 - 0.05), base + h, z + nz * o * (wide / 2 - 0.05), L, 0.06, 0.06, yaw, dark, 0, 0.3); for (let d = 1; d < L; d += 2) for (const o of [-1, 1]) sheet.box(lerp(x0, x1, d / L) + nx * o * (wide / 2 - 0.05), base + 0.5, lerp(z0, z1, d / L) + nz * o * (wide / 2 - 0.05), 0.07, 1.15, 0.07, yaw, dark, 0, 0.3); total += L; }
    for (const [x, z] of [p[0], p.at(-1)]) { const o = this.P.near(x, z, 2, null, NEAR); if (!o || o.d > this.P.half(o.s) + 1) legs.push([x, z]); }
    for (const [x, z] of legs) { const y = this.P.height(x, z), h = base - 0.6 - y; sheet.box(x, y + h / 2 - 0.3, z, 0.9, h + 0.6, Math.min(2.2, wide), 0, rgb(0xaaa59b), GRAIN.tynk); }
  }

  // ---------- drzewa, auta, latarnie ----------
  /** Jaka część nieba nad tym miejscem to korony, od 0 do 1. Pod drzewami trawa jest ciemniejsza. */
  #cover(x, z) { const g = this.P.grid, fx = clamp((x - g.x) / G, 0, g.nx - 1.001), fz = clamp((z - g.z) / G, 0, g.nz - 1.001), i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j, o = j * g.nx + i, S = this.shade; return Math.min(1, lerp(lerp(S[o], S[o + 1], u), lerp(S[o + g.nx], S[o + g.nx + 1], u), v)); }
  /** Czy rzecz zmieści się tu bez wchodzenia w inną. Jeśli tak, zajmuje to miejsce. */
  #free(kind, x, z, yaw = 0, wide = 1, tall = wide, gap = 0.05) { if (this.crash.hit(kind, x, z, yaw, wide, wide, tall, gap, 0.05)) return false; this.crash.add(kind, x, z, yaw, wide, wide, tall); return true; }
  #plant(ink) {
    this.crash = new Colliders(); { const q = {}; for (const { kind, n, matrix: m } of this.herds) for (let i = 0; i < n; i++) { const e = i * 16, x = m[e + 12], z = m[e + 14], wide = Math.hypot(m[e], m[e + 2]); if (this.P.near(x, z, 1, null, q) && q.d < 32) this.crash.add(kind, x, z, Math.atan2(-m[e + 2], m[e]), wide, wide, Math.hypot(m[e + 4], m[e + 5], m[e + 6])); } }
    const g = this.P.grid, shade = this.shade = new Float32Array(g.nx * g.nz);
    const { P } = this, q = {}, lists = {}, reeds = [], add = (kind, x, z, h, wide = 1) => { const r = rng(hash(`${Math.round(x * 10)}/${Math.round(z * 10)}`)), [tall, ...tints] = TREES[kind], s = h / tall, yaw = r() * 6.283, w = s * wide * (0.9 + r() * 0.16); if (q.d < 32 && kind !== 'bush' && !this.#free(kind, x, z, yaw, w, s)) return; this.solid.add(x, z, 0.5); (lists[kind] ??= []).push([x, P.height(x, z) - 0.05, z, yaw, w, s, rgb(tints[Math.floor(r() * tints.length)], 0.88 + r() * 0.22)]); };
    while (ink.more) {
      const [x, z] = ink.pt(), v = ink.num(), h = Math.abs(v) / 2; if (h === 0.5) { const y = P.ground(x, z), r = rng(hash(`${x}/${z}`)), yaw = r() * 6.28, wide = 0.9 + r() * 0.5, tall = 0.8 + r() * 0.5; if (P.near(x, z, 1, null, q) && q.d < 32 && !this.#free('trzcina', x, z, yaw, wide, tall)) continue; reeds.push([x, y - 0.1, z, yaw, wide, tall, rgb([0x8fa65a, 0xa3a860, 0x7f9a52, 0xb5a873][Math.floor(r() * 4)], 0.9 + r() * 0.2)]); continue; } if (h < 1.5 || this.glade.hit(x, z, 0) || P.water(x, z) > P.ground(x, z) + 0.15) continue;
      if (!P.near(x, z, 1, null, q)) q.d = 99; if (q.d < P.half(q.s) + 1.1) continue;
      const pick = (Math.imul(Math.round(x * 10), 73856093) ^ Math.imul(Math.round(z * 10), 19349663)) >>> 0, a = (pick % 997) / 997;
      { const fx = (x - g.x) / G, fz = (z - g.z) / G, i = Math.floor(fx), j = Math.floor(fz), A = (PI * (h * 0.3) ** 2) / (G * G); if (i >= 0 && j >= 0 && i < g.nx - 1 && j < g.nz - 1) for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]]) shade[(j + b) * g.nx + i + a] += A * Math.abs(1 - a - fx + i) * Math.abs(1 - b - fz + j); }
      if (v < 0) add(a < 0.72 || h < 8 ? 'spruce' : 'pine', x, z, h, h > 13 ? 0.72 : 0.95); else if (h < 3.2) add('bush', x, z, h * 0.8, 0.8); else if (h < 9.5) add(a < 0.72 ? 'roundTree' : 'birch', x, z, h, a < 0.72 ? 0.95 : 1.15); else if (a < 0.1 && h < 17) add('birch', x, z, h, 1); else add('lipa', x, z, h, clamp(1.2 - h * 0.016, 0.72, 1));
    }
    if (reeds.length) this.herds.push(new Herd(this.group, 'trzcina', reeds, { mats: this.world.mats, far: 170 }));
    for (const kind in lists) this.herds.push(new Herd(this.group, kind, lists[kind], { tree: true, mats: this.world.mats, distant: distant(kind) }));
  }
  /** Płoty, murki i żywopłoty z mapy też są przeszkodą: auto ani latarnia w nich nie stanie. */
  #fences() {
    const { P } = this, q = {}; for (const t of this.tiles.values()) for (const { a, b } of t.bars) { const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]))); for (let k = 0; k <= n; k++) { const x = lerp(a[0], b[0], k / n), z = lerp(a[1], b[1], k / n); if (P.near(x, z, 1, null, q) && q.d < 30 && q.d > P.half(q.s) + 0.3) this.solid.add(x, z, 0.15); } }
  }
  /** Słupy co 34 m po zewnętrznej stronie toru i przewód nad jego osią. */
  #wires() {
    const { P } = this, track = solid(), q = {}, masts = [], iron = rgb(0x23282a);
    for (const p of this.rails) for (let i = 0; i < p.length - 1; i++) { const n = Math.ceil(Math.hypot(p[i + 1][0] - p[i][0], p[i + 1][1] - p[i][1])); for (let k = 0; k < n; k++) track.add(lerp(p[i][0], p[i + 1][0], k / n), lerp(p[i][1], p[i + 1][1], k / n), 0); }
    for (const c of this.chains) {
      for (let d = 12; d < c.long - 4; d += 34) place: for (const k of [0, 3, -3, 6, -6, 9, -9, 12]) for (const wide of [1, 1.25]) for (const side of [1, -1]) {
        if (d + k < 1 || d + k > c.long - 1) continue; const [x0, z0] = along(c, d + k - 1), [x1, z1] = along(c, d + k + 1), h = Math.atan2(z1 - z0, x1 - x0), off = side * MAST.off * wide, x = (x0 + x1) / 2 - Math.sin(h) * off, z = (z0 + z1) / 2 + Math.cos(h) * off, yaw = -h + (side < 0 ? PI : 0);
        if (track.hit(x, z, 2.1) || this.solid.hit(x, z, 0.25) || this.drive.hit(x, z, 0.5) || this.paved.hit(x, z, 0.1) || (P.near(x, z, 1, null, q) && q.d < P.half(q.s) + 0.8) || !this.#free('slupTrakcyjny', x, z, yaw, wide, 1)) continue;
        masts.push([x, P.height(x, z), z, yaw, wide, 1, [1, 1, 1]]); this.solid.add(x, z, 0.3); break place;
      }
      // Przewód: trójkątny pręt, żeby było go widać także od spodu.
      for (let from = 0; from < c.long; from += 160) {
        const sheet = new Sheet(true), to = Math.min(c.long, from + 160), n = Math.ceil((to - from) / 8); let last = null;
        for (let i = 0; i <= n; i++) { const d = lerp(from, to, i / n), [x, z] = along(c, d), [a, b] = along(c, d + 0.7), [e, f] = along(c, d - 0.7), h = Math.atan2(b - f, a - e), nx = -Math.sin(h), nz = Math.cos(h), y = P.height(x, z) + MAST.wire, now = [[-0.022, 0.018, -1, 0.5], [0.022, 0.018, 1, 0.5], [0, -0.022, 0, -1]].map(([w, u, s, v]) => sheet.v(x + nx * w, y + u, z + nz * w, nx * s, v, nz * s, iron, 0.3)); if (last) for (const [j, k] of [[0, 1], [1, 2], [2, 0]]) sheet.quad(last[j], last[k], now[k], now[j]); last = now; }
        const m = sheet.mesh(this.world.mats.prop); if (m) { m.userData.view = 110; this.#keep(m); }
      }
    }
    if (masts.length) this.herds.push(new Herd(this.group, 'slupTrakcyjny', masts, { mats: this.world.mats, cast: true, far: 260 }));
  }
  /** Tabliczki z nazwami na narożnikach i znaki przy przejściach. */
  #corners(home) {
    const { P } = this, D = P.data, names = [...new Set([...Object.values(D.names ?? {}), ...(D.corners ?? []).map(c => c[0])])].slice(0, 60), q = {}, signs = []; this.plates = platesTexture(names, this.world.signs?.get('wroclaw'));
    const clear = (x, z, r) => !this.solid.hit(x, z, r) && !this.drive.hit(x, z, r) && (!P.near(x, z, 1, null, NEAR2) || NEAR2.d > P.half(NEAR2.s) + 0.6);
    for (const [name, x, z, h, wide] of D.corners ?? []) {
      if (!P.near(x, z, 1, null, q)) continue; const s0 = q.s, qh = q.h, side = Math.sin(h - qh) > 0 ? 1 : -1, own = names.indexOf(D.names[P.street(s0).name]), i = names.indexOf(name); if (i < 0 || own < 0) continue;
      find: for (const k of [2.4, -2.4, 3.6, -3.6, 5, -5, 7, -7]) for (const w of [1, 1.8]) { const s = s0 + k + Math.sign(k) * (wide / 2 / Math.max(0.5, Math.abs(Math.sin(h - qh)))), [a, b] = this.#side(s, side * (P.half(s) + w)); if (!clear(a, b, 0.3)) continue; const back = Math.sign(k); home(a, b).posts.push({ kind: 20, x: a, z: b, plates: [{ i, h }, { i: own, h: qh + (back > 0 ? 0 : PI) }].filter((v, n, all) => n === 0 || v.i !== all[0].i) }); this.solid.add(a, b, 0.25); break find; }
    }
    for (const s0 of this.cross) for (const side of [1, -1]) for (const k of [2.5, 3.2, 2, 4]) { const s = s0 - side * k, [x, z] = this.#side(s, side * (P.half(s) + 0.75)); if (!clear(x, z, 0.25)) continue; P.near(x, z, 1, s, q); const yaw = -q.h + (side < 0 ? PI : 0); if (!this.#free('znakPrzejscia', x, z, yaw)) continue; signs.push([x, P.height(x, z), z, yaw, 1, 1, [1, 1, 1]]); this.solid.add(x, z, 0.25); break; }
    if (signs.length) this.herds.push(new Herd(this.group, 'znakPrzejscia', signs, { mats: this.world.mats, cast: true, far: 150 }));
  }
  /** Ogródki między domem a chodnikiem: żywopłot, płotek albo krzewy i ścieżka do drzwi. Domy i chodniki są z mapy, a zieleń przy ścianach jest wymyślona na wzór zdjęć osiedla. */
  #gardens(put, home) {
    const { P } = this, q = {}, bushes = [], bins = [], later = [], slab = rgb(0xb3aca0), walls = solid(); for (const h of this.houses) if (h.far < 70) for (const { p } of h.loops) p.forEach((a, i) => { const b = p[(i + 1) % p.length], n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1])); for (let k = 0; k < n; k++) walls.add(lerp(a[0], b[0], k / n), lerp(a[1], b[1], k / n), 0); });
    for (const h of this.houses) {
      if (h.far > 46 || h.kind !== 0 || h.levels > 5) continue;
      const r = rng(hash(`ogród/${h.id}`)), style = r() * 10, tall = 0.95 + r() * 0.45, kind = style < 5.5 ? 2 : style < 8 ? 4 : 0, lots = this.lots.filter(l => l.p.some(([x, z]) => Math.hypot(x - h.x, z - h.z) < 60)).map(l => [l]);
      const shut = (x, z) => this.paved.hit(x, z, 0.15) || this.drive.hit(x, z, 0.35) || (P.near(x, z, 1, null, q) && q.d < P.half(q.s) + (this.bay[Math.sign(q.w) || 1][Math.round(q.s) % this.bay[1].length] ? BAY : 0) + 0.9) || lots.some(l => inside(x, z, l));
      h.loops.forEach(({ p }, ring) => p.forEach((a, i) => {
        const n = p.length, b = p[(i + 1) % n], c = p[(i + 2) % n], o = p[(i + n - 1) % n], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 4.4) return; const doors = this.#doors(h, ring, i); if (!doors.facing) return;
        const ux = (b[0] - a[0]) / L, uz = (b[1] - a[1]) / L, nx = -uz, nz = ux, at = (d, k) => [a[0] + ux * d + nx * k, a[1] + uz * d + nz * k], free = d => { let k = 1.2; while (k < 6.6 && !shut(...at(d, k)) && !(k > 1.6 && walls.hit(...at(d, k), 0.7))) k += 0.3; return k; };
        const deep = []; for (let d = 0.5; d < L; d += 1.4) deep.push(free(d)); const D = Math.min(5.2, [...deep].sort((x, y) => x - y)[Math.floor(deep.length * 0.1)] - 0.75);
        for (const d of doors) { const k = free(d); put(8.6, this.#strip([at(d, 0.4), at(d, k < 6.5 ? k + 0.5 : 4)], 1.25), slab, 2); }
        if (D < 1.3) return;
        const out = (v, w) => ((w[0] - v[0]) * nx + (w[1] - v[1]) * nz) / (Math.hypot(w[0] - v[0], w[1] - v[1]) || 1), from = out(o, a) < -0.3 ? D + 0.3 : 0, to = L - (out(b, c) > 0.3 ? D + 0.3 : 0), gate = d => doors.some(v => Math.abs(v - d) < 1.05);
        const run = (P0, P1, len) => { let start = null; const n = Math.max(1, Math.round(len / 0.8)), spot = k => [lerp(P0[0], P1[0], k / n), lerp(P0[1], P1[1], k / n)]; for (let k = 0; k <= n; k++) { const [x, z] = spot(k), ok = k < n && !this.solid.hit(x, z, 0.3) && !this.solid.hit(...spot(k + 0.5), 0.3) && !shut(x, z) && !(P1.gate && gate(P1.gate(k / n))); if (ok) { start ??= k; later.push([x, z]); } else if (start !== null) { if ((k - start) * (len / n) > 0.7) { const A = spot(start), B = spot(k); home(...A).bars.push({ kind, tall: kind === 4 ? 0.85 : tall, a: A, b: B, garden: true }); } start = null; } } };
        if (kind && to - from > 1) { const end = at(to, D); end.gate = m => lerp(from, to, m); run(at(from, D), end, to - from); if (out(b, c) < -0.3 && D > 1.8) run(at(L, D - 0.45), at(L, 0.9), D - 1.35); if (out(o, a) > 0.3 && D > 1.8) run(at(0, D - 0.45), at(0, 0.9), D - 1.35); }
        for (let d = 0.8 + r(); d < L - 0.6; d += 1.5 + r() * 1.9) { if (r() > (kind ? 0.55 : 0.8) || doors.some(v => Math.abs(v - d) < 1.35)) continue; const k = kind ? lerp(0.85, Math.max(0.9, D - 0.95), r()) : lerp(0.9, D, r()), [x, z] = at(d, k), w = 0.42 + r() * (k > 1.6 ? 0.55 : 0.2); if (this.solid.hit(x, z, 0.35) || shut(x, z)) continue; bushes.push([x, P.height(x, z) - 0.04, z, r() * 6.28, w, w * (0.8 + r() * 0.5), rgb(SHRUB[Math.floor(r() ** 1.35 * SHRUB.length)], 0.9 + r() * 0.2)]); }
        for (const d of doors) if (r() < 0.4 && D > 1.5) for (let k = 0; k < 1 + Math.floor(r() * 2); k++) { const [x, z] = at(d + 1.15 + k * 0.72, D - 0.65), yaw = Math.atan2(-nx, nz) + PI; if (d + 1.6 + k > L || this.solid.hit(x, z, 0.35) || shut(x, z) || !this.#free('kubel', x, z, yaw)) continue; bins.push([x, P.height(x, z) + 0.01, z, yaw, 1, 1, rgb(r.pick(BINS))]); later.push([x, z]); }
      }));
    }
    for (const [x, z] of later) this.solid.add(x, z, 0.35);
    if (bushes.length) this.herds.push(new Herd(this.group, 'bush', bushes, { tree: true, mats: this.world.mats })); if (bins.length) this.herds.push(new Herd(this.group, 'kubel', bins, { mats: this.world.mats, cast: true, far: 90 }));
  }
  /** Miejsca, w których nic nie parkuje: bramy, przejścia, przystanki i wyloty ulic. */
  #busy(s, pad = 7) { const { P } = this, L = P.length, dir = v => { const a = P.on(v - 2), b = P.on(v + 2); return Math.atan2(b[1] - a[1], b[0] - a[0]); }, bend = dir(s + 13) - dir(s - 13); if (Math.abs(Math.atan2(Math.sin(bend), Math.cos(bend))) > 0.55) return true; const d = v => Math.abs((((s - v) % L) + L * 1.5) % L - L / 2); return s < 46 || s > L - 100 || P.sprints.some(([m]) => { const a = P.fromMap(m); return d(a) < 16 || d(a + 200) < 16; }) || this.cross.some(v => d(v) < pad) || this.stops.some(v => d(v) < 16); }
  #park(put) {
    const { P } = this, L = P.length, r = rng(hash(`${P.id}/auta`)), cars = {}, things = {}, q = {}; this.stops = [];
    const thing = (kind, x, z, yaw, scale = 1, color = [1, 1, 1], up = 0.02) => (things[kind] ??= []).push([x, P.height(x, z) + up, z, yaw, scale, scale, color]);
    for (const o of this.spots) {
      const n = P.near(o.x, o.z, 1, null, q), yaw = n ? -q.h + (q.w < 0 ? PI : 0) : 0;
      if (o.kind === 2 || o.kind === 3) {
        // Przystanek: wiata, znak i kosz, przodem do ulicy.
        if (!n || q.d > 26) continue; if (q.d < 14) this.stops.push(q.s); const e = P.half(q.s), w = Math.sign(q.w || 1) * Math.max(q.d + (o.kind === 3 ? 1.9 : 0), e + 2.4), s = [0, 2, -2, 4, -4, 6, -6].map(k => q.s + k).find(s => { const [x, z] = this.#side(s, w); return !this.solid.hit(x, z, 1.6) && this.#free('przystanek', x, z, yaw); }); if (s === undefined) continue;
        const [x, z] = this.#side(s, w); thing('przystanek', x, z, yaw); this.solid.add(x, z, 2.2); const [kx, kz] = this.#side(s + 3.4, w); if (!this.solid.hit(kx, kz, 0.4) && this.#free('kosz', kx, kz, yaw)) { thing('kosz', kx, kz, yaw); this.solid.add(kx, kz, 0.4); }
      } else if (o.kind === 5) { if (n && q.d < P.half(q.s) + 1.15) [o.x, o.z] = this.#side(q.s, (q.w < 0 ? -1 : 1) * (P.half(q.s) + 1.15)); if (!this.solid.hit(o.x, o.z, 0.5) && this.#free('lawka', o.x, o.z, yaw)) { thing('lawka', o.x, o.z, yaw); this.solid.add(o.x, o.z, 0.9); } }
      else if (o.kind === 6 || o.kind === 4 || o.kind === 8) { const [kind, r] = o.kind === 6 ? ['kosz', 0.4] : o.kind === 4 ? ['streetLamp', 0.3] : ['rowery', 1.2]; if ((!n || q.d > P.half(q.s) + r + 0.3) && !this.solid.hit(o.x, o.z, r) && this.#free(kind, o.x, o.z, yaw)) { thing(kind, o.x, o.z, yaw); this.solid.add(o.x, o.z, r); } } else if (o.kind === 9) { thing('krasnal', o.x, o.z, yaw, 1.1); } else if (o.kind === 7 && n && q.d < 12) { const [x, z] = this.#side(q.s - 2, P.half(q.s) + 0.7); if (!this.solid.hit(x, z, 0.3) && this.#free('sygnalizator', x, z, -q.h)) { thing('sygnalizator', x, z, -q.h); this.solid.add(x, z, 0.4); } }
    }
    const car = (x, z, yaw, tidy = 0.05) => {
      let k = r() * 13.6, one = CARS[0]; for (const c of CARS) { one = c; if ((k -= c[1]) < 0) break; } const [kind, , half] = one, cos = Math.cos(yaw), sin = -Math.sin(yaw);
      for (const e of [-half + 0.7, 0, half - 0.7]) if (this.solid.hit(x + cos * e, z + sin * e, 0.95) || (P.near(x + cos * e, z + sin * e, 1, null, NEAR2) && NEAR2.d < P.half(NEAR2.s) + 0.7)) return false;
      yaw += (r() - 0.5) * tidy + (r() < 0.12 ? PI : 0); if (!this.#free(kind, x, z, yaw)) return false;
      for (const e of [-half + 0.9, 0, half - 0.9]) this.solid.add(x + cos * e, z + sin * e, 0.9); (cars[kind] ??= []).push([x, P.height(x, z) + 0.02, z, yaw, 1, 1, rgb(r.pick(PAINT), 0.92 + r() * 0.12)]); return true;
    };
    // Mury i słupy, żeby auto nie stanęło w ścianie.
    for (const h of this.houses) if (h.far < 160) for (const { p } of h.loops) for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length], tight = h.far < 40, n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / (tight ? 0.4 : 1.6)); for (let k = 0; k < n; k++) this.solid.add(lerp(a[0], b[0], k / n), lerp(a[1], b[1], k / n), tight ? 0.2 : 0.8); }
    // Postój wzdłuż ulicy grupami. Gdzie obok jest chodnik, auta stoją na nim, a gdzie trawnik, tam jest brukowana zatoka.
    this.bay = { 1: new Uint8Array(L + 1), [-1]: new Uint8Array(L + 1) };
    for (const side of [1, -1]) for (let s = 50, until = 0, on = false; s < L - 60; s += 5.7 + r() * 0.7) {
      const rate = this.#soft(s) || LIT.has(P.street(s).name) ? 0 : (PARKED[P.street(s).name] ?? [0.3, 0.3])[side > 0 ? 0 : 1]; if (s > until) { until = s + 36 + r() * 30; on = r() < rate * 1.35; }
      if (!on || this.#busy(s) || this.#isOpen(s, side, 4)) continue; const e = P.half(s), [x, z] = this.#side(s, side * (e + 1.06)); if (this.solid.hit(x, z, 0.95) || this.cycle.hit(x, z, 0.8)) continue; // na ścieżce rowerowej nikt nie parkuje
      if (!this.paved.hit(x, z, 0.3)) for (let k = -3; k <= 3; k++) this.bay[side][(Math.round(s) + k) % L] = 1;
      if (r() < 0.76) { P.near(x, z, 1, s, q); car(x, z, -q.h + (side < 0 ? PI : 0)); }
    }
    // Latarnie co 34 m, na zmianę po obu stronach. Obok latarni z mapy, z pętli i tam, gdzie trasa wraca tą samą ulicą, drugich już nie ma.
    const lamps = solid(); for (const [x, , z] of things.streetLamp ?? []) lamps.add(x, z, 0); for (const h of this.herds) if (h.kind === 'streetLamp') for (let i = 0; i < h.n; i++) lamps.add(h.matrix[i * 16 + 12], h.matrix[i * 16 + 14], 0);
    for (let i = 0, s = 12; s < L - 10; s += 34, i++) for (const k of [0, 2, -2, 4, -4, 6, -6, 8]) { const side = i % 2 ? 1 : -1, a = s + k; if (this.#soft(a) && !LIT.has(P.street(a).name)) break; if (this.#isOpen(a, side, 1)) continue; const [x, z] = this.#side(a, side * (P.half(a) + (this.bay[side][Math.round(a)] ? BAY : 0) + 0.7)); if (this.solid.hit(x, z, 0.25) || lamps.hit(x, z, 11)) continue; P.near(x, z, 1, a, q); if (!this.#free('streetLamp', x, z, -q.h + (side < 0 ? PI : 0))) continue; thing('streetLamp', x, z, -q.h + (side < 0 ? PI : 0)); this.solid.add(x, z, 0.3); lamps.add(x, z, 0); break; }
    for (const { p } of this.lots) this.#lot(p, car, r);
    for (const w of this.ways) if (w.code === 0 && w.wide >= 4.5) for (let i = 0; i < w.p.length - 1; i++) { const [x0, z0] = w.p[i], [x1, z1] = w.p[i + 1], len = Math.hypot(x1 - x0, z1 - z0), h = Math.atan2(z1 - z0, x1 - x0), nx = -Math.sin(h), nz = Math.cos(h); for (const side of [1, -1]) for (let d = 4; d < len - 3; d += 5.8 + r()) { const x = lerp(x0, x1, d / len) + nx * side * (w.wide / 2 + 0.7), z = lerp(z0, z1, d / len) + nz * side * (w.wide / 2 + 0.7); if (r() > 0.42 || (P.near(x, z, 1, null, q) && q.d < P.half(q.s) + 7)) continue; car(x, z, -h + (side < 0 ? PI : 0)); } }
    for (const [lists, cast] of [[cars, true], [things, true]]) for (const kind in lists) this.herds.push(new Herd(this.group, kind, lists[kind], { mats: this.world.mats, cast, far: kind === 'streetLamp' ? 330 : lists === cars ? 300 : 170, distant: lists === cars ? distantCar(kind) : null }));
    this.cars = Object.values(cars).reduce((a, b) => a + b.length, 0);
  }
  /** Parking: rzędy aut prostopadle do najdłuższego boku, z przejazdem między nimi. */
  #lot(p, car, r) {
    let L = 0, ux = 1, uz = 0; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length], d = Math.hypot(b[0] - a[0], b[1] - a[1]); if (d > L) { L = d; ux = (b[0] - a[0]) / d; uz = (b[1] - a[1]) / d; } }
    const U = p.map(([x, z]) => x * ux + z * uz), V = p.map(([x, z]) => -x * uz + z * ux), u0 = Math.min(...U), u1 = Math.max(...U), v0 = Math.min(...V), v1 = Math.max(...V), deep = v1 - v0, yaw = -Math.atan2(uz, ux), loop = [{ p }], fits = (x, z) => inside(x, z, loop); if (L < 6 || deep < 2) return;
    const rows = []; if (deep < 4.4) rows.push([v0 + deep / 2, true]); else for (let v = v0 + 2.6, k = 0; v < v1 - 2; v += k++ % 2 ? 5 : 10.6) rows.push([v, false]);
    for (const [v, along] of rows) for (let u = u0 + (along ? 3 : 1.5); u < u1 - 1.4; u += along ? 5.8 : 2.65) { const x = u * ux - v * uz, z = u * uz + v * ux, e = along ? 2.2 : 1.1; if (r() > 0.52 || !fits(x, z) || !fits(x + ux * e, z + uz * e) || !fits(x - ux * e, z - uz * e)) continue; car(x, z, yaw + (along ? 0 : PI / 2 + (r() < 0.5 ? PI : 0)), 0.03); }
  }
  #side(s, w) { const [x, z] = this.P.on(s), [a, b] = this.P.on(s + 0.6), [c, d] = this.P.on(s - 0.6), h = Math.atan2(b - d, a - c); return [x - Math.sin(h) * w, z + Math.cos(h) * w]; }
  /** Kibice przy bramach i ludzie czekający na przystankach. */
  #people(marks) {
    for (const h of this.crowd) h.dispose(); this.crowd = [];
    const { P } = this, lists = {}, here = new Colliders(), r = rng(hash(`${P.id}/ludzie`)), q = {}, KIND = ['fan', 'fan', 'fan2', 'fan3', 'fan4', 'fan4', 'fan5', 'fan6'], SHIRT = [0xe02f3c, 0xffc21a, 0x2e9be6, 0xffffff, 0x1f8a4c, 0xff7fb0, 0xff7f2a, 0x7d4be0];
    const stand = (s, w) => { const [x, z] = this.#side(s, w); if (this.solid.hit(x, z, 0.35) || this.#isOpen(s, Math.sign(w), 0)) return; P.near(x, z, 1, s, q); const kind = r.pick(KIND), yaw = -q.h + (w < 0 ? PI : 0) + (r() - 0.5) * 0.5, wide = 0.94 + r() * 0.12, tall = 0.94 + r() * 0.12; if (this.crash.hit(kind, x, z, yaw, wide, wide, tall, 0.05) || here.hit(kind, x, z, yaw, wide, wide, tall, 0.05)) return; here.add(kind, x, z, yaw, wide, wide, tall); (lists[kind] ??= []).push([x, P.height(x, z) + 0.02, z, yaw, wide, tall, rgb(r.pick(SHIRT))]); };
    for (const m of marks) { const c = CROWD[m.kind]; if (!c) continue; for (let d = c[0]; d < c[1]; d += c[2] * (0.7 + r() * 0.6)) for (const side of [-1, 1]) if (r() < 0.75 && Math.abs(d) > 1.6) stand(m.s + d, side * (P.half(m.s + d) + 1.1 + r() * 1.5)); }
    for (const s of this.stops) for (let i = r.int(0, 3); i > 0; i--) stand(s + r.range(-5, 5), (r() < 0.5 ? -1 : 1) * (P.half(s) + 1.2 + r()));
    for (const kind in lists) this.crowd.push(new Herd(this.group, kind, lists[kind], { mats: this.world.mats, cast: true, far: 300 }));
  }

  /** Odcinki torów połączone w długie ciągi. */
  #link() {
    const left = this.rails.map(p => p.map(q => q)), chains = [], gap = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]), way = (a, b) => Math.atan2(b[1] - a[1], b[0] - a[0]), turn = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
    left.sort((a, b) => b.length - a.length || a[0][0] - b[0][0]);
    while (left.length) {
      let line = left.shift();
      for (const flip of [0, 1]) { if (flip) line = [...line].reverse(); for (;;) { const e = line.at(-1), h = way(line.at(-2), e); let best = 0.7, k = -1, back = false; left.forEach((q, i) => { for (const r of [0, 1]) { const a = r ? q.at(-1) : q[0], b = r ? q.at(-2) : q[1]; if (gap(a, e) < 1.2) { const t = turn(way(a, b), h); if (t < best) { best = t; k = i; back = Boolean(r); } } } }); if (k < 0) break; const [q] = left.splice(k, 1); line = [...line, ...(back ? [...q].reverse() : q).slice(1)]; } }
      const at = [0]; for (let i = 1; i < line.length; i++) at.push(at[i - 1] + gap(line[i], line[i - 1])); if (at.at(-1) > 420) chains.push({ line, at, long: at.at(-1) });
    }
    return chains;
  }
  /** Po każdym długim ciągu torów jedzie kilka tramwajów. */
  #rolling() {
    const { chains } = this, cars = [], { P } = this, q = {}; // miejsca, w których tor przecina naszą jezdnię: tam tramwaj przepuszcza kolarzy
    for (const c of chains) { c.cross = []; for (let d = 0; d < c.long; d += 3) { const [x, z] = along(c, d); if (P.near(x, z, 1, null, q) && q.d < P.half(q.s) + 1.6 && !(c.cross.length && d - c.cross.at(-1)[0] < 24)) c.cross.push([d, x, z]); } for (let d = 60; d < c.long - 30; d += 640) cars.push({ c, d, v: 9 }); }
    const sets = [0, 1, 2].map(level => { const mesh = new THREE.InstancedMesh(modelFor('tramwaj', level), this.world.mats.prop, Math.max(1, cars.length)); mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(Math.max(1, cars.length) * 3), 3); mesh.frustumCulled = false; mesh.castShadow = level < 2; mesh.count = 0; this.group.add(mesh); return { mesh }; });
    return { chains, cars, sets };
  }
  #ride(dt, focus) {
    const { cars, sets } = this.trams, n = [0, 0, 0];
    for (const [i, t] of cars.entries()) {
      const { c } = t; let want = 9; for (const [d, x, z] of c.cross) if (d - t.d > 0 && d - t.d < 44 && Math.hypot(x - focus.x, z - focus.z) < 110) want = d - t.d < 22 ? 0 : 4;
      for (const o of cars) if (o !== t && o.c === c && o.d - t.d > 0 && o.d - t.d < 40) want = 0; t.v += clamp(want - t.v, -3 * dt, 1.2 * dt); t.d += t.v * dt; if (t.d > c.long - 12) t.d = 12;
      const [x0, z0] = along(c, t.d - 7), [x1, z1] = along(c, t.d + 7), x = (x0 + x1) / 2, z = (z0 + z1) / 2, far = Math.hypot(x - focus.x, z - focus.z); if (far > 620) continue;
      const k = far < 70 && this.world.detail > 1 ? 0 : far < 190 && this.world.detail ? 1 : 2, m = sets[k].mesh, e = n[k]++; m.setMatrixAt(e, MAT.makeRotationY(-Math.atan2(z1 - z0, x1 - x0)).setPosition(x, this.P.height(x, z) + 0.05, z)); m.setColorAt(e, tint.set(i % 4 === 3 ? 0xe9e4d6 : 0x2a5fa8));
    }
    sets.forEach(({ mesh: m }, k) => { m.count = n[k]; m.visible = n[k] > 0; m.instanceMatrix.needsUpdate = m.instanceColor.needsUpdate = true; });
  }

  // ---------- klatka ----------
  update(camera, focus, time = 0) {
    this.#ride(clamp(time - (this.clock ?? time), 0, 0.1), focus); this.clock = time;
    const { world } = this, c = camera.position, d = camera.getWorldDirection(DIR); this.base.position.set(c.x, this.low, c.z); const S = world.seaUniforms; S.sky.value.set(world.look.sky.mid); S.low.value.copy(world.scene.fog.color); S.sunColor.value.set(world.look.sun.color);
    if (!this.at || Math.hypot(focus.x - this.at[0], focus.z - this.at[1]) > 25) {
      this.at = [focus.x, focus.z]; const list = []; for (const t of this.tiles.values()) { t.d = Math.hypot(t.x - focus.x, t.z - focus.z); const on = t.d < VIEW + 140, high = c.y - focus.y > 20; if (!t.ready && t !== this.busy && on) list.push(t); for (const m of t.meshes) m.visible = on && (t.d < (m.userData.view ?? Infinity) || (high && m.renderOrder < 0)); }
      this.queue = list.sort((a, b) => a.d - b.d);
      for (const m of this.fixed) { const s = m.geometry.boundingSphere, far = Math.hypot(s.center.x - focus.x, s.center.z - focus.z) - s.radius; m.visible = far < (m.userData.view ?? VIEW); }
      for (const t of this.tiles.values()) for (const m of t.meshes) if (m.renderOrder === 0 && !m.userData.view) m.castShadow = world.shadows && t.d < 150 + world.reach;
    }
    // Drzewa i auta trafiają do karty tylko przed kamerą. Lista zmienia się, gdy kolarz przejedzie kilka metrów albo kamera się obróci.
    const L = this.last, flat = Math.hypot(d.x, d.z) || 1, dx = d.x / flat, dz = d.z / flat;
    if (!L || Math.hypot(c.x - L.x, c.z - L.z) > 6 || dx * L.dx + dz * L.dz < 0.985 || L.detail !== world.detail) {
      const half = Math.atan(Math.tan((camera.fov * PI) / 360) * camera.aspect), view = this.last = { x: c.x, z: c.z, fx: focus.x, fz: focus.z, dx, dz, cos: Math.cos(Math.min(PI, half + 0.26)), detail: world.detail, shadows: world.shadows, reach: world.reach };
      for (const h of this.herds) h.fill(view); for (const h of this.crowd) h.fill(view);
    }
  }
  /** Dokańcza zaległą pracę przez najwyżej tyle milisekund. */
  work(ms) {
    const end = performance.now() + ms;
    while (performance.now() < end) { if (!this.now) { this.busy = this.queue.shift(); if (!this.busy) return 0; this.now = this.#build(this.busy); } if (this.now.next().done) { this.now = this.busy = null; } }
    return this.queue.length + 1;
  }
  /** Buduje okolicę startu za ekranem ładowania. */
  fill() { while ((this.now || this.queue[0]?.d < 520) && this.work(50)); }

  // ---------- pytania reszty gry ----------
  ground(x, z, out = {}) {
    const { P } = this, y = P.height(x, z), q = P.near(x, z, 1, null, NEAR); out.y = y; out.d = q?.d ?? 99; out.s = q?.s ?? 0; out.side = q ? Math.sign(q.w) || 1 : 1; out.roadY = q ? P.high(q.s) : y; out.farm = 0; out.river = out.arm = 1e3; return out;
  }
  foot(s, w, out) { const p = this.route.at(s, out), x = p.x - Math.sin(p.heading) * w, z = p.z + Math.cos(p.heading) * w; p.x = x; p.z = z; p.y = this.P.height(x, z) + (Math.abs(w) < this.P.half(s) ? 0.03 : 0.01); return p; }
  /** Na wąskiej ulicy kolarze jadą bliżej siebie. */
  lane(s, w) { return w * clamp((this.P.half(s) - 0.5) / 2.9, 0.7, 1); }
  room(s, far) { return Math.min(far, 9); }
  obstacles(s0, s1, wide) {
    const { P } = this, seen = new Set(), list = []; for (let s = s0; s <= s1; s += 6) { const [x, z] = P.on(s); this.solid.around(x, z, wide + 4, o => { if (seen.has(o)) return; seen.add(o); const q = P.near(o[0], o[1], 1, s, NEAR); if (q && q.s > s0 - 5 && q.s < s1 + 5 && q.d < wide + o[2]) list.push({ s: q.s, w: q.w, r: o[2] }); }); } return list;
  }
}

const PATH = rgb(0xc2b390), VERGE = rgb(0x8ba35a), HAY = rgb(0xa3ad66), MUD = rgb(0x8a7c5c), IVY = [0x5f8a3a, 0x4c7432, 0x73994a].map(c => rgb(c));
/** Wysokość na dwóch trójkątach kafelka zwykłej siatki. */
const lerpCell = (land, o, nx, u, v) => { const p = land[o], r = land[o + nx + 1]; return u > v ? p + (land[o + 1] - p) * u + (r - land[o + 1]) * v : p + (land[o + nx] - p) * v + (r - land[o + nx]) * u; };
const DIR = new THREE.Vector3(), MAT = new THREE.Matrix4(), NEAR = {}, NEAR2 = {};
const isOffice = q => q.kind === 4 && q.levels > 1 && !isBrick(q.wall) && hash(`biuro/${q.id}`) % 100 < 35;
/** Rozstaw okien w metrach. */
const windowStep = q => (isOffice(q) ? 2.2 : q.kind === 0 && q.levels < 3 ? 2.75 : 2.5);
/** Punkt toru d metrów od początku ciągu. */
const along = ({ line, at, long }, d) => { d = clamp(d, 0, long); let lo = 0, hi = at.length - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (at[m] <= d) lo = m; else hi = m; } const t = (d - at[lo]) / (at[hi] - at[lo] || 1); return [lerp(line[lo][0], line[hi][0], t), lerp(line[lo][1], line[hi][1], t)]; };
/** Wysokość modelu w metrach i odcienie. */
const TREES = { lipa: [14.6, 0x5c9438, 0x6ea341, 0x4c8232, 0x7aa84a], roundTree: [6.5, 0x5f9d3c, 0x74b048, 0x4f8c38, 0x8ab54e], birch: [7.3, 0x86b84a, 0x9cc45a, 0x78aa44], spruce: [8, 0x2f6f48, 0x3b7d4c, 0x2a5f42], pine: [7, 0x3f7f45, 0x568f48], bush: [1.3, 0x5a9a3a, 0x7db548, 0x4b8436] };
/** Drzewo z daleka: korona z dwudziestu trójkątów i cienki pień. */
const distant = kind => {
  const g = modelFor(kind, 1); g.computeBoundingBox(); const { min, max } = g.boundingBox, b = new Builder(3), H = max.y, w = Math.min(max.x - min.x, max.z - min.z) * 0.46, needle = kind === 'spruce', lo = needle ? H * 0.1 : kind === 'bush' ? 0 : H * 0.3, o = { tint: 1, soft: true, shade: [0.42, 1.12], gloss: -0.5 };
  if (needle) b.add(cone(w, H - lo, 6, true), 0xffffff, { ...o, at: [0, (H + lo) / 2, 0] }); else b.add(ball(1, 0), 0xffffff, { ...o, at: [0, (H + lo) / 2, 0], scale: [w, (H - lo) / 2, w] }); if (kind !== 'bush') b.add(cyl(H * 0.014, H * 0.022, lo * 1.5, 3, true), 0x5f4a38, { at: [0, lo * 0.75, 0] }); return b.build();
};
/** Auto z daleka: pudełko w kolorze lakieru, ciemne szyby i dach. */
const distantCar = kind => {
  const g = modelFor(kind, 2); g.computeBoundingBox(); const { min, max } = g.boundingBox, b = new Builder(3), L = max.x - min.x, H = max.y, W = max.z - min.z, mid = (min.x + max.x) / 2, [at, long] = { sedan: [-0.06, 0.5], van: [-0.1, 0.76], hatch: [-0.13, 0.62], kombi: [-0.14, 0.68], suv: [-0.12, 0.68] }[kind], belt = H * (kind === 'van' ? 0.52 : 0.6), low = H * 0.14, x = mid + at * L;
  b.add(box(L * 0.97, belt - low, W * 0.92), 0xffffff, { tint: 1, gloss: 0.6, at: [mid, (belt + low) / 2, 0] }); b.add(box(L * 0.8, low, W * 0.84), 0x101214, { at: [mid, low / 2, 0] }); b.add(box(L * long, H - belt, W * 0.76), 0x1a252e, { gloss: 0.8, at: [x, (H + belt) / 2, 0] }); b.add(box(L * long * 0.86, 0.05, W * 0.74), 0xffffff, { tint: 1, gloss: 0.6, at: [x, H, 0] }); return b.build();
};
const sheet4 = (s, [x, y, z], [nx, ny, nz], c, i, k) => s.v(x, y, z, nx, ny, nz, c, 0.02, 0, 0, k);
const fan = pts => (pts.length === 3 ? [[0, 1, 2]] : THREE.ShapeUtils.triangulateShape(pts.map(p => new THREE.Vector2(p[0], p[1])), []));
/** Czy punkt leży w wypukłej albo wklęsłej połaci. */
const within = ([x, y], pts) => { let hit = false; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const [xi, yi] = pts[i], [xj, yj] = pts[j]; if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) hit = !hit; } return hit; };
const inside = (x, z, loops) => { let hit = false; for (const { p } of loops) if (within([x, z], p)) hit = !hit; return hit; };
