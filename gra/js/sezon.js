// Co przynosi kalendarz: jazda sylwestrowa z fajerwerkami i wyzwanie na każdy miesiąc. Same zasady, bez ekranu.

import { clamp, count, dayKey, num } from './util.js';
import { VERSION } from './route.js';

// ---------- sylwester ----------
/** Trzy długości. Trasy są stałe: nocny Wrocław, a meta niedaleko Hali Stulecia. */
export const NIGHTS = [
  { id: 'krotka', name: 'Krótka', km: 5.5, seed: 'sylwester1', note: 'Od Rynku pod Halę Stulecia.' },
  { id: 'srednia', name: 'Średnia', km: 11, seed: 'sylwester4', note: 'Przez wyspy i mosty, z trzema sprintami.' },
  { id: 'dluga', name: 'Długa', km: 19, seed: 'sylwester17', note: 'Cały Wrocław nocą, dla wytrwałych.' },
];
export const NIGHT_PRIZE = { coins: 100, xp: 200 };
export const nightSpec = id => { const q = NIGHTS.find(n => n.id === id) ?? NIGHTS[0]; return { v: VERSION, seed: q.seed, kind: 'plaska', biome: 'wroclaw', steep: 0.8, km: q.km }; };
/** Od 27 grudnia do 6 stycznia: { year }, czyli rok, który się wtedy zaczyna. Poza tym null. */
export function newYear(now = new Date()) {
  const m = now.getMonth(), d = now.getDate();
  return m === 11 && d >= 27 ? { year: now.getFullYear() + 1 } : m === 0 && d <= 6 ? { year: now.getFullYear() } : null;
}
/** Kto może ruszyć na jazdę sylwestrową. Demo ma ją przez cały rok. */
export const nightRide = (p, now = new Date()) => newYear(now) ?? (p.demo ? { year: now.getFullYear() + 1 } : null);
/** W sylwestra i Nowy Rok pojedyncze fajerwerki widać nad każdym miastem po zmroku. */
export const eve = (now = new Date()) => (now.getMonth() === 11 && now.getDate() === 31) || (now.getMonth() === 0 && now.getDate() === 1);

/** Odliczanie do północy: ostatnie dziesięć sekund przed metą przy bieżącej prędkości. Nigdy się nie cofa. */
export class Midnight {
  left = null;
  /** gap: metry do mety, v: prędkość. Zwraca nową liczbę, gdy właśnie się zmieniła. */
  step(gap, v) {
    const eta = Math.ceil(gap / Math.max(v, 2)); if (eta > 10 || eta < 1 || (this.left !== null && eta >= this.left)) return null;
    return (this.left = eta);
  }
}
/** Ile fajerwerków na sekundę: pojedyncze po drodze, gęste przed metą i wielki finał za nią. */
export const salvo = (ride, now) => (!ride.fest ? (eve(now) ? 0.09 : 0) : ride.phase === 'meta' ? 3.2 : ride.phase !== 'jazda' ? 0.35 : ride.route.length - ride.me.s < 350 ? 1.5 : 0.2);

/** Zapisuje ukończoną jazdę sylwestrową. Nagroda jest raz na rok, a koszulka zostaje na stałe. */
export function noteNight(p, year, day) {
  if (p.nights[year]) return { year, first: false };
  p.nights[year] = day; const shirt = !p.trophies.includes('sylwester'); if (shirt) p.trophies.push('sylwester');
  return { year, first: true, shirt, ...NIGHT_PRIZE };
}

// ---------- wyzwania miesiąca ----------
const sum = (rides, of) => rides.reduce((a, r) => a + of(r), 0), days = rides => new Set(rides.map(r => r.day)).size, lands = rides => new Set(rides.filter(r => r.complete).map(r => r.biome)).size;
const plus = n => count(n, 'jazdę', 'jazdy', 'jazd'), legs = p => clamp(p.ftp / p.kg / 2, 0.7, 1.6);
/** Dwanaście wyzwań, po jednym na miesiąc. want: cel na cały miesiąc, a to: do jakiej liczby go zaokrąglić. */
export const MONTHS = [
  { name: 'Nowy rok, nowy nawyk', icon: 'kalendarz', text: n => `Jedź w ${count(n, 'dniu', 'różnych dniach', 'różnych dniach')}`, value: days, want: p => p.goal * 3.2, to: 1 },
  { name: 'Zimowa baza', icon: 'zegar', text: n => `Jedź łącznie ${num(n)} minut`, unit: 'min', value: rs => sum(rs, r => r.sec / 60), want: p => p.goal * 100, to: 10 },
  { name: 'Wiosenne pagórki', icon: 'gora', text: n => `Zbierz ${num(n)} metrów w górę`, unit: 'm', value: rs => sum(rs, r => r.up), want: p => p.goal * 230 * legs(p), to: 50 },
  { name: 'Nieznane drogi', icon: 'mapa', text: n => `Odkryj ${count(n, 'nową trasę', 'nowe trasy', 'nowych tras')}`, value: rs => rs.filter(r => r.newRoute).length, want: p => p.goal + 2, to: 1 },
  { name: 'Majowe kilometry', icon: 'droga', text: n => `Przejedź ${num(n)} km`, unit: 'km', value: rs => sum(rs, r => r.km), want: p => p.goal * 44 * legs(p) ** 0.4, to: 5 },
  { name: 'Najdłuższe dni', icon: 'zegar', text: n => `Zrób ${plus(n)} po co najmniej 30 minut`, value: rs => rs.filter(r => r.sec >= 1800).length, want: p => p.goal * 1.6, to: 1 },
  { name: 'Lipiec ścigania', icon: 'flaga', text: n => `Ukończ ${count(n, 'wyścig', 'wyścigi', 'wyścigów')}`, value: rs => rs.filter(r => r.mode === 'wyscig' && r.place).length, want: p => p.goal + 1, to: 1 },
  { name: 'Górskie wakacje', icon: 'szczyt', text: n => `Zbierz ${num(n)} metrów w górę`, unit: 'm', value: rs => sum(rs, r => r.up), want: p => p.goal * 270 * legs(p), to: 50 },
  { name: 'Powrót do planu', icon: 'tarcza', text: n => `Zrób ${count(n, 'trening', 'treningi', 'treningów')} z planem`, value: rs => rs.filter(r => r.mode === 'trening' && r.accuracy !== undefined).length, want: p => p.goal * 1.6, to: 1 },
  { name: 'Złota jesień', icon: 'podium', text: n => `Zdobądź ${count(n, 'medal', 'medale', 'medali')} na trasach`, value: rs => sum(rs, r => Object.values(r.medals ?? {}).reduce((a, n) => a + n, 0)), want: p => p.goal * 6, to: 1 },
  { name: 'Listopadowy rytm', icon: 'fala', text: n => `Jedź ${num(n)} minut w rytmie ×3`, unit: 'min', value: rs => sum(rs, r => (r.flow ?? 0) / 60), want: p => p.goal * 18, to: 5 },
  { name: 'Grudzień w podróży', icon: 'kompas', text: n => `Ukończ trasy w ${count(n, 'krainie lub mieście', 'krainach lub miastach', 'krainach lub miastach')}`, value: lands, want: () => 4, to: 1 },
];
export const MONTH_PRIZE = { coins: 150, xp: 300 };
/** Od tego miesiąca gra liczy wyzwania. */
export const FIRST = '2026-12';
export const monthOf = day => day.slice(0, 7);
export const monthsDone = p => Object.keys(p.months).length;

/** Wyzwanie miesiąca RRRR-MM. Kto dołączył w jego trakcie, ma cel mniejszy o dni, których już nie było. */
export function challenge(p, month = monthOf(dayKey())) {
  const [y, m] = month.split('-').map(Number), q = MONTHS[m - 1], all = new Date(y, m, 0).getDate(), late = monthOf(p.created) === month ? Number(p.created.slice(8)) - 1 : 0;
  const target = Math.max(q.to, Math.round((q.want(p) * (all - late)) / all / q.to) * q.to), value = Math.min(target, q.value(p.rides.filter(r => r.day.startsWith(month)))), stamped = p.months[month];
  // Zdobyte zostaje zdobyte, nawet gdy później zmieni się FTP albo cel tygodnia.
  return { month, name: q.name, icon: q.icon, text: q.text(target), unit: q.unit ?? '', target, value: stamped ? target : value, done: Boolean(stamped) || value >= target };
}
/** Po każdej jeździe: czy to ona domknęła wyzwanie. */
export function noteMonth(p, day) {
  const month = monthOf(day), c = challenge(p, month); if (month < FIRST || p.months[month] || !c.done) return null;
  p.months[month] = day; return { ...c, ...MONTH_PRIZE, n: monthsDone(p) };
}
/** Ile dni zostało do końca miesiąca, razem z dzisiejszym. */
export const daysLeft = (now = new Date()) => new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate() - now.getDate() + 1;
