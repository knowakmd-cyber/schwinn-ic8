// Treningi, test poziomu i wybór jazdy na dziś.

import { clamp, dayKey, weekKey } from './util.js';

const step = (min, pct, label, cad) => ({ sec: Math.round(min * 60), pct, label, cad });
const repeat = (times, ...steps) => Array.from({ length: times }, () => steps).flat();

export const WORKOUTS = [
  {
    id: 'start', name: 'Pierwsze kilometry', focus: 'Rozruch', zone: 1,
    why: 'Lekka jazda na poznanie roweru i kadencji.',
    steps: [step(3, 0.45, 'Spokojnie', 75), step(3, 0.6, 'Trochę mocniej', 80), step(1, 0.75, 'Mocniej', 85), step(2, 0.5, 'Odpocznij', 80), step(1, 0.8, 'Jeszcze raz mocniej', 85), step(2, 0.45, 'Schłodzenie', 75)],
  },
  {
    id: 'baza', name: 'Spokojna baza', focus: 'Wytrzymałość', zone: 2,
    why: 'Tempo, przy którym da się rozmawiać. Buduje fundament i nie męczy na jutro.',
    steps: [step(4, 0.5, 'Rozgrzewka', 80), step(8, 0.65, 'Równo', 85), step(8, 0.7, 'Równo', 88), step(6, 0.65, 'Równo', 85), step(4, 0.5, 'Schłodzenie', 80)],
  },
  {
    id: 'tempo', name: 'Tempo 3 × 6', focus: 'Wytrzymałość', zone: 3,
    why: 'Trzy dłuższe odcinki z wyraźnym, ale znośnym wysiłkiem.',
    steps: [step(5, 0.55, 'Rozgrzewka', 85), ...repeat(3, step(6, 0.82, 'Tempo', 88), step(2, 0.5, 'Odpocznij', 80)), step(3, 0.45, 'Schłodzenie', 80)],
  },
  {
    id: 'prog', name: 'Progi 4 × 4', focus: 'Próg (FTP)', zone: 4,
    why: 'Jazda na granicy możliwości przez kilka minut. Najszybciej podnosi FTP.',
    steps: [step(6, 0.55, 'Rozgrzewka', 85), step(1, 0.85, 'Przetarcie', 90), step(1, 0.5, 'Odpocznij', 80), ...repeat(4, step(4, 0.98, 'Próg', 90), step(2.5, 0.5, 'Odpocznij', 80)), step(3, 0.45, 'Schłodzenie', 80)],
  },
  {
    id: 'vo2', name: 'Osiem minutówek', focus: 'Moc tlenowa', zone: 5,
    why: 'Osiem mocnych minut z równie długim odpoczynkiem.',
    steps: [step(6, 0.55, 'Rozgrzewka', 85), step(1, 0.9, 'Przetarcie', 95), step(1.5, 0.5, 'Odpocznij', 80), ...repeat(8, step(1, 1.17, 'Mocno', 95), step(1, 0.48, 'Odpocznij', 80)), step(4, 0.45, 'Schłodzenie', 80)],
  },
  {
    id: 'sprinty', name: 'Dziesięć zrywów', focus: 'Szybkość', zone: 6,
    why: 'Krótkie sprinty z długim odpoczynkiem. Dużo zabawy, mało czasu.',
    steps: [step(6, 0.55, 'Rozgrzewka', 85), ...repeat(10, step(0.25, 1.7, 'Sprint', 105), step(1.25, 0.5, 'Odpocznij', 80)), step(4, 0.45, 'Schłodzenie', 80)],
  },
  {
    id: 'kadencja', name: 'Lekka noga', focus: 'Technika', zone: 2,
    why: 'Mały opór i szybkie obroty. Uczy płynnego kręcenia i oszczędza kolana.',
    steps: [step(4, 0.5, 'Rozgrzewka', 80), ...repeat(4, step(1.5, 0.62, 'Szybciej', 95), step(1, 0.62, 'Jeszcze szybciej', 105), step(2, 0.5, 'Odpocznij', 80)), step(3, 0.45, 'Schłodzenie', 78)],
  },
  {
    id: 'luz', name: 'Rozruszanie', focus: 'Regeneracja', zone: 1,
    why: 'Bez wysiłku, na zmęczone nogi albo gorszy dzień.',
    steps: [step(4, 0.42, 'Rozgrzewka', 78), step(12, 0.5, 'Lekko i równo', 85), step(4, 0.42, 'Schłodzenie', 75)],
  },
];
export const workoutById = id => WORKOUTS.find(w => w.id === id);
export const workoutSeconds = w => w.steps.reduce((sum, s) => sum + s.sec, 0);

/** Orientacyjne FTP na start, zanim powstanie wynik testu. */
export const guessFtp = kg => Math.round(clamp(kg * 1.8, 90, 180) / 5) * 5;

/** Test: rozgrzewka, potem co minutę trochę ciężej, aż do odmowy. Wynik to 75% najlepszej minuty. */
export function rampTest(ftp) {
  const add = clamp(Math.round((ftp * 0.11) / 5) * 5, 10, 25);
  const first = Math.max(40, Math.round((ftp * 0.5) / 5) * 5);
  const warm = Math.max(35, Math.round((ftp * 0.42) / 5) * 5);
  const steps = [{ sec: 240, watts: warm, label: 'Rozgrzewka', cad: 80, warm: true }];
  for (let i = 0; i < 30; i++) steps.push({ sec: 60, watts: first + add * i, label: `Stopień ${i + 1}`, cad: 85 });
  return steps;
}
export const ftpFromRamp = bestMinute => Math.round(bestMinute * 0.75);

export const LEVELS = [
  [0, 'Pierwsze obroty'], [1.5, 'Rozkręcanie'], [2.0, 'Solidna baza'], [2.5, 'Mocna noga'],
  [3.0, 'Klubowe tempo'], [3.6, 'Góral z krwi i kości'], [4.2, 'Prawie zawodowo'],
];
/** Opis poziomu z W/kg i próg do następnego. */
export function fitnessLevel(wkg) {
  let i = 0;
  while (i + 1 < LEVELS.length && wkg >= LEVELS[i + 1][0]) i++;
  return { index: i, name: LEVELS[i][1], next: LEVELS[i + 1] ?? null, from: LEVELS[i][0] };
}

export const ZONES = [
  { max: 0.55, name: 'Regeneracja', color: '#8fa3a0' },
  { max: 0.75, name: 'Baza', color: '#3fa7e0' },
  { max: 0.9, name: 'Tempo', color: '#3dbb6a' },
  { max: 1.05, name: 'Próg', color: '#ffc400' },
  { max: 1.2, name: 'Moc tlenowa', color: '#ff8a1f' },
  { max: Infinity, name: 'Sprint', color: '#f0384f' },
];
export const zoneOf = pct => ZONES.findIndex(z => pct <= z.max);

const daysBetween = (a, b) => Math.round((new Date(`${b}T12:00`) - new Date(`${a}T12:00`)) / 86400000);

/** Obciążenie z ostatnich 7 dni i przeciętny tydzień z ostatnich 28 dni. */
export function trainingLoad(rides, today = dayKey()) {
  let week = 0, month = 0;
  for (const r of rides) {
    const age = daysBetween(r.day, today);
    if (age >= 0 && age < 7) week += r.load;
    if (age >= 0 && age < 28) month += r.load;
  }
  return { week, usual: month / 4 };
}

/** Wybiera jazdę na dziś i mówi dlaczego. */
export function suggest(profile, now = new Date()) {
  const today = dayKey(now), rides = profile.rides;
  if (!rides.length) return { type: 'trening', workout: 'start', title: 'Pierwsze kilometry', why: 'Dwanaście minut na poznanie roweru. Test poziomu zrobisz, gdy poczujesz się pewnie.' };
  if (profile.ftpSource === 'szacunek') return { type: 'test', title: 'Zmierz swój poziom', why: 'Po teście trasy, rywale i treningi dopasują się do Twojej siły.' };

  const last = rides[rides.length - 1];
  const gap = daysBetween(last.day, today);
  const { week, usual } = trainingLoad(rides, today);
  const testAge = daysBetween(profile.ftpDate, today);
  const thisWeek = rides.filter(r => weekKey(new Date(`${r.day}T12:00`)) === weekKey(now));
  const hard = r => r.intensity >= 0.85;
  const heavy = rides.length > 6 && week > usual * 1.5;

  if (gap === 0) return { type: 'wolna', minutes: 15, kind: 'plaska', title: 'Dokładka na dziś', why: 'Trening na dziś jest zaliczony. Jeśli masz ochotę, wybierz krótką i lekką trasę.' };
  if (heavy) return { type: 'trening', workout: 'kadencja', title: 'Lekka noga', why: 'Ostatni tydzień był wyraźnie cięższy niż zwykle. Lekka jazda pomoże odpocząć.' };
  if (gap === 1 && hard(last)) return { type: 'trening', workout: 'baza', title: 'Spokojna baza', why: 'Wczoraj było mocno, więc dziś spokojniej.' };
  if (gap >= 10) return { type: 'wolna', minutes: 20, kind: 'plaska', title: 'Wróć na trasę', why: `Od ostatniej jazdy mija ${gap} dni. Zacznij od spokojnych dwudziestu minut.` };
  if (testAge >= 42) return { type: 'test', title: 'Sprawdź, ile przybyło', why: 'Od ostatniego testu minęło ponad sześć tygodni.' };

  const hardThisWeek = thisWeek.filter(hard).length;
  if (hardThisWeek === 0) {
    const pool = [
      { type: 'wyscig', title: 'Czas na wyścig', why: 'W tym tygodniu jeszcze nie było mocnej jazdy, a liga czeka na Twój wynik.' },
      { type: 'trening', workout: 'prog', title: 'Progi 4 × 4', why: 'Jedna mocna jazda w tygodniu najszybciej podnosi FTP.' },
      { type: 'trening', workout: 'vo2', title: 'Osiem minutówek', why: 'Krótkie mocne odcinki, dużo odpoczynku i widoczny efekt po kilku tygodniach.' },
    ];
    return pool[rides.length % pool.length];
  }
  if (hardThisWeek >= 2) return { type: 'trening', workout: 'baza', title: 'Spokojna baza', why: 'Mocne jazdy na ten tydzień są już zrobione. Teraz buduj wytrzymałość.' };
  return { type: 'wolna', minutes: 30, kind: 'pagorki', title: 'Nowa trasa na dziś', why: 'Pół godziny w nieznanym terenie, swoim tempem.' };
}
