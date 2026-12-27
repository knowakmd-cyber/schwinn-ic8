// Fajerwerki nad nocnym miastem. Wszystkie iskry rysują się naraz, a ich lot liczy karta graficzna.

import * as THREE from 'three';
import { clamp, rng } from './util.js';
import { shared } from './materials.js';

const BURSTS = 14, SPARKS = 96, RISE = 1.15, LIFE = 3.4; // ile wybuchów naraz, ile iskier w każdym, ile sekund leci rakieta i świecą iskry
const HUES = [[1, 0.13, 0.1], [1, 0.6, 0.1], [0.16, 1, 0.34], [0.16, 0.5, 1], [0.72, 0.22, 1], [1, 0.22, 0.56], [1, 0.9, 0.7]];
/** Rodzaje: kula, pierścień, kula w dwóch barwach i wierzba, której iskry długo opadają. */
const KINDS = ['kula', 'kula', 'pierscien', 'dwie', 'wierzba'];

export class Fireworks {
  constructor(scene) {
    const g = new THREE.BufferGeometry(), r = rng(2027), dir = [], tag = [], corner = [], index = [];
    for (let b = 0; b < BURSTS; b++) for (let i = 0; i < SPARKS; i++) {
      // Punkty rozłożone równo na kuli, z odrobiną nieporządku.
      const y = 1 - (2 * (i + 0.5)) / SPARKS, a = i * 2.39996 + r.range(-0.12, 0.12), q = Math.sqrt(1 - y * y), k = (b * SPARKS + i) * 4;
      for (const [u, v] of [[-1, 0], [1, 0], [1, 1], [-1, 1]]) { dir.push(Math.cos(a) * q, y, Math.sin(a) * q); corner.push(u, v); }
      const luck = r(); for (let j = 0; j < 4; j++) tag.push(b, i / SPARKS, luck);
      index.push(k, k + 1, k + 2, k, k + 2, k + 3);
    }
    g.setAttribute('position', new THREE.Float32BufferAttribute(dir, 3)); g.setAttribute('tag', new THREE.Float32BufferAttribute(tag, 3)); g.setAttribute('corner', new THREE.Float32BufferAttribute(corner, 2)); g.setIndex(index);
    this.at = Array.from({ length: BURSTS }, () => new THREE.Vector4(0, 0, 0, -99)); this.hue = Array.from({ length: BURSTS }, () => new THREE.Vector3(1, 1, 1)); this.two = Array.from({ length: BURSTS }, () => new THREE.Vector3(1, 1, 1)); this.style = Array.from({ length: BURSTS }, () => new THREE.Vector4(20, 0, 0, 0));
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
      uniforms: { uTime: shared.uTime, uRes: shared.uRes, at: { value: this.at }, hue: { value: this.hue }, two: { value: this.two }, style: { value: this.style }, few: { value: 1 } },
      vertexShader: `attribute vec3 tag; attribute vec2 corner; uniform float uTime, few; uniform vec2 uRes; uniform vec4 at[${BURSTS}], style[${BURSTS}]; uniform vec3 hue[${BURSTS}], two[${BURSTS}]; varying vec2 q; varying vec3 c; varying float a;
        vec3 fly(vec3 d, vec4 s, float t) { float drag = s.y > 1.5 ? 1.15 : 1.7; return d * s.x * (1.0 - exp(-drag * t)) / drag - vec3(0.0, (s.y > 1.5 ? 2.6 : 1.5) * t * t * (1.0 - 0.12 * t), 0.0); }
        void main(){ int b = int(tag.x + 0.5); vec4 o = at[b], s = style[b]; float t = uTime - o.w - ${RISE.toFixed(2)}, luck = tag.z, size = 0.6; vec3 head, tail; c = hue[b]; a = 0.0;
          if (t < 0.0) { // rakieta: jedna smuga, która zwalnia ku górze
            float k = clamp(1.0 + t / ${RISE.toFixed(2)}, 0.0, 1.0), up = 1.0 - (1.0 - k) * (1.0 - k), low = max(0.0, k - 0.09); low = 1.0 - (1.0 - low) * (1.0 - low);
            head = o.xyz - vec3(0.0, (1.0 - up) * 62.0, 0.0); tail = o.xyz - vec3(0.0, (1.0 - low) * 62.0, 0.0); a = tag.y < 0.005 && k > 0.02 ? 0.5 * (1.0 - k * k) + 0.12 : 0.0; c = vec3(1.0, 0.78, 0.45);
          } else if (tag.y < few) {
            vec3 d = position; if (s.y > 0.5 && s.y < 1.5) { float w = tag.y * 6.28318 / few; vec3 n = normalize(vec3(s.z, 0.55, s.w)), e = normalize(cross(n, vec3(0.0, 1.0, 0.31))); d = e * cos(w) + cross(n, e) * sin(w); }
            float life = ${LIFE.toFixed(2)} * (s.y > 1.5 ? 1.0 : 0.62 + 0.24 * luck), k = t / life; d *= 0.9 + 0.2 * luck;
            head = o.xyz + fly(d, s, t); tail = o.xyz + fly(d, s, max(0.0, t - (s.y > 1.5 ? 0.34 : 0.14))); if (luck > 0.5) c = two[b];
            c = mix(vec3(1.0, 0.97, 0.9), c, smoothstep(0.0, 0.2, t)); a = (1.0 - smoothstep(0.45, 1.0, k)) * (0.75 + 0.7 * exp(-t * 6.0));
            a *= mix(1.0, 0.35 + 0.65 * step(0.45, fract(sin(floor(uTime * 16.0) * 12.9 + luck * 78.2 + tag.y * 37.7) * 43758.5)), smoothstep(0.45, 0.7, k)); // pod koniec iskry migoczą
          }
          vec4 h = viewMatrix * vec4(head, 1.0), l = viewMatrix * vec4(tail, 1.0); float d = max(1.0, -h.z), px = 2.0 / (projectionMatrix[1][1] * uRes.y); size = max(size, d * px * 1.25);
          vec2 run = h.xy - l.xy; float len = length(run); run = len > 1e-3 ? run / len : vec2(0.0, 1.0); q = vec2(corner.x, corner.y);
          vec4 p = mix(l, h, corner.y); p.xy += vec2(-run.y, run.x) * corner.x * size + run * (corner.y * 2.0 - 1.0) * size; gl_Position = projectionMatrix * p; if (a < 0.01 || h.z > -1.0) gl_Position = vec4(2.0, 2.0, 2.0, 1.0); }`,
      fragmentShader: 'varying vec2 q; varying vec3 c; varying float a; void main(){ float k = 1.0 - abs(q.x), w = smoothstep(0.0, 0.85, q.y) * smoothstep(1.0, 0.9, q.y); gl_FragColor = vec4(c * a * k * (0.4 + 1.5 * k * k) * w * 2.0, 1.0); }',
    }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 52; this.mesh.visible = false; scene.add(this.mesh);
    this.next = 0; this.wait = 0; this.r = rng(Date.now() & 0xffff); this.queue = []; this.light = 0; this.tint = new THREE.Vector3(1, 1, 1); this.until = -99; this.bang = null; // bang(odległość, rodzaj): dźwięk
  }
  clear() { for (const v of this.at) v.w = -99; this.queue.length = 0; this.light = 0; this.until = -99; this.mesh.visible = false; }
  /** Jeden wybuch w podanym miejscu, liczony od chwili, w której rusza rakieta. */
  fire(time, x, y, z, far) {
    const { r } = this, i = this.next = (this.next + 1) % BURSTS, kind = r.pick(KINDS), hue = kind === 'wierzba' ? [1, 0.66, 0.24] : r.pick(HUES), two = kind === 'dwie' ? r.pick(HUES.filter(h => h !== hue)) : hue, w = { kula: 0, dwie: 0, pierscien: 1, wierzba: 2 }[kind];
    this.at[i].set(x, y, z, time); this.hue[i].set(...hue); this.two[i].set(...two); this.style[i].set((kind === 'wierzba' ? 31 : 45) * r.range(0.85, 1.25), w, r.range(-1, 1), r.range(-1, 1));
    this.queue.push({ at: time + RISE, hue, far, kind }); this.until = time + RISE + LIFE; this.mesh.visible = true;
  }
  /** rate: wybuchy na sekundę, share: jaka część iskier mieści się w mocy urządzenia. ground(x, z): wysokość ziemi. Zwraca błysk od 0 do około 1. */
  update(dt, time, rate, camera, share) {
    if (dt > 0 && rate > 0) {
      this.wait -= dt * rate;
      if (this.wait <= 0) {
        // Przed kamerą, nad ulicą: na boki tylko trochę, żeby domy ich nie zasłoniły. Za metą lecą bliżej i wyżej.
        const { r } = this, grand = rate > 2; this.wait = r.range(0.45, 1.55); camera.getWorldDirection(D); const yaw = Math.atan2(D.z, D.x) + r.range(-0.17, 0.17), far = grand ? r.range(125, 200) : r.range(140, 230), { x, y, z } = camera.position;
        this.fire(time, x + Math.cos(yaw) * far, y + far * Math.tan((grand ? r.range(0.14, 0.42) : r.range(0.13, 0.27))), z + Math.sin(yaw) * far, far);
        if (rate > 0.15 && rate < 1 && r() < 0.5) this.wait = 0.25; // po drodze lubią strzelać parami
      }
    }
    while (this.queue.length && time >= this.queue[0].at) { const q = this.queue.shift(); this.light = Math.min(1.3, this.light + 0.75); this.tint.set(...q.hue); if (time - q.at < 0.5) this.bang?.(q.far, q.kind); }
    this.light *= Math.exp(-dt * 3.2); this.mesh.visible = time < this.until && time > this.until - 60; this.mesh.material.uniforms.few.value = clamp(share, 0.3, 1);
    return this.light;
  }
}
const D = new THREE.Vector3();
