// Halina w trzech wymiarach: model, futro, mimika i ruch. Rysuje się na własnym małym płótnie z przezroczystym tłem.
// Jednostka to około 60 cm, stopy stoją na wysokości 0, a przód postaci patrzy w stronę +Z.
// Głowa i racice powstają z gładko stopionych brył, a ręce, nogi i szyja wyginają się w każdej klatce.

import * as THREE from 'three';
import { clamp, lerp, smooth } from './util.js';

const PI = Math.PI, FUR = 0xb5804c, DARK = 0x3f281b, PALE = 0xfdf1dc, TAN = 0xe2b680, HOOF = 0x2b211d, HORN = 0x2f2926, GREEN = 0x1f8a4c, YELLOW = 0xffc400, INK = 0x18231f, RED = 0xd7263d;
/** Kolor w zapisie shadera. */
const glsl = c => { const q = new THREE.Color(c); return `vec3(${q.r.toFixed(4)}, ${q.g.toFixed(4)}, ${q.b.toFixed(4)})`; };
const mix3 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
const flip = ([x, y, z]) => [-x, y, z];

// ---------- gładkie bryły ----------
// Pierwiastek zamiast Math.hypot, bo te funkcje liczą się przy starcie gry setki tysięcy razy.
const ell = (x, y, z, o, r) => { const rx = r[0], ry = r[1], rz = r[2], a = (x - o[0]) / rx, b = (y - o[1]) / ry, c = (z - o[2]) / rz, k = Math.sqrt(a * a + b * b + c * c); if (k < 1e-4) return -Math.min(rx, ry, rz); const u = a / rx, v = b / ry, w = c / rz; return (k * (k - 1)) / Math.sqrt(u * u + v * v + w * w); };
const bone = (x, y, z, a, b, ra, rb) => { const u = b[0] - a[0], v = b[1] - a[1], w = b[2] - a[2], X = x - a[0], Y = y - a[1], Z = z - a[2]; let t = (X * u + Y * v + Z * w) / (u * u + v * v + w * w); t = t < 0 ? 0 : t > 1 ? 1 : t; const p = X - u * t, q = Y - v * t, r = Z - w * t; return Math.sqrt(p * p + q * q + r * r) - ra - (rb - ra) * t; };
/** Suma dwóch brył z miękkim przejściem szerokości k. */
const melt = (a, b, k) => { const t = 0.5 + (0.5 * (b - a)) / k; if (t <= 0) return b; if (t >= 1) return a; return b + (a - b) * t - k * t * (1 - t); };

/** Siatka na powierzchni f = 0: po jednym punkcie w każdej kratce, przez którą przechodzi powierzchnia. */
function skin(f, lo, hi, cell) {
  const [nx, ny, nz] = lo.map((v, k) => Math.ceil((hi[k] - v) / cell) + 1), at = (i, j, k) => i + nx * (j + ny * k), v = new Float32Array(nx * ny * nz), id = new Int32Array(nx * ny * nz).fill(-1), pos = [], nor = [], idx = [];
  for (let k = 0, q = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) v[q++] = f(lo[0] + i * cell, lo[1] + j * cell, lo[2] + k * cell);
  const e = 0.004, g = [0, 0, 0], slope = (x, y, z) => { const a = f(x + e, y, z) - f(x - e, y, z), b = f(x, y + e, z) - f(x, y - e, z), c = f(x, y, z + e) - f(x, y, z - e), L = Math.sqrt(a * a + b * b + c * c) || 1; g[0] = a / L; g[1] = b / L; g[2] = c / L; };
  const side = EDGES.map(([ax, ay, az, bx, by, bz]) => [at(ax, ay, az), at(bx, by, bz)]);
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let n = 0, sx = 0, sy = 0, sz = 0; const o = at(i, j, k);
    for (let m = 0; m < 12; m++) { const p = v[o + side[m][0]], q = v[o + side[m][1]]; if (p < 0 === q < 0) continue; const E = EDGES[m], t = p / (p - q); n++; sx += E[0] + (E[3] - E[0]) * t; sy += E[1] + (E[4] - E[1]) * t; sz += E[2] + (E[5] - E[2]) * t; }
    if (!n) continue;
    let x = lo[0] + (i + sx / n) * cell, y = lo[1] + (j + sy / n) * cell, z = lo[2] + (k + sz / n) * cell; slope(x, y, z);
    const d = f(x, y, z); x -= g[0] * d; y -= g[1] * d; z -= g[2] * d; slope(x, y, z);
    id[o] = pos.length / 3; pos.push(x, y, z); nor.push(g[0], g[1], g[2]);
  }
  const quad = (a, b, c, d, turn) => (turn ? idx.push(a, c, b, a, d, c) : idx.push(a, b, c, a, c, d));
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const s = v[at(i, j, k)] < 0;
    if (s !== v[at(i + 1, j, k)] < 0) quad(id[at(i, j - 1, k - 1)], id[at(i, j, k - 1)], id[at(i, j, k)], id[at(i, j - 1, k)], !s);
    if (s !== v[at(i, j + 1, k)] < 0) quad(id[at(i - 1, j, k - 1)], id[at(i - 1, j, k)], id[at(i, j, k)], id[at(i, j, k - 1)], !s);
    if (s !== v[at(i, j, k + 1)] < 0) quad(id[at(i - 1, j - 1, k)], id[at(i, j - 1, k)], id[at(i, j, k)], id[at(i - 1, j, k)], !s);
  }
  const out = mesh(pos, nor, idx, pos); out.userData.solid = true; return out;
}
const EDGES = [[0, 0, 0, 1, 0, 0], [0, 1, 0, 1, 1, 0], [0, 0, 1, 1, 0, 1], [0, 1, 1, 1, 1, 1], [0, 0, 0, 0, 1, 0], [1, 0, 0, 1, 1, 0], [0, 0, 1, 0, 1, 1], [1, 0, 1, 1, 1, 1], [0, 0, 0, 0, 0, 1], [1, 0, 0, 1, 0, 1], [0, 1, 0, 0, 1, 1], [1, 1, 0, 1, 1, 1]];
function mesh(pos, nor, idx, rest) {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
  if (nor) g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); else g.computeVertexNormals();
  if (rest) g.setAttribute('rest', new THREE.Float32BufferAttribute(rest, 3));
  return g;
}
/** Bryła przez poziome przekroje: [y, pół szerokości, do przodu, do tyłu]. Kształt przekroju to lekko kanciasta elipsa. */
function stack(rings, n = 36, power = 1.12) {
  const pos = [], idx = [];
  for (const [y, w, f, b] of rings) for (let j = 0; j < n; j++) { const t = (j / n) * 2 * PI, c = Math.cos(t), s = Math.sin(t), q = v => Math.sign(v) * Math.abs(v) ** (1 / power); pos.push(q(c) * w, y, q(s) * (s > 0 ? f : b)); }
  for (let i = 0; i < rings.length - 1; i++) for (let j = 0; j < n; j++) { const a = i * n + j, b = i * n + ((j + 1) % n); idx.push(a, a + n, b, b, a + n, b + n); }
  return mesh(pos, null, idx, pos);
}
/** Gładka linia przez punkty: rzemyk, rogi, brwi, usta. */
const cord = (pts, r, n = 24, sides = 7) => { const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p))), n, 1, sides), { position: P, normal: N } = g.attributes; for (let i = 0; i < P.count; i++) { const t = Math.floor(i / (sides + 1)) / n, k = 1 - (typeof r === 'function' ? r(t) : r); P.setXYZ(i, P.getX(i) - N.getX(i) * k, P.getY(i) - N.getY(i) * k, P.getZ(i) - N.getZ(i) * k); } g.computeVertexNormals(); return g; };

// ---------- głowa ----------
const EYE = [0.157, 0.03, 0.288], EYE_R = 0.114, HINGE = [0, -0.2, 0.06];
const muzzle = (x, y, z) => melt(bone(x, y, z, [0, -0.07, 0.1], [0, -0.3, 0.41], 0.235, 0.142), ell(x, y, z, [0, -0.275, 0.46], [0.14, 0.105, 0.11]), 0.06);
const jaw = (x, y, z) => bone(x, y, z, [0, -0.25, 0.1], [0, -0.425, 0.35], 0.135, 0.088);
function skull(x, y, z) {
  const ax = Math.abs(x);
  let d = melt(ell(x, y, z, [0, 0.05, -0.03], [0.335, 0.35, 0.345]), muzzle(x, y, z), 0.13);
  d = melt(d, ell(ax, y, z, [0.17, -0.12, 0.08], [0.16, 0.2, 0.2]), 0.1);                 // policzki
  d = melt(d, ell(ax, y, z, [0.15, 0.15, 0.22], [0.13, 0.07, 0.1]), 0.07);                 // łuki brwiowe
  d = melt(d, bone(x, y, z, [0, -0.1, -0.1], [0, -0.42, -0.13], 0.23, 0.2), 0.12);         // kark
  return -melt(-d, Math.hypot(ax - EYE[0], y - EYE[1], z - EYE[2] - 0.045) - EYE_R * 0.9, 0.035); // oczodoły
}
/** Punkt na powierzchni pyska: idzie od środka q w kierunku d, aż wyjdzie na zewnątrz. */
function onFace([x, y, z], [u, v, w], lift = 0) { const L = Math.hypot(u, v, w); let t = 0.02; for (let i = 0; i < 60; i++) { const d = Math.min(skull(x + (u / L) * t, y + (v / L) * t, z + (w / L) * t), jaw(x + (u / L) * t, y + (v / L) * t, z + (w / L) * t)); if (d > -0.0005) break; t += Math.max(-d * 0.7, 0.002); } t += lift; return [x + (u / L) * t, y + (v / L) * t, z + (w / L) * t]; }
const N = 25, spread = f => Array.from({ length: N }, (_, i) => f((i / (N - 1)) * 2 - 1));
/** Linia ust. bend podnosi kąciki, drop obniża środek. */
const lips = (wide, bend, drop) => spread(u => { const a = u * wide; return onFace([0, -0.34, 0.3], [Math.sin(a), -0.27 - drop + bend * u * u, Math.cos(a)], 0.006); });
const brow = (y0, y1, y2) => spread(u => { const t = (u + 1) / 2, x = 0.07 + t * 0.165, y = (1 - t) ** 2 * y0 + 2 * t * (1 - t) * y1 + t * t * y2; return onFace([x * 0.7, y * 0.7, 0], [x * 0.55, y * 0.45, 0.32], 0.006); });

// ---------- futro ----------
const NOISE = `
float h1(vec3 p) { p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float noi(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(mix(h1(i), h1(i + vec3(1, 0, 0)), f.x), mix(h1(i + vec3(0, 1, 0)), h1(i + vec3(1, 1, 0)), f.x), f.y), mix(mix(h1(i + vec3(0, 0, 1)), h1(i + vec3(1, 0, 1)), f.x), mix(h1(i + vec3(0, 1, 1)), h1(i + vec3(1, 1, 1)), f.x), f.y), f.z); }
float seg(vec3 p, vec3 a, vec3 b) { vec3 u = b - a; return length(p - a - u * clamp(dot(p - a, u) / dot(u, u), 0., 1.)); }`;
const shine = { uDens: { value: 52 }, uShells: { value: 12 }, uBase: { value: 0.7 }, uBlush: { value: 0 } };
const coats = new Map();
/** Materiał sierści. coat: kolor w punkcie p, hair: długość włosa od 0 do 1. Powłoki to ta sama siatka coraz dalej od skóry, w której zostają tylko włoski. */
function furMaterial(coat, { len = 0.045, hair = 'return 1.;', shells = false }) {
  const key = ['futro', coat, len, hair, shells].join('|'), old = coats.get(key); if (old) return old;
  const m = new THREE.MeshStandardMaterial({ roughness: 0.94 }); coats.set(key, m);
  m.customProgramCacheKey = () => key;
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, shine);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nattribute vec3 rest; varying vec3 vRest; varying float vLayer; uniform float uShells;\nfloat hair(vec3 p) { ${hair} }`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvRest = rest; vLayer = 0.;\n${shells ? `vLayer = (float(gl_InstanceID) + 1.) / uShells; float hl = ${len.toFixed(3)} * hair(rest); transformed += objectNormal * hl * vLayer; transformed.y -= hl * .5 * vLayer * vLayer;` : ''}`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vRest; varying float vLayer; uniform float uDens, uBase, uBlush;\n${NOISE}\nvec3 coat(vec3 p) { ${coat} }`)
      .replace('#include <color_fragment>', shells ? `
        vec3 g = vRest * uDens, nr = normalize(cross(dFdx(g), dFdy(g))); g.y += vLayer * vLayer * 1.1;
        vec3 c0 = floor(g), off = (vec3(h1(c0 + 3.1), h1(c0 + 5.7), h1(c0 + 9.2)) - .5) * .5; float hh = h1(c0), tip = .4 + .6 * hh, d = length(cross(g - c0 - .5 - off, nr));
        if (vLayer > tip || d > .52 * (1. - .72 * vLayer / tip)) discard;
        diffuseColor.rgb = coat(vRest) * mix(.72, 1.1, vLayer) * (.88 + .24 * hh);` : 'diffuseColor.rgb = coat(vRest) * uBase * (.94 + .12 * noi(vRest * 34.));')
      .replace('#include <opaque_fragment>', 'float edge = 1. - max(dot(normalize(vViewPosition), normal), 0.); outgoingLight += diffuseColor.rgb * edge * edge * edge * .55;\n#include <opaque_fragment>');
  };
  return m;
}
const HEAD_COAT = `
  float ax = abs(p.x), j = (noi(p * 30.) - .5) * .035 + (noi(p * 75.) - .5) * .02; vec3 q = vec3(ax, p.yz), c = ${glsl(TAN)};
  c = mix(${glsl(FUR)}, c, smoothstep(-.1, .16, p.z - .35 * (ax - .2) + j));
  c = mix(c, ${glsl(PALE)}, smoothstep(.02, -.03, ax - .075 - .1 * smoothstep(.05, -.3, p.y) + j) * smoothstep(.08, .2, p.z));
  c = mix(c, ${glsl(PALE)}, smoothstep(-.27, -.35, p.y - .15 * p.z + .12 * ax + j) * smoothstep(-.12, .05, p.z));
  float d = min(seg(q, vec3(.165, .1, .3), vec3(.165, .05, .32)), seg(q, vec3(.165, .05, .32), vec3(.135, -.2, .4))) - .045 * smoothstep(.12, .0, abs(p.y - .035));
  c = mix(${glsl(DARK)}, c, smoothstep(.035, .06, d + j));
  c = mix(c, vec3(.93, .36, .3), uBlush * .5 * smoothstep(.09, .02, length(q - vec3(.235, -.13, .24))));
  return c;`;
const LIMB_COAT = `return mix(${glsl(FUR)}, ${glsl(0x8a6138)}, smoothstep(.1, .9, p.y) * .6) * (.95 + .1 * noi(p * 20.));`;
const NECK_COAT = `return mix(${glsl(FUR)}, ${glsl(PALE)}, smoothstep(-.02, .07, p.z + (noi(p * 24.) - .5) * .06));`;

/** Siatka z sierścią: gładka skóra, która rzuca cień, i powłoki z włoskami. */
function furry(geo, coat, opt = {}) {
  const base = new THREE.Mesh(geo, furMaterial(coat, opt)), wrap = new THREE.InstancedBufferGeometry();
  wrap.index = geo.index; Object.assign(wrap.attributes, geo.attributes); wrap.instanceCount = 12;
  const hairs = new THREE.Mesh(wrap, furMaterial(coat, { ...opt, shells: true })); hairs.frustumCulled = base.frustumCulled = false; base.castShadow = base.receiveShadow = hairs.receiveShadow = true;
  hairs.userData.shells = true; base.add(hairs);
  return base;
}

// ---------- giętkie rury ----------
/** Ręka, noga albo szyja: rura wzdłuż wygiętej linii. rings: [miejsce na linii 0–1, promień]. */
class Limb {
  constructor(rings, n, make) {
    this.rings = rings; this.n = n; const m = rings.length, idx = [], rest = [];
    for (let i = 0; i < m; i++) for (let j = 0; j < n; j++) { const a = (j / n) * 2 * PI; rest.push(Math.cos(a) * rings[i][1], rings[i][0], Math.sin(a) * rings[i][1]); if (i < m - 1) { const p = i * n + j, q = i * n + ((j + 1) % n); idx.push(p, q, p + n, q, q + n, p + n); } }
    const g = this.geo = mesh(new Array(m * n * 3).fill(0), new Array(m * n * 3).fill(0), idx, rest);
    g.attributes.position.setUsage(THREE.DynamicDrawUsage); g.attributes.normal.setUsage(THREE.DynamicDrawUsage);
    this.mesh = make(g); this.mesh.frustumCulled = false;
  }
  /** line(t) zwraca punkt na linii. */
  bend(line) {
    const { rings, n } = this, { position: P, normal: Q } = this.geo.attributes; let side = null, last = null;
    for (let i = 0; i < rings.length; i++) {
      const [t, r] = rings[i], c = line(t), a = line(Math.max(0, t - 0.02)), b = line(Math.min(1, t + 0.02)); let d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]; const L = Math.hypot(...d) || 1; d = d.map(v => v / L);
      // Kierunek „w bok” przechodzi z przekroju na przekrój, więc rura się nie skręca.
      side ??= Math.abs(d[2]) > 0.9 ? [0, 1, 0] : [0, 0, 1];
      const k = side[0] * d[0] + side[1] * d[1] + side[2] * d[2]; side = side.map((v, q) => v - d[q] * k); const S = Math.hypot(...side) || 1; side = side.map(v => v / S);
      const w = [side[1] * d[2] - side[2] * d[1], side[2] * d[0] - side[0] * d[2], side[0] * d[1] - side[1] * d[0]], next = rings[Math.min(i + 1, rings.length - 1)], prev = rings[Math.max(i - 1, 0)], sl = clamp((next[1] - prev[1]) / Math.max((next[0] - prev[0]) * (this.long ?? 1), 0.004), -3, 3), g = Math.hypot(1, sl);
      for (let j = 0; j < n; j++) { const u = (j / n) * 2 * PI, x = Math.cos(u), z = Math.sin(u), o = i * n + j, nx = w[0] * x + side[0] * z, ny = w[1] * x + side[1] * z, nz = w[2] * x + side[2] * z; P.setXYZ(o, c[0] + nx * r, c[1] + ny * r, c[2] + nz * r); Q.setXYZ(o, (nx - d[0] * sl) / g, (ny - d[1] * sl) / g, (nz - d[2] * sl) / g); }
      last = d;
    }
    P.needsUpdate = Q.needsUpdate = true;
    return last;
  }
}
/** Linia przez łokieć albo kolano, zaokrąglona w zgięciu. */
const joint = (a, e, b) => { const p = mix3(a, e, 0.62), q = mix3(e, b, 0.38); return t => { if (t < 0.31) return mix3(a, p, t / 0.31); if (t > 0.69) return mix3(q, b, (t - 0.69) / 0.31); const k = (t - 0.31) / 0.38; return mix3(mix3(p, e, k), mix3(e, q, k), k); }; };
const even = (t0, t1, n, r) => Array.from({ length: n }, (_, i) => { const t = lerp(t0, t1, i / (n - 1)); return [t, typeof r === 'function' ? r(t) : r]; });

// ---------- ubranie i rekwizyty ----------
const paint = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); draw(g); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.again = () => { draw(g); t.needsUpdate = true; }; return t; };
const cloth = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.82, ...o }), css = c => `#${c.toString(16).padStart(6, '0')}`;
/** Przód koszulki. Obraz jest rzucony na wprost, więc napis układa się na brzuchu. */
const jersey = () => paint(512, 512, g => {
  g.fillStyle = css(GREEN); g.fillRect(0, 0, 512, 512);
  const Y = y => 512 - ((y - 0.84) / 0.84) * 512; // wysokość na postaci
  g.fillStyle = css(YELLOW); g.fillRect(0, Y(1.255), 512, Y(1.095) - Y(1.255)); g.fillStyle = '#fff'; g.fillRect(0, Y(1.275), 512, 12); g.fillRect(0, Y(1.095), 512, 12);
  g.fillStyle = css(INK); g.font = '700 66px "Barlow Condensed", "Arial Narrow", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('SZPRYCHA', 256, Y(1.17), 330);
  g.fillStyle = '#15673a'; g.fillRect(254, 0, 4, Y(1.275)); g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(0, Y(0.9), 512, 5);
});
const eyeball = () => paint(256, 256, g => {
  g.fillStyle = '#fffdf8'; g.fillRect(0, 0, 256, 256); const f = g.createRadialGradient(128, 128, 20, 128, 128, 98); f.addColorStop(0, '#2a1508'); f.addColorStop(0.45, '#6b3c16'); f.addColorStop(0.85, '#a8662a'); f.addColorStop(1, '#3a200f');
  g.fillStyle = f; g.beginPath(); g.arc(128, 128, 98, 0, 7); g.fill(); g.fillStyle = '#120a06'; g.beginPath(); g.ellipse(128, 128, 60, 54, 0, 0, 7); g.fill();
});
/** Ujęcia w jednostkach postaci: środek kadru i jego szerokość oraz wysokość, takie same jak w dawnym rysunku. */
const FRAMES = { cala: [0, 1.55, 2.52, 3.3], popiersie: [0, 2.05, 2.4, 2.04], glowa: [0, 2.32, 1.6, 1.5] };
/** Lewa i prawa ręka: łokieć i dłoń, a dalej obrót ciała i rekwizyt. */
const REST = { e: [0.64, 1.13, -0.1], h: [0.405, 0.985, 0.17] };
const POSES = {
  spokoj: { l: REST, r: REST }, macha: { l: REST, r: { e: [0.6, 1.24, 0.06], h: [0.8, 1.72, 0.24] }, turn: -0.1 }, kciuk: { l: REST, r: { e: [0.58, 1.07, 0.06], h: [0.56, 1.36, 0.44] }, thumb: 1, turn: -0.12 },
  stoper: { l: REST, r: { e: [0.56, 1.06, 0.06], h: [0.27, 1.19, 0.5] }, prop: 'stoper', turn: -0.15 }, notes: { l: { e: [0.55, 1.0, 0.08], h: [0.32, 1.0, 0.47] }, r: { e: [0.55, 1.03, 0.1], h: [0.12, 1.2, 0.56] }, prop: 'notes', turn: 0.12 },
  wskazuje: { l: REST, r: { e: [0.62, 1.34, 0.12], h: [0.97, 1.62, 0.26] }, turn: 0.28 },
};
/** Mina: usta, brwi, uszy, powieki i przechylenie głowy. */
const MOODS = { spokoj: { lips: 0.3, brow: 0, ears: 0, lid: 0, low: 0, blush: 0, nod: 0 }, radosc: { lips: 1, brow: 0.7, ears: 0.25, lid: -0.1, low: 0.35, blush: 1, nod: -0.04 }, duma: { lips: 0.9, brow: 0.5, ears: 0.15, lid: 0.25, low: 0.85, blush: 1, nod: -0.13 }, troska: { lips: -0.9, brow: -1, ears: -0.75, lid: 0.12, low: 0, blush: 0, nod: 0.08 } };

class Halina {
  constructor() {
    const canvas = this.canvas = document.createElement('canvas'), R = this.renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'high-performance' });
    R.setClearColor(0, 0); R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFShadowMap;
    canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); this.lost = true; this.onLost?.(); });
    canvas.addEventListener('webglcontextrestored', () => { this.lost = false; this.size = 0; this.onBack?.(); }); // po długim uśpieniu tabletu grafika wraca
    this.scene = new THREE.Scene(); this.camera = new THREE.PerspectiveCamera(20, 0.76, 2, 20);
    const key = new THREE.DirectionalLight(0xfff0d8, 2.5), rim = new THREE.DirectionalLight(0xbfe0ff, 1.7), warm = new THREE.DirectionalLight(0xffc890, 0.5);
    key.position.set(-2.6, 5.2, 5); rim.position.set(2.4, 3.6, -4); warm.position.set(4, 1.2, 2.5); key.target.position.set(0, 1.5, 0); key.castShadow = true; key.shadow.mapSize.set(1024, 1024); key.shadow.radius = 3; key.shadow.normalBias = 0.02; key.shadow.bias = -0.0008;
    Object.assign(key.shadow.camera, { left: -1.5, right: 1.5, top: 1.9, bottom: -1.9, near: 1, far: 12 });
    this.key = key; this.scene.add(new THREE.HemisphereLight(0xf3f7ff, 0xa08a70, 1.75), key, key.target, rim, warm);
    this.model = new THREE.Group(); this.scene.add(this.model);
    this.#build();
    // Stan ruchu: każda wartość goni swój cel jak na sprężynie.
    this.now = {}; this.speed = {}; this.goal = {}; this.time = 0; this.levels = matchMedia('(pointer: coarse)').matches ? [1, 1] : [1, 2]; this.done = [false, false]; this.solo = 0; this.level = -1; this.blinkAt = 1.5; this.twitchAt = 3; this.glanceAt = 2; this.look = [0, 0]; this.drag = 0; this.spin = 0; this.hop = 9; this.age = 0;
    this.set({ mood: 'spokoj', pose: 'spokoj' }); this.#snap();
    addEventListener('pointermove', e => this.#watch(e), { passive: true }); addEventListener('pointerdown', e => this.#watch(e), { passive: true });
    this.detail(this.levels[0]); this.frame('cala', 240, 316);
    // Shadery powstają w tle, a postać pojawia się, gdy są gotowe.
    R.compileAsync(this.scene, this.camera).catch(() => {}).then(() => { this.ready = true; });
  }

  #build() {
    const add = (to, geo, mat, at = [0, 0, 0]) => { const m = new THREE.Mesh(geo, mat); m.position.set(...at); m.castShadow = m.receiveShadow = true; to.add(m); return m; };
    const { model } = this, body = this.body = new THREE.Group(), head = this.head = new THREE.Group(); model.add(body, head);

    // Tułów: spodenki, koszulka, kołnierz i gwizdek na taśmie
    const shorts = cloth(INK, { roughness: 0.6 }), sleeve = cloth(GREEN), white = cloth(0xffffff), red = cloth(RED), dark = new THREE.MeshPhysicalMaterial({ color: HOOF, roughness: 0.42, clearcoat: 0.5, clearcoatRoughness: 0.35 });
    add(body, stack([[0.7, 0.02, 0.02, 0.02], [0.705, 0.13, 0.09, 0.12], [0.76, 0.27, 0.175, 0.225], [0.83, 0.335, 0.24, 0.28], [0.9, 0.338, 0.262, 0.28], [0.98, 0.325, 0.26, 0.26]]), shorts);
    const shirt = stack([[0.875, 0.33, 0.265, 0.265], [0.885, 0.352, 0.286, 0.29], [0.94, 0.345, 0.285, 0.28], [1.04, 0.332, 0.282, 0.264], [1.16, 0.342, 0.297, 0.268], [1.28, 0.36, 0.308, 0.278], [1.38, 0.358, 0.294, 0.274], [1.455, 0.322, 0.26, 0.255], [1.52, 0.252, 0.212, 0.224], [1.575, 0.19, 0.172, 0.19], [1.62, 0.16, 0.15, 0.17]], 44).toNonIndexed(), P = shirt.attributes.position, uv = [];
    // Tył ma własny napis, dlatego obraz odwraca się osobno dla trójkątów na plecach.
    for (let i = 0; i < P.count; i++) { const o = i - (i % 3), back = P.getZ(o) + P.getZ(o + 1) + P.getZ(o + 2) < 0; uv.push(0.5 + (back ? -1 : 1) * P.getX(i) / 0.84, (P.getY(i) - 0.84) / 0.84); } shirt.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    const front = jersey(); add(body, shirt, new THREE.MeshStandardMaterial({ map: front, roughness: 0.78 }));
    add(body, stack([[1.555, 0.215, 0.196, 0.21], [1.59, 0.205, 0.186, 0.204], [1.635, 0.194, 0.174, 0.192], [1.645, 0.184, 0.165, 0.184], [1.61, 0.17, 0.15, 0.17]]), white);
    const whistle = this.whistle = new THREE.Group(); whistle.position.set(0, 1.36, 0.312); body.add(whistle);
    for (const s of [-1, 1]) add(body, cord([[s * 0.2, 1.585, 0.04], [s * 0.165, 1.545, 0.16], [s * 0.085, 1.45, 0.265], [0, 1.362, 0.314]], 0.0125, 18, 6), red);
    const steel = new THREE.MeshPhysicalMaterial({ color: 0xe6ecee, roughness: 0.25, metalness: 0.55, clearcoat: 1 });
    add(whistle, new THREE.CylinderGeometry(0.043, 0.043, 0.05, 22).rotateX(PI / 2), steel, [-0.012, -0.055, 0.01]); add(whistle, new THREE.BoxGeometry(0.075, 0.026, 0.046), steel, [0.045, -0.026, 0.01]); add(whistle, new THREE.CylinderGeometry(0.017, 0.017, 0.052, 14).rotateX(PI / 2), cloth(INK), [-0.012, -0.055, 0.01]); add(whistle, new THREE.TorusGeometry(0.014, 0.004, 6, 12), steel, [0, 0.002, 0.004]);
    this.tail = furry(skin((x, y, z) => bone(x, y, z, [0, 0, 0], [0, -0.1, -0.13], 0.06, 0.028), [-0.09, -0.2, -0.2], [0.09, 0.09, 0.09], 0.022), LIMB_COAT, { len: 0.03 }); this.tail.position.set(0, 0.9, -0.27); body.add(this.tail);

    // Głowa
    const face = furry(skin(skull, [-0.43, -0.66, -0.43], [0.43, 0.46, 0.62], 0.028), HEAD_COAT, { len: 0.05, hair: 'return mix(1., .36, smoothstep(-.02, .2, p.z)) * smoothstep(.62, .5, p.z) * mix(1., .1, smoothstep(-.29, -.35, p.y) * smoothstep(.16, .28, p.z));' }); head.add(face);
    this.jaw = new THREE.Group(); this.jaw.position.set(...HINGE); head.add(this.jaw);
    const chin = furry(skin((x, y, z) => jaw(x + HINGE[0], y + HINGE[1], z + HINGE[2]), [-0.17, -0.36, -0.13], [0.17, 0.12, 0.42], 0.026), `return mix(${glsl(PALE)}, ${glsl(0x8e2630)}, smoothstep(.036, .05, p.y + .7 * p.z));`, { len: 0.03, hair: 'return .7 * smoothstep(.04, -.02, p.y + .7 * p.z);' }); this.jaw.add(chin);
    this.inside = add(head, new THREE.SphereGeometry(1, 18, 12).scale(0.085, 0.06, 0.13), new THREE.MeshBasicMaterial({ color: 0x4a1418 }), [0, -0.355, 0.29]); this.inside.castShadow = false; this.inside.rotation.x = 0.6;
    this.tongue = add(this.jaw, new THREE.SphereGeometry(1, 16, 10).scale(0.056, 0.03, 0.12), cloth(0xf07f8e, { roughness: 0.4 }), [0, -0.112, 0.255]); this.tongue.rotation.x = 0.7;
    // Nos: szeroka błyszcząca łata z nozdrzami
    const nose = (x, y, z) => { const ax = Math.abs(x); return melt(ell(x, y, z, [0, 0, 0], [0.078, 0.05, 0.036]), ell(ax, y, z, [0.055, 0.01, -0.012], [0.042, 0.042, 0.034]), 0.03); };
    const tip = onFace([0, -0.27, 0.4], [0, 0.18, 0.5]); add(head, skin(nose, [-0.13, -0.09, -0.08], [0.13, 0.09, 0.07], 0.014), dark, [tip[0], tip[1] - 0.012, tip[2] - 0.012]).rotation.x = -0.42;
    for (const s of [-1, 1]) add(head, new THREE.SphereGeometry(0.0165, 12, 8).scale(1.25, 0.72, 0.7), new THREE.MeshBasicMaterial({ color: 0x080504 }), [tip[0] + s * 0.05, tip[1] - 0.012, tip[2] + 0.016]).rotation.set(-0.4, s * 0.55, s * 0.5);
    this.curves = { smile: lips(1.42, 0.5, 0.06), flat: lips(1.2, 0.12, 0), sad: lips(1.05, -0.32, -0.12), up: brow(0.165, 0.245, 0.185), mid: brow(0.15, 0.205, 0.165), down: brow(0.2, 0.185, 0.125) };
    const line = make => new Limb(even(0, 1, N, make), 7, g => new THREE.Mesh(g, make.mat)); const lipR = t => 0.0035 + 0.0055 * Math.sin(PI * clamp(t, 0, 1)) ** 0.5; lipR.mat = cloth(0x2a1712); this.lips = line(lipR); head.add(this.lips.mesh);
    const browR = t => 0.004 + 0.0125 * Math.sin(PI * clamp(t * 0.94 + 0.03, 0, 1)) ** 0.7; browR.mat = cloth(0x4d311f, { roughness: 1 }); this.brows = [-1, 1].map(s => { const q = line(browR); q.side = s; head.add(q.mesh); return q; });

    // Oczy: gałka z tęczówką, powieki jako czasze i jasny błysk
    const map = eyeball(), globe = new THREE.SphereGeometry(EYE_R, 28, 20), G = globe.attributes.position, guv = []; for (let i = 0; i < G.count; i++) { const f = G.getZ(i) > 0 ? 1 : 1.35; guv.push(0.5 + (G.getX(i) / EYE_R) * 0.62 * f, 0.5 + (G.getY(i) / EYE_R) * 0.62 * f); } globe.setAttribute('uv', new THREE.Float32BufferAttribute(guv, 2));
    const wet = new THREE.MeshPhysicalMaterial({ map, roughness: 0.22, clearcoat: 1, clearcoatRoughness: 0.06 }), lidGeo = new THREE.SphereGeometry(EYE_R * 1.075, 26, 12, 0, 2 * PI, 0, PI / 2), lidMat = new THREE.MeshStandardMaterial({ color: 0x7a5238, roughness: 0.9, side: THREE.DoubleSide }), lash = new THREE.TorusGeometry(EYE_R * 1.08, 0.0075, 6, 36).rotateX(PI / 2), lashMat = cloth(0x22140d), spark = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.eyes = [-1, 1].map(s => {
      const socket = new THREE.Group(); socket.position.set(s * EYE[0], EYE[1], EYE[2]); socket.rotation.set(-0.02, s * 0.2, 0); head.add(socket);
      const ball = add(socket, globe, wet); ball.castShadow = false; const top = add(socket, lidGeo, lidMat), low = add(socket, lidGeo, lidMat); top.castShadow = low.castShadow = false; add(top, lash, lashMat).castShadow = false;
      const a = add(socket, new THREE.CircleGeometry(0.0225, 18), spark), c = add(socket, new THREE.CircleGeometry(0.0095, 12), spark); for (const [m, p] of [[a, [-0.034 - s * 0.012, 0.038, EYE_R]], [c, [0.03 - s * 0.012, -0.032, EYE_R]]]) { const L = Math.hypot(...p), k = (EYE_R * 1.03) / L; m.position.set(p[0] * k, p[1] * k, p[2] * k); m.lookAt(p[0] * 9, p[1] * 9, p[2] * 9); m.rotation.set(-p[1] / p[2], p[0] / p[2], 0); m.castShadow = m.receiveShadow = false; }
      return { ball, top, low, sparks: [a, c] };
    });

    // Uszy: długie listki, w środku różowe
    const leaf = inner => { const pos = [], idx = [], rest = [], m = 14, n = 9; for (let i = 0; i <= m; i++) for (let j = 0; j <= n; j++) { const t = i / m, u = (j / n) * 2 - 1, w = 0.128 * Math.sin(PI * clamp(t * 0.86 + 0.13, 0, 1)) ** 0.85 * (inner ? 0.8 : 1), x = t * 0.5, y = u * w + t * t * 0.02, z = (1 - u * u) * -0.062 * (1 - t * 0.6) + (inner ? 0.012 : 0) - t * t * 0.03; pos.push(x, y, z); rest.push(x, y, z); if (i < m && j < n) { const a = i * (n + 1) + j; idx.push(a, a + n + 1, a + 1, a + 1, a + n + 1, a + n + 2); } } return mesh(pos, null, idx, rest); };
    const outer = leaf(false), innerGeo = leaf(true), earMat = furMaterial(`return mix(${glsl(FUR)}, ${glsl(DARK)}, smoothstep(.3, .5, p.x)) / .7;`, {}), pink = cloth(0xf0bfa0, { side: THREE.DoubleSide, roughness: 0.95 }); earMat.side = THREE.DoubleSide;
    this.ears = [-1, 1].map(s => { const pivot = new THREE.Group(), g = new THREE.Group(); pivot.position.set(s * 0.275, 0.13, -0.02); g.scale.x = s; pivot.add(g); add(g, outer, earMat); add(g, innerGeo, pink); head.add(pivot); return pivot; });

    // Rogi z pierścieniami, zagięte do tyłu jak hak
    const horn = cord([[0, 0, 0], [0.012, 0.16, 0.012], [0.035, 0.33, -0.005], [0.075, 0.435, -0.055], [0.1, 0.44, -0.135], [0.105, 0.375, -0.175]], t => lerp(0.043, 0.009, t ** 1.25) * (1 + 0.09 * Math.sin(t * 95) * (1 - smooth(0.5, 0.7, t))), 90, 12), hornMat = new THREE.MeshPhysicalMaterial({ color: HORN, roughness: 0.5, clearcoat: 0.25 });
    for (const s of [-1, 1]) { const g = new THREE.Group(); g.position.set(s * 0.1, 0.33, 0.1); g.scale.x = s; head.add(g); add(g, horn, hornMat); }

    // Kaszkiet kolarski: czasza z paskami i krótki daszek
    const cap = this.cap = new THREE.Group(); cap.position.set(0, 0.05, -0.03); cap.rotation.x = -0.2; head.add(cap);
    const capMat = cloth(YELLOW, { side: THREE.DoubleSide }); capMat.customProgramCacheKey = () => 'kaszkiet'; capMat.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvAt = position;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt;').replace('#include <color_fragment>', `float ax = abs(vAt.x), w = fwidth(ax); vec3 c = diffuseColor.rgb; c = mix(${glsl(0xffffff)}, c, smoothstep(.088 - w, .088 + w, ax)); c = mix(${glsl(RED)}, c, smoothstep(.05 - w, .05 + w, ax)); float seam = abs(ax - .2 - .1 * vAt.y); c *= mix(.8, 1., smoothstep(.002, .008, seam)); diffuseColor.rgb = c;`); };
    add(cap, new THREE.SphereGeometry(1, 40, 16, 0, 2 * PI, 0, 1.24).scale(0.372, 0.385, 0.383), capMat);
    // Daszek podwinięty do góry, jak w kolarskim kaszkiecie, z imieniem pod spodem
    const peak = new THREE.MeshStandardMaterial({ map: paint(512, 128, g => { g.fillStyle = css(GREEN); g.fillRect(0, 0, 512, 128); g.fillStyle = '#fff'; g.font = '700 84px "Barlow Condensed", "Arial Narrow", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('HALINA', 256, 72); }), roughness: 0.8, side: THREE.DoubleSide }); peak.emissiveMap = peak.map; peak.emissive.set(0x999999);
    // Napisy czekają na krój pisma gry, który może się wczytać później niż model.
    document.fonts?.load('700 66px "Barlow Condensed"', 'HALINA SZPRYCHA').then(() => { front.again(); peak.map.again(); }, () => {});
    { const pos = [], idx = [], uv2 = [], m = 26, n = 5, y0 = 0.385 * Math.cos(1.24), r0 = Math.sin(1.24); for (let i = 0; i <= m; i++) for (let j = 0; j <= n; j++) { const v = (i / m) * 2 - 1, a = v * 0.98, t = j / n, up = 0.15 * Math.max(0, 1 - Math.abs(v) ** 2.6) ** 0.6 * t, out = 0.016 + up * 0.12 - up * up * 1.1; pos.push(Math.sin(a) * (0.372 * r0 + out), y0 - 0.012 + up, Math.cos(a) * (0.383 * r0 + out)); uv2.push((v + 1) / 2, (up + 0.012) / 0.165); if (i < m && j < n) { const k = i * (n + 1) + j; idx.push(k, k + 1, k + n + 1, k + n + 1, k + 1, k + n + 2); } } const g = mesh(pos, null, idx); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv2, 2)); add(cap, g, peak); }
    add(cap, new THREE.TorusGeometry(1, 0.028, 6, 48).rotateX(PI / 2).scale(0.372 * Math.sin(1.24) + 0.002, 0.42, 0.383 * Math.sin(1.24) + 0.002), cloth(0xe0a800), [0, 0.385 * Math.cos(1.24), 0]);
    add(cap, new THREE.SphereGeometry(0.022, 10, 8), cloth(0xe0a800), [0, 0.387, 0]);

    // Szyja, ręce i nogi
    this.neck = new Limb(even(0, 1, 9, t => lerp(0.158, 0.185, t)), 20, g => furry(g, NECK_COAT, { len: 0.05 })); model.add(this.neck.mesh);
    const toe = s => skin((x, y, z) => melt(ell(x, y, z, [0, -0.052, 0], [0.043, 0.082, 0.062]), ell(x, y, z, [s * 0.008, 0.005, 0], [0.04, 0.035, 0.05]), 0.03), [-0.08, -0.16, -0.09], [0.08, 0.07, 0.09], 0.016), toes = [toe(-1), toe(1)];
    // Racica stojąca na ziemi: płaska od spodu i wysunięta do przodu
    const step = s => skin((x, y, z) => Math.max(melt(ell(x, y, z, [s * 0.006, -0.13, 0.05], [0.07, 0.15, 0.14]), ell(x, y, z, [0, -0.01, 0], [0.064, 0.07, 0.085]), 0.06), -0.2 - y), [-0.1, -0.24, -0.12], [0.1, 0.1, 0.21], 0.022), feet = [step(-1), step(1)];
    const hoof = (k, set = toes) => { const g = new THREE.Group(); g.toes = [-1, 1].map((s, i) => { const p = new THREE.Group(); p.position.set(s * (set === feet ? 0.06 : 0.036), 0, 0); add(p, set[i], dark); g.add(p); return p; }); g.scale.setScalar(k); model.add(g); return g; };
    const tube = (rings, mat) => { const l = new Limb(rings, 18, g => new THREE.Mesh(g, mat)); l.mesh.castShadow = l.mesh.receiveShadow = true; model.add(l.mesh); return l; }, fur = (rings, o) => { const l = new Limb(rings, 13, g => furry(g, LIMB_COAT, o)); model.add(l.mesh); return l; };
    const cuff = cloth(YELLOW);
    this.arms = [-1, 1].map(s => ({ s, long: 0.7, parts: [tube([[0, 0.03], [0.02, 0.1], [0.07, 0.125], ...even(0.13, 0.44, 10, t => lerp(0.132, 0.108, (t - 0.13) / 0.31))], sleeve), tube([[0.425, 0.108], [0.43, 0.114], [0.462, 0.114], [0.467, 0.108], [0.469, 0.05]], cuff), fur(even(0.42, 1, 12, t => 0.077 - 0.016 * smooth(0.5, 0.86, t) + 0.006 * smooth(0.9, 1, t)), { len: 0.03 })], hoof: hoof(1) }));
    this.legs = [-1, 1].map(s => ({ s, long: 0.75, parts: [tube([[0, 0.12], [0.02, 0.17], ...even(0.06, 0.4, 9, t => lerp(0.178, 0.14, t / 0.4)), [0.41, 0.135], [0.412, 0.06]], shorts), tube([[0.375, 0.142], [0.38, 0.145], [0.405, 0.144], [0.412, 0.138]], sleeve), fur(even(0.37, 0.72, 8, t => 0.106 - 0.02 * smooth(0.45, 0.7, t)), { len: 0.03 }), tube([[0.62, 0.06], [0.622, 0.109], [0.632, 0.112], ...even(0.67, 1, 8, t => 0.101 - 0.012 * smooth(0.67, 0.9, t))], white), tube([[0.672, 0.095], [0.675, 0.1115], [0.722, 0.1085], [0.725, 0.09]], red)], hoof: hoof(1, feet) }));

    // Rekwizyty: stoper, notes i ołówek
    const P2 = this.props = { stoper: new THREE.Group(), notes: new THREE.Group(), olowek: new THREE.Group() }; for (const g of Object.values(P2)) { g.visible = false; model.add(g); }
    const face2 = paint(256, 256, g => { g.fillStyle = '#fff'; g.fillRect(0, 0, 256, 256); g.translate(128, 128); g.fillStyle = '#14211d'; for (let i = 0; i < 60; i++) { g.save(); g.rotate((i / 30) * PI); g.fillRect(i % 5 ? -1.5 : -4, -112, i % 5 ? 3 : 8, i % 5 ? 10 : 22); g.restore(); } g.font = '700 34px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; for (const n of [15, 30, 45, 60]) g.fillText(n, Math.sin((n / 30) * PI) * 70, -Math.cos((n / 30) * PI) * 70); });
    add(P2.stoper, new THREE.CylinderGeometry(0.135, 0.135, 0.05, 32).rotateX(PI / 2), steel); add(P2.stoper, new THREE.CircleGeometry(0.115, 32), new THREE.MeshStandardMaterial({ map: face2, roughness: 0.35 }), [0, 0, 0.0265]); add(P2.stoper, new THREE.CylinderGeometry(0.02, 0.02, 0.05, 12), steel, [0, 0.155, 0]); add(P2.stoper, new THREE.CylinderGeometry(0.032, 0.032, 0.025, 14), red, [0, 0.185, 0]);
    this.hand = new THREE.Group(); this.hand.position.z = 0.03; add(this.hand, new THREE.BoxGeometry(0.009, 0.1, 0.004), red, [0, 0.04, 0]); P2.stoper.add(this.hand);
    const sheet = paint(256, 320, g => { g.fillStyle = '#fff'; g.fillRect(0, 0, 256, 320); g.fillStyle = '#14211d'; g.font = '700 34px sans-serif'; g.fillText('PLAN', 24, 48); g.lineWidth = 7; for (let i = 0; i < 5; i++) { const y = 86 + i * 44; g.fillStyle = '#aebbb5'; g.fillRect(66, y, [150, 120, 160, 100, 135][i], 11); g.strokeStyle = i < 3 ? css(GREEN) : '#cfd8d3'; g.beginPath(); if (i < 3) { g.moveTo(26, y + 6); g.lineTo(36, y + 16); g.lineTo(52, y - 6); } else g.rect(28, y - 6, 22, 22); g.stroke(); } });
    add(P2.notes, new THREE.BoxGeometry(0.4, 0.5, 0.022), cloth(0x8a5f3c)); add(P2.notes, new THREE.PlaneGeometry(0.35, 0.44), new THREE.MeshStandardMaterial({ map: sheet, roughness: 0.9 }), [0, -0.015, 0.0125]); add(P2.notes, new THREE.BoxGeometry(0.16, 0.045, 0.045), steel, [0, 0.235, 0.012]);
    add(P2.olowek, new THREE.CylinderGeometry(0.013, 0.013, 0.24, 6), cuff, [0, 0.05, 0]); add(P2.olowek, new THREE.ConeGeometry(0.013, 0.04, 6).rotateX(PI), cloth(0xe9c79a), [0, -0.09, 0]); add(P2.olowek, new THREE.CylinderGeometry(0.0135, 0.0135, 0.025, 6), red, [0, 0.18, 0]);

    // Miękki cień pod nogami
    const soft = paint(128, 128, g => { const f = g.createRadialGradient(64, 64, 4, 64, 64, 62); f.addColorStop(0, 'rgba(10,18,16,.62)'); f.addColorStop(0.55, 'rgba(10,18,16,.3)'); f.addColorStop(1, 'rgba(10,18,16,0)'); g.fillStyle = f; g.fillRect(0, 0, 128, 128); });
    this.blob = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.95).rotateX(-PI / 2), new THREE.MeshBasicMaterial({ map: soft, transparent: true, depthWrite: false })); this.blob.position.y = 0.004; this.scene.add(this.blob);
  }

  // ---------- co ma robić ----------
  /** Nowa mina i poza. Postać przechodzi do nich płynnie z tego, co robiła. */
  set({ mood = 'spokoj', pose = 'spokoj' }) {
    const M = MOODS[mood] ?? MOODS.spokoj, q = POSES[pose] ?? POSES.spokoj; this.mood = mood; this.pose = pose; this.age = 0;
    this.#aim(q); Object.assign(this.goal, { lips: M.lips, brow: M.brow, ears: M.ears, lid: M.lid, low: M.low, blush: M.blush, nod: M.nod });
    if (mood === 'radosc') this.hop = -0.35;
    this.props.stoper.visible = q.prop === 'stoper'; this.props.notes.visible = this.props.olowek.visible = q.prop === 'notes';
  }
  #aim(q) { q.l.e.forEach((v, i) => { this.goal[`le${i}`] = i ? v : -v; }); q.l.h.forEach((v, i) => { this.goal[`lh${i}`] = i ? v : -v; }); q.r.e.forEach((v, i) => { this.goal[`re${i}`] = v; }); q.r.h.forEach((v, i) => { this.goal[`rh${i}`] = v; }); this.goal.thumb = q.thumb ?? 0; this.goal.turn = q.turn ?? 0; }
  #snap() { Object.assign(this.now, this.goal); for (const k in this.goal) this.speed[k] = 0; Object.assign(this.now, { yaw: 0, pitch: 0, roll: 0, ex: 0, ey: 0, open: 0, shut: 0 }); }
  /** Patrzy tam, gdzie ostatnio dotknięto ekranu. */
  #watch(e) { if (!this.box) return; const r = this.canvas.getBoundingClientRect(); if (!r.width) return; this.look = [clamp((e.clientX - r.left - r.width / 2) / 420, -1, 1), clamp((e.clientY - r.top - r.height * 0.3) / 420, -1, 1)]; this.lookAt = this.time; }

  // ---------- ruch ----------
  step(dt, talking = false) {
    this.time += dt; this.age += dt; this.hop += dt;
    const { now, speed, goal, time: t } = this, S = Math.sin;
    // Po chwili ręka wraca na biodro, żeby nikt nie machał bez końca.
    if (this.age > 5.5 && (this.pose === 'macha' || this.pose === 'wskazuje' || this.pose === 'kciuk')) { this.pose = 'spokoj'; this.#aim(POSES.spokoj); }
    const arm = /^[lr][eh]\d$/;
    for (const k in goal) { const hard = arm.test(k), K = hard ? 95 : 60, C = hard ? 12.5 : 14; for (let n = Math.ceil(dt / 0.012), d = dt / n; n--; ) { speed[k] += ((goal[k] - now[k]) * K - speed[k] * C) * d; now[k] += speed[k] * d; } }
    const near = (k, v, rate) => { now[k] += (v - now[k]) * (1 - Math.exp(-dt * rate)); };
    if (t > this.blinkAt) { this.blink = 0; this.blinkAt = t + 1.6 + Math.random() * 4; if (Math.random() < 0.18) this.blinkAt = t + 0.32; }
    if (this.blink !== undefined) { this.blink += dt; if (this.blink > 0.2) this.blink = undefined; }
    if (t > this.twitchAt) { this.twitchAt = t + 2.5 + Math.random() * 5; this.twitch = { t: 0, s: Math.random() < 0.5 ? 0 : 1 }; }
    if (t > this.glanceAt) { this.glanceAt = t + 1.6 + Math.random() * 3; this.glance = [(Math.random() - 0.5) * 0.5, (Math.random() - 0.5) * 0.24]; }
    const seen = this.lookAt !== undefined && t - this.lookAt < 2.4, [lx, ly] = seen ? this.look : talking ? [0, 0] : this.glance ?? [0, 0], turn = now.turn + this.spin;
    near('yaw', lx * 0.5 + S(t * 0.7) * 0.05, 5); near('pitch', ly * 0.3 + (talking ? S(t * 7.3) * 0.035 + S(t * 4.1) * 0.03 : S(t * 0.9) * 0.02), talking ? 14 : 5); near('roll', S(t * 0.53) * 0.05 + (this.mood === 'troska' ? 0.12 : 0) - lx * 0.05, 4);
    near('ex', lx * 0.42, 16); near('ey', ly * 0.3, 16);
    // Usta: sylaby o nierównej długości
    const word = talking ? clamp(0.35 + 0.5 * S(t * 19) + 0.35 * S(t * 11.3 + 1) + 0.15 * S(t * 31), 0, 1) : 0; near('open', word, 30);
    this.talking = talking;
    if (!this.held) this.spin *= Math.exp(-dt * 2.2);
    this.turnNow = turn;
    this.pose3d();
  }
  /** Ustawia bryły według bieżących wartości. */
  pose3d() {
    const { now: q, time: t, model, body, head } = this, S = Math.sin, wave = this.pose === 'macha' && this.age > 0.25 ? S(this.age * 11) * smooth(0.25, 0.6, this.age) * smooth(5.4, 4.6, this.age) : 0, pump = this.pose === 'kciuk' ? Math.max(0, S(this.age * 5.5)) * smooth(2.6, 1.6, this.age) : 0, point = this.pose === 'wskazuje' ? S(this.age * 5) * smooth(3, 1.5, this.age) * 0.03 : 0;
    // Podskok z radości: przykucnięcie, lot i lądowanie
    const u = this.hop, dip = u < 0 ? smooth(-0.35, -0.08, u) * 0.11 : u < 0.4 ? 0 : 0.09 * S(clamp((u - 0.4) / 0.3, 0, 1) * PI), air = u > 0 && u < 0.4 ? 3.2 * u * (0.4 - u) : 0, breath = S(t * 1.75), sway = S(t * 0.62) * 0.028;
    model.rotation.y = this.turnNow ?? 0; model.position.y = air; this.blob.scale.setScalar(1 - air * 1.2); this.blob.material.opacity = 1 - air * 1.6;
    const lift = -dip + breath * 0.004;
    body.position.set(sway, lift, 0); body.rotation.set(dip * 0.5, 0, -sway * 0.9); body.scale.set(1 + breath * 0.007, 1 + breath * 0.004, 1 + breath * 0.02);
    const from = (x, y, z) => { const a = -sway * 0.9, by = y; return [sway + x * Math.cos(a) - by * S(a), lift + x * S(a) + by * Math.cos(a) + breath * 0.006, z + dip * 0.5 * by * 0.35]; };
    // Głowa zostaje zwrócona do patrzącego, nawet gdy tułów się obraca.
    const top = from(0, 1.6, -0.02); head.position.set(top[0], top[1] + 0.595 + S(t * 1.75 - 0.5) * 0.005, top[2] + 0.055);
    const face = clamp(-(this.turnNow ?? 0) * 0.75, -0.7, 0.7) + q.yaw; head.rotation.set(q.pitch + q.nod + dip * 0.6 - pump * 0.05, face, q.roll + wave * 0.03, 'YXZ');
    this.neck.long = 0.45; const nape = [head.position.x - S(face) * 0.12, head.position.y - 0.27, head.position.z - 0.1]; this.neck.bend(k => mix3([top[0], top[1] - 0.12, top[2] - 0.01], nape, k));
    // Mina
    const open = q.open * (this.mood === 'troska' ? 0.6 : 1); this.jaw.rotation.x = open * 0.46; this.inside.visible = this.tongue.visible = open > 0.06;
    const { smile, flat, sad, up, mid, down } = this.curves, m = q.lips, w = q.brow, along = pts => k => { const x = k * (N - 1), i = Math.min(N - 2, Math.floor(x)); return mix3(pts[i], pts[i + 1], x - i); }, blend = (a, b, k) => a.map((p, i) => mix3(p, b[i], k));
    const mouth = m >= 0 ? blend(flat, smile, clamp(m, 0, 1.15)) : blend(flat, sad, clamp(-m, 0, 1.1)); this.lips.long = 0.4; this.lips.bend(along(mouth));
    const arch = w >= 0 ? blend(mid, up, clamp(w + open * 0.2, 0, 1.2)) : blend(mid, down, clamp(-w, 0, 1.1)); for (const b of this.brows) { b.long = 0.18; b.bend(along(b.side < 0 ? arch.map(flip).reverse() : arch)); }
    shine.uBlush.value = clamp(q.blush, 0, 1);
    const shut = Math.max(this.blink !== undefined ? S(clamp(this.blink / 0.18, 0, 1) * PI) : 0, this.force ?? 0);
    this.eyes.forEach((e, i) => { e.ball.rotation.set(q.ey * 0.9, clamp(q.ex + (i ? -0.2 : 0.2) - 0, -0.6, 0.6) , 0); e.top.rotation.x = lerp(-0.72 + q.lid * 0.8 + Math.max(0, q.ey) * 0.5, 0.62, shut); const low = lerp(0.98, 0.42, clamp(q.low, 0, 1)); e.low.rotation.x = PI + lerp(low, Math.min(low, 0.56), shut); for (const k of e.sparks) k.visible = shut < 0.5; });
    this.ears.forEach((e, i) => { const s = i ? 1 : -1, tw = this.twitch && this.twitch.s === i ? S(clamp((this.twitch.t += 0.016) / 0.26, 0, 1) * PI * 2) * 0.22 : 0; e.rotation.set(-0.15 + tw * 0.6, s * (-0.32 + q.ears * 0.1), s * (0.42 + q.ears * 0.55 + tw + S(t * 1.1 + i) * 0.02)); });
    this.whistle.rotation.z = S(t * 1.3) * 0.05 + sway * 2; this.tail.rotation.set(0.1, 0, this.mood === 'radosc' ? S(t * 14) * 0.35 * smooth(3, 1, this.age) : S(t * 1.2) * 0.05);
    // Ręce
    this.arms.forEach(a => {
      const k = a.s < 0 ? 'l' : 'r', right = a.s > 0, sh = from(a.s * 0.225, 1.435, -0.01), e = [q[`${k}e0`] + (right ? wave * 0.03 : 0), q[`${k}e1`] + breath * 0.008 + lift, q[`${k}e2`]], h = [q[`${k}h0`] + (right ? wave * 0.13 + point : 0), q[`${k}h1`] + lift * 0.9 + (right ? pump * 0.07 : 0), q[`${k}h2`]], path = joint(sh, e, h); let d;
      for (const p of a.parts) { p.long = a.long; d = p.bend(path) ?? d; }
      const g = a.hoof; g.position.set(h[0], h[1], h[2]); g.quaternion.setFromUnitVectors(DOWN, V.set(...d)); g.rotateY(right ? -0.4 : 0.4);
      const th = right ? q.thumb : 0; g.toes[0].rotation.set(0, 0, -0.06); g.toes[1].rotation.set(0, 0, 0.06); if (right) { g.toes[0].rotation.x = -th * 0.1; g.toes[1].rotation.x = th * 1.25; g.toes[1].position.y = -th * 0.03; }
    });
    // Nogi: racice stoją w miejscu, a kolana uginają się przy podskoku
    this.legs.forEach(a => { const hip = from(a.s * 0.165, 0.79, 0), foot = [a.s * 0.2, 0.19, -0.01], knee = [lerp(hip[0], foot[0], 0.5) + a.s * 0.012, 0.52 - dip * 0.5, 0.045 + dip * 1.3], path = joint(hip, knee, foot); for (const p of a.parts) { p.long = a.long; p.bend(path); } a.hoof.position.set(foot[0], 0.2, foot[2] + 0.015); a.hoof.rotation.set(0, a.s * 0.2, 0); });
    // To, co trzyma w racicach
    const { stoper, notes, olowek } = this.props, rh = this.arms[1].hoof.position, lh = this.arms[0].hoof.position;
    if (stoper.visible) { stoper.position.set(rh.x - 0.06, rh.y + 0.1, rh.z + 0.1); stoper.rotation.set(-0.12, -(this.turnNow ?? 0) * 0.6, 0.12); this.hand.rotation.z = -Math.floor(t * 5) * (PI / 30); }
    if (notes.visible) { const scrib = this.talking ? 0 : 1; notes.position.set(lh.x + 0.13, lh.y + 0.16, lh.z + 0.02); notes.rotation.set(-0.5, 0.16, 0.1); olowek.position.set(rh.x - 0.03 + S(t * 9) * 0.012 * scrib, rh.y - 0.02 + S(t * 6.1) * 0.01 * scrib, rh.z + 0.09); olowek.rotation.set(0.5, 0, -0.5 + S(t * 9) * 0.06 * scrib); }
  }

  // ---------- rysowanie ----------
  /** Mniej włosków, cieni i pikseli na słabszym urządzeniu. */
  detail(level) {
    if (level === this.level) return;
    const n = [0, 9, 14][level], shade = this.level > 0 !== level > 0 || this.level < 0; this.level = level; shine.uShells.value = n || 1; shine.uBase.value = n ? 0.7 : 1; this.renderer.shadowMap.enabled = this.level > 0; this.key.castShadow = this.level > 0;
    this.scene.traverse(o => { if (o.userData.shells) { o.visible = n > 0; o.geometry.instanceCount = n; } if (o.material && shade) o.material.needsUpdate = true; }); this.size = 0;
  }
  /** Wielkość płótna i kadr. */
  frame(part, w, h) {
    const k = clamp(devicePixelRatio || 1, [1, 1.25, 1.5][this.level], [1.25, 1.6, 2][this.level]), key = `${part}/${w}/${h}/${k}`; if (this.size === key || !w) return; this.size = key;
    const [cx, cy, fw, fh] = FRAMES[part], far = 9.5; this.renderer.setPixelRatio(k); this.renderer.setSize(w, h, false);
    const c = this.camera; c.aspect = w / h; c.fov = (Math.atan(Math.max(fh, fw / c.aspect) / 2 / far) * 360) / PI; c.position.set(cx, cy + 0.45, far); c.lookAt(cx, cy, 0); c.updateProjectionMatrix();
    shine.uDens.value = clamp(((w * k) / fw) / 3.4, 26, 62); this.blob.visible = part === 'cala';
  }
  draw() { this.renderer.render(this.scene, this.camera); }

  /** Przenosi postać do ramki na ekranie i rusza pętlę, która sama gaśnie, gdy ramka zniknie. */
  show(box, { mood, pose, part = 'cala', solo = true }) {
    // solo: nic innego się nie rysuje. Obok sceny z rowerzystą wystarcza połowa klatek i mniej włosków.
    this.box = box; this.part = part; this.solo = solo ? 1 : 0; this.gap = solo ? 13.7 : 30; this.waited = 0; this.slow = 0; this.avg = 16; this.hold = 800; this.was = 0; this.detail(this.levels[this.solo]); box.append(this.canvas); this.set({ mood, pose });
    if (!this.running) { this.running = true; this.last = 0; requestAnimationFrame(q => this.#loop(q)); }
  }
  #loop(at) {
    const { box } = this;
    if (this.lost || !box || (!box.isConnected && ++this.waited > 90)) { this.running = false; this.box = null; return; }
    requestAnimationFrame(q => this.#loop(q));
    const raw = at - (this.seen || at - 16); this.seen = at;
    if (!box.isConnected || document.hidden || !this.ready) { this.last = at; return; }
    this.#govern(raw);
    const ms = at - (this.last ||= at - 40); if (ms < this.gap) return; this.last = at;
    this.step(Math.min(ms / 1000, 0.05), box.classList.contains('mowi')); this.frame(this.part, box.clientWidth, box.clientHeight); this.draw();
  }
  /** Gdy obraz zwalnia, najpierw ubywa włosków na Halinie, a dopiero potem grafiki gry. Jeśli to nic nie daje, włoski wracają. */
  #govern(raw) {
    const s = this.solo; if (raw > 250 || this.done[s]) return;
    this.avg += (raw - this.avg) * 0.05; if ((this.hold -= raw) > 0) return;
    if (this.avg <= 19.5) { this.slow = 0; if (this.hold < -1500) this.was = 0; return; }
    if ((this.slow += raw) < 1200) return;
    this.slow = 0;
    if (this.level) { if (!this.was) { this.was = this.avg; this.from = this.level; } this.hold = 1200; this.detail((this.levels[s] = this.level - 1)); return; }
    if (this.was && this.avg > this.was * 0.94) this.detail((this.levels[s] = this.from));
    this.done[s] = true; this.was = 0;
  }
  /** Jedna nieruchoma klatka, na przykład przy wyłączonych animacjach. */
  still(box, { mood, pose, part = 'cala' }) { this.box = null; this.detail(this.levels[1]); box.append(this.canvas); this.set({ mood, pose }); this.#snap(); this.hop = 9; this.age = 9; this.turnNow = this.now.turn; const go = () => { if (!box.isConnected) return; this.pose3d(); this.frame(part, box.clientWidth, box.clientHeight); this.draw(); }; requestAnimationFrame(go); }
  /** Czy jeszcze może oddać trochę swojej grafiki, zanim zacznie ustępować reszta obrazu. */
  get spare() { return Boolean(this.running && this.box?.isConnected && this.level > 0 && !this.done[this.solo]); }
  /** Trzy zdjęcia głowy szerokości w do podpowiedzi w czasie jazdy: spokój, otwarte usta, zamknięte oczy. Podczas jazdy nic się już nie liczy. */
  portrait(mood, w) {
    const h = Math.round((w * 15) / 16);
    this.box = null; this.detail(Math.max(1, this.levels[1])); this.set({ mood, pose: 'spokoj' }); this.#snap(); this.hop = 9; this.turnNow = -0.28; this.blink = undefined; this.now.yaw = 0.05; const k = clamp(devicePixelRatio || 1, [1, 1.25, 1.5][this.level], [1.25, 1.6, 2][this.level]); this.frame('glowa', Math.round((w * 2) / k), Math.round((h * 2) / k)); // dwa razy większe, więc krawędzie futra się wygładzą
    const shots = [[0, 0], [0.85, 0], [0, 1]].map(([open, shut]) => { this.now.open = open; this.force = shut; this.pose3d(); this.draw(); const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(this.canvas, 0, 0, w, h); return c; });
    this.force = 0; this.now.open = 0; return shots;
  }
  /** Palcem można ją obrócić, a puszczona wraca. */
  grab(box) {
    let x = null; box.addEventListener('pointerdown', e => { x = e.clientX; this.held = true; box.setPointerCapture(e.pointerId); }); box.addEventListener('pointermove', e => { if (x === null) return; this.spin += (e.clientX - x) * 0.012; x = e.clientX; });
    for (const n of ['pointerup', 'pointercancel']) box.addEventListener(n, () => { x = null; this.held = false; this.spin = ((this.spin + PI) % (2 * PI) + 2 * PI) % (2 * PI) - PI; });
  }
}
const DOWN = new THREE.Vector3(0, -1, 0), V = new THREE.Vector3();

let one = null, broken = false;
/** Czy Halina właśnie rysuje dodatkowe klatki. Pytanie nie buduje modelu. */
export const spare = () => Boolean(one?.spare);
/** Jedna Halina na całą grę. Zwraca null, gdy urządzenie nie uruchomi drugiego obrazu 3D. */
export function halina() {
  if (broken || one?.lost) return null;
  try { return (one ??= new Halina()); } catch (e) { console.warn('Halina zostaje rysunkiem', e.message); broken = true; return null; }
}
