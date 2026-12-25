// Tor z przeszkodami: układ, zasady i punkty. Trzy pasy, kierowanie dotknięciem, co tydzień nowy tor.
// Rysuje go przeszkody.js, a ekran jest w przygody.js.

import { clamp, hash, rng, weekKey } from './util.js';

/** Środki pasów w metrach od osi drogi: lewy, środkowy, prawy. */
export const LANES = [-2.1, 0, 2.1];
// road: ile minut miałaby ta trasa bez dopaleń, które skracają przejazd do `minutes`
export const LEVELS = [
  { id: 'latwy', name: 'Łatwy', minutes: 9, road: 10, gap: 44, hard: 0.35, coins: 5, note: 'Szerokie odstępy i dużo czasu na reakcję.' },
  { id: 'sredni', name: 'Średni', minutes: 11, road: 13, gap: 35, hard: 0.55, coins: 8, note: 'Częściej trzeba zmieniać pas.' },
  { id: 'trudny', name: 'Trudny', minutes: 13, road: 16, gap: 27, hard: 0.8, coins: 12, note: 'Slalom, skocznie i ciasne przejazdy.' },
];
export const levelById = id => LEVELS.find(q => q.id === id) ?? LEVELS[0];
export const POINTS = { bidon: 10, dukat: 10, strzalki: 20, skocznia: 40 };
export const NAMES = { siano: 'Bela siana', pacholki: 'Pachołki', bloto: 'Błoto' };
const RAMP = { long: 2.4, high: 0.6 }, FALL = 8, TOP = 3;
const isBad = type => type in NAMES;

// ---------- układ ----------
/**
 * Rzeczy na torze od startu do mety: { s, lane, type, main }. main: leży na wzorcowej drodze, na której da się zebrać wszystko.
 * Między kolejnymi zmianami pasa zawsze jest dość miejsca, żeby zdążyć.
 */
export function layout(length, level, seed) {
  const r = rng(hash(`tor/${seed}/${level.id}`)), out = [], put = (s, lane, type, main = false) => out.push({ s: Math.round(s * 10) / 10, lane, type, main });
  const bad = () => r.pick(['siano', 'siano', 'pacholki', 'pacholki', 'bloto']), kinds = ['rzad', 'rzad', 'brama', 'brama', 'zryw', 'skocznia', ...(level.id === 'latwy' ? [] : ['slalom']), ...(level.id === 'trudny' ? ['slalom', 'brama'] : [])];
  let s = 90, at = 1, last = '';
  while (s < length - 150) {
    const kind = r.pick(kinds.filter(k => k !== last || k === 'brama')), to = r() < 0.75 ? r.pick([0, 1, 2].filter(l => l !== at && Math.abs(l - at) < (level.id === 'latwy' ? 2 : 3))) : at, rest = [0, 1, 2].filter(l => l !== to);
    s += level.gap * r.range(0.85, 1.2) + Math.abs(to - at) * 6; last = kind; at = to;
    if (kind === 'rzad') { const n = r.int(3, 5); for (let i = 0; i < n; i++) put(s + i * 5, to, 'bidon', true); for (const l of rest) if (r() < level.hard) put(s + r.range(2, n * 5 - 4), l, bad()); s += n * 5; }
    else if (kind === 'brama') { for (const l of rest) put(s, l, r() < 0.5 ? 'siano' : 'pacholki'); put(s, to, 'bidon', true); put(s + 5, to, 'bidon', true); s += 5; }
    else if (kind === 'zryw') { put(s, to, 'strzalki', true); for (let i = 0; i < 4; i++) put(s + 13 + i * 6, to, 'dukat', true); if (r() < level.hard) put(s + 16, r.pick(rest), bad()); s += 32; }
    else if (kind === 'skocznia') { put(s, to, 'skocznia', true); if (r() < level.hard + 0.2) put(s + 3.4, to, 'siano'); for (let i = 0; i < 3; i++) put(s + 11 + i * 5, to, 'bidon', true); if (r() < level.hard) put(s + 14, r.pick(rest), bad()); s += 22; }
    else for (let i = 0, d = at === 0 ? 1 : at === 2 ? -1 : r() < 0.5 ? 1 : -1; i < 4; i++) { put(s, at, 'bidon', true); put(s + 4, at, 'bidon', true); if (i < 3) { put(s + 17, at, 'pacholki'); if (at + d < 0 || at + d > 2) d = -d; at += d; s += 17; } else s += 4; }
  }
  return out.sort((a, b) => a.s - b.s);
}
/** Najlepszy wynik na wzorcowej drodze przy rytmie ×3 i progi medali. */
export const topScore = items => items.reduce((a, q) => a + (q.main ? POINTS[q.type] * TOP : 0), 0);
export const marksOf = items => [0.36, 0.5, 0.66].map(k => Math.round((topScore(items) * k) / 50) * 50);
export const medalOf = (score, marks) => marks.filter(m => score >= m).length;

// ---------- przejazd ----------
export class Course {
  /** auto: komputer sam wybiera pas, w pokazie i w testach. */
  constructor(ride, { level, seed, auto = false }) {
    this.ride = ride; this.level = levelById(level); this.week = seed; this.auto = auto;
    this.items = layout(ride.route.length, this.level, seed); this.marks = marksOf(this.items);
    Object.assign(this, { at: 1, score: 0, medal: 0, hits: 0, jumps: 0, far: 0, push: 0, slow: 0, air: null, time: 0, next: 0, touched: -99, think: 0, got: { bidon: 0, dukat: 0, strzalki: 0, skocznia: 0 } });
    ride.me.lane = ride.me.laneTo = 0; ride.me.quick = true;
  }
  get lane() { return LANES[this.at]; }
  /** Zmiana pasa: -1 w lewo, 1 w prawo. */
  steer(d) { const to = clamp(this.at + d, 0, 2); this.touched = this.time; if (to === this.at) return false; this.at = to; this.ride.tell('skret', d); return true; }

  /** Dopalenie i błoto zmieniają prędkość ponad to, co wynika z mocy. */
  hold(me, dt) {
    let v = me.v;
    if (this.push > 0) { this.push -= dt; if (v < 16) v += 1.5 * dt; }
    if (this.slow > 0) { this.slow -= dt; v -= Math.max(0, v - 2) * 0.55 * dt; }
    return v;
  }
  /** was: gdzie był rower w poprzednim kroku. */
  step(dt, was) {
    const { ride, items } = this, { me } = ride; this.time += dt;
    if (this.auto && this.time - this.touched > 5) this.#pilot(dt);
    me.wobble = Math.max(0, (me.wobble ?? 0) - dt * 1.6);
    this.#fly(dt);
    while (this.next < items.length && items[this.next].s < was - 8) this.next++;
    for (let i = this.next; i < items.length && items[i].s - RAMP.long < me.s + 1; i++) {
      const q = items[i], close = Math.abs(me.lane - LANES[q.lane]) < 0.95; if (q.done) continue;
      if (q.type === 'skocznia') { if (!close || this.air) continue; if (me.s >= q.s) { q.done = this.time; this.#jump(q); } else me.up = Math.max(0, 1 - (q.s - me.s) / RAMP.long) * RAMP.high; continue; }
      if (me.s + 0.7 < q.s || was > q.s + 0.7 || !close) continue;
      if (isBad(q.type)) { if (me.up < 0.55) { q.done = this.time; q.side = Math.sign(LANES[q.lane] - me.lane || q.lane - 1 || 1); this.#hit(q); } } else { q.done = this.time; this.#take(q); }
    }
  }
  #take(q) {
    const { ride } = this; this.got[q.type]++;
    if (q.type === 'dukat') ride.coins++;
    if (q.type === 'strzalki') { this.push = 2.4; this.slow = 0; }
    this.#add(POINTS[q.type], q.type);
  }
  #add(value, type, more = {}) {
    const pts = value * this.ride.multiplier, before = this.medal; this.score += pts; this.ride.xp += pts / 40; this.medal = medalOf(this.score, this.marks);
    this.ride.tell('zdobycz', { type, pts, ...more }); if (this.medal > before) this.ride.tell('prog', this.medal);
  }
  #hit(q) {
    const { ride } = this, { me } = ride; this.hits++; this.push = 0;
    if (q.type === 'bloto') { this.slow = 1.8; ride.flow = Math.max(0, ride.flow - 40); } else { me.v = Math.max(2.5, me.v * 0.6); ride.flow = 0; me.wobble = 1; }
    ride.tell('zderzenie', q.type);
  }
  /** Im szybszy najazd, tym dalszy lot i więcej punktów. */
  #jump() {
    const { me } = this.ride, kmh = me.v * 3.6; if (kmh < 10) { me.up = 0; return; }
    this.air = { v: 2.4 + Math.min(me.v, 13) * 0.17, y: RAMP.high, from: me.s }; this.jumps++; this.got.skocznia++;
    this.ride.tell('skok', { kmh });
  }
  #fly(dt) {
    const { me } = this.ride, a = this.air; if (!a) { me.up = 0; return; }
    a.y += a.v * dt; a.v -= FALL * dt; me.up = Math.max(0, a.y); if (a.y > 0) return;
    this.air = null; const m = me.s - a.from; this.far = Math.max(this.far, m);
    this.#add(clamp(Math.round((POINTS.skocznia * m) / 9 / 5) * 5, 10, 80), 'skocznia', { m });
  }
  /** Prosty pilot: liczy, co leży na każdym pasie w najbliższych metrach. */
  #pilot(dt) {
    if ((this.think -= dt) > 0 || this.air) return; this.think = 0.12;
    const { me } = this.ride, worth = [0, 0, 0], wall = [Infinity, Infinity, Infinity];
    for (let i = this.next; i < this.items.length; i++) { const q = this.items[i], d = q.s - me.s; if (d > 46) break; if (d < 1 || q.done) continue; const over = isBad(q.type) && this.items.some(k => k.type === 'skocznia' && k.lane === q.lane && q.s - k.s > 0 && q.s - k.s < 5 && k.s > me.s); if (over) continue; worth[q.lane] += (isBad(q.type) ? -70 : POINTS[q.type]) * (1 - d / 64); if (isBad(q.type)) wall[q.lane] = Math.min(wall[q.lane], d); }
    const score = l => worth[l] - Math.abs(l - this.at) * 4 - (Math.abs(l - this.at) === 2 && wall[1] < 14 ? 200 : 0) - (l !== this.at && wall[l] < 5 ? 200 : 0), best = [0, 1, 2].sort((a, b) => score(b) - score(a))[0];
    if (best !== this.at && Math.abs(me.lane - this.lane) < 0.5) { const { touched } = this; this.steer(Math.sign(best - this.at)); this.touched = touched; }
  }
  result() { return { level: this.level.id, week: this.week, score: this.score, medal: this.medal, marks: this.marks, hits: this.hits, jumps: this.jumps, far: Math.round(this.far * 10) / 10, got: this.got }; }
}

// ---------- zapis w profilu ----------
export const thisWeek = (now = new Date()) => weekKey(now);
/** Wyniki z bieżącego tygodnia. Od poniedziałku jest nowy tor i czysta tablica. */
export function boardOf(p, now = new Date()) { const week = thisWeek(now); if (p.tor.week !== week) Object.assign(p.tor, { week, best: {}, spec: {} }); return p.tor; }
/** Trudniejszy tor otwiera medal na łatwiejszym, zdobyty kiedykolwiek. */
export const levelOpen = (p, id) => { const i = LEVELS.findIndex(q => q.id === id); return i <= 0 || Boolean(p.demo) || (p.tor.ever[LEVELS[i - 1].id] ?? 0) > 0; };
/** Dopisuje ukończony przejazd. Nagroda jest za każdy medal, którego w tym tygodniu jeszcze nie było. */
export function noteCourse(p, r, now = new Date()) {
  const b = boardOf(p, now), level = levelById(r.level), old = r.week === b.week ? b.best[r.level] ?? null : null, fresh = r.week === b.week ? Math.max(0, r.medal - (old?.medal ?? 0)) : 0, was = levelOpen(p, nextOf(r.level));
  if (r.week === b.week && r.score > (old?.score ?? -1)) b.best[r.level] = { score: r.score, medal: Math.max(r.medal, old?.medal ?? 0) };
  b.ever[r.level] = Math.max(b.ever[r.level] ?? 0, r.medal); b.runs++; if (r.medal === 3 && (old?.medal ?? 0) < 3) b.gold++;
  const coins = fresh * level.coins; p.coins += coins;
  return { ...r, info: level, coins, before: old?.score ?? null, record: Boolean(old) && r.score > old.score, opens: !was && levelOpen(p, nextOf(r.level)) ? levelById(nextOf(r.level)) : null };
}
const nextOf = id => LEVELS[Math.min(LEVELS.length - 1, LEVELS.findIndex(q => q.id === id) + 1)].id;
