// Duże budowle przy trasie: mosty, wiadukt z pociągiem, estakada, galeria przeciwśnieżna, skalny łuk i bramy.

import * as THREE from 'three';
import { Builder, ball, box, cyl, tube } from './props.js';
import { BUILDINGS, SPANS } from './zabytki.js';

const STYLE = { laki: 'kamien', tatry: 'kamien', jesien: 'kamien', wybrzeze: 'beton', kanion: 'beton', miasto: 'neon', sady: 'czerwony', zima: 'drewno', wroclaw: 'kamien', paryz: 'kamien', nowyjork: 'beton', tokio: 'czerwony' };
const quad = (b, p, q, r, s, color, opt) => b.face([p, q, r], color, opt).face([p, r, s], color, opt);

/** Most wzdłuż drogi, także na łagodnym łuku. Punkt zerowy leży na osi drogi nad środkiem rzeki. */
export function bridge(route, q, biome) {
  const b = new Builder(q.s | 0), style = SPANS[q.style]?.deck ?? STYLE[biome], o = route.at(q.s), p = {}, half = Math.ceil(q.span) + 2, W = 4.9;
  const P = (k, w, y) => { route.at(q.s + k, p); return [p.x - Math.sin(p.heading) * w - o.x, p.y + y - o.y, p.z + Math.cos(p.heading) * w - o.z]; };
  const face = { kamien: 'mur', beton: 'tynk', drewno: 'deski', czerwony: 'deski' }[style] ?? null; // faktura boków
  const side = w => [-Math.sin(o.heading) * w, 0, Math.cos(o.heading) * w];
  const stone = style === 'kamien', color = { kamien: 0xb9ad99, beton: 0xcfd1d2, neon: 0x474c78, czerwony: 0xc23a2e, drewno: 0x8d5f3e }[style], step = stone ? 1 : 3;
  const arches = Math.max(1, Math.round((q.span * 2) / 16));
  // Dolna krawędź: kamienne łuki albo prosta belka.
  const under = k => {
    if (!stone) return -0.95;
    if (Math.abs(k) >= q.span) return -2.2;
    const f = Math.abs((((k + q.span) / (q.span * 2)) * arches % 1) * 2 - 1) * 1.13;
    return f >= 1 ? -q.depth - 2.2 : -1 - (q.depth + 0.4) * (1 - Math.sqrt(1 - f * f));
  };
  for (let k = -half; k < half; k += step) {
    const n = k + step, y0 = under(k), y1 = under(n);
    for (const s of [-1, 1]) {
      const t = 0.9 + b.r() * 0.16, out = side(s), side2 = side(-s);
      quad(b, P(k, W * s, 0.14), P(n, W * s, 0.14), P(n, W * s, y1), P(k, W * s, y0), color, { out, ks: [t, t, t * 0.78], grain: face });
      quad(b, P(k, 3.72 * s, 0.14), P(n, 3.72 * s, 0.14), P(n, W * s, 0.14), P(k, W * s, 0.14), color, { out: [0, 1, 0], ks: [1.05, 1.05, 1.05] });
      quad(b, P(k, 3.72 * s, 0.14), P(n, 3.72 * s, 0.14), P(n, 3.72 * s, -0.2), P(k, 3.72 * s, -0.2), color, { out: side2, ks: [0.8, 0.8, 0.6] });
      if (stone) {
        quad(b, P(k, 4.42 * s, 0.96), P(n, 4.42 * s, 0.96), P(n, 4.42 * s, 0.14), P(k, 4.42 * s, 0.14), color, { out: side2, ks: [t, t, t * 0.8], grain: 'mur' });
        quad(b, P(k, 4.92 * s, 0.96), P(n, 4.92 * s, 0.96), P(n, 4.92 * s, 0.14), P(k, 4.92 * s, 0.14), color, { out, ks: [t, t, t * 0.85], grain: 'mur' });
        quad(b, P(k, 4.36 * s, 0.98), P(n, 4.36 * s, 0.98), P(n, 4.98 * s, 0.98), P(k, 4.98 * s, 0.98), 0xd2c8b6, { out: [0, 1, 0] });
      } else {
        const rail = { neon: 0x8a90c8, czerwony: 0xd8442f, drewno: 0x7a5136, beton: 0xf2f3f3 }[style], fat = style === 'beton' || style === 'neon' ? 0.05 : 0.085;
        tube(b, P(k, 4.62 * s, 0), P(k, 4.62 * s, 1.18), fat * 1.3, fat * 1.2, rail, { sides: 5 });
        for (const y of [0.6, 1.12]) tube(b, P(k, 4.62 * s, y), P(n, 4.62 * s, y), fat, fat, rail, { sides: 5 });
        if (style === 'neon') quad(b, P(k, 4.93 * s, 0.02), P(n, 4.93 * s, 0.02), P(n, 4.93 * s, -0.16), P(k, 4.93 * s, -0.16), 0x35e0ff, { out, glow: 1.5 });
        if (style === 'czerwony') b.add(ball(0.15, 1), 0xe0b03a, { at: P(k, 4.62 * s, 1.3), soft: true, gloss: 0.6 });
        if (style === 'drewno') b.add(box(0.34, 0.12, 0.34), 0xf4f8ff, { at: P(k, 4.62 * s, 1.24) });
      }
    }
    quad(b, P(k, -W, y0), P(n, -W, y1), P(n, W, y1), P(k, W, y0), color, { out: [0, -1, 0], ks: [0.5, 0.5, 0.5] });
  }
  // Czoło mostu: na każdym końcu słup zamyka murek albo poręcz, a pod nim widać przód pomostu.
  const block = (k, w, long, wide, y0, y1, c, opt) => { const at = P(k, w, (y0 + y1) / 2); b.add(box(long, y1 - y0, wide), c, { at, rot: [0, -p.heading, 0], ...opt }); };
  for (const e of [-1, 1]) for (const s of [-1, 1]) {
    const k = half * e, low = stone ? -2.2 : -0.95; route.at(q.s + k, p); const out = [Math.cos(p.heading) * e, 0, Math.sin(p.heading) * e];
    quad(b, P(k, 3.72 * s, 0.14), P(k, W * s, 0.14), P(k, W * s, low), P(k, 3.72 * s, low), color, { out, ks: [0.96, 0.96, 0.74], grain: face });
    if (stone) {
      block(k, 4.66 * s, 1, 0.96, low, 1.24, color, { shade: [0.74, 1.06], span: [-0.6, 1.24], grain: 'mur' });
      block(k, 4.66 * s, 1.24, 1.2, 1.24, 1.4, 0xd2c8b6, { shade: [0.86, 1.04] }); block(k, 4.66 * s, 0.78, 0.74, 1.4, 1.54, 0xd2c8b6, { shade: [0.9, 1.06] });
    } else if (style === 'czerwony') { const at = P(k, 4.62 * s, 0); tube(b, [at[0], at[1] + low, at[2]], [at[0], at[1] + 1.5, at[2]], 0.21, 0.19, 0xd8442f, { sides: 9 }); b.add(ball(0.24, 1), 0xe0b03a, { at: P(k, 4.62 * s, 1.68), soft: true, gloss: 0.6 }); }
    else {
      const thick = style === 'drewno' ? 0.36 : 0.5, top = style === 'drewno' ? 1.5 : 1.36, c = { drewno: 0x7a5136, beton: 0xdcdedd, neon: 0x565c92 }[style];
      block(k, 4.62 * s, thick, thick, low, top, c, { shade: [0.74, 1.04], span: [-0.6, top], grain: face }); block(k, 4.62 * s, thick + 0.12, thick + 0.12, top, top + 0.12, { drewno: 0xf4f8ff, beton: 0xf2f3f3, neon: 0x35e0ff }[style], style === 'neon' ? { glow: 1.5 } : {});
    }
  }
  if (stone) for (let i = 1; i < arches; i++) for (const s of [-1, 1]) { const k = -q.span + (i * 2 * q.span) / arches; block(k, 4.66 * s, 0.8, 0.8, 0.14, 1.12, color, { shade: [0.84, 1.04], grain: 'mur' }); block(k, 4.66 * s, 0.94, 0.94, 1.12, 1.24, 0xd2c8b6, { shade: [0.88, 1.04] }); }
  if (!stone) for (const k of [-q.half - 1.5, q.half + 1.5]) for (const w of [-3, 3]) tube(b, P(k, w, -q.depth - 2.4), P(k, w, -0.9), 0.62, 0.5, color, { sides: 9, shade: [0.6, 0.85] });
  SPANS[q.style]?.make(b, P, q);
  return b.build();
}

/** Wstęga wody w korycie rzeki. bend: przesunięcie koryta w odległości v od mostu. */
export function water(q, bend) {
  const pos = [], idx = [], w = q.half + 4.5, reach = 470, step = 14;
  for (let v = -reach, i = 0; v <= reach; v += step, i++) {
    const u = bend(q, v);
    for (const s of [-w, w]) pos.push(q.cos * (u + s) - q.sin * v, 0, q.sin * (u + s) + q.cos * v);
    if (v + step <= reach) { const a = i * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeBoundingSphere();
  return g;
}

// ---------- nad drogą ----------
/** Kamienne łuki w poprzek doliny. Droga przechodzi pod środkowym. */
function viaduct(b) {
  const top = 12.4, X = 2.6, at = [], span = 15;
  for (let z = -165; z < 165; z += Math.abs(z) < 40 ? 1.25 : 2.5) at.push(z);
  at.push(165);
  const under = z => { const f = Math.abs((((z + span * 11.5) / span) % 1) * 2 - 1) * 1.17; return f >= 1 ? -16 : top - 1.7 - (top + 1) * (1 - Math.sqrt(1 - f * f)); };
  for (let i = 0; i < at.length - 1; i++) {
    const a = at[i], c = at[i + 1], y0 = under(a), y1 = under(c), t = 0.88 + b.r() * 0.18, color = i % 5 ? 0xb8a78f : 0xa99880;
    for (const s of [-1, 1]) {
      quad(b, [X * s, top, a], [X * s, top, c], [X * s, y1, c], [X * s, y0, a], color, { out: [s, 0, 0], ks: [t * 1.05, t * 1.05, t * 0.74], grain: 'mur' });
      quad(b, [X * s * 1.14, top + 0.9, a], [X * s * 1.14, top + 0.9, c], [X * s * 1.14, top - 0.25, c], [X * s * 1.14, top - 0.25, a], 0xcabca4, { out: [s, 0, 0], ks: [t, t, t * 0.85] });
    }
    quad(b, [-X, y0, a], [-X, y1, c], [X, y1, c], [X, y0, a], color, { out: [0, -1, 0], ks: [0.55, 0.55, 0.55], grain: 'mur' });
    quad(b, [-X * 1.14, top + 0.9, a], [-X * 1.14, top + 0.9, c], [X * 1.14, top + 0.9, c], [X * 1.14, top + 0.9, a], 0x9c9184, { out: [0, 1, 0] });
  }
}
function overpass(b) {
  const top = 8.4, X = 4.6, L = 330;
  b.add(box(X * 2, 1.1, L * 2), 0x3c4170, { at: [0, top - 0.55, 0], shade: [0.6, 1] });
  for (const s of [-1, 1]) {
    b.add(box(0.25, 0.9, L * 2), 0x565c92, { at: [X * s, top + 0.4, 0] }).add(box(0.12, 0.14, L * 2), s > 0 ? 0xff3f9a : 0x35e0ff, { at: [(X + 0.16) * s, top - 0.2, 0], glow: 1.6 });
    for (let z = 13; z < L; z += 26) b.add(box(1.7, top + 1, 1.5), 0x343962, { at: [0, top / 2 - 1.5, z * s], shade: [0.6, 1.05] }).add(box(X * 1.7, 0.9, 1.8), 0x3c4170, { at: [0, top - 1.4, z * s] });
  }
}
/** Ośmiometrowy kawałek galerii: ściana od zbocza (-Z), słupy od doliny. */
function gallery(b) {
  const C = 0xbabcbd;
  b.add(box(8.3, 0.55, 11.4), C, { at: [0, 5.75, 0], rot: [0.05, 0, 0], shade: [0.62, 1], grain: 'tynk' }).add(box(8.3, 8, 0.6), C, { at: [0, 2, -5.35], shade: [0.6, 0.98], grain: 'mur' });
  b.add(box(8.3, 0.8, 0.7), C, { at: [0, 5.05, 5.2], shade: [0.7, 0.95] }).add(box(8.3, 0.75, 0.4), C, { at: [0, 0.2, 5.2], shade: [0.75, 1] });
  for (const x of [-2.1, 2.1]) b.add(box(0.75, 7.4, 0.75), C, { at: [x, 1.5, 5.2], shade: [0.6, 1] });
  b.add(box(8.3, 0.3, 11.2), 0xffffff, { at: [0, 6.13, 0], rot: [0.05, 0, 0], tint: 1, shade: [0.8, 1.05] });
  b.add(box(1.3, 0.1, 0.3), 0xffe9bd, { at: [0, 5.42, -2.4], glow: 1.1 });
}
function arch(b, tones) {
  const n = 15, at = i => { const a = (i / n) * Math.PI; return [Math.sin(i * 2.3) * 0.7, Math.sin(a) * 11.5 - 2.5, Math.cos(a) * 13.2]; };
  for (let i = 0; i < n; i++) { const r = i2 => 2.1 + 2.3 * Math.abs(i2 / n - 0.5) ** 1.3 * 2; tube(b, at(i), at(i + 1), r(i), r(i + 1), tones[i % tones.length], { sides: 10, soft: false, jitter: 0.34, shade: [0.92, 1.06], grain: 'skala' }); b.add(ball(r(i) * 1.02, 1), tones[(i + 1) % tones.length], { at: at(i), jitter: 0.4, shade: [0.72, 1.08], grain: 'skala' }); }
  for (let i = 0; i < 12; i++) { const s = i % 2 ? 1 : -1; b.add(ball(0.7 + b.r() * 1.5, 1), tones[i % tones.length], { at: [(b.r() - 0.5) * 11, -0.2, s * (9.6 + b.r() * 7)], jitter: 0.25, shade: [0.66, 1.08], grain: 'skala' }); }
}
function torii(b) {
  for (const x of [-7, 0, 7]) {
    const red = 0xd8382b, k = x ? 0.96 : 1.06;
    for (const s of [-1, 1]) { tube(b, [x, -1, 5.9 * s], [x, 7.8 * k, 5.35 * s], 0.42, 0.34, red, { sides: 12, shade: [0.8, 1.05], gloss: 0.25 }); b.add(cyl(0.56, 0.6, 0.9, 12), 0x2b2b2e, { at: [x, 0, 5.9 * s] }); }
    b.add(box(0.5, 0.55, 12.6), red, { at: [x, 6.3 * k, 0], gloss: 0.2 }).add(box(0.62, 0.6, 14.4), red, { at: [x, 7.9 * k, 0], gloss: 0.2 }).add(box(0.95, 0.32, 15.6), 0x2b2b2e, { at: [x, 8.36 * k, 0], gloss: 0.3 });
    for (const s of [-1, 1]) b.add(box(0.95, 0.32, 1.7), 0x2b2b2e, { at: [x, 8.52 * k, 7.9 * s], rot: [-0.22 * s, 0, 0], gloss: 0.3 });
    b.add(box(0.3, 1.1, 0.9), 0xe0b03a, { at: [x, 7.1 * k, 0], gloss: 0.5 });
  }
}
/** Pociąg na wiadukcie, jedzie wzdłuż Z. */
function train(b) {
  for (let i = 0; i < 4; i++) {
    const z = i * 17.4 - 26, red = 0xd7263d;
    b.add(box(2.7, 2.5, 16.6), 0xf6f3ea, { at: [0, 2, z], shade: [0.85, 1.04], gloss: 0.3 }).add(box(2.76, 0.8, 16.64), red, { at: [0, 1.05, z], gloss: 0.4 }).add(box(2.3, 0.3, 16.2), 0x8d969c, { at: [0, 3.35, z] }).add(box(2, 0.6, 14), 0x2b3036, { at: [0, 0.4, z] });
    for (let w = -6.6; w <= 6.7; w += 2.2) b.add(box(2.78, 0.85, 1.6), 0x2f4a5e, { at: [0, 2.35, z + w], gloss: 0.8 });
  }
  for (const s of [-1, 1]) b.add(box(2.2, 1.1, 0.14), 0x2f4a5e, { at: [0, 2.35, s * 34.5], gloss: 0.8 }).add(box(1.9, 0.18, 0.1), 0xfff2c0, { at: [0, 1.4, s * 34.55], glow: 1.4 });
}
/** Nocny ruch na estakadzie. */
function cars(b) {
  for (let i = 0; i < 16; i++) {
    const z = i * 41 - 330 + b.r() * 18, x = i % 2 ? 2 : -2, d = i % 2 ? 1 : -1, c = [0x2f7de0, 0xe04a5f, 0xf0f0f4, 0x2a2f3c][i % 4];
    b.add(box(1.7, 0.7, 4), c, { at: [x, 0.75, z], gloss: 0.7 }).add(box(1.5, 0.6, 2.1), 0x1c2540, { at: [x, 1.35, z], gloss: 0.9 });
    b.add(box(1.5, 0.2, 0.1), 0xfff2c8, { at: [x, 0.8, z + 2.05 * d], glow: 2 }).add(box(1.5, 0.2, 0.1), 0xff2a3c, { at: [x, 0.85, z - 2.05 * d], glow: 2 });
  }
}

const BUILD = {
  wiadukt: viaduct, estakada: overpass, galeria: gallery, brama: torii, pociag: train, auta: cars,
  'luk/kanion': b => arch(b, [0xc9683f, 0xb9502f, 0xd9764a, 0xe08a5c]), 'luk/wybrzeze': b => arch(b, [0xd9caa8, 0xc7b48f, 0xe3d7ba]),
};
const cache = new Map();
/** Gotowa bryła budowli; łuk ma kolor skał z danej krainy. */
export function structure(type, biome) {
  const name = type === 'luk' ? `luk/${biome}` : type;
  if (!cache.has(name)) { const b = new Builder(name.length * 31); (BUILD[name] ?? BUILDINGS[name])(b); cache.set(name, b.build(!BUILDINGS[name])); }
  return cache.get(name);
}
