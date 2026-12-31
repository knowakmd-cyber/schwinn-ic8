// Ekrany poza jazdą. Każda funkcja dostaje app i zwraca element do pokazania.

import { clamp, clock, count, dayKey, isOutside, num, shiftMonth, shiftWeek, weekKey } from './util.js';
import { face as faceOf } from './portret.js';
import { h, icon, pin, medal, blaze, meter, drawMap, drawProfile, lineChart, barChart, pairChart, sparkline, popup, stepper } from './ui.js';
import { BIOMES, KINDS, getRoute, routeKey, specFromKey } from './route.js';
import { FLAT, estimateTime, rolling, steadySpeed } from './physics.js';
import { PART_SLOTS, SPECIAL, fullyBuilt, topSlots, wattsOf } from './czesci.js';
import { SURFACES, highlights } from './plan.js';
import { PLACES, placeSpec } from './miejsca.js';
import { CITIES, LANDMARKS, isCity, suits } from './miasta.js';
import { album, postcards } from './pocztowki.js';
import { gallery, photoGrid, viewer } from './zdjecia.js';
import { forecast } from './pogoda.js';
import { DIVISIONS, EYES, HAIRS, POINTS, SKINS, TYPES, leagueRivals } from './rivals.js';
import { LADDERS, ZONES, daysBetween, zoneOf, workoutById, workoutSeconds, fitnessLevel, rampTest } from './training.js';
import { MODES, askMode, current, fit, judge, knows, mayAdd, setAskMode } from './gotowosc.js';
import { silyPlate } from './sily.js';
import { coach, fitness as conditionOf, skillLine, today as pickToday, workoutFor } from './trener.js';
import { coachNote, coachPlate } from './trenerka.js';
import { EFFORT } from './wysilek.js';
import { partsLine, partsTable } from './trening.js';
import { MEDALS } from './ride.js';
import { LEADERS, leaderById, tempoOf } from './grupa.js';
import * as P from './profile.js';
import { shirt, teaser } from './przygody.js';
import { LEGS, RANKS } from './etapy.js';
import { cloudState, savedLine } from './zapis.js';
import { tempoLine, tempoState } from './dziennik.js';
import { outsideButton, outsideDrop, outsideFix, outsideKm, outsideLine } from './dopisz.js';
import { mayNote } from './poza.js';
import { FIRST, MONTHS, MONTH_PRIZE, challenge, daysLeft, monthOf, monthsDone, newYear } from './sezon.js';
export { adventures, climb, tour } from './przygody.js';
export { ranking } from './tabela.js';
export { resistance } from './kalibracja.js';
export { powtorka } from './powtorka.js';
export { watch } from './zegarek.js';
export { cloud } from './zapis.js';
export { tempo } from './dziennik.js';
export { outside } from './dopisz.js';
export { before, sily } from './sily.js';
export { trainer } from './trenerka.js';
export { science, workout } from './trening.js';

const css = c => `#${c.toString(16).padStart(6, '0')}`;
export const shortDay = day => { const [, m, d] = day.split('-').map(Number); return `${d}.${String(m).padStart(2, '0')}`; };
const estimate = (p, route) => estimateTime(route, p.ftp * 0.72, P.bodyOf(p));
const routeLine = route => `${num(route.length / 1000, 1)} km, ${num(route.ascent)} m w górę`;
const randomSeed = () => Math.random().toString(36).slice(2, 7);

export const sheet = (app, title, extra, ...body) => h('section.sheet',
  h('header', h('button.btn', { onclick: () => app.back() }, icon('wstecz'), 'Wróć'), h('h1', title), app.heartChip(true), extra), h('div.body', ...body));
export const options = (label, list, value, set) => h('div.pick', h('span', label), h('div.opts', list.map(o =>
  h('button.opt', { 'aria-pressed': String(o.id === value), disabled: Boolean(o.locked), onclick: () => set(o.id) }, o.name, o.note ? h('small', o.note) : null))));
const fact = (label, value) => h('div', h('dt', label), h('dd', value));

/** cancel: co zrobić, gdy okno zamknie przycisk wstecz na tablecie. */
export function dialog(title, body, buttons, cancel = null) {
  const box = h('div.dialog', { role: 'dialog', 'aria-modal': 'true', 'aria-label': title }), close = popup(box, cancel);
  box.append(h('div', h('h2', title), body, h('div.actions', buttons.map(([text, fn, cls = '']) => h(`button.btn${cls ? `.${cls}` : ''}`, { onclick: () => { close(); fn?.(); } }, text)))));
  box.querySelector('.btn')?.focus({ preventScroll: true });
  return close;
}

// ---------- osoby ----------
export const face = p => faceOf(P.kitColors(p), EYES[p.look.eyes]);
/** Kto jedzie: od tego zależą rysy twarzy i sylwetka modelu. */
const rider = (value, set) => options('Kto jedzie?', [{ id: 'k', name: 'Kobieta' }, { id: 'm', name: 'Mężczyzna' }], value, set);
/** Postęp na karcie osoby: kondycja z ostatnich tygodni, ta sama co u Haliny. Bez watów, bo listę widzą wszyscy domownicy. */
export function trend(p, now = new Date()) {
  if (!p.rides.length) return null;
  const today = dayKey(now); if (daysBetween(p.rides[0].day, today) < 7) return h('span.postep', h('small', 'Wykres kondycji pojawi się w drugim tygodniu jazdy.'));
  const line = conditionOf(p, now), month = line.findLast(x => daysBetween(x.day, today) >= 28), diff = Math.round(line.at(-1).value * 10) / 10 - Math.round((month ?? line[0]).value * 10) / 10, since = month ? 'od miesiąca' : 'od początku';
  return h('span.postep', h('span', h('small', 'Kondycja'), h('b', `${num(line.at(-1).value, 1)} pkt`), h('small', Math.abs(diff) < 0.05 ? `bez zmian ${since}` : `${diff > 0 ? '+' : '−'}${num(Math.abs(diff), 1)} ${since}`)),
    h('span', sparkline(line.map(x => x.value)), h('small.daty', h('span', shortDay(line[0].day)), h('span', 'dziś'))));
}
/** Kto dziś jedzie: każda osoba ma swoją historię, poziom, ligę i trasy. */
export function people(app, { cut = false } = {}) {
  const now = new Date(), all = P.people(), me = app.demo ? 'demo' : app.p && P.current(), demo = app.demo ? app.p : P.loadDemo() ?? P.newProfile({ jersey: 'j-fiolet' });
  const last = p => { const r = p.rides.at(-1); return r ? `ostatnio ${shortDay(r.day)}` : 'jeszcze bez jazdy'; };
  const week = p => { const rs = P.ridesInWeek(p, weekKey(now)); return rs.length ? `W tym tygodniu ${count(rs.length, 'jazda', 'jazdy', 'jazd')}, ${hours(rs.reduce((a, r) => a + r.sec, 0))}` : 'W tym tygodniu bez jazdy'; };
  const top = (...chips) => h('div.top', h('div.brand', 'Szprycha'), chips);
  // Usuwanie: ta sama lista, ale dotknięcie pyta, czy skasować profil.
  if (cut && all.length) {
    const ask = (list, title) => dialog(title, h('p', lossOf(app)), [['Zostaw'], [list.length > 1 ? 'Usuń wszystkie' : 'Usuń profil', () => app.remove(list.map(x => x.id)), 'warn']]);
    return h('section.home.crew', top(h('button.chip', { onclick: () => app.show('people') }, icon('wstecz'), 'Wróć')),
      h('div.crewbox', h('h1', 'Który profil usunąć?'),
        h('div.cards', all.map((x, i) => h('button.person', { onclick: () => ask([x], `Usunąć profil: ${P.nameOf(x.p, i)}?`) }, face(x.p), h('span', h('h2', P.nameOf(x.p, i)), h('small', `Poziom ${P.levelOf(x.p.xp).level}, ${num(x.p.totals.km)} km, ${last(x.p)}`), h('small.usun', 'Dotknij, żeby usunąć'))))),
        all.length > 1 ? h('div.actions', h('button.btn.warn', { onclick: () => ask(all, 'Usunąć wszystkie profile?') }, 'Usuń wszystkie profile')) : null));
  }
  return h('section.home.crew', top(all.length > 1 && !app.demo ? h('button.chip', { onclick: () => app.show('ranking') }, icon('podium'), 'Ranking') : null, all.length ? h('button.chip', { onclick: () => app.show('people', { cut: true }) }, 'Usuń profile') : null, me ? h('button.chip', { onclick: () => app.show('home') }, icon('wstecz'), 'Wróć') : null),
    h('div.crewbox', h('h1', 'Kto dziś jedzie?'),
      h('div.cards', all.map(({ id, p }, i) => h(`button.person${id === me ? '.me' : ''}`, { onclick: () => app.enter(id) }, face(p), h('span', h('h2', P.nameOf(p, i)), h('small', `Poziom ${P.levelOf(p.xp).level}, ${num(p.totals.km)} km, ${last(p)}`), h('small', week(p)), P.watch(false, id) ? h('small.watch', icon('zegar'), 'Zegarek Garmin') : null), trend(p, now))),
        h(`button.person.demo${app.demo ? '.me' : ''}`, { onclick: () => app.startDemo() }, face(demo), h('span', h('h2', 'Demo'), h('small', 'Rower jedzie sam, a wszystko jest otwarte'), h('small', 'Do prób, nie zmienia niczyich statystyk')), trend(demo, now)),
        h('button.person.add', { onclick: () => app.show('welcome', { more: all.length > 0 }) }, h('span.plus', '+'), h('span', h('h2', 'Stwórz nowy profil'), h('small', 'Własna historia, poziom, liga i trasy'))))));
}

/** Co przepada razem z profilem. */
export const lossOf = app => `Znikną jazdy, odznaki, poziom i zdjęcia${app.cloud.on ? ', także na serwerze i na pozostałych urządzeniach' : ''}. Demo zostaje. Tego nie da się cofnąć.`;

// ---------- nowy profil ----------
export function welcome(app, { more = false } = {}) {
  const shirts = ['j-czerwona', 'j-blekit', 'j-zolta', 'j-zielen', 'j-fiolet'], f = { name: '', kg: 80, goal: 3, numbers: false, sex: 'm', jersey: shirts[(more ? P.people().length : 0) % shirts.length] };
  const kg = h('output', '80 kg'), goals = h('div'), asks = h('div'), who = h('div'), colors = h('div.opts');
  const drawColors = () => colors.replaceChildren(...shirts.map(id => h('button.shirt', { 'aria-pressed': String(id === f.jersey), 'aria-label': P.shopItem(id).name, style: { background: css(P.shopItem(id).color) }, onclick: () => { f.jersey = id; drawColors(); } })));
  drawColors();
  const step = d => { f.kg = clamp(f.kg + d, 35, 180); kg.textContent = `${f.kg} kg`; };
  const drawGoals = () => goals.replaceChildren(options('Ile jazd w tygodniu?', [2, 3, 4, 5].map(n => ({ id: n, name: String(n) })), f.goal, v => { f.goal = v; drawGoals(); }));
  drawGoals();
  const drawWho = () => who.replaceChildren(rider(f.sex, v => { f.sex = v; drawWho(); }));
  drawWho();
  const drawAsks = () => asks.replaceChildren(options('Wpisywać przed treningiem Body Battery, sen albo HRV z zegarka?', [{ id: false, name: 'Nie' }, { id: true, name: 'Tak, wpiszę' }], f.numbers, v => { f.numbers = v; drawAsks(); }));
  drawAsks();
  const go = () => { if (more && !f.name) { const box = document.getElementById('imie'); box.placeholder = 'Wpisz imię lub pseudonim'; box.focus(); return; } app.create(f); };
  return h('section.home.start', h('div.top', h('div.brand', 'Szprycha')),
    h('div.plate', { style: { alignSelf: 'center' } }, h('div.form',
      more ? h('div', h('h1', { style: { fontSize: '2.8rem' } }, 'Nowy profil'), h('p', { style: { marginTop: '.6rem' } }, 'Będzie mieć osobną historię, poziom, ligę i trasy. Kalibracja oporu jest wspólna, bo rower jest ten sam.'))
        : h('div', h('h1', { style: { fontSize: '2.8rem' } }, 'Kręcisz naprawdę, jedziesz przez góry'), h('p', { style: { marginTop: '.6rem' } }, 'Nowe trasy, wyścigi z rywalami i treningi dopasowane do Twojej mocy.')),
      h('div.two.who', h('div.field', h('label', { for: 'imie' }, more ? 'Imię lub pseudonim' : 'Jak Cię podpisać? (nieobowiązkowe)'), h('input', { id: 'imie', type: 'text', maxlength: '16', autocomplete: 'off', enterkeyhint: 'done', onkeydown: e => { if (e.key === 'Enter') e.target.blur(); }, oninput: e => { f.name = e.target.value.trim(); } })),
      h('div.field', h('span', 'Ile ważysz?'), stepper(kg, step))),
      h('p.small', 'Od wagi zależy prędkość pod górę. ' + (app.cloud.on ? 'Dane trafią też na Twój serwer.' : 'Dane zostają na tym urządzeniu.')),
      h('div.two', who, h('div.pick', h('span', 'Kolor koszulki'), colors)), h('div.two', goals, asks),
      h('p.note', 'Po długiej przerwie, przy chorobie serca albo bólu w klatce piersiowej zapytaj lekarza, zanim zaczniesz mocno trenować.'),
      h('div.actions', h('button.btn.main', { onclick: go }, 'Zaczynamy'), h('button.btn', { onclick: () => app.show('people') }, 'Wróć'), more ? null : [app.cloud.on ? null : h('button.btn', { onclick: () => app.show('cloud') }, 'Mam zapis na serwerze'), backupButton(app, 'Mam kopię postępu')]))));
}

// ---------- ekran główny ----------
export function home(app) {
  const { p } = app, now = new Date(), lvl = P.levelOf(p.xp), wish = P.wishOf(p), tip = pickToday(p, now), body = current(p), fresh = knows(body) ? judge(body) : null;
  const daily = getRoute(P.routeOfDay(p, now)), week = weekKey(now);
  const doneRides = P.ridesInWeek(p, week).filter(P.countsForGoal).length, weeks = P.streak(p, now);
  const stage = nextStage(p), table = P.leagueTable(p), raced = Object.keys(p.league.stages).length;
  const minutes = tip.type === 'trening' ? workoutSeconds(fit(workoutById(tip.workout), fresh?.level ?? 2, { bonus: mayAdd(p, now) })) / 60 : tip.type === 'test' ? 15 : tip.type === 'wyscig' ? P.STAGES[stage].minutes : tip.minutes;
  const board = (cls, left, title, note, time, go) => h(`button.board${cls}`, { onclick: go }, left ?? h('span'), h('span', h('h2', title), h('small', note)), h('span.time', time));
  const min = v => [String(Math.round(v)), h('span', ' min')];
  return h('section.home',
    h('div.top', h('div.brand', 'Szprycha'),
      h('button.chip.who', { onclick: () => app.show('people'), 'aria-label': 'Zmień osobę' }, face(p), p.name || 'Osoby'),
      h('div.chip.stopien', `Poziom ${lvl.level}`, h('span', meter(lvl.into / lvl.need, 'xp'))),
      wish ? h('button.chip', { onclick: () => app.show('garage', wish.item.id), 'aria-label': wish.left ? `Zbierasz na: ${P.fullName(wish.item)}. Masz ${num(p.coins)} z ${num(wish.item.price)} dukatów` : `Stać Cię na: ${P.fullName(wish.item)}` }, icon('moneta'), wish.left ? `${num(p.coins)} z ${num(wish.item.price)}` : `${num(p.coins)}, czas na zakup`) : h('div.chip', icon('moneta'), num(p.coins)),
      app.linkChip(), app.heartChip(),
      h('button.chip', { onclick: () => app.fullscreen(true), 'aria-label': 'Pełny ekran' }, icon('pelny')),
      h('button.chip', { onclick: () => app.show('settings'), 'aria-label': 'Ustawienia' }, icon('ustawienia'))),
    h('nav.post', { 'aria-label': 'Dokąd jedziemy' },
      board('.today', null, tip.title, tip.why, min(minutes), () => app.startSuggested(tip)),
      newYear(now) && !p.nights[newYear(now).year] ? board('', icon('fajerwerk', '#d7263d'), 'Jazda sylwestrowa', 'Nocny Wrocław pod fajerwerkami, do 6 stycznia', '', () => app.show('adventures')) : null,
      board('', blaze(daily), 'Trasa dnia', `${daily.name}, ${routeLine(daily)}`, min(estimate(p, daily) / 60), () => app.show('route', daily.spec)),
      board('', icon('puchar'), 'Wyścig', `${DIVISIONS[p.league.division]}, ${raced ? `jesteś na ${table.findIndex(r => r.me) + 1}. miejscu` : P.STAGES[stage].name.toLowerCase()}`, min(P.STAGES[stage].minutes), () => app.show('league')),
      board('', icon('mapa'), 'Nowa trasa', 'Prawdziwy Biskupin, góry, morze albo Paryż i Tokio', '', () => app.show('route')),
      board('', icon('grupa'), 'Przygody', teaser(p, now, app.crew()), '', () => app.show('adventures')),
      h('div.links', h('button.btn', { onclick: () => app.show('trainer') }, 'Trener'), h('button.btn', { onclick: () => app.show('training') }, 'Treningi'), h('button.btn', { onclick: () => app.show('progress') }, 'Postęp'), h('button.btn', { onclick: () => app.show('ranking') }, 'Ranking'), h('button.btn', { onclick: () => app.show('garage') }, 'Garaż'), app.demo ? null : h('button.btn', { onclick: () => app.startDemo(), 'aria-label': 'Demo: rower jedzie sam' }, 'Demo'))),
    h('aside.aside',
      coachPlate(app),
      shapePlate(app, body, fresh),
      h('div.plate', h('h3', 'Ten tydzień', h('span', `${doneRides} z ${count(p.goal, 'jazdy', 'jazd', 'jazd')}${weeks ? `, seria: ${count(weeks, 'tydzień', 'tygodnie', 'tygodni')}` : ''}`)),
        weekStrip(app, week, now),
        h('ul.tasks', P.weeklyTasks(p, week).map(t => h(`li.task${t.done ? '.done' : ''}`, h('span', t.name), h('em', t.done ? 'gotowe' : `${num(Math.floor(t.value))} / ${num(t.target)}`), t.done ? null : meter(t.value / t.target)))),
        monthLine(app, challenge(p, monthOf(dayKey(now)))))));
}
/** Wyzwanie miesiąca w jednym wierszu. Dotknięcie otwiera cały rok. */
const monthLine = (app, c) => h(`button.miesiac${c.done ? '.done' : ''}`, { onclick: () => app.show('progress', 'wyzwania') }, icon(c.icon), h('span', h('b', c.name), h('small', c.text)), h('em', c.done ? 'gotowe' : `${num(Math.floor(c.value))} / ${num(c.target)}`), c.done ? null : meter(c.value / c.target));
/** Siły na dziś. Zegarek należy do wybranej osoby, więc jego dane pobierają się zaraz po wyborze profilu. */
function shapePlate(app, body, fresh) {
  if (app.reading?.p === app.p) return h('div.plate.shape', { role: 'status' }, h('span.num', '…'), h('span', h('b', 'Pobieram dane z zegarka'), h('small', 'Zaraz dopasuję do nich trening.')));
  if (!knows(body) && app.trouble && !app.demo && P.watch()) return h('button.plate.shape', { onclick: () => { app.syncAt = 0; app.sync(true); app.show('home'); } }, h('span.num', '!'), h('span', h('b', 'Nie mam danych z zegarka'), h('small', `${app.trouble} Dotknij, żeby spróbować ponownie.`)));
  if (body?.source !== 'zegarek') return silyPlate(app, body, fresh);
  return h('button.plate.shape', { onclick: () => app.show('watch') }, h('span.num', body.battery === null ? '–' : String(body.battery)), h('span', h('b', fresh.name), h('small', `Body Battery o ${new Date(body.at).toLocaleTimeString('pl-PL', { hour: '2-digit', minute: '2-digit' })}`)));
}
/** Siedem dni bieżącego tygodnia. Dotknięcie otwiera kalendarz. */
function weekStrip(app, week, now) {
  const { days } = P.calendarMonth(app.p, week.slice(0, 7)).weeks.find(w => w.key === week), today = dayKey(now);
  return h('button.strip', { onclick: () => app.show('progress', 'kalendarz'), 'aria-label': 'Otwórz kalendarz jazd' },
    days.map((d, i) => h(`span${d.n ? `.l${heat(d.sec)}` : ''}${d.day === today ? '.today' : ''}`, h('i', DOW[i]), h('b', d.n ? num(d.sec / 60) : ''))), h('em', icon('kalendarz')));
}
export const nextStage = p => { const i = P.STAGES.findIndex((_, k) => !p.league.stages[k]); return i < 0 ? 0 : i; };

// ---------- generator tras ----------
const pick = { minutes: 30, kind: 'pagorki', biome: null, seed: randomSeed(), spec: null, group: '' };
/** Po zmianie osoby generator zaczyna od nowa. */
export function forget() { Object.assign(pick, { minutes: 30, kind: 'pagorki', biome: null, seed: randomSeed(), spec: null, group: '' }); tab = 'kalendarz'; }
export function route(app, spec, group = '') {
  const { p } = app;
  if (spec) Object.assign(pick, { spec, kind: spec.kind, biome: spec.biome, minutes: null, group });
  else if (!pick.spec) { pick.biome ??= P.openBiomes(p)[Math.floor(Math.random() * P.openBiomes(p).length)]; pick.spec = P.makeSpec(p, pick); }
  const body = h('div.cols'), others = app.others();
  // Przy trasie wziętej z listy albo dnia za punkt wyjścia służy jej własna długość.
  const TIMES = [15, 20, 30, 45, 60, 90], about = () => { const m = estimate(p, getRoute(pick.spec)) / 60; return TIMES.reduce((a, b) => (Math.abs(b - m) < Math.abs(a - m) ? b : a)); };
  const change = part => { pick.minutes ??= about(); Object.assign(pick, part); if (!KINDS[pick.kind]) pick.kind = 'plaska'; pick.spec = P.makeSpec(p, pick); draw(); };
  const lvl = P.levelOf(p.xp).level;
  function draw() {
    const r = getRoute(pick.spec), real = pick.spec.kind === 'okolica', biome = real ? null : pick.biome, pack = pick.group && leaderById(pick.group), known = p.routes[r.key], fav = p.favorites.some(f => routeKey(f) === r.key);
    const map = h('canvas'), prof = h('canvas', { style: { height: real ? '2.6rem' : '6.5rem', background: '#fff' } });
    const home = P.othersOn(r.key, others), theirs = others.flatMap(o => Object.entries(o.p.routes).filter(([, v]) => v.best).map(([key, v]) => ({ key, v, name: o.name }))).sort((a, b) => (a.v.last < b.v.last ? 1 : -1)).slice(0, 6);
    const recent = Object.entries(p.routes).sort((a, b) => (a[1].last < b[1].last ? 1 : -1)).slice(0, 8);
    const row = (sp, note) => { const q = getRoute(sp); return h('button.row', { style: { gridTemplateColumns: 'auto 1fr auto' }, onclick: () => { Object.assign(pick, { spec: sp, kind: sp.kind, biome: sp.biome, minutes: null }); draw(); body.parentElement.scrollTop = 0; } }, blaze(q), h('span', h('b', q.name), h('small', `${BIOMES[q.biome].name}, ${routeLine(q)}`)), h('span.big', note)); };
    body.replaceChildren(
      h('div.stack',
        options('Ile masz czasu?', TIMES.map(n => ({ id: n, name: `${n} min` })), pick.minutes, v => change({ minutes: v })),
        options('Jaki teren?', Object.entries(KINDS).map(([id, k]) => ({ id, name: k.name, note: suits(pick.biome, id) ? k.hint : 'poza miastem', locked: !suits(pick.biome, id) })), pick.kind, v => change({ kind: v })),
        options('Gdzie?', Object.entries(BIOMES).filter(([id]) => !isCity(id)).map(([id, b]) => ({ id, name: b.name, locked: b.level > lvl, note: b.level > lvl ? `od poziomu ${b.level}` : '' })), biome, v => change({ biome: v })),
        options('Albo w mieście', CITIES.map(id => { const { have, all } = P.cardsOf(p, id); return { id, name: BIOMES[id].name, note: have === all ? 'komplet pocztówek' : `${have} z ${all} pocztówek` }; }), biome, v => change({ biome: v, kind: suits(v, pick.kind) ? pick.kind : 'pagorki' })),
        options('Albo po prawdziwych ulicach', Object.entries(PLACES).map(([id, q]) => ({ id, name: q.name, note: `${q.city}, pętla ${num(q.km, 1)} km` })), real ? pick.spec.seed : null, id => { Object.assign(pick, { spec: placeSpec(id), kind: 'okolica', biome: PLACES[id].biome, minutes: null }); draw(); }),
        options('Z kim?', [{ id: '', name: 'Swoim tempem', note: 'z zadaniami' }, ...LEADERS.map(q => ({ id: q.id, name: `Grupa: ${q.name.toLowerCase()}`, note: `${tempoOf(p.ftp, q)} W` }))], pick.group, v => { pick.group = v; draw(); }),
        p.favorites.length ? h('div.sec', h('h2', 'Ulubione'), h('div.list', p.favorites.map(f => row(f, p.routes[routeKey(f)]?.best ? clock(p.routes[routeKey(f)].best) : '')))) : null,
        recent.length ? h('div.sec', h('h2', 'Przejechane, czekają na rewanż'), h('div.list', recent.map(([key, v]) => row(specFromKey(key), v.best ? clock(v.best) : '')))) : null,
        theirs.length ? h('div.sec', h('h2', 'Czasy do pobicia'), h('p', 'Trasy innych osób z tego urządzenia.'), h('div.list', theirs.map(t => row(specFromKey(t.key), `${t.name} ${clock(t.v.best)}`)))) : null),
      h('div.preview', map, prof, h('div.info',
        h('h2', blaze(r), r.name),
        h('p', `${BIOMES[r.biome].name}. ${r.blaze.name}, ${r.blaze.note}.${real ? ` ${r.place.about}` : ''}`),
        h('dl.facts', fact('kilometrów', num(r.length / 1000, 1)), fact('metrów w górę', num(r.ascent)), pack ? fact('minut z grupą', num(estimateTime(r, tempoOf(p.ftp, pack), { mass: P.bodyOf(p).base, draft: 0.2 }) / 60)) : fact('minut Twoim tempem', num(estimate(p, r) / 60)), known?.best ? fact('Twój rekord', clock(known.best)) : null, home.slice(0, 2).map(o => fact(o.name, clock(o.best)))),
        h('div.actions', h('button.btn.main', { onclick: () => app.startRide({ mode: 'wolna', spec: pick.spec, ...(pack ? { group: pack.id } : {}) }) }, pack ? 'Dołącz do grupy' : 'Jedź tą trasą'),
          h('button.btn.line', { onclick: () => change({ seed: randomSeed() }) }, 'Wymyśl inną'),
          h('button.btn.line', { onclick: () => { p.favorites = fav ? p.favorites.filter(f => routeKey(f) !== r.key) : [pick.spec, ...p.favorites].slice(0, 20); app.save(); draw(); } }, fav ? 'Usuń z ulubionych' : 'Do ulubionych')),
        r.scenes.length ? h('p', `${capital(forecast(r))}. Zobaczysz też: ${highlights(r).slice(0, 8).join(', ')}.`) : null,
        toCollect(p, r),
        r.climbs.length ? h('p', `Podjazdy: ${r.climbs.slice(0, 4).map(c => `${c.name} (${num(c.s1 - c.s0)} m, ${num(c.grade * 100, 1)}%)`).join(', ')}${r.climbs.length > 4 ? ` i ${r.climbs.length - 4} więcej` : ''}.`) : null,
        r.sectors.length ? h('p', `${SURFACES[r.sectors[0].surface].name}: ${r.sectors.map(q => `${q.name} (${num(q.s1 - q.s0)} m)`).join(', ')}.`) : null,
        pack ? h('p', `${pack.note} W grupie nie liczą się rekordy trasy, a zamiast zadań zbierasz dukaty z premią.`) : known?.ghost ? h('p', 'Na trasie zobaczysz ducha swojego rekordu.') : home[0]?.ghost ? h('p', `Na trasie zobaczysz ducha: ${home[0].name}.`) : null,
        !pack && (r.sprints.length || r.climbs.length) ? h('p.cardline', icon('duch'), h('span', p.form.sprint || p.form.podjazd ? 'Na sprintach i podjazdach ruszy z Tobą duch: Twój rekord odcinka albo średnia z ostatnich jazd.' : 'Ta jazda nauczy ducha Twojego tempa. Od następnej będzie się z Tobą ścigał na sprintach i podjazdach.')) : null,
        real ? credit(r.place) : null)));
    requestAnimationFrame(() => { const w = map.parentElement.clientWidth; const tall = w * (real ? 0.56 : 0.36); map.style.aspectRatio = `${w} / ${tall}`; drawMap(map, r, { width: w, height: tall }); drawProfile(prof, r); });
  }
  draw();
  return sheet(app, 'Nowa trasa', null, body);
}

/** Skąd są dane prawdziwego miejsca. Licencja mapy wymaga, żeby to było widać. */
export const credit = q => h('p.zrodlo', q.credit.map(v => (typeof v === 'string' ? v : h('a', { href: v[1], target: '_blank', rel: 'noopener' }, v[0]))));

/** Zabytki z trasy, których nie ma jeszcze w albumie. */
function toCollect(p, r) {
  const list = [...new Set(r.sights.map(q => q.type))].filter(id => LANDMARKS[id] && !p.postcards[id]);
  return list.length ? h('p.cardline', icon('pocztowka'), h('span', `Nowe pocztówki na tej trasie: ${list.map(id => LANDMARKS[id].name).join(', ')}.`)) : null;
}

// ---------- treningi ----------
export const stepBars = steps => { const total = steps.reduce((a, s) => a + s.sec, 0); return h(`span.wsteps${steps.length > 30 ? '.gesto' : ''}`, { 'aria-hidden': 'true' }, steps.map(s => h('i', { style: { width: `${(s.sec / total) * 100}%`, height: `${clamp(s.pct / 1.3, 0.15, 1) * 100}%`, '--c': ZONES[zoneOf(s.pct)].color } }))); };
export function training(app) {
  const { p } = app, ramp = rampTest(p.ftp), { skill, minutes } = coach(p);
  const list = [workoutById('start'), ...Object.keys(LADDERS).map(k => workoutFor(p, k)), workoutById('luz')];
  return sheet(app, 'Treningi', null,
    h('div.stack', { style: { maxWidth: '66rem' } },
      h('div.sec', h('h2', 'Test poziomu'), h('p', `Ok. 15 minut. Zaczynasz lekko od ${ramp[1].watts} W, a co minutę robi się o ${ramp[2].watts - ramp[1].watts} W ciężej. Wynik ustawia trasy, rywali i treningi.`), h('div.actions', { style: { marginTop: '.8rem' } }, h('button.btn.main', { onclick: () => app.askTest() }, p.ftpSource === 'szacunek' ? 'Zmierz swój poziom' : 'Powtórz test'))),
      h('div.sec', h('h2', 'Jazdy z planem'), h('p', `Moce są policzone z Twojego FTP: ${num(p.ftp)} W${p.ftpSource === 'szacunek' ? ' (na razie szacunek)' : ''}. ${p.opor ? 'Opór ustawiasz pokrętłem, a gra podpowiada liczbę z konsoli.' : 'Opór ustawiasz pokrętłem. Po kalibracji gra podpowie konkretną liczbę z konsoli.'} Stopnie zmieniają się razem z Tobą, po każdej jeździe czeka inna wersja treningu, a długość pasuje do ${minutes} minut, które podajesz trenerce.`), h('div.actions', { style: { margin: '.7rem 0' } }, p.opor ? null : h('button.btn.dark', { onclick: () => app.show('resistance') }, 'Kalibruj opór'), h('button.btn', { onclick: () => app.show('science') }, 'Na czym to się opiera')),
        h('div.list', list.map(w => h('div.row.workout', stepBars(w.steps), h('span', h('b', w.name), h('small', `${w.kind ? `Stopień ${skill[w.kind]} z 10. ` : ''}${w.why}`)), h('span.big', `${Math.round(workoutSeconds(w) / 60)} min`), h('span.actions', h('button.btn', { onclick: () => app.show('workout', w.id) }, 'Plan'), h('button.btn.dark', { onclick: () => app.startRide({ mode: 'trening', workout: w.id }) }, 'Start'))))))));
}
export function askTest(app) {
  const ramp = rampTest(app.p.ftp);
  dialog('Test poziomu', h('div.stack', h('ol',
    h('li', 'Cztery minuty spokojnej rozgrzewki.'), h('li', `Potem co minutę o ${ramp[2].watts - ramp[1].watts} W więcej. Dokręcaj opór i trzymaj około 85 obrotów.`), h('li', 'Jedź, aż nie dasz rady utrzymać mocy. Test skończy się sam.')),
  h('p.note', 'Ostatnie dwie minuty są naprawdę ciężkie. Przerwij od razu przy bólu w klatce, zawrotach głowy lub duszności.')),
  [['Zaczynam test', () => app.startRide({ mode: 'test' }), 'main'], ['Jeszcze nie']]);
}

// ---------- liga ----------
export function league(app) {
  const { p } = app, L = p.league, table = P.leagueTable(p), next = nextStage(p), left = 7 - ((new Date().getDay() + 6) % 7);
  const top = L.division < DIVISIONS.length - 1, low = L.division > 0;
  return sheet(app, DIVISIONS[L.division], null, h('div.cols.wide',
    h('div.stack',
      h('div.sec', h('h2', 'Etapy tygodnia'), h('p', `Trzy etapy, liczy się najlepszy wynik z każdego. Koniec za ${count(left, 'dzień', 'dni', 'dni')}.`),
        h('div.list', P.STAGES.map((s, i) => {
          const r = getRoute(P.stageSpec(p, i)), done = L.stages[i], place = done && done.indexOf('ja') + 1;
          return h('div.row', blaze(r), h('span', h('b', s.name), h('small', `${r.name}, ${routeLine(r)}`)), h('span.big', place ? `${place}. miejsce` : ''), h(`button.btn.${i === next && !place ? 'main' : 'dark'}`, { onclick: () => app.startRide({ mode: 'wyscig', stage: i }) }, place ? 'Popraw' : 'Startuj'));
        }))),
      h('div.sec', h('h2', 'Z kim jedziesz'), h('p', 'Rywale są komputerowi. Ich siła dopasowuje się do Twojego FTP i ostatnich wyników.'),
        h('div.list', leagueRivals(L.division, L.season).map(r => { const v = p.h2h[r.id]; return h('div.row', { style: { gridTemplateColumns: 'auto 1fr auto' } }, h('span', { style: { width: '1.1rem', height: '2.2rem', background: css(r.color) } }), h('span', h('b', r.name), h('small', `${TYPES[r.type].name}: ${TYPES[r.type].note}`)), h('span.big', v ? `${v[0]} : ${v[1]}` : '')); })))),
    h('div.sec', h('h2', 'Tabela'), h('p', top ? `Pierwsza trójka awansuje do ligi wyżej${low ? ', dwa ostatnie miejsca spadają' : ''}.` : 'To najwyższa liga. Trzymaj się w niej.'),
      h('table', h('thead', h('tr', h('th', ''), h('th', 'Kolarz'), h('th.r', 'Punkty'))), h('tbody', table.map((r, i) => h(`tr${r.me ? '.me' : ''}${top && i < 3 ? '.up' : low && i > 7 ? '.down' : ''}`, h('td', `${i + 1}.`), h('td', r.me ? p.name || 'Ty' : r.name), h('td.r', num(r.points)))))),
      h('p', { style: { marginTop: '.8rem' } }, `Punkty za miejsca: ${POINTS.join(', ')}.`))));
}

// ---------- postęp ----------
let tab = 'kalendarz';
export function progress(app, open) {
  if (open) tab = open;
  const tabs = [['kalendarz', 'Kalendarz'], ['forma', 'Forma'], ['wyzwania', 'Wyzwania'], ['odznaki', 'Odznaki'], ['album', 'Pocztówki'], ['zdjecia', 'Zdjęcia'], ['jazdy', 'Jazdy']];
  const { p } = app;
  const body = tab === 'kalendarz' ? calendar(app) : tab === 'forma' ? fitness(app) : tab === 'wyzwania' ? challenges(app) : tab === 'odznaki' ? badges(p) : tab === 'album' ? album(app) : tab === 'zdjecia' ? gallery(app.album()) : rides(app);
  return sheet(app, 'Postęp', h('div.opts', tabs.map(([id, name]) => h(`button.btn${id === tab ? '.main' : ''}`, { 'aria-pressed': String(id === tab), onclick: () => app.show('progress', id) }, name))), body);
}
const SOURCE = { szacunek: 'Na razie to szacunek z wagi. Zrób test, żeby poznać prawdziwy poziom.', test: 'Wynik testu', jazda: 'Podniesione po mocnej jeździe', trening: 'Poprawione po treningach', reczne: 'Wpisane ręcznie' };
function fitness(app) {
  const { p } = app, wkg = P.wkgOf(p), lv = fitnessLevel(wkg), now = new Date(), week = weekKey(now);
  const recent = p.rides.filter(r => (now - new Date(`${r.day}T12:00`)) / 864e5 < 28);
  const weeks = Array.from({ length: 12 }, (_, i) => shiftWeek(week, i - 11)).map(w => ({ label: shortDay(w), value: P.ridesInWeek(p, w).reduce((a, r) => a + r.sec / 60, 0), done: p.weeksDone[w] }));
  const windows = [5, 60, 300, 1200], heart = p.rides.filter(r => r.eff && r.sec >= 900).slice(-20);
  const growth = p.firstFtp && p.ftp !== p.firstFtp ? `${p.ftp > p.firstFtp ? '+' : '−'}${num(Math.abs(p.ftp / p.firstFtp - 1) * 100, 1)}% od pierwszego testu` : '';
  const box = (title, note, node) => h('div.sec', h('h2', title), note ? h('p', note) : null, node);
  return h('div.stack', { style: { gap: '2.2rem' } },
    h('div.hero-ftp', h('div.num', num(p.ftp), h('small', ' W')), h('div.stack', { style: { gap: '.5rem', maxWidth: '44rem' } },
      h('h2', { style: { fontSize: '2.2rem' } }, lv.name), h('p', `FTP to moc, którą da się utrzymać mniej więcej przez godzinę. U Ciebie ${num(wkg, 2)} W na kilogram. ${SOURCE[p.ftpSource]}${p.ftpSource === 'szacunek' ? '' : `, ${shortDay(p.ftpDate)}`}${growth ? `. ${growth}` : ''}${p.ftpSource === 'szacunek' ? '' : '.'}`),
      lv.next ? h('div', meter((wkg - lv.from) / (lv.next[0] - lv.from), 'ok'), h('p', { style: { marginTop: '.3rem' } }, `Do poziomu „${lv.next[1]}” brakuje ${num(Math.max(1, Math.ceil(lv.next[0] * p.kg - p.ftp)))} W.`)) : null,
      h('div.actions', h('button.btn.main', { onclick: () => app.askTest() }, p.ftpSource === 'szacunek' ? 'Zmierz swój poziom' : 'Powtórz test')))),
    h('dl.stats', [['łącznie', num(p.totals.km), 'km'], ['w górę', num(p.totals.up), 'm'], ['na rowerze', num(p.totals.sec / 3600, 1), 'h'], ['jazd', num(p.rides.length), ''], ['seria', num(P.streak(p, now)), 'tyg.'], ['wygrane wyścigi', num(p.totals.wins), '']].map(([a, b, c]) => h('div.stat', h('dt', a), h('dd', b, c ? h('small', ` ${c}`) : null)))),
    h('div.cols',
      box('FTP w czasie', null, p.ftpHistory.length ? lineChart(p.ftpHistory.slice(-24).map(f => ({ label: shortDay(f.day), value: f.ftp })), { unit: 'W', label: 'FTP w czasie' }) : h('p.empty', 'Pierwszy punkt pojawi się po teście poziomu.')),
      box('Minuty w tygodniu', 'Ptaszek oznacza osiągnięty cel tygodnia.', barChart(weeks, { unit: 'min', label: 'Minuty jazdy w kolejnych tygodniach' })),
      box('Najlepsza moc', 'Ile watów udało się utrzymać przez dany czas.', p.rides.length ? pairChart(['5 s', '1 min', '5 min', '20 min'], windows.map(w => p.bests[w]?.v ?? 0), windows.map(w => Math.max(0, ...recent.map(r => r[`p${w}`] ?? 0))), { unit: 'W', names: ['Rekord', 'Ostatnie 28 dni'], label: 'Najlepsza moc dla różnych czasów' }) : h('p.empty', 'Wykres powstanie po pierwszej jeździe.')),
      box('Waty na uderzenie serca', 'Gdy linia rośnie, ta sama moc kosztuje Cię mniej wysiłku.', heart.length > 2 ? lineChart(heart.map(r => ({ label: shortDay(r.day), value: r.eff })), { unit: 'W', digits: 2, label: 'Waty na uderzenie serca' }) : h('p.empty', 'Potrzebne są co najmniej trzy jazdy po 15 minut z czujnikiem tętna. Podłączysz go w ustawieniach.'))),
    h('p.note', 'Rower sam szacuje moc, więc porównuj się przede wszystkim ze sobą, a nie z wynikami z innych rowerów.'));
}
function badges(p) {
  const list = P.BADGES.map(b => P.badgeState(p, b)).sort((a, b) => b.tier - a.tier || b.share - a.share);
  return h('div.badges', list.map(s => h('div.badge', pin(s.badge.icon, s.tier), h('b', `${s.title}${s.tier ? ` ${P.TIERS[s.tier - 1]}` : ''}`),
    h('small', s.next === null ? 'Wszystkie stopnie zdobyte' : `${s.badge.note(s.next)}. ${s.value > 0 ? `Masz ${num(Math.floor(s.value))}.` : ''}`), s.next === null ? null : meter(s.share, 'ok'))));
}
/** Dwanaście wyzwań od tego miesiąca naprzód, a obok nagrody za kolejne zdobyte miesiące. */
function challenges(app) {
  const { p } = app, now = new Date(), month = monthOf(dayKey(now)), c = challenge(p, month), n = monthsDone(p), left = daysLeft(now), name = key => capital(dateOf(`${key}-01`).toLocaleDateString('pl-PL', { month: 'long' }));
  const past = Object.keys(p.months).filter(key => key < month && key >= FIRST).sort().reverse(), next = Array.from({ length: 11 }, (_, i) => shiftMonth(month, i + 1)), gifts = P.SHOP.filter(i => i.months).sort((a, b) => a.months - b.months);
  const row = (key, note, on = false) => { const q = MONTHS[Number(key.slice(5)) - 1]; return h(`div.row.wyzwanie${on ? '.done' : ''}`, icon(q.icon), h('span', h('b', q.name), h('small', `${name(key)}${on ? ` ${key.slice(0, 4)}` : ''}. ${note}`)), h('span.big', on ? icon('kalendarz') : '')); };
  return h('div.cols', h('div.stack',
    h('div.sec.wyzwanie-teraz', pin(c.icon, c.done ? 6 : 1), h('div', h('h2', c.name), h('p', c.done ? `${c.text}. Zrobione, następne czeka od pierwszego.` : `${c.text}. Masz ${num(Math.floor(c.value))}, a do końca miesiąca ${left === 1 ? 'został ostatni dzień' : `jeszcze ${count(left, 'dzień', 'dni', 'dni')}`}.`), meter(c.value / c.target, 'ok'), h('p.cardline', icon('moneta'), h('span', `Nagroda: ${MONTH_PRIZE.coins} dukatów i ${MONTH_PRIZE.xp} punktów.`)))),
    h('div.sec', h('h2', 'Następne miesiące'), h('p', 'Każdy miesiąc ma własne wyzwanie. Cele pasują do Twojej mocy i do liczby jazd w tygodniu.'), h('div.list', next.map(key => row(key, challenge(p, key).text))))),
  h('div.stack', h('div.sec', h('h2', 'Za zdobyte miesiące'), h('p', n ? `Masz już ${count(n, 'miesiąc', 'miesiące', 'miesięcy')}. Nie muszą być po kolei.` : 'Miesiące nie muszą być po kolei. Nagrody czekają w garażu.'), h('div.shop.lupy', gifts.map(i => h(`button.item${n >= i.months || p.demo ? '' : '.brak'}`, { onclick: () => app.show('garage', i.id) }, h(`span.swatch${i.design ? '.grochy' : ''}`, { style: { '--c': css(i.color), '--k': DOTS[i.design] } }), h('b', i.name), h('small', p.owned.includes(i.id) ? 'już Twoja' : n >= i.months ? 'odbierz w garażu' : `za ${count(i.months, 'miesiąc', 'miesiące', 'miesięcy')}`))))),
    past.length ? h('div.sec', h('h2', 'Zdobyte'), h('div.list', past.map(key => row(key, `Zdobyte ${shortDay(p.months[key])}.`, true)))) : null));
}
/** Kolor grochów na koszulce według wzoru. */
const DOTS = { 4: '#d7263d', 5: '#eda320' };
const MODE = { wolna: 'Trasa', wyscig: 'Wyścig', trening: 'Trening', test: 'Test', poza: 'Poza grą' };

// ---------- kalendarz ----------
const DOW = ['pn', 'wt', 'śr', 'cz', 'pt', 'so', 'nd'], MODE_ICON = { wyscig: 'flaga', trening: 'tarcza', test: 'strzalka', poza: 'kolo' };
/** Im dłużej w danym dniu, tym ciemniejsza zieleń. */
const heat = sec => (sec < 1200 ? 1 : sec < 2400 ? 2 : 3);
const dateOf = day => { const [y, m, d] = day.split('-').map(Number); return new Date(y, m - 1, d, 12); };
const capital = t => t[0].toUpperCase() + t.slice(1);
const longDay = day => capital(dateOf(day).toLocaleDateString('pl-PL', { weekday: 'long', day: 'numeric', month: 'long' }));
const hours = sec => { const m = Math.round(sec / 60); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ''}`; };
function calendar(app) {
  const { p } = app, today = dayKey(), box = h('div.cal'), first = [p.created, p.rides[0]?.day ?? today].sort()[0].slice(0, 7);
  let month = today.slice(0, 7), chosen = null;
  function draw() {
    const { weeks, total } = P.calendarMonth(p, month), before = P.calendarMonth(p, shiftMonth(month, -1)).total, days = weeks.flatMap(w => w.days);
    // Bez wyboru pokazujemy dziś, a gdy dziś nic nie było, ostatnią jazdę miesiąca.
    const picked = days.find(d => d.day === chosen) ?? days.find(d => d.day === today && d.inMonth && d.n) ?? days.filter(d => d.inMonth && d.n).at(-1) ?? days.find(d => d.day === today) ?? null;
    const turn = n => { month = shiftMonth(month, n); chosen = null; draw(); };
    const cell = d => {
      const mark = d.rides.map(r => MODE_ICON[r.mode]).find(Boolean);
      return h(`button.day${d.n ? `.l${heat(d.sec)}` : ''}${d.inMonth ? '' : '.out'}${d.day === today ? '.today' : ''}`, { 'aria-pressed': String(d === picked), 'aria-label': `${longDay(d.day)}: ${d.n ? `${count(d.n, 'jazda', 'jazdy', 'jazd')}, ${hours(d.sec)}, ${num(d.km, 1)} km` : 'bez jazdy'}`, onclick: () => { chosen = d.day; draw(); } },
        h('span', String(Number(d.day.slice(8)))), mark ? icon(mark) : null, d.n ? h('b', num(d.sec / 60), h('small', ' min')) : null, d.n ? h('em', `${num(d.km, 1)} km`) : null);
    };
    const sum = w => h(`div.wk${w.done ? '.done' : ''}`, w.key > today || (!w.n && w.key !== weekKey()) ? null : [h('b', w.n ? hours(w.sec) : '0 min'), h('small', w.done ? '✓ cel' : w.key === weekKey() ? `${w.toward} z ${p.goal} jazd` : count(w.n, 'jazda', 'jazdy', 'jazd'))]);
    box.replaceChildren(
      h('div', h('div.calhead', h('button.btn', { 'aria-label': 'Poprzedni miesiąc', disabled: month <= first, onclick: () => turn(-1) }, icon('wstecz')), h('h2', capital(dateOf(`${month}-01`).toLocaleDateString('pl-PL', { month: 'long', year: 'numeric' }))), h('button.btn.next', { 'aria-label': 'Następny miesiąc', disabled: month >= today.slice(0, 7), onclick: () => turn(1) }, icon('wstecz'))),
        h('div.calgrid', [...DOW, 'tydzień'].map(t => h('span.dow', t)), weeks.map(w => [w.days.map(cell), sum(w)])),
        h('div.callegend', [['1', 'do 20 min'], ['2', '20 do 40 min'], ['3', 'ponad 40 min']].map(([l, t]) => h('span', h(`i.l${l}`), t)), Object.entries(MODE_ICON).map(([m, i]) => h('span', icon(i), MODE[m].toLowerCase())))),
      h('div.stack', picked ? dayPanel(app, picked, today) : null, monthSum(total, before, weeks.filter(w => w.done).length)));
  }
  draw();
  return box;
}
function monthSum(t, before, goals) {
  const line = (label, key, text) => h('div', h('dt', label), h('dd', text(t[key])), before.n ? h('small', `poprzednio ${text(before[key])}`) : null);
  return h('div.sec', h('h2', 'Cały miesiąc'), h('dl.monthsum', line('jazdy', 'n', v => num(v)), line('czas', 'sec', hours), line('dystans', 'km', v => `${num(v)} km`), line('w górę', 'up', v => `${num(v)} m`)), goals ? h('p', `Cel tygodnia osiągnięty ${count(goals, 'raz', 'razy', 'razy')}.`) : null);
}
function dayPanel(app, d, today) {
  const tip = d.day === today && !d.n ? pickToday(app.p, new Date()) : null;
  const ride = r => {
    if (isOutside(r)) return h('div.dayride', h('h3', r.name), h('p', outsideLine(r)), h('dl.facts', fact('czas', clock(r.sec)), fact('kilometrów', outsideKm(r)), r.up ? fact('metrów w górę', num(r.up)) : null, fact('punktów wysiłku', num(r.load))), h('div.actions', outsideFix(app, r), outsideDrop(app, r)));
    const medals = Object.values(r.medals ?? {}).reduce((a, n) => a + n, 0);
    const notes = [MODE[r.mode], r.place ? `${r.place}. miejsce` : '', r.newRoute ? 'nowa trasa' : '', medals ? count(medals, 'medal', 'medale', 'medali') : '', r.accuracy ? `trafienie ${Math.round(r.accuracy * 100)}%` : '', r.rpe ? `wysiłek: ${EFFORT.find(x => x.id === r.rpe).name.toLowerCase()}` : ''].filter(Boolean).join(', ');
    return h('div.dayride', h('h3', r.name), h('p', notes), h('dl.facts', fact('czas', clock(r.sec)), fact('kilometrów', num(r.km, 1)), fact('metrów w górę', num(r.up)), fact('średnia moc', `${num(r.avg)} W`), r.hr ? fact('tętno', num(r.hr)) : null, r.body ? fact('Body Battery na starcie', num(r.body)) : null));
  };
  return h('aside.daypanel', h('h2', longDay(d.day)), d.n ? d.rides.map(ride) : h('p', d.day > today ? 'Ten dzień jest jeszcze przed Tobą.' : tip ? `Dziś jeszcze bez jazdy. Propozycja: ${tip.title}.` : 'Dzień bez jazdy.'), tip || mayNote(d.day) ? h('div.actions', tip ? h('button.btn.main', { onclick: () => app.startSuggested(tip) }, 'Jedź teraz') : null, mayNote(d.day) ? outsideButton(app, d.day, 'Dopisz przejazd') : null) : null);
}
function rides(app) {
  const list = [...app.p.rides].reverse().slice(0, 60);
  const add = h('div.actions', { style: { marginBottom: '1rem' } }, outsideButton(app));
  if (!list.length) return h('div', add, h('p.empty', 'Tu pojawią się Twoje jazdy. Każdą można pobrać jako plik TCX i wgrać na przykład do Stravy.'));
  return h('div', add, h('p', 'Plik TCX można wgrać na przykład do Stravy albo Garmin Connect.'), h('div.list', { style: { maxWidth: '66rem' } }, list.map(r => h('div.row', h('span.num', { style: { width: '4rem', fontSize: '1.4rem' } }, shortDay(r.day)),
    ...(isOutside(r) ? [h('span', h('b', r.name), h('small', `${outsideLine(r)}, ${outsideKm(r)} km`)), h('span.big', clock(r.sec)), outsideFix(app, r)] : [h('span', h('b', r.name), h('small', `${MODE[r.mode]}${r.place ? `, ${r.place}. miejsce` : ''}, ${num(r.km, 1)} km, ${num(r.up)} m w górę, średnio ${num(r.avg)} W${r.hr ? `, tętno ${r.hr}` : ''}`)), h('span.big', clock(r.sec)), h('button.btn', { onclick: () => app.exportRide(r) }, 'TCX')])))));
}

// ---------- garaż ----------
const ROOMS = [{ id: 'postac', name: 'Postać' }, { id: 'jersey', name: 'Koszulka' }, { id: 'helmet', name: 'Kask' }, { id: 'bike', name: 'Lakier' }, { id: 'warsztat', name: 'Warsztat' }];
/** Odcinki próbne: nazwa, metry, nachylenie i ile razy mocniej trzyma nawierzchnia. */
const TRIALS = [['10 km po płaskim', 10000, 0, 1, 'na 10 km płaskiego'], ['5 km podjazdu 6%', 5000, 0.06, 1, 'na 5 km podjazdu'], ['1 km po bruku', 1000, 0, SURFACES.bruk.crr, 'na 1 km bruku']], PACE = 0.75;
/** Czasy tej osoby na odcinkach próbnych z danymi częściami. Liczy je ta sama fizyka co jazdę. */
export const trial = (p, kit) => { const body = P.bodyOf(p, kit); return TRIALS.map(([, m, grade, road]) => m / steadySpeed(p.ftp * PACE, grade, { ...body, crr: rolling(FLAT.crr * road, body) })); };
const traits = i => { const w = wattsOf(i); return [w ? `${w > 0 ? 'oszczędza' : 'kosztuje'} ${Math.abs(w)} W` : '', i.kg ? `${i.kg > 0 ? '+' : '−'}${num(Math.abs(i.kg) * 1000)} g` : '', i.rough ? 'lekko po bruku' : '', i.calm ? 'Rytm trzyma dłużej' : '', i.boost ? 'dopalacze działają o połowę dłużej' : ''].filter(Boolean).join(', ') || 'część startowa'; };
/** Po lewej kolarz w 3D, po prawej szafa. Każde dotknięcie od razu przebiera model. Rzeczy, których jeszcze nie ma, można przymierzyć. want: rzecz, od której zacząć. */
export function garage(app, want = null) {
  const { p } = app, tried = {}, coins = h('span'), plate = h('div.przymiarka', { hidden: true, role: 'status' }), drawer = h('div.szafa');
  const view = h('div.pokaz', { role: 'img', tabindex: '0' }, h('p.rada', 'Obróć palcem. Dotknij, żeby zobaczyć z bliska.'), plate);
  const kit = () => P.kitColors({ ...p, kit: { ...p.kit, ...tried } }), says = i => P.shopItem(i).name.toLowerCase();
  const first = want && P.shopItem(want);
  let part = 'rama', room = 'postac';
  if (first) { if (PART_SLOTS.some(s => s.id === first.slot)) { part = first.slot; room = 'warsztat'; } else room = first.slot; if (!p.owned.includes(first.id)) tried[first.slot] = first.id; }
  /** Rodzaj rzeczy na otwartej półce. */
  const slotNow = () => (room === 'warsztat' ? part : room);
  const model = app.stage.garage(view, kit());
  /** see: część, na którą ma zajrzeć kamera. */
  const redraw = (see = null) => {
    const list = [...drawer.querySelectorAll('button')], at = list.indexOf(document.activeElement);
    coins.textContent = num(p.coins); model.dress(kit(), Boolean(see)); if (see) model.look(see);
    drawer.replaceChildren(h('div.opts.dzialy', { role: 'group', 'aria-label': 'Co zmieniasz' }, ROOMS.map(o => h('button.opt', { 'aria-pressed': String(o.id === room), onclick: () => { room = o.id; drawer.scrollTop = 0; redraw(); model.look(slotNow()); } }, o.name))), room === 'postac' ? looks() : room === 'warsztat' ? works() : shelf(room));
    if (at >= 0) drawer.querySelectorAll('button')[at]?.focus({ preventScroll: true });
    label();
    const worn = { ...p.kit, ...tried }; view.setAttribute('aria-label', room === 'warsztat' ? `Model 3D roweru: ${PART_SLOTS.map(s => `${s.name.toLowerCase()} ${says(worn[s.id])}`).join(', ')}` : `Model 3D: koszulka ${says(worn.jersey)}, rama ${says(worn.bike)}, kask ${says(worn.helmet)}`);
  };
  // Wygląd postaci jest za darmo, bo z jednej aplikacji korzysta kilka osób.
  const wear = (key, v, see = 'postac') => { p.look[key] = v; app.save(); redraw(see); };
  const tones = (label, key, list, names) => h('div.pick', h('span', label), h('div.opts', list.map((c, i) => h('button.shirt', { 'aria-pressed': String(p.look[key] === i), 'aria-label': names[i], title: names[i], style: { background: css(c) }, onclick: () => wear(key, i, { hair: 'wlosy', eyes: 'twarz' }[key] ?? 'postac') }))));
  const looks = () => h('div.stack', rider(p.look.sex, v => wear('sex', v, 'twarz')),
    tones('Karnacja', 'skin', SKINS, ['bardzo jasna', 'jasna', 'śniada', 'ciemna', 'bardzo ciemna']), tones('Włosy', 'hair', HAIRS, ['czarne', 'ciemny brąz', 'jasny brąz', 'blond', 'rude', 'siwe']),
    options('Fryzura', [{ id: false, name: 'krótka' }, { id: true, name: 'kucyk' }, { id: 'warkocz', name: 'warkocz' }, { id: 'kok', name: 'kok' }, { id: 'luzne', name: 'rozpuszczone' }], P.hairOf(p.look), v => { p.look.short = v === false && p.look.sex === 'k'; wear('tail', v, 'wlosy'); }),
    p.look.sex === 'k' ? null : options('Zarost', [{ id: 0, name: 'bez' }, { id: 0.45, name: 'krótki' }, { id: 1, name: 'broda' }], p.look.beard, v => wear('beard', v, 'twarz')),
    options('Okulary', [{ id: true, name: 'w okularach' }, { id: false, name: 'bez okularów' }], p.look.glasses, v => wear('glasses', v, 'twarz')),
    p.look.glasses ? null : tones('Oczy', 'eyes', EYES, ['brązowe', 'niebieskie', 'zielone']));
  const state = i => { const own = p.owned.includes(i.id), lvl = P.levelOf(p.xp).level; return { own, locked: !own && (i.level > lvl || !P.earned(p, i)), short: own ? 0 : Math.max(0, i.price - p.coins) }; };
  const from = i => (i.full ? 'za najlepszą część każdego rodzaju' : i.from ? i.from : i.months ? `za ${count(i.months, 'wyzwanie miesiąca', 'wyzwania miesiąca', 'wyzwań miesiąca')}` : i.trophy ? `za wygraną klasyfikację ${{ lider: 'generalną', sprint: 'sprinterską', gory: 'górską' }[i.trophy]} w wyścigu wieloetapowym` : i.stars ? `za ${count(i.stars, 'gwiazdkę', 'gwiazdki', 'gwiazdek')} od Haliny` : `od poziomu ${i.level}`), price = i => count(i.price, 'dukat', 'dukaty', 'dukatów');
  const mounted = slot => PART_SLOTS.some(s => s.id === slot);
  /** Rower specjalny: ile z ośmiu najlepszych części już jest. Dotknięcie pokazuje go na modelu. */
  const special = () => {
    const done = topSlots(p.owned), left = PART_SLOTS.filter(s => !done.includes(s)), own = p.owned.includes(SPECIAL.id);
    const see = () => { part = SPECIAL.slot; if (own) { delete tried[part]; P.buyOrWear(p, SPECIAL.id); app.save(); } else tried[part] = SPECIAL.id; drawer.scrollTop = 0; redraw(part); };
    return h('button.specjalny', { onclick: see }, h('b', `Rower specjalny: ${SPECIAL.name}`), h('span.osiem', { 'aria-hidden': 'true' }, PART_SLOTS.map(s => h(`i${done.includes(s) ? '.jest' : ''}`))),
      h('small', own ? (p.kit[SPECIAL.slot] === SPECIAL.id ? 'Komplet ulepszeń, jedziesz na nim.' : 'Komplet ulepszeń. Dotknij, żeby na niego wsiąść.') : left.length ? `Części z gwiazdką: ${done.length} z ${PART_SLOTS.length}. ${left.length > 4 ? 'Komplet odblokuje świecący rower z najszybszą ramą. Dotknij, żeby go zobaczyć.' : `Brakuje: ${left.map(s => s.name.toLowerCase()).join(', ')}.`}` : 'Masz komplet. Dotknij i odbierz.'));
  };
  /** Warsztat: rodzaj części, części do wyboru i czasy, które z nich wynikają. */
  const works = () => {
    const now = trial(p, p.kit), next = trial(p, { ...p.kit, ...tried }), was = P.bodyOf(p).bike, bike = P.bodyOf(p, { ...p.kit, ...tried }).bike, start = trial(p, null), all = Math.round(start[0] - next[0]);
    const change = (d, good, bad, unit) => (Math.abs(d) < (unit === 's' ? 0.5 : 0.005) ? null : h(`em${d < 0 ? '.lepiej' : '.gorzej'}`, `${num(Math.abs(d), unit === 's' ? 0 : 2)} ${unit} ${d < 0 ? good : bad}`));
    return h('div.stack', h('div.opts.czesci', { role: 'group', 'aria-label': 'Część roweru' }, PART_SLOTS.map(s => h('button.opt', { 'aria-pressed': String(s.id === part), onclick: () => { part = s.id; redraw(part); } }, s.name))),
      shelf(part), special(),
      h('div.sec', h('h2', 'Co daje ten rower'), h('dl.proby', h('div', h('dt', 'Waga roweru'), h('dd', `${num(bike, 2)} kg`), change(bike - was, 'lżej', 'ciężej', 'kg')), TRIALS.map(([name], k) => h('div', h('dt', name), h('dd', clock(next[k])), change(next[k] - now[k], 'szybciej', 'wolniej', 's')))),
        h('p', `Czasy przy Twojej spokojnej mocy, ${num(p.ftp * PACE)} W. Oszczędność w watach dotyczy 35 km/h i porównania z częścią startową. ${all > 0 ? `Na rowerze startowym 10 km trwałoby ${all} s dłużej.` : 'Części działają w każdej jeździe, a rywale zostają na swoich rowerach.'}${p.totals.saved ? ` Na trasach części dały Ci już ${clock(p.totals.saved)}.` : ''}`)));
  };
  const shelf = slot => h('div.stack', slot === 'jersey' ? options('Wzór', ['pas', 'dwa kolory', 'ramiona', 'boki'].map((name, id) => ({ id, name })), p.look.design, v => wear('design', v, 'jersey')) : null,
    h(mounted(slot) ? 'div.shop.regal' : 'div.shop', P.SHOP.filter(i => i.slot === slot).map(i => {
      const { own, locked } = state(i), fitting = tried[slot] === i.id, on = p.kit[slot] === i.id;
      return h(`button.item${fitting ? '.proba' : locked ? '.zamknieta' : ''}`, { 'aria-pressed': String(tried[slot] ? fitting : on), onclick: () => { if (own) { delete tried[slot]; P.buyOrWear(p, i.id); app.save(); } else tried[slot] = i.id; redraw(slot); } },
        ...(mounted(slot) ? [h('b', i.name, i.top ? icon('gwiazda') : null), h('span', i.note), h('span.cechy', traits(i))] : [h(`span.swatch${i.design ? '.grochy' : ''}`, { style: { '--c': css(i.color), '--k': DOTS[i.design] } }), h('b', i.name)]), h('small', fitting ? 'przymierzasz' : on ? (tried[slot] ? 'załóż z powrotem' : slot === 'bike' || mounted(slot) ? 'w użyciu' : 'na sobie') : own ? 'załóż' : locked ? from(i) : i.from || i.months ? 'nagroda, odbierz' : i.trophy ? 'wygrana, odbierz' : i.full ? 'komplet, odbierz' : i.stars ? 'prezent, odbierz' : price(i)));
    })));
  /** Co zmieni się w jeździe po założeniu części. */
  const gains = i => {
    const a = trial(p, p.kit), b = trial(p, { ...p.kit, [i.slot]: i.id }), text = TRIALS.map((q, k) => [q[4], Math.round(a[k] - b[k]), Math.abs(a[k] - b[k]) / a[k]]).filter(([, d]) => d).sort((u, v) => v[2] - u[2]).slice(0, 2).map(([name, d]) => `${Math.abs(d)} s ${d > 0 ? 'szybciej' : 'wolniej'} ${name}`), calm = (i.calm ?? 1) - (P.shopItem(p.kit[i.slot])?.calm ?? 1);
    return [...text, calm < 0 ? 'Rytm opada wolniej' : calm > 0 ? 'Rytm opada szybciej' : ''].filter(Boolean).join(', ') || 'Czasy zostają takie same';
  };
  /** Tabliczka pod modelem: ile kosztuje przymierzana rzecz albo czego do niej brakuje. */
  const label = () => {
    const i = tried[slotNow()] && P.shopItem(tried[slotNow()]); plate.hidden = !i; view.classList.toggle('mierzy', Boolean(i));
    if (!i) return;
    const { locked, short } = state(i), away = P.lacking(p, i).rides, saving = p.wish === i.id, buy = () => {
      const before = fullyBuilt(p.owned);
      if (!P.buyOrWear(p, i.id)) return;
      delete tried[i.slot]; app.audio.medal(i.full ? 3 : 2); app.save(); redraw(i.slot);
      if (!before && fullyBuilt(p.owned) && !p.owned.includes(SPECIAL.id)) dialog('Pełne ulepszenie!', h('p', `Masz najlepszą część każdego rodzaju, więc rower specjalny ${SPECIAL.name} jest Twój.`), [['Później'], ['Zobacz', () => { part = SPECIAL.slot; room = 'warsztat'; tried[part] = SPECIAL.id; redraw(part); }, 'main']]);
    };
    plate.replaceChildren(...[h('span', h('b', i.name), h('small', locked ? `Do zdobycia ${from(i)}.` : i.full ? 'Nagroda za pełne ulepszenie czeka.' : i.from || i.months ? `Nagroda ${from(i)}.` : i.trophy ? 'Zdobyta w wyścigu wieloetapowym.' : i.stars ? 'Prezent od Haliny czeka.' : short ? `Kosztuje ${price(i)}. Brakuje ${num(short)}, czyli około ${count(away, 'jazdy', 'jazd', 'jazd')}.` : `Zostanie Ci ${count(p.coins - i.price, 'dukat', 'dukaty', 'dukatów')}.`), mounted(i.slot) ? h('small.zysk', gains(i)) : null),
      h('button.btn', { onclick: () => { delete tried[i.slot]; redraw(i.slot); } }, 'Odłóż'), !locked && short ? h('button.btn.main', { 'aria-pressed': String(saving), onclick: () => { p.wish = saving ? null : i.id; app.save(); label(); } }, saving ? 'Zbierasz na to' : 'Zbieram na to') : null, locked || short ? null : h('button.btn.main', { onclick: buy }, i.stars || i.trophy || i.full || i.months ? 'Odbierz' : `Kup za ${num(i.price)}`)].filter(Boolean));
  };
  redraw(); if (first) model.look(slotNow());
  const page = sheet(app, 'Garaż', h('div.chip', { style: { color: 'var(--ink)' } }, icon('moneta'), coins), view, drawer);
  page.classList.add('garaz');
  return page;
}

// ---------- ustawienia ----------
function backupButton(app, text) {
  const file = h('input', { type: 'file', accept: '.json,application/json', hidden: true, onchange: e => { app.importBackup(e.target.files[0]); e.target.value = ''; } });
  return [h('button.btn', { onclick: () => file.click() }, text), file];
}
export function settings(app) {
  const { p } = app, S = p.settings, redo = () => { app.save(); app.show('settings'); };
  let later = 0;
  const number = (label, unit, read, change) => {
    const out = h('output', `${read()} ${unit}`);
    return h('div.field', h('span', label), stepper(out, d => { change(d); out.textContent = `${read()} ${unit}`; clearTimeout(later); later = setTimeout(() => { if (app.p === p) app.save(); }, 250); }, { less: `${label}: mniej`, more: `${label}: więcej` }));
  };
  const yes = [{ id: true, name: 'Tak' }, { id: false, name: 'Nie' }];
  return sheet(app, 'Ustawienia', null, h('div.cols',
    h('div.stack',
      h('div.field', h('label', { for: 'imie' }, 'Podpis'), h('input', { id: 'imie', type: 'text', maxlength: '16', value: p.name, autocomplete: 'off', onchange: e => { p.name = e.target.value.trim(); app.save(); } })),
      number('Waga', 'kg', () => p.kg, d => { p.kg = clamp(p.kg + d, 35, 180); }),
      number('FTP', 'W', () => p.ftp, d => { P.setFtp(p, null, p.ftp + d * 5, 'reczne'); p.ftpHistory = dedupe(p.ftpHistory); }),
      options('Jazd w tygodniu', [2, 3, 4, 5, 6].map(n => ({ id: n, name: String(n) })), p.goal, v => { p.goal = v; redo(); }),
      app.demo ? null : h('div.pick', h('span', 'Opaska tętna'), h('div.opts', h('button.btn', { onclick: () => app.heartButton() }, app.strap.state === 'off' ? 'Połącz opaskę Wahoo' : `Połączona: ${app.strap.name}`)), h('small', 'Działa TICKR, TICKR FIT, TRACKR i każda inna opaska z Bluetooth.')),
      h('div', options('O co pytać przed treningiem', MODES, askMode(p), v => { setAskMode(p, v); redo(); }), h('small.dopisek', 'Z odpowiedzi gra dopasuje trening do Twoich sił. Każda osoba ma własny wybór.'))),
    h('div.stack',
      options('Dźwięki', yes, S.sound, v => { S.sound = v; redo(); }),
      options('Zapowiedzi głosem', yes, S.voice, v => { S.voice = v; redo(); if (v) app.audio.say('Zapowiedzi włączone'); }),
      options('Fotograf na trasie', yes, S.photos, v => { S.photos = v; redo(); }),
      options('Obraz', [{ id: 'auto', name: 'Dopasuj sam' }, { id: 'niska', name: 'Płynność' }, { id: 'wysoka', name: 'Szczegóły' }, { id: 'max', name: 'Najładniej', note: 'dla mocnych urządzeń' }], S.quality, v => { S.quality = v; app.stage.setQuality(v); redo(); }),
      h('div.pick', h('span', 'Opór roweru'), h('div.opts', h('button.btn', { onclick: () => app.show('resistance') }, p.opor ? 'Sprawdź i popraw' : 'Kalibruj')), h('small', p.opor ? `Skalibrowany ${shortDay(p.opor.day)}.` : 'Dzięki temu gra pokaże opór w tej samej skali co konsola.')),
      P.GARMIN.on ? h('div.pick', h('span', 'Zegarek Garmin'), h('div.opts', h('button.btn', { onclick: () => app.show('watch') }, !app.demo && P.watch() ? 'Sprawdź połączenie' : 'Połącz zegarek')), h('small', !app.demo && P.watch() ? 'Przypisany do tego profilu. Dane pobierają się, gdy go wybierzesz.' : 'Przypiszesz go do tego profilu. Body Battery, HRV i sen dopasują trening.')) : null,
      app.demo ? null : h('div.pick', h('span', 'Zapis na serwerze'), h('div.opts', h('button.btn', { onclick: () => app.show('cloud') }, app.cloud.on ? 'Sprawdź zapis' : 'Połącz z serwerem')), h('small', app.cloud.on ? cloudState(app.cloud) : 'Osiągi przetrwają zmianę tabletu i zobaczysz je na każdym urządzeniu.')),
      app.demo ? null : h('div.pick', h('span', 'Dziennik Tempo'), h('div.opts', h('button.btn', { onclick: () => app.show('tempo') }, P.tempoId() ? 'Sprawdź połączenie' : 'Połącz z Tempo')), h('small', P.tempoId() && app.tempo.view.state !== 'off' ? tempoState(app.tempo.view) : 'Nowe jazdy tej osoby trafią do Twojego dziennika treningów, gdy tylko je skończysz.')),
      h('div.pick', h('span', 'Kopia postępu'), h('div.opts', h('button.btn', { onclick: () => app.exportBackup() }, 'Zapisz do pliku'), backupButton(app, 'Wczytaj z pliku')), h('small', `Kopia obejmuje wszystkie osoby i szczegóły jazd, ale bez zdjęć.${app.cloud.on ? '' : ' Postęp jest zapisany w tej przeglądarce i zniknie, gdy wyczyścisz jej dane.'}`)),
      app.demo ? h('div.pick', h('span', 'Demo'), h('div.opts', h('button.btn', { onclick: () => app.stopDemo() }, 'Zakończ demo'), h('button.btn.warn', { onclick: () => dialog('Zacząć demo od nowa?', h('p', 'Znikną jazdy i zakupy z demo. U innych osób nic się nie zmieni.'), [['Zostaw'], ['Od nowa', () => app.resetDemo(), 'warn']]) }, 'Zacznij od nowa')), h('small', 'Ten profil zostaje na tym urządzeniu. Nie trafia do kopii postępu ani na serwer.'))
        : h('div.opts', h('button.btn', { onclick: () => app.startDemo() }, 'Włącz demo'), h('button.btn.warn', { onclick: () => dialog(app.others().length ? `Usunąć osobę${p.name ? `: ${p.name}` : ''}?` : 'Usunąć cały postęp?', h('p', `Znikną jazdy, odznaki, poziom i wyniki tej osoby${app.cloud.on ? ', także na serwerze i na pozostałych urządzeniach' : ''}. Tego nie da się cofnąć.`), [['Zostaw'], ['Usuń wszystko', () => app.erase(), 'warn']]) }, app.others().length ? 'Usuń tę osobę' : 'Usuń postęp')))));
}
/** Kilka poprawek FTP jednego dnia zostawia tylko ostatnią. */
const dedupe = list => list.filter((x, i) => !(x.source === 'reczne' && list[i + 1]?.source === 'reczne' && list[i + 1].day === x.day));

// ---------- podsumowanie jazdy ----------
const WINDOW = { 5: '5 sekund', 60: '1 minutę', 300: '5 minut', 1200: '20 minut' };
export function summary(app, out, { recovered = false } = {}) {
  const { p } = app, { ride, result } = out, wins = [], win = (art, title, note) => wins.push(h('div.win', art, h('div', h('b', title), h('small', note))));
  if (out.ftp) win(pin('strzalka', out.ftp.after > out.ftp.before ? 3 : 1), `FTP: ${num(out.ftp.after)} W`, out.ftp.first && out.ftp.source === 'test' ? 'To Twój punkt wyjścia. Rywale i treningi już się dopasowały.' : out.ftp.after === out.ftp.before ? 'Tyle samo co poprzednio' : `${out.ftp.after > out.ftp.before ? '+' : '−'}${num(Math.abs(out.ftp.after - out.ftp.before))} W względem poprzedniej wartości`);
  if (out.league) { const i = out.league.findIndex(r => r.me), n = Object.keys(p.league.stages).length; win(pin('puchar', 3), `Liga: ${i + 1}. miejsce`, `${count(out.league[i].points, 'punkt', 'punkty', 'punktów')} po ${n} z ${P.STAGES.length} etapów`); }
  for (const b of out.badges) win(pin(b.badge.icon, b.tier), `${b.title} ${P.TIERS[b.tier - 1]}`, 'Nowa odznaka');
  for (const r of out.records) win(pin('zegar', 3), r.kind === 'moc' ? `Rekord mocy: ${num(r.value)} W` : `Rekord: ${r.name}`, r.kind === 'moc' ? `Przez ${WINDOW[r.window]}, poprzednio ${num(r.before)} W` : `${clock(r.value)}, poprzednio ${clock(r.before)}`);
  if (out.night) win(pin('fajerwerk', out.night.first ? 6 : 3), `Szczęśliwego Nowego Roku ${out.night.year}!`, out.night.first ? `Nagroda: ${count(out.night.coins, 'dukat', 'dukaty', 'dukatów')}${out.night.shirt ? ', a w garażu czeka granatowa koszulka w złote grochy' : ''}` : 'Kolejna jazda pod fajerwerkami');
  for (const n of out.news) n.kind === 'miesiac' ? [win(pin(n.icon, 6), `Wyzwanie miesiąca: ${n.name.toLowerCase()}`, `${n.text}. Dukaty +${n.coins}`), ...n.gifts.map(i => win(pin('gwiazda', 5), `Nagroda: ${i.name}`, 'Czeka w garażu'))] : n.kind === 'komplet' ? win(pin('pocztowka', 5), `Komplet: ${n.name}`, 'Wszystkie pocztówki z tego miasta') : n.kind === 'cel' ? win(pin('plomien', 4), 'Cel tygodnia osiągnięty', `Seria: ${count(n.weeks, 'tydzień', 'tygodnie', 'tygodni')}`) : win(pin('tarcza', 4), 'Zadanie wykonane', n.name);
  for (const id of out.unlocked) win(pin('kompas', 5), `Nowa kraina: ${BIOMES[id].name}`, 'Czeka w generatorze tras');
  const { coach: c } = out;
  for (const t of c?.tasks ?? []) win(pin('gwiazda', 3), 'Zadanie od Haliny', t);
  if (c?.plan) win(pin('kalendarz', 4), 'Cały plan tygodnia', 'Dwie gwiazdki od Haliny');
  if (c?.skill && c.skill.to > c.skill.from) win(pin('schody', 5), 'Stopień wyżej', skillLine(c.skill));
  for (const i of c?.gifts ?? []) win(pin('gwiazda', 5), `Prezent: ${i.name}`, 'Czeka w garażu');
  const { climb: top, tour: leg } = out;
  if (leg) {
    const n = leg.leg + 1, mine = leg.ranks.lider;
    win(pin(leg.over ? 'puchar' : 'flaga', leg.over ? 6 : 4), leg.over ? `Wyścig ukończony: ${mine}. w klasyfikacji generalnej` : `Etap ${n} z ${LEGS.length}: ${mine}. w generalnej`, `${mine > 1 ? `Strata do lidera ${clock(leg.gap)}` : `Przewaga ${clock(leg.ahead)}`}${leg.sprint ? `, sprint +${leg.sprint} pkt` : ''}${leg.gory ? `, góry +${leg.gory} pkt` : ''}${leg.coins ? `, dukaty +${num(leg.coins)}` : ''}`);
    for (const k of leg.over ? leg.won : leg.took) win(shirt(k), leg.over ? `Koszulka ${RANKS[k].who} jest Twoja` : `Zakładasz koszulkę ${RANKS[k].who}`, leg.over ? (leg.fresh.includes(k) ? 'Czeka w garażu na stałe' : 'Kolejna do kolekcji') : 'Od następnego etapu jedziesz jako lider tej klasyfikacji');
    if (!leg.over) for (const k of leg.lost) win(shirt(k), `Tracisz koszulkę ${RANKS[k].who}`, 'Do odzyskania na następnych etapach');
  }
  if (top) win(pin('szczyt', top.total ? 5 : 2), top.total ? `${top.info.name}, ${top.scale}%` : `${top.info.name}: ${Math.floor(top.share * 100)}% drogi`, top.total ? `${top.month ? 'Podjazd miesiąca, podwójna nagroda' : top.first ? 'Pierwszy raz w tej skali' : 'Kolejny raz na szczycie'}. Łączny czas ${clock(top.total)}, dukaty +${num(top.coins)}.` : `Do szczytu zostało ${num(top.left, 1)} km. Następnym razem ruszysz z tego miejsca.`);
  if (top?.opens) win(pin('strzalka', 6), 'Odblokowana skala 125%', `Dla tych, którym ${top.info.name} to za mało`);
  if (out.course) {
    const c = out.course; win(medal(c.medal), `${c.info.name} tor: ${num(c.score)} pkt`, c.medal === 3 ? 'Złoto na torze tygodnia' : `Do ${['brązu', 'srebra', 'złota'][c.medal]} zabrakło ${num(c.marks[c.medal] - c.score)} pkt`);
    if (c.record) win(pin('strzalka', 5), 'Rekord toru w tym tygodniu', `Poprzednio ${num(c.before)} pkt`);
    if (c.coins) win(pin('moneta', 3), `Nagroda za medal: ${count(c.coins, 'dukat', 'dukaty', 'dukatów')}`, 'Za każdy wyższy medal w tygodniu jest następna');
    if (c.jumps) win(pin('stozek', 4), `Najdłuższy skok: ${num(c.far, 1)} m`, `Skoki: ${c.jumps}, zderzenia: ${c.hits}`);
    if (c.opens) win(pin('kompas', 5), `Otwarty nowy tor: ${c.opens.name.toLowerCase()}`, c.opens.note);
  }
  if (result.forks?.turns) { const { roads, hard, paid, turns } = result.forks; win(pin('rozjazd', hard === turns ? 3 : 4), roads.map(q => q.name).join(', '), `${hard ? `Trudniejsza droga: ${hard} z ${turns}` : 'Same łagodne drogi'}${paid ? `, nagrody: ${count(paid, 'dukat', 'dukaty', 'dukatów')}` : ''}`); }
  if (result.group?.along >= 60) win(pin('grupa', result.group.bonus >= 2 ? 5 : result.group.bonus > 1.3 ? 4 : 2), `W grupie ${num(result.group.along / 60)} min`, `Premia doszła do ×${num(result.group.bonus, 1)}, z drogi ${count(result.group.coins, 'dukat', 'dukaty', 'dukatów')}`);
  if (out.chase) {
    const c = out.chase, flee = c.role === 'ucieczka', prize = c.coins ? `Dukaty +${c.coins}${c.first ? ', podwójnie za pierwszy raz' : ''}` : '';
    win(pin(flee ? 'blyskawica' : 'tarcza', c.won ? (c.first ? 6 : 4) : 2), c.won ? (flee ? `Peleton został ${count(Math.max(1, c.gap), 'sekundę', 'sekundy', 'sekund')} z tyłu` : `Złapani wszyscy: ${c.of}`) : flee ? 'Peleton był szybszy' : `Złapani: ${c.caught} z ${c.of}`, c.won ? prize : `${flee ? `Największa przewaga: ${c.longest} s` : c.caught ? 'Reszta dojechała do mety przed Tobą' : 'Tym razem dojechali przed Tobą'}${prize ? `. ${prize}` : ''}`);
  }
  if (out.team) {
    const { trip, km, passed, next } = out.team;
    win(pin('grupa', out.team.done ? 6 : passed.length ? 4 : 2), out.team.done ? `Drużyna u celu: ${trip.points.at(-1)[0]}!` : passed.length ? `Drużyna dojechała: ${passed.at(-1)}` : `Drużyna domowa: +${num(km, 1)} km`, next ? `${passed.length ? `Twoje ${num(km, 1)} km. ` : ''}${next.goal ? 'Cel' : 'Następny przystanek'}: ${next.name}, jeszcze ${num(Math.ceil(next.left))} km` : `Razem ${num(trip.km)} km. Nową wyprawę wybierzesz w Przygodach`);
  }
  if (out.rank) {
    const { place, was, ahead, next, route: r } = out.rank;
    win(pin('podium', place === 1 ? 6 : place === 2 ? 4 : 2), `Ranking tygodnia: ${place}. miejsce`, `${was && was > place ? `Awans z ${was}. miejsca. ` : ''}${ahead ? `Przed Tobą: ${ahead.name}, różnica ${num(ahead.gap)} pkt` : next.idle ? 'W tym tygodniu nikt inny jeszcze nie jechał' : next.gap ? `Za Tobą: ${next.name}, różnica ${num(next.gap)} pkt` : `Remis: ${next.name}`}`);
    if (r) win(pin('zegar', r.place === 1 ? 5 : 2), r.place === 1 ? 'Najszybszy czas ze wszystkich osób' : `Na tej trasie: ${r.place}. czas z ${r.of}`, r.gap ? `${r.first.name}: ${clock(r.first.time)}, różnica ${clock(Math.abs(r.gap))}` : `Tyle samo co ${r.first.name}`);
  }
  for (const q of out.trips ?? []) win(pin('moneta', 5), `Nagroda za wyprawę: ${count(q.coins, 'dukat', 'dukaty', 'dukatów')}`, `${q.trip.name}, w tym Twoje ${num(q.km)} km${q.shirt ? '. W garażu czeka marynarska koszulka' : ''}`);
  if (result.beaten) win(pin('duch', result.beaten > 2 ? 5 : 3), `Pokonane duchy: ${result.beaten}`, 'Na sprintach i podjazdach tej trasy');
  if (result.saved >= 2) win(pin('klucz', 4), `Rower dał Ci ${num(result.saved)} s`, 'Tyle dłużej trwałaby ta trasa na rowerze startowym');
  if (out.wish) win(pin('klucz', out.wish.left ? 2 : 5), out.wish.left ? `Zbierasz na: ${P.fullName(out.wish.item)}` : `Stać Cię na: ${P.fullName(out.wish.item)}`, out.wish.left ? `Brakuje ${count(out.wish.left, 'dukata', 'dukatów', 'dukatów')}, czyli około ${count(out.wish.rides, 'jazdy', 'jazd', 'jazd')}` : 'Czeka w garażu');
  else if (out.reach) win(pin('klucz', 3), `Stać Cię na: ${P.fullName(out.reach)}`, 'Przymierz w warsztacie');
  if (out.newItems.length) win(pin('kolo', 5), 'Nowości w garażu', out.newItems.map(P.fullName).join(', '));
  const groups = new Map();
  for (const m of result.medals) if (m.medal) { const key = `${m.name}/${m.medal}`, g = groups.get(key) ?? { ...m, times: 0 }; g.times++; groups.set(key, g); }
  for (const m of [...groups.values()].sort((a, b) => b.medal - a.medal).slice(0, 6)) win(medal(m.medal), `${m.name}${m.times > 1 ? ` × ${m.times}` : ''}`, `${MEDALS[m.medal]}${m.times > 1 ? '' : m.watts ? `, ${num(m.watts)} W` : m.kmh ? `, ${num(m.kmh, 1)} km/h` : ''}`);

  const title = recovered ? 'Odzyskana jazda' : result.place ? (result.place === 1 ? 'Wygrana!' : `${result.place}. miejsce`) : result.reason === 'test' && out.ftp ? `Twoje FTP: ${num(p.ftp)} W` : result.reason === 'trening' ? ['', 'Trening zrobiony', 'Dobry trening', 'Trening w punkt'][out.stars ?? 1] : result.complete ? (top ? 'Szczyt zdobyty!' : out.course ? 'Tor ukończony!' : out.chase?.won ? (out.chase.role === 'ucieczka' ? 'Ucieczka udana!' : 'Pościg udany!') : 'Meta!') : 'Jazda zapisana';
  const next = out.level, bar = h('i', { style: { transform: `scaleX(${out.level.level > out.levelBefore ? 0 : clamp((next.into - out.xp.reduce((a, x) => a + x.value, 0)) / next.need, 0, 1)})` } });
  setTimeout(() => { bar.style.transform = `scaleX(${next.into / next.need})`; }, 350);
  const trace = powerTrace(result.samples, result.plan), parts = partsTable(result);
  const again = () => app.startRide(app.last), shopping = out.wish ? (out.wish.left ? null : out.wish.item) : out.reach;
  return h('section.sum',
    h('div.lead', h('div', h('h1', title), h('p', `${ride.name}. ${lead(p, out)}`)), h('div.actions', app.last && !recovered && result.mode !== 'test' && !leg ? h('button.btn', { onclick: again }, top ? (top.total ? 'Jeszcze raz' : 'Jedź dalej') : result.mode === 'wolna' && !result.group && !result.chase && !result.course && !result.forks ? 'Pobij ten czas' : 'Jeszcze raz') : null, out.league ? h('button.btn', { onclick: () => app.show('league') }, 'Tabela ligi') : null, leg ? h('button.btn', { onclick: () => app.show('tour') }, 'Klasyfikacje') : null, shopping ? h('button.btn', { onclick: () => app.show('garage', shopping.id) }, 'Do warsztatu') : null, h('button.btn.main', { onclick: () => app.show('home') }, 'Dalej'))),
    app.demo ? h('p.note', 'Jechał komputer. Ta jazda zapisuje się tylko u użytkownika Demo.') : null,
    app.demo ? null : savedLine(app),
    app.demo ? null : tempoLine(app, out),
    filmStrip(app, out),
    coachNote(app, out),
    h('dl.stats', [['czas', clock(result.seconds), ''], ['dystans', num(ride.km, 1), 'km'], ['w górę', num(ride.up), 'm'], ['średnia moc', num(ride.avg), 'W'], ride.hr ? ['tętno', num(ride.hr), ''] : null, ['energia', num(P.kcalOf(ride, p.kg)), 'kcal'], result.passed && result.mode === 'wolna' ? ['wyprzedzeni', num(result.passed), ''] : null].filter(Boolean).map(([a, b, c]) => h('div.stat', h('dt', a), h('dd', b, c ? h('small', ` ${c}`) : null)))),
    h('div.xpbox', h('b', `Poziom ${next.level}`), h('div.meter.xp', bar), h('span.tab', `${num(next.into)} / ${num(next.need)}`), h('ul', out.xp.filter(x => x.value).map(x => h('li', `${x.label} +${num(x.value)}`)), result.coins ? h('li', `Dukaty +${num(result.coins)}`) : null)),
    wins.length ? h('div.wins', wins) : null,
    out.shots?.length ? shotsBox(out.shots) : null,
    out.postcards.length ? h('div.sec', h('h2', out.postcards.length > 1 ? 'Nowe pocztówki' : 'Nowa pocztówka'), postcards(app, out.postcards)) : null,
    h('div.cols',
      result.order?.length ? h('div.sec', h('h2', 'Kolejność na mecie'), h('table', h('tbody', result.order.map((o, i) => h(`tr${o.id === 'ja' ? '.me' : ''}`, h('td', `${i + 1}.`), h('td', o.id === 'ja' ? p.name || 'Ty' : o.name), h('td.r', i ? `+${clock(o.time - result.order[0].time)}` : clock(o.time))))))) : null,
      parts ? h('div.sec', h('h2', 'Odcinek po odcinku'), h('p', partsLine(result)), parts) : null,
      trace ? h('div.sec', h('h2', 'Moc podczas jazdy'), trace) : null));
}
/** Zaproszenie do powtórki finiszu, z miniaturą zdjęcia z mety, jeśli fotograf je zrobił. */
function filmStrip(app, out) {
  if (!out.film) return null; const shot = out.shots?.findLast(q => q.auto && q.title.startsWith('Meta'));
  return h('button.tasma', { onclick: () => app.replay(out) }, shot ? h('img', { src: shot.thumb, alt: '' }) : null, icon('kamera'), h('span', h('b', 'Powtórka finiszu'), h('small', 'Pięć ujęć, a na kresce zwolnione tempo')));
}
/** Zdjęcia z tej jazdy, od pierwszego. */
function shotsBox(list) {
  const box = h('div.sec'), draw = () => box.replaceChildren(...(list.length ? [h('h2', list.length > 1 ? 'Zdjęcia z jazdy' : 'Zdjęcie z jazdy'), photoGrid(list, (l, i) => viewer(l, i, draw))] : []));
  draw(); return box;
}
function lead(p, out) {
  const near = P.closestBadges(p, 1)[0], left = p.goal - P.ridesInWeek(p).filter(P.countsForGoal).length;
  if (out.level.level > out.levelBefore) return `Awans na poziom ${out.level.level}!`;
  if (left > 0) return `Do celu tygodnia ${left === 1 ? 'brakuje jednej jazdy' : `brakuje ${count(left, 'jazdy', 'jazd', 'jazd')}`}.`;
  return near ? `Najbliższa odznaka: ${near.badge.name}, masz już ${Math.round(near.share * 100)}%.` : 'Cel tygodnia zrobiony.';
}
/** plan: przejechane kroki treningu z celem w watach. Dają drugą linię, żeby było widać, gdzie moc uciekała. */
function powerTrace(samples, plan) {
  if (samples.length < 60) return null;
  // Punkty i podpisy osi wypadają na okrągłych minutach.
  const size = [10, 15, 20, 30, 60, 120].find(k => samples.length / k <= 60) ?? 300, goals = plan?.flatMap(s => Array(s.sec).fill(s.watts)), mark = [60, 120, 300, 600, 1200, 1800].find(k => k % size === 0 && samples.length / k <= 7) ?? 3600, pts = [];
  for (let i = 0; i + size / 2 < samples.length; i += size) { const part = samples.slice(i, i + size); const want = goals?.slice(i, i + size); pts.push({ label: clock(i), value: part.reduce((a, s) => a + s.p, 0) / part.length, ...(want?.length ? { goal: want.reduce((a, b) => a + b, 0) / want.length } : {}) }); }
  return lineChart(pts, { unit: 'W', label: 'Moc podczas jazdy', head: 'Czas', ticks: mark / size });
}
