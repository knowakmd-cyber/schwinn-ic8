// Zwierzęta z wrocławskiego zoo, zbudowane tak samo jak pozostałe w postacie.js: z gładkich brył, w trzech poziomach szczegółów.
// Gdzie które mieszka, mówi mapa. Liczba zwierząt na wybiegu i ich ustawienie są wymyślone.

import { clamp } from './util.js';
import { addModels, ball, box, cone, cyl, tube } from './props.js';
import { beast, joint, put, wader } from './postacie.js';

const W = 0xffffff, soft = { soft: true };
/** Pręgi w poprzek ciała: na przemian kolor i futro. */
const stripes = (dark, step, wave = 0) => (x, y) => (Math.floor((x + 3) / step + Math.sin(y * 5) * wave) % 2 ? [dark, 0] : null);
const tail = (b, lvl, { x, y, len, r, color, tuft = color }) => { tube(b, [x, y, 0], [x - len * 0.22, y - len * 0.8, 0], r, r * 0.7, color, { sides: lvl ? 4 : 5, sway: (vx, vy) => 15 + 0.25 * clamp((y - vy) / len, 0, 1) }); if (lvl < 2) b.add(ball(r * 2.1, 0), tuft, { at: [x - len * 0.24, y - len * 0.9, 0], scale: [0.8, 1.9, 0.8], ...soft, sway: 15.22 }); };
const horns = (b, at, tip, list, color, r) => { for (const s of [1, -1]) for (let i = 0; i < list.length - 1; i++) { const A = list[i], B = list[i + 1], n = list.length - 1; tube(b, at(A[0], A[1], A[2] * s), at(B[0], B[1], B[2] * s), r * (1 - i / n) + 0.006, r * (1 - (i + 1) / n) + 0.005, color, { sides: 5, gloss: 0.2, ...tip }); } };

const giraffe = (b, lvl) => { const fur = 0xecd6a6, spot = 0xa5642f; beast(b, lvl, { H: 2.75, L: 1.75, R: 0.47, tuck: 0.8, dense: 3, fur, sock: 0xf0e2c0, legs: [0.17, 0.07, 0.2], neck: [2, 1.12, 0.36, 0.15], head: [0.62, 0.155, 0.1, -0.35], graze: 0.22, ears: [0.24, 0.07, 1.2],
  coat: (x, y, z) => (Math.sin(x * 8.3 + Math.sin(y * 5) * 1.3) + Math.sin(y * 7.7 + z * 6 + 1) + Math.sin(z * 9 + x * 2) * 0.6 > -0.35 ? [spot, 0] : null),
  extra: ({ at, tip, y }) => { for (const s of [1, -1]) { tube(b, at(0.06, 0.8, s * 0.4), at(0, 1.9, s * 0.5), 0.028, 0.026, fur, { sides: 5, ...tip }); b.add(ball(0.04, 0), 0x3a2a22, { at: at(-0.01, 2, s * 0.5), ...soft, ...tip }); } tail(b, lvl, { x: -0.86, y: y + 0.12, len: 0.9, r: 0.03, color: fur, tuft: 0x2b211c }); } }); };

const elephant = (b, lvl) => { const fur = 0x8f8983; beast(b, lvl, { H: 2.45, L: 2.35, R: 0.8, fur, hoof: 0xb9b1a4, legs: [0.31, 0.235, 0.4], neck: [0.42, 0.42, 0.62, 0.48], head: [0.62, 0.45, 0.24, -0.95], graze: 0.1, ears: [0.02, 0.01, 0],
  extra: ({ at, tip, y, m }) => {
    // Ucho słonia indyjskiego jest nieduże, trąba zwinięta na końcu
    for (const s of [1, -1]) { b.add(ball(1, m), 0x857f79, { at: at(-0.12, 0.05, s * 0.98), rot: [0, s * 0.45, 0.1], scale: [0.3, 0.46, 0.07], ...soft, shade: [0.75, 1], ...tip }); if (lvl < 2) tube(b, at(0.72, -0.35, s * 0.42), at(1.02, 0.5, s * 0.62), 0.045, 0.02, 0xf2ead6, { sides: 5, gloss: 0.4, ...tip }); }
    const p = [at(0.7, 0.1), at(1.15, 0.12), at(1.6, 0.05), at(2.05, 0.3), at(2.3, 0.85)], r = [0.21, 0.16, 0.12, 0.09, 0.07, 0.06]; for (let i = 0; i < 4; i++) { tube(b, p[i], p[i + 1], r[i], r[i + 1], fur, { sides: lvl ? 5 : 8, shade: [0.8, 0.98], ...tip }); if (lvl < 2) b.add(ball(r[i + 1], 0), fur, { at: p[i + 1], ...soft, ...tip }); }
    b.add(ball(0.42, m), fur, { at: at(-0.05, 0.62), scale: [0.9, 0.75, 1], ...soft, ...tip }); tail(b, lvl, { x: -1.16, y: y + 0.2, len: 1.15, r: 0.045, color: fur, tuft: 0x3b3633 });
  } }); };

const rhino = (b, lvl) => { const fur = 0x86807a; beast(b, lvl, { H: 1.62, L: 2.1, R: 0.64, fur, legs: [0.25, 0.165, 0.33], hoof: 0x5d5853, neck: [0.42, 0.0, 0.5, 0.36], head: [0.8, 0.29, 0.17, -0.5], graze: 0.35, ears: [0.22, 0.07, 0.35],
  extra: ({ at, tip, y }) => { b.add(cone(0.1, 0.42, lvl ? 5 : 8), 0x4c453f, { at: at(0.86, 0.95), rot: [0, 0, -0.15], gloss: 0.2, ...tip }); if (!lvl) for (const x of [-0.62, 0.42]) b.add(ball(1, 1), 0x79736d, { at: [x, y + 0.02, 0], scale: [0.09, 0.66, 0.6], ...soft }); tail(b, lvl, { x: -1.03, y: y + 0.1, len: 0.6, r: 0.03, color: fur }); } }); };

const hippo = (b, lvl) => { const fur = 0x7d6a68; beast(b, lvl, { H: 1.35, L: 2, R: 0.64, fur, belly: 0xb08a84, legs: [0.2, 0.15, 0.32], hoof: 0x5b4b4a, neck: [0.35, 0.1, 0.5, 0.4], head: [0.85, 0.32, 0.27, -0.25], graze: 0.2, ears: [0.09, 0.05, 0.3], extra: ({ at, tip, m }) => b.add(ball(0.3, m), 0x8d7673, { at: at(0.92, -0.1), scale: [0.8, 0.75, 1.1], ...soft, ...tip }) }); };

const zebra = (b, lvl) => beast(b, lvl, { H: 1.32, L: 1.4, R: 0.36, tuck: 0.5, dense: 3, fur: 0xf3f0e8, sock: 0x2a2624, legs: [0.13, 0.05, 0.17], neck: [0.62, 0.88, 0.27, 0.15], head: [0.5, 0.14, 0.08, -0.85], graze: 0.95, ears: [0.18, 0.06, 0.3], coat: stripes(0x1f1d1d, 0.078, 0.35),
  extra: ({ at, tip, y }) => { const P = [0.36 * 1.4, y + 0.11], c = Math.cos(0.88), s = Math.sin(0.88), g = joint(...P); for (let i = 0; i < (lvl > 1 ? 3 : 7); i++) { const f = 0.15 + (i / (lvl > 1 ? 3 : 7)) * 0.9, r = 0.27 - 0.13 * f; b.add(box(0.1, 0.13, 0.03), i % 2 ? 0x1f1d1d : 0xf3f0e8, { at: [P[0] + c * 0.62 * f - s * r, P[1] + s * 0.62 * f + c * r, 0], rot: [0, 0, 0.88], glow: g, sway: 14 + 0.93 * Math.min(1, f) }); } if (lvl < 2) b.add(ball(0.075, 0), 0x2a2624, { at: at(0.98, 0), ...soft, ...tip }); tail(b, lvl, { x: -0.7, y: y + 0.12, len: 0.7, r: 0.025, color: 0xe9e4da, tuft: 0x1f1d1d }); } });

const camel = (b, lvl) => { const fur = 0xc79c64; beast(b, lvl, { H: 1.8, L: 1.55, R: 0.42, tuck: 0.9, fur, legs: [0.15, 0.065, 0.2], hoof: 0x8a6b45, neck: [0.95, 0.62, 0.27, 0.15], head: [0.5, 0.15, 0.1, -0.3], graze: 0.75, ears: [0.12, 0.05, 0.5],
  extra: ({ y, m }) => { b.add(ball(1, m), 0xb98a52, { at: [-0.05, y + 0.42, 0], scale: [0.46, 0.44, 0.3], ...soft, shade: [0.85, 1.08] }); tail(b, lvl, { x: -0.77, y: y + 0.05, len: 0.6, r: 0.025, color: fur, tuft: 0x6d4c2c }); } }); };

const lion = mane => (b, lvl) => { const fur = 0xcc9a5a; beast(b, lvl, { H: 1.02, L: 1.35, R: 0.27, tuck: 0.8, fur, belly: 0xe6cfa4, legs: [0.13, 0.065, 0.13], hoof: 0xb48650, neck: [0.3, 0.55, 0.24, 0.2], head: [0.36, 0.17, 0.1, -0.15], graze: 0.35, ears: [0.12, 0.09, 0.45],
  extra: ({ at, tip, y, m }) => { if (mane) { b.add(ball(1, m), 0x7c4a22, { at: at(-0.3, 0.05), scale: [0.24, 0.37, 0.33], ...soft, jitter: lvl ? 0 : 0.03, shade: [0.65, 1.1], ...tip }); b.add(ball(1, m), 0x8f5a2b, { at: at(-0.06, -0.55), scale: [0.17, 0.24, 0.2], ...soft, shade: [0.65, 1], ...tip }); } if (lvl < 2) b.add(ball(0.09, 0), 0xeedcb8, { at: at(0.86, -0.3), scale: [1, 0.8, 1.2], ...soft, ...tip }); tail(b, lvl, { x: -0.68, y: y + 0.08, len: 0.95, r: 0.028, color: fur, tuft: 0x5a3820 }); } }); };

const tiger = (b, lvl) => beast(b, lvl, { H: 0.95, L: 1.4, R: 0.26, tuck: 0.7, dense: 2, fur: 0xd9822f, belly: 0xf4ead8, legs: [0.125, 0.062, 0.13], hoof: 0xe9d8bc, neck: [0.27, 0.45, 0.23, 0.19], head: [0.34, 0.17, 0.1, -0.12], graze: 0.35, ears: [0.11, 0.09, 0.45], coat: stripes(0x231c19, 0.1, 0.5),
  extra: ({ at, tip, y }) => { if (lvl < 2) b.add(ball(0.1, 0), 0xf6eee0, { at: at(0.84, -0.3), scale: [1, 0.8, 1.2], ...soft, ...tip }); for (let i = 0; i < 4; i++) tube(b, [-0.68 - i * 0.2, y + 0.06 - i * 0.12, 0], [-0.88 - i * 0.2, y - 0.06 - i * 0.12, 0], 0.036, 0.034, i % 2 ? 0x231c19 : 0xd9822f, { sides: lvl ? 4 : 6, sway: 15 + i * 0.05 }); } });

const bear = (b, lvl) => { const fur = 0x5d4029; beast(b, lvl, { H: 1.1, L: 1.5, R: 0.42, fur, legs: [0.18, 0.1, 0.22], neck: [0.32, 0.2, 0.33, 0.25], head: [0.46, 0.2, 0.09, -0.3], graze: 0.6, ears: [0.13, 0.1, 0.55], extra: ({ at, tip, y, m }) => { b.add(ball(1, m), fur, { at: [0.36, y + 0.34, 0], scale: [0.36, 0.2, 0.26], ...soft }); if (lvl < 2) b.add(ball(0.095, 0), 0x9a7a55, { at: at(0.82, -0.05), scale: [1.2, 0.85, 1], ...soft, ...tip }); } }); };

const wolf = (b, lvl) => beast(b, lvl, { H: 0.78, L: 0.9, R: 0.19, tuck: 0.9, fur: 0x8b8680, belly: 0xd9d2c6, legs: [0.075, 0.034, 0.09], neck: [0.24, 0.6, 0.18, 0.13], head: [0.31, 0.11, 0.045, -0.2], graze: 0.7, ears: [0.13, 0.055, 0.25], extra: ({ y, few }) => put(b, [[-0.78, y - 0.34, 0.02, 0.02, 0.02], [-0.72, y - 0.24, 0.065, 0.06, 0.065], [-0.58, y - 0.05, 0.065, 0.06, 0.065], [-0.43, y + 0.06, 0.035, 0.035, 0.035]], few + 1, 0x7a746d, { shade: [0.7, 1], sway: 15.03 }) });

const bison = (b, lvl) => { const fur = 0x5b3b24, dark = 0x3a2618; beast(b, lvl, { H: 1.7, L: 1.95, R: 0.5, tuck: 0.6, fur, legs: [0.17, 0.08, 0.24], sock: dark, neck: [0.42, 0.1, 0.48, 0.33], head: [0.6, 0.24, 0.13, -1], graze: 0.75, ears: [0.16, 0.07, 1.2],
  extra: ({ at, tip, y, m }) => { b.add(ball(1, m), 0x4c301d, { at: [0.42, y + 0.36, 0], scale: [0.6, 0.42, 0.36], ...soft, shade: [0.75, 1.05] }); b.add(ball(1, m), dark, { at: at(0.35, -0.95), scale: [0.16, 0.3, 0.15], ...soft, ...tip }).add(ball(1, 0), dark, { at: at(0, 0.75), scale: [0.22, 0.16, 0.22], ...soft, ...tip }); horns(b, at, tip, [[0.05, 0.6, 0.7], [0.05, 0.95, 1.35], [0, 1.5, 1.45]], 0x2b2522, 0.05); tail(b, lvl, { x: -0.95, y: y + 0.12, len: 0.8, r: 0.03, color: fur, tuft: dark }); } }); };

/** Antylopa: kolor sierści przychodzi z zewnątrz, więc z jednej formy jest oryks, gnu i garna. */
const antelope = (b, lvl) => beast(b, lvl, { H: 1.15, L: 1.2, R: 0.28, tuck: 0.8, fur: W, tint: 1, sock: 0xe9dcc6, legs: [0.095, 0.037, 0.13], neck: [0.5, 0.85, 0.2, 0.12], head: [0.4, 0.115, 0.065, -0.7], graze: 0.9, ears: [0.2, 0.06, 1.1],
  extra: ({ at, tip, y }) => { horns(b, at, tip, [[0.08, 0.85, 0.35], [-0.5, 3.1, 0.7], [-1.5, 5.2, 0.9]], 0x3a322c, 0.03); tail(b, lvl, { x: -0.6, y: y + 0.1, len: 0.6, r: 0.02, color: 0xe5d9c4, tuft: 0x3a302a }); } });

/** Foka albo kotik na brzegu basenu: leży oparta na płetwach i unosi głowę. */
function seal(b, lvl) {
  const n = [12, 8, 5][lvl], fur = 0x5f6266, pk = joint(0.35, 0.22), tip = { glow: pk, sway: 14.4 };
  put(b, [[-0.8, 0.09, 0.04, 0.1, 0.04], [-0.6, 0.13, 0.09, 0.13, 0.09], [-0.2, 0.2, 0.2, 0.24, 0.18], [0.2, 0.24, 0.22, 0.25, 0.2], [0.45, 0.36, 0.16, 0.17, 0.16]], n, fur, { shade: [0.7, 1.1], gloss: 0.45 }); put(b, [[0.42, 0.34, 0.15, 0.16, 0.16], [0.56, 0.52, 0.12, 0.12, 0.12], [0.7, 0.6, 0.11, 0.11, 0.11], [0.84, 0.59, 0.06, 0.07, 0.06]], n, fur, { shade: [0.8, 1.1], gloss: 0.45, ...tip });
  for (const s of [1, -1]) { b.add(ball(1, 0), 0x4b4e52, { at: [0.22, 0.07, s * 0.3], rot: [0, s * 0.5, 0], scale: [0.12, 0.04, 0.2], ...soft }).add(ball(1, 0), 0x4b4e52, { at: [-0.86, 0.07, s * 0.09], rot: [0, -s * 0.4, 0], scale: [0.16, 0.03, 0.08], ...soft }); if (lvl < 2) b.add(ball(0.018, 0), 0x0f0f10, { at: [0.76, 0.65, s * 0.075], gloss: 0.9, ...tip }); }
}
/** Małpa siedząca na belce albo na ziemi. */
function monkey(b, lvl) {
  const n = [9, 6, 5][lvl], fur = 0x8a6d48; put(b, [[-0.06, 0.02, 0.13, 0.12, 0.13], [-0.03, 0.14, 0.15, 0.13, 0.14], [0.02, 0.32, 0.11, 0.12, 0.11], [0.04, 0.42, 0.06, 0.07, 0.07]], n, fur, { shade: [0.7, 1.05] }); b.add(ball(0.09, lvl ? 0 : 1), fur, { at: [0.07, 0.51, 0], ...soft }).add(ball(0.055, 0), 0xd9a98a, { at: [0.135, 0.5, 0], scale: [0.7, 1, 0.95], ...soft });
  for (const s of [1, -1]) { tube(b, [0.03, 0.36, s * 0.1], [0.17, 0.1, s * 0.09], 0.032, 0.022, fur, { sides: 5 }); tube(b, [0, 0.08, s * 0.1], [0.2, 0.16, s * 0.12], 0.045, 0.035, fur, { sides: 5 }); tube(b, [0.2, 0.16, s * 0.12], [0.22, 0.01, s * 0.12], 0.03, 0.026, fur, { sides: 5 }); if (lvl < 2) b.add(ball(0.011, 0), 0x15100e, { at: [0.17, 0.53, s * 0.028] }); }
}

const KIND = {
  zyrafa: giraffe, slon: elephant, nosorozec: rhino, hipopotam: hippo, zebra, wielblad: camel, lew: lion(true), lwica: lion(false), tygrys: tiger, niedzwiedz: bear, wilk: wolf, zubr: bison, antylopa: antelope, foka: seal, malpa: monkey,
  struś: (b, l) => wader(b, l, { body: [0.98, 0.36], legs: 1.1, neck: 0.98, beak: 0.11, color: 0x2a2525, tail: 0xf2ece0, wing: 0x352e2d, leg: 0xc79f8c, bill: 0xc79f8c, crown: { neck: 0xcbb09c }, peck: 0.9 }),
  flaming: (b, l) => wader(b, l, { body: [0.48, 0.16], legs: 0.72, neck: 0.66, beak: 0.12, color: 0xf2958a, wing: 0xe8695f, tail: 0xf2958a, leg: 0xe27f7c, bill: 0x2c2222, peck: 1 }),
  pelikan: (b, l) => wader(b, l, { body: [0.8, 0.27], legs: 0.2, neck: 0.5, beak: 0.36, color: 0xf6ece6, wing: 0xefe2da, tail: 0x3a3634, leg: 0xd98a63, bill: 0xe6b04a, peck: 0.5 }),
  /** Głaz na wybiegu i pień do wspinania. */
  pien: b => { tube(b, [-1.7, 0.28, 0], [1.6, 0.34, 0.2], 0.27, 0.2, 0x7a5a3e, { sides: 9, open: false, grain: 'kora' }); tube(b, [0.4, 0.4, 0.1], [1, 1.2, -0.5], 0.12, 0.05, 0x7a5a3e, { sides: 6, grain: 'kora' }); },
};
addModels(Object.fromEntries(Object.entries(KIND).flatMap(([name, make]) => [[`${name}^`, b => make(b, 0)], [name, b => make(b, 1)], [`${name}~`, b => make(b, 2)]])));

/** Kto mieszka pod danym numerem na mapie: [model, ile sztuk, skala, kolor albo nic]. Kolejność jest ta sama co w narzędziu, które czyta mapę. */
export const RESIDENTS = [
  ['zyrafa', 3, 1], ['struś', 3, 1], ['zebra', 4, 1], ['lew', 1, 1], ['kozica', 4, 1.15], ['antylopa', 4, 0.85, 0xa9713f], ['antylopa', 4, 1.05, 0x7f7468], ['antylopa', 3, 1.05, 0x9a6a42], ['foka', 4, 1], ['malpa', 5, 1.1], ['niedzwiedz', 2, 1],
  ['antylopa', 4, 1.08, 0xeae2d2], ['kon', 3, 0.72, 0x9a958e], ['wielblad', 3, 1], ['zubr', 3, 1], ['ges', 3, 1.4], ['kon', 3, 0.68, 0x6d4a30], ['wilk', 3, 1], ['daniel', 5, 1], ['jelen', 3, 1], ['slon', 2, 1], ['tygrys', 1, 1], ['nosorozec', 2, 1], ['hipopotam', 2, 1], ['flaming', 9, 1],
  ['pelikan', 5, 1], ['ges', 4, 1], ['zuraw', 2, 1], ['kaczka', 5, 1], ['zubr', 2, 0.72], ['sarna', 3, 0.9], ['hipopotam', 2, 0.55],
];
