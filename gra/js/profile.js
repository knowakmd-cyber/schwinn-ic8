// Profil gracza: historia jazd, poziom, FTP, odznaki, zadania tygodnia, liga i garaż.
// Wszystko leży w pamięci przeglądarki na tym urządzeniu, a kopię na serwerze prowadzi chmura.js.

import { clamp, count, countsForGoal, dayKey, hash, rng, shiftWeek, weekKey } from './util.js';
import { BIOMES, Route, VERSION, specForTime, steepFor, routeKey, getRoute } from './route.js';
import { bestAverage, normalizedPower } from './ride.js';
import { ftpFromRamp, guessFtp } from './training.js';
import { DIVISIONS, HAIRS, leagueRivals, POINTS, SKINS } from './rivals.js';
import { PARTS, PART_SLOTS, START_PARTS, bikeBody, fullyBuilt, gearOf, startKit, topSlots } from './czesci.js';
import { CITIES, LANDMARKS, landmarksOf, suits } from './miasta.js';
import { conquered, noteClimb } from './gory.js';
import { boardOf, levelById, noteCourse } from './tor.js';
import { easyWay, turned } from './rozjazdy.js';
import { estimateTime } from './physics.js';
import { LEGS, RANKS, noteLeg } from './etapy.js';
import { notePace, trimPace } from './duchy.js';
import { monthsDone, noteMonth, noteNight } from './sezon.js';
import { STORIES, heard } from './ciekawostki.js';
import { chasesWon, effortById, noteChase } from './pogon.js';

const KEY = 'szprycha.profil.v1';
const PENDING = 'szprycha.wtrakcie.v1';
const WHO = 'szprycha.osoba';
const BRAKE = 'szprycha.opor.v1'; // rower jest wspólny, więc kalibracja też
/** Łączenie z zegarkiem Garmin na razie wyłączone: liczby wpisuje się ręcznie, a połączenie czeka gotowe na później. */
export const GARMIN = { on: false };
const DEMO = 'szprycha.demo.v1'; // użytkownik demo leży osobno, więc nie ma go na liście osób, w kopii postępu ani na serwerze
const TIDY = 'szprycha.porzadki.v1'; // pytanie o usunięcie starych profili pada tylko raz
const WATCH = 'szprycha.zegarek.v1'; // adres i kod pośrednika trzymamy poza profilem, żeby nie trafiły do kopii postępu

const TEMPO = 'szprycha.tempo.v1'; // losowy identyfikator połączenia z dziennikiem Tempo. Klucz dostępu leży osobno, opis w skrytka.js

// Każda osoba ma własny zapis. Pierwsza zostaje pod kluczem bez dopisku, tak jak w wersji dla jednej osoby.
let who = localStorage.getItem(WHO) ?? '1';
const at = (key, id) => (id === '1' ? key : `${key}.${id}`);
export const current = () => who;
export function choose(id) { who = id; localStorage.setItem(WHO, id); }
export const brake = () => { try { return JSON.parse(localStorage.getItem(BRAKE)); } catch { return null; } };
/** Połączenie z zegarkiem tej osoby: { url, code }. Sam kod bez adresu to połączenie dopiero zakładane. */
export function watch(draft = false, id = who) { if (!GARMIN.on) return null; try { const link = JSON.parse(localStorage.getItem(at(WATCH, id))); return link?.url || draft ? link : null; } catch { return null; } }
export function setWatch(link, id = who) { link ? localStorage.setItem(at(WATCH, id), JSON.stringify(link)) : localStorage.removeItem(at(WATCH, id)); }
/** Połączenie tej osoby z Tempo albo null. Nie jest częścią profilu, więc nie włączy go ani kopia postępu, ani serwer. */
export const tempoId = (id = who) => localStorage.getItem(at(TEMPO, id));
export function setTempoId(v, id = who) { v ? localStorage.setItem(at(TEMPO, id), v) : localStorage.removeItem(at(TEMPO, id)); }
/** Imię innej osoby, która ma już przypisany ten sam zegarek. */
export function watchTwin(url, id = who) { const all = people(), i = all.findIndex(x => x.id !== id && watch(false, x.id)?.url === url); return i < 0 ? null : nameOf(all[i].p, i); }
/** Wszystkie osoby z tego urządzenia, w kolejności dodania: [{ id, p }]. */
export function people() {
  const ids = Object.keys(localStorage).filter(k => k === KEY || k.startsWith(`${KEY}.`)).map(k => k.slice(KEY.length + 1) || '1');
  return ids.map(id => ({ id, p: load(id) })).filter(x => x.p).sort((a, b) => (a.p.created < b.p.created ? -1 : a.p.created > b.p.created ? 1 : a.id < b.id ? -1 : 1));
}
/** Zapisuje nową osobę i przełącza na nią. */
export function addPerson(p) { choose(freeId()); save(p); }
function freeId() { if (!people().length) return '1'; let t = Date.now(); while (localStorage.getItem(at(KEY, t.toString(36)))) t++; return t.toString(36); }
export const nameOf = (p, i = 0) => p.name || `Kolarz ${i + 1}`;
/** Najlepsze czasy innych osób na tej trasie, od najszybszego. */
export const othersOn = (key, others) => others.filter(o => o.p.routes[key]?.best).map(o => ({ name: o.name, best: o.p.routes[key].best, ghost: o.p.routes[key].ghost })).sort((a, b) => a.best - b.best);

export function newProfile({ name = '', kg = 80, goal = 3, jersey = 'j-czerwona', numbers = true, sex = 'm' } = {}) {
  const today = dayKey();
  return {
    v: 1, name, kg, goal, created: today,
    ftp: guessFtp(kg), ftpSource: 'szacunek', ftpDate: today, ftpHistory: [], firstFtp: null,
    xp: 0, coins: 0, rides: [], bests: {}, routes: {}, segments: {},
    totals: { km: 0, up: 0, sec: 0, flow: 0, races: 0, wins: 0, podiums: 0, photos: 0, perfect: 0, gold: { sprint: 0, podjazd: 0, zajac: 0, mlynek: 0, kontra: 0 } },
    badges: {}, weeksDone: {}, tasksDone: {}, biomes: {}, postcards: {}, favorites: [],
    league: { division: 0, week: weekKey(), season: 0, stages: {}, best: 0, last: null }, raceScale: 1, h2h: {},
    opor: null, // kalibracja pokrętła: { points: [{ r, p, c }], day }
    shape: null, // ostatni odczyt sił, opis w gotowosc.js
    rests: [], // wpisane tętna spoczynkowe z ostatnich dni: { day, v }
    heart: null, // tętno maksymalne z testu z opaską: { max, day }, opis w wysilek.js
    coach: null, // plan, stopnie i zadania od trenera, opis w trener.js
    owned: [jersey, 'r-czarny', 'k-bialy', ...START_PARTS], kit: { jersey, bike: 'r-czarny', helmet: 'k-bialy', ...startKit() },
    tour: null, tours: [], tourNo: 0, trophies: [], // wyścig wieloetapowy: bieżąca edycja, ukończone i zdobyte koszulki, opis w etapy.js
    pace: {}, form: {}, // ślady rekordów i ostatnie moce na odcinkach, opis w duchy.js
    climbs: {}, // słynne podjazdy, opis w gory.js
    forks: { runs: 0, turns: 0, hard: 0 }, // trasy z rozjazdami, opis w rozjazdy.js
    tor: { week: null, best: {}, spec: {}, ever: {}, runs: 0, gold: 0 }, // tor z przeszkodami, opis w tor.js
    months: {}, nights: {}, // zdobyte wyzwania miesiąca i jazdy sylwestrowe: { okres: dzień }, opis w sezon.js
    tales: {}, // ile historii o zabytku opowiedziała już Halina, opis w ciekawostki.js
    chases: {}, // ucieczki i pościgi: { 'rola/poziom': { n, won, best } }, opis w pogon.js
    team: null, trips: {}, // wyprawa drużyny domowej { trip, since, past } i odebrane nagrody, opis w druzyna.js
    wish: null, // część, na którą odkłada dukaty
    dropped: [], // numery usuniętych wpisów o przejazdach na innym rowerze, opis w poza.js
    look: { sex, skin: 0, hair: 1, tail: false, beard: 0, eyes: 0, glasses: true, design: 0 }, // wygląd postaci: numery z rivals.js, sex: k albo m, tail: false, true (kucyk) albo nazwa fryzury z twarz.js
    settings: { sound: true, voice: false, quality: 'auto', check: true, numbers, photos: true, strap: false },
  };
}

/** Pola dodane w nowszej wersji gry dostają wartości domyślne. */
export function fill(p) {
  const fresh = newProfile(p);
  return { ...fresh, ...p, settings: { ...fresh.settings, ...p.settings }, totals: { ...fresh.totals, ...p.totals }, look: { ...fresh.look, ...p.look }, kit: { ...fresh.kit, ...p.kit }, owned: [...new Set([...p.owned, ...START_PARTS])] };
}
export function load(id = who) {
  try { const p = JSON.parse(localStorage.getItem(at(KEY, id))); return p?.v === 1 ? { ...fill(p), opor: brake() ?? p.opor ?? null } : null; } catch { return null; }
}
/** Gdy brakuje miejsca, pierwszy ustępuje użytkownik demo. */
function write(key, text) {
  try { localStorage.setItem(key, text); } catch (e) { if (!localStorage.getItem(DEMO)) throw e; clearDemo(); localStorage.setItem(key, text); }
}
/** Potem ustępują starsze duchy tras, a na końcu kopia jazdy, ale tylko takiej, która jest już w tym zapisie. Gdy i to nie pomoże, kopia wraca i leci wyjątek. */
export function save(p) {
  if (p.demo) return saveDemo(p); // demo nigdy nie może trafić w miejsce prawdziwej osoby
  const put = () => write(at(KEY, who), JSON.stringify(p));
  try { put(); } catch {
    trimGhosts(p, 8); trimPace(p, 20);
    try { put(); } catch (full) {
      const key = at(PENDING, who), copy = localStorage.getItem(key); if (!rideOf(p, readPending())) throw full;
      localStorage.removeItem(key);
      try { put(); } catch (e) { localStorage.setItem(key, copy); throw e; }
    }
  }
  if (p.opor) localStorage.setItem(BRAKE, JSON.stringify(p.opor));
}
/** Zapisuje osobę bez przełączania na nią. Tak wchodzą dane z serwera. Kalibracja oporu ustępuje tylko nowszej. */
export function put(id, p) {
  const put = () => write(at(KEY, id), JSON.stringify(p)), now = brake();
  try { put(); } catch { trimGhosts(p, 8); trimPace(p, 20); put(); }
  if (p.opor && (!now || p.opor.day > now.day)) localStorage.setItem(BRAKE, JSON.stringify(p.opor));
}
export function add(p) { const id = freeId(); put(id, p); return id; }

// ---------- użytkownik demo ----------
export function loadDemo() { try { const p = JSON.parse(localStorage.getItem(DEMO)); return p?.v === 1 && p.demo ? fill(p) : null; } catch { return null; } }
export function saveDemo(p) { trimGhosts(p, 8); trimPace(p, 20); try { localStorage.setItem(DEMO, JSON.stringify(p)); } catch { clearDemo(); } }
export function clearDemo() { localStorage.removeItem(DEMO); }

export const tidied = () => localStorage.getItem(TIDY) !== null;
export function setTidied() { try { localStorage.setItem(TIDY, '1'); } catch { /* najwyżej zapyta jeszcze raz */ } }
/** Usuwa osobę razem z zapisanymi szczegółami jej jazd. */
export function erase(id = who) {
  const ids = [...(load(id)?.rides ?? []).map(r => r.id), ...queue.filter(x => x.who === id).map(x => x.at)];
  for (const key of [KEY, PENDING, WATCH, TEMPO]) localStorage.removeItem(at(key, id));
  queue = queue.filter(x => x.who !== id); // numer osoby może wrócić do użycia, a czekające jazdy nie mogą przejść na kogoś innego
  return Promise.all([run('readwrite', s => { for (const i of ids) s.delete(i); }), run('readwrite', s => s.delete(IDBKeyRange.bound(`${id}/`, `${id}/~`)), WAIT)].map(q => q.catch(() => {})));
}

/** Kopia trwającej jazdy, na wypadek zamknięcia przeglądarki. Pamięta porę, żeby odzyskana jazda trafiła do właściwego dnia. */
export const keepPending = (result, now = Date.now()) => { try { const { samples, ...rest } = result; localStorage.setItem(at(PENDING, who), `${JSON.stringify({ ...rest, at: now }).slice(0, -1)},"samples":${asText(samples)}}`); } catch { /* brak miejsca nie może przerwać jazdy */ } };
/** Próbki tej samej jazdy tylko się dopisują, więc zapis co pół minuty nie szarpie obrazem nawet po dwóch godzinach. */
let memo = null;
function asText(list) {
  if (memo?.list !== list || memo.n > list.length) memo = { list, n: 0, text: '' };
  for (; memo.n < list.length; memo.n++) memo.text += (memo.n ? ',' : '') + JSON.stringify(list[memo.n]);
  return `[${memo.text}]`;
}
export function clearPending() { memo = null; localStorage.removeItem(at(PENDING, who)); }
/** Odczyt nie usuwa kopii. Znika dopiero wtedy, gdy jej jazda jest zapisana w profilu. */
export function readPending() {
  try { const r = JSON.parse(localStorage.getItem(at(PENDING, who))); return r?.samples?.length >= 120 ? r : null; } catch { return null; }
}
/** Jazda z historii, z której pochodzi ta kopia. Starsze jazdy nie mają własnego znaku, więc tam decyduje pora: kopia mogła powstać przed końcem jazdy, a jedna osoba nie jedzie dwa razy naraz. */
export const rideOf = (p, copy) => (copy && p.rides.find(r => (copy.rideId && r.rideId) ? r.rideId === copy.rideId : r.mode === copy.mode && r.route === copy.routeKey && copy.at <= r.id && copy.at > r.id - r.sec * 1000)) || null;

/** Kolarz razem z rowerem, tak jak liczy go physics.js. kit: części do porównania, domyślnie te zamontowane. */
export const bodyOf = (p, kit = p.kit) => bikeBody(p.kg, kit);
export const wkgOf = p => p.ftp / p.kg;

// ---------- poziom gracza ----------
export const xpForLevel = level => 200 + 300 * level;
export function levelOf(xp) {
  let level = 1, left = xp;
  while (left >= xpForLevel(level)) { left -= xpForLevel(level); level++; }
  return { level, into: Math.floor(left), need: xpForLevel(level) };
}
export const biomeOpen = (p, id) => levelOf(p.xp).level >= BIOMES[id].level;
/** Dostępne miejsca, a z podanym terenem tylko te, w których taki teren jest. W mieście nie ma wielkich gór. */
export const openBiomes = (p, kind = null) => Object.keys(BIOMES).filter(id => biomeOpen(p, id) && (!kind || suits(id, kind)));
/** Ile pocztówek z miasta jest w albumie i ile wszystkich. */
export const cardsOf = (p, city) => { const all = landmarksOf(city); return { have: all.filter(q => p.postcards[q.id]).length, all: all.length }; };

// ---------- garaż ----------
export const SHOP = [
  { id: 'j-czerwona', slot: 'jersey', name: 'Czerwona', color: 0xe02f3c, price: 0, level: 1 },
  { id: 'j-zolta', slot: 'jersey', name: 'Żółta', color: 0xffc21a, price: 60, level: 1 },
  { id: 'j-blekit', slot: 'jersey', name: 'Błękitna', color: 0x2e9be6, price: 60, level: 1 },
  { id: 'j-zielen', slot: 'jersey', name: 'Leśna', color: 0x1f8a4c, price: 90, level: 2 },
  { id: 'j-fiolet', slot: 'jersey', name: 'Fioletowa', color: 0x7d4be0, price: 140, level: 4 },
  { id: 'j-biala', slot: 'jersey', name: 'Śnieżna', color: 0xf5f5f0, price: 200, level: 6 },
  { id: 'j-czarna', slot: 'jersey', name: 'Nocna', color: 0x23272b, price: 280, level: 8 },
  { id: 'j-zloto', slot: 'jersey', name: 'Złota', color: 0xe0a100, price: 600, level: 12 },
  { id: 'j-kozica', slot: 'jersey', name: 'Od Haliny', color: 0x0f8f86, price: 0, level: 1, stars: 15 },
  { id: 'j-lider', slot: 'jersey', name: 'Lidera wyścigu', color: RANKS.lider.color, price: 0, level: 1, trophy: 'lider' },
  { id: 'j-sprinter', slot: 'jersey', name: 'Sprintera', color: RANKS.sprint.color, price: 0, level: 1, trophy: 'sprint' },
  { id: 'j-goral', slot: 'jersey', name: 'Górala, w grochy', color: RANKS.gory.color, price: 0, level: 1, trophy: 'gory', design: 4 },
  { id: 'j-sylwester', slot: 'jersey', name: 'Sylwestrowa', color: 0x16265c, price: 0, level: 1, trophy: 'sylwester', design: 5, from: 'za jazdę sylwestrową' },
  { id: 'j-morze', slot: 'jersey', name: 'Marynarska', color: 0x1d3f7a, price: 0, level: 1, trophy: 'morze', design: 0, from: 'za wyprawę drużyny nad morze' },
  { id: 'j-pory', slot: 'jersey', name: 'Czterech pór roku', color: 0x7a2352, price: 0, level: 1, months: 6 },
  { id: 'j-rok', slot: 'jersey', name: 'Całoroczna', color: 0xf5f3ea, price: 0, level: 1, months: 12, design: 5 },
  { id: 'r-czarny', slot: 'bike', name: 'Węgiel', color: 0x2a2d30, price: 0, level: 1 },
  { id: 'r-czerwony', slot: 'bike', name: 'Iskra', color: 0xc8202f, price: 120, level: 2 },
  { id: 'r-turkus', slot: 'bike', name: 'Zimorodek', color: 0x12b5a6, price: 180, level: 3 },
  { id: 'r-zolty', slot: 'bike', name: 'Szerszeń', color: 0xffb800, price: 240, level: 5 },
  { id: 'r-bialy', slot: 'bike', name: 'Biały kruk', color: 0xf2f2ee, price: 360, level: 9 },
  { id: 'r-roz', slot: 'bike', name: 'Malina', color: 0xff4f8b, price: 500, level: 11 },
  { id: 'r-kozica', slot: 'bike', name: 'Górska mięta', color: 0x6fe0c0, price: 0, level: 1, stars: 30 },
  { id: 'r-kwartal', slot: 'bike', name: 'Zorza', color: 0x6a3fc4, price: 0, level: 1, months: 3 },
  { id: 'k-bialy', slot: 'helmet', name: 'Biały', color: 0xf4f4f0, price: 0, level: 1 },
  { id: 'k-czarny', slot: 'helmet', name: 'Czarny', color: 0x222528, price: 50, level: 1 },
  { id: 'k-zolty', slot: 'helmet', name: 'Żółty', color: 0xffc21a, price: 80, level: 3 },
  { id: 'k-turkus', slot: 'helmet', name: 'Turkusowy', color: 0x12b5a6, price: 120, level: 5 },
  { id: 'k-zloty', slot: 'helmet', name: 'Złoty', color: 0xd99a00, price: 400, level: 10 },
  { id: 'k-kozica', slot: 'helmet', name: 'Kozica', color: 0xb8793f, price: 0, level: 1, stars: 5 },
  { id: 'k-miesiac', slot: 'helmet', name: 'Pierwszego miesiąca', color: 0xe8662a, price: 0, level: 1, months: 1 },
  ...PARTS,
];
export const shopItem = id => SHOP.find(i => i.id === id);
/** Nazwa z rodzajem części, bo samo „Czarny powlekany” nie mówi, że chodzi o łańcuch. */
export const fullName = i => { const s = PART_SLOTS.find(q => q.id === i.slot); return !s ? i.name : `${s.name} ${s.id === 'naped' || i.full ? i.name : i.name[0].toLowerCase() + i.name.slice(1)}`; };
/** Średnia liczba dukatów z ostatnich jazd. Na początku zgaduje. */
const perRide = p => { const last = p.rides.map(r => r.coins).filter(v => v > 0).slice(-5); return last.length ? Math.max(5, last.reduce((a, b) => a + b, 0) / last.length) : 30; };
/** Ile brakuje do tej rzeczy i ile to mniej więcej jazd. */
export const lacking = (p, item) => { const left = Math.max(0, item.price - p.coins); return { item, left, rides: Math.ceil(left / perRide(p)) }; };
/** Rzecz, na którą ktoś zbiera dukaty, albo null. */
export const wishOf = p => { const item = p.wish && !p.owned.includes(p.wish) ? shopItem(p.wish) : null; return item ? lacking(p, item) : null; };
/** Części w zasięgu: jest na nie poziom i dukaty. */
const affordable = p => PARTS.filter(i => !i.full && !p.owned.includes(i.id) && i.price <= p.coins && i.level <= levelOf(p.xp).level);
/** Niektórych rzeczy nie da się kupić, dostaje się je za gwiazdki od trenera albo za wygraną klasyfikację wyścigu. */
export const earned = (p, item) => p.demo || (!item.stars || (p.coach?.stars ?? 0) >= item.stars) && (!item.trophy || p.trophies.includes(item.trophy)) && (!item.months || monthsDone(p) >= item.months) && (!item.full || fullyBuilt(p.owned));
/** Fryzura, którą widać. W jeździe kolarza ogląda się od tyłu, więc kobieta ma długie włosy, dopóki ktoś sam nie wybierze krótkich (look.short). */
export const hairOf = look => look.tail || (look.sex === 'k' && !look.short ? 'luzne' : false);
export function kitColors(p) {
  const { sex, skin, hair, beard, eyes, glasses } = p.look, tail = hairOf(p.look), woman = sex === 'k', { color, design = p.look.design } = shopItem(p.kit.jersey);
  // Dodatki są białe, a na jasnych koszulkach ciemne, żeby wzór było widać.
  const accent = ['j-biala', 'j-zolta', 'j-zloto', 'j-lider', 'j-rok'].includes(p.kit.jersey) ? 0x23303b : 0xffffff;
  const body = { sex, skin: SKINS[skin], hair: HAIRS[hair], tail, beard: woman ? 0 : beard, eyes, glasses, design, accent, girth: clamp(1 + (p.kg - (woman ? 63 : 74)) * 0.004, 0.93, 1.12) };
  return { color, bike: shopItem(p.kit.bike).color, helmet: shopItem(p.kit.helmet).color, body, gear: gearOf(p.kit) };
}
export function buyOrWear(p, id) {
  const item = shopItem(id);
  if (!p.owned.includes(id)) {
    if (levelOf(p.xp).level < item.level || p.coins < item.price || !earned(p, item)) return false;
    p.coins -= item.price;
    p.owned.push(id);
  }
  p.kit[item.slot] = id;
  if (p.wish === id) p.wish = null;
  return true;
}

// ---------- seria tygodni ----------
/** Tygodnie z rzędu z osiągniętym celem. Jeden słabszy tydzień na sześć nie przerywa serii. */
export function streak(p, now = new Date()) {
  const current = weekKey(now);
  let n = p.weeksDone[current] ? 1 : 0, sinceGap = 99;
  let week = shiftWeek(current, -1);
  for (let i = 0; i < 520; i++) {
    if (p.weeksDone[week]) { n++; sinceGap++; }
    else {
      if (sinceGap < 5 || !p.weeksDone[shiftWeek(week, -1)]) break;
      sinceGap = 0;
    }
    week = shiftWeek(week, -1);
  }
  return n;
}
export const ridesInWeek = (p, week = weekKey()) => p.rides.filter(r => weekKey(new Date(`${r.day}T12:00`)) === week);
export { countsForGoal };

// ---------- kalendarz ----------
const sumUp = rides => ({ n: rides.length, sec: rides.reduce((a, r) => a + r.sec, 0), km: rides.reduce((a, r) => a + r.km, 0), up: rides.reduce((a, r) => a + r.up, 0) });
/** Pełne tygodnie, które obejmują miesiąc RRRR-MM, z jazdami każdego dnia i sumami. */
export function calendarMonth(p, month) {
  const [y, m] = month.split('-').map(Number), byDay = new Map(), weeks = [];
  for (const r of p.rides) byDay.set(r.day, [...(byDay.get(r.day) ?? []), r]);
  let key = weekKey(new Date(y, m - 1, 1, 12));
  do {
    const [a, b, c] = key.split('-').map(Number);
    const days = Array.from({ length: 7 }, (_, i) => { const day = dayKey(new Date(a, b - 1, c + i, 12)), rides = byDay.get(day) ?? []; return { day, inMonth: day.startsWith(month), rides, ...sumUp(rides) }; });
    const all = days.flatMap(d => d.rides);
    weeks.push({ key, days, ...sumUp(all), toward: all.filter(countsForGoal).length, done: Boolean(p.weeksDone[key]) });
    key = shiftWeek(key, 1);
  } while (key.slice(0, 7) <= month);
  return { month, weeks, total: sumUp(p.rides.filter(r => r.day.startsWith(month))) };
}

// ---------- zadania tygodnia ----------
const TASKS = [
  { id: 'czas', name: n => `Jedź łącznie ${n} minut`, unit: 'min', value: rs => rs.reduce((a, r) => a + r.sec / 60, 0), target: p => round(p.goal * 28, 10) },
  { id: 'gory', name: n => `Zbierz ${n} metrów w górę`, unit: 'm', value: rs => rs.reduce((a, r) => a + r.up, 0), target: p => round(p.goal * 65 * clamp(p.ftp / p.kg / 2, 0.7, 1.6), 25) },
  { id: 'sprinty', name: n => `Zdobądź ${n} medale za sprinty`, unit: '', value: rs => rs.reduce((a, r) => a + (r.medals?.sprint ?? 0), 0), target: () => 3 },
  { id: 'zajac', name: n => `Dogoń zająca ${n} razy`, unit: '', value: rs => rs.reduce((a, r) => a + (r.medals?.zajac ?? 0), 0), target: () => 3 },
  { id: 'nowe', name: n => `Odkryj ${n} nowe trasy`, unit: '', value: rs => rs.filter(r => r.newRoute).length, target: () => 2 },
  { id: 'wyscig', name: () => 'Ukończ wyścig', unit: '', value: rs => rs.filter(r => r.mode === 'wyscig' && r.place).length, target: () => 1 },
  { id: 'rytm', name: n => `Jedź ${n} minut w rytmie ×3`, unit: 'min', value: rs => rs.reduce((a, r) => a + (r.flow ?? 0) / 60, 0), target: p => p.goal * 5 },
  { id: 'trening', name: () => 'Zrób jeden trening', unit: '', value: rs => rs.filter(r => r.mode === 'trening' && r.accuracy !== undefined).length, target: () => 1 },
];
const round = (v, to) => Math.max(to, Math.round(v / to) * to);
export function weeklyTasks(p, week = weekKey()) {
  const rides = ridesInWeek(p, week);
  return rng(hash(`zadania/${week}`)).shuffle(TASKS).slice(0, 3).map(t => {
    const target = t.target(p), value = Math.min(target, t.value(rides));
    return { id: t.id, name: t.name(target), unit: t.unit, target, value, done: value >= target };
  });
}

// ---------- odznaki ----------
export const TIERS = ['I', 'II', 'III', 'IV', 'V', 'VI'];
export const BADGES = [
  { id: 'dystans', icon: 'droga', name: 'Kilometry', unit: 'km', note: n => `Przejedź łącznie ${n} km`, tiers: [25, 100, 300, 1000, 2500, 5000], value: p => p.totals.km },
  { id: 'wspinacz', icon: 'gora', name: 'Zdobywca szczytów', unit: 'm', note: n => `Zbierz ${n} m w górę`, tiers: [200, 1000, 2499, 4806, 8849, 20000], names: ['Górka', 'Pasmo', 'Rysy', 'Mont Blanc', 'Everest', 'Stratosfera'], value: p => p.totals.up },
  { id: 'przelecze', icon: 'szczyt', name: 'Łowca przełęczy', unit: '', note: n => `Zdobądź ${count(n, 'słynny podjazd', 'słynne podjazdy', 'słynnych podjazdów')} w dowolnej skali`, tiers: [1, 3, 5, 8], value: conquered },
  { id: 'jazdy', icon: 'kolo', name: 'Stały bywalec', unit: '', note: n => `Ukończ ${count(n, 'jazdę', 'jazdy', 'jazd')} po co najmniej 8 minut`, tiers: [1, 5, 15, 40, 100, 250], value: p => p.rides.filter(countsForGoal).length },
  { id: 'seria', icon: 'plomien', name: 'Seria tygodni', unit: 'tyg.', note: n => `Osiągnij cel tygodnia przez ${count(n, 'tydzień', 'tygodnie', 'tygodni')} z rzędu`, tiers: [1, 2, 4, 8, 16, 32], value: p => Math.max(streak(p), p.totals.bestStreak ?? 0) },
  { id: 'dluga', icon: 'zegar', name: 'Długa jazda', unit: 'min', note: n => `Jedź ${n} minut bez kończenia`, tiers: [20, 30, 45, 60, 90, 120], value: p => Math.max(0, ...p.rides.map(r => r.sec / 60)) },
  { id: 'odkrywca', icon: 'mapa', name: 'Odkrywca', unit: '', note: n => `Ukończ ${count(n, 'trasę', 'różne trasy', 'różnych tras')}`, tiers: [1, 5, 15, 40, 80, 150], value: p => Object.values(p.routes).filter(r => r.count > 0).length },
  { id: 'krainy', icon: 'kompas', name: 'Przez krainy', unit: '', note: n => `Ukończ trasę w ${n} krainach lub miastach`, tiers: [2, 3, 5, 8, 12], value: p => Object.keys(p.biomes).length },
  { id: 'pocztowki', icon: 'pocztowka', name: 'Pozdrowienia z trasy', unit: '', note: n => `Zbierz ${count(n, 'pocztówkę', 'pocztówki', 'pocztówek')} z miast`, tiers: [1, 6, 12, 18, 24], value: p => Object.keys(p.postcards).length },
  { id: 'sprinter', icon: 'blyskawica', name: 'Szybka noga', unit: '', note: n => `Zdobądź ${count(n, 'złoty medal', 'złote medale', 'złotych medali')} za sprint`, tiers: [1, 5, 15, 40, 100], value: p => p.totals.gold.sprint },
  { id: 'goral', icon: 'szczyt', name: 'Złoto na szczycie', unit: '', note: n => `Zdobądź ${count(n, 'złoty medal', 'złote medale', 'złotych medali')} za podjazd`, tiers: [1, 5, 15, 40, 100], value: p => p.totals.gold.podjazd },
  { id: 'duchy', icon: 'duch', name: 'Pogromca duchów', unit: '', note: n => `Pokonaj ducha na sprincie lub podjeździe ${count(n, 'raz', 'razy', 'razy')}`, tiers: [1, 10, 30, 80, 200], value: p => p.totals.ghosts ?? 0 },
  { id: 'zajac', icon: 'zajac', name: 'Szybciej niż zając', unit: '', note: n => `Zdobądź złoto w pogoni za zającem ${count(n, 'raz', 'razy', 'razy')}`, tiers: [1, 5, 15, 40, 100], value: p => p.totals.gold.zajac },
  { id: 'mlynek', icon: 'obrot', name: 'Młynek', unit: '', note: n => `Zdobądź złoto w młynku ${count(n, 'raz', 'razy', 'razy')}`, tiers: [1, 5, 15, 40, 100], value: p => p.totals.gold.mlynek },
  { id: 'bruk', icon: 'bruk', name: 'Kocie łby', unit: '', note: n => `Zdobądź złoto na bruku, szutrze lub śniegu ${count(n, 'raz', 'razy', 'razy')}`, tiers: [1, 5, 15, 40, 100], value: p => p.totals.gold.bruk ?? 0 },
  { id: 'radar', icon: 'radar', name: 'Fotka z radaru', unit: '', note: n => `Zdobądź złoto przy radarze ${count(n, 'raz', 'razy', 'razy')}`, tiers: [1, 5, 15, 40, 100], value: p => p.totals.gold.radar ?? 0 },
  { id: 'rytm', icon: 'fala', name: 'W rytmie', unit: 'min', note: n => `Jedź łącznie ${n} minut z mnożnikiem ×3`, tiers: [5, 30, 120, 400, 1000], value: p => p.totals.flow / 60 },
  { id: 'grupa', icon: 'grupa', name: 'W dobrym towarzystwie', unit: 'min', note: n => `Jedź łącznie ${n} minut w grupie`, tiers: [10, 60, 180, 500, 1200], value: p => (p.totals.pack ?? 0) / 60 },
  { id: 'ucieczki', icon: 'blyskawica', name: 'Uciekaj i goń', unit: '', note: n => `Wygraj ${count(n, 'ucieczkę lub pościg', 'ucieczki lub pościgi', 'ucieczek lub pościgów')}`, tiers: [1, 5, 15, 40, 100], value: chasesWon },
  { id: 'wyscigi', icon: 'flaga', name: 'Numer startowy', unit: '', note: n => `Ukończ ${count(n, 'wyścig', 'wyścigi', 'wyścigów')}`, tiers: [1, 5, 15, 40, 100], value: p => p.totals.races },
  { id: 'etapy', icon: 'kalendarz', name: 'Etapowiec', unit: '', note: n => `Ukończ ${count(n, 'wyścig wieloetapowy', 'wyścigi wieloetapowe', 'wyścigów wieloetapowych')}`, tiers: [1, 2, 4, 8], value: p => p.tours.length },
  { id: 'podium', icon: 'podium', name: 'Podium', unit: '', note: n => `Stań na podium ${count(n, 'raz', 'razy', 'razy')}`, tiers: [1, 3, 10, 25, 60], value: p => p.totals.podiums },
  { id: 'wygrane', icon: 'puchar', name: 'Zwycięstwa', unit: '', note: n => `Wygraj ${count(n, 'wyścig', 'wyścigi', 'wyścigów')}`, tiers: [1, 3, 10, 25, 60], value: p => p.totals.wins },
  { id: 'liga', icon: 'schody', name: 'Coraz wyżej', unit: '', note: n => `Awansuj do ${DIVISIONS[n].replace('Liga', 'Ligi').replace(/a$/, 'ej')}`, tiers: [1, 2, 3, 4, 5], value: p => p.league.best },
  { id: 'moc', icon: 'strzalka', name: 'Mocniej niż na starcie', unit: '%', note: n => `Podnieś FTP o ${n}% od pierwszego testu`, tiers: [3, 7, 12, 20, 35], value: p => (p.firstFtp ? (p.ftp / p.firstFtp - 1) * 100 : 0) },
  { id: 'celnie', icon: 'tarcza', name: 'W punkt', unit: '', note: n => `Zrób ${count(n, 'trening', 'treningi', 'treningów')} z trafieniem 90% lub lepszym`, tiers: [1, 5, 15, 40], value: p => p.totals.perfect },
  { id: 'rozdroza', icon: 'rozjazd', name: 'Rozdroża', unit: '', note: n => `Wybierz drogę na ${count(n, 'rozjeździe', 'rozjazdach', 'rozjazdach')}`, tiers: [3, 12, 40, 100], value: p => p.forks.turns },
  { id: 'podgore', icon: 'szczyt', name: 'Zawsze pod górę', unit: '', note: n => `Wybierz trudniejszą drogę ${count(n, 'raz', 'razy', 'razy')}`, tiers: [2, 8, 25, 60], value: p => p.forks.hard },
  { id: 'tor', icon: 'stozek', name: 'Zwinność', unit: '', note: n => `Ukończ tor z przeszkodami ${count(n, 'raz', 'razy', 'razy')}`, tiers: [1, 3, 8, 20], value: p => p.tor.runs },
  { id: 'tormistrz', icon: 'podium', name: 'Mistrz toru', unit: '', note: n => `Zdobądź złoto na torze tygodnia ${count(n, 'raz', 'razy', 'razy')}`, tiers: [1, 3, 8, 20], value: p => p.tor.gold },
  { id: 'fotki', icon: 'aparat', name: 'Album z podróży', unit: '', note: n => `Zbierz ${count(n, 'zdjęcie', 'zdjęcia', 'zdjęć')} z trasy`, tiers: [1, 10, 30, 80, 200], value: p => p.totals.photos },
  { id: 'mistrz', icon: 'gwiazda', name: 'Pełne ulepszenie', unit: '', note: n => `Miej najlepszą część w ${n} z ${PART_SLOTS.length} miejsc roweru`, tiers: [1, 3, 5, 8], value: p => topSlots(p.owned).length },
  { id: 'miesiace', icon: 'kalendarz', name: 'Cały rok na rowerze', unit: '', note: n => `Zdobądź ${count(n, 'wyzwanie miesiąca', 'wyzwania miesiąca', 'wyzwań miesiąca')}`, tiers: [1, 3, 6, 12, 24], value: monthsDone },
  { id: 'mechanik', icon: 'klucz', name: 'Mechanik', unit: '', note: n => `Zdobądź ${count(n, 'część', 'części', 'części')} do roweru w warsztacie`, tiers: [1, 4, 8, 14, 21], value: p => PARTS.filter(i => i.price && p.owned.includes(i.id)).length },
];
export function badgeState(p, b) {
  const have = p.badges[b.id]?.tier ?? 0, value = b.value(p);
  const next = b.tiers[have], prev = have ? b.tiers[have - 1] : 0;
  return { badge: b, tier: have, value, next: next ?? null, share: next ? clamp((value - prev) / (next - prev), 0, 1) : 1, title: b.names?.[Math.max(0, have - 1)] ?? b.name };
}
/** Odznaki najbliżej zdobycia. */
export const closestBadges = (p, n) => BADGES.map(b => badgeState(p, b)).filter(s => s.next !== null).sort((a, b) => b.share - a.share).slice(0, n);

export function awardBadges(p, day = dayKey()) {
  const fresh = [];
  for (const b of BADGES) {
    const value = b.value(p) + 1e-6;
    let tier = p.badges[b.id]?.tier ?? 0;
    while (tier < b.tiers.length && value >= b.tiers[tier]) {
      tier++;
      fresh.push({ badge: b, tier, title: b.names?.[tier - 1] ?? b.name });
    }
    if (tier) p.badges[b.id] = { tier, day: p.badges[b.id]?.tier === tier ? p.badges[b.id].day : day };
  }
  return fresh;
}

// ---------- trasy ----------
export function makeSpec(p, { seed, kind, biome, minutes }) {
  return specForTime({ seed, kind, biome, minutes, ftp: p.ftp, body: bodyOf(p), wkg: wkgOf(p) });
}
/** Z kilku tras po mieście wybiera tę, na której jest najwięcej brakujących pocztówek, a potem nieznanych historii. */
export function cityRoute(p, city, minutes = 25) {
  const n = p.rides.length, fresh = spec => [...new Set(getRoute(spec).sights.map(q => q.type))].filter(id => LANDMARKS[id]).reduce((a, id) => a + (p.postcards[id] ? 0 : 1) + (STORIES[id].length - heard(p, id)) * 0.05, 0);
  return [0, 1, 2, 3].map(i => makeSpec(p, { seed: `m${n.toString(36)}${i}${Object.keys(p.postcards).length}`, kind: 'plaska', biome: city, minutes })).map(spec => ({ spec, n: fresh(spec) })).sort((a, b) => b.n - a.n)[0].spec;
}
/** Codziennie inna trasa, ta sama przez cały dzień. */
export function routeOfDay(p, now = new Date()) {
  const day = dayKey(now), r = rng(hash(`dzien/${day}`));
  const key = p.daily?.day === day ? p.daily.spec : null;
  if (key) return key;
  const kind = r.pick(['wyprawa', 'pagorki', 'scianki', 'wyprawa', 'gory', 'serpentyny', 'plaska']);
  const spec = makeSpec(p, { seed: `d${day.replaceAll('-', '')}`, kind, biome: r.pick(openBiomes(p, kind)), minutes: r.pick([20, 25, 30]) });
  p.daily = { day, spec };
  return spec;
}

// ---------- liga ----------
export const STAGES = [
  { name: 'Etap płaski', kind: 'plaska', minutes: 10 },
  { name: 'Etap pagórkowaty', kind: 'pagorki', minutes: 14 },
  { name: 'Etap królewski', kind: 'gory', minutes: 18 },
];
export function stageSpec(p, i) {
  const { week, division } = p.league;
  const saved = p.league.specs?.[i];
  if (saved) return saved;
  const r = rng(hash(`etap/${week}/${division}/${i}`));
  const spec = specForTime({ seed: `l${week.replaceAll('-', '')}${i}`, kind: STAGES[i].kind, biome: r.pick(openBiomes(p, STAGES[i].kind)), minutes: STAGES[i].minutes, ftp: p.ftp, body: bodyOf(p), wkg: wkgOf(p), effort: 0.98 });
  (p.league.specs ??= {})[i] = spec;
  return spec;
}
export function leagueTable(p) {
  const rows = [{ id: 'ja', name: p.name || 'Ty', points: 0, me: true }, ...leagueRivals(p.league.division, p.league.season).map(r => ({ id: r.id, name: r.name, color: r.color, points: 0 }))];
  for (const order of Object.values(p.league.stages)) {
    order.forEach((id, i) => { const row = rows.find(x => x.id === id); if (row) row.points += POINTS[i] ?? 0; });
  }
  return rows.sort((a, b) => b.points - a.points || (a.me ? -1 : b.me ? 1 : a.name.localeCompare(b.name, 'pl')));
}
/** Krainy, w których droga może się rozjechać. Nad morzem jedna z dróg wpadałaby do wody, a w mieście stałyby na niej domy. */
export const forkBiomes = p => openBiomes(p).filter(b => b !== 'wybrzeze' && !BIOMES[b].city);
/** Trasa na ucieczkę albo pościg: trwa tyle, ile obiecuje poziom, przy mocy z tego poziomu. */
export function chaseSpec(p, level, seed) {
  const { pct, minutes } = effortById(level), kind = hash(`pogon/${seed}`) % 2 ? 'pagorki' : 'plaska', open = openBiomes(p, kind);
  return specForTime({ seed, kind, biome: open[hash(seed) % open.length], minutes, ftp: p.ftp, body: bodyOf(p), wkg: wkgOf(p), effort: pct });
}
/** Trasa z rozjazdami, która niezależnie od wyborów trwa mniej więcej tyle minut. */
export function forkSpec(p, { seed, biome, minutes, turns }) {
  const base = { seed: `${seed}.${easyWay(seed, turns)}`, kind: 'rozjazdy', biome, steep: steepFor(wkgOf(p)), v: VERSION }, body = bodyOf(p); let km = (minutes / (turns + 0.8)) * 0.42;
  for (let i = 0; i < 3; i++) {
    const easy = { ...base, km }; let hard = easy; for (let no = 1; no <= turns; no++) hard = turned(hard, no, hard.seed.split('.')[1][no - 1] === 'L' ? 'R' : 'L');
    const [a, b] = [easy, hard].map(q => estimateTime(new Route(q), p.ftp * 0.72, body) / 60); km *= clamp((minutes * 2) / (a + b), 0.4, 2.2);
  }
  return { ...base, km: Math.round(km * 20) / 20 };
}
/** Trasa toru z przeszkodami. Układa się raz na tydzień, więc rekordy można porównywać. */
export function courseSpec(p, id, now = new Date()) {
  const b = boardOf(p, now), open = openBiomes(p, 'plaska'), { road } = levelById(id), n = Number(b.week.replace(/\D/g, ''));
  return (b.spec[id] ??= makeSpec(p, { seed: `tor${n}${id}`, kind: 'plaska', biome: open[(n + road) % open.length], minutes: road }));
}
/** Trasa etapu wyścigu wieloetapowego. Raz wylosowana zostaje, nawet gdy FTP się zmieni. */
export function tourSpec(p, i) {
  const t = p.tour, leg = LEGS[i];
  if (t.specs[i]) return t.specs[i];
  const r = rng(hash(`etapy/${t.no}/${t.start}/${i}`)), open = leg.city ? CITIES : openBiomes(p, leg.kind).filter(b => !CITIES.includes(b)), last = t.specs[i - 1]?.biome, fresh = open.filter(b => b !== last);
  return (t.specs[i] = specForTime({ seed: `e${t.no}${i}${t.start.replaceAll('-', '')}`, kind: leg.kind, biome: r.pick(fresh.length ? fresh : open), minutes: leg.minutes, ftp: p.ftp, body: bodyOf(p), wkg: wkgOf(p), effort: 0.95 }));
}
/** Zamyka zakończony tydzień ligi: awans, spadek albo przerwa bez konsekwencji. */
export function rollLeague(p, now = new Date()) {
  const week = weekKey(now), L = p.league;
  if (L.week === week) return null;
  let news = null;
  if (Object.keys(L.stages).length) {
    // Nieprzejechane etapy rozgrywają się bez Ciebie.
    for (let i = 0; i < STAGES.length; i++) {
      if (!L.stages[i]) L.stages[i] = [...rng(hash(`wynik/${L.week}/${i}`)).shuffle(leagueRivals(L.division, L.season).map(r => r.id)), 'ja'];
    }
    const table = leagueTable(p), place = table.findIndex(r => r.me) + 1;
    let move = 0;
    if (place <= 3 && L.division < DIVISIONS.length - 1) move = 1;
    else if (place >= 9 && L.division > 0) move = -1;
    news = { place, move, from: L.division, to: L.division + move };
    L.division += move;
    L.best = Math.max(L.best, L.division);
    L.season++;
    L.last = news;
    if (place <= 3) p.coins += [60, 40, 25][place - 1];
  }
  Object.assign(L, { week, stages: {}, specs: {} });
  return news;
}

// ---------- zakończenie jazdy ----------
const BEST_WINDOWS = [5, 60, 300, 1200];

/** Dopisuje jazdę do profilu i zwraca wszystko, co warto świętować. coach(ride, out, xp) ocenia jazdę tuż przed podliczeniem punktów. */
export function finishRide(p, result, now = new Date(), coach = null) {
  const day = dayKey(now), week = weekKey(now);
  const levelBefore = levelOf(p.xp).level, openBefore = openBiomes(p), coinsBefore = p.coins, inReach = affordable(p);
  const xp = [{ label: 'Jazda', value: result.xp }];
  const out = { result, records: [], news: [], postcards: [], xp };
  const { samples } = result;

  const avg = samples.length ? samples.reduce((a, s) => a + s.p, 0) / samples.length : 0;
  const np = normalizedPower(samples);
  const intensity = np / p.ftp;
  const load = (samples.length / 3600) * intensity * intensity * 100;
  const beats = samples.filter(s => s.h > 40);
  const hr = beats.length > samples.length * 0.5 ? beats.reduce((a, s) => a + s.h, 0) / beats.length : null;

  const known = p.routes[result.routeKey];
  const newRoute = result.complete && !result.climb && !result.course && !result.forks && !known?.count;
  const medals = {};
  for (const m of result.medals) {
    if (m.medal > 0) medals[m.type] = (medals[m.type] ?? 0) + 1;
    if (m.medal === 3) p.totals.gold[m.type] = (p.totals.gold[m.type] ?? 0) + 1;
  }
  const ride = {
    id: now.getTime(), day, mode: result.mode, route: result.routeKey, name: result.title ?? result.routeName, biome: result.biome,
    sec: samples.length, km: result.meters / 1000, up: result.climbed, kj: Math.round(result.kj), kcal: Math.round(burned(result.kj, samples.length, p.kg)), avg: Math.round(avg), np: Math.round(np), max: result.maxPower,
    hr: hr && Math.round(hr), eff: hr ? np / hr : null, intensity, load, flow: result.flowBest, place: result.place, medals, newRoute, complete: result.complete,
  };
  if (result.body) ride.body = result.body; // Body Battery tuż przed jazdą
  // Metryczka z chwili startu, opis w tempo.js: własny znak jazdy, prawdziwy początek, strefa czasowa i wydanie gry.
  for (const k of ['rideId', 'startedAt', 'timeZone', 'offsetMin', 'version', 'tempo']) if (result[k] !== undefined) ride[k] = result[k];
  ride.ftp = p.ftp; // ta wartość dała intensywność i obciążenie, zanim jazda mogła ją zmienić
  if (result.reason === 'zapis') ride.recovered = true; // odtworzona z kopii, więc może jej brakować ostatnich sekund
  if (result.tempo && result.parts?.length) ride.segments = result.parts; // odcinki idą do dziennika, a w samej grze starcza z nich procent
  // Dla trenera: który trening, czy był przycięty, średnia kadencja i siła drugiej połowy względem pierwszej.
  if (result.workout) ride.workout = result.workout;
  if (result.eased) ride.eased = true;
  if (result.softened) ride.softened = true;
  const turning = samples.filter(s => s.c > 0), half = Math.floor(samples.length / 2), mean = list => list.reduce((a, s) => a + s.p, 0) / Math.max(1, list.length);
  if (turning.length) ride.cad = Math.round(turning.reduce((a, s) => a + s.c, 0) / turning.length);
  if (half > 300) ride.split = Math.round((mean(samples.slice(half)) / Math.max(1, mean(samples.slice(0, half)))) * 100) / 100;
  out.ride = ride;

  // Rekordy mocy
  for (const w of BEST_WINDOWS) {
    const v = Math.round(bestAverage(samples, w));
    ride[`p${w}`] = v;
    if (v > (p.bests[w]?.v ?? 0)) {
      if (p.bests[w]) out.records.push({ kind: 'moc', window: w, value: v, before: p.bests[w].v });
      p.bests[w] = { v, day };
    }
  }

  // Słynny podjazd ma własny zapis, bo jedzie się go też na raty
  if (result.climb) {
    const c = out.climb = noteClimb(p, result.climb, result, now);
    ride.climb = { id: c.info.id, scale: c.scale, share: Math.round(c.share * 100) };
    if (c.total) {
      p.coins += c.coins; xp.push({ label: `Szczyt: ${c.info.name}`, value: c.xp });
      if (c.before !== null && c.total < c.before) out.records.push({ kind: 'trasa', name: `${c.info.name} ${c.scale}%`, value: c.total, before: c.before });
    }
  }
  // Tor z przeszkodami liczy się na punkty, a nie na czas
  if (result.course && result.complete) {
    const c = out.course = noteCourse(p, result.course, now);
    ride.course = { level: c.level, score: c.score, medal: c.medal }; xp.push({ label: 'Tor ukończony', value: 60 + 40 * c.medal });
  }
  // Droga z rozjazdami za każdym razem jest inna, więc nie ma na niej rekordów
  if (result.forks) {
    const { turns, hard } = result.forks; ride.forks = { turns, hard }; p.forks.turns += turns; p.forks.hard += hard;
    if (result.complete) { p.forks.runs++; p.biomes[result.biome] = (p.biomes[result.biome] ?? 0) + 1; xp.push({ label: 'Trasa ukończona', value: 80 }); }
    if (turns) xp.push({ label: 'Wybrane drogi', value: turns * 15 + hard * 25 });
  }
  // Rekordy trasy i podjazdów
  if (result.complete && !result.climb && !result.course && !result.forks) {
    const time = result.seconds;
    const entry = known ?? { name: result.routeName, count: 0, best: null };
    if (!result.group && !result.chase && (entry.best === null || time < entry.best)) {
      if (entry.best !== null) out.records.push({ kind: 'trasa', name: result.routeName, value: time, before: entry.best });
      entry.best = time; entry.day = day;
      entry.ghost = ghostOf(samples);
    }
    entry.count++; entry.last = day;
    p.routes[result.routeKey] = entry;
    p.biomes[result.biome] = (p.biomes[result.biome] ?? 0) + 1;
    trimGhosts(p);
    xp.push({ label: 'Trasa ukończona', value: 80 });
    if (newRoute) xp.push({ label: 'Nowa trasa', value: 100 });
  }
  for (const m of result.medals) {
    if (result.group || result.chase || result.forks || (m.type !== 'podjazd' && m.type !== 'sprint')) continue;
    const key = `${result.routeKey}#${m.s0}`, before = p.segments[key];
    if (before && m.time < before) out.records.push({ kind: 'odcinek', name: m.name, value: m.time, before });
    if (!before || m.time < before) p.segments[key] = Math.round(m.time * 10) / 10;
    if (result.mode === 'wolna') notePace(p, result.routeKey, m, !before || m.time < before, day);
  }

  // Pocztówki: każdy zabytek minięty po raz pierwszy trafia do albumu, także gdy jazda skończyła się przed metą.
  out.postcards = (result.sights ?? []).filter(id => LANDMARKS[id] && !p.postcards[id]);
  if (out.postcards.length) {
    for (const id of out.postcards) p.postcards[id] = day;
    xp.push({ label: out.postcards.length > 1 ? 'Nowe pocztówki' : 'Nowa pocztówka', value: out.postcards.length * 40 });
    p.coins += out.postcards.length * 5;
    for (const city of new Set(out.postcards.map(id => LANDMARKS[id].city))) {
      const { have, all } = cardsOf(p, city), { name } = BIOMES[city];
      if (have === all) { xp.push({ label: `Wszystkie pocztówki: ${name}`, value: 200 }); p.coins += 40; out.news.push({ kind: 'komplet', name }); }
    }
  }

  // Sumy
  const t = p.totals;
  t.km += ride.km; t.up += ride.up; t.sec += ride.sec; t.flow += result.flowBest;
  p.coins += result.coins;
  t.ghosts = (t.ghosts ?? 0) + (result.beaten ?? 0);

  // Grupa: osobne punkty za wspólne minuty
  if (result.group) {
    const { leader, along, bonus } = result.group;
    ride.group = { leader, min: Math.round(along / 60), bonus }; t.pack = (t.pack ?? 0) + along;
    if (along >= 60) xp.push({ label: `W grupie ${Math.round(along / 60)} min`, value: Math.round(along / 20) });
  }

  // Trening
  if (result.accuracy !== null && result.reason === 'trening') {
    ride.accuracy = result.accuracy;
    if (result.parts?.length) ride.parts = result.parts.map(q => Math.round((q.got / q.goal) * 100)); // ile procent celu wyszło w kolejnych seriach
    if (result.miss && result.accuracy < 0.7) ride.miss = result.miss;
    out.stars = result.accuracy >= 0.9 ? 3 : result.accuracy >= 0.75 ? 2 : 1;
    if (out.stars === 3) t.perfect++;
    xp.push({ label: `Trening ukończony, trafienie ${Math.round(result.accuracy * 100)}%`, value: 60 * out.stars });
  }

  // FTP: z testu albo z długiego mocnego odcinka
  // Test przerwany w połowie mógłby mocno zaniżyć FTP, dlatego liczy się tylko wtedy, gdy je podnosi.
  const tested = result.mode === 'test' && result.rampMinute > 60 ? ftpFromRamp(result.rampMinute) : 0;
  if (tested && (result.reason === 'test' || tested > p.ftp)) { setFtp(p, out, tested, 'test', day); ride.ftpResult = p.ftp; }
  else {
    if (result.mode === 'test') ride.cut = true;
    const hint = Math.round(Math.max(ride.p1200 * 0.93, ride.p300 * 0.8));
    if (hint > p.ftp * 1.01) setFtp(p, out, hint, p.ftpSource === 'szacunek' ? 'szacunek' : 'jazda', day);
  }

  // Wyścig
  if (result.mode === 'wyscig' && result.place) {
    t.races++;
    if (result.place === 1) t.wins++;
    if (result.place <= 3) t.podiums++;
    xp.push({ label: `Wyścig, ${result.place}. miejsce`, value: [200, 160, 130][result.place - 1] ?? 90 });
    p.coins += [30, 20, 12][result.place - 1] ?? 5;
    const mine = result.order.findIndex(o => o.id === 'ja');
    result.order.forEach((o, i) => {
      if (o.id === 'ja') return;
      const h = (p.h2h[o.id] ??= [0, 0]);
      h[i > mine ? 0 : 1]++;
    });
    // Stawka lekko dopasowuje się do wyników, żeby wyścigi zostały wyrównane.
    const middle = (result.order.length + 1) / 2;
    p.raceScale = clamp(p.raceScale + clamp((middle - 1 - result.place) * 0.008, -0.03, 0.025), 0.75, 1.25);
    if (result.stage !== undefined && p.league.week === result.week) {
      const ids = result.order.map(o => o.id), old = p.league.stages[result.stage];
      if (!old || ids.indexOf('ja') < old.indexOf('ja')) p.league.stages[result.stage] = ids;
      out.league = leagueTable(p);
    }
    if (result.tour) {
      const e = out.tour = noteLeg(p, result.tour, result, now);
      if (e) { ride.tour = { no: e.no, leg: e.leg }; p.coins += e.coins; xp.push({ label: e.over ? 'Wyścig wieloetapowy ukończony' : `Etap ${e.leg + 1} z ${LEGS.length}`, value: e.xp }); }
    }
  }

  p.rides.push(ride);
  if (result.fest && result.complete) { out.night = noteNight(p, result.fest.year, day); if (out.night.first) { xp.push({ label: 'Jazda sylwestrowa', value: out.night.xp }); p.coins += out.night.coins; } }
  if (result.chase && result.complete) { const c = out.chase = noteChase(p, result.chase); ride.chase = { role: c.role, level: c.level, won: c.won }; if (c.xp) xp.push({ label: c.role === 'ucieczka' ? 'Ucieczka' : 'Pościg', value: c.xp }); p.coins += c.coins; }
  milestones(p, day, out, xp, now);

  coach?.(ride, out, xp);

  p.xp += xp.reduce((a, x) => a + x.value, 0);
  out.badges = awardBadges(p);
  p.xp += out.badges.length * 50;
  if (out.badges.length) xp.push({ label: out.badges.length > 1 ? 'Nowe odznaki' : 'Nowa odznaka', value: out.badges.length * 50 });
  p.coins += out.badges.length * 10;
  out.levelBefore = levelBefore;
  out.level = levelOf(p.xp);
  out.unlocked = openBiomes(p).filter(id => !openBefore.includes(id));
  out.newItems = SHOP.filter(i => !i.stars && !i.trophy && !i.months && i.level > levelBefore && i.level <= out.level.level);
  ride.coins = p.coins - coinsBefore;
  if (result.saved > 0) { ride.saved = result.saved; t.saved = (t.saved ?? 0) + result.saved; }
  out.wish = wishOf(p);
  out.reach = affordable(p).filter(i => !inReach.includes(i)).sort((a, b) => b.price - a.price)[0] ?? null; // najlepsza część, na którą od teraz wystarcza
  return out;
}

/** Zadania tygodnia, wyzwanie miesiąca i cel tygodnia, które domknęła jazda z tego dnia. Zwraca, co doszło, żeby pomyłkę we wpisie ręcznym dało się cofnąć. */
export function milestones(p, day, out, xp, now = new Date()) {
  const week = weekKey(new Date(`${day}T12:00`)), got = [], done = (p.tasksDone[week] ??= []);
  const give = (goal, label, news) => { got.push(goal); xp.push({ label, value: goal.xp }); p.coins += goal.coins; out.news.push(news); };
  for (const task of weeklyTasks(p, week)) if (task.done && !done.includes(task.id)) { done.push(task.id); give({ kind: 'zadanie', id: task.id, xp: 120, coins: 25 }, `Zadanie: ${task.name}`, { kind: 'zadanie', name: task.name }); }
  const month = noteMonth(p, day);
  if (month) give({ kind: 'miesiac', id: month.month, xp: month.xp, coins: month.coins }, 'Wyzwanie miesiąca', { kind: 'miesiac', ...month, gifts: SHOP.filter(i => i.months === month.n) });
  if (!p.weeksDone[week] && ridesInWeek(p, week).filter(countsForGoal).length >= p.goal) {
    p.weeksDone[week] = true;
    const n = streak(p, now), best = p.totals.bestStreak ?? 0; p.totals.bestStreak = Math.max(best, n);
    give({ kind: 'cel', id: week, xp: 150, coins: 40, best }, 'Cel tygodnia', { kind: 'cel', weeks: n });
  }
  return got;
}

export function setFtp(p, out, ftp, source, day = dayKey()) {
  const before = p.ftp, first = p.ftpSource === 'szacunek';
  p.ftp = clamp(Math.round(ftp), 40, 600);
  p.ftpDate = day;
  p.ftpSource = source;
  if (source !== 'szacunek') {
    p.firstFtp ??= p.ftp;
    p.ftpHistory.push({ day, ftp: p.ftp, source });
  }
  if (out) out.ftp = { before, after: p.ftp, source, first };
}

/** Pozycja co 5 sekund: tyle wystarczy, żeby ścigać się z własnym rekordem. */
function ghostOf(samples) {
  const out = [0];
  let next = 5;
  for (const s of samples) if (s.t >= next) { out.push(Math.round(s.s)); next += 5; }
  return out;
}
function trimGhosts(p, keep = 60) {
  const list = Object.values(p.routes).filter(r => r.ghost).sort((a, b) => (a.last < b.last ? 1 : -1));
  for (const r of list.slice(keep)) delete r.ghost;
}

export const routeFor = spec => getRoute(spec);
export { routeKey };

// ---------- próbki jazd (IndexedDB), do eksportu ----------
const db = name => new Promise((ok, fail) => {
  const q = indexedDB.open(name, 1);
  q.onupgradeneeded = () => q.result.createObjectStore('jazdy');
  q.onsuccess = () => ok(q.result);
  q.onerror = () => fail(q.error);
});
const run = async (mode, fn, name = 'szprycha') => {
  const d = await db(name);
  return new Promise((ok, fail) => {
    const tx = d.transaction('jazdy', mode), q = fn(tx.objectStore('jazdy'));
    tx.oncomplete = () => { d.close(); ok(q?.result); };
    tx.onerror = tx.onabort = () => { d.close(); fail(tx.error); };
  });
};
let saving = Promise.resolve();
export function saveSamples(id, samples) { const job = run('readwrite', s => s.put(samples.map(x => [x.t, Math.round(x.s), x.p, x.c, x.h, Math.round(x.v * 100) / 100, Math.round(x.y * 10) / 10]), id)); saving = Promise.allSettled([saving, job]); return job; }
/** Spełnia się, gdy skończą się rozpoczęte zapisy próbek, udane albo nie. */
export const samplesSaved = () => saving;
export const loadSamples = id => run('readonly', s => s.get(id));

// ---------- jazdy, na które zabrakło miejsca w profilu ----------
// Profile leżą w localStorage, gdzie cała strona ma około 5 MB. IndexedDB ma osobny, dużo większy limit, więc kolejka jazd czeka tam.
const WAIT = 'szprycha-czeka';
let queue = []; // [{ who, at, text }], at: pora końca, czyli przyszły numer jazdy
/** Wczytuje kolejkę przy starcie, żeby wybór osoby nie musiał na nią czekać. */
export const loadQueue = () => run('readonly', s => s.getAll(), WAIT).then(list => { queue = [...queue, ...list.filter(x => !queue.some(q => q.who === x.who && q.at === x.at))]; });
/** Dopisuje jazdę do kolejki. Obietnica spełnia się dopiero wtedy, gdy jazda jest zapisana. */
export async function park(copy, id = who) {
  const item = { who: id, at: copy.at, text: JSON.stringify(copy) };
  await run('readwrite', s => s.put(item, `${id}/${copy.at}`), WAIT); queue = [...queue.filter(x => x.who !== id || x.at !== copy.at), item];
}
/** Czekające jazdy tej osoby, od najstarszej. */
export const waiting = (id = who) => queue.filter(x => x.who === id).sort((a, b) => a.at - b.at).map(x => JSON.parse(x.text));
/** Czy ta jazda jeszcze czeka w kolejce razem ze swoimi próbkami. */
export const parked = ride => queue.some(x => x.at === ride);
/** Po udanym zapisie profilu zwalnia z kolejki jazdy, które już w nim są. Najpierw zapisują się próbki, a jeśli się nie uda, jazda czeka dalej. */
export async function unpark(p, id = who) {
  for (const x of queue.filter(q => q.who === id && p.rides.some(r => r.id === q.at))) try {
    await saveSamples(x.at, JSON.parse(x.text).samples); await run('readwrite', s => s.delete(`${id}/${x.at}`), WAIT); queue = queue.filter(q => q !== x);
  } catch (e) { console.error(e); }
}

// ---------- kopia postępu: wszystkie osoby naraz, na nowy tablet albo do przyszłej aplikacji ----------
/** Połączeń z zegarkami celowo tu nie ma, bo zawierają kod dostępu. */
/** now: bieżąca osoba prosto z gry, bo przy braku miejsca zapis w przeglądarce może być starszy. */
export async function backup(now = null) {
  const all = people().map(x => (now && x.id === who ? { ...x, p: now } : x)), rows = {};
  for (const { p } of all) for (const r of p.rides) { const s = await loadSamples(r.id).catch(() => null); if (s) rows[r.id] = s; }
  return { v: 2, app: 'szprycha', made: new Date().toISOString(), brake: brake(), people: all.map(x => x.p), rows };
}
/** Czyta kopię wszystkich osób albo starszą, z jedną osobą. id: kto z tego urządzenia to ta sama osoba. Null, gdy to nie kopia. */
export function readBackup(data) {
  const fine = p => p?.v === 1 && Array.isArray(p.rides), full = data?.v === 2, list = full ? data.people : [data];
  if (!Array.isArray(list) || !list.length || !list.every(fine)) return null;
  const here = people(), twin = p => here.find(x => (p.name && x.p.name === p.name && x.p.created === p.created) || x.p.rides.some(r => p.rides.some(q => q.id === r.id)));
  return { brake: (full ? data.brake : data.opor) ?? null, rows: (full && data.rows) || {}, people: list.map((p, i) => { const t = twin(p); return { p, name: nameOf(p, i), id: t?.id ?? null, here: t?.p.rides.length ?? 0 }; }) };
}
/** Wczytuje osoby z kopii. over: zastąp też te, które już tu są. Zwraca pierwszą wczytaną osobę i próbki jazd do dopisania. */
export function restore(b, over = false) {
  const was = who, rows = []; let first = null;
  try {
    for (const { p, id } of b.people) {
      if (id && !over) continue;
      choose(id ?? freeId()); save({ ...p, opor: brake() ?? b.brake ?? p.opor ?? null }); first ??= who;
      for (const r of p.rides) if (Array.isArray(b.rows[r.id])) rows.push([r.id, b.rows[r.id]]);
    }
  } catch (e) { choose(was); throw e; }
  choose(first ?? was);
  return { first, rows };
}
export async function putRows(rows) { for (const [id, list] of rows) await run('readwrite', s => s.put(list, id)).catch(() => {}); }

/** Spalone kilokalorie według wzoru ACSM na jazdę na rowerze stacjonarnym: 10,8 ml tlenu na wat i 7 ml na kilogram ciała w każdej minucie, po 5 kcal z litra. */
export const burned = (kj, sec, kg) => ((kj / 0.06) * 10.8 + (sec / 60) * 7 * kg) * 0.005;
/** Kalorie jazdy. Starsze jazdy nie mają ich w zapisie, więc liczą się z dzisiejszą wagą. */
export const kcalOf = (ride, kg) => ride.kcal ?? Math.round(burned(ride.kj, ride.sec, kg));

/** Plik TCX: przyjmują go m.in. Strava i Garmin Connect. */
export function toTcx(ride, rows, kg) {
  const start = ride.id - ride.sec * 1000;
  const iso = t => new Date(start + t * 1000).toISOString();
  const points = rows.map(([t, s, p, c, h, v, y]) =>
    `<Trackpoint><Time>${iso(t)}</Time><AltitudeMeters>${y}</AltitudeMeters><DistanceMeters>${s}</DistanceMeters>` +
    (h ? `<HeartRateBpm><Value>${h}</Value></HeartRateBpm>` : '') +
    `<Cadence>${Math.min(c, 254)}</Cadence><Extensions><ns3:TPX><ns3:Speed>${v}</ns3:Speed><ns3:Watts>${p}</ns3:Watts></ns3:TPX></Extensions></Trackpoint>`).join('');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<TrainingCenterDatabase xmlns="http://www.garmin.com/xmlschemas/TrainingCenterDatabase/v2" xmlns:ns3="http://www.garmin.com/xmlschemas/ActivityExtension/v2">` +
    `<Activities><Activity Sport="Biking"><Id>${iso(0)}</Id><Lap StartTime="${iso(0)}"><TotalTimeSeconds>${ride.sec}</TotalTimeSeconds><DistanceMeters>${Math.round(ride.km * 1000)}</DistanceMeters>` +
    `<Calories>${kcalOf(ride, kg)}</Calories><Intensity>Active</Intensity><TriggerMethod>Manual</TriggerMethod><Track>${points}</Track></Lap></Activity></Activities></TrainingCenterDatabase>`;
}
