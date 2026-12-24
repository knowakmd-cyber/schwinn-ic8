// Treningi i ich stopnie, test poziomu, strefy mocy. Jazdę na dziś wybiera trener.js.

import { clamp, dayKey } from './util.js';

const step = (min, pct, label, cad) => ({ sec: Math.round(min * 60), pct, label, cad });
const repeat = (times, ...steps) => Array.from({ length: times }, () => steps).flat();

/**
 * Drabinki: każdy rodzaj treningu ma dziesięć stopni, od krótkiego i łatwego do długiego i trudnego.
 * Trener wybiera stopień osobno dla każdej osoby. make zwraca kroki, a cut pozwala zmniejszyć liczbę powtórzeń.
 */
const cut = (times, max) => Math.min(times, max ?? times);
const dec = v => String(v).replace('.', ',');
export const LADDERS = {
  baza: {
    focus: 'Wytrzymałość', zone: 2, why: 'Tempo, przy którym da się rozmawiać. Buduje fundament i nie męczy na jutro.', name: () => 'Spokojna baza',
    rungs: [20, 25, 30, 35, 40, 45, 50, 60, 75, 90],
    make: min => { const part = (min - 7) / 3; return [step(4, 0.5, 'Rozgrzewka', 80), step(part, 0.65, 'Równo', 85), step(part, 0.7, 'Równo', 88), step(part, 0.65, 'Równo', 85), step(3, 0.5, 'Schłodzenie', 80)]; },
  },
  kadencja: {
    focus: 'Technika', zone: 2, why: 'Mały opór i szybkie obroty. Uczy płynnego kręcenia i oszczędza kolana.', name: () => 'Lekka noga',
    rungs: [[3, 90], [3, 95], [4, 95], [4, 95], [5, 95], [5, 98], [6, 98], [6, 100], [7, 100], [8, 100]],
    make: ([n, cad], max) => [step(4, 0.5, 'Rozgrzewka', 80), ...repeat(cut(n, max), step(1.5, 0.62, 'Szybciej', cad), step(1, 0.62, 'Jeszcze szybciej', cad + 10), step(2, 0.5, 'Odpocznij', 80)), step(3, 0.45, 'Schłodzenie', 78)],
  },
  tempo: {
    focus: 'Wytrzymałość', zone: 3, why: 'Dłuższe odcinki z wyraźnym, ale znośnym wysiłkiem.', name: ([n, m]) => `Tempo ${n} × ${m} min`,
    rungs: [[2, 5], [3, 5], [3, 6], [2, 10], [3, 8], [2, 12], [3, 10], [2, 15], [3, 12], [2, 20]],
    make: ([n, m], max) => [step(5, 0.55, 'Rozgrzewka', 85), ...repeat(cut(n, max), step(m, m > 9 ? 0.84 : 0.82, 'Tempo', 88), step(m > 9 ? 3 : 2, 0.5, 'Odpocznij', 80)), step(3, 0.45, 'Schłodzenie', 80)],
  },
  podjazdy: {
    focus: 'Siła', zone: 3, why: 'Większy opór i spokojniejsze obroty, jak na długim podjeździe w siodle.', name: ([n, m]) => `Podjazdy ${n} × ${m} min`,
    rungs: [[3, 3], [3, 4], [4, 4], [3, 6], [4, 5], [5, 5], [4, 7], [3, 10], [4, 8], [5, 8]],
    make: ([n, m], max) => [step(6, 0.55, 'Rozgrzewka', 85), ...repeat(cut(n, max), step(m, 0.88, 'Pod górę', 70), step(m > 5 ? 3 : 2, 0.5, 'Odpocznij', 85)), step(3, 0.45, 'Schłodzenie', 80)],
  },
  prog: {
    focus: 'Próg (FTP)', zone: 4, why: 'Jazda na granicy możliwości przez kilka minut. Najszybciej podnosi FTP.', name: ([n, m]) => `Progi ${n} × ${m} min`,
    rungs: [[3, 3], [3, 4], [4, 4], [3, 6], [4, 5], [3, 8], [4, 6], [3, 10], [4, 8], [3, 12]],
    make: ([n, m], max) => [step(6, 0.55, 'Rozgrzewka', 85), step(1, 0.85, 'Przetarcie', 90), step(1, 0.5, 'Odpocznij', 80), ...repeat(cut(n, max), step(m, m > 7 ? 0.95 : m > 4 ? 0.96 : 0.98, 'Próg', 90), step(m > 7 ? 4 : m > 4 ? 3 : 2.5, 0.5, 'Odpocznij', 80)), step(3, 0.45, 'Schłodzenie', 80)],
  },
  vo2: {
    focus: 'Moc tlenowa', zone: 5, why: 'Krótkie mocne odcinki z równie długim odpoczynkiem.', name: ([n, m]) => (m === 1 ? `Minutówki ${n} × 1 min` : `Interwały ${n} × ${dec(m)} min`),
    rungs: [[5, 1, 1.15], [6, 1, 1.17], [8, 1, 1.17], [5, 2, 1.1], [10, 1, 1.17], [6, 2, 1.12], [5, 2.5, 1.12], [5, 3, 1.1], [6, 3, 1.1], [5, 4, 1.08]],
    make: ([n, m, pct], max) => [step(6, 0.55, 'Rozgrzewka', 85), step(1, 0.9, 'Przetarcie', 95), step(1.5, 0.5, 'Odpocznij', 80), ...repeat(cut(n, max), step(m, pct, 'Mocno', 95), step(m, 0.48, 'Odpocznij', 80)), step(4, 0.45, 'Schłodzenie', 80)],
  },
  sprinty: {
    focus: 'Szybkość', zone: 6, why: 'Krótkie sprinty z długim odpoczynkiem. Dużo zabawy, mało czasu.', name: ([n, s]) => `Zrywy ${n} × ${s} s`,
    rungs: [[5, 15], [6, 15], [8, 15], [10, 15], [12, 15], [10, 20], [12, 20], [10, 30], [12, 30], [14, 30]],
    make: ([n, s], max) => [step(6, 0.55, 'Rozgrzewka', 85), ...repeat(cut(n, max), step(s / 60, s > 20 ? 1.6 : 1.7, 'Sprint', 105), step(s > 20 ? 2.5 : 1.25, 0.5, 'Odpocznij', 80)), step(4, 0.45, 'Schłodzenie', 80)],
  },
};
/** Trening z drabinki. Identyfikator mówi, jak go odtworzyć: prog@3 albo prog@1/2 po skróceniu do dwóch powtórzeń. */
export function rung(kind, level, max) {
  const L = LADDERS[kind], r = L.rungs[level - 1], shown = max && Array.isArray(r) ? [cut(r[0], max), ...r.slice(1)] : r;
  return { id: `${kind}@${level}${max ? `/${max}` : ''}`, kind, level, name: L.name(shown), focus: L.focus, zone: L.zone, why: L.why, steps: L.make(r, max) };
}
/** prog@3/2 → prog: rodzaj treningu bez stopnia. */
export const kindOfId = id => String(id ?? '').split('@')[0];

const START = {
  id: 'start', name: 'Pierwsze kilometry', focus: 'Rozruch', zone: 1,
  why: 'Lekka jazda na poznanie roweru i kadencji.',
  steps: [step(3, 0.45, 'Spokojnie', 75), step(3, 0.6, 'Trochę mocniej', 80), step(1, 0.75, 'Mocniej', 85), step(2, 0.5, 'Odpocznij', 80), step(1, 0.8, 'Jeszcze raz mocniej', 85), step(2, 0.45, 'Schłodzenie', 75)],
};
const LUZ = {
  id: 'luz', name: 'Rozruszanie', focus: 'Regeneracja', zone: 1,
  why: 'Bez wysiłku, na zmęczone nogi albo gorszy dzień.',
  steps: [step(4, 0.42, 'Rozgrzewka', 78), step(12, 0.5, 'Lekko i równo', 85), step(4, 0.42, 'Schłodzenie', 75)],
};
/** Wszystkie rodzaje na średnim stopniu. Trening z numerem stopnia zwraca workoutById. */
export const WORKOUTS = [START, ...Object.keys(LADDERS).map(k => ({ ...rung(k, 3), id: k })), LUZ];
export function workoutById(id) {
  const [kind, rest] = String(id).split('@');
  if (!rest) return WORKOUTS.find(w => w.id === id);
  const [level, max] = rest.split('/').map(Number);
  return rung(kind, clamp(level, 1, 10), max || undefined);
}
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

export const daysBetween = (a, b) => Math.round((new Date(`${b}T12:00`) - new Date(`${a}T12:00`)) / 86400000);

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
