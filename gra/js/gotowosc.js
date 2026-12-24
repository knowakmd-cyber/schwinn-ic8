// Gotowość na dziś: ocena danych z zegarka (albo wpisanych ręcznie) i dopasowanie do nich treningu.
// Odczyt: { at, source, battery, wake, rest, usual, sync, hrv: { status, night, week, low, high }, sleep: { sec, score } }

import { clamp, count, dayKey, lerp } from './util.js';
import { trainingLoad, workoutById } from './training.js';

export const LEVELS = ['Dzień na odpoczynek', 'Dziś lżej', 'Siły w normie', 'Dobry dzień na mocną jazdę'];
/** Samopoczucie do wyboru, gdy ktoś nie ma zegarka. Numer to od razu poziom sił. */
export const FEEL = ['Bez sił', 'Zmęczenie', 'Normalnie', 'Świetnie'];
export const HRV = { BALANCED: 'zrównoważony', UNBALANCED: 'niezrównoważony', LOW: 'niski', POOR: 'słaby' };
const FRESH = 3 * 3600e3;

/** Odczyt sprzed kilku godzin nic już nie mówi o tym, ile sił jest teraz. */
export const current = (p, now = Date.now()) => (p.shape && now - p.shape.at < FRESH && dayKey(new Date(p.shape.at)) === dayKey(new Date(now)) ? p.shape : null);

/** Czy odczyt mówi cokolwiek o siłach. */
export const knows = r => Boolean(r && ((r.battery !== null && r.battery !== undefined) || r.hrv || r.feel !== undefined));

/** Body Battery spada przez cały dzień, więc rano wymagamy więcej niż wieczorem. */
export function enough(at) {
  const d = new Date(at);
  return Math.round(lerp(65, 35, clamp((d.getHours() + d.getMinutes() / 60 - 8) / 12, 0, 1)));
}

/** Zwraca { level, name, why }: 0 odpoczynek, 1 lżej, 2 według planu, 3 można mocniej. */
export function judge(r) {
  const why = [], { hrv, sleep, battery } = r, need = enough(r.at);
  let level = 2;
  if (battery !== null && battery !== undefined) {
    level = battery >= need + 15 ? 3 : battery >= need ? 2 : battery >= need - 15 ? 1 : 0;
    why.push(`Body Battery ${battery} to ${['bardzo mało', 'niewiele', 'w sam raz', 'dużo'][level]} jak na tę porę dnia.`);
    if (r.feel < 2 && r.feel < level) { level = r.feel; why.push('Czujesz się jednak słabiej, a to ważniejsze niż liczby.'); }
  } else if (r.feel !== undefined) {
    level = r.feel;
    why.push(['Bez sił najlepiej odpocząć albo pokręcić całkiem lekko.', 'Na zmęczone nogi najlepsza jest krótsza i lżejsza jazda.', 'Jedziesz według planu.', 'Dobry dzień, żeby dać z siebie trochę więcej.'][level]);
  }
  // Mocne odcinki tylko wtedy, gdy średnia HRV z tygodnia mieści się w Twojej normie.
  if (hrv?.status === 'LOW' || hrv?.status === 'POOR') { level = Math.min(level - 1, 1); why.push(`Stan HRV jest ${HRV[hrv.status]}, więc ciało jeszcze się regeneruje.`); }
  else if (hrv?.status === 'UNBALANCED') {
    const above = hrv.week && hrv.high && hrv.week > hrv.high;
    level = Math.min(level, above ? 2 : 1); why.push(above ? 'HRV jest powyżej Twojej normy, więc bez dokładania obciążenia.' : 'HRV wypada poza Twoją normę.');
  } else if (hrv?.status === 'BALANCED') why.push('HRV w normie.');
  if (r.rest && r.usual && r.rest - r.usual >= 7) { level = Math.min(level, 1); why.push(`Tętno spoczynkowe wyższe niż zwykle o ${r.rest - r.usual}. Jeśli czujesz, że bierze Cię choroba, odpuść.`); }
  if (sleep && ((sleep.score && sleep.score < 60) || (sleep.sec && sleep.sec < 5 * 3600))) { level = Math.min(level, 2); why.push('Noc była słaba.'); }
  level = Math.max(level, 0);
  return { level, name: LEVELS[level], why: why.join(' ') };
}

/** Miejsce, w którym w planie powtarza się ten sam zestaw odcinków. */
function series(steps) {
  const same = (a, b) => a && b && a.sec === b.sec && a.pct === b.pct && a.label === b.label;
  for (let from = 0; from < steps.length; from++) for (const size of [2, 3]) {
    let times = 1;
    while (Array.from({ length: size }, (_, i) => same(steps[from + i], steps[from + times * size + i])).every(Boolean)) times++;
    if (times > 2) return { from, size, times };
  }
  return null;
}
const isWarm = s => s.label === 'Rozgrzewka' || s.label === 'Schłodzenie';

/** Trening przycięty do sił. change mówi, co się zmieniło, a null oznacza plan bez zmian. */
export function fit(w, level, { bonus = false } = {}) {
  if (level === 0 && w.id !== 'luz') return { ...workoutById('luz'), change: `Zamiast: ${w.name}. Dwadzieścia minut bez wysiłku, żeby rozruszać nogi.` };
  if (level === 2 || w.id === 'luz' || w.id === 'start' || (level === 3 && !bonus)) return { ...w, change: null };
  const set = series(w.steps), hard = w.steps.some(s => s.pct > 0.75);
  if (level === 3) {
    if (!set || !hard) return { ...w, change: null };
    const times = set.times + (set.times > 6 ? 2 : 1);
    return { ...w, name: renamed(w, set, times), steps: repeatTo(w.steps, set, times), change: `${count(times, 'powtórzenie', 'powtórzenia', 'powtórzeń')} zamiast ${set.times}, moc bez zmian.` };
  }
  const softer = hard ? w.steps.map(s => (s.pct > 0.75 ? { ...s, pct: Math.round(s.pct * 92) / 100 } : s)) : w.steps;
  if (set) {
    const times = Math.max(2, Math.round(set.times * 0.67));
    return { ...w, name: renamed(w, set, times), steps: repeatTo(softer, set, times), change: `${count(times, 'powtórzenie', 'powtórzenia', 'powtórzeń')} zamiast ${set.times}${hard ? ', a mocne odcinki lżejsze o 8%' : ''}.` };
  }
  return { ...w, steps: softer.map(s => (s.sec >= 240 && !isWarm(s) ? { ...s, sec: Math.round((s.sec * 0.75) / 30) * 30 } : s)), change: hard ? 'Krótsze odcinki, a mocne lżejsze o 8%.' : 'Krótsze odcinki, to samo spokojne tempo.' };
}
/** Liczba powtórzeń w nazwie idzie za skróconym albo wydłużonym planem. */
const renamed = (w, set, times) => w.name.replace(`${set.times} ×`, `${times} ×`);
const repeatTo = (steps, { from, size, times }, n) => [...steps.slice(0, from), ...Array.from({ length: n }, () => steps.slice(from, from + size)).flat(), ...steps.slice(from + size * times)];

/** Dokładamy tylko osobom, które już jeżdżą, i nie po cięższym tygodniu. */
export function mayAdd(p, now = new Date()) {
  const { week, usual } = trainingLoad(p.rides, dayKey(now));
  return p.rides.length >= 8 && week <= usual * 1.25;
}
