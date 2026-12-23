// Wygląd krain: światło, niebo, kolory terenu i to, co rośnie przy drodze.
//
// ground: a/b mieszają się plamami, field to pola w oddali, rock na stromiznach, snow powyżej snowLine.
// soil: faktura ziemi. farm: szachownica pól w kolorach crops. wood: kolor dalekich lasów. wet: połysk drogi.
// props: [rodzaj, sztuk na 100 m drogi, od metrów, do metrów, skala od, skala do, kępy 0..1]

export const LOOK = {
  laki: {
    sky: { top: 0x2f86d8, mid: 0x9ad3f5, low: 0xfbeccb, clouds: 0.5 },
    sun: { color: 0xfff1cf, power: 3.3, az: 2.35, alt: 0.66 }, ambient: { sky: 0xcfe6ff, ground: 0x8a9a55, power: 1.75 },
    ground: { a: 0x74a447, b: 0x95b356, field: 0xf0cf2c, fieldB: 0xb8cf63, rock: 0x9a8f78, dirt: 0xa89a62, hill: 9, wall: 55 },
    soil: 'trawa', farm: true, crops: [0xf0cc2a, 0x8fbf48, 0xd9c26a, 0x6fa53c], wood: 0x4d8a3c,
    road: 0x8b8d90, ridge: [0x8fb58c, 0xa9c9b8, 0xc6dcd6],
    tint: { grass: [0x82ad4c, 0x9dbd5a, 0x739f42], roundTree: [0x5d9f38, 0x74b445, 0x4b8a35], poplar: [0x4d8f3c, 0x5fa345], bush: [0x5a9a3a, 0x7db548], las: [0x4f9138, 0x67a842, 0x437f34] },
    props: [['roundTree', 24, 8.5, 170, 0.75, 1.5, 0.45], ['las', 3.4, 75, 480, 0.8, 1.5, 0.4], ['poplar', 12, 7, 60, 0.8, 1.25, 0.6], ['bush', 20, 6, 70, 0.7, 1.4, 0.4], ['grass', 270, 4.7, 13, 0.8, 1.6, 0], ['poppy', 60, 4.8, 15, 0.8, 1.3, 0.55], ['daisy', 45, 4.8, 13, 0.8, 1.4, 0.5], ['bale', 1.6, 22, 110, 1, 1.2, 0.5], ['house', 0.8, 30, 130, 1, 1.25, 0], ['church', 0.09, 85, 210, 1, 1.25, 0], ['windmill', 0.18, 60, 150, 1.1, 1.4, 0], ['cow', 2, 11, 60, 0.9, 1.1, 0.7], ['fence', 6, 6.6, 6.8, 1, 1, 0.55], ['balloon', 0.3, 90, 260, 1, 1.6, 0]],
    dust: { kind: 'pylek', color: 0xfff6c8, n: 70 },
  },
  tatry: {
    sky: { top: 0x1f66bd, mid: 0x86bfec, low: 0xe9f1f2, clouds: 0.62 },
    sun: { color: 0xfff6e2, power: 3.4, az: -2.2, alt: 0.7 }, ambient: { sky: 0xc4dcff, ground: 0x6f8257, power: 1.65 },
    ground: { a: 0x5e8f49, b: 0x7da457, field: 0x4d7f43, fieldB: 0x6c994e, rock: 0x8d9298, dirt: 0x8b8468, snow: 0xf4f8fc, snowLine: 135, hill: 13, wall: 165 },
    soil: 'trawa', wood: 0x2c6a45, shade: 0x0f2018,
    road: 0x85888d, ridge: [0x6f93b5, 0x93b3cf, 0xbcd3e3], peaks: true,
    tint: { grass: [0x6a994c, 0x86ab5a], spruce: [0x23694a, 0x2f7d50, 0x1d5c42], bush: [0x3f7d3b, 0x558f42], bor: [0x276e4b, 0x2f7d50, 0x1f6044] },
    props: [['spruce', 62, 7.5, 170, 0.7, 1.6, 0.5], ['bor', 6.5, 65, 460, 0.8, 1.5, 0.35], ['bush', 14, 7, 40, 0.6, 1.1, 0.4], ['rock', 12, 5.5, 120, 0.5, 2.8, 0.4], ['grass', 220, 4.7, 12, 0.7, 1.4, 0], ['bell', 45, 4.8, 13, 0.8, 1.2, 0.5], ['daisy', 28, 4.8, 12, 0.8, 1.2, 0.55], ['hut', 0.5, 26, 90, 1, 1.2, 0], ['sheep', 2.6, 12, 60, 0.9, 1.1, 0.72], ['fence', 4, 6.6, 6.8, 1, 1, 0.65]],
    dust: { kind: 'pylek', color: 0xffffff, n: 40 },
  },
  wybrzeze: {
    sky: { top: 0x1579d2, mid: 0x74cdf4, low: 0xfdf1d6, clouds: 0.42 },
    sun: { color: 0xfff3d6, power: 3.5, az: -1.15, alt: 0.62 }, ambient: { sky: 0xd4f0ff, ground: 0xb7a878, power: 1.8 },
    ground: { a: 0xa8b953, b: 0xc3c463, field: 0x8fa74a, fieldB: 0xd6c06a, rock: 0xd3c4a4, dirt: 0xe4cf9c, sand: 0xf3dfae, hill: 11, wall: 70 },
    soil: 'trawa', wood: 0x5a8a4a, shade: 0x2a2a14,
    road: 0x9a9a98, ridge: [0x7fb7c9, 0xa3cfda, 0xc9e4e6], sea: { shallow: 0x3fd0c4, deep: 0x0c6fa3 },
    tint: { grass: [0xa9bb55, 0xc0c667], pine: [0x3f7f45, 0x568f48], bush: [0x7f9a44, 0x9aa94e], palm: [0x4b9a48, 0x5fae50], las: [0x4c8a48, 0x64994e] },
    props: [['palm', 14, 6, 45, 0.8, 1.3, 0.5], ['pine', 14, 9, 150, 0.8, 1.4, 0.5], ['las', 2.6, 90, 460, 0.7, 1.2, 0.4], ['bush', 20, 7, 70, 0.6, 1.3, 0.35], ['grass', 170, 4.7, 13, 0.8, 1.5, 0], ['lavender', 60, 4.9, 15, 0.9, 1.3, 0.5], ['villa', 2.4, 22, 120, 0.9, 1.25, 0.2], ['rock', 5, 7, 60, 0.5, 2, 0.4], ['boat', 1.1, 150, 420, 1, 1.7, 0], ['lighthouse', 0.14, 26, 60, 1, 1.2, 0]],
    dust: { kind: 'mewy', color: 0xffffff, n: 14 },
  },
  jesien: {
    sky: { top: 0x4a7fbe, mid: 0xf1c795, low: 0xffdfae, clouds: 0.48 },
    sun: { color: 0xffd49a, power: 3.5, az: 0.5, alt: 0.34 }, ambient: { sky: 0xe9dcd9, ground: 0x9c7a45, power: 1.55 },
    ground: { a: 0xb99640, b: 0xcfa64a, field: 0x9a8a3e, fieldB: 0xc77f35, rock: 0x8f8173, dirt: 0xa9713a, hill: 11, wall: 75 },
    soil: 'trawa', wood: 0xc26a26, shade: 0x2a1a10,
    road: 0x87807c, ridge: [0xb38a72, 0xd0aa8c, 0xe6cba9],
    tint: { grass: [0xc79a44, 0xd8b256, 0x9fa04a], spruce: [0x4a6b3c, 0x5d7a3e], roundTree: [0xe0531d, 0xf08c22, 0xf5bb2e, 0xb5301f, 0xd9731f], birch: [0xf6c636, 0xf0a92a], bush: [0xc04a22, 0xd98a2b], las: [0xe0531d, 0xf08c22, 0xf5bb2e, 0xc9541f, 0xa8702c] },
    props: [['roundTree', 32, 7, 160, 0.75, 1.55, 0.5], ['las', 6, 65, 460, 0.8, 1.4, 0.3], ['birch', 18, 6.5, 90, 0.8, 1.3, 0.55], ['spruce', 10, 25, 170, 0.8, 1.4, 0.4], ['bush', 16, 6, 60, 0.6, 1.2, 0.35], ['grass', 150, 4.7, 12, 0.7, 1.3, 0], ['mushroom', 7, 5, 12, 0.8, 1.6, 0.55], ['rock', 3, 7, 60, 0.5, 1.5, 0.4], ['house', 0.6, 32, 110, 1, 1.2, 0], ['fence', 6, 6.6, 6.8, 1, 1, 0.5]],
    dust: { kind: 'liscie', color: 0xf08c22, n: 90 },
  },
  kanion: {
    sky: { top: 0x2a7fcb, mid: 0xf3cfa3, low: 0xffe3b8, clouds: 0.26 },
    sun: { color: 0xffdfae, power: 3.8, az: 2.2, alt: 0.5 }, ambient: { sky: 0xf4dccb, ground: 0xb5653a, power: 1.5 },
    ground: { a: 0xd9804a, b: 0xe59a5e, field: 0xc96a3c, fieldB: 0xe8ad74, rock: 0xb24a2b, dirt: 0xe2a469, hill: 8, wall: 40 },
    soil: 'piach', shade: 0x3a1410,
    road: 0x8f7d74, ridge: [0xc06a4c, 0xd99474, 0xedc0a0], mesas: true,
    tint: { cactus: [0x4f8f4a, 0x5f9c50], bush: [0x9a9a4a, 0xb59a4e] },
    props: [['mesa', 2.2, 85, 330, 0.7, 1.7, 0.2], ['pillar', 1.7, 24, 150, 0.7, 1.7, 0.4], ['cactus', 13, 7.5, 90, 0.7, 1.4, 0.35], ['bush', 22, 6, 90, 0.5, 1, 0.35], ['rock', 18, 6, 90, 0.5, 2.8, 0.4], ['dryGrass', 120, 4.7, 14, 0.7, 1.4, 0], ['balloon', 0.3, 90, 260, 1, 1.5, 0]],
    dust: { kind: 'pylek', color: 0xffd9a0, n: 80 },
  },
  zima: {
    sky: { top: 0x24407e, mid: 0x9c9ccf, low: 0xffcabd, clouds: 0.35, stars: 0.55, aurora: 1 },
    sun: { color: 0xffcdb4, power: 2.7, az: 0.6, alt: 0.26 }, ambient: { sky: 0xa9bdf0, ground: 0x8f9bd0, power: 2.1 },
    ground: { a: 0xe3ebf9, b: 0xf4f8ff, field: 0xd3e0f5, fieldB: 0xeef4ff, rock: 0x7f8aa8, dirt: 0xcfdcf2, snow: 0xffffff, snowLine: 60, hill: 12, wall: 170 },
    soil: 'snieg', wood: 0xaab9da, farSnow: 40, shade: 0x2a3a6a, lamps: { lantern: [0xffa845, 8.5, 1.2] },
    road: 0x7e8798, ridge: [0x7583b8, 0x9aa3cf, 0xc7bfdc], peaks: true,
    tint: { snowSpruce: [0xffffff, 0xeaf2ff], bush: [0xc9d6ee, 0xe3ecfb] },
    props: [['snowSpruce', 50, 7.5, 160, 0.7, 1.5, 0.5], ['borZima', 6, 65, 460, 0.8, 1.5, 0.35], ['lantern', 4, 5.4, 5.6, 1, 1, 0], ['rock', 4, 7, 70, 0.6, 2, 0.4], ['snowman', 0.9, 8, 18, 0.9, 1.3, 0], ['hut', 0.9, 24, 80, 1, 1.2, 0], ['bush', 6, 6.6, 40, 0.5, 1, 0.4], ['fence', 5, 6.6, 6.8, 1, 1, 0.5]],
    dust: { kind: 'snieg', color: 0xffffff, n: 260 },
  },
  miasto: {
    sky: { top: 0x070a20, mid: 0x2a1d5e, low: 0xa63d8c, clouds: 0.2, stars: 1 },
    sun: { color: 0x9db2ff, power: 1.5, az: 0.9, alt: 0.7 }, ambient: { sky: 0x7a6bd8, ground: 0x4a2a66, power: 2.3 },
    ground: { a: 0x272a46, b: 0x30335a, field: 0x22253f, fieldB: 0x2d2b52, rock: 0x3b3a5e, dirt: 0x3a3c5c, hill: 0.8, wall: 0 },
    soil: 'piach', wet: 1.3, shade: 0x05060f, lamps: { streetLamp: [0xffb46a, 12, 2], neon: [0xc03bff, 9, 3.2] },
    road: 0x565a78, ridge: [0x2b2058, 0x45286f, 0x6c2f80], night: true,
    tint: { roundTree: [0x2f7f74, 0x3a5fa8] },
    props: [['tower', 11, 19, 150, 0.75, 1.7, 0], ['block', 9, 15, 50, 0.8, 1.3, 0], ['neon', 5, 8, 11, 0.9, 1.3, 0], ['streetLamp', 5, 5.6, 5.7, 1, 1, 0], ['roundTree', 5, 7.5, 13, 0.45, 0.65, 0]],
    dust: { kind: 'swietliki', color: 0xffc8f2, n: 60 },
  },
  sady: {
    sky: { top: 0x4f9fe4, mid: 0xc3e3f8, low: 0xffe3ea, clouds: 0.55 },
    sun: { color: 0xfff0e2, power: 3.2, az: 2.5, alt: 0.6 }, ambient: { sky: 0xe6e8ff, ground: 0x9aa86a, power: 1.85 },
    ground: { a: 0x83ab5e, b: 0xa0bf73, field: 0xf4c3d3, fieldB: 0xb9d982, rock: 0xa49c94, dirt: 0xb9a578, hill: 10, wall: 60 },
    soil: 'trawa', farm: true, crops: [0xf2b9cd, 0x9bce63, 0xd9cfa0, 0x7fbb55], wood: 0x7fae62,
    road: 0x97959a, ridge: [0xa9b9d6, 0xc6cbe4, 0xe3d9ea],
    tint: { grass: [0x8cb663, 0xa6c676], poplar: [0x6fae52, 0x86bd5c], roundTree: [0xf9a9c6, 0xffc7da, 0xffe3ec, 0xf58fb5], bush: [0x79b04c, 0xf5a8c4], las: [0xf9a9c6, 0xffc7da, 0x8cbf62, 0xf58fb5] },
    props: [['roundTree', 32, 6.8, 150, 0.7, 1.25, 0.35], ['las', 3.2, 80, 460, 0.7, 1.2, 0.4], ['poplar', 5, 20, 90, 0.8, 1.2, 0.6], ['bush', 16, 6, 60, 0.6, 1.2, 0.35], ['grass', 220, 4.7, 13, 0.8, 1.5, 0], ['daisy', 55, 4.8, 14, 0.8, 1.3, 0.45], ['pagoda', 0.3, 40, 110, 1, 1.3, 0], ['house', 0.6, 34, 110, 0.9, 1.1, 0], ['fence', 5, 6.6, 6.8, 1, 1, 0.55], ['balloon', 0.3, 90, 260, 1, 1.5, 0]],
    dust: { kind: 'platki', color: 0xffc7da, n: 130 },
  },
};

/** Rzeczy drobne znikają wcześniej, żeby nie obciążać tabletu. */
export const SMALL = new Set(['grass', 'dryGrass', 'poppy', 'bell', 'daisy', 'lavender', 'mushroom', 'fence', 'post', 'rail', 'bend']);
/** Źdźbła i płatki: cienkie, więc widoczne z obu stron. */
export const GRASSY = new Set(['grass', 'dryGrass', 'poppy', 'bell', 'daisy', 'lavender']);
/** Rzucają cień na drogę. */
export const SHADOW = new Set(['roundTree', 'poplar', 'spruce', 'snowSpruce', 'birch', 'pine', 'palm', 'cactus', 'lantern', 'streetLamp', 'rock', 'bush', 'fence', 'rail', 'bend', 'fan', 'fan2', 'fan3', 'sheep', 'cow', 'snowman', 'pillar']);
/** Stoją równolegle do drogi, przodem do niej. */
export const ALIGNED = new Set(['fence', 'streetLamp', 'lantern', 'neon', 'tower', 'block', 'house', 'villa', 'hut', 'windmill', 'church']);
/** Miękki cień na ziemi poza zasięgiem mapy cieni: [promień, wysokość korony, czy pochylać ze zboczem]. */
export const SPOT = {
  roundTree: [2.5, 4], poplar: [1.2, 5.5], birch: [1.4, 4.5], spruce: [1.9, 3.8], snowSpruce: [1.9, 3.8], pine: [2.3, 5], palm: [2.2, 5.5], cactus: [0.6, 2], bush: [1, 0.4], rock: [1.1, 0.3],
  house: [5.6, 2.6], villa: [5.4, 2.4], hut: [5, 2.4], church: [7.5, 4], windmill: [3, 5], pagoda: [5.5, 4], mesa: [25, 2], pillar: [2.6, 2.6], sheep: [0.9, 0.4], cow: [1.2, 0.6], bale: [1, 0.4], snowman: [0.8, 0.8],
  las: [14, 1.5, true], bor: [14, 1.5, true], borZima: [14, 1.5, true],
};
