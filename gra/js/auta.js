// Pojazdy przy ulicach: auta osobowe i dostawcze, taksówki, autobus, tramwaj, skutery i stojak z rowerami.
// Przód patrzy w stronę +X, koła stoją na y = 0. Kształty są zmyślone i nie udają żadnej marki.
// Karoseria to siatka punktów rozpięta na przekrojach, więc ma zaokrąglone boki i prawdziwe wycięcia na koła.

import * as THREE from 'three';
import { clamp, lerp } from './util.js';
import { addModels, ball, box, cyl, tube } from './props.js';

const PI = Math.PI, BLACK = 0x16191c, GLASS = 0x1a252e, CHROME = 0xc6ccd1, LAMP = 0xf4f2e6, RED = 0xc41a22;
const PAINT = [0xffffff, 1, 0.75], TRIM = [BLACK, 0, 0.12], WINDOW = [GLASS, 0, 0.95], FRONT = [LAMP, 0, 0.8, -0.35], BACK = [RED, 0, 0.6, -0.3];
const norm = ([x, y, z]) => { const L = Math.sqrt(x * x + y * y + z * z); return L > 1e-9 ? [x / L, y / L, z / L] : [0, 1, 0]; };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], sub = (a, c) => [a[0] - c[0], a[1] - c[1], a[2] - c[2]];
const tones = new Map(), rgb = hex => { if (!tones.has(hex)) { const c = new THREE.Color(hex); tones.set(hex, [c.r, c.g, c.b]); } return tones.get(hex); };
const byHeight = y => lerp(0.7, 1.06, clamp(y / 1.1, 0, 1));

/**
 * Powłoka z siatki punktów P[i][j] = [x, y, z]. cell(i, j) zwraca [kolor, barwienie, połysk, świecenie] albo nic.
 * mirror: rysuje też drugą połowę auta. ci, cj: numery rzędów, na których blacha jest załamana i światło nie przechodzi gładko.
 */
function skin(b, P, cell, { mirror = true, ci = [], cj = [], dark = byHeight } = {}) {
  const m = P.length, n = P[0].length, lim = (list, k, max) => { let lo = 0, hi = max; for (const q of list) if (q <= k) lo = Math.max(lo, q); else hi = Math.min(hi, q); return [lo, hi]; };
  for (let i = 0; i < m - 1; i++) for (let j = 0; j < n - 1; j++) {
    const c = cell(i, j); if (!c) continue;
    const [i0, i1] = lim(ci, i, m - 1), [j0, j1] = lim(cj, j, n - 1), [r, g, l] = rgb(c[0]);
    const N = (p, q) => norm(cross(sub(P[Math.min(p + 1, i1)][q], P[Math.max(p - 1, i0)][q]), sub(P[p][Math.min(q + 1, j1)], P[p][Math.max(q - 1, j0)])));
    const Q = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]].map(([p, q]) => [P[p][q], N(p, q)]);
    for (const s of mirror ? [1, -1] : [1]) for (const t of [[0, 1, 2], [0, 2, 3]]) for (const k of s > 0 ? t : [t[0], t[2], t[1]]) {
      const [p, v] = Q[k], d = dark(p[1]); b.p.push(p[0], p[1], p[2] * s); b.n.push(v[0], v[1], v[2] * s); b.c.push(r * d, g * d, l * d); b.e.push(c[1] ?? 0, 0, c[3] ?? 0, c[2] ?? 0); b.s.push(0, 0, 0);
    }
  }
}
/** Wartość łamanej [[x, y], …] w punkcie x. */
const along = (line, x) => { let i = 0; while (i < line.length - 2 && line[i + 1][0] < x) i++; const [a, p] = line[i], [c, q] = line[i + 1]; return lerp(p, q, clamp((x - a) / (c - a || 1), 0, 1)); };
/** Tablica z napisem z atlasu szyldów (ulice.js). cell: [lewo, dół, szerokość, wysokość] w ułamkach obrazu. ry: w którą stronę patrzy. */
export const PLATE = [0.5, 0.3125, 0.25, 0.0625], TAXI = [0, 0.3125, 0.25, 0.0625], LINE = [0.25, 0.3125, 0.25, 0.0625];
/** Tabliczka z atlasu napisów. down: napis biegnie z góry na dół. */
export function label(b, [u, v, w, h], width, height, { at, ry = 0, rx = 0, glow = 0, grain = 'napis', slot = 0, down = false }) {
  const g = new THREE.PlaneGeometry(width, height), uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, u + uv.getX(i) * w + slot * 2, v + uv.getY(i) * h); if (down) g.rotateZ(-PI / 2);
  return b.add(g, 0xffffff, { at, rot: [rx, ry, 0], grain, cells: [1, 1], glow });
}

/** Koło: opona, bok i felga z ramionami. lod 0: sam ciemny walec. */
function wheel(b, x, z, r, lod, spokes = 5) {
  const s = Math.sign(z), n = lod > 1 ? 18 : 10, w = 0.2, face = (R, off, color, sides, o = {}) => b.add(new THREE.CircleGeometry(R, sides), color, { at: [x, r, z + s * off], rot: [0, s > 0 ? 0 : PI, 0], ...o });
  b.add(cyl(r, r, w, n, true), 0x141618, { at: [x, r, z - s * w / 2], rot: [PI / 2, 0, 0], soft: 'gladko' });
  if (lod < 2) { face(r, 0, 0x1a1c1f, n); face(r * 0.64, 0.012, 0xa9b0b6, 8, { gloss: 0.5 }); return; }
  b.add(new THREE.RingGeometry(r * 0.66, r, n), 0x1b1d20, { at: [x, r, z], rot: [0, s > 0 ? 0 : PI, 0] }); face(r * 0.68, -0.05, 0x24282c, 14);
  for (let i = 0; i < spokes; i++) { const a = (i / spokes) * 2 * PI; b.add(new THREE.PlaneGeometry(r * 0.17, r * 0.64), CHROME, { at: [x + Math.sin(a) * r * 0.34, r + Math.cos(a) * r * 0.34, z - s * 0.015], rot: s > 0 ? [0, 0, -a] : [0, PI, a], gloss: 0.7, shade: [1.05, 0.85] }); }
  b.add(new THREE.RingGeometry(r * 0.58, r * 0.67, 14), CHROME, { at: [x, r, z - s * 0.012], rot: [0, s > 0 ? 0 : PI, 0], gloss: 0.7 }); face(r * 0.13, 0.004, 0x8f969c, 8, { gloss: 0.6 });
}

/**
 * Karoseria. a: połowa długości, w: połowa szerokości, h: wysokość dachu, r: promień koła, axles: osie, sill: prześwit.
 * top: linia bagażnika, pasa okien i maski [x, y]. cab: słupki i szyby [x przy pasie okien, x przy dachu, co jest do następnego punktu: P blacha, G szyba, B słupek].
 */
function body(b, q, lod) {
  const { a, w, h, r, axles, top, cab, sill = 0.24, clad = false, spokes = 5, low = 0.1 } = q, R = r + 0.075, T = x => along(top, x), far = lod < 1;
  const A = a - (q.bow ?? 0.1), bow = f => (a - A) * (1 - f * f), nose = q.nose ?? 0.5, plan = x => { const u = clamp((Math.abs(x) - A + nose) / nose, 0, 1); return 1 - (q.taper ?? 0.17) * (0.45 * u * u + 0.55 * u ** 7); };
  const [first, last] = [cab[0], cab.at(-1)], arch = far ? [] : lod > 1 ? [-1.06, -0.97, -0.74, -0.38, 0, 0.38, 0.74, 0.97, 1.06] : [-1.05, -0.8, 0, 0.8, 1.05];
  const X = [...new Set([-A, -A + 0.04, -A + 0.12, -A + 0.3, A - 0.34, A - 0.12, A - 0.04, A, first[0], last[0], ...(lod > 1 ? [A - 0.22, A - 0.6, ...top.map(p => p[0])] : []), ...axles.flatMap(x => arch.map(k => x + k * R))].map(x => Math.round(clamp(x, -A, A) * 1000) / 1000))].sort((p, c) => p - c).filter((x, i, l) => !i || x - l[i - 1] > 0.02 || i === l.length - 1);
  const bottom = x => { let y = sill + low * clamp((Math.abs(x) - a + 0.5) / 0.5, 0, 1); if (!far) for (const c of axles) { const d = Math.abs(x - c); if (d < R) y = Math.max(y, r + Math.sqrt(R * R - d * d)); } return y; };
  const rows = X.map(x => { const t = T(x), s = t - 0.075, y0 = Math.min(bottom(x), s - 0.06), y1 = Math.max(y0 + 0.02, lerp(sill, s, 0.3)), y2 = Math.max(y1 + 0.02, lerp(sill, s, 0.7)), k = w * plan(x); return [[x, y0, 0.945 * k], [x, y1, k], [x, y2, 0.995 * k], [x, s, 0.965 * k], [x, t, 0.89 * k], [x, t + 0.02, 0.45 * k], [x, t + 0.025, 0]]; });
  const n = X.length, lampF = q.lampF ?? 0.34, lampB = q.lampB ?? 0.3, hidden = i => X[i] > first[0] + 0.06 && X[i + 1] < last[0] - 0.06;
  for (const [i, s] of [[n - 1, 1], [0, -1]]) for (const [j, f] of [[5, 0.5056], [6, 0]]) rows[i][j][0] += s * bow(f);
  skin(b, rows, (i, j) => (j >= 4 && hidden(i) ? null : j === 0 && (clad || X[i] >= A - 0.35 || X[i + 1] <= -A + 0.31) ? TRIM : j === 2 && X[i] >= A - lampF - 0.01 ? FRONT : j === 2 && X[i + 1] <= -A + lampB + 0.01 ? BACK : PAINT), { cj: [3], dark: q.dark ?? byHeight });
  // Czoło i tył są lekko wypukłe: zderzak, atrapa z wlotem powietrza i lampy zachodzące na boki.
  const F = far ? [1, 0.62, 0] : [1, 0.82, 0.62, 0.5056, 0];
  for (const [i, s] of [[n - 1, 1], [0, -1]]) {
    const E = rows[i], hood = f => (f > 0.5056 ? lerp(E[5][1], E[4][1], (f - 0.5056) / 0.4944) : lerp(E[6][1], E[5][1], f / 0.5056)), cols = (s > 0 ? F : [...F].reverse()).map(f => [0, 1, 2, 3, 4].map(j => [E[j][0] + s * bow(f), j === 4 ? hood(f) : E[j][1], E[j][2] * f]));
    const lamp = k => { const f = cols[k][2][2] / E[2][2], g = cols[k + 1][2][2] / E[2][2]; return Math.min(f, g) > 0.6; };
    skin(b, cols, (k, j) => (j === 0 ? TRIM : j === 1 ? (s > 0 && !lamp(k) && !q.flat ? TRIM : PAINT) : j === 2 && !q.flat ? (lamp(k) ? (s > 0 ? FRONT : BACK) : s > 0 && !q.plain ? TRIM : PAINT) : PAINT), { cj: [2, 3], dark: q.dark ?? byHeight });
    if (far) continue;
    label(b, PLATE, 0.5, 0.11, { at: [s * (a + 0.012), lerp(E[1][1], E[2][1], s > 0 ? 0.42 : 0.6), 0], ry: (s * PI) / 2 });
    if (s > 0 && lod > 1 && !q.plain) for (const k of [0.3, 0.72]) b.add(box(0.02, 0.014, w * 0.98), CHROME, { at: [a - 0.012, lerp(E[2][1], E[3][1], k), 0], gloss: 0.7 });
    if (q.flat) for (const z of [-1, 1]) for (const [dy, c] of s > 0 ? [[0, FRONT]] : [[0, BACK], [0.17, [0xd9801f, 0, 0.5]]]) b.add(box(0.03, q.flat[1], q.flat[0]), c[0], { at: [s * (A + bow(0.78)), q.flat[2] + dy, z * E[2][2] * 0.78], glow: c[3] ?? 0, gloss: 0.6 });
  }
  // Kabina: słupki, szyby i dach. Każdy przekrój biegnie skosem od pasa okien do krawędzi dachu.
  const lean = q.lean ?? 0.2, line = q.band ?? h - 0.1, zAt = y => lerp(0.9, 0.9 - lean, clamp((y - T(0)) / (h - T(0)), 0, 1)) * w, col = ([x0, x1]) => { const y0 = T(x0) - 0.01, at = y => lerp(x0, x1, clamp((y - y0) / (line - y0), 0, 1)); return [[x0, y0, zAt(y0)], [at(line), line, zAt(line)], [x1, h - 0.035, zAt(h) - 0.02], [x1, h, zAt(h) * 0.72], [x1, h + 0.02, 0]]; };
  const C = cab.map(col), kind = { P: PAINT, G: WINDOW, B: TRIM }, roof = q.roof ?? PAINT;
  C.forEach((c, i) => { const e = i === 0 ? 1 : i === C.length - 1 ? -1 : 0; if (e) { c[3][0] -= e * 0.03; c[4][0] -= e * 0.05; } });
  skin(b, C, (i, j) => (j === 0 ? kind[cab[i][2]] : j === 1 ? PAINT : roof), { cj: [1], dark: q.dark ?? byHeight });
  for (const [c, s] of [[C.at(-1), 1], [C[0], -1]]) {
    // Przednia i tylna szyba są lekko wypukłe.
    const back = s < 0 && q.solid, T5 = lod > 1 ? [1, 0.72, 0, -0.72, -1] : [1, 0, -1], edge = u => { const q1 = Math.abs(u), c0 = q1 > 0.9 ? c[2] : q1 > 0.4 ? c[3] : c[4]; return [c0[0], c0[1], Math.sign(u) * c0[2]]; };
    const pts = T5.map(u0 => { const u = u0 * s, out = 0.06 * (1 - u * u) * s; return [[c[0][0] + out, c[0][1] + 0.01, u * c[0][2]], [c[1][0] + out * 0.6, c[1][1] + (c[4][1] - c[2][1]) * (1 - u * u) * 0.8, u * c[1][2]], edge(u)]; });
    skin(b, pts, (i, j) => (j || back ? PAINT : WINDOW), { mirror: false, cj: [1], dark: q.dark ?? byHeight });
  }
  // Podwozie zasłania prześwit pod karoserią i wnęki kół.
  b.add(box(a * 2 - 0.5, 0.42, w * 2 - 0.56), 0x0d0f11, { at: [0, sill + 0.17, 0] });
  if (far) { for (const x of axles) b.add(box(r * 1.7, r * 1.5, w * 1.94), 0x141618, { at: [x, r * 0.75, 0] }); return; }
  for (const x of axles) for (const s of [-1, 1]) wheel(b, x, s * (w - 0.035), r, lod, spokes);
  if (q.mirror !== null) for (const s of [-1, 1]) b.add(box(0.09, 0.12, 0.17), clad ? BLACK : 0xffffff, { at: [last[0] - (q.mirror ?? 0.3), T(last[0]) + 0.1, s * (w + 0.06)], tint: clad ? 0 : 1, gloss: 0.6, shade: [0.8, 1.05] });
  if (lod < 2) return;
  // Szczeliny drzwi i klamki
  const seams = q.doors ?? [cab.find(c => c[2] === 'B')?.[0], last[0] - 0.24].filter(x => x !== undefined);
  for (const x of seams) { const i = X.findIndex(v => v >= x), row = [1, 2, 3].map(j => [lerp(rows[Math.max(0, i - 1)][j][1], rows[i][j][1], 0.5), rows[i][j][2] + 0.005]); for (const s of [-1, 1]) for (let j = -1; j < 2; j++) { const [y0, z0] = j < 0 ? [sill + 0.05, rows[i][0][2] + 0.012] : row[j], [y1, z1] = row[j + 1]; if (y1 - y0 > 0.01) for (const t of [[[x - 0.008, y0, z0 * s], [x + 0.008, y0, z0 * s], [x + 0.008, y1, z1 * s]], [[x - 0.008, y0, z0 * s], [x + 0.008, y1, z1 * s], [x - 0.008, y1, z1 * s]]]) b.face(t, 0x0c0e10, { out: [0, 0, s] }); } }
  for (const x of q.handles ?? [seams[0] - 0.75, seams[0] + 0.18]) for (const s of [-1, 1]) b.add(box(0.15, 0.028, 0.03), 0xffffff, { at: [x, T(x) - 0.17, s * (w * 0.985 + 0.012)], tint: 1, gloss: 0.8, shade: [0.75, 1.05] });
}

const CARS = {
  /** Mały miejski samochód. */
  hatch: { a: 1.98, w: 0.87, h: 1.47, r: 0.305, axles: [-1.24, 1.22], top: [[-1.98, 0.8], [-1.9, 0.95], [-1.7, 0.99], [0.95, 0.97], [1.5, 0.91], [1.76, 0.84], [1.88, 0.77]], cab: [[-1.82, -1.46, 'P'], [-1.4, -1.22, 'G'], [-0.5, -0.46, 'B'], [-0.41, -0.38, 'G'], [0.74, 0.28, 'P'], [0.98, 0.38]] },
  kombi: { a: 2.3, w: 0.91, h: 1.47, r: 0.325, axles: [-1.38, 1.4], top: [[-2.3, 0.82], [-2.22, 0.96], [-2, 1], [0.95, 0.97], [1.72, 0.9], [2.06, 0.83], [2.2, 0.75]], cab: [[-2.14, -1.86, 'P'], [-1.95, -1.74, 'G'], [-1.32, -1.24, 'P'], [-1.24, -1.16, 'G'], [-0.36, -0.32, 'B'], [-0.27, -0.24, 'G'], [0.78, 0.3, 'P'], [1.04, 0.42]] },
  sedan: { a: 2.32, w: 0.91, h: 1.43, r: 0.325, axles: [-1.38, 1.42], top: [[-2.32, 0.82], [-2.24, 0.95], [-2.05, 0.99], [-1.5, 1], [0.95, 0.96], [1.72, 0.88], [2.08, 0.81], [2.22, 0.73]], cab: [[-1.72, -1.02, 'P'], [-1.36, -0.9, 'G'], [-0.4, -0.36, 'B'], [-0.31, -0.28, 'G'], [0.76, 0.28, 'P'], [1.04, 0.42]] },
  suv: { a: 2.24, w: 0.94, h: 1.68, r: 0.37, axles: [-1.34, 1.36], sill: 0.32, clad: true, top: [[-2.24, 0.95], [-2.17, 1.09], [-2, 1.13], [0.95, 1.11], [1.7, 1.06], [2.02, 1], [2.14, 0.91]], cab: [[-2.08, -1.82, 'P'], [-1.88, -1.68, 'G'], [-1.28, -1.2, 'B'], [-1.2, -1.14, 'G'], [-0.38, -0.34, 'B'], [-0.28, -0.25, 'G'], [0.8, 0.36, 'P'], [1.04, 0.48]] },
  van: { a: 2.62, w: 0.97, h: 2.12, r: 0.34, axles: [-1.62, 1.72], sill: 0.3, lean: 0.1, solid: true, plain: true, taper: 0.1, nose: 0.4, top: [[-2.62, 1.18], [1.5, 1.18], [2.1, 1.08], [2.42, 0.98], [2.52, 0.88]], cab: [[-2.6, -2.55, 'P'], [0.3, 0.3, 'B'], [0.4, 0.4, 'G'], [1.36, 0.94, 'P'], [1.66, 1.08]], doors: [-0.7, 0.34, 1.4], handles: [0.52, -0.55] },
  /** Mały, zaokrąglony samochód sprzed lat. */
  maluch: { a: 1.52, w: 0.68, h: 1.32, r: 0.25, axles: [-0.92, 0.94], sill: 0.2, taper: 0.26, nose: 0.6, bow: 0.16, spokes: 8, top: [[-1.52, 0.6], [-1.42, 0.78], [-1.15, 0.88], [0.6, 0.86], [1.06, 0.8], [1.3, 0.72], [1.42, 0.62]], cab: [[-1.2, -0.72, 'P'], [-0.94, -0.6, 'G'], [-0.3, -0.26, 'B'], [-0.24, -0.2, 'G'], [0.52, 0.2, 'P'], [0.72, 0.32]] },
  /** Wysoki i krótki samochód z wąskich uliczek Tokio. */
  kei: { a: 1.69, w: 0.735, h: 1.76, r: 0.27, axles: [-1.12, 1.14], sill: 0.22, lean: 0.09, taper: 0.1, nose: 0.3, top: [[-1.69, 0.88], [-1.63, 0.98], [1.02, 0.98], [1.36, 0.95], [1.52, 0.9], [1.59, 0.82]], cab: [[-1.62, -1.54, 'P'], [-1.5, -1.44, 'G'], [-0.94, -0.92, 'P'], [-0.84, -0.82, 'G'], [-0.1, -0.1, 'B'], [0, 0, 'G'], [0.86, 0.66, 'P'], [1.12, 0.84]] },
  pickup: { a: 2.78, w: 0.99, h: 1.84, r: 0.4, axles: [-1.7, 1.76], sill: 0.42, clad: true, taper: 0.1, top: [[-2.78, 1.1], [-0.75, 1.12], [1.05, 1.14], [2.3, 1.1], [2.58, 1.06], [2.68, 0.98]], cab: [[-0.72, -0.6, 'P'], [-0.56, -0.48, 'G'], [0.02, 0.04, 'B'], [0.12, 0.13, 'G'], [0.98, 0.62, 'P'], [1.24, 0.76]] },
};
const car = (kind, more = null) => lod => b => { body(b, CARS[kind], lod); more?.(b, lod); };

/** Nowojorska taksówka: żółta, w szachownicę, ze świecącym daszkiem. */
const cab = lod => b => {
  const from = b.e.length; body(b, CARS.sedan, lod); paint(b, from, 0xf5b317);
  label(b, TAXI, 0.72, 0.18, { at: [-0.27, 1.555, 0], ry: PI / 2, glow: -0.9 }); label(b, TAXI, 0.72, 0.18, { at: [-0.43, 1.555, 0], ry: -PI / 2, glow: -0.9 }); b.add(box(0.15, 0.2, 0.76), 0x23272a, { at: [-0.35, 1.55, 0] });
  if (lod) for (const s of [-1, 1]) for (let i = 0; i < 12; i++) b.add(new THREE.PlaneGeometry(0.13, 0.07), i % 2 ? 0x17191b : 0xfafafa, { at: [-0.98 + i * 0.13, 0.8, s * 0.921], rot: [0, s > 0 ? 0 : PI, 0] });
};
/** Taksówka z Tokio, granatowa i wyższa. */
const taksi = lod => b => { const from = b.e.length; body(b, { ...CARS.suv, h: 1.7, clad: false, sill: 0.24, r: 0.33 }, lod); paint(b, from, 0x1c2a4e); label(b, TAXI, 0.5, 0.15, { at: [0.33, 1.8, 0], ry: PI / 2, glow: -0.9 }); label(b, TAXI, 0.5, 0.15, { at: [0.17, 1.8, 0], ry: -PI / 2, glow: -0.9 }); b.add(box(0.14, 0.17, 0.54), 0xf0f3f4, { at: [0.25, 1.795, 0] }); };
/** Zamienia barwioną blachę na stały lakier. */
function paint(b, from, hex) { const [r, g, l] = rgb(hex); for (let i = from / 4; i < b.e.length / 4; i++) if (b.e[i * 4] === 1) { b.e[i * 4] = 0; b.c[i * 3] *= r; b.c[i * 3 + 1] *= g; b.c[i * 3 + 2] *= l; } }

/** Autobus miejski. */
const autobus = lod => b => {
  const L = 5.95, cabs = [[-L + 0.03, -L + 0.06, 'P']]; for (let i = 0; i < 7; i++) { const x = -5.3 + i * 1.55; cabs.push([x, x, 'G'], [x + 1.43, x + 1.43, 'B']); } cabs.push([L - 0.24, L - 0.24, 'P'], [L - 0.02, L - 0.12]);
  body(b, { a: L, w: 1.27, h: 3.02, r: 0.47, axles: [-3.15, 3.35], sill: 0.3, low: 0, lean: 0.045, band: 2.5, taper: 0.05, nose: 0.3, bow: 0.05, plain: true, solid: false, top: [[-L, 1.12], [L, 1.12]], cab: cabs, doors: [1.62, 5.1], handles: [], flat: [0.3, 0.16, 0.74], lampF: 0, lampB: 0, mirror: null, spokes: 8, dark: y => lerp(0.74, 1.05, clamp(y / 2.4, 0, 1)) }, lod);
  if (!lod) return;
  label(b, LINE, 1.7, 0.36, { at: [L - 0.02, 2.74, 0], ry: PI / 2, glow: -0.8 }); b.add(box(0.08, 0.46, 1.9), 0x0f1113, { at: [L - 0.075, 2.74, 0] }); for (const s of [-1, 1]) label(b, LINE, 1.5, 0.3, { at: [4.2, 2.74, s * 1.225], ry: s > 0 ? 0 : PI, glow: -0.8 });
  for (const x of [1, 4.6]) { b.add(box(1.24, 2.2, 0.03), 0x1f2a33, { at: [x, 1.42, 1.262], gloss: 0.85 }); for (const u of [-0.6, 0, 0.6]) b.add(box(0.05, 2.2, 0.05), 0x2b3136, { at: [x + u, 1.42, 1.265] }); }
  b.add(box(3.2, 0.24, 1.7), 0xe9ecee, { at: [-1.6, 3.12, 0], shade: [0.85, 1] });
  if (lod > 1) for (const s of [-1, 1]) b.add(box(11.4, 0.09, 0.02), 0xf4f4f0, { at: [0, 0.98, s * 1.272] });
};
/** Dostawczak z białą skrzynią i plakatem na boku. */
const dostawczak = lod => b => {
  body(b, { ...CARS.van, a: 1.35, w: 0.98, h: 2.02, axles: [0.42], top: [[-1.35, 1.16], [0.15, 1.16], [0.8, 1.06], [1.14, 0.97], [1.25, 0.88]], cab: [[-1.33, -1.28, 'P'], [-0.8, -0.8, 'G'], [0.06, -0.3, 'P'], [0.36, -0.16]], doors: [-0.85, 0.12], handles: [-0.7] }, lod);
  const from = b.p.length; b.add(box(4.1, 2.25, 2.12), 0xf2f3f1, { at: [-2.4, 1.86, 0], shade: [0.86, 1.03], gloss: 0.15 }).add(box(4.16, 0.1, 2.18), 0xb4babd, { at: [-2.4, 0.76, 0] }).add(box(3.8, 0.28, 0.9), 0x1b1e21, { at: [-2.4, 0.55, 0] });
  if (lod) { for (const s of [-1, 1]) { label(b, [0, 0, 1, 1], 1.05, 1.9, { at: [-1.4, 1.88, s * 1.066], ry: s > 0 ? 0 : PI, grain: 'plakat' }); label(b, [0, 0, 1, 1], 2.3, 0.5, { at: [-3.2, 2.3, s * 1.066], ry: s > 0 ? 0 : PI, grain: 'szyld', slot: 1 }); } b.add(box(0.03, 2, 0.04), 0x9aa1a5, { at: [-4.46, 1.86, 0] }); for (const z of [-0.85, 0.85]) b.add(box(0.03, 0.26, 0.14), RED, { at: [-4.47, 0.62, z], glow: -0.3 }); label(b, PLATE, 0.5, 0.12, { at: [-4.48, 0.6, 0], ry: -PI / 2 }); }
  for (const s of [-1, 1]) if (lod) wheel(b, -3.3, s * 0.96, 0.34, lod); else b.add(box(0.6, 0.6, 0.3), 0x141618, { at: [-3.3, 0.3, s * 0.9] });
  shift(b, 0, 1.55); return from;
};
/** Przesuwa wszystko, co powstało od wierzchołka `from`, wzdłuż auta. */
function shift(b, from, dx) { for (let i = from; i < b.p.length; i += 3) b.p[i] += dx; }
/** Tramwaj z trzech członów na przegubach. */
const tramwaj = lod => b => {
  for (const [mid, half, front, back] of [[7.4, 3.75, 1, 0], [0, 3.35, 0, 0], [-7.4, 3.75, 0, 1]]) {
    const x0 = mid - half, x1 = mid + half, n = half > 3.5 ? 4 : 4, step = (half * 2 - (front || back ? 1.5 : 0.5)) / n, off = back ? 1.25 : 0.25, cabs = [[-half + 0.02, -half + (back ? 0.55 : 0.02), 'P']];
    for (let i = 0; i < n; i++) { const x = -half + off + i * step; cabs.push([x, x, 'G'], [x + step - 0.14, x + step - 0.14, 'B']); } cabs.push([half - (front ? 1.02 : 0.2), half - (front ? 1.16 : 0.2), 'P'], [half - 0.02, half - (front ? 0.55 : 0.02)]);
    const from = b.p.length; body(b, { a: half, w: 1.2, h: 3.25, r: 0.3, axles: [], sill: 0.2, low: 0, lean: 0.05, band: 2.65, taper: front || back ? 0.06 : 0, nose: 0.6, bow: front || back ? 0.08 : 0.01, plain: true, top: [[-half, 1.2], [half, 1.2]], cab: cabs, doors: [], handles: [], flat: front || back ? [0.34, 0.16, 0.86] : null, lampF: 0, lampB: 0, mirror: null, dark: y => lerp(0.74, 1.05, clamp(y / 2.4, 0, 1)) }, lod); shift(b, from, mid);
    if (lod) for (const s of [-1, 1]) b.add(box(half * 2 - 0.3, 0.36, 0.02), 0xf3efe2, { at: [mid, 1.06, s * 1.202] }).add(box(1.25, 2.15, 0.03), 0x22303a, { at: [mid + (front ? -0.9 : back ? 0.9 : 0), 1.5, s * 1.2], gloss: 0.85 });
    b.add(box(half * 1.2, 0.3, 1.5), 0xcfd4d7, { at: [mid, 3.4, 0], shade: [0.8, 1] }); if (front && lod) { label(b, LINE, 1.6, 0.36, { at: [x1 - 0.42, 2.94, 0], ry: PI / 2, glow: -0.8 }); b.add(box(0.1, 0.44, 1.8), 0x0f1113, { at: [x1 - 0.48, 2.94, 0] }); } if (back && lod) b.add(box(0.05, 0.1, 1.6), RED, { at: [x0 + 0.1, 1.28, 0], glow: -0.3 });
  }
  for (const x of [-3.5, 3.5]) b.add(box(0.6, 2.7, 2.1), 0x24282b, { at: [x, 1.75, 0] });
  for (const s of [-1, 1]) for (const [p, q] of [[[-0.2, 3.5], [0.9, 4.15]], [[0.9, 4.15], [0.1, 4.75]]]) tube(b, [p[0], p[1], s * 0.35], [q[0], q[1], s * 0.3], 0.03, 0.03, 0x30363a, { sides: 4 }); b.add(box(0.08, 0.05, 1.6), 0x30363a, { at: [0.1, 4.77, 0] });
};

/** Skuter z siodłem i kufrem. */
const skuter = lod => b => {
  const n = lod > 1 ? 14 : 8, t = { tint: 1, gloss: 0.7, soft: 'gladko' }, tyre = x => { b.add(new THREE.TorusGeometry(0.2, 0.055, lod > 1 ? 6 : 4, n), 0x16181a, { at: [x, 0.255, 0], soft: 'gladko' }); for (const s of [0, PI]) b.add(new THREE.CircleGeometry(0.16, n), 0xaab1b6, { at: [x, 0.255, s ? -0.02 : 0.02], rot: [0, s, 0], gloss: 0.6 }); };
  tyre(-0.62); tyre(0.66);
  tube(b, [0.66, 0.28, 0], [0.42, 1, 0], 0.045, 0.035, 0x8f969b, { sides: 6, gloss: 0.6 }); b.add(ball(0.17, 1), 0xffffff, { at: [0.62, 0.5, 0], scale: [1.25, 0.55, 0.62], ...t }).add(box(0.09, 0.62, 0.42), 0xffffff, { at: [0.44, 0.68, 0], rot: [0, 0, 0.3], shade: [0.85, 1.05], ...t, soft: false });
  b.add(box(0.62, 0.09, 0.34), 0x2a2e31, { at: [0.1, 0.36, 0] }).add(ball(0.34, lod > 1 ? 2 : 1), 0xffffff, { at: [-0.46, 0.58, 0], scale: [1.25, 0.72, 0.62], ...t, shade: [0.75, 1.05] }).add(box(0.66, 0.1, 0.28), 0x1c1e20, { at: [-0.36, 0.83, 0], rot: [0, 0, -0.04] });
  b.add(box(0.05, 0.05, 0.62), 0x1c1e20, { at: [0.4, 1.02, 0] }).add(ball(0.09, 1), LAMP, { at: [0.5, 0.95, 0], gloss: 0.8 }).add(box(0.05, 0.09, 0.2), RED, { at: [-0.9, 0.64, 0] }).add(box(0.36, 0.3, 0.36), 0x2f3438, { at: [-0.84, 1.02, 0], shade: [0.8, 1.05] });
  if (lod > 1) for (const s of [-1, 1]) tube(b, [0.4, 1.04, s * 0.24], [0.42, 1.22, s * 0.3], 0.012, 0.012, 0x30363a, { sides: 4 }).add(ball(0.055, 0), 0x3b444a, { at: [0.42, 1.24, s * 0.31], gloss: 0.8 });
};
/** Stojak i trzy zaparkowane rowery, bokiem do ulicy. */
const rowery = lod => b => {
  const n = lod > 1 ? 18 : 10, paints = [0xc8372d, 0x2d6f8e, 0xe0b23c];
  for (let i = 0; i < 3; i++) {
    const x = -0.75 + i * 0.75, c = paints[i], P = { a: [x, 0.34, -0.52], f: [x, 0.34, 0.54], b: [x + 0.02, 0.29, -0.06], s: [x, 0.86, -0.22], h: [x, 0.84, 0.36] }, k = lod > 1 ? 6 : 4, o = { sides: k, gloss: 0.6 };
    for (const z of [P.a, P.f]) { b.add(new THREE.TorusGeometry(0.315, 0.018, 4, n), 0x17191b, { at: z, rot: [0, PI / 2, 0], soft: 'gladko' }); if (lod > 1) for (let a = 0; a < 4; a++) b.add(box(0.006, 0.62, 0.006), 0xaeb5ba, { at: z, rot: [(a * PI) / 4, 0, 0] }); }
    for (const [p, q] of [[P.a, P.b], [P.b, P.s], [P.b, P.h], [P.s, P.h], [P.a, P.s], [P.h, P.f]]) tube(b, p, q, 0.02, 0.02, c, o);
    tube(b, P.s, [x, 0.96, -0.25], 0.013, 0.013, CHROME, o); b.add(box(0.13, 0.05, 0.25), 0x22262a, { at: [x, 0.98, -0.25] }); tube(b, P.h, [x, 1, 0.32], 0.014, 0.014, CHROME, o); tube(b, [x - 0.24, 1.02, 0.26], [x + 0.24, 1.02, 0.26], 0.014, 0.014, 0x22262a, o); if (i === 1 && lod > 1) b.add(box(0.34, 0.2, 0.26), 0x8a6a45, { at: [x, 0.98, 0.52], grain: 'deski' });
    const rx = x + 0.3; tube(b, [rx, 0, -0.3], [rx, 0.72, -0.3], 0.025, 0.025, 0x8d959b, o); tube(b, [rx, 0, 0.3], [rx, 0.72, 0.3], 0.025, 0.025, 0x8d959b, o); tube(b, [rx, 0.72, -0.31], [rx, 0.72, 0.31], 0.025, 0.025, 0x8d959b, o);
  }
};

const KINDS = { hatch: car('hatch'), kombi: car('kombi', (b, lod) => { if (lod) for (const s of [-1, 1]) tube(b, [-1.6, 1.52, s * 0.56], [0.2, 1.52, s * 0.56], 0.018, 0.018, 0x2b3034, { sides: 4 }); }), sedan: car('sedan'), suv: car('suv', (b, lod) => { if (lod) for (const s of [-1, 1]) tube(b, [-1.6, 1.74, s * 0.6], [0.25, 1.74, s * 0.6], 0.022, 0.022, 0x2b3034, { sides: 4 }); }), van: car('van'), maluch: car('maluch'), kei: car('kei'), pickup: car('pickup', b => b.add(box(1.86, 0.02, 1.6), 0x1c1f22, { at: [-1.75, 1.152, 0] })), taxi: cab, taksi, autobus, dostawczak, tramwaj, skuter, rowery };
/** Długość w metrach: ile miejsca pojazd zajmuje przy krawężniku. */
export const VEHICLES = { hatch: 3.96, kombi: 4.6, sedan: 4.64, suv: 4.5, van: 5.25, maluch: 3.05, kei: 3.4, pickup: 5.6, taxi: 4.64, taksi: 4.5, autobus: 11.9, dostawczak: 6.1, tramwaj: 22.4, skuter: 2, rowery: 2.4 };
addModels(Object.fromEntries(Object.entries(KINDS).flatMap(([name, make]) => [[`${name}^`, make(2)], [name, make(1)], [`${name}~`, make(0)]])));

/** Dokleja pojazd do innej bryły, na przykład do ruchu na estakadzie. */
export function vehicle(b, kind, lod, { at = [0, 0, 0], ry = 0, color = 0xffffff } = {}) {
  const p0 = b.p.length, e0 = b.e.length, c = Math.cos(ry), s = Math.sin(ry); KINDS[kind](lod)(b); paint(b, e0, color);
  for (let i = p0; i < b.p.length; i += 3) { const x = b.p[i], z = b.p[i + 2], u = b.n[i], v = b.n[i + 2]; b.p[i] = at[0] + x * c + z * s; b.p[i + 1] += at[1]; b.p[i + 2] = at[2] + z * c - x * s; b.n[i] = u * c + v * s; b.n[i + 2] = v * c - u * s; }
}
