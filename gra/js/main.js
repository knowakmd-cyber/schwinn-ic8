// Spina wszystko: pętlę obrazu, rower, ekrany, jazdę i zapis postępu.

import { Bike } from '../../bike.js';
import { Strap, radioTrouble } from './opaska.js';
import { Stage } from './stage.js';
import { Hud } from './hud.js';
import { Ride } from './ride.js';
import { DemoRider, demoCrew, demoProfile, withTimes } from './demo.js';
import { audio } from './audio.js';
import { Route, getRoute } from './route.js';
import { climbById, climbSpec, reached } from './gory.js';
import { pacers } from './duchy.js';
import { levelById } from './tor.js';
import { LEGS, RANKS, formOn, legOpen, standings, wearers } from './etapy.js';
import { nightRide, nightSpec } from './sezon.js';
import { chaseTitle } from './pogon.js';
import { tale } from './ciekawostki.js';
import { Trek, claim, join, noteRide, teamState } from './druzyna.js';
import { noteRank } from './ranking.js';
import { leagueRivals, lineup, rivalById } from './rivals.js';
import { rampTest, workoutById, workoutSeconds } from './training.js';
import { Resistance } from './opor.js';
import { current, fit, mayAdd } from './gotowosc.js';
import { fetchShape } from './zegarek.js';
import { clamp, count, dayKey, num } from './util.js';
import { h, icon, topWindow, watchWindows } from './ui.js';
import { RideCoach, debrief } from './trener.js';
import { prepareHeads } from './trenerka.js';
import * as portraits from './portret.js';
import { halina, spare } from './halina.js';
import { Recorder, Replay } from './powtorka.js';
import { Photographer, describe, develop, photos, placeOf } from './zdjecia.js';
import { Cloud, readLink } from './chmura.js';
import { store } from './magazyn.js';
import { Tempo, stamp } from './tempo.js';
import { vault } from './skrytka.js';
import { dropOutside, noteOutside } from './poza.js';
import * as P from './profile.js';
import * as S from './screens.js';

const $ = id => document.getElementById(id);
const pause = ms => new Promise(r => setTimeout(r, ms));
const bike = new Bike(), strap = new Strap();
/** Co ile sekund bije serce na tabliczce. Zaokrąglone, żeby rytm nie zacinał się przy każdym pomiarze. */
const takt = rate => (60 / (Math.round(clamp(rate, 40, 220) / 5) * 5)).toFixed(2);
const OFF = { state: 'off', text: 'Połącz rower' };
/** Zapis na serwerze. Dane z innych urządzeń wchodzą do gry tylko na spokojnych ekranach, nigdy w czasie jazdy. */
const cloud = new Cloud({
  store, live: () => { const p = app.demo ? app.real : app.p; return p ? { id: P.current(), p } : null; },
  free: () => !app.ride && !app.demo && !topWindow() && ['home', 'people', 'settings', 'welcome', 'cloud', 'ranking'].includes(app.screen), swap: x => app.swap(x),
});
/** Dziennik Tempo. Wysyła tylko jazdy otwartej osoby i tylko wtedy, gdy nikt nie jedzie. Oceny wysiłku pilnuje, dopóki na podsumowaniu można ją zmienić. */
const tempo = new Tempo({
  store: vault, live: () => (app.demo || !app.p ? null : { id: P.current(), p: app.p }), free: () => !app.ride && !app.starting,
  editing: () => (app.report ?? (app.screen === 'summary' ? app.args[0] : null))?.ride.id ?? null,
});
let veilTimer = 0;
/** Zasłona na czas budowania świata. Po zniknięciu jest wyłączana, żeby nie obciążała obrazu. */
function veil(on) {
  clearTimeout(veilTimer);
  $('veil').classList.toggle('off', !on);
  if (on) $('veil').hidden = false; else veilTimer = setTimeout(() => { $('veil').hidden = true; }, 400);
}

const app = {
  p: null, stage: null, ride: null, demo: null, audio, strap, cloud, tempo,
  link: OFF, bikeLink: OFF, held: false, covered: false, inner: false, last: null, movedAt: Date.now(), day: dayKey(),

  /** Zwraca, czy postęp naprawdę się zapisał. */
  save() {
    this.applySettings();
    if (this.demo) { P.saveDemo(this.p); return true; }
    try { P.save(this.p); this.full = false; cloud.touch(); P.unpark(this.p); tempo.poke(); return true; } catch (e) {
      console.error(e);
      if (this.full) return false;
      this.full = true; // jedno ostrzeżenie wystarczy
      S.dialog('Brakuje miejsca na zapis', h('p', 'Przeglądarka nie może zapisać postępu. Przejechane jazdy poczekają i wrócą, gdy znajdzie się miejsce, ale zakupy i ustawienia mogą przepaść. Zapisz kopię do pliku, zanim zamkniesz grę, i zwolnij trochę pamięci na urządzeniu.'), [['Zapisz kopię', () => this.exportBackup(), 'main'], ['Zamknij']]);
      return false;
    }
  },
  /** Zapisuje postęp po jeździe. Gdy się nie mieści, jazda czeka w kolejce obok innych, a kopia awaryjna znika dopiero wtedy, gdy jest już zbędna. */
  hold(copy) {
    if (this.save()) return P.clearPending();
    const id = P.current();
    P.park(copy).then(() => { if (P.current() === id && P.rideOf(this.p, P.readPending())?.id === copy.at) P.clearPending(); }).catch(e => {
      console.error(e);
      S.dialog('Na następną jazdę nie ma miejsca', h('p', 'Ta jazda czeka w kopii, która mieści tylko jedną. Zanim pojedziesz dalej albo zamkniesz grę, zapisz kopię do pliku i zwolnij pamięć na urządzeniu.'), [['Zapisz kopię', () => this.exportBackup(), 'main'], ['Zamknij']]);
    });
  },
  applySettings() { audio.on = this.p.settings.sound; audio.voice = this.p.settings.voice; },

  // ---------- zapis na serwerze ----------
  /** Inne urządzenie zmieniło, dodało albo usunęło osobę. */
  swap({ id, kind }) {
    const mine = Boolean(this.p) && id === P.current();
    if (mine) { this.p = kind === 'gone' ? null : P.load(id); this.last = null; S.forget(); if (this.p) this.applySettings(); }
    else if (this.p) this.p.opor = P.brake() ?? this.p.opor; // kalibracja jest wspólna dla wszystkich osób
    if (kind === 'gone') tempo.tidy(); else if (mine) tempo.sync(); // czy pod tym numerem jest nadal ta sama osoba
    if (this.screen === 'cloud') return;
    if (!this.p) { this.from = null; this.back(); } else if (mine || ['people', 'ranking'].includes(this.screen)) this.show(this.screen);
  },
  /** Link do zapisu na serwerze. Gra nigdy nie łączy się sama, bo adres w linku mógł podać ktoś obcy. */
  invite() {
    if (!location.hash.startsWith('#zapis=')) return;
    const link = readLink(location.hash); history.replaceState(history.state, '', location.pathname + location.search); // kod nie zostaje w pasku adresu
    if (!link || this.ride) return;
    if (this.demo) this.stopDemo();
    if (cloud.on && cloud.link.host === link.host && (!link.code || link.code === cloud.link.code)) return this.show('cloud');
    S.dialog(cloud.on ? 'Zmienić serwer zapisu?' : 'Połączyć z serwerem zapisu?', h('div.stack', h('p', 'Osiągi wszystkich osób z tego urządzenia będą zapisywane pod adresem ', h('b', link.host), '.'), h('p', 'Zgódź się tylko wtedy, gdy to Twój własny serwer.')),
      [['Połącz', () => { if (cloud.on) cloud.disconnect(); this.show('cloud', { ...link, go: true }); }, 'main'], ['Nie łącz']]);
  },

  // ---------- osoby ----------
  /** Wczytuje osobę i to, co do niej należy: ustawienia, ligę, jazdy czekające na miejsce i tę przerwaną zamknięciem przeglądarki. */
  enter(id) {
    if (this.demo) this.dropDemo();
    P.choose(id); this.p = P.load(); this.last = null; this.syncAt = 0; this.trouble = ''; this.strapAsked = false; S.forget();
    this.matchQuality(); this.applySettings();
    // Odzyskana jazda należy do dnia i tygodnia ligi, w którym się odbyła, więc wchodzi przed rozliczeniem tygodnia.
    // Kolejka idzie przed kopią przerwanej jazdy, bo kopia może być wcześniejszym stanem jazdy, która już czeka w całości.
    const lost = P.readPending(), back = []; let news = null, held = false;
    for (const copy of [...P.waiting(), ...(lost ? [lost] : [])]) {
      const known = P.rideOf(this.p, copy);
      // Gra mogła zniknąć tuż po zapisie. Wtedy ta jazda jest już w historii, a z kopii wystarczy uzupełnić próbki.
      if (known) { if (known.sec === copy.samples.length) P.saveSamples(known.id, copy.samples).catch(() => {}); continue; }
      const before = structuredClone(this.p);
      try {
        if (copy.week > this.p.league.week) news = P.rollLeague(this.p, new Date(copy.at - copy.seconds * 1000)) ?? news; // wyścig z późniejszego tygodnia niż zapisany profil
        back.push(this.close(copy)); held = copy === lost;
      } catch (e) { console.error(e); this.p = before; }
    }
    if (!held) P.clearPending();
    news = P.rollLeague(this.p) ?? news;
    this.backdrop();
    this.sync(true); // zegarek należy do osoby, więc jego dane pobierają się razem z jej wyborem
    if (back.length) {
      if (held) { this.hold(lost); P.saveSamples(lost.at, lost.samples).catch(() => {}); } else this.save();
      this.show('summary', back.at(-1), { recovered: true });
      if (back.length > 1 && !this.full) S.dialog('Zaległe jazdy wróciły', h('p', `${count(back.length, 'jazda czekała', 'jazdy czekały', 'jazd czekało')} na miejsce w pamięci i teraz są już w historii.`), [['Super', () => {}, 'main']]);
    } else { this.show('home'); this.teamNews(); }
    this.leagueNews(news); tempo.turn();
  },
  leagueNews(news) {
    if (news) S.dialog(news.move > 0 ? 'Awans!' : news.move < 0 ? 'Spadek do niższej ligi' : 'Tydzień ligi zakończony', h('p', `Twoje miejsce: ${news.place}. ${news.move > 0 ? 'W nowej lidze czekają nowi rywale.' : news.move < 0 ? 'Tu łatwiej o podium, a stąd o powrót.' : 'Nowe etapy już czekają.'}`), [['Zobacz ligę', () => this.show('league'), 'main'], ['Zamknij']]);
  },
  /** Drużyna domowa: wszystkie osoby z tego urządzenia, a w demo dwoje zmyślonych domowników. */
  crew() { return this.demo ? [{ id: 'demo', name: this.p.name, p: this.p, me: true }, ...demoCrew(this.p)] : P.people().map((x, i) => { const me = x.id === P.current(); return { id: x.id, p: me ? this.p : x.p, name: P.nameOf(x.p, i), me }; }); },
  /** Osoby do rankingu. Z listy profili można go otworzyć, zanim ktokolwiek został wybrany. */
  field() { return this.demo ? withTimes(this.crew(), this.p) : this.p ? this.crew() : P.people().map((x, i) => ({ id: x.id, p: x.p, name: P.nameOf(x.p, i), me: false })); },
  /** Nagroda za wyprawę, którą drużyna skończyła pod nieobecność tej osoby. */
  teamNews() {
    const crew = this.crew(), late = join(this.p, crew), got = claim(this.p, crew); if (late || got.length) this.save(); if (!got.length) return;
    S.dialog('Drużyna dojechała do celu!', h('div.stack', got.map(q => h('p', `${q.trip.name}: ${num(q.trip.km)} km razem, w tym Twoje ${num(q.km)} km. Nagroda: ${count(q.coins, 'dukat', 'dukaty', 'dukatów')}${q.shirt ? ' i marynarska koszulka, która czeka w garażu' : ''}.`))), [['Super', () => this.show('home'), 'main']]);
  },
  /** Zapisuje jazdę w profilu razem z oceną trenerki. */
  close(result) {
    const now = new Date(result.at ?? Date.now());
    const done = P.finishRide(this.p, result, now, (ride, out, xp) => {
      // Błąd w ocenie nie może zabrać jazdy.
      try { debrief(this.p, ride, out, xp, now, this.others()); } catch (e) { console.error(e); out.coach = null; }
    });
    try { const crew = this.crew(); done.team = noteRide(this.p, done.ride, crew); done.trips = claim(this.p, crew); done.rank = noteRank(this.demo ? withTimes(crew, this.p) : crew, done.ride, now); } catch (e) { console.error(e); }
    return done;
  },
  /** Przejazd na innym rowerze, wpisany ręcznie. old: wpis, który właśnie poprawiono. */
  noteOutside(entry, old = null) {
    const now = new Date(), { p } = this; if (old) dropOutside(p, old.id);
    const out = noteOutside(p, entry, now, (ride, out, xp) => { out.again = Boolean(old); try { debrief(p, ride, out, xp, now, this.others()); } catch (e) { console.error(e); out.coach = null; } });
    try { const crew = this.crew(); out.team = noteRide(p, out.ride, crew); out.trips = claim(p, crew); } catch (e) { console.error(e); }
    this.save(); return out;
  },
  dropOutside(ride) { if (dropOutside(this.p, ride.id)) this.save(); if (this.screen === 'outside') this.back(); else this.show(this.screen, ...this.args); },
  /** Pozostałe osoby z tego urządzenia. Demo nie ma z nimi nic wspólnego. */
  others() { return this.demo ? [] : P.people().map((x, i) => ({ ...x, name: P.nameOf(x.p, i) })).filter(x => x.id !== P.current()); },
  /** Ekran, do którego się wraca: dom, a bez wybranej osoby lista profili. Plan treningu wraca tam, skąd go otwarto. */
  back() {
    const { from } = this; if (this.film) return this.endReplay();
    if (from && this.p) { this.show(from.name, ...from.args); const body = $('screen').querySelector('.body'); if (body) body.scrollTop = from.top; } else this.show(this.p ? 'home' : 'people');
  },

  // ---------- powrót ----------
  // Wszystko poza ekranem głównym to jeden wpis w historii przeglądarki. Dzięki temu przycisk wstecz na tablecie
  // zamyka okno, zatrzymuje jazdę albo wraca do domu, a na ekranie głównym po prostu wychodzi z gry.
  away() { return Boolean(this.ride || topWindow() || this.inner); },
  track() {
    clearTimeout(this.tracking);
    this.tracking = setTimeout(() => {
      const marked = Boolean(history.state?.szprycha);
      if (this.leaving || this.away() === marked) return;
      if (!marked) return history.pushState({ szprycha: true }, '');
      this.leaving = true; history.back();
      setTimeout(() => { if (this.leaving) { this.leaving = false; this.track(); } }, 800);
    }, 60);
  },
  /** Przycisk wstecz. */
  retreat() {
    const own = this.leaving; // to gra sama sprząta wpis, a nie palec na przycisku
    this.leaving = false;
    if (!own && !history.state?.szprycha && this.away()) { const top = topWindow(); if (top) top.cancel(); else if (this.ride) this.pause(); else this.back(); }
    this.track();
  },

  // ---------- ekrany ----------
  show(name, ...args) {
    this.onInput = null; if (this.demo) this.demo.knob = null;
    if (name === 'home') { this.sync(); this.day = dayKey(); if (this.screen !== 'home') this.leagueNews(P.rollLeague(this.p)); }
    const el = S[name](this, ...args), was = $('screen').firstChild, keep = this.screen === name ? was?.querySelector('.body')?.scrollTop : 0;
    this.inner = name !== 'home' && (name !== 'welcome' || args.length > 0) && (name !== 'people' || Boolean(this.p));
    const deep = ['workout', 'climb', 'science', 'outside'].includes(name) || (['route', 'adventures'].includes(name) && ['ranking', name].includes(this.screen)); // z rankingu na trasę i z powrotem do rankingu
    if (!deep) this.from = null; else if (this.screen !== name) this.from = { name: this.screen, args: this.args, top: was?.querySelector('.body')?.scrollTop ?? 0 };
    this.screen = name; this.args = args; this.track();
    $('screen').replaceChildren(el);
    if (keep && args.length === 0) el.querySelector('.body').scrollTop = keep;
    this.covered = el.matches('.sheet, .sum');
    cloud.poke(); tempo.poke();
  },
  /** Dane z zegarka wybranej osoby. Naraz trwa jedno pobieranie, a ekran przed treningiem czeka na to samo. */
  readWatch() {
    const { p } = this;
    if (this.reading?.p === p) return this.reading.job;
    this.trouble = '';
    const job = fetchShape(P.watch()).then(r => { if (this.p === p) { p.shape = r; this.save(); } return r; }, e => { if (this.p === p) this.trouble = e.message; throw e; })
      .finally(() => { if (this.reading?.p === p) this.reading = null; });
    this.reading = { p, job };
    return job;
  },
  /** Po wyborze osoby od razu, a potem na ekranie głównym najwyżej raz na kwadrans. */
  async sync(chosen = false) {
    const { p } = this;
    if (this.demo || !P.watch() || this.reading?.p === p || Date.now() - Math.max(this.syncAt ?? 0, p.shape?.source === 'zegarek' ? p.shape.at : 0) < (chosen ? 1 : 15) * 60e3) return;
    this.syncAt = Date.now();
    try { await this.readWatch(); } catch { /* ekran główny pokaże, co się stało */ }
    if (this.p === p && this.screen === 'home') this.show('home');
  },
  linkChip() {
    const { state } = this.link, on = state === 'on' ? '.on' : state === 'busy' ? '.busy' : '';
    const text = this.demo ? 'Zakończ demo' : state === 'on' ? 'Rower' : state === 'busy' ? 'Łączę…' : 'Połącz rower';
    return h(`button.chip${on}`, { id: 'link', 'aria-label': state === 'on' && !this.demo ? 'Rower połączony' : null, onclick: () => (this.demo ? this.stopDemo() : state === 'on' ? S.dialog('Rower połączony', h('p', this.link.text), [['Zostaw', null, 'main'], ['Kalibruj opór', () => this.show('resistance')], ['Rozłącz', () => bike.disconnect()]]) : this.connect()) }, h('span.dot'), icon('bluetooth'), text);
  },
  setLink(link) {
    this.link = link;
    $('link')?.replaceWith(this.linkChip()); this.beat();
    if (!this.ride) return;
    const on = link.state === 'on';
    // Okno o rozłączeniu znika samo, gdy rower wróci. Pauza włączona ręcznie zostaje.
    if (on && this.pauseBox?.lost) { const { mine } = this.pauseBox; this.unpause(); if (mine) this.pause(); }
    this.held = !on || Boolean(this.pauseBox);
    this.hud.setLink(on ? null : link.state === 'busy' ? `${link.text} Czas stoi.` : 'Brak połączenia z rowerem. Czas stoi.');
    if (link.state !== 'off' || this.connecting) return;
    const mine = Boolean(this.pauseBox && (this.pauseBox.mine || !this.pauseBox.lost));
    if (mine) this.unpause();
    this.pause();
    if (this.pauseBox) this.pauseBox.mine = mine;
  },

  // ---------- rower ----------
  async connect(options = {}) {
    audio.unlock();
    if (!Bike.supported) {
      return S.dialog('Tu nie połączysz roweru', h('p', 'Ta przeglądarka nie obsługuje Bluetooth na stronach. Na tablecie otwórz grę w Chrome i sprawdź, czy adres zaczyna się od https.'), [['Rozumiem', null, 'main'], ['Włącz demo', () => this.startDemo()]]);
    }
    if (this.connecting) return;
    this.connecting = true;
    let error = null;
    try { await bike.connect(options); } catch (e) { error = e; }
    this.connecting = false;
    if (!error) {
      audio.step();
      const next = this.afterLink; this.afterLink = null;
      const go = () => { if (next) next(); else if (!this.ride && !this.p?.opor && !this.asked) this.askResistance(); };
      // Kto jeździ z opaską, dostaje pytanie o nią od razu po połączeniu roweru.
      if (!this.ride && this.p?.settings.strap && strap.state === 'off' && !this.strapAsked) {
        this.strapAsked = true;
        S.dialog('Opaska tętna na miejscu?', h('p', 'Załóż ją i wybierz z listy, a tętno pokaże się podczas jazdy.'), [['Połącz opaskę', () => this.connectHeart(go), 'main'], ['Jadę bez tętna', go]], go);
      } else go();
    } else {
      // W jeździe po zamknięciu tego okna wraca pauza, a poza nią odkładamy to, co miało się zacząć po połączeniu.
      const chose = error.name !== 'NotFoundError', leave = () => { this.pauseBox = this.afterLink = null; if (this.ride) this.pause(); }, again = o => () => { this.pauseBox = null; this.connect(o); };
      const shut = S.dialog(chose ? 'Nie udało się połączyć' : 'Nie widać roweru?', h('div.stack', chose ? h('p', radioTrouble(error)) : null, h('ol',
        h('li', 'Pokręć korbą, żeby obudzić konsolę roweru.'), h('li', 'Zamknij inne aplikacje połączone z rowerem, na przykład Zwift. Rower zwykle rozmawia tylko z jedną naraz.'),
        h('li', 'Włącz Bluetooth i pozwól Chrome na dostęp do urządzeń w pobliżu.'))),
      [['Spróbuj ponownie', again(), 'main'], ['Pokaż wszystkie urządzenia', again({ showAll: true })], ['Zamknij', leave]], leave);
      if (this.ride) this.pauseBox = { shut, lost: true };
    }
  },
  /** Raz na uruchomienie: bez kalibracji gra nie zna liczby z pokrętła. */
  askResistance() {
    if (!this.p) return;
    this.asked = true;
    S.dialog('Rower połączony', h('p', 'Chcesz od razu skalibrować opór? To trzy minuty kręcenia, a potem gra podpowie konkretną liczbę na pokrętle.'), [['Kalibruj opór', () => this.show('resistance'), 'main'], ['Później']]);
  },

  // ---------- opaska tętna ----------
  /** Tętno na teraz: z opaski połączonej z tabletem, a bez niej z roweru, jeśli to z nim sparowana jest opaska. */
  heart() { return strap.state === 'on' ? strap.rate : (this.link.state === 'on' && this.input?.heartRate) || null; },
  /** Tabliczka z tętnem. quiet: na dalszych ekranach menu pojawia się dopiero wtedy, gdy jest co pokazać. */
  heartChip(quiet = false) {
    if (this.demo) return null;
    const { state } = strap, rate = this.heart(), id = 'opaska', kind = `${quiet ? '.cicho' : ''}${rate ? '.bije' : ''}`;
    if (quiet && !rate && state === 'off') return h('span.cicho', { id, hidden: true });
    return h(`button.chip.puls${kind}`, { id, onclick: () => this.heartButton(), 'aria-label': state === 'busy' ? 'Łączę opaskę tętna' : state === 'on' || rate ? 'Tętno, szczegóły' : 'Połącz opaskę tętna', style: rate ? { '--takt': `${takt(rate)}s` } : null },
      icon('serce'), h('span', rate ? String(rate) : state === 'busy' ? 'Łączę…' : state === 'on' ? 'Czekam na tętno' : 'Tętno'), rate ? h('small', 'ud./min') : null);
  },
  /** Nowy pomiar: zmienia się sama liczba, a cała tabliczka tylko wtedy, gdy tętno pojawia się albo znika. */
  beat() {
    const chip = $('opaska'), rate = this.heart(); if (!chip || this.demo) return;
    if (Boolean(rate) !== chip.classList.contains('bije')) return chip.replaceWith(this.heartChip(chip.classList.contains('cicho')));
    const out = rate && chip.querySelector('span'); if (!out || out.textContent === String(rate)) return;
    out.textContent = String(rate); chip.style.setProperty('--takt', `${takt(rate)}s`);
  },
  heartButton() {
    const { state, name, rate, battery } = strap;
    if (state === 'off' && this.heart()) return S.dialog('Tętno z roweru', h('p', 'Opaska jest sparowana z rowerem i to on podaje tętno. Nic więcej nie trzeba łączyć.'), [['Rozumiem', null, 'main'], ['Połącz opaskę z tabletem', () => this.connectHeart()]]);
    if (state === 'off') return this.connectHeart();
    S.dialog(state === 'on' ? 'Opaska połączona' : 'Szukam opaski', h('p', state === 'on' ? `${name}. ${rate ? `Tętno teraz: ${rate}.` : 'Jeszcze bez pomiaru. Sprawdź, czy opaska dobrze przylega.'}${battery === null ? '' : ` Bateria: ${battery}%.`}` : `${name} zniknęła z zasięgu. Połączy się sama, gdy wróci.`), [['Zostaw', null, 'main'], ['Rozłącz', () => { strap.disconnect(); if (this.screen === 'settings') this.show('settings'); }]]);
  },
  /** then: co dalej, niezależnie od tego, czy się udało. */
  async connectHeart(then = null) {
    audio.unlock();
    if (!Strap.supported) return S.dialog('Tu nie połączysz opaski', h('p', 'Ta przeglądarka nie obsługuje Bluetooth na stronach. Na tablecie otwórz grę w Chrome i sprawdź, czy adres zaczyna się od https.'), [['Rozumiem', then, 'main']], then);
    const { p } = this;
    try { await strap.connect(); } catch (e) {
      const chose = e.name !== 'NotFoundError', again = () => this.connectHeart(then);
      return S.dialog(chose ? 'Nie udało się połączyć opaski' : 'Nie widać opaski?', h('ol',
        h('li', 'Załóż opaskę. Pas na klatkę budzi się dopiero na skórze, a jego elektrody najlepiej zwilżyć. Opaskę na ramię włącz przyciskiem.'), h('li', 'Zamknij aplikacje, które mogą ją trzymać, na przykład Wahoo albo Zwift.'),
        h('li', 'Włącz Bluetooth i pozwól Chrome na dostęp do urządzeń w pobliżu.')), [['Spróbuj ponownie', again, 'main'], ['Zamknij', then]], then);
    }
    if (p && !this.demo) { p.settings.strap = true; if (this.p === p) this.save(); }
    this.hud.toast('Opaska połączona', strap.name, { art: icon('serce', '#d7263d'), sec: 3 }); audio.step();
    if (this.screen === 'settings' && !then) this.show('settings');
    then?.();
  },
  /** Opaska zmieniła stan. W czasie jazdy zerwane połączenie wraca samo, więc wystarczy krótka wiadomość. */
  setStrap() {
    const { state } = strap, was = this.strapWas; this.strapWas = state;
    const chip = $('opaska'); if (!this.demo) chip?.replaceWith(this.heartChip(chip.classList.contains('cicho')));
    if (!this.ride || this.demo || was === state) return;
    if (was === 'on' && state === 'busy') { this.strapLost = true; this.hud.toast('Opaska się rozłączyła', 'Jedź dalej, łączę ją ponownie', { art: icon('serce', '#d7263d') }); }
    else if (state === 'on' && this.strapLost) { this.strapLost = false; this.hud.toast('Tętno wróciło', strap.name, { art: icon('serce', '#d7263d'), sec: 3 }); }
  },

  // ---------- użytkownik demo ----------
  /** Osobny profil do prób: rower jedzie sam, a jazdy i zakupy zostają tylko w nim. */
  startDemo() {
    audio.unlock();
    if (this.ride || this.starting) return;
    const saved = this.demo ? this.p : P.loadDemo();
    if (!this.demo) {
      this.real = this.p; this.p = saved ?? this.newDemo(); this.last = null; this.screen = ''; S.forget();
      this.demo = new DemoRider({ ftp: this.p.ftp, view: () => (this.held ? null : this.ride) });
      this.demo.addEventListener('data', e => this.feed(e.detail));
      this.demo.connect();
      this.link = { state: 'on', text: 'Demo' };
      this.matchQuality();
    }
    tempo.turn(); this.from = null; this.backdrop(); this.show('home');
    if (!saved) S.dialog('Użytkownik Demo', h('div.stack', h('p', 'Rower jedzie sam, a wszystko jest otwarte: krainy, tory, etapy i cały warsztat. Próbuj śmiało, bo nic stąd nie zmienia statystyk innych osób.'), h('p', 'Podczas jazdy − i + zmieniają siłę nóg, a przycisk „czas” przyspiesza jazdę.')), [['Zaczynamy', null, 'main']]);
  },
  newDemo() { const p = demoProfile(); p.settings.quality = this.stage.mode; return p; },
  resetDemo() { P.clearDemo(); photos.clear(null).catch(() => {}); this.p = this.newDemo(); this.last = null; this.screen = ''; S.forget(); this.backdrop(); this.show('home'); },
  /** Zamyka demo i oddaje miejsce osobie, która była przed nim. Ekran wybiera ten, kto to wywołał. */
  dropDemo() {
    this.save(); this.demo.disconnect(); this.demo = this.input = null; this.p = this.real; this.real = null; this.last = null; this.screen = ''; S.forget();
    this.link = this.bikeLink; // prawdziwy rower mógł być połączony przez cały ten czas
    if (this.p) this.matchQuality();
    tempo.turn();
  },
  stopDemo() { this.dropDemo(); this.from = null; if (this.p) this.backdrop(); this.back(); },
  matchQuality() { if (this.p.settings.quality !== this.stage.mode) this.stage.setQuality(this.p.settings.quality); },

  // ---------- jazda ----------
  feed(data) {
    this.input = data;
    if ((data.cadence > 0 || data.power > 0) && (this.ride || !this.demo)) this.movedAt = Date.now();
    this.onInput?.(data);
    if (!this.ride) return this.beat();
    this.ride.setInput(data);
    // Kadencja bez mocy oznacza, że rower nie wysyła watów.
    this.dry = data.cadence > 40 && data.power === 0 ? (this.dry ?? 0) + 1 : 0;
    if (this.dry === 40) this.hud.toast('Rower nie podaje mocy', 'Dokręć trochę opór. Jeśli waty dalej są zerem, połącz rower ponownie.', { sec: 8 });
  },
  startSuggested(tip) {
    if (tip.type === 'trening') this.startRide({ mode: 'trening', workout: tip.workout });
    else if (tip.type === 'test') S.askTest(this);
    else if (tip.type === 'wyscig') this.show('league');
    else if (tip.type === 'trasa') this.show('route', tip.spec);
    else { const open = P.openBiomes(this.p, tip.kind); this.show('route', P.makeSpec(this.p, { seed: `p${dayKey().replaceAll('-', '')}${this.p.rides.length}`, kind: tip.kind, biome: open[this.p.rides.length % open.length], minutes: tip.minutes })); }
  },
  askTest() { S.askTest(this); },
  /** Trasa po mieście, na której czeka najwięcej brakujących pocztówek. */
  cityRoute(city) { this.show('route', P.cityRoute(this.p, city)); },

  async startRide(cfg) {
    audio.unlock();
    if (this.starting || this.ride) return;
    if (this.link.state !== 'on') {
      this.afterLink = () => this.startRide(cfg);
      return S.dialog('Najpierw połącz rower', h('p', 'Pokręć chwilę korbą, żeby konsola się obudziła, i wybierz rower z listy.'), [['Połącz rower', () => this.connect(), 'main'], ['Włącz demo', () => { this.afterLink = null; this.startDemo(); }], ['Wróć', () => { this.afterLink = null; }]], () => { this.afterLink = null; });
    }
    const { p } = this, rider = { ftp: p.ftp, ...P.bodyOf(p) }, opts = { mode: cfg.mode, rider }, extra = { body: current(p)?.battery };
    // Trening i test zaczynają się od pytania o siły. Odpowiedź wraca tu jako cfg.level.
    if ((cfg.mode === 'trening' || cfg.mode === 'test') && cfg.level === undefined && p.settings.check && (P.watch() || !['start', 'luz'].includes(cfg.workout))) return this.show('before', cfg); // w najlżejszych jazdach bez zegarka nie ma czego dopasowywać
    if (cfg.tour !== undefined && !(p.tour && legOpen(p.tour, cfg.tour))) return this.show('tour');
    this.starting = true; tempo.hush();
    try { await this.launch(cfg, p, rider, opts, extra); } catch (e) {
      console.error(e);
      if (this.ride) this.endRide();
      this.backdrop(); this.show('home'); veil(false);
      S.dialog('Nie udało się przygotować trasy', h('p', 'Spróbuj jeszcze raz. Jeśli to wróci, odśwież stronę, postęp jest zapisany.'), [['Spróbuj ponownie', () => this.startRide(cfg), 'main'], ['Zamknij']]);
    } finally { this.starting = false; }
  },
  async launch(cfg, p, rider, opts, extra) {
    let spec = cfg.spec, tip = null;
    this.jersey = null;
    if (cfg.tour !== undefined) {
      const t = p.tour, leg = LEGS[cfg.tour], worn = wearers(t);
      spec = P.tourSpec(p, cfg.tour);
      opts.rivals = lineup({ rivals: t.rivals.map(rivalById), seed: `etapy/${t.no}/${t.start}/${cfg.tour}`, ...rider, scale: p.raceScale, minutes: leg.minutes }).map(v => { const k = RANKS[worn[v.id]]; return { ...v, power: v.power * formOn(v.type, leg.kind), ...(k ? { color: k.color, body: { ...v.body, design: k.design, accent: k.accent } } : {}) }; });
      opts.gates = leg.final ? 'final' : true; this.jersey = worn.ja ?? null;
      if (t.done.length) opts.general = Object.fromEntries(standings(t, 'lider').map(r => [r.id, r.value]));
      Object.assign(extra, { tour: { no: t.no, leg: cfg.tour }, title: `Etap ${cfg.tour + 1}: ${leg.name}` });
    } else if (cfg.mode === 'wyscig') {
      const L = p.league;
      spec = P.stageSpec(p, cfg.stage);
      opts.rivals = lineup({ rivals: leagueRivals(L.division, L.season), seed: `${L.week}/${L.division}/${cfg.stage}`, ...rider, scale: p.raceScale, minutes: P.STAGES[cfg.stage].minutes });
      Object.assign(extra, { stage: cfg.stage, week: L.week, title: P.STAGES[cfg.stage].name });
    } else if (cfg.mode === 'trening' || cfg.mode === 'test') {
      const w = cfg.mode === 'trening' ? fit(workoutById(cfg.workout), cfg.level ?? 2, { bonus: mayAdd(p) }) : null, open = P.openBiomes(p);
      opts.steps = w ? w.steps : rampTest(p.ftp);
      if (w) { extra.workout = w.id; tip = w.tip ?? null; }
      if (w?.change && cfg.level < 2) Object.assign(extra, { eased: true, softened: false }); // łagodniej od początku, a nie dlatego, że nie szło
      extra.title = !w ? 'Test poziomu' : w.change && w.id === cfg.workout ? `${w.name}, ${cfg.level === 3 ? 'dłużej' : 'lżej'}` : w.name;
      // Trasa musi być dłuższa niż trening, żeby meta nie przerwała go wcześniej.
      spec = { v: 2, seed: `t${Date.now().toString(36)}`, kind: 'plaska', biome: open[p.rides.length % open.length], steep: 0.8, km: Math.ceil((w ? workoutSeconds(w) / 60 : 34) * 0.85) + 2 };
    }
    if (cfg.climb) {
      const { id, scale } = cfg.climb;
      spec = climbSpec(id, scale); opts.climb = { id, scale }; opts.from = reached(p, id, scale);
      extra.title = `${climbById(id).name}, ${scale}%`;
    }
    if (cfg.course) {
      spec = P.courseSpec(p, cfg.course); opts.course = { level: cfg.course, seed: p.tor.week, auto: Boolean(this.demo) };
      extra.title = `Tor z przeszkodami, ${levelById(cfg.course).name.toLowerCase()}`;
    }
    if (cfg.night) { const fest = nightRide(p); spec = nightSpec(cfg.night); extra.title = 'Jazda sylwestrowa'; if (fest) opts.fest = extra.fest = fest; }
    if (cfg.chase) { spec = P.chaseSpec(p, cfg.chase.level, cfg.chase.seed); extra.title = chaseTitle(cfg.chase); }
    if (spec.kind === 'rozjazdy') { opts.forks = { auto: Boolean(this.demo) }; extra.title = 'Droga z rozjazdami'; }
    if (this.demo) this.demo.ftp = p.ftp;
    this.fullscreen(false);
    veil(true);
    await pause(60);
    this.last = cfg;
    const route = opts.route = opts.forks ? new Route(spec) : getRoute(spec), known = p.routes[route.key];
    // W treningu i teście nie ma bram ani premii, liczy się tylko zadana moc.
    if (opts.steps || opts.course) route.plain();
    // Bez własnego rekordu ściga się duch najszybszej osoby z domu.
    const rival = known?.ghost ? null : P.othersOn(route.key, this.others()).find(o => o.ghost);
    if (cfg.group) opts.group = cfg.group; // w grupie nie ma duchów ani rekordów, liczy się wspólna jazda
    else if (cfg.chase) opts.chase = cfg.chase; // tu też liczą się tylko nogi, bez duchów
    else if (cfg.mode === 'wolna' && known?.ghost) Object.assign(opts, { ghost: known.ghost, best: known.best });
    else if (cfg.mode === 'wolna' && rival) Object.assign(opts, { ghost: rival.ghost, ghostName: rival.name });
    if (cfg.mode === 'wolna' && !cfg.group && !cfg.chase && !opts.forks) opts.pacers = pacers(p, route, this.others());
    this.stage.setRoute(route, opts.from);
    const ride = new Ride(opts);
    this.guide = new RideCoach(p, ride, { others: this.others(), first: extra.workout === 'start', tip });
    try { const team = teamState(this.crew()); this.trek = team && !team.done ? new Trek(team) : null; } catch (e) { console.error(e); this.trek = null; }
    this.extra = extra; this.held = false; this.dry = 0; this.shots = []; this.lens = null;
    if (p.settings.photos && cfg.mode !== 'test') { const lens = this.lens = new Photographer(ride, (how, info) => this.snap(how, info)); photos.list(this.album()).then(list => { for (const q of list) if (q.key) lens.known.add(q.key); }).catch(() => {}); }
    this.tape = opts.course || opts.steps ? null : new Recorder(ride);
    ride.on('droga', s0 => this.stage.reroute(s0));
    ride.on('faza', phase => { if (phase === 'jazda') Object.assign(extra, stamp(this.demo ? null : P.tempoId())); }); // tylko raz na jazdę, więc po przerwie i po awarii to wciąż ten sam początek
    let saves = 0;
    ride.on('zapis', () => { if (++saves % 2 === 0) this.keep(); this.hintLook(); });
    this.stage.look.reset();
    ride.on('meta', result => this.finish(result));
    this.hud.open(ride, { demo: this.demo, album: p.postcards, tale: cfg.mode === 'wolna' && !cfg.chase && p.coach?.hints !== false ? id => tale(p, id) : null, knob: Resistance.from(p.opor?.points) });
    $('screen').replaceChildren(); this.screen = 'ride'; this.covered = this.inner = false; this.onInput = null;
    this.ride = ride; this.track();
    if (this.input) ride.setInput(this.input);
    this.stage.update(ride, this.kit(), 0.016); this.stage.warm(); prepareHeads();
    this.movedAt = Date.now(); this.awake();
    await pause(120);
    veil(false);
  },
  /** Drużyna domowa właśnie dojechała do następnego miasta. */
  town({ name, goal, next, left }) {
    audio.medal(goal ? 3 : 1); if (goal) this.stage.celebrate(this.ride.me.s + 9);
    this.hud.toast(goal ? `Drużyna u celu: ${name}!` : `Drużyna dojechała: ${name}`, goal ? 'Dokończ jazdę, a cały dom dostanie nagrodę' : `Następny przystanek: ${next}, ${num(left)} km`, { art: icon('grupa'), sec: 5 });
  },
  /** Raz na urządzenie, w spokojnej chwili: że można się rozejrzeć. Kto sam to odkryje, nie dostanie podpowiedzi. */
  hintLook() {
    if (localStorage.getItem(LOOKED) || this.ride?.course || this.ride?.active || this.ride?.segment || $('toasts').children.length) return;
    this.lookedAround(); this.hud.toast('Rozejrzyj się', 'Przeciągnij palcem po ekranie, a kamera się obróci', { art: icon('kamera'), sec: 5 });
  },
  lookedAround() { if (localStorage.getItem(LOOKED)) return; try { localStorage.setItem(LOOKED, '1'); } catch { /* bez pamięci podpowiedź wróci przy następnej jeździe */ } },
  // ---------- zdjęcia ----------
  /** Czyj album jest otwarty. W demo zdjęcia zostają tylko w pamięci gry. */
  album() { return this.demo ? null : P.current(); },
  /** how: miejsce fotografa, a bez niego zdjęcie pokazuje to, co widać na ekranie, bez liczb. */
  snap(how = null, info = null) {
    const { ride, p } = this; if (!ride || this.stage.wish) return;
    this.stage.photo(how, canvas => {
      const { pic, ...rest } = develop(canvas), rec = { ...describe(ride, this.album(), this.extra.title ?? ride.route.name, { auto: Boolean(how), title: placeOf(ride), ...info }), ...rest };
      const { shots } = this; p.totals.photos++; this.hud.photo(rec);
      shots.push(rec); rec.pic = pic; pic.then(blob => { rec.pic = blob; return photos.add(rec); }).catch(e => { console.error(e); this.hud.toast('Zdjęcie się nie zapisało', 'W pamięci tej przeglądarki brakuje miejsca', { sec: 5 }); });
    });
  },
  /** Strój na trasie: w wyścigu wieloetapowym lider klasyfikacji jedzie w jej koszulce. */
  kit() {
    const own = P.kitColors(this.p), k = RANKS[this.jersey];
    return k ? { ...own, color: k.color, body: { ...own.body, design: k.design, accent: k.accent } } : own;
  },
  keep() { if (this.ride && !this.demo && this.ride.samples.length >= 120 && this.ride.phase === 'jazda') P.keepPending({ ...this.ride.result(), ...this.extra }); },

  pause() {
    if (!this.ride || this.pauseBox) return;
    const { ride } = this, lost = this.link.state !== 'on', long = ride.samples.length >= 60;
    if (ride.phase === 'meta') return;
    this.held = true;
    const then = fn => () => { this.pauseBox = null; fn(); };
    const back = then(() => { this.held = this.link.state !== 'on'; if (this.held) this.pause(); });
    // Dłuższej jazdy nie da się odrzucić jednym przypadkowym dotknięciem.
    const drop = then(() => {
      if (ride.samples.length < 300) return this.leave();
      const keep = then(() => this.pause());
      this.pauseBox = { lost: false, shut: S.dialog('Na pewno odrzucić?', h('p', `Przepadnie ${count(Math.round(ride.samples.length / 60), 'minuta', 'minuty', 'minut')} jazdy razem z punktami.`), [['Zostaw jazdę', keep, 'main'], ['Odrzuć', then(() => this.leave()), 'warn']], keep) };
    });
    // Lista urządzeń przykrywa pauzę, a po wyborze pauza wraca.
    const heart = () => { this.pauseBox = { lost: false, shut() {} }; this.connectHeart(() => { this.pauseBox = null; this.pause(); }); };
    this.pauseBox = { lost, shut: S.dialog(lost ? 'Rower się rozłączył' : 'Pauza', h('p', long ? 'Twój wynik czeka. Możesz wrócić na trasę albo zapisać to, co już jest.' : 'Jazda krótsza niż minuta się nie zapisze.'),
      [lost ? ['Połącz rower', then(() => this.connect()), 'main'] : ['Jedź dalej', back, 'main'], ['Zakończ i zapisz', then(() => (long ? ride.stop() : this.leave()))], !lost && !this.demo && this.p.settings.strap && strap.state === 'off' ? ['Połącz opaskę', heart] : null, ['Odrzuć jazdę', drop, 'warn']].filter(Boolean), back) };
  },
  /** Zamyka okno pauzy bez wybierania czegokolwiek. */
  unpause() { const box = this.pauseBox; this.pauseBox = null; box?.shut(); },
  /** Odrzucona jazda znika razem z kopią. Kopia poprzedniej, która czeka na miejsce w pamięci, zostaje. */
  leave() { if (!this.demo && !P.rideOf(this.p, P.readPending())) P.clearPending(); this.endRide(); this.backdrop(); this.show('home'); },
  endRide() { this.unpause(); this.ride = this.guide = this.lens = this.tape = null; this.stage.wish = null; this.held = false; this.hud.close(); audio.setWind(0); audio.setRain(0); this.track(); },

  async finish(result) {
    const { ride } = this, quick = result.reason === 'przerwana', at = Date.now(); // jedna pora końca dla kopii i dla historii, więc po awarii to wciąż ta sama jazda
    // Na mecie jest chwila fajerwerków. Gdyby ktoś wtedy zamknął grę, wynik już czeka zapisany.
    if (!this.demo) P.keepPending({ ...result, ...this.extra }, at);
    if (!quick) { this.stage.celebrate(ride.me.s + 6); result.place === 1 || result.mode !== 'wyscig' ? audio.fanfare() : audio.medal(3); await pause(result.fest ?? this.extra.fest ? 11000 : 5200); }
    if (this.ride !== ride) return;
    const { samples } = result, copy = { ...result, ...this.extra, at }, out = this.close(copy); out.shots = this.shots; if (!quick) out.film = this.tape?.film(this.kit(), result.order) ?? null;
    if (!this.demo) { this.hold(copy); P.saveSamples(out.ride.id, samples).catch(() => {}).then(() => tempo.sync(true)); }
    this.endRide();
    this.show('summary', out);
    if (out.level.level > out.levelBefore) audio.medal(3);
    this.backdrop();
  },
  // ---------- powtórka finiszu ----------
  /** Wraca na trasę, która właśnie się skończyła, i pokazuje końcówkę z kilku kamer. */
  async replay(out) {
    if (this.film || this.loading) return; this.loading = true; veil(true); await pause(60);
    const { route, cast, kit } = out.film; this.stage.setRoute(route, Math.max(0, Math.min(route.length, cast.find(a => a.actor.me).rows[0][1]) - 40));
    this.loading = false; this.film = new Replay(out.film); this.report = out; this.show('powtorka', out); this.movedAt = Date.now();
    this.stage.update(this.film.ride, kit, 0.016, this.film.camera()); this.stage.warm(); await pause(120); veil(false);
  },
  endReplay() { const { report } = this; this.film = this.report = null; this.show('summary', report); this.backdrop(); },
  /** Jedna klatka powtórki. Na kresce leci konfetti, a w ostatnim ujęciu widać różnicę do najbliższego rywala. */
  playFilm(dt) {
    const { film, stage } = this, go = film.step(dt), shot = film.camera(), who = $('screen').querySelector('.kto');
    if (film.line()) { stage.celebrate(film.film.route.length + 1); film.no === 4 ? audio.shutter() : audio.medal(3); }
    stage.update(film.ride, film.film.kit, go, shot); if (who) who.hidden = !who.textContent || film.no < 4 || film.t < 0.1;
    return go;
  },
  exportRide(r) {
    P.loadSamples(r.id).catch(() => null).then(rows => rows ?? cloud.rows(r.id, P.current())).then(rows => rows ? download(`szprycha-${r.day}.tcx`, P.toTcx(r, rows, this.p.kg), 'application/vnd.garmin.tcx+xml') : S.dialog('Brak zapisu', h('p', 'Szczegóły tej jazdy nie zachowały się na tym urządzeniu.'), [['Zamknij']]));
  },
  async exportBackup() {
    if (this.p) this.save();
    const all = await P.backup(this.demo ? null : this.p);
    if (!all.people.length) return S.dialog('Nie ma jeszcze czego zapisać', h('p', 'Kopia obejmuje osoby zapisane na tym urządzeniu, a użytkownik Demo do niej nie wchodzi.'), [['Zamknij']]);
    download(`szprycha-kopia-${dayKey()}.json`, JSON.stringify(all), 'application/json');
  },
  async importBackup(file) {
    if (!file) return;
    let b = null;
    try { b = P.readBackup(JSON.parse(await file.text())); } catch { /* komunikat niżej */ }
    if (!b) return S.dialog('To nie jest kopia Szprychy', h('p', 'Wybierz plik zapisany wcześniej w ustawieniach.'), [['Zamknij']]);
    const known = b.people.filter(x => x.id), fresh = b.people.filter(x => !x.id), rides = n => count(n, 'jazda', 'jazdy', 'jazd');
    const load = over => () => {
      if (this.demo) this.stopDemo();
      try {
        const { first, rows } = P.restore(b, over);
        this.enter(first); P.putRows(rows);
      } catch { S.dialog('Nie udało się wczytać całej kopii', h('p', 'Przeglądarce brakuje miejsca. Zwolnij trochę pamięci na urządzeniu i spróbuj ponownie.'), [['Zamknij']]); }
    };
    S.dialog('Wczytać kopię?', h('div.stack', h('ul', b.people.map(x => h('li', `${x.name}: ${rides(x.p.rides.length)}${x.id ? `, na tym urządzeniu ${rides(x.here)}` : ', nowa osoba'}`))),
      known.length ? h('p', 'Osoby, które już tu są, możesz zostawić albo zastąpić wersją z kopii.') : null, fresh.length && P.GARMIN.on ? h('p', 'Nowym osobom zegarek trzeba przypisać jeszcze raz, bo kopia nie zawiera kodu dostępu.') : null),
    [fresh.length ? [known.length ? 'Dodaj tylko nowe osoby' : 'Wczytaj', load(false), 'main'] : null, known.length ? [fresh.length ? 'Wczytaj wszystko i zastąp' : 'Zastąp wersją z kopii', load(true), 'warn'] : null, ['Anuluj']].filter(Boolean));
  },
  create(f) { P.addPerson({ ...P.newProfile(f), opor: P.brake() }); navigator.storage?.persist?.(); audio.unlock(); this.enter(P.current()); },
  erase() { return this.demo ? null : this.remove([P.current()]); },
  /** Usuwa profile razem z jazdami i zdjęciami, także z serwera. Demo i kalibracja roweru zostają. */
  async remove(ids) {
    if (ids.includes(P.current())) { if (this.demo) this.real = null; else { this.p = this.last = null; S.forget(); } } // nic nie może ich już zapisać z powrotem
    const jobs = ids.flatMap(id => { cloud.forget(id); return [P.erase(id), photos.clear(id).catch(() => {})]; });
    cloud.sync(); this.from = null; this.show('people');
    await Promise.all(jobs); await tempo.tidy();
  },
  /** Jednorazowe porządki: czy zacząć od czystej listy profili. Tego nie da się cofnąć, więc decyduje dotknięcie na urządzeniu. */
  tidy() {
    if (P.tidied()) return;
    const all = P.people(); if (!all.length) return P.setTidied();
    S.dialog('Usunąć dotychczasowe profile?', h('div.stack', h('ul', all.map(({ p }, i) => h('li', `${P.nameOf(p, i)}: ${count(p.rides.length, 'jazda', 'jazdy', 'jazd')}, ${num(p.totals.km)} km`))), h('p', S.lossOf(this))),
      [['Zostaw', () => P.setTidied()], ['Najpierw zapisz kopię', () => { this.exportBackup(); this.tidy(); }], ['Usuń profile', () => { P.setTidied(); this.remove(all.map(x => x.id)); }, 'warn']]);
  },

  // ---------- ekran urządzenia ----------
  async fullscreen(toggle) {
    try {
      if (document.fullscreenElement) { if (toggle) await document.exitFullscreen(); return; }
      if (!toggle && !matchMedia('(pointer: coarse)').matches) return;
      await document.documentElement.requestFullscreen({ navigationUI: 'hide' }); // bez blokady obrotu: jeździ się w pionie albo w poziomie
    } catch { /* nie każda przeglądarka na to pozwala, gra działa i bez tego */ }
  },
  /** Ekran nie gaśnie w jeździe i przy połączonym rowerze. Po dziesięciu minutach bez kręcenia i dotyku może odpocząć. */
  async awake() {
    if (!(this.ride || this.link.state === 'on') || Date.now() - this.movedAt > 600e3) { this.lock?.release(); this.lock = null; return; }
    if ((this.lock && !this.lock.released) || this.locking || document.hidden) return;
    this.locking = true;
    try { this.lock = (await navigator.wakeLock?.request('screen')) ?? null; } catch { this.lock = null; /* np. oszczędzanie baterii */ }
    this.locking = false;
  },
  /** Co kilka sekund: podtrzymanie ekranu, a po północy świeży ekran główny. */
  tick() {
    this.awake();
    if (this.screen !== 'home' || this.day === dayKey() || topWindow() || document.hidden) return;
    this.leagueNews(P.rollLeague(this.p)); this.backdrop(); this.show('home');
  },
  /** Powrót do karty. Gra otwarta od wczoraj wczytuje się od nowa, żeby zabrać poprawki. */
  wake() {
    audio.hush(false);
    if (LOADED !== dayKey() && !this.ride && !this.demo && !this.inner && !topWindow() && this.link.state === 'off') return location.reload();
    this.tick(); if (!this.ride) { cloud.sync(); tempo.sync(true); }
  },
  /** Trasa dnia jako ruchome tło menu. */
  backdrop() {
    const route = getRoute(P.routeOfDay(this.p ?? P.newProfile()));
    if (this.p) this.save();
    if (this.stage.route !== route) this.stage.setRoute(route);
    this.stage.fresh = true;
    this.model = { id: 'ja', me: true, s: 240, v: 7, lane: 1.1, laneTo: 1.1, power: 150, cadence: 80, crank: 0 };
  },
};
globalThis.szprycha = app;
const LOADED = app.day, LOOKED = 'szprycha.rozgladanie';

function download(name, text, type) {
  const url = URL.createObjectURL(new Blob([text], { type })), a = h('a', { href: url, download: name });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

// ---------- pętla ----------
let last = 0, windAt = 0, odd = false;
function frame(now) {
  requestAnimationFrame(frame);
  // Menu, którego nikt nie dotyka, rysuje co drugą klatkę, żeby tablet nie grzał się przed jazdą.
  const rest = !app.ride && (!app.film || app.film.over) && Date.now() - app.movedAt > 20e3; if (rest && (odd = !odd)) return;
  const ms = now - last; last = now;
  if (document.hidden) return;
  if (!app.ride && !app.film) portraits.develop(); // zdjęcia profilowe, zanim klatka ekranu przykryje płótno
  if (app.covered) return app.stage.salon?.tick(clamp(ms / 1000, 0.001, 0.1));
  app.stage.salon?.close();
  const dt = clamp(ms / 1000, 0.001, 0.5), { ride, stage } = app, pace = app.demo?.pace ?? 1;
  if (ride) {
    // Po przycięciu obrazu fizyka nadrabia w krótkich krokach.
    if (!app.held) for (let left = dt * pace; left > 1e-4 && app.ride; left -= 0.05) { const q = Math.min(left, 0.05); ride.step(q); app.tape?.tick(q); }
    if (!app.ride) return;
    stage.look.step(dt);
    const tip = app.held ? null : app.guide.tick(Math.min(dt, 0.5) * pace);
    if (tip) app.hud.coach(tip);
    const town = app.trek?.tick((ride.me.s - ride.from) / 1000); if (town) app.town(town);
    stage.update(ride, app.kit(), app.held ? 0 : Math.min(dt * pace, 0.1));
    app.hud.update(dt, stage);
    if (!app.held) app.lens?.tick(Math.min(dt, 0.1) * pace);
    if (now > windAt) { windAt = now + 250; audio.setWind(app.held ? 0 : ride.me.v); const { air, weather } = stage.world; audio.setRain(app.held || weather?.cold ? 0 : air.rain); }
  } else if (app.film) { stage.tune(ms); return stage.render(app.playFilm(Math.min(dt, 0.1))); } else stage.idle(app.model, P.kitColors(app.p ?? P.newProfile()), Math.min(dt, 0.1));
  if (ride || !(rest || spare())) stage.tune(ms); // przed rysowaniem, bo zmiana rozmiaru czyści obraz
  stage.render(dt);
}

// ---------- start ----------
function begin() {
  $('veilText').textContent = 'Wytyczam trasę…';
  try { app.stage = new Stage($('scene')); } catch (e) {
    console.error(e);
    $('veilText').textContent = 'Nie udało się uruchomić grafiki 3D. Zamknij inne karty i odśwież stronę.';
    return;
  }
  portraits.attach(app.stage);
  app.hud = new Hud($('hud'), $('labels'), $('toasts'), {
    audio, camera: () => app.hud.toast('Kamera', app.stage.nextCamera(), { sec: 1.6 }), pause: () => app.pause(), photo: () => app.snap(), celebrate: () => app.stage.celebrate(app.ride.me.s + 9),
    effort: d => { app.demo.effort = clamp(Math.round((app.demo.effort + d) * 10) / 10, 0.4, 1.5); app.hud.toast('Siła nóg', `${Math.round(app.demo.effort * 100)}% FTP`, { sec: 1.6 }); },
    pace: () => { const d = app.demo; d.pace = d.pace >= 4 ? 1 : d.pace * 2; app.hud.toast(`Czas ×${d.pace}`, d.pace > 1 ? 'Jazda płynie szybciej' : 'Zwykłe tempo', { sec: 1.6 }); return d.pace; },
  });
  app.stage.world.fireworks.bang = (far, kind) => { if (!app.held) audio.boom(far, kind === 'wierzba' || kind === 'dwie'); };
  bike.addEventListener('status', e => { app.bikeLink = e.detail; if (!app.demo) app.setLink(e.detail); });
  // Opaska połączona z tabletem ma pierwszeństwo przed tętnem, które podaje rower.
  bike.addEventListener('data', e => { if (!app.demo) app.feed(strap.rate ? { ...e.detail, heartRate: strap.rate } : e.detail); });
  strap.addEventListener('change', () => app.setStrap());
  strap.addEventListener('rate', () => app.beat());

  // Gra zawsze zaczyna od wyboru profilu.
  if (history.state?.szprycha) history.replaceState(null, ''); // odświeżenie strony zaczyna od domu
  watchWindows(() => { app.track(); if (!topWindow()) cloud.poke(); });
  try { app.backdrop(); app.back(); } catch (e) {
    console.error(e);
    $('veilText').textContent = 'Coś poszło nie tak przy starcie gry. Odśwież stronę, postęp jest nadal zapisany.';
    return;
  }
  app.stage.warm();
  // Trenerki nie widać przy wyborze profilu, więc jej model powstaje chwilę po starcie. Kto wejdzie do domu szybciej, dostanie ją od razu.
  requestAnimationFrame(t => { last = t; frame(t); veil(false); setTimeout(halina, 900); });

  app.invite(); if (!topWindow()) app.tidy(); cloud.sync(); tempo.tidy();
  addEventListener('popstate', () => app.retreat());
  addEventListener('hashchange', () => app.invite());
  addEventListener('online', () => { cloud.sync(); tempo.sync(true); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) { app.keep(); audio.hush(true); if (cloud.waiting) cloud.sync(false); } else app.wake(); });
  // Na torze z przeszkodami dotyk zmienia pas, więc tam kamera się nie obraca.
  app.stage.look.bind($('scene'), () => Boolean(app.ride && !app.ride.course && !topWindow()), () => app.lookedAround());
  addEventListener('pointerdown', () => { app.movedAt = Date.now(); audio.unlock(); });
  setInterval(() => app.tick(), 5000);
  addEventListener('keydown', e => {
    if (e.key === 'Escape' && topWindow()) return topWindow().cancel();
    if (!app.ride || e.repeat || topWindow()) return;
    if (e.key === 'c') app.hud.actions.camera(); else if (e.key === 'z') app.snap(); else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { const left = e.key === 'ArrowLeft'; app.ride.course?.steer(left ? -1 : 1); app.ride.crossroads?.pick(left ? 'L' : 'R'); } else if (e.key === ' ') { e.preventDefault(); app.ride.useBoost(); } else if (e.key === 'k') app.ride.group?.stop(); else if (e.key === 'Escape') app.pause();
  });
  if (location.protocol === 'https:' && 'serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
}
// Czekające jazdy muszą być gotowe, zanim ktoś wybierze osobę. Gdy baza nie odpowiada, gra rusza bez nich, a one wrócą następnym razem.
Promise.race([P.loadQueue().catch(e => console.error(e)), new Promise(r => setTimeout(r, 3000))]).then(begin);
