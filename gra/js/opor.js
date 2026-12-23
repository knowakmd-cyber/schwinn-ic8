// Opór w skali konsoli roweru. IC8 nie wysyła liczby z pokrętła, więc gra uczy się jej z kalibracji:
// przy znanym oporze mierzy moc i kadencję, a potem odwraca tę zależność.

import { clamp } from './util.js';

const CAD = 80;                 // kadencja, do której sprowadzamy pomiary
const EXPONENT = 1.6;           // jak moc rośnie z kadencją, dopóki kalibracja nie zmierzy tego sama
const SAME = 1.5;               // pomiary bliższe niż tyle to ten sam opór

/** Kolejne ustawienia w kalibracji. fast: ten sam opór, szybsze nogi. */
export const PLAN = [{ r: 15 }, { r: 25 }, { r: 35 }, { r: 35, fast: true }, { r: 45 }, { r: 55 }];

/** Grupuje pomiary z tym samym oporem. */
function groups(points) {
  const out = [];
  for (const q of [...points].sort((a, b) => a.r - b.r)) {
    const last = out.at(-1);
    if (last && q.r - last[0].r <= SAME) last.push(q); else out.push([q]);
  }
  return out;
}

export class Resistance {
  /** points: [{ r: liczba z konsoli, p: waty, c: kadencja }] */
  constructor(points) {
    this.points = points;
    const sets = groups(points);
    let up = 0, down = 0;
    for (const set of sets) for (const a of set) for (const b of set) {
      const dc = Math.log(b.c / a.c);
      if (dc > 0.08) { up += Math.log(b.p / a.p) * dc; down += dc * dc; }
    }
    this.k = down ? clamp(up / down, 1, 2.4) : EXPONENT;
    // Pierwiastek z mocy rośnie z oporem prawie liniowo, więc dobrze znosi odczyt między punktami i poza nimi.
    const nodes = sets.map(set => ({ r: mean(set.map(q => q.r)), y: mean(set.map(q => Math.sqrt(this.#flat(q.p, q.c)))), n: 1 }));
    // Większy opór nie może dawać mniejszej mocy: sprzeczne sąsiednie punkty łączą się w jeden.
    for (let i = 1; i < nodes.length;) {
      const a = nodes[i - 1], b = nodes[i];
      if (b.y > a.y + 0.02) { i++; continue; }
      const n = a.n + b.n;
      nodes.splice(i - 1, 2, { r: (a.r * a.n + b.r * b.n) / n, y: (a.y * a.n + b.y * b.n) / n, n });
      i = Math.max(1, i - 1);
    }
    this.nodes = nodes;
  }
  #flat(p, c) { return p * (CAD / c) ** this.k; }

  /** Gotowa, gdy są co najmniej trzy różne poziomy oporu. */
  static from(points) {
    if (!points || groups(points).length < 3) return null;
    const m = new Resistance(points);
    return m.nodes.length > 1 ? m : null;
  }

  #segment(value, key) { const { nodes } = this; let i = 1; while (i < nodes.length - 1 && value > nodes[i][key]) i++; return [nodes[i - 1], nodes[i]]; }

  /** Opór odczytany z mocy i kadencji albo null, gdy nie da się go określić. */
  read(power, cadence) {
    if (!(power > 0) || !(cadence >= 30)) return null;
    const y = Math.sqrt(this.#flat(power, cadence)), [a, b] = this.#segment(y, 'y');
    return clamp(a.r + ((y - a.y) / (b.y - a.y)) * (b.r - a.r), 0, 100);
  }
  /** Ile watów da ten opór przy tej kadencji. */
  watts(r, cadence = CAD) {
    const [a, b] = this.#segment(r, 'r'), y = Math.max(0, a.y + ((r - a.r) / (b.r - a.r)) * (b.y - a.y));
    return y * y * (cadence / CAD) ** this.k;
  }
  /** Jaki opór ustawić, żeby przy tej kadencji wyszły zadane waty. */
  need(watts, cadence = CAD) { return Math.round(this.read(watts, cadence)); }
  /** Opór, przy którym teren czuć w nogach: ciężej i wolniej pod górę, lżej z góry. */
  terrain(ftp, grade) {
    const share = 0.72 + (grade > 0 ? Math.min(grade, 0.08) * 3.2 : Math.max(grade, -0.06) * 4);
    return this.need(ftp * share, 86 - clamp(grade, 0, 0.06) * 170);
  }
  /** Średnia różnica między konsolą a odczytem w zmierzonych punktach. */
  get error() { return mean(this.points.map(q => Math.abs(this.read(q.p, q.c) - q.r))); }
}
const mean = list => list.reduce((a, b) => a + b, 0) / list.length;

/** Dodaje pomiar. Nowy zastępuje stary z tym samym oporem i podobną kadencją. */
export const addPoint = (points, q) => [...points.filter(o => Math.abs(o.r - q.r) > SAME || Math.abs(o.c - q.c) > 8), q].slice(-14);

/** Pomiar, z którym nowy się kłóci: większy opór, a moc nie większa. */
export function conflict(points, q) {
  const flat = o => o.p * (CAD / o.c) ** EXPONENT;
  return points.find(o => Math.abs(o.r - q.r) >= 3 && (o.r > q.r ? flat(o) <= flat(q) : flat(o) >= flat(q))) ?? null;
}

/** Czeka na równe kręcenie i podaje średnią. push() zwraca { share, hint, point }. */
export class Steady {
  static SETTLE = 3;            // tyle sekund rower dochodzi do nowej mocy
  static SEC = 8;
  constructor() { this.list = []; this.start = null; }
  push({ power, cadence, time }) {
    const t = time / 1000;
    this.start ??= t;
    if (cadence < 50 || power <= 0) { this.list = []; this.from = null; return { share: 0, hint: cadence < 50 ? 'Kręć trochę szybciej, około 80 obrotów' : 'Rower nie podaje mocy. Dokręć odrobinę opór' }; }
    this.from ??= t;
    if (t - this.from < Steady.SETTLE) return { share: 0, hint: 'Dobrze, kręć równo' };
    const avg = this.list.length ? mean(this.list.map(q => q.c)) : cadence;
    // Po pół minuty prób wystarczy mniej równe kręcenie.
    if (Math.abs(cadence - avg) > (t - this.start > 30 ? 14 : 8)) { this.list = []; this.from = t - Steady.SETTLE; return { share: 0, hint: 'Trochę równiej, liczę od nowa' }; }
    this.list.push({ t, p: power, c: cadence });
    const share = clamp((t - this.list[0].t) / Steady.SEC, 0, 1);
    if (share < 1 || this.list.length < 4) return { share, hint: 'Dobrze, kręć równo' };
    return { share: 1, hint: '', point: { p: Math.round(mean(this.list.map(q => q.p)) * 10) / 10, c: Math.round(mean(this.list.map(q => q.c)) * 10) / 10 } };
  }
}
