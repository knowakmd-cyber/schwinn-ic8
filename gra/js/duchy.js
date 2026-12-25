// Duchy na sprintach i podjazdach: Twój rekord odcinka, rekord kogoś z domu albo Twoja średnia z ostatnich odcinków.
// Ślad ducha to odległość od początku odcinka co d sekund. Same zasady, bez ekranu.

import { clamp } from './util.js';
import { rolling, stepSpeed } from './physics.js';

export const STEP = { sprint: 1, podjazd: 5 };
export const PRIZE = { xp: 25, coins: 8 };
const KEEP = 8, LIMIT = 120;
const keyOf = (route, seg) => `${route}#${Math.round(seg.s0)}`;

/** Kto czeka na odcinkach tej trasy: { początek odcinka: { name, kind, d, s, t } albo { name, kind, watts } }. */
export function pacers(p, route, others = []) {
  const out = {};
  for (const seg of [...route.sprints, ...route.climbs]) {
    const key = keyOf(route.key, seg), mine = p.pace?.[key], home = mine ? null : others.filter(o => o.p.pace?.[key]).sort((a, b) => a.p.pace[key].t - b.p.pace[key].t)[0], last = p.form?.[seg.type] ?? [];
    if (mine) out[Math.round(seg.s0)] = { ...mine, name: 'Twój rekord', kind: 'rekord' };
    else if (home) out[Math.round(seg.s0)] = { ...home.p.pace[key], name: `Rekord: ${home.name}`, kind: 'dom' };
    else if (last.length) out[Math.round(seg.s0)] = { watts: (last.reduce((a, b) => a + b, 0) / last.length) * 1.02, name: 'Twoja średnia', kind: 'forma' };
  }
  return out;
}

export class Pacer {
  /** v: prędkość, z którą wjeżdżasz na odcinek. Duch średniej startuje z taką samą. */
  constructor(info, seg, route, body, v) {
    this.info = info; this.seg = seg; this.len = seg.s1 - seg.s0; this.route = route; this.after = 0; this.gap = 0;
    if (info.s) Object.assign(this, { d: info.d, path: info.s, t: info.t });
    else {
      this.d = STEP[seg.type]; this.path = [0];
      let s = 0, t = 0, u = Math.max(v, 1.5);
      while (s < this.len && t < 5400) { const at = seg.s0 + s; u = stepSpeed(u, info.watts, route.gradeAt(at), 0.25, { ...body, crr: rolling(route.crrAt(at), body) }); s += u * 0.25; t += 0.25; if (t % this.d === 0 && s < this.len) this.path.push(s); }
      this.t = t - (s - this.len) / Math.max(u, 0.5);
    }
    this.rider = { id: 'duch', ghost: true, name: info.name, color: 0xf4f1e8, s: seg.s0, v, lane: -2.1, laneTo: -2.1, cadence: 85, crank: 0, draft: 0, power: 0, grade: 0 };
  }
  /** Gdzie duch jest po t sekundach. Za metą odcinka jedzie dalej ostatnim tempem. */
  at(t) {
    const { path, d, len } = this, i = Math.floor(t / d), end = path.length - 1;
    if (t >= this.t) return len + (t - this.t) * this.pace;
    if (i >= end) { const t0 = end * d; return path[end] + (len - path[end]) * clamp((t - t0) / Math.max(this.t - t0, 0.01), 0, 1); }
    return path[i] + (path[i + 1] - path[i]) * (t / d - i);
  }
  get pace() { const { path, d, len, t } = this, end = path.length - 1; return Math.max(1.5, (len - path[end]) / Math.max(t - end * d, 0.3) > 25 ? len / t : (len - path[end]) / Math.max(t - end * d, 0.3)); }
  /** Po ilu sekundach duch był w tym miejscu odcinka. */
  when(dist) {
    const { path, d, len } = this, end = path.length - 1;
    if (dist >= path[end]) { const t0 = end * d; return t0 + (this.t - t0) * clamp((dist - path[end]) / Math.max(len - path[end], 0.01), 0, 1); }
    let a = 0, b = end; while (b - a > 1) { const m = (a + b) >> 1; if (path[m] <= dist) a = m; else b = m; }
    return (a + (dist - path[a]) / Math.max(path[b] - path[a], 0.01)) * d;
  }
  /** time: czas gracza na odcinku, me: jego miejsce. gap: przewaga nad duchem w sekundach. */
  step(dt, time, me) {
    const r = this.rider, s = this.seg.s0 + this.at(time);
    r.v = Math.max(0, (s - r.s) / Math.max(dt, 0.001)); r.s = s; r.grade = this.route.gradeAt(s); r.crank += (85 / 60) * Math.PI * 2 * dt;
    this.gap = this.when(clamp(me - this.seg.s0, 0, this.len)) - time;
  }
}

/** Po jeździe: nowy rekord odcinka zostawia ślad, a moc trafia do średniej. */
export function notePace(p, route, medal, best, day) {
  const key = `${route}#${medal.s0}`, list = ((p.form ??= {})[medal.type] ??= []);
  list.push(medal.watts); if (list.length > KEEP) list.shift();
  if (medal.trace && (best || !p.pace[key])) { delete p.pace[key]; p.pace[key] = { ...medal.trace, t: Math.round(medal.time * 10) / 10, day }; }
  trimPace(p);
}
/** Najdawniej poprawiane ślady ustępują miejsca nowym. */
export function trimPace(p, keep = LIMIT) { const keys = Object.keys(p.pace ?? {}); for (const k of keys.slice(0, Math.max(0, keys.length - keep))) delete p.pace[k]; }
