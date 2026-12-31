// Wysyłanie jazd do Tempo, prywatnego dziennika treningów: parowanie, pakiety, kolejka, ponowienia i potwierdzenia.
// Nie zna ekranów ani pamięci przeglądarki. Dostaje je z zewnątrz, więc w aplikacji na Androida zostaje bez zmian.
// Klucz dostępu znają tylko ten plik i skrytka.js. Nie ma go w profilu, w kopii postępu, w zapisie na serwerze, w adresach ani w komunikatach.

import { RELEASE } from './util.js';

/** Stały adres. Nie da się go zmienić linkiem ani ustawieniem, bo z każdym żądaniem idzie tam klucz dostępu. */
export const BASE = 'https://tempo.nowakginekolog.pl/api/szprycha/v1/';
export const LIMIT = { packet: 16384, rows: 14400, samples: 800000 };
const WAITS = [15, 60, 300, 900]; // sekundy do kolejnej próby, potem już zawsze co kwadrans
const PARTS = ['rides', 'rpe', 'samples']; // najpierw podsumowania, na końcu duże pliki
const RATES = new Set([2, 4, 6, 8, 10]);

const TEXT = {
  kod: 'Kod ma 12 znaków, na przykład ABCD-EFGH-JK23. Nie ma w nim cyfr 0 i 1 ani liter O i I.', internet: 'Nie ma internetu. Kod nie został użyty, więc spróbuj z nim za chwilę.',
  zly: 'Tempo nie przyjęło tego kodu. Działa 10 minut i tylko raz, więc sprawdź go albo wygeneruj nowy.', limit: 'Za dużo prób z rzędu. Odczekaj kilka minut i wygeneruj w Tempo nowy kod.',
  zgubiony: 'Nie wiadomo, czy Tempo przyjęło kod, bo odpowiedź nie dotarła. Wygeneruj w Tempo nowy kod i wpisz go tutaj.', serwer: 'Tempo zgłosiło chwilowy błąd. Wygeneruj nowy kod i spróbuj ponownie.',
  osoba: 'W czasie łączenia zmienił się profil. Wybierz osobę i wpisz nowy kod.', pamiec: 'Tablet nie zapisał połączenia. Zwolnij trochę pamięci i wpisz nowy kod.',
};
export class Trouble extends Error { constructor(kind) { super(TEXT[kind] ?? TEXT.serwer); this.kind = kind; } }

// ---------- kod parowania ----------
/** Kod wpisany z myślnikami, bez nich albo ze spacjami, małymi lub dużymi literami. Null, gdy to nie kod. */
export function readCode(text) {
  const t = String(text ?? '').toUpperCase().replace(/[\s\-\u2010-\u2015\u2212_]/g, '');
  return /^[A-HJ-NP-Z2-9]{12}$/.test(t) ? t.match(/.{4}/g).join('-') : null;
}

// ---------- pakiet z jazdą ----------
/** Metryczka jazdy, utrwalana raz, gdy kończy się odliczanie. link: połączenie z Tempo, w trakcie którego jazda się zaczęła. */
export function stamp(link = null, now = Date.now()) {
  const rideId = crypto.randomUUID?.(); if (!rideId) return {};
  return { rideId, startedAt: now, timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone, offsetMin: -new Date(now).getTimezoneOffset() || 0, version: RELEASE, ...(link ? { tempo: link } : {}) };
}
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/, MODES = new Set(['wolna', 'wyscig', 'trening', 'test']);
const whole = v => Number.isInteger(v), fine = v => Number.isFinite(v) && v >= 0, flag = v => typeof v === 'boolean', beats = v => v === null || (whole(v) && v > 0 && v < 256), watts = v => whole(v) && v >= 40 && v <= 600;
const cut = (text, max) => String(text ?? '').trim().slice(0, max).replace(/[\ud800-\udbff]$/, '');
const best = sec => (v, r) => fine(v) && r.sec >= sec;
/** Co poza polami obowiązkowymi wolno wysłać i kiedy. Imię, waga, Body Battery, dukaty, medale, trasa i opór tu nie wchodzą, więc nie wychodzą z tabletu. */
const MAY = {
  hr: beats, cad: v => v === null || fine(v), np: fine, max: fine, kcal: fine, km: fine, up: fine, intensity: fine, load: fine, p5: best(5), p60: best(60), p300: best(300), p1200: best(1200),
  complete: flag, workout: v => typeof v === 'string' && v.length > 0, accuracy: v => fine(v) && v <= 1, parts: v => Array.isArray(v) && v.length > 0 && v.length <= 120 && v.every(fine), beat: beats, cut: flag,
  ftp: watts, ftpResult: watts, maxHr: beats, version: whole,
};
function segmentsOf(list) {
  if (!Array.isArray(list) || !list.length || list.length > 64) return null;
  const out = list.map(q => ({ name: cut(q.name, 60), spin: Boolean(q.spin), goal: q.goal, got: q.got, hit: q.hit, ...(q.top === undefined ? {} : { top: q.top }) }));
  return out.every(q => q.name && fine(q.goal) && fine(q.got) && fine(q.hit) && q.hit <= 1 && (q.top === undefined || beats(q.top))) ? out : null;
}
export const sizeOf = text => new TextEncoder().encode(text).length;
/** Gotowe żądanie z podsumowaniem jazdy: { body } albo { why }, gdy tej jazdy nie da się opisać zgodnie z umową. */
export function packet(profileId, r) {
  const wall = r.id - r.startedAt;
  if (!UUID.test(r.rideId ?? '') || !whole(r.startedAt) || !r.timeZone || !whole(r.offsetMin)) return { why: 'start' };
  if (!whole(r.id) || wall < 0 || wall > 1728e5 || r.sec * 1000 > wall + 2000) return { why: 'zegar' };
  const ride = { id: r.id, sec: r.sec, name: cut(r.name, 105), mode: r.mode, avg: r.avg, kj: r.kj };
  if (!whole(r.sec) || r.sec < 1 || r.sec > 172800 || !ride.name || !MODES.has(r.mode) || !fine(r.avg) || r.avg > 4000 || !whole(r.kj) || r.kj < 0) return { why: 'pola' };
  for (const [k, ok] of Object.entries(MAY)) if (r[k] !== undefined && ok(r[k], r)) ride[k] = r[k];
  ride.recovered = Boolean(r.recovered);
  const segments = segmentsOf(r.segments), text = more => JSON.stringify({ v: 1, profileId, rideId: r.rideId, startedAt: r.startedAt, timeZone: r.timeZone, offsetMin: r.offsetMin, ride: { ...ride, ...more } });
  if (segments && sizeOf(text({ segments })) <= LIMIT.packet) return { body: text({ segments }) };
  return sizeOf(text()) <= LIMIT.packet ? { body: text() } : { why: 'rozmiar' };
}
/** Pełny przebieg jazdy co sekundę: { body } albo { why }. Niczego nie skraca i nie dopisuje: gdy brakuje choć jednej sekundy, zostaje samo podsumowanie. */
export function samplesPacket(profileId, { rideId, sec }, rows) {
  if (!rows?.length) return { why: 'brak' };
  if (rows.length > LIMIT.rows) return { why: 'dlugi' };
  const list = rows.map(([t, s, p, c, h, v, y]) => [t, s, p, c, h || null, v, y]); // zero uderzeń to przerwa w pomiarze, a nie tętno
  if (list.length !== sec || !list.every((q, i) => q[0] === i + 1 && q.slice(0, 4).every(whole) && (q[4] === null || whole(q[4])) && Number.isFinite(q[5]) && Number.isFinite(q[6]))) return { why: 'luki' };
  const body = JSON.stringify({ v: 1, profileId, rideId, rows: list });
  return sizeOf(body) <= LIMIT.samples ? { body } : { why: 'dlugi' };
}
const sumOf = async text => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))), b => b.toString(16).padStart(2, '0')).join('');

// ---------- czy to nadal ta sama osoba ----------
/** Po czym poznać osobę, gdy jej profil podmieni kopia albo serwer. Sam numer nie wystarcza, bo po usunięciu wszystkich wraca do użycia. */
const proof = p => ({ created: p.created, seen: [...new Set([...p.rides.slice(0, 10), ...p.rides.slice(-30)].map(r => r.id))] });
export function samePerson(link, p) { const ids = new Set(p.rides.map(r => r.id)); return link.seen.some(id => ids.has(id)) || (link.created === p.created && (!link.seen.length || !ids.size)); }

/** Retry-After w milisekundach: liczba sekund albo data. */
function later(text) { if (!text) return 0; const ms = /^\d+$/.test(text.trim()) ? Number(text) * 1000 : new Date(text).getTime() - Date.now(); return Number.isFinite(ms) ? Math.min(864e5, Math.max(0, ms)) : 0; }
/** Czy ta pora jeszcze nie nadeszła. Przerwy trwają najwyżej dobę, więc dalsza pora oznacza, że poprawiono zegar tabletu. */
const held = at => at > Date.now() && at - Date.now() <= 864e5;
/** Przerwa po n-tej porażce, w milisekundach, z losowym rozrzutem. */
const breather = n => WAITS[Math.min(n, WAITS.length) - 1] * 1000 * (0.85 + Math.random() * 0.3);
const pause = ms => new Promise(r => setTimeout(r, ms));
const waits = e => PARTS.some(k => e.parts[k]?.s === 'czeka') && e.parts.rides.s !== 'blad';

/**
 * store: opis w skrytka.js. live: osoba otwarta w grze { id, p } albo null (także w demo). free: czy wolno teraz wysyłać, czyli czy nikt nie jedzie.
 * editing: numer jazdy, której ocenę można jeszcze zmienić. Zdarzenie 'change' oznacza nowy stan.
 * view: stan dla ekranów. state: off, ok, wait (coś czeka), busy (wysyłam), stop (trzeba sprawdzić połączenie, why mówi dlaczego).
 */
export class Tempo extends EventTarget {
  view = { state: 'off', entries: new Map(), waiting: 0, bad: [] };
  #job = null; #again = false; #eager = false; #force = false; #timer = 0; #rest = 0; #fails = 0; #last = 0; #flight = null;
  constructor({ store, net = (...a) => fetch(...a), live = () => null, free = () => true, editing = () => null, online = () => navigator.onLine !== false, gap = 1100, hold = 15000, limit = 20000 }) { super(); Object.assign(this, { store, net, live, free, editing, online, gap, hold, limit }); }

  #show(view) { this.view = { entries: new Map(), waiting: 0, bad: [], ...view }; this.dispatchEvent(new Event('change')); }
  #draw(link, list, busy = false) {
    const all = [...list.values()], waiting = all.filter(waits).length, bad = all.filter(e => PARTS.some(k => e.parts[k]?.s === 'blad')).sort((a, b) => b.id - a.id);
    this.#show({ state: link.stop ? 'stop' : busy ? 'busy' : waiting ? 'wait' : 'ok', why: link.stop ?? null, last: link.last, since: link.since, samples: link.samples, quiet: held(link.quiet), entries: list, waiting, bad });
  }
  #later(ms, eager = false) { clearTimeout(this.#timer); this.#timer = setTimeout(() => this.sync(eager), Math.min(864e5, Math.max(1000, ms))); }

  // ---------- jedno żądanie ----------
  /** Zwraca { kind }: ok, siec (brak odpowiedzi), serwer (kłopot po tamtej stronie), limit, dostep, wpis (wadliwa treść) albo cofka (przerwane przez grę). */
  async #post(path, body, token, stop, ms = this.limit) {
    const timer = setTimeout(() => stop.abort(), ms); let r, d = null;
    try {
      r = await this.net(BASE + path, { method: 'POST', mode: 'cors', credentials: 'omit', referrerPolicy: 'no-referrer', redirect: 'error', cache: 'no-store', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body, signal: stop.signal });
      const text = await r.text(); try { d = JSON.parse(text); } catch { /* strona HTML albo ucięta odpowiedź nie jest potwierdzeniem */ }
    } catch { return { kind: stop.signal.reason === 'cofka' ? 'cofka' : 'siec' }; } finally { clearTimeout(timer); }
    const { status } = r, wait = later(r.headers.get('Retry-After')), error = typeof d?.error === 'string' ? d.error.slice(0, 160) : '';
    const kind = status === 200 ? (d && typeof d === 'object' ? 'ok' : 'serwer') : status === 401 || status === 403 ? 'dostep' : status === 429 ? 'limit' : [409, 413, 415, 422].includes(status) || (status >= 400 && status < 500 && ![408, 425].includes(status) && error) ? 'wpis' : 'serwer';
    return { kind, status, wait, error, data: d };
  }

  // ---------- połączenie ----------
  /** Wymienia jednorazowy kod na klucz dostępu dla otwartej osoby. Kod nie jest nigdzie zapisywany. */
  async pair(input) {
    const code = readCode(input), me = this.live(); if (!code) throw new Trouble('kod');
    if (!me) throw new Trouble('osoba');
    if (!this.online()) throw new Trouble('internet');
    const { store } = this, before = proof(me.p), mark = store.mark(me.id), old = mark ? await store.link(mark) : null;
    // To samo powiązanie dostaje nowy klucz, a jego jazdy czekają dalej. Po podmianie profilu zaczyna się nowe.
    const profileId = mark && old?.stop !== 'profil' ? mark : crypto.randomUUID();
    const r = await this.#post('pair', JSON.stringify({ v: 1, code, profileId }), null, new AbortController());
    if (r.kind === 'siec') throw new Trouble('zgubiony');
    if (r.kind === 'limit') throw new Trouble('limit');
    if (r.kind === 'serwer') throw new Trouble(r.status === 200 ? 'zgubiony' : r.status === 400 || r.status === 410 ? 'zly' : 'serwer');
    if (r.kind !== 'ok') throw new Trouble('zly');
    const { v, profileId: same, token } = r.data; if (v !== 1 || same !== profileId || !/^[\w-]{43}$/.test(token)) throw new Trouble('zgubiony');
    const p = store.person(me.id); if (!p || !samePerson(before, p) || store.mark(me.id) !== mark) throw new Trouble('osoba');
    const now = Date.now(), keep = old && mark === profileId ? old : null;
    try {
      store.setMark(me.id, profileId);
      await store.setLink({ profileId, who: me.id, token, since: keep?.since ?? now, samples: keep?.samples ?? false, last: keep?.last ?? 0, quiet: 0, stop: null, ...proof(p) });
    } catch (e) { console.error(e); try { store.setMark(me.id, mark); } catch { /* zostaje ślad bez klucza, więc gra poprosi o ponowne połączenie */ } throw new Trouble('pamiec'); }
    if (mark && mark !== profileId) await store.drop(mark).catch(e => console.error(e));
    this.#rest = this.#fails = 0; await this.sync(true);
  }
  /** Przerywa wysyłkę i usuwa z tabletu klucz dostępu razem z kolejką. Historia jazd zostaje. Fałsz: klucz zniknie dopiero przy następnym uruchomieniu. */
  async disconnect() {
    const me = this.live(), mark = me && this.store.mark(me.id); if (!mark) return true;
    this.store.setMark(me.id, null); this.#flight?.stop.abort('cofka'); clearTimeout(this.#timer); this.#show({ state: 'off' });
    try { await this.store.drop(mark); return true; } catch (e) { console.error(e); return false; }
  }
  /** Usuwa klucze i kolejki, do których nie przyznaje się już żadna osoba z tego urządzenia. */
  async tidy() { try { await this.store.clean(); } catch (e) { console.error(e); } this.turn(); }
  async #change(fn) { const me = this.live(), mark = me && this.store.mark(me.id); if (mark) await this.store.changeLink(mark, fn); return mark; }
  /** Przebieg co sekundę. Włączenie działa od następnej jazdy, a wyłączenie zdejmuje z kolejki to, co jeszcze nie poszło. */
  async setSamples(on) {
    const mark = await this.#change(l => ({ ...l, samples: on })); if (!mark) return;
    if (!on) { if (this.#flight?.part === 'samples') this.#flight.stop.abort('cofka'); for (const e of await this.store.entries(mark)) if (e.parts.samples?.s === 'czeka') await this.store.change(mark, e.rideId, x => { delete x.parts.samples; }); }
    await this.sync();
  }
  /** Jeszcze raz ten sam pakiet, który Tempo odłożyło. */
  async retry(rideId) { const mark = await this.#change(l => l); if (mark) await this.store.change(mark, rideId, e => { for (const k of PARTS) if (e.parts[k]?.s === 'blad' && (e.body || k !== 'rides')) e.parts[k] = { ...e.parts[k], s: 'czeka', n: 0, at: 0 }; }); await this.now(); }
  /** Po odmowie dostępu: sprawdza, czy klucz znowu działa. */
  async resume() { await this.#change(l => ({ ...l, stop: l.stop === 'dostep' ? null : l.stop })); await this.now(); }
  /** Na życzenie osoby: od razu wszystko, co czeka. Szanuje tylko przerwę, o którą prosiło Tempo. */
  now() { this.#force = true; return this.sync(true); }

  // ---------- kiedy ----------
  /** Zaczyna się jazda: duży plik nie może zabierać łącza ani procesora. Dokończy się po niej. */
  hush() { if (this.#flight?.part === 'samples') this.#flight.stop.abort('cofka'); }
  /** Zmieniła się osoba. To, co szło w imieniu poprzedniej, staje i czeka, aż ona wróci. */
  turn() { if (this.#flight && this.#flight.who !== this.live()?.id) this.#flight.stop.abort('cofka'); return this.sync(true); }
  /** Tania kontrola przy zmianie ekranu i po zapisie: czy jest coś, o czym kolejka jeszcze nie wie. */
  poke() {
    const me = this.live(), mark = me && this.free() && this.store.mark(me.id); if (!mark) return;
    const { entries, waiting, state } = this.view, open = this.editing(); if (open) this.dispatchEvent(new Event('change')); // ocena mogła się właśnie pojawić
    if (state === 'off' || (waiting && state !== 'stop' && !this.#timer && !this.#job) || me.p.rides.some(r => { if (r.tempo !== mark) return false; const e = entries.get(r.rideId); return !e || (RATES.has(r.rpe) && !e.parts.rpe && r.id !== open); })) this.sync();
  }
  /** eager: coś się zmieniło (nowa jazda, powrót internetu albo karty), więc nie czekaj na koniec długiej przerwy po błędzie sieci. Między próbami i tak mija co najmniej hold. Naraz trwa jedna wysyłka. */
  sync(eager = false) {
    if (eager) this.#eager = true;
    if (this.#job) { this.#again = true; return this.#job; }
    return (this.#job = this.#run().finally(() => { this.#job = null; }));
  }
  async #run() {
    clearTimeout(this.#timer); this.#timer = 0;
    try {
      do {
        this.#again = false; const now = { eager: this.#eager, force: this.#force }; this.#eager = this.#force = false;
        const seen = await this.#look(); if (!seen || !seen.list.size) continue;
        // Druga karta z grą mogłaby wysyłać to samo, więc naraz pracuje tylko jedna.
        if (!navigator.locks) { await this.#send(seen, now); continue; }
        if (!(await navigator.locks.request('szprycha-tempo', { ifAvailable: true }, async lock => { if (lock) await this.#send(seen, now); return Boolean(lock); }))) this.#later(5000);
      } while (this.#again);
    } catch (e) { console.error(e); this.#later(60e3); }
  }

  // ---------- co jest do wysłania ----------
  /** Porównuje zapisany profil z kolejką i dopisuje do niej nowe jazdy z tego połączenia. Liczy się tylko to, co naprawdę leży w pamięci tabletu. */
  async #look() {
    const { store } = this, me = this.live(), mark = me && store.mark(me.id); if (!mark) { if (this.view.state !== 'off') this.#show({ state: 'off' }); return null; }
    if (!this.free()) return null;
    let link = await store.link(mark); if (!link || link.who !== me.id) { this.#show({ state: 'stop', why: 'brak' }); return null; }
    const p = store.person(me.id); if (!p) return null;
    if (link.stop !== 'profil') { const now = proof(p); link = !samePerson(link, p) ? await store.changeLink(mark, l => ({ ...l, stop: 'profil' })) : JSON.stringify(now) === JSON.stringify({ created: link.created, seen: link.seen }) ? link : await store.changeLink(mark, l => ({ ...l, ...now })); if (!link) return null; }
    const list = new Map((await store.entries(mark)).map(e => [e.rideId, e])), fresh = { s: 'czeka', n: 0, at: 0 }, open = this.editing();
    if (link.stop !== 'profil') for (const r of p.rides) {
      if (r.tempo !== mark || !r.rideId) continue;
      let e = list.get(r.rideId);
      if (!e) { const { body = null, why } = packet(mark, r); e = await store.add({ profileId: mark, rideId: r.rideId, id: r.id, sec: r.sec, name: cut(r.name, 105), body, parts: { rides: body ? { ...fresh } : { s: 'blad', why }, ...(body && link.samples ? { samples: { ...fresh } } : {}) } }); }
      if (e && !e.parts.rpe && RATES.has(r.rpe) && r.id !== open) e = await store.change(mark, r.rideId, x => { x.parts.rpe ??= { ...fresh, v: r.rpe }; });
      if (!e) return null; // połączenie zniknęło w innej karcie
      list.set(r.rideId, e);
    }
    this.#draw(link, list); return { me, mark, list };
  }

  // ---------- wysyłka ----------
  async #send({ me, mark }, { eager, force }) {
    const { store } = this, still = () => this.free() && this.live()?.id === me.id && store.mark(me.id) === mark;
    const link = await store.link(mark); if (!link || link.stop) return;
    const list = new Map((await store.entries(mark)).map(e => [e.rideId, e])), start = Date.now(), left = () => [...list.values()].filter(e => e.parts.rides.s !== 'blad').flatMap(e => PARTS.filter(k => e.parts[k]?.s === 'czeka').map(k => ({ e, k, q: e.parts[k] })));
    if (!left().length) return;
    if (held(link.quiet)) return this.#later(link.quiet - start); // Tempo prosiło, żeby poczekać
    if (!force && held(this.#rest)) {
      if (!eager) return this.#later(this.#rest - start);
      const soon = this.#last + this.hold - start; if (soon > 0 && soon <= this.hold) return this.#later(Math.min(soon, this.#rest - start), true);
    }
    const unready = new Set(), due = ({ e, k, q }) => !unready.has(e.rideId + k) && (k === 'rides' || e.parts.rides.s === 'ok') && (!held(q.at) || (eager && q.net) || force);
    // Najpierw to, co zawiodło najmniej razy, żeby jeden kłopotliwy wpis nie zatrzymał pozostałych.
    const order = (a, b) => a.q.n - b.q.n || PARTS.indexOf(a.k) - PARTS.indexOf(b.k) || a.e.id - b.e.id;
    const note = async (e, k, q) => { const x = await store.change(mark, e.rideId, y => { y.parts[k] = q; if (k === 'rides' && q.s === 'ok') y.body = null; }); if (x) list.set(e.rideId, x); return x; };
    for (;;) {
      const next = left().filter(due).sort(order)[0]; if (!next || !still()) break;
      const { e, k } = next; let { q } = next, body = e.body;
      this.#draw(link, list, true);
      if (k === 'rpe') body = JSON.stringify({ v: 1, profileId: mark, rideId: e.rideId, rpe: q.v });
      if (k === 'samples') {
        const rows = await store.rows(e.id); if (rows === undefined) { unready.add(e.rideId + k); await note(e, k, { ...q, at: Date.now() + 15e3 }); continue; } // próbki dopiero się zapisują
        const got = samplesPacket(mark, e, rows), sum = got.body && (await sumOf(got.body));
        if (!got.body) { await note(e, k, { s: 'pominiete', why: got.why }); continue; }
        if (q.sum && q.sum !== sum) { await note(e, k, { ...q, s: 'blad', why: 'zmiana' }); continue; }
        body = got.body; if (!q.sum) { q = { ...q, sum }; if (!(await note(e, k, q))) return; } // od pierwszej próby treść ma być zawsze ta sama
      }
      const rest = this.#last + this.gap - Date.now(); if (rest > 0) await pause(rest); // najwyżej 60 żądań na minutę
      if (!still()) break;
      const flight = this.#flight = { who: me.id, part: k, stop: new AbortController() }, r = await this.#post(k, body, link.token, flight.stop, this.limit * (k === 'samples' ? 3 : 1)); this.#flight = null; this.#last = Date.now();
      if (r.kind === 'cofka') break;
      const d = r.data;
      if (r.kind === 'ok' && d.v === 1 && d.rideId === e.rideId && d.part === k && d.accepted === true) {
        this.#fails = this.#rest = 0; link.last = Date.now();
        const saved = await note(e, k, { s: 'ok', at: link.last, ...(q.v ? { v: q.v } : {}) }); await store.changeLink(mark, l => ({ ...l, last: link.last })); if (!saved) return;
        continue;
      }
      if (r.kind === 'dostep') { const now = await store.changeLink(mark, l => (l.token === link.token ? { ...l, stop: 'dostep' } : l)); if (now) this.#draw(now, list); return; } // w innej karcie mógł już pojawić się nowy klucz
      if (r.kind === 'wpis') { if (!(await note(e, k, { ...q, s: 'blad', why: String(r.status), error: r.error }))) return; continue; }
      // Ten wpis czeka tym dłużej, im częściej zawodził. Cała kolejka odpoczywa tyle, ile było porażek z rzędu, więc kłopot z jednym wpisem nie wstrzymuje następnych.
      const n = q.n + 1, wait = r.wait ?? 0, now = Date.now(), at = now + Math.max(wait, breather(Math.max(n, ++this.#fails)));
      if (!(await note(e, k, { ...q, n, at, net: r.kind === 'siec' }))) return;
      this.#rest = now + Math.max(wait, breather(this.#fails)); if (wait || r.kind === 'limit') { link.quiet = at; await store.changeLink(mark, l => ({ ...l, quiet: at })); }
      break;
    }
    if (this.live()?.id !== me.id || store.mark(me.id) !== mark) return;
    this.#draw(link, list);
    const rest = left(); if (rest.length && this.free()) this.#later(Math.max(this.#rest, Math.min(...rest.map(x => (x.k === 'rides' || x.e.parts.rides.s === 'ok' ? x.q.at : Infinity)))) - Date.now());
  }
}
