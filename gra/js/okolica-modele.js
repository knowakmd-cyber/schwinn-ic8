// Rzeczy, które stoją tylko na prawdziwych ulicach: słup sieci tramwajowej, znak przejścia i kubeł, a do tego tablica z nazwami ulic.

import * as THREE from 'three';
import { addModels, box, cone, cyl, tube } from './props.js';
import { signsTexture } from './ulice.js';

const PI = Math.PI, IRON = 0x4b5552, STEEL = 0x8d959b, plane = (w, h) => new THREE.PlaneGeometry(w, h);
/** Odległość słupa od osi toru i wysokość przewodu, w metrach. */
export const MAST = { off: 2.4, wire: 5.6 };

const mast = sides => b => {
  b.add(cyl(0.085, 0.135, 7.3, sides), IRON, { at: [0, 3.65, 0], soft: 'gladko', gloss: 0.3 }).add(cyl(0.2, 0.24, 0.34, sides), 0x8f8c84, { at: [0, 0.1, 0] });
  tube(b, [0, 6.28, 0], [0, 6.05, -MAST.off - 0.18], 0.034, 0.03, IRON, { sides: 5 });
  if (sides > 5) { b.add(cone(0.1, 0.16, 8), IRON, { at: [0, 7.38, 0] }); tube(b, [0, 7.05, 0], [0, 6.12, -MAST.off + 0.25], 0.012, 0.012, 0x2b3030, { sides: 4 }); tube(b, [0, 6.09, -MAST.off], [0, MAST.wire, -MAST.off], 0.02, 0.02, 0x7a4a34, { sides: 5 }); b.add(box(0.05, 0.05, 0.5), 0x2b3030, { at: [0, MAST.wire + 0.05, -MAST.off] }); }
};

addModels({
  slupTrakcyjny: mast(8), 'slupTrakcyjny~': mast(4),
  /** Znak D-6 przodem do nadjeżdżających, czyli w stronę -x. */
  znakPrzejscia(b) {
    b.add(cyl(0.032, 0.032, 2.95, 6), STEEL, { at: [0, 1.47, 0], soft: 'gladko', gloss: 0.4 }).add(box(0.02, 0.66, 0.66), 0x9aa1a5, { at: [-0.04, 2.58, 0] });
    const rot = [0, -PI / 2, 0], x = -0.055, dark = 0x14181b; b.add(plane(0.64, 0.64), 0x1c5fb4, { at: [x, 2.58, 0], rot }).add(new THREE.CircleGeometry(0.3, 3, PI / 2), 0xf4f5f3, { at: [x - 0.004, 2.52, 0], rot });
    b.add(new THREE.CircleGeometry(0.03, 7), dark, { at: [x - 0.008, 2.66, 0], rot }); for (const [y, z, w, h, a] of [[2.56, 0, 0.05, 0.15, 0], [2.46, 0.035, 0.032, 0.16, 0.42], [2.46, -0.035, 0.032, 0.16, -0.42], [2.57, 0.035, 0.022, 0.12, 0.6]]) b.add(box(0.004, h, w), dark, { at: [x - 0.008, y, z], rot: [a, 0, 0] });
  },
  /** Kubeł na śmieci na kółkach. Kolor klapy i brzucha przychodzi z zewnątrz. */
  kubel(b) {
    b.add(box(0.52, 0.86, 0.56), 0xffffff, { at: [0, 0.53, 0], shade: [0.7, 1] }).add(box(0.6, 0.07, 0.68), 0xffffff, { at: [0, 1, 0.01], shade: [0.8, 0.9] }).add(box(0.5, 0.04, 0.05), 0x3a3d3f, { at: [0, 0.98, 0.4] });
    for (const s of [-1, 1]) b.add(cyl(0.11, 0.11, 0.06, 10), 0x1c1e20, { at: [s * 0.27, 0.11, 0.24], rot: [0, 0, PI / 2] });
  },
  'kubel~'(b) { b.add(box(0.56, 1, 0.62), 0xffffff, { at: [0, 0.52, 0], shade: [0.7, 1] }); },
});

const COLS = 5, ROWS = 12, TALL = 53, SIZE = 1024, WHOLE = new Set(['8 Maja', 'Monte Cassino', 'Pierwszej Dywizji', 'Zielonego Dębu', 'Kosynierów Gdyńskich', 'aleja Wielkiej Wyspy', 'Brata Alberta']);
/** Miejsce tabliczki w atlasie: [u0, u1, v0, v1]. */
export const plateCell = i => { const c = i % COLS, r = Math.floor(i / COLS); return [c / COLS, (c + 1) / COLS, 1 - ((r + 1) * TALL) / SIZE, 1 - (r * TALL) / SIZE]; };
/** Najdłuższa nazwa zostaje w dwóch wierszach: imię mniejszą czcionką, a nazwisko większą. */
export function plateText(name) {
  if (WHOLE.has(name) || !name.includes(' ')) return name.startsWith('aleja ') ? ['aleja', name.slice(6)] : ['ulica', name];
  const words = name.replace(/^Księdza /, 'ks. ').replace(/^Pułkownika /, 'płk. ').split(' '); return [`ul. ${words.slice(0, -1).join(' ')}`, words.at(-1)];
}
/** Atlas z niebieskimi tabliczkami. Dół obrazu, czyli plakaty, rejestracje i numery linii, jest taki jak w mieście z gry. */
export function platesTexture(names, city) {
  const c = document.createElement('canvas'); c.width = c.height = SIZE; const g = c.getContext('2d'); g.drawImage((city ?? signsTexture('wroclaw')).image, 0, 0, SIZE, SIZE);
  g.textAlign = 'center'; g.textBaseline = 'middle';
  names.slice(0, COLS * ROWS).forEach((name, i) => {
    const x = Math.round(((i % COLS) * SIZE) / COLS), y = Math.floor(i / COLS) * TALL, w = Math.round(SIZE / COLS), [small, big] = plateText(name), line = (text, size, weight, cy) => { g.font = `${weight} ${size}px "Segoe UI", Roboto, Arial, sans-serif`; const k = Math.min(1, (w - 18) / g.measureText(text).width); g.save(); g.translate(x + w / 2, y + cy); g.scale(k, 1); g.fillText(text, 0, 0); g.restore(); };
    g.fillStyle = '#17469c'; g.fillRect(x, y, w, TALL); g.strokeStyle = '#eef2f7'; g.lineWidth = 1.6; g.strokeRect(x + 3, y + 3, w - 6, TALL - 6); g.fillStyle = '#ffffff'; line(small, 14, 500, 14); line(big, 25, 700, 33);
  });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
