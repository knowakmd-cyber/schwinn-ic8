// Użytkownik demo i kolarz, który za niego jedzie. Zgłasza te same zdarzenia co prawdziwy rower z ../bike.js,
// ale reaguje na trasę i zadania, żeby demo pokazywało prawdziwą rozgrywkę.

import { clamp, dayKey, noise2, rng, shiftWeek, weekKey } from './util.js';
import { awardBadges, bodyOf, newProfile } from './profile.js';
import { getRoute, specFromKey } from './route.js';
import { PLACES, placeSpec } from './miejsca.js';
import { climbSpec } from './gory.js';
import { estimateTime } from './physics.js';
import { enough } from './gotowosc.js';
import { typical } from './opor.js';
import { coach } from './trener.js';

/** Zmyślony rower z demo: ile watów daje opór r przy kadencji c. */
export const demoWatts = (r, c) => { const q = clamp(r, 15, 45); return (3.4 + 0.26 * q) ** 2 * (typical(r) / typical(q)) * (c / 80) ** 1.7; };

export class DemoRider extends EventTarget {
  effort = 0.85;   // ułamek FTP, zmieniany przyciskami na ekranie
  pace = 1;        // ile razy szybciej płynie czas jazdy
  knob = null;     // { r, c }: w kalibracji jedzie z zadanym oporem i kadencją
  #timer = null;
  #power = 0;
  #cadence = 0;

  constructor({ ftp, view = () => null }) {
    super();
    this.ftp = ftp;
    this.view = view; // zwraca bieżący Ride albo null
  }
  #emit(type, detail) { this.dispatchEvent(new CustomEvent(type, { detail })); }

  async connect() {
    this.#emit('status', { state: 'on', text: 'Demo: jedzie za Ciebie komputer' });
    this.#timer = setInterval(() => this.tick(this.view() ? 0.5 * this.pace : 0.5), 500);
  }
  disconnect() {
    clearInterval(this.#timer);
    this.#emit('status', { state: 'off', text: 'Demo zatrzymane' });
  }

  /** Wydzielone, żeby testy mogły jechać szybciej niż w czasie rzeczywistym. */
  tick(dt) {
    const ride = this.view();
    const t = (this.time = (this.time ?? 0) + dt);
    let goal = this.ftp * this.effort, cad = 86;
    if (ride && !ride.finished) {
      const target = ride.target;
      if (target?.watts) { goal = target.watts * (0.94 + 0.1 * this.effort); cad = target.cad ?? 88; if (ride.mode === 'test') goal = Math.min(goal, this.ftp * 1.36 * (this.effort / 0.85)); } // w teście w końcu brakuje sił
      else {
        const grade = ride.route.gradeAt(ride.me.s);
        if (grade > 0.025) { goal *= 1.12; cad = 78; }
        if (grade < -0.025) goal *= 0.7;
        if (ride.chase) goal *= (ride.chase.info.pct / 0.85) * 1.05;
        if (ride.segment?.seg.type === 'sprint') { goal = this.ftp * 1.75; cad = 104; }
        if (ride.segment?.seg.type === 'bruk') goal = this.ftp * 1.02;
        if (ride.active?.type === 'radar') { goal = this.ftp * 0.95; cad = 98; }
        if (ride.active?.type === 'mlynek') cad = ride.active.cad + 4;
        if (ride.active?.type === 'kontra') goal = this.ftp * 1.08;
        if (ride.group && ride.segment?.seg.type !== 'sprint') goal = Math.max(ride.group.head.now, ride.group.watts * 0.8) * (this.effort / 0.85) * (ride.group.gap > 4 ? 1.35 : 1.02);
        if (ride.group?.coffee) goal = cad = 0;
      }
    } else if (ride) { goal *= 0.4; cad = 60; }
    else if (this.knob) { cad = this.knob.c; goal = demoWatts(this.knob.r, this.#cadence); }
    const k = 1 - Math.exp(-dt / 1.6);
    this.#power += (goal * (1 + (this.knob && !ride ? 0.01 : 0.05) * noise2(t / 3, 1.5, 5)) - this.#power) * k;
    this.#cadence += (cad + 3 * noise2(t / 4, 8.5, 6) - this.#cadence) * k;
    this.#emit('data', {
      power: Math.round(this.#power), cadence: Math.round(this.#cadence), speed: 0, resistance: null, estimatedResistance: null,
      heartRate: Math.round(clamp(95 + 70 * (this.#power / this.ftp), 90, 185)), time: performance.now(),
    });
  }
}

/** Użytkownik demo: przykładowa historia i od razu otwarte wszystko, żeby było co sprawdzać. */
export function demoProfile(now = new Date()) {
  const p = Object.assign(sampleProfile(now), { demo: true, name: 'Demo', xp: 30500, coins: 20000 }); // poziom 14 otwiera wszystkie krainy i cały garaż
  p.owned.push('j-fiolet'); p.kit.jersey = 'j-fiolet'; // własny kolor, żeby od razu było widać, kto jedzie
  return p;
}

/** Zmyśleni domownicy z demo. Jeżdżą co kilka dni od początku jego historii, każde na swój sposób, więc jest z kim się porównać. */
const HOUSE = [
  { id: 'ania', name: 'Ania', every: 2.6, kg: 60, ftp: 162, jersey: 'j-zolta', snap: 0.95, hills: 14, look: { sex: 'k', hair: 2, tail: 'warkocz', eyes: 1, glasses: false } },
  { id: 'tomek', name: 'Tomek', every: 3.7, kg: 88, ftp: 224, jersey: 'j-zielen', snap: 1.25, hills: 8, look: { hair: 0, beard: 1 } },
];
export function demoCrew(p, now = Date.now()) {
  const start = Math.min(Date.parse(`${p.created}T12:00`), p.team?.since ?? now);
  return HOUSE.map(q => {
    const r = rng(q.id.length * 977 + q.every * 10), x = newProfile({ name: q.name, kg: q.kg, jersey: q.jersey }); Object.assign(x, { ftp: q.ftp, ftpSource: 'test', created: p.created }); Object.assign(x.look, q.look);
    for (let t = start + q.every * 40e6; t < now; t += q.every * 86.4e6 * r.range(0.8, 1.2)) {
      const km = r.range(9, 17), sec = Math.round((km / r.range(23, 28)) * 3600), intensity = r.range(0.7, 0.9), watts = (lo, hi) => Math.round(q.ftp * r.range(lo, hi));
      x.rides.push({ id: Math.round(t), day: dayKey(new Date(t)), mode: 'wolna', name: 'Przejażdżka', sec, km, up: Math.round(km * q.hills * r.range(0.7, 1.3)), intensity, load: (sec / 36) * intensity ** 2, medals: { sprint: r.int(0, 3) }, complete: true, p5: Math.round(watts(2.1, 2.6) * q.snap), p60: Math.round(watts(1.2, 1.45) * q.snap), p300: watts(0.98, 1.1), p1200: watts(0.8, 0.95) });
    }
    return { id: q.id, name: q.name, p: x };
  });
}
/** Czasy domowników do rankingu: prawdziwe ulice, dwa podjazdy i ostatnie trasy użytkownika demo. */
const paces = new Map();
export function withTimes(crew, p) {
  const mine = Object.entries(p.routes).filter(([, r]) => r.best).sort((a, b) => (a[1].last < b[1].last ? 1 : -1)).slice(0, 4).map(([key]) => specFromKey(key));
  for (const x of crew.filter(q => !q.me)) {
    const time = (spec, part) => { const r = getRoute(spec), key = `${x.id}/${r.key}`; if (!paces.has(key)) paces.set(key, estimateTime(r, x.p.ftp * part, bodyOf(x.p))); return paces.get(key); }, last = x.p.rides.at(-1)?.day ?? x.p.created;
    for (const spec of [...Object.keys(PLACES).map(placeSpec), ...mine]) { const r = getRoute(spec); x.p.routes[r.key] = { name: r.name, count: 1, best: time(spec, 0.74), last, day: last }; }
    for (const id of ['gliczarow', 'rownica']) x.p.climbs[id] = { at: {}, sec: {}, best: { 100: time(climbSpec(id, 100), 0.86) }, done: { 100: 1 } };
  }
  return crew;
}

/** Zmyślona historia: dziesięć tygodni jazdy, żeby wykresy i odznaki miały co pokazać. */
export function sampleProfile(now = new Date()) {
  const p = newProfile({ name: '', kg: 78, goal: 3 }), r = rng(4711), week = weekKey(now);
  const names = ['Dolina Rudego Lisa', 'Hala Orlich Piór', 'Klify Dziewiątej Fali', 'Łąki Siedmiu Wiatraków', 'Szlak Białej Sowy', 'Zatoka Dwóch Kotwic'];
  Object.assign(p, { ftp: 186, ftpSource: 'test', firstFtp: 158, coins: 240, xp: 9300, created: shiftWeek(week, -10) });
  p.ftpHistory = [[-10, 158, 'test'], [-7, 166, 'jazda'], [-4, 175, 'test'], [-1, 186, 'test']].map(([w, ftp, source]) => ({ day: shiftWeek(week, w), ftp, source }));
  p.ftpDate = p.ftpHistory.at(-1).day; p.heart = { max: 186, day: p.ftpDate };
  for (let w = -10; w <= 0; w++) {
    // W bieżącym tygodniu jedna jazda w poniedziałek, o ile już minął.
    const n = w === 0 ? (dayKey(now) > week ? 1 : 0) : w === -6 ? 2 : r.int(3, 4), form = 158 + (w + 10) * 2.9;
    if (n >= 3) p.weeksDone[shiftWeek(week, w)] = true;
    for (let i = 0; i < n; i++) {
      const [y, m, d] = shiftWeek(week, w).split('-').map(Number), date = new Date(y, m - 1, d + i * 2, 18), day = dayKey(date);
      const sec = Math.round(r.range(16, 42) * 60), avg = Math.round(form * r.range(0.66, 0.84)), np = Math.round(avg * 1.05), hr = Math.round(r.range(136, 150)), intensity = np / form, k = r.int(0, 5);
      const ride = { id: date.getTime(), day, mode: ['wolna', 'wolna', 'wyscig', 'trening'][r.int(0, 3)], route: `pokaz${k}`, name: names[k], biome: ['laki', 'tatry', 'wybrzeze'][k % 3], sec, km: sec / 3600 * r.range(24, 29), up: r.int(40, 260), kj: Math.round(avg * sec / 1000), avg, np, max: Math.round(form * 2.4), hr, eff: (form / 158) * r.range(0.92, 0.97), intensity, load: sec / 36 * intensity ** 2, flow: r.int(200, 700), place: null, medals: { sprint: r.int(0, 2), zajac: r.int(0, 1) }, complete: true, newRoute: i === 0,
        p5: Math.round(form * r.range(2.1, 2.7)), p60: Math.round(form * r.range(1.2, 1.5)), p300: Math.round(form * r.range(0.98, 1.1)), p1200: Math.round(form * r.range(0.8, 0.95)) };
      if (ride.mode === 'wyscig') { ride.place = r.int(1, 7); p.totals.races++; if (ride.place === 1) p.totals.wins++; if (ride.place <= 3) p.totals.podiums++; }
      p.rides.push(ride);
      for (const s of [5, 60, 300, 1200]) if (ride[`p${s}`] > (p.bests[s]?.v ?? 0)) p.bests[s] = { v: ride[`p${s}`], day };
      p.totals.km += ride.km; p.totals.up += ride.up; p.totals.sec += sec; p.totals.flow += ride.flow; p.totals.gold.sprint += r.int(0, 1); p.totals.gold.zajac += r.int(0, 1);
      p.biomes[ride.biome] = (p.biomes[ride.biome] ?? 0) + 1;
    }
  }
  // Trening z zapisanym stopniem i trafieniem, żeby trenerka miała co oceniać.
  p.rides.filter(q => q.mode === 'trening').forEach((q, i) => { q.workout = ['baza@4', 'prog@2', 'kadencja@3', 'vo2@2', 'tempo@3'][i % 5]; q.accuracy = [0.94, 0.86, 0.91, 0.78, 0.88][i % 5]; });
  const c = coach(p);
  Object.assign(c, { met: true, goal: 'moc', minutes: 45, weeks: 9, done: 11, stars: 17, n: 40, skill: { baza: 5, kadencja: 4, tempo: 4, podjazdy: 2, prog: 5, vo2: 3, sprinty: 3 }, cycle: { week: shiftWeek(week, -1), ftp: 183 } });
  for (let w = -10; w < 0; w++) {
    const key = shiftWeek(week, w), list = p.rides.filter(q => q.day >= key && q.day < shiftWeek(key, 1));
    c.log.push({ week: key, planned: 3, done: Math.min(3, list.length), rides: list.length, min: Math.round(list.reduce((a, q) => a + q.sec / 60, 0)), load: Math.round(list.reduce((a, q) => a + q.load, 0)), ftp: p.ftpHistory.filter(f => f.day <= key).at(-1).ftp });
  }
  for (const [i, id] of ['ratusz', 'grunwaldzki', 'krasnale', 'eiffel', 'triumf', 'pagoda'].entries()) p.postcards[id] = shiftWeek(week, i - 6);
  p.owned.push('j-blekit', 'r-turkus', 'c-karbon', 'c-kola35', 'c-op28', 'c-jastrzab', 'c-czarny'); p.wish = 'c-kola50';
  awardBadges(p, week); // odznaki za tę historię są już zdobyte, więc po pierwszej jeździe w demo wpadają tylko nowe
  Object.assign(p.kit, { jersey: 'j-blekit', bike: 'r-turkus', rama: 'c-karbon', kola: 'c-kola35', opony: 'c-op28', naped: 'c-jastrzab', lancuch: 'c-czarny' });
  // Trochę mniej sił niż zwykle, żeby było widać, jak gra przycina trening.
  p.shape = { at: now.getTime(), source: 'reczne', battery: enough(now) - 8, rest: 54, usual: 52, hrv: { status: 'BALANCED' }, sleep: { sec: 23400, score: null } };
  p.rests = [51, 53, 52, 52].map((v, i) => ({ day: dayKey(new Date(now.getTime() - (4 - i) * 86400e3)), v }));
  p.team = { trip: 'morze', since: now.getTime() - 19 * 86400e3, past: [] };
  p.opor = { points: [15, 25, 35, 45].map(v => ({ r: v, p: demoWatts(v, 80), c: 80 })), day: shiftWeek(week, -1) };
  return p;
}
