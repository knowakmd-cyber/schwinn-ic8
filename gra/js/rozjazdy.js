// Rozjazdy: droga co jakiś czas dzieli się na dwie i kolarz sam wybiera, którędy jedzie.
// Trasa składa się z odcinków. Wybory są zapisane w ziarnie po kropce, na przykład „r4f.LRL”, więc z klucza da się ją odtworzyć.

import { clamp, hash, rng } from './util.js';
import { figures } from './plan.js';
import { steadySpeed } from './physics.js';

/** Odcinek kończy się płasko, żeby obie drogi zaczynały się tak samo. */
const END = 190;
/** Ile metrów przed rozjazdem pojawia się wybór i kiedy się zamyka. */
export const LOOK = 420, LOCK = 90;
export const ROADS = { plaska: 'Płasko', pagorki: 'Pagórki', gory: 'Długi podjazd', serpentyny: 'Serpentyny', scianki: 'Krótkie ścianki' };
/** Odcinki jednej drogi. Trudniejsza kończy się wyżej, niż się zaczęła, bo zjazd jest krótszy niż podjazd. */
function build(kind, meters, steep, r) {
  const out = []; let left = meters, climb = 0;
  const add = (len, grade, type, more) => { len = Math.min(len, left); if (len < 40) return; out.push({ len, grade: clamp(grade, -0.07, 0.092), type, ...more }); left -= len; };
  const flat = (a, b, more) => add(r.range(a, b), r.range(-0.003, 0.005), 'plasko', more), up = (len, a, b, more) => add(len, r.range(a, b) * steep, 'podjazd', { climb: ++climb, ...more });
  add(r.range(270, 330), 0.002, 'plasko');
  if (kind === 'plaska') while (left >= 40) { flat(520, 1100); if (r() < 0.6) flat(350, 700, { turn: 'wije' }); }
  else if (kind === 'pagorki') while (left >= 40) { up(r.range(320, 520), 0.042, 0.06); flat(70, 140); add(r.range(170, 280), -r.range(0.035, 0.045), 'zjazd', r() < 0.5 ? { turn: 'wije' } : {}); flat(80, 200); }
  else if (kind === 'scianki') while (left >= 40) { up(r.range(200, 300), 0.078, 0.094); flat(60, 120); add(r.range(130, 210), -r.range(0.045, 0.06), 'zjazd'); flat(130, 260); }
  else { up(left * r.range(0.68, 0.76), 0.055, 0.07, kind === 'serpentyny' ? { turn: 'zakosy' } : {}); flat(110, 180); add(left * 0.7, -r.range(0.04, 0.052), 'zjazd', { turn: 'wije' }); flat(60, 200); }
  return out;
}
/** Czas przejazdu odcinków przez kolarza, dla którego wyliczono stromość. Służy tylko do porównania dwóch dróg. */
const timeOf = (parts, steep) => { const watts = clamp((steep - 0.5) / 0.17, 1.2, 4) * 75 * 0.72; return parts.reduce((a, p) => a + p.len / Math.min(steadySpeed(watts, p.grade, { mass: 84 }), 13), 0); };
const NAMES = {
  plaska: ['Dolina Młynów', 'Trakt Kupiecki', 'Stara Linia Kolejowa', 'Spokojna Dolina', 'Droga Listonosza', 'Dolina Echa', 'Wiatr w Plecy', 'Dolina Cieni'],
  pagorki: ['Garby Olbrzyma', 'Falujące Wzgórza', 'Siedem Pagórków', 'Droga w Kratkę', 'Wzgórza Pasterzy', 'Końskie Grzbiety'],
  gory: ['Wilcza Przełęcz', 'Sokola Przełęcz', 'Przełęcz Trzech Wiatrów', 'Przełęcz Zimnych Rąk', 'Dach Świata', 'Schody do Chmur'],
  serpentyny: ['Zakosy Kozicy', 'Wężowa Droga', 'Siedem Agrafek', 'Korkociąg', 'Kręte Schody', 'Ślimacza Skarpa'],
  scianki: ['Zębate Wzgórza', 'Droga na Skróty', 'Ściany Młynarza', 'Grzebień Smoka', 'Zęby Rekina', 'Krótka Rozmowa'],
};

export const splitSeed = seed => { const [base, way = ''] = seed.split('.'); return { base, way }; };
const other = side => (side === 'L' ? 'R' : 'L');
/** Po której stronie jest trudniejsza droga. */
const hardSide = (base, no) => (rng(hash(`${base}/${no}/strona`))() < 0.5 ? 'L' : 'R');
/** Bez wyboru jedzie się łatwiejszą drogą. */
export const easyWay = (base, n) => Array.from({ length: n }, (_, i) => other(hardSide(base, i + 1))).join('');

function roadOf(base, no, hard, unit, steep) {
  // Rodzaje trudnych dróg idą po kolei z potasowanej talii, więc dwa razy z rzędu nie trafia się taki sam.
  const deck = rng(hash(`${base}/talia`)).shuffle(['gory', 'serpentyny', 'scianki', 'pagorki']), kind = hard ? deck[no % 4] : 'plaska', type = ROADS[kind], end = { len: END, grade: 0, type: 'plasko' };
  const make = meters => { const r = rng(hash(`${base}/${no}/${kind}`)); return [...(no ? build(kind, meters - END, steep, r) : figures(kind, meters - END, steep, r)), end]; };
  // Trudna droga jest krótsza, tak żeby obie trwały podobnie długo.
  let meters = unit, parts = make(meters); if (hard) for (let i = 0, goal = (unit / 1000) * timeOf([{ len: 1000, grade: 0.001 }], steep); i < 4; i++) { meters = clamp(meters * (goal / timeOf(parts, steep)), 700, unit); parts = make(meters); }
  const len = parts.reduce((a, p) => a + p.len, 0), up = Math.round(parts.reduce((a, p) => a + Math.max(0, p.grade) * p.len, 0)), names = rng(hash(`${base}/${kind}`)).shuffle(NAMES[kind]);
  return { kind, type, hard, parts, len, up, name: names[no % names.length], prize: hard ? 8 + Math.min(12, Math.round(up / 10)) : 4 };
}

/** Rozkłada trasę na odcinki: { parts, legs, forks, length }. */
export function forkPlan(spec) {
  const { base, way } = splitSeed(spec.seed), unit = spec.km * 1000, parts = [], legs = [], forks = []; let s = 0;
  const add = road => { const k = legs.length * 100; for (const p of road.parts) parts.push(p.climb ? { ...p, climb: k + p.climb } : { ...p }); legs.push({ ...road, s0: s }); s += road.len; };
  add(roadOf(base, 0, false, unit * 0.8, spec.steep));
  [...way].forEach((side, i) => { const no = i + 1, up = hardSide(base, no), arms = { [up]: roadOf(base, no, true, unit, spec.steep), [other(up)]: roadOf(base, no, false, unit, spec.steep) }; forks.push({ s, no, side, arms }); add(arms[side]); });
  return { parts, legs, forks, length: Math.round(s) };
}
/** Ta sama trasa, ale z inną drogą na rozjeździe numer no. */
export function turned(spec, no, side) { const { base, way } = splitSeed(spec.seed); return { ...spec, seed: `${base}.${way.slice(0, no - 1)}${side}${way.slice(no)}` }; }

// ---------- w czasie jazdy ----------
export class Crossroads {
  /** auto: komputer wybiera sam, w pokazie i w testach. */
  constructor(ride, { auto = false } = {}) { Object.assign(this, { ride, auto, next: 0, open: false, picked: null, wait: 0, due: 0, paid: 0, taken: [] }); }
  get fork() { return this.ride.route.forks[this.next] ?? null; }
  /** Ile metrów zostało do rozjazdu. */
  get left() { const { fork } = this; return fork ? fork.s - this.ride.me.s : Infinity; }
  step(dt) {
    const f = this.fork, { left, ride } = this; if (!f) return;
    if (!this.open && !this.shut && left < LOOK) { this.open = true; this.picked = null; this.wait = 4; ride.tell('rozjazd', f); }
    if (this.open && this.auto && !this.picked && (this.wait -= dt) < 0) this.pick(f.arms.L.hard === (this.next % 2 === 0) ? 'L' : 'R');
    if (this.open && left < LOCK) { this.open = false; this.shut = true; ride.tell('wybor', this.fork.arms[this.fork.side]); }
    if (left > 0) return;
    this.pay(); const arm = f.arms[f.side]; this.taken.push(arm); this.due = arm.prize; this.next++; this.shut = false;
  }
  /** Wybór drogi: L w lewo, R w prawo. Do zamknięcia można zmienić zdanie. */
  pick(side) {
    const f = this.fork; if (!this.open || !f?.arms[side]) return false;
    this.picked = side; if (side !== f.side) this.ride.reroute(f, side); this.ride.tell('kierunek', side); return true;
  }
  /** Nagroda czeka na końcu wybranej drogi: na następnym rozjeździe albo na mecie. */
  pay() { if (!this.due) return; this.ride.coins += this.due; this.paid += this.due; this.ride.tell('nagroda', { coins: this.due, arm: this.taken.at(-1) }); this.due = 0; }
  result() { return { turns: this.taken.length, hard: this.taken.filter(a => a.hard).length, paid: this.paid, roads: this.taken.map(a => ({ name: a.name, type: a.type, hard: a.hard, up: a.up, km: Math.round(a.len / 100) / 10 })) }; }
}
