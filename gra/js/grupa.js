// Grupa ze stałym tempem: prowadzi ją ktoś dobrany do Twojej mocy, a im dłużej z nią jedziesz, tym gęściej leżą dukaty.
// Same zasady, bez ekranu i grafiki. Grupa nigdy nie ucieka na dobre: gdy zostaniesz, zwalnia, tylko premia przestaje rosnąć.

import { clamp } from './util.js';
import { stepSpeed } from './physics.js';
import { RIVALS, rivalById } from './rivals.js';

/** pct: jaka część FTP wystarcza, żeby jechać w środku grupy. */
export const LEADERS = [
  { id: 'zenek', name: 'Spacer', pct: 0.52, note: 'Da się rozmawiać całymi zdaniami.' },
  { id: 'wiesiek', name: 'Spokojnie', pct: 0.62, note: 'Na długie jazdy i mocną podstawę.' },
  { id: 'bartek', name: 'Równo', pct: 0.72, note: 'Oddech szybszy, nogi jeszcze świeże.' },
  { id: 'leon', name: 'Żwawo', pct: 0.82, note: 'Dla wypoczętych. Trzeba się skupić.' },
];
export const leaderById = id => LEADERS.find(q => q.id === id) ?? LEADERS[1];
export const tempoOf = (ftp, q) => Math.round((ftp * q.pct) / 5) * 5;
/** Minuty w grupie i premia, która od nich obowiązuje. */
export const BONUS = [[0, 1], [2, 1.2], [5, 1.4], [9, 1.6], [14, 1.8], [20, 2], [28, 2.5]];
export const bonusAt = seconds => BONUS.filter(([m]) => seconds >= m * 60).at(-1)[1];
/** Postój na kawę: pierwszy po ośmiu minutach jazdy, następne co kwadrans, najwyżej trzy minuty. */
export const COFFEE = { after: 480, again: 900, sec: 180 };
const COIN = 20;            // co tyle sekund leży dukat, zanim policzy się premia
const GRACE = { behind: 12, ahead: 60 }; // tyle sekund za grupą albo przed nią nic nie kosztuje
const LEFT = -0.95, RIGHT = 0.55, WIDE = 1.95, DEPTH = 13;
/** Miejsca w grupie: metry za prowadzącym i kolumna. W prawej kolumnie jedno czeka na Ciebie. */
const PLACES = [[0, RIGHT], [2.5, LEFT], [2.7, RIGHT], [5.1, LEFT], [7.7, LEFT], [8.1, RIGHT], [10.3, LEFT], [10.7, RIGHT], [DEPTH, LEFT]], MINE = 5.4;
const TALK = ['Trzymamy równo, nikt nie ucieka.', 'Oddychaj spokojnie, tempo jest dobre.', 'Blisko koła jest lżej, naprawdę.', 'Dukaty lubią cierpliwych.', 'Jeszcze jedna prosta i jeszcze jedna.', 'Kto ma ochotę na kawę?', 'Ładnie jedziecie, nie szarpać.'];

export class Group {
  constructor(ride, id) {
    const { random, rider } = ride, info = leaderById(id);
    Object.assign(this, { ride, info, watts: tempoOf(rider.ftp, info), along: 0, total: 0, out: 0, bonus: 1, best: 1, coins: 0, inside: true, coffee: null, ready: COFFEE.after, nextCoin: COIN, talkAt: 40, swapAt: 30, age: 0 });
    const cast = [rivalById(id), ...random.shuffle(RIVALS.filter(r => r.id !== id && !LEADERS.some(q => q.id === r.id))).slice(0, PLACES.length - 1)];
    // Ty zaczynasz na swoim miejscu, a grupa stoi już wokół.
    this.list = cast.map((r, i) => ({ ...r, place: i, s: MINE - PLACES[i][0], v: 0, lane: PLACES[i][1], laneTo: PLACES[i][1], cadence: 0, crank: random() * 6, draft: 0, phase: random() * 100, power: 100, now: 100 }));
    [this.head] = this.list;
    this.head.s = MINE;
    ride.me.lane = ride.me.laneTo = RIGHT;
  }
  /** Ile metrów za ostatnim kolarzem jedziesz. Ujemne: w środku albo przed nim. */
  get gap() { return this.head.s - DEPTH - this.ride.me.s; }
  /** Następny próg premii: ile sekund i jaka część drogi do niego. Null, gdy wyżej już się nie da. */
  get next() { const i = BONUS.findIndex(([m]) => m * 60 > this.along); if (i < 0) return null; const [m, bonus] = BONUS[i], from = BONUS[i - 1][0] * 60; return { bonus, left: m * 60 - this.along, share: (this.along - from) / (m * 60 - from) }; }
  get canStop() { const { ride } = this; return !this.coffee && this.ready <= 0 && this.inside && ride.phase === 'jazda' && ride.route.length - ride.me.s > 500; }
  /** Zatrzymuje całą grupę. Premia czeka, a jazda rusza po trzech minutach, po drugim dotknięciu albo gdy po odpoczynku zaczniesz kręcić. */
  stop() { if (this.coffee) return this.#go(); if (!this.canStop) return; this.coffee = { left: COFFEE.sec, rest: 0, legs: 0 }; this.ride.tell('kawa', { on: true }); }
  #go() { this.coffee = null; this.ready = COFFEE.again; this.age = Math.min(this.age, 20); this.swapAt = this.talkAt = 40; this.ride.tell('kawa', { on: false }); }

  /** Pas, na którym jedziesz: własne miejsce w szyku, a przy przesuwaniu się obok grupy prawa krawędź. */
  laneFor(me) { const at = this.head.s - MINE; return Math.abs(me.s - at) < 1.5 || me.s < this.head.s - DEPTH - 2.5 || me.s > this.head.s + 2.5 ? RIGHT : WIDE; }
  /** W środku grupy koła niosą się nawzajem: drobne różnice mocy nie wyrzucają od razu z szyku. */
  hold(me, dt) {
    if (this.coffee) return Math.max(0, Math.min(me.v, this.head.v + 0.3));
    const share = me.power / Math.max(this.head.now, 1), { v } = this.head;
    if (!this.inside || this.ride.phase !== 'jazda' || share < 0.72 || share > 1.35) return me.v;
    const want = v + clamp((this.head.s - MINE - me.s) * 0.16, -0.7, 0.7);
    return me.v + clamp(want - me.v, -1.2, 1.2) * Math.min(1, dt * 0.9);
  }

  /** paused: stoisz, bo nie kręcisz. Grupa jedzie dalej i czeka kawałek przed Tobą. */
  step(dt, paused) {
    const { ride, head } = this, { me, route, rider, random } = ride, live = ride.phase === 'jazda' || ride.phase === 'meta';
    if (!live) return;
    this.age += dt;
    const grade = route.gradeAt(head.s), up = grade > 0.025 ? 1.1 : grade < -0.02 ? 0.8 : 1, ease = this.coffee ? 0 : clamp(1 - (this.gap - 25) / 130, 0, 1);
    const watts = this.watts * up * clamp(0.75 + this.age / 180, 0, 1) * ease;
    head.v = ease < 0.12 ? Math.max(0, head.v - 1.5 * dt) : stepSpeed(head.v, watts, grade, dt, { mass: rider.base, draft: 0.2, crr: route.crrAt(head.s) });
    head.s = Math.min(head.s + head.v * dt, route.end - 380);
    if (this.age > this.swapAt && head.v > 4) {
      // Ktoś z lewej kolumny wychodzi na przód lewą stroną.
      this.swapAt = this.age + random.range(24, 46);
      const col = this.list.filter(r => PLACES[r.place][1] === LEFT).sort((a, b) => a.place - b.place), i = random.int(1, col.length - 1), a = col[i], b = col[i - 1];
      [a.place, b.place] = [b.place, a.place];
    }
    for (const r of this.list) {
      const [back, col] = PLACES[r.place];
      if (r !== head) {
        const goal = head.s - back + 0.3 * Math.sin(this.age * 0.21 + r.phase), miss = goal - r.s;
        r.v = Math.max(0, head.v + clamp(miss * 0.45, -1.1, 1.1) * Math.min(1, head.v / 2));
        r.s += r.v * dt;
        r.laneTo = col === LEFT && miss > 1.2 ? -2.1 : col + 0.1 * Math.sin(this.age * 0.17 + r.phase * 2);
      }
      r.lane += clamp(r.laneTo - r.lane, -0.8 * dt, 0.8 * dt);
      r.grade = route.gradeAt(r.s); r.power = this.watts; r.now = watts; r.draft = r === head ? 0 : 0.25;
      const cad = r.v < 0.5 || watts < 40 ? 0 : clamp(87 - r.grade * 240 + 4 * Math.sin(r.phase), 64, 98);
      r.cadence += (cad - r.cadence) * Math.min(1, dt * 2); r.crank += (r.cadence / 60) * Math.PI * 2 * dt;
    }
    if (ride.phase !== 'jazda') return;
    this.#count(dt, paused);
    if (this.coffee) this.#coffee(dt); else if (this.age > this.talkAt && !paused) { this.talkAt = this.age + random.range(65, 110); ride.tell('pogawedka', { ...(random() < 0.45 ? head : random.pick(this.list)), ...(random() < 0.5 ? { quips: TALK } : {}) }); }
  }

  #count(dt, paused) {
    const { ride, head } = this, { me } = ride, was = this.inside;
    this.inside = me.s > head.s - DEPTH - 12 && me.s < head.s + 14;
    if (this.coffee) return;
    if (!paused && this.ready > 0) { this.ready -= dt; if (this.ready <= 0) ride.tell('kawa', { ready: true }); }
    if (this.inside && !paused) {
      this.out = 0; this.along += dt; this.total += dt;
      this.nextCoin -= dt * this.bonus;
      if (this.nextCoin <= 0) { this.nextCoin += COIN; ride.trail.push({ s: me.s + Math.max(16, me.v * 3), left: 9 }); }
    } else {
      this.out += dt;
      if (this.out > (me.s > head.s ? GRACE.ahead : GRACE.behind)) this.along = Math.max(0, this.along - 3 * dt);
    }
    if (was !== this.inside) ride.tell('grupa', { inside: this.inside, ahead: me.s > head.s });
    const bonus = bonusAt(this.along);
    if (bonus !== this.bonus) { const up = bonus > this.bonus; this.bonus = bonus; this.best = Math.max(this.best, bonus); ride.tell('premia', { bonus, up }); }
  }

  #coffee(dt) {
    const c = this.coffee, { ride } = this, before = c.left;
    c.left -= dt;
    if (ride.input.cadence < 20) c.rest += dt;
    c.legs = c.rest > 3 && ride.input.cadence > 40 ? c.legs + dt : 0;
    if (before > 30 && c.left <= 30) ride.tell('kawa', { on: true, last: true });
    if (c.left <= 0 || c.legs > 1.5) this.#go();
  }
  result() { return { leader: this.info.id, along: Math.round(this.total), bonus: this.best, coins: this.coins }; }
}
