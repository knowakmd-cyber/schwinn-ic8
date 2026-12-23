// Kolarze: jeden zestaw części dla całej stawki. Każda część rysuje się raz dla wszystkich,
// a nogi i ręce ustawia prosta kinematyka odwrotna na podstawie położenia korby.

import * as THREE from 'three';
import { clamp } from './util.js';
import { Builder, ball, box, cone, cyl, tube } from './props.js';
import { blobTexture } from './materials.js';

export const MAX_RIDERS = 14;
const R_WHEEL = 0.34, CRANK = 0.17, BB = [0, 0.28], REAR = [-0.42, 0.34], FRONT = [0.58, 0.34];
const THIGH = 0.45, SHIN = 0.45, UPPER = 0.3, FORE = 0.28;
const SKIN = 0xe8b391, DARK = 0x1d2124;

const make = fn => { const b = new Builder(3); fn(b); return b.build(); };

/** Bryła obrotowa wokół osi Y. pts: [promień, y] od dołu do góry. */
const turned = (pts, n) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), n);
/** Przemalowuje dodane przed chwilą trójkąty według położenia ich środka: [kolor, barwienie, połysk]. */
function repaint(b, from, fn) {
  const c = new THREE.Color();
  for (let i = from; i < b.p.length / 3; i += 3) {
    const mid = [0, 1, 2].map(k => (b.p[i * 3 + k] + b.p[i * 3 + 3 + k] + b.p[i * 3 + 6 + k]) / 3), hit = fn(...mid);
    if (!hit) continue;
    c.set(hit[0]);
    for (let v = i; v < i + 3; v++) { b.c[v * 3] = c.r; b.c[v * 3 + 1] = c.g; b.c[v * 3 + 2] = c.b; b.e[v * 4] = hit[1]; b.e[v * 4 + 3] = hit[2] ?? 0.06; }
  }
}

/** far: ta sama sylwetka z kilka razy mniejszą liczbą trójkątów, dla kolarzy daleko od kamery. */
function parts(far) {
  const n = v => (far ? Math.max(4, Math.round(v * 0.55)) : v), blob = (r, d) => ball(r, far ? Math.max(0, d - 1) : d);
  const paint = { tint: 1, gloss: 0.6, sides: far ? 4 : 7 }, black = { gloss: 0.12, sides: far ? 4 : 6 }, metal = { gloss: 0.7 };
  const frame = make(b => {
    const seat = [-0.15, 0.82], headT = [0.41, 0.87], headB = [0.45, 0.72];
    tube(b, headB, BB, 0.037, 0.034, 0xffffff, paint); tube(b, seat, headT, 0.021, 0.027, 0xffffff, paint); tube(b, seat, BB, 0.024, 0.028, 0xffffff, paint);
    tube(b, [-0.18, 0.96], seat, 0.016, 0.017, 0x23272b, black); tube(b, headT, headB, 0.031, 0.036, 0xffffff, paint);
    b.add(cyl(0.045, 0.045, 0.1, 10), 0x2a2e33, { at: [BB[0], BB[1], 0], rot: [Math.PI / 2, 0, 0], soft: 'gladko', ...metal });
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
      b.add(ball(0.03, 1), 0x1a1d20, { at: [0.61, 0.975, z], scale: [1.1, 1.5, 0.75], soft: true, gloss: 0.2 }); tube(b, [0.635, 0.985, z], [0.645, 0.86, z * 1.04], 0.007, 0.006, 0x30353a, { sides: 5, ...metal });
    }
    b.add(box(0.075, 0.012, 0.05), 0x111315, { at: [0.55, 0.975, 0], rot: [0, 0, 0.25], gloss: 0.5 }).add(box(0.05, 0.004, 0.036), 0x9fe8ff, { at: [0.549, 0.983, 0], rot: [0, 0, 0.25], glow: 0.7 });
    // Siodełko
    b.add(ball(1, 1), 0x1c1f22, { at: [-0.225, 0.972, 0], scale: [0.09, 0.026, 0.07], soft: true, gloss: 0.2 }).add(ball(1, 1), 0x1c1f22, { at: [-0.1, 0.972, 0], scale: [0.12, 0.022, 0.026], soft: true, gloss: 0.2 });
    // Bidony
    for (const [p, q, c, cap] of [[[0.12, 0.445], [0.225, 0.545], 0xf4f4f0, 0xd7263d], [[-0.032, 0.42], [-0.075, 0.57], 0x9fc4d8, 0x2a2e33]]) { tube(b, p, q, 0.035, 0.035, c, { sides: 9, gloss: 0.3 }); const e = [q[0] + (q[0] - p[0]) * 0.25, q[1] + (q[1] - p[1]) * 0.25]; tube(b, q, e, 0.03, 0.014, cap, { sides: 8 }); }
    // Napęd: łańcuch, kaseta, przerzutka
    tube(b, [0, 0.375, 0.05], [-0.42, 0.382, 0.045], 0.006, 0.006, 0x8b9197, { sides: 4, ...metal }); tube(b, [0, 0.185, 0.05], [-0.4, 0.262, 0.045], 0.006, 0.006, 0x8b9197, { sides: 4, ...metal });
    b.add(cyl(0.028, 0.046, 0.03, 12), 0x9aa1a8, { at: [REAR[0], REAR[1], 0.045], rot: [Math.PI / 2, 0, 0], ...metal }); tube(b, [-0.425, 0.31, 0.06], [-0.4, 0.235, 0.05], 0.014, 0.012, 0x23272b, { sides: 6 });
    b.add(ball(0.026, 1), 0xff3b30, { at: [-0.2, 0.88, 0], scale: [0.7, 1.5, 1], glow: 0.9, soft: true }); // tylna lampka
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
  // Tułów stoi wzdłuż Y: od bioder (0) do barków (0,55). Plecy są od strony -X.
  const torso = make(b => {
    const from = b.p.length / 3;
    b.add(turned([[0.001, -0.075], [0.1, -0.06], [0.145, -0.02], [0.156, 0.035], [0.15, 0.1], [0.147, 0.17], [0.15, 0.24], [0.158, 0.285], [0.17, 0.33], [0.18, 0.385], [0.184, 0.44], [0.172, 0.5], [0.13, 0.55], [0.07, 0.59], [0.056, 0.62], [0.001, 0.625]], n(14)), 0xffffff, { scale: [0.72, 1, 1.08], tint: 1, soft: 'gladko', gloss: 0.08 });
    repaint(b, from, (x, y, z) => (y < 0.03 ? [0x1b1e22, 0] : y > 0.245 && y < 0.285 ? [0xffffff, 0] : y > 0.285 && y < 0.33 ? [0x7a7a7a, 1] : y < 0.245 && Math.abs(z) > 0.125 ? [0x6e6e6e, 1] : y > 0.59 ? [0x7a7a7a, 1] : null));
    for (const z of [-0.062, 0, 0.062]) b.add(box(0.03, 0.12, 0.056), 0xe2e2e2, { at: [-0.108 + Math.abs(z) * 0.2, 0.1, z], rot: [0, z * 3, 0.04], tint: 1, shade: [0.75, 1.05] }); // kieszenie
    b.add(box(0.012, 0.03, 0.05), 0xf2c14a, { at: [-0.117, 0.165, 0.03], rot: [0, 0, 0.1] }); // baton w kieszeni
    for (const s of [1, -1]) b.add(blob(0.07, 1), 0xffffff, { at: [0.0, 0.495, s * 0.155], scale: [0.95, 0.95, 0.95], tint: 1, soft: true, gloss: 0.08 });
    b.add(cyl(0.048, 0.056, 0.11, 9), SKIN, { at: [0.01, 0.65, 0], soft: 'gladko' });
  });
  const head = make(b => {
    b.add(ball(0.09, 1), SKIN, { at: [0.008, -0.006, 0], scale: [1, 1.2, 0.86], soft: true, shade: [0.86, 1.05] }).add(blob(0.05, 1), SKIN, { at: [0.045, -0.07, 0], scale: [1, 0.8, 0.9], soft: true }).add(ball(0.016, 0), SKIN, { at: [0.1, -0.012, 0], soft: true });
    b.add(blob(0.088, 1), 0x3a2a20, { at: [-0.018, -0.008, 0], scale: [0.98, 1.05, 0.95], soft: true });
    for (const s of [1, -1]) { b.add(ball(0.02, 0), SKIN, { at: [0.0, -0.01, s * 0.08], soft: true }); tube(b, [0.03, 0.05, s * 0.088], [0.035, -0.1, s * 0.035], 0.004, 0.004, 0x1c1f22, { sides: 4 }); }
    // Okulary
    b.add(new THREE.CylinderGeometry(0.093, 0.09, 0.044, 12, 1, true, 0.35, 2.44), 0x15323f, { at: [0.012, 0.016, 0], scale: [1.05, 1, 0.98], soft: 'gladko', gloss: 1 });
    // Kask z otworami i wydłużonym tyłem
    const from = b.p.length / 3;
    b.add(new THREE.SphereGeometry(0.13, n(15), far ? 4 : 7, 0, 6.2832, 0, 1.75), 0xffffff, { at: [-0.012, 0.038, 0], scale: [1.18, 0.98, 0.86], tint: 1, soft: 'gladko', gloss: 0.55, shade: [0.8, 1.06] });
    repaint(b, from, (x, y, z) => (y < 0.03 ? [0x23272b, 0, 0.3] : null));
    b.add(blob(0.07, 1), 0xffffff, { at: [-0.115, 0.055, 0], scale: [1.15, 0.72, 1.05], tint: 1, soft: true, gloss: 0.5 });
    for (const [z, L] of [[0, 0.1], [0.045, 0.092], [-0.045, 0.092], [0.082, 0.07], [-0.082, 0.07]]) b.add(ball(1, 0), 0x15181b, { at: [0.01, 0.163 - z * z * 7.5, z], rot: [z * 9, 0, -0.04], scale: [L, 0.012, 0.0095], soft: true });
  });
  const thigh = make(b => {
    const from = b.p.length / 3;
    b.add(turned([[0.001, -THIGH - 0.05], [0.04, -THIGH - 0.035], [0.053, -THIGH], [0.052, -0.38], [0.062, -0.31], [0.07, -0.285], [0.0705, -0.265], [0.078, -0.18], [0.086, -0.08], [0.084, 0], [0.06, 0.06], [0.001, 0.08]], n(9)), SKIN, { soft: 'gladko', gloss: 0.05 });
    repaint(b, from, (x, y) => (y > -0.263 ? [0x1b1e22, 0, 0.1] : y > -0.285 ? [0xffffff, 1] : null));
  });
  const shin = make(b => {
    const from = b.p.length / 3;
    b.add(turned([[0.001, -SHIN - 0.02], [0.032, -SHIN], [0.034, -0.41], [0.0345, -0.375], [0.035, -0.352], [0.034, -0.33], [0.041, -0.26], [0.054, -0.17], [0.056, -0.11], [0.05, -0.05], [0.048, 0], [0.001, 0.04]], n(8)), SKIN, { soft: 'gladko', gloss: 0.05 });
    repaint(b, from, (x, y) => (y < -0.352 ? (y > -0.375 ? [0xffffff, 1] : [0xf6f6f4, 0]) : null));
    const y = -SHIN - 0.035;
    b.add(blob(1, 1), 0xf5f5f5, { at: [0.045, y, 0], scale: [0.132, 0.046, 0.045], soft: true, gloss: 0.35, shade: [0.78, 1.04] }).add(ball(0.045, 0), 0xf5f5f5, { at: [-0.02, y + 0.022, 0], scale: [1.25, 1, 0.92], soft: true, gloss: 0.3 });
    b.add(box(0.23, 0.014, 0.066), 0x20242a, { at: [0.045, y - 0.038, 0] }).add(cyl(0.013, 0.013, 0.012, 8), 0xd7263d, { at: [0.045, y + 0.04, 0], rot: [0.5, 0, 0] });
  });
  const upper = make(b => {
    const from = b.p.length / 3;
    b.add(turned([[0.001, -UPPER - 0.035], [0.034, -UPPER - 0.015], [0.037, -UPPER], [0.039, -0.24], [0.045, -0.205], [0.0495, -0.195], [0.05, -0.175], [0.053, -0.1], [0.06, -0.02], [0.045, 0.04], [0.001, 0.06]], n(8)), SKIN, { soft: 'gladko', gloss: 0.05 });
    repaint(b, from, (x, y) => (y > -0.173 ? [0xffffff, 1, 0.08] : y > -0.196 ? [0xffffff, 0] : null));
  });
  const fore = make(b => {
    b.add(turned([[0.001, -0.255], [0.024, -0.25], [0.026, -0.2], [0.034, -0.11], [0.038, -0.04], [0.036, 0], [0.001, 0.03]], n(7)), SKIN, { soft: 'gladko', gloss: 0.05 });
    b.add(cyl(0.028, 0.027, 0.03, 9), 0x24282c, { at: [0, -0.228, 0], soft: 'gladko' }).add(blob(0.04, 1), 0x24282c, { at: [0.004, -FORE, 0], scale: [1.15, 1.05, 0.78], soft: true }).add(ball(0.028, 0), SKIN, { at: [0.035, -FORE - 0.012, 0], scale: [1, 0.9, 1.25], soft: true });
  });
  return { frame, wheel, crank, torso, head, thigh, shin, upper, fore };
}

const PER = { frame: 1, wheel: 2, crank: 1, torso: 1, head: 1, thigh: 2, shin: 2, upper: 2, fore: 2 };
const root = new THREE.Matrix4(), local = new THREE.Matrix4(), out = new THREE.Matrix4();
const qA = new THREE.Quaternion(), qB = new THREE.Quaternion(), eul = new THREE.Euler(), pos = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
const col = new THREE.Color(), NEAR = 21;

/** Macierz kości: oś -Y biegnie od (ax,ay,az) do (bx,by,bz). */
function bone(m, ax, ay, az, bx, by, bz) {
  let yx = ax - bx, yy = ay - by, yz = az - bz;
  const L = Math.hypot(yx, yy, yz) || 1; yx /= L; yy /= L; yz /= L;
  // z ≈ w bok, x = y × z
  let xx = yy, xy = -yx, xz = 0;
  const lx = Math.hypot(xx, xy) || 1; xx /= lx; xy /= lx;
  const zx = xy * yz - xz * yy, zy = xz * yx - xx * yz, zz = xx * yy - xy * yx;
  m.set(xx, yx, zx, ax, xy, yy, zy, ay, xz, yz, zz, az, 0, 0, 0, 1);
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
    // Zestaw 0 jest dokładny i rzuca cień, zestaw 1 to ci dalej niż NEAR metrów od kamery.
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
      const m = set[name] = new THREE.InstancedMesh(geo, material, this.max * PER[name]);
      m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(this.max * PER[name] * 3).fill(1), 3);
      m.frustumCulled = false; m.castShadow = shadow; m.count = 0;
      scene.add(m);
    }
    return set;
  }
  #set(name, i) { out.multiplyMatrices(root, local); this.mesh[name].setMatrixAt(i, out); }

  /**
   * list: [{x,y,z,heading,pitch,lean,crank,wheel,stand,look,color,bike,helmet}]
   * Pozycja to punkt styku kół z drogą.
   */
  update(list, eye = null) {
    const n = Math.min(list.length, this.max), counts = this.sets.map(() => 0);
    for (let j = 0; j < n; j++) {
      const r = list[j], k = eye && this.sets[1] && Math.hypot(r.x - eye.x, r.z - eye.z) > NEAR ? 1 : 0, M = this.mesh = this.sets[k], i = counts[k]++, stand = r.stand ?? 0, phase = r.crank;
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
      const hx = -0.14 + stand * 0.2, hy = 1.0 + stand * 0.13 + bob, tilt = 0.88 - stand * 0.22;
      const sx = hx + Math.sin(tilt) * 0.52, sy = hy + Math.cos(tilt) * 0.52;
      local.makeRotationZ(-tilt); local.setPosition(hx, hy, sway); this.#set('torso', i);
      local.makeRotationFromEuler(eul.set(0, -(r.look ?? 0), -0.12)); local.setPosition(sx + 0.115, sy + 0.115, sway * 0.7); this.#set('head', i);

      for (let k = 0; k < 2; k++) {
        const side = k ? -1 : 1, a = phase + (k ? Math.PI : 0), z = side * 0.095;
        const px = BB[0] + Math.sin(a) * CRANK, py = BB[1] + Math.cos(a) * CRANK;
        const ax = px - 0.055, ay = py + 0.105 + Math.max(0, Math.sin(a + 2.4)) * 0.025;
        const [kx, ky] = joint(hx + 0.02, hy - 0.04, ax, ay, THIGH, SHIN, 1);
        bone(local, hx + 0.02, hy - 0.04, z + sway, kx, ky, z * 1.05 + sway * 0.5); this.#set('thigh', i * 2 + k);
        bone(local, kx, ky, z * 1.05 + sway * 0.5, ax, ay, side * 0.11); this.#set('shin', i * 2 + k);
        const gx = 0.6, gy = 1.0, ox = sx - 0.02, oy = sy - 0.035;
        const [ex, ey] = joint(ox, oy, gx, gy, UPPER, FORE, -1);
        bone(local, ox, oy, side * 0.185 + sway, ex, ey, side * 0.23 + sway * 0.5); this.#set('upper', i * 2 + k);
        bone(local, ex, ey, side * 0.23 + sway * 0.5, gx, gy, side * 0.2); this.#set('fore', i * 2 + k);
      }
      col.set(r.color ?? 0xffffff);
      M.torso.instanceColor.setXYZ(i, col.r, col.g, col.b);
      M.upper.instanceColor.setXYZ(i * 2, col.r, col.g, col.b); M.upper.instanceColor.setXYZ(i * 2 + 1, col.r, col.g, col.b);
      col.set(r.helmet ?? r.color ?? 0xffffff); M.head.instanceColor.setXYZ(i, col.r, col.g, col.b);
      col.set(r.bike ?? 0x30343a); M.frame.instanceColor.setXYZ(i, col.r, col.g, col.b);
      M.wheel.instanceColor.setXYZ(i * 2, col.r, col.g, col.b); M.wheel.instanceColor.setXYZ(i * 2 + 1, col.r, col.g, col.b);
      if (this.blob) { qA.setFromEuler(eul.set(0, -r.heading, 0)); qB.setFromEuler(eul.set(0, 0, r.pitch)); qA.multiply(qB); out.compose(pos.set(r.x, r.y + 0.02, r.z), qA, one); this.blob.setMatrixAt(j, out); }
    }
    this.sets.forEach((set, k) => { for (const name in set) { const m = set[name]; m.count = counts[k] * PER[name]; m.visible = counts[k] > 0; m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; } });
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
