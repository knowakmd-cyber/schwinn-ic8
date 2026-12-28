// Szczegóły treningu przed startem i wynik kolejnych odcinków po jeździe.

import { clock, count, num } from './util.js';
import { h } from './ui.js';
import { FORMS, LADDERS, isKey, outline, workoutById, workoutSeconds } from './training.js';
import { Resistance } from './opor.js';
import { PROOF, SCIENCE } from './badania.js';
import { heartAim } from './wysilek.js';
import { workoutFor } from './trener.js';
import { options, sheet, stepBars } from './screens.js';

const minutes = w => Math.round(workoutSeconds(w) / 60);
const range = (a, b, unit = '') => (a === b ? `${num(a)}${unit}` : `${num(a)} do ${num(b)}${unit}`);
/** Czas wiersza: jeden odcinek, kilka takich samych albo lista różnych, jak w drabinie. */
function length({ secs, times }) {
  const lo = Math.min(...secs), hi = Math.max(...secs);
  if (lo === hi) return times > 1 ? `${times} × ${clock(lo)}` : clock(lo);
  if (times > 1) return `${clock(lo)} do ${clock(hi)}`;
  if (secs.length > 9) return `${secs.length} × ${lo} do ${hi} s`;
  return hi <= 60 ? `${secs.join(', ')} s` : secs.map(s => clock(s)).join(', ');
}

/** Trening z bliska: co po kolei, z jaką mocą i jakim oporem. Wersję można zmienić przed startem. */
export function workout(app, id) {
  const { p } = app, knob = Resistance.from(p.opor?.points), page = h('div.cols');
  const root = sheet(app, 'Plan treningu', null, page);
  const draw = w => {
    const forms = w.kind ? FORMS.map(f => (f === w.form ? w : workoutFor(p, w.kind, undefined, f))) : [], key = w.steps.filter(isKey), work = key.reduce((a, s) => a + s.sec, 0), spin = key.some(s => s.spin), beat = heartAim(p, w.kind);
    const row = r => {
      const watts = [r.lo, r.hi].map(v => Math.round(v * p.ftp)), need = knob ? [knob.need(watts[0], r.cads[0]), knob.need(watts[1], r.cads.at(-1))].sort((a, b) => a - b) : null;
      return h(`tr${r.key ? '.mocny' : ''}`, h('td', r.label), h(`td.r${r.times > 1 || Math.min(...r.secs) === Math.max(...r.secs) ? '' : '.lista'}`, length(r)), h('td.r', range(...watts, ' W')), h('td.r', range(Math.min(...r.cads), Math.max(...r.cads))), need ? h('td.r', r.keep ? 'bez zmian' : range(...need)) : null);
    };
    page.replaceChildren(
      h('div.stack',
        h('div.sec', h('h2', w.name), h('p', w.why)),
        stepBars(w.steps),
        h('dl.facts', [[`${minutes(w)} min`, 'razem'], work ? [clock(work), spin ? 'na szybkich nogach' : 'mocnej jazdy'] : null, w.kind ? [`${w.level} z 10`, 'stopień'] : null].filter(Boolean).map(([v, t]) => h('div', h('dt', t), h('dd', v)))),
        forms.length ? options('Wersja', forms.map(f => ({ id: f.form, name: LADDERS[f.kind].forms[f.form].tag, note: `${minutes(f)} min` })), w.form, f => draw(forms.find(x => x.form === f))) : null,
        w.tip ? h('p.note', h('b', 'Halina radzi: '), w.tip) : null,
        beat ? h('p', `Pod koniec mocnych odcinków tętno powinno dojść do ${beat[0]}–${beat[1]}.`) : null,
        h('div.actions', h('button.btn.main', { onclick: () => app.startRide({ mode: 'trening', workout: w.id }) }, 'Start'))),
      h('div.sec', h('h2', 'Po kolei'),
        h('table.kroki', h('thead', h('tr', h('th', 'Odcinek'), h('th.r', 'Czas'), h('th.r', 'Moc'), h('th.r', 'Obroty'), knob ? h('th.r', 'Opór') : null)),
          outline(w).map(g => h('tbody', g.head ? h('tr.grupa', h('td', { colSpan: knob ? 5 : 4 }, g.head)) : null, g.rows.map(row)))),
        h('p.dopisek', `Moce są policzone z Twojego FTP: ${num(p.ftp)} W.${knob ? ' Opór to przybliżona liczba z konsoli.' : ' Po kalibracji oporu zobaczysz tu też liczbę do ustawienia na konsoli.'}`)));
  };
  draw(workoutById(id));
  return root;
}

/** Na czym opierają się treningi: zasada, siła dowodów i źródła. */
export function science(app) {
  return sheet(app, 'Na czym to się opiera', null, h('div.stack',
    h('p.say', 'Przy każdej zasadzie widać, czy stoją za nią badania, czy głównie praktyka trenerska.'),
    h('div.nauka', SCIENCE.map(q => h('div', h(`span.dowod.${q.proof}`, PROOF[q.proof]), h('h2', q.name), h('p', q.text), h('p.zrodlo', q.from.map(([who, doi]) => h('a', { href: `https://doi.org/${doi}`, target: '_blank', rel: 'noopener' }, who)))))),
    h('p.note', 'Publikacje pochodzą z bazy PubMed, stan z grudnia 2026. Plan powstaje z prostych zasad i Twoich jazd, więc nie zastępuje porady lekarza ani trenera, który Cię widzi.')));
}

/** Odcinek po odcinku: ile miało być, ile wyszło i jaka część czasu była w celu. */
export function partsTable({ parts }) {
  if (!parts?.length) return null;
  const unit = parts[0].spin ? 'obr./min' : 'W', many = parts.length > 1, beats = parts.some(q => q.top);
  return h('table.odcinki', h('thead', h('tr', h('th', 'Odcinek'), h('th.r', 'Cel'), h('th.r', 'Wyszło'), beats ? h('th.r', 'Tętno do') : null, h('th.r', 'Czas w celu'))),
    h('tbody', parts.map((q, i) => h('tr', h('td', `${q.name}${many ? ` ${i + 1}` : ''}`), h('td.r', `${num(q.goal)} ${unit}`), h('td.r', `${num(q.got)} ${unit}`), beats ? h('td.r', q.top ? num(q.top) : '–') : null, h('td.r', h('span.trafienie', { style: { '--v': `${Math.round(q.hit * 100)}%` } }), h('span.procent', `${Math.round(q.hit * 100)}%`))))));
}
/** Jedno zdanie nad tabelą, żeby nie trzeba było jej czytać. */
export function partsLine({ parts }) {
  const good = parts.filter(q => q.hit >= 0.8).length;
  return good === parts.length ? 'Każdy odcinek w celu.' : good ? `W celu: ${count(good, 'odcinek', 'odcinki', 'odcinków')} z ${parts.length}.` : 'Tym razem żaden odcinek nie trafił w cel na dłużej.';
}
