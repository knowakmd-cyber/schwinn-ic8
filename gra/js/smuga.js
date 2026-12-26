// Smuga światła za rowerem specjalnym: wstęga na drodze i cienka zasłona nad nią, w barwach zorzy.

import * as THREE from 'three';
import { clamp } from './util.js';
import { DAWN, shared } from './materials.js';

const N = 34, STEP = 0.32, LONG = 10, BACK = 0.42; // próbki co STEP metrów, długość smugi i odległość tylnego koła od środka roweru

export class Trail {
  constructor(scene) {
    const g = new THREE.BufferGeometry(), idx = [], n = N + 1, side = [];
    this.at = new THREE.BufferAttribute(new Float32Array(n * 4 * 3), 3); this.age = new THREE.BufferAttribute(new Float32Array(n * 4), 1); this.at.setUsage(THREE.DynamicDrawUsage); this.age.setUsage(THREE.DynamicDrawUsage);
    // Cztery rzędy punktów: lewy i prawy brzeg wstęgi, dół i góra zasłony.
    for (let i = 0; i < n; i++) side.push(-1, 1, 0, 1);
    for (let i = 0; i < N; i++) for (const a of [i * 4, i * 4 + 2]) idx.push(a, a + 1, a + 4, a + 1, a + 5, a + 4);
    g.setAttribute('position', this.at); g.setAttribute('age', this.age); g.setAttribute('edge', new THREE.Float32BufferAttribute(side, 1)); g.setIndex(idx);
    this.power = { value: 0 };
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: { uTime: shared.uTime, power: this.power }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
      vertexShader: 'attribute float age, edge; varying float a, e, d; void main(){ a = age; e = edge; vec4 v = modelViewMatrix * vec4(position, 1.0); d = -v.z; gl_Position = projectionMatrix * v; }',
      fragmentShader: `uniform float uTime, power; varying float a, e, d;\n${DAWN}\nvoid main(){ float k = pow(max(1.0 - a, 0.0), 1.6) * (1.0 - e * e) * power * smoothstep(0.4, 1.4, d); gl_FragColor = vec4(dawn(vec2(a * 2.2, 0.3)) * 1.5 * k, 1.0);\n#include <colorspace_fragment>\n}`,
    }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 2; this.list = [];
    scene.add(this.mesh);
  }
  hide() { this.mesh.visible = false; this.list.length = 0; }
  /** pose: gdzie stoi rower, v: prędkość w m/s. */
  update(pose, v) {
    const x = pose.x - Math.cos(pose.heading) * BACK, z = pose.z - Math.sin(pose.heading) * BACK, y = pose.y - Math.sin(pose.pitch) * BACK, { list } = this, last = list[0];
    if (last && Math.hypot(x - last.x, z - last.z) > 6) list.length = 0;
    if (!list.length || Math.hypot(x - list[0].x, z - list[0].z) > STEP) { list.unshift({ x, y, z }); if (list.length > N) list.length = N; }
    this.mesh.visible = list.length > 2; this.power.value = clamp((v - 2) / 7, 0, 1);
    let far = 0, px = x, py = y, pz = z, sx = -Math.sin(pose.heading), sz = Math.cos(pose.heading);
    for (let i = 0; i <= N; i++) {
      const q = i ? list[Math.min(i - 1, list.length - 1)] : { x, y, z }, dx = px - q.x, dz = pz - q.z, d = Math.hypot(dx, dz);
      if (d > 0.05) { sx = -dz / d; sz = dx / d; }
      far += d; px = q.x; py = q.y; pz = q.z;
      const age = i > list.length ? 1 : Math.min(1, far / LONG), w = 0.07 + 0.1 * age, j = i * 4;
      this.at.setXYZ(j, px - sx * w, py + 0.03, pz - sz * w); this.at.setXYZ(j + 1, px + sx * w, py + 0.03, pz + sz * w);
      this.at.setXYZ(j + 2, px, py + 0.03, pz); this.at.setXYZ(j + 3, px, py + 0.42 - 0.2 * age, pz);
      for (let k = 0; k < 4; k++) this.age.setX(j + k, age);
    }
    this.at.needsUpdate = this.age.needsUpdate = true;
  }
}
