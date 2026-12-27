// Przygody: jazdy inne niż zwykła trasa. Tu są tylko ekrany, zasady leżą w osobnych plikach (grupa.js i następne).

import { clamp, clock, count, num } from './util.js';
import { credit, dialog, options, sheet } from './screens.js';
import { PLACES, placeSpec } from './miejsca.js';
import { blaze, drawMap, gradeColor, h, icon, medal, meter } from './ui.js';
import { estimateTime } from './physics.js';
import { BIOMES, getRoute } from './route.js';
import { CLIMBS, SCALES, climbById, climbOfMonth, climbSpec, gainOf, logOf, prizeFor, reached, restart, scaleFor, scaleOpen, topOf } from './gory.js';
import { LEADERS, BONUS, tempoOf } from './grupa.js';
import { KINDS, LEGS, RANKS, enroll, legOpen, opensOn, over, standings, wearers } from './etapy.js';
import { TYPES, rivalById } from './rivals.js';
import { LEVELS, boardOf, levelOpen } from './tor.js';
import { NIGHTS, NIGHT_PRIZE, newYear, nightRide, nightSpec } from './sezon.js';
import { EFFORTS, ROLES } from './pogon.js';
import { talesOf } from './ciekawostki.js';
import { CITIES } from './miasta.js';
import * as P from './profile.js';

const seed = () => Math.random().toString(36).slice(2, 7);
const css = c => `#${c.toString(16).padStart(6, '0')}`;

export function adventures(app) {
  return sheet(app, 'Przygody', null, h('div.stack.przygody', nightCard(app), chases(app), sights(app), places(app), tourCard(app), courses(app), roads(app), climbs(app), groups(app)));
}

/** Najkrótszy opis tego, co teraz czeka w przygodach, na ekran główny. */
export function teaser(p, now = new Date()) {
  const t = p.tour;
  if (t && !over(t) && legOpen(t, t.done.length, now)) return `Czeka etap ${t.done.length + 1} z ${LEGS.length}: ${LEGS[t.done.length].name.toLowerCase()}`;
  return 'Ucieczka i pościg, wyścig wieloetapowy, tor z przeszkodami, słynne podjazdy i jazda w grupie';
}

// ---------- sylwester ----------
function nightCard(app) {
  const { p } = app, now = new Date(), fest = nightRide(p, now); if (!fest) return null;
  const got = p.nights[fest.year];
  return h('section.sec.sylwester', h('h2', icon('fajerwerk'), 'Jazda sylwestrowa'),
    h('p', `Nocny Wrocław, fajerwerki nad dachami i odliczanie do północy tuż przed metą.${newYear(now) ? ' Tylko do 6 stycznia.' : ''}`),
    h('div.grupy', NIGHTS.map(q => { const r = getRoute(nightSpec(q.id)); return h('button.grupka.torek', { onclick: () => app.startRide({ mode: 'wolna', night: q.id }) }, icon('fajerwerk'), h('b', q.name), h('span.big', `ok. ${num(Math.round(estimateTime(r, p.ftp * 0.72, P.bodyOf(p)) / 60))} min`), h('small', `${num(q.km, 1)} km. ${q.note}`)); })),
    h('p.cardline', icon('moneta'), h('span', got ? 'Nagroda za ten sylwester jest już Twoja. Pojechać można jeszcze raz.' : `Za pierwszą ukończoną: ${NIGHT_PRIZE.coins} dukatów${p.trophies.includes('sylwester') ? '' : ' i granatowa koszulka w złote grochy'}.`)));
}

// ---------- ucieczka i pościg ----------
function chases(app) {
  const { p } = app;
  return h('section.sec', h('h2', 'Ucieczka i pościg'), h('p', 'O wyniku decydują nogi. Przy każdym poziomie widzisz moc, z którą wychodzi remis, więc wystarczy trzymać trochę więcej.'),
    ROLES.map(r => [h('h3.rola', icon(r.icon), r.name, h('small', r.note)), h('div.grupy', EFFORTS.map(q => {
      const was = p.chases[`${r.id}/${q.id}`], coins = q.coins * (was?.won ? 1 : 2);
      return h('button.grupka.torek', { onclick: () => app.startRide({ mode: 'wolna', chase: { role: r.id, level: q.id, seed: seed() } }) }, icon(r.icon), h('b', q.name), h('span.big', `${num(Math.round((p.ftp * q.pct) / 5) * 5)} W`), h('small', `ok. ${q.minutes} min`),
        h('small.wynik', was?.won ? `${count(was.won, 'wygrana', 'wygrane', 'wygranych')}, następna: ${coins} dukatów` : `Za pierwszą wygraną: ${coins} dukatów`));
    }))]));
}

// ---------- zwiedzanie ----------
function sights(app) {
  const { p } = app;
  return h('section.sec', h('h2', 'Zwiedzanie z Haliną'), h('p', 'Przy każdym zabytku Halina opowie krótką ciekawostkę, za każdym razem inną. Poznane historie zostają w albumie przy pocztówce.'),
    h('div.grupy', CITIES.map(city => {
      const open = P.biomeOpen(p, city), { have, all } = talesOf(p, city);
      return h(`button.grupka.torek${open ? '' : '.zamknieta'}`, { disabled: !open, onclick: () => app.show('route', P.cityRoute(p, city)) }, icon('pocztowka'), h('b', BIOMES[city].name), h('span.big', `${have}/${all}`), h('small', !open ? `Otworzy się na poziomie ${BIOMES[city].level}` : have === all ? 'Wszystkie historie już znasz' : have ? 'Następne historie czekają' : 'Wszystkie historie przed Tobą'));
    })));
}

// ---------- prawdziwe ulice ----------
function places(app) {
  return h('section.sec', h('h2', 'Prawdziwe ulice'), Object.entries(PLACES).map(([id, q]) => {
    const spec = placeSpec(id), route = getRoute(spec), map = h('canvas'), best = app.p.routes[route.key]?.best;
    requestAnimationFrame(() => { const w = map.clientWidth; if (w) drawMap(map, route, { width: w, height: w * 0.6, small: w < 420 }); });
    return h('button.miejsce', { onclick: () => app.show('route', spec) }, map, h('span', h('b', q.name), h('small', `${q.city}, pętla ${num(route.length / 1000, 1)} km, ok. ${num(estimateTime(route, app.p.ftp * 0.72, P.bodyOf(app.p)) / 60)} min${best ? `. Twój rekord: ${clock(best)}` : ''}`), h('small', q.about)));
  }), Object.values(PLACES).map(credit));
}

// ---------- wyścig wieloetapowy ----------
const longDay = day => new Date(`${day}T12:00`).toLocaleDateString('pl-PL', { weekday: 'long', day: 'numeric', month: 'long' });
let shirts = 0;
/** Koszulka klasyfikacji jako mały rysunek. */
export function shirt(kind) {
  const q = RANKS[kind], id = `grochy${++shirts}`, box = document.createElement('div'), body = 'M9 4 4 7 1.500 14l4 1.800L7 13v15h18V13l1.500 2.800 4-1.800L28 7l-5-3c-1 2.200-3.500 3.500-7 3.500S10 6.200 9 4Z';
  box.innerHTML = `<svg class="koszulka" viewBox="0 0 32 32" role="img" aria-label="Koszulka ${q.who}">${q.design === 4 ? `<defs><pattern id="${id}" width="6" height="6" patternUnits="userSpaceOnUse"><circle cx="1.500" cy="1.500" r="1.350" fill="#d7263d"/><circle cx="4.500" cy="4.500" r="1.350" fill="#d7263d"/></pattern></defs>` : ''}<path d="${body}" fill="${css(q.color)}"/>${q.design === 4 ? `<path d="${body}" fill="url(#${id})"/>` : ''}<path d="${body}" fill="none" stroke="#14211d" stroke-opacity=".25"/></svg>`;
  return box.firstChild;
}
const rankText = (t, kind) => { const list = standings(t, kind), i = list.findIndex(r => r.me); return kind !== 'lider' && !list[i].value ? 'jeszcze bez punktów' : kind === 'lider' ? `${i + 1}. miejsce, ${i ? `strata ${clock(list[i].gap)}` : `przewaga ${clock(list[1].gap)}`}` : `${i + 1}. miejsce, ${count(list[i].value, 'punkt', 'punkty', 'punktów')}`; };

function tourCard(app) {
  const { p } = app, t = p.tour, n = t?.done.length ?? 0, live = t && !over(t), worn = live ? wearers(t).ja : null;
  const [title, note] = !t ? ['Siedem etapów w cztery tygodnie', 'Z tymi samymi rywalami od startu do finału. Do zdobycia trzy koszulki.'] : live ? [`Etap ${n + 1} z ${LEGS.length}: ${LEGS[n].name}`, `${legOpen(t, n) ? 'Można jechać.' : `Od: ${longDay(opensOn(t, n))}.`}${n ? ` Klasyfikacja generalna: ${rankText(t, 'lider')}.` : ''}`] : ['Wyścig ukończony', `Klasyfikacja generalna: ${rankText(t, 'lider')}. Możesz zapisać się na następną edycję.`];
  return h('section.sec', h('h2', 'Wyścig wieloetapowy'), h('button.wyscig', { onclick: () => app.show('tour') }, h('span.koszulki', worn ? shirt(worn) : KINDS.map(shirt)), h('span', h('b', title), h('small', note)), live ? h('span.big', `${n} / ${LEGS.length}`) : null));
}

let shown = 'lider';
export function tour(app) {
  const { p } = app, t = p.tour, n = t?.done.length ?? 0, done = t && over(t), last = p.tours.at(-1);
  const join = () => { enroll(p); shown = 'lider'; app.save(); app.show('tour'); };
  const rules = h('div.sec', h('h2', 'O co jedziesz'), h('div.list', KINDS.map(k => h('div.row.koszulkowy', shirt(k), h('span', h('b', `Koszulka ${RANKS[k].who}`), h('small', { lider: 'Najkrótszy łączny czas. Pierwsza trójka etapu dostaje 10, 6 i 4 sekundy bonifikaty.', sprint: 'Punkty za lotne premie na trasie i za miejsce na mecie.', gory: 'Punkty za kolejność na szczytach podjazdów.' }[k]))))),
    h('p', 'W koszulce, którą prowadzisz, jedziesz od następnego etapu. Kto wygra klasyfikację, dostaje ją na stałe do garażu.'));
  if (!t) return sheet(app, 'Wyścig wieloetapowy', null, h('div.cols',
    h('div.stack', h('div.sec', h('h2', 'Siedem etapów, jeden wynik'), h('p', 'Co tydzień otwierają się dwa etapy, a po trzech tygodniach finał. Czasy się sumują, więc liczy się każda sekunda. Etap czeka, aż go przejedziesz, więc przerwa niczego nie przekreśla.'), h('div.actions', { style: { marginTop: '.9rem' } }, h('button.btn.main', { onclick: join }, 'Zapisz się na start'))),
      h('div.list', LEGS.map((q, i) => h('div.row', h('span.big', `${i + 1}.`), h('span', h('b', q.name), h('small', q.note)), h('span.big', `ok. ${q.minutes} min`), h('span'))))), rules));

  const worn = n ? wearers(t) : {}, table = h('div.sec'), name = r => (r.me ? p.name || 'Ty' : rivalById(r.id).name);
  const draw = () => { const list = standings(t, shown); table.replaceChildren(options('Klasyfikacja', KINDS.map(k => ({ id: k, name: RANKS[k].name })), shown, v => { shown = v; draw(); }),
    h('table.klasyfikacja', h('tbody', list.map((r, i) => h(`tr${r.me ? '.me' : ''}`, h('td', `${i + 1}.`), h('td', name(r), worn[r.id] ? shirt(worn[r.id]) : null), h('td.r', shown === 'lider' ? (i ? `+${clock(r.gap)}` : clock(r.value)) : num(r.value))))))); };
  if (n) draw(); else table.replaceChildren(h('h2', 'Z kim jedziesz'), h('p', 'Ci sami rywale jadą z Tobą przez wszystkie etapy.'), h('div.list', t.rivals.map(id => { const r = rivalById(id); return h('div.row.koszulkowy', h('span', { style: { width: '1.1rem', height: '2.2rem', background: css(r.color) } }), h('span', h('b', r.name), h('small', `${TYPES[r.type].name}: ${TYPES[r.type].note}`))); })));
  const legs = h('div.list', LEGS.map((q, i) => {
    const past = t.done[i], open = legOpen(t, i), r = past || open ? getRoute(P.tourSpec(p, i)) : null, points = past ? [past.sprint.ja ? `sprint +${past.sprint.ja}` : '', past.gory.ja ? `góry +${past.gory.ja}` : ''].filter(Boolean).join(', ') : '';
    return h(`div.row${open || past ? '' : '.przyszly'}`, r ? blaze(r) : h('span.big', `${i + 1}.`), h('span', h('b', r ? `${i + 1}. ${q.name}` : q.name), h('small', past ? `${r.name}, ${clock(past.times.ja)}${points ? `, ${points}` : ''}` : r ? `${r.name}, ${num(r.length / 1000, 1)} km, ${num(r.ascent)} m w górę. ${q.note}` : q.note)),
      h('span.big', past ? `${past.place}. miejsce` : ''), open ? h('button.btn.main', { onclick: () => app.startRide({ mode: 'wyscig', tour: i }) }, 'Startuj') : past ? h('span') : h('small', i === n ? `Od: ${longDay(opensOn(t, i))}` : `ok. ${q.minutes} min`));
  }));
  app.save(); // trasa otwartego etapu właśnie się wylosowała i ma już taka zostać
  const quit = () => dialog('Wycofać się z wyścigu?', h('p', `Przepadnie ${count(n, 'przejechany etap', 'przejechane etapy', 'przejechanych etapów')} i miejsca w klasyfikacjach. Jazdy w historii zostaną.`), [['Jadę dalej'], ['Wycofaj się', () => { p.tour = null; app.save(); app.show('tour'); }, 'warn']]);
  return sheet(app, `Wyścig wieloetapowy, edycja ${t.no}`, null, h('div.cols.wide',
    h('div.stack', done ? h('div.sec.final', h('h2', last?.won.length ? `Wygrane klasyfikacje: ${last.won.map(k => RANKS[k].name.toLowerCase()).join(', ')}` : `Klasyfikacja generalna: ${last?.ranks.lider}. miejsce`), h('div.koszulki', (last?.won ?? []).map(shirt)), h('p', last?.won.length ? 'Zdobyte koszulki czekają w garażu.' : 'Następna edycja to nowe trasy i nowi rywale.'), h('div.actions', h('button.btn.main', { onclick: join }, 'Zapisz się na następną edycję')))
      : h('div.sec', h('h2', n ? `Po ${n}. etapie` : 'Pierwszy etap czeka'), h('p', n ? KINDS.map(k => `${RANKS[k].name}: ${rankText(t, k)}`).join('. ') + '.' : 'Każdy etap jedzie się raz, a przerwany można zacząć od nowa.')),
      h('div.sec', h('h2', 'Etapy'), legs), done ? null : h('div.actions', h('button.btn', { onclick: quit }, 'Wycofaj się'))),
    h('div.stack', table, rules)));
}

function groups(app) {
  const { p } = app, join = id => { const open = P.openBiomes(p, 'pagorki'); app.show('route', P.makeSpec(p, { seed: seed(), kind: 'pagorki', biome: open[Math.floor(Math.random() * open.length)], minutes: 30 }), id); };
  return h('section.sec', h('h2', 'Jazda w grupie'),
    h('p', `Dziewięcioro kolarzy jedzie równo, a tempo pasuje do Twojej mocy. Im dłużej jedziesz z nimi, tym więcej dukatów leży na drodze, aż do ×${num(BONUS.at(-1)[1], 1)}. Po ośmiu minutach możesz zarządzić postój na kawę i grupa poczeka.`),
    h('div.grupy', LEADERS.map(q => { const r = rivalById(q.id); return h('button.grupka', { onclick: () => join(q.id) }, h('i', { style: { background: css(r.color) } }), h('b', q.name), h('span.big', `${num(tempoOf(p.ftp, q))} W`), h('small', `Prowadzi ${r.name}. ${q.note}`)); })),
    p.totals.pack ? h('p.cardline', icon('grupa'), h('span', `W grupie masz już ${num(p.totals.pack / 60)} min.`)) : null);
}

// ---------- tor z przeszkodami ----------
function courses(app) {
  const { p } = app, b = boardOf(p);
  return h('section.sec', h('h2', 'Tor z przeszkodami'),
    h('p', 'Trzy pasy, na nich bidony, dopalenia i skocznie, a także bele siana, pachołki i błoto. Pas zmieniasz dotknięciem lewej albo prawej strony ekranu. Im równiej kręcisz, tym więcej punktów, a co poniedziałek czekają nowe tory.'),
    h('div.grupy', LEVELS.map((q, i) => {
      const best = b.best[q.id], open = levelOpen(p, q.id);
      return h(`button.grupka.torek${open ? '' : '.zamknieta'}`, { disabled: !open, onclick: () => app.startRide({ mode: 'wolna', course: q.id }) }, best?.medal ? medal(best.medal) : icon('stozek'), h('b', q.name), h('span.big', `${q.minutes} min`), h('small', q.note),
        h('small.wynik', !open ? `Otwiera go medal na torze: ${LEVELS[i - 1].name.toLowerCase()}` : best ? `Rekord tygodnia: ${num(best.score)} pkt` : `Pierwszy medal w tym tygodniu: ${count(q.coins, 'dukat', 'dukaty', 'dukatów')}`));
    })));
}

// ---------- rozjazdy ----------
const ROUTES = [[20, 2, 'Na krótką jazdę.'], [30, 3, 'W sam raz na zwykły dzień.'], [45, 5, 'Dla ciekawskich, co jest dalej.']];
function roads(app) {
  const { p } = app, go = (minutes, turns) => { const open = P.forkBiomes(p); app.startRide({ mode: 'wolna', spec: P.forkSpec(p, { seed: seed(), biome: open[Math.floor(Math.random() * open.length)], minutes, turns }) }); };
  return h('section.sec', h('h2', 'Droga z rozjazdami'),
    h('p', 'Co kilka minut droga dzieli się na dwie i to Ty wybierasz, którędy jedziesz: doliną czy pod górę. Obie drogi trwają podobnie długo, ale za trudniejszą jest większa nagroda. Każda taka jazda jest inna.'),
    h('div.grupy', ROUTES.map(([min, turns, note]) => h('button.grupka.torek', { onclick: () => go(min, turns) }, icon('rozjazd'), h('b', count(turns, 'rozjazd', 'rozjazdy', 'rozjazdów')), h('span.big', `${min} min`), h('small', note)))),
    p.forks.turns ? h('p.cardline', icon('rozjazd'), h('span', `Za Tobą ${count(p.forks.turns, 'rozjazd', 'rozjazdy', 'rozjazdów')}, trudniejsza droga wybrana ${count(p.forks.hard, 'raz', 'razy', 'razy')}.`)) : null);
}

// ---------- słynne podjazdy ----------
/** Góra narysowana z prawdziwych nachyleń. Jaśniejsza część to droga, która już za Tobą. */
function massif(q, scale = 100, share = 0) {
  const W = 300, H = 100, n = q.grades.length, box = document.createElement('div'), ys = [0]; for (const g of q.grades) ys.push(ys.at(-1) + g);
  const hi = Math.max(...ys), Y = v => H - 6 - (v / hi) * (H - 26) * (0.55 + 0.36 * scale / 100), X = i => (i / n) * W;
  const parts = q.grades.map((g, i) => `<path d="M${X(i).toFixed(1)} ${H}V${Y(ys[i]).toFixed(1)}L${(X(i + 1) + 0.4).toFixed(1)} ${Y(ys[i + 1]).toFixed(1)}V${H}Z" fill="${gradeColor((g / 1000) * scale / 100)}"/>`).join('');
  const f = clamp(share, 0, 1) * n, i = Math.min(n - 1, Math.floor(f)), at = share > 0 ? `<path d="M${X(f).toFixed(1)} ${H}V${(Y(ys[i] + (ys[i + 1] - ys[i]) * (f - i)) - 12).toFixed(1)}" stroke="#14211d" stroke-width="2.200" vector-effect="non-scaling-stroke"/><path d="M0 0H${X(f).toFixed(1)}V${H}H0Z" fill="#fff" opacity=".45"/>` : '';
  box.innerHTML = `<svg class="masyw" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true">${parts}${at}</svg>`;
  return box.firstChild;
}
const shareOf = (p, q, scale) => reached(p, q.id, scale) / (q.km * 1000);
/** Skala, którą warto pokazać najpierw: zaczęta, a jeśli takiej nie ma, to najwyższa zdobyta albo dobrana do siły. */
const liveScale = (p, q) => SCALES.findLast(s => reached(p, q.id, s) > 0) ?? null;
const topDone = (p, q) => SCALES.findLast(s => logOf(p, q.id).done[s]) ?? 0;

function climbs(app) {
  const { p } = app, best = climbOfMonth(), list = [best, ...CLIMBS.filter(q => q !== best)];
  return h('section.sec', h('h2', 'Słynne podjazdy'),
    h('p', 'Prawdziwe góry kilometr po kilometrze, w skali od 50 do 125%. Nie musisz wjechać za jednym razem: następna jazda rusza tam, gdzie skończyła się poprzednia.'),
    h('div.gory', list.map(q => {
      const live = liveScale(p, q), done = topDone(p, q), share = live ? shareOf(p, q, live) : 0;
      return h('button.gora', { onclick: () => app.show('climb', q.id) }, massif(q, 100, share), q === best ? h('span.znaczek', 'Podjazd miesiąca') : null, done ? medal(done >= 100 ? 3 : done >= 75 ? 2 : 1) : null,
        h('b', q.name), h('small', q.where), h('small', `${num(q.km, 1)} km, ${num(gainOf(q))} m w górę, średnio ${num(gainOf(q) / q.km / 10, 1)}%`), live ? meter(share) : null, live ? h('small', `W trakcie: ${Math.floor(share * 100)}% drogi w skali ${live}%`) : done ? h('small', `Zdobyte w skali ${done}%`) : null);
    })));
}

export function climb(app, id) {
  const { p } = app, q = climbById(id), log = logOf(p, id), body = h('div.podjazd');
  let scale = liveScale(p, q) ?? Math.max(topDone(p, q), scaleFor(P.wkgOf(p)));
  const fact = (name, value) => h('div', h('dt', name), h('dd', value));
  const draw = () => {
    const route = getRoute(climbSpec(id, scale)), at = reached(p, id, scale), share = at / route.length, all = estimateTime(route, p.ftp * 0.72, P.bodyOf(p)), left = Math.round((all * (1 - share)) / 60), done = log.done[scale], month = climbOfMonth() === q;
    const go = () => app.startRide({ mode: 'wolna', climb: { id, scale } });
    const note = s => (reached(p, id, s) ? `${Math.floor(shareOf(p, q, s) * 100)}% drogi` : log.done[s] ? `czas ${clock(log.best[s])}` : scaleOpen(p, id, s) ? { 50: 'łagodnie', 75: 'dla wytrwałych', 100: 'jak w naturze', 125: 'jeszcze stromiej' }[s] : 'po zdobyciu 100%');
    body.replaceChildren(massif(q, scale, share), h('div.kilometry', q.grades.map(g => h('span', num((g / 10) * scale / 100)))),
      h('dl', fact('kilometrów', num(q.km, 1)), fact('metrów w górę', num(gainOf(q, scale))), fact('średnio', `${num((gainOf(q, scale) / q.km) / 10, 1)}%`), fact(share ? 'minut do szczytu' : 'minut Twoim tempem', num(left)), fact('szczyt, metrów n.p.m.', num(topOf(q)))),
      options('Skala', SCALES.map(s => ({ id: s, name: `${s}%`, note: note(s), locked: !scaleOpen(p, id, s) })), scale, v => { scale = v; draw(); }),
      h('div.btns', h('button.btn.main', { onclick: go }, at ? `Jedź dalej od ${num(at / 1000, 1)} km` : 'Ruszaj na szczyt'),
        at ? h('button.btn.line', { onclick: () => dialog('Zacząć od dołu?', h('p', `Przejechane ${num(at / 1000, 1)} km tego podjazdu przepadnie. Jazdy w historii zostaną.`), [['Zostaw'], ['Od dołu', () => { restart(p, id, scale); app.save(); draw(); }, 'warn']]) }, 'Zacznij od dołu') : null),
      h('p', `${q.note} Po drodze mija się dziesięć bram, a każdy odcinek ma swój medal. ${left > 45 ? 'To długa droga, więc spokojnie podziel ją na kilka jazd: po zapisaniu ruszysz z tego samego miejsca.' : 'Jeśli zabraknie sił, zapisz jazdę i dokończ innego dnia.'}`),
      h('p.cardline', icon('moneta'), h('span', `Za szczyt ${num(prizeFor(q, scale, !done, month && log.month === undefined))} dukatów${month ? ', w tym miesiącu za pierwszy wjazd podwójnie' : done ? '' : ', bo to pierwszy raz w tej skali'}.`)),
      h('p.zrodlo', `Liczby pod górą to średnie nachylenie kolejnych odcinków w procentach. Profil policzony z map © autorzy OpenStreetMap i modelu terenu EU-DEM (Copernicus).`));
  };
  draw();
  return sheet(app, q.name, h('span', { style: { color: '#fff' } }, q.where), body);
}
