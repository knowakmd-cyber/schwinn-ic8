// Ranking: kto w tym tygodniu, w tym miesiącu albo od początku zrobił najwięcej. Same zasady, bez ekranu.
// Wszystko liczy się z jazd i rekordów zapisanych w profilach. Nie potrzebuje więc osobnego zapisu i obejmuje też osoby
// z innych urządzeń połączonych przez serwer. list: [{ id, name, p, me }], tak jak w druzyna.js.

import { count, dayKey, isOutside, num, shiftMonth, shiftWeek, weekKey } from './util.js';
import { countsForGoal } from './profile.js';
import { CLIMBS, SCALES, logOf } from './gory.js';
import { LEVELS } from './tor.js';

export const PERIODS = [{ id: 'tydzien', name: 'Ten tydzień' }, { id: 'miesiac', name: 'Ten miesiąc' }, { id: 'zawsze', name: 'Od początku' }];
/** Pierwszy dzień okresu i pierwszy dzień po nim. back: ile okresów wstecz. */
export function span(period, now = new Date(), back = 0) {
  if (period === 'zawsze') return ['', '9999'];
  if (period === 'miesiac') { const m = shiftMonth(dayKey(now).slice(0, 7), -back); return [`${m}-01`, `${shiftMonth(m, 1)}-01`]; }
  const w = shiftWeek(weekKey(now), -back); return [w, shiftWeek(w, 1)];
}
/** Przejazdy na innych rowerach tu się nie liczą, bo każdy rower mierzy inaczej, a wpisuje się je z pamięci. */
const ridesIn = (p, [from, to]) => p.rides.filter(r => r.day >= from && r.day < to && !isOutside(r));

const total = f => rides => rides.reduce((a, r) => { const v = f(r); return Number.isFinite(v) ? a + v : a; }, 0);
const hours = min => (min < 60 ? `${min} min` : `${Math.floor(min / 60)} h${min % 60 ? ` ${min % 60} min` : ''}`);
const power = (w, name) => ({ id: `p${w}`, name, power: w, digits: 2, value: (rides, p) => Math.max(0, ...rides.map(r => r[`p${w}`] ?? 0)) / p.kg, text: v => `${num(v, 2)} W/kg` });
/** digits: do ilu miejsc po przecinku wynik jest zaokrąglany. Kto ma na ekranie tyle samo, ma też to samo miejsce. */
export const MEASURES = [
  { id: 'wysilek', name: 'Wysiłek', digits: 0, value: total(r => r.load), text: v => `${num(v)} pkt` },
  { id: 'km', name: 'Kilometry', digits: 1, value: total(r => r.km), text: v => `${num(v, 1)} km` },
  { id: 'gora', name: 'W górę', digits: 0, value: total(r => r.up), text: v => `${num(v)} m` },
  { id: 'czas', name: 'Czas', digits: 0, value: total(r => r.sec / 60), text: hours },
  { id: 'jazdy', name: 'Jazdy', digits: 0, value: rides => rides.filter(countsForGoal).length, text: v => count(v, 'jazda', 'jazdy', 'jazd') },
  { id: 'medale', name: 'Medale', digits: 0, value: total(r => Object.values(r.medals ?? {}).reduce((a, n) => a + n, 0)), text: v => count(v, 'medal', 'medale', 'medali') },
  power(5, '5 sekund'), power(60, '1 minuta'), power(300, '5 minut'), power(1200, '20 minut'),
];
export const measureById = id => MEASURES.find(m => m.id === id) ?? MEASURES[0];
const score = (m, p, when) => { const k = 10 ** m.digits; return Math.round(m.value(ridesIn(p, when), p) * k) / k; };

/** Tabela jednej miary, od najlepszej osoby. Kto nic jeszcze nie zrobił, jest na końcu i nie ma miejsca. */
export function table(list, measure, period, now = new Date(), back = 0) {
  const m = measureById(measure), when = span(period, now, back), rows = list.map(x => ({ ...x, value: score(m, x.p, when) })).sort((a, b) => b.value - a.value);
  return rows.map(x => ({ ...x, place: x.value > 0 ? 1 + rows.filter(q => q.value > x.value).length : null, share: rows[0].value > 0 ? x.value / rows[0].value : 0 }));
}
/** Zwycięzcy poprzednich tygodni albo miesięcy, w których ktokolwiek jechał: { from, to, names, value, me }. */
export function winners(list, measure, period, now = new Date(), n = 6) {
  if (period === 'zawsze') return [];
  const first = list.flatMap(x => x.p.rides.filter(r => !isOutside(r)).map(r => r.day)).sort()[0], out = []; if (!first) return out;
  for (let back = 1; out.length < n; back++) {
    const [from, to] = span(period, now, back); if (to <= first) break;
    const top = table(list, measure, period, now, back).filter(x => x.place === 1); if (top.length) out.push({ from, to, names: top.map(x => x.name), value: top[0].value, me: top.some(x => x.me) });
  }
  return out;
}

/** Dwie osoby obok siebie: wszystkie miary, a na koniec czasy na wspólnych trasach. lead: 1, gdy lepsza jest pierwsza. */
export function duel(a, b, period, now = new Date()) {
  const when = span(period, now), rows = MEASURES.map(m => { const x = score(m, a.p, when), y = score(m, b.p, when); return { m, a: x, b: y, lead: Math.sign(x - y) }; });
  const both = sharedRoutes([a, b]).map(q => Math.sign(q.times.find(t => t.id === b.id).time - q.times.find(t => t.id === a.id).time));
  return { rows, wins: rows.filter(q => q.lead > 0).length, losses: rows.filter(q => q.lead < 0).length, routes: both.length ? { n: both.length, a: both.filter(v => v > 0).length, b: both.filter(v => v < 0).length } : null };
}

// ---------- rekordy ----------
const sorted = times => times.sort((a, b) => a.time - b.time);
const who = x => ({ id: x.id, name: x.name, me: Boolean(x.me) });
/** Trasy, na których czas mają co najmniej dwie osoby, od ostatnio jechanej. Czas liczy się w całych sekundach, tak jak na ekranie. */
export function sharedRoutes(list) {
  const all = new Map();
  for (const x of list) for (const [key, r] of Object.entries(x.p.routes)) {
    if (!r.best) continue;
    const q = all.get(key) ?? { key, name: r.name, last: '', times: [] }; q.times.push({ ...who(x), time: Math.round(r.best) }); if ((r.last ?? '') > q.last) q.last = r.last; all.set(key, q);
  }
  return [...all.values()].filter(q => q.times.length > 1).map(q => ({ ...q, times: sorted(q.times) })).sort((a, b) => (a.last < b.last ? 1 : a.last > b.last ? -1 : 0));
}
/** Słynne podjazdy, które ktoś już zdobył, osobno dla każdej skali. Najpierw te, na których jest się z kim porównać. */
export function sharedClimbs(list) {
  const out = [];
  for (const info of CLIMBS) for (const scale of SCALES) {
    const times = list.flatMap(x => { const sec = logOf(x.p, info.id).best[scale]; return sec ? [{ ...who(x), time: Math.round(sec) }] : []; }); if (times.length) out.push({ info, scale, times: sorted(times) });
  }
  return out.sort((a, b) => b.times.length - a.times.length);
}
/** Punkty na torach z tego tygodnia. */
export function courses(list, now = new Date()) {
  const week = weekKey(now);
  return LEVELS.map(level => ({ level, scores: list.flatMap(x => { const b = x.p.tor.week === week ? x.p.tor.best[level.id] : null; return b ? [{ ...who(x), score: b.score, medal: b.medal }] : []; }).sort((a, b) => b.score - a.score) })).filter(q => q.scores.length);
}

/** Co ta jazda zmieniła w tabeli tygodnia i na tej trasie. Profil ma już dopisaną jazdę. Null, gdy nie ma się z kim porównać. */
export function noteRank(list, ride, now = new Date()) {
  if (list.length < 2) return null;
  const rows = table(list, 'wysilek', 'tydzien', now), i = rows.findIndex(x => x.me), me = rows[i]; if (!me?.place) return null;
  const was = table(list.map(x => (x.me ? { ...x, p: { ...x.p, rides: x.p.rides.filter(r => r.id !== ride.id) } } : x)), 'wysilek', 'tydzien', now).find(x => x.me).place;
  const ahead = rows.filter(x => x.value > me.value).at(-1), next = rows.find(x => !x.me && x.value <= me.value), route = ride.complete && !ride.group && !ride.chase ? sharedRoutes(list).find(q => q.key === ride.route) : null, k = route ? route.times.findIndex(t => t.me) : -1;
  return { place: me.place, was, points: me.value, ahead: ahead ? { name: ahead.name, gap: ahead.value - me.value } : null, next: next ? { name: next.name, gap: me.value - next.value, idle: !next.place } : null,
    route: k < 0 ? null : { place: 1 + route.times.filter(t => t.time < route.times[k].time).length, of: route.times.length, first: route.times.find(t => !t.me), gap: route.times[k].time - route.times.find(t => !t.me).time } };
}
