// Domy, chaty, kościoły, skały i inne duże rzeczy przy trasie, każde w dwóch wersjach: z bliska („^”) i zwykłej.
// Przód każdego domu patrzy w stronę -Z, czyli na drogę.

import * as THREE from 'three';
import { clamp, lerp, noise2 } from './util.js';
import { addModels, ball, box, cone, cyl, loft, tube } from './props.js';

const plane = (w, h) => new THREE.PlaneGeometry(w, h);
export const quad = (b, p, q, r, s, color, opt) => b.face([p, q, r], color, opt).face([p, r, s], color, opt);

/**
 * Dach z dwóch połaci z grubością, okapem, gąsiorem i deskami na szczytach.
 * w, d: ściany pod dachem, h: wysokość kalenicy nad ścianą, axis: wzdłuż czego biegnie kalenica.
 */
export function gableRoof(b, { w, h, d, y, x = 0, z = 0, eave = 0.5, side = 0.45, thick = 0.16, color = 0xffffff, tint = 0, grain = 'dachowka', board = 0xf4efe4, axis = 'x', gutter = 0 }) {
  const run = d / 2, hyp = Math.hypot(run, h), L = hyp * (1 + eave / run), a = Math.atan2(h, run), c = Math.cos(a), s = Math.sin(a), along = w + side * 2;
  const put = (u, up, v) => (axis === 'x' ? [x + u, up, z + v] : [x + v, up, z + u]), size = (u, t, v) => (axis === 'x' ? box(u, t, v) : box(v, t, u));
  for (const k of [1, -1]) {
    const rot = axis === 'x' ? [k * a, 0, 0] : [0, 0, -k * a], mid = L / 2, up = thick / 2 + 0.01;
    b.add(size(along, thick, L), color, { at: put(0, y + h - s * mid + c * up, k * (c * mid + s * up)), rot, tint, grain, shade: [0.86, 1.06] });
    if (board) for (const e of [-1, 1]) b.add(size(0.08, 0.26, L + 0.04), board, { at: put(e * (along / 2 + 0.03), y + h - s * mid + c * 0.05, k * c * mid), rot, shade: [0.8, 1] });
    if (gutter) {
      const v = k * (c * L + 0.07), gy = y + h - s * L + 0.02;
      tube(b, put(-along / 2, gy, v), put(along / 2, gy, v), 0.085, 0.085, gutter, { sides: 6, open: false, gloss: 0.35 });
      for (const e of [-1, 1]) { tube(b, put(e * (w / 2 - 0.12), gy, v), put(e * (w / 2 - 0.12), gy - 0.45, k * (run + 0.09)), 0.05, 0.05, gutter, { sides: 5, gloss: 0.35 }); tube(b, put(e * (w / 2 - 0.12), gy - 0.45, k * (run + 0.09)), put(e * (w / 2 - 0.12), 0, k * (run + 0.09)), 0.05, 0.05, gutter, { sides: 5, gloss: 0.35 }); }
    }
  }
  tube(b, put(-along / 2 - 0.05, y + h + thick * 0.75, 0), put(along / 2 + 0.05, y + h + thick * 0.75, 0), 0.13, 0.13, color, { sides: 7, open: false, tint, shade: [0.72, 0.92] });
}
/** Trójkątne szczyty pod dachem. */
export function gables(b, { w, h, d, y, x = 0, z = 0, color, axis = 'x', ends = [1, -1], ...opt }) {
  const P = (u, up, v) => (axis === 'x' ? [x + u, up, z + v] : [x + v, up, z + u]);
  for (const s of ends) b.face([P(s * w / 2, y, d / 2), P(s * w / 2, y, -d / 2), P(s * w / 2, y + h, 0)], color, { out: axis === 'x' ? [s, 0, 0] : [0, 0, s], ks: [0.86, 0.86, 1.06], ...opt });
}
/** Okno na ścianie. ry: w którą stronę patrzy (Math.PI to droga). */
export function pane(b, x, y, z, w, h, { ry = Math.PI, glass = 0x3b5c74, glow = 0, frame = 0xffffff, shutter = 0, sill = 0xe6dfd0, bloom = 0, fine = false, arch = false } = {}) {
  const s = Math.sin(ry), c = Math.cos(ry), at = (f, u, o) => [x + f * c + o * s, y + u, z - f * s + o * c], rot = [0, ry, 0];
  b.add(box(w + 0.24, h + 0.24, 0.1), frame, { at: at(0, 0, 0.03), rot, shade: [0.82, 1.02] }).add(plane(w, h), glass, { at: at(0, 0, 0.085), rot, glow, gloss: glow ? 0 : 0.9, shade: [0.6, 1.35] });
  b.add(box(0.07, h, 0.04), frame, { at: at(0, 0, 0.09), rot }).add(box(w, 0.07, 0.04), frame, { at: at(0, h * 0.14, 0.09), rot });
  if (arch) {
    const n = fine ? 18 : 10;
    b.add(new THREE.CircleGeometry(w / 2 + 0.12, n), frame, { at: at(0, h / 2, 0.078), rot }).add(new THREE.CircleGeometry(w / 2, n), glass, { at: at(0, h / 2, 0.086), rot, glow, gloss: glow ? 0 : 0.9 }).add(box(0.07, w / 2, 0.04), frame, { at: at(0, h / 2 + w / 4, 0.09), rot });
  }
  if (fine) {
    b.add(box(w + 0.42, 0.08, 0.24), sill, { at: at(0, -h / 2 - 0.14, 0.1), rot });
    // Zasłonki rozsunięte na boki
    if (!arch) for (const k of [-1, 1]) b.add(plane(w * 0.24, h * 0.96), 0xf3eee2, { at: at(k * w * 0.375, 0, 0.088), rot, shade: [0.72, 1], glow: glow * 0.7 });
  }
  if (shutter) for (const k of [-1, 1]) {
    b.add(box(w * 0.46, h + 0.16, 0.07), shutter, { at: at(k * (w * 0.76 + 0.1), 0, 0.05), rot, grain: 'pion', shade: [0.85, 1.05] });
    if (fine) for (const u of [-0.32, 0.32]) b.add(box(w * 0.42, 0.09, 0.03), shutter, { at: at(k * (w * 0.76 + 0.1), u * h, 0.095), rot, shade: [0.7, 0.8] });
  }
  if (bloom) {
    b.add(box(w + 0.4, 0.24, 0.28), 0x8a5a3a, { at: at(0, -h / 2 - 0.2, 0.22), rot, grain: 'deski' });
    if (!fine) b.add(box(w + 0.3, 0.2, 0.26), bloom, { at: at(0, -h / 2 - 0.02, 0.22), rot, jitter: 0.05 });
    else for (let i = 0; i < 11; i++) { const f = ((i + 0.5) / 11 - 0.5) * (w + 0.3), low = i % 3 === 1; b.add(ball(0.1 + b.r() * 0.045, 0), i % 2 ? bloom : i % 4 ? 0x5d9440 : 0xffffff, { at: at(f, -h / 2 + (low ? -0.12 : 0.02) + b.r() * 0.07, 0.24 + (low ? 0.12 : 0) + b.r() * 0.06), jitter: 0.03, shade: [0.72, 1.1] }); }
  }
}
export function door(b, x, y, z, w, h, color, { frame = 0xffffff, fine = false, glow = 0 } = {}) {
  b.add(box(w + 0.3, h + 0.2, 0.12), frame, { at: [x, y + h / 2 + 0.05, z - 0.02], shade: [0.8, 1] }).add(box(w, h, 0.1), color, { at: [x, y + h / 2, z - 0.06], grain: 'pion', shade: [0.82, 1.08] });
  if (!fine) return;
  b.add(plane(w * 0.5, h * 0.24), glow ? 0xffd98a : 0x3b5c74, { at: [x, y + h * 0.76, z - 0.115], rot: [0, Math.PI, 0], glow, gloss: 0.7 });
  b.add(box(w * 0.7, 0.07, 0.03), color, { at: [x, y + h * 0.52, z - 0.12], shade: [0.6, 0.7] }).add(box(w * 0.7, 0.07, 0.03), color, { at: [x, y + h * 0.12, z - 0.12], shade: [0.6, 0.7] }).add(ball(0.05, 1), 0xe0b03a, { at: [x + w * 0.38, y + h * 0.46, z - 0.15], soft: true, gloss: 0.9 });
}
function chimney(b, x, y, z, h, color, fine) {
  b.add(box(0.66, h, 0.66), color, { at: [x, y + h / 2, z], shade: [0.82, 1.05], grain: 'mur' }).add(box(0.84, 0.16, 0.84), 0x5b4a44, { at: [x, y + h, z] });
  if (fine) for (const k of [-0.16, 0.16]) b.add(cyl(0.1, 0.12, 0.34, 7), 0xb5623f, { at: [x + k, y + h + 0.24, z], soft: 'gladko' });
}
/** Zieleń pod ścianą. */
const shrub = (b, x, z, R, color) => b.add(ball(1, 2), color, { at: [x, R * 0.55, z], scale: [R * 1.15, R * 0.85, R], jitter: 0.1, soft: true, shade: [0.45, 1.12], grain: 'gaszcz', gloss: -0.5 });

// ---------- domy ----------
const house = fine => b => {
  b.add(box(8.3, 0.75, 6.3), 0xa39a8e, { at: [0, 0.12, 0], shade: [0.7, 0.98], grain: 'mur' }).add(box(8, 3.5, 6), 0xffffff, { at: [0, 1.75, 0], tint: 1, shade: [0.86, 1.02], grain: 'tynk' });
  for (const x of [-4, 4]) for (const z of [-3, 3]) b.add(box(0.34, 3.4, 0.34), 0xf7f2e6, { at: [x, 1.78, z], shade: [0.85, 1] });
  gables(b, { w: 8.02, h: 3, d: 6, y: 3.48, color: 0xa5764e, grain: 'pion' }); gableRoof(b, { w: 8, h: 3, d: 6, y: 3.48, eave: 0.6, side: 0.55, tint: 7, gutter: fine ? 0x8b9298 : 0 });
  chimney(b, 2.4, 4.9, 1, 2.1, 0xa8654e, fine);
  // Lukarna nad wejściem
  b.add(box(2, 1.5, 2), 0xffffff, { at: [0, 4.55, -1.75], tint: 1, shade: [0.86, 1], grain: 'tynk' }); gables(b, { axis: 'z', w: 4.02, h: 0.85, d: 2, y: 5.28, z: -0.74, color: 0xa5764e, grain: 'pion', ends: [-1] });
  gableRoof(b, { axis: 'z', w: 3, h: 0.85, d: 2, y: 5.28, z: -1.25, eave: 0.24, side: 0.28, thick: 0.12, tint: 7, board: fine ? 0xf4efe4 : 0 });
  pane(b, 0, 4.6, -2.75, 1, 0.95, { fine });
  for (const x of [-2.6, 2.6]) pane(b, x, 2, -3, 1.15, 1.3, { shutter: 0x3f7a4c, bloom: 0xe04a5f, fine });
  for (const s of [1, -1]) { pane(b, s * 4, 2, 0.2, 1.2, 1.3, { ry: (s * Math.PI) / 2, shutter: 0x3f7a4c, fine }); pane(b, s * 4.01, 4.55, 0, 0.8, 0.9, { ry: (s * Math.PI) / 2, fine }); }
  door(b, 0, 0.42, -3.02, 1.1, 2.2, 0x7b4a2e, { fine });
  // Ganek
  b.add(box(2.5, 0.42, 1.5), 0xb5aca0, { at: [0, 0.16, -3.7], grain: 'mur' }).add(box(1.7, 0.2, 0.5), 0xc4bbae, { at: [0, 0.06, -4.6] });
  for (const x of [-1.05, 1.05]) b.add(box(0.14, 2.35, 0.14), 0xf4efe4, { at: [x, 1.5, -4.25] });
  b.add(box(2.7, 0.13, 1.75), 0xffffff, { at: [0, 2.87, -3.72], rot: [-0.3, 0, 0], tint: 7, grain: 'dachowka' });
  if (fine) {
    for (const x of [-1.05, 1.05]) { b.add(box(0.05, 0.08, 1.2), 0xf4efe4, { at: [x, 1.2, -3.65] }); for (let i = 0; i < 4; i++) b.add(box(0.05, 0.78, 0.05), 0xf4efe4, { at: [x, 0.78, -3.25 - i * 0.28] }); tube(b, [x, 2.35, -4.25], [x * 0.55, 2.66, -4.25], 0.045, 0.045, 0xf4efe4, { sides: 4 }); }
    b.add(box(0.16, 0.24, 0.16), 0xffd98a, { at: [0.86, 2.2, -3.14], glow: 0.4 });
    // Ławka, beczka na deszczówkę i krzewy pod oknami
    b.add(box(1.5, 0.08, 0.4), 0x9a6b42, { at: [-2.6, 0.52, -3.6], grain: 'deski' }).add(box(1.5, 0.34, 0.06), 0x9a6b42, { at: [-2.6, 0.84, -3.42], grain: 'deski' }); for (const x of [-3.2, -2]) b.add(box(0.08, 0.5, 0.36), 0x7b5230, { at: [x, 0.25, -3.6] });
    b.add(cyl(0.36, 0.32, 0.95, 11), 0x7b5230, { at: [3.88, 0.48, -3.42], soft: 'gladko', grain: 'kora' }); for (const y of [0.22, 0.74]) b.add(cyl(0.365, 0.36, 0.06, 11, true), 0x4a4f55, { at: [3.88, y, -3.42], soft: 'gladko', gloss: 0.4 });
    for (const [x, z, R, c] of [[1.75, -3.55, 0.5, 0x5a9a3a], [2.6, -3.6, 0.42, 0x6fae44], [3.2, -3.5, 0.34, 0x4d8a35], [4.5, 1.6, 0.6, 0x5a9a3a], [-4.55, 1.9, 0.62, 0x4d8a35]]) shrub(b, x, z, R, c);
  }
};
const hut = fine => b => {
  b.add(box(7.5, 1.1, 6.1), 0x9c9a94, { at: [0, 0.18, 0], shade: [0.68, 1], grain: 'mur' }).add(box(6.9, 2.6, 5.5), 0x7a4f32, { at: [0, 1.95, 0], shade: [0.72, 0.95], grain: fine ? null : 'deski' });
  if (fine) for (let i = 0; i < 7; i++) {
    // Bale na przemian, z ostatkami wystającymi na rogach
    const y = 0.92 + i * 0.355, c = [0xa87247, 0x9a663e, 0xb27c50][i % 3], o = { soft: 'gladko', grain: 'kora', shade: [0.82, 1.06] };
    for (const z of [-2.78, 2.78]) b.add(cyl(0.185, 0.185, 7.7, 8), c, { at: [0, y, z], rot: [0, 0, Math.PI / 2], ...o });
    for (const x of [-3.48, 3.48]) b.add(cyl(0.185, 0.185, i > 5 ? 5.2 : 6.3, 8), c, { at: [x, y + 0.17, 0], rot: [Math.PI / 2, 0, 0], ...o });
  }
  gables(b, { w: 7.1, h: 4.3, d: 5.7, y: 3.1, color: 0x9a683f, grain: 'pion' }); gableRoof(b, { w: 7, h: 4.3, d: 5.6, y: 3.1, eave: 0.75, side: 0.7, thick: 0.2, color: 0xffffff, tint: 8, grain: 'gont', board: 0x6b452b });
  chimney(b, 1.9, 5.6, 0.95, 2.1, 0xa39c92, fine);
  // Wyżka z oknem od strony drogi
  b.add(box(2.3, 1.7, 2.2), 0x9a683f, { at: [0, 4.05, -1.72], grain: 'pion', shade: [0.85, 1] }); gables(b, { axis: 'z', w: 4, h: 1.5, d: 2.3, y: 4.88, z: -0.84, color: 0xa87247, grain: 'pion', ends: [-1] });
  gableRoof(b, { axis: 'z', w: 3, h: 1.5, d: 2.3, y: 4.88, z: -1.3, eave: 0.32, side: 0.35, thick: 0.14, tint: 8, grain: 'gont', board: 0x6b452b });
  const lit = { glass: 0xffd98a, glow: 0.5, frame: 0xe9d9bb, fine };
  pane(b, 0, 4.1, -2.82, 0.95, 1, lit); for (const x of [-2.15, 2.15]) pane(b, x, 1.95, -2.96, 1, 1.05, { ...lit, bloom: fine ? 0xe04a5f : 0 }); for (const s of [1, -1]) { pane(b, s * 3.66, 1.95, 0, 1, 1.05, { ...lit, ry: (s * Math.PI) / 2 }); pane(b, s * 3.55, 4.4, 0, 0.8, 0.9, { ...lit, ry: (s * Math.PI) / 2 }); }
  door(b, 0, 0.72, -2.95, 1.05, 2, 0x5a3520, { frame: 0xc9a274, fine, glow: 0.4 });
  b.add(box(2, 0.42, 1), 0xa8a59e, { at: [0, 0.42, -3.4], grain: 'mur' }).add(box(1.7, 0.22, 0.5), 0xa8a59e, { at: [0, 0.14, -4.1], grain: 'mur' });
  if (fine) {
    // Słoneczko na szczycie, drewno pod okapem i zydel
    for (const s of [1, -1]) for (let i = 0; i < 7; i++) { const a = 0.35 + (i / 6) * 2.44; tube(b, [s * 3.6, 5.4, 0], [s * 3.6, 5.4 + Math.sin(a) * 0.85, Math.cos(a) * 0.85], 0.045, 0.02, 0xd9b27c, { sides: 4 }); }
    for (let row = 0; row < 4; row++) for (let i = 0; i < 6 - (row % 2); i++) b.add(cyl(0.125, 0.125, 0.5, 7), row + i & 1 ? 0xd2a671 : 0xc0905a, { at: [3.95, 0.16 + row * 0.215, 0.95 + i * 0.255 + (row % 2) * 0.127], rot: [0, 0, Math.PI / 2], shade: [0.8, 1.05] });
    b.add(box(1.4, 0.09, 0.4), 0xb27c50, { at: [-2.2, 1.0, -3.4], grain: 'deski' }); for (const x of [-2.7, -1.7]) b.add(box(0.1, 0.5, 0.34), 0x8a5a3a, { at: [x, 0.72, -3.4] });
  }
};
const villa = fine => b => {
  const wall = 0xffffff, tile = 0xd9673d, blue = 0x2c79b8;
  b.add(box(7.3, 0.4, 6.3), 0xd8cbb2, { at: [0, 0.05, 0], grain: 'mur' }).add(box(7, 3.6, 6), wall, { at: [0, 1.8, 0], shade: [0.86, 1.02], grain: 'tynk' }).add(box(4, 3.1, 4), 0xfdfaf2, { at: [-1, 5, 0.3], shade: [0.9, 1.02], grain: 'tynk' });
  gables(b, { w: 7.02, h: 1.2, d: 6, y: 3.6, color: 0xfaf5ea }); gableRoof(b, { w: 7, h: 1.2, d: 6, y: 3.6, eave: 0.45, side: 0.35, color: tile, board: 0 });
  gables(b, { w: 4.02, h: 1.1, d: 4, y: 6.55, x: -1, z: 0.3, color: 0xfaf5ea }); gableRoof(b, { w: 4, h: 1.1, d: 4, y: 6.55, x: -1, z: 0.3, eave: 0.4, side: 0.35, color: tile, board: 0 });
  for (const x of [-2.4, 2.4]) pane(b, x, 1.95, -3, 0.95, 1.4, { shutter: blue, bloom: fine ? 0xd84a86 : 0, fine }); for (const x of [-1.9, -0.1]) pane(b, x, 5.35, -1.7, 0.85, 1.25, { shutter: blue, fine }); for (const s of [1, -1]) pane(b, s * 3.5, 1.95, 0, 1, 1.4, { ry: (s * Math.PI) / 2, shutter: blue, fine });
  door(b, 0, 0.22, -3.03, 1.2, 2.1, blue, { fine }); b.add(cyl(0.75, 0.75, 0.1, 16), 0xffffff, { at: [0, 2.35, -3.02], rot: [Math.PI / 2, 0, 0] }).add(cyl(0.6, 0.6, 0.1, 16), blue, { at: [0, 2.35, -3.05], rot: [Math.PI / 2, 0, 0], shade: [0.8, 1] });
  // Pergola z kolumnami, a na niej bugenwilla
  for (const x of [-1.9, 1.9]) { b.add(cyl(0.15, 0.19, 2.5, fine ? 12 : 7), wall, { at: [x, 1.35, -4.9], soft: 'gladko', shade: [0.85, 1] }).add(box(0.5, 0.16, 0.5), 0xe8decb, { at: [x, 0.12, -4.9] }).add(box(0.46, 0.14, 0.46), 0xe8decb, { at: [x, 2.65, -4.9] }); }
  b.add(box(4.6, 0.16, 0.16), 0x8d6743, { at: [0, 2.8, -4.9], grain: 'deski' }); for (let i = 0; i < (fine ? 7 : 4); i++) b.add(box(0.1, 0.13, 2.3), 0x9a7550, { at: [-2 + (i * 4) / (fine ? 6 : 3), 2.93, -4.05] });
  const petals = (x, y, z, R, c) => b.add(ball(1, fine ? 2 : 1), c, { at: [x, y, z], scale: [R * 1.3, R * 0.8, R], jitter: 0.12, soft: true, shade: [0.55, 1.14], grain: 'gaszcz', gloss: -0.5 });
  petals(-1.7, 3.05, -4.5, 0.6, 0xd84a86); petals(-0.7, 3.1, -4.2, 0.5, 0xe35f95); petals(-2, 2.2, -4.85, 0.34, 0xd84a86); petals(1.5, 3.05, -4.6, 0.42, 0x6fae44);
  if (fine) {
    for (const [x, c] of [[-0.95, 0xe35f95], [0.95, 0xf5b13a]]) { b.add(cyl(0.24, 0.17, 0.42, 9), 0xc56a43, { at: [x, 0.32, -3.45], soft: 'gladko' }); shrub(b, x, -3.45, 0.01, 0x4d8a35); b.add(ball(0.27, 1), 0x5a9a3a, { at: [x, 0.7, -3.45], jitter: 0.06, soft: true, shade: [0.5, 1.1] }); for (let i = 0; i < 6; i++) b.add(ball(0.055, 0), c, { at: [x + (b.r() - 0.5) * 0.42, 0.74 + b.r() * 0.2, -3.5 - b.r() * 0.16] }); }
    // Balkon z kutą balustradą
    b.add(box(3.4, 0.14, 0.9), 0xe8decb, { at: [-1, 4.42, -2.1] }).add(box(3.4, 0.05, 0.05), 0x2b3036, { at: [-1, 5.12, -2.5] }); for (let i = 0; i < 12; i++) b.add(box(0.03, 0.64, 0.03), 0x2b3036, { at: [-2.65 + i * 0.3, 4.8, -2.5] });
    shrub(b, 3, -3.6, 0.55, 0x6fae44); shrub(b, -3.4, -3.6, 0.5, 0x5a9a3a);
  }
};
const church = fine => b => {
  const wall = 0xf8f2e4, tile = 0x9d4a35, roofy = 0x4f7a6c;
  b.add(box(13.4, 0.8, 7.4), 0xa39a8e, { at: [1.5, 0.1, 0], grain: 'mur' }).add(box(13, 6, 7), wall, { at: [1.5, 3, 0], shade: [0.84, 1.02], grain: 'tynk' });
  gables(b, { w: 13.02, h: 4.4, d: 7, y: 6, x: 1.5, color: wall, grain: 'tynk', ends: [1] }); gableRoof(b, { w: 13, h: 4.4, d: 7, y: 6, x: 1.5, eave: 0.6, side: 0.4, color: tile, board: 0, gutter: fine ? 0x8b9298 : 0 });
  // Prezbiterium
  b.add(cyl(2.5, 2.5, 5, fine ? 18 : 9), wall, { at: [8.2, 2.5, 0], soft: 'gladko', shade: [0.84, 1.02], grain: 'tynk' }).add(cone(3, 2.4, fine ? 18 : 9), tile, { at: [8.2, 6.2, 0], shade: [0.95, 1.05], soft: 'gladko' });
  // Wieża z zegarem i cebulastym hełmem
  b.add(box(4.4, 13, 4.4), wall, { at: [-6, 6.5, 0], shade: [0.86, 1.03], grain: 'tynk' }); for (const [y, w] of [[13, 4.95], [9, 4.75], [4.6, 4.7]]) b.add(box(w, 0.34, w), 0xe6dcc6, { at: [-6, y, 0] });
  for (const x of [-8.15, -3.85]) for (const z of [-2.15, 2.15]) b.add(box(0.36, 12.8, 0.36), 0xfffaf0, { at: [x, 6.4, z] });
  const g = loft([[-6, 13.1, 2.2], [-6, 13.5, 2.15], [-6, 14.5, 2.5], [-6, 15.4, 2.2], [-6, 16.2, 1.25], [-6, 16.7, 0.85], [-6, 17.5, 0.85], [-6, 18, 1.2], [-6, 18.6, 1], [-6, 19.3, 0.4], [-6, 20.3, 0.1]], fine ? 16 : 8, { sub: fine ? 2 : 1 });
  b.add(g, roofy, { soft: 'gladko', shade: [0.86, 1.12], gloss: 0.3 }).add(box(0.14, 1.7, 0.14), 0xe0b03a, { at: [-6, 21.1, 0], gloss: 0.8 }).add(box(0.9, 0.14, 0.14), 0xe0b03a, { at: [-6, 21.4, 0], gloss: 0.8 });
  for (const z of [-3.5, 3.5]) for (const x of [-1.5, 1.8, 5.1]) { pane(b, x, 3.1, z, 0.95, 2.1, { ry: z < 0 ? Math.PI : 0, glass: 0x35566f, fine, arch: true }); }
  for (const z of [-3.75, 3.75]) for (const x of [-3.1, 0.15, 3.45, 6.7]) { b.add(box(0.6, 4, 0.7), wall, { at: [x, 2, z], grain: 'tynk', shade: [0.82, 1] }).add(box(0.72, 0.14, 1), tile, { at: [x, 4.05, z], rot: [z < 0 ? -0.5 : 0.5, 0, 0] }); }
  for (const [z, ry] of [[-2.2, Math.PI], [2.2, 0]]) {
    const k = z < 0 ? -1 : 1;
    b.add(cyl(1.05, 1.05, 0.1, 20), 0x3a3f45, { at: [-6, 11, z], rot: [Math.PI / 2, 0, 0] }).add(cyl(0.95, 0.95, 0.14, 20), 0xffffff, { at: [-6, 11, z], rot: [Math.PI / 2, 0, 0] }).add(box(0.07, 0.72, 0.04), 0x23272b, { at: [-6, 11.3, z + k * 0.09] }).add(box(0.5, 0.08, 0.04), 0x23272b, { at: [-5.8, 11, z + k * 0.09] });
    if (fine) for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.283; b.add(box(0.05, 0.16, 0.03), 0x23272b, { at: [-6 + Math.sin(a) * 0.82, 11 + Math.cos(a) * 0.82, z + k * 0.08], rot: [0, 0, -a] }); }
    pane(b, -6, 6.9, z, 0.8, 1.4, { ry, fine, arch: true });
  }
  b.add(box(0.2, 3.1, 2.3), 0xe6dcc6, { at: [-8.24, 1.6, 0] }).add(box(0.2, 2.8, 1.8), 0x6b4429, { at: [-8.3, 1.45, 0], grain: 'pion' }).add(box(1.2, 0.3, 3), 0xb5aca0, { at: [-8.8, 0.1, 0], grain: 'mur' });
};
const barn = fine => b => {
  b.add(box(11.4, 0.8, 7.4), 0x9d9488, { at: [0, 0.12, 0], grain: 'mur' }).add(box(11, 4.2, 7), 0xb06a42, { at: [0, 2.1, 0], shade: [0.8, 1.02], grain: 'pion' });
  gables(b, { w: 11.02, h: 3.7, d: 7, y: 4.18, color: 0xa86540, grain: 'pion' }); gableRoof(b, { w: 11, h: 3.7, d: 7, y: 4.18, eave: 0.7, side: 0.7, color: 0x8a6a56, grain: 'gont', board: 0xe9dcc4 });
  for (const x of [-5.45, 5.45]) for (const z of [-3.45, 3.45]) b.add(box(0.3, 4.1, 0.3), 0x7d452a, { at: [x, 2.15, z], grain: 'pion' });
  b.add(box(3.5, 3.4, 0.12), 0xf0e6d2, { at: [0, 1.8, -3.56] }).add(box(3.1, 3, 0.14), 0x8a4a2c, { at: [0, 1.65, -3.6], grain: 'pion' }).add(box(0.1, 3, 0.05), 0x3a2014, { at: [0, 1.65, -3.68] });
  for (const k of [-1, 1]) for (const s of [1, -1]) b.add(box(2.86, 0.13, 0.05), 0xf0e6d2, { at: [k * 0.78, 1.65, -3.69], rot: [0, 0, s * 1.09] });
  b.add(box(1.5, 1.4, 0.12), 0xf0e6d2, { at: [-3.7, 2.6, -3.55] }).add(box(1.2, 1.1, 0.14), 0x3a2014, { at: [-3.7, 2.6, -3.58] });
  const bale = (x, y, z) => { b.add(cyl(0.62, 0.62, 1, fine ? 18 : 10), 0xe0bd58, { at: [x, y, z], rot: [Math.PI / 2, 0, 0], soft: 'gladko', grain: 'siano' }); };
  for (const [x, y] of [[-3.6, 0.66], [-4.9, 0.66], [-4.25, 1.75]]) bale(x, y, -4.35);
  if (fine) {
    for (const x of [3.6, 4.1]) tube(b, [x, 0, -4.4], [x, 3.7, -3.6], 0.045, 0.04, 0xb58a5a, { sides: 5 }); for (let i = 0; i < 9; i++) { const t = (i + 0.7) / 9.5; b.add(box(0.5, 0.05, 0.05), 0xc99a66, { at: [3.85, t * 3.7, -4.4 + t * 0.8] }); }
    // Wóz bez koni
    b.add(box(1.1, 0.5, 2), 0x8a5a3a, { at: [7, 0.9, -2.2], grain: 'deski' }); for (const x of [6.35, 7.65]) for (const z of [-2.8, -1.6]) { b.add(new THREE.TorusGeometry(0.42, 0.05, 5, 14), 0x5a3a24, { at: [x, 0.46, z], rot: [0, Math.PI / 2, 0], soft: 'gladko' }); for (let i = 0; i < 3; i++) b.add(box(0.04, 0.82, 0.05), 0x6b452b, { at: [x, 0.46, z], rot: [i * 1.047, 0, 0] }); }
    for (const s of [1, -1]) { b.add(box(0.12, 1.3, 1.3), 0xf0e6d2, { at: [s * 5.52, 5.3, 0] }).add(box(0.14, 1, 1), 0x3a2014, { at: [s * 5.54, 5.3, 0] }); }
  }
};
/** Holender z galeryjką i skrzydłami z listew. */
const mill = fine => b => {
  b.add(cyl(2.7, 2.85, 0.9, 12), 0x9b9186, { at: [0, 0.3, 0], grain: 'mur' }).add(cyl(1.5, 2.6, 8.2, fine ? 16 : 8), 0xf5efe2, { at: [0, 4.5, 0], shade: [0.8, 1.04], soft: 'gladko', grain: 'tynk' });
  b.add(new THREE.SphereGeometry(1.75, fine ? 16 : 8, 6, 0, 6.2832, 0, 1.571), 0x8a5a3e, { at: [0, 8.6, 0], scale: [1, 1.15, 1.1], soft: 'gladko', shade: [0.75, 1.1] }).add(cyl(1.8, 1.8, 0.2, fine ? 16 : 8), 0x6b452b, { at: [0, 8.55, 0] });
  b.add(cyl(0.2, 0.2, 1.3, 7), 0x6b4a32, { at: [0, 9, -2], rot: [Math.PI / 2, 0, 0] });
  const H = 9, turn = 30 + H;
  for (let i = 0; i < 4; i++) {
    const a = 0.4 + (i * Math.PI) / 2, at = (r, o, z = -2.6) => [Math.sin(a) * r + Math.cos(a) * o, H + Math.cos(a) * r - Math.sin(a) * o, z], o = { rot: [0, 0, -a], sway: turn };
    b.add(box(0.15, 5.6, 0.13), 0x6b4a32, { at: at(3, 0), ...o }).add(box(0.98, 4.4, 0.03), 0xf3ead6, { at: at(3.4, 0.56, -2.57), ...o });
    if (fine) { for (let k = 0; k < 9; k++) b.add(box(1.02, 0.05, 0.06), 0x8a6a48, { at: at(1.3 + k * 0.53, 0.56), ...o }); for (const w of [0.56, 1.06]) b.add(box(0.05, 4.4, 0.06), 0x8a6a48, { at: at(3.4, w), ...o }); }
  }
  // Galeryjka
  b.add(cyl(3, 2.9, 0.16, fine ? 16 : 8), 0x8a5a3a, { at: [0, 3.2, 0], grain: 'deski' });
  if (fine) { for (let i = 0; i < 16; i++) { const a = (i / 16) * 6.283, p = [Math.cos(a) * 2.9, 3.28, Math.sin(a) * 2.9], n = a + 0.3927; b.add(box(0.07, 0.8, 0.07), 0x9a6b42, { at: [p[0], 3.65, p[2]] }); tube(b, [p[0], 4.03, p[2]], [Math.cos(n) * 2.9, 4.03, Math.sin(n) * 2.9], 0.04, 0.04, 0x9a6b42, { sides: 4 }); if (i % 2) tube(b, [Math.cos(a) * 2.35, 2.2, Math.sin(a) * 2.35], [p[0] * 0.98, 3.12, p[2] * 0.98], 0.06, 0.06, 0x7a5136, { sides: 4 }); } }
  pane(b, 0, 6, -1.9, 0.7, 0.9, { fine }); pane(b, 1.98, 5, 0, 0.7, 0.9, { fine, ry: Math.PI / 2 }); door(b, 0, 0.3, -2.52, 1.1, 2.1, 0x3f7a4c, { fine });
};
/** Dach pagody: wklęsłe połacie z zadartymi rogami. trim: [krawędź, spód, narożniki]. */
export function sweep(b, half, top, y, h, lift, color, n, m, trim = [0xc23a2e, 0x8a2f26, 0x23363e]) {
  const P = (side, t, r) => { const W = lerp(top, half, r), u = t * W, up = y + h * (1 - r) ** 1.8 + lift * Math.abs(t) ** 3 * r * r, c = [1, 0, -1, 0][side], s = [0, 1, 0, -1][side]; return [u * c + W * s, up, -W * c + u * s]; };
  for (let side = 0; side < 4; side++) {
    const out = [[0, 1, -1], [1, 1, 0], [0, 1, 1], [-1, 1, 0]][side];
    for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const t0 = (i / n) * 2 - 1, t1 = ((i + 1) / n) * 2 - 1, k = 0.86 + 0.2 * (j / m); quad(b, P(side, t0, j / m), P(side, t1, j / m), P(side, t1, (j + 1) / m), P(side, t0, (j + 1) / m), color, { out, grain: 'dachowka', ks: [k, k, k] }); }
    for (let i = 0; i < n; i++) { const t0 = (i / n) * 2 - 1, t1 = ((i + 1) / n) * 2 - 1, A = P(side, t0, 1), B = P(side, t1, 1), low = p => [p[0], p[1] - 0.14, p[2]]; quad(b, A, B, low(B), low(A), trim[0], { out: [out[0], 0, out[2]] }); quad(b, low(A), low(B), [B[0] * 0.55, y - 0.02, B[2] * 0.55], [A[0] * 0.55, y - 0.02, A[2] * 0.55], trim[1], { out: [0, -1, 0], ks: [0.7, 0.7, 0.55] }); }
    for (let j = 0; j < m; j++) tube(b, P(side, 1, j / m), P(side, 1, (j + 1) / m), 0.09, 0.09, trim[2], { sides: 5 });
    b.add(ball(0.13, n > 4 ? 1 : 0), 0xe0b03a, { at: P(side, 1, 1), soft: true, gloss: 0.7 });
  }
}
const pagoda = fine => b => {
  b.add(box(8.6, 0.9, 8.6), 0xb0a69a, { at: [0, -0.1, 0], grain: 'mur' }).add(box(2.4, 0.3, 1), 0xb0a69a, { at: [0, 0.1, -4.7], grain: 'mur' });
  [[4.1, 5.4, 0.35], [3.3, 4.1, 3.75], [2.55, 2.9, 6.8]].forEach(([half, w, y], i) => {
    const h = 2.3;
    b.add(box(w - 0.3, h, w - 0.3), 0xf6ecd9, { at: [0, y + h / 2, 0], shade: [0.8, 1], grain: 'tynk' });
    for (const x of [-1, 1]) for (const z of [-1, 1]) b.add(cyl(0.15, 0.15, h, fine ? 9 : 5), 0xc23a2e, { at: [(x * w) / 2, y + h / 2, (z * w) / 2], soft: 'gladko', gloss: 0.3 });
    for (let k = 0; k < 4; k++) {
      const a = (k * Math.PI) / 2, s = Math.sin(a), c = Math.cos(a), o = w / 2 - 0.13;
      b.add(plane(w * 0.42, 1.5), 0xffe3ae, { at: [s * o, y + 1.05, c * o], rot: [0, a, 0], glow: 0.35, shade: [0.8, 1.05] });
      b.add(box(w, 0.2, 0.2), 0xc23a2e, { at: [(s * w) / 2, y + h - 0.12, (c * w) / 2], rot: [0, a, 0] });
      if (fine) { for (let q = -2; q <= 2; q++) b.add(box(0.05, 1.5, 0.05), 0x7a2a20, { at: [s * (o + 0.02) + c * q * w * 0.105, y + 1.05, c * (o + 0.02) - s * q * w * 0.105], rot: [0, a, 0] }); for (const v of [0.6, 1.1, 1.55]) b.add(box(w * 0.42, 0.05, 0.05), 0x7a2a20, { at: [s * (o + 0.02), y + v, c * (o + 0.02)], rot: [0, a, 0] }); }
    }
    sweep(b, half, i === 2 ? 0.1 : [4.1, 2.9][i] / 2 + 0.05, y + h, i === 2 ? 1.7 : 1.15, 0.5, 0x35535e, fine ? 8 : 4, fine ? 4 : 2);
  });
  b.add(cyl(0.08, 0.16, 2.2, 7), 0xe0b03a, { at: [0, 11.8, 0], gloss: 0.7 }); for (let i = 0; i < 4; i++) b.add(new THREE.TorusGeometry(0.34 - i * 0.05, 0.05, fine ? 5 : 3, fine ? 12 : 7), 0xe0b03a, { at: [0, 11.5 + i * 0.32, 0], rot: [Math.PI / 2, 0, 0], soft: 'gladko', gloss: 0.7 });
};
const chapel = fine => b => {
  b.add(box(1.4, 0.45, 1.4), 0xa39a8e, { at: [0, 0.1, 0], grain: 'mur' }).add(box(0.9, 2.1, 0.9), 0xfaf4e6, { at: [0, 1.25, 0], shade: [0.84, 1.02], grain: 'tynk' }).add(box(1.04, 0.12, 1.04), 0xe6dcc6, { at: [0, 2.28, 0] });
  b.add(box(0.62, 0.95, 0.08), 0xe6dcc6, { at: [0, 1.62, -0.43] }).add(cyl(0.31, 0.31, 0.08, 12), 0xe6dcc6, { at: [0, 2.05, -0.43], rot: [Math.PI / 2, 0, 0] }).add(box(0.46, 0.8, 0.06), 0x3f6f9c, { at: [0, 1.6, -0.46], shade: [0.7, 1] });
  b.add(ball(1, 2), 0x3f78c2, { at: [0, 1.5, -0.5], scale: [0.12, 0.24, 0.08], soft: true }).add(ball(0.065, 1), 0xf2d9b8, { at: [0, 1.79, -0.51], soft: true }).add(new THREE.TorusGeometry(0.1, 0.012, 4, 12), 0xe0b03a, { at: [0, 1.81, -0.49], gloss: 0.8 });
  gables(b, { axis: 'z', w: 0.92, h: 0.6, d: 0.92, y: 2.32, color: 0xfaf4e6 }); gableRoof(b, { axis: 'z', w: 0.9, h: 0.6, d: 0.92, y: 2.32, eave: 0.16, side: 0.14, thick: 0.08, color: 0xb5452f, board: 0 });
  b.add(box(0.06, 0.55, 0.06), 0x3b3a38, { at: [0, 3.25, 0] }).add(box(0.32, 0.06, 0.06), 0x3b3a38, { at: [0, 3.33, 0] });
  for (const [x, c] of [[-0.5, 0xe04a5f], [-0.17, 0xffd24a], [0.17, 0xffffff], [0.5, 0xe04a5f]]) { b.add(cyl(0.1, 0.075, 0.18, 7), 0xc56a43, { at: [x, 0.4, -0.6], soft: 'gladko' }); for (let i = 0; i < (fine ? 6 : 1); i++) b.add(ball(fine ? 0.055 : 0.13, 0), i % 3 === 2 ? 0x5f9a43 : c, { at: [x + (fine ? (b.r() - 0.5) * 0.2 : 0), 0.55 + (fine ? b.r() * 0.14 : 0), -0.6 + (fine ? (b.r() - 0.5) * 0.16 : 0)] }); }
};

// ---------- skały ----------
/** Głaz ociosany kilkunastoma płaszczyznami: ostre krawędzie i płaskie ściany jak w naturze. */
function boulder(b, R, detail, { at, scale = [1, 1, 1], color, tint = 1, cuts = 13 }) {
  const planes = Array.from({ length: cuts }, () => { const u = b.r() * 2 - 1, a = b.r() * 6.283, s = Math.sqrt(1 - u * u); return [s * Math.cos(a), u, s * Math.sin(a), 0.72 + b.r() * 0.2]; });
  const g = ball(1, detail).clone(), p = g.attributes.position, seed = b.r() * 90;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), r = planes.reduce((m, [nx, ny, nz, d]) => { const c = x * nx + y * ny + z * nz; return c > 0.05 ? Math.min(m, d / c) : m; }, 1.05) * (1 + 0.05 * noise2(x * 3 + seed, y * 3 + z * 2, 5));
    p.setXYZ(i, x * r, y * r, z * r);
  }
  // Cień przy ziemi, jasny wierzch i plamy nalotu, zapisane w kolorach wierzchołków, więc głaz ma rzeźbę także tam, gdzie tablet nie rysuje faktury.
  const low = at[1] - scale[1] * R, tall = 2 * scale[1] * R;
  b.add(g, color, { at, rot: [0, b.r() * 6, 0], scale: scale.map(v => v * R), tint, grain: 'skala', shade: (x, y, z) => lerp(0.5, 1.2, clamp((y - low) / tall, 0, 1)) * (1 + 0.17 * noise2((x / R) * 2.1 + seed, (y / R) * 2.6 + (z / R) * 1.7, 7) + 0.1 * noise2((x / R) * 5 + z * 3, (y / R) * 6 + seed, 8)) });
}
const rock = d => b => {
  boulder(b, 0.95, d, { at: [0, 0.32, 0], scale: [1.15, 0.86, 1], color: 0xf4f3ef }); boulder(b, 0.66, d - 1, { at: [0.55, 0.42, -0.2], scale: [1, 0.95, 0.95], color: 0xffffff });
  boulder(b, 0.42, d - 1, { at: [1.05, 0.1, 0.5], scale: [1.2, 0.8, 1], color: 0xe9e7e2, cuts: 9 }); boulder(b, 0.28, 1, { at: [-0.95, 0.06, 0.62], color: 0xffffff, cuts: 8 });
};
/** Ściana skalna z pionowymi żebrami i półkami. prof: [wysokość, promień] od dołu, bands: kolory warstw. */
function cliff(b, prof, bands, { around, ribs = 0.12, stretch = 1, shelf = 0.02 }) {
  const seed = b.r() * 50, rows = [], from = b.p.length / 3;
  for (let i = 0; i < prof.length; i++) {
    const [y, R] = prof[i];
    rows.push(Array.from({ length: around }, (_, k) => {
      const a = (k / around) * 6.28318, cx = Math.cos(a), cz = Math.sin(a), rib = noise2(cx * 2.4 + seed, cz * 2.4, 3) * 0.65 + noise2(cx * 6 + seed, cz * 6, 4) * 0.35, step = noise2(cx * 4 + seed, cz * 4 + y * 0.7, 6) * shelf, r = R * (1 + rib * ribs + step);
      return [cx * r * stretch, y + noise2(cx * 3, cz * 3 + i, 9) * 0.02 * R, cz * r];
    }));
  }
  const pos = [], idx = [];
  rows.flat().forEach(p => pos.push(...p));
  for (let i = 0; i < rows.length - 1; i++) for (let k = 0; k < around; k++) { const a = i * around + k, c = i * around + ((k + 1) % around), d = a + around, e = c + around; idx.push(a, d, c, c, d, e); }
  const top = pos.length / 3; pos.push(0, prof.at(-1)[0] + 0.15, 0); for (let k = 0; k < around; k++) idx.push((rows.length - 1) * around + k, top, (rows.length - 1) * around + ((k + 1) % around));
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
  b.add(g, 0xffffff, { grain: 'warstwy' });
  const c = new THREE.Color(), hi = prof.at(-1)[0];
  for (let i = from, tri = 0; i < b.p.length / 3; i += 3, tri++) {
    const row = Math.floor(tri / 2 / around), rim = row >= prof.length - 1, y = rim ? hi : (prof[row][0] + prof[row + 1][0]) / 2, ledge = rim || prof[row + 1][0] - prof[row][0] < 0.7, k = 0.84 + 0.2 * clamp(y / hi, 0, 1);
    c.set(ledge ? bands.at(-1) : bands[Math.floor(clamp(y / hi, 0, 0.999) * (bands.length - 1))]);
    for (let v = i * 3; v < i * 3 + 9; v += 3) { const a = Math.atan2(b.p[v + 2], b.p[v]), h = b.p[v + 1] / hi, q = k * (1 + 0.2 * noise2(Math.cos(a) * 3 + seed, Math.sin(a) * 3 + h * 1.4, 11) + 0.13 * noise2(Math.cos(a) * 8 + h * 5, Math.sin(a) * 8 + seed, 12)); b.c[v] = c.r * q; b.c[v + 1] = c.g * q; b.c[v + 2] = c.b * q; } // zacieki i cień w bruzdach
  }
}
const RED = [0xc0603a, 0xdb7a4d, 0xb9502f, 0xd9764a, 0xeba274, 0xcc6038, 0xe59a6a];
const mesa = fine => b => {
  const steps = [[-2, 21], [1.2, 18.8], [3, 17.6], [3.4, 16.6], [7.6, 16.1], [8, 15.4], [8.6, 15.6], [13.4, 15], [13.8, 14.2], [14.5, 14.4], [19.4, 13.9], [20, 13.4], [21, 13.5]];
  cliff(b, fine ? steps.flatMap((p, i) => { const q = steps[i + 1]; return q && q[0] - p[0] > 2.5 ? [p, [lerp(p[0], q[0], 0.33), lerp(p[1], q[1], 0.4)], [lerp(p[0], q[0], 0.66), lerp(p[1], q[1], 0.6)]] : [p]; }) : steps.filter((_, i) => ![5, 8, 11].includes(i)), RED, { around: fine ? 54 : 22, stretch: 1.35, ribs: 0.16 });
  for (let i = 0; i < 9; i++) { const a = b.r() * 6.283; boulder(b, 1.2 + b.r() * 1.7, fine ? 2 : 1, { at: [Math.cos(a) * 26, 0.2, Math.sin(a) * 20], color: 0xc9683f, tint: 0, cuts: 9 }); }
};
const pillar = fine => b => {
  const S = [[-0.5, 2.5], [0.5, 1.9], [1.6, 1.5], [2.6, 1.42], [2.8, 1.2], [4.6, 1.14], [5, 1.34], [5.3, 1.8], [6.3, 1.75], [6.6, 1.45], [7.2, 1.5], [7.5, 1.05], [8.4, 0.72]];
  cliff(b, S, RED, { around: fine ? 26 : 12, ribs: 0.2, shelf: 0.07 });
  for (let i = 0; i < 6; i++) { const a = b.r() * 6.283; boulder(b, 0.36 + b.r() * 0.42, fine ? 2 : 1, { at: [Math.cos(a) * 2.8, 0.06, Math.sin(a) * 2.8], color: 0xc9683f, tint: 0, cuts: 8 }); }
};

// ---------- drobniejsze ----------
const logs = fine => b => {
  for (const [z, y] of [[-0.62, 0.3], [0, 0.3], [0.62, 0.3], [-0.31, 0.83], [0.31, 0.83], [0, 1.36]]) {
    const r = 0.27 + b.r() * 0.05, dx = (b.r() - 0.5) * 0.3, n = fine ? 14 : 8;
    b.add(cyl(r, r * 0.96, 3.8, n, true), 0x7a5438, { at: [dx, y, z], rot: [0, 0, Math.PI / 2], soft: 'gladko', shade: [0.85, 1.05], grain: 'kora' });
    for (const s of [1, -1]) { b.add(new THREE.CircleGeometry(r, n), 0xe2bd85, { at: [dx + s * 1.9, y, z], rot: [0, (s * Math.PI) / 2, 0] }); if (fine) for (const k of [0.78, 0.5, 0.24]) b.add(new THREE.RingGeometry(r * k - 0.012, r * k, n), 0xa8794a, { at: [dx + s * 1.905, y, z], rot: [0, (s * Math.PI) / 2, 0] }); }
  }
  for (const x of [-1.2, 1.2]) for (const s of [1, -1]) b.add(cyl(0.055, 0.065, 1.3, 6), 0x6b4a32, { at: [x, 0.52, s * 1], grain: 'kora' });
};
const bale = n => b => {
  b.add(cyl(0.75, 0.75, 1.2, n), 0xe6c35a, { at: [0, 0.72, 0], rot: [Math.PI / 2, 0, 0], shade: [0.85, 1.05], soft: 'gladko', grain: 'siano' });
  for (const s of [1, -1]) { b.add(new THREE.CircleGeometry(0.75, n), 0xdcb650, { at: [0, 0.72, s * 0.601], rot: [0, s > 0 ? 0 : Math.PI, 0], grain: 'siano' }); for (const r of [0.6, 0.42, 0.24]) b.add(new THREE.RingGeometry(r - 0.03, r, n), 0xb58d36, { at: [0, 0.72, s * 0.606], rot: [0, s > 0 ? 0 : Math.PI, 0] }); }
  for (const z of [-0.3, 0.3]) b.add(cyl(0.756, 0.756, 0.035, n, true), 0xf2e6b8, { at: [0, 0.72, z], rot: [Math.PI / 2, 0, 0], soft: 'gladko' });
};
const lighthouse = fine => b => {
  const n = fine ? 24 : 12;
  b.add(cyl(2.1, 2.4, 0.9, n), 0xa39a8e, { at: [0, 0.2, 0], grain: 'mur' }); [0xffffff, 0xd7263d, 0xffffff, 0xd7263d, 0xffffff].forEach((c, i) => b.add(cyl(1.55 - i * 0.18, 1.73 - i * 0.18, 3, n), c, { at: [0, 1.5 + i * 3, 0], soft: 'gladko', gloss: 0.15, grain: 'tynk' }));
  b.add(cyl(1.4, 1.15, 0.3, n), 0x333a40, { at: [0, 15.1, 0] }).add(cyl(0.62, 0.62, 1.5, 10), 0xffefad, { at: [0, 15.95, 0], glow: 0.9 }).add(cone(1.05, 1.1, n), 0xd7263d, { at: [0, 17.25, 0], soft: 'gladko' }).add(ball(0.14, 1), 0xe0b03a, { at: [0, 17.9, 0], gloss: 0.8 });
  for (let i = 0; i < 6; i++) { const a = (i / 6) * 6.283; b.add(box(0.07, 1.5, 0.07), 0x333a40, { at: [Math.cos(a) * 0.72, 15.95, Math.sin(a) * 0.72] }); }
  if (fine) for (let i = 0; i < 14; i++) { const a = (i / 14) * 6.283, c = a + 0.4488, p = [Math.cos(a) * 1.32, 15.25, Math.sin(a) * 1.32]; b.add(box(0.04, 0.8, 0.04), 0xe8ecee, { at: [p[0], 15.65, p[2]] }); for (const y of [15.65, 16.05]) tube(b, [p[0], y, p[2]], [Math.cos(c) * 1.32, y, Math.sin(c) * 1.32], 0.022, 0.022, 0xe8ecee, { sides: 4 }); }
  door(b, 0, 0.6, -1.72, 0.9, 1.9, 0x2c79b8, { fine }); for (const [y, r] of [[5.6, 1.42], [8.9, 1.2], [12, 1.02]]) pane(b, 0, y, -r, 0.45, 0.75, { fine });
};
const boat = fine => b => {
  // Kadłub z przekrojów: ostry dziób, szeroka rufa
  const hull = loft([[-2.2, 0.62, 0.55, 0.72, 0.1], [-1.2, 0.6, 0.72, 0.84, 0.1], [0, 0.6, 0.76, 0.86, 0.1], [1.2, 0.64, 0.66, 0.66, 0.1], [2, 0.7, 0.42, 0.34, 0.1], [2.6, 0.78, 0.12, 0.07, 0.08]], fine ? 14 : 8, { sub: fine ? 2 : 1, caps: [0, 0] });
  b.add(box(0.08, 0.62, 1.02), 0xe9eef0, { at: [-2.2, 0.55, 0], gloss: 0.3 }).add(box(0.05, 0.16, 0.8), 0xf25c3b, { at: [-2.26, 0.62, 0] });
  b.add(hull, 0xffffff, { soft: 'gladko', gloss: 0.4, shade: [0.72, 1.04] }).add(box(3.4, 0.06, 1.2), 0xc99a66, { at: [-0.3, 0.72, 0], grain: 'deski' }).add(box(1.3, 0.42, 0.9), 0xf4f6f7, { at: [0.6, 0.92, 0], gloss: 0.3 }).add(box(1.1, 0.16, 0.92), 0x2f4a5e, { at: [0.6, 0.96, 0], gloss: 0.8 });
  b.add(cyl(0.05, 0.06, 6, 6), 0xddd3c0, { at: [0.2, 3.7, 0] }); tube(b, [0.2, 1.35, 0], [-2, 1.25, 0], 0.04, 0.035, 0xddd3c0, { sides: 5 });
  // Żagle wybrzuszone wiatrem
  const sail = (A, B, C, bow, color, n) => { const at = (u, v) => { const k = 1 - v, p = [0, 1, 2].map(i => lerp(lerp(A[i], B[i], u), C[i], v)); p[2] += bow * Math.sin(u * 3.1416) * k * (0.4 + v) * 1.6; return p; }; for (let j = 0; j < n; j++) for (let i = 0; i < 4; i++) { const v0 = j / n, v1 = (j + 1) / n; b.face([at(i / 4, v0), at((i + 1) / 4, v0), at((i + 1) / 4, v1)], color, { both: true, ks: [0.92, 1, 1.05] }).face([at(i / 4, v0), at((i + 1) / 4, v1), at(i / 4, v1)], color, { both: true, ks: [0.92, 1.05, 1] }); } };
  sail([0.05, 1.45, 0], [-1.95, 1.38, 0], [0.12, 6.5, 0], 0.5, 0xfff6e4, fine ? 5 : 2); sail([2.5, 1.1, 0], [0.5, 1.3, 0], [0.28, 5.7, 0], 0.45, 0xf25c3b, fine ? 5 : 2);
};
const fence = b => {
  for (const x of [-1.6, 0, 1.6]) { const t = (b.r() - 0.5) * 0.07; b.add(box(0.14, 2.1, 0.14), 0xa27c56, { at: [x + Math.sin(t) * 0.49, 0.01, 0], rot: [0, 0, t], shade: [0.7, 1.1], span: [-0.06, 1.06], grain: 'pion' }); b.add(cone(0.11, 0.12, 4), 0xb58d62, { at: [x - Math.sin(t) * 0.56, 1.1, 0], rot: [0, 0.785, 0] }); }
  for (const y of [0.42, 0.84]) b.add(box(4.2, 0.14, 0.06), 0xbd9469, { at: [0, y, 0.09], rot: [0, 0, (b.r() - 0.5) * 0.02], shade: [0.8, 1.1], grain: 'deski' });
};

const TWO = { house, hut, villa, church, stodola: barn, windmill: mill, pagoda, kapliczka: chapel, mesa, pillar, klody: logs, lighthouse, boat };
addModels({ ...Object.fromEntries(Object.entries(TWO).flatMap(([name, make]) => [[`${name}^`, make(true)], [name, make(false)]])), 'rock^': rock(3), rock: rock(2), 'rock~': b => boulder(b, 0.95, 0, { at: [0, 0.35, 0], scale: [1.25, 0.85, 1], color: 0xf4f3ef, cuts: 6 }), 'bale^': bale(22), bale: bale(12), fence });
