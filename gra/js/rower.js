// Rower złożony z części z warsztatu. Każda rura jest zamknięta i wchodzi w sąsiednią, więc w konstrukcji nie ma dziur.
// Wymiary w metrach: X do przodu, Y w górę od drogi, Z w prawo. Łańcuch jest po prawej.

import * as THREE from 'three';
import { Builder, box, cyl, spin, sweep as rod } from './props.js';

export const R_WHEEL = 0.34, CRANK = 0.17, BB = [0, 0.28], REAR = [-0.42, 0.34], FRONT = [0.58, 0.34];
/** Rower rywali: karbon na wysokich kołach. Gracz jeździ na tym, co sam złożył. */
export const RIVAL_GEAR = { rama: 1, kola: 2, opony: 0, naped: 2, lancuch: 0, kolka: 0, kierownica: 1, siodlo: 1 };
const W = 0xffffff, CARBON = 0x1b1e21, BLACK = 0x17191b, PI = Math.PI, ALONG = [0, 1, 0];
const SEAT = [-0.15, 0.82], HEAD = [0.408, 0.876], CROWN = [0.45, 0.718];
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

/** gear: numery części z czesci.js. q: 0 rywale z daleka, 1 rywale z bliska, 2 gracz na trasie, 3 garaż. */
export function bikeShapes(gear, q) {
  const far = q === 0, few = q < 2, near = q === 3, n = (a, b, c) => [a, Math.floor((a + b) / 2), b, c][q], make = fn => { const b = new Builder(3); fn(b); return b.build(true, near ? 2e4 : 5e3); };
  const sweep = (b, pts, size, color, o) => rod(b, pts, size, color, { plain: few, ...o });
  const { rama: shell, kola, opony, naped, lancuch, kolka, kierownica, siodlo } = gear, star = shell === 4, rama = star ? 2 : shell, aero = rama === 2, feather = rama === 3, disc = naped > 0, metal = { gloss: 0.7 }, sub = n(1, 2, 4);
  const paint = { sides: n(5, 9, 16), sub, gloss: 0.65, tint: 1 }, dark = { sides: n(4, 7, 14), sub, gloss: 0.35 }, thin = { sides: n(3, 5, 8), sub, gloss: 0.3 };
  const crankColor = [0xaab2b8, 0x4a5157, CARBON, CARBON][naped], both = fn => { fn(1); fn(-1); };

  const frame = make(b => {
    // Rama. Na karbonowej dół widelca i tylny trójkąt zostają czarne, a na najlżejszej lakier jest tylko akcentem.
    const raw = [CARBON, 0, 0.55], pale = [W, star ? 1 : 0.12, 0.5], dawn = [W, 11, 0.8, 0.3]; // rower specjalny ma kształt aero i lakier zorzy
    const skin = rama === 0 ? null : star ? () => dawn : feather ? (x, y, z, t) => (t > 0.62 && t < 1.5 ? null : raw) : null;
    const size = {
      down: [[0.0265, 0.0265], [[0.036, 0.027], [0.031, 0.027], [0.034, 0.032], [0.037, 0.038]], [[0.024, 0.02, 0.046], [0.02, 0.019, 0.044], [0.021, 0.022, 0.044], [0.024, 0.034, 0.04]], [[0.031, 0.024], [0.0255, 0.0225], [0.027, 0.027], [0.033, 0.036]]][rama],
      top: [[0.0185, 0.0185], [[0.016, 0.015], [0.0165, 0.019], [0.027, 0.023]], [[0.015, 0.013, 0.019], [0.015, 0.016, 0.019], [0.02, 0.019, 0.032]], [[0.0135, 0.0125], [0.0135, 0.0155], [0.022, 0.02]]][rama],
      seat: [[0.019, 0.019], [[0.0175, 0.0165], [0.018, 0.018], [0.026, 0.034]], [[0.025, 0.014, 0.031], [0.025, 0.0145, 0.03], [0.026, 0.034, 0.03]], [[0.0155, 0.015], [0.016, 0.016], [0.024, 0.033]]][rama],
    };
    const line = (a, c) => (rama ? [a, mix(a, c, 0.34), mix(a, c, 0.7), c] : [a, c]), low = [-0.004, 0.284], neck = [0.437, 0.75];
    const badge = (x, y, z, t, a) => (a > 0.75 && a < 2.2 && t > (rama ? 1.05 : 0.36) && t < (rama ? 1.75 : 0.6) ? pale : skin?.(x, y, z, t * 0.6));
    sweep(b, line(neck, low), size.down, W, { ...paint, sub: rama ? n(1, 3, 6) : n(1, 5, 20), paint: far ? null : badge });
    sweep(b, rama ? [[-0.142, aero ? 0.786 : 0.794], [0.14, aero ? 0.812 : 0.835], [0.412, 0.848]] : [[-0.146, 0.806], [0.418, 0.838]], size.top, W, { ...paint, paint: skin });
    sweep(b, rama ? [[SEAT[0], SEAT[1] + 0.004], aero ? [-0.088, 0.585] : [-0.082, 0.575], low] : [[-0.1515, 0.826], low], size.seat, W, { ...paint, caps: [0.2, 1], paint: skin });
    sweep(b, [HEAD, mix(HEAD, CROWN, 0.5), CROWN], aero ? [[0.021, 0.02, 0.034], [0.021, 0.0195, 0.046], [0.026, 0.026, 0.046]] : rama ? [[0.0215, 0.0215], [0.021, 0.021, 0.024], [0.028, 0.028, 0.032]] : [0.0225, 0.0225], W, { ...paint, caps: [0.15, 0.3], paint: star ? skin : null });
    sweep(b, [[BB[0], BB[1], -0.041], [BB[0], BB[1], 0.041]], rama ? 0.032 : 0.0265, W, { ...paint, ref: ALONG, sub: 1, caps: [0.2, 0.2], paint: skin && (() => raw) });
    both(s => sweep(b, [[BB[0], BB[1], s * 0.0395], [BB[0], BB[1], s * 0.05]], 0.0225, [0x3a4046, 0xd7263d, 0xe0a100][kolka], { ...metal, sides: n(5, 10, 24), ref: ALONG, caps: [0.1, 0.1] })); // suport, a po kolorze widać łożyska
    // Tylny trójkąt schodzi się na osi koła. Na ramie aero górne widełki wchodzą niżej.
    const drop = aero ? [-0.112, 0.655] : rama ? [-0.135, 0.752] : [-0.138, 0.772], stay = rama ? (x, y, z, t) => (t > 0.9 || feather ? raw : star ? dawn : null) : null;
    both(s => {
      sweep(b, [[0.004, 0.281, s * 0.026], [-0.1, 0.289, s * 0.04], [-0.3, 0.322, s * 0.056], [REAR[0], REAR[1], s * 0.06]], rama ? [[0.017, 0.012], [0.015, 0.0085], [0.011, 0.007], [0.0125, 0.006]] : [[0.012, 0.011], [0.011, 0.009], [0.009, 0.008], [0.0105, 0.006]], W, { ...paint, sides: n(4, 7, 14), sub: n(1, 1, 4), paint: stay });
      sweep(b, [[drop[0], drop[1], s * 0.008], [drop[0] - 0.045, drop[1] - 0.063, s * 0.024], [-0.34, 0.462, s * 0.051], [REAR[0], REAR[1], s * 0.06]], rama ? [[0.012, 0.01], [0.0085, 0.0065], [0.0075, 0.006], [0.0115, 0.0055]] : [[0.0085, 0.0085], [0.0085, 0.0085], [0.0075, 0.0075], [0.0095, 0.006]], W, { ...paint, sides: n(4, 7, 14), sub: n(1, 1, 4), paint: stay });
      // Widelec
      sweep(b, [[0.451, 0.715, s * 0.008], [0.463, 0.688, s * 0.031], [0.497, 0.59, s * 0.043], [0.548, 0.445, s * 0.052], [FRONT[0], FRONT[1], s * 0.055]], aero ? [[0.026, 0.02, 0.03], [0.022, 0.0105, 0.028], [0.018, 0.0085, 0.026], [0.013, 0.007, 0.018], [0.011, 0.006]] : [[0.022, 0.018], [0.0205, 0.0115], [0.0165, 0.0095], [0.0125, 0.0075], [0.0105, 0.006]], W, { ...paint, sides: n(4, 8, 16), sub: n(1, 1, 4), paint: rama ? (x, y) => (y < 0.56 || feather ? raw : star ? dawn : null) : null });
    });
    for (const [x, y] of [REAR, FRONT]) sweep(b, [[x, y, -0.069], [x, y, 0.069]], 0.0085, 0x2a2e33, { ...metal, sides: n(4, 7, 14), ref: ALONG, caps: [0.4, 0.4] });
    if (!rama && !few) { // spawy na aluminium
      const bead = (a, c, at, r) => { const p = mix(a, c, at), d = mix(a, c, at + 0.004 / Math.hypot(c[0] - a[0], c[1] - a[1])); sweep(b, [p, d], r, 0xe4e6e6, { sides: paint.sides, tint: 0.7, gloss: 0.4 }); };
      bead(neck, low, 0.045, 0.0285); bead(neck, low, 0.945, 0.0285); bead([-0.146, 0.806], [0.418, 0.838], 0.965, 0.0205); bead([-0.146, 0.806], [0.418, 0.838], 0.038, 0.0205); bead([-0.1515, 0.826], low, 0.945, 0.021);
    }
    // Sztyca z zaciskiem i lampka
    const post = [[-0.1455, 0.8], [-0.181, 0.952]];
    sweep(b, post, aero ? [0.019, 0.011, 0.025] : rama ? 0.0138 : 0.0145, rama ? CARBON : 0xb4bbc0, { ...dark, sub: 1, gloss: rama ? 0.45 : 0.7 });
    if (!far) sweep(b, [mix(SEAT, [-0.1815, 0.953], 0.02), mix(SEAT, [-0.1815, 0.953], 0.1)], aero ? [0.029, 0.0175, 0.035] : [0.0225, 0.0225], 0x2a2e33, { ...dark, sub: 1, caps: [0.1, 0.1] });
    sweep(b, [[-0.197, 0.914], [-0.189, 0.874]], [0.009, 0.0135, 0.012], 0xff3b30, { sides: n(4, 7, 12), glow: 0.9 });
    saddle(b);
    cockpit(b);
    if (!far) for (const [at, dir, off, c, cap] of [[0.19, [0.702, 0.712], [-0.712, 0.702], 0xf4f4f0, 0xd7263d], [0.2, [-0.2604, 0.9655], [0.9655, 0.2604], 0x9fc4d8, 0x2a2e33]]) {
      // Bidony w koszykach
      const gap = 0.036 + (off[0] < 0 ? (aero ? 0.043 : 0.03) : aero ? 0.027 : 0.022), p = u => [low[0] + dir[0] * u + off[0] * gap, low[1] + dir[1] * u + off[1] * gap];
      sweep(b, [p(at), p(at + 0.012), p(at + 0.075), p(at + 0.085), p(at + 0.095), p(at + 0.14), p(at + 0.152)], [0.029, 0.0355, 0.0355, 0.0325, 0.0355, 0.0355, 0.031], c, { sides: n(5, 9, 20), sub: n(1, 1, 2), gloss: 0.3, caps: [0.1, 0.1] });
      sweep(b, [p(at + 0.151), p(at + 0.17), p(at + 0.176), p(at + 0.192)], [0.0315, 0.024, 0.011, 0.01], cap, { sides: n(5, 8, 18), sub: n(1, 1, 2), gloss: 0.3, caps: [0.1, 0.5] });
      const hold = u => { const [x, y] = p(u), ring = Array.from({ length: near ? 13 : 7 }, (_, i, l) => { const a = -2.2 + (4.4 * i) / (near ? 12 : 6); return [x + off[0] * 0.0372 * Math.cos(a) * 1, y + off[1] * 0.0372 * Math.cos(a), 0.0372 * Math.sin(a)]; }); sweep(b, ring, 0.0022, 0x2a2e33, { sides: 4, gloss: 0.3, ref: [dir[0], dir[1], 0] }); };
      if (few) continue;
      hold(at + 0.03); hold(at + 0.105); sweep(b, [[p(at)[0] - off[0] * 0.037, p(at)[1] - off[1] * 0.037, 0], [p(at + 0.12)[0] - off[0] * 0.037, p(at + 0.12)[1] - off[1] * 0.037, 0]], [0.004, 0.009], 0x2a2e33, { sides: 6 });
    }
    drive(b);
  });

  function saddle(b) {
    const Y = 0.966, c = [0x24282c, 0x1a1d20, CARBON][siodlo], long = siodlo === 0, soft = { sides: n(6, 10, 24), sub: n(1, 2, 4), gloss: [0.12, 0.25, 0.7][siodlo] };
    const pts = long ? [[-0.292, Y + 0.012], [-0.262, Y + 0.013], [-0.2, Y + 0.004], [-0.11, Y], [-0.03, Y + 0.001], [0.012, Y - 0.005]] : [[-0.285, Y + 0.012], [-0.255, Y + 0.011], [-0.2, Y + 0.003], [-0.12, Y], [-0.055, Y], [-0.025, Y - 0.005]];
    const h = [1, 0.72, 0.42][siodlo], size = (long ? [[0.012, 0.05], [0.017, 0.077], [0.016, 0.066], [0.014, 0.031], [0.013, 0.021], [0.009, 0.014]] : [[0.012, 0.046], [0.016, 0.071], [0.015, 0.06], [0.014, 0.032], [0.0125, 0.024], [0.009, 0.018]]).map(([a, w]) => [a, w, a * h]);
    // Kierunek ścieżki to +X, więc „przód” przekroju jest u góry.
    sweep(b, pts, size, c, { ...soft, paint: siodlo && !few ? (x, y, z, t, a) => (a < 0.35 && t > 1.4 && t < 4 ? [0x050606, 0, 0.05] : siodlo === 1 && t < 0.7 ? [W, 1, 0.3] : null) : null });
    if (few) return;
    both(s => sweep(b, [[-0.262, Y - 0.004, s * 0.034], [-0.225, Y - 0.026, s * 0.021], [-0.14, Y - 0.026, s * 0.021], [-0.07, Y - 0.006, s * 0.009]], 0.0034, siodlo === 2 ? CARBON : 0xaeb6bb, { ...metal, sides: n(3, 4, 8), sub: n(1, 1, 5) }));
    b.add(box(0.042, 0.018, 0.052), 0x2a2e33, { at: [-0.182, Y - 0.026, 0], rot: [0, 0, 0.05], gloss: 0.4 });
  }

  function cockpit(b) {
    const wing = kierownica === 2, slim = kierownica === 1, w = [0.2, 0.19, 0.19][kierownica], tape = 0x2b3035;
    sweep(b, [[0.411, 0.866], [0.3985, 0.914]], wing ? [0.0225, 0.0205, 0.028] : 0.0195, 0x23272b, { ...dark, sub: 1, caps: [0.1, 0.35] }); // podkładki pod mostkiem
    sweep(b, [[0.3985, 0.904], [0.446, 0.925], [0.5, 0.945]], wing ? [[0.02, 0.02], [0.0125, 0.02], [0.009, 0.034]] : slim ? [[0.02, 0.02], [0.0145, 0.0145], [0.018, 0.022]] : [[0.021, 0.021], [0.0155, 0.0155], [0.0195, 0.0225]], wing || slim ? CARBON : 0x23272b, { ...dark, gloss: wing ? 0.6 : 0.35 });
    // Jedna rura od lewego dolnego chwytu do prawego. „Bok” przekroju patrzy w górę, a „przód” w stronę jazdy.
    const half = [[0.502, 0.945, w * 0.45, 0], [0.503, 0.945, w * 0.8, 0.35], [0.527, 0.945, w * 0.97, 1], [0.57, 0.942, w, 1], [0.611, 0.919, w, 1], [0.6275, 0.877, w + 0.002, 1], [0.612, 0.83, w + 0.005, 1], [0.566, 0.8, w + 0.009, 1], [0.498, 0.793, w + 0.012, 1]];
    const all = [...half.map(([x, y, z, k]) => [x, y, -z, k]).reverse(), [0.501, 0.945, 0, 0], ...half], flat = wing ? [0.021, 0.0085, 0.027] : slim ? [0.0155, 0.0095, 0.0155] : [0.0135, 0.0135, 0.0135], round = [0.0168, 0.0168, 0.0168];
    sweep(b, all.map(p => p.slice(0, 3)), all.map(p => mix(flat, round, p[3])), tape, { sides: n(5, 8, 14), sub: n(1, 2, 4), ref: ALONG, gloss: 0.12, caps: [0.3, 0.3], paint: (x, y, z) => (Math.abs(z) < w * 0.62 ? [wing || slim ? CARBON : 0x24282c, 0, wing ? 0.65 : 0.4] : null) });
    both(s => {
      const z = s * w;
      sweep(b, [[0.566, 0.944, z], [0.594, 0.955, z], [0.619, 0.975, z], [0.63, 1.006, z]], [[0.0175, 0.016], [0.02, 0.0165], [0.0175, 0.0155], [0.0135, 0.0125]], 0x1a1d20, { ...dark, sub: n(1, 2, 5), gloss: 0.18 }); // gumowa klamkomanetka
      if (far) return;
      sweep(b, [[0.633, 0.984, z], [0.6545, 0.945, z + s * 0.004], [0.6545, 0.892, z + s * 0.008], [0.637, 0.855, z + s * 0.012]], [[0.0065, 0.008], [0.005, 0.0085], [0.004, 0.0085], [0.0045, 0.0075]], [0x9aa2a8, 0x565d63, 0x24282c, 0x24282c][naped], { ...metal, sides: n(4, 5, 10), sub: n(1, 2, 5) });
      // Linki widać tylko tam, gdzie rama i kierownica ich nie chowają
      if (few) return;
      const wire = (pts, r = 0.0021) => sweep(b, pts, r, 0x101214, { sides: n(3, 3, 5), sub: n(1, 2, 5), gloss: 0.25, caps: [0, 0], plain: !near });
      if (kierownica === 0) { wire([[0.625, 0.985, z * 0.97], [0.668, 0.965, s * 0.135], [0.645, 0.885, s * 0.07], [0.52, 0.775, s * 0.045], [0.41, 0.735, s * (rama ? 0.016 : 0.033)]]); if (naped < 3) wire([[0.612, 0.968, z * 0.94], [0.65, 0.93, s * 0.115], [0.59, 0.855, s * 0.065], [0.47, 0.775, s * 0.04], [0.385, 0.705, s * (rama ? 0.014 : 0.031)]]); }
      if (!rama && naped < 3) wire([[0.385, 0.705, s * 0.0285], [0.2, 0.5, s * 0.0285], [0.03, 0.318, s * 0.0285]], 0.0016);
    });
    if (!far) { // licznik na wysięgniku
      b.add(box(0.074, 0.013, 0.05), 0x111315, { at: [0.556, 0.972, 0], rot: [0, 0, 0.22], gloss: 0.5 }).add(box(0.052, 0.004, 0.038), 0x9fe8ff, { at: [0.555, 0.98, 0], rot: [0, 0, 0.22], glow: 0.7 });
      sweep(b, [[0.502, 0.95, 0], [0.525, 0.952, 0], [0.545, 0.963, 0]], [0.005, 0.009], 0x23272b, { sides: 5 });
    }
  }

  // Napęd: łańcuch biegnie po korbie i kasecie, a na dole wraca przez dwa kółka przerzutki.
  function drive(b) {
    const Z = 0.047, ZR = 0.0365, big = 0.088, cog = 0.036, r1 = kolka === 2 ? 0.021 : 0.0145, r2 = kolka === 2 ? 0.03 : 0.0145, up = [-0.412, 0.262], down = [-0.392, kolka === 2 ? 0.196 : 0.204];
    const arc = (c, r, a0, a1, k, z = ZR) => Array.from({ length: k + 1 }, (_, i) => { const a = a0 + ((a1 - a0) * i) / k; return [c[0] + Math.cos(a) * r, c[1] + Math.sin(a) * r, z]; }), k = n(2, 5, 16);
    const path = far ? [[0.02, 0.366, Z], [-0.42, 0.376, ZR], [-0.44, 0.3, ZR], [-0.4, 0.2, ZR], [0, 0.192, Z]] : [...arc(BB, big, -1.62, 1.68, k + 2, Z), ...arc(REAR, cog, 1.68, 3.9, k >> 1), ...arc(up, r1, 0.9, -0.6, k >> 1), ...arc(down, r2, 2.6, 4.65, k >> 1)];
    const links = [[0x8b9197, 0x5d6368], [0x2b2f33, 0x8b9197], [0xe0a81e, 0x9a6d08]][lancuch], tone = { sides: 4, gloss: [0.5, 0.35, 0.9][lancuch], caps: [0, 0], plain: !near };
    // Zagęszczona pętla: na przemian jasne i ciemne ogniwa, w garażu co pół centymetra.
    const loop = [...path, path[0]], step = near ? 0.0063 : few ? 0.2 : 0.05, pts = far ? loop : loop.slice(0, -1).flatMap((p, i) => { const e = loop[i + 1], m = Math.max(1, Math.round(Math.hypot(e[0] - p[0], e[1] - p[1]) / step)); return Array.from({ length: m }, (_, j) => mix(p, e, j / m)); }).concat([loop[0]]);
    sweep(b, pts, [0.0052, 0.0036], links[0], { ...tone, paint: near ? (x, y, z, t) => (Math.floor(t) % 2 ? [links[1], 0, tone.gloss] : null) : null });
    if (far) return;
    const wheelie = [0x23272b, 0xd7263d, 0xe0a100][kolka];
    for (const [c, r] of [[up, r1], [down, r2]]) { spin(b, [[0, -0.0035], [r - 0.003, -0.0035], [r - 0.001, 0], [r - 0.003, 0.0035], [0, 0.0035]], wheelie, { sides: n(4, 9, 24), at: [c[0], c[1], ZR], gloss: 0.5 }); if (!few) sweep(b, [[c[0], c[1], ZR - 0.011], [c[0], c[1], ZR + 0.012]], 0.0045, 0xaeb6bb, { ...metal, sides: n(3, 5, 10), ref: ALONG }); }
    const body = [0x8d959b, 0x3f454a, 0x1e2124, 0x1e2124][naped], plate = kolka === 2 ? CARBON : body;
    for (const z of [ZR - 0.0085, ZR + 0.0085]) sweep(b, [[up[0] - 0.004, up[1] + 0.012, z], mix(up, down, 0.5).concat(z), [down[0] + 0.003, down[1] - 0.01, z]], [[0.011, 0.0016], [0.0075, 0.0016], [0.011, 0.0016]], plate, { ...metal, sides: n(4, 6, 12), sub: n(1, 2, 4) }); // wózek
    sweep(b, [[-0.424, 0.334, 0.066], [-0.436, 0.31, 0.07], [-0.428, 0.284, 0.066], [up[0], up[1], ZR + 0.01]], [[0.009, 0.0055], [0.0125, 0.0085], [naped === 3 ? 0.017 : 0.0125, naped === 3 ? 0.0125 : 0.0095], [0.0105, 0.0065]], body, { ...metal, sides: n(4, 7, 16), sub: n(1, 2, 5) });
    if (naped === 3) b.add(box(0.004, 0.009, 0.004), 0x38e8ff, { at: [-0.4335, 0.292, 0.081], glow: 1 });
    else if (!few) sweep(b, [[-0.335, 0.329, 0.0655], [-0.44, 0.355, 0.074], [-0.474, 0.325, 0.074], [-0.442, 0.297, 0.071]], 0.0023, 0x101214, { sides: n(3, 3, 6), sub: n(1, 3, 7), gloss: 0.25 });
    if (few) return;
    // Przednia przerzutka obejmuje łańcuch nad tarczą
    for (const z of [Z - 0.0095, Z + 0.0095]) sweep(b, [[-0.074, 0.349, z], [-0.052, 0.373, z], [-0.018, 0.384, z]], [[0.007, 0.0014], [0.0115, 0.0014], [0.008, 0.0014]], body, { ...metal, sides: n(4, 6, 10), sub: n(1, 1, 4) });
    sweep(b, [[-0.042, 0.378, 0.013], [-0.042, 0.378, Z - 0.006]], 0.0085, body, { sides: n(4, 6, 12), ref: ALONG });
    if (disc) { // zaciski tarcz
      sweep(b, [[0.533, 0.47, -0.054], [0.55, 0.415, -0.056]], [0.011, 0.012, 0.018], 0x24282c, { ...dark, sub: 1 }); sweep(b, [[-0.345, 0.349, -0.054], [-0.387, 0.367, -0.056]], [0.014, 0.012, 0.01], 0x24282c, { ...dark, sub: 1 });
    } else for (const [x, y, dx, dy] of [[0.4745, 0.722, 0.022, 0.006], [-0.177, 0.689, -0.02, 0.015]]) { // szczęki na obręcz
      sweep(b, [[x - dx * 0.9, y - dy * 0.9, 0], [x + dx * 0.4, y + dy * 0.4, 0]], 0.0065, 0x8d959b, { ...metal, sides: n(4, 6, 10) });
      both(s => sweep(b, [[x + dx * 0.4, y + 0.008, s * -0.006], [x + dx * 0.5, y + 0.006, s * 0.028], [x + dx * 0.5 + (x > 0 ? 0.006 : -0.004), y - 0.03, s * 0.029], [x + dx * 0.5 + (x > 0 ? 0.008 : -0.008), y - 0.05, s * 0.017]], [[0.006, 0.006], [0.0075, 0.0065], [0.006, 0.005], [0.0075, 0.0055]], 0xaab2b8, { ...metal, sides: n(4, 6, 12), sub: n(1, 1, 4) }));
    }
  }

  const tyre = [0.0128, 0.0138, 0.0148, 0.0182][opony], depth = [0.024, 0.036, 0.052, 0.066][kola], alloy = kola === 0, segs = n(16, 28, 64);
  const wheel = back => make(b => {
    const core = R_WHEEL - tyre, rim = core - tyre * 0.45, full = kola === 3 && back, w = alloy ? 0.0098 : 0.0125, inner = rim - depth;
    const ring = n(4, 7, 12), tread = r => r > R_WHEEL - tyre * 0.75, wall = [0x202326, 0xb58a52, 0x17191b, 0x6d5236][opony];
    spin(b, Array.from({ length: ring + 1 }, (_, i) => { const a = (i / ring) * 2 * PI; return [core + Math.cos(a) * tyre, Math.sin(a) * tyre]; }), BLACK, { sides: segs, gloss: 0.08, paint: far && !wall ? null : (x, y, z) => { const r = Math.hypot(x, y); return tread(r) ? null : opony === 2 && r > core + tyre * 0.02 && Math.abs(z) > tyre * 0.6 ? [W, 0.9, 0.2] : [wall, 0, 0.1]; } });
    if (opony === 3 && !far) for (let i = 0, k = n(0, 26, 64); i < k; i++) for (const [z, r, turn] of [[0, 0.0005, 0], [0.0095, -0.0032, 0.5], [-0.0095, -0.0032, 0.5]]) { const a = ((i + turn) / k) * 2 * PI; b.add(box(0.0062, near ? 0.0155 : 0.03, 0.0062), 0x202326, { at: [Math.cos(a) * (R_WHEEL + r), Math.sin(a) * (R_WHEEL + r), z], rot: [0, 0, a] }); }
    // Obręcz zamknięta ze wszystkich stron. Na karbonowej napisy są w kolorze ramy.
    const side = alloy ? [0xb6bec4, 0, 0.65] : [CARBON, 0, 0.6], mark = (x, y) => { const r = Math.hypot(x, y), a = ((Math.atan2(y, x) + 2 * PI) % (2 * PI)) / (2 * PI / 3), u = a % 1; return r > inner + depth * 0.3 && r < rim - depth * 0.16 && u > 0.1 && u < 0.44 ? [W, 1, 0.45] : side; };
    const halo = (x, y, z) => { const r = Math.hypot(x, y); return star && r > inner + depth * 0.76 && r < rim + 0.001 && Math.abs(z) > 0.004 ? [W, 12, 0.6, 1.5] : null; }; // świecący pierścień roweru specjalnego
    const shape = far ? [[inner, 0], [rim, -w], [rim, w], [inner, 0]] : full ? [[0.02, -0.024], [0.11, -0.021], [0.22, -0.016], [rim - 0.03, -0.0125], [rim + 0.002, -w * 0.9], [rim + 0.002, w * 0.9], [rim - 0.03, 0.0125], [0.22, 0.016], [0.11, 0.021], [0.02, 0.024], [0.02, -0.024]]
      : [[inner, 0], [inner + depth * 0.12, -w * 0.5], [inner + depth * 0.45, -w * (alloy ? 0.95 : 0.92)], [inner + depth * 0.75, -w], [rim + 0.002, -w * 0.88], [rim + 0.002, w * 0.88], [inner + depth * 0.75, w], [inner + depth * 0.45, w * (alloy ? 0.95 : 0.92)], [inner + depth * 0.12, w * 0.5], [inner, 0]];
    spin(b, shape, side[0], { sides: segs, gloss: side[2], paint: far || (alloy && !star) ? null : alloy ? halo : full ? (x, y, z) => { const r = Math.hypot(x, y); return halo(x, y, z) ?? (Math.abs(r - 0.235) < 0.022 && Math.abs(Math.sin(Math.atan2(y, x) * 1.5)) > 0.34 ? [W, 1, 0.45] : r < 0.05 ? [0x30353a, 0, 0.5] : null); } : (x, y, z) => halo(x, y, z) ?? mark(x, y) });
    // Piasta ze szprychami: prawdziwe zaplatanie, na przemian w przód i w tył
    const hub = alloy ? 0x9ba3a9 : 0x24282c;
    if (!far) spin(b, [[0, -0.05], [0.0115, -0.05], [0.0125, -0.036], [0.0235, -0.032], [0.0235, -0.028], [0.0125, -0.022], [0.0115, 0], [0.0125, back ? 0.008 : 0.022], [0.0235, back ? 0.0115 : 0.028], [0.0235, back ? 0.0145 : 0.032], [0.0125, back ? 0.018 : 0.036], [0.0115, 0.05], [0, 0.05]], hub, { sides: n(6, 10, 28), gloss: 0.6 });
    if (!full) {
      const count = far ? 8 : [28, 24, 20, 16][kola], thick = alloy ? 0.0013 : 0.0011, sizeOf = near ? (alloy ? [thick, thick] : [0.0021, 0.0009]) : far ? 0.0034 : alloy ? 0.0019 : [0.0026, 0.0014];
      for (let i = 0; i < count; i++) { const s = i % 2 ? 1 : -1, a = (i / count) * 2 * PI, h = a + (Math.floor(i / 2) % 2 ? 0.75 : -0.75), z = s > 0 && back ? 0.013 : s * 0.03; sweep(b, [[Math.cos(h) * 0.0215, Math.sin(h) * 0.0215, z], [Math.cos(a) * (inner + 0.006), Math.sin(a) * (inner + 0.006), 0]], sizeOf, alloy ? 0xd4dadd : 0x3a3f44, { sides: n(3, 4, 6), gloss: 0.6, caps: [0, 0], plain: !near }); }
      if (!few) { const a = PI / count; sweep(b, [[Math.cos(a) * (inner + 0.004), Math.sin(a) * (inner + 0.004), 0], [Math.cos(a) * (inner - 0.034), Math.sin(a) * (inner - 0.034), 0]], 0.0024, 0x9aa2a8, { sides: 5, ...metal }); } // wentyl
    }
    if (disc && !few) { // tarcza hamulcowa po lewej
      const r = back ? 0.07 : 0.08; spin(b, [[r - 0.016, -0.0465], [r, -0.0465], [r, -0.0445], [r - 0.016, -0.0445], [r - 0.016, -0.0465]], 0xaeb6bb, { sides: n(6, 20, 56), gloss: 0.8, paint: near ? (x, y) => (Math.floor(((Math.atan2(y, x) + PI) / (2 * PI)) * 56) % 2 ? [0x868e94, 0, 0.6] : null) : null });
      for (let i = 0; i < 6; i++) { const a = (i / 6) * 2 * PI; sweep(b, [[Math.cos(a) * 0.012, Math.sin(a) * 0.012, -0.0455], [Math.cos(a + 0.35) * (r - 0.014), Math.sin(a + 0.35) * (r - 0.014), -0.0455]], [0.0035, 0.001], 0x24282c, { sides: 4, ref: [0, 0, 1] }); }
    }
    if (back) { // kaseta: im lepsza grupa, tym więcej zębatek
      const cogs = far ? 1 : near ? [8, 11, 12, 12][naped] : few ? 2 : 4, z0 = 0.0205, z1 = 0.0505, d = (z1 - z0) / cogs;
      for (let i = 0; i < cogs; i++) { const r = 0.052 - (0.029 * i) / Math.max(1, cogs - 1), z = z0 + d * i; b.add(cyl(far ? 0.036 : r, r, far ? 0.03 : d * 0.55, n(7, 14, 28)), i % 2 ? 0x8f979d : 0xb9c1c6, { at: [0, 0, z + d * 0.4], rot: [PI / 2, 0, 0], gloss: 0.75 }); if (near) b.add(cyl(0.02, 0.02, d, 12), 0x2a2e33, { at: [0, 0, z + d / 2], rot: [PI / 2, 0, 0] }); }
    }
  });

  const crank = make(b => {
    const Z = 0.047, ringOf = (r, wide, z, c) => spin(b, [[r - wide, z - 0.0016], [r, z - 0.0016], [r, z + 0.0016], [r - wide, z + 0.0016], [r - wide, z - 0.0016]], c, { sides: n(10, 22, 50), gloss: 0.65 }), tone = [0x9aa2a8, 0x3f454a, 0x24282c, 0x24282c][naped];
    ringOf(0.0865, naped > 1 ? 0.021 : 0.013, Z, tone); if (!few) ringOf(0.0655, 0.012, Z - 0.0075, naped ? 0x565d63 : 0x8b9197);
    if (near) for (let i = 0; i < 50; i++) { const a = (i / 50) * 2 * PI; b.add(box(0.0056, 0.0052, 0.002), tone, { at: [Math.cos(a) * 0.0885, Math.sin(a) * 0.0885, Z], rot: [0, 0, a], gloss: 0.6 }); }
    const arms = naped ? 4 : 5; for (let i = 0; i < arms; i++) { const a = (i / arms) * 2 * PI + 0.45; sweep(b, [[Math.cos(a) * 0.01, Math.sin(a) * 0.01, Z + 0.006], [Math.cos(a) * 0.05, Math.sin(a) * 0.05, Z + 0.005], [Math.cos(a) * 0.074, Math.sin(a) * 0.074, Z + 0.001]], [[0.012, 0.005], [0.0085, 0.0045], [0.0075, 0.003]], crankColor, { ...metal, sides: n(4, 6, 12), sub: n(1, 1, 3) }); }
    sweep(b, [[0, 0, -0.066], [0, 0, 0.066]], 0.0125, 0x2a2e33, { ...metal, sides: n(5, 8, 20), ref: ALONG, caps: [0.1, 0.1] });
    both(s => {
      sweep(b, [[0, -s * 0.006, s * 0.063], [0, s * 0.07, s * 0.0685], [0, s * CRANK, s * 0.078]], naped > 1 ? [[0.019, 0.0095], [0.0155, 0.009], [0.0125, 0.0075]] : [[0.017, 0.0085], [0.012, 0.0075], [0.0125, 0.0075]], crankColor, { ...metal, sides: n(4, 8, 20), sub: n(1, 2, 5), paint: naped > 1 && near ? (x, y) => (Math.abs(y) > 0.05 && Math.abs(y) < 0.1 ? [0xd9dfe2, 0, 0.6] : null) : null });
      // Pedał jest obły, bo kręci się razem z korbą
      sweep(b, [[0, s * CRANK, s * 0.079], [0, s * CRANK, s * 0.092]], 0.0055, 0xaeb6bb, { ...metal, sides: n(4, 6, 12), ref: ALONG }); sweep(b, [[0, s * CRANK, s * 0.09], [0, s * CRANK, s * 0.112], [0, s * CRANK, s * 0.136]], [0.0125, 0.0155, 0.0115], 0x1b1d1f, { sides: n(5, 8, 18), sub: n(1, 1, 3), ref: ALONG, gloss: 0.3 });
    });
  });
  return { frame, front: wheel(false), rear: wheel(true), crank };
}
