// Ekran „Dopisz przejazd”: kilka pytań o jazdę na innym rowerze i od razu widać, co z niej będzie. Zasady są w poza.js.

import { clamp, count, countsForGoal, dayKey, num, weekKey } from './util.js';
import { h, icon, pin, stepper } from './ui.js';
import { BACK, FELT, PLACES, TALK, blank, entryOf, firstDay, shiftDay, trouble, usual, worth } from './poza.js';
import { EFFORT } from './wysilek.js';
import { coachNote } from './trenerka.js';
import { dialog, options, sheet, shortDay } from './screens.js';
import { savedLine } from './zapis.js';
import * as P from './profile.js';

/** Opis wpisu w jednym wierszu, do kalendarza i listy jazd. */
export const outsideLine = r => ['Poza grą', `wysiłek ${FELT[r.rpe] ?? 'nieznany'}`, r.hr ? `tętno ${num(r.hr)}` : ''].filter(Boolean).join(', ');
export const outsideKm = r => `${r.about ? 'ok. ' : ''}${num(r.km, 1)}`;
export const outsideFix = (app, r) => h('button.btn', { onclick: () => app.show('outside', r.day, r) }, 'Popraw');
export const outsideDrop = (app, r) => h('button.btn', { onclick: () => dialog('Usunąć ten wpis?', h('p', `${r.name}, ${shortDay(r.day)}, ${num(r.sec / 60)} min. Zniknie razem z punktami, które dał. Tego nie da się cofnąć.`), [['Zostaw'], ['Usuń wpis', () => app.dropOutside(r), 'warn']]) }, 'Usuń');

const read = text => { const t = text.trim().replace(',', '.'); return t === '' ? null : /^\d+(\.\d*)?$/.test(t) ? Number(t) : NaN; };
const write = v => (v === null || Number.isNaN(v) ? '' : String(Math.round(v * 10) / 10).replace('.', ','));

/** day: dzień wybrany w kalendarzu. old: wpis do poprawienia. */
export function outside(app, day = dayKey(), old = null) {
  const { p } = app, today = dayKey(), e = old ? entryOf(old) : blank(day), body = h('div.stack.dopisz');
  let other = ![today, shiftDay(today, -1)].includes(e.day);
  const field = (id, label, key, { decimal = false, hint = '' } = {}) => h('div.field', h('label', { for: id }, label), h('input', {
    id, type: 'text', inputmode: decimal ? 'decimal' : 'numeric', maxlength: '6', autocomplete: 'off', enterkeyhint: 'done', placeholder: hint, value: write(e[key]),
    onkeydown: q => { if (q.key === 'Enter') q.target.blur(); }, oninput: q => { e[key] = read(q.target.value); sum(); },
  }));

  // Pytania, na które trzeba odpowiedzieć
  const when = h('div.stack.kiedy'), where = h('div'), hard = h('div.stack.trud'), extra = h('div.two'), panel = h('div.stack');
  const drawWhen = () => when.replaceChildren(options('Kiedy?', [{ id: today, name: 'Dziś' }, { id: shiftDay(today, -1), name: 'Wczoraj' }, { id: '', name: 'Inny dzień' }], other ? '' : e.day, v => { other = v === ''; e.day = v || shiftDay(today, -2); drawWhen(); sum(); }),
    ...(other ? [h('div.field', h('label', { for: 'p-dzien' }, 'Data przejazdu'), h('input', { id: 'p-dzien', type: 'date', min: firstDay(), max: today, value: e.day, onchange: q => { e.day = q.target.value; sum(); } }), h('small', `Do ${BACK} dni wstecz.`))] : []));
  const drawWhere = () => where.replaceChildren(options('Na czym?', PLACES, e.place, v => { e.place = v; drawWhere(); drawExtra(); sum(); }));
  const drawHard = () => hard.replaceChildren(options('Jak ciężko było?', EFFORT, e.rpe, v => { e.rpe = v; drawHard(); sum(); }), h('p.small', TALK[e.rpe]));
  const drawExtra = () => extra.replaceChildren(...[field('p-km', 'Dystans, km', 'km', { decimal: true, hint: 'policzę z czasu' }), e.place === 'teren' ? field('p-gora', 'W górę, m', 'up') : null, field('p-tetno', 'Średnie tętno', 'hr')].filter(Boolean));
  const minutes = h('input', { id: 'p-czas', type: 'text', inputmode: 'numeric', maxlength: '3', autocomplete: 'off', enterkeyhint: 'done', value: write(e.min), 'aria-label': 'Czas przejazdu w minutach', onkeydown: q => { if (q.key === 'Enter') q.target.blur(); }, oninput: () => { e.min = read(minutes.value); sum(); } });
  const step = d => { e.min = clamp((Math.round((e.min || 0) / 5) + d) * 5, 5, 720); minutes.value = write(e.min); sum(); };

  /** Podgląd: obciążenie, dystans, cel tygodnia. Zmienia się po każdym dotknięciu. */
  function sum() {
    const bad = trouble(e, new Date(), old), q = bad ? null : worth(p, e), mine = usual(p), same = p.rides.filter(r => r.day === e.day && r.id !== old?.id);
    panel.replaceChildren(...(bad ? [h('p.note.bad', { role: 'status' }, bad)] : [
      h('div.sec', h('h2', 'Co z tego będzie'), h('dl.facts', [['punktów wysiłku', num(q.load)], ['kilometrów', `${q.about ? 'ok. ' : ''}${num(q.km, 1)}`], ['punktów gry', `+${num(q.xp)}`]].map(([a, b]) => h('div', h('dt', a), h('dd', b))))),
      h('p', weekLine(q)), mine ? h('p.small', `Twoja zwykła jazda w grze to około ${num(mine)} punktów wysiłku.`) : null,
      same.length ? h('p.note', `Tego dnia ${same.length > 1 ? 'są już zapisane jazdy' : 'jest już zapisana jazda'}: ${same.map(r => `${r.name}, ${num(r.sec / 60)} min`).join('; ')}. ${old ? 'Ta zostanie osobno.' : 'Ta dopisze się osobno.'}`) : null,
    ].filter(Boolean)));
    done.disabled = Boolean(bad);
  }
  function weekLine(q) {
    const week = weekKey(new Date(`${e.day}T12:00`)), n = P.ridesInWeek(p, week).filter(r => countsForGoal(r) && r.id !== old?.id).length + 1, now = week === weekKey();
    if (q.sec < 480) return 'Do celu tygodnia i planu liczą się przejazdy od 8 minut.';
    return n > p.goal ? `${now ? 'Cel tego tygodnia' : 'Cel tamtego tygodnia'} jest już zrobiony, a to będzie jazda ponad plan.` : n === p.goal ? `Ten przejazd domknie cel ${now ? 'tego' : 'tamtego'} tygodnia: ${n} z ${p.goal}.` : `Cel ${now ? 'tego' : 'tamtego'} tygodnia: będzie ${n} z ${count(p.goal, 'jazdy', 'jazd', 'jazd')}.`;
  }
  const done = h('button.btn.main', { onclick: () => { if (trouble(e, new Date(), old)) return sum(); result(app.noteOutside(e, old)); } }, old ? 'Zapisz poprawkę' : 'Zapisz przejazd');

  function result(out) {
    const { ride } = out, wins = [], win = (left, title, note) => wins.push(h('div.win', left, h('span', h('b', title), note ? h('small', note) : null)));
    if (out.level.level > out.levelBefore) win(pin('strzalka', 5), `Poziom ${out.level.level}`, 'Nowe rzeczy czekają w garażu i w generatorze tras');
    for (const n of out.news) {
      if (n.kind === 'cel') win(pin('kalendarz', 5), 'Cel tygodnia osiągnięty', n.weeks > 1 ? `Seria: ${count(n.weeks, 'tydzień', 'tygodnie', 'tygodni')}` : '');
      if (n.kind === 'zadanie') win(pin('tarcza', 3), 'Zadanie wykonane', n.name);
      if (n.kind === 'miesiac') win(pin(n.icon, 6), 'Wyzwanie miesiąca zdobyte', n.name);
    }
    for (const b of out.badges) win(pin(b.badge.icon, b.tier), `${b.title} ${P.TIERS[b.tier - 1]}`, b.badge.note(b.badge.tiers[b.tier - 1]));
    if (out.team) win(pin('grupa', out.team.done ? 6 : 2), out.team.done ? `Drużyna u celu: ${out.team.trip.points.at(-1)[0]}!` : `Drużyna domowa: +${num(out.team.km, 1)} km`, out.team.next ? `Następny przystanek: ${out.team.next.name}, jeszcze ${num(Math.ceil(out.team.next.left))} km` : '');
    for (const q of out.trips ?? []) win(pin('moneta', 5), `Nagroda za wyprawę: ${count(q.coins, 'dukat', 'dukaty', 'dukatów')}`, q.trip.name);
    body.replaceChildren(...[
      h('div.sec', h('h2', old ? 'Poprawione' : 'Przejazd zapisany'), h('p', `${ride.name}, ${shortDay(ride.day)}, ${num(ride.sec / 60)} min, ${outsideKm(ride)} km. Wysiłek: ${num(ride.load)} pkt.`)),
      app.demo ? null : app.cloud.on ? savedLine(app) : h('div.note', 'Ten wpis jest na razie tylko na tym urządzeniu. Żeby zobaczyć go też na innych, połącz grę z serwerem zapisu.', h('div.actions', { style: { marginTop: '.7rem' } }, h('button.btn', { onclick: () => app.show('cloud') }, 'Zapis na serwerze'))),
      coachNote(app, out),
      h('ul.zysk', out.xp.filter(x => x.value).map(x => h('li', `${x.label} +${num(x.value)}`)), out.coins ? h('li', `Dukaty +${num(out.coins)}`) : null),
      wins.length ? h('div.wins', wins) : null,
      h('div.actions', h('button.btn.main', { onclick: () => app.back() }, 'Gotowe'), h('button.btn', { onclick: () => app.show('outside') }, 'Dopisz następny')),
    ].filter(Boolean));
    body.parentElement.scrollTop = 0;
  }

  drawWhen(); drawWhere(); drawHard(); drawExtra(); sum();
  body.append(h('div.cols',
    h('div.stack', when, where, h('div.pick', h('label', { for: 'p-czas' }, 'Ile minut?'), stepper(minutes, step, { less: 'Czas: mniej', more: 'Czas: więcej' })), hard),
    h('div.stack', h('div.sec', h('h2', 'Jeśli pamiętasz'), h('p', 'Te pola możesz zostawić puste.')), extra, panel, h('div.actions', done, old ? outsideDrop(app, old) : null),
      h('p.small', 'Liczy się do kalendarza, celu tygodnia, kondycji, planu Haliny i wyprawy drużyny. Nie zmienia FTP, rekordów mocy, tras ani rankingu, bo każdy rower mierzy inaczej.'))));
  return sheet(app, old ? 'Popraw przejazd' : 'Dopisz przejazd', null, body);
}
/** Przycisk do kalendarza, listy jazd i planu trenerki. */
export const outsideButton = (app, day, text = 'Dopisz przejazd na innym rowerze') => h('button.btn', { onclick: () => app.show('outside', day) }, icon('kolo'), text);
