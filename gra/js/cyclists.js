// Kolarze: jeden zestaw części dla całej stawki. Każda część rysuje się raz dla wszystkich,
// a nogi i ręce ustawia prosta kinematyka odwrotna na podstawie położenia korby.

import * as THREE from 'three';
import { clamp, put } from './util.js';
import { Builder, ball, box, cone, cyl, loft, repaint, sweep, tube } from './props.js';
import { blobTexture } from './materials.js';
import { STYLES, TRAITS, ear, face, glasses, onSide, scalp } from './twarz.js';
import { BB, CRANK, FRONT, REAR, RIVAL_GEAR, bikeShapes } from './rower.js';

export const MAX_RIDERS = 14;
const THIGH = 0.42, SHIN = 0.42, UPPER = 0.3, FORE = 0.28;
const BIB = 0x1b1e22, W = 0xffffff;
/** Numery części ciała i stroju, opis w materials.js. */
const SKIN = 2, EXTRA = 3, BEARD = 4, BAND = 5, WAIST = 6, YOKE = 7, FLANK = 8, ARM = 9, LEG = 10;
/** Sylwetka, gdy ktoś nie ma własnej. sex: m mężczyzna, k kobieta. girth: tusza, tail: fryzura (false krótka, true kucyk albo nazwa ze STYLES), eyes: kolor oczu, design: pas, dół, ramiona albo boki koszulki. */
const BODY = { sex: 'm', skin: 0xe8b391, hair: 0x3a2a20, eyes: 0, glasses: true, beard: 0, tail: false, accent: 0xffffff, design: 0, girth: 1 };
/** Proporcje: grubość rąk i nóg, rozstaw barków i łokci, długość tułowia i wielkość głowy. */
const BUILD = { m: { arm: 1, leg: 1, wide: 0.165, elbow: 0.227, long: 0.52, head: 1 }, k: { arm: 0.86, leg: 0.95, wide: 0.146, elbow: 0.205, long: 0.505, head: 0.965 } };

const G = (v, s) => Math.exp(-(v * v) / (s * s)); // miękka plama cienia
const make = (fn, detail) => { const b = new Builder(3); fn(b); return b.build(true, detail); };

/** Wspólne narzędzia do lepienia części: gęstość siatki i gładkie bryły. */
function tools(far, fine = false) {
  const n = v => (far ? Math.max(4, Math.round(v * 0.55)) : fine ? v * 2 : v), blob = (r, d) => ball(r, far ? Math.max(0, d - 1) : fine ? d + 1 : d);
  const flesh = { soft: 'gladko', gloss: 0.05 }, cloth = { soft: 'gladko', gloss: 0.08 }, body = (b, rings, sides, opt, paint) => { const from = b.p.length / 3, g = loft(rings, n(sides), { sub: far ? 1 : (opt.sub ?? 2) + (fine ? 2 : 0), caps: opt.caps }); b.add(g, W, opt); if (paint) repaint(b, from, paint, g.userData.rows); return b; };
  return { n, blob, body, flesh, cloth };
}
/** Głowa w kasku. sex: rysy twarzy, far: uproszczona z daleka, fine: gęsta siatka do garażu, gdzie widać ją z bliska. */
const headShape = (sex, far, fine = false) => {
  const { blob, body, flesh } = tools(far), t = TRAITS[sex], man = sex === 'm', slim = man ? 1.04 : 0.93;
  return make(b => {
    if (far) {
      body(b, [[0.046, man ? -0.116 : -0.111, 0.024, man ? 0.036 : 0.025, 0.03], [0.036, -0.098, 0.046, 0.049 * slim * slim, 0.062], [0.024, -0.072, 0.064, 0.062 * slim, 0.084], [0.013, -0.04, 0.077, 0.071, 0.092], [0.006, 0, 0.083, 0.077, 0.098], [0.002, 0.045, 0.085, 0.079, 0.1], [0, 0.085, 0.07, 0.066, 0.085]], 14,
        { ...flesh, tint: SKIN, shade: (x, y) => 0.86 + clamp((y + 0.11) * 1.4, 0, 0.2) }, (x, y, z, t, a) => (t < 2.5 && a < 1.8 ? [W, BEARD] : null));
      b.add(blob(man ? 0.014 : 0.012, 1), W, { at: [0.101, -0.026, 0], scale: [1.15, 1.2, 0.95], tint: SKIN, soft: true, shade: [0.72, 0.98] }); // nos
      for (const k of [1, -1]) b.add(box(0.008, man ? 0.008 : 0.01, 0.022), 0x2a211c, { at: [0.083, 0.006, k * 0.031], rot: [0, -k * 0.35, 0] }).add(box(0.008, man ? 0.008 : 0.005, 0.03), W, { at: [0.0845, 0.0235, k * 0.03], rot: [k * 0.1, -k * 0.35, 0], tint: EXTRA, shade: [0.7, 0.8] }); // oczy i brwi
      b.add(box(0.006, man ? 0.007 : 0.01, 0.04), 0x9c5a50, { at: [0.094, -0.068, 0], tint: SKIN, shade: [1.6, 1.6] }); // usta
      b.add(blob(0.089, 1), W, { at: [-0.024, -0.012, 0], scale: [0.94, 0.98, 0.94], tint: EXTRA, soft: true, shade: [0.75, 1] }); // włosy
    } else { face(b, t, fine); scalp(b, t, fine); }
    const band = (...pts) => (far ? pts.slice(1).forEach((q, i) => tube(b, pts[i], q, 0.0032, 0.0032, 0x1c1f22, { sides: 4 })) : sweep(b, pts, [0.0013, 0.0042, 0.0013], 0x1c1f22, { sides: fine ? 8 : 4, sub: fine ? 4 : 1, ref: [1, 0, 0] }));
    for (const k of [1, -1]) {
      if (far) b.add(ball(0.019, 0), W, { at: [0.0, -0.012, k * 0.082], scale: [0.75, 1.25, 0.5], tint: SKIN, soft: true, shade: [0.85, 1] }); else ear(b, t, k, fine);
      // Paski kasku schodzą się pod uchem i zapinają pod brodą
      const on = (x, y, out) => { const p = onSide(t, y, x, out); p[2] *= k; return p; }, knot = on(0.021, -0.062), low = on(0.043, t.base + 0.0165, 0.0008); band([-0.058, 0.015, k * 0.083], knot); if (far) band([0.03, 0.03, k * 0.0785], knot, low); else band([0.03, 0.03, k * 0.0785], knot, on(0.032, -0.086), low, [0.05, t.base - 0.001, 0]);
    }
    // Kask: wydłużona skorupa z dwoma rzędami otworów i pokrętłem z tyłu
    body(b, [[-0.158, 0.034, 0.02, 0.035, 0.028], [-0.145, 0.034, 0.034, 0.062, 0.056], [-0.112, 0.035, 0.044, 0.089, 0.092], [-0.066, 0.037, 0.044, 0.104, 0.116], [-0.014, 0.038, 0.04, 0.108, 0.125], [0.016, 0.041, 0.035, 0.106, 0.121], [0.06, 0.0485, 0.025, 0.097, 0.1015], [0.094, 0.0565, 0.016, 0.076, 0.0685], [0.115, 0.061, 0.011, 0.046, 0.035]], fine ? 72 : 24, { tint: 1, soft: 'gladko', gloss: 0.6, shade: [0.84, 1.06], caps: [0.4, 0.4], sub: fine ? 3 : 1 },
      (x, y, z, t, a) => (a < 1.4 ? [0x23272b, 0, 0.3] : !far && t > 2 && t < 7 && (t < 4 || t > 5) && ((a > 2.62 && a < 2.88) || (a > 2.09 && a < 2.36)) ? [0x15181b, 0, 0.05] : null));
    b.add(cyl(0.02, 0.02, 0.014, fine ? 28 : 8), 0x23272b, { at: [-0.108, -0.026, 0], rot: [0, 0, Math.PI / 2], soft: fine && 'gladko' }).add(ball(0.013, fine ? 2 : 0), 0xff3b30, { at: [-0.163, 0.05, 0], glow: 0.8, soft: true });
  }, fine ? 1e4 : 4e3);
};
const shadeShape = (far, fine) => make(b => { if (far) b.add(new THREE.CylinderGeometry(0.095, 0.091, 0.044, 8, 1, true, 0.35, 2.44), 0x1a4a5e, { at: [0.011, 0.014, 0], scale: [1.05, 1, 0.98], soft: 'gladko', gloss: 1, shade: [1.5, 0.55] }); else glasses(b, fine); }, fine ? 1e4 : 4e3);
const hairShape = (name, far, fine) => make(b => STYLES[name](b, far ? 5 : fine ? 22 : 8, far ? 1 : fine ? 4 : 2), 2e3);
/** far: ta sama sylwetka z kilka razy mniejszą liczbą trójkątów, dla kolarzy daleko od kamery. fine: gęsta, do garażu. */
function people(far, fine = false) {
  const { n, blob, body, flesh, cloth } = tools(far, fine);
  // Tułów stoi wzdłuż Y: od bioder (0) do barków (0,52). Klatka od strony +X, plecy lekko wygięte w łuk.
  const HIPS = [[-0.005, -0.07, 0.07, 0.085, 0.085], [-0.01, -0.03, 0.098, 0.138, 0.122]];
  const TRUNK = {
    m: [...HIPS, [-0.012, 0.03, 0.104, 0.155, 0.127], [-0.018, 0.1, 0.101, 0.15, 0.109], [-0.026, 0.17, 0.097, 0.141, 0.1], [-0.03, 0.24, 0.1, 0.146, 0.102], [-0.026, 0.3, 0.108, 0.161, 0.109], [-0.018, 0.36, 0.115, 0.177, 0.114], [-0.006, 0.43, 0.112, 0.193, 0.112], [0.006, 0.485, 0.098, 0.199, 0.103], [0.018, 0.532, 0.079, 0.166, 0.088], [0.031, 0.568, 0.058, 0.098, 0.07], [0.038, 0.592, 0.045, 0.05, 0.05]],
    k: [...HIPS, [-0.012, 0.03, 0.101, 0.157, 0.125], [-0.018, 0.1, 0.092, 0.142, 0.102], [-0.026, 0.17, 0.085, 0.124, 0.089], [-0.029, 0.24, 0.089, 0.123, 0.088], [-0.025, 0.3, 0.101, 0.133, 0.093], [-0.017, 0.36, 0.111, 0.147, 0.097], [-0.006, 0.43, 0.103, 0.163, 0.097], [0.006, 0.485, 0.087, 0.17, 0.09], [0.018, 0.532, 0.069, 0.139, 0.077], [0.031, 0.568, 0.05, 0.08, 0.061], [0.038, 0.592, 0.039, 0.043, 0.044]],
  };
  const COLLAR = { m: [[0.025, 0.55, 0.054, 0.084, 0.068], [0.0325, 0.576, 0.0565, 0.07, 0.0635], [0.0365, 0.598, 0.0545, 0.0585, 0.0585], [0.0375, 0.602, 0.0525, 0.0565, 0.0565]], k: [[0.025, 0.55, 0.046, 0.07, 0.059], [0.0325, 0.576, 0.0485, 0.0595, 0.0555], [0.0365, 0.597, 0.0465, 0.0495, 0.0515], [0.0375, 0.601, 0.0445, 0.0475, 0.0495]] };
  const NECK = { m: [[0.034, 0.575, 0.0455, 0.049, 0.049], [0.02, 0.64, 0.0435, 0.0475, 0.051], [0.0, 0.705, 0.045, 0.048, 0.053]], k: [[0.034, 0.575, 0.037, 0.04, 0.042], [0.02, 0.64, 0.0345, 0.0375, 0.0425], [0.0, 0.705, 0.037, 0.04, 0.046]] };
  const trunk = sex => make(b => {
    // Fałdy w pasie, rowek na kręgosłupie, łopatki i zamek z przodu
    body(b, TRUNK[sex], 20,
      { ...cloth, tint: 1, caps: [0.5, 0], shade: (x, y, z) => { const s = Math.abs(z); return 0.95 + 0.07 * Math.sin(y * 34 + s * 26) * (y > 0.03 && y < 0.34 ? 1 : 0.25) + (x < -0.06 ? 0.07 * G(s - 0.075, 0.035) * G(y - 0.42, 0.055) - (s < 0.014 && y > 0.12 ? 0.1 : 0) : 0) - (y > 0.03 && s > 0.1 && y < 0.3 ? 0.05 : 0); } },
      (x, y, z, t, a) => (t < 2 ? [BIB, 0, 0.1] : t > 6 && t < 7 ? [W, BAND] : t < 4 ? [W, WAIST] : t > 8 ? [W, YOKE] : t < 6 && a > 1.04 && a < 2.1 ? [W, FLANK] : null));
    if (!far) { const g = loft(COLLAR[sex], n(20), { sub: fine ? 3 : 1, caps: [null, 0] }), rows = [...TRUNK[sex].slice(3, 11), ...COLLAR[sex].slice(1, 3)], seam = rows.map(([x, y, f], i) => { const p = rows[Math.max(0, i - 1)], q = rows[Math.min(rows.length - 1, i + 1)], L = Math.hypot(q[0] - p[0], q[1] - p[1]); return [x + ((q[1] - p[1]) / L) * (f + 0.0009), y - ((q[0] - p[0]) / L) * (f + 0.0009), 0]; }); b.add(g, W, { ...cloth, tint: EXTRA, shade: [0.86, 1.04] }); sweep(b, seam, [0.0012, 0.003, 0.0012], 0x2b2f34, { sides: fine ? 6 : 3, sub: fine ? 4 : 1, plain: !fine, gloss: 0.35 }); b.add(box(0.0024, 0.014, 0.005), 0xc9ced3, { at: [seam[8][0] + 0.0008, seam[8][1] - 0.008, 0], gloss: 0.6 }); }
    if (!far) for (const z of [-0.062, 0, 0.062]) b.add(box(0.026, 0.115, 0.058), 0xe6e6e6, { at: [-0.13 + Math.abs(z) * 0.3, 0.115, z], rot: [0, z * 4.4, 0.03], tint: WAIST, shade: [0.72, 1.04] }); // kieszenie
    b.add(box(0.012, 0.035, 0.05), 0xf2c14a, { at: [-0.13, 0.185, 0.03], rot: [0, 0, 0.1] }).add(ball(0.019, far ? 0 : 1), 0x6fb23c, { at: [-0.128, 0.18, -0.05], soft: true }); // baton i jabłko w kieszeni
    body(b, NECK[sex], 14, { ...flesh, tint: SKIN, caps: [null, null], shade: (x, y, z) => 0.74 + clamp((y - 0.58) * 1.7, 0, 0.2) + (x > 0.02 ? 0.05 * G(Math.abs(z) - 0.022, 0.009) : 0) });
  });
  // Uda i łydki idą w dół od stawu. Przód od strony +X.
  const thigh = make(b => body(b, [[0.002, -0.445, 0.036, 0.036, 0.034], [0.006, -0.42, 0.05, 0.047, 0.044], [0.007, -0.39, 0.051, 0.047, 0.045], [0.005, -0.35, 0.05, 0.05, 0.05], [0.007, -0.3, 0.059, 0.057, 0.056], [0.01, -0.265, 0.066, 0.063, 0.061], [0.01, -0.245, 0.0675, 0.0645, 0.062], [0.013, -0.18, 0.077, 0.073, 0.068], [0.01, -0.1, 0.086, 0.081, 0.079], [0.002, -0.03, 0.088, 0.086, 0.09], [-0.006, 0.03, 0.076, 0.08, 0.09]], 12,
    { ...flesh, tint: LEG, shade: (x, y, z) => 0.95 + (y < -0.27 ? 0.05 * Math.cos(z * 60) + (x > 0.02 ? 0.09 * G(Math.abs(z) - 0.03, 0.014) * G(y + 0.35, 0.04) - 0.08 * G(z, 0.012) * G(y + 0.335, 0.045) : 0) : 0.05) }, (x, y, z, t, a) => (t > 6 ? (a > 1.05 && a < 2.1 && t < 9 ? [W, FLANK, 0.1] : [BIB, 0, 0.1]) : t > 5 ? [W, EXTRA] : null)));
  const shin = make(b => body(b, [[0, -0.43, 0.03, 0.027, 0.037], [0, -0.395, 0.03, 0.027, 0.034], [0, -0.35, 0.0305, 0.03, 0.035], [0, -0.328, 0.0315, 0.0315, 0.037], [-0.002, -0.27, 0.035, 0.039, 0.05], [-0.007, -0.2, 0.04, 0.051, 0.068], [-0.009, -0.14, 0.042, 0.056, 0.072], [-0.006, -0.08, 0.043, 0.053, 0.06], [0.001, -0.02, 0.049, 0.048, 0.046], [0.004, 0.02, 0.041, 0.042, 0.038]], 12,
    { ...flesh, tint: LEG, caps: [0.3, 0.6], shade: (x, y, z) => 0.97 + 0.04 * Math.cos(z * 60) - (x < 0 ? 0.1 * G(z, 0.011) * G(y + 0.17, 0.06) : 0.09 * G(y + 0.052, 0.012) * G(z, 0.03) - 0.06 * G(y + 0.01, 0.02) * G(z, 0.018)) }, (x, y, z, t) => (t < 3 ? (t > 2 ? [W, EXTRA] : [0xf4f4f1, 0]) : null)));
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
  return { torso: trunk('m'), torsoK: trunk('k'), head: headShape('m', far, fine), headK: headShape('k', far, fine), shades: shadeShape(far, fine), ...Object.fromEntries(Object.keys(STYLES).map(s => [s, hairShape(s, far, fine)])), thigh, shin, foot, upper, fore };
}
const parts = far => ({ ...bikeShapes(RIVAL_GEAR, far ? 0 : 1), ...people(far) });

const PER = { frame: 1, front: 1, rear: 1, crank: 1, torso: 1, torsoK: 1, head: 1, headK: 1, shades: 1, ...Object.fromEntries(Object.keys(STYLES).map(s => [s, 1])), thigh: 2, shin: 2, foot: 2, upper: 2, fore: 2 };
const BIKE = ['frame', 'front', 'rear', 'crank'], DRESSED = ['torso', 'torsoK', 'head', 'headK', 'thigh', 'shin', 'foot', 'upper', 'fore'];
/** Części, które ma tylko część stawki: głowa i tułów według płci, okulary i fryzury. Każda ma własny licznik. */
const SOME = ['torso', 'torsoK', 'head', 'headK', 'shades', ...Object.keys(STYLES)];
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
/** Głowa względem barków (do przodu, w górę, pochylenie) i dłonie na kierownicy, gdy ktoś jedzie. */
const NECK_ON = [0.115, 0.115, -0.12], GRIP = [0.6, 1.0];
/** Kolano lub łokieć w płaszczyźnie roweru. sign: w którą stronę zgina się staw. */
function joint(ax, ay, bx, by, l1, l2, sign) {
  const dx = bx - ax, dy = by - ay, d = Math.min(Math.hypot(dx, dy), l1 + l2 - 0.002);
  const a = (l1 * l1 - l2 * l2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - a * a));
  const ux = dx / d, uy = dy / d;
  return [ax + ux * a - uy * h * sign, ay + uy * a + ux * h * sign];
}

const sharedParts = [];
export class Peloton {
  constructor(scene, material, { max = MAX_RIDERS, blobs = true, fine = false } = {}) {
    this.max = max; this.scene = scene; this.material = material; this.fine = fine; this.bare = false; this.only = ''; // bare: sam rower, bez kolarza, only 'postac': sama osoba, bez roweru
    // Zestaw 0 jest dokładny i rzuca cień, zestaw 1 to ci dalej niż NEAR metrów od kamery i nadmiar w tłoku (many).
    // fine: jeden kolarz oglądany z bliska dostaje dokładniejsze ciało i głowę.
    this.sets = (blobs ? [0, 1] : [0]).map(k => { const all = (sharedParts[k] ??= parts(k === 1)); return this.#makeSet(scene, material, fine ? { ...all, ...(sharedParts.fine ??= people(false, true)) } : all, blobs && k === 0); });
    this.mesh = this.sets[0];

    if (blobs) {
      const g = new THREE.PlaneGeometry(2.1, 0.8).rotateX(-Math.PI / 2);
      this.blob = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ map: blobTexture(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }), max);
      this.blob.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.blob.frustumCulled = false; this.blob.count = 0; this.blob.renderOrder = 1;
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
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); // ruch jest nowy w każdej klatce, kolory prawie nigdy
      m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(this.max * PER[name] * 3).fill(1), 3);
      m.frustumCulled = false; m.castShadow = shadow && name !== 'shades'; m.count = 0; // okulary giną w cieniu głowy
      scene.add(m);
    }
    return set;
  }
  /** Rower złożony z części gracza. Powstaje przy pierwszym pokazaniu i po każdej zmianie w warsztacie. */
  #build(gear) {
    const key = Object.values(gear).join();
    if (this.own?.key === key) return this.own.set;
    if (this.own) for (const m of Object.values(this.own.set)) { this.scene.remove(m); m.geometry.dispose(); m.dispose(); }
    const set = {}, shapes = bikeShapes(gear, this.fine ? 3 : 2), cast = this.sets[0].torso;
    for (const name of BIKE) { const m = set[name] = new THREE.InstancedMesh(shapes[name], this.material, 1); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(3).fill(1), 3); m.frustumCulled = false; m.castShadow = cast.castShadow; m.receiveShadow = cast.receiveShadow; this.scene.add(m); }
    this.own = { key, set };
    return set;
  }
  #set(name, i) { out.multiplyMatrices(root, local); this.mesh[name].setMatrixAt(i, out); }
  /** Kolory części: główny, skóra z liczbą pomocniczą i dodatki. */
  #dress(name, i, main, w = 0) {
    const m = this.mesh[name], { iSkin, iAcc } = m.geometry.attributes, k = PER[name];
    for (let j = i * k; j < (i + 1) * k; j++) { put(m.instanceColor, j, main.r, main.g, main.b); if (iSkin) { put(iSkin, j, skin.r, skin.g, skin.b, w); put(iAcc, j, acc.r, acc.g, acc.b); } }
  }

  /**
   * list: [{x,y,z,heading,pitch,lean,crank,wheel,stand,look,color,bike,helmet,body}]
   * Pozycja to punkt styku kół z drogą.
   */
  update(list, eye = null) {
    const n = Math.min(list.length, this.max), counts = this.sets.map(() => 0), some = this.sets.map(() => Object.fromEntries(SOME.map(s => [s, 0]))), bikes = this.sets.map(() => 0);
    let own = null;
    let tight = false; // w tłoku prostsze postacie są blisko, więc też rzucają cień
    for (let j = 0; j < n; j++) {
      const r = list[j], away = eye && this.sets[1] ? Math.hypot(r.x - eye.x, r.z - eye.z) : 0, k = away > NEAR || (away && j >= this.many) ? 1 : 0, M = this.mesh = this.sets[k], i = counts[k]++, stand = r.stand ?? 0, phase = r.crank, body = r.body ?? BODY, fat = body.girth ?? 1, woman = body.sex === 'k', build = BUILD[woman ? 'k' : 'm'], own1 = some[k], trunk = woman ? 'torsoK' : 'torso', head = woman ? 'headK' : 'head', ti = own1[trunk]++, hi = own1[head]++;
      if (k && away < NEAR) tight = true;
      const rock = Math.sin(phase) * stand * 0.09;
      // Kolejność: kierunek, nachylenie drogi, przechył w zakręcie.
      qA.setFromEuler(eul.set(0, -r.heading, 0)); qB.setFromEuler(eul.set(0, 0, r.pitch)); qA.multiply(qB);
      qB.setFromEuler(eul.set(r.lean + rock, 0, 0)); qA.multiply(qB);
      root.compose(pos.set(r.x, r.y, r.z), qA, one);

      // Gracz ma rower z własnych części, reszta stawki dzieli jeden model.
      const mine = r.gear ? (own = this.#build(r.gear)) : null, bi = mine ? 0 : bikes[k]++; if (mine) this.mesh = mine;
      local.identity(); this.#set('frame', bi);
      for (const [name, w] of [['rear', REAR], ['front', FRONT]]) { local.makeRotationZ(-r.wheel); local.setPosition(w[0], w[1], 0); this.#set(name, bi); }
      // Lewa korba (z < 0) jest w dół, gdy prawa w górę.
      local.makeRotationZ(-phase); local.setPosition(BB[0], BB[1], 0); this.#set('crank', bi);
      col.set(r.bike ?? 0x30343a); for (const name of BIKE) if (name !== 'crank') put(this.mesh[name].instanceColor, bi, col.r, col.g, col.b);
      this.mesh = M;

      const bob = Math.sin(phase * 2) * (0.006 + stand * 0.02), sway = Math.sin(phase) * (0.012 + stand * 0.03);
      const { pose } = r, hx = -0.14 + stand * 0.2, hy = 1.03 + stand * 0.1 + bob, tilt = pose?.tilt ?? 0.88 - stand * 0.22, [nx, ny, nod] = pose?.neck ?? NECK_ON; // pose: ustawienie do zdjęcia profilowego
      const sx = hx + Math.sin(tilt) * build.long, sy = hy + Math.cos(tilt) * build.long;
      local.makeRotationZ(-tilt); local.setPosition(hx, hy, sway); local.scale(pos.set(fat, build.long / 0.52, fat)); this.#set(trunk, ti);
      local.makeRotationFromEuler(eul.set(0, -(r.look ?? 0), nod)); local.setPosition(sx + nx, sy + ny, sway * 0.7); if (woman) local.scale(pos.setScalar(build.head)); this.#set(head, hi);
      if (body.glasses ?? true) this.#set('shades', own1.shades++);
      const style = body.tail === true ? 'tail' : body.tail;
      if (style) { local.multiply(pose ? pose.hair[style] : M4.makeRotationFromEuler(eul.set(sway * (style === 'kok' ? 0 : style === 'luzne' ? 2 : 6), 0, -0.35 - (style === 'kok' ? 0 : Math.sin(phase * 2) * (style === 'tail' ? 0.07 : 0.03))))); this.#set(style, own1[style]); col.set(body.hair ?? BODY.hair); put(M[style].instanceColor, own1[style]++, col.r, col.g, col.b); }

      for (let k = 0; k < 2; k++) {
        const side = k ? -1 : 1, a = phase + (k ? Math.PI : 0), z = side * 0.095;
        // Stopa: pięta wyżej z tyłu obrotu, prawie płasko z przodu. Kostka wynika z położenia pedału.
        const px = BB[0] + Math.sin(a) * CRANK, py = BB[1] + Math.cos(a) * CRANK, dip = -0.25 + 0.2 * Math.sin(a + 0.4), c = Math.cos(dip), q = Math.sin(dip);
        const ax = px - 0.1 * c - 0.103 * q, ay = py - 0.1 * q + 0.103 * c;
        const [kx, ky] = joint(hx + 0.02, hy - 0.04, ax, ay, THIGH, SHIN, 1);
        bone(local, hx + 0.02, hy - 0.04, z + sway, kx, ky, z * 1.05 + sway * 0.5, fat * build.leg); this.#set('thigh', i * 2 + k);
        bone(local, kx, ky, z * 1.05 + sway * 0.5, ax, ay, side * 0.11, fat * build.leg); this.#set('shin', i * 2 + k);
        local.makeRotationZ(dip); local.setPosition(ax, ay, side * 0.112); this.#set('foot', i * 2 + k);
        const [gx, gy] = pose?.hands ?? GRIP, ox = sx - 0.02, oy = sy - 0.035;
        const [ex, ey] = joint(ox, oy, gx, gy, UPPER, FORE, -1);
        bone(local, ox, oy, side * (build.wide - (pose?.tuck ?? 0)) + sway, ex, ey, side * build.elbow + sway * 0.5, fat * build.arm); this.#set('upper', i * 2 + k);
        bone(local, ex, ey, side * build.elbow + sway * 0.5, gx, gy, side * 0.2, fat * build.arm); this.#set('fore', i * 2 + k);
      }
      col.set(r.color ?? 0xffffff); skin.set(body.skin ?? BODY.skin); acc.set(body.accent ?? BODY.accent);
      for (const name of [trunk, 'upper', 'fore', 'thigh', 'shin', 'foot']) this.#dress(name, name === trunk ? ti : i, col, body.design > 3 && ['thigh', 'shin', 'foot'].includes(name) ? 0 : body.design ?? 0); // grochy są tylko na koszulce
      acc.set(body.hair ?? BODY.hair); col.set(r.helmet ?? r.color ?? 0xffffff); this.#dress(head, hi, col, (body.eyes ?? 0) + (woman ? 0 : body.beard ?? 0) * 0.9);
      if (this.blob) { qA.setFromEuler(eul.set(0, -r.heading, 0)); qB.setFromEuler(eul.set(0, 0, r.pitch)); qA.multiply(qB); out.compose(pos.set(r.x, r.y - (r.up ?? 0) + 0.02, r.z), qA, one); this.blob.setMatrixAt(j, out); }
    }
    this.sets.forEach((set, k) => { for (const name in set) { const m = set[name]; m.count = name in some[k] ? some[k][name] : (BIKE.includes(name) ? bikes[k] : counts[k]) * PER[name]; m.visible = m.count > 0 && !(this.bare && !BIKE.includes(name)) && !(this.only && BIKE.includes(name)); if (k) m.castShadow = tight && name !== 'shades'; m.instanceMatrix.needsUpdate = true; } });
    if (this.own) for (const m of Object.values(this.own.set)) { m.visible = Boolean(own); m.instanceMatrix.needsUpdate = true; }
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
