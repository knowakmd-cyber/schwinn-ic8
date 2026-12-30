// Modele drzew, domów i innych ozdób, budowane w kodzie z prostych brył.
// Każdy model to jedna siatka z kolorami wierzchołków, więc cały rodzaj rysuje się jednym poleceniem.
// Nazwa z „^” to wersja z bliska, bez dopisku średnia, z „~” na daleki plan.

import * as THREE from 'three';
import { clamp, lerp, rng, smooth } from './util.js';
import { GRAIN } from './materials.js';

const V = new THREE.Vector3(), N = new THREE.Vector3(), M = new THREE.Matrix4(), E = new THREE.Euler(), Q = new THREE.Quaternion(), C = new THREE.Color(), S3 = new THREE.Vector3(), N3 = new THREE.Matrix3();
const LEAF = -0.75; // liście prześwitują pod światło

/** Liczba w tysięcznych razem ze znakiem, także dla zera od strony ujemnej. */
const milli = v => Math.round(Math.abs(v) * 1000) * 2 + (v < 0 ? 1 : 0);
/** Normalne płaskich trójkątów, trzy razy ta sama na trójkąt. */
function facets(P, I, count) {
  const out = new Float32Array(count * 3);
  for (let i = 0; i < count; i += 3) {
    const a = (I ? I[i] : i) * 3, b = (I ? I[i + 1] : i + 1) * 3, c = (I ? I[i + 2] : i + 2) * 3, ux = P[c] - P[b], uy = P[c + 1] - P[b + 1], uz = P[c + 2] - P[b + 2], vx = P[a] - P[b], vy = P[a + 1] - P[b + 1], vz = P[a + 2] - P[b + 2];
    const x = Math.fround(uy * vz - uz * vy), y = Math.fround(uz * vx - ux * vz), z = Math.fround(ux * vy - uy * vx), L = 1 / (Math.sqrt(x * x + y * y + z * z) || 1);
    for (let k = i * 3; k < i * 3 + 9; k += 3) { out[k] = x * L; out[k + 1] = y * L; out[k + 2] = z * L; }
  }
  return out;
}
/** Gładkie normalne siatki z indeksem: suma po trójkątach wokół wierzchołka. */
function smoothed(P, I) {
  const out = new Float32Array(P.length);
  for (let i = 0; i < I.length; i += 3) {
    const a = I[i] * 3, b = I[i + 1] * 3, c = I[i + 2] * 3, ux = P[c] - P[b], uy = P[c + 1] - P[b + 1], uz = P[c + 2] - P[b + 2], vx = P[a] - P[b], vy = P[a + 1] - P[b + 1], vz = P[a + 2] - P[b + 2], x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
    out[a] += x; out[a + 1] += y; out[a + 2] += z; out[b] += x; out[b + 1] += y; out[b + 2] += z; out[c] += x; out[c + 1] += y; out[c + 2] += z;
  }
  for (let i = 0; i < out.length; i += 3) { const x = out[i], y = out[i + 1], z = out[i + 2], L = 1 / (Math.sqrt(x * x + y * y + z * z) || 1); out[i] = x * L; out[i + 1] = y * L; out[i + 2] = z * L; }
  return out;
}
/** Kula wokół wszystkich punktów, środek w środku pudełka. */
function around(P) {
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity]; let far = 0;
  for (let i = 0; i < P.length; i++) { const k = i % 3, v = P[i]; if (v < lo[k]) lo[k] = v; if (v > hi[k]) hi[k] = v; }
  const x = (lo[0] + hi[0]) * 0.5, y = (lo[1] + hi[1]) * 0.5, z = (lo[2] + hi[2]) * 0.5;
  for (let i = 0; i < P.length; i += 3) { const a = P[i] - x, b = P[i + 1] - y, c = P[i + 2] - z, d = a * a + b * b + c * c; if (d > far) far = d; }
  return new THREE.Sphere(new THREE.Vector3(x, y, z), Math.sqrt(far));
}

/** Skleja bryły. extra = (barwienie egzemplarza, kołysanie, świecenie, połysk; ujemny połysk to liść). */
export class Builder {
  constructor(seed = 1) { this.p = []; this.n = []; this.c = []; this.e = []; this.s = []; this.r = rng(seed); }

  /** Współrzędne faktury w metrach dla trójkątów od wierzchołka `from`: poziomo i w górę po powierzchni. */
  #map(from, kind) {
    for (let i = from; i < this.p.length / 3; i += 3) {
      const P = k => this.p.slice((i + k) * 3, (i + k) * 3 + 3), [a, b, c] = [P(0), P(1), P(2)], n = norm(cross([0, 1, 2].map(k => b[k] - a[k]), [0, 1, 2].map(k => c[k] - a[k])));
      const t = Math.abs(n[1]) > 0.96 ? [1, 0, 0] : norm([n[2], 0, -n[0]]), u = Math.abs(n[1]) > 0.96 ? [0, 0, 1] : cross(n, t);
      for (const q of [a, b, c]) this.s.push(q[0] * t[0] + q[1] * t[1] + q[2] * t[2], q[0] * u[0] + q[1] * u[1] + q[2] * u[2], kind);
    }
  }

  add(geo, color, { at = [0, 0, 0], rot = [0, 0, 0], scale = 1, soft = false, shade = [1, 1], span = null, tint = 0, sway = 0, glow = 0, gloss = 0, jitter = 0, grain = null, cells = null, warm = 0 } = {}) {
    const from = this.p.length / 3, s = Array.isArray(scale) ? scale : [scale, scale, scale], I = geo.index?.array ?? null;
    M.compose(V.set(...at), Q.setFromEuler(E.set(...rot)), S3.set(...s));
    let P = geo.attributes.position.array, nor = geo.attributes.normal?.array;
    if (jitter) {
      // Te same punkty dostają to samo przesunięcie, żeby bryła się nie rozpruła.
      const moved = new Map(), old = P; P = P.slice();
      for (let i = 0; i < P.length; i += 3) {
        const key = (milli(old[i]) * 131072 + milli(old[i + 1])) * 131072 + milli(old[i + 2]); let d = moved.get(key);
        if (!d) moved.set(key, d = [(this.r() - 0.5) * 2 * jitter, (this.r() - 0.5) * 2 * jitter, (this.r() - 0.5) * 2 * jitter]);
        P[i] += d[0]; P[i + 1] += d[1]; P[i + 2] += d[2];
      }
    }
    const count = I ? I.length : P.length / 3, flat = soft ? null : facets(P, I, count);
    let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
    for (let i = 0; i < count; i++) { const k = (I ? I[i] : i) * 3, x = P[k], y = P[k + 1], z = P[k + 2]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; if (z < z0) z0 = z; if (z > z1) z1 = z; }
    const m = M.elements, e = N3.getNormalMatrix(M).elements, round = soft && soft !== 'gladko', mx = (x0 + x1) / 2, my = y0 * 0.65 + y1 * 0.35, mz = (z0 + z1) / 2;
    C.set(color);
    const { r: cr, g: cg, b: cb } = C, { p: outP, n: outN, c: outC, e: outE } = this, tall = y1 - y0 || 1, shaded = typeof shade === 'function', swung = typeof sway === 'function';
    // warm: spód chłodniejszy, wierzch cieplejszy, jak liście w słońcu.
    // Zwykłe tablice zamiast obiektów three.js: tych wierzchołków są setki tysięcy, a gracz czeka na start gry.
    for (let i = 0; i < count; i++) {
      const k = (I ? I[i] : i) * 3, x = P[k], y = P[k + 1], z = P[k + 2]; let a, b, c;
      // Miękkie światło: normalna od środka bryły.
      if (round) { a = x - mx; b = y - my; c = z - mz; } else if (flat) { a = flat[i * 3]; b = flat[i * 3 + 1]; c = flat[i * 3 + 2]; } else { a = nor[k]; b = nor[k + 1]; c = nor[k + 2]; }
      const nx = e[0] * a + e[3] * b + e[6] * c, ny = e[1] * a + e[4] * b + e[7] * c, nz = e[2] * a + e[5] * b + e[8] * c, L = 1 / (Math.sqrt(nx * nx + ny * ny + nz * nz) || 1);
      const X = m[0] * x + m[4] * y + m[8] * z + m[12], Y = m[1] * x + m[5] * y + m[9] * z + m[13], Z = m[2] * x + m[6] * y + m[10] * z + m[14];
      // span: cieniowanie według wysokości w całym modelu, a nie w tej jednej bryle.
      const q = shaded ? shade(X, Y, Z) : lerp(shade[0], shade[1], span ? clamp((Y - span[0]) / (span[1] - span[0]), 0, 1) : (y - y0) / tall), sw = swung ? sway(X, Y, Z) : sway;
      outP.push(X, Y, Z); outN.push(nx * L, ny * L, nz * L); const w = warm ? ((y - y0) / tall - 0.45) * warm : 0; outC.push(cr * q * (1 + w * 0.2), cg * q, cb * q * (1 - w * 0.4)); outE.push(tint, sw > 5 ? sw : sw * Math.max(0, Y), glow, gloss);
    }
    const uv = geo.attributes.uv?.array, size = geo.parameters, at2 = i => (I ? I[i] : i) * 2;
    if (!grain) for (let i = 0; i < count; i++) this.s.push(0, 0, 0);
    else if (cells) for (let i = 0; i < count; i++) this.s.push(uv[at2(i)] * cells[0], uv[at2(i) + 1] * cells[1], GRAIN[grain]); // fasada: ile okien wokół i ile pięter
    else if (grain === 'brzoza') for (let i = 0; i < count; i++) this.s.push(uv[at2(i)], outP[(from + i) * 3 + 1], GRAIN.brzoza); // obrót wokół pnia i wysokość nad ziemią
    else if (uv && size?.radiusTop !== undefined && grain !== 'dachowka' && grain !== 'gont') {
      // Pień i kłoda: faktura owija się wokół, a na szwie spotyka się sama ze sobą.
      const around = Math.max(1, Math.round(Math.PI * (size.radiusTop + size.radiusBottom) * s[0] * 1.1)) / 1.1, high = size.height * s[1];
      for (let i = 0; i < count; i++) this.s.push(uv[at2(i)] * around, uv[at2(i) + 1] * high, GRAIN[grain]);
    } else this.#map(from, GRAIN[grain]);
    return this;
  }

  /** Jeden trójkąt zwrócony w stronę `out`. ks: jasność w każdym rogu, normal: światło (domyślnie płaskie), uv: miejsce w teksturze liści. */
  face(pts, color, { out, ks = [1, 1, 1], normal = null, tint = 0, sway = 0, glow = 0, gloss = 0, both = false, grain = null, uv = null }) {
    let [a, b, c] = pts, [ka, kb, kc] = ks, ta, tb, tc; if (uv) [ta, tb, tc] = uv;
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], wx = c[0] - a[0], wy = c[1] - a[1], wz = c[2] - a[2];
    let x = uy * wz - uz * wy, y = uz * wx - ux * wz, z = ux * wy - uy * wx;
    if (out && x * out[0] + y * out[1] + z * out[2] < 0) { [b, c] = [c, b]; [kb, kc] = [kc, kb]; [tb, tc] = [tc, tb]; x = -x; y = -y; z = -z; }
    const L = Math.sqrt(x * x + y * y + z * z) || 1, flip = normal ? 1 : -1; if (normal) [x, y, z] = normal; else { x /= L; y /= L; z /= L; }
    C.set(color);
    const { r, g, b: bl } = C, kind = GRAIN[grain ?? 'lisc'], put = (p, k, s, t) => {
      this.p.push(p[0], p[1], p[2]); this.n.push(x * s, y * s, z * s); this.c.push(r * k, g * k, bl * k); this.e.push(tint, sway > 5 ? sway : sway * Math.max(0, p[1]), glow, gloss);
      if (uv) this.s.push(t[0], t[1], kind); else if (!grain) this.s.push(0, 0, 0);
    };
    let from = this.p.length / 3;
    put(a, ka, 1, ta); put(b, kb, 1, tb); put(c, kc, 1, tc); if (grain && !uv) this.#map(from, GRAIN[grain]);
    if (both) { from += 3; put(a, ka, flip, ta); put(c, kc, flip, tc); put(b, kb, flip, tb); if (grain && !uv) this.#map(from, GRAIN[grain]); }
    return this;
  }

  /** Powtarzające się wierzchołki są łączone, żeby karta graficzna liczyła je raz. Zabytek stoi w jednym egzemplarzu, więc tam szkoda na to czasu. */
  build(weld = true, detail = 1000) { // detail: na ile części metra zaokrągla się położenie przy łączeniu
    const { p, n, c, e, s } = this, count = p.length / 3, rich = s.some(v => v), index = new Uint32Array(count), kept = new Int32Array(count);
    // Tablica mieszająca na zaokrąglonych liczbach: 16 na wierzchołek, w kolejce od `first`.
    const size = weld ? 2 ** Math.ceil(Math.log2(count * 2 + 2)) : 0, table = new Int32Array(size), first = new Int32Array(weld ? count * 16 : 0), now = new Int32Array(16);
    let total = 0;
    for (let i = 0; i < count; i++) {
      let k = -1, slot = 0;
      if (weld) {
        let h = 17;
        for (let q = 0; q < 3; q++) { const w = i * 3 + q; now[q] = Math.round(p[w] * detail); now[q + 3] = Math.round(n[w] * 100); now[q + 6] = Math.round(c[w] * 100); now[q + 9] = rich ? Math.round(s[w] * 500) : 0; }
        for (let q = 0; q < 4; q++) now[q + 12] = Math.round(e[i * 4 + q] * 100);
        for (let q = 0; q < 16; q++) { h = Math.imul(h ^ now[q], 0x5bd1e995); h ^= h >>> 15; }
        for (slot = h & (size - 1); table[slot]; slot = (slot + 1) & (size - 1)) { const at = (table[slot] - 1) * 16; let q = 0; while (q < 16 && first[at + q] === now[q]) q++; if (q === 16) { k = table[slot] - 1; break; } }
      }
      if (k < 0) { k = total++; kept[k] = i; if (weld) { table[slot] = total; for (let q = 0, at = k * 16; q < 16; q++) first[at + q] = now[q]; } }
      index[i] = k;
    }
    const take = (from, m) => { const out = new Float32Array(total * m); for (let i = 0, w = 0; i < total; i++) for (let k = 0, at = kept[i] * m; k < m; k++) out[w++] = from[at + k]; return new THREE.BufferAttribute(out, m); };
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', take(p, 3)); g.setAttribute('normal', take(n, 3)); g.setAttribute('color', take(c, 3)); g.setAttribute('extra', take(e, 4));
    if (rich) g.setAttribute('surf', take(s, 3));
    g.setIndex(new THREE.BufferAttribute(total > 65535 ? index : new Uint16Array(index), 1));
    g.boundingSphere = around(g.attributes.position.array);
    return g;
  }
}

export const box = (x, y, z) => new THREE.BoxGeometry(x, y, z);
export const cyl = (a, b, h, n = 6, open = false) => new THREE.CylinderGeometry(a, b, h, n, 1, open);
export const cone = (r, h, n = 7, open = false) => new THREE.ConeGeometry(r, h, n, 1, open);
export const ball = (r, d = 1) => new THREE.IcosahedronGeometry(r, d);
const plane = (w, h) => new THREE.PlaneGeometry(w, h);

/** Zagęszcza listę wierszy liczb gładką krzywą, która przechodzi przez każdy z nich. */
const dense = (R, sub) => (sub < 2 ? R : [...R.slice(0, -1).flatMap((a, i) => { const p = R[i - 1] ?? a, b = R[i + 1], q = R[i + 2] ?? b; return Array.from({ length: sub }, (_, k) => { const t = k / sub; return a.map((v, j) => 0.5 * (2 * v + (b[j] - p[j]) * t + (2 * p[j] - 5 * v + 4 * b[j] - q[j]) * t * t + (3 * v - p[j] - 3 * b[j] + q[j]) * t ** 3)); }); }), R.at(-1)]);
/**
 * Gładka bryła przez kolejne przekroje: mięśnie, pyski, buty. rings: [x, y, przód, bok, tył, z] wzdłuż ścieżki w płaszczyźnie XY.
 * „Przód” leży po prawej stronie kierunku ścieżki: dla idącej w górę to +X, dla idącej w stronę +X to dół.
 * caps: zaokrąglenie początku i końca w ułamku promienia, null zostawia otwór. sub: ile razy zagęścić przekroje.
 */
export function loft(rings, n = 10, { sub = 1, caps = [0.6, 0.6] } = {}) {
  let R = dense(rings.map(([x, y, front, side = front, back = front, z = 0]) => [x, y, z, front, side, back]), sub);
  const tip = (a, b, cap) => { const d = [0, 1, 2].map(k => a[k] - b[k]), L = Math.hypot(...d) || 1, r = ((a[3] + a[4] + a[5]) / 3) * cap, at = (f, k) => [...[0, 1, 2].map(i => a[i] + (d[i] / L) * r * f), a[3] * k, a[4] * k, a[5] * k]; return cap ? [at(0.72, 0.68), at(1, 0.001)] : [at(0, 0.001)]; };
  const A = caps[0] === null ? [] : tip(R[0], R[1], caps[0]).reverse(), B = caps[1] === null ? [] : tip(R.at(-1), R.at(-2), caps[1]);
  R = [...A, ...R, ...B];
  const m = R.length, P = [], T = [], pos = [], nor = [], idx = [], rows = [];
  for (let i = 0; i < m; i++) {
    const a = R[Math.max(0, i - 1)], b = R[Math.min(m - 1, i + 1)], dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy), ux = L > 1e-6 ? dy / L : 1, uy = L > 1e-6 ? -dx / L : 0, [x, y, z, f, s, k] = R[i], W = Math.hypot(L, b[2] - a[2]);
    T.push(W > 1e-6 ? [dx / W, dy / W, (b[2] - a[2]) / W] : T.at(-1) ?? [0, 1, 0]); // płaskie denko świeci w tę samą stronę co koniec bryły
    for (let j = 0; j < n; j++) { const t = (j / n) * 6.283185, c = Math.cos(t), q = c * (c > 0 ? f : k); P.push([x + ux * q, y + uy * q, z + Math.sin(t) * s]); }
  }
  for (let i = 0; i < m; i++) for (let j = 0; j < n; j++) {
    const here = P[i * n + j], u = P[Math.min(i + 1, m - 1) * n + j], v = P[Math.max(i - 1, 0) * n + j], w = P[i * n + ((j + 1) % n)], q = P[i * n + ((j - 1 + n) % n)];
    const pole = i === 0 && A.length ? -1 : i === m - 1 && B.length ? 1 : 0;
    pos.push(here[0], here[1], here[2]);
    if (pole) nor.push(T[i][0] * pole, T[i][1] * pole, T[i][2] * pole);
    else { const N = norm(cross([u[0] - v[0], u[1] - v[1], u[2] - v[2]], [w[0] - q[0], w[1] - q[1], w[2] - q[2]])); nor.push(N[0], N[1], N[2]); }
    if (i < m - 1) { const a = i * n + j, b = a + n, c = i * n + ((j + 1) % n), d = c + n; const turn = ((j + 0.5) / n) * 6.283185, row = [(i - A.length + 0.5) / sub, Math.min(turn, 6.283185 - turn)]; if (i || !A.length) { idx.push(a, b, c); rows.push(row); } if (i < m - 2 || !B.length) { idx.push(c, b, d); rows.push(row); } }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx);
  g.userData.rows = rows;
  return g;
}
/** Przemalowuje trójkąty dodane od wierzchołka `from`. fn dostaje środek trójkąta (albo całego pola, jeśli podają go rows), numer przekroju i kąt od przodu, a zwraca [kolor, barwienie, połysk, świecenie] albo nic. */
export function repaint(b, from, fn, rows = []) {
  const c = new THREE.Color();
  for (let i = from; i < b.p.length / 3; i += 3) {
    const row = rows[(i - from) / 3], hit = row?.length > 2 ? fn(row[2], row[3], row[4], row[0], row[1]) : fn(...[0, 1, 2].map(k => (b.p[i * 3 + k] + b.p[i * 3 + 3 + k] + b.p[i * 3 + 6 + k]) / 3), ...(row ?? []));
    if (!hit) continue;
    c.set(hit[0]);
    for (let v = i; v < i + 3; v++) { b.c[v * 3] = c.r; b.c[v * 3 + 1] = c.g; b.c[v * 3 + 2] = c.b; b.e[v * 4] = hit[1]; b.e[v * 4 + 3] = hit[2] ?? 0.06; if (hit[3]) b.e[v * 4 + 2] = hit[3]; }
  }
}

/**
 * Rura wzdłuż ścieżki, zawsze zamknięta na końcach, więc w miejscach łączenia nie ma dziur. pts: [x, y, z], size: promień albo [przód, bok, tył] dla każdego punktu.
 * „Bok” leży w stronę ref, a „przód” po prawej stronie kierunku ścieżki: dla idącej w dół to +X. caps: jak bardzo wypukły jest koniec, 0 to płaskie denko.
 * plain: tańsze, spiczaste końce. paint dostaje to samo co w repaint: środek pola, numer punktu i kąt od przodu.
 */
export function sweep(b, pts, size, color, { sides = 8, sub = 1, ref = [0, 0, 1], caps = [1, 1], plain = false, paint = null, ...opt } = {}) {
  const R = dense(pts.map((p, i) => { const s = Array.isArray(size) ? (Array.isArray(size[0]) ? size[i] : size) : [size], [f, w = f, k = f] = s; return [p[0], p[1], p[2] ?? 0, f, w, k]; }), sub), m = R.length, rings = [];
  let side = ref;
  R.forEach((r, i) => {
    const a = R[Math.max(0, i - 1)], c = R[Math.min(m - 1, i + 1)], T = norm([0, 1, 2].map(k => c[k] - a[k])), d = side[0] * T[0] + side[1] * T[1] + side[2] * T[2]; side = norm(side.map((v, k) => v - d * T[k]));
    const N = cross(side, T), ring = (off, k, t) => rings.push({ at: [0, 1, 2].map(q => r[q] + T[q] * off), N, B: side, f: r[3] * k, w: r[4] * k, k: r[5] * k, t: t ?? i / sub });
    const end = (s, cap) => { const q = Math.min(r[4], (r[3] + r[5]) / 2) * cap, dome = cap ? (plain ? [[0.5, 0]] : [[1, 0], [0.86, 0.5], [0.5, 0.86]]) : plain ? [] : [[0, 0], [0, 0.999]]; (s < 0 ? dome : [...dome].reverse()).forEach(([o, k]) => ring(s * q * o, k)); };
    if (i === 0) end(-1, caps[0]);
    ring(0, 1);
    if (i === m - 1) end(1, caps[1]);
  });
  const pos = [], idx = [], rows = [], turn = 6.283185 / sides, open = caps.map(c => plain && !c); // w szprychach i linkach końce siedzą w innej części
  for (const g of rings) for (let j = 0; j < sides; j++) { const c = Math.cos(j * turn), s = Math.sin(j * turn) * g.w, q = c * (c > 0 ? g.f : g.k); for (let k = 0; k < 3; k++) pos.push(g.at[k] + g.N[k] * q + g.B[k] * s); }
  for (let i = 0; i < rings.length - 1; i++) for (let j = 0; j < sides; j++) { const p = i * sides + j, q = i * sides + ((j + 1) % sides), a = (j + 0.5) * turn, row = [(rings[i].t + rings[i + 1].t) / 2, Math.min(a, 6.283185 - a)]; if (paint) for (let k = 0; k < 3; k++) row.push((pos[p * 3 + k] + pos[q * 3 + k] + pos[(p + sides) * 3 + k] + pos[(q + sides) * 3 + k]) / 4); if (i || open[0]) { idx.push(p, q, p + sides); rows.push(row); } if (i < rings.length - 2 || open[1]) { idx.push(q, q + sides, p + sides); rows.push(row); } }
  const g = new THREE.BufferGeometry(), from = b.p.length / 3; g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.setAttribute('normal', new THREE.BufferAttribute(smoothed(g.attributes.position.array, idx), 3));
  b.add(g, color, { soft: 'gladko', ...opt });
  if (paint) repaint(b, from, paint, rows);
  return b;
}
/** Bryła obrotowa wokół osi Z. profile: zamknięty obrys [promień, z] przeciwnie do ruchu wskazówek zegara. */
export function spin(b, profile, color, { sides = 24, at = [0, 0, 0], paint = null, ...opt } = {}) {
  const from = b.p.length / 3, g = new THREE.LatheGeometry(profile.map(([r, z]) => new THREE.Vector2(Math.max(r, 1e-5), z)), sides).rotateX(Math.PI / 2);
  b.add(g, color, { soft: 'gladko', at, ...opt });
  // Obrys daje pola z dwóch kolejnych trójkątów, a oba muszą dostać ten sam kolor.
  if (paint) { const rows = []; for (let i = from; i < b.p.length / 3; i += 6) { const mid = [0, 1, 2].map(k => { let v = 0; for (let j = 0; j < 6; j++) v += b.p[(i + j) * 3 + k]; return v / 6; }); rows.push([0, 0, ...mid], [0, 0, ...mid]); } repaint(b, from, paint, rows); }
  return b;
}

/** Walec od punktu do punktu, zwężany: r0 na początku, r1 na końcu. */
export function tube(b, a, c, r0, r1, color, { sides = 7, open = true, ...opt } = {}) {
  const dx = c[0] - a[0], dy = c[1] - a[1], dz = (c[2] ?? 0) - (a[2] ?? 0), L = Math.hypot(dx, dy, dz);
  const e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(dx / L, dy / L, dz / L)));
  return b.add(cyl(r1, r0, L, sides, open), color, { at: [(a[0] + c[0]) / 2, (a[1] + c[1]) / 2, ((a[2] ?? 0) + (c[2] ?? 0)) / 2], rot: [e.x, e.y, e.z], soft: 'gladko', ...opt });
}

// ---------- rośliny ----------
const norm = ([x, y, z]) => { const L = Math.sqrt(x * x + y * y + z * z) || 1; return [x / L, y / L, z / L]; };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

/** Rogi trójkąta kępki w teksturze liści (materials.js): n to numer pola. */
const tuft = (n, corners = [[0.03, 0.03], [0.97, 0.03], [0.5, 0.97]]) => corners.map(([u, v]) => [((n % 2) + u) / 2, (Math.floor(n / 2) + v) / 2]);
const BROAD = tuft(0), NEEDLE = tuft(1), BRANCH = tuft(2, [[0.5, 0.02], [0.02, 0.98], [0.98, 0.98]]), FINE = tuft(3);
/**
 * Korona: ciemny środek i setki kępek liści na wierzchu, oświetlone jak jedna bryła.
 * aim: dokąd celują czubki kępek: 0 zwisają na zewnątrz jak dachówki, 1 do góry, loose: o ile się od tego odchylają. edge: różnica jasności między nasadą a czubkiem, hollow: jak ciemno jest między kulami.
 * blobs: [x, y, z, promień, promień w pionie]. cut: pole tekstury, z którego wycięte są liście (tylko wersje z bliska).
 */
function canopy(b, blobs, { leaves = 200, size = 0.45, light = [0.5, 1.16], sway = 0.02, core = 1, tint = 1, color = 0xffffff, cut = null, aim = 0, loose = 2.2, edge = 0.32, hollow = 0.62 } = {}) {
  let lo = Infinity, hi = -Infinity, cx = 0, cz = 0, w = 0;
  for (const [x, y, z, r, ry = r] of blobs) { lo = Math.min(lo, y - ry); hi = Math.max(hi, y + ry); cx += x * r; cz += z * r; w += r; }
  const mid = [cx / w, lo + (hi - lo) * 0.38, cz / w], look = { tint, sway, gloss: LEAF }, base = new THREE.Color(color), tone = new THREE.Color();
  /** Jak głęboko między kulami korony siedzi kępka: w zagłębieniach jest ciemniej, więc korona ma bryłę, a nie jest płaską plamą. */
  const deep = (p, i) => { let near = 9; blobs.forEach((o, j) => { if (j !== i) near = Math.min(near, ((p[0] - o[0]) / o[3]) ** 2 + ((p[1] - o[1]) / (o[4] ?? o[3])) ** 2 + ((p[2] - o[2]) / o[3]) ** 2); }); return blobs.length > 1 ? lerp(hollow, 1.1, smooth(0.8, 2.1, near)) : 1; };
  for (const [x, y, z, r, ry = r] of blobs) b.add(ball(1, core), color, { at: [x, y, z], scale: [r * 0.92, ry * 0.92, r * 0.92], soft: true, shade: [light[0] * 0.72, light[1] * 0.78], span: [lo, hi], jitter: 0.09, grain: cut && 'gaszcz', ...look });
  const area = blobs.map(q => q[3] * (q[4] ?? q[3])), sum = area.reduce((a, v) => a + v, 0), hidden = p => k => blobs.some((o, j) => j !== k && ((p[0] - o[0]) / o[3]) ** 2 + ((p[1] - o[1]) / (o[4] ?? o[3])) ** 2 + ((p[2] - o[2]) / o[3]) ** 2 < 0.78);
  // Kępki leżą na spirali, więc pokrywają koronę równo, bez łysych miejsc.
  const spots = scale => blobs.flatMap(([x, y, z, r, ry = r], i) => { const m = Math.round((leaves * scale * area[i]) / sum), a0 = i * 1.7; return Array.from({ length: m }, (_, k) => { const u = 1 - (2 * (k + 0.5)) / m, s = Math.sqrt(1 - u * u), a = a0 + k * 2.39996 + Math.sin(k * 7.1) * 0.16, d = [s * Math.cos(a), u, s * Math.sin(a)]; return { d, p: [x + d[0] * r, y + d[1] * ry, z + d[2] * r], u, i }; }).filter(q => q.u > -0.82 && !hidden(q.p)(q.i)); });
  for (const { d, p, i } of spots(leaves / Math.max(1, spots(1).length))) {
    const t1 = norm(cross(d, Math.abs(d[1]) > 0.95 ? [1, 0, 0] : [0, 1, 0])), t2 = cross(d, t1), turn = cut ? b.r() * 6.283 : aim * 3.1416 + (b.r() - 0.5) * loose, L = size * (0.7 + b.r() * 0.7);
    const e1 = t1.map((v, k) => v * Math.cos(turn) + t2[k] * Math.sin(turn)), e2 = t2.map((v, k) => v * Math.cos(turn) - t1[k] * Math.sin(turn));
    const at = (f, g, o) => p.map((v, k) => v + e1[k] * f * L + e2[k] * g * L + d[k] * o * L);
    const n = norm(norm(p.map((v, k) => v - mid[k])).map((v, k) => v * 0.6 + d[k] * 0.55 + (k === 1 ? 0.2 : 0)));
    const up = clamp((p[1] - lo) / (hi - lo), 0, 1), k = lerp(light[0], light[1], up) * (0.86 + b.r() * 0.28) * deep(p, i); tone.setRGB(base.r * lerp(0.9, 1.1, up), base.g, base.b * lerp(1.18, 0.76, up)); // spód w chłodnym cieniu, wierzch w ciepłym słońcu
    if (cut) b.face([at(-0.62, -0.42, -0.16), at(0.62, -0.42, -0.16), at(0, 0.74, 0.3)], tone, { out: d, normal: n, ks: [k * 0.94, k * 0.94, k * 1.12], uv: cut, ...look });
    else b.face([at(-0.55, -0.3, -0.12), at(0.55, -0.3, -0.12), at(0, 0.75, 0.42)], tone, { out: d, normal: n, ks: [k * (1 - edge), k * (1 - edge), k * (1 + edge)], ...look }); // od ciemnej nasady do jasnego czubka
  }
  return b;
}
/** Piętro gałęzi świerka: gwiazda z opadającymi końcami. */
function tier(b, y, R, H, n, { droop = 0.35, turn = 0, color = 0xffffff, tint = 1, light = 1, under = true, sway = 0.006, tips = 1.2, heart = 0.55, cut = false }) {
  const ring = Array.from({ length: n * 2 }, (_, i) => { const outer = i % 2 === 0, a = turn + (i / (n * 2)) * 6.283, r = R * (outer ? 0.92 + b.r() * 0.16 : 0.6); return [Math.cos(a) * r, y - (outer ? droop : droop * 0.1), Math.sin(a) * r, outer, 0.84 + 0.32 * Math.abs(Math.sin(i * 7.7 + turn * 5.3))]; }); // każda gałąź ma trochę inną jasność
  const top = [0, y + H, 0], core = [0, y + H * 0.3, 0], opt = { tint, sway, gloss: LEAF * 0.6 };
  ring.forEach((p, i) => {
    const q = ring[(i + 1) % ring.length], out = norm([p[0] + q[0], R * 0.9, p[2] + q[2]]), kp = (p[3] ? tips : 0.74) * light * p[4], kq = (q[3] ? tips : 0.74) * light * q[4];
    b.face([top, p.slice(0, 3), q.slice(0, 3)], color, { out, ks: [heart * light, kp, kq], normal: norm([out[0], out[1] * 0.75, out[2]]), uv: cut ? BRANCH : null, ...opt });
    if (under) b.face([core, p.slice(0, 3), q.slice(0, 3)], color, { out: [0, -1, 0], ks: [0.25 * light, 0.42 * light, 0.42 * light], ...opt });
  });
  return b;
}
function spruceShape(b, { n, count, under, snow = false, color = 0xffffff, tint = 1, cut = false }) {
  tube(b, [0, 0, 0], [0, 1.9, 0], 0.24, 0.16, 0x5c4130, { sides: cut ? 8 : 6, shade: [0.7, 0.95], grain: 'kora' });
  if (cut) roots(b, 0.24, 0x5c4130);
  for (let i = 0; i < count; i++) {
    const t = i / (count - 1), y = lerp(1.55, 6.9, t), R = lerp(1.95, 0.42, t ** 0.92), H = lerp(1.75, 1.25, t) * (5 / count) ** 0.4 * 1.15, opt = { turn: i * 1.31, droop: 0.42 - t * 0.2, light: 0.76 + t * 0.36, under, color: snow ? color : new THREE.Color(color).multiply(C.setRGB(0.88 + t * 0.26, 1, 1.18 - t * 0.4)).clone(), tint, cut };
    if (!snow) tier(b, y, R, H, n, opt);
    else { tier(b, y, R, H, n, { ...opt, color: 0x2b5661, tint: 0 }); tier(b, y + 0.13, R * 0.9, H * 0.98, n, { ...opt, under: false, color: 0xf6f9ff, tint: 1, heart: 0.8, tips: 1.05, light: 0.94 + t * 0.1 }); }
  }
  return b;
}
/** Korzenie u podstawy pnia. */
function roots(b, r, color) { for (let i = 0; i < 5; i++) { const a = i * 1.257 + b.r() * 0.5, R = r * (1.5 + b.r() * 0.7); tube(b, [Math.cos(a) * r * 0.5, r * (1.2 + b.r() * 0.6), Math.sin(a) * r * 0.5], [Math.cos(a) * R, -0.1, Math.sin(a) * R], r * 0.5, r * 0.22, color, { sides: 5, shade: [0.72, 0.9], grain: 'kora' }); } }
/** Kępka źdźbeł: każde wygięte, u nasady w kolorze ziemi, na czubku jaśniejsze. */
function blades(b, n, h, color, tip, { spread = 0.4, tint = 0, width = 0.045, sway = 0.2 } = {}) {
  for (let i = 0; i < n; i++) {
    const a = b.r() * 6.283, x = (b.r() - 0.5) * spread * 2, z = (b.r() - 0.5) * spread * 2, hh = h * (0.6 + b.r() * 0.6), lean = hh * (0.2 + b.r() * 0.5), w = width * (0.8 + b.r() * 0.5);
    const dx = Math.cos(a), dz = Math.sin(a), sx = -dz * w, sz = dx * w, P = (f, y, k) => [x + dx * f + sx * k, y, z + dz * f + sz * k], c = i % 3 ? color : tip, o = { normal: [0, 1, 0], tint, sway, gloss: LEAF * 0.5 };
    const A = P(0, 0, -1), B = P(0, 0, 1), D = P(lean * 0.35, hh * 0.6, -0.72), F = P(lean * 0.35, hh * 0.6, 0.72), T = P(lean, hh, 0);
    b.face([A, B, D], c, { ks: [0.5, 0.5, 0.94], ...o }).face([B, F, D], c, { ks: [0.5, 0.94, 0.94], ...o }).face([D, F, T], c, { ks: [0.94, 0.94, 1.36], ...o });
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

const roundTree = (leaves, size, core, cut) => b => {
  tube(b, [0, 0, 0], [0.06, 2.9, 0], 0.27, 0.17, BARK, { sides: cut ? 10 : 7, shade: [0.75, 0.95], grain: 'kora' });
  for (const c of [[1.1, 3.4, 0.45], [-1.05, 3.5, -0.5], [-0.35, 3.2, 0.95]]) tube(b, [0.04, 2 + c[0] * 0.1, 0], c, 0.12, 0.05, BARK, { sides: cut ? 6 : 5, shade: [0.7, 0.8], grain: 'kora' });
  if (cut) { roots(b, 0.27, BARK); for (const [p, c] of [[[0.05, 2.2, 0], [0.55, 3.1, -0.9]], [[0.62, 2.78, 0.25], [1.5, 3, 0.95]], [[-0.55, 2.8, -0.26], [-1.5, 3, 0.1]]]) tube(b, p, c, 0.075, 0.03, BARK, { sides: 5, shade: [0.66, 0.76], grain: 'kora' }); }
  canopy(b, ROUND, { leaves, size, core, cut, light: cut ? [0.4, 1.06] : [0.5, 1.16] });
};
/** Stare drzewo z parku i alei, ok. 15 m: wysoki pień, grube konary i szeroka korona. */
const linden = (leaves, size, core, cut) => b => {
  tube(b, [0, 0, 0], [0.12, 4.4, 0.05], 0.34, 0.25, 0x6b5b4b, { sides: cut ? 11 : 7, shade: [0.72, 0.92], grain: 'kora' }); tube(b, [0.12, 4.3, 0.05], [0, 8.6, 0], 0.25, 0.12, 0x6b5b4b, { sides: cut ? 9 : 5, shade: [0.92, 0.7], grain: 'kora' });
  for (const [p, c, r] of [[[0.1, 3.9, 0], [2.3, 7.1, 0.8], 0.17], [[0.1, 4.2, 0], [-2.2, 7.4, -1], 0.17], [[0.1, 4.5, 0.05], [-0.8, 7, 2.2], 0.15], [[0.1, 4.7, 0], [1, 7.2, -2.3], 0.14]]) tube(b, p, c, r, 0.06, 0x6b5b4b, { sides: cut ? 7 : 4, shade: [0.72, 0.62], grain: 'kora' });
  if (cut) roots(b, 0.36, 0x6b5b4b);
  canopy(b, LINDEN, { leaves, size, core, cut, loose: 5, edge: 0.2, sway: 0.008, light: cut ? [0.34, 1.05] : [0.44, 1.14] });
};
const LINDEN = [[0, 9, 0, 3.7, 3.2], [2.5, 7.6, 0.8, 2.5, 2.2], [-2.4, 7.9, -1.1, 2.6, 2.3], [0.3, 12, -0.2, 2.7, 2.5], [-0.9, 7.3, 2.4, 2.3, 2], [1, 7.4, -2.5, 2.2, 1.9], [1.5, 10.6, 1.7, 2.1, 1.9], [-1.8, 10.8, 1, 2, 1.9]];
const poplar = (leaves, size, core, cut) => b => { tube(b, [0, 0, 0], [0, 1.9, 0], 0.2, 0.13, 0x6f5138, { sides: cut ? 8 : 6, grain: 'kora' }); if (cut) roots(b, 0.2, 0x6f5138); canopy(b, POPLAR, { leaves, size, core, cut, aim: 1, hollow: 0.86, light: cut ? [0.45, 1.06] : [0.55, 1.12] }); };
const birch = (leaves, size, core, cut) => b => {
  // Pień to jedna gładka bryła, która rozszerza się przy ziemi. Kreski i blizny na korze są namalowane (materials.js).
  b.add(new THREE.LatheGeometry((cut ? [[0.29, -0.12], [0.212, 0.03], [0.172, 0.2], [0.152, 0.46], [0.068, 4.6]] : [[0.21, -0.08], [0.153, 0.34], [0.068, 4.6]]).map(p => new THREE.Vector2(...p)), cut ? 12 : 7), 0xf2efe8, { rot: [0, 0, -0.0174], soft: 'gladko', shade: [0.86, 1], grain: 'brzoza' }); tube(b, [0.02, 2.3, 0], [0.66, 4.2, 0.28], 0.06, 0.03, 0xe9e5dc, { sides: cut ? 6 : 5, grain: 'brzoza' }); tube(b, [0.02, 2, 0], [-0.6, 3.9, -0.33], 0.06, 0.03, 0xe9e5dc, { sides: cut ? 6 : 5, grain: 'brzoza' });
  if (cut) {
    for (const [p, c] of [[[0.05, 3, 0], [0.4, 4.1, -0.55]], [[0.06, 3.4, 0], [-0.35, 4.6, 0.45]]]) tube(b, p, c, 0.035, 0.015, 0xd9d3c8, { sides: 4, grain: 'brzoza' });
  }
  canopy(b, BIRCH, { leaves, size, core, cut, sway: 0.03, light: cut ? [0.5, 1.02] : [0.6, 1.14] });
};
const pine = (leaves, size, core, cut) => b => {
  tube(b, [0, 0, 0], [0.12, 2.6, 0], 0.25, 0.19, 0x8a5a3c, { sides: cut ? 9 : 7, shade: [0.7, 0.95], grain: 'kora' }); tube(b, [0.12, 2.6, 0], [0, 5.2, 0], 0.19, 0.1, 0x9c6844, { shade: [0.9, 0.8], grain: 'kora' });
  if (cut) { roots(b, 0.25, 0x8a5a3c); for (const [p, c] of [[[0.1, 2.9, 0], [0.7, 3.2, -0.7]], [[0.05, 3.9, 0], [-0.4, 4.8, 0.8]], [[0.03, 4.3, 0], [0.5, 5.2, -0.6]]]) tube(b, p, c, 0.05, 0.02, 0x9c6844, { sides: 5, shade: [0.8, 0.7] }); }
  tube(b, [0.08, 3.5, 0], [1.4, 4.6, 0.4], 0.09, 0.05, 0x9c6844, { sides: 5, shade: [0.85, 0.7] }); tube(b, [0.06, 3.3, 0], [-1.2, 4.5, -0.5], 0.09, 0.05, 0x9c6844, { sides: 5, shade: [0.85, 0.7] });
  canopy(b, PINE, { leaves, size, core, cut, sway: 0.012, light: [0.42, 1.12] });
};
const palm = (n, fronds) => b => {
  let x = 0, y = 0;
  for (let i = 0; i < 7; i++) { const x2 = x + 0.035 * i, y2 = y + 0.86; tube(b, [x, y, 0], [x2, y2 + 0.04, 0], 0.19 - i * 0.013, 0.155 - i * 0.012, i % 2 ? 0xa37b52 : 0x8d6743, { sides: 7, shade: [0.78, 1.05], grain: 'kora' }); x = x2; y = y2; }
  for (let i = 0; i < fronds; i++) frond(b, x, y, (i / fronds) * 6.283 + (i % 2) * 0.2, 2.5 - (i % 3) * 0.25, i % 2 ? 0.95 : 0.35, n);
  for (const [cx, cz] of [[0.2, 0.12], [-0.15, -0.15], [-0.05, 0.2]]) b.add(ball(0.17, 1), 0x7a4a2c, { at: [x + cx, y - 0.18, cz], soft: true, gloss: 0.15 });
};
/** Kępa lasu na daleki plan: kilkanaście prostych drzew w jednym egzemplarzu. */
const grove = (kind, leafy) => b => {
  for (let i = 0; i < (kind === 'lisciasty' ? 11 : 17); i++) {
    const a = i * 2.4, d = 3 + Math.sqrt(i) * 3.6, x = Math.cos(a) * d + (b.r() - 0.5) * 2.5, z = Math.sin(a) * d + (b.r() - 0.5) * 2.5, s = 0.85 + b.r() * 0.6, k = 0.8 + b.r() * 0.36;
    if (kind === 'lisciasty') {
      const color = [0xffffff, 0xffe6c0, 0xe2f0c8, 0xffffff][i % 4], R = 2.3 * s, at = [[x, 3.7 * s, z, R, 2.2 * s], [x + (b.r() - 0.5) * 2, 5.1 * s, z + (b.r() - 0.5) * 2, R * 0.66, 1.5 * s]];
      if (!leafy) for (const [px, py, pz, r, ry] of [[x, 3.9 * s, z, R, 2.7 * s]]) b.add(ball(1, 1), color, { at: [px, py, pz], scale: [r, ry, r], soft: true, tint: 1, warm: 1, gloss: LEAF * 0.5, shade: [0.42 * k, 1.12 * k], span: [1.2 * s, 6.6 * s], jitter: 0.2 });
      else { tube(b, [x, -1, z], [x, 2.4 * s, z], 0.24, 0.18, BARK, { sides: 5 }); canopy(b, at, { leaves: 44, size: 1.05, core: 0, light: [0.45 * k, 1.16 * k], sway: 0.004, color }); }
    } else if (kind === 'iglasty') {
      b.add(cone(2 * s, 6 * s, 6, true), 0xffffff, { at: [x, 2.4 * s, z], rot: [0, i, 0], tint: 1, shade: [0.95 * k, 0.72 * k], soft: 'gladko' }).add(cone(1.4 * s, 5 * s, 6, true), 0xffffff, { at: [x, 5.6 * s, z], rot: [0, i + 1, 0], tint: 1, shade: [1.16 * k, 0.86 * k], soft: 'gladko' });
    } else {
      b.add(cone(2 * s, 6 * s, 6, true), 0x3d6672, { at: [x, 2.4 * s, z], rot: [0, i, 0], shade: [0.9 * k, 0.8 * k], soft: 'gladko' }).add(cone(1.65 * s, 5 * s, 6, true), 0xf2f6ff, { at: [x, 5.4 * s, z], rot: [0, i + 1, 0], tint: 1, shade: [0.8 * k, 1.05 * k], soft: 'gladko' });
    }
  }
};


const vine = fine => b => {
  for (const x of [-3.9, 0, 3.9]) b.add(cyl(0.045, 0.055, 1.75, fine ? 7 : 5), 0x8a6a48, { at: [x, 0.82, 0], grain: 'pion' });
  canopy(b, [-3.2, -1.6, 0, 1.6, 3.2].map((x, i) => [x, 1.08 + (i % 2) * 0.08, 0, 0.95, 0.5]), { leaves: fine ? 170 : 90, size: fine ? 0.4 : 0.34, core: 0, tint: 0, color: 0x7fae44, light: [0.5, 1.15], sway: 0.012, cut: fine ? BROAD : null });
  for (let i = 0; i < b.p.length; i += 3) if (b.p[i + 1] > 0.3 && Math.abs(b.p[i + 2]) > 0.4) b.p[i + 2] *= 0.55; // żywopłot, nie kule
  if (fine) for (const y of [0.62, 1.55]) tube(b, [-4, y, 0], [4, y, 0], 0.012, 0.012, 0x7c8288, { sides: 3 });
  for (let i = 0; i < 9; i++) {
    const x = -3.6 + i * 0.9, z = i % 3 ? -0.44 : 0.44, c = i % 2 ? 0x5a2d6e : 0x7a3f86;
    if (!fine) b.add(cone(0.1, 0.26, 5), c, { at: [x, 0.78, z], rot: [Math.PI, 0, 0], soft: true, gloss: 0.3 });
    else for (const [dx, dy, r] of [[-0.05, 0.08, 0.075], [0.055, 0.06, 0.075], [0.01, -0.03, 0.07], [0, -0.12, 0.045]]) b.add(ball(r, 0), c, { at: [x + dx, 0.8 + dy, z * (1 + dx)], soft: true, gloss: 0.4 });
  }
};
const MODELS = {
  'roundTree^': roundTree(430, 0.66, 1, BROAD),
  roundTree: roundTree(370, 0.43, 0),
  'lipa^': linden(640, 1.3, 1, FINE),
  lipa: linden(300, 1.05, 0),
  'lipa~'(b) { b.add(cyl(0.22, 0.32, 5.4, 4, true), 0x6b5b4b, { at: [0, 2.7, 0] }).add(ball(1, 1), 0xffffff, { at: [0, 9.2, 0], scale: [4.5, 5, 4.4], shade: [0.42, 1.12], jitter: 0.21, ...far }); },
  'poplar^': poplar(330, 0.56, 1, FINE),
  poplar: poplar(190, 0.42, 1),
  'birch^': birch(300, 0.48, 1, FINE),
  birch: birch(180, 0.35, 0),
  'pine^': pine(270, 0.66, 1, NEEDLE),
  pine: pine(170, 0.48, 0),
  'spruce^'(b) { spruceShape(b, { n: 7, count: 9, under: true, cut: true }); },
  spruce(b) { spruceShape(b, { n: 6, count: 5, under: false }); },
  'snowSpruce^'(b) { spruceShape(b, { n: 7, count: 7, under: true, snow: true, cut: true }); },
  snowSpruce(b) { spruceShape(b, { n: 6, count: 5, under: false, snow: true }); },
  'palm^': palm(9, 11),
  palm: palm(5, 9),
  'bush^'(b) { canopy(b, BUSH, { leaves: 125, size: 0.42, sway: 0.03, light: [0.45, 1.14], cut: FINE }); },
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
      // Trzy płatki: wąskie u dołu, wybrzuszone w środku i zebrane u góry w kielich.
      for (let k = 0; k < 3; k++) { const a = k * 2.094 + i, P = (q, w, y) => [x + Math.cos(a + q) * w, h + y, z + Math.sin(a + q) * w], n = norm([Math.cos(a) * 0.6, 1, Math.sin(a) * 0.6]), A = P(-1.02, 0.074, 0.075), C = P(1.02, 0.074, 0.075); b.face([[x, h - 0.025, z], A, C], c, { ks: [0.55, 0.92, 0.92], normal: n, ...o }).face([A, P(0, 0.052, 0.19), C], c, { ks: [0.92, 1.16, 0.92], normal: n, ...o }); }
      b.face([[x - 0.014, 0, z], [x + 0.014, 0, z], [x, h, z]], 0x6fae4a, { ks: [0.6, 0.6, 1], normal: [0, 1, 0], sway: 0.14 });
    }
  },
  // Ośmiometrowy rząd winorośli na palikach.
  'winorosl^': vine(true),
  winorosl: vine(false),
  // Śmigło obraca się w shaderze: kołysanie 30 + wysokość piasty.
  turbina(b) {
    b.add(cyl(0.55, 1.05, 26, 12), 0xf4f6f7, { at: [0, 13, 0], soft: 'gladko', shade: [0.86, 1] }).add(box(1.3, 1.4, 3.6), 0xf4f6f7, { at: [0, 26.2, 0.5] });
    const spin = { sway: 56, soft: 'gladko' };
    b.add(ball(0.75, 1), 0xe9ecee, { at: [0, 26, -1.7], ...spin });
    for (let i = 0; i < 3; i++) { const a = i * 2.0944, d = [Math.sin(a), Math.cos(a)], n = [Math.cos(a), -Math.sin(a)], P = (r, w, z) => [d[0] * r + n[0] * w, 26 + d[1] * r + n[1] * w, -1.8 + z], o = { sway: 56, both: true }; b.face([P(0.4, -0.35, 0), P(3.2, 0.95, 0.1), P(12.5, 0.08, 0)], 0xfafbfc, o).face([P(0.4, -0.35, 0), P(12.5, 0.08, 0), P(12.4, -0.16, 0)], 0xe8ecee, o).face([P(0.4, -0.35, 0), P(0.4, 0.4, 0.1), P(3.2, 0.95, 0.1)], 0xf4f6f7, o); }
  },
  radar(b) {
    b.add(cyl(0.05, 0.06, 3.2, 8), 0x9aa0a6, { at: [0, 1, 0] }).add(box(0.14, 1.5, 1.5), 0xf6f6f2, { at: [0, 2.9, 0] }).add(box(0.15, 1.3, 1.3), 0x16201c, { at: [-0.01, 2.9, 0] }).add(box(0.5, 0.04, 0.8), 0x24406b, { at: [0.1, 3.85, 0], rot: [0, 0, 0.4], gloss: 0.8 });
  },
  // Stalowa bariera przy zakrętach i stromych zboczach.
  rail(b) {
    for (const x of [-1, 1]) b.add(box(0.1, 1.68, 0.12), 0x8d949a, { at: [x, -0.065, 0.12] }); // nogi są wbite w pobocze, które jest niżej niż asfalt
    for (const [y, k] of [[0.72, 1.1], [0.6, 0.72], [0.48, 1.02]]) b.add(box(4.1, 0.13, k > 1 ? 0.09 : 0.05), 0xc4cbd1, { at: [0, y, 0], shade: [k * 0.85, k], gloss: 0.5 });
  },
  // Biały słupek z czerwonym pasem, jak przy polskich drogach.
  post(b) { b.add(box(0.1, 1.6, 0.14), 0xf6f6f2, { at: [0, 0.3, 0], shade: [0.72, 1.05], span: [0, 1.1] }).add(box(0.105, 0.16, 0.145), 0xd7263d, { at: [0, 0.88, 0], glow: 0.25 }); },
  /** Tablica „ostry zakręt”: biało-czerwone strzałki. */
  bend(b) {
    b.add(box(2.4, 0.62, 0.06), 0xffffff, { at: [0, 1.15, 0] }).add(box(2.5, 0.72, 0.04), 0x5b6268, { at: [0, 1.15, 0] });
    for (const x of [-0.9, 0.9]) b.add(cyl(0.035, 0.035, 1.75, 6), 0x9aa0a6, { at: [x, -0.04, 0] });
    // Strzałki po obu stronach celują w tę samą stronę modelu, więc obrócona tablica pokazuje zakręt w prawo.
    for (const f of [-1, 1]) for (const x of [-0.78, -0.02, 0.74]) for (const s of [1, -1]) for (const t of [[[x - 0.2, 1.15 + s * 0.3], [x + 0.12, 1.15 + s * 0.3], [x + 0.36, 1.15]], [[x - 0.2, 1.15 + s * 0.3], [x + 0.36, 1.15], [x + 0.04, 1.15]]]) b.face(t.map(([a, c]) => [a, c, f * 0.036]), 0xd7263d, { out: [0, 0, f], glow: 0.15 });
  },
  cactus(b) {
    const s = { tint: 1, soft: 'gladko', shade: [0.6, 1.12] }, arm = (r, l, at, rot = [0, 0, 0]) => b.add(new THREE.CapsuleGeometry(r, l, 3, 9), 0xffffff, { at, rot, ...s });
    arm(0.34, 3.1, [0, 1.75, 0]); arm(0.2, 0.9, [0.85, 2.3, 0]); arm(0.18, 0.5, [0.5, 1.8, 0], [0, 0, 1.4]); arm(0.18, 0.7, [-0.78, 1.8, 0]); arm(0.16, 0.42, [-0.45, 1.4, 0], [0, 0, -1.4]);
    // Żebra
    for (let i = 0; i < 9; i++) { const a = (i / 9) * 6.283; b.add(box(0.05, 3.1, 0.05), 0xffffff, { at: [Math.cos(a) * 0.335, 1.75, Math.sin(a) * 0.335], rot: [0, -a, 0], tint: 1, shade: [0.75, 1.35] }); }
    for (const [x, y] of [[0, 3.72], [0.85, 3], [-0.78, 2.4]]) b.add(ball(0.13, 1), 0xff6f91, { at: [x, y, 0], jitter: 0.03 });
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
    b.add(box(0.34, 0.1, 0.95), 0x454a6a, { at: [0, 6.46, -1.9] }).add(box(0.3, 0.05, 0.85), 0xffe2b0, { at: [0, 6.39, -1.9], glow: -1.6 });
  },
  neon(b) {
    b.add(cyl(0.07, 0.07, 3.4, 6), 0x555a80, { at: [0, 1.7, 0] }).add(box(1.8, 1.6, 0.05), 0x1a1636, { at: [0, 4.1, 0.05] });
    b.add(box(1.9, 0.12, 0.12), 0xffffff, { at: [0, 4.9, 0], tint: 1, glow: 1.5 }).add(box(1.9, 0.12, 0.12), 0xffffff, { at: [0, 3.3, 0], tint: 1, glow: 1.5 });
    for (const x of [-0.95, 0.95]) b.add(box(0.12, 1.7, 0.12), 0xffffff, { at: [x, 4.1, 0], tint: 1, glow: 1.5 });
    b.add(box(0.95, 0.16, 0.1), 0x8ff4ff, { at: [0, 4.35, 0], glow: 1.4 }).add(box(0.55, 0.16, 0.1), 0x8ff4ff, { at: [-0.2, 3.9, 0], glow: 1.4 });
  },
  balloon(b) {
    // Pasy na przemian w kolorze balonu i białe
    const g = new THREE.SphereGeometry(4.6, 16, 10).toNonIndexed(), from = b.c.length;
    b.add(g, 0xffffff, { at: [0, 34, 0], scale: [1, 1.12, 1], tint: 1, soft: 'gladko', shade: [0.78, 1.05] });
    for (let i = 0; i < g.attributes.position.count; i += 3) { const x = [0, 1, 2].reduce((a, k) => a + g.attributes.position.getX(i + k), 0), z = [0, 1, 2].reduce((a, k) => a + g.attributes.position.getZ(i + k), 0); if (Math.floor(((Math.atan2(z, x) + Math.PI) / 6.2832) * 8) % 2) for (let k = 0; k < 3; k++) b.e[(from / 3 + i + k) * 4] = 0.12; }
    b.add(cyl(3.6, 1.1, 3.2, 16, true), 0xffd34d, { at: [0, 29.4, 0], soft: 'gladko' }).add(box(1.5, 1.1, 1.5), 0x8a5a34, { at: [0, 25.4, 0], shade: [0.7, 1.1] });
    for (const [x, z] of [[0.7, 0.7], [-0.7, 0.7], [0.7, -0.7], [-0.7, -0.7]]) b.add(cyl(0.03, 0.03, 2, 3), 0x5a4030, { at: [x, 26.8, z] });
  },
  coin(b) { b.add(cyl(0.32, 0.32, 0.07, 22), 0xffc81e, { rot: [Math.PI / 2, 0, 0], glow: 0.35, gloss: 0.8 }).add(cyl(0.21, 0.21, 0.09, 6), 0xffe88a, { rot: [Math.PI / 2, 0, 0], glow: 0.5, gloss: 0.8 }); },
};

// Uproszczone wersje na daleki plan. Ta sama wysokość i kolor, kilka razy mniej trójkątów.
const far = { tint: 1, soft: true, gloss: LEAF, warm: 1 };
Object.assign(MODELS, {
  'roundTree~'(b) { b.add(cyl(0.2, 0.26, 2.6, 4, true), BARK, { at: [0, 1.3, 0] }).add(ball(2.25, 1), 0xffffff, { at: [0.05, 4, 0], scale: [1, 0.86, 1], shade: [0.5, 1.12], jitter: 0.2, ...far }); },
  'poplar~'(b) { b.add(ball(1, 1), 0xffffff, { at: [0, 5.3, 0], scale: [1.05, 4.6, 1.05], shade: [0.55, 1.12], jitter: 0.06, ...far }); },
  'birch~'(b) { b.add(cyl(0.1, 0.15, 4, 4, true), 0xf2efe8, { at: [0, 2, 0], grain: 'brzoza' }).add(ball(1.15, 1), 0xffffff, { at: [0, 4.9, 0], scale: [1.05, 1.45, 1.05], shade: [0.6, 1.1], jitter: 0.1, ...far }); },
  'spruce~'(b) { [[1.9, 3.6, 2.5], [1.35, 4.9, 5.2]].forEach(([r, h, y], i) => b.add(cone(r, h, 6, true), 0xffffff, { at: [0, y, 0], rot: [0, i, 0], shade: [1.1, 0.7 + i * 0.2], tint: 1 })); },
  'snowSpruce~'(b) { [[1.9, 3.6, 2.5], [1.35, 4.9, 5.2]].forEach(([r, h, y], i) => { b.add(cone(r, h, 6, true), 0x2b5661, { at: [0, y, 0], rot: [0, i, 0], shade: [0.9, 0.75] }); b.add(cone(r * 0.85, h * 0.86, 6, true), 0xf6f9ff, { at: [0, y + h * 0.13, 0], rot: [0, i + 0.4, 0], shade: [0.86, 1.05], tint: 1 }); }); },
  'pine~'(b) { b.add(cyl(0.16, 0.24, 4.6, 4, true), 0x8a5a3c, { at: [0, 2.3, 0] }).add(ball(2.1, 1), 0xffffff, { at: [0.1, 5.2, 0], scale: [1.2, 0.45, 1.1], shade: [0.45, 1.08], jitter: 0.12, ...far }); },
  'bush~'(b) { b.add(ball(0.85, 0), 0xffffff, { at: [0.1, 0.45, 0], scale: [1.25, 0.8, 1], shade: [0.5, 1.08], ...far }); },
  'palm~': palm(2, 7),
  'winorosl~'(b) { b.add(box(7.9, 1, 0.9), 0x7fae44, { at: [0, 1.05, 0], soft: true, shade: [0.5, 1.1], gloss: LEAF }); },
  'slonecznik~'(b) { for (const [x, z] of [[0, 0], [0.5, 0.3], [-0.4, 0.42]]) b.face([[x - 0.26, 1.15, z], [x + 0.26, 1.15, z], [x, 1.6, z - 0.1]], 0xffc51e, { normal: [0, 1, 0] }).face([[x - 0.12, 0, z], [x + 0.12, 0, z], [x, 1.3, z]], 0x5f8f38, { ks: [0.6, 0.6, 1], normal: [0, 1, 0] }); },
});

/** Dokłada modele z innego pliku (ludzie i zwierzęta). */
export const addModels = more => Object.assign(MODELS, more);

const cache = new Map();
export function model(name) {
  if (!cache.has(name)) { const b = new Builder(name.length * 97 + name.charCodeAt(0)); MODELS[name](b); cache.set(name, b.build()); }
  return cache.get(name);
}
export const hasModel = name => name in MODELS;
/** Model na daną odległość: 0 z bliska, 1 średni, 2 daleki. Gdy wersji brakuje, zostaje zwykła. */
export const modelFor = (kind, level) => { const name = level === 0 ? `${kind}^` : level === 2 ? `${kind}~` : kind; return model(name in MODELS ? name : kind); };
