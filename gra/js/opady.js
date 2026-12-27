// Co spada z nieba i co widać w świetle: krople deszczu, płatki śniegu, bryzgi na jezdni, woda spod kół i smugi słońca.

import * as THREE from 'three';
import { clamp, rng } from './util.js';
import { shared } from './materials.js';

const FORWARD = 'vec3 ahead() { return -vec3(viewMatrix[0].z, viewMatrix[1].z, viewMatrix[2].z); }';

/** Prostokąty po cztery wierzchołki. `position` to ziarno w sześcianie 0 do 1, a `corner` to róg. */
function sheets(n, seed, extra) {
  const g = new THREE.BufferGeometry(), r = rng(seed), pos = [], corner = [], more = [], index = [];
  for (let i = 0; i < n; i++) {
    const p = [r(), r(), r()], q = extra?.(i, r) ?? [];
    for (const [x, y] of [[-1, 0], [1, 0], [1, 1], [-1, 1]]) { pos.push(...p); corner.push(x, y); more.push(...q); }
    const k = i * 4; index.push(k, k + 1, k + 2, k, k + 2, k + 3);
  }
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('corner', new THREE.Float32BufferAttribute(corner, 2)); if (more.length) g.setAttribute('kind', new THREE.Float32BufferAttribute(more, more.length / n / 4)); g.setIndex(index);
  return g;
}

/** Krople jako cienkie smugi ułożone wzdłuż ruchu względem kamery: im szybciej jedziesz, tym bardziej lecą w twarz. */
export class Rain {
  constructor(scene) {
    this.max = 2600; this.fall = new THREE.Vector3(-1.6, -9.5, 0.8);
    this.mesh = new THREE.Mesh(sheets(this.max, 11), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
      uniforms: { drift: { value: new THREE.Vector3() }, rel: { value: new THREE.Vector3(0, -9, 0) }, box: { value: new THREE.Vector3(26, 13, 26) }, color: { value: new THREE.Color(0xdfe9f2) }, alpha: { value: 0.4 }, uRes: shared.uRes },
      vertexShader: `attribute vec2 corner; uniform vec3 drift, rel, box; uniform vec2 uRes; varying vec2 q; varying float a;
        ${FORWARD}
        void main(){ vec3 mid = cameraPosition + ahead() * box.x * 0.38, p = mod(position * box + drift - mid, box) - box * 0.5;
          a = smoothstep(0.5, 0.34, max(abs(p.x) / box.x, abs(p.z) / box.z)); p += mid;
          vec3 to = p - cameraPosition; float d = length(to), wide = max(0.006, d * 1.5 / (projectionMatrix[1][1] * uRes.y)); a *= smoothstep(0.8, 2.6, d) * min(1.0, 0.5 + 0.004 / wide);
          p += normalize(cross(rel, to) + vec3(1e-5)) * wide * corner.x + rel * 0.045 * corner.y;
          q = corner; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }`,
      fragmentShader: `uniform vec3 color; uniform float alpha; varying vec2 q; varying float a;
        void main(){ gl_FragColor = vec4(color, a * alpha * (1.0 - abs(q.x)) * smoothstep(0.0, 0.5, q.y) * smoothstep(1.0, 0.8, q.y)); }`,
    }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 55; this.mesh.visible = false; scene.add(this.mesh);
  }
  /** level: siła deszczu 0 do 1, flow: prędkość kamery, share: jaka część kropli mieści się w mocy urządzenia. */
  update(dt, level, flow, share, color) {
    const { mesh, fall } = this, U = mesh.material.uniforms, D = U.drift.value, B = U.box.value; mesh.visible = level > 0.02; if (!mesh.visible) return;
    D.addScaledVector(fall, dt); D.set(D.x % B.x, D.y % B.y, D.z % B.z); U.rel.value.copy(fall).sub(flow); if (color !== undefined) U.color.value.set(color).convertLinearToSRGB();
    U.alpha.value = 0.42 + 0.23 * level; mesh.geometry.setDrawRange(0, Math.round(this.max * share * clamp(level, 0, 1)) * 6);
  }
}

/** Płatki śniegu. W lekkim śniegu kołyszą się i opadają, a w zamieci wiatr niesie je w poprzek drogi i rozmazuje w smugi. */
export class Snow {
  constructor(scene) {
    this.max = 5200; this.fall = new THREE.Vector3();
    this.mesh = new THREE.Mesh(sheets(this.max, 31, (i, r) => [0.55 + 1.1 * r() ** 2, r()]), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
      uniforms: { uTime: shared.uTime, uRes: shared.uRes, drift: { value: new THREE.Vector3() }, rel: { value: new THREE.Vector3(0, -1, 0) }, box: { value: new THREE.Vector3(30, 13, 30) }, sway: { value: 0.5 }, big: { value: 0.036 } },
      vertexShader: `attribute vec2 corner, kind; uniform vec3 drift, rel, box; uniform vec2 uRes; uniform float uTime, sway, big; varying vec2 q; varying float a;
        ${FORWARD}
        void main(){ vec3 mid = cameraPosition + ahead() * box.x * 0.36, p = position * box + drift + sway * vec3(sin(uTime * 1.1 + kind.y * 40.0), 0.4 * sin(uTime * 1.7 + kind.y * 71.0), cos(uTime * 0.9 + kind.y * 23.0)); p = mod(p - mid, box) - box * 0.5;
          a = smoothstep(0.5, 0.36, max(abs(p.x) / box.x, abs(p.z) / box.z)); p += mid;
          vec3 to = p - cameraPosition; float d = length(to), real = kind.x * big, size = max(real, d * 2.2 / (projectionMatrix[1][1] * uRes.y)); a *= smoothstep(0.7, 2.6, d) * min(1.0, 0.35 + 0.65 * real / size);
          vec3 eye = to / d, along = rel * 0.018; along -= eye * dot(along, eye); float run = length(along); vec3 u = run > 0.001 ? along / run : normalize(cross(eye, vec3(0.31, 0.2, 0.93)));
          q = vec2(corner.x, corner.y * 2.0 - 1.0); p += cross(u, eye) * size * q.x + u * (size + run * 0.5) * q.y; a /= 1.0 + run * 0.12 / size;
          gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }`,
      fragmentShader: 'varying vec2 q; varying float a; void main(){ gl_FragColor = vec4(1.0, 1.0, 1.0, a * smoothstep(1.0, 0.3, length(q))); }',
    }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 55; this.mesh.visible = false; scene.add(this.mesh);
  }
  /** level: siła opadu 0 do 1, flow: prędkość kamery, share: jaka część płatków mieści się w mocy urządzenia. */
  update(dt, level, flow, share) {
    const { mesh, fall } = this, U = mesh.material.uniforms, D = U.drift.value, B = U.box.value; mesh.visible = level > 0.02; if (!mesh.visible) return;
    const gale = clamp((level - 0.45) / 0.55, 0, 1); fall.set(-0.7 - 3.3 * gale, -1.5 - 1.3 * gale, 0.9 + 5.1 * gale); U.sway.value = 0.55 - 0.3 * gale; U.big.value = 0.036 + 0.012 * gale;
    D.addScaledVector(fall, dt); D.set(D.x % B.x, D.y % B.y, D.z % B.z); U.rel.value.copy(fall).sub(flow); mesh.geometry.setDrawRange(0, Math.round(this.max * share * clamp(level, 0, 1)) * 6);
  }
}

/** Drobne bryzgi: tam, gdzie krople uderzają w jezdnię, i woda, którą podrywają koła. */
export class Splash {
  constructor(scene) {
    const n = this.max = 200, g = new THREE.BufferGeometry(); this.next = 0; this.debt = 0; this.wake = 0; this.r = rng(23); this.live = 0;
    this.pos = new THREE.BufferAttribute(new Float32Array(n * 3), 3); this.vel = new THREE.BufferAttribute(new Float32Array(n * 3), 3); this.age = new THREE.BufferAttribute(new Float32Array(n * 3).fill(-9), 3);
    for (const a of [this.pos, this.vel, this.age]) a.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', this.pos); g.setAttribute('speed', this.vel); g.setAttribute('age', this.age);
    this.mesh = new THREE.Points(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { uTime: shared.uTime, uRes: shared.uRes, color: { value: new THREE.Color(0xe6eef4) } },
      vertexShader: `attribute vec3 speed, age; uniform float uTime; uniform vec2 uRes; varying float a;
        void main(){ float t = uTime - age.x, k = t / age.y; vec3 p = position + speed * t - vec3(0.0, 4.9 * t * t, 0.0);
          vec4 v = viewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * v; a = (1.0 - k) * smoothstep(0.6, 1.6, -v.z);
          gl_PointSize = clamp(age.z * (0.6 + k) * projectionMatrix[1][1] * uRes.y / -v.z, 1.0, 22.0); if (k < 0.0 || k > 1.0) gl_Position = vec4(2.0, 2.0, 2.0, 1.0); }`,
      fragmentShader: 'uniform vec3 color; varying float a; void main(){ float d = length(gl_PointCoord - 0.5) * 2.0; gl_FragColor = vec4(color, a * 0.5 * smoothstep(1.0, 0.2, d)); }',
    }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 54; this.mesh.visible = false; scene.add(this.mesh);
  }
  clear() { this.age.array.fill(-9); this.age.needsUpdate = true; this.live = -9; this.mesh.visible = false; }
  #put(time, x, y, z, vx, vy, vz, life, size) { const i = this.next = (this.next + 1) % this.max; this.pos.setXYZ(i, x, y, z); this.vel.setXYZ(i, vx, vy, vz); this.age.setXYZ(i, time, life, size); this.live = time + life; }
  /** route i s: którędy biegnie jezdnia. pose: kolarz. v: jego prędkość. wet: ile wody leży na drodze. */
  update(dt, time, { route, s, level, wet, pose, v }) {
    const { r } = this, before = this.next;
    this.debt = Math.min(8, this.debt + dt * 85 * level);
    while (this.debt > 1) { this.debt--; const p = route.at(clamp(s - 3 + 24 * r() ** 1.5, 0, route.length), P), w = r.range(-3.3, 3.3); this.#put(time, p.x - Math.sin(p.heading) * w, p.y + 0.03, p.z + Math.cos(p.heading) * w, r.range(-0.4, 0.4), r.range(0.7, 1.4), r.range(-0.4, 0.4), 0.22, 0.03); }
    this.wake = pose && v > 3 ? Math.min(6, this.wake + dt * wet * Math.min(v, 12) * 8) : 0;
    while (this.wake > 1) { this.wake--; const c = Math.cos(pose.heading), q = Math.sin(pose.heading), back = r() < 0.7 ? -0.62 : 0.42, side = r.range(-0.35, 0.35), on = v * r.range(0.25, 0.6); this.#put(time, pose.x + c * back, pose.y + 0.05, pose.z + q * back, c * on - q * side, r.range(0.9, 2.2) * Math.min(1, v / 8), q * on + c * side, r.range(0.25, 0.45), r.range(0.018, 0.036)); }
    if (this.next !== before) for (const a of [this.pos, this.vel, this.age]) a.needsUpdate = true;
    this.mesh.visible = this.live > time;
  }
}

/** Smugi słońca: szerokie, które padają między chmurami na dalekie pola, i wąskie w porannej mgle tuż obok drogi. */
export class Beams {
  constructor(scene) {
    this.mesh = new THREE.Mesh(sheets(24, 5, (i, r) => [i < 10 ? 1 : 0, r()]), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
      uniforms: { uSunDir: shared.uSunDir, uTime: shared.uTime, color: { value: new THREE.Color() }, far: { value: 0 }, near: { value: 0 } },
      vertexShader: `attribute vec2 corner, kind; uniform vec3 uSunDir; uniform float uTime, far, near; varying vec2 q; varying float a;
        ${FORWARD}
        void main(){ bool wide = kind.x > 0.5; vec2 box = wide ? vec2(860.0) : vec2(64.0); vec3 look = ahead(); vec2 mid = cameraPosition.xz + normalize(look.xz + 1e-4) * box.x * 0.4;
          vec2 g = mod(position.xz * box - mid, box) - box * 0.5; float edge = smoothstep(0.5, 0.38, max(abs(g.x), abs(g.y)) / box.x); g += mid;
          vec3 p = vec3(g.x, cameraPosition.y - (wide ? 34.0 : 4.0), g.y), to = p - cameraPosition; float d = length(to.xz);
          a = edge * (wide ? far * smoothstep(80.0, 190.0, d) : near * smoothstep(7.0, 15.0, d)) * (0.65 + 0.35 * sin(uTime * 0.23 + kind.y * 40.0)) * (0.4 + 0.6 * max(dot(normalize(vec3(to.x, 0.0, to.z)), uSunDir), 0.0));
          p += uSunDir * corner.y * (wide ? 420.0 : 30.0) + normalize(cross(uSunDir, to)) * corner.x * (wide ? 9.0 + 26.0 * kind.y : 0.35 + 1.1 * kind.y);
          q = corner; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); if (a < 0.004) gl_Position = vec4(2.0, 2.0, 2.0, 1.0); }`,
      fragmentShader: `uniform vec3 color; varying vec2 q; varying float a;
        void main(){ float k = 1.0 - abs(q.x); gl_FragColor = vec4(color * a * k * k * (3.0 - 2.0 * k) * smoothstep(0.0, 0.1, q.y) * smoothstep(1.0, 0.3, q.y), 1.0); }`,
    }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 53; this.mesh.visible = false; scene.add(this.mesh);
  }
  /** sun: barwa słońca, far i near: siła szerokich i wąskich smug. */
  update(sun, far, near) { const U = this.mesh.material.uniforms; U.color.value.copy(sun).convertLinearToSRGB(); U.far.value = far; U.near.value = near; this.mesh.visible = far > 0.01 || near > 0.01; }
}
const P = {};