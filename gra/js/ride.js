// Jeden przejazd: fizyka, rywale, zadania na trasie, rytm i zbieranie wyniku.
// Nie zna ekranu ani grafiki. Zmiany zgłasza przez on(typ, dane).

import { clamp, hash, rng, noise2 } from './util.js';
import { stepSpeed, steadySpeed, estimateTime, rolling, BIKE_KG } from './physics.js';
import { RIVALS, bunch, raidPlan, styleFactor } from './rivals.js';
import { LANDMARKS } from './miasta.js';
import { isKey, stepName } from './training.js';
import { Group } from './grupa.js';
import { Course } from './tor.js';
import { Crossroads } from './rozjazdy.js';
import { PRIZE, Pacer, STEP } from './duchy.js';
import { Midnight } from './sezon.js';
import { Chase } from './pogon.js';

export const MEDALS = ['', 'brąz', 'srebro', 'złoto'];
const medalFor = (value, [b, s, g]) => (value >= g ? 3 : value >= s ? 2 : value >= b ? 1 : 0);
const MEDAL_XP = [10, 30, 50, 80];
const MEDAL_COINS = [0, 5, 10, 20];

export const BOOSTS = {
  wiatr: { name: 'Wiatr w plecy', note: 'mniejszy opór powietrza przez 25 s', sec: 25 },
  piorko: { name: 'Piórko', note: '9 kg mniej przez 40 s', sec: 40 },
  zel: { name: 'Żel', note: 'podwójne punkty przez 60 s', sec: 60 },
};

const DRAFT_NEAR = 0.9, DRAFT_FAR = 9;
/** Atak w wyścigu: ile razy mocniej od Ciebie rusza rywal, najwyżej ile razy FTP i o ile m/s szybciej zaczyna. */
const RAID = [1.15, 1.3, 1.6];
/**
 * Granice, w których krok się liczy, jako ułamek celu. Lekki krok ma szersze, krótki ma większy zapas w górę, a sprint nie ma górnej.
 * W krokach na szybkie nogi (spin) celem są obroty, a nie moc.
 */
const band = st => (st.spin ? [1 - 5 / st.cad, 1 + 10 / st.cad] : st.warm || (st.pct ?? 1) < 0.6 ? [0.75, 1.3] : [0.9, st.pct > 1.4 ? 9 : st.sec <= 30 ? 1.35 : 1.15]);
/** Krótkie przerwy i rozpędy są za krótkie na zmianę oporu, więc się nie liczą. */
const counts = st => isKey(st) || st.sec > 30;
/** Część oceny za odcinki, o które chodzi w treningu. Reszta to rozgrzewka i odpoczynek. */
const KEY_SHARE = 0.7;
/** Dopuszczalna odchyłka w zadaniu „Równe tempo”, w watach. */
const slack = watts => Math.max(10, watts * 0.08);

/** Najwolniejsza jazda pod górę, około 3 km/h. Tyle samo zakłada oblicznik czasu w physics.js. */
const CRAWL = 0.8;

export class Ride {
  /**
   * mode: 'wolna' | 'wyscig' | 'trening' | 'test'
   * rider: { ftp, mass } i to, co daje rower z warsztatu (bikeBody w czesci.js), rivals: wynik lineup(), ghost: [s co 5 sekund], steps: kroki treningu
   * group: id prowadzącego z grupa.js
   * course: { level, seed, auto } toru z przeszkodami, opis w tor.js
   * forks: { auto } na trasie z rozjazdami, opis w rozjazdy.js. Taka trasa zmienia się w czasie jazdy, więc musi być własną kopią
   * gates: czy liczyć kolejność całej stawki na bramach ('final' podwaja punkty), general: { id: sekundy } w klasyfikacji generalnej przed etapem
   * pacers: duchy na sprinty i podjazdy, opis w duchy.js
   * climb: { id, scale } słynnego podjazdu, from: metry, od których zaczyna się ta rata
   * chase: { role, level } ucieczki albo pościgu, opis w pogon.js
   * fest: { year } w jeździe sylwestrowej, opis w sezon.js
   */
  constructor({ mode, route, rider, rivals = [], ghost = null, ghostName = 'Twój rekord', steps = null, best = null, group = null, course = null, forks = null, climb = null, from = 0, gates = false, general = null, pacers = null, fest = null, chase = null }) {
    Object.assign(this, { mode, route, rider: { base: rider.mass, calm: 1, ...rider }, ghost, steps, best, climb, from, general, pacers, fest });
    this.midnight = fest ? new Midnight() : null;
    this.listeners = {};
    this.random = rng(hash(`${route.key}/${Date.now()}`));
    this.input = { power: 0, cadence: 0, heartRate: null };
    this.me = { id: 'ja', me: true, s: from, v: 0, lane: 1.1, laneTo: 1.1, power: 0, cadence: 0, draft: 0, crank: 0, lap: 0 };
    this.phase = 'gotowosc'; // gotowosc, odliczanie, jazda, meta
    this.time = 0;           // czas od startu
    this.moving = 0;         // czas z ruchem
    this.countdown = mode === 'wyscig' ? 8 : 0;
    this.idle = 0;
    this.xp = 0; this.coins = 0;
    this.flow = 0; this.flowBest = 0;
    this.boost = null; this.pocket = null; this.pocketAge = 0;
    this.active = null;
    this.trail = [];         // dukaty zostawione przez zająca
    this.samples = [];
    this.sampleSum = { p: 0, c: 0, n: 0, t: 0 };
    this.kj = 0; this.maxPower = 0; this.maxSpeed = 0;
    this.medals = [];
    this.passed = 0;
    this.nextEvent = route.events.filter(e => e.s0 < from + 100).length;
    this.riders = [this.me];
    this.finishers = [];
    this.minute = { sum: 0, buf: [], best: 0 };
    this.stepIndex = -1; this.stepLeft = 0;
    this.ease = 1;           // trener może złagodzić dalsze mocne odcinki
    this.under = 0;          // w teście: sekundy poniżej celu
    this.marks = { key: { t: 0, hit: 0, short: 0, over: 0 }, easy: { t: 0, hit: 0, short: 0, over: 0 } }; // sekundy ocenione, w celu, poniżej i powyżej
    this.parts = [];         // wynik kolejnych serii treningu
    this.plan = [];          // przejechane kroki z celem w watach, do wykresu
    this.told = new Set();
    this.seen = [];          // zabytki minięte na tej trasie
    this.segments = route.segments.filter(g => g.s0 >= from - 1); // układane raz, bo sprawdzamy je w każdym kroku

    this.final = gates === 'final';
    if (gates) this.gates = this.segments.filter(g => g.type !== 'bruk').map(seg => ({ seg, order: [] }));
    if (mode === 'wyscig') { this.#placeRace(rivals); this.raids = raidPlan(route.key, route.length); }
    else if (group) { this.group = new Group(this, group); this.riders.push(...this.group.list); }
    else if (chase) { this.chase = new Chase(this, chase); this.riders.push(...this.chase.list); }
    else if (course) this.course = new Course(this, course); // na torze jedzie się samemu
    else if (mode === 'wolna') this.#placeCompanions();
    if (forks) this.crossroads = new Crossroads(this, forks);
    if (ghost) {
      this.routeGhost = { id: 'duch', ghost: true, name: ghostName, color: 0xf4f1e8, s: 0, v: 0, lane: 0, laneTo: 0, cadence: 85, crank: 0, draft: 0, power: 0 };
    }
    if (steps) this.totalSec = steps.reduce((a, b) => a + b.sec, 0);
  }

  /** Duch, którego teraz widać. Na sprincie i podjeździe duch odcinka zastępuje ducha całej trasy. */
  get ghostRider() { return this.pacer?.rider ?? this.routeGhost ?? null; }

  on(type, fn) { (this.listeners[type] ??= []).push(fn); return this; }
  /** Inna droga na rozjeździe. Kto pojechał za daleko, wraca za plecy, bo tamtej drogi już nie ma. */
  reroute(f, side) {
    this.route.turn(f, side); this.segments = this.route.segments.filter(g => g.s0 >= this.from - 1);
    for (const r of this.riders) if (!r.me && r.s > f.s - 30) Object.assign(r, this.#companion(this.#freshFace(), this.me.s - this.random.range(60, 300)));
    this.#emit('droga', f.s);
  }
  #emit(type, detail) { for (const fn of this.listeners[type] ?? []) fn(detail); }
  /** Zdarzenia z zasad trzymanych w osobnych plikach. */
  tell(type, detail) { this.#emit(type, detail); }

  setInput(data) {
    this.input.power = Math.max(0, Number(data.power) || 0);
    this.input.cadence = Math.max(0, Number(data.cadence) || 0);
    this.input.heartRate = data.heartRate ?? null;
  }

  // Startujesz z ostatniego rzędu: widać całą stawkę i od razu jest kogo gonić.
  #placeRace(rivals) {
    rivals.forEach((r, i) => {
      const row = 3 - Math.floor(i / 3), col = i % 3;
      this.riders.push({
        ...r, s: row * 2.4, v: 0, lane: [1.1, -0.2, -1.5][col], laneTo: [1.1, -0.2, -1.5][col],
        cadence: 0, crank: this.random() * 6, draft: 0, phase: this.random() * 100, now: 0,
      });
    });
  }

  // W swobodnej jeździe zawsze ktoś jest przed Tobą i ktoś za Tobą.
  #placeCompanions() {
    const cast = this.random.shuffle(RIVALS).slice(0, 7);
    cast.forEach((r, i) => {
      const s = this.from + [70, 160, 290, 430, 600, -60, -140][i];
      this.riders.push(this.#companion(r, s));
    });
  }
  #companion(r, s) {
    const total = r.kg + BIKE_KG;
    return {
      ...r, mass: total, s, v: 6, lane: -0.4, laneTo: this.random.range(-1.6, 1.3), cadence: 85, crank: this.random() * 6, draft: 0,
      phase: this.random() * 100, now: 0, passed: s < this.me.s,
      power: this.rider.ftp * this.random.range(0.56, 0.86) * (total / this.rider.base) ** 0.72,
    };
  }

  /** Mnożnik punktów za równą jazdę. */
  get multiplier() { return this.flow >= 90 ? 3 : this.flow >= 45 ? 2 : 1; }
  get finished() { return this.phase === 'meta'; }
  get progress() { return clamp(this.me.s / this.route.length, 0, 1); }

  /** Cel mocy dla bieżącej chwili albo null, gdy jedziesz, jak chcesz. */
  get target() {
    const st = this.steps?.[this.stepIndex];
    if (st) return { watts: this.goalOf(st), cad: st.cad, label: stepName(st), left: this.stepLeft, warm: st.warm, spin: Boolean(st.spin), band: band(st) };
    const a = this.active;
    if (a?.type === 'zajac') return { watts: a.watts, label: 'Zając', left: a.left, band: [0.9, 9] };
    if (a?.type === 'rowno') return { watts: a.watts, label: 'Równe tempo', left: Math.min(a.left, a.sec), band: [1 - slack(a.watts) / a.watts, 1 + slack(a.watts) / a.watts] };
    if (a?.type === 'zrywy' && a.on) return { watts: a.watts, label: `Zryw ${a.n} z 3`, left: a.wait, cad: 100, band: [0.9, 9] };
    return null;
  }

  /** Moc kroku treningu w watach. Złagodzenie dotyczy tylko mocnych odcinków. */
  goalOf(st) { return Math.round(st.watts ?? st.pct * this.rider.ftp * (st.pct > 0.75 ? this.ease : 1)); }

  step(dt) {
    dt = Math.min(dt, 0.1);
    const { me, input } = this;
    const k = 1 - Math.exp(-dt / 0.7);
    me.power += (input.power - me.power) * k;
    me.cadence += (input.cadence - me.cadence) * k;
    if (input.power === 0 && me.power < 1) me.power = 0;
    if (input.cadence === 0 && me.cadence < 1) me.cadence = 0;

    if (this.phase === 'gotowosc') {
      if (input.cadence < 20 && input.power < 15) { me.crank += (me.cadence / 60) * Math.PI * 2 * dt; return; }
      this.phase = this.countdown ? 'odliczanie' : 'jazda';
      this.#emit('faza', this.phase);
    }
    if (this.phase === 'odliczanie') {
      const before = Math.ceil(this.countdown);
      this.countdown -= dt;
      me.crank += (me.cadence / 60) * Math.PI * 2 * dt * 0.4;
      if (Math.ceil(this.countdown) !== before) this.#emit('odliczanie', Math.max(0, Math.ceil(this.countdown)));
      if (this.countdown > 0) return;
      this.phase = 'jazda';
      this.#emit('faza', this.phase);
    }

    const riding = this.phase === 'jazda';
    const pedaling = input.cadence > 0 || input.power > 0;
    this.idle = pedaling ? 0 : this.idle + dt;
    // Zegar wyścigu i pościgu biegnie zawsze, poza nimi postój zatrzymuje czas.
    const paused = riding && this.mode !== 'wyscig' && !this.chase && (this.idle > 3 || Boolean(this.group?.coffee)) && me.v < 0.6;
    this.paused = paused;

    const was = me.s;
    this.#moveMe(dt);
    if (this.course && riding) this.course.step(dt, was);
    if (this.group) this.group.step(dt, paused); else if (this.chase) this.chase.step(dt); else if (!paused) this.#moveOthers(dt);
    if (!riding) return;
    if (!paused) this.time += dt;
    if (me.v > 0.5) this.moving += dt;

    this.#record(dt, paused);
    if (!this.group?.coffee) this.#rhythm(dt);
    this.#boosts(dt);
    if (this.steps) this.#workout(dt, paused);
    this.#tasks(dt);
    if (this.group) this.#collect(dt); else if (!this.chase) this.#overtakes();
    if (this.gates) this.#passGates();
    this.#sights();
    if (this.crossroads) this.crossroads.step(dt);
    const bell = this.midnight?.step(this.route.length - me.s, me.v); if (bell) this.#emit('polnoc', bell);
    if (me.s >= this.route.length && this.phase === 'jazda') this.#finish('meta');
  }

  #moveMe(dt) {
    const { me, route, rider } = this;
    const grade = route.gradeAt(me.s);
    me.grade = grade;
    const wind = this.boost?.type === 'wiatr', feather = this.boost?.type === 'piorko';
    me.draft = this.#draftFor(me);
    const before = me.v;
    me.v = stepSpeed(me.v, me.power, grade, dt, {
      mass: rider.mass - (feather ? 9 : 0), cda: rider.cda, eff: rider.eff, draft: clamp(me.draft + (wind ? 0.35 : 0), 0, 0.6), crr: rolling(route.crrAt(me.s), rider),
    });
    // Kto kręci, ten jedzie: na ściance rower zwalnia do tempa spaceru, ale nie staje.
    if (me.power > 8) me.v = Math.max(me.v, Math.min(CRAWL, before + dt));
    if (this.group) me.v = this.group.hold(me, dt); else if (this.course) me.v = this.course.hold(me, dt);
    me.rough = route.sectorAt(me.s)?.surface ?? null;
    if (this.phase === 'meta') me.v = Math.min(me.v, 9);
    me.s = Math.min(me.s + me.v * dt, route.end - 420);
    me.crank += (me.cadence / 60) * Math.PI * 2 * dt;
    this.maxSpeed = Math.max(this.maxSpeed, me.v);
    // Trzymaj koło: ustaw się za kimś, kto jedzie tuż przed Tobą.
    const own = this.group ?? (this.chase?.flee ? this.chase : null), free = own ? [] : this.riders; // w szyku pas wynika z miejsca
    let to = own ? own.laneFor(me) : this.course ? this.course.lane : 1.1;
    for (const r of free) {
      if (r === me) continue;
      const gap = r.s - me.s;
      if (gap > 1.2 && gap < DRAFT_FAR && Math.abs(r.v - me.v) < 1.5) { to = r.lane; break; }
    }
    for (const r of free) {
      if (r !== me && Math.abs(r.s - me.s) < 2.1 && Math.abs(r.lane - to) < 0.85) to = r.lane > -0.2 ? r.lane - 0.95 : r.lane + 0.95;
    }
    me.laneTo = clamp(to, -2.2, 2.2);
    const side = (this.course ? 3.6 : 0.9) * dt;
    me.lane += clamp(me.laneTo - me.lane, -side, side);
  }

  #draftFor(rider) {
    let best = 0;
    for (const r of this.riders) {
      if (r === rider || r.ghost) continue;
      const gap = r.s - rider.s;
      if (gap < DRAFT_NEAR || gap > DRAFT_FAR || Math.abs(r.lane - rider.lane) > 1.1) continue;
      best = Math.max(best, 0.32 * (1 - (gap - DRAFT_NEAR) / (DRAFT_FAR - DRAFT_NEAR)));
    }
    return best;
  }

  #moveOthers(dt) {
    const { route, me } = this;
    const list = this.riders;
    if (this.mode === 'wyscig') this.pack = this.#middle();
    for (const r of list) {
      if (r === me) continue;
      const grade = route.gradeAt(r.s);
      const left = route.length - r.s, progress = clamp(r.s / route.length, 0, 1);
      let p = r.power * (1 + 0.05 * noise2(this.time / 24 + r.phase, 0.5, 77));
      if (this.mode === 'wyscig') p *= styleFactor(r.type, grade, progress, left) * bunch(r.s - this.pack, progress);
      else p *= grade > 0.025 ? 1.05 : grade < -0.02 ? 0.7 : 1;
      if (r.attack) p = r.attack.watts;
      if (r.done) p *= 0.45;

      r.draft = this.#draftFor(r);
      let ahead = null, gap = Infinity;
      for (const o of list) {
        if (o === r) continue;
        const g = o.s - r.s;
        if (g > 0 && g < gap && Math.abs(o.lane - r.lane) < 0.8) { gap = g; ahead = o; }
      }
      // Na kole oszczędza siły, a gdy stać go na więcej, wychodzi obok.
      if (ahead && gap < 7) {
        const own = steadySpeed(p, grade, { mass: r.mass });
        const sits = r.type === 'spryciarz' && left > 900 ? 0.9 : 0.25;
        if (own > ahead.v + sits) r.laneTo = clamp(ahead.lane + (ahead.lane > -0.2 ? -1.15 : 1.15), -2.2, 2.2);
        else if (gap < 1.9) p *= 0.72;
      } else if (Math.abs(r.laneTo) > 1.7 && this.random() < dt * 0.3) r.laneTo = this.random.range(-1.3, 1.3);

      r.v = stepSpeed(r.v, p, grade, dt, { mass: r.mass, draft: r.draft, crr: route.crrAt(r.s) });
      if (ahead && gap < 1.75 && Math.abs(ahead.lane - r.lane) < 0.7) r.v = Math.min(r.v, ahead.v + (gap - 1.7) * 0.8);
      r.v = Math.max(r.v, 0.6);
      if (this.phase === 'gotowosc' || this.phase === 'odliczanie') r.v = 0;
      r.s = Math.min(r.s + r.v * dt, route.end - 380);
      r.lane += clamp(r.laneTo - r.lane, -0.8 * dt, 0.8 * dt);
      const cad = p < 40 ? 0 : clamp(88 - grade * 260 + 4 * Math.sin(r.phase), 62, 104) * (r.attack ? 1.12 : 1);
      r.cadence += (cad - r.cadence) * Math.min(1, dt * 2);
      r.crank += (r.cadence / 60) * Math.PI * 2 * dt;
      r.now = p; r.grade = grade;
      if (this.mode === 'wyscig' && !r.done && r.s >= route.length) {
        r.done = true;
        if (!r.counted) this.finishers.push({ id: r.id, name: r.name, time: this.time - (r.s - route.length) / Math.max(r.v, 1) });
      }
      // Towarzysze, którzy zostali daleko, wracają na trasę przed Tobą.
      if (this.mode === 'wolna' && !r.attack && r.s < me.s - 330 && me.s < route.length - 700) {
        Object.assign(r, this.#companion(this.#freshFace(), me.s + this.random.range(260, 520)));
      } else if (this.mode === 'wolna' && !r.attack && r.s > me.s + 900) {
        Object.assign(r, this.#companion(this.#freshFace(), me.s + this.random.range(220, 420)));
      }
    }
    if (this.routeGhost) {
      const g = this.routeGhost, t = this.time / 5, i = Math.floor(t);
      const a = this.ghost[Math.min(i, this.ghost.length - 1)] ?? 0, b = this.ghost[Math.min(i + 1, this.ghost.length - 1)] ?? a;
      const s = i >= this.ghost.length - 1 ? route.length + 5 : a + (b - a) * (t - i);
      g.v = Math.max(0, (s - g.s) / Math.max(dt, 0.001)); g.s = s; g.grade = route.gradeAt(s);
      g.crank += (85 / 60) * Math.PI * 2 * dt;
      g.lane = -2.1;
    }
  }

  /** Gdzie jest główna grupa: w środku stawki, a gdy uciekasz, to przy Tobie. Kiedy zostajesz, trochę czeka. */
  #middle() {
    const S = this.riders.map(r => r.s).sort((a, b) => a - b), n = S.length;
    return Math.max(this.me.s, 0.65 * (S[(n - 1) >> 1] + S[n >> 1]) / 2 + 0.35 * this.me.s);
  }

  #freshFace() {
    const used = new Set(this.riders.map(r => r.id));
    return this.random.pick(RIVALS.filter(r => !used.has(r.id)));
  }

  #overtakes() {
    if (this.mode === 'trening' || this.mode === 'test') return;
    const { me } = this;
    for (const r of this.riders) {
      if (r === me || r.ghost) continue;
      const behind = r.s < me.s - 1.5;
      if (r.passed === undefined) { r.passed = behind; continue; }
      if (behind && !r.passed) {
        r.passed = true; this.passed++;
        if (this.mode === 'wolna') this.#earn(6, 1);
        this.#emit('wyprzedzenie', { rider: r, up: true });
      } else if (r.passed && r.s > me.s + 3) {
        r.passed = false;
        this.#emit('wyprzedzenie', { rider: r, up: false });
      }
    }
  }

  /** Kto którędy przejechał pierwszy: potrzebne do punktów w wyścigu wieloetapowym. */
  #passGates() {
    for (const g of this.gates) {
      if (g.order.length === this.riders.length) continue;
      for (const r of this.riders.filter(q => q.s >= g.seg.s1 && !g.order.includes(q.id)).sort((a, b) => b.s - a.s)) { g.order.push(r.id); if (r.me) this.#emit('brama', { seg: g.seg, place: g.order.length }); }
    }
  }

  /** Zabytek zgłasza się, gdy wyłania się przed Tobą. Napis zdąży zniknąć, zanim budowla będzie najbliżej. */
  #sights() {
    for (const { type, s } of this.route.sights) if (this.me.s > s - 150 && LANDMARKS[type] && !this.seen.includes(type)) { this.seen.push(type); this.#emit('zabytek', type); }
    for (const m of this.route.marks ?? []) if (this.me.s > m.s && this.me.s < m.s + 80 && !this.told.has(m)) { this.told.add(m); this.#emit('miejsce', m); }
  }

  #earn(xp, coins = 0) { this.xp += xp; this.coins += coins; }

  #record(dt, paused) {
    const { me, input } = this;
    if (paused) return;
    this.kj += (input.power * dt) / 1000;
    this.maxPower = Math.max(this.maxPower, input.power);
    const sum = this.sampleSum;
    sum.p += input.power * dt; sum.c += input.cadence * dt; sum.t += dt;
    if (input.power > 0) {
      const effort = clamp(input.power / this.rider.ftp, 0, 1.6);
      this.xp += (dt / 60) * 20 * effort ** 1.2 * this.multiplier * (this.boost?.type === 'zel' ? 2 : 1);
    }
    if (sum.t >= 1) {
      const p = sum.p / sum.t, c = sum.c / sum.t;
      this.samples.push({ t: Math.round(this.time), s: me.s - this.from, p: Math.round(p), c: Math.round(c), h: input.heartRate, v: me.v, y: this.route.heightAt(me.s) });
      sum.t -= 1; sum.p = input.power * sum.t; sum.c = input.cadence * sum.t;
      const m = this.minute;
      m.buf.push(p); m.sum += p;
      if (m.buf.length > 60) m.sum -= m.buf.shift();
      if (m.buf.length === 60) m.best = Math.max(m.best, m.sum / 60);
      if (this.samples.length % 15 === 0) this.#emit('zapis');
    }
  }

  // Rytm rośnie przy równym kręceniu i podnosi mnożnik punktów.
  #rhythm(dt) {
    const { input, rider } = this;
    const before = this.multiplier;
    // W treningu równe kręcenie to także takie, jakiego chce plan: wolniejsze pod górę i w krótkich przerwach.
    const st = this.mode === 'trening' ? this.steps[this.stepIndex] : null, floor = rider.ftp * 0.45;
    const legs = (input.cadence >= 68 && input.cadence <= 112) || Boolean(st?.cad && Math.abs(input.cadence - st.cad) <= 8), good = legs && input.power >= (st ? Math.min(floor, this.goalOf(st) * 0.75) : floor);
    this.flow = clamp(this.flow + (good ? 2.1 : (input.cadence > 40 ? -2.5 : -7) * rider.calm) * dt, 0, 100);
    if (this.multiplier === 3) this.flowBest += dt;
    if (this.multiplier !== before) this.#emit('rytm', { multiplier: this.multiplier, up: this.multiplier > before });
  }

  #boosts(dt) {
    if (this.boost) {
      this.boost.left -= dt;
      if (this.boost.left <= 0) { this.boost = null; this.#emit('dopalacz', null); }
    }
    if (this.pocket) {
      this.pocketAge += dt;
      if (this.pocketAge > 45) this.useBoost(); // samo się zużywa, gdy ręce są na kierownicy
    }
  }
  /** Sekundy dopalacza. Na rowerze specjalnym działa dłużej. */
  boostTime(type) { return Math.round(BOOSTS[type].sec * (this.rider.boost ?? 1)); }
  useBoost() {
    if (!this.pocket || this.boost) return;
    const sec = this.boostTime(this.pocket);
    this.boost = { type: this.pocket, left: sec, sec };
    this.pocket = null;
    this.#emit('dopalacz', this.boost);
  }
  #give() {
    if (this.pocket) return;
    this.pocket = this.random.pick(this.route.gradeAt(this.me.s + 250) > 0.025 ? ['piorko', 'piorko', 'zel'] : ['wiatr', 'wiatr', 'zel']);
    this.pocketAge = 0;
    this.#emit('kieszen', this.pocket);
  }

  #workout(dt, paused) {
    if (this.stepIndex < 0) this.#nextStep();
    if (paused || !this.steps[this.stepIndex]) return;
    const st = this.steps[this.stepIndex], goal = this.goalOf(st);
    this.stepLeft -= dt;
    this.plan.at(-1).watts = goal;
    const p = this.me.power;
    if (this.mode === 'trening') {
      const settled = st.sec - this.stepLeft > (st.sec > 30 ? 8 : st.sec === 30 ? 5 : 3); // czas na zmianę oporu
      if (settled && counts(st)) {
        const [lo, hi] = band(st), v = st.spin ? this.me.cadence / st.cad : p / goal, ok = v >= lo && v <= hi, key = isKey(st), m = this.marks[key ? 'key' : 'easy'];
        m.t += dt; m[ok ? 'hit' : v < 1 ? 'short' : 'over'] += dt;
        if (ok) this.xp += dt * 0.12;
        this.onTarget = ok;
        if (key) {
          const q = (this.parts[st.block - 1] ??= { name: st.label, spin: Boolean(st.spin), t: 0, hit: 0, goal: 0, got: 0 });
          q.t += dt; if (ok) q.hit += dt; if (this.input.heartRate > (q.top ?? 0)) q.top = this.input.heartRate; q.goal += (st.spin ? st.cad : goal) * dt; q.got += (st.spin ? this.me.cadence : p) * dt;
        }
      }
    } else if (!st.warm) {
      // Test kończy się sam, gdy przez 12 s nie da się utrzymać celu.
      this.under = p < goal * 0.86 ? this.under + dt : Math.max(0, this.under - dt * 2);
      if (this.under > 12) return this.#finish('test');
    }
    if (this.stepLeft <= 0) this.#nextStep();
  }
  #nextStep() {
    this.stepIndex++;
    const st = this.steps[this.stepIndex];
    if (!st) return this.#finish(this.mode === 'test' ? 'test' : 'trening');
    this.stepLeft += st.sec; this.onTarget = undefined;
    this.plan.push({ sec: st.sec, watts: this.goalOf(st) });
    this.#emit('krok', { step: st, index: this.stepIndex, watts: this.goalOf(st) });
  }

  #tasks(dt) {
    if (this.mode === 'trening' || this.mode === 'test') return;
    const { me, route } = this;
    if (this.active) this.#runTask(dt);
    // Sprinty i podjazdy są przypisane do miejsca.
    for (const seg of this.segments) {
      if (seg.type !== 'podjazd' && !this.told.has(seg) && me.s > seg.s0 - 220 && me.s < seg.s0) { this.told.add(seg); this.#emit('zapowiedz', seg); }
    }
    // Najpierw koniec poprzedniego odcinka, bo na słynnym podjeździe następny zaczyna się w tej samej bramie.
    if (this.segment) {
      const g = this.segment;
      g.time += dt; g.work += this.input.power * dt;
      if (g.trace && g.time >= g.trace.length * STEP[g.seg.type] && me.s < g.seg.s1) g.trace.push(Math.round((me.s - g.seg.s0) * 10) / 10);
      if (me.s >= g.seg.s1) { this.segment = null; this.#endSegment(g); }
    }
    if (this.pacer) {
      const live = this.segment?.seg === this.pacer.seg;
      if (!live) this.pacer.after += dt;
      this.pacer.step(dt, live ? this.segment.time : this.pacer.final + this.pacer.after, me.s);
      if (this.pacer.after > 2.5) this.pacer = null; // chwilę po bramie duch znika
    }
    const seg = this.segments.find(g => me.s >= g.s0 && me.s < g.s1);
    if (seg && this.segment?.seg !== seg) {
      // Sprint na podjeździe się nie zdarza, ale zając może: wtedy podjazd liczy się w tle.
      this.segment = { seg, time: dt, work: this.input.power * dt, trace: STEP[seg.type] ? [0] : null };
      const waits = this.pacers?.[Math.round(seg.s0)];
      if (waits) this.pacer = new Pacer(waits, seg, route, this.rider, me.v);
      this.#emit('odcinek', seg);
    }
    // Zadania losowe tylko w swobodnej jeździe, a grupa ma własne zasady.
    if (this.raids) this.#raid();
    if (this.mode !== 'wolna' || this.group || this.chase) return;
    const next = route.events[this.nextEvent];
    if (next && me.s > next.s0) {
      this.nextEvent++;
      if (!this.active && (!this.segment || this.segment.seg.type === 'podjazd')) this.#startTask(next.type, next);
    }
  }

  #endSegment({ seg, time, work, trace }) {
    const ratio = work / time / this.rider.ftp;
    const medal = medalFor(ratio, seg.goal ?? { sprint: [1.1, 1.45, 1.85], podjazd: [0.72, 0.86, 0.98], bruk: [0.8, 0.95, 1.12] }[seg.type]);
    const result = { type: seg.type, name: seg.name, medal, time, watts: Math.round(work / time), s0: Math.round(seg.s0), gain: seg.gain, ...(trace && this.mode === 'wolna' && !this.group && !this.chase ? { trace: { d: STEP[seg.type], s: trace } } : {}) };
    if (this.pacer?.seg === seg) {
      const { info, t } = this.pacer, by = Math.round((t - time) * 10) / 10;
      this.pacer.final = time; result.ghost = { name: info.name, kind: info.kind, by, beaten: by > 0 };
      if (by > 0) { this.beaten = (this.beaten ?? 0) + 1; this.#earn(PRIZE.xp, PRIZE.coins); }
    }
    this.#reward(result);
  }

  #reward(result) {
    this.medals.push(result);
    this.#earn(MEDAL_XP[result.medal], MEDAL_COINS[result.medal] + (result.coins ?? 0));
    if (result.medal >= 2) this.#give();
    this.#emit('medal', { ...result, xp: MEDAL_XP[result.medal] });
  }

  /** Atak w wyścigu. Rusza ktoś z najbliższych, najchętniej ten, kto lubi taki teren, a Ty możesz usiąść mu na kole. */
  #raid() {
    const { me, raids, route } = this; if (!raids.length || me.s < raids[0]) return;
    if (me.s > raids[0] + 600) { raids.shift(); return; } // nikogo nie było obok
    if (this.active || (this.segment && this.segment.seg.type !== 'podjazd')) return;
    const near = this.riders.filter(r => !r.me && r.s > me.s - 18 && r.s < me.s + 6); if (!near.length) return;
    const keen = route.gradeAt(me.s + 40) > 0.025 ? ['gorski'] : ['harpagan', 'sprinter'], list = near.filter(r => keen.includes(r.type));
    const rider = this.random.pick(list.length ? list : near); raids.shift(); rider.v = Math.max(rider.v, me.v + RAID[2]); this.#breakaway(rider, 30, RAID);
  }
  /** Rywal rusza mocniej, niż jedziesz, i trzeba utrzymać jego koło. left: ile sekund to trwa, z czego pierwsze cztery są na reakcję. */
  #breakaway(rider, left, [more, most] = [1.12, 1.22]) {
    const { me, rider: own } = this;
    rider.attack = { watts: clamp(Math.max(own.ftp * this.random.range(0.96, 1.05), me.power * more), 0, own.ftp * most) * (rider.mass / own.base) ** 0.72 };
    this.active = { type: 'kontra', name: 'Trzymaj koło', left, sec: left - 4, rider, ok: 0, wait: 4 };
    this.#emit('zadanie', this.active);
  }

  /** Prędkość na końcu odcinka przy stałej mocy: miara dla radaru. */
  #speedAfter(s0, s1, v, watts) {
    const { route, rider } = this;
    for (let s = s0, dt = 0.25; s < s1; s += Math.max(v, 1) * dt) v = stepSpeed(v, watts, route.gradeAt(s), dt, rider);
    return v;
  }

  #startTask(type, event = {}) {
    const { me, rider, route } = this;
    if (type === 'zajac') {
      const up = route.gradeAt(me.s + 60) > 0.03;
      const watts = Math.round((rider.ftp * this.random.range(0.88, 1.0) * (up ? 1.02 : 1)) / 5) * 5;
      this.active = { type, name: 'Goń zająca', left: 45, sec: 45, watts, s: me.s + 14, v: me.v, drop: 1.5, dropped: 0, got: 0, wait: 3 };
    } else if (type === 'mlynek') {
      const cad = clamp(Math.round((me.cadence + 12) / 5) * 5, 85, 100);
      this.active = { type, name: 'Młynek', left: 33, sec: 30, cad, ok: 0, wait: 3 };
    } else if (type === 'zrywy') {
      this.active = { type, name: 'Trzy zrywy', left: 59, sec: 55, watts: Math.round((rider.ftp * 1.4) / 5) * 5, n: 0, on: false, wait: 5, done: [], sum: 0, time: 0 };
    } else if (type === 'rowno') {
      // Tempo to Twoja średnia z ostatnich sekund, więc zadanie pasuje do każdego dnia.
      const last = this.samples.slice(-12), avg = last.reduce((a, q) => a + q.p, 0) / Math.max(1, last.length);
      this.active = { type, name: 'Równe tempo', left: 44, sec: 40, watts: Math.round(clamp(avg, rider.ftp * 0.6, rider.ftp * 1.02) / 5) * 5, ok: 0, wait: 4 };
    } else if (type === 'radar') {
      const low = this.#speedAfter(me.s, event.s1, me.v, rider.ftp * 0.25), high = this.#speedAfter(me.s, event.s1, me.v, rider.ftp * 1.05);
      this.active = { type, name: 'Radar', left: 120, s0: me.s, s1: event.s1, low, high: Math.max(high, low + 0.4), goal: low + Math.max(high - low, 0.4) * 0.92 };
    } else {
      // Atakuje ktoś zza pleców; jeśli nikogo tam nie ma, to ktoś, kogo jeszcze nie widać.
      const others = this.riders.filter(r => !r.me);
      const near = others.filter(r => r.s < me.s - 8).sort((a, b) => b.s - a.s)[0] ?? others.sort((a, b) => b.s - a.s)[0];
      Object.assign(near, { s: me.s - 14, v: me.v + 1.5, lane: -1, laneTo: -0.9, passed: true });
      return this.#breakaway(near, 42);
    }
    this.#emit('zadanie', this.active);
  }

  #runTask(dt) {
    const a = this.active, { me, route } = this;
    a.left -= dt;
    const live = a.sec !== undefined && a.left <= (a.type === 'zajac' ? 45 : a.sec);
    if (a.type === 'zajac') {
      const goal = steadySpeed(a.watts, route.gradeAt(a.s), this.rider);
      const gap = a.s - me.s;
      const v = gap < 5 ? Math.max(goal, me.v + 1.2) : gap > 60 ? Math.min(goal, me.v + 0.4) : goal;
      a.v += (v - a.v) * Math.min(1, dt * 1.5);
      a.s += a.v * dt;
      a.drop -= dt;
      if (a.drop <= 0 && a.left > 2) { a.drop += 1.5; a.dropped++; this.trail.push({ s: a.s - 0.6, left: 4 }); }
    } else if (a.type === 'mlynek') {
      if (live && this.input.cadence >= a.cad) a.ok += dt;
    } else if (a.type === 'rowno') {
      if (live && Math.abs(me.power - a.watts) <= slack(a.watts)) a.ok += dt;
    } else if (a.type === 'zrywy') {
      a.wait -= dt;
      // Pierwsze dwie sekundy to rozpęd, więc się nie liczą.
      if (a.on && a.wait < 7) { a.sum += this.input.power * dt; a.time += dt; }
      if (a.wait <= 0) {
        if (a.on) { a.done.push(clamp(a.sum / Math.max(a.time, 0.1) / a.watts, 0, 1)); a.on = false; a.wait = 13; if (a.n === 3) a.left = 0; }
        else { a.on = true; a.n++; a.wait = 9; a.sum = a.time = 0; this.#emit('zryw', a.n); }
      }
    } else if (a.type === 'radar') {
      if (me.s >= a.s1) a.left = 0;
    } else if (live) {
      const gap = a.rider.s - me.s;
      if (gap < 11) a.ok += dt;
    }
    const got = this.#collect(dt); if (a.type === 'zajac') a.got += got;
    if (a.left > 0) return;
    this.active = null;
    this.trail = [];
    if (a.rider) a.rider.attack = null;
    if (a.type === 'radar') {
      const share = (me.v - a.low) / (a.high - a.low);
      return this.#reward({ type: a.type, name: a.name, medal: me.s < a.s1 - 5 ? 0 : medalFor(share, [0.3, 0.65, 0.92]), share: clamp(share, 0, 1), kmh: Math.round(me.v * 36) / 10 });
    }
    const share = a.type === 'zajac' ? a.got / Math.max(1, a.dropped) : a.type === 'zrywy' ? a.done.reduce((x, y) => x + y, 0) / 3 : a.ok / a.sec;
    this.#reward({ type: a.type, name: a.name, medal: medalFor(share, a.type === 'zrywy' ? [0.62, 0.8, 0.94] : [0.45, 0.7, 0.9]), share });
  }

  /** Zbiera dukaty, które właśnie mijasz. Zwraca ich liczbę. */
  #collect(dt) {
    let got = 0;
    for (const c of this.trail) {
      c.left -= dt;
      if (this.me.s >= c.s - 0.5) { c.left = 0; got++; this.coins++; this.xp += 3; if (this.group) this.group.coins++; this.#emit('dukat', { s: c.s }); }
    }
    if (this.trail.some(c => c.left <= 0)) this.trail = this.trail.filter(c => c.left > 0);
    return got;
  }

  /** Kolejność na trasie, od pierwszego. */
  ranking() {
    const list = this.riders.map(r => ({ r, done: this.finishers.find(f => f.id === r.id) }));
    return list.sort((a, b) => (a.done && b.done ? a.done.time - b.done.time : a.done ? -1 : b.done ? 1 : b.r.s - a.r.s)).map(x => x.r);
  }

  /** Zakończenie przed metą, na życzenie. */
  stop() { if (this.phase === 'jazda') this.#finish('przerwana'); }

  #finish(reason) {
    this.phase = 'meta';
    this.reason = reason;
    if (this.active?.rider) this.active.rider.attack = null;
    this.active = null; this.trail = [];
    if (reason === 'meta') {
      this.finishTime = this.time; this.crossroads?.pay();
      if (this.mode === 'wyscig') {
        this.finishers.push({ id: 'ja', name: 'Ty', time: this.time });
        for (const r of this.riders) {
          if (r.me || r.done) continue;
          // Kto jest jeszcze w drodze, dojedzie swoim tempem po tym, co zostało z trasy.
          this.finishers.push({ id: r.id, name: r.name, time: this.time + estimateTime(this.route, r.power, r.mass, r.s) });
          r.counted = true;
        }
        this.finishers.sort((a, b) => a.time - b.time);
        for (const g of this.gates ?? []) g.order.push(...this.riders.filter(r => !g.order.includes(r.id)).sort((a, b) => b.s - a.s).map(r => r.id));
        this.place = this.finishers.findIndex(f => f.id === 'ja') + 1;
      }
    }
    this.#emit('meta', this.result());
  }

  /** Ocena treningu: mocne odcinki ważą więcej niż rozgrzewka i odpoczynki, choć trwają krócej. */
  #score() {
    const { key, easy } = this.marks, w = !key.t ? 0 : easy.t ? KEY_SHARE : 1, mix = k => (key.t ? (w * key[k]) / key.t : 0) + (easy.t ? ((1 - w) * easy[k]) / easy.t : 0), short = mix('short'), over = mix('over');
    return { accuracy: key.t + easy.t > 20 ? mix('hit') : null, miss: over > short * 1.5 ? 'mocno' : short > over * 1.5 ? 'slabo' : 'nierowno' }; // miss: w którą stronę uciekała moc
  }

  /** Ile sekund dały na tej trasie części z warsztatu: ta sama średnia moc na rowerze startowym i na własnym. */
  #saved() {
    if (this.reason !== 'meta' || this.steps || this.course || this.from || this.moving < 60) return 0;
    const watts = (this.kj * 1000) / this.moving;
    return Math.round(estimateTime(this.route, watts, this.rider.base) - estimateTime(this.route, watts, this.rider));
  }
  result() {
    return {
      mode: this.mode, reason: this.reason ?? 'zapis', routeKey: this.route.key, routeName: this.route.name, biome: this.route.biome,
      complete: this.reason === 'meta', seconds: Math.round(this.time), meters: Math.round(Math.min(this.me.s, this.route.length) - this.from),
      climbed: climbed(this.samples), kj: this.kj, maxPower: Math.round(this.maxPower), maxSpeed: this.maxSpeed * 3.6,
      xp: Math.round(this.xp), coins: this.coins, medals: this.medals, flowBest: Math.round(this.flowBest), passed: this.passed,
      place: this.place ?? null, field: this.mode === 'wyscig' ? this.riders.length : null, order: this.finishers.map(f => ({ id: f.id, name: f.name, time: Math.round(f.time * 10) / 10 })),
      ...(this.gates ? { gates: this.gates.map(g => ({ type: g.seg.type, gain: g.seg.gain, order: g.order })) } : {}),
      ...this.#score(), rampMinute: this.mode === 'test' ? this.minute.best : null, plan: this.steps ? this.plan : null,
      parts: this.parts.filter(q => q?.t > 1).map(q => ({ name: q.name, spin: q.spin, goal: Math.round(q.goal / q.t), got: Math.round(q.got / q.t), hit: Math.round((q.hit / q.t) * 100) / 100, ...(q.top ? { top: q.top } : {}) })),
      eased: this.ease < 1, softened: this.ease < 1, beaten: this.beaten ?? 0, saved: this.#saved(), sights: this.seen, samples: this.samples, ...(this.group ? { group: this.group.result() } : {}), ...(this.chase ? { chase: this.chase.result() } : {}), ...(this.course ? { course: this.course.result() } : {}), ...(this.crossroads ? { forks: this.crossroads.result() } : {}), ...(this.climb ? { climb: { ...this.climb, at: Math.round(Math.min(this.me.s, this.route.length)) } } : {}),
    };
  }
}

function climbed(samples) {
  let up = 0;
  for (let i = 1; i < samples.length; i++) up += Math.max(0, samples[i].y - samples[i - 1].y);
  return Math.round(up);
}

/** Najlepsza średnia moc z okna o danej liczbie sekund (próbki co sekundę). */
export function bestAverage(samples, seconds) {
  if (samples.length < seconds) return 0;
  let sum = 0, best = 0;
  for (let i = 0; i < samples.length; i++) {
    sum += samples[i].p;
    if (i >= seconds) sum -= samples[i - seconds].p;
    if (i >= seconds - 1) best = Math.max(best, sum);
  }
  return best / seconds;
}

/** Moc znormalizowana: mocne zrywy liczą się bardziej niż średnia. */
export function normalizedPower(samples) {
  if (samples.length < 30) return samples.length ? samples.reduce((a, b) => a + b.p, 0) / samples.length : 0;
  let sum = 0, acc = 0, n = 0;
  for (let i = 0; i < samples.length; i++) {
    sum += samples[i].p;
    if (i >= 30) sum -= samples[i - 30].p;
    if (i >= 29) { acc += (sum / 30) ** 4; n++; }
  }
  return (acc / n) ** 0.25;
}
