// Ucieczka i pościg. Uciekasz peletonowi, który rusza chwilę po Tobie, albo gonisz troje uciekinierów.
// O wyniku decydują nogi: tempo innych jest policzone tak, żeby przy mocy z wybranego poziomu wyszło na styk. Same zasady, bez ekranu i grafiki.

import { clamp, noise2, smooth } from './util.js';
import { BIKE_KG, rolling, steadySpeed, stepSpeed } from './physics.js';
import { RIVALS } from './rivals.js';

export const ROLES = [
  { id: 'ucieczka', name: 'Ucieczka', icon: 'blyskawica', note: 'Ruszasz 40 sekund przed peletonem. Kto pierwszy na mecie?' },
  { id: 'poscig', name: 'Pościg', icon: 'tarcza', note: 'Troje uciekinierów jest przed Tobą. Dogoń ich, zanim dojadą do mety.' },
];
/** pct: przy jakiej części FTP, utrzymanej do mety, wychodzi remis. */
export const EFFORTS = [
  { id: 1, name: 'Spokojnie', pct: 0.7, minutes: 15, coins: 30, xp: 60 },
  { id: 2, name: 'Mocno', pct: 0.83, minutes: 15, coins: 50, xp: 110 },
  { id: 3, name: 'Na całego', pct: 0.94, minutes: 12, coins: 80, xp: 180 },
];
export const effortById = id => EFFORTS.find(q => q.id === id) ?? EFFORTS[0];
export const chaseTitle = ({ role, level }) => `${ROLES.find(q => q.id === role).name}, ${effortById(level).name.toLowerCase()}`;
export const HEAD = 40; // o tyle sekund później rusza peleton

/** Troje uciekinierów: ile metrów mają na starcie i w jakiej części trasy dogania ich ktoś, kto jedzie z mocą poziomu. Pierwszy z czasem opada z sił, więc złapie go też ktoś słabszy. */
const RUNNERS = [[80, 0.16], [190, 0.46], [300, 0.9]];
/** Zrywy peletonu: w jakiej części trasy, przez ile sekund i o ile mocniej. Potem peleton tyle samo odpoczywa. */
const SURGES = [0.24, 0.5, 0.74], SURGE = { sec: 24, more: 0.2, rest: 40, less: 0.12 };
/** Kontratak: gdy wszyscy są złapani za wcześnie, ostatni po chwili rusza jeszcze raz. rest: sekundy spokoju, till: do jakiej części trasy, sec i more: jak długo i o ile mocniej od Ciebie. */
const AGAIN = { rest: 30, times: 2, till: 0.8, sec: 14, more: 1.25 };
const INNER = -0.65, OUTER = -1.75, DEPTH = 13, PLACES = [[0, INNER], [2.3, OUTER], [2.8, INNER], [4.9, OUTER], [5.5, INNER], [7.6, OUTER], [8.1, INNER], [10.4, OUTER], [DEPTH, INNER]];
const PACK = { draft: 0.3 }, SLOT = 5; // co tyle metrów zapamiętana jest chwila przejazdu

/** Sekundy z s0 do s1 przy stałej mocy. */
export function timeTo(route, watts, body, s0, s1) {
  let t = 0; for (let s = s0; s < s1; s += 40) t += Math.min(40, s1 - s) / steadySpeed(watts, route.gradeAt(s + 20), { ...body, crr: rolling(route.crrAt(s + 20), body) });
  return t;
}
/** Moc, z którą ten odcinek zajmuje dokładnie tyle sekund. */
export function wattsFor(route, body, s0, s1, sec) {
  let lo = 15, hi = 1200; for (let i = 0; i < 16; i++) { const w = (lo + hi) / 2; if (timeTo(route, w, body, s0, s1) > sec) lo = w; else hi = w; }
  return (lo + hi) / 2;
}

export class Chase {
  constructor(ride, { role, level }) {
    const { route, rider, random } = ride, info = effortById(level), L = route.length;
    Object.assign(this, { ride, role, info, flee: role === 'ucieczka', watts: Math.round((rider.ftp * info.pct) / 5) * 5, clock: 0, gone: false, state: 'ucieka', caught: 0, calm: 0, again: 0, longest: 0, surge: null, surges: [...SURGES], trend: 0, was: null, sampleAt: 0 });
    const own = { mass: rider.base }, mine = s => timeTo(route, this.watts, own, 0, s), cast = random.shuffle(RIVALS).slice(0, this.flee ? PLACES.length : RUNNERS.length);
    // Pierwszy do złapania jest najlżejszy z trójki. Ktoś bardzo ciężki uciekałby na zjazdach i ktoś o włos słabszy nie złapałby nikogo.
    if (!this.flee) cast.unshift(...cast.splice(cast.indexOf(cast.reduce((a, r) => (r.kg < a.kg ? r : a))), 1));
    const put = (r, s, lane, more) => ({ ...r, mass: r.kg + BIKE_KG, s, v: 0, lane, laneTo: lane, cadence: 0, crank: random() * 6, draft: 0, phase: random() * 100, now: 0, ...more });
    if (this.flee) {
      const body = { mass: 78, ...PACK }; this.power = wattsFor(route, body, 0, L, mine(L) - HEAD);
      this.list = cast.map((r, i) => put(r, -7 - PLACES[i][0], PLACES[i][1], { place: i, power: this.power }));
    } else this.list = cast.map((r, i) => { const [ahead, share] = RUNNERS[i], mass = r.kg + BIKE_KG; return put(r, ahead, i % 2 ? -0.5 : 0.5, { share, from: ahead, times: Array.from({ length: Math.floor(ahead / SLOT) + 1 }, (_, j) => (j * SLOT - ahead) / 6), power: wattsFor(route, { mass }, ahead, share * L, mine(share * L)) }); });
    [this.head] = this.list; ride.me.lane = ride.me.laneTo = 0.9;
  }
  /** Kogo teraz gonisz. Null, gdy wszyscy złapani. */
  get prey() { return this.flee ? null : this.list.find(r => !r.caught) ?? null; }
  /** Metry: w ucieczce Twoja przewaga nad peletonem, w pościgu strata do najbliższego uciekiniera. */
  get gap() { const { me } = this.ride; return this.flee ? me.s - this.head.s : (this.prey?.s ?? me.s) - me.s; }
  /** Ta sama różnica w sekundach: ile czasu temu ten z przodu był tam, gdzie teraz jest ten z tyłu. */
  get seconds() { const { me } = this.ride; return this.flee ? (this.gap >= 0 ? this.#since(me, this.head.s) : -this.#since(this.head, me.s)) : this.prey ? this.#since(this.prey, me.s) : 0; }
  #since(r, s) {
    const t = r.times ?? [], x = s / SLOT, i = Math.floor(x); if (i < 0 || !t.length) return this.clock;
    const a = t[Math.min(i, t.length - 1)], b = t[i + 1] ?? this.clock; return Math.max(0, this.clock - a - (b - a) * (x - i));
  }
  #note(r) { const t = (r.times ??= []); while (t.length * SLOT <= r.s) t.push(this.clock); }
  /** Ile sekund zostało do startu peletonu. */
  get wait() { return this.flee ? Math.max(0, HEAD - this.clock) : 0; }

  /** Pas, na którym jedziesz. Przy peletonie bliżej niego, żeby skorzystać z osłony. Undefined: zwykłe zasady jazdy za kimś. */
  laneFor(me) { if (!this.flee) return undefined; return me.s < this.head.s + 4 && me.s > this.head.s - DEPTH - 5 ? 0.42 : 0.95; }

  step(dt) {
    const { ride } = this, { me, route } = ride, L = route.length, live = ride.phase === 'jazda'; if (!live && ride.phase !== 'meta') return;
    if (live) { this.clock += dt; this.#note(me); }
    if (this.flee) this.#pack(dt, live, L); else this.#runners(dt, live, L);
    if (!live) return;
    if (this.flee) this.#note(this.head); else this.list.forEach(r => this.#note(r));
    // Czy różnica rośnie, czy maleje: porównanie co cztery sekundy.
    if (this.clock >= this.sampleAt) { const now = this.seconds; this.trend = this.was === null ? 0 : now - this.was; this.was = now; this.sampleAt = this.clock + 4; }
  }

  #pack(dt, live, L) {
    const { ride, head } = this, { me, route } = ride;
    if (live && !this.gone && this.clock >= HEAD) { this.gone = true; ride.tell('pogon', { type: 'start', seconds: this.seconds }); }
    const progress = clamp(head.s / L, 0, 1), end = 1 - smooth(0.6, 0.85, progress), sec = this.seconds;
    if (live && this.surges.length && progress > this.surges[0]) { this.surges.shift(); if (this.state === 'ucieka') { this.surge = { t: 0 }; ride.tell('pogon', { type: 'zryw' }); } }
    let k = 1 + 0.05 * noise2(this.clock / 30, 3.5, head.phase | 0);
    if (this.surge) { const s = this.surge; s.t += dt; k += s.t < SURGE.sec ? SURGE.more : -SURGE.less; if (s.t > SURGE.sec + SURGE.rest) this.surge = null; }
    // Daleko od końca peleton trochę czeka albo trochę goni, żeby było o co walczyć. W końcówce liczą się tylko nogi.
    if (this.state === 'ucieka') k += end * (0.05 * smooth(HEAD * 1.2, HEAD * 2, sec) - 0.05 * (1 - smooth(4, 12, sec))); else k -= 0.1 + 0.16 * end * smooth(4, 15, -sec);
    const grade = route.gradeAt(head.s), watts = !this.gone ? 0 : live ? this.power * k * (grade > 0.025 ? 1.05 : grade < -0.02 ? 0.9 : 1) : this.power * 0.6;
    head.v = this.gone ? stepSpeed(head.v, watts, grade, dt, { mass: 78, ...PACK, crr: route.crrAt(head.s) }) : 0; head.s = Math.min(head.s + head.v * dt, route.end - 380);
    for (const r of this.list) {
      const [back, col] = PLACES[r.place];
      if (r !== head) { const miss = head.s - back + 0.3 * Math.sin(this.clock * 0.21 + r.phase) - r.s; r.v = this.gone ? Math.max(0, head.v + clamp(miss * 0.45, -1.1, 1.1) * Math.min(1, head.v / 2)) : 0; r.s += r.v * dt; r.draft = 0.25; }
      r.laneTo = col + 0.1 * Math.sin(this.clock * 0.17 + r.phase * 2); this.#legs(r, watts, dt);
    }
    if (!live) return;
    this.longest = Math.max(this.longest, sec);
    if (this.state === 'ucieka' && this.gap < 0) { this.state = 'zlapany'; this.caught++; this.surge = null; ride.tell('pogon', { type: 'zlapany', left: L - me.s }); }
    else if (this.state === 'zlapany' && this.gap > 18) { this.state = 'ucieka'; ride.tell('pogon', { type: 'znowu' }); }
  }

  #runners(dt, live, L) {
    const { ride } = this, { me, route } = ride, last = this.list.at(-1);
    this.calm = this.prey ? 0 : this.calm + dt;
    if (live && this.calm > AGAIN.rest && this.again < AGAIN.times && me.s < L * AGAIN.till) {
      this.again++; this.caught--; this.was = null; Object.assign(last, { caught: false, slip: true, attack: { left: AGAIN.sec, watts: Math.max(me.power, this.watts) * AGAIN.more * (last.mass / ride.rider.base) ** 0.72 }, from: 60, laneTo: -0.4, v: Math.max(last.v, me.v + 1.6) });
      ride.tell('pogon', { type: 'kontra', rider: last });
    }
    for (const r of this.list) {
      if (r === last && live && !this.prey) {
        // Ostatni złapany siada na kole i czeka na okazję.
        r.v = Math.max(0, r.v + clamp(me.v + clamp((me.s - 7 - r.s) * 0.3, -1.5, 1.5) - r.v, -2 * dt, 2 * dt)); r.s += r.v * dt; r.laneTo = -0.5; this.#legs(r, me.power, dt); continue;
      }
      const grade = route.gradeAt(r.s), progress = clamp(r.s / L, 0, 1), sec = r.s > me.s ? this.#since(r, me.s) : 0;
      // Kto widzi Cię za plecami dużo za wcześnie, ten broni się jeszcze chwilę.
      let k = 1 + 0.05 * noise2(this.clock / 26, 1.5, r.phase | 0) + (r.caught ? -0.3 : 0.05 * (1 - smooth(3, 9, sec)) * (1 - smooth(r.share - 0.27, r.share - 0.12, progress)));
      if (r === this.list[0] && !r.caught) k -= 0.14 * smooth(r.share, r.share + 0.35, progress);
      if (!live) k = 0.6;
      if (r.attack && (r.attack.left -= dt) <= 0) r.attack = null;
      const watts = r.attack ? r.attack.watts : this.clock > 0 ? r.power * k * (grade > 0.025 ? 1.05 : grade < -0.02 ? 0.88 : 1) : 0;
      r.v = stepSpeed(r.v, watts, grade, dt, { mass: r.mass, crr: route.crrAt(r.s) }); r.s = Math.min(r.s + r.v * dt, route.end - 380); this.#legs(r, watts, dt);
      if (r.slip && (r.s > me.s + 2 || !r.attack)) r.slip = false; // rusza zza pleców, więc najpierw musi Cię minąć
      if (live && !r.caught && !r.slip && me.s > r.s + 0.5) { r.caught = true; r.attack = null; this.caught++; r.laneTo = -1.6; this.was = null; ride.tell('pogon', { type: 'mam', rider: r, n: this.caught, of: this.list.length }); }
    }
  }
  #legs(r, watts, dt) {
    r.lane += clamp(r.laneTo - r.lane, -0.8 * dt, 0.8 * dt); r.grade = this.ride.route.gradeAt(r.s); r.now = watts;
    const cad = r.v < 0.5 || watts < 40 ? 0 : clamp(89 - r.grade * 240 + 4 * Math.sin(r.phase), 64, 102); r.cadence += (cad - r.cadence) * Math.min(1, dt * 2); r.crank += (r.cadence / 60) * Math.PI * 2 * dt;
  }

  /** Udało się: peleton jest za Tobą na mecie albo nikt już nie ucieka. */
  get won() { return this.flee ? this.gap > 0 : !this.prey; }
  result() { return { role: this.role, level: this.info.id, won: this.won, caught: this.caught, of: this.list.length, gap: Math.round(this.seconds), longest: Math.round(this.longest) }; }
}

/** Nagroda: pełna za wygraną, w pościgu część za każdą złapaną osobę. Pierwsza wygrana na danym poziomie liczy się podwójnie. */
export function noteChase(p, c) {
  const key = `${c.role}/${c.level}`, was = p.chases[key] ?? { n: 0, won: 0, best: 0 }, { coins, xp } = effortById(c.level), best = c.role === 'ucieczka' ? c.longest : c.caught, first = c.won && !was.won;
  const share = c.won ? (first ? 2 : 1) : c.role === 'poscig' ? (c.caught / c.of) * 0.6 : 0.2;
  p.chases[key] = { n: was.n + 1, won: was.won + (c.won ? 1 : 0), best: Math.max(was.best, best) };
  return { ...c, first, coins: Math.round((coins * share) / 5) * 5, xp: Math.round((xp * share) / 5) * 5 };
}
export const chasesWon = p => Object.values(p.chases).reduce((a, c) => a + c.won, 0);
