// Kibice i zwierzęta: modele z gładkich brył, w trzech poziomach szczegółów.
// Ruch dopisany jest do wierzchołków jako numer z wagą i wykonuje go karta graficzna (materials.js):
// 10 podskok i machanie, 12 klaskanie, 14 schylanie głowy, 15 merdanie, 16 skrzydła, 20 i 21 nogi na przemian.

import * as THREE from 'three';
import { clamp } from './util.js';
import { addModels, ball, box, cone, cyl, loft, repaint, tube } from './props.js';

const W = 0xffffff, SIDES = [10, 7, 5];
/** Staw, wokół którego obraca się część ciała. Zapisany jedną liczbą w miejscu świecenia. */
export const joint = (x, y) => Math.floor((x + 2) / 0.05 + 0.5) + clamp(y / 4, 0, 0.99);
export const put = (b, rings, sides, color, opt = {}, paint) => { const from = b.p.length / 3, g = loft(rings, sides, opt); b.add(g, color, { soft: 'gladko', gloss: 0.05, ...opt }); if (paint) repaint(b, from, paint, g.userData.rows); return b; };

// ---------- ludzie ----------
const SHIRT = 1, SKIN = 2, HAIR = 3, PANTS = 4, FOREARM = 5, CALF = 6;
const ARMS = {
  gora: [[[0.06, 1.58, 0.34], [0.1, 1.87, 0.27], 0.05], [[0.04, 1.57, 0.35], [0.08, 1.85, 0.31], 0.06]],
  klaszcze: [[[0.13, 1.15, 0.25], [0.34, 1.33, 0.1], 2.075], [[0.13, 1.15, 0.25], [0.34, 1.33, 0.1], 2.075]],
  flaga: [[[0.12, 1.46, 0.34], [0.14, 1.75, 0.34], 0.03], [[-0.03, 1.13, 0.36], [0.06, 0.98, 0.18], 0]],
  tablica: [[[0.08, 1.57, 0.33], [0.1, 1.82, 0.3], 0.03], [[0.08, 1.57, 0.33], [0.1, 1.82, 0.3], 0.03]],
  telefon: [[[0.2, 1.21, 0.22], [0.3, 1.55, 0.055], 0], [[0.2, 1.21, 0.22], [0.3, 1.54, 0.06], 0]],
  dzwonek: [[[0.16, 1.2, 0.33], [0.32, 1.4, 0.24], 0.07], [[0.06, 1.57, 0.34], [0.1, 1.85, 0.29], 0.05]],
};
/** Litery z belek na tablicę kibica: [x, y, szerokość, wysokość]. */
const HOP = [[-0.33, 0, 0.05, 0.26], [-0.19, 0, 0.05, 0.26], [-0.26, 0, 0.1, 0.05], [-0.09, 0, 0.05, 0.26], [0.05, 0, 0.05, 0.26], [-0.02, 0.105, 0.1, 0.05], [-0.02, -0.105, 0.1, 0.05], [0.15, 0, 0.05, 0.26], [0.29, 0.06, 0.05, 0.14], [0.22, 0.105, 0.1, 0.05], [0.22, 0, 0.1, 0.05], [0.38, 0.04, 0.05, 0.18], [0.38, -0.105, 0.05, 0.05]];

/** Stoi przodem do -Z, czyli do drogi. lvl: 0 z bliska, 1 średni, 2 daleki. */
function person(b, lvl, { arms, hair = 'krotkie', cap, beard, skirt, scarf, scale = 1, big = 1 }) {
  const n = SIDES[lvl], J = 10, fine = lvl === 0, o = { sway: J }, few = [8, 5, 4][lvl], up = y => 1.5 + (y - 1.5) * big, face = r => r.map(([x, y, ...q]) => [x * big, up(y), ...q.map(v => v * big)]);
  // Nogi i buty
  for (const s of [1, -1]) {
    const z = s * 0.092, k = s * 0.025; // nogi w lekkim wykroku
    put(b, [[k, 0.06, 0.047, 0.044, 0.05, z], [k, 0.14, 0.044, 0.043, 0.048, z], [k, 0.32, 0.052, 0.051, 0.062, z], [0.008 + k * 0.5, 0.47, 0.06, 0.056, 0.058, z], [0.006, 0.64, 0.074, 0.069, 0.074, z * 0.97], [0, 0.84, 0.086, 0.078, 0.092, z * 0.9]].filter((_, i) => fine || (lvl > 1 ? i % 4 === 1 : i !== 2 && i !== 0)), few, W, { ...o, tint: skirt ? CALF : PANTS, caps: [null, null], shade: [0.86, 1] });
    if (lvl) { b.add(box(0.24, 0.07, 0.085), 0xf2f2f0, { at: [k + 0.035, 0.04, z], sway: J }); continue; }
    put(b, [[k - 0.075, 0.045, 0.035, 0.035, 0.04, z], [k - 0.02, 0.045, 0.038, 0.044, 0.05, z], [k + 0.07, 0.036, 0.03, 0.047, 0.032, z], [k + 0.15, 0.03, 0.024, 0.036, 0.018, z]], 6, 0xf2f2f0, { ...o, caps: [0.4, 0.5], shade: [0.7, 1.05] });
  }
  // Tułów, spódnica i szyja
  put(b, [[0, 0.79, 0.09, 0.13, 0.1], [0, 0.87, 0.103, 0.158, 0.114], [0, 0.93, 0.103, 0.158, 0.108], [0.004, 1.05, 0.099, 0.142, 0.094], [0.008, 1.16, 0.111, 0.156, 0.1], [0.006, 1.27, 0.114, 0.175, 0.106], [0, 1.36, 0.1, 0.186, 0.1], [-0.003, 1.42, 0.074, 0.125, 0.08], [0, 1.455, 0.054, 0.068, 0.058]].filter((_, i) => fine || (lvl > 1 ? i === 0 || i === 3 || i === 6 || i === 8 : i % 2 === 0 || i === 7)), n, W, { ...o, tint: SHIRT, caps: [0.3, 0], shade: (x, y, z) => 0.8 + 0.25 * clamp((y - 0.8) / 0.6, 0, 1) + (y < 1.3 ? 0.04 * Math.sin(y * 40 + z * 22) : 0) }, (x, y, z, t) => (t < (fine ? 2 : 1) && !skirt ? [W, PANTS] : null));
  if (skirt) put(b, [[0.005, 0.5, 0.2, 0.22, 0.2], [0.004, 0.72, 0.16, 0.19, 0.165], [0.002, 0.98, 0.106, 0.156, 0.108]], n, W, { sway: (x, y) => J + 0.012 * (1 - y), tint: SHIRT, caps: [0, null], shade: [0.7, 0.95] });
  if (lvl < 2) put(b, [[0, 1.42, 0.05, 0.052, 0.054], [0.006, up(1.53), 0.046, 0.048, 0.05]], few, W, { ...o, tint: SKIN, caps: [null, null], shade: [0.72, 0.9] });
  if (scarf) { b.add(new THREE.TorusGeometry(0.078, 0.032, lvl ? 4 : 6, n), 0xf4f4f0, { at: [0.004, 1.455, 0], rot: [Math.PI / 2, 0, 0], scale: [1, 1.15, 1], sway: J, soft: 'gladko' }); b.add(box(0.02, 0.3, 0.09), 0xd7263d, { at: [0.115, 1.29, 0.045], rot: [0, 0, 0.04], sway: J }).add(box(0.021, 0.07, 0.091), 0xf4f4f0, { at: [0.114, 1.2, 0.045], rot: [0, 0, 0.04], sway: J }); }
  // Głowa
  const h = [[0.04, 1.503, 0.024, 0.03, 0.03], [0.032, 1.517, 0.046, 0.048, 0.06], [0.02, 1.546, 0.066, 0.063, 0.086], [0.01, 1.58, 0.08, 0.074, 0.096], [0.004, 1.625, 0.087, 0.081, 0.103], [-0.001, 1.67, 0.087, 0.082, 0.104], [-0.012, 1.715, 0.066, 0.068, 0.082]];
  put(b, face(fine ? h : h.filter((_, i) => (lvl > 1 ? i === 1 || i === 4 : i % 2 === 0))), n, W, { ...o, tint: SKIN, caps: lvl > 1 ? [0, 0.6] : [0.6, 0.35], shade: (x, y) => 0.84 + clamp((y - up(1.5)) * 1.2, 0, 0.2) }, beard && ((x, y, z, t, a) => (y < up(1.562) && a < 1.8 ? [0x4a2f1e, 0] : null)));
  if (lvl < 2) {
    const at = (x, y, z) => [x * big, up(y), z * big], e = { ...o, soft: true }, S = v => v.map(k => k * big);
    if (fine) b.add(ball(0.0145, 0), W, { at: at(0.098, 1.596, 0), scale: S([1.1, 1.15, 0.95]), tint: SKIN, shade: [0.72, 0.98], ...e });
    if (fine) b.add(ball(0.021, 0), 0x7a2722, { at: at(0.082, 1.555, 0), scale: S([0.5, arms === 'telefon' ? 0.3 : 0.7, 1.35]), ...e }); // okrzyk
    if (fine && arms !== 'telefon') b.add(box(0.006, 0.007, 0.034), 0xfbf7f0, { at: at(0.0915, 1.5615, 0), scale: big, sway: J });
    for (const s of [1, -1]) {
      if (fine) b.add(ball(0.0155, 0), 0xf7f4ee, { at: at(0.079, 1.628, s * 0.034), scale: S([0.6, 0.72, 1]), ...e }).add(ball(0.019, 0), W, { at: at(-0.004, 1.61, s * 0.086), scale: S([0.7, 1.2, 0.5]), tint: SKIN, ...e });
      b.add(ball(0.0095, 0), 0x1c1512, { at: at(fine ? 0.0865 : 0.082, 1.628, s * 0.034), scale: big, ...e }); if (fine) b.add(box(0.008, 0.007, 0.034), 0x3a281c, { at: at(0.087, 1.653, s * 0.036), rot: [s * 0.16, -s * 0.35, 0], sway: J });
    }
  }
  // Włosy, w zimie czapka
  b.add(new THREE.SphereGeometry(0.108, n, [5, 3, 2][lvl], 0, 6.2832, 0, 1.72), W, { at: [-0.012 * big, up(1.642), 0], rot: [0, 0, 0.3], scale: [1.07 * big, 1.1 * big, 0.96 * big], tint: HAIR, shade: [0.8, 1.08], soft: 'gladko', gloss: 0.12, sway: J });
  if (hair === 'dlugie') put(b, face([[-0.085, 1.33, 0.02, 0.05, 0.022], [-0.088, 1.42, 0.035, 0.08, 0.04], [-0.07, 1.53, 0.055, 0.092, 0.045], [-0.045, 1.64, 0.07, 0.096, 0.066]]), few, W, { tint: HAIR, gloss: 0.15, shade: [0.72, 1], sway: (x, y) => J + 0.05 * clamp(1.6 - y, 0, 0.3) });
  if (hair === 'kok') b.add(ball(0.05, lvl ? 0 : 1), W, { at: [-0.085 * big, up(1.74), 0], tint: HAIR, soft: true, sway: J });
  if (cap) { b.add(new THREE.SphereGeometry(0.119, n, lvl > 1 ? 3 : 4, 0, 6.2832, 0, 1.45), W, { at: [-0.008, up(1.655), 0], rot: [0, 0, 0.12], scale: [1.02 * big, big, 0.94 * big], tint: SHIRT, soft: 'gladko', shade: [0.85, 1.1], sway: J }); put(b, [[0.06, up(1.672), 0.006, 0.075, 0.012], [0.12, up(1.668), 0.005, 0.07, 0.01], [0.175 * big, up(1.655), 0.003, 0.035, 0.005]], few, W, { tint: SHIRT, sway: J, shade: [0.7, 0.9] }); }
  // Ręce: bark, łokieć, dłoń
  ARMS[arms].forEach(([E, H, w], i) => {
    const s = i ? -1 : 1, S = [0, 1.365, s * 0.185], e = [E[0], E[1], E[2] * s], d = [H[0], H[1], H[2] * s], clap = w > 1, sides = [7, 5, 3][lvl], r = q => J + (clap ? 2.002 + (w - 2) * q : w * q);
    if (lvl < 2) b.add(ball(0.06, fine ? 1 : 0), W, { at: S, tint: SHIRT, soft: true, sway: J });
    tube(b, S, e, 0.058, 0.047, W, { sides, tint: SHIRT, sway: J, shade: [0.95, 1] }); if (fine) b.add(ball(0.046, 0), W, { at: e, tint: FOREARM, soft: true, sway: r(0.3) });
    tube(b, e, d, 0.043, 0.03, W, { sides, tint: FOREARM, sway: (x, y, z) => r(clamp(Math.hypot(x - e[0], y - e[1], z - e[2]) / 0.3, 0.3, 1)) });
    if (lvl < 2) b.add(ball(0.043, 0), W, { at: d, scale: [0.8, 1.2, clap ? 0.6 : 0.9], tint: SKIN, soft: true, sway: r(1) });
  });
  if (arms === 'flaga') {
    tube(b, [0.14, 1.58, 0.34], [0.16, 2.72, 0.35], 0.013, 0.011, 0xe6dcc6, { sides: 4, sway: J + 0.05 });
    // Płótno faluje tym mocniej, im dalej od drzewca
    for (const [y, c] of [[2.58, W], [2.36, 0xd7263d]]) b.add(new THREE.PlaneGeometry(0.72, 0.22, lvl > 1 ? 1 : 4, 1), c, { at: [0.16, y, 0.72], rot: [0, -Math.PI / 2, 0], sway: (x, y2, z) => J + 0.05 + 0.1 * (z - 0.35) }).add(new THREE.PlaneGeometry(0.72, 0.22, lvl > 1 ? 1 : 4, 1), c, { at: [0.158, y, 0.72], rot: [0, Math.PI / 2, 0], sway: (x, y2, z) => J + 0.05 + 0.1 * (z - 0.35) });
  }
  if (arms === 'tablica') { b.add(box(0.015, 0.5, 1), 0xf7e9c8, { at: [0.12, 2.08, 0], sway: J + 0.03 }); if (lvl < 2) for (const [x, y, w, t] of HOP) b.add(box(0.01, t * 1.25, w), 0xd7263d, { at: [0.131, 2.08 + y * 1.25, -x * 1.1], sway: J + 0.03 }); }
  if (arms === 'telefon') { b.add(box(0.012, 0.08, 0.15), 0x1c1f22, { at: [0.33, 1.58, 0], sway: J, gloss: 0.6 }).add(box(0.12, 0.36, 0.27), 0x2f6f8f, { at: [-0.16, 1.24, 0], sway: J, shade: [0.75, 1.05] }).add(box(0.05, 0.16, 0.2), 0xf0a02c, { at: [-0.24, 1.16, 0], sway: J }); }
  if (arms === 'dzwonek') b.add(cyl(0.04, 0.08, 0.12, lvl ? 6 : 8), 0xe0b03a, { at: [0.33, 1.47, 0.24], sway: J + 0.07, gloss: 0.8, soft: 'gladko' });
  for (let i = 0; i < b.p.length; i += 3) { const x = b.p[i], nx = b.n[i]; b.p[i] = b.p[i + 2] * scale; b.p[i + 1] *= scale; b.p[i + 2] = -x * scale; b.n[i] = b.n[i + 2]; b.n[i + 2] = -nx; }
}

// ---------- czworonogi ----------
/**
 * Zwierzę przodem do +X. H: wysokość w kłębie, L: długość tułowia, R: promień tułowia,
 * neck: [długość, kąt, grubość u nasady, przy głowie], head: [długość, promień, pysk, kąt], graze: jak głęboko się schyla, tuck: podkasany brzuch (0..1).
 */
export function beast(b, lvl, { H, L, R, fur, belly = fur, legs, hoof = 0x2b2523, sock = fur, neck, head, graze = 1, ears, tint = 0, coat, wool = 0, dense = 1, tuck = 0, extra }) { // dense: gęstsze przekroje na pręgi i łaty
  const n = [11, 7, 5][lvl], few = [7, 4, 3][lvl], y = H - R * 0.95, T = y - R * 0.25, o = { tint }, k = lvl > 1 ? [0, 2, 4, 6] : [0, 1, 2, 3, 4, 5, 6];
  const trunk = [[-0.5 * L, y + 0.06 * R, 0.5, 0.48, 0.6], [-0.42 * L, y + 0.02 * R, 0.84 - 0.16 * tuck, 0.74, 0.88], [-0.2 * L, y, 0.96 - 0.34 * tuck, 0.84 - 0.12 * tuck, 0.84], [0.1 * L, y, 1.02 - 0.1 * tuck, 0.88 - 0.06 * tuck, 0.8], [0.3 * L, y, 1.06 + 0.08 * tuck, 0.82, 0.98], [0.43 * L, y + 0.06 * R, 0.86, 0.62, 0.84], [0.5 * L, y + 0.12 * R, 0.5, 0.4, 0.5]].map(q => [q[0], q[1], q[2] * R, q[3] * R, q[4] * R]);
  put(b, k.map(i => trunk[i]), wool && !lvl ? 14 : n, fur, { ...o, sub: lvl ? 1 : wool ? 2 : dense, jitter: wool, shade: (x, yy) => 0.66 + 0.4 * clamp((yy - y + R) / (R * 1.7), 0, 1) }, (x, yy, z, t, a) => coat?.(x, yy, z) ?? (belly !== fur && a < 0.95 ? [belly, 0] : null));
  // Nogi: przednia lewa idzie razem z tylną prawą
  const [r0, r1, gap = R * 0.45] = legs;
  for (const front of [1, 0]) for (const s of [1, -1]) {
    const x = front ? 0.33 * L : -0.36 * L, pk = joint(x, T), code = (s > 0) === Boolean(front) ? 20 : 21, z = s * gap;
    const rings = front ? [[0.012, 0.0, 1.35, 1.2, 1.2], [0, 0.09, 1.2, 1.1, 1.15], [0, 0.3, 0.95, 0.9, 1], [0.008, 0.48, 1.25, 1.1, 1.2], [0, 0.7, 0.6, 0.5, 0.6, r0], [0, 1.05, 1, 0.8, 1.1, r0]] : [[0.012, 0.0, 1.35, 1.2, 1.2], [0, 0.09, 1.2, 1.1, 1.15], [-0.028, 0.3, 1, 0.9, 1.05], [-0.05, 0.5, 1.3, 1, 1.3], [0.006, 0.76, 1, 0.65, 0.9, r0], [0.012, 1.1, 1.45, 0.95, 1.3, r0]];
    put(b, rings.filter((_, i) => !lvl || (lvl > 1 ? i % 2 : i !== 0 && i !== 2)).map(([dx, f, p, q, u, r = r1]) => [x + dx * H, f * T, p * r, q * r, u * r, z]), few, fur, { ...o, caps: lvl ? [null, null] : [0, 0.5], shade: [0.75, 0.92], glow: pk, sway: (vx, vy) => code + 0.98 * clamp(1 - vy / T, 0, 1) }, (vx, vy, vz, t) => (lvl > 1 ? null : t < 1 && !lvl ? [hoof, 0, 0.2] : t < 3 - lvl * 2 && sock !== fur ? [sock, 0] : null));
  }
  // Szyja i głowa obracają się wokół nasady szyi
  const [nl, na, n0, n1] = neck, [hl, hr, sn, ha] = head, P = [0.36 * L, y + 0.3 * R], pk = joint(...P), Q = [P[0] + Math.cos(na) * nl, P[1] + Math.sin(na) * nl], c = Math.cos(ha), s = Math.sin(ha), at = (f, u, z = 0) => [Q[0] + c * f * hl - s * u * hr, Q[1] + s * f * hl + c * u * hr, z * hr], tip = { glow: pk, sway: 14 + 0.98 * graze };
  put(b, [[0, 0.35, 0.7, 1], [0, 0.6, 1], [0, 1]][lvl].map((f, i) => { const r = n0 + (n1 - n0) * f; return [P[0] + Math.cos(na) * nl * f, P[1] + Math.sin(na) * nl * f, r, r * 0.68, r * (i ? 1 : 1.15)]; }), n, wool ? 0xf1eadc : fur, { ...o, sub: lvl ? 1 : dense, caps: [null, lvl ? null : 0.4], shade: [0.82, 1], glow: pk, sway: (vx, vy) => 14 + 0.98 * graze * clamp(((vx - P[0]) * Math.cos(na) + (vy - P[1]) * Math.sin(na)) / nl, 0, 1) }, coat && ((x, yy, z) => coat(x, yy, z)));
  put(b, [[-0.16, 0.7], [0.1, 1], [0.34, 0.92], [0.62, (sn / hr) * 1.12], [0.92, sn / hr]].filter((_, i) => !lvl || (lvl > 1 ? i % 3 === 1 : i !== 2)).map(([f, r]) => [...at(f, 0.1 - f * 0.25).slice(0, 2), r * hr, r * hr * 0.8, r * hr]), n, wool ? 0x3a3230 : fur, { ...(wool ? {} : o), caps: [0.6, 0.6], shade: [0.85, 1.05], ...tip });
  const dark = { soft: true, gloss: 0.7, ...tip }, m = lvl ? 0 : 1;
  if (lvl < 2) b.add(ball(sn * 0.55, 0), 0x231c1a, { at: at(0.98, 0.04), scale: [0.7, 0.7, 1.1], ...dark });
  if (lvl < 2) for (const q of [1, -1]) {
    b.add(ball(hr * 0.17, 0), 0x15100e, { at: at(0.36, 0.42, q * 0.66), ...dark });
    const [el, ew, out, droop = 0] = ears; // długość, szerokość, odchylenie na bok, zwis
    b.add(ball(1, m), wool ? 0x3a3230 : fur, { at: [at(0, 0)[0] - s * hr * 0.75 - droop * 0.02, at(0, 0)[1] + c * hr * 0.75 + el * 0.42 * (1 - droop * 1.5), q * (hr * 0.55 + Math.sin(out) * el * 0.5)], rot: [q * (out + droop * 1.4), 0, 0.25], scale: [ew * 0.42, el * 0.6, ew], soft: true, ...(wool ? {} : o), shade: [0.95, 0.72], ...tip });
  }
  extra?.({ at, tip, y, T, m, few, n });
}
const wag = (x0, len) => (x, y, z) => 15 + 0.3 * clamp((x0 - x) / len, 0, 1); // im dalej od nasady, tym szerzej
const antlers = (b, at, tip, size, sides) => { for (const s of [1, -1]) { const p = [[0.0, 1, 0.3], [-0.35, 3.1, 1.5], [-0.1, 5.2, 2.2], [0.2, 6.6, 1.8]].map(([f, u, z]) => at(f * size, u * size, z * s * size)), o = { sides, shade: [0.9, 1.1], ...tip }; for (let i = 0; i < 3; i++) tube(b, p[i], p[i + 1], 0.025 - i * 0.004, 0.021 - i * 0.004, 0xcdb591, o); for (const [i, f, u, z] of [[1, 0.6, 4, 1.7], [2, 0.75, 5.8, 2.7], [0, 0.55, 2.2, 0.8]]) tube(b, p[i], at(f * size, u * size, z * s * size), 0.013, 0.005, 0xe2cfae, o); } };

const cow = (b, lvl) => beast(b, lvl, { H: 1.42, L: 1.75, R: 0.47, fur: 0xf6f1e8, legs: [0.13, 0.062, 0.24], neck: [0.5, 0.5, 0.33, 0.2], head: [0.5, 0.17, 0.12, -0.75], graze: 0.78, ears: [0.17, 0.075, 1.35],
  coat: (x, y, z) => (Math.sin(x * 4.1 + 0.6) + Math.sin(z * 5.3 + x * 2.2 + 1.2) + Math.sin(y * 6.1 + 0.4) > 0.55 ? [0x46302a, 0] : null),
  extra: ({ at, tip, m }) => { b.add(ball(0.12, m), 0xe3ab9c, { at: at(0.92, -0.2), scale: [0.9, 0.85, 1.05], soft: true, ...tip }); if (lvl > 1) return; for (const s of [1, -1]) tube(b, at(0.04, 0.85, s * 0.5), at(0.12, 1.75, s * 1.05), 0.028, 0.008, 0xe8dfc8, { sides: 6, ...tip });
    b.add(ball(0.16, m), 0xe9b3a5, { at: [-0.42, 0.66, 0], scale: [1.1, 0.8, 1], soft: true }); tube(b, [-0.88, 1.15, 0], [-0.98, 0.62, 0], 0.025, 0.018, 0xefe8dc, { sides: 5, sway: (x, y) => 15 + 0.3 * clamp(1.15 - y, 0, 0.5) }); b.add(ball(0.06, 0), 0x46302a, { at: [-0.985, 0.54, 0], scale: [0.8, 1.6, 0.8], soft: true, sway: 15.16 }); } });
const sheep = (b, lvl) => beast(b, lvl, { H: 0.86, L: 1.0, R: 0.37, fur: 0xf4eee1, wool: 0.032, legs: [0.075, 0.036, 0.17], sock: 0x3a3230, hoof: 0x231d1b, neck: [0.27, 0.75, 0.2, 0.15], head: [0.27, 0.1, 0.07, -0.6], graze: 0.92, ears: [0.13, 0.045, 1.5],
  extra: ({ at, tip, y, m }) => { b.add(ball(0.13, m), 0xf4eee1, { at: at(-0.05, 0.9), scale: [1.1, 0.8, 1], soft: true, jitter: 0.012, shade: [0.75, 1.05], ...tip }); b.add(ball(0.09, 0), 0xe9e1d2, { at: [-0.52, y + 0.05, 0], scale: [0.8, 1.2, 0.8], soft: true }); } });
const deer = (b, lvl, { fur, H, antler = 0, dots = 0 }) => beast(b, lvl, { H, L: H * 1.04, R: H * 0.235, tuck: 1, fur, belly: 0xe6d3b8, legs: [H * 0.075, H * 0.027, H * 0.1], sock: 0x6a4a34, neck: [H * 0.5, 1.02, H * 0.15, H * 0.085], head: [H * 0.32, H * 0.095, H * 0.05, -0.42], ears: [H * 0.22, H * 0.075, 0.85],
  coat: dots ? (x, y, z) => (y > H * 0.86 && Math.sin(x * 43) * Math.sin(z * 47 + x * 9) > 0.72 ? [0xf0e2c8, 0] : null) : undefined,
  extra: ({ at, tip, y, m }) => { b.add(ball(H * 0.12, m), 0xf7f0e2, { at: [-H * 0.495, y + H * 0.02, 0], scale: [0.55, 1.15, 0.95], soft: true }); b.add(ball(H * 0.05, 0), fur, { at: [-H * 0.56, y + H * 0.09, 0], scale: [1.2, 0.8, 0.7], soft: true, sway: 15.05 }); if (lvl < 2) b.add(ball(H * 0.045, 0), 0xf4ece0, { at: at(0.86, -0.3), soft: true, ...tip }); if (antler) antlers(b, at, tip, antler, lvl ? 4 : 5); } });
const horse = (b, lvl) => beast(b, lvl, { H: 1.58, L: 1.62, R: 0.4, tuck: 0.6, fur: W, tint: 1, legs: [0.14, 0.055, 0.19], hoof: 0x2a2320, neck: [0.82, 0.88, 0.3, 0.15], head: [0.58, 0.155, 0.095, -0.95], graze: 1, ears: [0.17, 0.05, 0.25],
  extra: ({ at, tip, y }) => { const P = [0.36 * 1.62, y + 0.12], c = Math.cos(0.88), s = Math.sin(0.88), g = joint(...P); // grzywa, ogon, biała strzałka na pysku
    for (let i = 0; i < (lvl > 1 ? 3 : 8); i++) { const f = 0.12 + (i / (lvl > 1 ? 3 : 8)) * 0.98, r = 0.3 - 0.15 * f, x = P[0] + c * 0.82 * f - s * r, yy = P[1] + s * 0.82 * f + c * r; b.add(ball(1, 0), 0x241c1a, { at: [x - 0.02, yy - 0.03, 0.03 * (i % 2 ? 1 : -1)], rot: [0, 0, 0.88], scale: [lvl > 1 ? 0.2 : 0.1, 0.1, 0.05], soft: true, glow: g, sway: 14 + 0.98 * Math.min(1, f) }); }
    put(b, [[-0.98, 0.42, 0.03, 0.04, 0.04], [-1.0, 0.7, 0.075, 0.07, 0.07], [-0.94, 1.05, 0.06, 0.055, 0.06], [-0.8, 1.27, 0.035, 0.035, 0.035]], lvl > 1 ? 4 : 7, 0x241c1a, { shade: [0.8, 1.1], sway: (x, yy) => 15 + 0.35 * clamp(1.2 - yy, 0, 0.8) }); if (lvl < 2) b.add(ball(0.05, 0), 0xf6f1e8, { at: at(0.5, 0.72), rot: [0, 0, -0.95], scale: [2.6, 0.35, 0.6], soft: true, ...tip }); } });
const dog = (b, lvl) => beast(b, lvl, { H: 0.6, L: 0.66, R: 0.155, tuck: 1, fur: W, tint: 1, legs: [0.062, 0.03, 0.08], hoof: 0xe9ddca, neck: [0.2, 0.9, 0.12, 0.09], head: [0.25, 0.088, 0.048, -0.18], graze: 0.5, ears: [0.14, 0.06, 0.5, 0.9],
  extra: ({ at, tip, y, m }) => { put(b, [[-0.58, y + 0.32, 0.014, 0.014, 0.014], [-0.51, y + 0.2, 0.035, 0.032, 0.035], [-0.38, y + 0.09, 0.04, 0.036, 0.04], [-0.28, y + 0.06, 0.035, 0.03, 0.035]], lvl > 1 ? 4 : 6, W, { tint: 1, shade: [1.1, 0.9], sway: wag(-0.3, 0.25) }); b.add(ball(0.09, m), 0xf4ecdc, { at: [0.29, y - 0.05, 0], scale: [0.6, 1.1, 0.85], soft: true }); if (lvl < 2) { b.add(new THREE.TorusGeometry(0.094, 0.014, 5, 10), 0xd7263d, { at: [0.32, y + 0.13, 0], rot: [Math.PI / 2, 0.7, 0], scale: [1, 0.8, 1], soft: 'gladko' }); b.add(ball(0.03, 0), 0xe3737c, { at: at(0.94, -0.62), scale: [1.3, 0.3, 0.8], soft: true, ...tip }); } } });
const fox = (b, lvl) => beast(b, lvl, { H: 0.42, L: 0.56, R: 0.115, tuck: 0.9, fur: 0xd8682a, belly: 0xf4e8d8, legs: [0.042, 0.02, 0.055], sock: 0x2b2220, neck: [0.14, 0.75, 0.09, 0.07], head: [0.21, 0.075, 0.026, -0.2], graze: 0.8, ears: [0.12, 0.05, 0.25],
  extra: ({ at, tip, y, few }) => { put(b, [[-0.78, y + 0.02, 0.02, 0.02, 0.02], [-0.7, y + 0.01, 0.07, 0.065, 0.07], [-0.52, y - 0.01, 0.08, 0.075, 0.08], [-0.36, y + 0.03, 0.045, 0.04, 0.045], [-0.27, y + 0.05, 0.03, 0.03, 0.03]], few + 1, 0xd8682a, { shade: [0.85, 1.05], sway: wag(-0.27, 0.6) }, (x, yy, z, t) => (t < 1 ? [0xf7efe4, 0] : null)); if (lvl < 2) b.add(ball(0.05, 0), 0xf4e8d8, { at: at(0.42, -0.45), scale: [1.5, 0.6, 1.1], soft: true, ...tip }); } });

// ---------- mniejsze zwierzęta ----------
/** Siedzący kot z ogonem owiniętym na bok. */
function cat(b, lvl) {
  const n = [10, 7, 5][lvl], o = { tint: 1 }, m = lvl ? 0 : 1;
  put(b, [[-0.05, 0.0, 0.1, 0.085, 0.09], [-0.045, 0.08, 0.115, 0.095, 0.1], [-0.02, 0.18, 0.085, 0.075, 0.08], [0.01, 0.27, 0.055, 0.055, 0.055]], n, W, { ...o, caps: [0, 0.4], shade: [0.72, 1] }, (x, y, z, t, a) => (a < 0.7 && t > 1 ? [0xf7f1e6, 0] : null));
  for (const s of [1, -1]) { tube(b, [0.045, 0.2, s * 0.035], [0.065, 0.015, s * 0.035], 0.026, 0.021, W, { ...o, sides: 5 }); b.add(cone(0.028, 0.055, 4), W, { at: [0.012, 0.4, s * 0.04], rot: [s * 0.2, 0, 0], ...o }); if (lvl < 2) b.add(ball(0.011, 0), 0x9ad04a, { at: [0.083, 0.345, s * 0.03], soft: true, gloss: 0.8, glow: 0.2 }); }
  b.add(ball(0.072, m), W, { at: [0.025, 0.335, 0], scale: [0.95, 0.9, 1.05], soft: true, ...o }).add(ball(0.034, 0), 0xf7f1e6, { at: [0.085, 0.312, 0], scale: [0.7, 0.7, 1.1], soft: true }).add(ball(0.009, 0), 0xd98a86, { at: [0.107, 0.325, 0] });
  for (let i = 0; i < 3; i++) { const p = [[-0.12, 0.03, 0.05], [-0.06, 0.028, 0.14], [0.04, 0.03, 0.16], [0.09, 0.05, 0.13]]; tube(b, p[i], p[i + 1], 0.024 - i * 0.003, 0.021 - i * 0.003, W, { ...o, sides: 5, sway: 15 + i * 0.04 }); }
}
function squirrel(b, lvl) {
  const n = lvl ? 5 : 8, c = 0xb4552a, pk = joint(0.05, 0.12);
  put(b, [[-0.1, 0.1, 0.05, 0.045, 0.045], [-0.03, 0.105, 0.06, 0.052, 0.05], [0.05, 0.125, 0.045, 0.04, 0.04], [0.1, 0.155, 0.03, 0.03, 0.03]], n, c, { shade: [0.75, 1.05] }, (x, y, z, t, a) => (a < 0.9 ? [0xf3e6d2, 0] : null));
  b.add(ball(0.045, lvl ? 0 : 1), c, { at: [0.13, 0.19, 0], scale: [1.2, 0.95, 0.9], soft: true }).add(ball(0.009, 0), 0x15100e, { at: [0.185, 0.185, 0] });
  for (const s of [1, -1]) { b.add(cone(0.014, 0.045, 4), c, { at: [0.115, 0.24, s * 0.024] }).add(ball(0.009, 0), 0x15100e, { at: [0.155, 0.202, s * 0.034], gloss: 0.8 }); for (const x of [0.06, -0.08]) tube(b, [x, 0.1, s * 0.03], [x + 0.025, 0.004, s * 0.035], 0.021, 0.012, c, { sides: 4, glow: pk, sway: (x > 0 ? 20 : 21) + 0.4 }); }
  put(b, [[-0.12, 0.09, 0.02, 0.02, 0.02], [-0.19, 0.13, 0.045, 0.045, 0.045], [-0.21, 0.24, 0.06, 0.05, 0.06], [-0.19, 0.35, 0.05, 0.045, 0.055], [-0.24, 0.4, 0.02, 0.02, 0.02]], n, 0xc4632f, { shade: [0.8, 1.15], sway: (x, y) => 15 + 0.08 * y });
}
/** Ptak na dwóch nogach. legs i neck w metrach, więc z jednej formy wychodzi gołąb, gęś, bocian i żuraw. */
export function wader(b, lvl, { body, legs, neck, beak, color = W, tint = 0, wing = color, tail = wing, leg = 0xe8862a, bill = 0xe8862a, crown, chest = color, peck = 1 }) {
  const [L, R] = body, n = [10, 7, 5][lvl], o = { tint }, y = legs + R * 0.9, P = [L * 0.36, y + R * 0.35], pk = joint(...P), Q = [P[0] + neck * 0.3, P[1] + neck], hr = Math.max(R * 0.34, 0.035), tip = { glow: pk, sway: 14 + 0.98 * peck };
  put(b, [[-0.62 * L, y + 0.1 * R, 0.1, 0.35, 0.1], [-0.42 * L, y + 0.05 * R, 0.55, 0.62, 0.45], [-0.1 * L, y, 0.95, 0.88, 0.85], [0.2 * L, y + 0.05 * R, 0.95, 0.85, 0.85], [0.42 * L, y + 0.25 * R, 0.6, 0.5, 0.6]].map(([x, yy, ...q]) => [x, yy, ...q.map(v => v * R)]), n, color, { ...o, shade: [0.72, 1.05] }, (x, yy, z, t, a) => (t < 1 ? [tail, tail === color ? tint : 0] : t > 2 && a < 1.7 && chest !== color ? [chest, 0] : null));
  for (const s of [1, -1]) {
    if (lvl < 2) b.add(ball(1, lvl ? 0 : 1), wing, { at: [-0.08 * L, y + 0.18 * R, s * R * 0.78], rot: [0, 0, 0.14], scale: [L * 0.5, R * 0.6, R * 0.22], soft: true, tint: wing === color ? tint : 0, shade: [0.72, 1] });
    const hip = [0.0, legs * 1.05], code = s > 0 ? 20 : 21, g = { glow: joint(...hip), sway: (x, yy) => code + 0.98 * clamp(1 - yy / hip[1], 0, 1) };
    tube(b, [hip[0], hip[1], s * R * 0.4], [0.01, 0.01, s * R * 0.42], legs > 0.3 ? 0.018 : 0.012, 0.009, leg, { sides: 4, ...g }); if (lvl < 2) b.add(box(0.05 + R * 0.35, 0.008, 0.04 + R * 0.3), leg, { at: [0.03, 0.006, s * R * 0.42], ...g });
  }
  const bend = (x, yy) => 14 + 0.98 * peck * clamp((yy - P[1]) / neck, 0, 1), c = crown?.neck ?? color;
  put(b, [[P[0] - R * 0.15, P[1] - R * 0.2, 0.6], [P[0] + neck * 0.12, P[1] + neck * 0.3, 0.36], [P[0] + neck * 0.08, P[1] + neck * 0.7, 0.25], [...Q, 0.27]].map(([x, yy, r]) => [x, yy, r * R, r * R * 0.9, r * R]), n - 1, c, { ...(c === color ? o : {}), caps: [null, 0.5], glow: pk, sway: bend });
  b.add(ball(hr, lvl ? 0 : 1), c, { at: [Q[0] + hr * 0.4, Q[1] + hr * 0.35, 0], scale: [1.25, 1, 0.9], soft: true, ...(c === color ? o : {}), ...tip });
  if (crown?.top) b.add(ball(hr * 0.75, 0), crown.top, { at: [Q[0] + hr * 0.3, Q[1] + hr * 0.85, 0], scale: [1.2, 0.5, 0.9], soft: true, ...tip });
  tube(b, [Q[0] + hr * 1.2, Q[1] + hr * 0.3, 0], [Q[0] + hr * 1.2 + beak, Q[1] + hr * 0.3 - beak * 0.22, 0], hr * 0.42, hr * 0.1, bill, { sides: 5, open: false, ...tip });
  if (lvl < 2) for (const s of [1, -1]) b.add(ball(hr * 0.17, 0), 0x15100e, { at: [Q[0] + hr * 0.85, Q[1] + hr * 0.6, s * hr * 0.75], gloss: 0.8, ...tip });
}
/** Ptak w locie. Skrzydła macha nimi karta graficzna, szyk i tor lotu liczy zwierzeta.js. Rozpiętość 1 m. */
function flyer(b, lvl) {
  const n = lvl ? 5 : 8, o = { tint: 1 };
  put(b, [[-0.2, 0, 0.012, 0.02, 0.012], [-0.08, 0, 0.038, 0.04, 0.036], [0.06, 0, 0.05, 0.048, 0.045], [0.15, 0.012, 0.034, 0.034, 0.034], [0.21, 0.018, 0.022, 0.022, 0.022]], n, W, { ...o, shade: [0.75, 1.05] });
  b.add(cone(0.014, 0.05, 4), 0xe8a02a, { at: [0.25, 0.012, 0], rot: [0, 0, -Math.PI / 2] });
  b.face([[-0.12, 0.005, 0], [-0.31, 0, 0.07], [-0.31, 0, -0.07]], W, { tint: 1, ks: [0.9, 0.75, 0.75], both: true, normal: [0, 1, 0] });
  // Skrzydło z trzech części: przy ciele, środek i ciemna końcówka
  for (const s of [1, -1]) for (const [a, c, k0, k1] of [[[0.02, 0.11, -0.09], [0.2, 0.13, -0.08], 1, 0.95], [[0.2, 0.13, -0.08], [0.38, 0.07, -0.07], 0.95, 0.8], [[0.38, 0.07, -0.07], [0.55, -0.05, -0.08], 0.42, 0.25]]) {
    const v = ([z, front, back]) => [[front, 0.02, z * s], [back, 0.02, z * s]], [p, q] = v(a), [r, t] = v(c), f = { tint: 1, both: true, normal: [0, 1, 0] }, from = b.p.length / 3;
    b.face([p, q, r], W, { ...f, ks: [k0, k0 * 0.85, k1] }).face([q, t, r], W, { ...f, ks: [k0 * 0.85, k1 * 0.85, k1] });
    for (let i = from; i < b.p.length / 3; i++) b.e[i * 4 + 1] = 16 + 0.98 * clamp(Math.abs(b.p[i * 3 + 2]) / 0.55, 0, 1);
  }
}

const KIND = {
  // Kibice: ręce w górze, flaga, dziecko z dzwonkiem, klaskanie, tablica i ktoś z telefonem
  fan: (b, l) => person(b, l, { arms: 'gora', beard: true }), fan2: (b, l) => person(b, l, { arms: 'flaga', hair: 'dlugie', cap: true }), fan3: (b, l) => person(b, l, { arms: 'dzwonek', scale: 0.7, big: 1.22, cap: true }),
  fan4: (b, l) => person(b, l, { arms: 'klaszcze', hair: 'dlugie', skirt: true, scale: 0.95 }), fan5: (b, l) => person(b, l, { arms: 'tablica', scarf: true, hair: 'kok', scale: 0.97 }), fan6: (b, l) => person(b, l, { arms: 'telefon' }),
  cow, sheep, kon: horse, pies: dog, lis: fox, kot: cat, wiewiorka: squirrel,
  sarna: (b, l) => deer(b, l, { fur: 0xa86a3c, H: 0.88 }), jelen: (b, l) => deer(b, l, { fur: 0x7d5135, H: 1.3, antler: 0.95 }), daniel: (b, l) => deer(b, l, { fur: 0xb9743c, H: 0.98, dots: 1 }), kozica: (b, l) => deer(b, l, { fur: 0x6f5641, H: 0.86, antler: 0.34 }),
  bocian: (b, l) => wader(b, l, { body: [0.62, 0.2], legs: 0.62, neck: 0.4, beak: 0.24, tail: 0x1b1b1d, leg: 0xe0482e, bill: 0xe0482e }), zuraw: (b, l) => wader(b, l, { body: [0.62, 0.19], legs: 0.66, neck: 0.52, beak: 0.15, color: 0xf3f3f1, tail: 0x1f2226, leg: 0x34363a, bill: 0x8a8468, crown: { neck: 0x26282c, top: 0xd7263d } }),
  ges: (b, l) => wader(b, l, { body: [0.58, 0.19], legs: 0.17, neck: 0.33, beak: 0.09, color: 0xf7f4ec, peck: 0.9 }), kaczka: (b, l) => wader(b, l, { body: [0.38, 0.12], legs: 0.08, neck: 0.12, beak: 0.07, color: 0x9a8064, chest: 0x6b4630, wing: 0x7f6a54, crown: { neck: 0x1f6b48 }, bill: 0xe6b52e }),
  golab: (b, l) => wader(b, l, { body: [0.24, 0.075], legs: 0.05, neck: 0.075, beak: 0.03, tint: 1, leg: 0xd98276, bill: 0x4a4440 }),
  ptak: flyer,
};
addModels(Object.fromEntries(Object.entries(KIND).flatMap(([name, make]) => [[`${name}^`, b => make(b, 0)], [name, b => make(b, 1)], [`${name}~`, b => make(b, 2)]])));
