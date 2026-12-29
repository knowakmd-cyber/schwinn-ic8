// Przejazdy na innym rowerze, wpisane ręcznie: ile są warte i jak wchodzą do profilu. Same zasady, bez ekranu.
// Wpis leży w p.rides obok zwykłych jazd, z trybem 'poza'. Liczy się do kalendarza, celu tygodnia, kondycji i planu Haliny.
// Nie ma mocy, medali ani trasy, więc nie rusza rekordów, FTP ani rankingu domowników, w którym każdy jeździ na tym samym rowerze.

import { clamp, countsForGoal, dayKey, isOutside, num, weekKey } from './util.js';
import { steadySpeed } from './physics.js';
import { challenge } from './sezon.js';
import * as P from './profile.js';

export const BACK = 30; // tyle dni wstecz można dopisać przejazd
export const PLACES = [{ id: 'stacjonarny', name: 'Rower stacjonarny' }, { id: 'teren', name: 'Rower na dworze' }];
/**
 * Ile obciążenia daje godzina jazdy przy danym wysiłku. Skala jest ta sama co w pytaniu po treningu.
 * Godzina na granicy możliwości to 100 punktów, tak samo jak przy liczeniu z mocy.
 */
export const HOUR = { 2: 30, 4: 50, 6: 70, 8: 100, 10: 140 };
export const FELT = { 2: 'lekki', 4: 'umiarkowany', 6: 'duży', 8: 'bardzo duży', 10: 'maksymalny' }; // wysiłek jaki?
export const TALK = { 2: 'Rozmawiasz swobodnie.', 4: 'Rozmawiasz, ale oddech jest głębszy.', 6: 'Starcza tchu na krótkie zdania.', 8: 'Starcza tchu na pojedyncze słowa.', 10: 'Nie da się rozmawiać.' };

const noon = day => { const [y, m, d] = day.split('-').map(Number); return new Date(y, m - 1, d, 12); };
export const shiftDay = (day, n) => { const [y, m, d] = day.split('-').map(Number); return dayKey(new Date(y, m - 1, d + n, 12)); };
export const firstDay = (now = new Date()) => shiftDay(dayKey(now), -BACK);
export const mayNote = (day, now = new Date()) => day <= dayKey(now) && day >= firstDay(now);

/** Pusty formularz. Dystans, przewyższenie i tętno można pominąć. */
export const blank = (day = dayKey()) => ({ day, place: 'stacjonarny', min: 30, rpe: 4, km: null, up: null, hr: null });
/** Formularz z zapisanego wpisu, do poprawienia. */
export const entryOf = r => ({ day: r.day, place: r.where, min: Math.round(r.sec / 60), rpe: r.rpe, km: r.about ? null : r.km, up: r.up || null, hr: r.hr ?? null });

/** Co jest nie tak z wpisem albo pusty tekst. NaN oznacza pole, w którym nie ma liczby. */
export function trouble(e, now = new Date()) {
  const out = (v, lo, hi) => v !== null && !(v >= lo && v <= hi);
  if (!/^\d{4}-\d\d-\d\d$/.test(e.day ?? '') || e.day > dayKey(now)) return 'Wybierz dzień, w którym był przejazd.';
  if (e.day < firstDay(now)) return `Przejazd można dopisać do ${BACK} dni wstecz.`;
  if (e.min === null || out(e.min, 1, 720)) return 'Wpisz, ile minut trwał przejazd, od 1 do 720.';
  if (out(e.km, 0.1, 500)) return 'Dystans wpisz w kilometrach, od 0,1 do 500, albo zostaw puste pole.';
  if (e.km !== null && e.km / (e.min / 60) > 60) return `To byłoby średnio ${num(e.km / (e.min / 60))} km/h. Sprawdź czas i dystans.`;
  if (e.place === 'teren' && out(e.up, 0, 9000)) return 'Metry w górę wpisz od 0 do 9000 albo zostaw puste pole.';
  if (out(e.hr, 40, 230)) return 'Średnie tętno wpisz od 40 do 230 albo zostaw puste pole.';
  return '';
}

/** Im dłuższa jazda, tym mniejszy średni wysiłek da się utrzymać, więc długi przejazd „na maksa” nie dostaje punktów bez końca. */
const ceiling = min => 100 * (60 / min) ** (min <= 60 ? 0.5 : 0.2);
/** Ile wart jest przejazd: obciążenie, dystans (z równań jazdy po płaskim, gdy nikt go nie wpisał), kalorie i nagroda. */
export function worth(p, e) {
  const min = Math.max(1, e.min || 0), rate = Math.min(HOUR[e.rpe], ceiling(min)), intensity = Math.sqrt(rate / 100), watts = p.ftp * intensity, sec = Math.round(min * 60), about = e.km === null;
  const km = about ? Math.round(steadySpeed(watts, 0, P.bodyOf(p)) * sec / 100) / 10 : e.km, kj = Math.round(watts * sec / 1000), full = sec >= 480;
  // Połowa tego, co daje podobna jazda w grze, bo tu nie ma bram, medali ani rytmu.
  return { sec, intensity, load: (sec / 3600) * rate, km, about, kj, kcal: Math.round(P.burned(kj, sec, p.kg)), xp: full ? Math.round(Math.min(min, 180) * 10 * intensity ** 1.2) : 0, coins: full ? clamp(Math.round(min / 4), 2, 25) : 0 };
}
/** Zwykła jazda tej osoby w grze, w punktach obciążenia. Null, gdy jazd jest za mało, żeby porównywać. */
export function usual(p) {
  const list = p.rides.filter(r => !isOutside(r) && countsForGoal(r) && r.load > 0).slice(-10).map(r => r.load).sort((a, b) => a - b);
  return list.length < 3 ? null : list[Math.floor(list.length / 2)];
}

/** Numer jazdy to jej pora. Dwa urządzenia dopisujące coś do tego samego dnia dostają różne numery. */
function newId(p, day, now) {
  const taken = new Set([...p.rides.map(r => r.id), ...(p.dropped ?? [])]); let id = day === dayKey(now) ? now.getTime() : noon(day).getTime() + (now.getTime() % 3600e3);
  while (taken.has(id)) id++;
  return id;
}
/** Dopisuje przejazd i zwraca to samo co finishRide, więc trenerka ocenia go tak jak każdą jazdę. coach(ride, out, xp) */
export function noteOutside(p, e, now = new Date(), coach = null) {
  const q = worth(p, e), before = P.levelOf(p.xp).level, stationary = e.place !== 'teren', t = p.totals;
  const ride = {
    id: newId(p, e.day, now), day: e.day, mode: 'poza', where: stationary ? 'stacjonarny' : 'teren', name: PLACES.find(x => x.id === (stationary ? 'stacjonarny' : 'teren')).name,
    sec: q.sec, km: q.km, up: stationary ? 0 : Math.round(e.up ?? 0), kj: q.kj, kcal: q.kcal, avg: 0, np: 0, max: 0, hr: e.hr === null ? null : Math.round(e.hr), eff: null,
    intensity: q.intensity, load: q.load, rpe: e.rpe, flow: 0, medals: {}, newRoute: false, complete: false,
  };
  if (q.about) ride.about = true;
  const xp = [{ label: 'Przejazd', value: q.xp }], out = { ride, result: { samples: [] }, records: [], news: [], postcards: [], xp };
  // W minionym tygodniu nagradzamy tylko to, co domknął ten wpis, a nie zadania, które były zrobione już wcześniej.
  const week = weekKey(noon(e.day)); if (week !== weekKey(now)) p.tasksDone[week] = [...new Set([...(p.tasksDone[week] ?? []), ...P.weeklyTasks(p, week).filter(x => x.done).map(x => x.id)])];
  p.rides.push(ride); p.rides.sort((a, b) => a.id - b.id);
  t.km += ride.km; t.up += ride.up; t.sec += ride.sec; p.coins += q.coins;
  const gave = ride.gave = { xp: q.xp, coins: q.coins, goals: P.milestones(p, e.day, out, xp, now) };
  coach?.(ride, out, xp);
  p.xp += xp.reduce((a, x) => a + x.value, 0);
  out.badges = P.awardBadges(p); p.xp += out.badges.length * 50; p.coins += out.badges.length * 10;
  if (out.badges.length) xp.push({ label: out.badges.length > 1 ? 'Nowe odznaki' : 'Nowa odznaka', value: out.badges.length * 50 });
  gave.goals.push(...out.badges.filter(b => BY_SUMS.has(b.badge.id)).map(b => ({ kind: 'odznaka', id: b.badge.id, tier: b.tier, xp: 50, coins: 10 })));
  out.levelBefore = before; out.level = P.levelOf(p.xp); out.coins = q.coins + gave.goals.reduce((a, g) => a + g.coins, 0);
  return out;
}

/** Odznaki za sumy i regularność. Pomyłka we wpisie nie może zostawić po sobie odznaki. */
const BY_SUMS = new Set(['dystans', 'wspinacz', 'jazdy', 'dluga', 'miesiace', 'seria']);
const less = (v, d) => Math.max(0, v - (d ?? 0));
/** Czy cel osiągnięty dzięki temu wpisowi nadal jest osiągnięty bez niego. Jeśli nie, znika razem z nagrodą. */
function stands(p, g, week, now) {
  if (g.kind === 'zadanie') { const ok = P.weeklyTasks(p, week).some(t => t.id === g.id && t.done); if (!ok) p.tasksDone[week] = (p.tasksDone[week] ?? []).filter(id => id !== g.id); return ok; }
  if (g.kind === 'miesiac') { const had = p.months[g.id]; delete p.months[g.id]; const ok = challenge(p, g.id).done; if (ok && had) p.months[g.id] = had; return ok; }
  if (g.kind === 'cel') { const ok = P.ridesInWeek(p, week).filter(countsForGoal).length >= p.goal; if (!ok) { delete p.weeksDone[week]; p.totals.bestStreak = Math.max(g.best ?? 0, P.streak(p, now)); } return ok; }
  const b = P.BADGES.find(x => x.id === g.id), ok = !b || b.value(p) + 1e-6 >= b.tiers[g.tier - 1];
  if (!ok && p.badges[g.id]?.tier >= g.tier) { if (g.tier > 1) p.badges[g.id] = { ...p.badges[g.id], tier: g.tier - 1 }; else delete p.badges[g.id]; }
  return ok;
}
/** Usuwa wpis razem z tym, co dał. Numer zostaje na liście, żeby drugie urządzenie nie przywróciło go przy łączeniu. */
export function dropOutside(p, id, now = new Date()) {
  const i = p.rides.findIndex(r => r.id === id && isOutside(r)); if (i < 0) return null;
  const [ride] = p.rides.splice(i, 1), t = p.totals, week = weekKey(noon(ride.day)), gave = ride.gave ?? { xp: 0, coins: 0, goals: [] };
  t.km = less(t.km, ride.km); t.up = less(t.up, ride.up); t.sec = less(t.sec, ride.sec);
  p.dropped = [...(p.dropped ?? []), id].slice(-60);
  p.xp = less(p.xp, gave.xp); p.coins = less(p.coins, gave.coins);
  // Odznaki na końcu, bo zależą od reszty, i od najwyższego stopnia, bo jeden wpis mógł dać dwa naraz.
  const badges = gave.goals.filter(g => g.kind === 'odznaka').reverse();
  for (const g of [...gave.goals.filter(g => g.kind !== 'odznaka'), ...badges]) if (!stands(p, g, week, now)) { p.xp = less(p.xp, g.xp); p.coins = less(p.coins, g.coins); }
  return ride;
}
