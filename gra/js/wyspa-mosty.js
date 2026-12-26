// Mosty, kładka i jazy Wielkiej Wyspy oraz to, co pływa po Odrze.
// Przebieg i wysokości pomostów są z mapy i pomiarów, kształt przęseł i kolory na wzór zdjęć, a rozstaw filarów jest przybliżony.

import * as THREE from 'three';
import { lerp, rng, smooth } from './util.js';
import { Herd, Sheet } from './okolica-rzeczy.js';
import { GRAIN } from './materials.js';
import { addModels, ball, box, cone, tube } from './props.js';
import { CONCRETE, Foam, PI, STEEL, STONE, band, beam, block, brick, deck, face, frame, graph, hipRoof, lid, rail, rgb, ring, rod, shift, strip, walk, yawOf } from './wyspa-klocki.js';

const ASPHALT = rgb(0x6a6c70), PAVING = rgb(0xaaa69c), WHITE = rgb(0xe9ecec), BLUE = rgb(0x3f6f9f), GOLD = rgb(0xc7a04c), TEAL = rgb(0x3f8f8c), BRICK = rgb(0x9c4f3a), GREY = rgb(0x8d8f8e);
const mid = (A, B) => [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2], long = (A, B) => Math.hypot(B[0] - A[0], B[1] - A[1]);
/** Punkt w odległości d od początku łamanej [x, y, z] i jej kierunek. */
const along = (path, d) => { for (let i = 1; i < path.length; i++) { const a = path[i - 1], b = path[i], L = Math.hypot(b[0] - a[0], b[2] - a[2]); if (d <= L || i === path.length - 1) { const t = Math.min(1, d / (L || 1)); return { x: lerp(a[0], b[0], t), y: lerp(a[1], b[1], t), z: lerp(a[2], b[2], t), yaw: yawOf([a[0], a[2]], [b[0], b[2]]) }; } d -= L; } };
const total = path => path.reduce((s, b, i) => s + (i ? Math.hypot(b[0] - path[i - 1][0], b[2] - path[i - 1][2]) : 0), 0);

/** Łuk nad pomostem: pas z belek i wieszaki. */
function arch(S, F, b, a0, a1, y0, rise, w, h, c, { n = 14, floor = null, every = 1, thin = 0.12 } = {}) {
  let last = null; for (let i = 0; i <= n; i++) { const t = (i / n) * 2 - 1, a = lerp(a0, a1, i / n), y = y0 + rise * (1 - t * t), p = F.P(a, y, b); if (last) beam(S, last, p, w, h, c); if (floor !== null && i % every === 0 && y - floor > 0.8) beam(S, F.P(a, floor, b), p, thin, thin, c); last = p; }
}
/** Pełna ściana mostu z wyciętymi półkolistymi przęsłami. */
function vault(S, F, b, out, a0, a1, spans, top, spring, rise, c) {
  const L = (a1 - a0) / spans, n = 10; for (let k = 0; k < spans; k++) for (let i = 0; i < n; i++) { const q = j => { const t = (j / n) * 2 - 1, a = a0 + (k + 0.06 + 0.88 * (j / n)) * L; return [a, spring + rise * Math.sqrt(Math.max(0, 1 - t * t))]; }, [p, r] = [q(i), q(i + 1)]; face(S, [F.P(p[0], p[1], b), F.P(r[0], r[1], b), F.P(r[0], top, b), F.P(p[0], top, b)], F.dir(0, out), c, { kind: GRAIN.tynk }); }
  for (let k = 0; k <= spans; k++) { const a = a0 + k * L, e = 0.06 * L; face(S, [F.P(a - e, spring - 9, b), F.P(a + e, spring - 9, b), F.P(a + e, top, b), F.P(a - e, top, b)], F.dir(0, out), c, { kind: GRAIN.tynk }); }
}
/** Próg, przez który przelewa się woda: kurtyna i piana poniżej. dir: w którą stronę spada (znak osi b). */
function weir(S, W, F, a0, a1, high, low, dir, { foam = 12, thick = 2.4, bed = -3 } = {}) {
  brick(S, F, (a0 + a1) / 2, 0, a1 - a0, thick, Math.min(low, high) + bed, high - 0.12, GREY, { kind: GRAIN.tynk });
  for (let a = a0; a < a1 - 0.1; a += 12) { const b = Math.min(a1, a + 12), lip = (dir * thick) / 2, toe = lip + dir * (0.6 + (high - low) * 0.45); W.fall(F.P(a, high + 0.02, lip - dir * 0.9), F.P(b, high + 0.02, lip - dir * 0.9), F.P(a, high - 0.06, lip), F.P(b, high - 0.06, lip), a); W.fall(F.P(a, high - 0.06, lip), F.P(b, high - 0.06, lip), F.P(a, low, toe), F.P(b, low, toe), a); W.apron(F.P(a, low + 0.07, toe - dir * 0.3), F.P(b, low + 0.07, toe - dir * 0.3), F.P(a, low + 0.05, toe + dir * foam), F.P(b, low + 0.05, toe + dir * foam), a); }
}
/** Jezdnia na nasypie: asfalt na górze i trawiaste skarpy do gruntu. */
function bankRoad(S, P, path, wide) {
  const slope = 1.6, G = rgb(0x7f9f52), edge = side => shift(path, (side * wide) / 2), foot = side => shift(path, side * (wide / 2 + 1)).map(([x, y, z], i) => { const e = edge(side)[i], ux = x - e[0], uz = z - e[2]; let d = 0; while (d < 14 && y - d / slope > P.ground(e[0] + ux * d, e[2] + uz * d) - 0.2) d += 0.5; return [e[0] + ux * d, y - d / slope, e[2] + uz * d]; });
  strip(S, path, -wide / 2, wide / 2, 0, ASPHALT); for (const s of [1, -1]) { const E = edge(s), D = foot(s); for (let i = 1; i < path.length; i++) face(S, [D[i - 1], D[i], E[i], E[i - 1]], [E[i][0] - path[i][0], 2, E[i][2] - path[i][2]], G, { gloss: 0 }); }
}

const lamp = (list, p, off, yaw) => { const F = frame(p.x, p.z, p.yaw), [x, z] = F.at(0, off); list.push([x, p.y, z, yaw, 1, 1, [1, 1, 1]]); };

/** Most Zwierzyniecki: złoty łuk kratowy nad jezdnią i torami, na końcach kamienne obeliski. */
function zwierzyniecki({ sheet, clear }) {
  const A = [-1904.5, -266.5], B = [-1958.5, -288], F = frame(...mid(A, B), yawOf(A, B)), S = sheet(900, true), D = sheet(260), y = 10.62, h = 30;
  clear(F, h + 4, 14); brick(S, F, 0, 0, 2 * h + 2, 20.6, y - 1.1, y - 0.02, STONE, { top: PAVING, kind: GRAIN.mur }); const road = [F.P(-h - 1, y, 0), F.P(h + 1, y, 0)]; strip(S, road, -6.4, 6.4, 0.01, ASPHALT); for (const b of [-3.1, 3.1]) for (const w of [-0.72, 0.72]) strip(D, road, b + w - 0.05, b + w + 0.05, 0.03, rgb(0xb8bcc2)); strip(D, road, -0.07, 0.07, 0.03, WHITE);
  for (const b of [-7.4, 7.4]) {
    const top = t => y + 2.2 + 8.1 * (1 - t * t), low = y + 0.9, n = 12; beam(S, F.P(-h, low, b), F.P(h, low, b), 0.7, 0.8, GOLD); let last = null;
    for (let i = 0; i <= n; i++) { const t = (i / n) * 2 - 1, a = t * h, p = F.P(a, top(t), b); if (last) { beam(S, last.p, p, 0.75, 0.6, GOLD); beam(S, i <= n / 2 ? F.P(last.a, low, b) : last.p, i <= n / 2 ? p : F.P(a, low, b), 0.28, 0.3, GOLD); } beam(S, F.P(a, low, b), p, 0.34, 0.36, GOLD); last = { p, a }; }
    rail(D, [F.P(-h, y, Math.sign(b) * 10.1), F.P(h, y, Math.sign(b) * 10.1)], rgb(0x4a4f52), { step: 2.2 });
  }
  for (let i = 3; i <= 9; i++) { const t = i / 6 - 1, Y = y + 2.2 + 8.1 * (1 - t * t); beam(S, F.P(t * h, Y, -7.4), F.P(t * h, Y, 7.4), 0.35, 0.45, GOLD); if (i < 9) { const t2 = (i + 1) / 6 - 1, Y2 = y + 2.2 + 8.1 * (1 - t2 * t2); beam(D, F.P(t * h, Y, -7.4), F.P(t2 * h, Y2, 7.4), 0.16, 0.2, GOLD); beam(D, F.P(t * h, Y, 7.4), F.P(t2 * h, Y2, -7.4), 0.16, 0.2, GOLD); } }
  for (const s of [1, -1]) { brick(S, F, s * (h + 0.6), 0, 5, 22, -1, y - 0.6, STONE, { kind: GRAIN.mur }); for (const e of [1, -1]) { const [a, b] = [s * (h + 1), e * 10.4]; brick(S, F, a, b, 3.2, 3, y - 0.8, y + 1.2, STONE, { kind: GRAIN.mur }); brick(S, F, a, b, 2.2, 2.1, y + 1.2, y + 5.4, STONE, { kind: GRAIN.mur }); brick(S, F, a, b, 2.7, 2.6, y + 5.4, y + 5.9, STONE); hipRoof(S, frame(...F.at(a, b), F.yaw), 0.95, 0.9, y + 5.9, 5.2, STONE, { over: 0.05, kind: GRAIN.tynk }); } }
}
/** Kładka Zwierzyniecka: wiszący pomost dla pieszych na białych pylonach, z zejściem wzdłuż wału. */
function kladka({ P, sheet, clear, solid, near }) {
  const y = graph([[0, 11.5], [47, 13.2], [87, 15], [142, 16.8], [166, 17], [221, 15.2], [237, 15]]), path = walk([[-2012, 440], [-1930, 344], [-1858, 260]], 6, y), S = sheet(900, true), D = sheet(240), L = total(path); deck(S, path, 4, 0.45, ASPHALT, { side: BLUE });
  for (const b of [-1.9, 1.9]) rail(D, shift(path, b), BLUE, { step: 2.4 }); const P0 = 58, P1 = 184, top = 11.5;
  for (const d of [P0, P1]) { const o = along(path, d), F = frame(o.x, o.z, o.yaw); for (const b of [-2.9, 2.9]) { beam(S, F.P(0, -2, b), F.P(0, o.y + top, b * 0.86), 0.75, 0.6, WHITE); solid.add(...F.at(0, b), 0.6); } for (const h of [-0.9, top * 0.55, top - 0.3]) beam(S, F.P(0, o.y + h, -2.9), F.P(0, o.y + h, 2.9), 0.55, 0.5, WHITE); brick(S, F, 0, 0, 3.4, 9, -3, Math.max(2, (P.water(o.x, o.z) ?? P.ground(o.x, o.z)) + 0.9), CONCRETE, { kind: GRAIN.tynk }); }
  for (const b of [-2.5, 2.5]) { let last = null; for (let d = 6; d <= L - 6; d += 5.5) { const o = along(path, d), F = frame(o.x, o.z, o.yaw), t = d < P0 ? (d - 6) / (P0 - 6) : d > P1 ? (L - 6 - d) / (L - 6 - P1) : Math.abs(d - (P0 + P1) / 2) / ((P1 - P0) / 2), h = 0.9 + (top - 1.1) * t * t, q = F.P(0, o.y + h, b); if (last) rod(S, last, q, 0.07, 0.07, WHITE, { n: 4 }); rod(D, F.P(0, o.y - 0.1, b * 0.8), q, 0.025, 0.025, WHITE, { n: 3 }); last = q; } }
  // Zejście: pochylnia po stronie rzeki, równolegle do ścieżki na koronie wału.
  const e = near(-1858, 260); if (!e || e.d > 60) return; const side = Math.sign(e.w) || 1, run = 62, ramp = [[-1858, 15, 260]]; for (let k = 1; k <= 12; k++) { const s = e.s + (k / 12) * run, [x, z] = P.on(s), [x1, z1] = P.on(s + 1), l = Math.hypot(x1 - x, z1 - z), w = side * lerp(Math.max(7.5, e.d - 1), 4.6, smooth(0.1, 1, k / 12)); ramp.push([x - ((z1 - z) / l) * w, lerp(15, P.high(s) + 0.04, k / 12), z + ((x1 - x) / l) * w]); }
  deck(S, ramp, 2.9, 0.35, ASPHALT, { side: BLUE }); for (const b of [-1.4, 1.4]) rail(D, shift(ramp, b), BLUE, { step: 2.4 }); for (let k = 0; k < 11; k += 2) { const [x, Y, z] = ramp[k]; rod(S, [x, P.ground(x, z) - 0.5, z], [x, Y - 0.3, z], 0.35, 0.35, CONCRETE, { n: 8 }); solid.add(x, z, 0.6); } for (const [x, , z] of ramp) clear(frame(x, z, 0), 4, 4); for (let d = 0; d < L; d += 5) { const o = along(path, d); clear(frame(o.x, o.z, 0), 4, 4); }
}
/** Most Olimpijski w alei Wielkiej Wyspy: betonowy pomost, który przechodzi nad wałem i rzeką. */
function olimpijski({ P, sheet, clear, near, lamps }) {
  const line = [[-796, 704], [-811, 728], [-839, 776], [-891, 863], [-953, 953], [-1002, 1015], [-1110, 1118], [-1226, 1224]], y = graph([[0, 13.7], [70, 15.6], [260, 16.6], [430, 15.4], [760, 12.6]]), path = walk(line, 14, y), S = sheet(1000, true), D = sheet(300), L = total(path), wide = 19;
  deck(S, path, wide, 1.5, PAVING, { side: CONCRETE }); strip(S, path, -5.6, 5.6, 0.02, ASPHALT); for (const s of [1, -1]) { strip(D, path, s * 6.3 - 0.9, s * 6.3 + 0.9, 0.03, rgb(0x8d5a4c)); strip(D, path, s * 5.4 - 0.06, s * 5.4 + 0.06, 0.05, WHITE); rail(D, shift(path, s * 9.3), STEEL, { step: 3.5 }); } strip(D, path, -0.08, 0.08, 0.05, WHITE);
  for (let d = 6; d < L; d += 36) { const o = along(path, d), F = frame(o.x, o.z, o.yaw), n = near(o.x, o.z); if (n && n.d < 9) continue; for (const b of [-5.5, 5.5]) { const [x, z] = F.at(0, b); rod(S, [x, Math.min(P.ground(x, z), 3) - 1, z], [x, o.y - 2.3, z], 0.8, 0.8, CONCRETE, { n: 12 }); } brick(S, F, 0, 0, 1.8, 15, o.y - 2.4, o.y - 1.45, CONCRETE); }
  for (let d = 18; d < L; d += 42) { const o = along(path, d); for (const s of [1, -1]) lamp(lamps, o, s * 8.9, o.yaw + (s > 0 ? PI / 2 : -PI / 2)); }
  const north = walk([[-689, 525], [-725, 584], [-762, 646], [-796, 704]], 10, (s, x, z) => Math.max(P.ground(x, z) + 0.05, lerp(P.ground(-689, 525) + 0.05, 13.7, smooth(0, 1, s / 210)))); bankRoad(S, P, north, 17); for (const [x, , z] of north) clear(frame(x, z, 0), 14, 14); for (let d = 0; d < L; d += 8) { const o = along(path, d); clear(frame(o.x, o.z, o.yaw), 5, 12); }
}
/** Jaz Opatowice: niski próg z filarami w nurcie i kładką nad wodą. */
function opatowice({ sheet, clear, W, drop, P }) {
  const A = [1602, 657], B = [1683, 780], F = frame(...mid(A, B), yawOf(A, B)), h = long(A, B) / 2, S = sheet(800, true), D = sheet(240), y = 12.35; clear(F, h, 6); weir(S, W, F, -h + 12, h - 12, 7.45, 5.5, 1, { foam: 16 });
  const path = [F.P(-h, y, -3), F.P(h, y, -3)]; deck(S, path, 3.4, 0.5, PAVING, { side: STEEL }); for (const b of [-1.6, 1.6]) rail(D, shift(path, b), rgb(0x3d5f8a), { step: 2.2 });
  for (let k = 0; k <= 5; k++) { const a = lerp(-h + 11, h - 11, k / 5); block(S, [F.at(a - 1.3, -7), F.at(a, -8.6), F.at(a + 1.3, -7), F.at(a + 1.3, 5.5), F.at(a, 7), F.at(a - 1.3, 5.5)], 1, 9.6, CONCRETE, { kind: GRAIN.tynk }); brick(S, F, a, -3, 1.8, 3, 9.6, y - 0.4, CONCRETE, { kind: GRAIN.tynk }); if (k && k < 5) { brick(S, F, a, 0.6, 1.6, 2, 9.6, 14.6, rgb(0xc9c4b6), { kind: GRAIN.tynk }); hipRoof(S, frame(...F.at(a, 0.6), F.yaw), 0.8, 1, 14.6, 0.7, rgb(0x54575d), { over: 0.25 }); } }
  for (const e of [-1, 1]) brick(S, F, e * (h - 5), -1, 12, 14, 1, 11.4, CONCRETE, { kind: GRAIN.tynk });
  { drop(1616, 689, 9); const p = [[1621, 689], [1614, 693], [1612, 689], [1619, 685]], g = Math.max(8.7, P.ground(1616, 689)), H = frame(1616.5, 689, yawOf([1621, 689], [1614, 693])), blue = rgb(0x5f8fb5); brick(S, H, 0, 0, 11, 7.4, 1, g, CONCRETE, { kind: GRAIN.tynk }); block(S, p, g - 0.6, g + 3.4, blue, { kind: GRAIN.tynk }); hipRoof(S, H, 4, 2.3, g + 3.4, 1.5, rgb(0x54575d), { over: 0.4 }); for (const s of [1, -1]) for (const a of [-2.4, 0, 2.4]) brick(D, H, a, s * 2.33, 0.9, 0.06, g + 1.2, g + 2.5, rgb(0x20262b)); }
}
/** Most Bartoszowicki: turkusowa kratownica z wieżyczkami na ceglanych filarach, a pod nią spiętrzona woda. */
function bartoszowicki({ sheet, clear, W, lamps }) {
  const A = [1803, 460], B = [1885, 390], F = frame(...mid(A, B), yawOf(A, B)), h = long(A, B) / 2, S = sheet(900, true), D = sheet(260), y = 11.65; clear(F, h + 6, 8); weir(S, W, F, -h + 5, h - 5, 7.4, 2.85, -1, { foam: 22 });
  const path = [F.P(-h - 3, y, 0), F.P(h + 3, y, 0)]; deck(S, path, 7.4, 0.6, rgb(0x7f7a72), { side: TEAL, kind: GRAIN.deski }); for (const s of [1, -1]) rail(D, shift(path, s * 3.6), TEAL, { step: 2.2 });
  const piers = [-h + 2, -h / 3, h / 3, h - 2]; for (let k = 0; k < 3; k++) for (const b of [-2.8, 2.8]) { const a0 = piers[k], a1 = piers[k + 1], n = 8, top = i => y + 3 + 2.4 * Math.abs((i / n) * 2 - 1) ** 2.2; beam(S, F.P(a0, y + 0.2, b), F.P(a1, y + 0.2, b), 0.3, 0.45, TEAL); for (let i = 0; i <= n; i++) { const a = lerp(a0, a1, i / n), next = lerp(a0, a1, (i + 1) / n); beam(S, F.P(a, y, b), F.P(a, top(i), b), 0.2, 0.22, TEAL); if (i < n) { beam(S, F.P(a, top(i), b), F.P(next, top(i + 1), b), 0.32, 0.34, TEAL); beam(D, i < n / 2 ? F.P(a, top(i), b) : F.P(a, y + 0.2, b), i < n / 2 ? F.P(next, y + 0.2, b) : F.P(next, top(i + 1), b), 0.14, 0.16, TEAL); } } }
  for (const [k, a] of piers.entries()) { for (const b of [-2.8, 2.8]) { beam(S, F.P(a, y, b), F.P(a, y + 7.4, b * 0.92), 0.5, 0.5, TEAL); hipRoof(S, frame(...F.at(a, b * 0.92), F.yaw), 0.3, 0.3, y + 7.4, 0.8, TEAL, { over: 0.15, kind: 0 }); } for (const e of [5.6, 7.2]) beam(S, F.P(a, y + e, -2.6), F.P(a, y + e, 2.6), 0.3, 0.4, TEAL); block(S, [F.at(a - 1.9, -9), F.at(a, -11), F.at(a + 1.9, -9), F.at(a + 1.9, 9), F.at(a, 11), F.at(a - 1.9, 9)], 0, 10.6, BRICK, { top: STONE, kind: GRAIN.cegielka }); if (k === 1 || k === 2) { brick(S, F, a, -6.8, 3.2, 3.6, 10.6, 14.4, BRICK, { kind: GRAIN.cegielka }); hipRoof(S, frame(...F.at(a, -6.8), F.yaw), 1.8, 1.6, 14.4, 1.7, rgb(0x5a4a40), { over: 0.4 }); brick(D, F, a + 1.61, -6.8, 0.04, 0.9, 12, 13.4, rgb(0x20262b)); brick(D, F, a, -8.61, 1, 0.04, 11.8, 13.4, rgb(0xd9dedb)); } }
  for (const s of [1, -1]) { brick(S, F, s * (h + 2.5), 0, 7, 16, 0, y - 0.55, STONE, { kind: GRAIN.mur }); for (const e of [1, -1]) { for (let i = 0; i < 9; i++) brick(D, F, s * (h + 3.2 + i * 0.7), e * 4.2, 0.24, 0.24, y, y + 0.85, STONE); brick(D, F, s * (h + 6), e * 4.2, 6.4, 0.4, y + 0.85, y + 1.05, STONE); } }
}
/** Mosty Chrobrego: stary na betonowych łukach i nowy, podwieszony na białych. */
function chrobrego({ P, sheet, clear, lamps }) {
  const S = sheet(1000, true), D = sheet(280);
  { const A = [749, -798], B = [862, -896], F = frame(...mid(A, B), yawOf(A, B)), h = long(A, B) / 2, y = graph([[0, 12.1], [h, 13.2], [2 * h, 12.8]]), path = walk([A, B], 12, y), old = rgb(0xb7ad98); clear(F, h, 7); deck(S, path, 10.4, 0.5, PAVING, { side: old }); strip(S, path, -3.3, 3.3, 0.02, ASPHALT); for (const s of [1, -1]) { vault(S, F, s * 5.2, s, -h, h, 5, 12, 5.2, 5.6, old); const E = shift(path, s * 5.05); for (let i = 1; i < E.length; i++) beam(S, [E[i - 1][0], E[i - 1][1] + 0.5, E[i - 1][2]], [E[i][0], E[i][1] + 0.5, E[i][2]], 0.3, 1, old, { kind: GRAIN.tynk }); } for (let k = 1; k < 5; k++) brick(S, F, -h + (k * 2 * h) / 5, 0, 3.4, 12.4, 0, 6.4, old, { kind: GRAIN.mur }); for (let d = 12; d < 2 * h; d += 30) lamp(lamps, along(path, d), 4.6, along(path, d).yaw + PI / 2); }
  { const A = [839, -911], B = [736, -822], F = frame(...mid(A, B), yawOf(A, B)), h = long(A, B) / 2, y = 12.95, path = [F.P(-h - 4, y, 0), F.P(h + 4, y, 0)]; clear(F, h, 13); deck(S, path, 23, 1.2, PAVING, { side: WHITE }); strip(S, path, -5.6, 5.6, 0.02, ASPHALT); strip(D, path, -0.07, 0.07, 0.04, WHITE); const cut = h * 0.32;
    for (const b of [-7.2, 7.2]) { arch(S, F, b, -h + 2, cut, y + 0.2, 15.5, 1, 1.3, WHITE, { n: 18, floor: y, every: 2 }); arch(S, F, b, cut, h - 2, y + 0.2, 6.6, 0.8, 1, WHITE, { n: 10, floor: y, every: 2 }); } for (const t of [-0.62, -0.42, -0.2, 0.02]) { const u = (t * h - (-h + 2 + cut) / 2) / ((cut + h - 2) / 2), Y = y + 0.2 + 15.5 * (1 - u * u); beam(S, F.P(t * h, Y, -7.2), F.P(t * h, Y, 7.2), 0.5, 0.6, WHITE); }
    for (const s of [1, -1]) rail(D, shift(path, s * 11.3), STEEL, { step: 3 }); for (const a of [-h + 1, cut, h - 1]) brick(S, F, a, 0, 3, 21, 0, y - 1.15, CONCRETE, { kind: GRAIN.tynk }); }
}
/** Jaz Szczytniki: próg na Starej Odrze. */
function szczytniki({ sheet, W, P }) {
  const A = [-2085, 72], B = [-2121, 45], F = frame(...mid(A, B), yawOf(A, B)), h = long(A, B) / 2, S = sheet(500), l = F.at(0, 9), r = F.at(0, -9), u = P.water(...l) ?? 5.5, d = P.water(...r) ?? 3.5; weir(S, W, F, -h, h, Math.max(u, d) + 0.05, Math.min(u, d), u > d ? -1 : 1, { foam: 9 }); for (const e of [-1, 0, 1]) brick(S, F, e * h, 0, 1.6, 6, 0, 6.6, CONCRETE, { kind: GRAIN.tynk });
}
/** Stalowe pomosty nad wybiegami w zoo. */
function platforms({ P, sheet }) {
  for (const line of [[[-1368, 437], [-1353.8, 447], [-1341.3, 518.9], [-1351.8, 534]], [[-1386, -5], [-1401, 24], [-1420, 54]]]) { const base = Math.max(...line.map(p => P.ground(...p))), path = walk(line, 9, () => base + 3.6), S = sheet(300), wood = rgb(0x8a6a48); deck(S, path, 2.6, 0.3, wood, { side: STEEL, kind: GRAIN.deski }); for (const b of [-1.25, 1.25]) rail(S, shift(path, b), rgb(0x5d6569), { step: 2.2 }); path.forEach(([x, Y, z], i) => { if (i % 2 === 0) rod(S, [x, P.ground(x, z) - 0.4, z], [x, Y - 0.25, z], 0.14, 0.14, STEEL, { n: 6 }); }); }
}

/** Biały statek wycieczkowy przy nabrzeżu. */
function ship(S, F, y) {
  const hull = [[-13, -2.2], [9, -2.4], [12.6, -1.3], [14, 0], [12.6, 1.3], [9, 2.4], [-13, 2.2]].map(([a, b]) => F.at(a, b)), W = rgb(0xeef0ee), glass = rgb(0x2c3b46); block(S, hull, y - 0.6, y + 0.35, rgb(0x2f4f78)); block(S, hull, y + 0.35, y + 1.1, W, { top: rgb(0x9a7a55), topKind: GRAIN.deski }); brick(S, F, -2, 0, 17, 3.8, y + 1.1, y + 1.7, W); brick(S, F, -2, 0, 16.8, 3.7, y + 1.7, y + 2.8, glass, { gloss: 0.7 }); for (let a = -10; a <= 6.4; a += 2.05) brick(S, F, a, 0, 0.16, 3.84, y + 1.7, y + 2.8, W); brick(S, F, -2, 0, 17.6, 4.3, y + 2.8, y + 2.95, W); brick(S, F, 4, 0, 3, 2.6, y + 2.95, y + 4.6, W); brick(S, F, 4.2, 0, 2.7, 2.65, y + 3.7, y + 4.4, glass, { gloss: 0.7 }); rail(S, [F.P(-10.4, y + 2.95, -2), F.P(2, y + 2.95, -2)], W, { step: 2 }); rail(S, [F.P(-10.4, y + 2.95, 2), F.P(2, y + 2.95, 2)], W, { step: 2 });
}
const swan = lod => b => {
  const n = lod ? 1 : 0, w = 0xf7f6f1; b.add(ball(0.34, n + (lod > 1 ? 1 : 0)), w, { at: [0, 0.14, 0], scale: [1.55, 0.72, 0.9] }).add(ball(0.24, n), w, { at: [-0.34, 0.27, 0], scale: [1.3, 0.62, 0.95] }).add(cone(0.12, 0.34, 6), w, { at: [-0.62, 0.32, 0], rot: [0, 0, 1.25] });
  const N = [[0.38, 0.2, 0], [0.55, 0.44, 0], [0.5, 0.7, 0], [0.54, 0.9, 0]]; for (let i = 1; i < N.length; i++) tube(b, N[i - 1], N[i], 0.075 - i * 0.008, 0.066 - i * 0.008, w, { sides: lod ? 7 : 4 }); b.add(ball(0.075, n), w, { at: [0.58, 0.92, 0], scale: [1.3, 1, 0.9] }); if (lod) b.add(cone(0.035, 0.14, 5), 0xd9772f, { at: [0.72, 0.89, 0], rot: [0, 0, -1.7] });
};
const rowboat = lod => b => { const c = 0xffffff; for (const s of [1, -1]) b.add(box(3.2, 0.42, 0.07), c, { at: [-0.1, 0.14, s * 0.58], rot: [s * 0.16, 0, 0], tint: 1 }); b.add(box(0.07, 0.4, 1.1), c, { at: [-1.7, 0.14, 0], tint: 1 }); for (const s of [1, -1]) b.add(box(1, 0.4, 0.07), c, { at: [1.86, 0.16, s * 0.3], rot: [0, s * 0.62, 0], tint: 1 }); b.add(box(3.3, 0.05, 1.05), 0x7a6248, { at: [-0.05, 0.02, 0] }); if (lod) for (const x of [-0.9, 0.3]) b.add(box(0.28, 0.05, 1.1), 0x9a7b55, { at: [x, 0.28, 0] }); };
addModels({ 'labedz^': swan(2), labedz: swan(1), 'labedz~': swan(0), 'lodka^': rowboat(1), lodka: rowboat(1), 'lodka~': rowboat(0) });

/** Życie na rzece: łabędzie przy brzegach, łódki na przystaniach i statek. */
function river({ P, group, world, herds, sheet, near }) {
  const r = rng(77), swans = [], boats = [], q = {}; for (const [y, x, z, w] of P.pools) { if (w < 15 || r() > 0.09) continue; const a = x + 3 + r() * (w - 6), b = z + 2.5, n = P.near(a, b, 2, null, q); if (!n || n.d > 55 || n.d < 12 || P.ground(a, b) > y - 0.5) continue; const k = 1 + Math.floor(r() * 3); for (let i = 0; i < k; i++) swans.push([a + (r() - 0.5) * 5, y - 0.03, b + (r() - 0.5) * 5, r() * 6.28, 1.1, 1.1, [1, 1, 1]]); }
  for (const [x0, z0, x1, z1] of [[-1196, 837, -1118, 908], [-516, 822, -355, 1001]]) for (let i = 0; i < 160 && boats.length < 34; i++) { const x = lerp(x0, x1, r()), z = lerp(z0, z1, r()), y = P.water(x, z); if (y === null || P.ground(x, z) > y - 0.25 || boats.some(b => Math.hypot(b[0] - x, b[2] - z) < 4)) continue; if (![[8, 0], [-8, 0], [0, 8], [0, -8]].some(([a, b]) => P.water(x + a, z + b) === null)) continue; boats.push([x, y, z, r() * 6.28, 1.1, 1.1, rgb([0xc8372f, 0x2f6fc0, 0xe0b23a, 0xe9ecec, 0x3f7f62][Math.floor(r() * 5)])]); }
  for (const [kind, list, far] of [['labedz', swans, 190], ['lodka', boats, 260]]) if (list.length) herds.push(new Herd(group, kind, list, { mats: world.mats, far }));
  // Statek cumuje przy brzegu koło zoo: szukamy miejsca, gdzie woda jest już dość głęboka.
  if (P.banks.length) for (const s of [1180, 1240, 1320, 1400]) { const [x, z] = P.on(s), [x1, z1] = P.on(s + 6), l = Math.hypot(x1 - x, z1 - z), nx = -(z1 - z) / l, nz = (x1 - x) / l; for (let w = 14; w < 80; w += 1.5) { const a = x + nx * w, b = z + nz * w, y = P.water(a, b); if (y !== null && P.ground(a, b) < y - 1.1) { const S = sheet(500, true); ship(S, frame(a + nx * 2.6, b + nz * 2.6, yawOf([x, z], [x1, z1])), y); return; } } }
}

export function bridges(T) {
  const W = new Foam(), K = { ...T, W, lamps: [] };
  for (const [x, z, reach, make] of [[-1931, -277, 260, zwierzyniecki], [-1858, 260, 120, kladka], [-891, 863, 260, olimpijski], [1643, 718, 220, opatowice], [1844, 425, 220, bartoszowicki], [796, -858, 240, chrobrego], [-2103, 58, 160, szczytniki], [-1350, 480, 260, platforms]]) if ((T.near(x, z)?.d ?? 999) < reach && (make === platforms || T.P.pools.length)) make(K);
  if (T.P.pools.length) river(K); T.keep(W.mesh(T.world), 420); if (K.lamps.length) T.herds.push(new Herd(T.group, 'streetLamp', K.lamps, { mats: T.world.mats, far: 330 }));
}
