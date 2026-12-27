// Wygląd krain: światło, niebo, kolory terenu i to, co rośnie przy drodze.
//
// ground: a/b mieszają się plamami, field to pola w oddali, rock na stromiznach, snow powyżej snowLine.
// soil: faktura ziemi. farm: szachownica pól w kolorach crops. wood: kolor dalekich lasów. wet: połysk drogi.
// props: [rodzaj, sztuk na 100 m drogi, od metrów, do metrów, skala od, skala do, kępy 0..1]

import { CASTING, CITIES, CITY_AURAS, CITY_LAMPS, CITY_LOOK, CITY_SCENES, CLUTTER, NIGHT_TOWN, VEHICLE_KINDS } from './miasta.js';

/** Tynki domów i odcienie głazów. */
const WALLS = [0xf7efe0, 0xf3dfb4, 0xe9d3c0, 0xdfe6ea, 0xf6e3a8, 0xe4e8d2], STONE = [0x9c9b97, 0x8d9092, 0xaaa69e];

export const LOOK = {
  laki: {
    sky: { top: 0x2f86d8, mid: 0x9ad3f5, low: 0xfbeccb, clouds: 0.5 },
    sun: { color: 0xfff1cf, power: 3.3, az: 2.35, alt: 0.66 }, ambient: { sky: 0xcfe6ff, ground: 0x8a9a55, power: 1.75 },
    ground: { a: 0x74a447, b: 0x95b356, field: 0xf0cf2c, fieldB: 0xb8cf63, rock: 0x9a8f78, dirt: 0xa89a62, hill: 9, wall: 55 },
    soil: 'trawa', farm: true, crops: [0xf0cc2a, 0x8fbf48, 0xd9c26a, 0x6fa53c], wood: 0x4d8a3c,
    road: 0x8b8d90, ridge: [0x8fb58c, 0xa9c9b8, 0xc6dcd6],
    tint: { grass: [0x82ad4c, 0x9dbd5a, 0x739f42], roundTree: [0x5d9f38, 0x74b445, 0x4b8a35], poplar: [0x4d8f3c, 0x5fa345], bush: [0x5a9a3a, 0x7db548], las: [0x4f9138, 0x67a842, 0x437f34], house: WALLS, rock: STONE },
    props: [['roundTree', 24, 8.5, 170, 0.75, 1.5, 0.45], ['las', 3.4, 75, 480, 0.8, 1.5, 0.4], ['poplar', 12, 7, 60, 0.8, 1.25, 0.6], ['bush', 20, 6, 70, 0.7, 1.4, 0.4], ['grass', 270, 4.7, 13, 0.8, 1.6, 0], ['poppy', 60, 4.8, 15, 0.8, 1.3, 0.55], ['daisy', 45, 4.8, 13, 0.8, 1.4, 0.5], ['bale', 1.6, 22, 110, 1, 1.2, 0.5], ['house', 0.8, 30, 130, 1, 1.25, 0], ['church', 0.09, 85, 210, 1, 1.25, 0], ['windmill', 0.18, 60, 150, 1.1, 1.4, 0], ['cow', 2, 11, 60, 0.9, 1.1, 0.7], ['fence', 6, 6.6, 6.8, 1, 1, 0.55], ['balloon', 0.3, 90, 260, 1, 1.6, 0], ['bocian', 0.9, 11, 45, 1, 1.1, 0.5], ['sarna', 1.1, 24, 90, 0.92, 1.08, 0.6], ['kon', 1.2, 16, 60, 0.95, 1.08, 0.7]],
    dust: { kind: 'pylek', color: 0xfff6c8, n: 70 },
  },
  tatry: {
    sky: { top: 0x1f66bd, mid: 0x86bfec, low: 0xe9f1f2, clouds: 0.62 },
    sun: { color: 0xfff6e2, power: 3.4, az: -2.2, alt: 0.7 }, ambient: { sky: 0xc4dcff, ground: 0x6f8257, power: 1.65 },
    ground: { a: 0x5e8f49, b: 0x7da457, field: 0x4d7f43, fieldB: 0x6c994e, rock: 0x8d9298, dirt: 0x8b8468, snow: 0xf4f8fc, snowLine: 135, hill: 13, wall: 165 },
    soil: 'trawa', wood: 0x2c6a45, shade: 0x0f2018,
    road: 0x85888d, ridge: [0x6f93b5, 0x93b3cf, 0xbcd3e3], peaks: true,
    tint: { grass: [0x6a994c, 0x86ab5a], spruce: [0x23694a, 0x2f7d50, 0x1d5c42], bush: [0x3f7d3b, 0x558f42], bor: [0x276e4b, 0x2f7d50, 0x1f6044], rock: STONE },
    props: [['spruce', 62, 7.5, 170, 0.7, 1.6, 0.5], ['bor', 6.5, 65, 460, 0.8, 1.5, 0.35], ['bush', 14, 7, 40, 0.6, 1.1, 0.4], ['rock', 12, 5.5, 120, 0.5, 2.8, 0.4], ['grass', 220, 4.7, 12, 0.7, 1.4, 0], ['bell', 45, 4.8, 13, 0.8, 1.2, 0.5], ['daisy', 28, 4.8, 12, 0.8, 1.2, 0.55], ['hut', 0.5, 26, 90, 1, 1.2, 0], ['sheep', 2.6, 12, 60, 0.9, 1.1, 0.72], ['fence', 4, 6.6, 6.8, 1, 1, 0.65], ['kozica', 1.1, 18, 80, 0.92, 1.1, 0.55]],
    dust: { kind: 'pylek', color: 0xffffff, n: 40 },
  },
  wybrzeze: {
    sky: { top: 0x1579d2, mid: 0x74cdf4, low: 0xfdf1d6, clouds: 0.42 },
    sun: { color: 0xfff3d6, power: 3.5, az: -1.15, alt: 0.62 }, ambient: { sky: 0xd4f0ff, ground: 0xb7a878, power: 1.8 },
    ground: { a: 0xa8b953, b: 0xc3c463, field: 0x8fa74a, fieldB: 0xd6c06a, rock: 0xd3c4a4, dirt: 0xe4cf9c, sand: 0xf3dfae, hill: 11, wall: 70 },
    soil: 'trawa', wood: 0x5a8a4a, shade: 0x2a2a14,
    road: 0x9a9a98, ridge: [0x7fb7c9, 0xa3cfda, 0xc9e4e6], sea: { shallow: 0x3fd0c4, deep: 0x0c6fa3 },
    tint: { grass: [0xa9bb55, 0xc0c667], pine: [0x3f7f45, 0x568f48], bush: [0x7f9a44, 0x9aa94e], palm: [0x4b9a48, 0x5fae50], las: [0x4c8a48, 0x64994e], rock: [0xc9bfa8, 0xb9ad96, 0xd6ccb6] },
    props: [['palm', 14, 6, 45, 0.8, 1.3, 0.5], ['pine', 14, 9, 150, 0.8, 1.4, 0.5], ['las', 2.6, 90, 460, 0.7, 1.2, 0.4], ['bush', 20, 7, 70, 0.6, 1.3, 0.35], ['grass', 170, 4.7, 13, 0.8, 1.5, 0], ['lavender', 60, 4.9, 15, 0.9, 1.3, 0.5], ['villa', 2.4, 22, 120, 0.9, 1.25, 0.2], ['rock', 5, 7, 60, 0.5, 2, 0.4], ['boat', 1.1, 150, 420, 1, 1.7, 0], ['lighthouse', 0.14, 26, 60, 1, 1.2, 0], ['kot', 0.7, 5.8, 13, 0.95, 1.1, 0]],
    dust: { kind: 'mewy', color: 0xffffff, n: 14 },
  },
  jesien: {
    sky: { top: 0x4a7fbe, mid: 0xf1c795, low: 0xffdfae, clouds: 0.48 },
    sun: { color: 0xffd49a, power: 3.5, az: 0.5, alt: 0.34 }, ambient: { sky: 0xe9dcd9, ground: 0x9c7a45, power: 1.55 },
    ground: { a: 0xb99640, b: 0xcfa64a, field: 0x9a8a3e, fieldB: 0xc77f35, rock: 0x8f8173, dirt: 0xa9713a, hill: 11, wall: 75 },
    soil: 'trawa', wood: 0xc26a26, shade: 0x2a1a10,
    road: 0x87807c, ridge: [0xb38a72, 0xd0aa8c, 0xe6cba9],
    tint: { grass: [0xc79a44, 0xd8b256, 0x9fa04a], spruce: [0x4a6b3c, 0x5d7a3e], roundTree: [0xe0531d, 0xf08c22, 0xf5bb2e, 0xb5301f, 0xd9731f], birch: [0xf6c636, 0xf0a92a], bush: [0xc04a22, 0xd98a2b], las: [0xe0531d, 0xf08c22, 0xf5bb2e, 0xc9541f, 0xa8702c], house: WALLS, rock: STONE },
    props: [['roundTree', 32, 7, 160, 0.75, 1.55, 0.5], ['las', 6, 65, 460, 0.8, 1.4, 0.3], ['birch', 18, 6.5, 90, 0.8, 1.3, 0.55], ['spruce', 10, 25, 170, 0.8, 1.4, 0.4], ['bush', 16, 6, 60, 0.6, 1.2, 0.35], ['grass', 150, 4.7, 12, 0.7, 1.3, 0], ['mushroom', 7, 5, 12, 0.8, 1.6, 0.55], ['rock', 3, 7, 60, 0.5, 1.5, 0.4], ['house', 0.6, 32, 110, 1, 1.2, 0], ['fence', 6, 6.6, 6.8, 1, 1, 0.5], ['jelen', 0.8, 22, 80, 0.95, 1.08, 0.5], ['sarna', 0.8, 18, 70, 0.92, 1.08, 0.5]],
    dust: { kind: 'liscie', color: 0xf08c22, n: 90 },
  },
  kanion: {
    sky: { top: 0x2a7fcb, mid: 0xf3cfa3, low: 0xffe3b8, clouds: 0.26 },
    sun: { color: 0xffdfae, power: 3.8, az: 2.2, alt: 0.5 }, ambient: { sky: 0xf4dccb, ground: 0xb5653a, power: 1.5 },
    ground: { a: 0xd9804a, b: 0xe59a5e, field: 0xc96a3c, fieldB: 0xe8ad74, rock: 0xb24a2b, dirt: 0xe2a469, hill: 8, wall: 40 },
    soil: 'piach', shade: 0x3a1410,
    road: 0x8f7d74, ridge: [0xc06a4c, 0xd99474, 0xedc0a0], mesas: true,
    tint: { cactus: [0x4f8f4a, 0x5f9c50], bush: [0x9a9a4a, 0xb59a4e], rock: [0xb96a48, 0xa8583a, 0xc98260] },
    props: [['mesa', 2.2, 85, 330, 0.7, 1.7, 0.2], ['pillar', 1.7, 24, 150, 0.7, 1.7, 0.4], ['cactus', 13, 7.5, 90, 0.7, 1.4, 0.35], ['bush', 22, 6, 90, 0.5, 1, 0.35], ['rock', 18, 6, 90, 0.5, 2.8, 0.4], ['dryGrass', 120, 4.7, 14, 0.7, 1.4, 0], ['balloon', 0.3, 90, 260, 1, 1.5, 0], ['kon', 1.4, 18, 70, 0.95, 1.08, 0.55]],
    dust: { kind: 'pylek', color: 0xffd9a0, n: 80 },
  },
  zima: {
    sky: { top: 0x24407e, mid: 0x9c9ccf, low: 0xffcabd, clouds: 0.35, stars: 0.55, aurora: 1 },
    sun: { color: 0xffcdb4, power: 2.7, az: 0.6, alt: 0.26 }, ambient: { sky: 0xa9bdf0, ground: 0x8f9bd0, power: 2.1 },
    ground: { a: 0xe3ebf9, b: 0xf4f8ff, field: 0xd3e0f5, fieldB: 0xeef4ff, rock: 0x7f8aa8, dirt: 0xcfdcf2, snow: 0xffffff, snowLine: 60, hill: 12, wall: 170 },
    soil: 'snieg', wood: 0xaab9da, farSnow: 40, shade: 0x2a3a6a, lamps: { lantern: [0xffa845, 8.5, 1.2] },
    road: 0x7e8798, ridge: [0x7583b8, 0x9aa3cf, 0xc7bfdc], peaks: true,
    tint: { snowSpruce: [0xffffff, 0xeaf2ff], bush: [0xc9d6ee, 0xe3ecfb], rock: [0x9aa3b8, 0x8791a8, 0xb4bccd] },
    props: [['snowSpruce', 50, 7.5, 160, 0.7, 1.5, 0.5], ['borZima', 6, 65, 460, 0.8, 1.5, 0.35], ['lantern', 4, 5.4, 5.6, 1, 1, 0], ['rock', 4, 7, 70, 0.6, 2, 0.4], ['snowman', 0.9, 8, 18, 0.9, 1.3, 0], ['hut', 0.9, 24, 80, 1, 1.2, 0], ['bush', 6, 6.6, 40, 0.5, 1, 0.4], ['fence', 5, 6.6, 6.8, 1, 1, 0.5], ['jelen', 0.9, 18, 70, 0.95, 1.08, 0.5]],
    dust: { kind: 'snieg', color: 0xffffff, n: 260 },
  },
  miasto: {
    sky: { top: 0x070a20, mid: 0x2a1d5e, low: 0xa63d8c, clouds: 0.2, stars: 1 },
    sun: { color: 0x9db2ff, power: 1.5, az: 0.9, alt: 0.7 }, ambient: { sky: 0x7a6bd8, ground: 0x4a2a66, power: 2.3 },
    ground: { a: 0x272a46, b: 0x30335a, field: 0x22253f, fieldB: 0x2d2b52, rock: 0x3b3a5e, dirt: 0x3a3c5c, hill: 0.8, wall: 0 },
    soil: 'piach', wet: 1.3, shade: 0x05060f, lamps: { streetLamp: [0xffb46a, 12, 2], neon: [0xc03bff, 9, 3.2] },
    road: 0x565a78, ridge: [0x2b2058, 0x45286f, 0x6c2f80], night: true,
    tint: { roundTree: [0x2f7f74, 0x3a5fa8], ...NIGHT_TOWN.look.tint, tower: NIGHT_TOWN.look.tint.wieza, block: NIGHT_TOWN.look.tint.arkada },
    props: [['tower', 8, 22, 150, 0.5, 1.05, 0], ['block', 7, 17, 50, 0.6, 0.95, 0], ['neon', 5, 8, 11, 0.9, 1.3, 0], ['streetLamp', 5, 5.6, 5.7, 1, 1, 0], ['roundTree', 5, 7.5, 13, 0.45, 0.65, 0], ['golab', 9, 5.1, 9, 1, 1.25, 0.6], ['kot', 0.8, 5.6, 10, 0.95, 1.1, 0]],
    dust: { kind: 'swietliki', color: 0xffc8f2, n: 60 },
  },
  sady: {
    sky: { top: 0x4f9fe4, mid: 0xc3e3f8, low: 0xffe3ea, clouds: 0.55 },
    sun: { color: 0xfff0e2, power: 3.2, az: 2.5, alt: 0.6 }, ambient: { sky: 0xe6e8ff, ground: 0x9aa86a, power: 1.85 },
    ground: { a: 0x83ab5e, b: 0xa0bf73, field: 0xf4c3d3, fieldB: 0xb9d982, rock: 0xa49c94, dirt: 0xb9a578, hill: 10, wall: 60 },
    soil: 'trawa', farm: true, crops: [0xf2b9cd, 0x9bce63, 0xd9cfa0, 0x7fbb55], wood: 0x7fae62,
    road: 0x97959a, ridge: [0xa9b9d6, 0xc6cbe4, 0xe3d9ea],
    tint: { grass: [0x8cb663, 0xa6c676], poplar: [0x6fae52, 0x86bd5c], roundTree: [0xf9a9c6, 0xffc7da, 0xffe3ec, 0xf58fb5], bush: [0x79b04c, 0xf5a8c4], las: [0xf9a9c6, 0xffc7da, 0x8cbf62, 0xf58fb5], house: WALLS, rock: STONE },
    props: [['roundTree', 32, 6.8, 150, 0.7, 1.25, 0.35], ['las', 3.2, 80, 460, 0.7, 1.2, 0.4], ['poplar', 5, 20, 90, 0.8, 1.2, 0.6], ['bush', 16, 6, 60, 0.6, 1.2, 0.35], ['grass', 220, 4.7, 13, 0.8, 1.5, 0], ['daisy', 55, 4.8, 14, 0.8, 1.3, 0.45], ['pagoda', 0.3, 40, 110, 1, 1.3, 0], ['house', 0.6, 34, 110, 0.9, 1.1, 0], ['fence', 5, 6.6, 6.8, 1, 1, 0.55], ['balloon', 0.3, 90, 260, 1, 1.5, 0], ['zuraw', 1, 12, 50, 1, 1.1, 0.5], ['sarna', 0.7, 22, 80, 0.92, 1.08, 0.5]],
    dust: { kind: 'platki', color: 0xffc7da, n: 130 },
  },
};

/**
 * Okolice, przez które prowadzi trasa. p: liczba mnoży gęstość z krainy, tablica zastępuje cały wpis.
 * row: te drzewa stoją w równych rzędach po obu stronach. field: kolor pola tuż przy drodze.
 */
const VILLAGE = { house: [4.6, 13, 62, 0.95, 1.2, 0], stodola: [1.1, 18, 70, 0.9, 1.15, 0], kapliczka: [0.7, 6.6, 7.4, 1, 1.15, 0], fence: [14, 6.6, 6.8, 1, 1, 0.1], church: [0.3, 60, 120, 1, 1.2, 0], kot: [1.4, 5.8, 14, 0.95, 1.1, 0], ges: [2.4, 6, 15, 1, 1.15, 0.4] };
const VINES = [21, 9, 52, 1, 1, 0];
export const SCENES = {
  laki: {
    las: { name: 'cienisty las', p: { roundTree: [62, 6.6, 120, 0.85, 1.6, 0.12], las: 1.8, bush: 1.4, klody: [1, 7, 16, 0.9, 1.2, 0], poplar: 0, poppy: 0.2, bale: 0, house: 0, cow: 0, church: 0, windmill: 0, fence: 0 } },
    wies: { name: 'wieś', p: { ...VILLAGE, roundTree: 0.7, cow: 0.6 } },
    sloneczniki: { name: 'pola słoneczników', field: 0xd9a81c, p: { slonecznik: [230, 5.4, 30, 0.85, 1.2, 0], roundTree: 0.4, poplar: 0.3, bush: 0.3, grass: 0.5, cow: 0 } },
    aleja: { name: 'aleja topoli', row: 'poplar', p: { poplar: [15, 6.1, 6.5, 1, 1.2, 0], roundTree: 0.6 } },
    turbiny: { name: 'farma wiatrowa', p: { turbina: [0.9, 55, 240, 0.9, 1.15, 0], roundTree: 0.4, las: 0.5, bale: 2.5, cow: 2, house: 0.4 } },
  },
  tatry: {
    bor: { name: 'ciemny bór', p: { spruce: [105, 6.6, 120, 0.8, 1.7, 0.1], bor: 1.4, klody: [1.2, 7, 16, 0.9, 1.2, 0], sheep: 0, hut: 0, fence: 0, bell: 0.4 } },
    hala: { name: 'hala z owcami', p: { spruce: 0.16, bor: 0.6, sheep: [11, 8.5, 60, 0.9, 1.1, 0.35], hut: [1.1, 24, 80, 1, 1.2, 0], bell: 1.8, fence: 2, rock: 0.6 } },
    piargi: { name: 'kamienne pole', p: { rock: [58, 5.4, 85, 0.5, 3.4, 0.15], spruce: 0.3, bush: 0.5, bell: 0.4, sheep: 0, fence: 0 } },
    osada: { name: 'góralska osada', p: { hut: [3.6, 13, 66, 0.95, 1.2, 0], fence: [14, 6.6, 6.8, 1, 1, 0.1], kapliczka: [0.7, 6.6, 7.4, 1, 1.15, 0], spruce: 0.55, sheep: 1.4 } },
  },
  wybrzeze: {
    palmy: { name: 'aleja palm', row: 'palm', p: { palm: [14, 6.1, 6.5, 1, 1.25, 0], pine: 0.5, villa: 1.4 } },
    pinie: { name: 'las piniowy', p: { pine: [44, 6.8, 120, 0.8, 1.45, 0.12], palm: 0.1, villa: 0.2, lavender: 0.3 } },
    lawenda: { name: 'pola lawendy', field: 0x8d68d8, p: { lavender: [330, 5, 32, 1, 1.45, 0], pine: 0.35, palm: 0.2, bush: 0.3, grass: 0.4 } },
    miasteczko: { name: 'białe miasteczko', p: { villa: [6.4, 12.5, 74, 0.9, 1.25, 0], palm: 1.2, pine: 0.4, boat: 2 } },
    winnice: { name: 'winnice', p: { winorosl: VINES, villa: 0.8, pine: 0.3, palm: 0.2, bush: 0.3 } },
  },
  jesien: {
    las: { name: 'złoty las', p: { roundTree: [66, 6.6, 120, 0.85, 1.6, 0.1], birch: 1.5, las: 1.3, klody: [1.2, 7, 16, 0.9, 1.2, 0], mushroom: 2.4, house: 0, fence: 0 } },
    brzozy: { name: 'brzozowa aleja', row: 'birch', p: { birch: [18, 6.1, 6.5, 1, 1.25, 0], roundTree: 0.55 } },
    wies: { name: 'wieś', p: { ...VILLAGE, roundTree: 0.7, spruce: 0.4 } },
    wrzosy: { name: 'wrzosowisko', field: 0xa9588f, p: { lavender: [260, 5, 30, 0.6, 1, 0.1], roundTree: 0.2, birch: 0.4, las: 0.5, rock: 4, spruce: 0.4 } },
  },
  kanion: {
    sciany: { name: 'czerwone ściany', p: { mesa: [3.4, 52, 220, 0.8, 1.6, 0], pillar: 1.4 } },
    kaktusy: { name: 'las kaktusów', p: { cactus: [58, 7, 95, 0.7, 1.5, 0.12], bush: 1.3, mesa: 0.6 } },
    iglice: { name: 'kamienne iglice', p: { pillar: [8.5, 11.5, 90, 0.8, 1.9, 0], rock: 1.6, cactus: 0.4 } },
    turbiny: { name: 'pustynne wiatraki', p: { turbina: [0.9, 50, 240, 0.9, 1.15, 0], mesa: 0.4, pillar: 0.2, cactus: 0.5, dryGrass: 1.5 } },
  },
  zima: {
    bor: { name: 'zaśnieżony bór', p: { snowSpruce: [92, 6.8, 120, 0.8, 1.6, 0.1], borZima: 1.3, klody: [1, 7, 16, 0.9, 1.2, 0], hut: 0, snowman: 0, fence: 0 } },
    lampiony: { name: 'droga lampionów', p: { lantern: [12, 5.4, 5.6, 1, 1, 0], snowSpruce: 0.7 } },
    wioska: { name: 'zimowa wioska', p: { hut: [4.4, 12.5, 60, 0.95, 1.2, 0], snowman: [4, 7.5, 16, 0.9, 1.3, 0], lantern: 1.6, fence: [14, 6.6, 6.8, 1, 1, 0.1], kapliczka: [0.7, 6.6, 7.4, 1, 1.15, 0], snowSpruce: 0.5 } },
    pustka: { name: 'biała pustka', p: { snowSpruce: 0.14, borZima: 0.5, rock: 5, lantern: 0.5, hut: 0.3 } },
  },
  miasto: {
    centrum: { name: 'wieżowce', p: { tower: [11, 21, 120, 0.6, 1.2, 0], block: 0.5 } },
    neony: { name: 'ulica neonów', p: { neon: [17, 8, 11, 0.9, 1.5, 0], block: [9, 17, 44, 0.6, 0.95, 0], tower: 0.6 } },
    park: { name: 'nocny park', p: { roundTree: [44, 6.8, 80, 0.6, 1.2, 0.15], streetLamp: 1.3, tower: 0.3, block: 0, neon: 0.2 } },
    aleja: { name: 'aleja drzew', row: 'roundTree', p: { roundTree: [15, 7.4, 7.8, 0.7, 0.85, 0] } },
  },
  sady: {
    tunel: { name: 'aleja kwitnących wiśni', row: 'roundTree', p: { roundTree: [22, 6, 6.4, 1, 1.2, 0], las: 1.8, bush: 1.5 } },
    tulipany: { name: 'pola tulipanów', field: 0xdd6f92, p: { tulipan: [300, 5, 32, 0.9, 1.35, 0], roundTree: 0.35, bush: 0.3, grass: 0.4 } },
    wies: { name: 'wieś', p: { ...VILLAGE, roundTree: 0.8 } },
    winnice: { name: 'winnice', p: { winorosl: VINES, roundTree: 0.45, bush: 0.4 } },
    pagody: { name: 'ogrody pagód', p: { pagoda: [1.5, 26, 90, 0.9, 1.3, 0], rock: [6, 6.5, 40, 0.5, 1.6, 0.3], roundTree: 1.2, house: 0 } },
  },
};
Object.assign(LOOK, CITY_LOOK); Object.assign(SCENES, CITY_SCENES);
/** Ozdoby krainy zmienione przez okolicę. */
export function sceneProps(look, scene) {
  const p = scene?.p ?? {}, out = look.props.map(([kind, n, ...rest]) => (Array.isArray(p[kind]) ? [kind, ...p[kind]] : [kind, n * (p[kind] ?? 1), ...rest]));
  for (const [kind, v] of Object.entries(p)) if (Array.isArray(v) && !look.props.some(q => q[0] === kind)) out.push([kind, ...v]);
  return out;
}

/** Pora dnia i pogoda: jak często się trafia w danej krainie. „dzien” to wygląd podstawowy. */
export const AURAS = {
  laki: { dzien: 5, poranek: 2, zachod: 2, deszcz: 1, tecza: 2 }, tatry: { dzien: 5, poranek: 2, zachod: 2, deszcz: 1, tecza: 1 },
  wybrzeze: { dzien: 5, zachod: 3, poranek: 1, tecza: 1 }, jesien: { dzien: 4, poranek: 3, deszcz: 2, tecza: 1 },
  kanion: { dzien: 4, zachod: 3, poranek: 2 }, zima: { dzien: 3, slonce: 3, zamiec: 2 }, miasto: { dzien: 3, deszcz: 2 }, sady: { dzien: 5, poranek: 2, zachod: 2, tecza: 2 }, ...CITY_AURAS,
};
const AURA_NAMES = { dzien: 'pogodny dzień', poranek: 'mglisty poranek', zachod: 'zachód słońca', deszcz: 'deszcz', tecza: 'tęcza po deszczu', slonce: 'słoneczny dzień', zamiec: 'zamieć', noc: 'pogodna noc', mokro: 'noc w deszczu' };
export const auraName = (biome, aura) => (aura === 'dzien' && biome === 'zima' ? 'zmierzch z zorzą' : biome === 'miasto' ? (aura === 'deszcz' ? 'noc w deszczu' : 'pogodna noc') : biome === 'jesien' && aura === 'dzien' ? 'złote popołudnie' : AURA_NAMES[aura]);

const mix = (a, b, t) => [16, 8, 0].reduce((sum, k) => sum | (Math.round(((a >> k) & 255) * (1 - t) + ((b >> k) & 255) * t) << k), 0);
/** Okolice krainy. Nocne Miasto z ulicami ma w nich własną zabudowę. */
export const scenesFor = (biome, look) => (look.streets ? Object.fromEntries(Object.entries(SCENES[biome]).map(([id, q]) => [id, { ...q, ...NIGHT_TOWN.scenes[id] }])) : SCENES[biome]);
/** Wygląd krainy o danej porze i pogodzie. streets: czy trasa mieści się w siatce ulic (ważne tylko w nocnym Mieście). */
export function lookFor(biome, aura = 'dzien', streets = false) {
  const L = streets && biome === 'miasto' ? { ...LOOK[biome], ...NIGHT_TOWN.look } : LOOK[biome], { sky, sun, ambient } = L;
  if (aura === 'poranek') return { ...L,
    sky: { ...sky, top: mix(sky.top, 0x7fa6d2, 0.55), mid: mix(sky.mid, 0xf6dcc6, 0.7), low: 0xfff0dc, clouds: 0.3 }, sun: { color: 0xffd9a6, power: sun.power * 0.92, az: 0.7, alt: 0.3 },
    ambient: { sky: mix(ambient.sky, 0xf3e2dc, 0.5), ground: ambient.ground, power: ambient.power * 1.05 }, fog: [18, 430], haze: 0.34, wet: 0.45 };
  if (aura === 'noc' || aura === 'mokro') {
    // Miasto po zmroku: ciemne niebo z łuną przy ziemi, a świecą okna, latarnie i zabytki.
    const wet = aura === 'mokro';
    return { ...L, night: true, lamps: CITY_LAMPS,
      sky: { top: 0x060a20, mid: 0x1d2860, low: mix(L.glow, 0x3a3568, 0.4), clouds: wet ? 0.7 : 0.25, stars: wet ? 0 : 0.9 }, sun: { color: 0xaebcff, power: 0.75, az: 0.9, alt: 0.7 },
      ambient: { sky: 0x8d9ae6, ground: 0x7a6068, power: 1.35 }, fog: wet ? [26, 560] : [80, 860], wet: wet ? 2.3 : 1, rain: wet ? 1 : 0, dust: wet ? { kind: 'deszcz', color: 0xb8c4ff, n: 420 } : { ...L.dust, n: 24 } };
  }
  if (aura === 'zachod') return { ...L, ...(L.city ? { dusk: 0.6, lamps: CITY_LAMPS } : {}),
    sky: { ...sky, top: mix(sky.top, 0x3a3f8f, 0.75), mid: 0xf0906c, low: 0xffc77c, clouds: 0.52 }, sun: { color: 0xffa862, power: 3.7, az: L.sea ? -0.62 : 0.42, alt: 0.21 },
    ambient: { sky: 0xc9aecb, ground: mix(ambient.ground, 0x8a5a55, 0.45), power: ambient.power * 0.95 }, fog: [80, 820], wet: 0.4, sea: L.sea && { shallow: 0xd08a7a, deep: 0x2c4a80 } };
  if (aura === 'deszcz') return L.night ? { ...L, fog: [26, 560], wet: 2.3, rain: 1, dust: { kind: 'deszcz', color: 0xb8c4ff, n: 420 } } : { ...L,
    sky: { ...sky, top: 0x55677b, mid: 0x8c9cab, low: 0xb9c3ca, clouds: 1 }, sun: { color: 0xe4ebf2, power: 1.05, az: sun.az, alt: 0.8 },
    ambient: { sky: 0xc6d4e0, ground: mix(ambient.ground, 0x6f7a78, 0.4), power: ambient.power * 1.15 }, fog: [24, 460], haze: 0.4, wet: 1.5, rain: 1, dust: { kind: 'deszcz', color: 0xdfe9f2, n: 460 } };
  if (aura === 'tecza') return { ...L,
    sky: { ...sky, top: mix(sky.top, 0x3f6488, 0.5), mid: mix(sky.mid, 0xa4c2d6, 0.5), clouds: 0.6 }, sun: { color: 0xffe9c0, power: sun.power, az: 2.9, alt: 0.4 }, wet: 1, rain: 0.8, rainbow: 1 };
  if (aura === 'slonce') return { ...L, lamps: null, // w pełnym słońcu latarnie nie świecą
    sky: { top: 0x2a6cc4, mid: 0x9ccdf2, low: 0xeaf3fb, clouds: 0.36 }, sun: { color: 0xfff3dc, power: 3.1, az: 0.9, alt: 0.5 }, ambient: { sky: 0xcfe0ff, ground: 0xb0bede, power: 1.75 }, dust: { ...L.dust, n: 90 } };
  if (aura === 'zamiec') return { ...L,
    sky: { top: 0x6e7c9c, mid: 0x97a4be, low: 0xb9c4d6, clouds: 1 }, sun: { color: 0xeaf0ff, power: 1.1, az: 0.6, alt: 0.6 }, ambient: { sky: 0xc8d4ec, ground: 0xa8b4d2, power: 1.9 }, fog: [10, 300], haze: 0.45, dust: { ...L.dust, n: 620, speed: [7, -2.4, 1.6] } };
  return L;
}

/** Rzeczy drobne znikają wcześniej, żeby nie obciążać tabletu. */
export const SMALL = new Set(['slonecznik', 'tulipan', 'grass', 'dryGrass', 'poppy', 'bell', 'daisy', 'lavender', 'mushroom', 'fence', 'post', 'rail', 'bend', ...CLUTTER]);
/** Źdźbła i płatki: cienkie, więc widoczne z obu stron. */
export const GRASSY = new Set(['slonecznik', 'tulipan', 'grass', 'dryGrass', 'poppy', 'bell', 'daisy', 'lavender']);
/** Drzewa, które z bliska mają liście wycięte z tekstury. */
export const LEAFY = new Set(['roundTree', 'poplar', 'birch', 'pine', 'bush', 'spruce', 'snowSpruce', 'winorosl']);
/** Rzucają cień na drogę. */
export const SHADOW = new Set(['roundTree', 'poplar', 'spruce', 'snowSpruce', 'birch', 'pine', 'palm', 'cactus', 'lantern', 'streetLamp', 'rock', 'bush', 'fence', 'rail', 'bend', 'fan', 'fan2', 'fan3', 'fan4', 'fan5', 'fan6', 'sheep', 'cow', 'kon', 'jelen', 'sarna', 'kozica', 'bocian', 'zuraw', 'ges', 'kot', 'golab', 'snowman', 'pillar', 'kapliczka', 'klody', 'winorosl', ...CASTING, ...VEHICLE_KINDS]);
/** Zwierzęta pasące się w krajobrazie. Te, które biegają, latają i schodzą z drogi, są w zwierzeta.js. */
export const FAUNA = new Set(['cow', 'sheep', 'kon', 'jelen', 'sarna', 'kozica', 'bocian', 'zuraw', 'ges', 'kot', 'golab']);
/** Umaszczenie. */
export const COATS = { kon: [0x7a4a2c, 0x4a2e20, 0xa8733f, 0xd8cbb5, 0x2c2420], pies: [0xb97a3c, 0x4a382c, 0xe8d8b8, 0x8a5a34, 0xf4f0e8], kot: [0xd88a3c, 0x2a2a2e, 0x8f8f94, 0xf2ece0, 0x6e5138], golab: [0x8f9aa8, 0x7a8594, 0xa9b2bd, 0xd8d8d6] };
/** W tych okolicach ludzie wychodzą przed domy, żeby popatrzeć. */
export const FOLK = new Set(['wies', 'osada', 'miasteczko', 'wioska', 'centrum', 'neony', 'pagody', ...CITIES.flatMap(id => Object.keys(CITY_SCENES[id]))]);
/** Stoją równolegle do drogi, przodem do niej. */
export const ALIGNED = new Set(['stodola', 'kapliczka', 'klody', 'winorosl', 'fence', 'streetLamp', 'lantern', 'neon', 'tower', 'block', 'house', 'villa', 'hut', 'windmill', 'church', ...CASTING, 'wiezowiec', 'szklany', 'ekran', 'biurowiec', 'neonowiec']);
/** Miękki cień na ziemi poza zasięgiem mapy cieni: [promień, wysokość korony, czy pochylać ze zboczem]. */
export const SPOT = {
  roundTree: [2.5, 4], poplar: [1.2, 5.5], birch: [1.4, 4.5], spruce: [1.9, 3.8], snowSpruce: [1.9, 3.8], pine: [2.3, 5], palm: [2.2, 5.5], cactus: [0.6, 2], bush: [1, 0.4], rock: [1.1, 0.3],
  house: [5.6, 2.6], villa: [5.4, 2.4], hut: [5, 2.4], church: [7.5, 4], windmill: [3, 5], pagoda: [5.5, 4], mesa: [25, 2], pillar: [2.6, 2.6], sheep: [0.9, 0.4], cow: [1.2, 0.6], bale: [1, 0.4], snowman: [0.8, 0.8],
  kon: [1.2, 0.8], jelen: [0.9, 0.6], sarna: [0.7, 0.4], kozica: [0.7, 0.4], bocian: [0.35, 0.5], zuraw: [0.35, 0.5], ges: [0.35, 0.2],
  ...Object.fromEntries(VEHICLE_KINDS.filter(kind => kind !== 'tramwaj').map(kind => [kind, kind === 'autobus' ? [2.6, 1.6] : kind === 'skuter' ? [0.6, 0.4] : kind === 'rowery' ? [0.9, 0.3] : kind === 'van' || kind === 'dostawczak' ? [1.8, 1] : [1.6, 0.6]])), przystanek: [1.8, 1.4], kiosk: [1.7, 1.4],
  stodola: [6.5, 3], turbina: [1.8, 3], kapliczka: [0.8, 1], klody: [1.9, 0.5], winorosl: [1.7, 0.5],
  las: [14, 1.5, true], bor: [14, 1.5, true], borZima: [14, 1.5, true],
};
