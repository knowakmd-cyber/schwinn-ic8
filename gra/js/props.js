// Modele drzew, domów i innych ozdób, budowane w kodzie z prostych brył.
// Każdy model to jedna siatka z kolorami wierzchołków, więc cały rodzaj rysuje się jednym poleceniem.
// Nazwa z „^” to wersja z bliska, bez dopisku średnia, z „~” na daleki plan.

import * as THREE from 'three';
import { clamp, lerp, rng } from './util.js';

const V = new THREE.Vector3(), N = new THREE.Vector3(), M = new THREE.Matrix4(), E = new THREE.Euler(), Q = new THREE.Quaternion(), C = new THREE.Color();
const LEAF = -0.75; // liście prześwitują pod światło

/** Skleja bryły. extra = (barwienie egzemplarza, kołysanie, świecenie, połysk; ujemny połysk to liść). */
export class Builder {
  constructor(seed = 1) { this.p = []; this.n = []; this.c = []; this.e = []; this.r = rng(seed); }

  add(geo, color, { at = [0, 0, 0], rot = [0, 0, 0], scale = 1, soft = false, shade = [1, 1], span = null, tint = 0, sway = 0, glow = 0, gloss = 0, jitter = 0 } = {}) {
    const s = Array.isArray(scale) ? scale : [scale, scale, scale];
    M.compose(V.set(...at), Q.setFromEuler(E.set(...rot)), new THREE.Vector3(...s));
    let g = geo;
    if (jitter) {
      // Te same punkty dostają to samo przesunięcie, żeby bryła się nie rozpruła.
      g = geo.clone();
      const pos = g.attributes.position, moved = new Map();
      for (let i = 0; i < pos.count; i++) {
        const key = `${pos.getX(i).toFixed(3)},${pos.getY(i).toFixed(3)},${pos.getZ(i).toFixed(3)}`;
        if (!moved.has(key)) moved.set(key, [1, 2, 3].map(() => (this.r() - 0.5) * 2 * jitter));
        const d = moved.get(key);
        pos.setXYZ(i, pos.getX(i) + d[0], pos.getY(i) + d[1], pos.getZ(i) + d[2]);
      }
    }
    if (g.index) g = g.toNonIndexed();
    if (!soft) { g = g === geo ? g.clone() : g; g.computeVertexNormals(); }
    g.computeBoundingBox();
    const { min, max } = g.boundingBox, pos = g.attributes.position, nor = g.attributes.normal;
    const nm = new THREE.Matrix3().getNormalMatrix(M);
    C.set(color);
    const base = [C.r, C.g, C.b];
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i);
      if (soft === 'gladko') N.fromBufferAttribute(nor, i);
      // Miękkie światło: normalna od środka bryły.
      else if (soft) N.set(pos.getX(i) - (min.x + max.x) / 2, y - (min.y * 0.65 + max.y * 0.35), pos.getZ(i) - (min.z + max.z) / 2);
      else N.fromBufferAttribute(nor, i);
      N.applyMatrix3(nm).normalize();
      V.fromBufferAttribute(pos, i).applyMatrix4(M);
      // span: cieniowanie według wysokości w całym modelu, a nie w tej jednej bryle.
      const k = lerp(shade[0], shade[1], span ? clamp((V.y - span[0]) / (span[1] - span[0]), 0, 1) : (y - min.y) / (max.y - min.y || 1));
      this.p.push(V.x, V.y, V.z);
      this.n.push(N.x, N.y, N.z);
      this.c.push(base[0] * k, base[1] * k, base[2] * k);
      this.e.push(tint, sway > 5 ? sway : sway * Math.max(0, V.y), glow, gloss);
    }
    return this;
  }

  /** Jeden trójkąt zwrócony w stronę `out`. ks: jasność w każdym rogu, normal: światło (domyślnie płaskie). */
  face(pts, color, { out, ks = [1, 1, 1], normal = null, tint = 0, sway = 0, glow = 0, gloss = 0, both = false }) {
    let [a, b, c] = pts, [ka, kb, kc] = ks;
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], w = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    let n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
    if (out && n[0] * out[0] + n[1] * out[1] + n[2] * out[2] < 0) { [b, c] = [c, b]; [kb, kc] = [kc, kb]; n = n.map(v => -v); }
    const L = Math.hypot(...n) || 1; n = normal ?? n.map(v => v / L);
    C.set(color);
    const put = (list, ks2, nn) => list.forEach((p, i) => { this.p.push(...p); this.n.push(...nn); this.c.push(C.r * ks2[i], C.g * ks2[i], C.b * ks2[i]); this.e.push(tint, sway > 5 ? sway : sway * Math.max(0, p[1]), glow, gloss); });
    put([a, b, c], [ka, kb, kc], n);
    if (both) put([a, c, b], [ka, kc, kb], normal ?? n.map(v => -v));
    return this;
  }

  /** Powtarzające się wierzchołki są łączone, żeby karta graficzna liczyła je raz. */
  build() {
    const seen = new Map(), index = [], p = [], n = [], c = [], e = [], count = this.p.length / 3;
    for (let i = 0; i < count; i++) {
      const key = `${this.p.slice(i * 3, i * 3 + 3).map(v => v.toFixed(3))}|${this.n.slice(i * 3, i * 3 + 3).map(v => v.toFixed(2))}|${this.c.slice(i * 3, i * 3 + 3).map(v => v.toFixed(2))}|${this.e[i * 4 + 2]}|${this.e[i * 4 + 3]}`;
      let k = seen.get(key);
      if (k === undefined) { k = seen.size; seen.set(key, k); p.push(...this.p.slice(i * 3, i * 3 + 3)); n.push(...this.n.slice(i * 3, i * 3 + 3)); c.push(...this.c.slice(i * 3, i * 3 + 3)); e.push(...this.e.slice(i * 4, i * 4 + 4)); }
      index.push(k);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
    g.setAttribute('extra', new THREE.Float32BufferAttribute(e, 4));
    g.setIndex(index);
    g.computeBoundingSphere();
    return g;
  }
}

export const box = (x, y, z) => new THREE.BoxGeometry(x, y, z);
export const cyl = (a, b, h, n = 6, open = false) => new THREE.CylinderGeometry(a, b, h, n, 1, open);
export const cone = (r, h, n = 7, open = false) => new THREE.ConeGeometry(r, h, n, 1, open);
export const ball = (r, d = 1) => new THREE.IcosahedronGeometry(r, d);
const plane = (w, h) => new THREE.PlaneGeometry(w, h);

/** Walec od punktu do punktu, zwężany: r0 na początku, r1 na końcu. */
export function tube(b, a, c, r0, r1, color, { sides = 7, open = true, ...opt } = {}) {
  const dx = c[0] - a[0], dy = c[1] - a[1], dz = (c[2] ?? 0) - (a[2] ?? 0), L = Math.hypot(dx, dy, dz);
  const e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(dx / L, dy / L, dz / L)));
  return b.add(cyl(r1, r0, L, sides, open), color, { at: [(a[0] + c[0]) / 2, (a[1] + c[1]) / 2, ((a[2] ?? 0) + (c[2] ?? 0)) / 2], rot: [e.x, e.y, e.z], soft: 'gladko', ...opt });
}

/** Dach dwuspadowy: szerokość wzdłuż X, kalenica wzdłuż X. */
function roof(w, h, d) {
  const g = new THREE.BufferGeometry(), x = w / 2, z = d / 2;
  const v = [[-x, 0, z], [x, 0, z], [x, h, 0], [-x, h, 0], [x, 0, -z], [-x, 0, -z]];
  const f = [[0, 1, 2], [0, 2, 3], [4, 5, 3], [4, 3, 2], [1, 4, 2], [5, 0, 3], [0, 5, 4], [0, 4, 1]];
  g.setAttribute('position', new THREE.Float32BufferAttribute(f.flat().flatMap(i => v[i]), 3));
  g.computeVertexNormals();
  return g;
}

// ---------- rośliny ----------
const norm = v => { const L = Math.hypot(...v) || 1; return v.map(x => x / L); };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

/**
 * Korona: ciemny środek i setki kępek liści na wierzchu, oświetlone jak jedna bryła.
 * blobs: [x, y, z, promień, promień w pionie].
 */
function canopy(b, blobs, { leaves = 200, size = 0.45, light = [0.5, 1.16], sway = 0.02, core = 1, tint = 1, color = 0xffffff } = {}) {
  let lo = Infinity, hi = -Infinity, cx = 0, cz = 0, w = 0;
  for (const [x, y, z, r, ry = r] of blobs) { lo = Math.min(lo, y - ry); hi = Math.max(hi, y + ry); cx += x * r; cz += z * r; w += r; }
  const mid = [cx / w, lo + (hi - lo) * 0.38, cz / w], look = { tint, sway, gloss: LEAF };
  for (const [x, y, z, r, ry = r] of blobs) b.add(ball(1, core), color, { at: [x, y, z], scale: [r * 0.92, ry * 0.92, r * 0.92], soft: true, shade: [light[0] * 0.72, light[1] * 0.78], span: [lo, hi], jitter: 0.09, ...look });
  const area = blobs.map(q => q[3] * (q[4] ?? q[3])), sum = area.reduce((a, v) => a + v, 0);
  for (let made = 0, tries = 0; made < leaves && tries < leaves * 5; tries++) {
    let pick = b.r() * sum, i = 0;
    while (pick > area[i] && i < blobs.length - 1) pick -= area[i++];
    const [x, y, z, r, ry = r] = blobs[i], u = b.r() * 2 - 1, a = b.r() * 6.283, s = Math.sqrt(1 - u * u), d = [s * Math.cos(a), u, s * Math.sin(a)];
    if (u < -0.8) continue;
    const p = [x + d[0] * r, y + d[1] * ry, z + d[2] * r];
    if (blobs.some((o, k) => k !== i && ((p[0] - o[0]) / o[3]) ** 2 + ((p[1] - o[1]) / (o[4] ?? o[3])) ** 2 + ((p[2] - o[2]) / o[3]) ** 2 < 0.78)) continue;
    made++;
    const t1 = norm(cross(d, Math.abs(d[1]) > 0.95 ? [1, 0, 0] : [0, 1, 0])), t2 = cross(d, t1), turn = b.r() * 6.283, L = size * (0.7 + b.r() * 0.7);
    const e1 = t1.map((v, k) => v * Math.cos(turn) + t2[k] * Math.sin(turn)), e2 = t2.map((v, k) => v * Math.cos(turn) - t1[k] * Math.sin(turn));
    const at = (f, g, o) => p.map((v, k) => v + e1[k] * f * L + e2[k] * g * L + d[k] * o * L);
    const n = norm(norm(p.map((v, k) => v - mid[k])).map((v, k) => v * 0.6 + d[k] * 0.55 + (k === 1 ? 0.2 : 0)));
    const k = lerp(light[0], light[1], clamp((p[1] - lo) / (hi - lo), 0, 1)) * (0.86 + b.r() * 0.28);
    b.face([at(-0.55, -0.3, -0.12), at(0.55, -0.3, -0.12), at(0, 0.75, 0.42)], color, { out: d, normal: n, ks: [k * 0.86, k * 0.86, k * 1.14], ...look });
  }
  return b;
}
/** Piętro gałęzi świerka: gwiazda z opadającymi końcami. */
function tier(b, y, R, H, n, { droop = 0.35, turn = 0, color = 0xffffff, tint = 1, light = 1, under = true, sway = 0.006, tips = 1.2, heart = 0.55 }) {
  const ring = Array.from({ length: n * 2 }, (_, i) => { const outer = i % 2 === 0, a = turn + (i / (n * 2)) * 6.283, r = R * (outer ? 0.92 + b.r() * 0.16 : 0.6); return [Math.cos(a) * r, y - (outer ? droop : droop * 0.1), Math.sin(a) * r, outer]; });
  const top = [0, y + H, 0], core = [0, y + H * 0.3, 0], opt = { tint, sway, gloss: LEAF * 0.6 };
  ring.forEach((p, i) => {
    const q = ring[(i + 1) % ring.length], out = norm([p[0] + q[0], R * 0.9, p[2] + q[2]]), kp = (p[3] ? tips : 0.82) * light, kq = (q[3] ? tips : 0.82) * light;
    b.face([top, p.slice(0, 3), q.slice(0, 3)], color, { out, ks: [heart * light, kp, kq], normal: norm([out[0], out[1] * 0.75, out[2]]), ...opt });
    if (under) b.face([core, p.slice(0, 3), q.slice(0, 3)], color, { out: [0, -1, 0], ks: [0.25 * light, 0.42 * light, 0.42 * light], ...opt });
  });
  return b;
}
function spruceShape(b, { n, count, under, snow = false, color = 0xffffff, tint = 1 }) {
  tube(b, [0, 0, 0], [0, 1.9, 0], 0.24, 0.16, 0x5c4130, { sides: 6, shade: [0.7, 0.95] });
  for (let i = 0; i < count; i++) {
    const t = i / (count - 1), y = lerp(1.55, 6.9, t), R = lerp(1.95, 0.42, t ** 0.92), H = lerp(1.75, 1.25, t) * (5 / count) ** 0.4 * 1.15, opt = { turn: i * 1.31, droop: 0.42 - t * 0.2, light: 0.84 + t * 0.26, under, color, tint };
    if (!snow) tier(b, y, R, H, n, opt);
    else { tier(b, y, R, H, n, { ...opt, color: 0x2b5661, tint: 0 }); tier(b, y + 0.16, R * 0.86, H * 0.98, n, { ...opt, turn: opt.turn + 0.24, under: false, color: 0xf6f9ff, tint: 1, heart: 0.78, tips: 1.06, light: 0.94 + t * 0.1 }); }
  }
  return b;
}
/** Kępka źdźbeł: każde wygięte, u nasady w kolorze ziemi, na czubku jaśniejsze. */
function blades(b, n, h, color, tip, { spread = 0.4, tint = 0, width = 0.045, sway = 0.2 } = {}) {
  for (let i = 0; i < n; i++) {
    const a = b.r() * 6.283, x = (b.r() - 0.5) * spread * 2, z = (b.r() - 0.5) * spread * 2, hh = h * (0.6 + b.r() * 0.6), lean = hh * (0.2 + b.r() * 0.5), w = width * (0.8 + b.r() * 0.5);
    const dx = Math.cos(a), dz = Math.sin(a), sx = -dz * w, sz = dx * w, P = (f, y, k) => [x + dx * f + sx * k, y, z + dz * f + sz * k], c = i % 3 ? color : tip, o = { normal: [0, 1, 0], tint, sway, gloss: LEAF * 0.5 };
    const A = P(0, 0, -1), B = P(0, 0, 1), D = P(lean * 0.35, hh * 0.6, -0.72), F = P(lean * 0.35, hh * 0.6, 0.72), T = P(lean, hh, 0);
    b.face([A, B, D], c, { ks: [0.62, 0.62, 1], ...o }).face([B, F, D], c, { ks: [0.62, 1, 1], ...o }).face([D, F, T], c, { ks: [1, 1, 1.28], ...o });
  }
}
function flowers(petal, heart, stemColor, { n = 6, size = 0.1, h = 0.36 } = {}) {
  return b => {
    blades(b, 6, 0.32, stemColor, stemColor);
    for (let i = 0; i < n; i++) {
      const x = (b.r() - 0.5) * 0.9, z = (b.r() - 0.5) * 0.9, y = h * (0.75 + b.r() * 0.7), s = size * (0.8 + b.r() * 0.5), lx = (b.r() - 0.5) * 0.5, lz = (b.r() - 0.5) * 0.5, o = { normal: norm([lx, 1, lz]), sway: 0.18, gloss: LEAF };
      for (let k = 0; k < 5; k++) { const a = (k / 5) * 6.283, a2 = a + 1.25, P = q => [x + Math.cos(q) * s, y + s * 0.42 + (Math.cos(q) * lx + Math.sin(q) * lz) * -s * 0.6, z + Math.sin(q) * s]; b.face([[x, y, z], P(a), P(a2)], i % 5 === 4 ? heart : petal, { ks: [0.55, 1.1, 1.1], ...o }); }
      b.face([[x - 0.012, 0, z], [x + 0.012, 0, z], [x, y, z]], stemColor, { ks: [0.6, 0.6, 1], normal: [0, 1, 0], sway: 0.18 });
    }
  };
}
/** Liść palmy z listkami po obu stronach. */
function frond(b, x, y, a, L, lift, n) {
  const spine = t => [x + Math.cos(a) * L * t, y + lift * Math.sin(t * 2.1) - t * t * (0.9 + lift * 0.9), Math.sin(a) * L * t], side = [-Math.sin(a), 0, Math.cos(a)];
  for (let i = 0; i < n; i++) for (const s of [1, -1]) {
    const t0 = 0.08 + (i / n) * 0.86, t1 = t0 + 1.35 / n, p = spine(t0), q = spine(Math.min(1, t1)), w = Math.sin(Math.min(1, t0 + 0.22) * 2.6) * 0.62;
    const e = spine(Math.min(1.04, t1 + 0.16)); e[0] += side[0] * s * w; e[1] -= 0.24; e[2] += side[2] * s * w;
    b.face([p, q, e], 0xffffff, { out: [0, 1, 0], ks: [0.74, 0.9, 1.16], normal: norm([side[0] * s * 0.35 + Math.cos(a) * 0.3, 1, side[2] * s * 0.35 + Math.sin(a) * 0.3]), tint: 1, sway: 0.028, gloss: LEAF, both: true });
  }
}

const ROUND = [[0, 4.05, 0, 1.75, 1.45], [1.25, 3.4, 0.5, 1.2, 0.98], [-1.2, 3.6, -0.6, 1.22, 1.02], [0.15, 5.15, -0.1, 1.15, 0.95], [-0.45, 3.25, 1.15, 1.02, 0.84], [0.5, 3.3, -1.2, 0.95, 0.8]];
const POPLAR = [[0, 2.7, 0, 0.82, 1.5], [0.05, 4.9, 0, 1.02, 2.2], [0, 7.3, 0.03, 0.72, 1.9], [0, 9, 0, 0.36, 0.95]];
const BIRCH = [[0, 5.1, 0, 0.98, 1.15], [0.72, 4.25, 0.3, 0.72, 0.8], [-0.66, 3.95, -0.35, 0.7, 0.75], [0.1, 6.25, 0, 0.62, 0.85]];
const PINE = [[0, 5.45, 0, 1.75, 0.66], [1.45, 4.75, 0.4, 1.1, 0.46], [-1.25, 4.6, -0.5, 1.1, 0.46], [0.2, 6.05, -0.2, 1.1, 0.5]];
const BUSH = [[0, 0.5, 0, 0.8, 0.58], [0.72, 0.34, 0.22, 0.5, 0.42], [-0.6, 0.34, -0.3, 0.52, 0.4]];
const BARK = 0x6b4a32;

const roundTree = (leaves, size, core) => b => {
  tube(b, [0, 0, 0], [0.06, 2.9, 0], 0.27, 0.17, BARK, { shade: [0.75, 0.95] });
  for (const c of [[1.1, 3.4, 0.45], [-1.05, 3.5, -0.5], [-0.35, 3.2, 0.95]]) tube(b, [0.04, 2 + c[0] * 0.1, 0], c, 0.12, 0.05, BARK, { sides: 5, shade: [0.7, 0.8] });
  canopy(b, ROUND, { leaves, size, core });
};
const poplar = (leaves, size, core) => b => { tube(b, [0, 0, 0], [0, 1.9, 0], 0.2, 0.13, 0x6f5138, { sides: 6 }); canopy(b, POPLAR, { leaves, size, core, light: [0.55, 1.12] }); };
const birch = (leaves, size, core) => b => {
  tube(b, [0, 0, 0], [0.08, 4.6, 0], 0.15, 0.07, 0xf2efe8, { shade: [0.82, 1] }); tube(b, [0.02, 2.3, 0], [0.66, 4.2, 0.28], 0.06, 0.03, 0xe9e5dc, { sides: 5 }); tube(b, [0.02, 2, 0], [-0.6, 3.9, -0.33], 0.06, 0.03, 0xe9e5dc, { sides: 5 });
  for (const [y, a] of [[0.5, 0.4], [0.95, 2.4], [1.5, 4.1], [2.1, 1.1], [2.7, 3.2]]) b.add(box(0.13, 0.05, 0.1), 0x2f2c2a, { at: [Math.cos(a) * 0.085, y, Math.sin(a) * 0.085], rot: [0, -a, 0.2] });
  canopy(b, BIRCH, { leaves, size, core, sway: 0.03, light: [0.6, 1.14] });
};
const pine = (leaves, size, core) => b => {
  tube(b, [0, 0, 0], [0.12, 2.6, 0], 0.25, 0.19, 0x8a5a3c, { shade: [0.7, 0.95] }); tube(b, [0.12, 2.6, 0], [0, 5.2, 0], 0.18, 0.1, 0x9c6844, { shade: [0.9, 0.8] });
  tube(b, [0.08, 3.5, 0], [1.4, 4.6, 0.4], 0.09, 0.05, 0x9c6844, { sides: 5, shade: [0.85, 0.7] }); tube(b, [0.06, 3.3, 0], [-1.2, 4.5, -0.5], 0.09, 0.05, 0x9c6844, { sides: 5, shade: [0.85, 0.7] });
  canopy(b, PINE, { leaves, size, core, sway: 0.012, light: [0.42, 1.12] });
};
const palm = (n, fronds) => b => {
  let x = 0, y = 0;
  for (let i = 0; i < 7; i++) { const x2 = x + 0.035 * i, y2 = y + 0.86; tube(b, [x, y, 0], [x2, y2 + 0.04, 0], 0.19 - i * 0.013, 0.155 - i * 0.012, i % 2 ? 0xa37b52 : 0x8d6743, { sides: 7, shade: [0.78, 1.05] }); x = x2; y = y2; }
  for (let i = 0; i < fronds; i++) frond(b, x, y, (i / fronds) * 6.283 + (i % 2) * 0.2, 2.5 - (i % 3) * 0.25, i % 2 ? 0.95 : 0.35, n);
  for (const [cx, cz] of [[0.2, 0.12], [-0.15, -0.15], [-0.05, 0.2]]) b.add(ball(0.17, 1), 0x7a4a2c, { at: [x + cx, y - 0.18, cz], soft: true, gloss: 0.15 });
};
/** Kępa lasu na daleki plan: kilkanaście prostych drzew w jednym egzemplarzu. */
const grove = (kind, leafy) => b => {
  for (let i = 0; i < (kind === 'lisciasty' ? 11 : 17); i++) {
    const a = i * 2.4, d = 3 + Math.sqrt(i) * 3.6, x = Math.cos(a) * d + (b.r() - 0.5) * 2.5, z = Math.sin(a) * d + (b.r() - 0.5) * 2.5, s = 0.85 + b.r() * 0.6, k = 0.8 + b.r() * 0.36;
    if (kind === 'lisciasty') {
      const color = [0xffffff, 0xffe6c0, 0xe2f0c8, 0xffffff][i % 4], R = 2.3 * s, at = [[x, 3.7 * s, z, R, 2.2 * s], [x + (b.r() - 0.5) * 2, 5.1 * s, z + (b.r() - 0.5) * 2, R * 0.66, 1.5 * s]];
      if (!leafy) for (const [px, py, pz, r, ry] of [[x, 3.9 * s, z, R, 2.7 * s]]) b.add(ball(1, 1), color, { at: [px, py, pz], scale: [r, ry, r], soft: true, tint: 1, gloss: LEAF * 0.5, shade: [0.42 * k, 1.12 * k], span: [1.2 * s, 6.6 * s], jitter: 0.2 });
      else { tube(b, [x, -1, z], [x, 2.4 * s, z], 0.24, 0.18, BARK, { sides: 5 }); canopy(b, at, { leaves: 44, size: 1.05, core: 0, light: [0.45 * k, 1.16 * k], sway: 0.004, color }); }
    } else if (kind === 'iglasty') {
      b.add(cone(2 * s, 6 * s, 6, true), 0xffffff, { at: [x, 2.4 * s, z], rot: [0, i, 0], tint: 1, shade: [0.95 * k, 0.72 * k], soft: 'gladko' }).add(cone(1.4 * s, 5 * s, 6, true), 0xffffff, { at: [x, 5.6 * s, z], rot: [0, i + 1, 0], tint: 1, shade: [1.16 * k, 0.86 * k], soft: 'gladko' });
    } else {
      b.add(cone(2 * s, 6 * s, 6, true), 0x3d6672, { at: [x, 2.4 * s, z], rot: [0, i, 0], shade: [0.9 * k, 0.8 * k], soft: 'gladko' }).add(cone(1.65 * s, 5 * s, 6, true), 0xf2f6ff, { at: [x, 5.4 * s, z], rot: [0, i + 1, 0], tint: 1, shade: [0.8 * k, 1.05 * k], soft: 'gladko' });
    }
  }
};

// ---------- domy ----------
const walls = (b, w, h, d, color) => b.add(box(w, h, d), color, { at: [0, h / 2, 0], shade: [0.8, 1.04] });
const windowAt = (b, x, y, z, w, h, color, glow = 0, ry = 0) => b.add(plane(w, h), color, { at: [x, y, z], rot: [0, ry, 0], glow, gloss: glow ? 0 : 0.7 });
/** Okno z białą ramą i parapetem na ścianie od strony drogi (-Z) albo na szczycie. */
function framed(b, x, y, z, w, h, { ry = Math.PI, glass = 0x3f6079, glow = 0, frame = 0xffffff, shutter = 0 } = {}) {
  const s = Math.sin(ry), c = Math.cos(ry), at = (f, u, o) => [x + f * c + o * s, y + u, z - f * s + o * c];
  b.add(box(w + 0.24, h + 0.24, 0.08), frame, { at: at(0, 0, 0.02), rot: [0, ry, 0] });
  b.add(plane(w, h), glass, { at: at(0, 0, 0.075), rot: [0, ry, 0], glow, gloss: glow ? 0 : 0.8, shade: [0.75, 1.2] });
  b.add(box(0.07, h, 0.03), frame, { at: at(0, 0, 0.08), rot: [0, ry, 0] }).add(box(w, 0.07, 0.03), frame, { at: at(0, 0.1, 0.08), rot: [0, ry, 0] });
  if (shutter) for (const k of [-1, 1]) b.add(box(w * 0.46, h + 0.16, 0.07), shutter, { at: at(k * (w * 0.76 + 0.1), 0, 0.03), rot: [0, ry, 0] });
}
function chimney(b, x, y, z, h, color) { b.add(box(0.62, h, 0.62), color, { at: [x, y + h / 2, z], shade: [0.8, 1.05] }).add(box(0.78, 0.14, 0.78), 0x5b4a44, { at: [x, y + h, z] }); }
/** Dach z okapem, gąsiorem i rzędami dachówek zaznaczonymi cieniem. */
function tiles(b, w, h, d, y, color, x = 0) {
  b.add(roof(w, h, d), color, { at: [x, y, 0], shade: [0.8, 1.14] });
  b.add(box(w + 0.06, 0.16, 0.26), color, { at: [x, y + h, 0], shade: [0.7, 0.9] });
  for (const s of [1, -1]) for (let i = 1; i < 4; i++) { const t = i / 4; b.add(box(w + 0.02, 0.05, 0.1), color, { at: [x, y + h * t + 0.03, s * (d / 2) * (1 - t)], shade: [0.62, 0.74] }); }
}

const MODELS = {
  'roundTree^': roundTree(470, 0.42, 1),
  roundTree: roundTree(370, 0.43, 0),
  'poplar^': poplar(290, 0.36, 1),
  poplar: poplar(190, 0.42, 1),
  'birch^': birch(280, 0.31, 1),
  birch: birch(180, 0.35, 0),
  'pine^': pine(260, 0.42, 1),
  pine: pine(170, 0.48, 0),
  'spruce^'(b) { spruceShape(b, { n: 8, count: 8, under: true }); },
  spruce(b) { spruceShape(b, { n: 6, count: 5, under: false }); },
  'snowSpruce^'(b) { spruceShape(b, { n: 8, count: 7, under: true, snow: true }); },
  snowSpruce(b) { spruceShape(b, { n: 6, count: 5, under: false, snow: true }); },
  'palm^': palm(9, 11),
  palm: palm(5, 9),
  'bush^'(b) { canopy(b, BUSH, { leaves: 120, size: 0.27, sway: 0.03, light: [0.45, 1.14] }); },
  bush(b) { canopy(b, BUSH, { leaves: 64, size: 0.33, sway: 0.03, light: [0.45, 1.14], core: 0 }); },
  las: grove('lisciasty', true),
  'las~': grove('lisciasty', false),
  bor: grove('iglasty'),
  borZima: grove('zimowy'),

  grass(b) { blades(b, 17, 0.42, 0xe4e4e4, 0xffffff, { tint: 1 }); },
  dryGrass(b) { blades(b, 15, 0.52, 0xd9b069, 0xc99a55, { sway: 0.15 }); },
  poppy: flowers(0xe8322c, 0xf6c12e, 0x6ba23e, { n: 6, size: 0.105 }),
  bell: flowers(0x7a62d8, 0xf3f0ff, 0x5f9a43, { n: 7, size: 0.075, h: 0.3 }),
  daisy: flowers(0xffffff, 0xffe27a, 0x74a843, { n: 7, size: 0.075, h: 0.3 }),
  lavender(b) {
    blades(b, 7, 0.3, 0x7f9a5a, 0x8fa968);
    for (let i = 0; i < 13; i++) { const x = (b.r() - 0.5) * 0.85, z = (b.r() - 0.5) * 0.85, y = 0.34 + b.r() * 0.16; b.add(cone(0.045, 0.32, 4, true), 0x8c6bd6, { at: [x, y, z], shade: [0.8, 1.3], sway: 0.16, soft: true }); }
  },
  mushroom(b) {
    b.add(cyl(0.05, 0.07, 0.26, 7), 0xf5ecdc, { at: [0, 0.13, 0], soft: 'gladko' }).add(new THREE.SphereGeometry(0.2, 10, 5, 0, 6.3, 0, 1.6), 0xd4351f, { at: [0, 0.23, 0], scale: [1, 0.8, 1], soft: 'gladko', shade: [0.8, 1.1], gloss: 0.4 });
    for (const [x, z] of [[0.08, 0.06], [-0.09, 0.03], [0.01, -0.1], [0.02, 0.13]]) b.add(ball(0.028, 0), 0xffffff, { at: [x, 0.36 - (x * x + z * z) * 3, z] });
  },
  rock(b) {
    b.add(ball(0.8, 2), 0x9a9a98, { at: [0, 0.35, 0], scale: [1.2, 0.8, 1], jitter: 0.075, shade: [0.6, 1.16] }).add(ball(0.6, 1), 0xa3a29f, { at: [0.35, 0.5, -0.12], scale: [1, 0.85, 0.9], rot: [0.4, 1, 0.3], jitter: 0.12, shade: [0.6, 1.14] });
    b.add(ball(0.36, 1), 0x92918e, { at: [0.95, 0.14, 0.42], scale: [1.2, 0.8, 1], jitter: 0.09, shade: [0.62, 1.1] }).add(ball(0.24, 0), 0xa3a29e, { at: [-0.8, 0.1, 0.62], jitter: 0.06, shade: [0.7, 1.1] });
  },
  // Trzy słoneczniki zwrócone mniej więcej w jedną stronę.
  slonecznik(b) {
    for (const [x, z] of [[0, 0], [0.5, 0.3], [-0.4, 0.42]]) {
      const h = 1.15 + b.r() * 0.45, a = -1.57 + (b.r() - 0.5) * 1.1, f = norm([Math.cos(a), 0.4, Math.sin(a)]), t1 = norm(cross(f, [0, 1, 0])), t2 = cross(t1, f), o = { sway: 0.05, gloss: LEAF * 0.7 };
      const at = (r, q, d = 0) => [0, 1, 2].map(k => [x, h, z][k] + t1[k] * Math.cos(q) * r + t2[k] * Math.sin(q) * r + f[k] * d);
      b.face([[x - 0.025, 0, z], [x + 0.025, 0, z], [x, h, z]], 0x5f8f38, { ks: [0.55, 0.55, 1], normal: [0, 1, 0], ...o });
      for (const s of [-1, 1]) b.face([[x, h * 0.5, z], [x + s * 0.34, h * 0.62, z + 0.1], [x + s * 0.2, h * 0.42, z - 0.12]], 0x6da03e, { ks: [0.7, 1.05, 0.95], normal: [0, 1, 0], ...o });
      for (let i = 0; i < 8; i++) { const q = (i / 8) * 6.283; b.face([at(0.07, q - 0.75), at(0.07, q + 0.75), at(0.36, q + 0.05, 0.03)], 0xffc51e, { ks: [0.9, 0.9, 1.15], normal: norm([f[0], f[1] + 0.6, f[2]]), ...o }); }
      for (let i = 0; i < 5; i++) { const q = (i / 5) * 6.283; b.face([at(0, 0, 0.05), at(0.115, q, 0.04), at(0.115, q + 1.257, 0.04)], 0x6b3f1d, { ks: [0.8, 1.1, 1.1], normal: norm([f[0], f[1] + 0.6, f[2]]), ...o }); }
    }
  },
  tulipan(b) {
    blades(b, 8, 0.34, 0x6fae4a, 0x86c25c, { width: 0.06, sway: 0.12 });
    for (let i = 0; i < 9; i++) {
      const x = (b.r() - 0.5) * 0.9, z = (b.r() - 0.5) * 0.9, h = 0.34 + b.r() * 0.16, c = [0xff5f8f, 0xffd24a, 0xffffff, 0xf2385a][Math.floor(b.r() * 4)], o = { sway: 0.14, gloss: LEAF };
      for (let k = 0; k < 4; k++) { const a = k * 1.571 + i, a2 = a + 1.571; b.face([[x, h - 0.02, z], [x + Math.cos(a) * 0.085, h + 0.15, z + Math.sin(a) * 0.085], [x + Math.cos(a2) * 0.085, h + 0.15, z + Math.sin(a2) * 0.085]], c, { ks: [0.62, 1.1, 1.1], normal: norm([Math.cos(a + 0.78) * 0.5, 1, Math.sin(a + 0.78) * 0.5]), ...o }); }
      b.face([[x - 0.014, 0, z], [x + 0.014, 0, z], [x, h, z]], 0x6fae4a, { ks: [0.6, 0.6, 1], normal: [0, 1, 0], sway: 0.14 });
    }
  },
  // Ośmiometrowy rząd winorośli na palikach.
  winorosl(b) {
    for (const x of [-3.9, 0, 3.9]) b.add(cyl(0.045, 0.055, 1.75, 5), 0x8a6a48, { at: [x, 0.82, 0] });
    canopy(b, [-3.2, -1.6, 0, 1.6, 3.2].map((x, i) => [x, 1.08 + (i % 2) * 0.08, 0, 0.95, 0.5]), { leaves: 90, size: 0.34, core: 0, tint: 0, color: 0x7fae44, light: [0.5, 1.15], sway: 0.012 });
    for (let i = 0; i < b.p.length; i += 3) if (b.p[i + 1] > 0.3 && Math.abs(b.p[i + 2]) > 0.4) b.p[i + 2] *= 0.55; // żywopłot, nie kule
    for (let i = 0; i < 9; i++) b.add(cone(0.1, 0.26, 5), i % 2 ? 0x5a2d6e : 0x7a3f86, { at: [-3.6 + i * 0.9, 0.78, i % 3 ? -0.42 : 0.42], rot: [Math.PI, 0, 0], soft: true, gloss: 0.3 });
  },
  stodola(b) {
    b.add(box(11.4, 0.6, 7.4), 0x958c80, { at: [0, 0.1, 0] }); walls(b, 11, 4.2, 7, 0x9c5a38);
    for (let x = -5.2; x <= 5.3; x += 0.87) for (const z of [-3.53, 3.53]) b.add(box(0.07, 4.1, 0.05), 0x7d452a, { at: [x, 2.1, z] });
    for (const s of [1, -1]) b.face([[s * 5.51, 4.15, 3.5], [s * 5.51, 4.15, -3.5], [s * 5.51, 7.4, 0]], 0x8b4e30, { out: [s, 0, 0], ks: [0.85, 0.85, 1.1] });
    tiles(b, 12.4, 3.7, 8.4, 3.95, 0x6e5a4c);
    b.add(box(3.4, 3.3, 0.12), 0xf0e6d2, { at: [0, 1.75, -3.56] }).add(box(3, 2.9, 0.14), 0x6b3a22, { at: [0, 1.6, -3.6] });
    for (const s of [1, -1]) b.add(box(3.9, 0.16, 0.08), 0xf0e6d2, { at: [0, 1.6, -3.7], rot: [0, 0, s * 0.76] });
    for (const [x, y] of [[-3.8, 0.7], [-4.3, 0.7], [-4, 1.7]]) b.add(cyl(0.62, 0.62, 1, 12), 0xe0bd58, { at: [x, y, -4.3], rot: [Math.PI / 2, 0, 0] });
  },
  // Śmigło obraca się w shaderze: kołysanie 30 + wysokość piasty.
  turbina(b) {
    b.add(cyl(0.55, 1.05, 26, 12), 0xf4f6f7, { at: [0, 13, 0], soft: 'gladko', shade: [0.86, 1] }).add(box(1.3, 1.4, 3.6), 0xf4f6f7, { at: [0, 26.2, 0.5] });
    const spin = { sway: 56, soft: 'gladko' };
    b.add(ball(0.75, 1), 0xe9ecee, { at: [0, 26, -1.7], ...spin });
    for (let i = 0; i < 3; i++) { const a = i * 2.0944, d = [Math.sin(a), Math.cos(a)], n = [Math.cos(a), -Math.sin(a)], P = (r, w, z) => [d[0] * r + n[0] * w, 26 + d[1] * r + n[1] * w, -1.8 + z], o = { sway: 56, both: true }; b.face([P(0.4, -0.35, 0), P(3.2, 0.95, 0.1), P(12.5, 0.08, 0)], 0xfafbfc, o).face([P(0.4, -0.35, 0), P(12.5, 0.08, 0), P(12.4, -0.16, 0)], 0xe8ecee, o).face([P(0.4, -0.35, 0), P(0.4, 0.4, 0.1), P(3.2, 0.95, 0.1)], 0xf4f6f7, o); }
  },
  // Przydrożna kapliczka z kwiatami.
  kapliczka(b) {
    b.add(box(1.3, 0.35, 1.3), 0x9b9186, { at: [0, 0.1, 0] }).add(box(0.85, 2.1, 0.85), 0xfaf4e6, { at: [0, 1.2, 0], shade: [0.82, 1.04] }).add(box(0.5, 0.75, 0.06), 0x3f6f9c, { at: [0, 1.65, -0.42] }).add(ball(0.13, 1), 0xf2d9b8, { at: [0, 1.62, -0.44], scale: [0.8, 1.7, 0.6] });
    b.add(cone(0.85, 0.75, 4), 0xb5452f, { at: [0, 2.6, 0], rot: [0, Math.PI / 4, 0], shade: [0.8, 1.1] }).add(box(0.06, 0.55, 0.06), 0x3b3a38, { at: [0, 3.2, 0] }).add(box(0.32, 0.06, 0.06), 0x3b3a38, { at: [0, 3.28, 0] });
    for (const [x, c] of [[-0.45, 0xe04a5f], [-0.15, 0xffd24a], [0.15, 0xffffff], [0.45, 0xe04a5f]]) b.add(ball(0.13, 0), c, { at: [x, 0.42, -0.6], jitter: 0.03 }).add(cone(0.12, 0.22, 5), 0x5f9a43, { at: [x, 0.3, -0.6], rot: [Math.PI, 0, 0] });
  },
  klody(b) {
    for (const [z, y] of [[-0.62, 0.3], [0, 0.3], [0.62, 0.3], [-0.31, 0.83], [0.31, 0.83], [0, 1.36]]) { const r = 0.27 + b.r() * 0.05; b.add(cyl(r, r, 3.8, 10, true), 0x7a5438, { at: [(b.r() - 0.5) * 0.3, y, z], rot: [0, 0, Math.PI / 2], soft: 'gladko', shade: [0.85, 1.05] }); for (const s of [1, -1]) b.add(cyl(r, r, 0.02, 10), 0xe2bd85, { at: [s * 1.9 + (b.r() - 0.5) * 0.2, y, z], rot: [0, 0, Math.PI / 2] }); }
    for (const x of [-1.2, 1.2]) for (const s of [1, -1]) b.add(box(0.1, 1.2, 0.1), 0x6b4a32, { at: [x, 0.5, s * 1] });
  },
  radar(b) {
    b.add(cyl(0.05, 0.06, 2.6, 8), 0x9aa0a6, { at: [0, 1.3, 0] }).add(box(0.14, 1.5, 1.5), 0xf6f6f2, { at: [0, 2.9, 0] }).add(box(0.15, 1.3, 1.3), 0x16201c, { at: [-0.01, 2.9, 0] }).add(box(0.5, 0.04, 0.8), 0x24406b, { at: [0.1, 3.85, 0], rot: [0, 0, 0.4], gloss: 0.8 });
  },
  bale(b) { b.add(cyl(0.75, 0.75, 1.2, 16), 0xe6c35a, { at: [0, 0.72, 0], rot: [Math.PI / 2, 0, 0], shade: [0.85, 1.05] }).add(cyl(0.56, 0.56, 1.22, 14), 0xcfa642, { at: [0, 0.72, 0], rot: [Math.PI / 2, 0, 0] }).add(cyl(0.3, 0.3, 1.24, 12), 0xe0b852, { at: [0, 0.72, 0], rot: [Math.PI / 2, 0, 0] }); },
  sheep(b) {
    b.add(ball(0.5, 2), 0xf6f1e6, { at: [0, 0.8, 0], scale: [1.25, 0.95, 0.9], soft: true, shade: [0.62, 1.05], jitter: 0.045 });
    b.add(ball(0.2, 1), 0x3a3230, { at: [0.72, 0.98, 0], scale: [1.25, 1, 0.8], soft: true }).add(ball(0.19, 1), 0xf6f1e6, { at: [0.58, 1.12, 0], soft: true });
    for (const s of [1, -1]) b.add(ball(0.08, 0), 0x3a3230, { at: [0.6, 1.04, s * 0.2], scale: [0.7, 0.6, 1.5] });
    for (const [x, z] of [[0.35, 0.2], [0.35, -0.2], [-0.35, 0.2], [-0.35, -0.2]]) b.add(cyl(0.05, 0.04, 0.5, 5), 0x3a3230, { at: [x, 0.23, z] });
  },
  cow(b) {
    b.add(ball(0.62, 1), 0xf7f3ea, { at: [0, 1.12, 0], scale: [1.55, 0.88, 0.82], soft: true, shade: [0.7, 1.05] });
    for (const [x, y, z, s] of [[0.3, 1.25, 0.4, 0.3], [-0.45, 1.2, 0.36, 0.34], [-0.2, 1.35, -0.38, 0.34], [0.5, 1.15, -0.38, 0.26]]) b.add(ball(s, 1), 0x4a332a, { at: [x, y, z], scale: [1.1, 0.8, 0.42], soft: true });
    b.add(ball(0.26, 1), 0x4a332a, { at: [1.12, 1.42, 0], scale: [1.35, 0.9, 0.8], soft: true }).add(ball(0.13, 1), 0xe9b6a4, { at: [1.42, 1.34, 0], soft: true });
    for (const s of [1, -1]) b.add(cone(0.04, 0.2, 5), 0xe8dfc8, { at: [1, 1.7, s * 0.14] }).add(ball(0.1, 0), 0x4a332a, { at: [0.94, 1.5, s * 0.27], scale: [0.6, 0.6, 1.5] });
    for (const [x, z] of [[0.6, 0.26], [0.6, -0.26], [-0.62, 0.26], [-0.62, -0.26]]) b.add(cyl(0.09, 0.07, 0.8, 6), 0xf0ebe0, { at: [x, 0.4, z], shade: [0.55, 1] });
  },
  fence(b) {
    for (const x of [-1.6, 0, 1.6]) b.add(box(0.13, 1.12, 0.13), 0x9a7550, { at: [x, 0.5, 0], rot: [0, 0, (b.r() - 0.5) * 0.07], shade: [0.7, 1.12] });
    for (const y of [0.42, 0.84]) b.add(box(4.2, 0.13, 0.06), 0xb58d62, { at: [0, y, 0.08], rot: [0, 0, (b.r() - 0.5) * 0.02], shade: [0.8, 1.1] });
  },
  // Stalowa bariera przy zakrętach i stromych zboczach.
  rail(b) {
    for (const x of [-1, 1]) b.add(box(0.1, 0.95, 0.12), 0x8d949a, { at: [x, 0.3, 0.12] });
    for (const [y, k] of [[0.72, 1.1], [0.6, 0.72], [0.48, 1.02]]) b.add(box(4.1, 0.13, k > 1 ? 0.09 : 0.05), 0xc4cbd1, { at: [0, y, 0], shade: [k * 0.85, k], gloss: 0.5 });
  },
  // Biały słupek z czerwonym pasem, jak przy polskich drogach.
  post(b) { b.add(box(0.1, 0.95, 0.14), 0xf6f6f2, { at: [0, 0.47, 0], shade: [0.75, 1.05] }).add(box(0.105, 0.16, 0.145), 0xd7263d, { at: [0, 0.74, 0], glow: 0.25 }); },
  /** Tablica „ostry zakręt”: biało-czerwone strzałki. */
  bend(b) {
    b.add(box(2.4, 0.62, 0.06), 0xffffff, { at: [0, 1.15, 0] }).add(box(2.5, 0.72, 0.04), 0x5b6268, { at: [0, 1.15, 0] });
    for (const x of [-0.9, 0.9]) b.add(cyl(0.035, 0.035, 0.95, 6), 0x9aa0a6, { at: [x, 0.36, 0] });
    // Strzałki po obu stronach celują w tę samą stronę modelu, więc obrócona tablica pokazuje zakręt w prawo.
    for (const f of [-1, 1]) for (const x of [-0.78, -0.02, 0.74]) for (const s of [1, -1]) for (const t of [[[x - 0.2, 1.15 + s * 0.3], [x + 0.12, 1.15 + s * 0.3], [x + 0.36, 1.15]], [[x - 0.2, 1.15 + s * 0.3], [x + 0.36, 1.15], [x + 0.04, 1.15]]]) b.face(t.map(([a, c]) => [a, c, f * 0.036]), 0xd7263d, { out: [0, 0, f], glow: 0.15 });
  },
  house(b) {
    b.add(box(8.2, 0.5, 6.2), 0x9b9186, { at: [0, 0.1, 0], shade: [0.7, 0.95] }); walls(b, 8, 3.5, 6, 0xf7efe0);
    // Szczyty z desek
    for (const s of [1, -1]) b.face([[s * 4.01, 3.45, 3], [s * 4.01, 3.45, -3], [s * 4.01, 5.9, 0]], 0x9a6a44, { out: [s, 0, 0], ks: [0.85, 0.85, 1.1] });
    tiles(b, 9.2, 3, 7.4, 3.3, 0xc7452f); chimney(b, 2.4, 4.6, 0.8, 2, 0x9b5a45);
    for (const x of [-2.5, 2.5]) { framed(b, x, 1.95, -3, 1.1, 1.25, { shutter: 0x3f7a4c }); b.add(box(1.5, 0.22, 0.3), 0x8a5a3a, { at: [x, 1.12, -3.2] }).add(box(1.4, 0.2, 0.26), 0xe04a5f, { at: [x, 1.3, -3.2], jitter: 0.05 }); }
    b.add(box(1.4, 2.5, 0.1), 0xffffff, { at: [0, 1.4, -3.02] }).add(box(1.1, 2.25, 0.1), 0x7b4a2e, { at: [0, 1.3, -3.06], shade: [0.8, 1.1] }).add(box(1.8, 0.25, 0.8), 0xb5aca0, { at: [0, 0.2, -3.4] });
    tiles(b, 2.2, 0.6, 1.5, 2.95, 0xb03c28); // daszek nad drzwiami
    for (const s of [1, -1]) framed(b, s * 4, 1.95, 0, 1.2, 1.25, { ry: (s * Math.PI) / 2, shutter: 0x3f7a4c });
  },
  // Wiejski kościół z wieżą: dobry punkt na horyzoncie.
  church(b) {
    b.add(box(13, 6, 7), 0xf6f0e2, { at: [1.5, 3, 0], shade: [0.8, 1.04] }); tiles(b, 14, 4.4, 8.4, 5.9, 0x9d4a35, 1.5);
    b.add(box(4.4, 13, 4.4), 0xfaf5e8, { at: [-6, 6.5, 0], shade: [0.82, 1.05] }).add(box(4.8, 0.4, 4.8), 0xe2d8c2, { at: [-6, 13, 0] }).add(box(4.6, 0.3, 4.6), 0xe2d8c2, { at: [-6, 9, 0] });
    b.add(cone(3.5, 2.2, 4), 0x4d6f66, { at: [-6, 14.2, 0], rot: [0, Math.PI / 4, 0], shade: [1.1, 0.8] }).add(cone(1.7, 6, 8), 0x4d6f66, { at: [-6, 17.6, 0], shade: [0.85, 1.1] });
    b.add(box(0.14, 1.7, 0.14), 0xe0b03a, { at: [-6, 21.2, 0], gloss: 0.8 }).add(box(0.9, 0.14, 0.14), 0xe0b03a, { at: [-6, 21.4, 0], gloss: 0.8 });
    for (const z of [-3.5, 3.5]) for (const x of [-1.5, 1.8, 5.1]) framed(b, x, 3.2, z, 0.9, 2.5, { ry: z < 0 ? Math.PI : 0, glass: 0x35566f });
    for (const [z, ry] of [[-2.2, Math.PI], [2.2, 0]]) { b.add(cyl(0.95, 0.95, 0.1, 16), 0xffffff, { at: [-6, 11, z], rot: [Math.PI / 2, 0, 0] }); framed(b, -6, 7, z, 0.8, 1.6, { ry }); }
    b.add(box(0.1, 2.8, 1.8), 0x6b4429, { at: [-8.24, 1.4, 0] });
  },
  villa(b) {
    walls(b, 7, 3.6, 6, 0xffffff);
    b.add(box(4, 2.9, 4), 0xfdfaf2, { at: [-1, 5, 0], shade: [0.88, 1.03] });
    tiles(b, 8, 1.4, 7, 3.5, 0xe2764a); tiles(b, 4.9, 1.3, 4.9, 6.4, 0xd9683d, -1);
    for (const x of [-2.4, 2.4]) framed(b, x, 1.95, -3, 0.95, 1.4, { shutter: 0x2c79b8 });
    framed(b, -1, 5.3, -2, 0.95, 1.2, { shutter: 0x2c79b8 }); b.add(box(1.2, 2.4, 0.1), 0x2c79b8, { at: [0, 1.2, -3.04], shade: [0.8, 1.1] });
    for (const x of [-1.2, 1.2]) b.add(cyl(0.14, 0.16, 2.6, 8), 0xffffff, { at: [x, 1.3, -4.3] });
    b.add(box(3.2, 0.2, 1.8), 0xe2764a, { at: [0, 2.7, -3.8], rot: [-0.14, 0, 0] });
    b.add(ball(0.55, 1), 0xd84a86, { at: [2.9, 0.6, -3.6], jitter: 0.08, soft: true, shade: [0.6, 1.1] }).add(ball(0.42, 1), 0xe35f95, { at: [-3.1, 0.5, -3.6], jitter: 0.08, soft: true, shade: [0.6, 1.1] });
  },
  hut(b) {
    b.add(box(7.4, 0.9, 6), 0x8b8a86, { at: [0, 0.2, 0], jitter: 0.05, shade: [0.65, 1] });
    walls(b, 7, 2.9, 5.6, 0x8a5a3a);
    for (const y of [0.95, 1.4, 1.85, 2.3, 2.75]) b.add(box(7.1, 0.1, 5.7), 0x6b442c, { at: [0, y, 0] });
    for (const s of [1, -1]) b.face([[s * 3.52, 2.85, 2.8], [s * 3.52, 2.85, -2.8], [s * 3.52, 6.6, 0]], 0x7a4e32, { out: [s, 0, 0], ks: [0.85, 0.85, 1.1] });
    tiles(b, 8.6, 4.5, 7.6, 2.55, 0x4f3f38); chimney(b, 1.9, 5, 0.9, 2, 0x8f8a84);
    for (const x of [-2.1, 2.1]) framed(b, x, 1.75, -2.82, 1.05, 1.05, { glass: 0xffd98a, glow: 0.5, frame: 0xe9d9bb });
    b.add(box(1.1, 2.1, 0.1), 0x4a2c1b, { at: [0, 1.35, -2.86] });
    b.add(box(3.4, 0.12, 1), 0x7a4e32, { at: [0, 3.5, -3.1] }).add(box(3.4, 0.7, 0.08), 0x93633f, { at: [0, 3.85, -3.6] });
  },
  windmill(b) {
    b.add(cyl(1.5, 2.6, 8.5, 12), 0xf5efe2, { at: [0, 4.25, 0], shade: [0.78, 1.05], soft: 'gladko' }).add(cone(2, 2, 12), 0x7a4b34, { at: [0, 9.4, 0] }).add(cyl(2.7, 2.75, 0.6, 12), 0x9b9186, { at: [0, 0.2, 0] });
    b.add(cyl(0.18, 0.18, 1.2, 6), 0x6b4a32, { at: [0, 8.4, -1.9], rot: [Math.PI / 2, 0, 0] });
    for (let i = 0; i < 4; i++) { const a = 0.4 + (i * Math.PI) / 2, at = (r, o) => [Math.sin(a) * r + Math.cos(a) * o, 8.4 + Math.cos(a) * r - Math.sin(a) * o, -2.4]; b.add(box(0.14, 5.2, 0.12), 0x6b4a32, { at: at(2.8, 0), rot: [0, 0, -a], sway: 38.4 }).add(box(0.9, 4.2, 0.05), 0xefe4cd, { at: at(3.2, 0.5), rot: [0, 0, -a], sway: 38.4 }); }
    framed(b, 0, 5, -1.96, 0.7, 0.9); b.add(box(1.1, 2.2, 0.2), 0x6b4a32, { at: [0, 1.2, -2.38] });
  },
  lighthouse(b) {
    [0xffffff, 0xd7263d, 0xffffff, 0xd7263d, 0xffffff].forEach((c, i) => b.add(cyl(1.55 - i * 0.18, 1.73 - i * 0.18, 3, 16), c, { at: [0, 1.5 + i * 3, 0], soft: 'gladko', gloss: 0.15 }));
    b.add(cyl(1.25, 1.25, 0.25, 16), 0x333a40, { at: [0, 15.1, 0] }).add(cyl(0.65, 0.65, 1.4, 10), 0xffefad, { at: [0, 15.9, 0], glow: 0.9 }).add(cone(1.05, 1.1, 12), 0xd7263d, { at: [0, 17.1, 0] });
  },
  boat(b) {
    b.add(box(4.4, 0.7, 1.5), 0xffffff, { at: [0, 0.35, 0] }).add(cyl(0.05, 0.05, 6, 4), 0xddd3c0, { at: [0.2, 3.4, 0] });
    b.face([[0.35, 1, 0], [2.85, 1, 0], [0.35, 6, 0]], 0xfff6e4, { both: true }).face([[0, 1, 0], [-1.75, 1, 0], [0, 5.2, 0]], 0xf25c3b, { both: true });
  },
  cactus(b) {
    const s = { tint: 1, soft: 'gladko', shade: [0.6, 1.12] }, arm = (r, l, at, rot = [0, 0, 0]) => b.add(new THREE.CapsuleGeometry(r, l, 3, 9), 0xffffff, { at, rot, ...s });
    arm(0.34, 3.1, [0, 1.75, 0]); arm(0.2, 0.9, [0.85, 2.3, 0]); arm(0.18, 0.5, [0.5, 1.8, 0], [0, 0, 1.4]); arm(0.18, 0.7, [-0.78, 1.8, 0]); arm(0.16, 0.42, [-0.45, 1.4, 0], [0, 0, -1.4]);
    // Żebra
    for (let i = 0; i < 9; i++) { const a = (i / 9) * 6.283; b.add(box(0.05, 3.1, 0.05), 0xffffff, { at: [Math.cos(a) * 0.335, 1.75, Math.sin(a) * 0.335], rot: [0, -a, 0], tint: 1, shade: [0.75, 1.35] }); }
    for (const [x, y] of [[0, 3.72], [0.85, 3], [-0.78, 2.4]]) b.add(ball(0.13, 1), 0xff6f91, { at: [x, y, 0], jitter: 0.03 });
  },
  mesa(b) {
    [[17, 19.5, 5, 0xc0603a], [15.6, 17, 3.4, 0xdb7a4d], [15.2, 15.6, 2.6, 0xb9502f], [14.6, 15.2, 4, 0xd9764a], [14.2, 14.6, 1.6, 0xeba274], [13.6, 14.2, 5.4, 0xcc6038], [13, 13.6, 2.4, 0xe59a6a]].reduce((y, [a, c, h, color]) => {
      b.add(cyl(a, c, h, 15), color, { at: [0, y + h / 2, 0], scale: [1.35, 1, 1], jitter: 0.8, shade: [0.8, 1.08] }); return y + h * 0.96;
    }, -2);
    for (let i = 0; i < 9; i++) { const a = b.r() * 6.283; b.add(ball(1 + b.r() * 1.4, 0), 0xc9683f, { at: [Math.cos(a) * 25, 0.3, Math.sin(a) * 19], jitter: 0.3, shade: [0.7, 1.08] }); }
  },
  pillar(b) {
    [[1.5, 2.3, 2, 0xc0603a], [1.35, 1.5, 1.2, 0xe08a5c], [1.15, 1.35, 2.4, 0xd4703f], [1.75, 1.3, 1.5, 0xb9502f], [1.5, 1.75, 0.7, 0xeba274], [0.9, 1.5, 1.4, 0xd9764a]].reduce((y, [a, c, h, color]) => { b.add(cyl(a, c, h, 11), color, { at: [0, y + h / 2, 0], jitter: 0.17, shade: [0.78, 1.08] }); return y + h * 0.95; }, -0.4);
    for (let i = 0; i < 5; i++) { const a = b.r() * 6.283; b.add(ball(0.3 + b.r() * 0.35, 0), 0xc9683f, { at: [Math.cos(a) * 2.7, 0.1, Math.sin(a) * 2.7], jitter: 0.08, shade: [0.7, 1.05] }); }
  },
  snowman(b) {
    const s = { soft: true, shade: [0.75, 1.02] };
    b.add(ball(0.62, 2), 0xffffff, { at: [0, 0.55, 0], ...s }).add(ball(0.44, 2), 0xffffff, { at: [0, 1.4, 0], ...s }).add(ball(0.31, 2), 0xffffff, { at: [0, 2.02, 0], ...s });
    b.add(cone(0.06, 0.36, 6), 0xf28c28, { at: [0, 2.02, -0.42], rot: [-Math.PI / 2, 0, 0] }).add(cyl(0.24, 0.24, 0.36, 12), 0x23272b, { at: [0, 2.44, 0] }).add(cyl(0.4, 0.4, 0.05, 14), 0x23272b, { at: [0, 2.28, 0] });
    b.add(new THREE.TorusGeometry(0.3, 0.08, 6, 14), 0xd7263d, { at: [0, 1.76, 0], rot: [Math.PI / 2, 0, 0] }).add(box(0.16, 0.5, 0.06), 0xd7263d, { at: [0.16, 1.5, -0.4], rot: [0.2, 0, 0.1] });
    for (const x of [-0.1, 0.1]) b.add(ball(0.04, 0), 0x222222, { at: [x, 2.1, -0.28] });
    for (const y of [1.25, 1.45]) b.add(ball(0.045, 0), 0x222222, { at: [0, y, -0.42] });
    for (const x of [-1, 1]) tube(b, [x * 0.4, 1.45, 0], [x * 0.98, 1.85, 0], 0.03, 0.018, 0x5c4130, { sides: 5 });
  },
  lantern(b) { b.add(cyl(0.05, 0.08, 2.5, 8), 0x2e333c, { at: [0, 1.25, 0], soft: 'gladko' }).add(cyl(0.12, 0.16, 0.2, 8), 0x2e333c, { at: [0, 0.1, 0] }).add(box(0.36, 0.46, 0.36), 0xffc46b, { at: [0, 2.7, 0], glow: 1.1 }).add(cone(0.36, 0.26, 4), 0x2e333c, { at: [0, 3.05, 0], rot: [0, 0.78, 0] }).add(cone(0.34, 0.12, 4), 0xf4f8ff, { at: [0, 3.15, 0], rot: [0, 0.78, 0] }); },
  streetLamp(b) {
    b.add(cyl(0.06, 0.1, 6.2, 8), 0x454a6a, { at: [0, 3.1, 0], soft: 'gladko', gloss: 0.4 }); tube(b, [0, 6.1, 0], [0, 6.5, -1.2], 0.05, 0.04, 0x454a6a, { sides: 6 }); tube(b, [0, 6.5, -1.2], [0, 6.45, -2.1], 0.04, 0.04, 0x454a6a, { sides: 6 });
    b.add(box(0.34, 0.1, 0.95), 0x454a6a, { at: [0, 6.46, -1.9] }).add(box(0.3, 0.05, 0.85), 0xffe2b0, { at: [0, 6.39, -1.9], glow: 1.6 });
  },
  tower(b) { building(b, 9, 30, 8, [0x343a6b, 0x2c3160]); },
  block(b) { building(b, 11, 11, 7, [0x4a3a78, 0x3b3168]); b.add(box(11.2, 0.35, 0.25), 0xff3f9a, { at: [0, 3.2, -3.6], glow: 1.3 }); for (const [x, c] of [[-3.6, 0xffd27a], [0, 0x9fe8ff], [3.6, 0xffd27a]]) b.add(plane(2.8, 2.2), c, { at: [x, 1.4, -3.54], rot: [0, Math.PI, 0], glow: 0.9, shade: [1.2, 0.6] }); },
  neon(b) {
    b.add(cyl(0.07, 0.07, 3.4, 6), 0x555a80, { at: [0, 1.7, 0] }).add(box(1.8, 1.6, 0.05), 0x1a1636, { at: [0, 4.1, 0.05] });
    b.add(box(1.9, 0.12, 0.12), 0xffffff, { at: [0, 4.9, 0], tint: 1, glow: 1.5 }).add(box(1.9, 0.12, 0.12), 0xffffff, { at: [0, 3.3, 0], tint: 1, glow: 1.5 });
    for (const x of [-0.95, 0.95]) b.add(box(0.12, 1.7, 0.12), 0xffffff, { at: [x, 4.1, 0], tint: 1, glow: 1.5 });
    b.add(box(0.95, 0.16, 0.1), 0x8ff4ff, { at: [0, 4.35, 0], glow: 1.4 }).add(box(0.55, 0.16, 0.1), 0x8ff4ff, { at: [-0.2, 3.9, 0], glow: 1.4 });
  },
  pagoda(b) {
    b.add(box(8, 0.8, 8), 0xa59a90, { at: [0, 0, 0] });
    [[7, 5.6, 0], [5.4, 4.2, 3.4], [4, 3, 6.4]].forEach(([r, w, y]) => {
      b.add(box(w, 2.6, w), 0xb5342c, { at: [0, y + 1.3, 0], shade: [0.75, 1.05] }); b.add(cone(r * 0.78, 1.3, 4), 0x2d4650, { at: [0, y + 3.1, 0], rot: [0, Math.PI / 4, 0], shade: [1.15, 0.8] }).add(cone(r * 0.86, 0.35, 4), 0x3d5a64, { at: [0, y + 2.6, 0], rot: [0, Math.PI / 4, 0] });
      for (const ry of [0, 1, 2, 3]) { const a = (ry * Math.PI) / 2; windowAt(b, Math.sin(a) * (w / 2 + 0.02), y + 1.4, Math.cos(a) * (w / 2 + 0.02), w * 0.4, 1.3, 0xffe3ae, 0.35, a); }
    });
    b.add(cyl(0.08, 0.14, 2.4, 6), 0xe0b03a, { at: [0, 11, 0], gloss: 0.7 });
  },
  balloon(b) {
    // Pasy na przemian w kolorze balonu i białe
    const g = new THREE.SphereGeometry(4.6, 16, 10).toNonIndexed(), from = b.c.length;
    b.add(g, 0xffffff, { at: [0, 34, 0], scale: [1, 1.12, 1], tint: 1, soft: 'gladko', shade: [0.78, 1.05] });
    for (let i = 0; i < g.attributes.position.count; i += 3) { const x = [0, 1, 2].reduce((a, k) => a + g.attributes.position.getX(i + k), 0), z = [0, 1, 2].reduce((a, k) => a + g.attributes.position.getZ(i + k), 0); if (Math.floor(((Math.atan2(z, x) + Math.PI) / 6.2832) * 8) % 2) for (let k = 0; k < 3; k++) b.e[(from / 3 + i + k) * 4] = 0.12; }
    b.add(cyl(3.6, 1.1, 3.2, 16, true), 0xffd34d, { at: [0, 29.4, 0], soft: 'gladko' }).add(box(1.5, 1.1, 1.5), 0x8a5a34, { at: [0, 25.4, 0], shade: [0.7, 1.1] });
    for (const [x, z] of [[0.7, 0.7], [-0.7, 0.7], [0.7, -0.7], [-0.7, -0.7]]) b.add(cyl(0.03, 0.03, 2, 3), 0x5a4030, { at: [x, 26.8, z] });
  },
  // Kibic: skacze i macha (kołysanie od 10 w górę to podskok, a reszta to machanie rąk).
  fan(b) { person(b, { shirt: 0xffffff, trousers: 0x2f3d55, hair: 0x4a3324, arms: 'gora' }); },
  fan2(b) { person(b, { shirt: 0xffffff, trousers: 0x6d5a45, hair: 0xd8b04c, cap: 0xffffff, arms: 'flaga' }); },
  fan3(b) { person(b, { shirt: 0xffffff, trousers: 0x3b5a7a, hair: 0x23201e, arms: 'dzwonek', scale: 0.82 }); },
  coin(b) { b.add(cyl(0.32, 0.32, 0.07, 22), 0xffc81e, { rot: [Math.PI / 2, 0, 0], glow: 0.35, gloss: 0.8 }).add(cyl(0.21, 0.21, 0.09, 6), 0xffe88a, { rot: [Math.PI / 2, 0, 0], glow: 0.5, gloss: 0.8 }); },
};

function person(b, { shirt, trousers, hair, cap, arms, scale = 1 }) {
  const skin = 0xe3ab88, J = 10, s = { sway: J, soft: 'gladko' }, limb = (a, c, r0, r1, color, o = {}) => tube(b, a, c, r0, r1, color, { sides: 6, ...s, ...o });
  for (const k of [1, -1]) {
    limb([k * 0.1, 0.8, 0], [k * 0.13, 0.4, -0.02], 0.085, 0.066, trousers); limb([k * 0.13, 0.4, -0.02], [k * 0.13, 0.05, 0.02], 0.064, 0.05, trousers, { shade: [1, 0.85] });
    b.add(box(0.11, 0.08, 0.25), 0xf2f2f0, { at: [k * 0.13, 0.04, -0.05], sway: J });
  }
  b.add(new THREE.LatheGeometry([[0.001, 0.74], [0.155, 0.76], [0.15, 0.95], [0.175, 1.15], [0.19, 1.3], [0.13, 1.41], [0.06, 1.44]].map(([x, y]) => new THREE.Vector2(x, y)), 8), shirt, { scale: [1.12, 1, 0.72], tint: 1, shade: [0.72, 1.05], ...s });
  limb([0, 1.4, 0], [0, 1.52, 0], 0.052, 0.052, skin);
  b.add(ball(0.115, 1), skin, { at: [0, 1.62, 0], scale: [0.9, 1.1, 1], sway: J, soft: true });
  b.add(new THREE.SphereGeometry(0.128, 8, 5, 0, 6.3, 0, 1.75), hair, { at: [0, 1.645, 0.018], scale: [0.95, 1.05, 1.02], ...s });
  if (cap) b.add(new THREE.SphereGeometry(0.135, 8, 4, 0, 6.3, 0, 1.5), cap, { at: [0, 1.66, 0], tint: 1, ...s }).add(box(0.18, 0.02, 0.14), cap, { at: [0, 1.67, -0.17], tint: 1, sway: J });
  // Ręce: bark, łokieć, dłoń. Im wyżej dłoń, tym szerzej macha.
  const arm = (k, e, h, w) => { limb([k * 0.2, 1.33, 0], e, 0.056, 0.048, shirt, { tint: 1 }); limb(e, h, 0.042, 0.032, skin, { sway: J + w * 0.4 }); b.add(ball(0.045, 0), skin, { at: h, sway: J + w }); };
  if (arms === 'gora') { arm(1, [0.36, 1.52, -0.08], [0.3, 1.86, -0.12], 0.05); arm(-1, [-0.37, 1.5, -0.06], [-0.33, 1.84, -0.12], 0.05); }
  else if (arms === 'flaga') {
    arm(1, [0.36, 1.46, -0.12], [0.34, 1.76, -0.16], 0.03); arm(-1, [-0.3, 1.1, -0.04], [-0.24, 0.98, -0.2], 0);
    limb([0.34, 1.6, -0.16], [0.36, 2.55, -0.16], 0.014, 0.012, 0xe6dcc6, { sway: J + 0.05 });
    // Biało-czerwona flaga
    for (const [y, c] of [[2.37, 0xffffff], [2.19, 0xd7263d]]) b.add(box(0.62, 0.18, 0.012), c, { at: [0.68, y, -0.16], sway: J + 0.12 });
  } else { arm(1, [0.34, 1.2, -0.16], [0.24, 1.36, -0.34], 0.06); arm(-1, [-0.36, 1.5, -0.08], [-0.3, 1.82, -0.12], 0.05); b.add(cyl(0.05, 0.09, 0.13, 7), 0xe0b03a, { at: [0.24, 1.42, -0.36], sway: J + 0.07, gloss: 0.8 }); }
  if (scale !== 1) for (let i = 0; i < b.p.length; i++) b.p[i] *= scale;
}

// Uproszczone wersje na daleki plan. Ta sama wysokość i kolor, kilka razy mniej trójkątów.
const far = { tint: 1, soft: true, gloss: LEAF };
Object.assign(MODELS, {
  'roundTree~'(b) { b.add(cyl(0.2, 0.26, 2.6, 4, true), BARK, { at: [0, 1.3, 0] }).add(ball(2.25, 1), 0xffffff, { at: [0.05, 4, 0], scale: [1, 0.86, 1], shade: [0.5, 1.12], jitter: 0.2, ...far }); },
  'poplar~'(b) { b.add(ball(1, 1), 0xffffff, { at: [0, 5.3, 0], scale: [1.05, 4.6, 1.05], shade: [0.55, 1.12], jitter: 0.06, ...far }); },
  'birch~'(b) { b.add(cyl(0.1, 0.15, 4, 4, true), 0xf2efe8, { at: [0, 2, 0] }).add(ball(1.15, 1), 0xffffff, { at: [0, 4.9, 0], scale: [1.05, 1.45, 1.05], shade: [0.6, 1.1], jitter: 0.1, ...far }); },
  'spruce~'(b) { [[1.9, 3.6, 2.5], [1.35, 4.9, 5.2]].forEach(([r, h, y], i) => b.add(cone(r, h, 6, true), 0xffffff, { at: [0, y, 0], rot: [0, i, 0], shade: [1.1, 0.7 + i * 0.2], tint: 1 })); },
  'snowSpruce~'(b) { [[1.9, 3.6, 2.5], [1.35, 4.9, 5.2]].forEach(([r, h, y], i) => { b.add(cone(r, h, 6, true), 0x2b5661, { at: [0, y, 0], rot: [0, i, 0], shade: [0.9, 0.75] }); b.add(cone(r * 0.85, h * 0.86, 6, true), 0xf6f9ff, { at: [0, y + h * 0.13, 0], rot: [0, i + 0.4, 0], shade: [0.86, 1.05], tint: 1 }); }); },
  'pine~'(b) { b.add(cyl(0.16, 0.24, 4.6, 4, true), 0x8a5a3c, { at: [0, 2.3, 0] }).add(ball(2.1, 1), 0xffffff, { at: [0.1, 5.2, 0], scale: [1.2, 0.45, 1.1], shade: [0.45, 1.08], jitter: 0.12, ...far }); },
  'bush~'(b) { b.add(ball(0.85, 0), 0xffffff, { at: [0.1, 0.45, 0], scale: [1.25, 0.8, 1], shade: [0.5, 1.08], ...far }); },
  'palm~': palm(2, 7),
  'winorosl~'(b) { b.add(box(7.9, 1, 0.9), 0x7fae44, { at: [0, 1.05, 0], soft: true, shade: [0.5, 1.1], gloss: LEAF }); },
  'slonecznik~'(b) { for (const [x, z] of [[0, 0], [0.5, 0.3], [-0.4, 0.42]]) b.face([[x - 0.26, 1.15, z], [x + 0.26, 1.15, z], [x, 1.6, z - 0.1]], 0xffc51e, { normal: [0, 1, 0] }).face([[x - 0.12, 0, z], [x + 0.12, 0, z], [x, 1.3, z]], 0x5f8f38, { ks: [0.6, 0.6, 1], normal: [0, 1, 0] }); },
  'cow~'(b) { b.add(ball(0.62, 1), 0xf7f3ea, { at: [0, 1.12, 0], scale: [1.55, 0.88, 0.82], soft: true, shade: [0.7, 1.05] }).add(ball(0.4, 0), 0x4a332a, { at: [-0.3, 1.25, 0], scale: [1, 0.9, 1.25], soft: true }).add(ball(0.3, 0), 0x4a332a, { at: [1.15, 1.4, 0], soft: true }); for (const x of [0.6, -0.62]) b.add(box(0.12, 0.8, 0.5), 0xd8d2c6, { at: [x, 0.4, 0] }); },
  'rock~'(b) { b.add(ball(0.85, 0), 0x9a9a98, { at: [0, 0.35, 0], scale: [1.25, 0.8, 1], shade: [0.65, 1.1], jitter: 0.1 }); },
});

function building(b, w, h, d, [wall, side]) {
  b.add(box(w, h, d), wall, { at: [0, h / 2, 0], shade: [1.25, 0.8] }).add(box(w * 0.7, 1.6, d * 0.7), side, { at: [0, h + 0.8, 0] }).add(box(w + 0.3, 0.3, d + 0.3), side, { at: [0, h, 0], shade: [1.4, 1.4] });
  b.add(cyl(0.05, 0.08, 3.4, 4), 0x6a6f98, { at: [w * 0.2, h + 3, 0] }).add(ball(0.16, 0), 0xff4a5a, { at: [w * 0.2, h + 4.8, 0], glow: 1.6 });
  const warm = [0xffd27a, 0xffe6b0, 0x9fe8ff, 0xff9fd6];
  for (let y = 2.2; y < h - 1.4; y += 2.5) {
    for (const [z, ry, span] of [[-d / 2 - 0.03, Math.PI, w], [d / 2 + 0.03, 0, w]]) {
      for (let x = -span / 2 + 1; x < span / 2 - 0.6; x += 1.75) if (b.r() < 0.5) windowAt(b, x + 0.3, y, z, 1.1, 1.25, b.r.pick(warm), 0.75 + b.r() * 0.4, ry);
    }
    for (const s of [1, -1]) for (let z = -d / 2 + 1; z < d / 2 - 0.6; z += 1.75) if (b.r() < 0.45) windowAt(b, (s * w) / 2 + s * 0.03, y, z + 0.3, 1.1, 1.25, b.r.pick(warm), 0.75 + b.r() * 0.4, (s * Math.PI) / 2);
  }
}

const cache = new Map();
export function model(name) {
  if (!cache.has(name)) { const b = new Builder(name.length * 97 + name.charCodeAt(0)); MODELS[name](b); cache.set(name, b.build()); }
  return cache.get(name);
}
export const hasModel = name => name in MODELS;
/** Model na daną odległość: 0 z bliska, 1 średni, 2 daleki. Gdy wersji brakuje, zostaje zwykła. */
export const modelFor = (kind, level) => { const name = level === 0 ? `${kind}^` : level === 2 ? `${kind}~` : kind; return model(name in MODELS ? name : kind); };
