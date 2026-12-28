// Gotowość na dziś: ocena danych z zegarka (albo wpisanych ręcznie) i dopasowanie do nich treningu.
// Odczyt: { at, source, battery, wake, rest, usual, sync, hrv: { status, night, week, low, high }, sleep: { sec, score } }

import { clamp, count, dayKey, lerp } from './util.js';
import { rung, trainingLoad, workoutById, workoutSeconds } from './training.js';

export const LEVELS = ['Dzień na odpoczynek', 'Dziś lżej', 'Siły w normie', 'Dobry dzień na mocną jazdę'];
/** Samopoczucie do wyboru, gdy ktoś nie ma zegarka. Numer to od razu poziom sił. */
export const FEEL = ['Bez sił', 'Zmęczenie', 'Normalnie', 'Świetnie'];
export const HRV = { BALANCED: 'zrównoważony', UNBALANCED: 'niezrównoważony', LOW: 'niski', POOR: 'słaby' };
const FRESH = 3 * 3600e3;

/** Odczyt sprzed kilku godzin nic już nie mówi o tym, ile sił jest teraz. */
export const current = (p, now = Date.now()) => (p.shape && now - p.shape.at < FRESH && dayKey(new Date(p.shape.at)) === dayKey(new Date(now)) ? p.shape : null);

/** Czy odczyt mówi cokolwiek o siłach. */
export const knows = r => Boolean(r && ((r.battery !== null && r.battery !== undefined) || r.hrv || r.sleep || (r.rest && r.usual) || r.feel !== undefined));

// ---------- o co gra pyta ----------
/** Każda osoba wybiera sama: liczby z zegarka, samo samopoczucie albo żadnych pytań. */
export const MODES = [{ id: 'liczby', name: 'Samopoczucie i liczby z zegarka' }, { id: 'czucie', name: 'Tylko samopoczucie' }, { id: 'nie', name: 'Bez pytań' }];
export const askMode = p => (!p.settings.check ? 'nie' : p.settings.numbers ? 'liczby' : 'czucie');
export function setAskMode(p, id) {
  p.settings.check = id !== 'nie';
  if (id === 'nie') p.shape = null; else p.settings.numbers = id === 'liczby';
}
/** Początek wpisywania. Body Battery i samopoczucie szybko tracą ważność, a sen, tętno spoczynkowe i HRV zostają na cały dzień. */
export function draft(p, now = Date.now()) {
  const r = p.shape; if (r?.source !== 'reczne' || dayKey(new Date(r.at)) !== dayKey(new Date(now))) return null;
  if (current(p, now)) return r;
  const { feel, ...rest } = r; return rest.sleep || rest.rest || rest.hrv ? { ...rest, battery: null, at: now } : null;
}
/** Tętno spoczynkowe z ostatnich dni. Jeden wpis na dzień, najwyżej dwa tygodnie. */
export function noteRest(p, v, day = dayKey()) { p.rests = [...p.rests.filter(x => x.day !== day), { day, v }].slice(-14); }
/** Zwykłe tętno spoczynkowe z siedmiu ostatnich wpisów sprzed dzisiaj, a przy mniej niż trzech jeszcze nieznane. */
export function usualRest(p, day = dayKey()) {
  const list = p.rests.filter(x => x.day < day).slice(-7);
  return list.length < 3 ? null : Math.round(list.reduce((a, x) => a + x.v, 0) / list.length);
}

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
    // Samopoczucie pokazuje zmęczenie lepiej niż pomiary, więc waży więcej niż Body Battery.
    if (r.feel < level) { level = r.feel; why.push(r.feel < 2 ? 'Czujesz się jednak słabiej, a to ważniejsze niż liczby.' : 'Czujesz się normalnie, więc jedziesz według planu, bez dokładania.'); }
    else if (r.feel === 3 && level < 2) { level++; why.push('Czujesz się jednak świetnie, a to mówi więcej niż sama liczba.'); }
  } else if (r.feel !== undefined) {
    level = r.feel;
    why.push(['Bez sił najlepiej odpocząć albo pokręcić całkiem lekko.', 'Na zmęczone nogi najlepsza jest krótsza i lżejsza jazda.', 'Jedziesz według planu.', 'Dobry dzień, żeby dać z siebie trochę więcej.'][level]);
  }
  // Mocne odcinki tylko wtedy, gdy średnia HRV z tygodnia mieści się w Twojej normie.
  if (hrv?.status === 'LOW' || hrv?.status === 'POOR') { level = Math.min(level - 1, 1); why.push(`Stan HRV jest ${HRV[hrv.status]}, więc ciało jeszcze się regeneruje.`); }
  else if (hrv?.status === 'UNBALANCED') {
    const above = hrv.week && hrv.high && hrv.week > hrv.high;
    level = Math.min(level, above || r.feel >= 2 ? 2 : 1); why.push(above ? 'HRV jest powyżej Twojej normy, więc bez dokładania obciążenia.' : r.feel >= 2 ? 'HRV wypada trochę poza normę, ale czujesz się dobrze, więc tylko bez dokładania.' : 'HRV wypada poza Twoją normę.');
  } else if (hrv?.status === 'BALANCED') why.push('HRV w normie.');
  if (r.rest && r.usual && r.rest - r.usual >= 7) { level = Math.min(level, 1); why.push(`Tętno spoczynkowe wyższe niż zwykle o ${r.rest - r.usual}. Jeśli czujesz, że bierze Cię choroba, odpuść.`); }
  if (sleep?.sec && sleep.sec < 4 * 3600) { level = Math.min(level, 1); why.push('Po tak krótkiej nocy mocny trening niewiele da.'); }
  else if (sleep && ((sleep.score && sleep.score < 60) || (sleep.sec && sleep.sec < 6 * 3600))) { level = Math.min(level, 2); why.push('Noc była słaba, więc bez dokładania.'); }
  level = Math.max(level, 0);
  if (!why.length) why.push('Nic nie każe zwalniać, więc jedziesz według planu.');
  return { level, name: LEVELS[level], why: why.join(' ') };
}

const isWarm = s => s.label === 'Rozgrzewka' || s.label === 'Schłodzenie';
const minutes = w => Math.round(workoutSeconds(w) / 60);
/** Ten sam trening z inną liczbą powtórzeń. Nazwa i odpoczynki układają się od nowa. */
const resized = (w, n) => { const { name, steps } = rung(w.kind, w.level, n, w.form); return { ...w, name, steps, times: n }; };
/** Mocne odcinki lżejsze o 8%. */
const soften = steps => steps.map(s => (s.pct > 0.75 ? { ...s, pct: Math.round(s.pct * 92) / 100 } : s));
/** Krótsze odcinki, gdy powtórzeń i tak jest mało. Zrywy i odpoczynki zostają. */
const shorten = steps => steps.map(s => (s.sec >= 60 && !isWarm(s) && s.label !== 'Odpocznij' ? { ...s, sec: Math.round((s.sec * 0.75) / 5) * 5 } : s));

/** Trening przycięty do sił. change mówi, co się zmieniło, a null oznacza plan bez zmian. */
export function fit(w, level, { bonus = false } = {}) {
  if (level === 0 && w.id !== 'luz') return { ...workoutById('luz'), change: `Zamiast: ${w.name}. Dwadzieścia minut bez wysiłku, żeby rozruszać nogi.` };
  const n = w.times ?? 0, hard = w.steps.some(s => s.block && s.pct > 0.75);
  if (level === 2 || !w.kind || (level === 3 && !bonus)) return { ...w, change: null };
  if (level === 3) {
    // Czwarty długi odcinek do trzech to już o jedną trzecią więcej pracy, więc dokładamy tylko do krótszych.
    const one = w.steps.filter(s => s.block === 1).reduce((a, s) => a + s.sec, 0);
    if (!hard || n < 3 || (n === 3 && one > 360)) return { ...w, change: null };
    const more = n + (n > 6 ? 2 : 1);
    return { ...resized(w, more), change: `${count(more, 'powtórzenie', 'powtórzenia', 'powtórzeń')} zamiast ${n}, moc bez zmian.` };
  }
  const fewer = Math.max(2, Math.round(n * 0.67)), less = n > 2 ? resized(w, fewer) : { ...w, steps: shorten(w.steps) };
  if (!hard) return { ...less, change: `Krócej: ${minutes(less)} min zamiast ${minutes(w)}, to samo spokojne tempo.` };
  return { ...less, steps: soften(less.steps), change: n > 2 ? `${count(fewer, 'powtórzenie', 'powtórzenia', 'powtórzeń')} zamiast ${n}, a mocne odcinki lżejsze o 8%.` : 'Krótsze odcinki, a mocne lżejsze o 8%.' };
}

/** Dokładamy tylko osobom, które już jeżdżą, i nie po cięższym tygodniu. */
export function mayAdd(p, now = new Date()) {
  const { week, usual } = trainingLoad(p.rides, dayKey(now));
  return p.rides.length >= 8 && week <= usual * 1.25;
}
