// Klocki, z których powstają budowle Wielkiej Wyspy: ściany, pierścienie, belki, dachy, pomosty i piana na wodzie.
// Każdy pisze wprost do siatki (Sheet) we współrzędnych świata, więc duża budowla to jedno polecenie rysowania.

import * as THREE from 'three';
import { lerp } from './util.js';
import { GRAIN, shared } from './materials.js';

export const PI = Math.PI, TAU = PI * 2;
const C = new THREE.Color(); export const rgb = (hex, k = 1) => { C.set(hex); return [C.r * k, C.g * k, C.b * k]; };
export const CONCRETE = rgb(0xeee0ba), GLASS = [0.05, 0.062, 0.075], STONE = rgb(0xb9b0a0), STEEL = rgb(0x9aa3a8);
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], cross = (u, v) => [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], unit = v => { const l = Math.hypot(...v) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };

/** Układ lokalny: a wzdłuż osi, b w prawo od niej. yaw jest taki sam jak w Sheet.box. */
export const frame = (x, z, yaw) => { const c = Math.cos(yaw), s = Math.sin(yaw); return { x, z, yaw, at: (a, b) => [x + a * c + b * s, z - a * s + b * c], P: (a, y, b) => [x + a * c + b * s, y, z - a * s + b * c], dir: (a, b, y = 0) => [a * c + b * s, y, -a * s + b * c] }; };
/** Obrót osi, która biegnie od A do B. */
export const yawOf = (A, B) => -Math.atan2(B[1] - A[1], B[0] - A[0]);

/** Trójkąt albo czworokąt zwrócony w stronę out. */
export function face(S, P, out, c, { kind = 0, gloss = 0.04, uv = null, smooth = null } = {}) {
  let n = unit(cross(sub(P[1], P[0]), sub(P.at(-1), P[0]))); const back = n[0] * out[0] + n[1] * out[1] + n[2] * out[2] < 0; if (back) n = [-n[0], -n[1], -n[2]];
  const flat = Math.abs(n[1]) > 0.85, l = Math.hypot(n[0], n[2]) || 1, tx = n[2] / l, tz = -n[0] / l, id = P.map((p, i) => { const q = smooth ? smooth[i] : n, [u, v] = uv ? uv[i] : flat ? [p[0], p[2]] : [p[0] * tx + p[2] * tz, p[1]]; return S.v(p[0], p[1], p[2], q[0], q[1], q[2], c, gloss, u, v, kind); });
  for (let i = 2; i < id.length; i++) if (back) S.tri(id[0], id[i], id[i - 1]); else S.tri(id[0], id[i - 1], id[i]);
}
/** Ściana walca albo stożka, na całym obwodzie lub na łuku od a0 do a1. */
export function band(S, x, z, r0, r1, y0, y1, c, { a0 = 0, a1 = TAU, n = 24, kind = 0, gloss = 0.04, inward = false } = {}) {
  const k = inward ? -1 : 1, up = (r0 - r1) / (y1 - y0 || 1); let last = null;
  for (let i = 0; i <= n; i++) { const a = lerp(a0, a1, i / n), X = Math.cos(a), Z = Math.sin(a), w = a * Math.max(r0, r1), now = [S.v(x + X * r0, y0, z + Z * r0, X * k, up * k, Z * k, c, gloss, w, y0, kind), S.v(x + X * r1, y1, z + Z * r1, X * k, up * k, Z * k, c, gloss, w, y1, kind)]; if (last) { if (inward) S.quad(last[0], now[0], now[1], last[1]); else S.quad(now[0], last[0], last[1], now[1]); } last = now; }
}
/** Płaski albo pochyły pierścień: od promienia r0 na wysokości y0 do r1 na y1. down: widziany od spodu. */
export function ring(S, x, z, r0, r1, y0, y1, c, { a0 = 0, a1 = TAU, n = 24, kind = 0, gloss = 0.04, down = false } = {}) {
  const k = down ? -1 : 1, m = (y1 - y0) / (r1 - r0 || 1); let last = null;
  for (let i = 0; i <= n; i++) { const a = lerp(a0, a1, i / n), X = Math.cos(a), Z = Math.sin(a), now = [[r0, y0], [r1, y1]].map(([r, y]) => S.v(x + X * r, y, z + Z * r, -m * X * k, k, -m * Z * k, c, gloss, x + X * r, z + Z * r, kind)); if (last) { if (down) S.quad(last[0], last[1], now[1], now[0]); else S.quad(last[0], now[0], now[1], last[1]); } last = now; }
}
const area = p => p.reduce((s, a, i) => { const b = p[(i + 1) % p.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0);
export function lid(S, p, y, c, opt = {}, down = false) { const V = p.map(([x, z]) => new THREE.Vector2(x, z)); for (const t of THREE.ShapeUtils.triangulateShape(V, [])) face(S, t.map(i => [p[i][0], y, p[i][1]]), [0, down ? -1 : 1, 0], c, opt); }
/** Bryła o dowolnym obrysie [x, z]. */
export function block(S, p, y0, y1, c, { top = c, topKind = 0, ...opt } = {}) { const s = area(p) > 0 ? 1 : -1; p.forEach((a, i) => { const b = p[(i + 1) % p.length]; face(S, [[a[0], y0, a[1]], [b[0], y0, b[1]], [b[0], y1, b[1]], [a[0], y1, a[1]]], [(b[1] - a[1]) * s, 0, -(b[0] - a[0]) * s], c, opt); }); lid(S, p, y1, top, { ...opt, kind: topKind }); }
/** Prostokątny blok w układzie lokalnym: środek (a, b), wymiary w i d. */
export const brick = (S, F, a, b, w, d, y0, y1, c, opt) => block(S, [F.at(a - w / 2, b - d / 2), F.at(a + w / 2, b - d / 2), F.at(a + w / 2, b + d / 2), F.at(a - w / 2, b + d / 2)], y0, y1, c, opt);
/** Belka o przekroju w na h między dwoma punktami w przestrzeni. */
export function beam(S, A, B, w, h, c, { kind = 0, gloss = 0.06, ends = false } = {}) {
  const d = unit(sub(B, A)), s = Math.abs(d[1]) > 0.98 ? [1, 0, 0] : unit(cross(d, [0, 1, 0])), u = cross(s, d), q = (P, i, j) => [0, 1, 2].map(k => P[k] + (s[k] * i * w + u[k] * j * h) / 2);
  for (const [i, j, k, l, o] of [[1, -1, 1, 1, s], [-1, 1, -1, -1, s.map(v => -v)], [1, 1, -1, 1, u], [-1, -1, 1, -1, u.map(v => -v)]]) face(S, [q(A, i, j), q(B, i, j), q(B, k, l), q(A, k, l)], o, c, { kind, gloss });
  if (ends) for (const [P, o] of [[A, d.map(v => -v)], [B, d]]) face(S, [q(P, -1, -1), q(P, 1, -1), q(P, 1, 1), q(P, -1, 1)], o, c, { kind, gloss });
}
/** Okrągły pręt między dwoma punktami. */
export function rod(S, A, B, r0, r1, c, { n = 5, kind = 0, gloss = 0.2 } = {}) {
  const d = unit(sub(B, A)), s = Math.abs(d[1]) > 0.98 ? [1, 0, 0] : unit(cross(d, [0, 1, 0])), u = cross(s, d), L = Math.hypot(...sub(B, A)); let last = null;
  for (let i = 0; i <= n; i++) { const a = (i / n) * TAU, e = [0, 1, 2].map(k => s[k] * Math.cos(a) + u[k] * Math.sin(a)), now = [[A, r0, 0], [B, r1, L]].map(([P, r, v]) => S.v(P[0] + e[0] * r, P[1] + e[1] * r, P[2] + e[2] * r, ...e, c, gloss, a * r0, v, kind)); if (last) S.quad(last[0], now[0], now[1], last[1]); last = now; }
}
/** Dach czterospadowy albo dwuspadowy (hip = 0) nad prostokątem o połowach boków a i b, z wysunięciem over. */
export function hipRoof(S, F, a, b, y, h, c, { a0 = 0, b0 = 0, over = 0.6, hip = 1, kind = GRAIN.gont, gable = null, thick = 0.14 } = {}) {
  const A = a + over, B = b + over, r = Math.max(0, A - B * hip), P = (i, Y, j) => F.P(a0 + i, Y, b0 + j), drop = (h * over) / B, lo = y - drop, hi = y + h;
  for (const s of [1, -1]) { face(S, [P(-A, lo, s * B), P(A, lo, s * B), P(r, hi, 0), P(-r, hi, 0)], F.dir(0, s, 1), c, { kind }); face(S, [P(-A, lo, s * B), P(A, lo, s * B), P(A, lo - thick, s * B), P(-A, lo - thick, s * B)], F.dir(0, s), c.map(v => v * 0.6)); if (hip) face(S, [P(s * A, lo, -B), P(s * A, lo, B), P(s * r, hi, 0)], F.dir(s, 0, 1), c, { kind }); else if (gable) face(S, [P(s * a, y, -b), P(s * a, y, b), P(s * a, hi - 0.05, 0)], F.dir(s, 0), gable, { kind: GRAIN.deski }); face(S, [P(s * A, lo, -B), P(s * A, lo, B), P(s * A, lo - thick, B), P(s * A, lo - thick, -B)], F.dir(s, 0), c.map(v => v * 0.6)); }
  face(S, [P(-A, lo - thick, -B), P(A, lo - thick, -B), P(A, lo - thick, B), P(-A, lo - thick, B)], [0, -1, 0], c.map(v => v * 0.45));
}
/** Boczne przesunięcia łamanej [x, y, z]: punkty w odległości b od osi, z uśrednionym kierunkiem na załamaniach. */
export const shift = (path, b) => path.map((p, i) => { const q = path[Math.max(0, i - 1)], r = path[Math.min(path.length - 1, i + 1)], l = Math.hypot(r[0] - q[0], r[2] - q[2]) || 1; return [p[0] - ((r[2] - q[2]) / l) * b, p[1], p[2] + ((r[0] - q[0]) / l) * b]; });
/** Pas jezdni albo chodnika na pomoście, od b0 do b1 w poprzek osi. */
export function strip(S, path, b0, b1, up, c, opt) { const A = shift(path, b0), B = shift(path, b1); for (let i = 1; i < path.length; i++) face(S, [A[i - 1], A[i], B[i], B[i - 1]].map(([x, y, z]) => [x, y + up, z]), [0, 1, 0], c, opt); }
/** Pomost wzdłuż łamanej: płyta z bokami i spodem. */
export function deck(S, path, wide, thick, c, { side = c, kind = GRAIN.tynk } = {}) {
  const A = shift(path, -wide / 2), B = shift(path, wide / 2), low = p => [p[0], p[1] - thick, p[2]];
  for (let i = 1; i < path.length; i++) { const n = [B[i][0] - A[i][0], 0, B[i][2] - A[i][2]]; face(S, [A[i - 1], A[i], B[i], B[i - 1]], [0, 1, 0], c, { kind }); face(S, [low(A[i - 1]), low(A[i]), low(B[i]), low(B[i - 1])], [0, -1, 0], side.map(v => v * 0.6)); face(S, [low(B[i - 1]), low(B[i]), B[i], B[i - 1]], n, side); face(S, [low(A[i - 1]), low(A[i]), A[i], A[i - 1]], n.map(v => -v), side); }
}
/** Balustrada: słupki co step metrów i poręcze na podanych wysokościach. */
export function rail(S, path, c, { step = 2, rails = [0.4, 0.75, 1.1], w = 0.06, posts = true } = {}) {
  for (let i = 1; i < path.length; i++) { const A = path[i - 1], B = path[i], L = Math.hypot(B[0] - A[0], B[2] - A[2]); for (const h of rails) beam(S, [A[0], A[1] + h, A[2]], [B[0], B[1] + h, B[2]], w, w, c); if (posts) for (let k = 0, n = Math.max(1, Math.round(L / step)); k < n; k++) { const t = k / n, p = [lerp(A[0], B[0], t), lerp(A[1], B[1], t), lerp(A[2], B[2], t)]; beam(S, p, [p[0], p[1] + rails.at(-1), p[2]], w, w, c); } }
}
/** Dzieli odcinek na punkty co najwyżej step metrów; y liczy funkcja z drogi od początku. */
export function walk(line, step, y) { const out = []; let s = 0; for (let i = 1; i < line.length; i++) { const [a, b] = [line[i - 1], line[i]], L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.ceil(L / step)); for (let k = i === 1 ? 0 : 1; k <= n; k++) { const x = lerp(a[0], b[0], k / n), z = lerp(a[1], b[1], k / n); out.push([x, y(s + (L * k) / n, x, z), z]); } s += L; } return out; }
/** Wartość z listy [droga, wysokość]. */
export const graph = list => s => { let i = 1; while (i < list.length - 1 && list[i][0] < s) i++; const [a, b] = [list[i - 1], list[i]]; return lerp(a[1], b[1], Math.min(1, Math.max(0, (s - a[0]) / (b[0] - a[0] || 1)))); };

/** Woda w ruchu: strumienie fontanny, kurtyna przelewająca się przez jaz i piana poniżej. Porusza się na karcie graficznej. */
export class Foam {
  constructor() { this.p = []; this.f = []; this.i = []; }
  #quad(P, F) { const n = this.p.length / 3; for (const q of P) this.p.push(...q); for (const q of F) this.f.push(...q); this.i.push(n, n + 1, n + 2, n, n + 2, n + 3); }
  /** Strumień w górę: dwie skrzyżowane tafle, u góry szersze. */
  jet(x, y, z, h, w = 0.35) { const id = (Math.abs(x * 7.3 + z * 3.1) % 1) * 0.9; for (const [a, b] of [[1, 0], [0, 1]]) this.#quad([[x - a * w * 0.35, y, z - b * w * 0.35], [x + a * w * 0.35, y, z + b * w * 0.35], [x + a * w, y + h, z + b * w], [x - a * w, y + h, z - b * w]], [[-1, 0, id * 0.4], [1, 0, id * 0.4], [1, 1, id * 0.4], [-1, 1, id * 0.4]]); }
  /** Kurtyna od górnej krawędzi A–B do dolnej C–D (pod A i pod B), a za nią piana. */
  fall(A, B, D, E, u0 = 0) { const L = Math.hypot(B[0] - A[0], B[2] - A[2]); this.#quad([A, B, E, D], [[u0, 0, 1], [u0 + L, 0, 1], [u0 + L, 1, 1], [u0, 1, 1]]); }
  apron(A, B, D, E, u0 = 0) { const L = Math.hypot(B[0] - A[0], B[2] - A[2]); this.#quad([A, B, E, D], [[u0, 0, 2], [u0 + L, 0, 2], [u0 + L, 1, 2], [u0, 1, 2]]); }
  mesh(world) {
    if (!this.i.length) return null; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('flow', new THREE.Float32BufferAttribute(this.f, 3)); g.setIndex(this.i); g.computeBoundingSphere();
    const m = new THREE.Mesh(g, FOAM.mat ??= new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8, uniforms: { uTime: shared.uTime, noiseMap: shared.uNoise, far: world.seaUniforms.far, low: world.seaUniforms.low },
      vertexShader: 'attribute vec3 flow; varying vec3 q; varying float d; void main(){ q = flow; vec4 p = modelMatrix * vec4(position, 1.0); d = distance(p.xyz, cameraPosition); gl_Position = projectionMatrix * viewMatrix * p; }',
      fragmentShader: `uniform sampler2D noiseMap; uniform float uTime, far; uniform vec3 low; varying vec3 q; varying float d;
        void main(){
          float jet = step(q.z, 0.6), flat_ = step(1.5, q.z), n, a;
          if (jet > 0.5) { n = texture2D(noiseMap, vec2(q.x * 0.11 + q.z * 7.0, q.y * 0.8 - uTime * 0.55)).g; a = (1.0 - smoothstep(0.15, 1.0, abs(q.x))) * smoothstep(0.2, 0.62, n + 0.42 - q.y * 0.4) * (1.0 - smoothstep(0.7, 1.0, q.y) * 0.75) * 0.8; }
          else if (flat_ > 0.5) { n = texture2D(noiseMap, vec2(q.x * 0.045, q.y * 0.5 - uTime * 0.05)).g * 0.6 + texture2D(noiseMap, vec2(q.x * 0.13, q.y * 1.3 - uTime * 0.11)).g * 0.4; a = smoothstep(0.34 + q.y * 0.22, 0.6 + q.y * 0.2, n) * (1.0 - q.y) * 0.9; }
          else { n = texture2D(noiseMap, vec2(q.x * 0.09, q.y * 0.22 - uTime * 0.22)).g; a = 0.35 + 0.6 * smoothstep(0.3, 0.62, n); }
          gl_FragColor = vec4(mix(vec3(0.86, 0.92, 0.95), low, smoothstep(far * 0.35, far * 1.35, d)), a);
          #include <colorspace_fragment>
        }` })); m.renderOrder = 3; return m;
  }
}
const FOAM = { mat: null };
