// Drużyna domowa: wszyscy domownicy zbierają kilometry na jedną wspólną wyprawę. Same zasady, bez ekranu.
// Kilometry liczą się z jazd zapisanych w profilach. Wyprawę pamięta profil każdej osoby, a obowiązuje najnowsza,
// więc drużyna działa też po połączeniu urządzeń przez serwer i nie potrzebuje osobnego zapisu.

import { dayKey, rng } from './util.js';

const WIND = 1.15; // o tyle dłuższa jest zwykle droga od linii prostej między miastami
const flat = ([, a, b], [, c, d]) => { const r = Math.PI / 180, h = Math.sin(((c - a) * r) / 2) ** 2 + Math.cos(a * r) * Math.cos(c * r) * Math.sin(((d - b) * r) / 2) ** 2; return 12742 * Math.asin(Math.sqrt(h)); };

/** points: [nazwa, szerokość, długość]. sea: linia brzegu na mapce, gory: szczyty na mapce, shirt: koszulka na pamiątkę. */
export const TRIPS = [
  { id: 'sleza', name: 'Na Ślężę', note: 'Rozgrzewka na tydzień albo dwa', coins: 40, gory: [[50.865, 16.708, 1.5], [50.835, 16.73, 0.9]], points: [['Wrocław', 51.107, 17.038], ['Kobierzyce', 50.97, 16.932], ['Sobótka', 50.898, 16.744], ['Ślęża', 50.865, 16.708]] },
  { id: 'karkonosze', name: 'W Karkonosze', note: 'Przez Świdnicę i Wałbrzych pod Śnieżkę', coins: 90, gory: [[50.736, 15.74, 1.7], [50.75, 15.63, 1.1], [50.72, 15.84, 1]], points: [['Wrocław', 51.107, 17.038], ['Świdnica', 50.843, 16.488], ['Wałbrzych', 50.771, 16.284], ['Kamienna Góra', 50.783, 16.029], ['Karpacz', 50.776, 15.756], ['Śnieżka', 50.736, 15.74]] },
  { id: 'krakow', name: 'Do Krakowa', note: 'Wzdłuż Odry, a potem przez Śląsk', coins: 180, points: [['Wrocław', 51.107, 17.038], ['Oława', 50.946, 17.293], ['Brzeg', 50.86, 17.467], ['Opole', 50.675, 17.921], ['Gliwice', 50.294, 18.671], ['Katowice', 50.264, 19.024], ['Kraków', 50.062, 19.937]] },
  { id: 'morze', name: 'Nad morze', note: 'Z Wrocławia przez Poznań na plażę w Mielnie', coins: 300, shirt: 'morze', sea: [[54, 10.9], [54, 11.4], [54.18, 12.1], [54.45, 12.5], [54.3, 13.1], [54.55, 13.5], [54.15, 13.75], [53.92, 14.2], [54.03, 14.8], [54.18, 15.55], [54.26, 16.05], [54.45, 16.4], [54.59, 16.86], [54.76, 17.55], [54.83, 18.35], [54.45, 18.55], [54.35, 18.95], [54.45, 19.6], [54.95, 19.95], [54.95, 20.5], [55.3, 21], [55.9, 21.05]],
    points: [['Wrocław', 51.107, 17.038], ['Trzebnica', 51.305, 17.061], ['Rawicz', 51.609, 16.858], ['Leszno', 51.842, 16.574], ['Kościan', 52.086, 16.645], ['Poznań', 52.406, 16.925], ['Oborniki', 52.648, 16.812], ['Piła', 53.151, 16.738], ['Szczecinek', 53.707, 16.699], ['Bobolice', 53.955, 16.588], ['Koszalin', 54.194, 16.172], ['Mielno', 54.26, 16.05]] },
  { id: 'paryz', name: 'Do Paryża', note: 'Wielka wyprawa na wiele miesięcy', coins: 800, points: [['Wrocław', 51.107, 17.038], ['Legnica', 51.207, 16.155], ['Zgorzelec', 51.15, 15.008], ['Drezno', 51.05, 13.737], ['Erfurt', 50.978, 11.029], ['Frankfurt', 50.11, 8.682], ['Metz', 49.119, 6.176], ['Reims', 49.258, 4.032], ['Paryż', 48.857, 2.352]] },
].map(t => {
  const raw = [0]; for (let i = 1; i < t.points.length; i++) raw.push(raw[i - 1] + flat(t.points[i - 1], t.points[i]) * WIND);
  const km = Math.round(raw.at(-1) / 5) * 5; return { ...t, km, at: raw.map(v => (v / raw.at(-1)) * km) }; // at: kilometr każdego miasta
});
export const tripById = id => TRIPS.find(t => t.id === id);

/** Obowiązująca wyprawa: ta, którą ktoś z domu wybrał ostatnio. list: [{ id, name, p, me }] */
export const newest = list => list.map(x => x.p.team).filter(t => t && tripById(t.trip)).sort((a, b) => a.since - b.since).at(-1) ?? null;

/** Stan jednej wyprawy: kto ile dołożył, ostatnie i następne miasto. Jazda, która dowiozła do celu, jest ostatnią liczoną. */
export function measure(list, { trip, since }) {
  const t = tripById(trip), rides = list.flatMap(x => x.p.rides.filter(r => r.id >= since && r.km > 0).map(r => ({ x, id: r.id, km: r.km }))).sort((a, b) => a.id - b.id), mine = new Map(list.map(x => [x, { km: 0, rides: 0 }]));
  let total = 0, end = null; for (const r of rides) { const m = mine.get(r.x); m.km += Math.min(r.km, t.km - total); m.rides++; total += r.km; if (total >= t.km) { end = r.id; break; } }
  const i = t.at.findLastIndex(v => v <= total), last = Math.min(i, t.at.length - 1), next = end === null ? last + 1 : null;
  return { trip: t, since, total: Math.min(total, t.km), share: Math.min(1, total / t.km), left: Math.max(0, t.km - total), done: end !== null, end, last, next: next === null ? null : { name: t.points[next][0], left: t.at[next] - total, goal: next === t.at.length - 1 }, members: list.map(x => ({ id: x.id, name: x.name, me: Boolean(x.me), ...mine.get(x) })).sort((a, b) => b.km - a.km) };
}
/** Stan drużyny albo null, gdy nikt nie wybrał jeszcze wyprawy. */
export const teamState = list => { const t = newest(list); return t ? measure(list, t) : null; };

/** Wyprawy już zakończone, najstarsza pierwsza. Osoba, która nie jechała ostatnio, znajdzie tu swoją zaległą nagrodę. */
const finished = list => { const t = newest(list); if (!t) return []; return [...(t.past ?? []), ...(measure(list, t).done ? [{ trip: t.trip, since: t.since }] : [])]; };
/** Nowa wyprawa dla całego domu. Kilometry liczą się od tej chwili. */
export function setOff(p, trip, list, now = Date.now()) { p.team = { trip, since: now, past: finished(list).slice(-6) }; }
/** Każdy, kto jeździ, nosi w profilu bieżącą wyprawę, więc nie zniknie ona razem z osobą, która ją wybrała. */
export function join(p, list) { const t = newest(list), late = Boolean(t) && (p.team?.since ?? 0) < t.since; if (late) p.team = structuredClone(t); return late; }

/** Nagrody za zakończone wyprawy, których ta osoba jeszcze nie odebrała. Wystarczy przejechany kilometr. */
export function claim(p, list) {
  const out = [];
  for (const q of finished(list)) {
    const key = `${q.trip}/${q.since}`; if (p.trips[key]) continue;
    const s = measure(list, q), me = s.members.find(m => m.me); if (!s.done || !(me?.km >= 1)) continue;
    const { coins, shirt = null } = s.trip, fresh = Boolean(shirt) && !p.trophies.includes(shirt);
    p.trips[key] = dayKey(new Date(s.end)); p.coins += coins; if (fresh) p.trophies.push(shirt);
    out.push({ trip: s.trip, km: me.km, coins, shirt: fresh });
  }
  return out;
}

/** Co ta jazda dała drużynie. Profil ma już dopisaną jazdę. Null, gdy nie ma wyprawy albo skończyła się wcześniej. */
export function noteRide(p, ride, list) {
  join(p, list); const t = newest(list); if (!t || ride.id < t.since) return null;
  const now = measure(list, t), was = measure(list.map(x => (x.me ? { ...x, p: { ...x.p, rides: x.p.rides.filter(r => r.id !== ride.id) } } : x)), t); if (was.done) return null;
  return { ...now, km: ride.km, passed: now.trip.points.slice(was.last + 1, now.last + 1).map(q => q[0]) };
}

/** Pilnuje w czasie jazdy, czy drużyna właśnie nie dojechała do następnego miasta. */
export class Trek {
  constructor(state) { Object.assign(this, { trip: state.trip, base: state.total, at: state.last }); }
  /** km: ile przejechano w tej jeździe. Zwraca { name, goal, next, left } w chwili dojazdu, a poza tym null. */
  tick(km) {
    const { trip } = this, total = this.base + km; if (this.at + 1 >= trip.at.length || total < trip.at[this.at + 1]) return null;
    const i = ++this.at, goal = i === trip.at.length - 1; return { name: trip.points[i][0], goal, next: goal ? null : trip.points[i + 1][0], left: goal ? 0 : trip.at[i + 1] - total };
  }
}

/** Zmyśleni domownicy z demo. Jeżdżą od początku wyprawy co kilka dni. */
export function demoCrew(p, now = Date.now()) {
  const since = p.team?.since ?? now;
  return [['ania', 'Ania', 2.6], ['tomek', 'Tomek', 3.7]].map(([id, name, every]) => { const r = rng(id.length * 977 + every * 10), rides = []; for (let t = since + every * 40e6; t < now; t += every * 86.4e6 * r.range(0.8, 1.2)) rides.push({ id: Math.round(t), km: r.range(9, 17) }); return { id, name, p: { rides, team: null } }; });
}
