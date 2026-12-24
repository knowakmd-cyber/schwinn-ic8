// Kolarze: jeden zestaw części dla całej stawki. Każda część rysuje się raz dla wszystkich,
// a nogi i ręce ustawia prosta kinematyka odwrotna na podstawie położenia korby.

import * as THREE from 'three';
import { clamp } from './util.js';
import { Builder, ball, box, cone, cyl, loft, repaint, tube } from './props.js';
import { blobTexture } from './materials.js';

export const MAX_RIDERS = 14;
const R_WHEEL = 0.34, CRANK = 0.17, BB = [0, 0.28], REAR = [-0.42, 0.34], FRONT = [0.58, 0.34];
const THIGH = 0.42, SHIN = 0.42, UPPER = 0.3, FORE = 0.28;
const DARK = 0x1d2124, BIB = 0x1b1e22, W = 0xffffff;
/** Numery części ciała i stroju, opis w materials.js. */
const SKIN = 2, EXTRA = 3, BEARD = 4, BAND = 5, WAIST = 6, YOKE = 7, FLANK = 8, ARM = 9, LEG = 10;
/** Sylwetka, gdy ktoś nie ma własnej. girth: tusza, tail: kucyk, design: pas, dół, ramiona albo boki koszulki. */
const BODY = { skin: 0xe8b391, hair: 0x3a2a20, beard: 0, tail: false, accent: 0xffffff, design: 0, girth: 1 };

const make = fn => { const b = new Builder(3); fn(b); return b.build(); };

const chin = y => 0.86 + clamp((y + 0.11) * 1.4, 0, 0.2);
/** Do jakiej wysokości sięga zarost przy kącie a od przodu twarzy: pod ustami, w kącikach, niżej na policzkach i wyżej przy uszach. */
const whiskers = a => (a < 0.24 ? -0.079 : a < 0.5 ? -0.054 : a < 0.95 ? -0.064 : a < 1.4 ? -0.064 + (a - 0.95) * 0.13 : 0.03);
/** far: ta sama sylwetka z kilka razy mniejszą liczbą trójkątów, dla kolarzy daleko od kamery. */
function parts(far) {
  const n = v => (far ? Math.max(4, Math.round(v * 0.55)) : v), blob = (r, d) => ball(r, far ? Math.max(0, d - 1) : d);
  const paint = { tint: 1, gloss: 0.6, sides: far ? 4 : 7 }, black = { gloss: 0.12, sides: far ? 4 : 6 }, metal = { gloss: 0.7 };
  const frame = make(b => {
    const seat = [-0.15, 0.82], headT = [0.41, 0.87], headB = [0.45, 0.72];
    tube(b, headB, BB, 0.037, 0.034, 0xffffff, paint); tube(b, seat, headT, 0.021, 0.027, 0xffffff, paint); tube(b, seat, BB, 0.024, 0.028, 0xffffff, paint);
    tube(b, [-0.18, 0.96], seat, 0.016, 0.017, 0x23272b, black); tube(b, headT, headB, 0.031, 0.036, 0xffffff, paint);
    b.add(cyl(0.045, 0.045, 0.1, n(10)), 0x2a2e33, { at: [BB[0], BB[1], 0], rot: [Math.PI / 2, 0, 0], soft: 'gladko', ...metal });
    for (const z of [0.055, -0.055]) {
      tube(b, [BB[0], BB[1], z * 0.7], [...REAR, z], 0.017, 0.012, 0xffffff, paint); tube(b, [-0.12, 0.7, z * 0.3], [...REAR, z], 0.012, 0.009, 0xffffff, paint);
      tube(b, [0.455, 0.7, z * 0.6], [0.5, 0.6, z], 0.024, 0.018, 0xffffff, paint); tube(b, [0.5, 0.6, z], [...FRONT, z], 0.018, 0.01, 0xffffff, paint);
    }
    // Jasny pas na dolnej rurze
    tube(b, [0.355, 0.63], [0.13, 0.413], 0.0385, 0.0372, 0xffffff, { ...paint, tint: 0.15 });
    // Kierownica z owijką, klamkami i licznikiem
    tube(b, headT, [0.4, 0.915], 0.024, 0.024, DARK, black); tube(b, [0.4, 0.91], [0.5, 0.945], 0.02, 0.018, DARK, black); tube(b, [0.5, 0.945, -0.2], [0.5, 0.945, 0.2], 0.014, 0.014, DARK, black);
    for (const z of [0.2, -0.2]) {
      tube(b, [0.5, 0.945, z], [0.59, 0.94, z], 0.017, 0.018, 0x2b3035, black); tube(b, [0.59, 0.94, z], [0.63, 0.88, z], 0.018, 0.017, 0x2b3035, black); tube(b, [0.63, 0.88, z], [0.6, 0.81, z], 0.017, 0.017, 0x2b3035, black); tube(b, [0.6, 0.81, z], [0.51, 0.795, z], 0.017, 0.016, 0x2b3035, black);
      b.add(ball(0.03, far ? 0 : 1), 0x1a1d20, { at: [0.61, 0.975, z], scale: [1.1, 1.5, 0.75], soft: true, gloss: 0.2 }); if (!far) tube(b, [0.635, 0.985, z], [0.645, 0.86, z * 1.04], 0.007, 0.006, 0x30353a, { sides: 5, ...metal });
    }
    if (!far) b.add(box(0.075, 0.012, 0.05), 0x111315, { at: [0.55, 0.975, 0], rot: [0, 0, 0.25], gloss: 0.5 }).add(box(0.05, 0.004, 0.036), 0x9fe8ff, { at: [0.549, 0.983, 0], rot: [0, 0, 0.25], glow: 0.7 });
    // Siodełko
    b.add(blob(1, 1), 0x1c1f22, { at: [-0.225, 0.972, 0], scale: [0.09, 0.026, 0.07], soft: true, gloss: 0.2 }).add(blob(1, 1), 0x1c1f22, { at: [-0.1, 0.972, 0], scale: [0.12, 0.022, 0.026], soft: true, gloss: 0.2 });
    // Bidony
    for (const [p, q, c, cap] of [[[0.12, 0.445], [0.225, 0.545], 0xf4f4f0, 0xd7263d], [[-0.032, 0.42], [-0.075, 0.57], 0x9fc4d8, 0x2a2e33]]) { tube(b, p, q, 0.035, 0.035, c, { sides: n(9), gloss: 0.3 }); if (far) continue; const e = [q[0] + (q[0] - p[0]) * 0.25, q[1] + (q[1] - p[1]) * 0.25]; tube(b, q, e, 0.03, 0.014, cap, { sides: 8 }); }
    // Napęd: łańcuch, kaseta, przerzutka
    if (!far) tube(b, [0, 0.375, 0.05], [-0.42, 0.382, 0.045], 0.006, 0.006, 0x8b9197, { sides: 4, ...metal }); tube(b, [0, 0.185, 0.05], [-0.4, 0.262, 0.045], 0.006, 0.006, 0x8b9197, { sides: 4, ...metal });
    b.add(cyl(0.028, 0.046, 0.03, n(12)), 0x9aa1a8, { at: [REAR[0], REAR[1], 0.045], rot: [Math.PI / 2, 0, 0], ...metal }); tube(b, [-0.425, 0.31, 0.06], [-0.4, 0.235, 0.05], 0.014, 0.012, 0x23272b, { sides: 6 });
    b.add(blob(0.026, 1), 0xff3b30, { at: [-0.2, 0.88, 0], scale: [0.7, 1.5, 1], glow: 0.9, soft: true }); // tylna lampka
  });
  const wheel = make(b => {
    const flat = (r0, r1, z, color, o = {}, from = 0, len = 6.2832, seg = 24) => b.add(new THREE.RingGeometry(r0, r1, far ? Math.ceil(seg * 0.6) : seg, 1, from, len), color, { at: [0, 0, z], rot: [0, z < 0 ? Math.PI : 0, 0], ...o });
    b.add(new THREE.TorusGeometry(R_WHEEL - 0.013, 0.014, far ? 4 : 5, far ? 16 : 26), 0x17191b, { soft: 'gladko', gloss: 0.08 });
    for (const s of [1, -1]) {
      flat(R_WHEEL - 0.078, R_WHEEL - 0.024, s * 0.012, 0x24292e, { gloss: 0.55 });
      if (!far) for (const a of [0.2, 2.3, 4.4]) flat(R_WHEEL - 0.064, R_WHEEL - 0.036, s * 0.0132, 0xffffff, { tint: 1, gloss: 0.4 }, a, 0.75, 4);
    }
    for (let i = 0, k = far ? 4 : 8; i < k; i++) b.add(box(far ? 0.009 : 0.005, (R_WHEEL - 0.06) * 2, 0.008), 0xc9cfd5, { rot: [0, 0, (i / k) * Math.PI] });
    b.add(cyl(0.02, 0.02, 0.1, 8), 0x2a2d30, { rot: [Math.PI / 2, 0, 0], ...metal });
  });
  const crank = make(b => {
    b.add(new THREE.TorusGeometry(0.09, 0.008, far ? 3 : 4, far ? 8 : 16), 0x565d64, { at: [0, 0, 0.05], soft: 'gladko', ...metal });
    for (let i = 0; i < 4; i++) b.add(box(0.016, 0.17, 0.008), 0x2d3135, { at: [0, 0, 0.05], rot: [0, 0, (i / 4) * Math.PI] });
    for (const s of [1, -1]) { b.add(box(0.028, CRANK, 0.016), 0x3c4147, { at: [0, (s * CRANK) / 2, s * 0.07], ...metal }); b.add(box(0.085, 0.018, 0.07), 0x1b1d1f, { at: [0, s * CRANK, s * 0.11] }); }
  });
  // Tułów stoi wzdłuż Y: od bioder (0) do barków (0,52). Klatka od strony +X, plecy lekko wygięte w łuk.
  const flesh = { soft: 'gladko', gloss: 0.05 }, cloth = { soft: 'gladko', gloss: 0.08 }, body = (b, rings, sides, opt, paint) => { const from = b.p.length / 3, g = loft(rings, n(sides), { sub: far ? 1 : opt.sub ?? 2, caps: opt.caps }); b.add(g, W, opt); if (paint) repaint(b, from, paint, g.userData.rows); return b; };
  const torso = make(b => {
    body(b, [[-0.005, -0.07, 0.07, 0.085, 0.085], [-0.01, -0.03, 0.098, 0.138, 0.122], [-0.012, 0.03, 0.104, 0.158, 0.128], [-0.018, 0.1, 0.1, 0.152, 0.11], [-0.026, 0.17, 0.097, 0.141, 0.1], [-0.03, 0.24, 0.101, 0.143, 0.1], [-0.026, 0.3, 0.108, 0.155, 0.107], [-0.018, 0.36, 0.112, 0.169, 0.111], [-0.006, 0.43, 0.108, 0.186, 0.11], [0.006, 0.485, 0.097, 0.194, 0.102], [0.018, 0.532, 0.08, 0.162, 0.086], [0.032, 0.575, 0.06, 0.092, 0.067], [0.04, 0.612, 0.049, 0.055, 0.054]], 18,
      { ...cloth, tint: 1, caps: [0.5, 0], shade: (x, y, z) => 0.94 + 0.08 * Math.sin(y * 34 + Math.abs(z) * 26) * (y > 0.03 && y < 0.34 ? 1 : 0.3) - (x > 0.06 && Math.abs(z) < 0.004 && y > 0.1 ? 0.22 : 0) - (x < -0.1 && Math.abs(z) < 0.012 && y > 0.12 ? 0.07 : 0) },
      (x, y, z, t, a) => (t < 2 ? [BIB, 0, 0.1] : t > 11 ? [W, EXTRA] : t > 6 && t < 7 ? [W, BAND] : t < 4 ? [W, WAIST] : t > 8 ? [W, YOKE] : t < 6 && a > 1.04 && a < 2.1 ? [W, FLANK] : null));
    if (!far) for (const z of [-0.062, 0, 0.062]) b.add(box(0.026, 0.115, 0.058), 0xe6e6e6, { at: [-0.13 + Math.abs(z) * 0.3, 0.115, z], rot: [0, z * 4.4, 0.03], tint: WAIST, shade: [0.72, 1.04] }); // kieszenie
    b.add(box(0.012, 0.035, 0.05), 0xf2c14a, { at: [-0.13, 0.185, 0.03], rot: [0, 0, 0.1] }).add(ball(0.019, far ? 0 : 1), 0x6fb23c, { at: [-0.128, 0.18, -0.05], soft: true }); // baton i jabłko w kieszeni
    body(b, [[0.034, 0.585, 0.046, 0.05, 0.05], [0.018, 0.64, 0.043, 0.046, 0.05], [0.0, 0.7, 0.044, 0.046, 0.052]], 10, { ...flesh, tint: SKIN, caps: [null, null], shade: [0.72, 0.95] });
  });
  const head = make(b => {
    // Twarz: broda, szczęka, kości policzkowe, czoło pod kaskiem
    body(b, [[0.046, -0.114, 0.024, 0.032, 0.03], [0.036, -0.098, 0.046, 0.049, 0.062], [0.024, -0.072, 0.064, 0.062, 0.084], [0.013, -0.04, 0.077, 0.071, 0.092], [0.006, 0, 0.083, 0.077, 0.098], [0.002, 0.045, 0.085, 0.079, 0.1], [0, 0.085, 0.07, 0.066, 0.085]], 22,
      { ...flesh, tint: SKIN, sub: 4, shade: (x, y) => chin(y) }, (x, y, z, t, a) => (a < 1.95 && y < whiskers(a) ? [new THREE.Color().setScalar(chin(y)), BEARD] : null)); // jasność jak na skórze, więc bez zarostu nic nie widać
    b.add(blob(0.0135, 1), W, { at: [0.101, -0.022, 0], scale: [1.15, 1, 0.95], tint: SKIN, soft: true, shade: [0.72, 0.98] }); // nos
    if (!far) {
      tube(b, [0.107, -0.024, 0], [0.086, 0.016, 0], 0.0105, 0.007, W, { sides: 6, tint: SKIN, shade: [0.95, 1.05] });
      b.add(ball(0.02, 1), 0x9c4a40, { at: [0.082, -0.066, 0], scale: [0.45, 0.24, 1.05], soft: true }).add(box(0.004, 0.003, 0.034), 0x5a2723, { at: [0.0903, -0.0655, 0] }); // usta
      b.add(ball(0.022, 1), W, { at: [0.079, -0.053, 0], scale: [0.42, 0.2, 1.1], tint: BEARD, soft: true, shade: [0.72, 0.9] });
    }
    b.add(blob(0.089, 1), W, { at: [-0.024, -0.012, 0], scale: [0.94, 0.98, 0.94], tint: EXTRA, soft: true, shade: [0.75, 1] }); // włosy
    for (const k of [1, -1]) { b.add(ball(0.019, far ? 0 : 1), W, { at: [0.0, -0.012, k * 0.082], scale: [0.75, 1.25, 0.5], tint: SKIN, soft: true, shade: [0.85, 1] }); tube(b, [0.03, 0.04, k * 0.086], [0.045, -0.106, k * 0.03], 0.0036, 0.0036, 0x1c1f22, { sides: 4 }); tube(b, [-0.05, 0.03, k * 0.084], [0.022, -0.055, k * 0.074], 0.0034, 0.0034, 0x1c1f22, { sides: 4 }); }
    // Okulary: szyba z odblaskiem i oprawka
    b.add(new THREE.CylinderGeometry(0.095, 0.091, 0.044, n(14), 1, true, 0.35, 2.44), 0x1a4a5e, { at: [0.011, 0.014, 0], scale: [1.05, 1, 0.98], soft: 'gladko', gloss: 1, shade: [1.5, 0.55] });
    if (!far) b.add(new THREE.CylinderGeometry(0.0965, 0.0965, 0.007, 14, 1, true, 0.3, 2.54), 0xf4f4f0, { at: [0.011, 0.037, 0], scale: [1.05, 1, 0.98], soft: 'gladko', gloss: 0.4 });
    // Kask: wydłużona skorupa z dwoma rzędami otworów i pokrętłem z tyłu
    body(b, [[-0.158, 0.034, 0.02, 0.035, 0.028], [-0.145, 0.034, 0.034, 0.062, 0.056], [-0.112, 0.035, 0.044, 0.089, 0.092], [-0.066, 0.037, 0.044, 0.104, 0.116], [-0.014, 0.038, 0.04, 0.108, 0.125], [0.016, 0.039, 0.036, 0.106, 0.123], [0.06, 0.042, 0.028, 0.097, 0.108], [0.096, 0.046, 0.018, 0.075, 0.078], [0.118, 0.048, 0.012, 0.045, 0.045]], 24, { tint: 1, soft: 'gladko', gloss: 0.6, shade: [0.84, 1.06], caps: [0.4, 0.4], sub: 1 },
      (x, y, z, t, a) => (a < 1.4 ? [0x23272b, 0, 0.3] : !far && t > 2 && t < 7 && (t < 4 || t > 5) && ((a > 2.62 && a < 2.88) || (a > 2.09 && a < 2.36)) ? [0x15181b, 0, 0.05] : null));
    b.add(cyl(0.02, 0.02, 0.014, 8), 0x23272b, { at: [-0.108, -0.026, 0], rot: [0, 0, Math.PI / 2] }).add(ball(0.013, 0), 0xff3b30, { at: [-0.163, 0.05, 0], glow: 0.8, soft: true });
  });
  // Kucyk wystający spod kasku
  const tail = make(b => { body(b, [[-0.105, -0.03, 0.02, 0.024, 0.02], [-0.135, -0.05, 0.028, 0.032, 0.026], [-0.155, -0.1, 0.027, 0.03, 0.024], [-0.16, -0.16, 0.018, 0.022, 0.017], [-0.155, -0.21, 0.006, 0.008, 0.006]].reverse(), 8, { tint: 1, soft: 'gladko', gloss: 0.2, shade: [0.8, 1.05] }); b.add(cyl(0.022, 0.022, 0.014, 8), 0xd7263d, { at: [-0.112, -0.034, 0], rot: [0, 0, 1.1] }); });
  // Uda i łydki idą w dół od stawu. Przód od strony +X.
  const thigh = make(b => body(b, [[0.002, -0.445, 0.036, 0.036, 0.034], [0.006, -0.42, 0.05, 0.047, 0.044], [0.007, -0.39, 0.051, 0.047, 0.045], [0.005, -0.35, 0.05, 0.05, 0.05], [0.007, -0.3, 0.059, 0.057, 0.056], [0.01, -0.265, 0.066, 0.063, 0.061], [0.01, -0.245, 0.0675, 0.0645, 0.062], [0.013, -0.18, 0.077, 0.073, 0.068], [0.01, -0.1, 0.086, 0.081, 0.079], [0.002, -0.03, 0.088, 0.086, 0.09], [-0.006, 0.03, 0.076, 0.08, 0.09]], 10,
    { ...flesh, tint: LEG, shade: (x, y, z) => 0.95 + (y < -0.27 ? 0.07 * Math.cos(z * 60) : 0.05) }, (x, y, z, t, a) => (t > 6 ? (a > 1.05 && a < 2.1 && t < 9 ? [W, FLANK, 0.1] : [BIB, 0, 0.1]) : t > 5 ? [W, EXTRA] : null)));
  const shin = make(b => body(b, [[0, -0.43, 0.03, 0.027, 0.037], [0, -0.395, 0.03, 0.027, 0.034], [0, -0.35, 0.0305, 0.03, 0.035], [0, -0.328, 0.0315, 0.0315, 0.037], [-0.002, -0.27, 0.035, 0.039, 0.05], [-0.007, -0.2, 0.04, 0.051, 0.068], [-0.009, -0.14, 0.042, 0.056, 0.072], [-0.006, -0.08, 0.043, 0.053, 0.06], [0.001, -0.02, 0.048, 0.048, 0.046], [0.004, 0.02, 0.04, 0.042, 0.038]], 10,
    { ...flesh, tint: LEG, caps: [0.3, 0.6], shade: (x, y, z) => 0.97 + 0.05 * Math.cos(z * 60) }, (x, y, z, t) => (t < 3 ? (t > 2 ? [W, EXTRA] : [0xf4f4f1, 0]) : null)));
  // But na pedale: podeszwa, pokrętło i pięta w kolorze dodatków
  const foot = make(b => {
    body(b, [[-0.066, -0.047, 0.028, 0.021, 0.03], [-0.05, -0.043, 0.041, 0.031, 0.046], [-0.012, -0.04, 0.045, 0.034, 0.05], [0.03, -0.047, 0.038, 0.034, 0.044], [0.07, -0.056, 0.03, 0.038, 0.034], [0.11, -0.061, 0.026, 0.043, 0.027], [0.15, -0.064, 0.023, 0.04, 0.02], [0.178, -0.066, 0.018, 0.028, 0.014]], 10, { soft: 'gladko', gloss: 0.4, shade: [0.8, 1.05], caps: [0.5, 0.5] }, (x, y) => (y < -0.076 ? [0x20242a, 0, 0.2] : x < -0.03 ? [W, EXTRA, 0.4] : [0xf5f5f3, 0, 0.4]));
    b.add(box(0.2, 0.012, 0.062), 0x20242a, { at: [0.062, -0.087, 0] }).add(cyl(0.012, 0.012, 0.012, 8), 0xd7263d, { at: [0.045, -0.004, 0], rot: [0, 0, -0.3] });
    if (!far) for (const x of [0.075, 0.105]) b.add(box(0.012, 0.004, 0.06), 0xc9ced3, { at: [x, -0.024 - (x - 0.075) * 0.36, 0], rot: [0, 0, -0.3] });
  });
  const upper = make(b => body(b, [[0.001, -0.318, 0.029, 0.03, 0.031], [0, -0.3, 0.035, 0.034, 0.038], [0.001, -0.25, 0.037, 0.037, 0.041], [0.003, -0.196, 0.045, 0.043, 0.047], [0.004, -0.178, 0.05, 0.048, 0.051], [0.007, -0.11, 0.055, 0.051, 0.053], [0.002, -0.04, 0.061, 0.059, 0.059], [-0.003, 0.015, 0.059, 0.057, 0.058], [-0.008, 0.045, 0.042, 0.042, 0.042]], 10,
    { ...flesh, tint: ARM }, (x, y, z, t) => (t > 4 ? [W, YOKE, 0.08] : t > 3 ? [W, EXTRA] : null)));
  const fore = make(b => {
    body(b, [[0, -0.255, 0.021, 0.026, 0.021], [0, -0.215, 0.024, 0.029, 0.024], [0, -0.13, 0.034, 0.036, 0.034], [0, -0.06, 0.04, 0.041, 0.038], [0, 0, 0.036, 0.036, 0.034]], 9, { ...flesh, tint: ARM });
    // Rękawiczka bez palców, palce obejmują klamkę
    b.add(cyl(0.028, 0.029, 0.03, 9), 0x24282c, { at: [0, -0.235, 0], soft: 'gladko' }).add(blob(0.037, 1), 0x24282c, { at: [0.004, -FORE + 0.004, 0], scale: [0.72, 1.12, 0.98], soft: true });
    if (far) b.add(ball(0.028, 0), W, { at: [-0.005, -FORE - 0.028, 0], scale: [1, 0.9, 1.2], tint: SKIN, soft: true });
    else for (const z of [-0.026, -0.009, 0.009, 0.026]) { const e = Math.abs(z) * 0.3; tube(b, [0.016, -FORE - 0.018 + e, z], [0.006, -FORE - 0.043 + e, z], 0.0105, 0.01, 0x24282c, { sides: 6 }); tube(b, [0.006, -FORE - 0.043 + e, z], [-0.032, -FORE - 0.046 + e, z], 0.0092, 0.008, W, { sides: 6, open: false, tint: SKIN }); }
  });
  return { frame, wheel, crank, torso, head, tail, thigh, shin, foot, upper, fore };
}

const PER = { frame: 1, wheel: 2, crank: 1, torso: 1, head: 1, tail: 1, thigh: 2, shin: 2, foot: 2, upper: 2, fore: 2 };
const DRESSED = ['torso', 'head', 'thigh', 'shin', 'foot', 'upper', 'fore'];
const root = new THREE.Matrix4(), local = new THREE.Matrix4(), out = new THREE.Matrix4();
const qA = new THREE.Quaternion(), qB = new THREE.Quaternion(), eul = new THREE.Euler(), pos = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
const col = new THREE.Color(), skin = new THREE.Color(), acc = new THREE.Color(), M4 = new THREE.Matrix4(), NEAR = 21;

/** Macierz kości: oś -Y biegnie od (ax,ay,az) do (bx,by,bz). fat: pogrubienie. */
function bone(m, ax, ay, az, bx, by, bz, fat = 1) {
  let yx = ax - bx, yy = ay - by, yz = az - bz;
  const L = Math.hypot(yx, yy, yz) || 1; yx /= L; yy /= L; yz /= L;
  // z ≈ w bok, x = y × z
  let xx = yy, xy = -yx, xz = 0;
  const lx = Math.hypot(xx, xy) || 1; xx /= lx; xy /= lx;
  const zx = xy * yz - xz * yy, zy = xz * yx - xx * yz, zz = xx * yy - xy * yx;
  m.set(xx * fat, yx, zx * fat, ax, xy * fat, yy, zy * fat, ay, xz * fat, yz, zz * fat, az, 0, 0, 0, 1);
}
/** Kolano lub łokieć w płaszczyźnie roweru. sign: w którą stronę zgina się staw. */
function joint(ax, ay, bx, by, l1, l2, sign) {
  const dx = bx - ax, dy = by - ay, d = Math.min(Math.hypot(dx, dy), l1 + l2 - 0.002);
  const a = (l1 * l1 - l2 * l2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - a * a));
  const ux = dx / d, uy = dy / d;
  return [ax + ux * a - uy * h * sign, ay + uy * a + ux * h * sign];
}

const sharedParts = [];
export class Peloton {
  constructor(scene, material, { max = MAX_RIDERS, blobs = true } = {}) {
    this.max = max;
    // Zestaw 0 jest dokładny i rzuca cień, zestaw 1 to ci dalej niż NEAR metrów od kamery i nadmiar w tłoku (many).
    this.sets = (blobs ? [0, 1] : [0]).map(k => this.#makeSet(scene, material, (sharedParts[k] ??= parts(k === 1)), blobs && k === 0));
    this.mesh = this.sets[0];

    if (blobs) {
      const g = new THREE.PlaneGeometry(2.1, 0.8).rotateX(-Math.PI / 2);
      this.blob = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ map: blobTexture(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }), max);
      this.blob.frustumCulled = false; this.blob.count = 0; this.blob.renderOrder = 1;
      scene.add(this.blob);
    }
  }

  #makeSet(scene, material, geos, shadow) {
    const set = {};
    for (const [name, geo] of Object.entries(geos)) {
      // Każdy peleton ma własne kolory skóry i dodatków, a siatkę dzieli z innymi.
      const own = new THREE.BufferGeometry().setIndex(geo.index), size = this.max * PER[name];
      for (const k in geo.attributes) own.setAttribute(k, geo.attributes[k]);
      own.boundingSphere = geo.boundingSphere;
      if (DRESSED.includes(name)) { own.setAttribute('iSkin', new THREE.InstancedBufferAttribute(new Float32Array(size * 4), 4)); own.setAttribute('iAcc', new THREE.InstancedBufferAttribute(new Float32Array(size * 3), 3)); }
      const m = set[name] = new THREE.InstancedMesh(own, material, size);
      m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(this.max * PER[name] * 3).fill(1), 3);
      m.frustumCulled = false; m.castShadow = shadow; m.count = 0;
      scene.add(m);
    }
    return set;
  }
  #set(name, i) { out.multiplyMatrices(root, local); this.mesh[name].setMatrixAt(i, out); }
  /** Kolory części: główny, skóra z liczbą pomocniczą i dodatki. */
  #dress(name, i, main, w = 0) {
    const m = this.mesh[name], { iSkin, iAcc } = m.geometry.attributes, k = PER[name];
    for (let j = i * k; j < (i + 1) * k; j++) { m.instanceColor.setXYZ(j, main.r, main.g, main.b); if (iSkin) { iSkin.setXYZW(j, skin.r, skin.g, skin.b, w); iAcc.setXYZ(j, acc.r, acc.g, acc.b); } }
  }

  /**
   * list: [{x,y,z,heading,pitch,lean,crank,wheel,stand,look,color,bike,helmet,body}]
   * Pozycja to punkt styku kół z drogą.
   */
  update(list, eye = null) {
    const n = Math.min(list.length, this.max), counts = this.sets.map(() => 0), tails = this.sets.map(() => 0);
    let tight = false; // w tłoku prostsze postacie są blisko, więc też rzucają cień
    for (let j = 0; j < n; j++) {
      const r = list[j], away = eye && this.sets[1] ? Math.hypot(r.x - eye.x, r.z - eye.z) : 0, k = away > NEAR || (away && j >= this.many) ? 1 : 0, M = this.mesh = this.sets[k], i = counts[k]++, stand = r.stand ?? 0, phase = r.crank, body = r.body ?? BODY, fat = body.girth ?? 1;
      if (k && away < NEAR) tight = true;
      const rock = Math.sin(phase) * stand * 0.09;
      // Kolejność: kierunek, nachylenie drogi, przechył w zakręcie.
      qA.setFromEuler(eul.set(0, -r.heading, 0)); qB.setFromEuler(eul.set(0, 0, r.pitch)); qA.multiply(qB);
      qB.setFromEuler(eul.set(r.lean + rock, 0, 0)); qA.multiply(qB);
      root.compose(pos.set(r.x, r.y, r.z), qA, one);

      local.identity(); this.#set('frame', i);
      for (const [k, w] of [[0, REAR], [1, FRONT]]) { local.makeRotationZ(-r.wheel); local.setPosition(w[0], w[1], 0); this.#set('wheel', i * 2 + k); }
      // Lewa korba (z < 0) jest w dół, gdy prawa w górę.
      local.makeRotationZ(-phase); local.setPosition(BB[0], BB[1], 0); this.#set('crank', i);

      const bob = Math.sin(phase * 2) * (0.006 + stand * 0.02), sway = Math.sin(phase) * (0.012 + stand * 0.03);
      const hx = -0.14 + stand * 0.2, hy = 1.03 + stand * 0.1 + bob, tilt = 0.88 - stand * 0.22;
      const sx = hx + Math.sin(tilt) * 0.52, sy = hy + Math.cos(tilt) * 0.52;
      local.makeRotationZ(-tilt); local.setPosition(hx, hy, sway); local.scale(pos.set(fat, 1, fat)); this.#set('torso', i);
      local.makeRotationFromEuler(eul.set(0, -(r.look ?? 0), -0.12)); local.setPosition(sx + 0.115, sy + 0.115, sway * 0.7); this.#set('head', i);
      if (body.tail) { local.multiply(M4.makeRotationFromEuler(eul.set(sway * 6, 0, -0.35 - Math.sin(phase * 2) * 0.07))); this.#set('tail', tails[k]); col.set(body.hair ?? BODY.hair); M.tail.instanceColor.setXYZ(tails[k]++, col.r, col.g, col.b); }

      for (let k = 0; k < 2; k++) {
        const side = k ? -1 : 1, a = phase + (k ? Math.PI : 0), z = side * 0.095;
        // Stopa: pięta wyżej z tyłu obrotu, prawie płasko z przodu. Kostka wynika z położenia pedału.
        const px = BB[0] + Math.sin(a) * CRANK, py = BB[1] + Math.cos(a) * CRANK, dip = -0.25 + 0.2 * Math.sin(a + 0.4), c = Math.cos(dip), q = Math.sin(dip);
        const ax = px - 0.1 * c - 0.103 * q, ay = py - 0.1 * q + 0.103 * c;
        const [kx, ky] = joint(hx + 0.02, hy - 0.04, ax, ay, THIGH, SHIN, 1);
        bone(local, hx + 0.02, hy - 0.04, z + sway, kx, ky, z * 1.05 + sway * 0.5, fat); this.#set('thigh', i * 2 + k);
        bone(local, kx, ky, z * 1.05 + sway * 0.5, ax, ay, side * 0.11, fat); this.#set('shin', i * 2 + k);
        local.makeRotationZ(dip); local.setPosition(ax, ay, side * 0.112); this.#set('foot', i * 2 + k);
        const gx = 0.6, gy = 1.0, ox = sx - 0.02, oy = sy - 0.035;
        const [ex, ey] = joint(ox, oy, gx, gy, UPPER, FORE, -1);
        bone(local, ox, oy, side * 0.163 + sway, ex, ey, side * 0.225 + sway * 0.5, fat); this.#set('upper', i * 2 + k);
        bone(local, ex, ey, side * 0.225 + sway * 0.5, gx, gy, side * 0.2, fat); this.#set('fore', i * 2 + k);
      }
      col.set(r.color ?? 0xffffff); skin.set(body.skin ?? BODY.skin); acc.set(body.accent ?? BODY.accent);
      for (const name of ['torso', 'upper', 'fore', 'thigh', 'shin', 'foot']) this.#dress(name, i, col, body.design ?? 0);
      acc.set(body.hair ?? BODY.hair); col.set(r.helmet ?? r.color ?? 0xffffff); this.#dress('head', i, col, body.beard ?? 0);
      col.set(r.bike ?? 0x30343a); this.#dress('frame', i, col); this.#dress('wheel', i, col);
      if (this.blob) { qA.setFromEuler(eul.set(0, -r.heading, 0)); qB.setFromEuler(eul.set(0, 0, r.pitch)); qA.multiply(qB); out.compose(pos.set(r.x, r.y + 0.02, r.z), qA, one); this.blob.setMatrixAt(j, out); }
    }
    this.sets.forEach((set, k) => { for (const name in set) { const m = set[name], { iSkin, iAcc } = m.geometry.attributes; m.count = name === 'tail' ? tails[k] : counts[k] * PER[name]; m.visible = m.count > 0; if (k) m.castShadow = tight; m.instanceMatrix.needsUpdate = m.instanceColor.needsUpdate = true; if (iSkin) iSkin.needsUpdate = iAcc.needsUpdate = true; } });
    if (this.blob) { this.blob.count = n; this.blob.instanceMatrix.needsUpdate = true; }
  }
}

/** Zając pacemaker w czerwonym szaliku. */
export function hareGeometry() {
  return make(b => {
    const fur = 0xb08a5e, light = 0xf3e6d0;
    b.add(ball(0.24, 2), fur, { at: [0, 0.36, 0], scale: [1.5, 0.95, 0.85], soft: true, shade: [0.8, 1.08] });
    b.add(ball(0.17, 2), fur, { at: [-0.26, 0.38, 0], scale: [1.1, 1.05, 1], soft: true, shade: [0.8, 1.05] });
    b.add(ball(0.085, 1), light, { at: [-0.47, 0.46, 0], soft: true });
    b.add(ball(0.145, 2), fur, { at: [0.4, 0.62, 0], scale: [1.15, 1, 0.9], soft: true, shade: [0.85, 1.08] });
    b.add(ball(0.07, 1), light, { at: [0.53, 0.58, 0], scale: [1, 0.8, 1], soft: true }).add(ball(0.022, 1), 0x3a2620, { at: [0.6, 0.61, 0] });
    for (const s of [1, -1]) {
      b.add(ball(0.055, 1), fur, { at: [0.27, 0.93, s * 0.075], rot: [s * 0.18, 0, 0.45], scale: [0.7, 4, 0.9], soft: true, shade: [0.85, 1.1] });
      b.add(ball(0.03, 1), 0xf2b8a8, { at: [0.305, 0.94, s * 0.078], rot: [s * 0.18, 0, 0.45], scale: [0.5, 5.2, 0.9], soft: true });
      b.add(ball(0.022, 1), 0x15110f, { at: [0.49, 0.67, s * 0.1] });
      b.add(cyl(0.045, 0.035, 0.34, 6), fur, { at: [0.28, 0.17, s * 0.1], rot: [0, 0, 0.35] });
      b.add(ball(0.075, 1), fur, { at: [-0.3, 0.12, s * 0.13], scale: [2.1, 0.75, 0.8], soft: true });
    }
    b.add(new THREE.TorusGeometry(0.12, 0.04, 6, 14), 0xe02f3c, { at: [0.29, 0.52, 0], rot: [0, Math.PI / 2, 0.0] });
    b.add(cone(0.07, 0.3, 4), 0xe02f3c, { at: [0.12, 0.6, 0.06], rot: [0, 0, 1.75] });
  });
}
export const clampLean = v => clamp(v, -0.42, 0.42);
