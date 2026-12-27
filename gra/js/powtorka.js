// Powtórka finiszu: zapis ostatnich sekund jazdy i odtworzenie ich z pięciu kamer, na kresce w zwolnionym tempie.
// Zapis trzyma tylko liczby (miejsce, prędkość, korba), a obraz powstaje od nowa z tych samych modeli co jazda.

import { clamp, lerp, num, smooth } from './util.js';
import { h } from './ui.js';

const GAP = 0.1, KEEP = 11, AFTER = 3.4, NEAR = 120;
const FIELDS = ['s', 'v', 'lane', 'laneTo', 'crank', 'cadence', 'power', 'now', 'up', 'wobble'];

/** Nagrywa ruch kolarzy przed metą. Pamięta tylko ostatnie sekundy, więc nie rośnie w czasie długiej jazdy. */
export class Recorder {
  constructor(ride) { Object.assign(this, { ride, time: 0, at: -1, line: null, cast: new Map() }); }
  tick(dt) {
    const { ride: { me, riders, route, phase }, cast } = this; if (route.length - me.s > 400 || (phase !== 'jazda' && phase !== 'meta')) return;
    this.time += dt; if (this.time - this.at < GAP || (this.line !== null && this.time > this.line + AFTER)) return;
    const t = (this.at = this.time);
    for (const r of riders) {
      if (!r.me && Math.abs(r.s - me.s) > NEAR) continue;
      let a = cast.get(r.id); if (!a) cast.set(r.id, (a = { actor: { ...r }, rows: [] }));
      a.rows.push([t, ...FIELDS.map(k => r[k] ?? 0)]);
    }
    if (this.line === null && me.s >= route.length) { const [a, b] = cast.get(me.id).rows.slice(-2); this.line = b && b[1] > a[1] ? lerp(a[0], b[0], clamp((route.length - a[1]) / (b[1] - a[1]), 0, 1)) : t; }
    const old = (this.line ?? t) - KEEP; for (const a of cast.values()) while (a.rows[0]?.[0] < old) a.rows.shift();
  }
  /** Gotowa powtórka albo null, gdy jazda nie skończyła się na kresce. order: kolejność na mecie, jeśli to był wyścig. */
  film(kit, order = []) {
    const cast = [...this.cast.values()].filter(a => a.rows.length > 1); if (this.line === null || !cast.some(a => a.actor.me)) return null;
    return { route: this.ride.route, fest: this.ride.fest ?? null, ftp: this.ride.rider.ftp, line: this.line, end: this.at, cast, kit, close: closest(order) };
  }
}
/** Najbliższy rywal na mecie, jeśli dzieliły Was najwyżej trzy sekundy. */
export function closest(order) {
  const i = order.findIndex(o => o.id === 'ja'); if (i < 0) return null;
  const near = [order[i - 1], order[i + 1]].filter(Boolean).map(o => ({ name: o.name, gap: Math.abs(o.time - order[i].time), ahead: o === order[i - 1] })).sort((a, b) => a.gap - b.gap)[0];
  return near && near.gap <= 3 ? near : null;
}

/** Ujęcia: from i to w sekundach względem kreski, tempo i ustawienie kamery. k rośnie od 0 do 1. Pas 3,5 to krawędź jezdni, więc kamera nie wjeżdża w kolarzy ani w domy. */
export const SHOTS = [
  { from: -8.5, to: -5.5, pace: 1, fov: 50, set: (me, k) => ({ at: [me.s - lerp(13, 9, k), 0.4, lerp(8, 5, k)], to: [me.s + 5, me.lane * 0.5, 0.4] }) },
  { from: -5.5, to: -3, pace: 1, fov: 50, set: (me, k, q) => ({ at: [me.s + lerp(-2.2, 1.6, k), q.side * 3.5, 1.15], to: [me.s + 0.3, me.lane, 0.95] }) },
  { from: -3, to: -1.2, pace: 0.8, fov: 42, set: (me, k, q) => ({ at: [me.s + lerp(8.5, 5.5, k), -q.side * 3.4, 0.75], to: [me.s, me.lane, 1.05] }) },
  { from: -1.2, to: 1.3, pace: 0.45, fov: 46, set: (me, k, q) => ({ at: [q.end + 11, q.side * 3.4, 1.2], to: [me.s, me.lane * 0.7, lerp(1.7, 1.2, k)] }) },
  { from: -0.6, to: 0.8, pace: 0.2, fov: 50, set: (me, k, q) => ({ at: [q.end + 0.4, q.side * 3.5, 1.1], to: [q.end + (me.s - q.end) * 0.55, me.lane * 0.6, 1] }) },
];
/** Ile sekund trwa cała powtórka. */
export const LENGTH = SHOTS.reduce((a, q) => a + (q.to - q.from) / q.pace, 0);

/** Odtwarza zapis. ride wygląda dla sceny jak zwykły przejazd, tylko nikt w nim nie liczy fizyki. */
export class Replay {
  constructor(film) {
    this.film = film; const me = this.me = film.cast.find(a => a.actor.me).actor;
    this.ride = { me, riders: [me], route: film.route, rider: { ftp: film.ftp }, fest: film.fest, ghostRider: null, trail: [], active: null, course: null, phase: 'jazda' };
    this.again();
  }
  /** Od początku. Zapis krótszy od pierwszych ujęć zaczyna się tam, gdzie są już dane. */
  again() {
    const first = this.film.cast.find(a => a.actor.me).rows[0][0] - this.film.line; this.no = Math.max(0, SHOTS.findIndex(q => q.to > first + 0.4));
    this.t = Math.max(SHOTS[this.no].from, first); this.over = false; this.fresh = true; this.crossed = false; this.#stand();
  }
  get #stop() { return Math.min(SHOTS[this.no].to, this.film.end - this.film.line); }
  /** Przesuwa czas o dt sekund na zegarze widza. Zwraca, ile minęło na trasie. */
  step(dt) {
    if (this.over) return 0;
    const go = dt * SHOTS[this.no].pace; this.t += go;
    if (this.t >= this.#stop) { if (this.no < SHOTS.length - 1) { this.t = SHOTS[++this.no].from; this.fresh = true; this.crossed = false; } else { this.t = this.#stop; this.over = true; } }
    this.#stand(); return go;
  }
  /** Prawda raz w każdym ujęciu, w chwili gdy koło mija kreskę. */
  line() { const now = this.t >= 0 && !this.crossed; if (now) this.crossed = true; return now; }
  /** Ustawia wszystkich tam, gdzie byli w tej chwili. Kogo wtedy nie nagrano, tego nie ma w kadrze. */
  #stand() {
    const { film, ride } = this, t = film.line + this.t; ride.riders = [];
    for (const { actor, rows } of film.cast) {
      let i = rows.findIndex(r => r[0] > t); if (i < 0) i = rows.length - 1;
      const b = rows[i], a = rows[Math.max(0, i - 1)], k = b[0] > a[0] ? clamp((t - a[0]) / (b[0] - a[0]), 0, 1) : 0;
      if (!actor.me && (t < rows[0][0] - GAP || t > b[0] + GAP * 2 || b[0] - a[0] > 1)) continue;
      FIELDS.forEach((f, n) => { actor[f] = lerp(a[n + 1], b[n + 1], k); }); ride.riders.push(actor);
    }
    ride.phase = this.t < 0 ? 'jazda' : 'meta';
  }
  /** Miejsce kamery i punkt, na który patrzy: [metr trasy, pas, metry nad drogą]. Strona zmienia się tylko między ujęciami. */
  camera() {
    const q = SHOTS[this.no]; if (this.fresh) { this.side = this.#side(); this.fresh = false; }
    return { ...q.set(this.me, smooth(0, 1, (this.t - q.from) / (q.to - q.from)), { side: this.side, end: this.film.route.length }), fov: q.fov };
  }
  /** Strona, z której mniej osób zasłania kolarza. Przy remisie dalsza, bo widać z niej więcej. */
  #side() {
    const { me, ride } = this, block = d => ride.riders.filter(r => r !== me && Math.abs(r.s - me.s) < 3 && (r.lane - me.lane) * d > 0.3).length, far = me.lane > 0 ? -1 : 1;
    return block(far) > block(-far) ? -far : far;
  }
}

/** Ekran powtórki: obraz na całym ekranie, a na dole dwa przyciski i różnica na kresce. */
export function powtorka(app, out) {
  const { close } = out.film, gap = close && (close.gap < 0.05 ? 'o włos' : `${num(close.gap, 1)} s`);
  return h('section.film', h('p.kto', { hidden: true }, close ? `${close.name}: ${gap} ${close.ahead ? 'przed Tobą' : 'za Tobą'}` : ''),
    h('div.actions', h('button.btn', { onclick: () => app.film.again() }, 'Jeszcze raz'), h('button.btn.main', { onclick: () => app.endReplay() }, 'Wróć do wyniku')));
}
