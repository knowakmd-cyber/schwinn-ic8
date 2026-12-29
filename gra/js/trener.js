// Wirtualny trener: układa tydzień, dobiera stopień treningu, wymyśla zadania i ocenia postępy.
// Same zasady i teksty, bez ekranu. Wszystko, co trener wie o osobie, leży w jej profilu: p.coach.
//
// Zasady planu: najwyżej dwie mocne jazdy w tygodniu i nigdy dzień po dniu, reszta spokojna, trzy tygodnie pracy, a czwarty
// krótszy i zakończony testem. Stopień rośnie po udanym treningu i spada po nieudanym. Skąd te zasady, mówi badania.js.

import { clamp, clock, count, dayKey, hash, isOutside, num, plural, rng, shiftWeek, weekKey } from './util.js';
import { FORMS, LADDERS, daysBetween, fitnessLevel, isKey, kindOfId, rung, trainingLoad, workoutById, workoutSeconds } from './training.js';
import { current, judge, knows } from './gotowosc.js';
import { FELT } from './poza.js';
import { heartLine, lastTest, noteHeart, tune, tuneLine } from './wysilek.js';
import { BIOMES, KINDS, getRoute, specFromKey } from './route.js';
import { CITIES, LANDMARKS, isCity } from './miasta.js';
import { leagueRivals } from './rivals.js';
import { estimateTime } from './physics.js';
import * as P from './profile.js';

export const NAME = 'Halina';
export const GOALS = {
  kondycja: { name: 'Kondycja i zdrowie', note: 'głównie spokojne jazdy', key: ['tempo', 'vo2', 'vo2'], second: ['kadencja', 'podjazdy', 'tempo'], terrain: ['plaska', 'pagorki', 'wyprawa'], likes: ['dlugo', 'minuty', 'spokoj', 'kadencja', 'rowno', 'kraina'] },
  moc: { name: 'Mocniejsze nogi', note: 'progi i interwały', key: ['prog', 'vo2', 'prog'], second: ['vo2', 'tempo', 'sprinty'], terrain: ['pagorki', 'wyprawa', 'pagorki'], likes: ['moc60', 'moc300', 'moc1200', 'celnie', 'split'] },
  gory: { name: 'Góry', note: 'długie podjazdy', key: ['podjazdy', 'prog', 'podjazdy'], second: ['tempo', 'podjazdy', 'tempo'], terrain: ['gory', 'serpentyny', 'gory'], likes: ['wspinaczka', 'wieza', 'moc1200', 'trasa', 'rowno'] },
  wyscigi: { name: 'Wyścigi', note: 'zrywy i liga', key: ['vo2', 'sprinty', 'vo2'], second: ['wyscig', 'wyscig', 'wyscig'], terrain: ['wyprawa', 'pagorki', 'scianki'], likes: ['rywal', 'medal', 'rewanz', 'moc60', 'dom'] },
};
export const MINUTES = [20, 30, 45, 60];
export const PHASES = [
  { name: 'Wejście w rytm', note: 'Zaczynamy cykl od tego, co już dobrze znasz.' },
  { name: 'Budowanie', note: 'Trochę więcej pracy niż tydzień temu.' },
  { name: 'Mocny tydzień', note: 'Najwięcej pracy w całym cyklu, a potem nagroda.' },
  { name: 'Odpoczynek i test', note: 'Krótsze jazdy, świeże nogi i sprawdzenie, ile przybyło.' },
];
export const SKILLS = { baza: 'Wytrzymałość', kadencja: 'Płynna noga', tempo: 'Długi wysiłek', podjazdy: 'Podjazdy', prog: 'Próg', vo2: 'Moc tlenowa', sprinty: 'Zryw' };
const HARD = new Set(['tempo', 'podjazdy', 'prog', 'vo2', 'sprinty', 'test', 'wyscig']);
const LABEL = { start: 'Pierwsze kilometry', luz: 'Rozruszanie', test: 'Test poziomu', wyscig: 'Wyścig', trasa: 'Trasa w terenie' };
const WHY = {
  start: 'Dwanaście minut na poznanie roweru. Test zrobisz, gdy poczujesz się pewnie.',
  luz: 'Bez wysiłku. Nogi mają odpocząć, a nie zmęczyć się bardziej.',
  test: 'Kwadrans, po którym plan, trasy i rywale dopasują się do Twojej siły.',
  wyscig: 'Rywale wyciągną z Ciebie więcej niż stoper.',
  trasa: 'Dłuższa jazda swoim tempem. Tu buduje się wytrzymałość.',
};
const BASE_MINUTES = LADDERS.baza.forms.a.rungs;
const near5 = v => Math.round(v / 5) * 5;
const inDays = (p, now, n) => p.rides.filter(r => { const a = daysBetween(r.day, dayKey(now)); return a >= 0 && a < n; });
const top = (list, f) => list.reduce((a, x) => Math.max(a, f(x) ?? 0), 0);
const sum = (list, f) => list.reduce((a, x) => a + (f(x) ?? 0), 0);
const minutesOf = list => sum(list, r => r.sec) / 60;

// ---------- co trener wie o osobie ----------
/** Stan trenera. Przy pierwszym użyciu powstaje z historii jazd, więc osoba z dorobkiem nie zaczyna od zera. */
export function coach(p) {
  if (p.coach) { if (!p.coach.ladder) newLadder(p.coach); return p.coach; }
  const usual = p.rides.slice(-10).map(r => r.sec / 60).sort((a, b) => a - b), middle = usual[Math.floor(usual.length / 2)] ?? 30;
  const level = p.ftpSource === 'szacunek' ? 1 : clamp(1 + fitnessLevel(P.wkgOf(p)).index, 1, 4), longest = top(p.rides.slice(-15), r => r.sec / 60);
  const base = Math.max(1, BASE_MINUTES.filter(m => m <= longest + 1).length);
  p.coach = {
    met: false,          // czy już się poznaliście
    ladder: 2,           // wersja drabinek, z której pochodzą stopnie
    goal: 'kondycja', minutes: MINUTES.reduce((a, m) => (Math.abs(m - middle) < Math.abs(a - middle) ? m : a), 30), hints: true,
    skill: { baza: Math.min(base, 6), kadencja: level, tempo: level, podjazdy: level, prog: level, vo2: level, sprinty: level },
    weeks: 0,            // przepracowane tygodnie, z nich wynika faza cyklu
    plan: null,          // { week, sign, phase, list: [{ kind, minutes, terrain }], paid }
    cycle: null,         // { week, ftp }: od czego zaczął się cykl
    log: [],             // zamknięte tygodnie
    tasks: [], n: 0, recent: [], done: 0, stars: 0,
  };
  return p.coach;
}

/** Interwały mają teraz na każdym stopniu więcej mocnej jazdy, więc dawny stopień zamienia się na ten z podobną jej ilością. */
function newLadder(c) { c.skill.vo2 = [1, 1, 1, 2, 2, 3, 3, 4, 5, 6][c.skill.vo2 - 1] ?? 1; c.ladder = 2; }

// ---------- plan tygodnia ----------
export const kindName = kind => LABEL[kind] ?? rung(kind, 1).name.replace(/ \d.*/, '');
/** Rodzaj przejechanej jazdy w języku planu. */
const kindOf = r => (r.workout ? kindOfId(r.workout) : r.mode === 'wolna' ? 'trasa' : r.mode);
const wasHard = r => (isOutside(r) ? r.rpe >= 6 : r.eased ? false : HARD.has(kindOf(r)) || r.intensity >= 0.85); // o przejeździe na innym rowerze mówi tylko odczucie
/** Trening przerwany przed 60% czasu i test bez wyniku nie zaliczają jazdy z planu. */
const cutShort = r => Boolean(r.cut) || Boolean(r.workout) && r.accuracy === undefined && r.sec < workoutSeconds(workoutById(r.workout)) * (r.eased ? 0.4 : 0.6);

/** Która wersja treningu wypada teraz: po każdym przejechanym kolejna, żeby ten sam stopień się nie nudził. */
const nextForm = (p, kind) => FORMS[p.rides.filter(r => kindOfId(r.workout) === kind).length % FORMS.length];
/** Najwyższy zdobyty stopień, który mieści się w czasie tej osoby. */
export function workoutFor(p, kind, minutes = coach(p).minutes, form = nextForm(p, kind)) {
  if (!LADDERS[kind]) return workoutById(kind);
  const limit = minutes * 75; // sekundy: czas tej osoby z zapasem jednej czwartej
  for (let l = coach(p).skill[kind]; l >= 1; l--) { const w = rung(kind, l, undefined, form); if (workoutSeconds(w) <= limit) return w; }
  for (let n = rung(kind, 1, undefined, form).times - 1; n > 2; n--) { const w = rung(kind, 1, n, form); if (workoutSeconds(w) <= limit) return w; }
  return rung(kind, 1, 2, form);
}

function compose(p, c, phase, now) {
  const g = GOALS[c.goal], n = clamp(p.goal, 2, 6), m = c.minutes, today = dayKey(now), light = phase === 3;
  // W lżejszym tygodniu jazd jest tyle samo, ale są krótsze mniej więcej o połowę.
  const make = kind => (kind === 'trasa' ? { kind, minutes: Math.max(15, near5(m * [1.1, 1.25, 1.4, 0.6][phase])), terrain: light ? 'plaska' : g.terrain[phase] } : { kind, minutes: light ? Math.max(20, near5(m * 0.6)) : m });
  if (p.ftpSource === 'szacunek') return [p.rides.some(r => !isOutside(r)) ? null : 'start', 'test', 'baza', 'trasa', 'kadencja', 'baza', 'trasa'].filter(Boolean).slice(0, n).map(make);
  const age = daysBetween(lastTest(p)?.day ?? p.ftpDate, today); // poprawki po treningach nie odsuwają testu
  const [key, second] = [age >= 42 && phase !== 3 ? 'test' : g.key[phase], g.second[phase]];
  const list = phase === 3
    ? { 2: ['kadencja', 'test'], 3: ['baza', 'kadencja', 'test'], 4: ['baza', 'kadencja', 'luz', 'test'], 5: ['baza', 'kadencja', 'trasa', 'luz', 'test'], 6: ['baza', 'kadencja', 'luz', 'trasa', 'baza', 'test'] }[n].map(k => (k === 'test' && age < 14 ? g.key[0] : k)) // świeży wynik już jest, więc zamiast testu krótki mocny trening
    : { 2: [key, 'trasa'], 3: phase ? [key, 'trasa', second] : [key, 'baza', 'trasa'], // przy trzech jazdach druga mocna daje więcej niż druga spokojna
         4: [key, 'baza', second, 'trasa'], 5: [key, 'baza', second, 'kadencja', 'trasa'], 6: [key, 'baza', second, 'luz', 'baza', 'trasa'] }[n];
  return list.map(make);
}

/** Plan bieżącego tygodnia. Nowy tydzień zamyka poprzedni, a zmiana celu układa plan od nowa. */
export function weekPlan(p, now = new Date()) {
  const c = coach(p), week = weekKey(now), sign = `${c.goal}/${p.goal}/${c.minutes}`; relog(p, c);
  if (c.plan && c.plan.week < week) closeWeek(p, c, now);
  if (c.plan?.week !== week || c.plan.sign !== sign) {
    const phase = c.weeks % 4, same = c.plan?.week === week;
    c.plan = { week, sign, phase, list: compose(p, c, phase, now), paid: Boolean(same && c.plan.paid) };
    if (!c.cycle || (phase === 0 && !same)) c.cycle = { week, ftp: p.ftpSource === 'szacunek' ? null : p.ftp };
  }
  // Pierwszy test wypada w środku tygodnia i od niego liczy się cel cyklu.
  if (!c.cycle.ftp && p.ftpSource !== 'szacunek') c.cycle.ftp = p.ftp;
  return c.plan;
}
/** Do zamkniętego tygodnia mogły dojść jazdy: wpisane z datą wstecz albo przejechane na urządzeniu, które długo nie miało internetu. */
function relog(p, c) {
  for (const e of c.log.slice(-5)) {
    const end = shiftWeek(e.week, 1), rides = p.rides.filter(r => r.day >= e.week && r.day < end); if (rides.length === e.rides) continue;
    Object.assign(e, { done: clamp(e.done + rides.length - e.rides, 0, e.planned), rides: rides.length, min: Math.round(minutesOf(rides)), load: Math.round(sum(rides, r => r.load)) });
  }
}
function closeWeek(p, c, now) {
  const { week } = c.plan, rides = P.ridesInWeek(p, week), list = sessions(p, c.plan);
  c.log.push({ week, planned: list.length, done: list.filter(s => s.ride).length, rides: rides.length, min: Math.round(minutesOf(rides)), load: Math.round(sum(rides, r => r.load)), ftp: p.ftp });
  c.log = c.log.slice(-52);
  if (rides.length) c.weeks++;
  const last = p.rides.at(-1);
  // Po dwóch tygodniach bez jazdy cykl zaczyna się od początku, a stopnie schodzą niżej.
  if (last && daysBetween(last.day, dayKey(now)) >= 14 && c.weeks % 4) c.weeks += 4 - (c.weeks % 4);
}

/** Jazdy z planu z dopisaną jazdą, która je zaliczyła. Najpierw liczy się ten sam rodzaj, potem podobny wysiłek. */
export function sessions(p, plan = weekPlan(p)) {
  const out = plan.list.map(s => ({ ...s, ride: null }));
  const take = (r, test) => { const s = out.find(x => !x.ride && test(x)); if (s) s.ride = r; return Boolean(s); };
  const rides = P.ridesInWeek(p, plan.week).filter(r => P.countsForGoal(r) && !cutShort(r));
  for (const r of rides.filter(q => !take(q, s => s.kind === kindOf(q)))) take(r, s => (s.kind === 'start' ? !isOutside(r) : s.kind !== 'test' && HARD.has(s.kind) === wasHard(r))); // na poznanie roweru wystarcza dowolna jazda, byle na nim
  return out;
}
/** Zamienia jazdę z planu na lżejszą. */
export function swap(p, index, now = new Date()) {
  const s = weekPlan(p, now).list[index], m = coach(p).minutes;
  p.coach.plan.list[index] = s.kind === 'test' || s.kind === 'kadencja' ? { kind: 'trasa', minutes: m, terrain: 'plaska' } : HARD.has(s.kind) ? { kind: 'kadencja', minutes: m } : { kind: 'luz', minutes: 20 };
}

/** Jazda z planu jako propozycja, którą umie uruchomić ekran główny. */
export function asTip(p, s, why = '') {
  const w = LADDERS[s.kind] || s.kind === 'start' || s.kind === 'luz' ? workoutFor(p, s.kind, s.minutes) : null, text = `${why ? `${why} ` : ''}${WHY[s.kind] ?? w.why}`;
  if (s.kind === 'test') return { type: 'test', kindId: 'test', title: p.ftpSource === 'szacunek' ? 'Zmierz swój poziom' : 'Sprawdź, ile przybyło', why: text };
  if (s.kind === 'wyscig') return { type: 'wyscig', kindId: 'wyscig', title: 'Czas na wyścig', why: text };
  if (s.kind === 'trasa') return { type: 'wolna', kindId: 'trasa', minutes: s.minutes, kind: s.terrain, title: `${KINDS[s.terrain].name}, ${s.minutes} minut`, why: text };
  return { type: 'trening', kindId: s.kind, workout: w.id, title: w.name, why: text };
}

/** Wybiera jazdę na dziś: z planu, ale z oglądaniem się na wczoraj, na zmęczenie i na dane z zegarka. */
export function today(p, now = new Date()) {
  const day = dayKey(now), plan = weekPlan(p, now);
  if (!p.rides.length) return asTip(p, { kind: 'start' });
  if (p.rides.some(r => r.day === day && P.countsForGoal(r))) return { type: 'wolna', kindId: 'dokladka', minutes: 15, kind: 'plaska', title: 'Dokładka na dziś', why: 'Na dziś wystarczy. Jeśli masz ochotę, wybierz krótką i lekką trasę.' };
  const r = current(p, now.getTime()), v = r && knows(r) ? judge(r) : null;
  if (v?.level === 0) return { ...asTip(p, { kind: 'luz' }), title: 'Dzień na odpoczynek', why: `${v.why} Odpuść albo pokręć bardzo lekko.` };
  return choose(p, plan, now, v);
}
function choose(p, plan, now, v = null) {
  const day = dayKey(now), last = p.rides.at(-1), gap = daysBetween(last.day, day), { week, usual } = trainingLoad(p.rides, day);
  if (gap >= 10) return { ...asTip(p, { kind: 'trasa', minutes: 20, terrain: 'plaska' }), title: 'Wróć na trasę', why: `Od ostatniej jazdy mija ${gap} dni. Zacznij od spokojnych dwudziestu minut.` };
  if (p.rides.length > 6 && daysBetween(p.rides[0].day, day) >= 14 && week > usual * 1.5) return asTip(p, { kind: 'kadencja', minutes: coach(p).minutes }, 'Ostatni tydzień był wyraźnie cięższy niż zwykle.');
  const left = sessions(p, plan).filter(s => !s.ride), tired = gap === 1 && wasHard(last);
  if (!left.length) return { type: 'wolna', kindId: 'dodatek', minutes: 20, kind: 'plaska', title: 'Jazda dla przyjemności', why: 'Plan na ten tydzień jest zrobiony. Wszystko ponad to jest już tylko dla frajdy.' };
  const calm = left.filter(s => !HARD.has(s.kind)), easy = calm.find(s => s.kind !== 'trasa') ?? calm[0], hard = left.find(s => HARD.has(s.kind));
  if (v?.level === 1 || tired) {
    const why = v?.level === 1 ? v.why : 'Wczoraj było mocno, więc dziś spokojniej.';
    // Dłuższa trasa na zmęczone nogi robi się krótsza i płaska.
    if (easy?.kind === 'trasa') return { ...asTip(p, { ...easy, minutes: near5(Math.min(easy.minutes, coach(p).minutes) * 0.75), terrain: 'plaska' }), why: `${why} Krócej i po płaskim, żeby nogi odpoczęły.` };
    return asTip(p, easy ?? { kind: 'baza', minutes: coach(p).minutes }, why);
  }
  if (v?.level === 3 && hard) return asTip(p, hard, `${v.why} Warto to wykorzystać.`);
  return asTip(p, left[0]);
}
/** Co będzie następne, gdy dzisiejsza jazda jest już zrobiona. Null, gdy jutro zaczyna się nowy tydzień. */
export function nextUp(p, now = new Date()) {
  const t = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 12), plan = weekPlan(p, now);
  return weekKey(t) === plan.week && p.rides.length ? choose(p, plan, t) : null;
}

// ---------- zadania ----------
const fresh = (p, m) => p.rides.filter(r => r.id > m.from);
const inWeek = (p, m) => P.ridesInWeek(p, m.week);
/** Rekord mocy z ostatnich ośmiu tygodni do pobicia o włos. */
const power = (w, label, cap) => ({
  scope: 'jazda', hard: true, unit: 'W', name: m => `Utrzymaj ${m.target} W przez ${label}`, tip: m => `Twój najlepszy wynik z ostatnich tygodni to ${m.was} W.`,
  make: ({ p, now }) => { const was = top(inDays(p, now, 56), r => r[`p${w}`]), target = Math.min(Math.max(was + 2, Math.round(was * 1.02)), Math.round(p.ftp * cap)); return was > p.ftp * 0.5 && target > was && p.ftpSource !== 'szacunek' ? { target, was } : null; },
  value: (m, p) => top(fresh(p, m), r => r[`p${w}`]), live: (m, l) => l.average(w) / m.target, go: () => free(Math.max(20, w / 40), 'pagorki'),
});
/** Zwykła trasa na tyle minut. */
const free = (minutes, kind = 'plaska') => ({ type: 'wolna', minutes, kind });
const GOLD = { sprint: 'za sprint', podjazd: 'za podjazd', zajac: 'w pogoni za zającem', mlynek: 'w młynku' };
const TOWERS = [['Pałac Kultury i Nauki', 237], ['wieża Eiffla', 330], ['Burdż Chalifa', 828], ['Śnieżka od poziomu morza', 1603], ['Rysy od poziomu morza', 2499]];
/**
 * Pomysły na zadania. make dobiera liczby do osoby albo zwraca null, gdy pomysł do niej nie pasuje.
 * go mówi, dokąd prowadzi przycisk, a live liczy postęp w trakcie jazdy (0 do 1).
 */
export const IDEAS = {
  moc60: power(60, 'minutę', 1.7),
  moc300: power(300, '5 minut', 1.24),
  moc1200: power(1200, '20 minut', 1.05),
  dlugo: {
    scope: 'jazda', unit: 'min', name: m => `Jedź ${m.target} minut bez kończenia`, tip: m => (m.was ? `Najdłuższa jazda z ostatniego miesiąca trwała ${m.was} minut.` : 'Tempo jest dowolne, liczy się wytrwałość.'), go: ({ m }) => free(near5(m.target * 1.15)),
    make: ({ p, c, now }) => { const was = Math.round(top(inDays(p, now, 28), r => r.sec) / 60), target = clamp(near5(Math.max(was * 1.1, was + 5, 20)), 20, Math.min(120, c.minutes * 1.8)); return target > was ? { target, was } : null; },
    value: (m, p) => top(fresh(p, m), r => r.sec / 60), live: (m, l) => l.ride.time / 60 / m.target,
  },
  wspinaczka: {
    scope: 'jazda', unit: 'm', name: m => `Zbierz ${m.target} m w górę w jednej jeździe`, tip: () => 'Najłatwiej na trasie typu Góry albo Serpentyny.', go: ({ p, c }) => routeTip(p, c, 'gory'),
    make: ({ p, now }) => { const was = top(inDays(p, now, 42), r => r.up); return { target: Math.max(60, Math.round((was * 1.1) / 10) * 10) }; },
    value: (m, p) => top(fresh(p, m), r => r.up), live: (m, l) => l.climbed / m.target,
  },
  rytm: {
    scope: 'jazda', unit: 'min', name: m => `Utrzymaj rytm ×3 przez ${m.target} minut jazdy`, tip: () => 'Kręć równo, od 70 do 110 obrotów, i nie przestawaj na zjazdach.', go: ({ m }) => free(near5(m.target * 1.4 + 5)),
    make: ({ p, now }) => ({ target: clamp(Math.round(top(inDays(p, now, 28), r => r.flow) / 60) + 2, 4, 40) }),
    value: (m, p) => top(fresh(p, m), r => r.flow / 60), live: (m, l) => l.ride.flowBest / 60 / m.target,
  },
  rowno: {
    scope: 'jazda', yes: true, name: () => 'Przejedź 20 minut bez szarpania', tip: () => 'Pod górę nie dokładaj, na zjazdach nie odpuszczaj. Liczy się równa moc od startu do końca.', go: () => free(30),
    make: () => ({ target: 1 }), value: (m, p) => (fresh(p, m).some(r => r.sec >= 1200 && r.avg > 0 && r.np / r.avg <= 1.06) ? 1 : 0),
  },
  split: {
    scope: 'jazda', yes: true, name: () => 'Niech druga połowa będzie mocniejsza', tip: () => 'Wybierz trasę na co najmniej kwadrans. Zacznij spokojnie i w drugiej połowie dołóż 5% mocy.', go: ({ p, c }) => routeTip(p, c, 'plaska'),
    make: () => ({ target: 1 }), value: (m, p) => (fresh(p, m).some(r => r.mode === 'wolna' && r.sec >= 900 && r.split >= 1.05) ? 1 : 0),
  },
  spokoj: {
    scope: 'jazda', yes: true, name: m => `Jedź ${m.min} minut naprawdę spokojnie`, tip: () => 'Bez zrywów i bez gonienia nikogo. Lekkie dni robią miejsce na mocne.', go: ({ m }) => free(near5(m.min * 1.2)),
    make: ({ c }) => ({ target: 1, min: Math.min(40, c.minutes) }), value: (m, p) => (fresh(p, m).some(r => r.sec >= m.min * 60 && r.intensity <= 0.72) ? 1 : 0),
  },
  kadencja: {
    scope: 'jazda', unit: 'obr./min', name: m => `Średnio ${m.target} obrotów przez 20 minut`, tip: () => 'Odpuść trochę opór i kręć szybciej. Kolanom będzie lżej.', go: () => free(30),
    make: ({ p, now }) => { const list = inDays(p, now, 28).filter(r => r.cad && r.sec >= 600), was = list.length ? sum(list, r => r.cad) / list.length : 80; return was < 92 ? { target: clamp(Math.round(was + 3), 76, 94) } : null; },
    value: (m, p) => top(fresh(p, m).filter(r => r.sec >= 1200), r => r.cad),
  },
  celnie: {
    scope: 'jazda', unit: '%', name: m => `Zrób trening z trafieniem ${m.target}%`, tip: () => 'Zmieniaj opór tuż przed końcem odcinka, a nie po nim.', go: ({ p }) => { const s = sessions(p).find(x => !x.ride && LADDERS[x.kind]); return asTip(p, s ?? { kind: 'baza', minutes: coach(p).minutes }); },
    make: ({ p, now }) => { const list = inDays(p, now, 42).filter(r => r.accuracy); return { target: clamp(near5((list.length ? (sum(list, r => r.accuracy) / list.length) * 100 : 70) + 5), 75, 95) }; },
    value: (m, p) => Math.round(top(fresh(p, m), r => r.accuracy) * 100),
  },
  kraina: {
    scope: 'jazda', yes: true, name: m => `Ukończ trasę w ${isCity(m.biome) ? 'mieście' : 'krainie'}: ${BIOMES[m.biome].name}`, tip: m => (m.was ? 'Dawno Cię tam nie było.' : 'Jeszcze Cię tam nie było.'), go: ({ p, c, m }) => routeTip(p, c, 'pagorki', m.biome),
    make: ({ p, r }) => { const list = r.shuffle(P.openBiomes(p, 'pagorki')).sort((a, b) => (p.biomes[a] ?? 0) - (p.biomes[b] ?? 0)); return { target: 1, biome: list[0], was: p.biomes[list[0]] ?? 0 }; },
    value: (m, p) => (fresh(p, m).some(r => r.complete && r.biome === m.biome) ? 1 : 0),
  },
  trasa: {
    scope: 'jazda', yes: true, name: m => `Przejedź moją trasę: ${m.label}`, tip: m => `${BIOMES[m.biome].name}, ${KINDS[m.kind].name.toLowerCase()}, około ${m.min} minut. Wymyśliłam ją specjalnie dla Ciebie.`, go: ({ m }) => ({ type: 'trasa', spec: m.spec }),
    make: ({ p, c, r }) => {
      const kind = r.pick(c.goal === 'gory' ? ['gory', 'serpentyny', 'wyprawa'] : Object.keys(KINDS)), biome = r.pick(P.openBiomes(p, kind)), min = near5(clamp(c.minutes * r.range(0.8, 1.2), 15, 60));
      const spec = P.makeSpec(p, { seed: `h${r.int(1296, 46655).toString(36)}`, kind, biome, minutes: min }), route = getRoute(spec);
      return { target: 1, kind, biome, min, spec, key: route.key, label: route.name };
    },
    value: (m, p) => (fresh(p, m).some(r => r.complete && r.route === m.key) ? 1 : 0),
  },
  pocztowka: {
    scope: 'jazda', unit: '', name: m => `Zdobądź ${count(m.target, 'nową pocztówkę', 'nowe pocztówki', 'nowych pocztówek')} z miasta: ${BIOMES[m.city].name}`, tip: () => 'Pocztówkę dostajesz za każdy zabytek mijany po raz pierwszy.',
    make: ({ p, r }) => { const list = CITIES.filter(id => P.biomeOpen(p, id) && P.cardsOf(p, id).have < P.cardsOf(p, id).all); if (!list.length) return null; const city = r.pick(list), { have, all } = P.cardsOf(p, city); return { target: Math.min(2, all - have), city, base: have }; },
    value: (m, p) => P.cardsOf(p, m.city).have - m.base, live: (m, l) => l.ride.seen.filter(id => LANDMARKS[id].city === m.city && !l.p.postcards[id]).length / m.target,
    go: ({ p, c, m }) => ({ type: 'trasa', spec: P.cityRoute(p, m.city, c.minutes) }),
  },
  rewanz: {
    scope: 'jazda', yes: true, hard: true, name: m => `Pobij swój czas: ${m.label}`, tip: m => `Do pobicia jest ${clock(m.best)}. Na trasie zobaczysz ducha swojego rekordu.`, go: ({ m }) => ({ type: 'trasa', spec: specFromKey(m.key) }),
    make: ({ p, now, r }) => { const list = Object.entries(p.routes).filter(([key, v]) => v.best && v.ghost && v.last && key.includes('~') && daysBetween(v.last, dayKey(now)) >= 3); if (!list.length) return null; const [key, v] = r.pick(list); return { target: 1, key, label: v.name, best: v.best }; },
    value: (m, p) => (p.routes[m.key]?.best < m.best ? 1 : 0),
  },
  dom: {
    scope: 'jazda', yes: true, hard: true, name: m => `Pobij czas: ${m.who}, ${m.label}`, tip: m => `Do pobicia jest ${clock(m.best)}. Rywal mieszka pod tym samym dachem.`, go: ({ m }) => ({ type: 'trasa', spec: specFromKey(m.key) }),
    make: ({ p, r, others }) => { const list = others.flatMap(o => Object.entries(o.p.routes).filter(([key, v]) => v.best && key.includes('~') && !(p.routes[key]?.best < v.best)).map(([key, v]) => ({ key, label: v.name, best: v.best, who: o.name }))); return list.length ? { target: 1, ...r.pick(list) } : null; },
    value: (m, p) => (p.routes[m.key]?.best < m.best ? 1 : 0),
  },
  rywal: {
    scope: 'jazda', yes: true, hard: true, name: m => `Przyjedź na metę przed: ${m.who}`, tip: m => (m.lost ? `Na razie przegrane pojedynki: ${m.lost}. Czas to zmienić.` : 'Jeszcze nie było takiego pojedynku.'), go: () => ({ type: 'wyscig' }),
    make: ({ p, r }) => { const x = r.shuffle(leagueRivals(p.league.division, p.league.season)).sort((a, b) => (p.h2h[b.id]?.[1] ?? 0) - (p.h2h[a.id]?.[1] ?? 0))[r.int(0, 2)]; return { target: 1, rival: x.id, who: x.name, base: p.h2h[x.id]?.[0] ?? 0, lost: p.h2h[x.id]?.[1] ?? 0 }; },
    value: (m, p) => ((p.h2h[m.rival]?.[0] ?? 0) > m.base ? 1 : 0),
  },
  medal: {
    scope: 'jazda', yes: true, name: m => `Zdobądź złoto ${GOLD[m.type]}`, tip: m => ({ sprint: 'Zrzuć opór tuż przed bramą i rozkręć nogi, dopiero potem dokręć.', podjazd: 'Zacznij podjazd spokojniej, niż masz ochotę, i przyspiesz w połowie.', zajac: 'Nie czekaj, aż ucieknie. Dogoń go w pierwszych dziesięciu sekundach.', mlynek: 'Najpierw zmniejsz opór, potem przyspiesz nogi.' })[m.type], go: ({ p, c, m }) => routeTip(p, c, m.type === 'podjazd' ? 'gory' : 'plaska'),
    make: ({ p, r }) => { const type = r.shuffle(Object.keys(GOLD)).sort((a, b) => (p.totals.gold[a] ?? 0) - (p.totals.gold[b] ?? 0))[r.int(0, 1)]; return { target: 1, type, base: p.totals.gold[type] ?? 0 }; },
    value: (m, p) => ((p.totals.gold[m.type] ?? 0) > m.base ? 1 : 0),
  },
  minuty: {
    scope: 'tydzien', unit: 'min', name: m => `Jedź w tym tygodniu ${m.target} minut`, tip: m => (m.was ? `Zwykle wychodzi Ci około ${m.was}.` : 'Możesz je podzielić, jak chcesz.'),
    make: ({ p, c, now }) => { const was = Math.round(minutesOf(inDays(p, now, 28)) / 4); return { target: Math.max(near5(was * 1.08), near5(p.goal * c.minutes * 0.8)), was }; },
    value: (m, p) => minutesOf(inWeek(p, m)),
  },
  wieza: {
    scope: 'tydzien', unit: 'm', name: m => `Wjedź w tym tygodniu na wysokość: ${m.label}`, tip: m => `To ${num(m.target)} metrów w górę. Liczą się wszystkie jazdy tygodnia.`, go: ({ p, c }) => routeTip(p, c, 'gory'),
    make: ({ p, now }) => { const was = sum(inDays(p, now, 28), r => r.up) / 4, [label, target] = TOWERS.find(([, h]) => h > was * 0.95) ?? TOWERS.at(-1); return target < Math.max(was * 2.2, 340) ? { target, label } : null; },
    value: (m, p) => sum(inWeek(p, m), r => r.up),
  },
  plan: {
    scope: 'tydzien', unit: '', name: () => 'Zrób cały plan tygodnia', tip: () => 'Każda jazda z planu się liczy, kolejność jest dowolna.',
    make: ({ p, now }) => { const list = sessions(p, weekPlan(p, now)), left = list.filter(s => !s.ride).length; return left && left <= daysLeft(now) ? { target: list.length } : null; },
    value: (m, p) => (p.coach.plan?.week === m.week ? sessions(p, p.coach.plan).filter(s => s.ride).length : 0),
  },
  rozne: {
    scope: 'tydzien', unit: '', name: () => 'Zrób trening, wyścig i zwykłą trasę', tip: () => 'Trzy różne jazdy w jednym tygodniu, w dowolnej kolejności.',
    make: ({ p }) => (p.goal >= 3 ? { target: 3 } : null), value: (m, p) => new Set(inWeek(p, m).filter(P.countsForGoal).map(r => r.mode).filter(x => x !== 'test' && x !== 'poza')).size,
  },
};
const daysLeft = now => 7 - ((now.getDay() + 6) % 7);
const routeTip = (p, c, kind, biome = null) => ({ type: 'trasa', spec: P.makeSpec(p, { seed: `z${c.n}${kind[0]}${dayKey().slice(5).replace('-', '')}`, kind, biome: biome ?? P.openBiomes(p, kind)[c.n % P.openBiomes(p, kind).length], minutes: c.minutes }) });

/** Dokłada zadania, aż będą trzy: dwa na jedną jazdę i jedno na tydzień. Każde kolejne powstaje z aktualnych wyników. */
function fill(p, c, now, others) {
  const day = dayKey(now), week = weekKey(now);
  c.tasks = c.tasks.filter(m => IDEAS[m.id] && m.until >= day);
  for (let guard = 0; c.tasks.length < 3 && guard < 6; guard++) {
    const r = rng(hash(`trener/${p.created}/${p.name}/${c.n++}`)), weekly = !c.tasks.some(m => IDEAS[m.id].scope === 'tydzien') && daysLeft(now) >= 3;
    const pool = Object.keys(IDEAS).filter(id => IDEAS[id].scope === (weekly ? 'tydzien' : 'jazda') && !c.tasks.some(m => m.id === id) && !(IDEAS[id].hard && c.tasks.some(m => IDEAS[m.id].hard)));
    // Świeże pomysły idą przed niedawnymi, a te pasujące do celu mają dwa losy zamiast jednego.
    const lots = r.shuffle(pool.flatMap(id => (GOALS[c.goal].likes.includes(id) ? [id, id] : [id]))), order = [...new Set(lots)].sort((a, b) => c.recent.includes(a) - c.recent.includes(b));
    for (const id of order) {
      const made = IDEAS[id].make({ p, c, now, r, others });
      if (!made) continue;
      const m = { id, ...made, from: now.getTime(), week, until: weekly || id === 'rywal' ? dayKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() + daysLeft(now) - 1, 12)) : dayKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() + 10, 12)) };
      if (IDEAS[id].value(m, p) >= m.target) continue;
      c.tasks.push(m); c.recent = [...c.recent, id].slice(-7);
      break;
    }
  }
  c.tasks.sort((a, b) => (IDEAS[a.id].scope === 'tydzien') - (IDEAS[b.id].scope === 'tydzien'));
}
const reward = m => ({ xp: IDEAS[m.id].scope === 'tydzien' ? 200 : IDEAS[m.id].hard ? 160 : 120, coins: 25 });
/** Bieżące zadania gotowe do pokazania. */
export function tasks(p, now = new Date(), others = []) {
  const c = coach(p); weekPlan(p, now); fill(p, c, now, others);
  return c.tasks.map(m => { const idea = IDEAS[m.id], value = Math.min(m.target, idea.value(m, p)); return { m, name: idea.name(m), tip: idea.tip(m), yes: Boolean(idea.yes), weekly: idea.scope === 'tydzien', unit: idea.unit ?? '', value, target: m.target, share: value / m.target, xp: reward(m).xp, go: idea.go ? () => idea.go({ p, c, m }) : null }; });
}
/** Wymyśla inne zadanie w miejsce wskazanego. */
export function another(p, m, now = new Date(), others = []) { const c = coach(p); c.tasks = c.tasks.filter(x => x !== m); fill(p, c, now, others); }

// ---------- po jeździe ----------
/** Ocenia jazdę: zmienia stopnie, zalicza zadania i dopisuje punkty. Wołane z finishRide przed podliczeniem. */
export function debrief(p, ride, out, xp, now = new Date(), others = []) {
  const c = coach(p), plan = weekPlan(p, now), res = (out.coach = { skill: null, tasks: [], plan: false, stars: 0, tuned: null });
  noteHeart(p, ride, out.result);
  const kind = kindOf(ride), at = p.rides.indexOf(ride), before = p.rides[at - 1], pause = before && at === p.rides.length - 1 ? daysBetween(before.day, ride.day) : 0; // po wpisie z datą wstecz mogą już być nowsze jazdy
  if (pause >= 14) for (const k of Object.keys(c.skill)) c.skill[k] = Math.max(1, c.skill[k] - (pause >= 28 ? 2 : 1));
  if (LADDERS[kind] && ride.accuracy !== undefined && !ride.eased) {
    const had = c.skill[kind], level = workoutById(ride.workout).level;
    const next = ride.accuracy >= 0.8 && level >= had ? Math.min(10, had + 1) : ride.accuracy < 0.55 && level <= had && ride.miss !== 'mocno' ? Math.max(1, had - 1) : had; // za mocna jazda to nie powód, żeby schodzić niżej
    if (next !== had) { c.skill[kind] = next; res.skill = { kind, from: had, to: next }; }
  }
  // Wytrzymałość rośnie też na zwykłych trasach, gdy jazda trwa tyle, co następny stopień.
  if ((kind === 'trasa' || (isOutside(ride) && !out.again)) && ride.sec / 60 >= (BASE_MINUTES[c.skill.baza] ?? Infinity)) { res.skill = { kind: 'baza', from: c.skill.baza, to: ++c.skill.baza }; }
  // Po wyraźnym wzroście FTP te same stopnie są cięższe, więc mocne schodzą o jeden.
  if (out.ftp && !out.ftp.first && out.ftp.after >= out.ftp.before * 1.04) for (const k of ['tempo', 'podjazdy', 'prog', 'vo2']) c.skill[k] = Math.max(1, c.skill[k] - 1);
  if (!out.ftp && ride.accuracy !== undefined) { const from = p.ftp, t = tune(p, out, ride.day); if (t) res.tuned = tuneLine(t, from, p.ftp); }

  const star = n => { c.stars += n; res.stars += n; };
  for (const m of [...c.tasks]) {
    const idea = IDEAS[m.id];
    if (!idea || idea.value(m, p) < m.target) continue;
    const { xp: value, coins } = reward(m);
    c.tasks = c.tasks.filter(x => x !== m); c.done++; star(1);
    p.coins += coins; xp.push({ label: 'Zadanie trenera', value }); res.tasks.push(idea.name(m));
  }
  const list = sessions(p, plan);
  if (!plan.paid && list.every(s => s.ride)) { plan.paid = true; res.plan = true; star(2); p.coins += 40; xp.push({ label: 'Cały plan tygodnia', value: 200 }); }
  res.gifts = P.SHOP.filter(i => i.stars && i.stars <= c.stars && i.stars > c.stars - res.stars);
  fill(p, c, now, others);
  res.text = verdict(p, ride, out, now);
  res.mood = out.ftp?.after > out.ftp?.before || res.tasks.length || res.plan || res.skill?.to > res.skill?.from ? 'duma' : ride.accuracy < 0.55 && kind !== 'start' ? 'troska' : 'radosc';
}
export const skillLine = s => `${SKILLS[s.kind]}: stopień ${s.to} z 10`;

function verdict(p, ride, out, now) {
  const r = rng(hash(`ocena/${ride.id}`)), res = out.coach, say = [], kind = kindOf(ride), acc = ride.accuracy === undefined ? null : Math.round(ride.accuracy * 100);
  if (ride.cut && !out.ftp) say.push('Test przerwany przed końcem, więc FTP zostaje bez zmian. Test kończy się sam, gdy brakuje Ci sił na kolejny stopień.');
  else if (ride.mode === 'test' && out.ftp) say.push(out.ftp.first ? `Mamy punkt wyjścia: ${out.ftp.after} W. Od dziś plan jest naprawdę Twój.` : out.ftp.after > out.ftp.before ? `Z ${out.ftp.before} na ${out.ftp.after} W. To zasługa każdej spokojnej jazdy, nie tylko tych mocnych.` : 'Wynik nie wzrósł, i to też jest informacja. Najpierw trochę odpoczniemy, potem wrócimy do progów.');
  else if (ride.sec < 480) say.push('Krótko, ale lepiej tak niż wcale. Do planu liczą się jazdy od ośmiu minut.');
  else if (isOutside(ride)) say.push(`${count(Math.round(ride.sec / 60), 'minuta', 'minuty', 'minut')} na innym rowerze, wysiłek ${FELT[ride.rpe]}. ${r.pick(['Nogi nie wiedzą, czyj to rower, więc forma zostaje z Tobą.', 'Wliczam to do kondycji i do planu.', 'Dobrze, że trening się nie urwał.'])}`);
  else if (ride.workout && acc === null && !cutShort(ride)) say.push(`Zrobione ${Math.min(99, Math.round((ride.sec / workoutSeconds(workoutById(ride.workout))) * 100))}% treningu, więc do planu się liczy.`);
  else if (ride.workout && acc === null) say.push('Przerwany trening to nie porażka. Następnym razem zacznij od niższej mocy, a dokończysz.');
  else if (kind === 'start' && acc !== null) say.push(`Pierwsze kilometry za Tobą. ${acc >= 70 ? `Trafienie ${acc}%, a to dopiero początek.` : 'Trafianie w cel przychodzi z czasem, na razie wystarczy, że znasz już rower.'}`);
  else if (acc !== null) say.push(ride.eased ? `Lżejsza wersja zrobiona, trafienie ${acc}%. Rozsądek też jest treningiem.` : acc >= 90 ? `Trafienie ${acc}%. ${r.pick(['Zegarmistrzowska robota.', 'Aż mi rogi z wrażenia stanęły.', 'Tak się jeździ.'])}` : acc >= 70 ? `Trafienie ${acc}%, solidna praca. ${r.pick(['Zmieniaj opór chwilę wcześniej, a będzie jeszcze równiej.', 'Końcówki odcinków są jeszcze do poprawy.'])}` : `Trafienie ${acc}%. ${{ mocno: 'Moc była częściej za duża niż za mała. W lekkich odcinkach zmniejsz opór, bo to one dają siły na mocne.', nierowno: 'Moc uciekała w obie strony. Zmień opór zaraz po zapowiedzi odcinka i kręć równo.', ...(kind === 'kadencja' ? { mocno: 'Nogi kręciły szybciej, niż trzeba. Trzymaj się obrotów z góry ekranu.', nierowno: 'Obroty skakały. Zmniejsz opór i zmieniaj tempo nóg stopniowo.', slabo: 'Obroty były częściej za niskie. Zmniejsz opór, a nogi same przyspieszą.' } : {}) }[ride.miss] ?? 'Ten trening był dziś za ciężki i to jest w porządku.'}`);
  else if (ride.place) say.push(ride.place === 1 ? 'Wygrana! Będę o tym opowiadać na całej grani.' : ride.place <= 3 ? `${ride.place}. miejsce, podium. ${r.pick(['Rywale już się zastanawiają, kto Cię trenuje.', 'Zapach zwycięstwa był blisko.'])}` : `${ride.place}. miejsce. ${r.pick(['Schowaj się za kimś w pierwszej połowie, a sił starczy na finisz.', 'Wyścig to najlepszy mocny trening, więc nic się nie zmarnowało.'])}`);
  else {
    const minutes = Math.round(ride.sec / 60), usual = inDays(p, now, 28).filter(x => x !== ride), avg = usual.length ? minutesOf(usual) / usual.length : 0;
    say.push(ride.intensity <= 0.72 ? `${count(minutes, 'minuta', 'minuty', 'minut')} spokojnej jazdy. ${r.pick(['Właśnie z takich dni rośnie kondycja.', 'Nogi Ci za to podziękują.'])}` : ride.intensity >= 0.88 ? `Mocne ${count(minutes, 'minuta', 'minuty', 'minut')}, blisko Twojej granicy.` : `${count(minutes, 'minuta', 'minuty', 'minut')} w dobrym tempie${avg && minutes > avg * 1.25 ? ', wyraźnie dłużej niż zwykle' : ''}.`);
    if (ride.split >= 1.05) say.push('Druga połowa mocniejsza od pierwszej, to znak dobrego rozłożenia sił.'); else if (ride.split && ride.split < 0.85) say.push('Początek był za szybki i końcówka to odczuła. Pierwsze pięć minut jedź lżej.');
  }
  if (acc !== null && ride.parts?.length > 2) {
    const q = ride.parts, n = Math.floor(q.length / 3), first = sum(q.slice(0, n), x => x) / n, last = sum(q.slice(-n), x => x) / n;
    if (last < first - 7) say.push('Ostatnie odcinki były słabsze od pierwszych. Zacznij następnym razem odrobinę lżej, a starczy sił do końca.');
    else if (last > first + 7) say.push('Końcówka mocniejsza od początku, czyli siły rozłożone wzorowo.');
    else if (acc >= 80 && Math.max(...q) - Math.min(...q) <= 5) say.push('Wszystkie odcinki prawie identyczne, a to najtrudniejsza sztuka.');
  }
  const beat = acc !== null && heartLine(p, ride); if (beat) say.push(beat);
  if (ride.mode === 'test' && p.heart?.day === ride.day) say.push(`Tętno maksymalne z testu: ${p.heart.max}. Odtąd sprawdzę po nim, czy mocne odcinki są dość mocne.`);
  if (res.tuned) say.push(res.tuned);
  const power = out.records.find(x => x.kind === 'moc' && x.window >= 60);
  if (power && ride.mode !== 'test') say.push(`Do tego rekord: ${power.value} W przez ${{ 60: 'minutę', 300: '5 minut', 1200: '20 minut' }[power.window]}.`);
  if (res.skill) say.push(res.skill.to > res.skill.from ? `${SKILLS[res.skill.kind]} wchodzi na stopień ${res.skill.to}, więc następnym razem będzie trochę trudniej.` : `Schodzimy na stopień ${res.skill.to}: ${SKILLS[res.skill.kind].toLowerCase()}. Szybciej wrócisz na górę z pewnej podstawy.`);
  const list = sessions(p, p.coach.plan), left = list.filter(s => !s.ride).length, next = nextUp(p, now);
  if (res.plan) say.push('Cały plan tygodnia zrobiony. Odpoczynek jest teraz częścią treningu.');
  else if (!next) say.push('Jutro nowy tydzień i nowy plan.');
  else if (left) say.push(`W planie ${plural(left, 'zostaje', 'zostają', 'zostaje')} jeszcze ${count(left, 'jazda', 'jazdy', 'jazd')}. Następna: ${next.title}${wasHard(ride) && (HARD.has(kind) || isOutside(ride)) ? ', ale najpierw daj nogom dzień oddechu' : ''}.`);
  return say.join(' ');
}

// ---------- postępy ----------
/** Kondycja: średnie dzienne obciążenie, w którym jazdy sprzed sześciu tygodni ważą coraz mniej. Punkt na koniec każdego tygodnia. */
export function fitness(p, now = new Date(), weeks = 12) {
  if (!p.rides.length) return [];
  const load = new Map(), today = dayKey(now), out = [];
  for (const r of p.rides) load.set(r.day, (load.get(r.day) ?? 0) + (r.load ?? 0));
  let v = 0;
  for (const d = new Date(`${p.rides[0].day}T12:00`); dayKey(d) <= today; d.setDate(d.getDate() + 1)) {
    const day = dayKey(d); v += ((load.get(day) ?? 0) - v) / 42;
    if (d.getDay() === 0 || day === today) out.push({ day, value: v });
  }
  return out.slice(-weeks);
}
const TYPICAL = { 5: 2.5, 60: 1.4, 300: 1.12, 1200: 0.98 }, WINDOW = { 5: 'pięciosekundowy sprint', 60: 'jedna minuta', 300: 'pięć minut', 1200: 'dwadzieścia minut' };

/** Co widać w jazdach tej osoby: od najważniejszego. Każda uwaga mówi też, co z nią zrobić. */
export function insights(p, now = new Date()) {
  const out = [], add = (mood, title, text) => out.push({ mood, title, text }), day = dayKey(now), c = coach(p);
  const month = inDays(p, now, 28), prior = inDays(p, now, 56).filter(r => !month.includes(r)), { week, usual } = trainingLoad(p.rides, day);
  if (p.rides.length < 3) return [{ mood: 'spokoj', title: 'Dopiero się poznajemy', text: `Po trzech jazdach powiem Ci pierwsze konkretne rzeczy. Na razie ${p.rides.length ? `mam ${count(p.rides.length, 'jazdę', 'jazdy', 'jazd')}` : 'czekam na pierwszą jazdę'}.` }];
  const span = daysBetween(p.rides[0].day, day);
  if (span >= 14 && p.rides.length > 6 && week > usual * 1.5) add('troska', 'Za dużo naraz', 'Ten tydzień jest o ponad połowę cięższy niż Twoja średnia. Zrób dzień przerwy, wtedy praca zamieni się w siłę.');
  const missed = month.filter(r => r.accuracy !== undefined && HARD.has(kindOf(r)) && !r.eased && r.miss !== 'mocno').slice(-2);
  if (missed.length === 2 && missed.every(r => r.accuracy < 0.6)) add('troska', 'Mocne treningi są za ciężkie', 'Dwa ostatnie mocne treningi poszły słabo. Zrób test poziomu, bo FTP może być ustawione za wysoko.');
  if (p.firstFtp && p.ftp !== p.firstFtp) { const d = Math.round((p.ftp / p.firstFtp - 1) * 100); if (d) add(d > 0 ? 'duma' : 'spokoj', d > 0 ? `FTP w górę o ${d}%` : `FTP niżej o ${-d}%`, d > 0 ? `Od pierwszego testu z ${p.firstFtp} na ${p.ftp} W. Ta sama góra jest teraz łatwiejsza.` : p.ftpSource === 'trening' ? 'Dwa mocne treningi z rzędu były za ciężkie, więc cele są teraz niższe. Najbliższy test pokaże, czy tak zostanie.' : 'Po przerwie to normalne. Forma wraca szybciej, niż się ją buduje pierwszy raz.'); }
  else if (p.ftpSource === 'szacunek') add('spokoj', 'Nie znam jeszcze Twojej mocy', 'FTP jest na razie szacunkiem z wagi. Po teście treningi będą trafiać w punkt.');
  if (prior.length >= 3 && month.length) { const a = minutesOf(month), b = minutesOf(prior), d = Math.round((a / b - 1) * 100); if (Math.abs(d) >= 10) add(d > 0 ? 'duma' : 'spokoj', d > 0 ? `O ${d}% więcej jazdy` : `O ${-d}% mniej jazdy`, `${num(a)} minut w ostatnich czterech tygodniach, a w poprzednich ${num(b)}.${d > 60 ? ' Uważaj, żeby nie dokładać za szybko.' : d < 0 ? ' Jedna krótka jazda więcej w tygodniu odwróci ten trend.' : ''}`); }
  const heart = p.rides.filter(r => r.eff && r.sec >= 900), late = heart.filter(r => daysBetween(r.day, day) < 21), early = heart.filter(r => { const a = daysBetween(r.day, day); return a >= 21 && a < 84; });
  if (late.length >= 2 && early.length >= 3) { const d = Math.round(((sum(late, r => r.eff) / late.length) / (sum(early, r => r.eff) / early.length) - 1) * 100); if (Math.abs(d) >= 2) add(d > 0 ? 'duma' : 'spokoj', d > 0 ? 'Serce pracuje oszczędniej' : 'Tętno wyższe niż zwykle', d > 0 ? `Przy tym samym tętnie masz o ${d}% więcej mocy niż wcześniej.` : `Przy tym samym tętnie masz o ${-d}% mniej mocy. Zwykle to zmęczenie, upał albo słaby sen.`); }
  if (month.length >= 6) { const share = month.filter(wasHard).length / month.length; if (share > (p.goal > 3 ? 0.55 : 0.75)) add('troska', 'Za mało spokojnych jazd', `Mocnych jazd jest ${Math.round(share * 100)}%. Najlepiej działa, gdy większość jest lekka, a mocne są naprawdę mocne.`); }
  const best = inDays(p, now, 70), shape = Object.keys(TYPICAL).map(w => ({ w, v: top(best, r => r[`p${w}`]) / p.ftp / TYPICAL[w] })).filter(x => x.v > 0.3).sort((a, b) => b.v - a.v);
  if (shape.length >= 3 && p.ftpSource !== 'szacunek' && shape[0].v - shape.at(-1).v > 0.08) add('spokoj', `Twój atut: ${WINDOW[shape[0].w]}`, `Najwięcej do odkrycia ma u Ciebie ${WINDOW[shape.at(-1).w]}. Będę podsuwać zadania, które to sprawdzą.`);
  const weeks = [-1, -2, -3, -4].filter(i => span >= -i * 7), kept = weeks.filter(i => p.weeksDone[shiftWeek(weekKey(now), i)]).length;
  if (weeks.length >= 2) add(kept === weeks.length ? 'duma' : 'spokoj', kept === weeks.length ? 'Żelazna regularność' : `Cel tygodnia: ${kept} z ${weeks.length}`, kept === weeks.length ? 'Każdy z ostatnich tygodni z osiągniętym celem. To działa lepiej niż pojedyncze wielkie jazdy.' : kept * 2 >= weeks.length ? 'Połowa sukcesu to pojawić się na rowerze. Jesteś blisko pełnego kompletu.' : `Może cel ${count(p.goal, 'jazda', 'jazdy', 'jazd')} w tygodniu jest za wysoki? Mniejszy, ale osiągany, da więcej.`);
  const list = Object.entries(c.skill).filter(([k]) => k !== 'baza').sort((a, b) => b[1] - a[1]);
  if (out.length < 3 && list[0][1] > list.at(-1)[1]) add('spokoj', `Najwyższy stopień: ${SKILLS[list[0][0]]}`, `Na drugim końcu jest ${SKILLS[list.at(-1)[0]].toLowerCase()}. Równe stopnie dają równą jazdę.`);
  if (!out.length) add('spokoj', 'Wszystko idzie równo', 'Nie widzę niczego, co trzeba by zmieniać. Trzymaj się planu.');
  return out;
}
/** Dokąd zmierza cykl: skromny cel FTP na najbliższy test. */
export function cycleGoal(p, now = new Date()) {
  const c = coach(p), plan = weekPlan(p, now);
  if (!c.cycle?.ftp) return null;
  const target = c.cycle.ftp + Math.max(3, Math.round(c.cycle.ftp * 0.03));
  return { from: c.cycle.ftp, target, share: clamp((p.ftp - c.cycle.ftp) / (target - c.cycle.ftp), 0, 1), testWeek: shiftWeek(plan.week, 3 - plan.phase) };
}

// ---------- co trener mówi ----------
/** Powitanie na ekranie głównym i u trenera: { mood, pose, text }. */
export function hello(p, now = new Date(), others = []) {
  const c = coach(p), plan = weekPlan(p, now), r = rng(hash(`halina/${dayKey(now)}/${p.rides.length}`)), list = sessions(p, plan), left = list.filter(s => !s.ride).length, days = daysLeft(now);
  if (!c.met) return { mood: 'radosc', pose: 'macha', text: `Cześć${p.name ? `, ${p.name}` : ''}! Jestem ${NAME}, kozica z Tatr i Twoja trenerka. Powiedz, na czym Ci zależy, a ułożę plan.` };
  const last = p.rides.at(-1), gap = last ? daysBetween(last.day, dayKey(now)) : null, body = current(p, now.getTime()), v = knows(body) ? judge(body) : null;
  if (!last) return { mood: 'radosc', pose: 'kciuk', text: 'Plan gotowy, brakuje tylko Ciebie na siodełku. Zaczniemy od dwunastu lekkich minut.' };
  if (gap === 0 && P.countsForGoal(last)) return left ? { mood: 'duma', pose: 'kciuk', text: `${r.pick(['Dobra robota.', 'Dziś odhaczone.', 'Pięknie.'])} Teraz woda, coś do zjedzenia i odpoczynek. W planie ${plural(left, 'zostaje', 'zostają', 'zostaje')} ${count(left, 'jazda', 'jazdy', 'jazd')}.` } : { mood: 'duma', pose: 'kciuk', text: 'Cały plan tygodnia zrobiony. Jestem z Ciebie dumna i nie zamierzam tego ukrywać.' };
  if (gap >= 10) return { mood: 'radosc', pose: 'macha', text: `Dobrze Cię widzieć! ${gap} dni przerwy to nic strasznego. Zaczniemy lekko, a stopnie wrócą szybko.` };
  if (v?.level === 0) return { mood: 'troska', pose: 'spokoj', text: 'Sił masz dziś naprawdę mało. Najlepszym treningiem będzie odpoczynek.' };
  if (v?.level === 1 && left) return { mood: 'spokoj', pose: 'spokoj', text: 'Sił jest dziś trochę mniej niż zwykle, więc wybieram lżejszą jazdę. Mocna poczeka na lepszy dzień.' };
  const report = c.log.at(-1);
  if (report?.week === shiftWeek(plan.week, -1) && !P.ridesInWeek(p, plan.week).length && days >= 5) {
    const old = c.log.at(-2), more = old?.week === shiftWeek(plan.week, -2) ? report.min - old.min : 0;
    return { mood: report.done >= report.planned ? 'duma' : 'spokoj', pose: 'notes', text: `Raport z tygodnia: ${report.done} z ${count(report.planned, 'jazdy', 'jazd', 'jazd')} z planu, ${count(report.min, 'minuta', 'minuty', 'minut')}${more > 4 ? `, o ${more} więcej niż wcześniej` : ''}. Teraz: ${PHASES[plan.phase].name.toLowerCase()}. ${PHASES[plan.phase].note}` };
  }
  const near = tasks(p, now, others).filter(t => !t.yes && t.share >= 0.6).sort((a, b) => b.share - a.share)[0];
  if (near && r() < 0.6) return { mood: 'radosc', pose: 'wskazuje', text: `Zadanie „${near.name}” jest już prawie zrobione: ${num(Math.floor(near.value))} z ${num(near.target)}. Dokończymy?` };
  if (!left) return { mood: 'radosc', pose: 'kciuk', text: 'Plan jest zrobiony, więc dziś jedziesz tylko dla przyjemności. Albo wcale, też dobrze.' };
  if (left > days) return { mood: 'spokoj', pose: 'spokoj', text: `Do niedzieli ${plural(days, 'został', 'zostały', 'zostało')} ${count(days, 'dzień', 'dni', 'dni')}, a w planie ${plural(left, 'jest', 'są', 'jest')} ${count(left, 'jazda', 'jazdy', 'jazd')}. Zróbmy jedną porządnie, resztą się nie martw.` };
  return { mood: 'spokoj', pose: r.pick(['notes', 'wskazuje', 'stoper']), text: `${r.pick(['Jesteśmy w dobrym miejscu.', 'Nogi gotowe?', 'Cieszę się, że jesteś.', 'Dziś jest dobry dzień na rower.'])} ${PHASES[plan.phase].name}: w planie ${plural(left, 'została', 'zostały', 'zostało')} ${count(left, 'jazda', 'jazdy', 'jazd')} na ${count(days, 'dzień', 'dni', 'dni')}.` };
}

// ---------- podpowiedzi podczas jazdy ----------
const CHAT = [
  'Rozluźnij ramiona i dłonie. Siły mają iść w nogi.', 'Łyk wody, nawet jeśli nie chce Ci się pić.', 'Kręć całym kołem, nie tylko naciskaj w dół.',
  'Oddychaj głęboko, brzuchem. Na grani uczą tego każdą młodą kozicę.', 'Patrz daleko przed siebie, trasa wtedy krócej trwa.', 'Kolana prosto nad pedałami. O tak.',
  'Każda minuta teraz to łatwiejszy podjazd za miesiąc.', 'Jeśli możesz mówić pełnymi zdaniami, to tempo jest spokojne. Sprawdź na głos.', 'Plecy proste, szczęka luźna. Uśmiech dozwolony.',
];
/** Pierwsza jazda: krótkie wprowadzenie, dopasowane do kroków treningu „Pierwsze kilometry”. */
const FIRST = [
  [6, 'U góry widzisz cel. Trzymaj biały znacznik na zielonym polu.'], [40, 'Za lekko? Dokręć opór pokrętłem. Za ciężko? Odpuść trochę. Nogi niech kręcą równo.'],
  [95, 'Na dole po lewej rośnie Rytm. Równe kręcenie podwaja punkty, a potem je potraja.'], [188, 'Teraz trochę mocniej. Dokręć opór, a obroty zostaw takie same.'],
  [285, 'Na dole po prawej masz kamerę i pauzę. Jazda zaczeka, ile trzeba.'], [430, 'Po mocnym odcinku kręć lekko, ale nie przestawaj. Tętno samo opadnie.'],
  [530, 'Zaraz ostatni mocniejszy kawałek. Minuta i po sprawie.'], [608, 'To już schłodzenie. Kręć coraz lżej i napij się wody.'],
];
const PRAISE = ['Równo jak zegarek. Tak trzymaj.', 'Dokładnie ta moc. Niczego nie zmieniaj.', 'Tak wygląda dobry odcinek.', 'Oddech równy, nogi równe. Świetnie.', 'Pięknie trzymasz cel. Jeszcze chwila.'];
const NEEDS = { moc60: 5, moc300: 12, moc1200: 25, rowno: 20, kadencja: 20, split: 15 };
/** Czy zadanie da się zrobić podczas zwykłej jazdy tą trasą. */
export function fits(p, m, route) {
  if (['celnie', 'rywal'].includes(m.id)) return false;
  if (m.key) return m.key === route.key;
  if (m.id === 'kraina') return m.biome === route.biome;
  if (m.id === 'pocztowka') return m.city === route.biome && route.sights.some(q => !p.postcards[q.type]);
  if (m.id === 'wspinaczka') return route.ascent >= m.target;
  if (m.id === 'medal' && m.type === 'podjazd') return route.climbs.length > 0;
  if (m.id === 'medal' && m.type === 'sprint') return route.sprints.length > 0;
  const need = m.id === 'spokoj' ? m.min : m.id === 'dlugo' || m.id === 'rytm' ? m.target : NEEDS[m.id] ?? 0;
  return estimateTime(route, p.ftp * 0.72, P.bodyOf(p)) / 60 >= need;
}
/** Trener na trasie: patrzy na jazdę i od czasu do czasu coś mówi. Niczego nie rysuje, tick() zwraca tekst albo null. */
export class RideCoach {
  constructor(p, ride, { now = new Date(), others = [], first = false, tip = null } = {}) {
    Object.assign(this, { p, ride, tip, first: first ? [...FIRST] : null, seen: 0, hits: 0, weak: 0, at: 16, count: 0, climbed: 0, slow: 0, fails: 0, said: new Set(), random: rng(hash(`trasa/${now.getTime()}`)) });
    this.tasks = tasks(p, now, others);
    const mighty = (ride.steps ?? []).filter(s => isKey(s) && s.pct > 0.75);
    this.hard = Math.max(0, ...mighty.map(s => s.block)); // tyle jest mocnych serii
    this.sets = mighty.length > this.hard * 3;            // seria to wiele krótkich odcinków, a nie jeden
    this.chat = this.random.shuffle(CHAT); this.praise = this.random.shuffle(PRAISE);
    ride.on('krok', k => this.#step(k));
  }
  /** Średnia moc z ostatnich w sekund, od chwili gdy tyle już minęło. */
  average(w) { const { samples } = this.ride; if (samples.length < w) return 0; let s = 0; for (let i = samples.length - w; i < samples.length; i++) s += samples[i].p; return s / w; }

  #say(text, mood = 'spokoj', gap = 55) { this.at = this.ride.time + gap; return { text, mood }; }
  #once(key) { if (this.said.has(key)) return false; this.said.add(key); return true; }
  #step({ step, index }) {
    const { ride } = this, prev = ride.steps[index - 1];
    if (ride.mode !== 'trening' || this.first) return;
    // Ocena serii, która właśnie się skończyła.
    const over = this.hard > 0 && prev?.block && prev.block !== step.block, fresh = step.block && prev?.block !== step.block;
    if (over) { this.count++; this.fails = this.good !== undefined && this.good < 0.45 && this.weak > this.seen * 0.3 ? this.fails + 1 : 0; this.good = undefined; this.seen = 0; this.hits = 0; this.weak = 0; }
    if (this.fails >= 2 && ride.ease > 0.88 && this.count < this.hard) { ride.ease = Math.round((ride.ease - 0.06) * 100) / 100; this.fails = 0; this.queue = { text: `Dziś jest ciężej niż zwykle, więc schodzimy o ${Math.round((1 - ride.ease) * 100)}%. Lepiej dokończyć lżej niż przerwać.`, mood: 'troska' }; }
    else if (fresh && step.block === this.hard && this.hard > 1) this.queue = { text: this.sets ? 'Ostatnia seria. Wszystko, co zostało w nogach, jest na nią.' : 'Ostatni mocny odcinek. Wszystko, co zostało w nogach, jest na niego.', mood: 'radosc', wait: 4 };
    else if (over && this.hard >= 4 && this.count === Math.ceil(this.hard / 2) && this.#once('polowa')) this.queue = { text: 'Połowa mocnych odcinków za Tobą. Oddychaj spokojnie i kręć lekko.', mood: 'radosc', wait: 4 };
    else if (step.label === 'Schłodzenie' && this.#once('koniec')) this.queue = { text: this.hard ? 'Najtrudniejsze za nami. Teraz tylko lekko, niech tętno opadnie.' : 'Zostało schłodzenie. Kręć coraz lżej, zaraz koniec.', mood: 'duma', wait: 4 };
    if (this.queue) this.queueAt = ride.time + (this.queue.wait ?? 3);
  }

  tick(dt) {
    const { ride, p } = this, { me } = ride, t = ride.time;
    if (ride.phase !== 'jazda' || ride.paused || ride.group?.coffee) return null;
    if (me.grade > 0 && me.v > 0.5) this.climbed += me.grade * me.v * dt;
    const now = ride.steps?.[ride.stepIndex], hard = now && isKey(now) && now.pct > 0.75;
    if (hard && ride.onTarget !== undefined) { this.seen += dt; if (ride.onTarget) this.hits += dt; else if (me.power < ride.target.watts) this.weak += dt; if (this.seen > 6) this.good = this.hits / this.seen; }
    this.slow = me.cadence > 20 && me.cadence < 60 && me.power > ride.rider.ftp * 0.6 ? this.slow + dt : 0;
    this.wall = me.grade > 0.08 && me.v < 1.5 && me.power > 8 ? (this.wall ?? 0) + dt : 0;
    if (this.first) {
      if (!this.first.length || t < this.first[0][0]) return null;
      const [from, text] = this.first.shift();
      return p.coach.hints && t < from + 20 ? { text, mood: 'radosc' } : null;
    }
    if (this.queue && t >= this.queueAt) { const { text, mood } = this.queue; this.queue = null; return this.#say(text, mood); }
    if (ride.mode === 'test') return t > 200 && this.#once('test') ? this.#say('Zaraz zaczną się stopnie. Trzymaj równe obroty i nie spiesz się na początku.') : null;

    // Zadania, które da się śledzić na żywo.
    if (Math.floor(t) !== this.second) {
      this.second = Math.floor(t);
      for (const { m, name, share } of this.tasks) {
        const live = IDEAS[m.id].live?.(m, this);
        if (live === undefined || share >= 1) continue;
        if (live >= 1 && this.#once(`${m.id}+`)) return this.#say(`Zadanie zrobione: ${name}. Nagrodę odbierzesz na mecie.`, 'duma');
        if (live >= 0.9 && live < 1 && t > 90 && this.#once(`${m.id}-`)) return this.#say(m.id.startsWith('moc') ? `Jesteś o włos od zadania: ${name}. Dołóż odrobinę!` : `Zadanie prawie gotowe: ${name}. Jeszcze chwila!`, 'radosc');
      }
    }
    if (t < this.at || !p.coach.hints) return null;
    // Zapowiedź następnego kroku jest ważniejsza niż pogawędka.
    if (now && ride.mode === 'trening' && (ride.stepLeft < 16 || now.sec - ride.stepLeft < 5)) return null;
    if (this.tip && ride.mode === 'trening' && this.#once('rada')) return this.#say(this.tip, 'spokoj', 70);
    if (this.wall > 5 && this.#once('scianka')) return this.#say('To najbardziej stromy kawałek. Kręć spokojnie swoim rytmem, rower się nie zatrzyma.', 'troska');
    if (this.slow > 25) { this.slow = -60; return this.#say('Nogi kręcą ciężko i wolno. Zmniejsz opór i celuj w 80 obrotów, kolana Ci podziękują.', 'troska'); }
    if (ride.mode !== 'trening') {
      const goal = this.said.has('start') || ride.group || ride.chase ? null : this.tasks.find(x => !x.weekly && x.share < 1 && fits(p, x.m, ride.route));
      if (this.#once('start')) return this.#say(goal && ride.mode === 'wolna' ? `Pamiętasz zadanie? ${goal.name}.` : ride.mode === 'wyscig' ? 'Schowaj się za kimś i oszczędzaj siły. Atakuj dopiero w końcówce.' : ride.chase ? (ride.chase.flee ? 'Równa moc jest najlepsza na ucieczkę. Szarpanie zostaw peletonowi.' : 'Gonimy po kolei. Najbliższy uciekinier słabnie pierwszy.') : ride.group ? 'Trzymaj się kół. Za plecami innych jedzie się lżej, a premia rośnie sama.' : 'Pierwsze minuty lekko. Rozgrzane nogi oddadzą to z nawiązką.', 'radosc', 80);
      if (t < 240 && ride.mode === 'wolna' && this.average(30) > ride.rider.ftp * 1.05 && this.#once('szybko')) return this.#say('Spokojnie, to dopiero początek. Zostaw coś na później.', 'troska', 90);
      const left = ride.route.length - me.s;
      if (left < 1000 && left > 300 && ride.route.length > 3000 && this.#once('koniec')) return this.#say(ride.mode === 'wyscig' ? 'Ostatni kilometr. Teraz albo nigdy!' : 'Ostatni kilometr. Zobaczmy, co jeszcze masz w nogach.', 'radosc');
    }
    // W mocnym odcinku tylko pochwała, i to zasłużona.
    if (hard) return this.good > 0.85 && this.seen > 40 && this.praise.length ? this.#say(this.praise.pop(), 'radosc', 230) : null;
    if (t > 150 && this.chat.length) return this.#say(this.chat.pop(), 'spokoj', ride.mode === 'wyscig' ? 200 : 230);
    return null;
  }
}
