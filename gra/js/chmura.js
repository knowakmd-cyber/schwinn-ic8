// Zapis osiągów na serwerze: rozmowa z serwerem, łączenie dwóch wersji tej samej osoby i pilnowanie, żeby nic nie zginęło.
// Nie zna ekranów ani pamięci przeglądarki. Dostaje je z zewnątrz, więc w aplikacji na Androida zostaje bez zmian.

import { countsForGoal, hash, weekKey } from './util.js';

const TEXT = {
  siec: 'Nie ma połączenia z serwerem. Osiągi czekają na tym urządzeniu i wyślą się same.', kod: 'Ten kod nie pasuje do serwera.',
  obcy: 'Pod tym adresem nie ma zapisu Szprychy.', serwer: 'Serwer zgłosił błąd. Spróbuję ponownie za jakiś czas.', rozmiar: 'Wpis jest za duży dla serwera.',
  pamiec: 'Na tym urządzeniu brakuje miejsca. Zwolnij trochę pamięci i spróbuj ponownie.',
  nowsza: 'Na serwerze jest zapis z nowszej wersji gry. Odśwież stronę.', wersja: 'Inne urządzenie właśnie coś zapisało.', brak: 'Nie ma tego na serwerze.',
};
export class Trouble extends Error { constructor(kind) { super(TEXT[kind] ?? TEXT.serwer); this.kind = kind; } }

// ---------- pakowanie ----------
const through = (data, stream) => new Response(new Blob([data]).stream().pipeThrough(stream));
/** Tekst ściśnięty do około jednej piątej i zapisany znakami, które serwer przyjmie bez przetwarzania. */
export async function pack(text) {
  const bytes = new Uint8Array(await through(text, new CompressionStream('gzip')).arrayBuffer()); let out = '';
  for (let i = 0; i < bytes.length; i += 32768) out += String.fromCharCode(...bytes.subarray(i, i + 32768));
  return btoa(out);
}
export const unpack = text => through(Uint8Array.from(atob(text), c => c.charCodeAt(0)), new DecompressionStream('gzip')).text();
const sign = text => `${text.length.toString(36)}.${hash(text)}`;
export const newUid = () => Array.from(crypto.getRandomValues(new Uint8Array(14)), b => 'abcdefghijkmnpqrstuvwxyz23456789'[b % 32]).join('');

/** Adres serwera, link z gry albo link z kodem. Null, gdy to nie adres. */
export function readLink(text) {
  const t = String(text ?? '').trim(), m = t.match(/#zapis=([^~\s]+)(?:~([a-z0-9-]+))?/i), raw = m ? m[1] : t;
  try { const u = new URL(/^[a-z]+:\/\//i.test(raw) ? raw : `https://${raw}`); return u.protocol === 'https:' && u.hostname.includes('.') ? { host: u.host, code: m?.[2] ?? null } : null; } catch { return null; }
}

// ---------- serwer ----------
export class Server {
  constructor(host, code, net) { Object.assign(this, { host, code, net }); }
  async call(method, path, body) {
    let r;
    try { r = await this.net(`https://${this.host}${path}`, { method, body, headers: { Authorization: `Bearer ${this.code}` }, cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(30000) }); } catch { throw new Trouble('siec'); }
    if (r.ok) return r;
    let d = null; try { d = await r.json(); } catch { /* to nie nasz serwer */ }
    throw new Trouble(TEXT[d?.error] ? d.error : r.status === 429 || r.status >= 500 ? 'serwer' : 'obcy');
  }
  async hello() { let d = null; try { d = await (await this.call('POST', '/polacz')).json(); } catch (e) { if (e instanceof Trouble) throw e; } if (d?.app !== 'szprycha') throw new Trouble('obcy'); return d; }
  async list() { return new Map((await (await this.call('GET', '/lista')).json()).wpisy.map(([k, v, , gone]) => [k, { v, gone: Boolean(gone) }])); }
  async get(key) { const r = await this.call('GET', `/wpis?k=${key}`); return { v: Number(r.headers.get('X-Wersja')), data: JSON.parse(await unpack(await r.text())) }; }
  async put(key, v, text) { return (await (await this.call('PUT', `/wpis?k=${key}&v=${v}`, await pack(text))).json()).v; }
  async drop(key) { await this.call('DELETE', `/wpis?k=${key}`); }
}

// ---------- łączenie dwóch wersji ----------
const isMap = v => v !== null && typeof v === 'object' && !Array.isArray(v);
const join = (a = {}, b = {}, both) => { const out = { ...b, ...a }; for (const k of Object.keys(a)) if (k in b) out[k] = both(a[k], b[k]); return out; };
const most = (a, b) => (isMap(a) && isMap(b) ? join(a, b, most) : typeof a === 'number' && typeof b === 'number' ? Math.max(a, b) : a ?? b);
const unique = (list, key) => [...new Map(list.map(x => [key(x), x])).values()];
const byDay = (a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : 0);
const mark = v => sign(JSON.stringify(v) ?? '');
/** Ile jazd liczących się do celu wypada w każdym tygodniu. */
const perWeek = rides => { const out = new Map(); for (const r of rides) if (countsForGoal(r)) { const w = weekKey(new Date(`${r.day}T12:00`)); out.set(w, (out.get(w) ?? 0) + 1); } return out; };
/** Liczniki i odciski pól z ostatniej wspólnej wersji. Dzięki nim nic się nie dubluje i widać, po której stronie coś zmieniono. */
export const baseOf = p => structuredClone({ xp: p.xp, coins: p.coins, totals: p.totals, forks: p.forks, stars: p.coach?.stars ?? 0, look: p.look, marks: Object.fromEntries(Object.entries(p).map(([k, v]) => [k, mark(v)])) });
/** Pola wyglądu, których nie było przed wyborem kobiety i mężczyzny. Dostaje je każdy starszy profil, więc same w sobie nie są zmianą. */
const NEW_LOOK = { sex: 'm', eyes: 0, glasses: true };
/** Czy wygląd jest taki sam jak w ostatniej wspólnej wersji, którą pamięta tylko odcisk. */
const sameLook = (v, sig) => mark(v) === sig || (Object.entries(NEW_LOOK).every(([k, d]) => (v[k] ?? d) === d) && mark({ skin: v.skin, hair: v.hair, tail: v.tail, beard: v.beard, design: v.design }) === sig);
/** Wygląd łączy się cecha po cesze: każda pochodzi z tego urządzenia, na którym ją zmieniono. */
function joinLook(mine, theirs, main, base) {
  if (!base?.look) { const m = base?.marks && sameLook(mine, base.marks.look), t = base?.marks && sameLook(theirs, base.marks.look); return m === t ? main : m ? theirs : mine; }
  const was = { ...NEW_LOOK, ...base.look };
  return Object.fromEntries([...new Set([...Object.keys(mine), ...Object.keys(theirs)])].map(k => { const m = mine[k] === was[k], t = theirs[k] === was[k]; return [k, m === t ? main[k] : m ? theirs[k] : mine[k]]; }));
}
/**
 * Dwa urządzenia działały osobno: jazdy i zdobycze się sumują, z rekordów zostaje lepszy. Wygląd, plan i ustawienia bierzemy stamtąd,
 * gdzie je zmieniono, a gdy zmieniono po obu stronach, z urządzenia z ostatnią jazdą. base: baseOf z chwili, gdy obie wersje były takie same.
 */
export function merge(mine, theirs, base = null) {
  const last = p => p.rides.at(-1)?.id ?? 0, [main, side] = last(mine) >= last(theirs) ? [mine, theirs] : [theirs, mine], known = new Set(main.rides.map(r => r.id)), shared = side.rides.filter(r => known.has(r.id)).length;
  const sum = (a, b, o) => (isMap(a) || isMap(b) ? Object.fromEntries([...new Set([...Object.keys(a ?? {}), ...Object.keys(b ?? {})])].map(k => [k, k === 'bestStreak' ? Math.max(a?.[k] ?? 0, b?.[k] ?? 0) : sum(a?.[k], b?.[k], o?.[k])]))
    : base ? Math.max(0, (a ?? 0) + (b ?? 0) - (o ?? 0)) : shared ? Math.max(a ?? 0, b ?? 0) : (a ?? 0) + (b ?? 0));
  const old = main.created <= side.created ? main : side, opor = [side.opor, main.opor].filter(Boolean).sort(byDay).at(-1) ?? null;
  const dropped = [...new Set([...(side.dropped ?? []), ...(main.dropped ?? [])])].slice(-60), out_ = new Set(dropped); // wpis usunięty na jednym urządzeniu nie wraca z drugiego
  const pick = k => {
    if (base?.marks) { const m = mark(mine[k]) === base.marks[k], t = mark(theirs[k]) === base.marks[k]; if (m !== t) return m ? theirs[k] : mine[k]; }
    return k in main ? main[k] : side[k];
  };
  const out = {
    ...Object.fromEntries([...new Set([...Object.keys(main), ...Object.keys(side)])].map(k => [k, pick(k)])), name: pick('name') || main.name || side.name, look: joinLook(mine.look, theirs.look, main.look, base), created: old.created, firstFtp: old.firstFtp ?? main.firstFtp ?? side.firstFtp, opor, uid: theirs.uid ?? mine.uid,
    dropped, rides: unique([...side.rides, ...main.rides], r => r.id).filter(r => !out_.has(r.id)).sort((a, b) => a.id - b.id),
    xp: sum(mine.xp, theirs.xp, base?.xp), coins: sum(mine.coins, theirs.coins, base?.coins), totals: sum(mine.totals, theirs.totals, base?.totals), forks: sum(mine.forks, theirs.forks, base?.forks),
    bests: join(main.bests, side.bests, (a, b) => (b.v > a.v ? b : a)), segments: join(main.segments, side.segments, Math.min),
    routes: join(main.routes, side.routes, (a, b) => { const top = a.best === null || (b.best !== null && b.best < a.best) ? b : a; return { ...top, count: Math.max(a.count, b.count), last: a.last > b.last ? a.last : b.last }; }),
    climbs: join(main.climbs, side.climbs, (a, b) => ({ at: { ...b.at, ...a.at }, sec: { ...b.sec, ...a.sec }, best: join(a.best, b.best, Math.min), done: join(a.done, b.done, most) })),
    badges: most(main.badges, side.badges), biomes: most(main.biomes, side.biomes), h2h: most(main.h2h, side.h2h), postcards: { ...main.postcards, ...side.postcards, ...main.postcards },
    weeksDone: { ...side.weeksDone, ...main.weeksDone }, months: { ...side.months, ...main.months }, nights: { ...side.nights, ...main.nights }, trips: { ...side.trips, ...main.trips }, team: [side.team, main.team].filter(Boolean).sort((a, b) => a.since - b.since).at(-1) ?? null, tales: most(main.tales ?? {}, side.tales ?? {}), chases: join(main.chases ?? {}, side.chases ?? {}, (a, b) => ({ n: Math.max(a.n, b.n), won: Math.max(a.won, b.won), best: Math.max(a.best, b.best) })), tasksDone: join(main.tasksDone, side.tasksDone, (a, b) => [...new Set([...a, ...b])]), pace: join(main.pace, side.pace, (a, b) => (b.t < a.t ? b : a)), form: { ...side.form, ...main.form },
    owned: [...new Set([...main.owned, ...side.owned])], trophies: [...new Set([...main.trophies, ...side.trophies])], tourNo: Math.max(main.tourNo, side.tourNo),
    tours: unique([...side.tours, ...main.tours], t => `${t.no}/${t.day}`).sort(byDay), favorites: unique([...main.favorites, ...side.favorites], f => JSON.stringify(f)).slice(0, 20),
    ftpHistory: unique([...side.ftpHistory, ...main.ftpHistory], x => `${x.day}/${x.ftp}/${x.source}`).sort(byDay), rests: unique([...side.rests, ...main.rests], x => x.day).sort(byDay).slice(-14), heart: [side.heart, main.heart].filter(Boolean).sort((a, b) => a.max - b.max).at(-1) ?? null,
    tor: { ...main.tor, ever: most(main.tor.ever, side.tor.ever), runs: Math.max(main.tor.runs, side.tor.runs), gold: Math.max(main.tor.gold, side.tor.gold) },
  };
  if (main.coach && side.coach) out.coach = { ...pick('coach'), stars: sum(mine.coach.stars, theirs.coach.stars, base?.stars) }; else out.coach = main.coach ?? side.coach;
  // Jazdy z obu urządzeń razem mogą dać cel tygodnia, którego żadne z nich nie widziało samo.
  const [a, b] = [main, side].map(p => perWeek(p.rides)); for (const [w, n] of perWeek(out.rides)) if (n >= out.goal && Math.max(a.get(w) ?? 0, b.get(w) ?? 0) < out.goal) out.weeksDone[w] = true;
  // Usunięty wpis zabiera cel, który bez niego nie jest zrobiony, także na urządzeniu, które o usunięciu jeszcze nie wiedziało.
  for (const r of [...main.rides, ...side.rides]) if (out_.has(r.id)) for (const [k, id] of [['weeksDone', weekKey(new Date(`${r.day}T12:00`))], ['months', r.day.slice(0, 7)]]) if (!(id in main[k] && id in side[k])) delete out[k][id];
  return structuredClone(out);
}

// ---------- pilnowanie zapisu ----------
const RETRY = [15, 60, 300]; // sekundy do kolejnej próby, gdy nie ma internetu
const KEEP = 10 * 60e3; // tak długo wierzymy ostatniej liście z serwera
/**
 * store: pamięć urządzenia, opis w magazyn.js. live: osoba otwarta w grze { id, p }. free: czy wolno ją teraz podmienić.
 * swap: gra dowiaduje się, że ktoś się zmienił, doszedł albo zniknął. Zdarzenie 'change' oznacza nowy stan.
 */
export class Cloud extends EventTarget {
  state = 'off'; text = ''; waiting = false; // off, busy, ok, wait (bez internetu), bad; waiting: jest coś do wysłania
  #list = null; #listed = 0; #job = null; #again = false; #fresh = false; #timer = 0; #tries = 0; #late = false;
  constructor({ store, net = (...a) => fetch(...a), live = () => null, free = () => true, swap = () => {}, delay = 2500 }) {
    super(); Object.assign(this, { store, net, live, free, swap, delay });
    this.link = store.link(); if (this.link) this.state = 'ok';
  }
  get on() { return Boolean(this.link); }
  get at() { return this.link?.at ?? 0; }
  get server() { return new Server(this.link.host, this.link.code, this.net); }
  #set(state, text = '') { this.state = state; this.text = text; this.dispatchEvent(new Event('change')); }
  #keep() { this.store.setLink(this.link); }

  /** Pierwsze urządzenie zakłada kod, kolejne muszą go podać. */
  async connect(host, code) {
    await new Server(host, code, this.net).hello();
    this.link = { host, code, at: 0, first: true, people: {}, gone: [], shots: {} }; this.#list = null; this.#keep();
    if (this.#job) await this.#job; // rozmowa z poprzednim serwerem kończy się sama
    await this.sync();
  }
  disconnect() { clearTimeout(this.#timer); this.link = this.#list = null; this.store.setLink(null); this.#set('off'); }
  /** Coś się zmieniło na tym urządzeniu. Wysyłka rusza po chwili, żeby kilka zmian poszło razem. */
  touch() { if (!this.link) return; this.waiting = true; clearTimeout(this.#timer); this.#timer = setTimeout(() => this.sync(false), this.delay); }
  /** Gra ma wolną chwilę: można wczytać to, co czekało na koniec jazdy. */
  poke() { if (this.link && (this.#late || Date.now() - this.#listed > KEEP)) this.sync(); }
  /** Usuwana osoba zniknie też z serwera, nawet jeśli teraz nie ma internetu. */
  forget(id) { const m = this.link?.people[id]; if (!m) return; this.link.gone.push(m.uid); delete this.link.people[id]; delete this.link.shots[m.uid]; this.#keep(); }
  /** Szczegóły jazdy, której nie ma na tym urządzeniu. */
  async rows(ride, id) { const uid = this.link?.people[id]?.uid; if (!uid) return null; try { return (await this.server.get(`jazda/${uid}/${ride}`)).data; } catch { return null; } }

  /** fresh: zapytaj serwer, co się zmieniło na innych urządzeniach. Naraz trwa jedna wymiana. */
  sync(fresh = true) {
    if (!this.link) return Promise.resolve();
    clearTimeout(this.#timer);
    if (fresh) this.#fresh = true;
    if (this.#job) { this.#again = true; return this.#job; }
    return (this.#job = this.#run().finally(() => { this.#job = null; }));
  }
  async #run() {
    const { link } = this; this.#set('busy');
    try {
      for (let i = 0; i < 6; i++) { this.#again = this.waiting = false; await this.#round(link); if (!this.#again) break; }
      if (link !== this.link) return;
      if (this.#again) throw new Trouble('serwer');
      link.at = Date.now(); link.first = false; this.#tries = 0; this.#keep(); this.#set('ok');
    } catch (e) {
      if (link !== this.link) return;
      this.waiting = true;
      if (!(e instanceof Trouble)) console.error(e);
      const wait = !(e instanceof Trouble) || e.kind === 'siec' || e.kind === 'serwer';
      if (wait) this.#timer = setTimeout(() => this.sync(), RETRY[Math.min(this.#tries++, RETRY.length - 1)] * 1000);
      this.#set(e.kind === 'siec' ? 'wait' : 'bad', e instanceof Trouble ? e.message : e.name === 'QuotaExceededError' ? TEXT.pamiec : TEXT.serwer);
    }
  }
  #may(id) { return this.live()?.id !== id || this.free(); }
  #mine(id) { const now = this.live(); return now?.id === id ? now.p : this.store.load(id); }
  #idOf(uid) { return Object.keys(this.link.people).find(id => this.link.people[id].uid === uid); }

  async #round(link) {
    const { server, store } = this, stop = () => { if (link !== this.link) throw new Trouble('wersja'); };
    if (this.#fresh || !this.#list || Date.now() - this.#listed > KEEP) { this.#fresh = false; this.#late = false; this.#list = await server.list(); this.#listed = Date.now(); stop(); }
    const list = this.#list;
    for (const uid of [...link.gone]) { await server.drop(`osoba/${uid}`); stop(); link.gone = link.gone.filter(q => q !== uid); const r = list.get(`osoba/${uid}`); if (r) r.gone = true; this.#keep(); }
    // Osoba usunięta z urządzenia bez wiedzy tego pliku nie zostaje w spisie.
    const here = new Set(store.people().map(x => x.id)); for (const id of Object.keys(link.people)) if (!here.has(id)) delete link.people[id];
    // Serwer założony od nowa: wszystko trafia tam jeszcze raz.
    for (const m of Object.values(link.people)) if (m.v && !list.has(`osoba/${m.uid}`)) Object.assign(m, { v: 0, sig: '', base: null });

    // Z serwera na urządzenie
    const remote = [...list].filter(([k]) => k.startsWith('osoba/'));
    for (const [key, r] of remote) {
      const uid = key.slice(6); let id = this.#idOf(uid);
      if (r.gone ? !id : id && link.people[id].v === r.v) continue;
      if (id && !this.#may(id)) { this.#late = true; continue; }
      if (r.gone) { delete link.people[id]; delete link.shots[uid]; this.#keep(); await store.remove(id); this.swap({ id, kind: 'gone' }); continue; }
      const { v, data } = await server.get(key); stop();
      if (link.gone.includes(uid)) continue; // w międzyczasie usunięta na tym urządzeniu
      if (data?.v !== 1) throw new Trouble('nowsza');
      const theirs = store.fill(data); id ??= this.#twin(uid, theirs);
      if (id && !this.#may(id)) { this.#late = true; continue; }
      this.#take(id, uid, theirs, v); r.v = v;
    }
    // Pusty profil bez imienia, założony tylko po to, żeby wejść do gry, ustępuje osobom z serwera.
    if (link.first && remote.some(([, r]) => !r.gone)) for (const { id, p } of store.people()) if (!link.people[id] && !p.name && !p.rides.length && this.#may(id)) { await store.remove(id); this.swap({ id, kind: 'gone' }); }

    // Z urządzenia na serwer: najpierw osoby, potem szczegóły jazd i zdjęcia
    for (const { id } of store.people()) { await this.#push(id, list); stop(); }
    for (const { id, p } of store.people()) {
      const uid = link.people[id]?.uid; if (!uid) continue;
      for (const ride of p.rides) {
        const key = `jazda/${uid}/${ride.id}`; if (list.has(key)) continue;
        const rows = await store.rows(ride.id); if (!rows) continue;
        await this.#once(key, JSON.stringify(rows), list); stop();
      }
      await this.#photos(id, uid, list, stop);
    }
  }
  /** Osoba z tego urządzenia, która jest tą samą osobą co na serwerze: ten sam znak, wspólna jazda albo to samo imię. */
  #twin(uid, theirs) {
    const free = this.store.people().filter(x => !this.link.people[x.id]), rides = new Set(theirs.rides.map(r => r.id)), name = p => p.name.trim().toLowerCase();
    return (free.find(x => x.p.uid === uid) ?? free.find(x => x.p.rides.some(r => rides.has(r.id))) ?? free.find(x => name(x.p) && name(x.p) === name(theirs)))?.id;
  }
  #take(id, uid, theirs, v) {
    const { store, link } = this, m = id && link.people[id], base = baseOf(theirs), fresh = !id, mine = id && this.#mine(id); let next = theirs, dirty = false;
    if (id) { dirty = sign(JSON.stringify(mine)) !== m?.sig; if (dirty) next = merge(mine, theirs, m?.base); }
    next.uid = uid; next.settings.quality = mine ? mine.settings.quality : 'auto'; // jakość obrazu zależy od urządzenia, a nie od osoby
    if (fresh) id = store.add(next); else store.put(id, next);
    link.people[id] = { uid, v, sig: dirty ? '' : sign(JSON.stringify(store.load(id))), base }; this.#keep();
    this.swap({ id, kind: fresh ? 'new' : 'changed' });
  }
  async #push(id, list) {
    const { store, link } = this, p = this.#mine(id); let m = link.people[id];
    if (!p) return;
    if (!m) {
      if (!p.uid || list.has(`osoba/${p.uid}`) || this.#idOf(p.uid)) p.uid = newUid();
      m = link.people[id] = { uid: p.uid, v: 0, sig: '', base: null }; store.put(id, p); this.#keep();
    } else if (p.uid !== m.uid) { p.uid = m.uid; store.put(id, p); }
    const text = JSON.stringify(p), sig = sign(text), base = baseOf(p), key = `osoba/${m.uid}`; if (sig === m.sig) return;
    try { m.v = await this.server.put(key, m.v, text); } catch (e) {
      if (e.kind !== 'wersja') throw e;
      // Inne urządzenie zapisało coś wcześniej. Trzeba najpierw wziąć tamtą wersję i połączyć obie.
      if (this.#may(id)) this.#again = this.#fresh = true; else this.#late = true;
      return;
    }
    m.sig = sig; m.base = base; list.set(key, { v: m.v, gone: false }); if (link === this.link) this.#keep();
  }
  /** Wpis, który nigdy się nie zmienia. Jeśli już tam jest, tym lepiej. */
  async #once(key, text, list) { try { await this.server.put(key, 0, text); } catch (e) { if (e.kind !== 'wersja' && e.kind !== 'rozmiar') throw e; } list.set(key, { v: 1, gone: false }); }
  async #photos(id, uid, list, stop) {
    const { store, link, server } = this; let here;
    try { here = await store.shots(id); } catch { return; }
    let had = new Set(link.shots[uid] ?? []); const ids = new Set(here.map(q => q.id));
    if (!here.length && had.size > 1) had = new Set(); // zniknęły wszystkie naraz, więc to strata, a nie porządki w albumie
    const note = () => { stop(); link.shots[uid] = [...had]; this.#keep(); };
    for (const q of here) {
      const key = `zdjecie/${uid}/${q.id}`, r = list.get(key);
      if (r?.gone) { await store.dropShot(q); had.delete(q.id); note(); continue; }
      if (!r) { const text = await store.shotOut(q); if (!text) continue; await this.#once(key, text, list); }
      if (!had.has(q.id)) { had.add(q.id); note(); }
    }
    for (const [key, r] of [...list]) {
      if (r.gone || !key.startsWith(`zdjecie/${uid}/`)) continue;
      const pid = Number(key.split('/')[2]); if (ids.has(pid)) continue;
      if (had.has(pid)) { await server.drop(key); r.gone = true; had.delete(pid); note(); continue; }
      const { data } = await server.get(key); stop(); await store.shotIn(id, data); had.add(pid); note();
    }
  }
}
