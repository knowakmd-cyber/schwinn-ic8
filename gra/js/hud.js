// Ekran jazdy: liczby, cel, profil trasy, kolejność i komunikaty.
// Teksty zmieniają się najwyżej kilka razy na sekundę i tylko wtedy, gdy wartość jest inna.

import { clamp, clock, count, num, plural, rng } from './util.js';
import { h, icon, medal, drawProfile, gradeColor, meter } from './ui.js';
import { ZONES, isKey, stepName, zoneOf } from './training.js';
import { BOOSTS, MEDALS } from './ride.js';
import { SURFACES } from './plan.js';
import { LANDMARKS } from './miasta.js';
import { figure } from './trenerka.js';
import { rivalById } from './rivals.js';
import { COFFEE } from './grupa.js';
import { HEAD } from './pogon.js';
import { gatePoints } from './etapy.js';
import { NAMES } from './tor.js';
import { LOCK, LOOK } from './rozjazdy.js';
import { pace } from './opor.js';

const put = (el, text) => { if (el.textContent !== text) el.textContent = text; };
const scale = (el, v) => { const t = `scaleX(${clamp(v, 0, 1).toFixed(3)})`; if (el.style.transform !== t) el.style.transform = t; };
const move = (el, t) => { if (el.at !== t) { el.at = t; el.style.transform = t; } };
const show = (el, on) => { if (el.hidden === on) el.hidden = !on; };

/** Różnica czasu: krótka z dziesiątymi, dłuższa w całych sekundach. */
const lap = t => (t < 10 ? `${num(t, 1)} s` : t < 60 ? `${num(t)} s` : clock(t));

/** Najwyższy punkt drogi złożonej z odcinków i jej zarys do przycisku wyboru. */
const peak = parts => { let y = 0, top = 0; for (const p of parts) top = Math.max(top, y += p.len * p.grade); return top; };
function shape(parts, top) {
  const len = parts.reduce((a, p) => a + p.len, 0), Y = y => 38 - (Math.max(0, y) / top) * 34; let x = 0, y = 0, out = '';
  for (const p of parts) { const x1 = x + (p.len / len) * 100, y1 = y + p.len * p.grade; out += `<path d="M${x.toFixed(1)} 40V${Y(y).toFixed(1)}L${(x1 + 0.3).toFixed(1)} ${Y(y1).toFixed(1)}V40Z" fill="${gradeColor(p.grade)}"/>`; x = x1; y = y1; }
  return `<svg viewBox="0 0 100 40" preserveAspectRatio="none">${out}</svg>`;
}

export class Hud {
  constructor(root, labels, toasts, actions) {
    Object.assign(this, { root, labels, toasts, actions });
    this.tags = [0, 1, 2].map(() => { const d = h('div', { hidden: true }); labels.append(d); return d; });
  }

  open(ride, { demo = null, knob = null, album = {}, tale = null } = {}) {
    this.reset();
    this.ride = ride; this.wait = 0;
    this.album = album; this.tale = tale; this.knob = knob; this.felt = null; // opór w skali konsoli, gdy jest kalibracja
    this.roomy = Boolean(knob) || ride.mode === 'trening'; // w tych jazdach cel jest prawie zawsze, więc ma stałe miejsce
    this.random = rng(Date.now() & 0xffff);
    this.quipAt = 25;
    const E = this.E = {};
    const el = (name, node) => (E[name] = node);
    document.body.classList.toggle('tor', Boolean(ride.course)); document.documentElement.classList.add('jazda');
    const steer = (d, cls, name) => h(`button.ster.${cls}`, { onpointerdown: e => { e.preventDefault(); this.#steer(d); }, onkeydown: e => { if (e.key === 'Enter') this.#steer(d); }, 'aria-label': name }, h('i', icon('wstecz')));
    // Obroty i opór: nazwa, wartość teraz i pod nią cel, który wyróżnia sam żółty kolor.
    const gauge = (name, label) => h('div', h('span', label), el(name, h('b', '–')), el(`${name}Box`, h('p.cel', { hidden: true }, el(`${name}Goal`, h('strong', '')))));
    // replaceChildren wypisuje null jako tekst, dlatego puste miejsca trzeba odsiać.
    this.root.replaceChildren(...[
      ...(ride.course ? [el('left3', steer(-1, 'lewo', 'Zmień pas w lewo')), el('right3', steer(1, 'prawo', 'Zmień pas w prawo')), h('section.pl.pack', h('div.head', el('cScore', h('b', '0')), h('div', h('h2', `Tor: ${ride.course.level.name.toLowerCase()}`), el('cNext', h('span', '')))), el('cBar', meter(0)), el('cSay', h('p.say', '')))] : []),
      h('section.pl.effort',
        h('div.watts', el('power', h('b', '0')), h('span', 'W')),
        el('zones', h('div.zone', ZONES.map(() => h('i')))),
        el('zone', h('p.zonename', '')),
        h(`div.pair${knob ? '.three' : ''}`, gauge('cadence', 'obroty'), knob ? gauge('knob', 'opór') : null, h('div', h('span', 'tętno'), el('heart', h('b', '–'))))),
      el('goal', h('section.pl.goal', { hidden: true })), el('fork', h('section.wybor', { hidden: true })),
      h('section.pl.trip',
        h('div.speed', el('speed', h('b', '0')), h('span', ' km/h')),
        h('div.pair', h('div', el('time', h('b', '0:00')), h('span', 'czas')), h('div', el('left', h('b', '0')), el('leftNote', h('span', ride.climb ? 'km na szczyt' : 'km do mety'))))),
      el('rank', h('ol.pl.board-live')),
      ...(ride.group ? [h('section.pl.pack', h('div.head', el('pBonus', h('b', '×1')), h('div', h('h2', `Grupa: ${ride.group.info.name.toLowerCase()}`), el('pTempo', h('span', '')))), el('pBar', meter(0)), el('pNext', h('p', '')), el('pSay', h('p.say', '')))] : []),
      ...(ride.chase ? [h('section.pl.pack.pogon', h('div.head', el('hGap', h('b', '')), h('div', h('h2', ride.chase.flee ? 'Ucieczka' : 'Pościg'), el('hWho', h('span', '')))), el('hBar', meter(0)), el('hPace', h('p', '')), el('hSay', h('p.say', '')))] : []),
      h('section.pl.points',
        el('mult', h('div.mult', '×1')), h('span', 'Rytm'), h('div.coins', icon('moneta'), el('coins', h('span', '0'))),
        h('div', el('flow', meter(0)), el('xp', h('div.xp', '0 pkt')))),
      demo ? h('div.pm', h('button', { onclick: () => this.actions.effort(-0.1), 'aria-label': 'Lżej' }, '−'), h('button', { onclick: () => this.actions.effort(0.1), 'aria-label': 'Mocniej' }, '+'), h('button.czas', { onclick: e => { e.currentTarget.firstChild.textContent = `×${this.actions.pace()}`; }, 'aria-label': 'Przyspiesz czas' }, h('b', `×${demo.pace}`), h('small', 'czas'))) : null,
      h('div.tools',
        el('boost', h('button.boost', { hidden: true, onclick: () => ride.useBoost() })),
        ride.group ? el('coffee', h('button.kawa', { hidden: true, onclick: () => ride.group.stop() }, icon('kawa'), h('span', 'Postój'))) : null,
        h('button', { onclick: () => this.actions.photo(), 'aria-label': 'Zrób zdjęcie' }, icon('aparat')),
        h('button', { onclick: () => this.actions.camera(), 'aria-label': 'Zmień kamerę' }, icon('kamera')),
        h('button', { onclick: () => this.actions.pause(), 'aria-label': 'Pauza' }, icon('pauza'))),
      h('section.pl.hill', h('div.grade', el('grade', h('b', '0%')), el('gradeNote', h('span', 'płasko'))), el('profile', h('div.profile'))),
      el('count', h('div.bigcount', { hidden: true })),
      el('link', h('div.linkbar', { hidden: true })),
    ].filter(Boolean));
    E.flowBar = E.flow.firstChild;
    this.#profile();
    this.rows = Array.from({ length: 7 }, () => { const li = h('li', { hidden: true }, h('span'), h('span'), h('span.gap')); E.rank.append(li); return li; });
    this.overall = ride.general ? h('li.general', h('span'), h('span'), h('span.gap')) : null; if (this.overall) E.rank.append(this.overall);
    show(E.rank, !ride.steps && !ride.group && !ride.course && !ride.chase);
    this.root.hidden = false;
    this.toasts.replaceChildren();
    this.#wire(ride);
    this.update(0, null, true);
  }
  close() { document.body.classList.remove('tor', 'rozdroze'); document.documentElement.classList.remove('jazda'); for (const name of ['--pod', '--kom', '--gora', '--srodek', '--szer']) document.documentElement.style.removeProperty(name); this.watcher?.disconnect(); this.root.hidden = true; this.root.replaceChildren(); for (const t of this.tags) t.hidden = true; this.toasts.replaceChildren(); }

  #profile() {
    const { profile } = this.E, { ride } = this;
    const canvas = h('canvas');
    this.done = h('div.done'); this.dots = Array.from({ length: 10 }, (_, i) => h(i ? 'div.mark' : 'div.mark.me', { hidden: true }, h('i')));
    profile.append(canvas, this.done, ...this.dots.slice(1), this.dots[0]);
    if (ride.steps) {
      // W treningu na dole są kroki, a nie góry. Test pokazuje czternaście pierwszych stopni.
      const pct = s => s.pct ?? s.watts / ride.rider.ftp, steps = ride.mode === 'test' ? ride.steps.slice(0, 15) : ride.steps;
      const total = steps.reduce((a, s) => a + s.sec, 0), top = Math.max(1.25, ...steps.map(pct).filter(p => p < 1.6));
      canvas.remove();
      profile.prepend(h('div', { style: { position: 'absolute', inset: '0', display: 'flex', alignItems: 'flex-end', gap: steps.length > 30 ? '0' : '2px' } }, steps.map(s => h('i', { style: { display: 'block', width: `${(s.sec / total) * 100}%`, height: `${clamp(pct(s) / top, 0.12, 1) * 100}%`, background: ZONES[zoneOf(pct(s))].color } }))));
      this.total = total;
    }
    // Pełny ekran i obrót urządzenia przychodzą już po starcie jazdy, więc wymiary śledzi obserwator.
    this.watcher = new ResizeObserver(() => {
      this.pw = profile.clientWidth; this.gw = 0; this.place();
      if (!ride.steps) drawProfile(canvas, ride.route);
    });
    ride.on('droga', () => { this.span = null; drawProfile(canvas, ride.route); });
    for (const el of [profile, this.root, ...this.root.querySelectorAll('.effort, .trip, .goal, .wybor, .board-live, .pack, .linkbar')]) this.watcher.observe(el);
  }
  /** Ile miejsc i komunikatów mieści ten ekran (decyduje style.css) i gdzie kończy się to, co leży nad komunikatami. */
  place() {
    const css = getComputedStyle(this.root), read = (name, or) => Number(css.getPropertyValue(name)) || or, slots = read('--miejsca', 7); this.most = read('--komunikaty', 2);
    if (slots !== this.slots) { this.slots = slots; if (this.rows && !this.E.rank.hidden) this.#rank(); }
    let low = 0; for (const el of this.root.querySelectorAll(innerHeight > innerWidth ? '.effort, .trip, .goal, .wybor, .board-live, .pack' : '.goal, .wybor')) if (!el.hidden) low = Math.max(low, el.getBoundingClientRect().bottom);
    const under = (name, y) => document.documentElement.style.setProperty(name, y ? `calc(${y.toFixed(0)}px + .8rem)` : '0px');
    under('--pod', low); under('--kom', this.E.link.hidden ? low : this.E.link.getBoundingClientRect().bottom);
    this.#room();
  }
  /** Komunikaty stoją jak najwyżej, ale obok paneli, a nie na nich. Tu wychodzi góra, środek i szerokość wolnego miejsca. */
  #room() {
    const rem = parseFloat(getComputedStyle(document.documentElement).fontSize), gap = 0.8 * rem, box = s => [...this.root.querySelectorAll(s)].filter(e => !e.hidden).map(e => e.getBoundingClientRect()).filter(r => r.height);
    const low = s => Math.max(0, ...box(s).map(r => r.bottom)), [effort] = box('.effort'), [trip] = box('.trip'), [side] = box('.board-live, .pack'), link = low('.linkbar'); if (!effort) return;
    let from = effort.left, to = innerWidth - effort.left, top;
    if (innerWidth > innerHeight) { top = Math.max(link, low('.goal, .wybor')); from = effort.right + gap; to = trip ? trip.left - gap : innerWidth - from; }
    else {
      const main = low('.effort, .goal, .wybor'), wide = innerWidth >= 600 && trip && !link; top = Math.max(link, low('.effort, .trip, .goal, .wybor, .board-live, .pack'));
      if (wide && !side) { top = trip.bottom; from = effort.right + gap; this.most = 1; } else if (wide && side.bottom > main) { top = main; to = side.left - gap; }
    }
    const set = (name, v) => document.documentElement.style.setProperty(name, `${v.toFixed(0)}px`); set('--gora', top ? top + gap : effort.top); set('--srodek', (from + to) / 2); set('--szer', to - from);
  }

  #wire(ride) {
    const A = this.actions.audio;
    ride.on('meta', () => this.toasts.replaceChildren());
    ride.on('odliczanie', n => { if (n <= 5) A.beep(n === 0); });
    ride.on('faza', f => { if (f === 'jazda') { A.start(); if (ride.mode === 'wyscig') this.toast('Start!', 'Powodzenia na trasie'); } });
    ride.on('medal', m => {
      if (m.medal) A.medal(m.medal); else A.soft();
      const what = m.type === 'radar' ? `${num(m.kmh, 1)} km/h` : m.type === 'sprint' ? `${m.name}, ${num(m.time, 1)} s, ${num(m.watts)} W` : m.type === 'podjazd' || m.type === 'bruk' ? `${m.name}, ${clock(m.time)}, ${num(m.watts)} W` : `Wynik ${Math.round(m.share * 100)}%`;
      const head = { sprint: 'Sprint', podjazd: 'Podjazd', zajac: 'Pogoń za zającem', mlynek: 'Młynek', kontra: 'Trzymaj koło', bruk: 'Trudny odcinek', zrywy: 'Trzy zrywy', rowno: 'Równe tempo', radar: 'Radar' }[m.type];
      const duel = !m.ghost ? '' : `. ${m.ghost.beaten ? 'Duch pokonany' : Math.abs(m.ghost.by) < 0.05 ? 'Remis z duchem' : 'Duch był szybszy'}${m.ghost.by ? ` o ${lap(Math.abs(m.ghost.by))}` : ''}`;
      this.toast(m.medal ? `${head}: ${MEDALS[m.medal]}` : `${head} zaliczony`, `${what}, +${m.xp} pkt${duel}`, { art: medal(m.medal), sec: 5 });
      if (m.medal === 3) this.actions.celebrate();
    });
    ride.on('brama', ({ seg, place }) => { const v = gatePoints(seg.type, seg.gain, ride.final)[place - 1]; if (v) this.toast(seg.type === 'sprint' ? 'Lotna premia' : 'Premia górska', `${place}. miejsce, ${count(v, 'punkt', 'punkty', 'punktów')} do klasyfikacji`, { art: icon(seg.type === 'sprint' ? 'blyskawica' : 'szczyt') }); });
    ride.on('zabytek', id => {
      if (ride.mode === 'test') return;
      const { name, line } = LANDMARKS[id], fresh = !this.album[id];
      if (fresh) A.medal(1); else A.soft();
      A.say(name); this.toast(fresh ? `Nowa pocztówka: ${name}` : name, line, { art: icon('pocztowka'), sec: 6.5 });
      const story = this.tale?.(id); if (story) setTimeout(() => this.coach(story, 18, ride), 900); // Halina czeka, aż zniknie pocztówka
    });
    ride.on('miejsce', ({ name, text }) => { A.soft(); A.say(name); this.toast(name, text, { art: icon('mapa'), sec: 6 }); });
    ride.on('rozjazd', f => { A.step(); this.#choice(f); A.say(`Rozjazd. W lewo ${f.arms.L.type.toLowerCase()}, w prawo ${f.arms.R.type.toLowerCase()}`); });
    ride.on('kierunek', side => { A.tick(); this.#picked(side); });
    ride.on('wybor', a => { A.soft(); this.toast(a.name, a.hard ? `${a.type}, ${num(a.up)} m w górę. ${this.turn('Potem dokręć opór', ride.rider.ftp * 0.9, 76)}.` : 'Łagodna droga, trzymaj równe tempo', { art: icon(a.hard ? 'szczyt' : 'rozjazd'), sec: 4.5 }); });
    ride.on('nagroda', ({ coins, arm }) => { A.coin(); this.toast(`Koniec drogi: ${arm.name}`, `Nagroda: ${count(coins, 'dukat', 'dukaty', 'dukatów')}`, { art: icon('moneta'), sec: 4 }); });
    ride.on('polnoc', n => { this.toasts.replaceChildren(); A.beep(false); if (n === 10) A.say('Dziesięć, dziewięć, osiem'); });
    ride.on('dukat', () => A.coin());
    ride.on('zdobycz', e => { if (e.type === 'strzalki') A.boost(); else if (e.type === 'dukat') A.coin(); else if (e.type === 'skocznia') A.soft(); else A.pick(); this.pop(e.type === 'skocznia' ? `Skok ${num(e.m)} m, +${num(e.pts)}` : `+${num(e.pts)}`, e.type === 'skocznia' ? 'duzy' : ''); });
    ride.on('zderzenie', type => { A.thud(); this.pop(NAMES[type], 'zle'); });
    ride.on('skok', () => A.jump());
    ride.on('prog', m => { A.medal(m); this.toast(`Medal: ${MEDALS[m]}`, m < 3 ? 'Jedź dalej, jest jeszcze wyższy' : 'Lepszego już nie ma, teraz liczy się rekord', { art: medal(m), sec: 3.5 }); });
    ride.on('rytm', ({ multiplier, up }) => { if (up && ride.course) return this.pop(`Rytm ×${multiplier}`, 'duzy'); if (up) { A.step(); this.toast(`Rytm ×${multiplier}`, 'Kręć równo, punkty rosną szybciej'); } });
    ride.on('kieszen', b => this.toast(BOOSTS[b].name, `Dopalacz: ${BOOSTS[b].note.replace(/\d+ s$/, `${ride.boostTime(b)} s`)}. Użyj żółtym przyciskiem.`, { art: icon(b), sec: 5 }));
    ride.on('dopalacz', b => { if (b) A.boost(); });
    ride.on('zapowiedz', s => {
      A.step();
      if (s.type === 'bruk') { const { name, where } = SURFACES[s.surface]; A.say(`Zaraz ${name.toLowerCase()}`); this.toast(`Za chwilę: ${name.toLowerCase()}`, `${s.name}, ${num(s.s1 - s.s0)} m ${where}. Koła toczą się ciężej, więc dołóż mocy.`, { sec: 5 }); return; }
      A.say('Zaraz sprint'); this.toast('Za chwilę sprint', `${s.name}, 200 metrów na pełny gaz`, { sec: 5 });
    });
    ride.on('odcinek', s => {
      if (s.type === 'podjazd') { A.step(); A.say(`Podjazd, średnio ${Math.round(s.grade * 100)} procent`); this.toast(ride.climb ? s.name : `Podjazd: ${s.name}`, `${num(s.s1 - s.s0)} m, średnio ${num(s.grade * 100, 1)}%. ${this.turn('Dokręć opór', ride.group ? ride.group.watts * 1.1 : ride.rider.ftp * 0.92, 76)}.`, { sec: 6 }); }
      else if (s.type === 'bruk') { A.start(); this.toast(s.name, `Trzymaj opór${this.knob ? ` ok. ${this.knob.need(ride.rider.ftp * 1.02, 80)}` : ''} i nie zwalniaj aż do asfaltu`, { sec: 4 }); }
      else { A.start(); this.toast('Sprint!', 'Do niebieskiej bramy'); }
    });
    ride.on('zadanie', t => {
      A.step(); if (t.type === 'mlynek') this.mill = this.knob?.need(Math.max(ride.me.power, ride.rider.ftp * 0.5), t.cad);
      const text = { zajac: ['Goń zająca', `Trzymaj ok. ${t.watts} W${this.setting(t.watts)} i zbieraj dukaty`], mlynek: ['Młynek', `Zmniejsz opór${this.knob ? ` do ok. ${this.mill}` : ''} i kręć ${t.cad} lub szybciej`], kontra: [`Atakuje ${t.rider?.name}`, 'Siądź na kole i nie odpuszczaj'],
        zrywy: ['Trzy zrywy', `Trzy razy po 9 sekund, ok. ${t.watts} W${this.setting(t.watts, 100)}`], rowno: ['Równe tempo', `Trzymaj ${t.watts} W${this.setting(t.watts)} bez szarpania`], radar: ['Radar', `Rozpędź się do ${num(t.goal * 3.6)} km/h, zanim miniesz znak`] }[t.type];
      A.say(text[0]); this.toast(text[0], text[1], { sec: 5 });
    });
    ride.on('grupa', ({ inside, ahead }) => {
      if (ride.time < 20 || ride.segment?.seg.type === 'sprint') return;
      A.soft();
      if (inside) this.toast('Znów w grupie', 'Premia rośnie dalej'); else if (ahead) this.toast('Grupa została z tyłu', 'Zwolnij trochę, zaraz dojadą'); else this.toast('Grupa odjeżdża', 'Dołóż mocy. Zwolnią i poczekają na Ciebie.');
    });
    ride.on('premia', ({ bonus, up }) => { const n = num(bonus, bonus % 1 ? 1 : 0); if (up) { A.step(); this.toast(`Premia ×${n}`, 'Dukaty leżą teraz gęściej', { art: icon('moneta') }); } else this.toast(`Premia spadła do ×${n}`, 'Wróć do grupy, a znów urośnie'); });
    ride.on('kawa', ({ on, last, ready }) => {
      if (ready) { A.soft(); return this.toast('Pora na kawę?', 'Dotknij Postój, a grupa zaczeka trzy minuty', { art: icon('kawa'), sec: 5 }); }
      if (last) { A.tick(); return this.toast('Za pół minuty ruszamy', 'Dopij i wracaj na siodełko'); }
      A[on ? 'soft' : 'start'](); A.say(on ? 'Postój na kawę' : 'Ruszamy'); this.toast(on ? 'Postój na kawę' : 'Ruszamy!', on ? 'Grupa czeka razem z Tobą, a premia nie spada' : 'Rozpędzamy się spokojnie', { art: icon('kawa'), sec: 4 });
    });
    ride.on('pogawedka', r => this.quip(r));
    ride.on('pogon', e => {
      const [title, text, art, sound] = {
        start: ['Peleton ruszył', `Masz ${num(e.seconds ?? 0)} s przewagi. Obróć kamerę palcem, a zobaczysz, co robią.`, 'grupa', 'start'],
        zryw: ['Peleton przyspiesza', 'Dołóż mocy na pół minuty, potem im przejdzie', 'blyskawica', 'step'],
        zlapany: ['Peleton Cię dogonił', 'Schowaj się za plecami, odpocznij i spróbuj jeszcze raz', 'grupa', 'thud'],
        znowu: ['Znowu na czele', 'Teraz nie oglądaj się za siebie', 'blyskawica', 'start'],
        kontra: [`Kontratak: ${e.rider?.name}`, 'Złap koło, zanim urośnie przewaga', 'blyskawica', 'step'],
        mam: [`Złapany uciekinier: ${e.rider?.name}`, e.n < e.of ? `${e.n} z ${e.of}, następny jest przed Tobą` : 'Nikt już nie ucieka. Dowieź to do mety.', 'tarcza', null],
      }[e.type];
      if (sound) A[sound](); else A.medal(e.n);
      A.say(e.type === 'mam' ? (e.n < e.of ? 'Mamy go' : 'Wszyscy złapani') : title); this.toast(title, text, { art: icon(art), sec: 5 });
      if (e.type === 'mam') this.quip(e.rider);
    });
    ride.on('zryw', () => { A.start(); A.say('Teraz'); });
    ride.on('krok', ({ step, index }) => {
      // W serii krótkich odcinków wystarcza jedno słowo, bo resztę pokazuje panel u góry.
      const prev = ride.steps[index - 1], again = step.sec <= 30 && step.block && ride.steps[index - 2]?.block === step.block, title = step.set && step.no[0] === 1 ? `Seria ${step.set[0]} z ${step.set[1]}` : stepName(step), told = this.told === index;
      A.step();
      if (index && !again) this.toast(title, `${this.aim(step, isKey(step))}, ${clock(step.sec)}`);
      A.say(again ? step.label : told ? (step.set && step.no[0] === 1 ? title : prev.label === step.label ? 'Teraz' : step.label) : `${title}, ${this.aloud(step)}`);
    });
    ride.on('wyprzedzenie', ({ rider, up }) => {
      if (ride.time < 12) return;
      if (up) { A.soft(); if (ride.mode === 'wyscig') this.toast('Wyprzedzasz', rider.name, { sec: 2.2 }); }
      if (ride.time > this.quipAt && Math.abs(rider.s - ride.me.s) < 12) { this.quipAt = ride.time + 45; this.quip(rider); }
    });
  }

  toast(title, text, { art = null, sec = 3.4 } = {}) {
    while (this.toasts.children.length >= (this.root.hidden ? 2 : this.most ?? 2)) this.toasts.firstChild.remove();
    const t = h('div.toast', art, h('div', h('b', title), text));
    this.toasts.append(t);
    setTimeout(() => t.classList.add('out'), sec * 1000); setTimeout(() => t.remove(), sec * 1000 + 320);
  }
  /** Błysk i miniatura zdjęcia, które właśnie trafiło do albumu. */
  photo(q) {
    if (this.root.hidden) return;
    const flash = h('div.blysk'); this.root.append(flash); setTimeout(() => flash.remove(), 500); this.actions.audio.shutter();
    this.toast(q.auto ? 'Zdjęcie od fotografa' : 'Zdjęcie w albumie', q.title, { art: h('img.mini', { src: q.thumb, alt: '' }), sec: 3.2 });
  }
  /** Podpowiedź trenerki czeka, aż znikną inne komunikaty (a na telefonie w poziomie także wybór drogi), a po kilku sekundach przepada. */
  coach(tip, tries = 9, ride = this.ride) {
    if (this.ride !== ride || this.root.hidden || ride.phase === 'meta') return;
    if (this.toasts.children.length || (innerHeight <= 500 && !this.E.fork.hidden)) { if (tries) setTimeout(() => this.coach(tip, tries - 1, ride), 900); return; }
    const t = h('div.toast.halina', figure({ mood: tip.mood, part: 'glowa' }), h('div', tip.text)), sec = 3.5 + tip.text.length / 22;
    t.firstChild.classList.add('gada-chwile');
    this.toasts.append(t); this.actions.audio.say(tip.text); tip.told?.();
    setTimeout(() => t.classList.add('out'), sec * 1000); setTimeout(() => t.remove(), sec * 1000 + 320);
  }
  quip(r) {
    if (this.toasts.children.length >= (this.most ?? 2)) return;
    const t = h('div.toast.quip', h('div', h('b', r.name), `„${this.random.pick(r.quips)}”`));
    this.toasts.append(t);
    setTimeout(() => t.remove(), 4200);
  }
  /** „, opór ok. 42” albo nic, gdy nie ma kalibracji. */
  setting(watts, cad = 85) { return this.knob ? `, opór ok. ${this.knob.need(watts, cad)}` : ''; }
  /** Cel kroku w kilku słowach: moc albo obroty, a przy znanym oporze także liczba z konsoli. */
  aim(st, full = false) {
    const watts = this.ride.goalOf(st);
    return `${st.spin ? `${st.cad} obr./min` : `${num(watts)} W${full && st.cad ? `, ${st.cad} obr./min` : ''}`}${st.keep ? '' : this.setting(watts, st.cad)}`;
  }
  aloud(st) {
    const v = st.spin ? st.cad : this.ride.goalOf(st);
    return `${v} ${st.spin ? plural(v, 'obrót', 'obroty', 'obrotów') : plural(v, 'wat', 'waty', 'watów')}${st.keep ? '' : this.setting(this.ride.goalOf(st), st.cad).replace('ok.', 'około')}`;
  }
  turn(text, watts, cad = 85) { return this.knob ? `${text} do ok. ${this.knob.need(watts, cad)}` : text; }
  /** Rada do pokrętła: liczba z celu, a gdy opór już tam stoi, tylko drobna poprawka. */
  #twist(up) {
    const word = up ? 'Dokręć' : 'Zmniejsz', { want, felt } = this; if (want == null) return `${word} opór`;
    return felt !== null && (up ? want <= felt + 1.5 : want >= felt - 1.5) ? `${word} trochę opór` : `${word} opór do ok. ${want}`;
  }
  setLink(text) { put(this.E.link, text ?? ''); show(this.E.link, Boolean(text)); }

  update(dt, stage, force = false) {
    if (stage) { this.stage = stage; this.#names(stage); }
    this.wait -= dt;
    if (this.wait > 0 && !force) return;
    this.wait = 0.2;
    const { ride, E } = this, { me } = ride, ftp = ride.rider.ftp;
    put(E.power, num(Math.round(me.power))); put(E.cadence, num(Math.round(me.cadence)));
    put(E.heart, ride.input.heartRate ? String(ride.input.heartRate) : '–');
    const z = ride.group?.coffee ? -2 : me.power < 5 ? -1 : zoneOf(me.power / ftp);
    if (z !== this.zone) { this.zone = z; [...E.zones.children].forEach((c, i) => { c.style.background = i <= z ? ZONES[z].color : ''; }); put(E.zone, z === -2 ? 'Odpoczynek' : z < 0 ? 'Zacznij kręcić' : ZONES[z].name); }
    put(E.speed, num(me.v * 3.6)); put(E.time, clock(ride.time));
    if (ride.steps && ride.mode === 'trening') { put(E.left, clock(Math.max(0, this.total - ride.time))); put(E.leftNote, 'do końca'); }
    else if (ride.mode === 'test') { put(E.left, `${num(ride.minute.best)} W`); put(E.leftNote, 'najlepsza minuta'); }
    else put(E.left, num(Math.max(0, ride.route.length - me.s) / 1000, 1));
    const grade = (me.grade ?? 0) * 100;
    put(E.grade, `${num(Math.abs(grade) < 0.05 ? 0 : grade, 1)}%`);
    put(E.gradeNote, grade > 6 ? 'stromo' : grade > 2.5 ? 'pod górę' : grade > 1 ? 'lekko w górę' : grade < -1.5 ? 'w dół' : 'płasko');
    put(E.mult, `×${ride.multiplier}`); E.mult.classList.toggle('x3', ride.multiplier === 3);
    scale(E.flowBar, ride.flow / 100); put(E.xp, `${num(Math.round(ride.xp))} pkt`); put(E.coins, num(ride.coins));
    if (this.knob) this.#resistance(); this.#aims();
    this.#boost(); if (ride.crossroads) this.#road(); if (!ride.crossroads?.open) this.#goal(); this.#count(); this.#soon();
    if (ride.group) { this.#pack(); this.#marks(); }
    else if (ride.chase) { this.#hunt(); this.#marks(); }
    else if (ride.course) { this.#course(); this.#marks(); }
    else if (!ride.steps) { this.#rank(); this.#marks(); }
    else { const p = clamp(ride.time / this.total, 0, 1); scale(this.done, p); this.#mark(0, p, 0.05); }
  }

  /** Bieżący opór. Liczba zmienia się dopiero przy wyraźnej różnicy. */
  #resistance() {
    const { E, knob } = this, { me } = this.ride, r = me.cadence >= 45 ? knob.read(me.power, me.cadence) : null;
    this.felt = r === null ? null : this.felt === null ? r : this.felt + (r - this.felt) * 0.3;
    if (this.felt === null) { this.shown = null; put(E.knob, '–'); } else if (this.shown == null || Math.abs(this.felt - this.shown) > 0.7) { this.shown = Math.round(this.felt); put(E.knob, String(this.shown)); }
  }
  /** Do czego dążyć: obroty i opór, które razem dają właściwą moc. W treningu wynikają z kroku, a w wolnej jeździe z nachylenia drogi. */
  #aims() {
    const { ride, knob } = this, { me } = ride, st = ride.steps?.[ride.stepIndex], t = ride.target, a = ride.active, seg = ride.segment?.seg.type;
    let cad = null, set = null, less = 6, more = 8;
    if (ride.phase === 'meta' || ride.group?.coffee || (!t && (seg === 'sprint' || a?.type === 'radar'))) this.advice = null; // odpoczynek albo pełny gaz
    else if (a?.type === 'mlynek') { cad = a.cad; set = this.mill; less = 0; more = 99; }
    else if (a?.type === 'zrywy') { cad = a.on ? 100 : null; set = knob?.need(a.watts, 100); more = 99; }
    else if (t) {
      cad = t.cad ?? (knob ? 85 : null); if (t.spin) { less = 5; more = 10; }
      // Gdy w kroku zmieniają się tylko nogi, pokrętło zostaje tam, gdzie było.
      set = st?.keep && this.held != null ? this.held : knob?.need(t.watts, cad); if (!st?.keep) this.held = set;
    } else if (knob && seg === 'bruk') { cad = 80; set = knob.need(ride.rider.ftp * 1.02, cad); }
    else if (knob) {
      const { route } = ride, up = (route.heightAt(Math.min(me.s + 70, route.length)) - route.heightAt(me.s)) / 70, r = ride.group ? knob.need(Math.max(ride.group.head.now, 40), 85) : ride.chase ? knob.need(ride.chase.watts, 85) : knob.terrain(ride.rider.ftp, up);
      if (this.advice === null || Math.abs(r - this.advice) >= 3) { this.advice = r; this.rhythm = ride.group || ride.chase ? 85 : Math.round(pace(up) / 5) * 5; }
      cad = this.rhythm; set = this.advice;
    }
    this.want = set ?? null;
    this.#aim('cadence', cad, me.cadence, less, more); if (knob) this.#aim('knob', set, this.shown, 2, 2);
  }
  /** Cel pod wartością. Wartość robi się zielona, gdy trafia, i nie miga na samej granicy. */
  #aim(name, goal, now, less, more) {
    const { E } = this, box = E[`${name}Box`], on = goal != null, slack = this.hit[name] ? 2 : 0;
    show(box, on || this.roomy); box.classList.toggle('brak', !on); if (on) put(E[`${name}Goal`], String(goal));
    const hit = on && now != null && now >= goal - less - slack && now <= goal + more + slack;
    if (hit !== this.hit[name]) { this.hit[name] = hit; E[name].classList.toggle('dobrze', hit); }
  }

  #boost() {
    const { ride, E } = this, key = ride.boost ? `!${ride.boost.type}` : ride.pocket ?? '';
    show(E.boost, Boolean(key));
    if (key && key !== this.boostKey) { E.boost.replaceChildren(icon(key.replace('!', '')), h('span', BOOSTS[key.replace('!', '')].name)); E.boost.classList.toggle('live', key[0] === '!'); }
    this.boostKey = key;
    if (ride.boost) put(E.boost.lastChild, `${BOOSTS[ride.boost.type].name} ${Math.ceil(ride.boost.left)} s`);
  }

  /** Grupa: premia, tempo i to, gdzie jesteś względem reszty. */
  #pack() {
    const { ride, E } = this, g = ride.group, { next, coffee } = g, watts = Math.round(g.head.now / 5) * 5, one = v => num(v, v % 1 ? 1 : 0);
    put(E.pBonus, `×${one(g.bonus)}`); put(E.pTempo, coffee ? 'Postój na kawę' : ride.phase === 'gotowosc' ? `Prowadzi ${rivalById(g.info.id).name}` : `${num(Math.max(watts, 0))} W`);
    scale(E.pBar.firstChild, next ? next.share : 1); put(E.pNext, next ? `×${one(next.bonus)} za ${clock(next.left)}` : 'Najwyższa premia');
    put(E.pSay, coffee ? 'Premia czeka' : g.inside ? 'Jedziesz w grupie' : g.gap > 0 ? `${num(g.gap)} m do grupy, goń` : `Grupa ${num(ride.me.s - g.head.s)} m za Tobą`);
    E.pSay.classList.toggle('uwaga', !g.inside && !coffee);
    show(E.coffee, Boolean(coffee) || g.canStop); put(E.coffee.lastChild, coffee ? 'Jedziemy' : 'Postój');
  }

  /** Ucieczka albo pościg: różnica w sekundach, moc potrzebna do remisu i to, czy idzie w dobrą stronę. */
  #hunt() {
    const { ride, E } = this, c = ride.chase, { prey, flee, trend, wait } = c, sec = c.seconds, bad = flee ? sec < 0 : !prey, live = ride.phase === 'jazda';
    put(E.hGap, flee || prey ? `${num(Math.abs(sec))} s` : `${c.caught}/${c.list.length}`);
    put(E.hWho, flee ? (wait ? `Peleton rusza za ${Math.ceil(wait)} s` : bad ? 'za peletonem' : 'przed peletonem') : prey ? `za: ${prey.name}` : 'Wszyscy złapani');
    scale(E.hBar.firstChild, flee ? sec / (HEAD * 1.5) : prey ? 1 - c.gap / Math.max(prey.from, 60) : 1);
    put(E.hPace, `Na remis: ok. ${num(c.watts)} W`);
    const up = flee ? trend > 0.4 : trend < -0.4, down = flee ? trend < -0.4 : trend > 0.4;
    put(E.hSay, !live ? '' : c.surge && c.surge.t < 24 ? 'Peleton przyspiesza' : wait ? 'Jedź, póki czekają' : flee && bad ? 'Zaatakuj, gdy odpoczniesz' : !flee && !prey ? 'Dowieź to do mety' : up ? (flee ? 'Przewaga rośnie' : 'Zbliżasz się') : down ? (flee ? 'Przewaga maleje, dołóż' : 'Odjeżdżają, dołóż') : 'Bez zmian');
    E.hSay.classList.toggle('uwaga', live && (down || (flee && bad)));
  }

  // ---------- rozjazdy ----------
  #road() {
    const { ride, E } = this, c = ride.crossroads, on = c.open && ride.phase === 'jazda'; show(E.fork, on); document.body.classList.toggle('rozdroze', on); if (!on) return;
    this.goalKind = undefined; show(E.goal, false); scale(E.wBar.firstChild, clamp((c.left - LOCK) / (LOOK - LOCK), 0, 1)); put(E.wSay, `${c.picked ? 'Możesz jeszcze zmienić zdanie' : 'Wybierz drogę'}, ${num(Math.max(0, c.left - LOCK))} m`);
  }
  /** Dwie drogi do wyboru: jak się nazywają, ile w nich pod górę i co czeka na końcu. */
  #choice(f) {
    const { E, ride } = this, top = Math.max(45, ...['L', 'R'].map(k => peak(f.arms[k].parts))) * 1.12, far = Math.max(f.arms.L.len, f.arms.R.len);
    const card = side => {
      const a = f.arms[side], left = side === 'L';
      return h(`button.droga.${left ? 'lewo' : 'prawo'}`, { 'data-side': side, onpointerdown: e => { e.preventDefault(); ride.crossroads.pick(side); }, onkeydown: e => { if (e.key === 'Enter') ride.crossroads.pick(side); } },
        h('i.strzalka', icon('wstecz')), h('b', a.name), h('span', `${a.type}, ${num(a.len / 1000, 1)} km`), h('span', `${num(a.up)} m w górę`), Object.assign(h('i.rzut', { style: { width: `${(a.len / far) * 100}%` } }), { innerHTML: shape(a.parts, top) }), h('span.nagroda', icon('moneta'), `${a.prize} na końcu drogi`));
    };
    E.wBar = meter(1); E.wSay = h('p.say'); E.fork.replaceChildren(h('div.drogi', card('L'), card('R')), h('div.pasek', E.wSay, E.wBar)); this.#picked(ride.crossroads.picked);
  }
  #picked(side) { for (const b of this.E.fork.querySelectorAll('.droga')) b.classList.toggle('wybrana', b.dataset.side === side); }

  // ---------- tor z przeszkodami ----------
  #steer(d) { if (this.ride.course.steer(d) && navigator.vibrate) navigator.vibrate(12); }
  #course() {
    const { ride, E } = this, c = ride.course, goal = c.marks[c.medal], from = c.marks[c.medal - 1] ?? 0;
    put(E.cScore, num(c.score)); put(E.cNext, goal ? `${['do brązu', 'do srebra', 'do złota'][c.medal]} ${num(goal - c.score)} pkt` : 'masz złoto'); scale(E.cBar.firstChild, goal ? (c.score - from) / (goal - from) : 1);
    put(E.cSay, c.push > 0 ? 'Dopalenie!' : c.slow > 0 ? 'Błoto, dołóż mocy' : c.time < 12 ? 'Dotknij lewej lub prawej strony ekranu' : ride.multiplier < 3 ? 'Kręć równo, bidony będą warte więcej' : 'Każdy bidon liczy się potrójnie');
    E.cSay.classList.toggle('uwaga', c.slow > 0);
    // Na skrajnym pasie strzałka nic nie da, a zasłaniałaby kolarza.
    E.left3.classList.toggle('brzeg', c.at === 0); E.right3.classList.toggle('brzeg', c.at === 2);
  }
  /** Krótki napis nad kolarzem. */
  pop(text, cls = '') {
    const p = {}; if (this.root.hidden || !this.stage?.labelAt(this.ride.me, p)) return;
    const b = h(`b.plus${cls ? `.${cls}` : ''}`, { style: { left: `${p.x + (Math.random() - 0.5) * 50}px`, top: `${p.y - 14}px` } }, text); this.root.append(b); setTimeout(() => b.remove(), 900);
  }

  /** Uprzedza o następnym kroku: dziesięć sekund wcześniej głosem, a na trzy ostatnie tyka. Ręka zdąży wtedy na pokrętło. */
  #soon() {
    const { ride, E } = this, st = ride.steps?.[ride.stepIndex], next = ride.steps?.[ride.stepIndex + 1], A = this.actions.audio;
    if (!st || ride.phase !== 'jazda') return;
    const left = Math.ceil(ride.stepLeft);
    if (left === this.left) return;
    this.left = left;
    if (ride.mode === 'trening') E.gNext?.classList.toggle('zaraz', left <= 10 && Boolean(next));
    if (ride.mode === 'trening' && left === 10 && st.sec >= 45 && next) { this.told = ride.stepIndex + 1; A.say(`Za chwilę ${next.label === st.label ? '' : `${next.label.toLowerCase()}, `}${this.aloud(next)}`); }
    if (left > 0 && left <= 3 && st.sec > 10) A.tick();
  }

  /** Panel u góry: cel mocy, młynek, trzymanie koła albo sprint. */
  #goal() {
    const { ride, E } = this, t = ride.target, a = ride.active, seg = ['sprint', 'bruk'].includes(ride.segment?.seg.type) || (ride.segment && ride.pacer?.seg === ride.segment.seg) ? ride.segment : null, ghost = seg && ride.pacer?.seg === seg.seg ? ride.pacer : null;
    const rest = ride.group?.coffee, kind = rest ? 'kawa' : t ? 'moc' : a ? a.type : seg ? seg.seg.type : '';
    show(E.goal, Boolean(kind) && ride.phase !== 'meta');
    if (!kind) { this.goalKind = ''; return; }
    if (kind !== this.goalKind) {
      this.goalKind = kind; this.green = '';
      E.gHead = h('h2'); E.gRight = h('b'); E.gSay = h('p.say'); E.gNext = h('span.next');
      E.needle = h('i'); E.gBar = h('i');
      E.goal.replaceChildren(h('div.head', E.gHead, E.gRight), kind === 'moc' || kind === 'mlynek' ? (E.gauge = h('div.gauge', E.needle)) : h('div.bar', E.gBar), h('div', E.gNext, E.gSay));
    }
    const needle = v => move(E.needle, `translateX(${(clamp(v, 0, 1) * (this.gw ||= E.gauge.clientWidth)).toFixed(0)}px)`);
    // Zielone pole pokazuje dokładnie te granice, w których odcinek się liczy.
    const green = (from, to) => { const key = `${from}/${to}`; if (key === this.green) return; this.green = key; E.gauge.style.setProperty('--od', `${(clamp(from, 0, 1) * 100).toFixed(1)}%`); E.gauge.style.setProperty('--do', `${(clamp(to, 0, 1) * 100).toFixed(1)}%`); };
    const { me } = ride;
    const next = t && ride.mode === 'trening' ? ride.steps[ride.stepIndex + 1] : null, then = next ? `Potem: ${this.knob ? '' : `${next.label}, `}${this.aim(next).replace('obr./min', 'obr.')}` : '';
    if (kind === 'kawa') {
      put(E.gHead, 'Postój na kawę'); put(E.gRight, clock(rest.left));
      scale(E.gBar, rest.left / COFFEE.sec); put(E.gSay, 'Odpocznij. Zacznij kręcić, a grupa ruszy z Tobą.');
    } else if (kind === 'moc' && t.spin) {
      const r = me.cadence / t.cad, [lo, hi] = t.band, place = v => 0.5 + (v - 1) * 2;
      put(E.gHead, `${t.label}: ${t.cad} obr./min`); put(E.gRight, clock(Math.max(0, t.left)));
      needle(place(r)); green(place(lo), place(hi));
      put(E.gSay, r > hi ? 'Trochę wolniej' : r >= lo ? 'Dobrze, trzymaj tak' : me.power > t.watts * 1.25 ? this.#twist(false) : 'Kręć szybciej');
      put(E.gNext, then);
    } else if (kind === 'moc') {
      put(E.gHead, `${t.label}: ${num(t.watts)} W`); put(E.gRight, clock(Math.max(0, t.left)));
      const r = me.power / t.watts, [lo, hi] = t.band, place = v => 0.5 + (v - 1) * 1.2;
      needle(place(r)); green(place(lo), place(hi));
      const low = r < lo, high = r > hi, cad = t.cad ?? 85, { want } = this, more = this.#twist(true), less = this.#twist(false), legs = ride.mode === 'trening' && t.watts > ride.rider.ftp * 0.7 ? me.cadence - cad : 0;
      put(E.gSay, a?.type === 'zajac' ? (a.s - me.s > 22 ? 'Zając ucieka, przyspiesz' : low ? 'Trochę mocniej' : 'Świetnie, zbieraj dukaty')
        : ride.mode === 'test' && ride.under > 3 ? `Moc za niska, koniec testu za ${Math.max(1, Math.ceil(12 - ride.under))} s`
        : low ? (t.cad && me.cadence < t.cad - 7 && (!want || want <= this.felt + 1.5) ? 'Kręć szybciej' : more) : high ? (r < 1.35 && t.cad && me.cadence > t.cad + 9 && (!want || want >= this.felt - 1.5) ? 'Kręć wolniej' : less) : hi > 2 ? 'Tak jest, do końca!' : legs < -8 ? 'Moc dobra, szybsze nogi' : legs > 9 ? 'Moc dobra, wolniejsze nogi' : 'Dobrze, trzymaj tak');
      put(E.gNext, then);
    } else if (kind === 'mlynek') {
      put(E.gHead, `Młynek: ${a.cad} obr./min`); put(E.gRight, `${Math.max(0, Math.ceil(a.left))} s`);
      needle(0.5 + (me.cadence - a.cad - 4) / 40); green(0.4, 1);
      put(E.gSay, me.cadence >= a.cad ? 'Dobrze, trzymaj tak' : 'Mniejszy opór, szybsze nogi');
    } else if (kind === 'kontra') {
      const gap = a.rider.s - me.s;
      put(E.gHead, `Trzymaj koło: ${a.rider.name}`); put(E.gRight, `${Math.max(0, Math.ceil(a.left))} s`);
      scale(E.gBar, a.ok / a.sec); put(E.gSay, gap > 11 ? `${num(gap)} m straty, goń` : gap < 0 ? 'Prowadzisz' : 'Siedzisz na kole');
    } else if (kind === 'zrywy') {
      put(E.gHead, a.n ? `Zryw ${a.n} za Tobą, teraz oddech` : 'Trzy zrywy'); put(E.gRight, `${Math.max(0, Math.ceil(a.wait))} s`);
      scale(E.gBar, 1 - a.wait / (a.n ? 13 : 5)); put(E.gSay, a.wait < 4 ? 'Zaraz pełny gaz' : 'Kręć lekko');
    } else if (kind === 'radar') {
      put(E.gHead, `Radar: ${num(a.goal * 3.6, 1)} km/h`); put(E.gRight, `${num(Math.max(0, a.s1 - me.s))} m`);
      scale(E.gBar, me.v / a.goal); put(E.gSay, me.v >= a.goal ? 'Na złoto, trzymaj' : 'Rozpędzaj się do znaku');
    } else if (kind === 'bruk') {
      put(E.gHead, SURFACES[seg.seg.surface].name); put(E.gRight, `${num(Math.max(0, seg.seg.s1 - me.s))} m`);
      scale(E.gBar, (me.s - seg.seg.s0) / (seg.seg.s1 - seg.seg.s0));
      const r = seg.time > 1 ? seg.work / seg.time / ride.rider.ftp : 0;
      put(E.gSay, r >= 1.12 ? 'Na złoto!' : r >= 0.95 ? 'Na srebro' : r >= 0.8 ? 'Na brąz' : 'Dołóż mocy');
    } else if (kind === 'podjazd') {
      put(E.gHead, seg.seg.name); put(E.gRight, `${num(Math.max(0, seg.seg.s1 - me.s))} m`);
      scale(E.gBar, (me.s - seg.seg.s0) / (seg.seg.s1 - seg.seg.s0)); this.#duel(ghost);
      put(E.gNext, `Duch: ${ghost.info.name[0].toLowerCase()}${ghost.info.name.slice(1)}`);
    } else {
      put(E.gHead, 'Sprint'); put(E.gRight, `${num(seg.time, 1)} s`);
      scale(E.gBar, (me.s - seg.seg.s0) / (seg.seg.s1 - seg.seg.s0));
      const r = seg.time > 1 ? seg.work / seg.time / ride.rider.ftp : 0;
      put(E.gSay, r >= 1.85 ? 'Na złoto!' : r >= 1.45 ? 'Na srebro' : r >= 1.1 ? 'Na brąz' : 'Pełny gaz');
      if (ghost && seg.time > 1) put(E.gNext, ghost.gap >= 0 ? `Przed duchem ${lap(ghost.gap)}` : `Za duchem ${lap(-ghost.gap)}`);
    }
  }

  /** Pojedynek na podjeździe. Pierwsze sekundy nic jeszcze nie mówią. */
  #duel({ gap = 0, seg }) {
    const early = this.ride.segment.time < 6;
    put(this.E.gSay, early ? (seg.type === 'podjazd' ? 'Znajdź swoje tempo' : '') : gap > 0.5 ? `Prowadzisz o ${lap(gap)}` : gap < -0.5 ? `Tracisz ${lap(-gap)}` : 'Koło w koło z duchem');
  }

  #count() {
    const { ride, E } = this;
    let big = '', small = '';
    if (ride.phase === 'gotowosc') { big = ''; small = ride.mode === 'wyscig' ? 'Zacznij kręcić, a ruszy odliczanie' : 'Zacznij kręcić, żeby ruszyć'; }
    else if (ride.phase === 'odliczanie') big = String(Math.max(1, Math.ceil(ride.countdown)));
    else if (ride.group?.coffee) big = small = ''; // odliczanie jest w panelu u góry
    else if (ride.paused) small = ride.group ? 'Grupa zaczeka przed Tobą. Kręć, żeby jechać dalej' : 'Postój. Kręć, żeby jechać dalej';
    else if (ride.phase === 'meta' && ride.fest && ride.reason === 'meta') small = `Szczęśliwego Nowego Roku ${ride.fest.year}!`;
    else if (ride.midnight?.left) big = String(ride.midnight.left);
    else if (ride.phase === 'meta' && ride.chase && ride.reason === 'meta') { const c = ride.chase; big = c.flee ? '' : `${c.caught}/${c.list.length}`; small = c.won ? (c.flee ? 'Ucieczka udana!' : 'Wszyscy złapani!') : c.flee ? 'Peleton był szybszy' : c.caught ? 'Tylu udało się złapać' : 'Uciekinierzy byli szybsi'; }
    else if (ride.phase === 'meta') { big = ride.place ? `${ride.place}.` : ''; small = ride.place ? 'miejsce na mecie' : ride.reason === 'test' ? 'Koniec testu' : ride.reason === 'trening' ? 'Trening zrobiony' : ride.reason === 'przerwana' ? 'Koniec jazdy' : `Meta! ${clock(ride.time)}`; }
    const key = `${big}|${small}`;
    if (key !== this.countKey) { this.countKey = key; E.count.replaceChildren(big, h('small', small)); show(E.count, Boolean(big || small)); }
  }

  #rank() {
    const { ride, slots: n = 7 } = this, { me } = ride, up = n >> 1;
    let list;
    if (ride.mode === 'wyscig') {
      const all = ride.ranking(), i = all.indexOf(me), from = clamp(i - up, 0, Math.max(0, all.length - n));
      list = all.slice(from, from + n).map((r, k) => ({ r, place: from + k + 1 }));
    } else {
      const near = [...ride.riders, ...(ride.ghostRider ? [ride.ghostRider] : [])].filter(r => Math.abs(r.s - me.s) < 700 || r.ghost).sort((a, b) => b.s - a.s), i = near.indexOf(me);
      list = near.slice(Math.max(0, i - up), i + up + (n < 7 ? 1 : 0)).map(r => ({ r, place: '' }));
    }
    this.rows.forEach((li, k) => {
      const it = list[k];
      show(li, Boolean(it));
      if (!it) return;
      const { r, place } = it, [a, b, c] = li.children;
      const look = `${r.me ? 'me' : r.ghost ? 'duch' : ''}|${place || r.me ? '' : `#${r.color.toString(16).padStart(6, '0')}`}`;
      if (li.dataset.look !== look) { li.dataset.look = look; [li.className, a.style.background] = look.split('|'); }
      put(a, place ? `${place}.` : ''); put(b, r.me ? 'Ty' : r.name);
      const d = r.s - me.s, t = Math.abs(d) / Math.max(me.v, 3);
      put(c, r.me ? '' : r.done ? 'meta' : t < 0.5 ? 'obok' : `${d >= 0 ? '+' : '−'}${t < 60 ? `${num(t)} s` : clock(t)}`);
    });
    if (!this.overall) return;
    // Klasyfikacja generalna na żywo: czas sprzed etapu i to, co teraz dzieli Was na drodze.
    const G = ride.general, others = ride.riders.filter(r => !r.me).map(r => G[r.id] - (r.s - me.s) / Math.max(me.v, 3) - G.ja), place = others.filter(d => d < 0).length + 1, best = Math.min(...others), [a, b, c] = this.overall.children;
    put(a, `${place}.`); put(b, 'w generalnej'); put(c, place === 1 ? 'prowadzisz' : `−${-best < 60 ? `${num(-best)} s` : clock(-best)}`);
  }

  #mark(i, share, y) {
    const d = this.dots[i], box = this.E.profile, w = (this.pw ??= box.clientWidth);
    show(d, true); move(d, `translateX(${(clamp(share, 0, 1) * w).toFixed(1)}px)`); const top = (y * 100).toFixed(1); if (d.top !== top) { d.top = top; d.firstChild.style.top = `${top}%`; }
  }
  #marks() {
    const { ride } = this, L = ride.route.length;
    scale(this.done, ride.me.s / L);
    if (!this.span) { let lo = Infinity, hi = -Infinity; for (let s = 0; s < L; s += 40) { const y = ride.route.heightAt(s); lo = Math.min(lo, y); hi = Math.max(hi, y); } this.span = [lo, Math.max(hi - lo, 28)]; }
    const top = s => clamp(0.9 - ((ride.route.heightAt(clamp(s, 0, L)) - this.span[0]) / this.span[1]) * 0.85 - 0.1, 0, 0.9);
    this.#mark(0, ride.me.s / L, top(ride.me.s));
    const others = ride.mode === 'wyscig' ? ride.riders.filter(r => !r.me) : ride.chase ? (ride.chase.flee ? [ride.chase.head] : ride.chase.list) : ride.ghostRider ? [ride.ghostRider] : [];
    for (let i = 1; i < this.dots.length; i++) {
      const r = others[i - 1];
      if (r) { this.#mark(i, r.s / L, top(r.s)); if (this.dots[i].dataset.c !== String(r.color)) { this.dots[i].dataset.c = r.color; this.dots[i].firstChild.style.background = `#${r.color.toString(16).padStart(6, '0')}`; } } else show(this.dots[i], false);
    }
  }

  #names(stage) {
    const { ride } = this, { me } = ride, p = {};
    const taken = [];
    const near = ride.phase !== 'jazda' ? [] : [...(ride.group ? [ride.group.head] : ride.chase?.flee ? [ride.chase.head] : ride.riders), ...(ride.ghostRider ? [ride.ghostRider] : [])].filter(r => !r.me && r.s > me.s - 2 && r.s < me.s + 75).sort((a, b) => a.s - b.s).slice(0, 3);
    this.tags.forEach((tag, i) => {
      const r = near[i];
      if (!r || !stage.labelAt(r, p)) return show(tag, false);
      show(tag, true); put(tag, r.name);
      // W grupie etykiety układają się jedna nad drugą.
      let y = p.y;
      for (const [x0, y0] of taken) if (Math.abs(x0 - p.x) < 170 && Math.abs(y0 - y) < 30) y = y0 - 30;
      taken.push([p.x, y]);
      move(tag, `translate(${p.x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -100%) scale(${clamp(16 / p.d, 0.62, 1.05).toFixed(2)})`);
    });
  }
  reset() { this.told = this.left = undefined; this.shown = this.advice = this.held = this.want = this.mill = null; this.hit = {}; this.span = null; this.pw = this.gw = undefined; this.zone = undefined; this.countKey = undefined; this.goalKind = undefined; this.boostKey = undefined; }
}
