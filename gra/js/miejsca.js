// Prawdziwe miejsca. Dane z map leżą w plikach okolica-*.js jako znaki, tu zamieniają się w liczby, a z nich powstaje przebieg drogi i kształt terenu.
// Ten plik nie zna grafiki 3D. Bryły z tych samych danych buduje okolica.js.

import { clamp, lerp, smooth } from './util.js';
import { BISKUPIN } from './okolica-biskupin.js';
import { ODRA } from './okolica-odra.js';

export const PLACES = {
  biskupin: {
    data: BISKUPIN, name: 'Biskupin i Sępolno', city: 'Wrocław', biome: 'wroclaw', km: 8.2,
    about: 'Pętla po prawdziwych ulicach: wzdłuż torów na Olszewskiego, obok zoo i Hali Stulecia, przez Park Szczytnicki, a potem między domami Sępolna i Biskupina.',
    credit: ['Ulice, domy i zieleń: © autorzy ', ['OpenStreetMap', 'https://www.openstreetmap.org/copyright'], '. Wysokości i kolory dachów: ', ['Geoportal, GUGiK', 'https://www.geoportal.gov.pl'], '.'],
    sprints: [[700, 'Olszewskiego'], [3420, 'Mickiewicza']], // od którego metra mapy i jak się nazywa
    scenes: [['szczytnicki', 2780, 4180]], setts: { Wróblewskiego: 'Bruk na Wystawowej', Cassino: 'Bruk na Monte Cassino' },
    /** Co mijasz: metr mapy, nazwa i zdanie, które pojawia się w czasie jazdy. Hala Stulecia ma własną pocztówkę, więc nie ma jej na tej liście. */
    marks: [
      [1660, 'Pancernik', 'Zbudowany w 1929 roku na wystawę mieszkań WuWA, później akademik.'], [1890, 'Zoo we Wrocławiu', 'Najstarsze zoo w Polsce, otwarte w 1865 roku.'],
      [2690, 'Iglica', 'Stoi przed Halą Stulecia od 1948 roku i ma ponad 90 metrów.'], [2960, 'Park Szczytnicki', 'Największy park Wrocławia, ponad 80 hektarów.'],
      [4250, 'Sępolno', 'Osiedle ogród z lat 1919–1935. Z góry przypomina orła.'], [7010, 'Biskupin', 'Do mety został trochę ponad kilometr.'],
    ],
    labels: [['Biskupin', 560, 330], ['Sępolno', 60, -300], ['Park Szczytnicki', -980, -560], ['Zoo', -1330, 230], ['Hala Stulecia', -1290, -130]], // podpisy na mapce: x, z
    sights: [{ type: 'hala', x: -1428, z: -133, tall: 42 }],
  },
  odra: {
    data: ODRA, name: 'Wały nad Odrą', city: 'Wrocław', biome: 'wroclaw', km: 10.1,
    about: 'Pętla wokół Wielkiej Wyspy: wałem nad Odrą za zoo aż do jazu Opatowice, z powrotem wzdłuż kanału, a na koniec przez Park Szczytnicki, obok Ogrodu Japońskiego i pergoli pod Halę Stulecia.',
    credit: ['Ulice, domy, woda i zieleń: © autorzy ', ['OpenStreetMap', 'https://www.openstreetmap.org/copyright'], '. Wysokości i kolory dachów: ', ['Geoportal, GUGiK', 'https://www.geoportal.gov.pl'], '.'],
    sprints: [[1300, 'Wał za zoo'], [5700, 'Wał nad kanałem']],
    scenes: [['szczytnicki', 8870, 9430]], setts: { Wajdy: 'Bruk przy moście Zwierzynieckim', Mickiewicza: 'Bruk na Mickiewicza', Pergola: 'Kostka przy pergoli' },
    marks: [
      [430, 'Odra', 'Dalej jedziesz koroną wału. Po lewej masz zoo, a po prawej rzekę.'], [2060, 'Most Olimpijski', 'Górą biegnie aleja Wielkiej Wyspy.'], [4700, 'Jaz Opatowice', 'Piętrzy wodę w Odrze. Niedaleko stąd zaczyna się Kanał Powodziowy.'],
      [5170, 'Kanał powodziowy', 'Przejmuje część wody, gdy Odra wzbiera.'], [6700, 'Mosty Chrobrego', 'Koniec wałów. Dalej ulicą Mickiewicza w stronę parku.'],
      [8880, 'Park Szczytnicki', 'Największy park Wrocławia, ponad 80 hektarów.'], [9600, 'Ogród Japoński', 'Powstał na wystawę w 1913 roku, razem z Halą.'],
    ],
    labels: [['Odra', 330, 900], ['Zoo', -1560, 130], ['Biskupin', 560, 330], ['Kanał powodziowy', 1330, -40], ['Park Szczytnicki', -980, -560], ['Hala Stulecia', -1290, -130]],
    sights: [{ type: 'hala', x: -1408, z: -119, tall: 42 }],
  },
};
export const placeSpec = id => ({ seed: id, kind: 'okolica', km: PLACES[id].km, biome: PLACES[id].biome, steep: 1, v: 2 });

const CODE = new Uint8Array(128); let place = 0; for (let c = 33; c < 127 && place < 90; c++) if (c !== 39 && c !== 92) CODE[c] = place++;
/** Czyta liczby zapisane znakami: pierwsze 45 znaków kończy liczbę, następne 45 zapowiada ciąg dalszy. */
export class Ink {
  constructor(text) { this.t = text; this.i = 0; this.x = 0; this.z = 0; }
  get more() { return this.i < this.t.length; }
  num() { let v = 0, k = 1; for (;;) { const c = CODE[this.t.charCodeAt(this.i++)]; if (c < 45) { v += c * k; break; } v += (c - 45) * k; k *= 45; } return v % 2 ? -(v + 1) / 2 : v / 2; }
  /** Punkt w metrach, zapisany jako różnica od poprzedniego. */
  pt() { this.x += this.num(); this.z += this.num(); return [this.x / 10, this.z / 10]; }
  line() { return Array.from({ length: this.num() }, () => this.pt()); }
}

const LEVEL = 110; // tyle metrów nad poziomem morza to zero w grze
/** Wał: połowa korony, nachylenie skarpy (metry w bok na metr w dół) i zasięg nasypu od osi drogi. */
export const BANK = { top: 3.2, slope: 2.3, reach: 18 };
const opened = new Map();
/**
 * Otwiera miejsce: zamknięta pętla wygładzona na zakrętach (co ok. 1 m), teren w siatce i funkcja wysokości.
 * Przy drodze teren jest wyrównany do jezdni, więc nic nie wystaje z asfaltu.
 */
export function openPlace(id) {
  if (opened.has(id)) return opened.get(id);
  const { data: D } = PLACES[id], raw = new Ink(D.path).line(), n0 = raw.length, px = [], pz = [];
  let left = 0, long = 0; const legs = raw.map((a, i) => { const b = raw[(i + 1) % n0], L = Math.hypot(b[0] - a[0], b[1] - a[1]); long += L; return L; }), N = Math.round(long), step = long / N;
  for (let i = 0; i < n0; i++) { const a = raw[i], b = raw[(i + 1) % n0]; for (; left < legs[i] && px.length < N; left += step) { const t = left / legs[i]; px.push(lerp(a[0], b[0], t)); pz.push(lerp(a[1], b[1], t)); } left -= legs[i]; }
  while (px.length < N) { px.push(raw[0][0]); pz.push(raw[0][1]); }
  // Zakręty: średnia ważona z kilkunastu metrów, więc skręt pod kątem prostym ma promień ok. 8 m.
  const soft = (src, sigma) => { const R = Math.ceil(sigma * 3), W = Array.from({ length: 2 * R + 1 }, (_, i) => Math.exp(-0.5 * ((i - R) / sigma) ** 2)), sum = W.reduce((a, b) => a + b, 0), m = src.length; return Float64Array.from(src, (_, i) => { let v = 0; for (let k = -R; k <= R; k++) v += src[(((i + k) % m) + m) % m] * W[k + R]; return v / sum; }); };
  const x = soft(px, 5), z = soft(pz, 5), at = new Float64Array(N + 1);
  // Bardzo ostre skręty rozluźniają się dalej, aż promień dojdzie do ok. 7 m, bo inaczej kolarz obracałby się w miejscu.
  let check = Array.from({ length: N }, (_, i) => i); // po pierwszym przejściu wystarczy patrzeć tam, gdzie coś się przesunęło
  for (let pass = 0; pass < 160; pass++) {
    const w = i => ((i % N) + N) % N, tight = new Set();
    for (const i of check) { const a = w(i - 3), b = w(i + 3), ax = x[i] - x[a], az = z[i] - z[a], bx = x[b] - x[i], bz = z[b] - z[i]; if (Math.abs(Math.atan2(ax * bz - az * bx, ax * bx + az * bz)) > 3 / 7) for (let k = -9; k <= 9; k++) tight.add(w(i + k)); }
    if (!tight.size) break; const move = [...tight].map(i => [i, (x[w(i - 2)] + x[w(i + 2)]) / 2, (z[w(i - 2)] + z[w(i + 2)]) / 2]); for (const [i, a, b] of move) { x[i] = lerp(x[i], a, 0.5); z[i] = lerp(z[i], b, 0.5); }
    const next = new Set(); for (const i of tight) for (const k of [-3, 0, 3]) next.add(w(i + k)); check = [...next];
  }
  for (let i = 0; i < N; i++) { const j = (i + 1) % N; at[i + 1] = at[i] + Math.hypot(x[j] - x[i], z[j] - z[i]); }
  const length = Math.round(at[N]), k = length / at[N]; for (let i = 0; i <= N; i++) at[i] *= k;
  /** Metr mapy na metr trasy: na wygładzonych zakrętach droga jest trochę krótsza. */
  const fromMap = s => { const f = clamp(s / step, 0, N - 0.001), i = Math.floor(f); return lerp(at[i], at[i + 1], f - i); };
  /** Punkt pętli s metrów od startu. */
  const on = s => { s = ((s % length) + length) % length; let lo = 0, hi = N; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (at[m] <= s) lo = m; else hi = m; } const t = (s - at[lo]) / (at[hi] - at[lo] || 1), j = hi % N; return [lerp(x[lo], x[j], t), lerp(z[lo], z[j], t)]; };

  // Profil jezdni z pomiarów co 20 m.
  const ink = new Ink(D.heights), prof = []; let h = 1150; while (ink.more) { h += ink.num(); prof.push(h / 10 - LEVEL); }
  const level = soft(prof, 1.6), high = s => { const f = ((((s / length) * long) / 20) % level.length + level.length) % level.length, i = Math.floor(f); return lerp(level[i], level[(i + 1) % level.length], f - i); };

  // Punkty pętli w kratkach po 32 m, żeby szybko znaleźć najbliższy.
  const M = Math.round(length / 4), path = Array.from({ length: M }, (_, i) => on((i * length) / M)), CELL = 32, cells = new Map(), key = (i, j) => i * 4096 + j;
  path.forEach(([a, b], i) => { const q = key(Math.floor(a / CELL) + 2048, Math.floor(b / CELL) + 2048); if (!cells.has(q)) cells.set(q, []); cells.get(q).push(i); });
  /** Najbliższe miejsce na trasie: s, odległość w bok (w prawo dodatnia). hint wybiera przejazd, gdy droga wraca tą samą ulicą. */
  const near = (a, b, reach = 1, hint = null, out = {}) => {
    const ci = Math.floor(a / CELL) + 2048, cj = Math.floor(b / CELL) + 2048; let best = Infinity, bi = -1;
    for (let i = ci - reach; i <= ci + reach; i++) for (let j = cj - reach; j <= cj + reach; j++) for (const q of cells.get(key(i, j)) ?? []) {
      if (hint !== null) { const e = Math.abs((((q * length) / M - hint) % length + length * 1.5) % length - length / 2); if (e > 260) continue; }
      const d = (path[q][0] - a) ** 2 + (path[q][1] - b) ** 2; if (d < best) { best = d; bi = q; }
    }
    if (bi < 0) return null;
    let D2 = Infinity; for (const [p, q] of [[bi - 1, bi], [bi, bi + 1]]) { const A = path[(p + M) % M], B = path[q % M], ex = B[0] - A[0], ez = B[1] - A[1], L = ex * ex + ez * ez || 1, t = clamp(((a - A[0]) * ex + (b - A[1]) * ez) / L, 0, 1), dx = a - A[0] - ex * t, dz = b - A[1] - ez * t, d = Math.hypot(dx, dz); if (d < D2) { D2 = d; out.s = ((p + t) * length) / M; out.d = d; out.w = Math.sign(ex * dz - ez * dx || 1) * d; out.h = Math.atan2(ez, ex); } }
    out.s = ((out.s % length) + length) % length; if (hint !== null) out.s += Math.round((hint - out.s) / length) * length;
    return out;
  };

  const { nx, nz, step: G } = D.land, X0 = D.land.x, Z0 = D.land.z, land = new Float32Array(nx * nz), q = {}; let read = new Ink(D.land.data); h = 1150;
  for (let i = 0; i < nx * nz; i++) { h += read.num(); land[i] = h / 10 - LEVEL; }
  if (!D.flat) for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) if (near(X0 + i * G, Z0 + j * G, 3, null, q) && q.d < 80) land[j * nx + i] = lerp(high(q.s), land[j * nx + i], smooth(30, 80, q.d));
  // Przy brzegach i na wałach kafelek ma w środku siatkę co 5 m: poprawki do zwykłego terenu, po 5 cm.
  const fine = new Map(); read = new Ink(D.fine ?? ''); for (let cell = 0; read.more;) { cell += read.num(); const a = new Float32Array(36); let d = 0; for (let j = 0; j < 6; j++) for (let i = 0; i < 6; i++) { d += read.num(); a[j * 6 + (j % 2 ? 5 - i : i)] = d / 20; } fine.set(cell, a); }
  /** Wysokość gruntu bez nasypu wału, dokładnie taka jak na narysowanej siatce trójkątów. */
  const ground = (a, b) => {
    const fx = clamp((a - X0) / G, 0, nx - 1.0001), fz = clamp((b - Z0) / G, 0, nz - 1.0001), i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j, o = j * nx + i, p = land[o], r = land[o + nx + 1], y = u > v ? p + (land[o + 1] - p) * u + (r - land[o + 1]) * v : p + (land[o + nx] - p) * v + (r - land[o + nx]) * u, f = fine.get(o); if (!f) return y;
    const U = u * 5, V = v * 5, m = Math.min(4, Math.floor(U)), n = Math.min(4, Math.floor(V)), k = n * 6 + m, s = U - m, t = V - n; return y + (s > t ? f[k] + (f[k + 1] - f[k]) * s + (f[k + 7] - f[k + 1]) * t : f[k] + (f[k + 6] - f[k]) * t + (f[k + 7] - f[k + 6]) * s);
  };
  // Wał pod drogą: płaska korona i skarpy, które wchodzą w teren.
  const banks = (D.banks ?? []).map(b => b.map(fromMap)), onBank = s => banks.some(([a, b]) => s >= a && s <= b), here = {}, cellOf = (a, b) => clamp(Math.floor((b - Z0) / G), 0, nz - 2) * nx + clamp(Math.floor((a - X0) / G), 0, nx - 2);
  /** Wysokość, na której stoi się w tym miejscu, razem z wałem. */
  const height = banks.length ? (a, b) => { const y = ground(a, b); if (!fine.has(cellOf(a, b))) return y; const o = near(a, b, 1, null, here); return o && o.d < BANK.reach && onBank(o.s) ? Math.max(y, high(o.s) - Math.max(0, o.d - BANK.top) / BANK.slope) : y; } : ground;
  // Woda: paski po 5 m z poziomem lustra zmierzonym na mapie.
  const wide = (nx - 1) * 5, wet = new Int16Array(wide * (nz - 1) * 5).fill(-9999), pools = []; read = new Ink(D.water ?? ''); while (read.more) { const y = read.num(); let n = read.num(), j = 0, i = 0; while (n--) { j += read.num(); i += read.num(); const m = read.num(); pools.push([y / 20, X0 + i * 5, Z0 + j * 5, m * 5]); wet.fill(y, j * wide + i, j * wide + i + m); } }
  /** Poziom lustra wody, która leży tu albo tuż obok, i to samo tylko tam, gdzie grunt jest pod wodą. */
  const level5 = (a, b) => { const i = Math.floor((a - X0) / 5), j = Math.floor((b - Z0) / 5), v = i >= 0 && j >= 0 && i < wide && j < (nz - 1) * 5 ? wet[j * wide + i] : -9999; return v > -9999 ? v / 20 : null; }, water = (a, b) => { const v = level5(a, b); return v !== null && ground(a, b) < v ? v : null; };
  const streets = D.streets.map(([s, name, surface, wide]) => ({ s: fromMap(s), name, surface, wide }));
  /** Ulica w tym miejscu i połowa szerokości jezdni. */
  const street = s => { s = ((s % length) + length) % length; let r = streets[0]; for (const o of streets) if (o.s <= s + 0.01) r = o; return r; };
  const half = s => { let v = 0; for (let k = -2; k <= 2; k++) v += street(s + k * 5).wide; return v / 10; };
  const P = { id, ...PLACES[id], length, on, near, high, ground, height, water, level: level5, pools, fine, banks, onBank, street, streets, half, fromMap, land, grid: { x: X0, z: Z0, step: G, nx, nz } };
  opened.set(id, P); return P;
}
