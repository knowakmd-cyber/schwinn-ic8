// Miasta świata: Wrocław, Paryż, Nowy Jork i Tokio. Same dane: światło, zabudowa, okolice i zabytki.
// Trasy są inspirowane miastami, nie odtwarzają prawdziwych ulic.

export const CITIES = ['wroclaw', 'paryz', 'nowyjork', 'tokio'];
export const isCity = id => CITIES.includes(id);
/** W mieście nie ma długich przełęczy, więc te tereny zostają w górach. */
export const MOUNTAIN = ['gory', 'serpentyny'];
export const suits = (biome, kind) => !(isCity(biome) && MOUNTAIN.includes(kind));

/**
 * Zabytki. at: ile metrów od osi drogi stoi środek, size: promień placu wokół niego, scene: pasująca okolica.
 * how: „brama” stoi nad drogą, „most” zastępuje zwykły most na rzece, a pozostałe stoją obok.
 */
export const LANDMARKS = {
  ratusz: { city: 'wroclaw', name: 'Stary Ratusz', line: 'W jego podziemiach działa Piwnica Świdnicka, jedna z najstarszych restauracji w Europie.', at: 30, size: 25, scene: 'rynek' },
  katedra: { city: 'wroclaw', name: 'Katedra na Ostrowie Tumskim', line: 'W tej okolicy latarnik wciąż co wieczór zapala gazowe latarnie.', at: 40, size: 32, scene: 'ostrow' },
  hala: { city: 'wroclaw', name: 'Hala Stulecia i Iglica', line: 'Halę zaprojektował Max Berg. Od 2006 roku jest na liście UNESCO.', at: 62, size: 52, scene: 'szczytnicki' },
  skytower: { city: 'wroclaw', name: 'Sky Tower', line: 'Ma 212 metrów. Prawie na samej górze jest punkt widokowy.', at: 42, size: 27, scene: 'rynek' },
  grunwaldzki: { city: 'wroclaw', name: 'Most Grunwaldzki', line: 'Wiszący most nad Odrą. Jezdnia trzyma się na stalowych taśmach.', how: 'most', scene: 'bulwar' },
  krasnale: { city: 'wroclaw', name: 'Wrocławskie krasnale', line: 'W mieście jest ich co najmniej osiemset. Wypatruj kolejnych przy drodze!', at: 8.2, size: 5, scene: 'rynek' },

  eiffel: { city: 'paryz', name: 'Wieża Eiffla', line: 'Powstała na wystawę światową w 1889 roku i miała stać tylko dwadzieścia lat.', at: 58, size: 40, scene: 'ogrody' },
  triumf: { city: 'paryz', name: 'Łuk Triumfalny', line: 'Kazał go zbudować Napoleon. Rozchodzi się od niego dwanaście alei.', how: 'brama', size: 20, scene: 'bulwary' },
  notredame: { city: 'paryz', name: 'Katedra Notre-Dame', line: 'Po pożarze w 2019 roku odbudowano ją i otwarto znów w grudniu 2024.', at: 42, size: 36, scene: 'nabrzeze' },
  sacre: { city: 'paryz', name: 'Bazylika Sacré-Cœur', line: 'Biała bazylika na Montmartre, najwyższym wzgórzu Paryża.', at: 56, size: 42, scene: 'montmartre' },
  luwr: { city: 'paryz', name: 'Piramida Luwru', line: 'Szklane wejście do muzeum z 1989 roku. Zaprojektował je I. M. Pei.', at: 34, size: 46, scene: 'nabrzeze' },
  moulin: { city: 'paryz', name: 'Moulin Rouge', line: 'Kabaret pod czerwonym młynem działa od 1889 roku.', at: 17, size: 15, scene: 'montmartre' },

  wolnosc: { city: 'nowyjork', name: 'Statua Wolności', line: 'Prezent od Francji z 1886 roku. Szkielet w środku zaprojektował Gustave Eiffel.', at: 38, size: 26, scene: 'centralpark' },
  empire: { city: 'nowyjork', name: 'Empire State Building', line: 'Razem z anteną ma 443 metry. Nocą szczyt świeci na kolorowo.', at: 40, size: 27, scene: 'midtown' },
  chrysler: { city: 'nowyjork', name: 'Chrysler Building', line: 'W 1930 roku był najwyższym budynkiem świata.', at: 34, size: 21, scene: 'midtown' },
  brooklyn: { city: 'nowyjork', name: 'Most Brookliński', line: 'Otwarty w 1883 roku. Rok później przeszło po nim 21 słoni, żeby pokazać, że jest mocny.', how: 'most', scene: 'brooklyn' },
  flatiron: { city: 'nowyjork', name: 'Flatiron', line: 'Ma kształt żelazka i stąd jego nazwa. Na czubku jest szeroki na dwa metry.', at: 36, size: 26, scene: 'midtown' },
  wtc: { city: 'nowyjork', name: 'One World Trade Center', line: 'Ma 541 metrów, czyli 1776 stóp, jak rok ogłoszenia niepodległości.', at: 42, size: 28, scene: 'midtown' },

  tokyotower: { city: 'tokio', name: 'Tokyo Tower', line: 'Ma 333 metry, trochę więcej niż wieża Eiffla, na której ją wzorowano.', at: 48, size: 32, scene: 'sakury' },
  skytree: { city: 'tokio', name: 'Tokyo Skytree', line: 'Najwyższa budowla Japonii: 634 metry. Otwarto ją w 2012 roku.', at: 46, size: 28, scene: 'uliczki' },
  kaminarimon: { city: 'tokio', name: 'Brama Kaminarimon', line: 'Brama Grzmotu prowadzi do najstarszej świątyni Tokio. Lampion waży około 700 kilogramów.', how: 'brama', size: 15, scene: 'uliczki' },
  pagoda: { city: 'tokio', name: 'Pagoda Sensō-ji', line: 'Pięć dachów to ziemia, woda, ogień, wiatr i niebo.', at: 26, size: 17, scene: 'uliczki' },
  hachiko: { city: 'tokio', name: 'Pomnik Hachikō', line: 'Pies prawie dziesięć lat czekał na swojego pana przy stacji Shibuya.', at: 8.6, size: 6, scene: 'shibuya' },
  zamek: { city: 'tokio', name: 'Pałac Cesarski', line: 'Wieża Fujimi to pamiątka po dawnym zamku Edo. Kiedyś było z niej widać górę Fudżi.', at: 36, size: 27, scene: 'sakury' },
};
export const landmarksOf = city => Object.entries(LANDMARKS).filter(([, q]) => q.city === city).map(([id, q]) => ({ id, ...q }));
/** Nazwa rzeki w narzędniku: „most nad Odrą”. */
export const RIVERS = { wroclaw: 'Odrą', paryz: 'Sekwaną', nowyjork: 'East River', tokio: 'Sumidą' };

// ---------- wygląd ----------
// rows: zabudowa wzdłuż ulicy. at: odległość fasady od osi drogi, w: szerokość działki, set: domy i ich waga, skip: jak często zostaje luka.
// slab: szerokość i długość płyty chodnika w metrach i jej kolory. glow: łuna nad miastem w nocy.
const PASTEL = [0xf2d27a, 0xe9b48c, 0xf0dcc0, 0xc9d8b0, 0xb7cfe0, 0xe8a894, 0xf5e6c4, 0xd9b6c8, 0xe6c25a], STONE = [0xf1e4ca, 0xe9dabb, 0xf6ecd8, 0xe4d6bc], BRICK = [0xa65b42, 0x8c4a38, 0xb8735a, 0x7a4a3c, 0xc08a68];
const NEONS = [0xff2f8e, 0x19e3ff, 0xffd000, 0x8dff5a];
const TOWNHOUSES = { kamienica: 3, kamienica2: 3, kamienica3: 3, secesja: 2.4, pruska: 1.4 }, SKY = { wiezowiec: 3, szklany: 2, hotel: 2 };
const BIRDS = ['golab', 8, 5.1, 9, 1, 1.25, 0.6], CAT = ['kot', 0.7, 5.6, 9, 0.95, 1.1, 0];

export const CITY_LOOK = {
  wroclaw: {
    city: true, glow: 0xffb27a, slab: [0.6, 0.6, 0xc9c1b2, 0xbcb3a3, 0xd4ccbe], line: { tall: [70, 54, 40], icons: [['katedra', 0.5, 1.9], ['skytower', -0.7, 1.7]] },
    sky: { top: 0x2f7fd0, mid: 0x9ccff2, low: 0xf8ecd2, clouds: 0.46 },
    sun: { color: 0xfff0d0, power: 3.3, az: 0.5, alt: 0.86 }, ambient: { sky: 0xd2e4ff, ground: 0xa39684, power: 1.75 },
    ground: { a: 0xb0a79a, b: 0xa39a8d, field: 0x86ab59, fieldB: 0x97a873, rock: 0x918d86, dirt: 0xa9a196, hill: 0.7, wall: 0 },
    soil: 'trawa', road: 0x808287, ridge: [0x8ea2b8, 0xa9b8c8, 0xc6d0d8], shade: 0x241d18,
    tint: { kamienica: PASTEL, kamienica2: PASTEL, kamienica3: PASTEL, secesja: PASTEL, pruska: [0xffffff], roundTree: [0x5f9d3c, 0x74b048, 0x4f8c38], bush: [0x5a9a3a, 0x7db548], grass: [0x82ad4c, 0x9dbd5a] },
    rows: [{ at: 10.6, w: 10, set: TOWNHOUSES, skip: 0.02 }, { at: 34, w: 20, set: TOWNHOUSES, skip: 0.45 }],
    props: [['latarnia', 5, 5.35, 5.4, 1, 1, 0], ['kosz', 1.6, 5.2, 5.3, 1, 1, 0], ['donica', 1.8, 6.9, 7.1, 1, 1, 0], ['kiosk', 0.5, 8.6, 8.7, 1, 1, 0], ['roundTree', 4, 8.2, 8.5, 0.5, 0.66, 0], ['krasnal', 2.2, 5.3, 8.6, 1, 1.35, 0], ['lawka', 1.8, 8.4, 8.6, 1, 1, 0], BIRDS, CAT],
    dust: { kind: 'pylek', color: 0xfff6c8, n: 50 },
  },
  paryz: {
    city: true, glow: 0xffc27c, slab: [0.9, 0.6, 0xcfc3ac, 0xc3b69e, 0xd9cfba], line: { tall: [58, 48, 40], icons: [['eiffel', 0.42, 2.1], ['sacre', -0.75, 1.5]] },
    sky: { top: 0x4a8fd6, mid: 0xb4d6ee, low: 0xffe9cf, clouds: 0.55 },
    sun: { color: 0xffecc6, power: 3.3, az: -0.45, alt: 0.8 }, ambient: { sky: 0xdce4fb, ground: 0xb0a088, power: 1.75 },
    ground: { a: 0xbdb3a2, b: 0xb0a694, field: 0x86ab58, fieldB: 0xc9b98f, rock: 0x9a948a, dirt: 0xb5ab99, hill: 0.7, wall: 0 },
    soil: 'trawa', road: 0x7f8084, ridge: [0xa3a9bd, 0xbcc0ce, 0xd6d3d8], shade: 0x241d1a,
    tint: { paryska: STONE, paryska2: STONE, kawiarnia: [0xf6efe0, 0xefe2cc, 0xf4e6d8, 0xe9e4da], roundTree: [0x6fa544, 0x86b552, 0x5c943c], bush: [0x5f9a3e, 0x79ad4a], grass: [0x82ad4c, 0x9dbd5a] },
    rows: [{ at: 12.4, w: 14, set: { paryska: 3, paryska2: 2, kawiarnia: 1.2 }, skip: 0 }, { at: 38, w: 28, set: { paryska: 1, paryska2: 1 }, skip: 0.4 }],
    props: [['latarnia', 5, 5.35, 5.4, 1, 1, 0], ['slupki', 3, 4.95, 5, 1, 1, 0], ['kiosk', 0.6, 8.9, 9, 1, 1, 0], ['roundTree', 9, 8.7, 8.9, 0.6, 0.76, 0], ['stolik', 3, 10.2, 11, 1, 1, 0.5], ['slup', 0.8, 5.6, 5.8, 1, 1, 0], ['lawka', 1.2, 7.4, 7.6, 1, 1, 0], BIRDS, CAT],
    dust: { kind: 'pylek', color: 0xfff1c8, n: 60 },
  },
  nowyjork: {
    city: true, glow: 0xff9f86, slab: [1.5, 1.5, 0xb9b7b2, 0xafada8, 0xc3c1bc], line: { tall: [430, 330, 230], icons: [['empire', 0.35, 1.5], ['wtc', -0.5, 1.7], ['chrysler', 0.75, 1.4]] },
    sky: { top: 0x1f6cc8, mid: 0x86c0ee, low: 0xf1ecdf, clouds: 0.4 },
    sun: { color: 0xfff2d8, power: 3.5, az: 0.35, alt: 0.92 }, ambient: { sky: 0xcfe0fb, ground: 0x948c84, power: 1.75 },
    ground: { a: 0xa6a4a0, b: 0x999793, field: 0x7ba24e, fieldB: 0x8f9c74, rock: 0x86837e, dirt: 0x9d9a95, hill: 0.7, wall: 0 },
    soil: 'trawa', road: 0x6e7175, ridge: [0x8a9db6, 0xa7b6c8, 0xc6d0da], shade: 0x1c1c22,
    tint: { brownstone: BRICK, czynszowka: BRICK, hotel: BRICK, deli: BRICK, loft: [0xe9e0cc, 0xb9c4bc, 0x8fa3a6, 0xd9c9a8, 0x6f7f84], wiezowiec: [0xd9cdb6, 0xc8b79c, 0xb9a58c, 0xd4d0c8, 0xa88f78], szklany: [0x9fb4c4, 0x7f98ac, 0xb8c6cf, 0x8aa6a8], ekran: [0x6a7078, 0x7c7468, 0x8b8f94], roundTree: [0x5a9440, 0x72a94a, 0x4c8638], bush: [0x5f9a3e, 0x79ad4a], grass: [0x7fa84c, 0x98b85a], rock: [0x8d8a86, 0x7c7a78, 0x9b9892] },
    rows: [{ at: 11.4, w: 24, set: SKY, skip: 0 }, { at: 46, w: 27, set: SKY, skip: 0.2 }],
    props: [['streetLamp', 4, 5.4, 5.5, 1, 1, 0], ['parkometr', 1.6, 5.2, 5.3, 1, 1, 0], ['kosz', 1.6, 5.2, 5.3, 1, 1, 0], ['hydrant', 1.6, 5.3, 5.5, 1, 1, 0], ['roundTree', 3, 8.6, 9, 0.5, 0.66, 0], BIRDS],
    dust: { kind: 'pylek', color: 0xffffff, n: 40 },
  },
  tokio: {
    city: true, fuji: true, glow: 0xd97bd0, slab: [0.45, 0.45, 0xc6c1bd, 0xbab4b0, 0xd2cdc7, 0xc7a79a], line: { tall: [230, 170, 110], icons: [['skytree', 0.55, 1.7], ['tokyotower', -0.75, 1.6]] },
    sky: { top: 0x3f8edb, mid: 0xb2d9f4, low: 0xffe6e6, clouds: 0.42 },
    sun: { color: 0xfff0e0, power: 3.3, az: 0.5, alt: 0.88 }, ambient: { sky: 0xdfe6ff, ground: 0xa39a98, power: 1.8 },
    ground: { a: 0xaeaaa8, b: 0xa19e9e, field: 0x8db163, fieldB: 0xb9a9a8, rock: 0x918e8c, dirt: 0xa5a1a0, hill: 0.7, wall: 0 },
    soil: 'trawa', road: 0x74777d, ridge: [0x9fb0c8, 0xb8c4d6, 0xd6d4de], shade: 0x1d1a24,
    tint: { biurowiec: [0xd8dadb, 0xc4c8cc, 0xe6e2da, 0xb5bcc2, 0xd9cfc4], neonowiec: [0x8e939c, 0xb0b4ba, 0x7d8490, 0xa79f98], domek: [0xf0e6d4, 0xd9c7a8, 0xe9ded0, 0xb89a78], mieszkania: [0xece6da, 0xd8c8b4, 0xc9d2d4, 0xe2d5d0, 0xb9a894], sklepik: [0xe6ddcc, 0xc9b8a4, 0xd4dad6, 0xe9c9b8], szklany: [0xa9bccb, 0xc2cfd6, 0x93abb0], roundTree: [0xf9a9c6, 0xffc7da, 0xffe3ec, 0xf58fb5], bush: [0x5f9a4a, 0xf5a8c4], grass: [0x8cb663, 0xa6c676], neon: NEONS },
    rows: [{ at: 10.6, w: 12, set: { biurowiec: 3, neonowiec: 2, mieszkania: 2, sklepik: 0.8 }, skip: 0.02 }, { at: 38, w: 24, set: { biurowiec: 3, szklany: 1 }, skip: 0.35 }],
    props: [['streetLamp', 4, 5.4, 5.5, 1, 1, 0], ['donica', 1.8, 5.3, 5.4, 1, 1, 0], ['slupki', 2, 4.95, 5, 1, 1, 0], ['automat', 2, 9.4, 9.6, 1, 1, 0], ['roundTree', 5, 8, 8.4, 0.5, 0.66, 0], BIRDS, CAT],
    dust: { kind: 'platki', color: 0xffc7da, n: 80 },
  },
};

/** Nocne Miasto z wyobraźni też dostaje prawdziwe ulice. To sam wygląd: trasy liczą się jak dawniej, a drogi z rozjazdami i w górach zostają przy widoku bez ulic. */
const GLOWS = [0xff2f8e, 0x19e3ff, 0xffc21f, 0x7dff6a, 0xb26bff, 0xff7a3a];
export const NIGHT_TOWN = {
  look: {
    city: true, streets: true, slab: [0.9, 0.9, 0x7478a4, 0x686c98, 0x8286b0],
    ground: { a: 0x4a4e78, b: 0x43476f, field: 0x2f6a5c, fieldB: 0x3c5a78, rock: 0x4a4970, dirt: 0x484b72, hill: 0.7, wall: 0 },
    soil: 'trawa', road: 0x5c6080, lamps: { streetLamp: [0xffb98a, 13, 2], neon: [0xc03bff, 9, 3.2], automat: [0x6fe6ff, 5, 1.6] },
    tint: { arkada: GLOWS, wieza: GLOWS, bazar: GLOWS, iglica: GLOWS, neonowiec: [0x6a6f9c, 0x585d8c, 0x7a7298], sklepik: [0x8a86b0, 0x74789f, 0x9a8aae], szklany: [0x6a78b0, 0x5a6aa6, 0x7c74ae], ekran: [0x4c5080, 0x565a8c], neon: GLOWS, roundTree: [0x2f8a78, 0x3a6fb0, 0x7a4fb0], bush: [0x2f7a68, 0x4a5fa0], grass: [0x3f8a70, 0x4a9a86] },
    rows: [{ at: 10.8, w: 12, set: { arkada: 4, wieza: 2.2, neonowiec: 1.4, sklepik: 1, bazar: 1.2 }, skip: 0.02 }, { at: 38, w: 24, set: { iglica: 1.6, szklany: 1.2 }, skip: 0.35 }],
    props: [['streetLamp', 4, 5.4, 5.5, 1, 1, 0], ['neon', 1.2, 8.8, 9.2, 0.8, 1, 0], ['automat', 1.6, 9.3, 9.5, 1, 1, 0], ['donica', 1.4, 5.3, 5.4, 1, 1, 0], ['slupki', 2, 4.95, 5, 1, 1, 0], ['kosz', 1.4, 5.2, 5.3, 1, 1, 0], ['roundTree', 4, 8, 8.4, 0.5, 0.64, 0], BIRDS, CAT],
  },
  scenes: {
    centrum: { rows: [{ at: 12.4, w: 24, set: { iglica: 3, ekran: 1.6, szklany: 1.4 }, skip: 0 }, { at: 48, w: 24, set: { iglica: 2, szklany: 2 }, skip: 0.2 }], p: { roundTree: 0.6 } },
    neony: { rows: [{ at: 10.6, w: 12, set: { arkada: 4, neonowiec: 3, bazar: 2.4, sklepik: 1.8, wieza: 0.8 }, skip: 0 }, { at: 38, w: 24, set: { iglica: 1, ekran: 1 }, skip: 0.3 }], p: { neon: [5, 8.6, 9, 0.9, 1.15, 0], automat: 1.6, roundTree: 0.2 } },
    park: { field: 0x2f6a5c, rows: [{ at: 105, w: 24, set: { iglica: 2, szklany: 1 }, skip: 0.2 }], p: { roundTree: [46, 9.6, 110, 0.7, 1.3, 0.15], bush: [14, 9.4, 60, 0.6, 1.2, 0.35], grass: [150, 8.5, 17, 0.8, 1.4, 0], lawka: [3, 7.4, 7.6, 1, 1, 0], neon: 0, automat: 0, donica: 0 } },
    aleja: { rows: [{ at: 11.6, w: 12, set: { arkada: 3, wieza: 3, bazar: 1.4 }, skip: 0.03 }, { at: 38, w: 24, set: { iglica: 1.4, szklany: 1 }, skip: 0.35 }], p: { roundTree: [12, 8.3, 8.5, 0.62, 0.76, 0], neon: 0, automat: 0.6 } },
  },
};

const PARK = { roundTree: [52, 9.6, 120, 0.7, 1.35, 0.15], bush: [16, 9.4, 60, 0.6, 1.2, 0.35], grass: [230, 8.5, 17, 0.8, 1.4, 0], lawka: [3, 7.4, 7.6, 1, 1, 0], kiosk: 0, daisy: [30, 8.6, 17, 0.8, 1.2, 0.5] };
const LAWN = 0x82ab52;
export const CITY_SCENES = {
  wroclaw: {
    rynek: { name: 'kolorowe kamienice', p: { krasnal: 1.6, stolik: [3, 9, 9.8, 1, 1, 0.5] } },
    ostrow: { name: 'zaułki Ostrowa Tumskiego', rows: [{ at: 11.5, w: 10, set: { kamienica3: 3, kamienica: 2, pruska: 3 }, skip: 0.22 }], p: { kiosk: 0, latarnia: 1.6, roundTree: [9, 8, 9, 0.55, 0.8, 0], lawka: 1.5 } },
    bulwar: { name: 'bulwary nad Odrą', field: LAWN, row: 'roundTree', rows: [{ at: 42, w: 14, set: TOWNHOUSES, skip: 0.3 }], p: { roundTree: [16, 7.4, 7.8, 0.8, 1, 0], lawka: 3, grass: [150, 8.5, 17, 0.8, 1.3, 0], bush: [8, 11, 34, 0.7, 1.2, 0.3] } },
    szczytnicki: { name: 'Park Szczytnicki', field: LAWN, rows: [], p: PARK },
  },
  paryz: {
    bulwary: { name: 'szerokie bulwary', row: 'roundTree', p: { roundTree: [15, 8.7, 8.8, 0.68, 0.8, 0], stolik: 1.4 } },
    montmartre: { name: 'uliczki Montmartre', rows: [{ at: 10.6, w: 14, set: { paryska2: 3, paryska: 0.6, kawiarnia: 4 }, skip: 0.05 }], p: { stolik: [7, 8.4, 9.4, 1, 1, 0.3], roundTree: 0.4, latarnia: 1.3 } },
    nabrzeze: { name: 'nabrzeża Sekwany', field: 0xc4b48e, row: 'roundTree', rows: [{ at: 40, w: 14, set: { paryska: 3, paryska2: 2 }, skip: 0.12 }], p: { roundTree: [15, 7.5, 7.8, 0.8, 0.95, 0], lawka: 3, stolik: 0, slup: 2 } },
    ogrody: { name: 'paryskie ogrody', field: LAWN, rows: [{ at: 95, w: 14, set: { paryska: 1 }, skip: 0.2 }], p: { ...PARK, roundTree: [30, 10.5, 80, 0.7, 1.1, 0], tulipan: [120, 8.5, 10.6, 0.9, 1.2, 0.2], stolik: 0 } },
  },
  nowyjork: {
    midtown: { name: 'kaniony wieżowców' },
    times: { name: 'Times Square', rows: [{ at: 12.4, w: 24, set: { ekran: 5, szklany: 1 }, skip: 0 }, { at: 48, w: 27, set: SKY, skip: 0.15 }], p: { roundTree: 0 } },
    brooklyn: { name: 'ceglany Brooklyn', rows: [{ at: 11.6, w: 12, set: { brownstone: 4, czynszowka: 2.4, loft: 2.4, deli: 1 }, skip: 0.03 }, { at: 42, w: 24, set: { czynszowka: 2, wiezowiec: 1 }, skip: 0.4 }], row: 'roundTree', p: { roundTree: [11, 8.3, 8.5, 0.6, 0.74, 0] } },
    centralpark: { name: 'Central Park', field: LAWN, rows: [{ at: 105, w: 27, set: SKY, skip: 0.25 }], p: { ...PARK, rock: [7, 6.5, 50, 0.5, 1.9, 0.3], parkometr: 0, hydrant: 0 } },
  },
  tokio: {
    shibuya: { name: 'neony Shibuya', rows: [{ at: 10.8, w: 12, set: { neonowiec: 5, biurowiec: 1, sklepik: 1.4 }, skip: 0 }, { at: 38, w: 24, set: { biurowiec: 2, szklany: 1 }, skip: 0.25 }], p: { neon: [5, 8.4, 9, 0.9, 1.2, 0], automat: 1.4, roundTree: 0.2 } },
    uliczki: { name: 'stare uliczki z lampionami', rows: [{ at: 9.4, w: 12, set: { domek: 5, sklepik: 4, mieszkania: 0.8 }, skip: 0.06 }, { at: 36, w: 24, set: { biurowiec: 2 }, skip: 0.4 }], p: { lampiony: [8, 5.3, 5.4, 1, 1, 0], streetLamp: 0.4, automat: [3, 8.3, 8.5, 1, 1, 0], roundTree: 0.5 } },
    sakury: { name: 'aleja kwitnących wiśni', field: LAWN, row: 'roundTree', rows: [{ at: 44, w: 12, set: { biurowiec: 2, mieszkania: 3 }, skip: 0.2 }], p: { roundTree: [21, 6.6, 7, 0.95, 1.15, 0], slupki: 0, automat: 0, lawka: [3, 9, 9.4, 1, 1, 0], grass: [160, 8.5, 17, 0.8, 1.3, 0], bush: [8, 11, 34, 0.7, 1.2, 0.3], lampiony: [4, 5.3, 5.4, 1, 1, 0] } },
    ginza: { name: 'biurowce i sklepy', p: { roundTree: 1.2 } },
  },
};
/** Pora dnia i pogoda. „noc” i „mokro” (noc w deszczu) trafiają się tylko w miastach. */
export const CITY_AURAS = {
  wroclaw: { dzien: 5, poranek: 1, zachod: 2, noc: 3, tecza: 1 }, paryz: { dzien: 4, zachod: 3, noc: 4, deszcz: 1 },
  nowyjork: { dzien: 4, zachod: 2, noc: 4, mokro: 1 }, tokio: { dzien: 4, zachod: 1, noc: 5, mokro: 2 },
};
/** Rozsunięte budynki, które rzucają cień na ulicę. Wieżowce go nie rzucają, bo cała ulica byłaby ciemna. */
export const CASTING = ['kamienica', 'kamienica2', 'kamienica3', 'paryska', 'paryska2', 'brownstone', 'czynszowka', 'domek', 'secesja', 'pruska', 'kawiarnia', 'loft', 'deli', 'sklepik', 'arkada', 'bazar', 'latarnia', 'stolik', 'slup', 'lawka', 'automat', 'krasnal', 'hydrant', 'lampiony', 'kosz', 'donica', 'kiosk', 'slupki', 'parkometr', 'sygnalizator', 'znak', 'przystanek'];
/** Pojazdy stojące przy ulicach, wszystkie rodzaje. Bryły są w auta.js, a kto gdzie parkuje, mówi ulice.js. */
export const VEHICLE_KINDS = ['hatch', 'kombi', 'sedan', 'suv', 'van', 'maluch', 'kei', 'pickup', 'taxi', 'taksi', 'autobus', 'dostawczak', 'tramwaj', 'skuter', 'rowery'];
/** O ile wieżowce różnią się wysokością: od i do. */
export const TALL = { wiezowiec: [0.72, 1.4], szklany: [0.62, 1.35], ekran: [0.85, 1.2], biurowiec: [0.62, 1.5], neonowiec: [0.8, 1.35], czynszowka: [0.9, 1.08], hotel: [0.7, 1.3], mieszkania: [0.62, 1.3], loft: [0.86, 1.1], arkada: [0.82, 1.3], wieza: [0.6, 1.35], iglica: [0.62, 1.25] };
/** Światła po zmroku: kolor, średnica kręgu na ziemi i jak daleko w stronę jezdni pada. */
export const CITY_LAMPS = { latarnia: [0xffb25e, 10, 0.4], streetLamp: [0xffbd7c, 13, 2], neon: [0xc03bff, 9, 3.2], lampiony: [0xff7d4e, 7.5, 0.6], automat: [0x9fd0ff, 5, 1.6] };
/** Drobiazgi, których z daleka i tak nie widać. */
export const CLUTTER = new Set(['krasnal', 'lawka', 'stolik', 'hydrant', 'automat', 'slup', 'lampiony', 'kosz', 'donica', 'slupki', 'parkometr', 'znak']);

export const PLACE_NAMES = {
  wroclaw: ['Mosty', 'Bulwary', 'Kamienice', 'Zaułki', 'Wyspy'], paryz: ['Bulwary', 'Nabrzeża', 'Zaułki', 'Ogrody', 'Aleje'],
  nowyjork: ['Aleje', 'Kaniony', 'Mosty', 'Światła', 'Przecznice'], tokio: ['Neony', 'Zaułki', 'Ogrody', 'Światła', 'Uliczki'],
};
export const OWNER_NAMES = {
  wroclaw: ['Stu Mostów', 'Śpiących Krasnali', 'Ostatniego Latarnika', 'Krasnala Rowerzysty', 'Niebieskiego Tramwaju', 'Odrzańskich Kaczek', 'Kolorowych Szczytów', 'Studenckich Rowerów'],
  paryz: ['Ciepłych Bagietek', 'Zakochanych Gołębi', 'Zielonych Leżaków', 'Ulicznego Akordeonu', 'Porannych Rogalików', 'Czerwonego Beretu', 'Malarzy z Montmartre', 'Żółtej Koszulki'],
  nowyjork: ['Żółtych Taksówek', 'Stu Pięter', 'Bezsennego Miasta', 'Gorących Precli', 'Rowerowych Kurierów', 'Szarych Wiewiórek', 'Wielkiego Jabłka', 'Ostatniego Metra'],
  tokio: ['Czerwonych Lampionów', 'Kwitnących Wiśni', 'Wiernego Psa', 'Szczęśliwego Kota', 'Szybkiego Pociągu', 'Gorącego Ramenu', 'Papierowych Żurawi', 'Tysiąca Automatów'],
};
export const CITY_MEET = {
  wroclaw: [['stado', 'golab', 4], ['bieg', 'kot', 3], ['obok', 'pies', 2], ['spacer', 'kaczka', 2]], paryz: [['stado', 'golab', 5], ['obok', 'pies', 3], ['bieg', 'kot', 2]],
  nowyjork: [['stado', 'golab', 4], ['bieg', 'wiewiorka', 3], ['obok', 'pies', 3]], tokio: [['stado', 'wrona', 3], ['bieg', 'kot', 4], ['obok', 'pies', 2], ['stado', 'golab', 2]],
};
export const CITY_BIRDS = { wroclaw: { jaskolki: [0x232a3d, 0.4] }, paryz: { jaskolki: [0x3a3f4c, 0.4] }, nowyjork: { kolo: [0xf1f1ee, 1.3] }, tokio: { jaskolki: [0x2a2c34, 0.5], klucz: [0xe9ebee, 1.6] } };
