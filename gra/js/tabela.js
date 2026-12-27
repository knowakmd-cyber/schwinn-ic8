// Ekran rankingu: tabela, porównanie dwóch osób i najlepsze czasy na wspólnych trasach. Zasady leżą w ranking.js.

import { clock, count, num } from './util.js';
import { blaze, h, icon, medal, meter } from './ui.js';
import { dialog, face, options, sheet, shortDay } from './screens.js';
import { getRoute, specFromKey } from './route.js';
import { MEASURES, PERIODS, courses, duel, measureById, sharedClimbs, sharedRoutes, span, table, winners } from './ranking.js';

const view = { period: 'tydzien', measure: 'wysilek' }; // ostatni wybór zostaje do zamknięcia gry
const WHEN = { tydzien: 'W tym tygodniu', miesiac: 'W tym miesiącu', zawsze: 'Od początku' };
const PAST = { tydzien: 'Poprzednie tygodnie', miesiac: 'Poprzednie miesiące' };

export function ranking(app) {
  // Wyniki z innych urządzeń: przy wejściu na ekran gra pyta serwer, czy ktoś coś dorzucił.
  if (app.screen !== 'ranking' && !app.demo && app.cloud.on && Date.now() - app.cloud.at > 30e3) app.cloud.sync();
  const list = app.field(), now = new Date(), pick = part => { Object.assign(view, part); app.show('ranking'); };
  return sheet(app, 'Ranking', h('div.opts', PERIODS.map(q => h(`button.btn${q.id === view.period ? '.main' : ''}`, { 'aria-pressed': String(q.id === view.period), onclick: () => pick({ period: q.id }) }, q.name))),
    h('div.cols.wide.ranking', h('div.stack', chooser(pick), standings(app, list, now), hints(app, list)), h('div.stack', records(app, list, now), past(list, now))));
}

function chooser(pick) {
  const row = (label, list) => options(label, list.map(m => ({ id: m.id, name: m.name })), view.measure, id => pick({ measure: id }));
  return h('div.miary', row('Suma z jazd', MEASURES.filter(m => !m.power)), row('Najlepsza moc na kilogram przez', MEASURES.filter(m => m.power)));
}

/** Jedno zdanie o tym, jak stoi osoba, która właśnie gra. */
function headline(rows, m) {
  const me = rows.find(x => x.me), top = rows.filter(x => x.place === 1), names = list => list.map(x => x.name).join(', ');
  if (!me?.place) return `${me ? `${WHEN[view.period]} jeszcze bez Twojego wyniku. ` : ''}Na prowadzeniu: ${names(top)}, ${m.text(top[0].value)}.`;
  const step = v => m.text(Math.round(v * 10 ** m.digits) / 10 ** m.digits);
  if (me.place > 1) { const near = rows.filter(x => x.value > me.value).at(-1); return `Masz ${me.place}. miejsce. Przed Tobą: ${near.name}, różnica ${step(near.value - me.value)}.`; }
  if (top.length > 1) return `Remis na prowadzeniu: Ty i ${names(top.filter(x => !x.me))}.`;
  const next = rows.find(x => !x.me && x.place); return next ? `Prowadzisz! Za Tobą: ${next.name}, różnica ${step(me.value - next.value)}.` : rows.length > 1 ? 'Prowadzisz, bo nikt inny jeszcze nie jechał.' : 'Na razie prowadzisz bez rywali.';
}

function standings(app, list, now) {
  const m = measureById(view.measure), rows = table(list, m.id, view.period, now), me = rows.find(x => x.me);
  if (!rows.some(x => x.place)) return h('p.empty', view.period === 'zawsze' ? 'Tabela wypełni się po pierwszej jeździe.' : `${WHEN[view.period]} nikt jeszcze nie jechał. Pierwsza jazda daje prowadzenie.`);
  return h('div.sec', h('p.say', headline(rows, m)), h('div.miejsca', rows.map(x => h(`button.miejsce-w${x.me ? '.me' : ''}${x.place ? '' : '.bez'}`, { disabled: !me || x.me, onclick: () => versus(me, x, now), 'aria-label': `${x.place ? `${x.place}. miejsce: ` : ''}${x.name}, ${x.place ? m.text(x.value) : 'bez wyniku'}${me && !x.me ? '. Porównaj ze sobą' : ''}` },
    x.place && x.place < 4 ? medal(4 - x.place) : h('span.nr', x.place ? `${x.place}.` : '–'), face(x.p), h('span.kto', h('b', x.name), meter(x.share, x.me ? 'xp' : '')), h('span.big', x.place ? m.text(x.value) : 'bez wyniku', m.power && x.place && x.me ? h('small', `${num(Math.round(x.value * x.p.kg))} W`) : null)))));
}

/** Dwie osoby obok siebie. Watów innych osób nie pokazujemy, bo z nich i z mocy na kilogram wychodzi waga. */
function versus(me, x, now) {
  const d = duel(me, x, view.period, now), cell = (m, v, best) => h(`td.r${best ? '.lepszy' : ''}`, v ? m.text(v) : '–');
  dialog(`Ty i ${x.name}`, h('div.stack.pojedynek', h('p', `${WHEN[view.period]}: ${d.wins === d.losses ? 'remis' : d.wins > d.losses ? 'więcej wygranych masz Ty' : `więcej wygranych ma ${x.name}`}, ${d.wins} do ${d.losses}.`),
    h('table', h('thead', h('tr', h('th', ''), h('th.r', 'Ty'), h('th.r', x.name))), h('tbody', d.rows.map(q => h('tr', h('td', q.m.power ? `Moc, ${q.m.name}` : q.m.name), cell(q.m, q.a, q.lead > 0), cell(q.m, q.b, q.lead < 0))),
      d.routes ? h('tr', h('td', 'Szybciej na wspólnych trasach'), h(`td.r${d.routes.a > d.routes.b ? '.lepszy' : ''}`, count(d.routes.a, 'raz', 'razy', 'razy')), h(`td.r${d.routes.b > d.routes.a ? '.lepszy' : ''}`, count(d.routes.b, 'raz', 'razy', 'razy'))) : null))), [['Zamknij', null, 'main']]);
}

/** Pod tabelą: skąd się biorą punkty, a gdy brakuje rywali, skąd ich wziąć. */
function hints(app, list) {
  return [view.measure === 'wysilek' ? h('p.note', 'Wysiłek liczy, jak długo i jak mocno ktoś jechał w stosunku do własnych możliwości. Dzięki temu wygrać może każdy, a nie tylko najsilniejsza osoba.') : null,
    list.length < 2 ? h('div.sec', h('h2', 'Kogo dodać do rankingu?'), h('p', 'Każdy profil w grze trafia do tabeli sam.'), h('div.actions', { style: { marginTop: '.8rem' } }, h('button.btn.dark', { onclick: () => app.show('welcome', { more: true }) }, 'Dodaj profil'))) : null,
    app.demo || app.cloud.on ? null : h('div.sec', h('p', 'Osoby z innych urządzeń pojawią się tu po włączeniu zapisu na serwerze.'), h('div.actions', { style: { marginTop: '.8rem' } }, h('button.btn', { onclick: () => app.show('cloud') }, 'Zapis na serwerze')))];
}

/** Najlepszy wynik i strata pozostałych. */
const times = (list, first, rest) => h('ol.czasy', list.slice(0, 5).map((t, i) => h(`li${t.me ? '.me' : ''}`, h('span', `${i + 1}. ${t.name}`), h('em', i ? rest(t) : first(t)))));
const gaps = list => times(list, t => clock(t.time), t => `+${clock(t.time - list[0].time)}`);
function records(app, list, now) {
  const routes = sharedRoutes(list).slice(0, 5), climbs = sharedClimbs(list).slice(0, 5), tor = courses(list, now), open = (name, ...args) => (app.p ? () => app.show(name, ...args) : null);
  const row = (art, title, note, body, go) => h('button.rekord', { onclick: go, disabled: !go }, art, h('span', h('b', title), h('small', note), body));
  return h('div.stack',
    h('div.sec', h('h2', 'Czasy na trasach'), routes.length ? h('div.list', routes.map(q => { const r = getRoute(specFromKey(q.key)); return row(blaze(r), q.name, `${num(r.length / 1000, 1)} km`, gaps(q.times), open('route', specFromKey(q.key))); })) : h('p', 'Gdy dwie osoby przejadą tę samą trasę, zobaczysz tu ich czasy. Trasy innych osób czekają na ekranie „Nowa trasa”.')),
    climbs.length ? h('div.sec', h('h2', 'Słynne podjazdy'), h('div.list', climbs.map(q => row(icon('szczyt'), q.info.name, `${num(q.info.km, 1)} km, stromość ${q.scale}%`, gaps(q.times), open('climb', q.info.id))))) : null,
    tor.length ? h('div.sec', h('h2', 'Tor z przeszkodami, ten tydzień'), h('div.list', tor.map(q => row(icon('stozek'), q.level.name, `ok. ${q.level.minutes} min`, times(q.scores, t => `${num(t.score)} pkt`, t => `${num(t.score)} pkt`), open('adventures'))))) : null);
}

/** Kto wygrywał wcześniej w tej samej kategorii. */
function past(list, now) {
  const m = measureById(view.measure), rows = list.length > 1 ? winners(list, m.id, view.period, now) : []; if (!rows.length) return null;
  const last = to => { const [y, mo, d] = to.split('-').map(Number), q = new Date(y, mo - 1, d - 1, 12); return `${q.getDate()}.${String(q.getMonth() + 1).padStart(2, '0')}`; };
  const name = q => (view.period === 'miesiac' ? new Date(`${q.from}T12:00`).toLocaleDateString('pl-PL', { month: 'long', year: 'numeric' }) : `${shortDay(q.from)} do ${last(q.to)}`);
  return h('div.sec', h('h2', PAST[view.period]), h('ol.czasy.dawne', rows.map(q => h(`li${q.me ? '.me' : ''}`, h('small', name(q)), h('span', q.names.join(', ')), h('em', m.text(q.value))))));
}
