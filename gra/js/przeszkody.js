// Widok toru z przeszkodami: bidony, strzałki, skocznie, bele siana, pachołki i błoto. Zasady są w tor.js.

import * as THREE from 'three';
import { addModels, box, cone, cyl, model } from './props.js';
import { LANES } from './tor.js';

const PI = Math.PI, MOST = 14; // najwyżej tyle rzeczy jednego rodzaju widać naraz
const flat = pts => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pts.flat(), 3)); return g; };
addModels({
  bidon(b) {
    b.add(cyl(0.17, 0.17, 0.42, 14), 0x19b3c6, { at: [0, 0, 0], soft: 'gladko', shade: [0.8, 1.1], glow: 0.22, gloss: 0.7 }).add(cyl(0.172, 0.172, 0.13, 14), 0xffffff, { at: [0, -0.02, 0], soft: 'gladko', glow: 0.25, gloss: 0.6 })
      .add(cyl(0.11, 0.17, 0.09, 14), 0x19b3c6, { at: [0, 0.255, 0], soft: 'gladko', glow: 0.2, gloss: 0.6 }).add(cyl(0.12, 0.12, 0.08, 14), 0xd7263d, { at: [0, 0.33, 0], soft: 'gladko', glow: 0.2, gloss: 0.5 }).add(cyl(0.04, 0.055, 0.09, 10), 0xffffff, { at: [0, 0.41, 0], soft: 'gladko', glow: 0.2 });
  },
  strzalki(b) { for (const [x, c] of [[-1.05, 0xff8a00], [-0.1, 0xffb400], [0.85, 0xffe14a]]) for (const s of [-1, 1]) b.add(box(0.3, 0.05, 1.12), c, { at: [x, 0.05, s * 0.38], rot: [0, -s * 0.82, 0], glow: 0.75 }); },
  siano(b) {
    b.add(cyl(0.62, 0.62, 1.35, 22), 0xd8ae4c, { at: [0, 0.62, 0], rot: [PI / 2, 0, 0], soft: 'gladko', grain: 'siano', jitter: 0.012 });
    for (const z of [-0.36, 0, 0.36]) b.add(cyl(0.632, 0.632, 0.035, 22, true), 0x8c2f2a, { at: [0, 0.62, z], rot: [PI / 2, 0, 0], soft: 'gladko' });
    for (const s of [-1, 1]) for (const [r, c] of [[0.6, 0xe3bf66], [0.42, 0xc9993a], [0.24, 0xe3bf66]]) b.add(cyl(r, r, 0.02, 20), c, { at: [0, 0.62, s * (0.685 + (0.62 - r) * 0.02)], rot: [PI / 2, 0, 0] });
  },
  pacholki(b) { for (const [x, z] of [[0.1, -0.62], [-0.12, 0], [0.1, 0.62]]) b.add(box(0.42, 0.04, 0.42), 0x20262a, { at: [x, 0.03, z] }).add(cone(0.17, 0.72, 16), 0xff5a1f, { at: [x, 0.4, z], soft: 'gladko', glow: 0.18, gloss: 0.4 }).add(cyl(0.076, 0.112, 0.15, 16), 0xffffff, { at: [x, 0.41, z], soft: 'gladko', glow: 0.25, gloss: 0.3 }); },
  bloto(b) {
    const blot = (rx, rz, y, c, gloss, turn) => { const n = 22, at = i => { const a = (i / n) * 2 * PI, k = 0.82 + 0.2 * Math.sin(a * 3 + turn) + 0.09 * Math.sin(a * 5 + turn * 2); return [Math.cos(a) * rx * k, y, Math.sin(a) * rz * k]; }; for (let i = 0; i < n; i++) b.add(flat([[0, y, 0], at(i + 1), at(i)]), c, { gloss }); };
    blot(1.5, 1, 0.03, 0x86715a, 0.2, 0.4); blot(1.24, 0.82, 0.045, 0x4f3b28, 0.9, 1.5); blot(0.6, 0.38, 0.055, 0x9fb0b8, 1, 2.6);
  },
  skocznia(b) {
    const L = 2.4, H = 0.6, W = 0.92, F = (pts, c, o = {}) => b.add(flat(pts), c, o), quad = (p, q, r, s, c, o) => { F([p, q, r], c, o); F([p, r, s], c, o); };
    for (let i = 0; i < 8; i++) { const x0 = -L + (i / 8) * L, x1 = -L + ((i + 0.93) / 8) * L, y0 = ((x0 + L) / L) * H + 0.03, y1 = ((x1 + L) / L) * H + 0.03; quad([x0, y0, W], [x1, y1, W], [x1, y1, -W], [x0, y0, -W], i % 2 ? 0xd6a062 : 0xc08a4e, { shade: [0.95, 1.05] }); }
    for (const s of [-1, 1]) { const z = s * W, tri = [[-L, 0, z], [0, 0, z], [0, H + 0.02, z]]; F(s > 0 ? tri : [tri[0], tri[2], tri[1]], 0x8b5a32); b.add(box(0.07, 0.07, 0.07), 0xffffff, { at: [-0.05, H + 0.06, z] }); }
    quad([0, 0, W], [0, 0, -W], [0, H + 0.02, -W], [0, H + 0.02, W], 0x6e4526);
    for (const s of [-1, 1]) for (const k of [0, 1]) { const x = -1.75 + k * 0.85, y = q => ((q + L) / L) * H + 0.05, a = [x, y(x), s * 0.6], c = [x + 0.28, y(x + 0.28), s * 0.6], d = [x + 0.62, y(x + 0.62), 0], e = [x + 0.34, y(x + 0.34), 0]; if (s > 0) quad(a, c, d, e, 0xffffff, { glow: 0.35 }); else quad(a, e, d, c, 0xffffff, { glow: 0.35 }); }
  },
});
const KINDS = ['bidon', 'dukat', 'strzalki', 'siano', 'pacholki', 'bloto', 'skocznia'], LYING = new Set(['strzalki', 'bloto', 'skocznia']);
const M = new THREE.Matrix4(), P = new THREE.Vector3(), Q = new THREE.Quaternion(), E = new THREE.Euler(0, 0, 0, 'YXZ'), S = new THREE.Vector3();

export class CourseView {
  constructor(scene, material) {
    this.sets = Object.fromEntries(KINDS.map(k => {
      const m = new THREE.InstancedMesh(model(k === 'dukat' ? 'coin' : k), material, MOST);
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(MOST * 3).fill(1), 3); m.frustumCulled = false; m.count = 0; m.castShadow = !LYING.has(k) || k === 'skocznia'; m.receiveShadow = LYING.has(k); scene.add(m);
      return [k, m];
    }));
  }
  hide() { for (const m of Object.values(this.sets)) { m.count = 0; m.visible = false; } }
  update(ride, time, world) {
    const { course, route, me } = ride, n = Object.fromEntries(KINDS.map(k => [k, 0])), p = {};
    for (let i = Math.max(0, course.next - 6); i < course.items.length; i++) {
      const q = course.items[i]; if (q.s > me.s + 190) break; if (q.s < me.s - 14 || n[q.type] >= MOST) continue;
      const age = q.done ? course.time - q.done : -1, lying = LYING.has(q.type), good = q.type === 'bidon' || q.type === 'dukat'; if (good && age > 0.28) continue;
      route.at(q.s, p); let lane = world.lane(q.s, LANES[q.lane]), y = 0, turn = -p.heading, roll = 0, k = Math.min(1, (190 - (q.s - me.s)) / 25);
      if (good) { y = 0.85 + Math.sin(time * 3 + q.s) * 0.07; turn = time * 3 + q.s; if (age >= 0) { y += age * 4; k *= 1 - age / 0.28; } }
      // Potrącone bele i pachołki lecą na pobocze.
      else if (age >= 0 && !lying) { const t = Math.min(age, 1.1); lane += q.side * t * 4.2; y = Math.max(0, 3.1 * t - 4.2 * t * t); roll = t * 5.5; }
      P.set(p.x - Math.sin(p.heading) * lane, p.y + y, p.z + Math.cos(p.heading) * lane);
      Q.setFromEuler(E.set(roll * (q.side ?? 0), turn, good ? 0 : Math.atan(p.grade) + (lying ? 0 : roll * 0.4))); this.sets[q.type].setMatrixAt(n[q.type]++, M.compose(P, Q, S.setScalar(Math.max(k, 0.01))));
    }
    for (const k of KINDS) { const m = this.sets[k]; m.count = n[k]; m.visible = n[k] > 0; if (m.visible) m.instanceMatrix.needsUpdate = true; }
  }
}
