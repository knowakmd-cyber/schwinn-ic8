// Kolizje przy rozstawianiu: nic nie stoi w niczym. Obrys każdej rzeczy liczymy z jej siatki 3D na trzech wysokościach,
// więc pod koroną drzewa można stanąć, ale w pniu, w samochodzie ani w latarni już nie.

import { model } from './props.js';
import { LEAFY } from './look.js';

/** Wysokości nad ziemią w metrach: nogi i zderzaki, tułów i szyby, głowa i dach busa. */
const LEVELS = [[0.08, 0.75], [0.75, 1.9], [1.9, 3.2]];
/** Te rzeczy tworzą ciąg, więc sąsiednie kawałki się stykają. Tablica ze strzałkami stoi nad samą barierą. */
const CHAIN = { fence: 'fence', rail: 'rail', bend: 'rail', winorosl: 'winorosl' };
/** Kształty, które nie mają własnego modelu w props.js: [środek x, środek z, połowa długości, połowa szerokości]. */
const PLAIN = { brama: [[0, 5.2, 1, 1.05], [0, -5.2, 1, 1.05]], kamien: [[0, 0, 0.24, 0.4]], radar: [[0, 0, 0.3, 0.66]] };
const CELL = 8, shapes = new Map(), solids = new Map();
/** Zabytki nie są w props.js, więc podają swoją siatkę same. */
export const define = (kind, geometry) => { if (!solids.has(kind)) solids.set(kind, geometry); };

/** Prostokąty na trzech poziomach dla rzeczy w skali tall. Wynik jest zapamiętany, bo siatka się nie zmienia. */
export function shape(kind, tall = 1) {
  const q = PLAIN[kind] ? 1 : Math.max(0.2, Math.round(tall * 5) / 5), key = `${kind}/${q}`; let out = shapes.get(key); if (out) return out;
  if (PLAIN[kind]) out = LEVELS.map(() => PLAIN[kind]);
  else {
    const { index, attributes: { position: { array: P } } } = solids.get(kind) ?? model(kind), I = index?.array ?? null, n = I ? I.length : P.length / 3;
    out = LEVELS.map(([lo, hi]) => {
      const a = lo / q, b = hi / q; let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
      for (let i = 0; i < n; i++) {
        // Krawędź trójkąta przycięta do tej warstwy. Słup ma punkty tylko na dole i na górze, a zajmuje też środek.
        const m = i % 3 === 2 ? i - 2 : i + 1, k = (I ? I[i] : i) * 3, l = (I ? I[m] : m) * 3, ya = P[k + 1], yb = P[l + 1]; if ((ya < a && yb < a) || (ya > b && yb > b)) continue;
        for (let end = 0; end < 2; end++) { const y = end ? yb : ya, t = ya === yb ? 0 : (Math.min(b, Math.max(a, y)) - ya) / (yb - ya), x = P[k] + (P[l] - P[k]) * t, z = P[k + 2] + (P[l + 2] - P[k + 2]) * t; if (x < x0) x0 = x; if (x > x1) x1 = x; if (z < z0) z0 = z; if (z > z1) z1 = z; }
      }
      const soft = LEAFY.has(kind) ? 0.8 : 1; return x1 >= x0 ? [[(x0 + x1) / 2, (z0 + z1) / 2, ((x1 - x0) / 2) * soft, ((z1 - z0) / 2) * soft]] : [];
    });
  }
  out.far = Math.max(0, ...out.flat().map(([x, z, a, b]) => Math.hypot(x, z) + Math.hypot(a, b)));
  out.half = Math.max(0, ...out.slice(0, 2).flat().map(([x, , a]) => Math.abs(x) + a)); // połowa długości wzdłuż ulicy
  shapes.set(key, out); return out;
}

/** Czy dwa obrócone prostokąty zachodzą na siebie, gdy pierwszy powiększymy o gap metrów z każdej strony. */
function touch(ax, az, a, ac, as, bx, bz, b, bc, bs, gap) {
  const dx = bx - ax, dz = bz - az, cos = Math.abs(ac * bc + as * bs), sin = Math.abs(ac * bs - as * bc), a0 = a[0] + gap, a1 = a[1] + gap;
  return Math.abs(dx * ac - dz * as) < a0 + b[0] * cos + b[1] * sin && Math.abs(dx * as + dz * ac) < a1 + b[0] * sin + b[1] * cos
    && Math.abs(dx * bc - dz * bs) < b[0] + a0 * cos + a1 * sin && Math.abs(dx * bs + dz * bc) < b[1] + a0 * sin + a1 * cos;
}

/** Zajęte miejsca w jednym kawałku trasy, posegregowane co 8 m wzdłuż osi X, żeby szukać tylko u sąsiadów. */
export class Colliders {
  constructor() { this.cells = new Map(); this.list = []; }
  clear() { this.cells.clear(); this.list.length = 0; }
  /** x i z to środek w metrach świata, yaw obrót, wide i deep skala wzdłuż i w poprzek, tall skala w górę. */
  #body(kind, x, z, yaw, wide, deep, tall) {
    const cos = Math.cos(yaw), sin = Math.sin(yaw), form = shape(kind, tall);
    return { kind, x, z, cos, sin, far: form.far * Math.max(wide, deep), boxes: form.map(level => level.map(([cx, cz, hx, hz]) => ({ x: x + cx * wide * cos + cz * deep * sin, z: z - cx * wide * sin + cz * deep * cos, half: [hx * wide, hz * deep] }))) };
  }
  add(kind, x, z, yaw = 0, wide = 1, deep = wide, tall = wide) {
    const o = this.#body(kind, x, z, yaw, wide, deep, tall); if (!o.far) return o; this.list.push(o);
    for (let c = Math.floor((x - o.far) / CELL); c <= Math.floor((x + o.far) / CELL); c++) { const cell = this.cells.get(c); if (cell) cell.push(o); else this.cells.set(c, [o]); }
    return o;
  }
  /** Pierwsza rzecz, na którą trafiłby ten przedmiot, albo null. gap: wolne miejsce, które ma zostać dookoła, trunks: to samo między pniami drzew. */
  hit(kind, x, z, yaw = 0, wide = 1, deep = wide, tall = wide, gap = 0.12, trunks = 0) {
    const o = this.#body(kind, x, z, yaw, wide, deep, tall), leafy = LEAFY.has(kind), chain = CHAIN[kind];
    for (let c = Math.floor((x - o.far - gap) / CELL); c <= Math.floor((x + o.far + gap) / CELL); c++) for (const q of this.cells.get(c) ?? []) {
      const wood = leafy && LEAFY.has(q.kind), room = wood ? trunks : gap; if ((chain && CHAIN[q.kind] === chain) || Math.hypot(q.x - x, q.z - z) > q.far + o.far + room) continue;
      // Gałęzie drzew mogą się splatać, więc między drzewami liczy się tylko dół.
      for (let k = 0; k < (wood ? 1 : LEVELS.length); k++) for (const a of o.boxes[k]) for (const b of q.boxes[k]) if (touch(a.x, a.z, a.half, o.cos, o.sin, b.x, b.z, b.half, q.cos, q.sin, room)) return q;
    }
    return null;
  }
}
