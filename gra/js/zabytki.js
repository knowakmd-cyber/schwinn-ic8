// Zabudowa miast i zabytki: kamienice, wieżowce, rzeczy na chodniku i 24 znane budowle.
// Domy stoją frontem na linii z = 0 i ciągną się w stronę +Z, a zabytki mają środek w punkcie zerowym. Droga jest zawsze po stronie -Z.
// Okna rysuje shader (materials.js), więc wieżowiec to kilkadziesiąt trójkątów.

import * as THREE from 'three';
import { lerp } from './util.js';
import { addModels, ball, box, cone, cyl, loft, tube } from './props.js';
import { label } from './auta.js';
import { door, gableRoof, gables, pane, quad, sweep } from './domy.js';

const PI = Math.PI; export const FULL = [0, 0, 1, 1], plane = (w, h) => new THREE.PlaneGeometry(w, h); const disc = (r, n = 24) => new THREE.CircleGeometry(r, n), ring = (r, t, n = 20, m = 5) => new THREE.TorusGeometry(r, t, m, n);
export const lathe = (pts, n = 14) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), n);
export const SMOOTH = { soft: 'gladko' };

// ---------- cegiełki ----------
/** Cztery ściany z rzędami okien. x, z: środek, y: dół, cols i side: ile okien na froncie i z boku. */
export function walls(b, w, h, d, { x = 0, y = 0, z = 0, cols, floors, side = Math.max(1, Math.round((cols * d) / w)), grain = 'okna', color = 0xffffff, tint = 0, shade = [0.86, 1.04], gloss = 0, glow = 0, back = true }) {
  const o = { grain, tint, shade, gloss, glow }, front = { ...o, cells: [cols, floors] }, flank = { ...o, cells: [side, floors] };
  b.add(plane(w, h), color, { at: [x, y + h / 2, z - d / 2], rot: [0, PI, 0], ...front });
  if (back) b.add(plane(w, h), color, { at: [x, y + h / 2, z + d / 2], ...front });
  for (const s of [-1, 1]) b.add(plane(d, h), color, { at: [x + (s * w) / 2, y + h / 2, z], rot: [0, (s * PI) / 2, 0], ...flank });
}
/** Ostrosłup ścięty o prostokątnej podstawie: dachy, cokoły, piramidy. cells: okna na każdej ścianie. */
export function frustum(b, y0, [w0, d0], y1, [w1, d1], color, { x = 0, z = 0, cap = true, shade = [0.88, 1.04], cells = null, ...o } = {}) {
  const P = (w, d, y, i) => [x + (w / 2) * [-1, 1, 1, -1][i], y, z + (d / 2) * [-1, -1, 1, 1][i]], [n, f] = cells ?? [], [lo, hi] = shade;
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4, A = P(w0, d0, y0, i), B = P(w0, d0, y0, j), C = P(w1, d1, y1, j), D = P(w1, d1, y1, i), out = [[0, 0.01, -1], [1, 0.01, 0], [0, 0.01, 1], [-1, 0.01, 0]][i], top = w1 < 0.01;
    b.face([A, B, C], color, { out, ks: [lo, lo, hi], uv: cells && [[0, 0], [n, 0], [top ? n / 2 : n, f]], ...o });
    if (!top) b.face([A, C, D], color, { out, ks: [lo, hi, hi], uv: cells && [[0, 0], [n, f], [0, f]], ...o });
  }
  if (cap && w1 > 0.01) quad(b, P(w1, d1, y1, 0), P(w1, d1, y1, 1), P(w1, d1, y1, 2), P(w1, d1, y1, 3), color, { out: [0, 1, 0], ks: [hi, hi, hi], ...o });
}
/** Otwór w ścianie: zwykły łuk albo ostry gotycki. */
function opening(x, y, w, h, gothic = false, Kind = THREE.Path) {
  const p = new Kind(), r = w / 2, s = y + h - (gothic ? r * 1.7 : r);
  p.moveTo(x - r, y); p.lineTo(x - r, s);
  if (gothic) { p.quadraticCurveTo(x - r, s + r * 1.05, x, y + h); p.quadraticCurveTo(x + r, s + r * 1.05, x + r, s); } else p.absarc(x, s, r, PI, 0, true);
  p.lineTo(x + r, y); p.lineTo(x - r, y);
  return p;
}
const outline = pts => new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y)));
/** Płyta o dowolnym obrysie (x, y) i grubości d wzdłuż Z, licząc od z = 0. */
const slab = (shape, d, holes = [], n = 10) => { shape.holes.push(...holes); return new THREE.ExtrudeGeometry(shape, { depth: d, bevelEnabled: false, curveSegments: n }); };
/** Ta sama płyta postawiona w poprzek drogi: x obrysu to bok, a grubość leży wzdłuż jazdy. */
const across = d => ({ at: [-d / 2, 0, 0], rot: [0, PI / 2, 0] });
/** Ostrołukowa wnęka albo okno na froncie w miejscu z. */
const niche = (b, x, y, z, w, h, color, { gothic = true, n = 6, ...o } = {}) => b.add(new THREE.ShapeGeometry(opening(0, 0, w, h, gothic, THREE.Shape), n), color, { at: [x, y, z - 0.03], rot: [0, PI, 0], shade: [0.7, 1.1], ...o });
/** Ściany nad dowolnym obrysem [x, z], z oknami co `step` metrów. */
export function prism(b, pts, y0, y1, color, { step = 2.2, floors, grain = 'okna', shade = [0.88, 1.04], ...o }) {
  let u = 0; const cx = pts.reduce((a, p) => a + p[0], 0) / pts.length, cz = pts.reduce((a, p) => a + p[1], 0) / pts.length;
  pts.forEach((p, i) => {
    const q = pts[(i + 1) % pts.length], v = u + Math.max(0.5, Math.round((Math.hypot(q[0] - p[0], q[1] - p[1]) / step) * 2) / 2), out = [(p[0] + q[0]) / 2 - cx, 0, (p[1] + q[1]) / 2 - cz], A = [p[0], y0, p[1]], B = [q[0], y0, q[1]], C = [q[0], y1, q[1]], D = [p[0], y1, p[1]];
    b.face([A, B, C], color, { out, ks: [shade[0], shade[0], shade[1]], uv: [[u, 0], [v, 0], [v, floors]], grain, ...o }).face([A, C, D], color, { out, ks: [shade[0], shade[1], shade[1]], uv: [[u, 0], [v, floors], [u, floors]], grain, ...o });
    u = v;
  });
}
/** Pozioma płyta o obrysie [x, z]. */
const plate = (b, pts, y, h, color, o = {}) => b.add(slab(outline(pts.map(([x, z]) => [x, -z])), h), color, { at: [0, y, 0], rot: [-PI / 2, 0, 0], ...o });
/** Rura spustowa z kolankiem i obejmami. */
export function pipe(b, x, h, color = 0x7d868a) { b.add(cyl(0.06, 0.06, h - 0.2, 6), color, { at: [x, h / 2, -0.12], soft: 'gladko', gloss: 0.3 }).add(cyl(0.065, 0.065, 0.34, 6), color, { at: [x, 0.16, -0.22], rot: [0.9, 0, 0] }); for (let y = 2.2; y < h; y += 3.4) b.add(box(0.17, 0.06, 0.17), 0x3b4246, { at: [x, y, -0.11] }); }
/** Balkon z żelazną balustradą: x to środek, y podłoga. */
export function rail(b, x, y, w, deep, lod, iron = 0x24282c, floor = 0xe6dcc6) {
  b.add(box(w, 0.14, deep), floor, { at: [x, y - 0.07, -deep / 2], shade: [0.7, 1] }); if (lod < 2) { b.add(box(w, 0.5, 0.04), iron, { at: [x, y + 0.45, -deep + 0.05] }); return; }
  for (const v of [0.08, 0.92]) { b.add(box(w, 0.045, 0.045), iron, { at: [x, y + v, -deep + 0.05] }); for (const s of [-1, 1]) b.add(box(0.045, 0.045, deep), iron, { at: [x + s * w / 2, y + v, -deep / 2] }); }
  const n = Math.round(w / 0.2); for (let i = 0; i <= n; i++) b.add(plane(0.035, 0.84), iron, { at: [x - w / 2 + (i / n) * w, y + 0.5, -deep + 0.03], rot: [0, PI, 0] }); for (const s of [-1, 1]) b.add(box(0.1, 0.34, deep * 0.8), floor, { at: [x + s * w * 0.36, y - 0.28, -deep * 0.38], shade: [0.6, 0.9] });
}
/** Pionowy szyld wystający nad chodnik, z napisem po obu stronach. slot od 0 do 3. */
export function vertical(b, x, y, h, w, color, lod, slot = 0) {
  b.add(box(0.3, h, w), color, { at: [x, y, -w / 2 - 0.22], glow: -0.9, shade: [0.94, 1.04] }); if (!lod) return;
  for (const s of [-1, 1]) label(b, FULL, h - 0.12, w - 0.1, { at: [x + s * 0.165, y, -w / 2 - 0.22], ry: (s * PI) / 2, grain: 'szyld', slot: 8 + slot, down: true, glow: 0.08 }); if (lod > 1) for (const k of [-0.4, 0.4]) b.add(box(0.07, 0.07, 0.3), 0x3b4045, { at: [x, y + k * h, -0.1] });
}
export const base = (b, w, d, z = d / 2, color = 0x8f877c, y = 0.06) => b.add(box(w, 4, d), color, { at: [0, y - 2, z], shade: [0.6, 0.95], grain: 'mur' });

// ---------- domy w rzędzie ----------
// lod: 2 z bliska, 1 zwykły, 0 daleki.
const GREENS = [0x2f5a48, 0x7a2f33, 0x2c4a6e, 0x8a6a2c];
/** Parter ze sklepem: witryny, brama, szyld i markiza. */
export function shop(b, w, h, lod, { wall = 0xffffff, tint = 1, grain = 'tynk', panes = 3, awning = 0, stripes = false, wide = false, first = 0, sign = 0x2f3b3a, frame = 0xf0e8d8, gate = 0x5a3a28, d = 12 } = {}) {
  walls(b, w, h, d, { z: d / 2, cols: w, floors: h, side: d, grain: grain === 'tynk' ? grain : 'mur', color: wall, tint, shade: [0.72, 0.92], back: false });
  const gap = 2.1, span = (w - gap - 0.9) / 2, top = h * 0.72, low = h * 0.13;
  // Dom na rogu ma też wystawę i okno od strony przecznicy.
  for (const s of [-1, 1]) for (const [z, u, tall, kind] of [[2.9, 3.8, h * 0.56, 'witryna'], [d * 0.62, 2.6, h * 0.7, 'okna']]) b.add(plane(u, tall), kind === 'okna' ? wall : 0xffffff, { at: [s * (w / 2 + 0.03), h * 0.44, z], rot: [0, (s * PI) / 2, 0], grain: kind, cells: [kind === 'okna' ? 1 : 2, 1], tint: kind === 'okna' ? tint : 0, shade: kind === 'okna' ? [0.8, 0.9] : [1, 1] });
  for (const s of [-1, 1]) {
    const x = s * (gap / 2 + span / 2 + 0.1), at = (u, y, z) => [x + u, y, z]; b.add(plane(span, h * 0.62), 0xffffff, { at: at(0, h * 0.41, -0.06), rot: [0, PI, 0], grain: 'witryna', cells: [panes - 1 || 1, 1] });
    if (!lod) continue;
    if (!wide) { b.add(box(span + 0.2, 0.62, 0.2), sign, { at: at(0, h * 0.84, -0.08), shade: [0.8, 1.1] }); label(b, FULL, Math.min(span, 5), Math.min(span, 5) / 8 + 0.06, { at: at(0, h * 0.84, -0.19), ry: PI, grain: 'szyld', slot: first + (s > 0 ? 1 : 0), glow: 0.06 }); }
    // Rama wystawy, cokół i podział szyby wystają ze ściany, więc światło kładzie na nich cień.
    b.add(box(span + 0.24, low, 0.2), frame, { at: at(0, low / 2 + 0.04, -0.08), shade: [0.55, 0.95] }); if (lod > 1) { for (const e of [-1, 1]) b.add(box(0.16, top, 0.2), frame, { at: at(e * (span / 2 + 0.04), top / 2 + 0.05, -0.09), shade: [0.75, 1.05] }); b.add(box(span, 0.09, 0.14), frame, { at: at(0, top + 0.02, -0.09) }).add(box(span, 0.05, 0.08), frame, { at: at(0, h * 0.56, -0.08) }); }
    if (!awning) continue;
    const wide2 = span + 0.1, k = wide2 / 8; b.add(box(wide2, 0.07, 1.5), awning, { at: at(0, h * 0.7, -0.76), rot: [-0.42, 0, 0], shade: [0.85, 1.05] }).add(box(wide2, 0.24, 0.04), 0xfff6e6, { at: at(0, h * 0.58, -1.46) });
    if (lod > 1 && stripes) for (let i = 0; i < 8; i++) { const u = (i - 3.5) * k; if (i % 2) b.add(plane(k, 1.5), 0xfaf3e4, { at: at(u, h * 0.7 + 0.04, -0.778), rot: [-PI / 2 - 0.42, 0, 0], shade: [0.9, 1.05] }); else b.add(plane(k, 0.24), awning, { at: at(u, h * 0.58, -1.484), rot: [0, PI, 0] }); }
  }
  if (lod && wide) { b.add(box(w - 0.6, 0.74, 0.24), sign, { at: [0, h * 0.86, -0.1], shade: [0.8, 1.1] }); label(b, FULL, 5.2, 0.66, { at: [0, h * 0.86, -0.23], ry: PI, grain: 'szyld', glow: 0.06 }); }
  if (lod > 1) {
    // Szyldzik na wysięgniku, kinkiety przy bramie i numer domu
    const x = w / 2 - 0.42, y = h * 0.93; tube(b, [x, y, -0.02], [x, y, -1.05], 0.025, 0.02, 0x23272a, { sides: 4 }); tube(b, [x, y - 0.4, -0.02], [x, y, -0.6], 0.015, 0.015, 0x23272a, { sides: 3 }); b.add(box(0.07, 0.86, 0.62), 0x23272a, { at: [x, y - 0.48, -0.68] }); for (const s of [-1, 1]) label(b, [0, 0.38, 1, 0.62], 0.56, 0.8, { at: [x + s * 0.04, y - 0.48, -0.68], ry: (s * PI) / 2, grain: 'plakat', slot: 2, glow: -0.5 });
    for (const s of [-1, 1]) b.add(box(0.12, 0.26, 0.14), 0xffe2a8, { at: [s * 1.12, h * 0.6, -0.16], glow: -1.7 }).add(box(0.16, 0.05, 0.18), 0x23272a, { at: [s * 1.12, h * 0.6 + 0.15, -0.16] }); b.add(box(0.34, 0.24, 0.03), 0x1f4f8f, { at: [0.98, h * 0.48, -0.03] }).add(box(2, 0.12, 0.5), 0x9b9184, { at: [0, 0.08, -0.2] });
  }
  if (lod) { if (lod > 1) niche(b, 0, 0.05, -0.02, 1.9, h * 0.8, 0xe9dfca, { gothic: false }); niche(b, 0, 0.05, -0.07, 1.5, h * 0.74, gate, { gothic: false, grain: 'pion' }); }
}
/** Wrocławska kamienica. kind: 0 schodkowy szczyt, 1 dach z lukarnami, 2 falisty barokowy szczyt. */
const kamienica = (kind, lod) => b => {
  const W = 9.96, D = 12, G = 3.9, F = 3.15, n = [3, 4, 3][kind], H = G + n * F, trim = 0xf7efdf, roof = [0xa04a34, 0x8f4a38, 0xb0573a][kind];
  base(b, W, D); shop(b, W, G, lod, { awning: kind !== 1 ? [0xc2413a, 0, 0x2f6a58][kind] : 0, stripes: kind === 0, sign: GREENS[kind], frame: [0x5a3a28, 0xf0e8d8, 0x2f4a40][kind] });
  walls(b, W, H - G, D, { y: G, z: D / 2, cols: [4, 3, 4][kind], floors: n, tint: 1 });
  if (lod) {
    for (const [y, t, o] of [[G, 0.3, 0.22], [H - 0.1, 0.34, 0.3]]) b.add(box(W, t, o * 2), trim, { at: [0, y, 0], shade: [0.75, 1.02] });
    if (lod > 1) { for (const x of [-1, 1]) b.add(box(0.5, H - G, 0.18), trim, { at: [x * (W / 2 - 0.26), (H + G) / 2, -0.05], shade: [0.86, 1] }); for (let i = 1; i < n; i++) b.add(box(W - 1, 0.1, 0.14), trim, { at: [0, G + i * F, -0.02] }); pipe(b, W / 2 - 0.02, H); }
    if (kind === 1) for (const x of [-3.32, 3.32]) rail(b, x, G + F + 0.1, 2, 0.8, lod); else if (kind === 2) rail(b, 0, G + F + 0.1, 4.6, 0.85, lod);
  }
  if (kind === 1) {
    gableRoof(b, { w: W, h: 4.6, d: D, y: H, z: D / 2, eave: 0.35, side: 0, color: roof, board: 0 }); gables(b, { w: W, h: 4.6, d: D, y: H, z: D / 2, color: 0xd9c9ac });
    if (lod) for (const x of [-2.6, 0, 2.6]) { b.add(box(1.5, 1.5, 2.4), 0xffffff, { at: [x, H + 1.35, 1.9], tint: 1, shade: [0.8, 1] }); pane(b, x, H + 1.4, 0.7, 0.8, 1, { fine: lod > 1 }); b.add(box(1.9, 0.14, 2.7), roof, { at: [x, H + 2.2, 1.85], rot: [0.16, 0, 0], grain: 'dachowka' }); }
    if (lod) for (const x of [-3.9, 3.9]) b.add(box(0.8, 2.2, 1.1), 0xa8654e, { at: [x, H + 4.2, D / 2 + 1], grain: 'mur' });
    return;
  }
  const R = 5.2; gableRoof(b, { axis: 'z', w: D, h: R, d: W, y: H, z: D / 2, eave: 0, side: 0, color: roof, board: 0 });
  if (kind === 0) {
    for (let i = 0; i < 5; i++) { const w = W * (1 - i * 0.205), y = H + i * 1.24; b.add(box(w, 1.26, 0.55), 0xffffff, { at: [0, y + 0.62, 0.02], tint: 1, shade: [0.92, 1.03] }); if (lod) b.add(box(w + 0.24, 0.16, 0.75), trim, { at: [0, y + 1.28, 0.02] }); }
    if (lod) { for (const [x, y] of [[-1.7, 1.5], [1.7, 1.5], [0, 3.9]]) pane(b, x, H + y, -0.24, 0.8, 1.15, { fine: lod > 1, arch: true }); b.add(ball(0.26, 1), 0xd9a83a, { at: [0, H + 6.75, 0], gloss: 0.8, ...SMOOTH }); }
  } else {
    const s = new THREE.Shape(); s.moveTo(-W / 2, 0); s.quadraticCurveTo(-W / 2 + 0.2, 2, -3.1, 2.3); s.quadraticCurveTo(-3.3, 4.6, -1.7, 4.8); s.absarc(0, 4.7, 1.7, PI, 0, true); s.quadraticCurveTo(3.3, 4.6, 3.1, 2.3); s.quadraticCurveTo(W / 2 - 0.2, 2, W / 2, 0); s.lineTo(-W / 2, 0);
    b.add(slab(s, 0.6, [], lod > 1 ? 8 : 4), 0xffffff, { at: [0, H, -0.24], tint: 1, shade: [0.9, 1.04] });
    if (lod) { for (const [x, y] of [[-1.5, 1.2], [1.5, 1.2]]) pane(b, x, H + y, -0.26, 0.85, 1.2, { fine: lod > 1 }); b.add(disc(0.72, 16), 0x3b5c74, { at: [0, H + 4.2, -0.3], rot: [0, PI, 0], gloss: 0.8 }).add(ring(0.8, 0.12, 16, 4), trim, { at: [0, H + 4.2, -0.28] }); for (const x of [-4.5, 4.5]) b.add(lathe([[0.3, 0], [0.42, 0.4], [0.18, 0.8], [0.3, 1.1], [0, 1.5]], 8), trim, { at: [x, H + 0.1, 0], ...SMOOTH }); }
  }
};
/** Paryska kamienica z epoki Haussmanna: jasny kamień, żelazne balkony i cynkowy dach z lukarnami. */
const paryska = (kind, lod) => b => {
  const W = 13.96, D = 13, G = 4.4, F = 3.25, n = kind ? 4 : 5, H = G + n * F, zinc = kind ? 0x69788a : 0x74818e, cols = kind ? 5 : 6;
  base(b, W, D); shop(b, W, G, lod, { awning: [0xb03a34, 0x2d5f4a][kind], stripes: kind === 0, sign: [0x6e2430, 0x1f4438][kind], frame: [0x5a1f2a, 0x1f4438][kind], gate: 0x2f4a5c, panes: 4, d: D });
  walls(b, W, H - G, D, { y: G, z: D / 2, cols, floors: n, grain: 'ciosy', tint: 1 }); if (lod > 1) pipe(b, W / 2 - 0.02, H, 0x8b9298);
  const slope = (y0, z0, y1, z1, k) => { quad(b, [-W / 2, y0, z0], [W / 2, y0, z0], [W / 2, y1, z1], [-W / 2, y1, z1], zinc, { out: [0, 0.4, -1], ks: [k, k, k * 1.12], gloss: 0.25 }); quad(b, [-W / 2, y0, D - z0], [W / 2, y0, D - z0], [W / 2, y1, D - z1], [-W / 2, y1, D - z1], zinc, { out: [0, 0.4, 1], ks: [k, k, k * 1.12] }); };
  slope(H, 0.1, H + 3.1, 1.25, 0.86); slope(H + 3.1, 1.25, H + 4.7, D / 2, 1.1);
  for (const s of [-1, 1]) for (const t of [[[0.1, 0], [D - 0.1, 0], [D - 1.25, 3.1]], [[0.1, 0], [D - 1.25, 3.1], [1.25, 3.1]], [[1.25, 3.1], [D - 1.25, 3.1], [D / 2, 4.7]]]) b.face(t.map(([z, y]) => [(s * W) / 2, H + y, z]), 0xd9cdb4, { out: [s, 0, 0] });
  if (!lod) return;
  b.add(box(W, 0.42, 0.9), 0xf6eedd, { at: [0, H, 0], shade: [0.72, 1.02] }).add(box(W, 0.3, 0.5), 0xf6eedd, { at: [0, G, 0], shade: [0.8, 1] });
  for (const i of [1, n - 1]) {
    // Ciągły balkon na drugim i na ostatnim piętrze
    const y = G + i * F; b.add(box(W - 0.2, 0.18, 1), 0xe6dcc6, { at: [0, y - 0.05, -0.45], shade: [0.7, 1] });
    if (lod > 1) { for (const v of [0.12, 0.98]) b.add(box(W - 0.3, 0.05, 0.05), 0x24282c, { at: [0, y + v, -0.92] }); for (let x = -W / 2 + 0.3; x < W / 2 - 0.2; x += 0.42) b.add(plane(0.04, 0.86), 0x24282c, { at: [x, y + 0.55, -0.93], rot: [0, PI, 0] }); } else b.add(box(W - 0.3, 0.5, 0.04), 0x3a3f44, { at: [0, y + 0.6, -0.92] });
  }
  for (let i = 0; i < cols - 1; i++) { const x = (i - (cols - 2) / 2) * (W / cols); b.add(box(1.25, 1.9, 1.3), 0xeee4d0, { at: [x, H + 1.35, 0.8], shade: [0.82, 1] }).add(plane(0.8, 1.35), 0xffffff, { at: [x, H + 1.35, 0.13], rot: [0, PI, 0], grain: 'okna', cells: [1, 1], shade: [1, 1] }).add(cyl(0.68, 0.68, 1.4, lod > 1 ? 12 : 6), zinc, { at: [x, H + 2.25, 0.8], rot: [PI / 2, 0, 0], scale: [1, 1, 0.55], ...SMOOTH }); }
  for (const x of kind ? [-5.2] : [-5.6, 5.8]) { b.add(box(0.9, 2.4, 3), 0xc9a98c, { at: [x, H + 4.6, D / 2], grain: 'mur' }); if (lod > 1) for (let i = 0; i < 5; i++) b.add(cyl(0.12, 0.15, 0.5, 6), 0xb5623f, { at: [x, H + 6, D / 2 - 1.1 + i * 0.55] }); }
};
/** Ceglany dom z Brooklynu ze schodami do drzwi. */
const brownstone = lod => b => {
  const W = 11.96, D = 13, G = 1.5, F = 3.4, H = G + 4 * F, trim = 0x5b4034;
  base(b, W, D, D / 2, 0x7b6a5e); walls(b, W, H, D, { z: D / 2, cols: 4, floors: 4, grain: 'cegla', tint: 1 }); if (lod > 1) pipe(b, W / 2 - 0.02, H, 0x3b3330);
  b.add(box(W, 0.9, 1.1), trim, { at: [0, H, 0], shade: [0.7, 1.05] }).add(box(W, 0.3, D), 0x6e6a66, { at: [0, H + 0.1, D / 2] });
  if (!lod) return;
  if (lod > 1) for (let x = -5.4; x < 5.6; x += 1.2) b.add(box(0.22, 0.6, 0.35), trim, { at: [x, H - 0.55, -0.3] });
  b.add(box(W, 0.2, 0.34), trim, { at: [0, G + F * 0.98, 0] });
  const x = -3.6;
  for (let i = 0; i < 5; i++) b.add(box(2.1, 0.3, 0.42), 0x8a6452, { at: [x, 0.13 + i * 0.3, -2.1 + i * 0.42], shade: [0.8, 1.05] });
  for (const s of [-1, 1]) { b.add(box(0.26, 1, 2.3), 0x7b5646, { at: [x + s * 1.2, 0.6, -1.1], rot: [-0.56, 0, 0] }); if (lod > 1) tube(b, [x + s * 1.2, 1.2, -2.2], [x + s * 1.2, 2.5, -0.1], 0.04, 0.04, 0x1f2326, { sides: 4 }); }
  door(b, x, G, -0.04, 1.25, 2.4, 0x3f2a22, { frame: trim, fine: lod > 1 }); b.add(box(2.2, 0.26, 0.8), trim, { at: [x, G + 2.9, -0.2] });
  if (lod > 1) { b.add(ball(0.55, 1), 0x4f8f3a, { at: [1.4, 0.5, -0.9], scale: [2.6, 0.9, 0.8], jitter: 0.08, soft: true, shade: [0.5, 1.1] }); for (const [cx, cz] of [[3.6, 5], [-1, 9]]) b.add(box(0.9, 1.6, 0.9), 0x8c4a38, { at: [cx, H + 0.9, cz], grain: 'mur' }); }
};
/** Drewniany zbiornik na wodę, znak nowojorskich dachów. */
export const tank = (b, x, y, z, k = 1) => { for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) tube(b, [x + i * 1.1 * k, y, z + j * 1.1 * k], [x + i * 0.9 * k, y + 2.2 * k, z + j * 0.9 * k], 0.1, 0.1, 0x3b3d40, { sides: 4 }); b.add(cyl(1.5 * k, 1.6 * k, 2.8 * k, 10), 0x8a6242, { at: [x, y + 3.6 * k, z], ...SMOOTH, grain: 'pion' }).add(cone(1.75 * k, 1.1 * k, 10), 0x5a4a40, { at: [x, y + 5.5 * k, z], ...SMOOTH }); };
const czynszowka = lod => b => {
  const W = 11.96, D = 14, G = 4, F = 3.1, n = 5, H = G + n * F;
  base(b, W, D, D / 2, 0x6f655e); shop(b, W, G, lod, { awning: 0x2f6a4a, stripes: true, sign: 0xb5402f, frame: 0x33302e, gate: 0x33302e, d: D }); walls(b, W, H - G, D, { y: G, z: D / 2, cols: 4, floors: n, grain: 'cegla', tint: 1 });
  b.add(box(W, 0.8, 0.9), 0x4f5a4e, { at: [0, H, 0], shade: [0.7, 1.05] }).add(box(W, 0.3, D), 0x6e6a66, { at: [0, H + 0.05, D / 2] });
  if (!lod) return;
  tank(b, 2.4, H, 8);
  // Żelazne schody pożarowe
  const iron = 0x23272a;
  for (let i = 1; i < n; i++) {
    const y = G + i * F - 0.1; b.add(box(5.4, 0.08, 1.15), iron, { at: [0, y, -0.6] });
    if (lod > 1) { for (const v of [0.5, 1]) tube(b, [-2.7, y + v, -1.15], [2.7, y + v, -1.15], 0.03, 0.03, iron, { sides: 3 }); for (let x = -2.7; x < 2.8; x += 0.9) b.add(box(0.05, 1, 0.05), iron, { at: [x, y + 0.5, -1.15] }); } else b.add(box(5.4, 0.35, 0.04), iron, { at: [0, y + 0.75, -1.15] });
    if (i < n - 1) { const s = i % 2 ? 1 : -1; for (const z of [-0.95, -0.45]) tube(b, [-1.9 * s, y, z], [1.9 * s, y + F, z], 0.05, 0.05, iron, { sides: 3 }); }
  }
};
/** Kamienny wieżowiec z lat trzydziestych, zwężany piętrami. */
const wiezowiec = lod => b => {
  const steps = [[23.9, 24, 0, 27], [18.5, 19, 27, 66], [12.5, 13, 66, 88]];
  base(b, 23.9, 24, 12, 0x77716a); b.add(box(23.9, 5.6, 24), 0x8d857a, { at: [0, 2.8, 12], shade: [0.7, 1] });
  for (const s of [-1, 1]) b.add(plane(9, 4), 0xffffff, { at: [s * 6.4, 2.6, -0.06], rot: [0, PI, 0], grain: 'witryna', cells: [4, 1] }); if (lod) for (const s of [-1, 1]) { b.add(box(9.4, 0.8, 0.3), 0x2c3a36, { at: [s * 6.4, 5, -0.1] }); label(b, FULL, 5.4, 0.68, { at: [s * 6.4, 5, -0.27], ry: PI, grain: 'szyld', slot: s > 0 ? 1 : 0, glow: 0.06 }); if (lod > 1) { for (let i = 0; i <= 4; i++) b.add(box(0.16, 4.1, 0.2), 0xb9a06a, { at: [s * 6.4 + (i / 4 - 0.5) * 9, 2.55, -0.12], gloss: 0.4 }); b.add(box(9.2, 0.5, 0.24), 0x4a4640, { at: [s * 6.4, 0.3, -0.1] }); } }
  if (lod) { b.add(box(3.4, 4.6, 0.4), 0xc9a24a, { at: [0, 2.3, -0.1], gloss: 0.6 }).add(plane(2.6, 3.8), 0xffffff, { at: [0, 2, -0.32], rot: [0, PI, 0], grain: 'witryna', cells: [2, 1] }).add(box(5, 0.35, 2), 0x2c3a36, { at: [0, 4.9, -1] }); }
  for (const [w, d, y0, y1] of steps) {
    const y = y0 || 5.6; walls(b, w, y1 - y, d, { y, z: 12, cols: Math.round(w / 2.3), floors: Math.round((y1 - y) / 3.7), grain: 'ciosy', tint: 1 });
    b.add(box(w + 0.7, 1, d + 0.7), 0xffffff, { at: [0, y1, 12], tint: 1, shade: [0.75, 1.08] });
    if (lod > 1) for (const x of [-1, 1]) for (const z of [-1, 1]) b.add(box(1.2, 2.6, 1.2), 0xffffff, { at: [x * (w / 2 - 0.5), y1 + 1.2, 12 + z * (d / 2 - 0.5)], tint: 1, shade: [0.8, 1.05] });
  }
  if (lod) { tank(b, -8.4, 27.4, 5, 1.1); tank(b, 7, 66.4, 6.5); }
  b.add(box(7, 5, 7), 0xffffff, { at: [0, 91, 12], tint: 1, shade: [0.8, 1.05] }).add(cyl(0.1, 0.35, 12, 5), 0x9aa0a6, { at: [0, 99, 12] }).add(ball(0.5, 0), 0xff3a30, { at: [0, 105, 12], glow: -2 });
};
const szklany = lod => b => {
  const H = 104; base(b, 23, 24, 12, 0x77787a); walls(b, 21, 7, 22, { z: 12, cols: 7, floors: 1, grain: 'witryna' }); b.add(box(23, 0.6, 24), 0xd9dcde, { at: [0, 7.2, 12] });
  walls(b, 22.4, H - 7.5, 23.4, { y: 7.5, z: 12, cols: 9, floors: 27, grain: 'szklo', tint: 1, gloss: 0.35 });
  if (lod) for (const x of [-11.25, 11.25]) for (const z of [0.25, 23.75]) b.add(box(0.5, H - 7.5, 0.5), 0xe9edf0, { at: [x, (H + 7.5) / 2, z], gloss: 0.5 });
  b.add(box(22.8, 1, 23.8), 0xc9d0d5, { at: [0, H, 12] }).add(box(13, 4.5, 13), 0x8a939b, { at: [0, H + 2.5, 12] }).add(ball(0.5, 0), 0xff3a30, { at: [5, H + 5.4, 12], glow: -2 });
};
/** Budynek z Times Square: ekrany świecą w dzień i w nocy. */
const ekran = lod => b => {
  const H = 44; base(b, 23.9, 20); walls(b, 23.9, H, 20, { z: 10, cols: 9, floors: 12, grain: 'biuro', tint: 1 }); b.add(plane(23, 5), 0xffffff, { at: [0, 2.8, -0.08], rot: [0, PI, 0], grain: 'witryna', cells: [7, 1] }).add(box(24.2, 1, 20.4), 0x4b5056, { at: [0, H, 10] });
  const S = [[-6, 14, 10.4, 14, 0xff3d7a, 0xffd34d], [5.8, 11.4, 11, 8.4, 0x1fb6ff, 0xffffff], [5.8, 21.8, 11, 10.6, 0xffb21f, 0xd7263d], [-6, 29, 10.4, 13, 0x7b4dff, 0x5dffe0], [5.8, 34.8, 11, 12.6, 0x19d98a, 0xffffff]];
  for (const [i, [x, y, w, h, c, c2]] of S.entries()) {
    b.add(box(w + 0.6, h + 0.6, 0.9), 0x15171c, { at: [x, y, -0.35] }).add(plane(w, h), c, { at: [x, y, -0.83], rot: [0, PI, 0], glow: 0.62, shade: [0.72, 1.15] });
    if (lod && h > 10) { label(b, [0, 0.3, 1, Math.min(0.7, (0.5 * h) / w)], w, h, { at: [x, y, -0.86], ry: PI, grain: 'plakat', slot: [0, 1, 1, 2, 3][i], glow: 0.5 }); continue; }
    if (lod) { b.add(disc(Math.min(w, h) * 0.3, 20), c2, { at: [x + w * 0.16, y + h * 0.08, -0.93], rot: [0, PI, 0], glow: 0.7 }).add(plane(w * 0.7, h * 0.09), c2, { at: [x, y - h * 0.33, -0.93], rot: [0, PI, 0], glow: 0.7 }); if (lod > 1) b.add(disc(Math.min(w, h) * 0.17, 16), c, { at: [x + w * 0.16, y + h * 0.08, -1.03], rot: [0, PI, 0], glow: 0.62 }).add(plane(w * 0.42, h * 0.05), 0xffffff, { at: [x, y - h * 0.43, -0.93], rot: [0, PI, 0], glow: 0.8 }); }
  }
  b.add(box(23.4, 0.7, 0.5), 0xffffff, { at: [0, 6.1, -0.3], glow: 0.7 });
};
const biurowiec = lod => b => {
  const W = 11.9, D = 14, G = 4, H = 27; base(b, W, D); walls(b, W, G, D, { z: D / 2, cols: 4, floors: 1, grain: 'witryna' }); b.add(box(W, 0.6, 1.1), 0x5b6268, { at: [0, G, 0] });
  walls(b, W, H - G, D, { y: G, z: D / 2, cols: 5, floors: 7, grain: 'biuro', tint: 1 }); b.add(box(W, 0.9, D), 0xffffff, { at: [0, H + 0.2, D / 2], tint: 1, shade: [0.8, 1] });
  if (!lod) return;
  b.add(box(3.4, 1.8, 4), 0xb9bec2, { at: [-2.4, H + 1.5, 8] }).add(box(2, 1.2, 2), 0x8f969b, { at: [3, H + 1.2, 4.6] }); if (lod > 1) for (const x of [2.5, 3.5]) b.add(cyl(0.38, 0.38, 0.1, 10), 0x3b4045, { at: [x, H + 1.85, 4.6] });
  vertical(b, W / 2 - 0.5, 13, 10, 1.3, 0x2f6fd8, lod); b.add(box(6.4, 0.8, 0.2), 0x2b3136, { at: [-1.6, G + 0.05, -0.56] }); label(b, FULL, 6.2, 0.72, { at: [-1.6, G + 0.05, -0.68], ry: PI, grain: 'szyld', slot: 4, glow: 0.08 });
  for (const x of [-W / 2 + 0.15, -W / 6, W / 6, W / 2 - 0.15]) b.add(box(0.3, G, 0.24), 0x8d9296, { at: [x, G / 2, -0.06] });
};
const neonowiec = lod => b => {
  const W = 11.9, D = 14, H = 25; base(b, W, D); walls(b, W, 4, D, { z: D / 2, cols: 4, floors: 1, grain: 'witryna' }); walls(b, W, H - 4, D, { y: 4, z: D / 2, cols: 5, floors: 6, grain: 'biuro', tint: 1 }); b.add(box(W, 0.9, D), 0xffffff, { at: [0, H + 0.2, D / 2], tint: 1 });
  b.add(box(W - 0.2, 1.5, 0.5), 0xe8323f, { at: [0, 4.6, -0.25], glow: -1.2 }).add(box(7.4, 5, 0.6), 0x15171c, { at: [-1.6, 20, -0.25] }).add(plane(7, 4.6), 0x29b6ff, { at: [-1.6, 20, -0.58], rot: [0, PI, 0], glow: 0.55, shade: [0.7, 1.15] });
  vertical(b, W / 2 - 0.5, 14, 13, 1.6, 0xff2f72, lod, 1); vertical(b, -W / 2 + 0.5, 10, 7, 0.95, 0x1fae7a, lod, 2);
  if (!lod) return;
  b.add(disc(1.5, 18), 0xffe14d, { at: [-0.4, 20.2, -0.61], rot: [0, PI, 0], glow: 0.7 }).add(plane(3, 0.4), 0xffffff, { at: [-2.6, 18.4, -0.61], rot: [0, PI, 0], glow: 0.7 });
  label(b, FULL, W - 0.5, 1.36, { at: [0, 4.6, -0.52], ry: PI, grain: 'szyld', slot: 4, glow: 0.1 });
  for (const [y, c, slot] of [[8.4, 0xffb01f, 5], [11.6, 0xffffff, 6], [14.8, 0x7ddc3a, 7]]) { b.add(box(7.4, 1.06, 0.3), c, { at: [-1.2, y, -0.2], glow: -1.1 }); label(b, FULL, 7.2, 0.92, { at: [-1.2, y, -0.37], ry: PI, grain: 'szyld', slot, glow: 0.08 }); }
};
/** Dwie drewniane pracownie pod wspólnym dachem, z zasłonkami i lampionami. */
const domek = lod => b => {
  const W = 11.9, D = 9, wood = 0x6b4630, tile = 0x46525c; base(b, W, D); walls(b, W, 3.2, D, { z: D / 2, cols: 4, floors: 1, grain: 'witryna' }); b.add(box(W - 0.4, 2.9, D - 1.6), 0xffffff, { at: [0, 4.9, D / 2 + 0.5], tint: 1, grain: 'tynk', shade: [0.84, 1.02] });
  b.add(box(W + 0.3, 0.16, 2.1), tile, { at: [0, 3.45, -0.25], rot: [-0.32, 0, 0], grain: 'dachowka' }); gableRoof(b, { w: W - 0.2, h: 2.4, d: D - 1.4, y: 6.3, z: D / 2 + 0.5, eave: 0.8, side: 0.25, color: tile, board: 0 }); gables(b, { w: W - 0.4, h: 2.4, d: D - 1.6, y: 6.3, z: D / 2 + 0.5, color: 0xe6d8bf });
  if (!lod) return;
  for (const x of [-5.85, -2, 0, 2, 5.85]) b.add(box(0.2, 3.2, 0.2), wood, { at: [x, 1.6, -0.08] }); b.add(box(W, 0.24, 0.24), wood, { at: [0, 3.05, -0.08] }).add(box(W, 0.6, 0.2), wood, { at: [0, 0.3, -0.05], grain: 'deski' });
  for (const x of [-3, 3]) { b.add(plane(3.6, 1.5), 0xfff0cc, { at: [x, 5.1, 1.26], rot: [0, PI, 0], glow: -0.7 }); if (lod > 1) for (let i = -4; i <= 4; i++) b.add(box(0.06, 1.6, 0.08), wood, { at: [x + i * 0.42, 5.1, 1.22] }); b.add(box(3.9, 0.12, 0.2), wood, { at: [x, 5.95, 1.2] }).add(box(3.9, 0.12, 0.2), wood, { at: [x, 4.25, 1.2] }); }
  [[-3.9, 0x2c3f7a], [3.9, 0xb5322c]].forEach(([x, c]) => { for (let i = 0; i < 3; i++) b.add(box(0.78, 0.8, 0.04), c, { at: [x + (i - 1) * 0.84, 2.55, -0.32], shade: [0.9, 1.05] }).add(disc(0.18, 8), 0xffffff, { at: [x + (i - 1) * 0.84, 2.55, -0.35], rot: [0, PI, 0] }); });
  for (const x of [-1.2, 1.2]) paper(b, x, 2.45, -0.55, 0.3, lod > 1 ? 10 : 6);
};
/** Papierowy lampion. */
function paper(b, x, y, z, r, n = 9, color = 0xe23a26) { b.add(lathe([[r * 0.5, -r * 1.25], [r * 0.95, -r * 0.8], [r * 1.08, 0], [r * 0.95, r * 0.8], [r * 0.5, r * 1.25]], n), color, { at: [x, y, z], ...SMOOTH, glow: -1.15, shade: [0.82, 1.1] }); for (const s of [-1, 1]) b.add(cyl(r * 0.56, r * 0.56, r * 0.24, n), 0x1f1d1c, { at: [x, y + s * r * 1.32, z] }); }

// ---------- na chodniku ----------
/** Krasnal z brązu, wysoki na jakieś 70 cm. prop: 'latarka', 'kwiat', 'rower' albo nic. */
function gnome(b, x, z, k, ry, prop = null, y = 0) {
  const c = Math.cos(ry), s = Math.sin(ry), at = (u, v, w) => [x + (u * c + w * s) * k, y + v * k, z + (w * c - u * s) * k], M = 0xa8743c, o = { ...SMOOTH, gloss: 0.55, shade: [0.72, 1.12] }, put = (g, color, p, more = {}) => b.add(g, color, { at: at(...p), scale: k, rot: [0, ry, 0], ...o, ...more }), limb = (p, q, r) => tube(b, at(...p), at(...q), r * k, r * 0.85 * k, M, { sides: 6, open: false, gloss: 0.55 });
  const ride = prop === 'rower', up = ride ? 0.2 : 0;
  for (const u of [-0.075, 0.075]) { put(ball(0.075, 1), 0x7a5228, [u, 0.05 + (ride ? 0.1 + (u > 0 ? 0.12 : 0) : 0), -0.04], { scale: [k * 0.9, k * 0.75, k * 1.5] }); limb([u, 0.07 + (ride ? 0.1 + (u > 0 ? 0.12 : 0) : 0), 0], [u, 0.2 + up, ride ? 0.06 : 0], 0.05); }
  put(lathe([[0.13, 0], [0.165, 0.08], [0.15, 0.17], [0.09, 0.26], [0.05, 0.28]], 10), M, [0, 0.17 + up, 0]); put(cyl(0.158, 0.162, 0.035, 10, true), 0x5e3d1c, [0, 0.27 + up, 0]);
  limb([-0.13, 0.38 + up, 0], [-0.2, 0.27 + up, -0.12], 0.04); limb([0.13, 0.38 + up, 0], ride ? [0.16, 0.3 + up, -0.2] : [0.21, 0.42, -0.12], 0.04);
  put(ball(0.1, 2), 0xb98648, [0, 0.49 + up, -0.01]); put(cone(0.09, 0.2, 8), 0xc89a5a, [0, 0.4 + up, -0.075], { rot: [PI + 0.25, ry, 0] }); put(ball(0.032, 1), 0xc89a5a, [0, 0.5 + up, -0.115]);
  put(cone(0.125, 0.3, 10), 0x8e5f2c, [0, 0.69 + up, 0.03], { rot: [0.22, ry, 0] }); put(ring(0.112, 0.022, 10, 4), 0x7a5228, [0, 0.555 + up, 0], { rot: [PI / 2, 0, 0] });
  if (prop === 'latarka') { tube(b, at(0.21, 0.44, -0.12), at(0.21, 0.78, -0.12), 0.014 * k, 0.014 * k, 0x5e3d1c, { sides: 4 }); put(box(0.09, 0.12, 0.09), 0xffd98a, [0.21, 0.82, -0.12], { glow: -1.8, soft: false }); put(cone(0.08, 0.07, 4), 0x5e3d1c, [0.21, 0.91, -0.12]); }
  if (prop === 'kwiat') { tube(b, at(0.21, 0.4, -0.12), at(0.22, 0.66, -0.13), 0.01 * k, 0.01 * k, 0x5f8f38, { sides: 3 }); put(ball(0.05, 1), 0xe8413a, [0.22, 0.68, -0.13]); }
  if (ride) { for (const w of [-0.3, 0.3]) put(ring(0.17, 0.018, 16, 4), 0x5e3d1c, [0, 0.18, w], { rot: [0, ry + PI / 2, 0] }); for (const [p, q] of [[[0, 0.18, 0.3], [0, 0.36, 0.08]], [[0, 0.36, 0.08], [0, 0.34, -0.2]], [[0, 0.18, -0.3], [0, 0.5, -0.2]], [[0, 0.18, 0.02], [0, 0.36, 0.08]], [[0, 0.18, 0.02], [0, 0.34, -0.2]], [[0, 0.18, 0.3], [0, 0.18, 0.02]], [[-0.17, 0.5, -0.2], [0.17, 0.5, -0.2]]]) tube(b, at(...p), at(...q), 0.016 * k, 0.016 * k, 0x7a5228, { sides: 4 }); }
}
const chair = (b, x, z, ry, c = 0xb5402f) => { const s = Math.sin(ry), k = Math.cos(ry), at = (u, y, v) => [x + u * k + v * s, y, z + v * k - u * s]; b.add(box(0.42, 0.05, 0.4), c, { at: at(0, 0.45, 0), rot: [0, ry, 0] }).add(box(0.42, 0.42, 0.04), c, { at: at(0, 0.7, 0.2), rot: [0, ry, 0] }); for (const [u, v] of [[-0.18, -0.17], [0.18, -0.17], [-0.18, 0.17], [0.18, 0.17]]) b.add(box(0.03, 0.45, 0.03), 0x3b2f28, { at: at(u, 0.22, v) }); };
const STREET = {
  latarnia(b) {
    const iron = 0x23302c; b.add(lathe([[0.24, 0], [0.22, 0.25], [0.11, 0.4], [0.075, 0.9], [0.05, 3], [0.09, 3.1], [0.04, 3.2]], 9), iron, { ...SMOOTH, gloss: 0.4 }).add(cyl(0.2, 0.11, 0.5, 6, true), 0xffe0a4, { at: [0, 3.48, 0], glow: -1.9 }).add(cone(0.27, 0.24, 6), iron, { at: [0, 3.84, 0] }).add(ball(0.05, 0), iron, { at: [0, 4, 0] });
    for (let i = 0; i < 6; i++) { const a = (i / 6) * 2 * PI + 0.52; tube(b, [Math.sin(a) * 0.11, 3.22, Math.cos(a) * 0.11], [Math.sin(a) * 0.2, 3.73, Math.cos(a) * 0.2], 0.014, 0.014, iron, { sides: 3 }); } tube(b, [-0.36, 2.8, 0], [0.36, 2.8, 0], 0.022, 0.022, iron, { sides: 4 });
  },
  krasnal(b) { b.add(cyl(0.26, 0.3, 0.1, 10), 0xa39a8e, { at: [0, 0.02, 0] }); gnome(b, 0, 0, 1.1, 0, 'latarka', 0.06); },
  lawka(b) { for (let i = 0; i < 4; i++) b.add(box(1.8, 0.05, 0.1), 0x8a5d3a, { at: [0, 0.46, -0.2 + i * 0.13] }); for (let i = 0; i < 3; i++) b.add(box(1.8, 0.1, 0.04), 0x8a5d3a, { at: [0, 0.6 + i * 0.14, 0.27 + i * 0.03] }); for (const x of [-0.72, 0.72]) b.add(box(0.07, 0.46, 0.46), 0x23302c, { at: [x, 0.23, 0] }).add(box(0.06, 0.5, 0.06), 0x23302c, { at: [x, 0.68, 0.3], rot: [0.16, 0, 0] }); },
  stolik(b) { b.add(cyl(0.38, 0.38, 0.04, 14), 0xf4f1ea, { at: [0, 0.74, 0], gloss: 0.4 }).add(cyl(0.03, 0.03, 0.74, 6), 0x23272a, { at: [0, 0.37, 0] }).add(cyl(0.22, 0.24, 0.04, 10), 0x23272a, { at: [0, 0.03, 0] }).add(cyl(0.05, 0.04, 0.09, 8), 0xffffff, { at: [0.12, 0.8, 0.08] }).add(cyl(0.05, 0.04, 0.09, 8), 0xffffff, { at: [-0.14, 0.8, -0.06] }); chair(b, -0.72, 0, PI / 2 + PI); chair(b, 0.72, 0, PI / 2); b.add(cyl(0.025, 0.025, 2.5, 5), 0xe9e2d2, { at: [0, 1.25, 0] }).add(cone(1.35, 0.5, 8, true), 0xd8402f, { at: [0, 2.45, 0], shade: [1, 0.8] }).add(cone(1.34, 0.49, 8, true), 0x9a2d22, { at: [0, 2.44, 0], scale: [-1, 1, 1], shade: [0.8, 0.6] }); },
  /** Słup ogłoszeniowy z paryskich bulwarów. */
  slup(b) { b.add(cyl(0.62, 0.7, 0.5, 14), 0x1f4a3a, { at: [0, 0.22, 0], ...SMOOTH }).add(cyl(0.6, 0.6, 2.5, 14, true), 0xf1e6cf, { at: [0, 1.7, 0], ...SMOOTH }).add(cyl(0.78, 0.66, 0.32, 14), 0x1f4a3a, { at: [0, 3.05, 0], ...SMOOTH }).add(lathe([[0.72, 0], [0.66, 0.3], [0.4, 0.62], [0.1, 0.78], [0.05, 1.05], [0, 1.1]], 14), 0x28604a, { at: [0, 3.2, 0], ...SMOOTH, gloss: 0.4 }); [[0, 0xc83a2e], [1.3, 0x2f5d9a], [2.6, 0xe0a63a], [3.9, 0x3f7a4c], [5.1, 0x7a3f86]].forEach(([a, c]) => { b.add(new THREE.CylinderGeometry(0.615, 0.615, 1.7, 5, 1, true, a, 0.95), c, { at: [0, 1.7, 0], ...SMOOTH, shade: [0.85, 1.05] }).add(new THREE.CylinderGeometry(0.622, 0.622, 0.3, 4, 1, true, a + 0.14, 0.65), 0xfff4dc, { at: [0, 2.15, 0], ...SMOOTH }); }); },
  hydrant(b) { b.add(lathe([[0.19, 0], [0.19, 0.08], [0.13, 0.1], [0.13, 0.52], [0.17, 0.55], [0.15, 0.66], [0.07, 0.76], [0.05, 0.84], [0, 0.85]], 10), 0xd23a2c, { ...SMOOTH, gloss: 0.4 }); for (const r of [0, PI / 2]) b.add(cyl(0.065, 0.065, 0.42, 8), 0xd8d8d2, { at: [0, 0.42, 0], rot: [PI / 2, 0, r] }); },
  automat(b) { b.add(box(1.02, 1.86, 0.72), 0xe8eaec, { at: [0, 0.93, 0], gloss: 0.4 }).add(plane(0.86, 1), 0xf2fbff, { at: [0, 1.28, -0.37], rot: [0, PI, 0], glow: -1 }).add(box(0.9, 0.2, 0.05), 0x23272a, { at: [0, 0.3, -0.36] }).add(box(1.02, 0.16, 0.05), 0xd7263d, { at: [0, 0.62, -0.36], glow: -0.6 }); for (let j = 0; j < 3; j++) for (let i = 0; i < 6; i++) b.add(cyl(0.045, 0.045, 0.19, 6), [0xd7263d, 0x2f7de0, 0x3f9a4c, 0xffb01f, 0x7a4a2c][(i * 2 + j * 3) % 5], { at: [-0.345 + i * 0.138, 0.94 + j * 0.31, -0.4], glow: -0.8 }); },
  /** Słupek z trzema czerwonymi lampionami nad chodnikiem. */
  lampiony(b) { b.add(cyl(0.05, 0.08, 3.7, 7), 0x4a2f24, { at: [0, 1.85, 0], ...SMOOTH }).add(box(0.09, 0.09, 1.9), 0x4a2f24, { at: [0, 3.55, 0] }).add(box(0.16, 0.08, 2.1), 0xb5322c, { at: [0, 3.68, 0] }); for (const z of [-0.72, 0, 0.72]) if (z) paper(b, 0, 2.98, z, 0.31, 10); paper(b, 0, 4.12, 0, 0.27, 9, 0xfff0d8); },
};
const LODS = { kamienica: l => kamienica(0, l), kamienica2: l => kamienica(1, l), kamienica3: l => kamienica(2, l), paryska: l => paryska(0, l), paryska2: l => paryska(1, l), brownstone, czynszowka, wiezowiec, szklany, ekran, biurowiec, neonowiec, domek };
addModels({ ...STREET, ...Object.fromEntries(Object.entries(LODS).flatMap(([name, make]) => [[`${name}^`, make(2)], [name, make(1)], [`${name}~`, make(0)]])) });

// ---------- zabytki ----------
/** Zegar na wieży. */
function clock(b, x, y, z, r, face = 0x1f3f6e) { b.add(disc(r, 28), face, { at: [x, y, z], rot: [0, PI, 0] }).add(ring(r, r * 0.09, 28, 5), 0xd9a83a, { at: [x, y, z], gloss: 0.7, ...SMOOTH }); for (let i = 0; i < 12; i++) { const a = (i / 12) * 2 * PI; b.add(box(r * 0.06, r * 0.17, 0.05), 0xf6e3a8, { at: [x + Math.sin(a) * r * 0.8, y + Math.cos(a) * r * 0.8, z - 0.05], rot: [0, 0, -a], glow: -0.8 }); } b.add(box(r * 0.07, r * 0.62, 0.05), 0xf6e3a8, { at: [x - r * 0.13, y + r * 0.26, z - 0.08], rot: [0, 0, 0.46], glow: -0.8 }).add(box(r * 0.06, r * 0.8, 0.05), 0xf6e3a8, { at: [x + r * 0.3, y + r * 0.12, z - 0.09], rot: [0, 0, -1.2], glow: -0.8 }); }
/** Kratownica z czterech nóg, które schodzą się w jedną. levels: [wysokość, połowa szerokości, szerokość nogi albo 0 po połączeniu]. */
function lattice(b, levels, color, sub = 2) {
  const at = t => { const i = Math.min(levels.length - 2, Math.floor(t)), f = t - i; return levels[i].map((v, k) => lerp(v, levels[i + 1][k], f)); }, n = (levels.length - 1) * sub, bar = (p, q, r) => tube(b, p, q, r, r, color((p[1] + q[1]) / 2), { sides: 4, gloss: 0.15 });
  for (let i = 0; i < n; i++) {
    const [y0, h0, w0] = at(i / sub), [y1, h1, w1] = at((i + 1) / sub), solid = levels[Math.floor(i / sub)][2] === 0, r = Math.max(0.09, h0 * 0.02 + 0.09);
    for (const [sx, sz] of solid ? [[1, 1]] : [[1, 1], [-1, 1], [-1, -1], [1, -1]]) {
      const C = (y, h, w) => (solid ? [[h, h], [-h, h], [-h, -h], [h, -h]] : [[h, h], [h - w, h], [h - w, h - w], [h, h - w]]).map(([a, c]) => [a * sx, y, c * sz]), A = C(y0, h0, w0), B = C(y1, h1, w1);
      for (let k = 0; k < 4; k++) { const m = (k + 1) % 4; bar(A[k], B[k], r * 1.5); bar(A[k], B[m], r * 0.7); bar(A[m], B[k], r * 0.7); bar(B[k], B[m], r * 0.8); }
    }
  }
}
/** Gotycka iglica z cienkim krzyżem. */
const spire = (b, x, y, z, w, h, color) => { frustum(b, y, [w, w], y + h, [0, 0], color, { x, z, shade: [0.82, 1.1] }); b.add(ball(0.22, 1), 0xd9a83a, { at: [x, y + h, z], gloss: 0.8, ...SMOOTH }).add(box(0.09, 1.3, 0.09), 0xd9a83a, { at: [x, y + h + 0.7, z] }); };
const dome = (b, x, y, z, r, h, color, { n = 20, lantern = true, ...o } = {}) => { b.add(lathe([0, 0.16, 0.32, 0.48, 0.64, 0.78, 0.9, 1].map(t => [r * Math.cos(t * PI * 0.47) ** 0.72, y + h * Math.sin((t * PI) / 2) ** 1.12]), n), color, { at: [x, 0, z], ...SMOOTH, shade: [0.82, 1.06], ...o }); if (lantern) b.add(cyl(r * 0.17, r * 0.19, r * 0.55, 8), color, { at: [x, y + h + r * 0.2, z], ...SMOOTH }).add(cone(r * 0.2, r * 0.5, 8), color, { at: [x, y + h + r * 0.7, z], ...SMOOTH }).add(box(0.1, r * 0.4, 0.1), 0xd9a83a, { at: [x, y + h + r * 1.1, z] }); };

// Pierwsza liczba: jak mocno zabytek jest oświetlony w nocy.
const SIGHTS = {
  ratusz: [0.5, b => {
    const wall = 0xdcb98a, brick = 0xa85a40, roof = 0x9a4732, trim = 0xf3e4c4;
    b.add(box(37, 4, 21), 0x9a9186, { at: [0, -1.6, 2], grain: 'mur', shade: [0.7, 1] }); walls(b, 35, 11.5, 18, { y: 0.3, z: 2.5, cols: 11, floors: 2, color: wall }); b.add(box(35.8, 0.5, 18.8), trim, { at: [0, 11.8, 2.5] });
    gableRoof(b, { w: 35, h: 11, d: 18, y: 11.9, z: 2.5, eave: 0.3, side: 0, color: roof, board: 0 }); gables(b, { w: 35, h: 11, d: 18, y: 11.9, z: 2.5, color: brick, grain: 'mur' });
    for (const [x, w, h, col] of [[-12.2, 9, 9.5, brick], [0, 13, 15, wall], [12.2, 9, 9.5, brick]]) {
      const z = -7.6, big = x === 0; b.add(box(w, 11.6, 2), wall, { at: [x, 6, z + 1], shade: [0.8, 1], grain: 'tynk' }); b.add(slab(outline([[-w / 2, 0], [w / 2, 0], [0, h]]), 0.9), col, { at: [x, 11.8, z], shade: [0.85, 1.05], grain: big ? 'tynk' : 'mur' }); gableRoof(b, { axis: 'z', w: 9, h: h - 0.6, d: w - 0.4, y: 11.7, x, z: z + 5.2, eave: 0, side: 0, color: roof, board: 0 });
      // Sterczyny na krawędziach szczytu
      for (let i = 0; i <= 5; i++) for (const s of i === 5 ? [0] : [-1, 1]) { const t = i / 5, px = x + s * (w / 2) * (1 - t), py = 11.8 + h * t; b.add(box(0.42, 2, 0.6), trim, { at: [px, py + 0.5, z + 0.35] }).add(cone(0.36, 1.5, 4), trim, { at: [px, py + 2.2, z + 0.35], rot: [0, PI / 4, 0] }); }
      for (let i = -1; i <= 1; i++) { niche(b, x + i * w * 0.27, 6.4, z, w * 0.17, 4.2, 0x2f4356, { gloss: 0.8, glow: -0.4 }); niche(b, x + i * w * 0.27, 1.2, z, w * 0.16, 3.6, 0x2f4356, { gloss: 0.8, glow: -0.4 }); }
      if (!big) for (const i of [-1, 1]) niche(b, x + i * 1.5, 12.8, z, 1.1, 3, 0x2f4356, { gloss: 0.8 });
    }
    clock(b, 0, 15.6, -7.75, 2.5); for (const x of [-4, 4]) { b.add(lathe([[0.2, 0], [1.4, 1.2], [1.4, 6], [1.6, 6.2]], 8), trim, { at: [x, 4.6, -7.8], shade: [0.8, 1] }).add(cone(1.8, 3, 8), roof, { at: [x, 12.3, -7.8] }); }
    // Wieża z miedzianym hełmem
    const tx = -10, tz = 8.5; walls(b, 7.4, 30, 7.4, { x: tx, z: tz, cols: 2, floors: 7, color: brick }); b.add(box(8.6, 0.6, 8.6), trim, { at: [tx, 30, tz] }).add(cyl(3.3, 3.3, 9, 8, true), 0xffffff, { at: [tx, 34.6, tz], color: 1, grain: 'okna', cells: [8, 2], shade: [0.8, 0.98] }).add(cyl(3.8, 3.8, 0.5, 8), trim, { at: [tx, 39.2, tz] });
    b.add(lathe([[3.7, 0], [3.5, 1.4], [2, 3], [1.6, 3.6], [1.6, 6], [2, 6.3], [1.7, 7.4], [0.7, 9], [0.35, 13], [0, 16]], 8), 0x6fae97, { at: [tx, 39.4, tz], ...SMOOTH, gloss: 0.2, shade: [0.85, 1.08] }).add(ball(0.5, 1), 0xd9a83a, { at: [tx, 55.4, tz], gloss: 0.8, ...SMOOTH });
  }],
  katedra: [0.5, b => {
    const brick = 0xb3624a, trim = 0xe9d8ba, copper = 0x5fa08b; b.add(box(31, 4, 58), 0x9a9186, { at: [0, -1.7, 4], grain: 'mur', shade: [0.7, 1] });
    for (const s of [-1, 1]) {
      const x = s * 8.6; b.add(box(9, 35, 9), brick, { at: [x, 17.6, -19], grain: 'mur', shade: [0.82, 1.05] }); for (const y of [9.5, 19, 28.5, 35]) b.add(box(9.6, 0.45, 9.6), trim, { at: [x, y, -19] });
      for (const y of [11, 20.5, 30]) for (const i of [-1, 1]) niche(b, x + i * 1.7, y, -23.52, 1.5, y > 28 ? 4.2 : 6.6, 0x2a333c); spire(b, x, 35.2, -19, 9, 22, copper); for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) spire(b, x + i * 4, 35.2, -19 + j * 4, 1.4, 5, copper);
    }
    b.add(box(8.4, 24, 6), brick, { at: [0, 12, -18.5], grain: 'mur' }).add(slab(outline([[-4.2, 0], [4.2, 0], [0, 7.5]]), 1), brick, { at: [0, 24, -21.4], grain: 'mur' }); niche(b, 0, 11.5, -21.52, 5, 11, 0x31506e, { gloss: 0.7, glow: -0.8 }); for (const x of [-1.2, 0, 1.2]) b.add(box(0.16, 9.6, 0.2), trim, { at: [x, 16.2, -21.6] });
    niche(b, 0, 0.2, -21.56, 5.6, 8.4, trim); niche(b, 0, 0.2, -21.62, 4.3, 7.2, 0xc9b490); niche(b, 0, 0.2, -21.68, 3.1, 5.8, 0x4a2f22);
    b.add(box(13, 21, 44), brick, { at: [0, 10.6, 6], grain: 'mur', shade: [0.8, 1] }).add(box(26, 9.5, 42), brick, { at: [0, 4.8, 6], grain: 'mur', shade: [0.8, 1] }); gableRoof(b, { axis: 'z', w: 44, h: 10, d: 13, y: 21, z: 6, eave: 0.3, side: 0, color: 0xa04a34, board: 0 }); gables(b, { axis: 'z', w: 44, h: 10, d: 13, y: 21, z: 6, color: brick, grain: 'mur' });
    for (const s of [-1, 1]) { quad(b, [s * 13.3, 9.4, -15], [s * 13.3, 9.4, 27], [s * 6.5, 14, 27], [s * 6.5, 14, -15], 0xa04a34, { out: [s, 1, 0], grain: 'dachowka' }); for (let z = -11; z < 26; z += 6) { b.add(box(1.2, 11, 1.1), brick, { at: [s * 13.3, 5, z], grain: 'mur' }).add(plane(1.8, 5.5), 0x31506e, { at: [s * 13.04, 5, z + 3], rot: [0, (s * PI) / 2, 0], gloss: 0.7, glow: -0.5 }).add(plane(1.8, 5), 0x31506e, { at: [s * 6.54, 17, z + 3], rot: [0, (s * PI) / 2, 0], gloss: 0.7, glow: -0.5 }); } }
    spire(b, 0, 31, 8, 1.8, 9, copper);
  }],
  hala: [0.45, b => {
    const C = 0xd8ccb2, tiers = [[25, 0, 9, 40], [20.5, 9, 13.6, 48], [16.6, 13.6, 18, 40], [12.6, 18, 22, 32], [8.4, 22, 25.4, 24]]; b.add(cyl(30, 30, 3, 40), 0xb5aa97, { at: [0, -1.2, 0], ...SMOOTH });
    for (const [r, y0, y1, n] of tiers) b.add(cyl(r, r, y1 - y0, 40, true), C, { at: [0, (y0 + y1) / 2 + 0.2, 0], ...SMOOTH, grain: 'biuro', cells: [n, 1], shade: [0.9, 1.02] }).add(cyl(r + 0.7, r + 0.7, 0.7, 40), C, { at: [0, y1 + 0.2, 0], ...SMOOTH, shade: [0.8, 1.05] });
    b.add(cyl(3.6, 4, 3.4, 20), C, { at: [0, 27.3, 0], ...SMOOTH }).add(cone(4, 2, 20), 0x8f9a92, { at: [0, 30, 0], ...SMOOTH });
    for (let i = 0; i < 4; i++) { const a = (i * PI) / 2, x = Math.sin(a) * 21, z = Math.cos(a) * 21; b.add(cyl(11.5, 11.5, 11, 24, true), C, { at: [x, 5.6, z], ...SMOOTH, grain: 'biuro', cells: [22, 2] }).add(cyl(12, 12, 0.7, 24), C, { at: [x, 11.2, z], ...SMOOTH }); }
    b.add(box(16, 9, 5), C, { at: [0, 4.4, -31.5], shade: [0.8, 1.02] }); for (const x of [-5, 0, 5]) niche(b, x, 0.3, -34.02, 3.2, 6.4, 0x35322e, { gothic: false }); for (let i = 0; i < 7; i++) b.add(box(0.5, 9.4, 0.5), 0xe8dfca, { at: [-7.5 + i * 2.5, 4.6, -34.1] });
    // Iglica: strzelista igła na trzech nogach
    const X = -27, Z = -33; for (let i = 0; i < 3; i++) { const a = (i / 3) * 2 * PI; tube(b, [X + Math.sin(a) * 4, -0.5, Z + Math.cos(a) * 4], [X, 20, Z], 0.4, 0.3, 0x8c979e, { sides: 6, gloss: 0.4 }); } tube(b, [X, 14, Z], [X, 78, Z], 0.75, 0.06, 0x9aa5ac, { sides: 8, gloss: 0.5 }); for (let y = 24; y < 72; y += 6) b.add(cyl(0.9 - y * 0.009, 0.9 - y * 0.009, 0.3, 8), 0x7c878e, { at: [X, y, Z] });
  }],
  skytower: [0.12, b => {
    const G = 0xaebfca; b.add(box(50, 3, 38), 0x9da1a4, { at: [0, -1.4, 0] }); walls(b, 46, 9, 32, { z: 0, cols: 12, floors: 2, grain: 'witryna' }); b.add(box(47.5, 0.8, 33.5), 0xe6eaec, { at: [0, 9.3, 0] });
    for (const [x, z, rx, rz, h, n] of [[-8, 2, 9.5, 7.6, 116, 30], [8.5, 4, 8.6, 7, 72, 26], [15, -4, 7, 6, 38, 20]]) {
      b.add(cyl(1, 1, h, 36, true), G, { at: [x, 9.5 + h / 2, z], scale: [rx, 1, rz], ...SMOOTH, grain: 'szklo', cells: [n, Math.round(h / 3.6)], gloss: 0.4 }).add(cyl(1, 1, 1, 36), 0xe6eaec, { at: [x, 10 + h, z], scale: [rx * 1.02, 1, rz * 1.02], ...SMOOTH });
      for (const s of [-1, 1]) b.add(box(0.7, h, 1.6), 0xeef1f3, { at: [x + s * rx, 9.5 + h / 2, z], gloss: 0.4 });
    }
    b.add(cyl(5, 5.6, 4, 24), 0xdfe5e9, { at: [-8, 128, 2], ...SMOOTH }).add(cyl(0.1, 0.3, 14, 6), 0x9aa0a6, { at: [-8, 136, 2] }).add(ball(0.6, 1), 0xff3a30, { at: [-8, 143, 2], glow: -2.2 });
  }],
  krasnale: [0.5, b => {
    b.add(cyl(3.3, 3.5, 0.5, 24), 0xb0a696, { at: [0, 0.05, 0.4], ...SMOOTH }).add(cyl(2.3, 2.5, 0.35, 22), 0xc4baa8, { at: [0, 0.4, 0.6], ...SMOOTH });
    gnome(b, -1.5, -0.8, 2.1, PI / 2 - 0.5, 'rower', 0.28); gnome(b, 0.1, 0.9, 2.7, 0.1, 'latarka', 0.55); gnome(b, 1.7, 0.1, 2, -0.5, 'kwiat', 0.55); gnome(b, 2.5, -1.3, 1.5, -0.2, null, 0.28); b.add(ball(0.55, 1), 0x9c9a94, { at: [-2, 0.5, 1.6], jitter: 0.12, grain: 'skala' });
  }],

  eiffel: [1.25, b => {
    const C = 0x9a7450, levels = [[1.5, 21, 8.4], [11, 16.4, 7], [21, 12.4, 5.7], [31, 9.3, 4.5], [41, 7, 3.6], [52, 5.2, 0], [64, 3.9, 0], [76, 2.9, 0], [88, 2.1, 0], [99, 1.6, 0]]; levels[5][2] = 0; lattice(b, levels.slice(0, 5).concat([[46, 6.1, 3.05]]), () => C, 2); lattice(b, [[46, 6.1, 0], ...levels.slice(5)], () => C, 2);
    for (const x of [-1, 1]) for (const z of [-1, 1]) frustum(b, -2, [12, 12], 2, [9.4, 9.4], 0xcbbd9f, { x: x * 17.2, z: z * 17.2, grain: 'mur' });
    for (const [y, h, t] of [[21, 13.8, 1.7], [41, 8, 1.5]]) b.add(box(h * 2, t, h * 2), C, { at: [0, y, 0], shade: [0.7, 1.1] }).add(box(h * 2 + 1, 0.3, h * 2 + 1), 0x7d5c3e, { at: [0, y + t / 2, 0] }).add(box(h * 1.3, 2.2, h * 1.3), 0x7d5c3e, { at: [0, y + t / 2 + 1.2, 0] });
    // Ozdobne łuki między nogami
    for (let f = 0; f < 4; f++) for (let i = 0; i < 12; i++) { const p = k => { const a = (k / 12) * PI, u = -Math.cos(a) * 11.4, y = 5.5 + Math.sin(a) * 12.4, d = 18.8 - (y / 21) * 7, c = [0, 1, 0, -1][f], s = [1, 0, -1, 0][f]; return [u * s + d * c, y, -u * c + d * s]; }, A = p(i), B = p(i + 1), up = q => [q[0], q[1] + 1.5, q[2]]; tube(b, A, B, 0.26, 0.26, C, { sides: 4 }); tube(b, up(A), up(B), 0.18, 0.18, C, { sides: 4 }); tube(b, A, up(B), 0.1, 0.1, C, { sides: 3 }); }
    b.add(box(4.6, 1.6, 4.6), C, { at: [0, 99.6, 0] }).add(box(3.2, 2.2, 3.2), 0x7d5c3e, { at: [0, 101.4, 0] }).add(cyl(0.9, 1.3, 2.4, 10), C, { at: [0, 103.6, 0], ...SMOOTH }).add(cyl(0.12, 0.4, 9, 6), C, { at: [0, 109, 0] }).add(ball(0.7, 1), 0xfff2c8, { at: [0, 105.2, 0], glow: -2.4 });
  }],
  triumf: [0.55, b => {
    const C = 0xe2d5b8, D = 12, W = 13.5, H = 26, trim = 0xf0e6cd, hole = opening(0, -2, 11.2, 19.4), s = outline([[-W, -2], [W, -2], [W, H], [-W, H]]); b.add(slab(s, D, [hole], 14), C, { ...across(D), grain: 'mur', shade: [0.84, 1.04] });
    for (const [y, t, o] of [[1.2, 1.2, 0.5], [13.4, 0.7, 0.45], [20.6, 1.5, 0.9], [25.8, 0.9, 0.7]]) for (const z of [-1, 1]) { const inner = y < 18 ? 5.6 : 0; b.add(box(D + o * 2, t, W - inner + o), trim, { at: [0, y, z * (inner + (W - inner + o) / 2)], shade: [0.75, 1.02] }); }
    b.add(box(D + 0.6, 2.6, W * 2 + 0.6), C, { at: [0, 23.2, 0], shade: [0.9, 1.05] }).add(box(D - 1, 1.6, W * 2 - 1), C, { at: [0, 27, 0] }); for (let i = 0; i < 9; i++) for (const x of [-1, 1]) b.add(cyl(0.8, 0.8, 0.25, 14), trim, { at: [x * (D / 2 + 0.35), 23.2, -11.6 + i * 2.9], rot: [0, 0, PI / 2], ...SMOOTH });
    // Rzeźby na filarach i boczne przejścia
    for (const x of [-1, 1]) for (const z of [-1, 1]) { b.add(box(0.8, 1.4, 5), trim, { at: [x * (D / 2 + 0.6), 2.4, z * 9.6] }); for (const [dz, h, r] of [[0, 6.4, 0.85], [-1.4, 4.6, 0.75], [1.4, 4.9, 0.75]]) b.add(lathe([[r, 0], [r * 0.9, h * 0.3], [r * 1.05, h * 0.6], [r * 0.5, h * 0.8], [r * 0.45, h * 0.92], [0, h]], 8), trim, { at: [x * (D / 2 + 0.4), 3.1, z * 9.6 + dz], ...SMOOTH, shade: [0.78, 1.05] }); b.add(box(0.3, 3.6, 5), trim, { at: [x * (D / 2 + 0.12), 16.6, z * 9.6], shade: [0.82, 1] }); }
    for (const z of [-1, 1]) b.add(new THREE.ShapeGeometry(opening(0, 0, 5, 11.5, false, THREE.Shape), 8), 0x6e6350, { at: [0, 0.3, z * (W + 0.04)], rot: [0, z > 0 ? 0 : PI, 0], shade: [0.6, 1] });
  }],
  notredame: [0.55, b => {
    const C = 0xe0d3b6, trim = 0xefe5cc, dark = 0x353a40, lead = 0x76848c, F = -20; b.add(box(27, 4, 60), 0xb0a48e, { at: [0, -1.7, 5], grain: 'mur' }); b.add(box(24.4, 25, 9), C, { at: [0, 12.6, F + 4.5], grain: 'mur', shade: [0.84, 1.02] });
    for (const s of [-1, 1]) {
      const x = s * 7.9; b.add(box(8.6, 14, 8.6), C, { at: [x, 31.6, F + 4.5], grain: 'mur', shade: [0.9, 1.04] }).add(box(9.4, 0.9, 9.4), trim, { at: [x, 38.6, F + 4.5] }); for (const i of [-1, 1]) { niche(b, x + i * 1.75, 26, F + 0.2, 2.2, 11, dark); b.add(plane(2.2, 10), dark, { at: [x + s * 4.34, 31.2, F + 4.5 + i * 1.8], rot: [0, (s * PI) / 2, 0] }); }
      for (const i of [-1, 1]) { b.add(box(1.5, 38.6, 1.6), trim, { at: [x + i * 3.9, 19.3, F - 0.1], shade: [0.84, 1.04] }); for (const j of [-1, 1]) b.add(cone(0.6, 2, 4), trim, { at: [x + i * 4, 40, F + 4.5 + j * 4] }); }
      niche(b, x, 14.2, F - 0.06, 4.2, 7, dark);
    }
    for (const y of [9.2, 13.4, 23.4]) b.add(box(25, 0.6, 1.6), trim, { at: [0, y, F] }); for (let i = 0; i < 21; i++) b.add(lathe([[0.3, 0], [0.34, 1.2], [0.2, 2], [0.2, 2.5], [0, 2.8]], 6), trim, { at: [-11 + i * 1.1, 9.9, F - 0.25], ...SMOOTH }); for (let i = 0; i < 17; i++) b.add(cyl(0.12, 0.12, 3, 5), trim, { at: [-8 + i, 25.2, F - 0.2] });
    // Rozeta i trzy portale
    b.add(disc(3.5, 32), 0x33406e, { at: [0, 18, F - 0.12], rot: [0, PI, 0], glow: -0.9, gloss: 0.6 }).add(ring(3.6, 0.32, 32, 6), trim, { at: [0, 18, F - 0.12], ...SMOOTH }).add(ring(1.2, 0.14, 20, 5), trim, { at: [0, 18, F - 0.16], ...SMOOTH }); for (let i = 0; i < 16; i++) { const a = (i / 16) * 2 * PI; b.add(box(0.12, 2.3, 0.16), trim, { at: [Math.sin(a) * 2.35, 18 + Math.cos(a) * 2.35, F - 0.18], rot: [0, 0, -a] }).add(disc(0.3, 8), i % 2 ? 0xc23a5a : 0x4a86d8, { at: [Math.sin(a + 0.196) * 2.7, 18 + Math.cos(a + 0.196) * 2.7, F - 0.15], rot: [0, PI, 0], glow: -1 }); }
    for (const [x, w] of [[-7.9, 5.4], [0, 6], [7.9, 5.4]]) { niche(b, x, 0.2, F - 0.06, w, 8.4, trim); niche(b, x, 0.2, F - 0.12, w * 0.8, 7.2, 0xc8b893); niche(b, x, 0.2, F - 0.18, w * 0.6, 6, trim); niche(b, x, 0.2, F - 0.24, w * 0.44, 4.8, 0x5a3626, { grain: 'pion' }); }
    b.add(box(12, 22, 42), C, { at: [0, 11, 9], grain: 'mur' }).add(box(24, 9, 40), C, { at: [0, 4.6, 9], grain: 'mur' }).add(cyl(6, 6, 22, 14), C, { at: [0, 11, 30], ...SMOOTH }).add(cone(6.6, 9, 14), lead, { at: [0, 26.5, 30], ...SMOOTH }); gableRoof(b, { axis: 'z', w: 42, h: 9, d: 12, y: 22, z: 9, eave: 0.2, side: 0, color: lead, board: 0, grain: 'pion' }); b.add(box(27, 20, 7), C, { at: [0, 10, 8], grain: 'mur' }); gableRoof(b, { w: 27, h: 7, d: 7, y: 20, z: 8, eave: 0, side: 0, color: lead, board: 0, grain: 'pion' }); gables(b, { w: 27, h: 7, d: 7, y: 20, z: 8, color: C });
    for (const s of [-1, 1]) for (let z = -6; z < 30; z += 6) if (Math.abs(z - 8) > 3.4) { b.add(box(1.2, 14, 1), trim, { at: [s * 13, 7, z] }).add(cone(0.7, 2.2, 4), trim, { at: [s * 13, 15, z] }); tube(b, [s * 13, 13, z], [s * 6, 19, z], 0.3, 0.3, trim, { sides: 4 }); b.add(plane(2.4, 7), 0x33406e, { at: [s * 6.04, 17, z + 3], rot: [0, (s * PI) / 2, 0], glow: -0.6, gloss: 0.6 }); }
    b.add(cone(1.5, 21, 8), lead, { at: [0, 41, 8], shade: [0.85, 1.1] }).add(box(2.6, 2.4, 2.6), lead, { at: [0, 30.6, 8] }).add(ball(0.3, 1), 0xd9a83a, { at: [0, 51.7, 8], gloss: 0.8 });
  }],
  sacre: [0.55, b => {
    const C = 0xf7f3e9, dark = 0x4a4c50, Y = 9; frustum(b, -2, [70, 58], Y - 0.2, [42, 34], 0x7fae50, { grain: 'gaszcz', shade: [0.8, 1.05] }); b.add(box(44, 1.4, 36), 0xded5c3, { at: [0, Y - 0.6, 0], grain: 'mur' });
    for (let i = 0; i < 14; i++) b.add(box(15 - i * 0.25, 0.8, 1.5), 0xe6dece, { at: [0, -0.2 + i * 0.66, -28 + i * 0.86], shade: [0.75, 1.05] }); for (const s of [-1, 1]) b.add(box(1, 1.4, 15), 0xe6dece, { at: [s * 8.4, Y / 2 + 0.6, -22.4], rot: [-0.63, 0, 0] });
    b.add(box(27, 14, 26), C, { at: [0, Y + 7, 2], shade: [0.84, 1.02], grain: 'tynk' }).add(box(17, 10, 5), C, { at: [0, Y + 5, -12.6], shade: [0.84, 1.02] }).add(box(18, 0.8, 6), C, { at: [0, Y + 10.2, -12.6] }).add(slab(outline([[-5, 0], [5, 0], [0, 7]]), 2), C, { at: [0, Y + 14, -11.4] }); for (const x of [-5.3, 0, 5.3]) niche(b, x, Y + 0.2, -15.14, 3.6, 7.6, dark, { gothic: false });
    for (const x of [-7, 7]) b.add(lathe([[0.9, 0], [0.8, 1.6], [1.1, 1.8], [0.4, 3], [0.5, 3.6], [0, 4.2]], 8), 0x6fae97, { at: [x, Y + 10.6, -13], ...SMOOTH }); niche(b, 0, Y + 14.6, -11.44, 2, 4, 0xd9b04a, { gothic: false, gloss: 0.5 }); for (const x of [-10.8, 10.8]) for (const y of [2, 8]) niche(b, x, Y + y, -11.03, 1.8, 4, dark, { gothic: false });
    const drum = (x, z, r, y, h, n) => { b.add(cyl(r, r, h, 20), C, { at: [x, y + h / 2, z], ...SMOOTH, shade: [0.86, 1] }).add(cyl(r + 0.4, r + 0.4, 0.5, 20), C, { at: [x, y + h, z], ...SMOOTH }); for (let i = 0; i < n; i++) { const a = (i / n) * 2 * PI; b.add(plane(r * 0.24, h * 0.6), dark, { at: [x + Math.sin(a) * (r + 0.03), y + h * 0.48, z + Math.cos(a) * (r + 0.03)], rot: [0, a, 0] }).add(cyl(r * 0.05, r * 0.05, h * 0.86, 5), C, { at: [x + Math.sin(a + PI / n) * (r + 0.12), y + h * 0.45, z + Math.cos(a + PI / n) * (r + 0.12)] }); } };
    drum(0, 3, 6, Y + 14, 8.5, 16); dome(b, 0, Y + 22.8, 3, 6, 14, C, { n: 26 }); for (const [x, z] of [[-9.6, -7], [9.6, -7], [-9.6, 11], [9.6, 11]]) { drum(x, z, 2.9, Y + 13.6, 4.6, 10); dome(b, x, Y + 18.4, z, 2.9, 6.6, C, { n: 16 }); }
    b.add(box(6, 34, 6), C, { at: [0, Y + 17, 19], shade: [0.84, 1.02] }); niche(b, 0, Y + 26, 15.94, 2.6, 6, dark, { gothic: false }); dome(b, 0, Y + 34, 19, 3.2, 6, C, { n: 14 });
  }],
  luwr: [0.45, b => {
    const pyr = (x, z, w, h, n) => { frustum(b, 0.3, [w, w], h, [0, 0], 0xcfe0e8, { x, z, cells: [n, n], grain: 'szklo', gloss: 0.5 }); b.add(box(w + 0.8, 0.8, w + 0.8), 0xd8cfbc, { at: [x, 0, z] }); for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) tube(b, [x + (i * w) / 2, 0.4, z + (j * w) / 2], [x, h, z], 0.1, 0.08, 0xf2f5f7, { sides: 4 }); };
    pyr(0, -4, 27, 17, 14); for (const [x, z] of [[-22, -2], [22, -2], [0, 17]]) pyr(x, z, 7, 4.4, 5); for (const s of [-1, 1]) b.add(box(14, 0.7, 9), 0x3f7f96, { at: [s * 22, 0.1, -12], gloss: 0.9 }).add(box(15, 0.5, 10), 0xd8cfbc, { at: [s * 22, 0, -12] });
    const C = 0xe6d9bd, slate = 0x66727e; for (const [x, z, w, d, h, r] of [[0, 34, 62, 11, 15, 5], [-27, 33, 13, 14, 19, 8], [27, 33, 13, 14, 19, 8], [0, 33, 15, 14, 20, 9]]) { b.add(box(w + 1, 3, d + 1), 0xb9ad94, { at: [x, -1.2, z] }); walls(b, w, h, d, { x, z, cols: Math.round(w / 2.8), floors: 3, color: C }); b.add(box(w + 0.9, 0.7, d + 0.9), 0xf0e6cd, { at: [x, h, z] }); frustum(b, h + 0.3, [w, d], h + r, [w * (w > 20 ? 0.94 : 0.62), d * 0.4], slate, { x, z, grain: 'gont' }); }
    for (let i = 0; i < 12; i++) if (i !== 5 && i !== 6) b.add(cyl(0.42, 0.5, 9, 9), 0xf0e6cd, { at: [-17.6 + i * 3.2, 5, 27.6], ...SMOOTH });
  }],
  moulin: [0.4, b => {
    const red = 0xc8281f; b.add(box(25, 4, 17), 0x9a8f80, { at: [0, -1.8, 1.5] }); walls(b, 24, 9, 15, { y: 0.1, z: 1.5, cols: 8, floors: 2, color: 0xf0dcc0 }); b.add(plane(20, 3.4), 0xffffff, { at: [0, 2, -6.08], rot: [0, PI, 0], grain: 'witryna', cells: [7, 1] }).add(box(24.6, 0.8, 15.6), red, { at: [0, 9.2, 1.5] });
    b.add(box(17, 1.9, 0.7), red, { at: [0, 5.2, -6.4], glow: -0.8 }); for (let i = 0; i < 15; i++) b.add(ball(0.13, 0), 0xffe9a8, { at: [-8.2 + i * 1.171, 6.3, -6.6], glow: -2 }).add(ball(0.13, 0), 0xffe9a8, { at: [-8.2 + i * 1.171, 4.1, -6.6], glow: -2 }); for (let i = 0; i < 11; i++) if (i !== 5) b.add(box(0.9, 1.05, 0.08), 0xfff0d0, { at: [-7 + i * 1.4, 5.2, -6.78], glow: -1.5 });
    // Czerwony młyn: skrzydła naprawdę się kręcą
    b.add(cyl(2.8, 3.7, 8.6, 8), red, { at: [0, 13.6, -0.5], shade: [0.8, 1.05] }).add(lathe([[3.1, 0], [2.7, 1.3], [1.5, 2.5], [0, 3]], 8), 0x8e1c16, { at: [0, 17.8, -0.5], ...SMOOTH }); for (const y of [11.8, 14.8]) pane(b, 0, y, -4.02 + (y - 11.8) * 0.12, 0.9, 1.3, { glass: 0xffd98a, glow: -1, frame: 0xf6e3c0 });
    const hub = 17, z = -4.6, spin = { sway: 30 + hub }; b.add(cyl(0.4, 0.4, 1.6, 10), 0x6e1510, { at: [0, hub, z + 0.5], rot: [PI / 2, 0, 0], ...spin }).add(ball(0.5, 1), 0xffe9a8, { at: [0, hub, z - 0.4], glow: -2, ...spin });
    for (let i = 0; i < 4; i++) { const a = (i * PI) / 2 + 0.4, c = Math.cos(a), s = Math.sin(a), P = (r, w) => [c * r - s * w, hub + s * r + c * w, z]; tube(b, P(0, 0), P(8.4, 0), 0.2, 0.12, 0xa8221a, { sides: 5, ...spin }); for (const w of [0.7, 1.5]) tube(b, P(1.8, w), P(8.4, w), 0.06, 0.06, 0xe9d8ba, { sides: 3, ...spin }); for (let r = 1.8; r < 8.6; r += 0.82) { tube(b, P(r, 0), P(r, 1.5), 0.06, 0.06, 0xe9d8ba, { sides: 3, ...spin }); b.add(ball(0.11, 0), 0xffe9a8, { at: P(r, 0), glow: -2.2, ...spin }); } }
  }],

  wolnosc: [0.75, b => {
    const G = 0x7dbaa4, S = 0xcabb9d, stone = { grain: 'mur' }, star = Array.from({ length: 22 }, (_, i) => { const a = (i / 22) * 2 * PI, r = i % 2 ? 14.5 : 19.5; return [Math.sin(a) * r, Math.cos(a) * r]; }); plate(b, star, -2, 6.5, 0xb3a78f, stone); plate(b, star.map(([x, z]) => [x * 0.94, z * 0.94]), 4.5, 0.5, 0x86ab58);
    frustum(b, 4.6, [15, 15], 9, [12.6, 12.6], S, stone); frustum(b, 9, [11.4, 11.4], 21, [9, 9], S, stone); for (const y of [9.1, 20.6, 23.6]) b.add(box(y < 12 ? 13 : 10.8, 0.7, y < 12 ? 13 : 10.8), 0xddd0b4, { at: [0, y, 0] }); b.add(box(9, 3, 9), S, { at: [0, 22, 0] }); for (let i = 0; i < 4; i++) { const a = (i * PI) / 2, s = Math.sin(a), c = Math.cos(a); for (const u of [-2.4, -0.8, 0.8, 2.4]) b.add(cyl(0.34, 0.38, 6, 7), 0xddd0b4, { at: [s * 5.1 + c * u, 16, c * 5.1 - s * u], ...SMOOTH }); }
    // Szata, tors i głowa jednym gładkim kształtem, na nim fałdy
    const o = { ...SMOOTH, gloss: 0.12, shade: [0.72, 1.1], rot: [0, PI / 2, 0], at: [0, 24, 0] }; b.add(loft([[0, 0, 3, 3.1, 2.8], [0.1, 3, 2.7, 2.9, 2.6], [0.1, 7, 2.3, 2.6, 2.2], [0.2, 10.5, 1.9, 2.4, 1.8], [0.1, 13, 1.8, 2.4, 1.7], [0, 15.4, 1.5, 2.6, 1.5], [0, 16.8, 0.9, 1.6, 0.9], [0.1, 17.7, 0.72, 0.75, 0.75]], 18, { sub: 2, caps: [0.1, 0.1] }), G, o);
    for (let i = 0; i < 18; i++) { const a = (i / 18) * 2 * PI + 0.1, k = 1 + Math.sin(i * 5.3) * 0.02, x = Math.sin(a), z = Math.cos(a); tube(b, [x * 3.05 * k, 24.1, z * 2.95 * k], [x * 2.3 * k, 34 + (i % 4), z * 1.75 * k], 0.24, 0.1, G, { sides: 5, shade: [0.75, 1.1] }); } tube(b, [-2.3, 38.6, -1.1], [2.5, 29, -2.1], 0.5, 0.4, G, { sides: 6, shade: [0.8, 1.05] });
    b.add(ball(1.35, 2), G, { at: [0, 43, -0.15], scale: [0.86, 1.15, 0.95], ...SMOOTH, shade: [0.8, 1.05] }).add(cone(0.22, 0.6, 5), G, { at: [0, 43, -1.5], rot: [-0.2, 0, 0] }).add(ball(1.4, 1), G, { at: [0, 43.3, 0.4], scale: [0.95, 1, 0.9], ...SMOOTH, shade: [0.7, 0.95] }).add(cyl(1.42, 1.3, 0.7, 14, true), G, { at: [0, 44.3, -0.05], ...SMOOTH });
    for (let i = 0; i < 7; i++) { const a = ((i - 3) / 3) * 1.25; tube(b, [Math.sin(a) * 1.3, 44.5 + Math.cos(a) * 0.3, -0.1], [Math.sin(a) * 3.3, 44.6 + Math.cos(a) * 2.6, -0.5], 0.17, 0.03, G, { sides: 4 }); }
    // Pochodnia i tablica
    tube(b, [-2.1, 39, 0], [-3.4, 44.6, -0.5], 0.85, 0.55, G, { sides: 9 }); tube(b, [-3.4, 44.4, -0.5], [-3.7, 49.6, -0.5], 0.52, 0.36, G, { sides: 9 }); b.add(ball(0.55, 1), G, { at: [-3.72, 49.9, -0.5], ...SMOOTH }).add(lathe([[0.2, 0], [0.3, 1.6], [0.95, 2.1], [0.95, 2.4]], 10), G, { at: [-3.75, 49.4, -0.5], ...SMOOTH }).add(lathe([[0.55, 0], [0.8, 0.6], [0.45, 1.6], [0, 2.6]], 9), 0xffc23a, { at: [-3.75, 51.7, -0.5], ...SMOOTH, glow: 0.5, gloss: 0.8 });
    tube(b, [2.2, 38.6, 0], [2.9, 34.6, -1.6], 0.8, 0.5, G, { sides: 8 }); b.add(box(2, 3.4, 0.55), G, { at: [2.4, 36, -2.2], rot: [0.12, -0.3, 0.16], shade: [0.85, 1.05] });
  }],
  empire: [0.2, b => {
    const C = 0xd9cdb5; b.add(box(48, 3, 32), 0x9d988f, { at: [0, -1.4, 0] }).add(plane(44, 4.4), 0xffffff, { at: [0, 2.7, -15.1], rot: [0, PI, 0], grain: 'witryna', cells: [12, 1] }).add(box(5, 8, 0.8), 0xc9a24a, { at: [0, 4.2, -15.2], gloss: 0.6 });
    for (const [w, d, y0, y1] of [[46, 30, 0, 15], [34, 25, 15, 42], [28, 21, 42, 60], [21, 17, 60, 108]]) { walls(b, w, y1 - y0, d, { y: y0, cols: Math.round(w / 2.1), floors: Math.round((y1 - y0) / 3.6), color: C }); b.add(box(w + 0.6, 0.9, d + 0.6), 0xe6dcc6, { at: [0, y1, 0] }); }
    for (const [w, d, y0, y1] of [[17, 14, 108, 114], [13, 11, 114, 119]]) walls(b, w, y1 - y0, d, { y: y0, cols: 6, floors: 1, color: 0xf0e8d6, glow: -0.9 });
    b.add(cyl(3.4, 4.2, 9, 12), 0xcfd4d6, { at: [0, 123.4, 0], ...SMOOTH, gloss: 0.4, glow: -1.5 }); for (let i = 0; i < 4; i++) { const a = (i * PI) / 2; b.add(box(1, 11, 2), 0xe6eaec, { at: [Math.sin(a) * 4, 123.4, Math.cos(a) * 4], rot: [0, a, 0], glow: -1 }); } b.add(cyl(2, 3.2, 3.4, 12), 0xdfe4e6, { at: [0, 129.6, 0], ...SMOOTH, glow: -1.5 }).add(cone(1.9, 4, 12), 0xcfd4d6, { at: [0, 133.2, 0], ...SMOOTH }).add(cyl(0.1, 0.5, 17, 6), 0x9aa0a6, { at: [0, 142, 0] }).add(ball(0.5, 1), 0xff3a30, { at: [0, 150.6, 0], glow: -2.4 });
  }],
  chrysler: [0.22, b => {
    const C = 0xd6d2c9, steel = 0xd3dade, dark = 0x33383d; b.add(box(34, 3, 32), 0x9d988f, { at: [0, -1.4, 0] }).add(plane(30, 4.4), 0xffffff, { at: [0, 2.7, -15.1], rot: [0, PI, 0], grain: 'witryna', cells: [9, 1] });
    for (const [w, d, y0, y1] of [[32, 30, 0, 20], [24, 23, 20, 38], [17, 17, 38, 88]]) { walls(b, w, y1 - y0, d, { y: y0, cols: Math.round(w / 2.1), floors: Math.round((y1 - y0) / 3.6), color: C }); b.add(box(w + 0.5, 0.8, d + 0.5), 0x8d9196, { at: [0, y1, 0] }); } for (const x of [-1, 1]) for (const z of [-1, 1]) { b.add(box(2.6, 50, 2.6), 0xe6e2d8, { at: [x * 7.6, 63, z * 7.6] }); tube(b, [x * 8.4, 87, z * 8.4], [x * 11, 87.6, z * 11], 0.6, 0.25, steel, { sides: 5, gloss: 0.9 }); }
    // Korona: coraz mniejsze łuki z trójkątnymi oknami
    for (let i = 0; i < 7; i++) {
      const size = k => [8.2 * (1 - k / 7.6) ** 0.85, 88 + k * 4.4 - (k ? 0.5 : 0)], [r, y] = size(i), h = r * 1.15 + 2, [r0, y0] = size(i - 1), s = new THREE.Shape(); s.moveTo(-r, 0); s.lineTo(-r, 1.6); s.quadraticCurveTo(-r, h, 0, h); s.quadraticCurveTo(r, h, r, 1.6); s.lineTo(r, 0); s.lineTo(-r, 0); const g = slab(s, r * 2, [], 9);
      b.add(g, steel, { at: [0, y, -r], gloss: 0.95, shade: [0.72, 1.1] }).add(g, steel, { at: [-r, y, 0], rot: [0, PI / 2, 0], gloss: 0.95, shade: [0.72, 1.1] });
      // Okna świecą tylko tam, gdzie łuk wystaje zza niższego
      const n = 11 - i; for (let k = 0; k < n; k++) { const a = ((k + 0.5) / n) * PI, P = (q, da) => [-Math.cos(a + da) * r * q, y + 1.2 + Math.sin(a + da) * (h - 1.4) * q], [u, v] = P(0.7, 0); if (i && Math.abs(u) < r0 && v < y0 + 1.4 + (r0 * 1.15 + 0.6) * Math.sqrt(1 - (u / r0) ** 2)) continue; for (let f = 0; f < 4; f++) { const c = [1, 0, -1, 0][f], z = [0, 1, 0, -1][f], at = ([u, v]) => [u * c + (r + 0.05) * z, v, -u * z + (r + 0.05) * c]; b.face([at(P(0.72, -0.1)), at(P(0.72, 0.1)), at(P(0.95, 0))], 0xfff0c4, { out: [z, 0, c], glow: -1.8 }); } }
    }
    b.add(cone(1.1, 22, 8), steel, { at: [0, 128, 0], gloss: 0.9, ...SMOOTH });
  }],
  flatiron: [0.35, b => {
    const nose = Array.from({ length: 7 }, (_, i) => { const a = PI * 1.12 - (i / 6) * PI * 1.24 + 0.19; return [Math.cos(a) * 2, -18 - Math.sin(a) * 2]; }), pts = k => [[-14 * k, 17 * k], ...nose.map(([x, z]) => [x * k, z * k]), [14 * k, 17 * k]], C = 0xd9c7a6; plate(b, pts(1.03), -2.5, 2.7, 0x9d988f);
    prism(b, pts(1), 0.2, 5, 0xffffff, { step: 3, floors: 1, grain: 'witryna' }); for (const [y0, y1, f, c] of [[5, 15, 3, 0xe6dac0], [15, 42, 8, C], [42, 53, 3, 0xe0d0b0]]) { prism(b, pts(1), y0, y1, c, { floors: f }); plate(b, pts(1.02), y1 - 0.3, 0.6, 0xefe5cc); } plate(b, pts(1.07), 53.2, 1.3, 0xe6dac0, { shade: [0.75, 1.05] }); plate(b, pts(1), 54.4, 1.4, C);
    b.add(cyl(0.08, 0.12, 9, 6), 0xd8dcde, { at: [0, 59.5, -10] }); flag(b, 0, 62.4, -10);
  }],
  wtc: [0.08, b => {
    const G = 0xa9c4d6, y0 = 18, y1 = 140, h = 15, B = [[-h, -h], [h, -h], [h, h], [-h, h]], T = [[0, -h], [h, 0], [0, h], [-h, 0]], n = 9, f = 32, o = { grain: 'szklo', gloss: 0.6 }; b.add(box(36, 3, 36), 0x9da1a4, { at: [0, -1.4, 0] }); walls(b, 30, y0, 30, { cols: 14, floors: 3, grain: 'szklo', color: 0xd5e2ea, gloss: 0.4 });
    for (let i = 0; i < 4; i++) { const j = (i + 1) % 4, A = [B[i][0], y0, B[i][1]], C = [B[j][0], y0, B[j][1]], D = [T[i][0], y1, T[i][1]], E = [T[j][0], y1, T[j][1]]; b.face([A, C, D], G, { out: [T[i][0], 2, T[i][1]], ks: [0.9, 0.9, 1.06], uv: [[0, 0], [n, 0], [n / 2, f]], ...o }).face([D, C, E], G, { out: [B[j][0], 0, B[j][1]], ks: [1.1, 0.94, 1.1], uv: [[0, f], [n * 0.35, 0], [n * 0.7, f]], ...o }); tube(b, A, D, 0.16, 0.12, 0xf0f5f8, { sides: 4, gloss: 0.8 }); tube(b, C, D, 0.16, 0.12, 0xf0f5f8, { sides: 4, gloss: 0.8 }); }
    b.add(cyl(10.6, 10.6, 3, 4), 0xdfe7ec, { at: [0, y1 + 1, 0], glow: -0.8 }).add(cyl(6.4, 6.4, 1.6, 20), 0xc9d2d8, { at: [0, y1 + 3.4, 0], ...SMOOTH }).add(cyl(0.25, 1, 32, 8), 0xdfe5e9, { at: [0, y1 + 19, 0], glow: -1.2 }).add(ball(0.8, 1), 0xffffff, { at: [0, y1 + 35.4, 0], glow: -2.6 }); for (let i = 0; i < 6; i++) { const a = (i / 6) * 2 * PI; tube(b, [Math.sin(a) * 6, y1 + 4, Math.cos(a) * 6], [0, y1 + 16, 0], 0.08, 0.08, 0xdfe5e9, { sides: 3 }); }
  }],

  tokyotower: [1, b => {
    const color = y => (y < 38 ? 0xe8542c : Math.floor((y - 38) / 13) % 2 ? 0xe8542c : 0xf6f4ef); lattice(b, [[0.5, 15.5, 4.8], [10, 12.4, 4.2], [20, 9.7, 3.6], [30, 7.3, 3], [40, 5.4, 2.6]], color, 2); lattice(b, [[40, 5.4, 0], [56, 3.9, 0], [74, 2.8, 0], [92, 1.7, 0], [104, 1, 0]], color, 3);
    for (const x of [-1, 1]) for (const z of [-1, 1]) b.add(box(7, 3, 7), 0xb9b2a8, { at: [x * 13.2, -0.4, z * 13.2] }); walls(b, 17, 8, 17, { cols: 7, floors: 2, grain: 'biuro', color: 0xe9e4da }); b.add(box(18, 0.7, 18), 0xd8d2c6, { at: [0, 8.2, 0] });
    walls(b, 13.4, 5, 13.4, { y: 41, cols: 8, floors: 2, grain: 'szklo', color: 0xf6f4ef }); for (const y of [40.8, 46.2]) b.add(box(14, 0.8, 14), 0xf6f4ef, { at: [0, y, 0], glow: -1 }); b.add(cyl(3.9, 3.9, 2.6, 14, true), 0xffffff, { at: [0, 75.4, 0], ...SMOOTH, grain: 'szklo', cells: [14, 1] }).add(cyl(4.3, 4.3, 0.5, 14), 0xf6f4ef, { at: [0, 74, 0], glow: -1.2 }).add(cyl(4.1, 4.1, 0.5, 14), 0xf6f4ef, { at: [0, 76.9, 0] });
    b.add(cyl(0.25, 0.7, 12, 7), 0xf6f4ef, { at: [0, 110, 0] }).add(cyl(0.08, 0.2, 7, 5), 0xe8542c, { at: [0, 119, 0] }).add(ball(0.5, 1), 0xff3a30, { at: [0, 122.6, 0], glow: -2.4 });
  }],
  skytree: [0.85, b => {
    const C = 0xe2ebf2, R = y => (y < 92 ? lerp(10.5, 4.3, (y / 92) ** 0.7) : lerp(4.3, 3, (y - 92) / 26)), n = 9, m = 13, P = (i, j, off) => { const y = (j / m) * 118, a = ((i + (j % 2) * 0.5 + off) / n) * 2 * PI; return [Math.sin(a) * R(y), y, Math.cos(a) * R(y)]; };
    b.add(cyl(2, 4.4, 118, 14), 0xc4d2de, { at: [0, 59, 0], ...SMOOTH, shade: [0.8, 1] }).add(box(38, 3, 32), 0xa9a7a4, { at: [0, -1.4, 0] }); walls(b, 34, 9, 26, { z: 4, cols: 10, floors: 2, grain: 'witryna' }); b.add(box(35, 0.6, 27), 0xe3e6e8, { at: [0, 9.2, 4] });
    for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) { const o = { sides: 5, gloss: 0.3 }, r = 0.42 - j * 0.017, A = P(i, j, 0), s = j % 2; tube(b, A, P(i, j + 1, 0), r, r, C, o); tube(b, A, P(i + (s ? 1 : -1), j + 1, 0), r, r, C, o); if (j % 2 === 0) tube(b, P(i, j + 1, 0), P(i + 1, j + 1, 0), r * 0.8, r * 0.8, C, { sides: 4 }); }
    b.add(lathe([[4.2, 0], [7.6, 3.4], [8.6, 5], [8.6, 8.4], [6.6, 9.6], [4, 10]], 28), 0xeef3f6, { at: [0, 84, 0], ...SMOOTH, gloss: 0.4 }).add(cyl(8.68, 8.4, 2.2, 28, true), 0xffffff, { at: [0, 90.4, 0], ...SMOOTH, grain: 'szklo', cells: [28, 1] }).add(cyl(8.8, 8.8, 0.35, 28, true), 0x7fd0ff, { at: [0, 88.9, 0], ...SMOOTH, glow: -1.8 });
    b.add(lathe([[3, 0], [5.4, 1.8], [5.6, 4.4], [3.4, 5.6]], 24), 0xeef3f6, { at: [0, 110, 0], ...SMOOTH, gloss: 0.4 }).add(cyl(5.68, 5.5, 1.8, 24, true), 0xffffff, { at: [0, 113, 0], ...SMOOTH, grain: 'szklo', cells: [20, 1] }).add(cyl(5.75, 5.75, 0.3, 24, true), 0xc49bff, { at: [0, 111.8, 0], ...SMOOTH, glow: -1.8 });
    b.add(cyl(1.1, 1.8, 18, 10), C, { at: [0, 126, 0], ...SMOOTH }).add(cyl(0.3, 0.9, 22, 8), C, { at: [0, 146, 0], ...SMOOTH }).add(ball(0.6, 1), 0xffffff, { at: [0, 157.4, 0], glow: -2.4 });
  }],
  kaminarimon: [0.4, b => {
    const red = 0xc92c20, tile = 0x4f5d5c, H = 10.4; for (const z of [-10, -6, 6, 10]) for (const x of [-2.6, 2.6]) b.add(cyl(0.5, 0.54, H + 1, 14), red, { at: [x, H / 2 - 0.4, z], ...SMOOTH, gloss: 0.3, shade: [0.8, 1.05] }).add(cyl(0.75, 0.85, 0.7, 14), 0xb9b2a6, { at: [x, 0, z], ...SMOOTH });
    for (const x of [-2.6, 2.6]) b.add(box(0.5, 0.9, 21.4), red, { at: [x, H - 1.4, 0], gloss: 0.2 }).add(box(0.6, 0.6, 22.6), red, { at: [x, H - 0.2, 0], gloss: 0.2 }).add(box(0.36, 0.5, 11.6), 0x2f7a5c, { at: [x, H - 0.78, 0] }); for (const z of [-10, -6, 6, 10]) b.add(box(5.4, 0.6, 0.5), red, { at: [0, H - 0.8, z] });
    // Boczne nisze ze strażnikami
    for (const s of [-1, 1]) { b.add(box(0.3, 7.4, 3.6), 0xf3ead8, { at: [0, 4, s * 8] }); for (const x of [-1, 1]) { b.add(box(0.2, 1.2, 3.6), red, { at: [x * 2.6, 0.7, s * 8] }); for (let i = -3; i <= 3; i++) b.add(box(0.1, 6, 0.1), 0x8e2018, { at: [x * 2.6, 4, s * 8 + i * 0.45] }); const g = x > 0 ? 0x3f7f6a : 0xd8d2c2; b.add(lathe([[1, 0], [0.8, 1], [1, 2.2], [0.5, 3], [0.5, 3.6], [0, 4]], 9), g, { at: [x * 1.35, 0.8, s * 8], ...SMOOTH }); paper(b, x * 2.9, 7, s * 8, 0.62, 12); } }
    gableRoof(b, { axis: 'z', w: 23.4, h: 4.6, d: 7.6, y: H + 0.2, eave: 1.7, side: 1.3, thick: 0.36, color: tile, board: 0xd9d2c2 }); gables(b, { axis: 'z', w: 23.4, h: 4.6, d: 7.6, y: H + 0.2, color: 0xe9dfcc }); b.add(box(1.1, 0.9, 26.4), tile, { at: [0, H + 5.2, 0] }); for (const s of [-1, 1]) b.add(box(0.9, 1.7, 0.5), tile, { at: [0, H + 6, s * 13.2] }).add(ball(0.42, 1), 0xd9a83a, { at: [0, H + 3, s * 11.9], gloss: 0.7 });
    // Wielki czerwony lampion nad drogą
    const y = 7.3, r = 1.75; b.add(lathe([[1, -2.05], [1.5, -1.7], [r, -0.9], [r * 1.03, 0], [r, 0.9], [1.5, 1.7], [1, 2.05]], 24), 0xd9281c, { at: [0, y, 0], ...SMOOTH, glow: -1, shade: [0.84, 1.08] }); for (let i = -5; i <= 5; i++) b.add(ring(r * Math.sqrt(Math.max(0.3, 1 - (i / 7.2) ** 2)) + 0.03, 0.028, 24, 3), 0x8e1a12, { at: [0, y + i * 0.33, 0], rot: [PI / 2, 0, 0] }); for (const s of [-1, 1]) b.add(cyl(1.08, 1.08, 0.34, 20), 0x1f1d1c, { at: [0, y + s * 2.15, 0], ...SMOOTH }).add(cyl(1.12, 1.12, 0.1, 20), 0xd9a83a, { at: [0, y + s * 2.0, 0], ...SMOOTH, gloss: 0.7 });
    for (const x of [-1, 1]) for (const [dy, dz, w, h] of [[0.75, 0, 0.16, 1.1], [0.45, 0, 1.2, 0.16], [0.95, 0, 0.9, 0.15], [-0.65, 0, 0.16, 1.2], [-0.45, 0, 1.1, 0.16], [-1, 0, 1.1, 0.16], [-0.72, -0.5, 0.15, 0.7], [-0.72, 0.5, 0.15, 0.7]]) b.add(box(0.08, h, w), 0x17120f, { at: [x * (r + 0.02), y + dy, dz] }); tube(b, [0, y + 2.2, 0], [0, H + 0.6, 0], 0.09, 0.09, 0x2b2b2e, { sides: 5 });
  }],
  pagoda: [0.55, b => {
    const red = 0xc4392c, tile = 0x55636a; b.add(box(16, 5, 16), 0xb5ab9c, { at: [0, -1, 0], grain: 'mur', shade: [0.75, 1] }).add(box(5, 0.5, 2), 0xc4bbac, { at: [0, 0.4, -8.8] }).add(box(5, 0.5, 1.2), 0xc4bbac, { at: [0, 0.9, -8.4] });
    for (let i = 0; i < 5; i++) {
      const w = 8.6 - i * 0.85, y = 1.5 + i * 5.3, h = 3.5; b.add(box(w, h, w), 0xf4ead8, { at: [0, y + h / 2, 0], shade: [0.78, 1] }); if (i) { b.add(box(w + 2, 0.2, w + 2), red, { at: [0, y + 0.1, 0] }); for (let k = 0; k < 4; k++) { const a = (k * PI) / 2; b.add(box(w + 2, 0.12, 0.12), red, { at: [Math.sin(a) * (w / 2 + 1), y + 0.95, Math.cos(a) * (w / 2 + 1)], rot: [0, a, 0] }); } }
      for (let k = 0; k < 4; k++) { const a = (k * PI) / 2, s = Math.sin(a), c = Math.cos(a), o = w / 2 + 0.05; b.add(plane(w * 0.3, h * 0.78), red, { at: [s * o, y + h * 0.42, c * o], rot: [0, a, 0] }); for (const u of [-0.31, 0.31]) b.add(plane(w * 0.2, h * 0.45), 0xffe6b8, { at: [s * o + c * u * w, y + h * 0.52, c * o - s * u * w], rot: [0, a, 0], glow: -1 }); for (const u of [-0.5, -0.17, 0.17, 0.5]) b.add(cyl(0.18, 0.18, h, 7), red, { at: [s * o + c * u * w, y + h / 2, c * o - s * u * w], ...SMOOTH }); b.add(box(w + 0.6, 0.36, 0.3), red, { at: [s * (o + 0.1), y + h - 0.1, c * (o + 0.1)], rot: [0, a, 0] }).add(box(w + 1.6, 0.3, 0.3), 0x2f7a5c, { at: [s * (o + 0.6), y + h + 0.2, c * (o + 0.6)], rot: [0, a, 0] }); }
      sweep(b, w / 2 + 3.1 - i * 0.12, i === 4 ? 0.2 : (w - 0.85) / 2 + 0.3, y + h + 0.3, i === 4 ? 2.8 : 1.7, 0.75, tile, 8, 3, [0xe6dcc6, 0x9a3226, 0x3b484e]);
    }
    const y = 29.4; b.add(cyl(0.16, 0.3, 10, 8), 0xd9a83a, { at: [0, y + 5, 0], gloss: 0.8, ...SMOOTH }); for (let i = 0; i < 9; i++) b.add(ring(0.95 - i * 0.07, 0.09, 16, 5), 0xd9a83a, { at: [0, y + 2 + i * 0.68, 0], rot: [PI / 2, 0, 0], ...SMOOTH, gloss: 0.8 }); b.add(ball(0.36, 1), 0xd9a83a, { at: [0, y + 10, 0], gloss: 0.8, ...SMOOTH });
  }],
  hachiko: [0.6, b => {
    b.add(cyl(3.6, 3.8, 0.4, 24), 0xb9b4ae, { at: [0, 0.02, 0.4], ...SMOOTH }).add(box(2.6, 1.5, 2.2), 0x8c8a88, { at: [0, 0.9, 0], grain: 'skala', shade: [0.8, 1.05] }).add(box(2.9, 0.24, 2.5), 0xa3a19e, { at: [0, 1.72, 0] }).add(box(1.5, 0.6, 0.06), 0x5a4a30, { at: [0, 1, -1.12], gloss: 0.6 }); for (const y of [0.88, 1, 1.12]) b.add(box(1.1, 0.05, 0.03), 0xd9b878, { at: [0, y, -1.16] });
    // Siedzący akita z brązu: jedno ucho stoi, drugie opada
    const M = 0x7a5a3a, o = { ...SMOOTH, gloss: 0.5, shade: [0.7, 1.15] }, y = 1.84; b.add(loft([[0.42, 0.2, 0.5, 0.52, 0.5], [0.3, 0.62, 0.52, 0.5, 0.5], [0.05, 1.05, 0.44, 0.42, 0.44], [-0.12, 1.4, 0.32, 0.32, 0.34], [-0.2, 1.68, 0.26, 0.28, 0.28]], 14, { sub: 2 }), M, { at: [0, y, 0], rot: [0, -PI / 2, 0], ...o });
    b.add(ball(0.36, 2), M, { at: [0, y + 1.86, -0.28], scale: [1, 0.92, 1], ...o }).add(loft([[0, 0, 0.17, 0.19, 0.17], [0, 0.2, 0.15, 0.16, 0.14], [0, 0.38, 0.1, 0.11, 0.1]], 10, { sub: 2 }), M, { at: [0, y + 1.78, -0.5], rot: [-PI / 2, 0, 0], ...o }).add(ball(0.06, 1), 0x2a1c10, { at: [0, y + 1.84, -0.94], ...o });
    b.add(cone(0.13, 0.32, 5), M, { at: [0.2, y + 2.24, -0.2], rot: [0, 0, -0.18], ...o }).add(cone(0.13, 0.28, 5), M, { at: [-0.27, y + 2.1, -0.26], rot: [-0.5, 0, 1.25], ...o }); for (const s of [-1, 1]) { b.add(ball(0.045, 1), 0x1a120a, { at: [s * 0.15, y + 1.95, -0.57], gloss: 0.9 }); tube(b, [s * 0.24, y + 1, -0.28], [s * 0.25, y + 0.08, -0.5], 0.17, 0.11, M, { sides: 9, gloss: 0.5 }); b.add(ball(0.15, 1), M, { at: [s * 0.25, y + 0.09, -0.6], scale: [0.9, 0.62, 1.4], ...o }).add(ball(0.33, 1), M, { at: [s * 0.36, y + 0.3, 0.2], scale: [0.62, 0.95, 1.15], ...o }).add(ball(0.13, 1), M, { at: [s * 0.4, y + 0.08, -0.15], scale: [0.9, 0.6, 1.7], ...o }); }
    b.add(new THREE.TorusGeometry(0.24, 0.1, 7, 14, 4.6), M, { at: [0, y + 0.42, 0.92], rot: [0, PI / 2, 0], ...o }).add(new THREE.TorusGeometry(0.33, 0.045, 5, 16), 0x8e2a22, { at: [0, y + 1.52, -0.14], rot: [PI / 2 - 0.35, 0, 0], ...SMOOTH }).add(ball(0.06, 1), 0xd9a83a, { at: [0, y + 1.4, -0.5], gloss: 0.8 });
    for (const [x, z] of [[-2.4, 1.6], [2.5, 1.5]]) b.add(ball(0.6, 2), 0x5f9a4a, { at: [x, 0.55, z], jitter: 0.08, soft: true, shade: [0.5, 1.1], grain: 'gaszcz' });
  }],
  zamek: [0.6, b => {
    const W = 0xf7f4ec, tile = 0x5b676e; frustum(b, -3, [36, 34], 7, [24, 23], 0x9a958c, { grain: 'mur', shade: [0.7, 1.05] }); b.add(box(46, 0.5, 6), 0x4f8296, { at: [0, 0.05, -21], gloss: 0.95 }).add(box(48, 0.4, 7.4), 0x9a958c, { at: [0, 0, -21] });
    [[17.5, 5.2], [13.4, 4.6], [9.6, 4.4]].forEach(([w, h], i) => {
      const y = [7, 14.6, 21.4][i]; b.add(box(w, h + 0.6, w), W, { at: [0, y + h / 2, 0], shade: [0.82, 1.02] }).add(box(w + 0.1, 1.3, w + 0.1), 0x3f4448, { at: [0, y + 0.6, 0] });
      for (let k = 0; k < 4; k++) { const a = (k * PI) / 2, s = Math.sin(a), c = Math.cos(a), o = w / 2 + 0.04; for (const u of [-0.3, 0, 0.3]) for (const v of [-0.35, 0, 0.35]) b.add(plane(0.24, 1.5), 0x2a2e32, { at: [s * o + c * (u * w + v), y + h * 0.6, c * o - s * (u * w + v)], rot: [0, a, 0] }); }
      sweep(b, w / 2 + 2.4, i === 2 ? 0.9 : [13.4, 9.6][i] / 2 + 0.15, y + h + 0.1, i === 2 ? 3.6 : 2.5, 0.7, tile, 8, 3, [0xf0ede4, 0xd9d4c8, 0x465157]);
      if (i < 2) { gableRoof(b, { axis: 'z', w: 3, h: 2, d: 5.4, y: y + h + 0.7, z: -w / 2 - 0.3, eave: 0.3, side: 0.2, color: tile, board: 0xf0ede4 }); gables(b, { axis: 'z', w: 3, h: 2, d: 5.4, y: y + h + 0.7, z: -w / 2 - 0.3, color: W, ends: [-1] }); }
    });
    b.add(box(5, 0.7, 0.8), tile, { at: [0, 29.6, 0] }); for (const s of [-1, 1]) tube(b, [s * 2.3, 29.8, 0], [s * 2.8, 31.3, 0], 0.3, 0.06, 0xd9a83a, { sides: 6, gloss: 0.8 }); b.add(box(20, 3.4, 1.2), W, { at: [21, 8, -4] }).add(box(20.6, 0.5, 2.6), tile, { at: [21, 9.9, -4] }).add(box(16, 9, 14), 0x9a958c, { at: [22, 2, 1], grain: 'mur' });
  }],
};
function flag(b, x, y, z, w = 4.6) { const h = w * 0.55, o = { sway: 15.0 }; for (let i = 0; i < 7; i++) b.add(box(w, h / 7, 0.05), i % 2 ? 0xffffff : 0xb5283a, { at: [x + w / 2, y + (i - 3) * (h / 7), z] }); b.add(box(w * 0.42, h * 0.55, 0.08), 0x2b3f7a, { at: [x + w * 0.21, y + h * 0.225, z] }); return o; }

/** W nocy zabytki są oświetlone reflektorami: im bliżej ziemi, tym mocniej. */
function flood(b, from, power) { for (let i = from; i < b.p.length / 3; i++) if (b.e[i * 4 + 2] === 0) b.e[i * 4 + 2] = -power * (0.72 + 0.5 * Math.exp(-Math.max(0, b.p[i * 3 + 1]) / 14)); }
export const BUILDINGS = Object.fromEntries(Object.entries(SIGHTS).map(([id, [power, make]]) => [id, b => { make(b); flood(b, 0, power); }]));

// ---------- mosty ----------
/** Ustawia bryły na moście: k metrów wzdłuż jazdy, w układzie obróconym tak jak droga w tym miejscu. */
function pier(b, P, k) {
  const a = P(k - 1, 0, 0), c = P(k + 1, 0, 0), o = P(k, 0, 0), yaw = -Math.atan2(c[2] - a[2], c[0] - a[0]), cs = Math.cos(yaw), sn = Math.sin(yaw), at = ([x, y, z]) => [o[0] + x * cs + z * sn, o[1] + y, o[2] - x * sn + z * cs];
  return (geo, color, pos, { ry = 0, ...opt } = {}) => b.add(geo, color, { at: at(pos), rot: [0, yaw + ry, 0], ...opt });
}
/** Lina albo taśma od pylonu do pylonu, z wieszakami trzymającymi jezdnię. */
function cable(b, P, K, w, top, low, color, { r, hang, step = 3, flat = false }) {
  const y = k => low + (top - low) * (k / K) ** 2, n = 12, bar = (p, q, w2 = r) => tube(b, p, q, w2, w2, color, { sides: flat ? 4 : 6, gloss: 0.3 });
  for (let i = 0; i < n; i++) { const k0 = -K + (i * 2 * K) / n, k1 = k0 + (2 * K) / n; bar(P(k0, w, y(k0)), P(k1, w, y(k1))); if (flat) bar(P(k0, w, y(k0) + r * 3), P(k1, w, y(k1) + r * 3)); }
  for (const s of [-1, 1]) { bar(P(s * K, w, top), P(s * (K + top * 1.35), w, 0.2)); if (flat) bar(P(s * K, w, top + r * 3), P(s * (K + top * 1.35), w, 0.3)); }
  for (let k = -K + step; k < K - 0.5; k += step) bar(P(k, w, y(k)), P(k, w, 0), hang);
}
export const SPANS = {
  grunwaldzki: { deck: 'beton', make(b, P, q) {
    const from = b.p.length / 3, K = q.half + 1.5, top = 17, C = 0xb79c80, trim = 0xd8c9ae;
    for (const k of [-K, K]) {
      const put = pier(b, P, k), s = outline([[-9.4, -q.depth - 3], [9.4, -q.depth - 3], [8.8, 19], [-8.8, 19]]); put(slab(s, 3.4, [opening(0, -0.4, 10.6, 13.6)], 14), C, [-1.7, 0, 0], { ry: PI / 2, grain: 'mur', shade: [0.8, 1.05] });
      put(box(4.3, 0.8, 18.8), trim, [0, 14.8, 0]); put(box(4.5, 0.9, 19), trim, [0, 19.2, 0], { shade: [0.75, 1.02] }); for (const z of [-7, 7]) { put(box(3.9, 2.6, 4.2), C, [0, 20.8, z], { grain: 'mur' }); put(cone(3.1, 2.6, 4), 0x6f8f86, [0, 23.4, z], { ry: PI / 4 }); put(plane(2.2, 3), 0x3a3630, [-1.76, 9, z], { ry: -PI / 2 }); put(plane(2.2, 3), 0x3a3630, [1.76, 9, z], { ry: PI / 2 }); }
      for (const x of [-1, 1]) put(cyl(1.3, 1.3, 0.3, 14), trim, [x * 1.8, 16.9, 0], { rot: undefined });
    }
    for (const w of [-5.3, 5.3]) cable(b, P, K, w, top, 1.9, 0x5f8496, { r: 0.17, hang: 0.07, flat: true });
    flood(b, from, 0.5);
  } },
  brooklyn: { deck: 'beton', make(b, P, q) {
    const from = b.p.length / 3, K = q.half + 1.5, top = 24.5, C = 0xc4a988, trim = 0xdcc8a8;
    for (const k of [-K, K]) {
      const put = pier(b, P, k), s = outline([[-11, -q.depth - 3], [11, -q.depth - 3], [10.4, 26], [-10.4, 26]]); put(slab(s, 4, [opening(0, -0.4, 10.6, 18.5, true)], 14), C, [-2, 0, 0], { ry: PI / 2, grain: 'mur', shade: [0.8, 1.05] });
      for (const [y, o] of [[19.6, 0.6], [26, 1.1], [27.4, 0.6]]) put(box(4 + o, y > 27 ? 1.6 : 0.9, 21 + o), y > 27 ? C : trim, [0, y, 0], { shade: [0.75, 1.02] });
      // Dwa węższe ostrołuki po bokach, jak w prawdziwych wieżach
      for (const x of [-1, 1]) for (const z of [-7.9, 7.9]) put(new THREE.ShapeGeometry(opening(0, 0, 2.6, 13, true, THREE.Shape), 6), 0x57493a, [x * 2.05, 4.6, z], { ry: (x * PI) / 2, shade: [0.7, 1.05] });
      tube(b, P(k, 0, 28), P(k, 0, 36), 0.12, 0.06, 0xe6e6e2, { sides: 5 }); const f = P(k, 0, 34); flag(b, f[0], f[1], f[2], 4.2);
      for (const w of [-5.3, 5.3]) for (let i = 1; i <= 6; i++) for (const d of [-1, 1]) if (Math.abs(k + d * i * 3) < K + 14) tube(b, P(k, w, top), P(k + d * i * 3, w, 1.1), 0.035, 0.035, 0x6a655e, { sides: 3 });
    }
    for (const w of [-5.3, 5.3]) cable(b, P, K, w, top, 2.2, 0x7d6f5e, { r: 0.2, hang: 0.045 });
    for (const w of [-4.4, 4.4]) for (let k = -K + 4; k < K - 2; k += 6) { tube(b, P(k, w, 0.9), P(k, w, 3.6), 0.05, 0.04, 0x3b3d40, { sides: 5 }); b.add(ball(0.2, 1), 0xffe6b0, { at: P(k, w, 3.75), glow: -2 }); }
    flood(b, from, 0.45);
  } },
};
