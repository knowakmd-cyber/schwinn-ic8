// Spina wszystko: pętlę obrazu, rower, ekrany, jazdę i zapis postępu.

import { Bike } from '../../bike.js';
import { Stage } from './stage.js';
import { Hud } from './hud.js';
import { Ride } from './ride.js';
import { DemoRider, sampleProfile } from './demo.js';
import { audio } from './audio.js';
import { getRoute } from './route.js';
import { leagueRivals, lineup } from './rivals.js';
import { rampTest, workoutById, workoutSeconds } from './training.js';
import { Resistance } from './opor.js';
import { current, fit, mayAdd } from './gotowosc.js';
import { fetchShape } from './zegarek.js';
import { clamp, count, dayKey } from './util.js';
import { h, icon } from './ui.js';
import { RideCoach, debrief } from './trener.js';
import { prepareHeads } from './trenerka.js';
import { halina } from './halina.js';
import * as P from './profile.js';
import * as S from './screens.js';

const $ = id => document.getElementById(id);
const pause = ms => new Promise(r => setTimeout(r, ms));
const bike = new Bike();
let veilTimer = 0;
/** Zasłona na czas budowania świata. Po zniknięciu jest wyłączana, żeby nie obciążała obrazu. */
function veil(on) {
  clearTimeout(veilTimer);
  $('veil').classList.toggle('off', !on);
  if (on) $('veil').hidden = false; else veilTimer = setTimeout(() => { $('veil').hidden = true; }, 400);
}

const app = {
  p: null, stage: null, ride: null, demo: null, audio,
  link: { state: 'off', text: 'Połącz rower' }, held: false, covered: false, last: null,

  save() { if (!this.demo) P.save(this.p); this.applySettings(); },
  applySettings() { audio.on = this.p.settings.sound; audio.voice = this.p.settings.voice; },

  // ---------- osoby ----------
  /** Wczytuje osobę i to, co do niej należy: ustawienia, ligę i jazdę przerwaną zamknięciem przeglądarki. */
  enter(id) {
    P.choose(id); this.p = P.load(); this.last = null; this.syncAt = 0; this.trouble = ''; S.forget();
    if (this.p.settings.quality !== this.stage.mode) this.stage.setQuality(this.p.settings.quality);
    this.applySettings();
    const news = P.rollLeague(this.p), lost = P.takePending();
    this.backdrop();
    this.sync(true); // zegarek należy do osoby, więc jego dane pobierają się razem z jej wyborem
    if (lost) {
      const out = this.close(lost); this.save(); P.saveSamples(out.ride.id, lost.samples).catch(() => {});
      this.show('summary', out, { recovered: true });
    } else this.show('home');
    if (news) S.dialog(news.move > 0 ? 'Awans!' : news.move < 0 ? 'Spadek do niższej ligi' : 'Tydzień ligi zakończony', h('p', `Twoje miejsce: ${news.place}. ${news.move > 0 ? 'W nowej lidze czekają nowi rywale.' : news.move < 0 ? 'Tu łatwiej o podium, a stąd o powrót.' : 'Nowe etapy już czekają.'}`), [['Zobacz ligę', () => this.show('league'), 'main'], ['Zamknij']]);
  },
  /** Zapisuje jazdę w profilu razem z oceną trenerki. */
  close(result) { const now = new Date(); return P.finishRide(this.p, result, now, (ride, out, xp) => debrief(this.p, ride, out, xp, now, this.others())); },
  /** Pozostałe osoby z tego urządzenia. W pokazie nikogo nie pokazujemy. */
  others() { return this.demo ? [] : P.people().map((x, i) => ({ ...x, name: P.nameOf(x.p, i) })).filter(x => x.id !== P.current()); },
  /** Ekran, do którego się wraca: dom, a bez wybranej osoby lista albo powitanie. */
  back() { this.show(this.p ? 'home' : P.people().length ? 'people' : 'welcome'); },

  // ---------- ekrany ----------
  show(name, ...args) {
    this.onInput = null; if (this.demo) this.demo.knob = null;
    if (name === 'home') this.sync();
    const el = S[name](this, ...args), was = $('screen').firstChild, keep = this.screen === name ? was?.querySelector('.body')?.scrollTop : 0;
    if (name !== 'home' && (name !== 'welcome' || args.length) && (name !== 'people' || this.p) && this.screen !== name) history.pushState({ name }, '');
    this.screen = name;
    $('screen').replaceChildren(el);
    if (keep && args.length === 0) el.querySelector('.body').scrollTop = keep;
    this.covered = el.matches('.sheet, .sum');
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
    const text = this.demo ? 'Pokaz, zakończ' : state === 'on' ? 'Rower połączony' : state === 'busy' ? 'Łączę…' : 'Połącz rower';
    return h(`button.chip${on}`, { id: 'link', onclick: () => (this.demo ? this.stopDemo() : state === 'on' ? S.dialog('Rower połączony', h('p', this.link.text), [['Zostaw', null, 'main'], ['Kalibruj opór', () => this.show('resistance')], ['Rozłącz', () => bike.disconnect()]]) : this.connect()) }, h('span.dot'), icon('bluetooth'), text);
  },
  setLink(link) {
    this.link = link;
    $('link')?.replaceWith(this.linkChip());
    if (!this.ride) return;
    this.held = link.state !== 'on' || Boolean(this.pauseBox);
    this.hud.setLink(link.state === 'on' ? null : link.state === 'busy' ? `${link.text} Czas stoi.` : 'Brak połączenia z rowerem. Czas stoi.');
    if (link.state === 'off' && this.ride.phase !== 'meta') this.pause();
  },

  // ---------- rower ----------
  async connect(options = {}) {
    audio.unlock();
    if (!Bike.supported) {
      return S.dialog('Tu nie połączysz roweru', h('p', 'Ta przeglądarka nie obsługuje Bluetooth na stronach. Na tablecie otwórz grę w Chrome i sprawdź, czy adres zaczyna się od https.'), [['Rozumiem', null, 'main'], ['Zobacz pokaz', () => this.startDemo()]]);
    }
    try {
      await bike.connect(options);
      audio.step();
      const next = this.afterLink; this.afterLink = null;
      if (next) next();
      else if (!this.p?.opor && !this.asked) this.askResistance();
    } catch (error) {
      const chose = error.name !== 'NotFoundError';
      S.dialog(chose ? 'Nie udało się połączyć' : 'Nie widać roweru?', h('div.stack', chose ? h('p', error.message) : null, h('ol',
        h('li', 'Pokręć korbą, żeby obudzić konsolę roweru.'), h('li', 'Zamknij inne aplikacje połączone z rowerem, na przykład Zwift. Rower zwykle rozmawia tylko z jedną naraz.'),
        h('li', 'Włącz Bluetooth i pozwól Chrome na dostęp do urządzeń w pobliżu.'))),
      [['Spróbuj ponownie', () => this.connect(), 'main'], ['Pokaż wszystkie urządzenia', () => this.connect({ showAll: true })], ['Zamknij']]);
    }
  },
  /** Raz na uruchomienie: bez kalibracji gra nie zna liczby z pokrętła. */
  askResistance() {
    if (!this.p) return;
    this.asked = true;
    S.dialog('Rower połączony', h('p', 'Chcesz od razu skalibrować opór? To trzy minuty kręcenia, a potem gra podpowie konkretną liczbę na pokrętle.'), [['Kalibruj opór', () => this.show('resistance'), 'main'], ['Później']]);
  },
  async connectHeart() {
    if (!Bike.supported) return this.connect();
    try { await bike.connectHeartRate(); this.hud.toast('Tętno połączone', 'Zobaczysz je podczas jazdy'); } catch (e) { if (e.name !== 'NotFoundError') S.dialog('Nie udało się połączyć tętna', h('p', e.message), [['Zamknij']]); }
  },

  // ---------- pokaz ----------
  startDemo() {
    audio.unlock();
    this.real = this.p; this.p = sampleProfile();
    this.demo = new DemoRider({ ftp: this.p.ftp, view: () => (this.held ? null : this.ride) });
    this.demo.addEventListener('data', e => this.feed(e.detail));
    this.demo.connect();
    this.link = { state: 'on', text: 'Pokaz' };
    this.backdrop(); this.show('home');
    S.dialog('Pokaz bez roweru', h('p', 'Jedzie za Ciebie komputer, a historia jazd jest przykładowa. Nic z pokazu nie trafi do Twojego profilu. Podczas jazdy przyciski − i + zmieniają siłę nóg.'), [['Pokaż mi grę', null, 'main']]);
  },
  stopDemo() {
    this.demo.disconnect(); this.demo = null; this.p = this.real; this.last = null;
    this.link = { state: 'off', text: 'Połącz rower' };
    if (this.p) { this.applySettings(); this.backdrop(); } this.back();
  },

  // ---------- jazda ----------
  feed(data) {
    this.input = data;
    this.onInput?.(data);
    if (!this.ride) return;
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
    if (this.link.state !== 'on') {
      this.afterLink = () => this.startRide(cfg);
      return S.dialog('Najpierw połącz rower', h('p', 'Pokręć chwilę korbą, żeby konsola się obudziła, i wybierz rower z listy.'), [['Połącz rower', () => this.connect(), 'main'], ['Zobacz pokaz', () => { this.afterLink = null; this.startDemo(); }], ['Wróć', () => { this.afterLink = null; }]]);
    }
    const { p } = this, rider = { ftp: p.ftp, mass: P.massOf(p) }, opts = { mode: cfg.mode, rider }, extra = { body: current(p)?.battery };
    // Trening i test zaczynają się od pytania o siły. Odpowiedź wraca tu jako cfg.level.
    if ((cfg.mode === 'trening' || cfg.mode === 'test') && cfg.level === undefined && p.settings.check) return this.show('before', cfg);
    let spec = cfg.spec;
    if (cfg.mode === 'wyscig') {
      const L = p.league;
      spec = P.stageSpec(p, cfg.stage);
      opts.rivals = lineup({ rivals: leagueRivals(L.division, L.season), seed: `${L.week}/${L.division}/${cfg.stage}`, ...rider, scale: p.raceScale, minutes: P.STAGES[cfg.stage].minutes });
      Object.assign(extra, { stage: cfg.stage, week: L.week, title: P.STAGES[cfg.stage].name });
    } else if (cfg.mode === 'trening' || cfg.mode === 'test') {
      const w = cfg.mode === 'trening' ? fit(workoutById(cfg.workout), cfg.level ?? 2, { bonus: mayAdd(p) }) : null, open = P.openBiomes(p);
      opts.steps = w ? w.steps : rampTest(p.ftp);
      if (w) extra.workout = w.id;
      if (w?.change && cfg.level < 2) extra.eased = true;
      extra.title = !w ? 'Test poziomu' : w.change && w.id === cfg.workout ? `${w.name}, ${cfg.level === 3 ? 'dłużej' : 'lżej'}` : w.name;
      // Trasa musi być dłuższa niż trening, żeby meta nie przerwała go wcześniej.
      spec = { v: 2, seed: `t${Date.now().toString(36)}`, kind: 'plaska', biome: open[p.rides.length % open.length], steep: 0.8, km: Math.ceil((w ? workoutSeconds(w) / 60 : 34) * 0.85) + 2 };
    }
    this.fullscreen(false);
    veil(true);
    await pause(60);
    this.last = cfg;
    const route = opts.route = getRoute(spec), known = p.routes[route.key];
    // W treningu i teście nie ma bram ani premii, liczy się tylko zadana moc.
    if (opts.steps) route.plain();
    // Bez własnego rekordu ściga się duch najszybszej osoby z domu.
    const rival = known?.ghost ? null : P.othersOn(route.key, this.others()).find(o => o.ghost);
    if (cfg.mode === 'wolna' && known?.ghost) Object.assign(opts, { ghost: known.ghost, best: known.best });
    else if (cfg.mode === 'wolna' && rival) Object.assign(opts, { ghost: rival.ghost, ghostName: rival.name });
    this.stage.setRoute(route);
    const ride = new Ride(opts);
    this.guide = new RideCoach(p, ride, { others: this.others() });
    this.extra = extra; this.held = false; this.dry = 0;
    let saves = 0;
    ride.on('zapis', () => { if (++saves % 2 === 0) this.keep(); });
    ride.on('meta', result => this.finish(result));
    this.hud.open(ride, { demo: Boolean(this.demo), album: p.postcards, knob: Resistance.from(p.opor?.points) });
    $('screen').replaceChildren(); this.screen = 'ride'; this.covered = false; this.onInput = null;
    history.pushState({ name: 'ride' }, '');
    this.ride = ride;
    if (this.input) ride.setInput(this.input);
    this.stage.update(ride, P.kitColors(p), 0.016); this.stage.warm(); prepareHeads();
    this.wake();
    await pause(120);
    veil(false);
  },
  keep() { if (this.ride && !this.demo && this.ride.samples.length >= 120 && this.ride.phase === 'jazda') P.keepPending({ ...this.ride.result(), ...this.extra }); },

  pause() {
    if (!this.ride || this.pauseBox) return;
    const { ride } = this;
    if (ride.phase === 'meta') return;
    this.held = true;
    const back = () => { this.pauseBox = null; this.held = this.link.state !== 'on'; if (this.held) this.pause(); };
    const buttons = [['Jedź dalej', back, 'main'], ['Zakończ i zapisz', () => { this.pauseBox = null; ride.samples.length >= 60 ? ride.stop() : this.leave(); }], ['Odrzuć jazdę', () => { this.pauseBox = null; this.leave(); }, 'warn']];
    if (this.link.state !== 'on') buttons[0] = ['Połącz rower', () => { this.pauseBox = null; this.afterLink = () => { this.held = false; this.hud.setLink(null); }; this.connect(); }, 'main'];
    this.pauseBox = S.dialog(this.link.state === 'on' ? 'Pauza' : 'Rower się rozłączył', h('p', ride.samples.length >= 60 ? 'Twój wynik czeka. Możesz wrócić na trasę albo zapisać to, co już jest.' : 'Jazda krótsza niż minuta się nie zapisze.'), buttons);
  },
  leave() { P.clearPending(); this.endRide(); this.backdrop(); this.show('home'); },
  endRide() { this.ride = this.guide = null; this.held = false; this.hud.close(); this.lock?.release(); this.lock = null; audio.setWind(0); },

  async finish(result) {
    const { ride } = this, quick = result.reason === 'przerwana';
    if (!quick) { this.stage.celebrate(ride.me.s + 6); result.place === 1 || result.mode !== 'wyscig' ? audio.fanfare() : audio.medal(3); await pause(5200); }
    if (this.ride !== ride) return;
    const { samples } = result, out = this.close({ ...result, ...this.extra });
    if (!this.demo) { this.save(); P.clearPending(); P.saveSamples(out.ride.id, samples).catch(() => {}); }
    this.endRide();
    this.show('summary', out);
    if (out.level.level > out.levelBefore) audio.medal(3);
    this.backdrop();
  },
  exportRide(r) {
    P.loadSamples(r.id).then(rows => rows ? download(`szprycha-${r.day}.tcx`, P.toTcx(r, rows), 'application/vnd.garmin.tcx+xml') : S.dialog('Brak zapisu', h('p', 'Szczegóły tej jazdy nie zachowały się na tym urządzeniu.'), [['Zamknij']]));
  },
  async exportBackup() {
    if (this.p) this.save();
    const all = await P.backup();
    if (!all.people.length) return S.dialog('Nie ma jeszcze czego zapisać', h('p', 'Kopia obejmuje osoby zapisane na tym urządzeniu, a pokaz się nie zapisuje.'), [['Zamknij']]);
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
      known.length ? h('p', 'Osoby, które już tu są, możesz zostawić albo zastąpić wersją z kopii.') : null, fresh.length ? h('p', 'Nowym osobom zegarek trzeba przypisać jeszcze raz, bo kopia nie zawiera kodu dostępu.') : null),
    [fresh.length ? [known.length ? 'Dodaj tylko nowe osoby' : 'Wczytaj', load(false), 'main'] : null, known.length ? [fresh.length ? 'Wczytaj wszystko i zastąp' : 'Zastąp wersją z kopii', load(true), 'warn'] : null, ['Anuluj']].filter(Boolean));
  },
  create(f) { P.addPerson({ ...P.newProfile(f), opor: P.brake() }); navigator.storage?.persist?.(); audio.unlock(); this.enter(P.current()); },
  async erase() { await P.erase(); location.reload(); },

  // ---------- ekran urządzenia ----------
  async fullscreen(toggle) {
    try {
      if (document.fullscreenElement) { if (toggle) await document.exitFullscreen(); return; }
      if (!toggle && !matchMedia('(pointer: coarse)').matches) return;
      await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
      await screen.orientation.lock?.('landscape');
    } catch { /* nie każda przeglądarka na to pozwala, gra działa i bez tego */ }
  },
  async wake() { try { this.lock = await navigator.wakeLock?.request('screen'); } catch { /* np. oszczędzanie baterii */ } },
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

function download(name, text, type) {
  const url = URL.createObjectURL(new Blob([text], { type })), a = h('a', { href: url, download: name });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

// ---------- pętla ----------
let last = 0, windAt = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const ms = now - last; last = now;
  if (app.covered || document.hidden) return;
  const dt = clamp(ms / 1000, 0.001, 0.5), { ride, stage } = app;
  if (ride) {
    // Po przycięciu obrazu fizyka nadrabia w krótkich krokach.
    if (!app.held) for (let left = dt; left > 1e-4 && app.ride; left -= 0.05) ride.step(Math.min(left, 0.05));
    if (!app.ride) return;
    const tip = app.held ? null : app.guide.tick(Math.min(dt, 0.5));
    if (tip) app.hud.coach(tip);
    stage.update(ride, P.kitColors(app.p), app.held ? 0 : Math.min(dt, 0.1));
    app.hud.update(dt, stage);
    if (now > windAt) { windAt = now + 250; audio.setWind(app.held ? 0 : ride.me.v); }
  } else stage.idle(app.model, P.kitColors(app.p ?? P.newProfile()), Math.min(dt, 0.1));
  if (ride || !halina()?.spare) stage.tune(ms); // przed rysowaniem, bo zmiana rozmiaru czyści obraz
  stage.render(dt);
}

// ---------- start ----------
function begin() {
  try { app.stage = new Stage($('scene')); } catch (e) {
    console.error(e);
    $('veilText').textContent = 'Nie udało się uruchomić grafiki 3D. Zamknij inne karty i odśwież stronę.';
    return;
  }
  app.hud = new Hud($('hud'), $('labels'), $('toasts'), {
    audio, camera: () => app.hud.toast('Kamera', app.stage.nextCamera(), { sec: 1.6 }), pause: () => app.pause(), celebrate: () => app.stage.celebrate(app.ride.me.s + 9),
    effort: d => { app.demo.effort = clamp(Math.round((app.demo.effort + d) * 10) / 10, 0.4, 1.5); app.hud.toast('Siła nóg w pokazie', `${Math.round(app.demo.effort * 100)}% FTP`, { sec: 1.6 }); },
  });
  bike.addEventListener('status', e => { if (!app.demo) app.setLink(e.detail); });
  bike.addEventListener('data', e => { if (!app.demo) app.feed(e.detail); });

  // Jedna osoba wchodzi od razu, przy kilku gra pyta, kto dziś jedzie.
  const all = P.people();
  if (all.length === 1) app.enter(all[0].id); else { app.backdrop(); app.back(); }
  app.stage.warm(); halina(); // model trenerki też powstaje za zasłoną
  requestAnimationFrame(t => { last = t; frame(t); veil(false); });

  addEventListener('popstate', () => {
    if (app.ride) { history.pushState({ name: 'ride' }, ''); app.pause(); } else if (app.screen !== 'home' && app.screen !== 'welcome') app.back();
  });
  document.addEventListener('visibilitychange', () => { if (document.hidden) app.keep(); else if (app.ride) app.wake(); });
  addEventListener('pointerdown', () => audio.unlock(), { once: true });
  addEventListener('keydown', e => { if (!app.ride || e.repeat) return; if (e.key === 'c') app.hud.actions.camera(); else if (e.key === ' ') { e.preventDefault(); app.ride.useBoost(); } else if (e.key === 'Escape') app.pause(); });
  if (location.protocol === 'https:' && 'serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
}
begin();
