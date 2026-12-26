// Narzędzia prawdziwych miejsc: lekka siatka pisana wprost do tablic, stada jednakowych rzeczy i mapa przeszkód.

import * as THREE from 'three';
import { clamp } from './util.js';
import { modelFor } from './props.js';

/** Siatka z wierzchołkami w kilku bajtach zamiast kilkudziesięciu. rich: modele z fakturą (dom), bez tego ziemia z numerem nawierzchni. */
export class Sheet {
  constructor(rich) { this.rich = rich; this.n = 0; this.m = 0; this.P = new Float32Array(3072); this.B = new Uint8Array(8192); this.S = rich ? new Float32Array(3072) : null; this.I = new Uint32Array(6144); }
  /** a: połysk od 0 do 1 (ujemny to liście) albo numer nawierzchni. u, v, kind: miejsce w fakturze. */
  v(x, y, z, nx, ny, nz, c, a, u = 0, v = 0, kind = 0) {
    const i = this.n++; if (i * 3 + 3 > this.P.length) { this.P = grow(this.P); this.B = grow(this.B); if (this.S) this.S = grow(this.S); }
    this.P[i * 3] = x; this.P[i * 3 + 1] = y; this.P[i * 3 + 2] = z; const B = this.B, o = i * 8, L = 127 / (Math.hypot(nx, ny, nz) || 1);
    B[o] = nx * L; B[o + 1] = ny * L; B[o + 2] = nz * L; B[o + 3] = this.rich ? Math.round(clamp(a, 0, 1) * 255) : a; B[o + 4] = byte(c[0]); B[o + 5] = byte(c[1]); B[o + 6] = byte(c[2]);
    if (this.S) { this.S[i * 3] = u; this.S[i * 3 + 1] = v; this.S[i * 3 + 2] = kind; }
    return i;
  }
  tri(a, b, c) { if (this.m + 3 > this.I.length) this.I = grow(this.I); this.I[this.m++] = a; this.I[this.m++] = b; this.I[this.m++] = c; }
  quad(a, b, c, d) { this.tri(a, b, c); this.tri(a, c, d); }
  /** Prostokąt widziany od strony normalnej, rogi przeciwnie do zegara, zaczynając od lewego dolnego. */
  wall(A, B, C, D, nx, ny, nz, c, gloss, kind, u0, u1, v0, v1) { this.quad(this.v(...A, nx, ny, nz, c, gloss, u0, v0, kind), this.v(...B, nx, ny, nz, c, gloss, u1, v0, kind), this.v(...C, nx, ny, nz, c, gloss, u1, v1, kind), this.v(...D, nx, ny, nz, c, gloss, u0, v1, kind)); }
  /** Skrzynka ze środkiem w (x, y, z), bez spodu. */
  box(x, y, z, w, h, d, yaw, c, kind = 0, gloss = 0.05) {
    const cs = Math.cos(yaw), sn = Math.sin(yaw), at = (a, b, e) => [x + (a * w * cs + e * d * sn) / 2, y + (b * h) / 2, z + (-a * w * sn + e * d * cs) / 2], low = c.map(v => v * 0.82);
    for (const [px, pz, L, ax, az] of [[0, 1, w, 1, 0], [1, 0, d, 0, -1], [0, -1, w, -1, 0], [-1, 0, d, 0, 1]]) this.wall(at(px - ax, -1, pz - az), at(px + ax, -1, pz + az), at(px + ax, 1, pz + az), at(px - ax, 1, pz - az), px * cs + pz * sn, 0, -px * sn + pz * cs, px ? low : c, gloss, kind, 0, L, 1, 1 + h);
    this.wall(at(-1, 1, 1), at(1, 1, 1), at(1, 1, -1), at(-1, 1, -1), 0, 1, 0, c, gloss, kind, 0, w, 1, 1 + d);
  }
  mesh(material) {
    if (!this.m) return null; const g = new THREE.BufferGeometry(), { n } = this, raw = this.B.slice(0, n * 8), signed = new THREE.InterleavedBuffer(new Int8Array(raw.buffer), 8), plain = new THREE.InterleavedBuffer(raw, 8);
    g.setAttribute('position', new THREE.BufferAttribute(this.P.slice(0, n * 3), 3)); g.setAttribute('normal', new THREE.InterleavedBufferAttribute(signed, 3, 0, true)); g.setAttribute('color', new THREE.InterleavedBufferAttribute(plain, 3, 4, true));
    if (this.rich) {
      const e = new Uint8Array(n * 4); for (let i = 0; i < n; i++) e[i * 4 + 3] = raw[i * 8 + 3]; g.setAttribute('extra', new THREE.BufferAttribute(e, 4, true)); g.setAttribute('surf', new THREE.BufferAttribute(this.S.slice(0, n * 3), 3));
    } else g.setAttribute('layer', new THREE.InterleavedBufferAttribute(plain, 1, 3, false));
    g.setIndex(new THREE.BufferAttribute(n < 65536 ? new Uint16Array(this.I.subarray(0, this.m)) : this.I.slice(0, this.m), 1)); g.computeBoundingSphere();
    return new THREE.Mesh(g, material);
  }
}
const grow = a => { const b = new a.constructor(a.length * 2); b.set(a); return b; }, byte = v => (v <= 0 ? 0 : v >= 1 ? 255 : Math.round(v * 255));

const CELL = 40, M = new THREE.Matrix4(), Q = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), A = new THREE.Vector3(), S = new THREE.Vector3();
/**
 * Jeden rodzaj rzeczy w wielu egzemplarzach. Leżą w pamięci kratkami po 40 m, a do karty trafiają tylko te przed kamerą, każda w wersji zależnej od odległości.
 * list: [x, y, z, obrót, skala wszerz, skala wzwyż, kolor]. distant: najprostsza bryła na daleki plan.
 */
export class Herd {
  constructor(group, kind, list, { mats, tree = false, cast = tree, far = 0, distant = null }) {
    this.kind = kind; this.group = group; this.mats = mats; this.tree = tree; this.cast = cast; this.far = far; this.distant = distant;
    const key = q => Math.floor(q[2] / CELL) * 4096 + Math.floor(q[0] / CELL), all = list.map(q => [key(q), q]).sort((a, b) => a[0] - b[0]), n = this.n = all.length;
    this.matrix = new Float32Array(n * 16); this.color = new Float32Array(n * 3); this.cells = []; let last = null;
    all.forEach(([k, [x, y, z, yaw, sx, sy, c]], i) => {
      if (k !== last) { last = k; this.cells.push({ x: (Math.floor(x / CELL) + 0.5) * CELL, z: (Math.floor(z / CELL) + 0.5) * CELL, from: i, to: i }); } this.cells.at(-1).to = i + 1;
      M.compose(A.set(x, y, z), Q.setFromAxisAngle(UP, yaw), S.set(sx, sy, sx)).toArray(this.matrix, i * 16); this.color.set(c, i * 3);
    });
    this.levels = []; this.detail = -1;
  }
  /** Progi odległości: z bliska pełny model, dalej prostsze. */
  #plan(detail) {
    for (const l of this.levels) { l.mesh.removeFromParent(); l.mesh.dispose(); } this.detail = detail;
    const { far, tree, kind } = this, steps = tree ? (kind === 'bush' ? [[[1, 50, true], [2, 120]], [[1, 60, true], [2, 170]], [[0, 26, true], [1, 90], [2, 220]], [[0, 45, true], [1, 130], [2, 320]]] : [[[2, 90], [3, 520]], [[1, 36, true], [1, 66], [2, 140], [3, 580]], [[0, 34, true], [1, 100], [2, 215], [3, 720]], [[0, 62, true], [1, 190], [2, 420], [3, 820]]])[detail]
      : this.distant ? [[[2, 60], [3, far * 0.6]], [[1, 36, true], [2, 85], [3, far * 0.62]], [[0, 34, true], [1, 90], [2, 150], [3, far]], [[0, 60, true], [1, 170], [2, 260], [3, far * 1.3]]][detail] // auta
      : [[[2, far * 0.6]], [[1, 36, true], [2, far * 0.62]], [[0, 34, true], [1, 110], [2, far]], [[0, 60, true], [1, 170], [2, far * 1.3]]][detail];
    this.levels = steps.map(([level, upto, cast]) => {
      const m = new THREE.InstancedMesh(level === 3 ? this.distant : modelFor(kind, level), level === 0 && tree ? this.mats.tree : this.mats.prop, this.n); m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(this.n * 3), 3);
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.instanceColor.setUsage(THREE.DynamicDrawUsage); m.frustumCulled = false; m.castShadow = Boolean(cast && this.cast); m.receiveShadow = false; this.group.add(m); return { mesh: m, upto, n: 0 };
    });
  }
  fill(view) {
    if (this.detail !== view.detail) this.#plan(view.detail);
    const { levels, matrix, color } = this, end = levels.at(-1).upto; for (const l of levels) l.n = 0;
    const put = (l, from, to) => { l.mesh.instanceMatrix.array.set(matrix.subarray(from * 16, to * 16), l.n * 16); l.mesh.instanceColor.array.set(color.subarray(from * 3, to * 3), l.n * 3); l.n += to - from; };
    for (const c of this.cells) {
      const dx = c.x - view.x, dz = c.z - view.z, d = Math.hypot(dx, dz); if (d - 29 > end) continue;
      if (d > 75 && dx * view.dx + dz * view.dz < d * view.cos - 32) continue;
      const a = levels.findIndex(l => d - 29 < l.upto), b = levels.findIndex(l => d + 29 < l.upto);
      if (a === b) { put(levels[a], c.from, c.to); continue; }
      for (let i = c.from; i < c.to; i++) { const e = Math.hypot(matrix[i * 16 + 12] - view.x, matrix[i * 16 + 14] - view.z); for (const l of levels) if (e < l.upto) { put(l, i, i + 1); break; } }
    }
    for (const { mesh: m, n } of levels) { m.count = n; m.visible = n > 0; if (!n) continue; for (const [q, size] of [[m.instanceMatrix, 16], [m.instanceColor, 3]]) { q.clearUpdateRanges(); q.addUpdateRange(0, n * size); q.needsUpdate = true; } }
  }
  dispose() { for (const l of this.levels) { l.mesh.removeFromParent(); l.mesh.dispose(); } this.levels = []; this.detail = -1; }
}

/** Mapa kół, na które można wpaść, w kratkach po 4 m. */
export function solid() {
  const cells = new Map(), key = (i, j) => (i + 4096) * 8192 + j + 4096, at = v => Math.floor(v / 4);
  const around = (x, z, r, fn) => { for (let i = at(x - r); i <= at(x + r); i++) for (let j = at(z - r); j <= at(z + r); j++) { const c = cells.get(key(i, j)); if (c) for (const o of c) if (fn(o)) return true; } return false; };
  return {
    add(x, z, r) { const k = key(at(x), at(z)); if (!cells.has(k)) cells.set(k, []); cells.get(k).push([x, z, r]); },
    hit: (x, z, r) => around(x, z, r + 2.4, o => (o[0] - x) ** 2 + (o[1] - z) ** 2 < (o[2] + r) ** 2), around,
  };
}
