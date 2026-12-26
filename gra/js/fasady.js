// Druga partia domów w miastach: po dwa nowe typy na miasto, żeby pierzeje nie powtarzały się co kilka metrów.
// Zasady te same co w zabytki.js: front na linii z = 0, dom w stronę +Z, droga po stronie -Z.

import * as THREE from 'three';
import { addModels, ball, box, cone, cyl, tube } from './props.js';
import { gableRoof, gables, pane, quad } from './domy.js';
import { label } from './auta.js';
import { FULL, SMOOTH, base, frustum, lathe, pipe, plane, prism, rail, shop, tank, vertical, walls } from './zabytki.js';

const PI = Math.PI, TRIM = 0xf7efdf, IRON = 0x23272a;

/** Wrocławska kamienica secesyjna: wykusz z hełmem, balkony i dach z lukarnami. */
const secesja = lod => b => {
  const W = 9.96, D = 12, G = 3.9, F = 3.15, n = 4, H = G + n * F, copper = 0x5f9c8a;
  base(b, W, D); shop(b, W, G, lod, { awning: 0x7a2f33, sign: 0x3a2a24, stripes: true, frame: 0x4a3a30 }); walls(b, W, H - G, D, { y: G, z: D / 2, cols: 4, floors: n, tint: 1 });
  // Wykusz przez trzy piętra
  const bay = [[-1.75, 0.1], [-1.15, -0.95], [1.15, -0.95], [1.75, 0.1]], y0 = G + 0.5, y1 = H + 0.9; prism(b, bay, y0, y1, 0xffffff, { step: 1.2, floors: 4, tint: 1 });
  frustum(b, y0 - 0.7, [1.2, 0.5], y0, [3.2, 1.9], TRIM, { z: -0.05 });
  if (lod) { b.add(box(2.7, 0.2, 1.4), TRIM, { at: [0, y1, -0.3] }); for (const i of [1, 2, 3]) b.add(box(2.5, 0.12, 0.12), TRIM, { at: [0, y0 + i * 3.26, -0.98] }); }
  b.add(lathe([[1.75, 0], [1.7, 0.5], [1.25, 1.2], [0.85, 1.6], [0.7, 2.3], [0.2, 3], [0.06, 4.2], [0, 4.3]], lod > 1 ? 12 : 8), copper, { at: [0, y1 + 0.1, 0.1], ...SMOOTH, shade: [0.8, 1.1] }); if (lod > 1) b.add(ball(0.16, 1), 0xd9a83a, { at: [0, y1 + 4.4, 0.1], gloss: 0.8 });
  gableRoof(b, { w: W, h: 4.8, d: D, y: H, z: D / 2, eave: 0.35, side: 0, color: 0x8f4a38, board: 0 }); gables(b, { w: W, h: 4.8, d: D, y: H, z: D / 2, color: 0xd9c9ac });
  if (!lod) return;
  for (const [y, t, o] of [[G, 0.3, 0.22], [H - 0.1, 0.36, 0.34]]) b.add(box(W, t, o * 2), TRIM, { at: [0, y, 0], shade: [0.75, 1.02] });
  for (const x of [-3.5, 3.5]) {
    b.add(box(1.5, 1.6, 2.4), 0xffffff, { at: [x, H + 1.3, 1.9], tint: 1, shade: [0.8, 1] }); pane(b, x, H + 1.35, 0.7, 0.8, 0.95, { fine: lod > 1, arch: lod > 1 }); b.add(cyl(0.95, 0.95, 2.6, lod > 1 ? 10 : 6), copper, { at: [x, H + 2.05, 1.85], rot: [PI / 2, 0, 0], scale: [1, 1, 0.5], ...SMOOTH });
    for (const i of [1, 2]) rail(b, x, G + i * F + 0.05, 2.1, 0.8, lod);
  }
  if (lod > 1) pipe(b, W / 2 - 0.12, H);
};

/** Dom z muru pruskiego: ceglany parter, biała ściana w ciemnych belkach i stromy dach. */
const pruska = lod => b => {
  const W = 9.96, D = 12, G = 3.7, F = 2.9, n = 2, H = G + n * F, beam = 0x4a3226, R = 5.6;
  base(b, W, D); shop(b, W, G, lod, { grain: 'cegla', wall: 0xa85a42, tint: 0, awning: 0x2f5a48, sign: 0x3b2a20, frame: beam });
  walls(b, W, H - G, D, { y: G, z: D / 2, cols: 4, floors: n, color: 0xf4ecdb, side: 4 }); gableRoof(b, { axis: 'z', w: D, h: R, d: W, y: H, z: D / 2, eave: 0.35, side: 0.3, color: 0xa04a34, board: beam }); gables(b, { axis: 'z', w: D, h: R, d: W, y: H, z: D / 2, color: 0xf4ecdb });
  if (!lod) return;
  const put = (x, y, w, h, r = 0) => b.add(box(w, h, 0.09), beam, { at: [x, y, -0.03], rot: [0, 0, r], grain: 'deski', shade: [0.85, 1.05] });
  for (let i = 0; i <= n; i++) put(0, G + i * F + (i ? -0.1 : 0.12), W, 0.24); for (const x of [-4.86, -2.49, 0, 2.49, 4.86]) put(x, (G + H) / 2, 0.2, H - G);
  for (const s of [-1, 1]) { for (let i = 0; i < n; i++) put(s * 4.5, G + (i + 0.5) * F, 0.14, F * 0.98, s * 0.2); put(s * 1.55, H + 1.25, 0.18, 2.5); put(s * 1.3, H + 3.7, 0.16, 2.6, s * 0.72); } put(0, H + 2.5, 5.4, 0.2);
  for (const x of [-0.85, 0.85]) pane(b, x, H + 1.35, -0.06, 0.8, 1.05, { fine: lod > 1, frame: beam }); pane(b, 0, H + 3.4, -0.06, 0.6, 0.7, { frame: beam, arch: lod > 1 });
  if (lod > 1) { for (const x of [-2.49, 2.49]) b.add(box(1.5, 0.3, 0.34), 0x6b4a30, { at: [x + 1.24, G + F * 0.2, -0.2] }); b.add(box(0.8, 2.4, 0.9), 0xa8654e, { at: [2.6, H + 4.2, D * 0.6], grain: 'mur' }); pipe(b, -W / 2 + 0.12, H, 0x6a5a48); }
};

/** Niski paryski dom z okiennicami i kawiarnią na całym parterze. */
const kawiarnia = lod => b => {
  const W = 13.96, D = 13, G = 4, F = 3.1, n = 3, H = G + n * F, cols = 5, blue = 0x7f9fb0;
  base(b, W, D); shop(b, W, G, lod, { awning: 0xb5282e, sign: 0x7a1f26, frame: 0x6e2430, panes: 4, d: D, wide: true, stripes: false }); walls(b, W, H - G, D, { y: G, z: D / 2, cols, floors: n, tint: 1 });
  quad(b, [-W / 2, H, -0.3], [W / 2, H, -0.3], [W / 2, H + 3.6, D / 2], [-W / 2, H + 3.6, D / 2], 0x74818e, { out: [0, 1, -1], ks: [0.86, 0.86, 1.1], gloss: 0.25 }); quad(b, [-W / 2, H, D], [W / 2, H, D], [W / 2, H + 3.6, D / 2], [-W / 2, H + 3.6, D / 2], 0x74818e, { out: [0, 1, 1] }); gables(b, { w: W, h: 3.6, d: D, y: H, z: D / 2, color: 0xd9cdb4 });
  if (!lod) return;
  b.add(box(W, 0.3, 0.7), 0xf6eedd, { at: [0, H, -0.05], shade: [0.72, 1.02] }).add(box(W, 0.22, 0.36), 0xf6eedd, { at: [0, G + 0.05, 0] });
  for (let i = 0; i < n; i++) for (let k = 0; k < cols; k++) for (const s of [-1, 1]) b.add(plane(0.5, F * 0.64), blue, { at: [(k - 2) * (W / cols) + s * 0.92, G + (i + 0.5) * F, -0.06], rot: [0, PI + s * 0.14, 0], grain: 'deski', shade: [0.85, 1.05] });
  for (const x of [-4.2, 0, 4.2]) { b.add(box(1.4, 1.5, 1.8), 0xeee4d0, { at: [x, H + 1.1, 1.5], shade: [0.82, 1] }).add(plane(0.8, 1.05), 0xffffff, { at: [x, H + 1.1, 0.58], rot: [0, PI, 0], grain: 'okna', cells: [1, 1] }).add(box(1.7, 0.12, 2.1), 0x69788a, { at: [x, H + 1.9, 1.4], rot: [0.14, 0, 0] }); }
  for (const x of [-5.4, 5.2]) b.add(box(0.8, 1.9, 1.6), 0xc9a98c, { at: [x, H + 3.4, D / 2], grain: 'mur' });
  if (lod > 1) { for (let k = 0; k < cols; k++) if (k % 2 === 0) rail(b, (k - 2) * (W / cols), G + F + 0.12, 1.5, 0.35, lod); pipe(b, W / 2 - 0.14, H, 0x8b9298); }
};

/** Nowojorska fabryka z żeliwną fasadą, dziś z pracowniami i sklepami. */
const loft = lod => b => {
  const W = 11.96, D = 14, G = 4.4, F = 3.9, n = 4, H = G + n * F;
  base(b, W, D, D / 2, 0x6f655e); shop(b, W, G, lod, { grain: 'cegla', wall: 0x8c4a38, tint: 0, sign: 0x1f2f3a, frame: 0x2c3a40, d: D, panes: 4 }); walls(b, W, H - G, D, { y: G, z: D / 2, cols: 4, floors: n, grain: 'cegla', color: 0xa65b42 });
  b.add(plane(W, H - G), 0xffffff, { at: [0, (G + H) / 2, -0.05], rot: [0, PI, 0], grain: 'biuro', cells: [6, n], tint: 1, shade: [0.9, 1.02] }).add(box(W, 0.9, 1.3), 0xffffff, { at: [0, H + 0.1, -0.05], tint: 1, shade: [0.65, 1.08] }).add(box(W, 0.3, D), 0x6e6a66, { at: [0, H + 0.05, D / 2] });
  if (!lod) return;
  for (let i = 0; i < n; i++) { const y = G + i * F; b.add(box(W, 0.36, 0.5), 0xffffff, { at: [0, y, -0.12], tint: 1, shade: [0.7, 1.05] }); if (lod > 1) for (let k = 0; k <= 6; k++) b.add(cyl(0.12, 0.14, F - 0.5, 8), 0xffffff, { at: [(k / 6 - 0.5) * (W - 0.4), y + F / 2, -0.17], tint: 1, ...SMOOTH, shade: [0.8, 1.08] }); }
  if (lod < 2) for (let k = 0; k <= 6; k++) b.add(box(0.2, H - G, 0.16), 0xffffff, { at: [(k / 6 - 0.5) * (W - 0.4), (G + H) / 2, -0.12], tint: 1 });
  else for (let x = -5.4; x < 5.6; x += 1.2) b.add(box(0.2, 0.5, 0.4), 0xffffff, { at: [x, H - 0.5, -0.4], tint: 1, shade: [0.7, 1] });
  tank(b, -2.6, H, 8.5); vertical(b, W / 2 - 0.3, G + 5.4, 6.4, 0.8, 0x1d2126, lod, 1);
};

/** Parterowy sklep z piętrem i wielką reklamą na dachu. */
const deli = lod => b => {
  const W = 11.96, D = 14, G = 4, H = 7.4; base(b, W, D, D / 2, 0x6f655e); shop(b, W, G, lod, { grain: 'cegla', wall: 0x7a4a3c, tint: 0, awning: 0xc8322a, stripes: true, sign: 0xb5402f, frame: 0xe9e4d8, d: D, wide: true }); walls(b, W, H - G, D, { y: G, z: D / 2, cols: 5, floors: 1, grain: 'cegla', tint: 1 });
  b.add(box(W, 0.7, 0.8), 0xd9cfba, { at: [0, H, 0], shade: [0.7, 1.05] }).add(box(W, 0.3, D), 0x6e6a66, { at: [0, H, D / 2] });
  for (const x of [-2.7, 2.7]) { b.add(box(4.9, 5.4, 0.25), 0x20262a, { at: [x, H + 4.1, 2.6] }); if (lod) { label(b, [0, 0.32, 1, 0.45], 4.6, 5.1, { at: [x, H + 4.1, 2.46], ry: PI, grain: 'plakat', slot: x > 0 ? 1 : 0, glow: 0.12 }); for (const u of [-1.8, 1.8]) tube(b, [x + u, H, 3.9], [x + u, H + 5.4, 2.8], 0.07, 0.07, IRON, { sides: 4 }).add(box(0.12, 1.6, 0.12), IRON, { at: [x + u, H + 0.8, 2.6] }); } }
  if (lod > 1) { b.add(box(1.8, 1.1, 1.8), 0xb9bec2, { at: [3.4, H + 0.7, 9] }); pipe(b, W / 2 - 0.12, H, 0x4a4f52); }
};

/** Ceglany hotel z lat dwudziestych, zwężany u góry, z pionowym szyldem. */
const hotel = lod => b => {
  const steps = [[23.9, 24, 0, 41], [17, 18, 41, 56]], stone = 0xe4d8c2; base(b, 23.9, 24, 12, 0x77716a); shop(b, 23.9, 5.4, lod, { d: 24, sign: 0x2a3a34, frame: 0xc9a24a, wall: 0xd9cdb6, tint: 0, grain: 'ciosy', panes: 6, awning: 0x1f4438 });
  for (const [w, d, y0, y1] of steps) { const y = y0 || 5.4, k = Math.round((y1 - y) / 3.5); walls(b, w, y1 - y, d, { y, z: 12, cols: Math.round(w / 2.4), floors: k, grain: 'cegla', tint: 1 }); b.add(box(w + 0.8, 1.1, d + 0.8), stone, { at: [0, y1, 12], shade: [0.7, 1.05] }); if (lod) for (const x of [-1, 1]) b.add(box(1.1, y1 - y, 0.3), stone, { at: [x * (w / 2 - 0.55), (y + y1) / 2, 12 - d / 2 - 0.05], shade: [0.88, 1.02] }); }
  b.add(box(23.9, 0.7, 0.7), stone, { at: [0, 5.5, 0] }); if (!lod) return;
  b.add(box(23.9, 0.5, 0.5), stone, { at: [0, 12.6, 0] }).add(box(5.4, 0.3, 3), 0x1f2a28, { at: [0, 4.5, -1.6] }); label(b, FULL, 5.2, 0.62, { at: [0, 4.98, -3.12], ry: PI, grain: 'szyld', slot: 2, glow: 0.1 }); b.add(box(5.4, 0.72, 0.1), 0x1f2a28, { at: [0, 4.98, -3.04] });
  vertical(b, -10.6, 22, 13, 1.6, 0x8a2430, lod, 2); tank(b, 5.4, 41.5, 4.5, 1.1);
};

/** Tokijski blok z balkonami, klimatyzacją i suszącym się praniem. */
const mieszkania = lod => b => {
  const W = 11.9, D = 13, G = 3.8, F = 2.9, n = 7, H = G + n * F, w = W - 2.6; base(b, W, D); shop(b, W, G, lod, { wall: 0xc9c4bb, tint: 0, first: 4, sign: 0x1c4fa0, awning: 0x0f8a58, stripes: true, frame: 0x4a5056, d: D });
  walls(b, W, H - G, D, { y: G, z: D / 2 + 0.6, cols: 5, floors: n, grain: 'biuro', tint: 1 }); b.add(box(W, 0.8, D), 0xffffff, { at: [0, H + 0.2, D / 2 + 0.5], tint: 1, shade: [0.8, 1] }).add(box(2.2, H - G + 1.8, 1.2), 0xffffff, { at: [W / 2 - 1.1, (G + H) / 2 + 0.9, 0.2], tint: 1, shade: [0.86, 1] });
  for (let i = 0; i < n; i++) {
    const y = G + i * F; b.add(box(w, 1.05, 0.1), i % 3 === 1 ? 0xd9d4ca : 0xffffff, { at: [-1.2, y + 0.55, -0.85], tint: i % 3 === 1 ? 0 : 1, shade: [0.86, 1.05] }); if (!lod) continue;
    b.add(box(w, 0.16, 1.5), 0xb9b4aa, { at: [-1.2, y, -0.12], shade: [0.7, 1] }); for (const x of [-0.5, 0, 0.5]) b.add(box(0.12, F, 1.35), 0xd9d5cc, { at: [-1.2 + x * w, y + F / 2, -0.1], shade: [0.75, 1] });
    if (lod < 2) continue;
    b.add(box(0.8, 0.62, 0.34), 0xe9ebea, { at: [-1.2 - w * 0.36 + (i % 2) * 4.4, y + 0.42, 0.3] }).add(cyl(0.22, 0.22, 0.02, 10), 0x3b4045, { at: [-1.2 - w * 0.36 + (i % 2) * 4.4 - 0.08, y + 0.42, 0.12], rot: [PI / 2, 0, 0] });
    if (i % 2 === 0) { const x = -1.2 + (i % 4 ? 1 : -1) * w * 0.22; tube(b, [x - 1.4, y + 2.15, -0.7], [x + 1.4, y + 2.15, -0.7], 0.02, 0.02, 0xc9ccce, { sides: 3 }); for (let k = 0; k < 5; k++) b.add(plane(0.42, 0.62 + (k % 3) * 0.12), [0xffffff, 0x7fb0d6, 0xf4c2ce, 0xf6e39a, 0xe9ecec][(k + i) % 5], { at: [x - 1.1 + k * 0.55, y + 1.8, -0.72], rot: [0, PI, 0] }); }
  }
  if (lod) { vertical(b, W / 2 - 0.45, G + 3.6, 5.2, 0.7, 0x1fae7a, lod, 0); b.add(cyl(0.9, 0.9, 1.7, 10), 0xd5dade, { at: [-3.4, H + 1.5, 8], ...SMOOTH }); }
};

/** Dwa wąskie domki handlowe obok siebie, każdy inny. */
const sklepik = lod => b => {
  const D = 10; base(b, 11.9, D);
  for (const [x, n, wall, tint, sign, slot] of [[-2.98, 2, 0xffffff, 1, 0xd5202c, 4], [2.98, 3, 0xe9e2d4, 0, 0x1a4fb0, 5]]) {
    const W = 5.9, G = 3.5, F = 2.9, H = G + n * F; walls(b, W, H, D, { x, z: D / 2, cols: 1, floors: 1, grain: 'tynk', color: wall, tint, shade: [0.8, 1] }); b.add(plane(W - 0.5, H - G), wall, { at: [x, (G + H) / 2, -0.04], rot: [0, PI, 0], grain: 'biuro', cells: [2, n], tint }).add(plane(W - 0.5, 2.5), 0xffffff, { at: [x, 1.32, -0.06], rot: [0, PI, 0], grain: 'witryna', cells: [2, 1] });
    b.add(plane(D - 1.2, H - G), wall, { at: [x + Math.sign(x) * (W / 2 + 0.03), (G + H) / 2, D / 2], rot: [0, (Math.sign(x) * PI) / 2, 0], grain: 'biuro', cells: [3, n], tint });
    b.add(box(W, 0.4, D + 0.2), 0x8d9296, { at: [x, H, D / 2], shade: [0.8, 1.05] }).add(box(W - 0.2, 0.86, 0.5), sign, { at: [x, G - 0.38, -0.25], glow: -0.8 });
    if (!lod) continue;
    label(b, FULL, W - 0.4, 0.68, { at: [x, G - 0.38, -0.52], ry: PI, grain: 'szyld', slot }); vertical(b, x + (x > 0 ? 2.6 : -2.6), G + (H - G) * 0.52, (H - G) * 0.84, 0.72, x > 0 ? 0xffd21f : 0xffffff, lod, x > 0 ? 1 : 2);
    for (const s of [-1, 1]) b.add(box(0.14, G, 0.16), 0x3b4045, { at: [x + s * (W / 2 - 0.12), G / 2, -0.06] }); if (lod < 2) continue;
    for (let i = 0; i < 4; i++) b.add(plane(0.66, 0.7), x > 0 ? 0x24407a : 0xb5322c, { at: [x - 1.1 + i * 0.72, 2.24, -0.2], rot: [0, PI, 0], shade: [0.9, 1.05] }); b.add(box(0.86, 1.9, 0.6), 0xe8eaec, { at: [x + 2.1, 0.95, -0.4], gloss: 0.4 }).add(plane(0.7, 1), 0xf2fbff, { at: [x + 2.1, 1.25, -0.71], rot: [0, PI, 0], glow: -1 });
    b.add(box(0.8, 0.6, 0.36), 0xe9ebea, { at: [x - 1.7, G + 1.1, -0.2] }); pipe(b, x + (x > 0 ? -1 : 1) * (W / 2 - 0.1), H, 0x9aa0a4);
  }
};

// ---------- nocne Miasto ----------
// Miasto przyszłości nie udaje żadnego prawdziwego. Ściany są ciemne, a neon bierze kolor z egzemplarza (tint), więc każdy dom świeci inaczej.
const NIGHT = 0x3c4068, STEEL = 0x232742, GLOW = { tint: 1, glow: 1.15 };
/** Świecąca kreska między dwoma narożnikami bryły. */
const strip = (b, w, h, d, at, more) => b.add(box(w, h, d), 0xffffff, { at, ...GLOW, ...more });

/** Dom z arkadami: sklepy na dole, świetliste gzymsy, żebra i dwa pionowe szyldy. */
const arkada = lod => b => {
  const W = 11.9, D = 14, G = 4.8, F = 3.4, n = 5, H = G + n * F; base(b, W, D, D / 2, STEEL);
  walls(b, W, G, D, { z: D / 2 + 1.2, cols: 4, floors: 1, grain: 'witryna' }); walls(b, W, H - G, D + 0.6, { y: G, z: D / 2 + 0.3, cols: 5, floors: n, grain: 'biuro', color: NIGHT, gloss: 0.2 });
  b.add(box(W, 0.7, 1.7), STEEL, { at: [0, G, 0.75], shade: [0.7, 1.1] }).add(box(W, 1.1, D + 0.4), STEEL, { at: [0, H + 0.3, D / 2 + 0.2], shade: [0.8, 1.2] });
  strip(b, W - 0.1, 0.16, 0.12, [0, G - 0.18, -0.12]); strip(b, W - 0.1, 0.18, 0.12, [0, H + 0.72, -0.06]);
  if (!lod) return;
  for (const x of [-W / 2 + 0.35, -W / 6, W / 6, W / 2 - 0.35]) b.add(box(0.5, G, 0.5), STEEL, { at: [x, G / 2, 0.25], shade: [0.7, 1.15] });
  for (let i = 1; i < n; i += 2) strip(b, W - 2.6, 0.09, 0.1, [-0.4, G + i * F, -0.04], { glow: 0.8 });
  b.add(box(8.6, 1.16, 0.3), 0x0e1022, { at: [-0.9, G + 1.2, -0.12] }); label(b, FULL, 8.4, 1.02, { at: [-0.9, G + 1.2, -0.29], ry: PI, grain: 'szyld', slot: 4, glow: 0.1 });
  vertical(b, W / 2 - 0.45, G + 9.4, 11, 1.3, 0x14122c, lod, 1); vertical(b, -W / 2 + 0.45, G + 6, 5.4, 0.9, 0x14122c, lod, 2);
  if (lod < 2) return;
  for (let k = 0; k <= 5; k++) b.add(box(0.14, H - G - 1.2, 0.22), STEEL, { at: [(k / 5 - 0.5) * (W - 0.3), (G + H) / 2 + 0.5, -0.05], gloss: 0.4 });
  for (const [x, z, h] of [[-3.4, 9, 2.2], [2.6, 6, 1.5]]) b.add(box(2.6, h, 2.2), 0x4a4f78, { at: [x, H + 0.8 + h / 2, z] }); b.add(cyl(0.05, 0.08, 4.6, 5), 0x6a6f98, { at: [4.2, H + 3, 8] }).add(ball(0.16, 0), 0xff4a5a, { at: [4.2, H + 5.4, 8], glow: 1.6 });
  for (const s of [-1, 1]) { strip(b, 0.07, 1.9, 0.07, [s * 1.1, 1.05, 0.98], { glow: 1 }); b.add(box(0.8, 0.62, 0.34), 0x8a8fb4, { at: [s * 3.4 - 0.6, G + 2 * F + 0.7, -0.2] }); }
};

/** Smukła wieża: szkło, świecące krawędzie, wielki ekran i ścięty szczyt. */
const wieza = lod => b => {
  const W = 11.9, D = 14, G = 5.4, H = 58, T = 66; base(b, W, D, D / 2, STEEL);
  walls(b, W, G, D, { z: D / 2, cols: 3, floors: 1, grain: 'witryna' }); walls(b, W, H - G, D, { y: G, z: D / 2, cols: 5, floors: 15, grain: 'szklo', color: 0x4a5288, gloss: 0.4 });
  frustum(b, H, [W, D], T, [W * 0.42, D * 0.5], STEEL, { z: D / 2, gloss: 0.3 }); b.add(box(W + 0.3, 0.7, D + 0.3), STEEL, { at: [0, G, D / 2] });
  for (const x of [-1, 1]) for (const z of lod ? [0.02, D - 0.02] : [0.02]) strip(b, 0.2, H - G - 0.4, 0.2, [x * (W / 2 - 0.02), (G + H) / 2, z]);
  strip(b, W + 0.1, 0.24, D + 0.1, [0, H, D / 2]);
  if (!lod) return;
  for (const y of [24, 41]) { b.add(box(W + 0.5, 1.5, D + 0.5), STEEL, { at: [0, y, D / 2], shade: [0.8, 1.2] }); strip(b, W + 0.6, 0.14, D + 0.6, [0, y - 0.82, D / 2], { glow: 0.9 }); }
  b.add(box(6.4, 12.6, 0.5), 0x0e1022, { at: [0, 14.6, -0.22] }); label(b, [0, 0.12, 1, 0.76], 6, 12, { at: [0, 14.6, -0.5], ry: PI, grain: 'plakat', slot: 1, glow: 0.42 }); vertical(b, W / 2 - 0.4, 33, 13, 1.5, 0x14122c, lod, 0);
  b.add(cyl(0.08, 0.3, 11, 6), 0x7a80aa, { at: [0, T + 5, D / 2] }).add(ball(0.34, 1), 0xff4a5a, { at: [0, T + 10.8, D / 2], glow: 1.7 });
  if (lod > 1) { for (const x of [-3.9, 3.9]) b.add(box(0.36, G, 0.4), 0x5a608c, { at: [x, G / 2, -0.08], gloss: 0.5 }); b.add(box(4.6, 0.22, 1.9), STEEL, { at: [0, 3.7, -0.9] }); strip(b, 4.6, 0.08, 0.08, [0, 3.62, -1.84]); }
};

/** Niski bazar z neonowym rowerem na dachu. Przez lukę nad nim widać panoramę. */
const bazar = lod => b => {
  const W = 11.9, D = 12, G = 4.4, H = 7.8; base(b, W, D, D / 2, STEEL); shop(b, W, G, lod, { wall: NIGHT, tint: 0, sign: 0x0e1022, frame: 0x1a1d34, gate: 0x1a1d34, d: D, first: 4, awning: 0x5a2a8a, stripes: true });
  walls(b, W, H - G, D, { y: G, z: D / 2, cols: 5, floors: 1, grain: 'biuro', color: NIGHT }); b.add(box(W + 0.2, 0.5, D + 0.2), STEEL, { at: [0, H, D / 2] }); strip(b, W + 0.24, 0.12, 0.1, [0, H - 0.3, -0.14]);
  // Rower z rurek: dwa koła, rama, kierownica i siodełko
  const y = H + 2.6, z = 1.4, P = (x, h) => [x, y + h, z], o = { tint: 1, glow: 1.25 };
  for (const x of [-2.25, 2.25]) b.add(new THREE.TorusGeometry(1.5, 0.1, lod > 1 ? 6 : 4, lod > 1 ? 30 : 14), lod ? 0x9af6ff : 0xffffff, { at: P(x, 0), glow: 1.2, tint: lod ? 0 : 1 });
  for (const [a, c] of [[[-2.25, 0], [-0.25, -0.1]], [[-0.25, -0.1], [-0.95, 2]], [[-2.25, 0], [-0.95, 2]], [[-0.25, -0.1], [1.55, 1.75]], [[-0.8, 1.7], [1.55, 1.75]], [[2.25, 0], [1.4, 2.4]]]) tube(b, P(...a), P(...c), 0.1, 0.1, 0xffffff, { sides: lod > 1 ? 6 : 4, ...o });
  if (!lod) return;
  tube(b, P(1.4, 2.4), P(2.2, 2.45), 0.09, 0.09, 0xffffff, { sides: 4, ...o }); b.add(box(0.95, 0.14, 0.2), 0xffffff, { at: P(-1, 2.1), ...o });
  for (const x of [-2.25, 0, 2.25]) b.add(box(0.12, 1.4, 0.12), 0x4a4f78, { at: [x, H + 0.6, z + 0.2] }); b.add(box(7, 0.14, 0.3), 0x4a4f78, { at: [0, H + 1, z + 0.2] });
  if (lod > 1) { for (const x of [-2.25, 2.25]) for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.283; tube(b, P(x, 0), P(x + Math.cos(a) * 1.45, Math.sin(a) * 1.45), 0.02, 0.02, 0x9af6ff, { sides: 3, glow: 0.7 }); } b.add(box(3, 1.4, 2.4), 0x4a4f78, { at: [3, H + 0.9, 8] }); }
};

/** Megawieża na drugi plan: trzy zwężane części, świetliste pierścienie i hologram nad szczytem. */
const iglica = lod => b => {
  const steps = [[22, 22, 0, 44], [16.5, 17, 44, 92], [10.5, 11, 92, 126]]; base(b, 22, 22, 12, STEEL); walls(b, 22, 6.4, 22, { z: 12, cols: 7, floors: 1, grain: 'witryna' }); b.add(box(22.6, 0.9, 22.6), STEEL, { at: [0, 6.4, 12] }); strip(b, 22.7, 0.2, 22.7, [0, 5.86, 12]);
  steps.forEach(([w, d, y0, y1], i) => {
    const y = y0 || 6.8; walls(b, w, y1 - y, d, { y, z: 12, cols: Math.round(w / 2.4), floors: Math.round((y1 - y) / 3.8), grain: i % 2 ? 'szklo' : 'biuro', color: i % 2 ? 0x4a5288 : NIGHT, gloss: 0.25 });
    b.add(box(w + 0.8, 1.4, d + 0.8), STEEL, { at: [0, y1, 12], shade: [0.8, 1.2] }); strip(b, w + 0.9, 0.3, d + 0.9, [0, y1 + 0.5, 12]);
    for (const x of [-1, 1]) strip(b, 0.3, y1 - y - 1, 0.3, [x * (w / 2 - 0.1), (y + y1) / 2, 12 - d / 2 + 0.05], { glow: 0.85 });
  });
  b.add(cyl(0.12, 0.5, 18, 6), 0x7a80aa, { at: [0, 135, 12] }).add(ball(0.6, 0), 0xff4a5a, { at: [0, 144.4, 12], glow: 1.8 });
  if (!lod) return;
  for (const [y, r] of [[131, 5.6], [134.5, 3.9]]) b.add(new THREE.TorusGeometry(r, 0.22, 4, lod > 1 ? 30 : 18), 0xffffff, { at: [0, y, 12], rot: [PI / 2, 0, 0], ...GLOW });
  b.add(box(12.6, 19, 0.6), 0x0e1022, { at: [0, 27, 0.8] }); label(b, [0, 0.2, 1, 0.62], 12, 18.4, { at: [0, 27, 0.48], ry: PI, grain: 'plakat', slot: 3, glow: 0.4 });
  if (lod > 1) { b.add(box(6, 5, 0.5), 0x5a608c, { at: [0, 2.6, 0.9], gloss: 0.5 }).add(plane(4.8, 4.2), 0xffffff, { at: [0, 2.3, 0.62], rot: [0, PI, 0], grain: 'witryna', cells: [3, 1] }); for (const s of [-1, 1]) { b.add(box(7.4, 1, 0.3), 0x0e1022, { at: [s * 6.6, 5, 0.86] }); label(b, FULL, 6.8, 0.85, { at: [s * 6.6, 5, 0.69], ry: PI, grain: 'szyld', slot: s > 0 ? 4 : 5, glow: 0.08 }); } }
};
/** Ta sama bryła ze środkiem w zerze, dla krajobrazu bez ulic. */
const centred = (make, d) => lod => b => { make(lod)(b); for (let i = 2; i < b.p.length; i += 3) b.p[i] -= d; };
const tower = centred(wieza, 7), block = centred(arkada, 7);

const KINDS = { secesja, pruska, kawiarnia, loft, deli, hotel, mieszkania, sklepik, arkada, wieza, bazar, iglica, tower, block };
addModels(Object.fromEntries(Object.entries(KINDS).flatMap(([name, make]) => [[`${name}^`, make(2)], [name, make(1)], [`${name}~`, make(0)]])));
