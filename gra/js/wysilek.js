// Wysiłek: ocena po treningu, tętno w mocnych odcinkach i poprawianie FTP między testami. Same zasady, bez ekranu.
// Przedziały w SHOULD i HEART to ustawienia gry. Na jakich badaniach się opierają, mówi badania.js.

import { clamp } from './util.js';
import { LADDERS, daysBetween, kindOfId, workoutById } from './training.js';
import * as P from './profile.js';

/** Odpowiedzi na pytanie „Jak ciężko było?”. Numer to miejsce na skali od 0 do 10. */
export const EFFORT = [{ id: 2, name: 'Lekko' }, { id: 4, name: 'Umiarkowanie' }, { id: 6, name: 'Ciężko' }, { id: 8, name: 'Bardzo ciężko' }, { id: 10, name: 'Na maksa' }];
/** Jak ciężki ma być dany rodzaj treningu na tej samej skali. */
const SHOULD = { baza: [2, 4], kadencja: [2, 4], tempo: [4, 6], podjazdy: [4, 6], prog: [6, 8], vo2: [6, 8], sprinty: [4, 8] };
/** Rodzaje, w których ciężar zależy wprost od FTP. */
const TUNES = new Set(['tempo', 'podjazdy', 'prog', 'vo2']);
/** Dokąd ma dojść tętno pod koniec mocnych odcinków, jako część najwyższego. */
const HEART = { prog: [0.85, 0.93], vo2: [0.89, 0.97] };
/** O ile jedna poprawka zmienia FTP i jak daleko poprawki mogą odejść od ostatniego testu. */
const STEP = 0.03, FAR = 0.08;

// ---------- tętno ----------
/** Najwyższe tętno utrzymane przez dziesięć sekund. Pojedynczy błąd opaski się nie liczy. */
export function topHeart(samples, hold = 10) {
  let best = 0;
  for (let i = 0; i + hold <= samples.length; i++) {
    let low = 999;
    for (let k = 0; k < hold && low > best; k++) low = Math.min(low, samples[i + k].h ?? 0);
    if (low < 230) best = Math.max(best, low);
  }
  return best;
}
/** Tętno maksymalne poznajemy dopiero w teście jechanym do końca. Potem może je podnieść każda jazda. */
export function noteHeart(p, ride, result) {
  const peak = topHeart(result.samples ?? []); if (peak > 40) ride.maxHr = peak;
  if (peak >= 100 && (p.heart ? peak > p.heart.max : result.reason === 'test')) p.heart = { max: peak, day: ride.day };
  const tops = (result.parts ?? []).filter(q => !q.spin && q.top).map(q => q.top), late = tops.length > 1 ? tops.slice(1) : tops; // w pierwszym odcinku tętno dopiero się rozpędza
  if (late.length && tops.length >= result.parts.length * 0.6) ride.beat = Math.round(late.reduce((a, b) => a + b, 0) / late.length);
}
const shareOf = (p, r) => (r.beat && p.heart ? Math.min(1, r.beat / p.heart.max) : null);
/** Tętno, do którego mają dojść odcinki tego rodzaju: [od, do]. Null, gdy nie wiadomo. */
export const heartAim = (p, kind) => (p.heart && HEART[kind] ? HEART[kind].map(v => Math.round(v * p.heart.max)) : null);
/** Zdanie o tętnie do oceny jazdy. */
export function heartLine(p, r) {
  const part = shareOf(p, r), aim = HEART[kindOfId(r.workout)];
  if (part === null || !aim || r.eased) return '';
  const text = `Tętno doszło w odcinkach do ${Math.round(part * 100)}% maksymalnego`;
  if (part < aim[0]) return r.accuracy >= 0.8 ? `${text}, więc jest jeszcze zapas.` : '';
  return part > aim[1] ? `${text}, a to sporo jak na ten trening.` : `${text}, czyli dokładnie tam, gdzie miało.`;
}

// ---------- FTP między testami ----------
/** Co trening mówi o FTP: 1 za niskie, -1 za wysokie, 0 w sam raz, null nic. */
export function signal(p, r) {
  const kind = kindOfId(r.workout);
  if (!TUNES.has(kind) || r.accuracy === undefined) return null;
  if (r.softened) return -1; // odcinki trzeba było złagodzić w trakcie
  if (r.eased) return null;  // trening przycięty do słabszego dnia o FTP nie mówi
  if (r.rpe === undefined) return r.accuracy < 0.5 && r.miss === 'slabo' ? -1 : null;
  const [lo, hi] = SHOULD[kind];
  if (r.rpe > hi) return r.miss === 'mocno' ? 0 : -1; // kto jechał mocniej, niż trzeba, ten musiał się zmęczyć
  return r.rpe < lo && r.accuracy >= 0.8 && !hot(p, r) ? 1 : 0;
}
/** Tętno wyższe, niż powinno być w tym treningu. Wtedy „lekko” nie wystarcza, żeby podnieść moc. */
const hot = (p, r) => (shareOf(p, r) ?? 0) > (HEART[kindOfId(r.workout)]?.[1] ?? 1);
/** Jeden trening to za mało, żeby coś zmieniać. Dopiero dwa takie same znaki z rzędu poprawiają FTP. Zwraca 1, -1 albo 0. */
export function tune(p, out, day) {
  if (p.ftpSource === 'szacunek') return 0;
  const [a, b] = p.rides.filter(r => r.day > p.ftpDate && daysBetween(r.day, day) <= 28).map(r => signal(p, r)).filter(v => v !== null).slice(-2);
  if (!a || a !== b) return 0;
  const base = lastTest(p)?.ftp ?? p.ftp, ftp = clamp(Math.round(p.ftp * (1 + STEP * a)), Math.round(base * (1 - FAR)), Math.round(base * (1 + FAR)));
  if ((ftp - p.ftp) * a <= 0) return 0;
  P.setFtp(p, out, ftp, 'trening', day);
  return a;
}
/** Ostatni wpis w historii FTP, który nie jest naszą poprawką. */
export const lastTest = p => p.ftpHistory.findLast(x => x.source !== 'trening') ?? null;
export const tuneLine = (t, from, to) => (t > 0 ? `Drugi mocny trening z rzędu był za łatwy, więc FTP rośnie z ${from} na ${to} W.` : `Drugi mocny trening z rzędu był za ciężki, więc FTP schodzi z ${from} na ${to} W. Odcinki znów będą do zrobienia.`);

// ---------- odpowiedź po jeździe ----------
export const asks = ride => Boolean(LADDERS[kindOfId(ride.workout)]) && ride.accuracy !== undefined;
/** Zapisuje odpowiedź i od razu z niej korzysta. undo: stan sprzed poprzedniej odpowiedzi, żeby można było zmienić zdanie. */
export function rate(p, ride, v, undo = null) {
  const kind = kindOfId(ride.workout), { level } = workoutById(ride.workout), { skill } = p.coach, r = p.rides.find(x => x.id === ride.id) ?? ride;
  if (undo) { Object.assign(p, undo.ftp, { ftpHistory: [...undo.list] }); skill[kind] = undo.skill; }
  else undo = { ftp: { ftp: p.ftp, ftpDate: p.ftpDate, ftpSource: p.ftpSource }, list: [...p.ftpHistory], skill: skill[kind] };
  r.rpe = ride.rpe = v;
  // Najpierw FTP. Gdy ono się zmienia, stopień nie skacze dodatkowo, bo dwie poprawki naraz to za dużo.
  const [lo, hi] = SHOULD[kind], had = skill[kind], done = r.accuracy >= 0.8, say = [], from = p.ftp, t = tune(p, {}, r.day);
  if (v < lo) {
    if (!t && done && !r.eased && had <= level + 1 && had < 10) { skill[kind] = had + 1; say.push(`Skoro było tak łatwo, następnym razem przeskakujemy na stopień ${had + 1}.`); }
    else if (!t) say.push('Zapisane. Zapas sił to dobry znak.');
  } else if (v > hi) {
    if (!r.eased && had > 1 && had === level + 1) { skill[kind] = level; say.push(`Zostajemy na stopniu ${level}, aż poczujesz się na nim pewniej.`); }
    else if (!t && !r.eased && had > 1 && had === level && !done) { skill[kind] = had - 1; say.push(`Schodzimy na stopień ${had - 1}. Trening ma być wymagający, a nie ponad siły.`); }
    else if (!t) say.push(hi <= 4 ? 'Ta jazda miała być spokojna. Następnym razem zmniejsz opór, nawet trochę poniżej celu.' : 'Zapisane. Daj sobie teraz dzień spokojnej jazdy albo odpoczynku.');
  } else say.push('Zapisane. Tak właśnie miało być.');
  if (t) say.push(tuneLine(t, from, p.ftp));
  else if (v < lo && TUNES.has(kind) && hot(p, r)) say.push('Tętno było jednak wysokie, więc FTP zostaje bez zmian.');
  return { text: say.join(' '), undo };
}
