// Ekran kalibracji oporu: pomiary przy znanych ustawieniach pokrętła, a potem porównanie odczytu z konsolą.

import { clamp, dayKey, num } from './util.js';
import { h, lineChart, meter, stepper } from './ui.js';
import { PLAN, Resistance, Steady, addPoint, conflict } from './opor.js';
import { dialog, sheet, shortDay } from './screens.js';

const levels = points => new Set(points.map(q => Math.round(q.r / 3))).size;

export function resistance(app) {
  const { p } = app, limit = Math.max(200, p.ftp * 1.6); // cięższe ustawienia gra pomija, ale można je zmierzyć osobno
  const main = h('div.stack'), side = h('div.stack'), power = h('dd', '–'), cadence = h('dd', '–'), hint = h('p.say', ''), bar = meter(0, 'ok');
  let points = [...(p.opor?.points ?? [])], plan = [...PLAN], step = 0, level = PLAN[0].r, steady = null, note = '', clash = null, onRead = null, extra = false; // extra: jeden dodatkowy pomiar poza planem

  const put = (...kids) => main.replaceChildren(...kids.filter(Boolean));
  const saved = () => Resistance.from(points);
  const keep = () => { if (saved()) { p.opor = { points, day: dayKey() }; app.save(); } };
  const live = () => h('dl.facts', h('div', h('dt', 'waty'), power), h('div', h('dt', 'obr./min'), cadence));
  const number = (value, change) => stepper(value, change, { big: true, less: 'Mniejsza liczba', more: 'Większa liczba', disabled: Boolean(steady) });
  const progress = () => h('div.measure', bar, hint);
  const knob = (r, c = 80) => { if (app.demo) app.demo.knob = { r, c }; };
  const measure = () => { steady = new Steady(); hint.textContent = 'Kręć równo'; bar.firstChild.style.transform = 'scaleX(0)'; };

  // ---------- kolejne pomiary ----------
  function next() {
    step++;
    // Pomijamy ustawienia, które byłyby za ciężkie. Gdy brakuje poziomów, dokładamy pośrednie.
    const m = points.length > 1 && levels(points) > 1 ? new Resistance(points) : null;
    while (plan[step] && !plan[step].fast && m?.nodes.length > 1 && m.watts(plan[step].r, plan[step].c ?? 75) > limit) step++;
    if (!plan[step] && !saved()) { const r = points.map(q => q.r).sort((a, b) => a - b); plan.push({ r: r.length > 1 ? Math.round((r[0] + r[1]) / 2) : (r[0] ?? 15) + 8 }); step = plan.length - 1; }
    if (!plan[step]) { keep(); app.audio.medal(2); return check('Gotowe. Porównaj jeszcze odczyt z konsolą.'); }
    level = plan[step].fast ? points.at(-1)?.r ?? plan[step].r : plan[step].r;
    ask();
  }
  function ask() {
    const { fast = false, c = fast ? 96 : 80 } = extra ? { c: 65 } : plan[step], value = h('output', ''), m = extra ? saved() : null, about = h('p', '');
    const set = v => { level = clamp(v, 1, 100); value.textContent = String(level); knob(level, c); if (m) about.textContent = `To krótki, mocny wysiłek: około ${num(m.watts(level, c))} W przez kilkanaście sekund.`; };
    set(level); onRead = null;
    put(
      h('div.sec', h('h2', extra ? 'Dodatkowy pomiar' : `Pomiar ${step + 1} z ${Math.max(plan.length, step + 1)}`), h('p', fast ? 'Zostaw ten sam opór i kręć szybciej, około 95 obrotów na minutę.' : `Kręć pokrętłem, aż konsola roweru pokaże tę liczbę. Potem jedź równo, około ${c} obrotów na minutę.`), m ? about : null),
      extra && !steady ? h('div.opts', [40, 50, 60, 70, 80, 90, 100].map(r => h('button.opt', { 'aria-pressed': String(r === level), onclick: () => { level = r; ask(); } }, String(r)))) : null,
      h('div.pick', h('span', 'Opór na konsoli, od 0 do 100'), number(value, d => set(level + d))),
      live(),
      note ? h('p.note.bad', note) : null,
      steady ? progress() : h('div.actions', h('button.btn.main', { onclick: () => { note = ''; measure(); ask(); } }, 'Ustawione, mierz'), extra ? h('button.btn', { onclick: () => { note = ''; clash = null; extra = false; check(); } }, 'Wróć') : h('button.btn', { onclick: () => { note = ''; clash = null; next(); } }, 'Pomiń'), saved() && !extra ? h('button.btn', { onclick: () => { keep(); check('Zapisane.'); } }, 'Wystarczy') : null),
    );
    list();
  }
  function done(point) {
    steady = null;
    const q = { r: level, ...point }, other = conflict(points, q);
    // Pierwsza sprzeczność to prośba o powtórkę, druga oznacza, że zły był starszy pomiar.
    if (other && clash !== level) { clash = level; note = `Przy oporze ${level} wyszło mniej więcej tyle samo watów co przy ${other.r} albo mniej. Sprawdź liczbę na konsoli i zmierz jeszcze raz.`; app.audio.soft(); return ask(); }
    if (other) points = points.filter(o => !conflict([o], q));
    clash = null; note = ''; points = addPoint(points, q); app.audio.step();
    if (extra) { extra = false; settle('Dodane. Teraz gra lepiej zna ciężkie opory.'); } else next();
  }
  /** Po poprawce albo dodatkowym pomiarze: skala jest gotowa albo trzeba zmierzyć wszystko jeszcze raz. */
  function settle(text) {
    if (saved()) { keep(); return check(text); }
    plan = [...PLAN]; step = -1; note = 'Ten pomiar mocno różni się od reszty, więc trzeba zmierzyć opór jeszcze raz.'; next();
  }
  function list() {
    side.replaceChildren(h('div.sec', h('h2', 'Zmierzone'), points.length ? h('table', h('thead', h('tr', h('th', 'Opór'), h('th.r', 'Waty'), h('th.r', 'Obr./min'))), h('tbody', [...points].sort((a, b) => a.r - b.r || a.c - b.c).map(q => h('tr', h('td', String(q.r)), h('td.r', num(q.p)), h('td.r', num(q.c)))))) : h('p.empty', 'Tu pojawią się kolejne pomiary.')));
  }

  // ---------- sprawdzenie ----------
  function check(text = '') {
    const m = saved(), known = m.nodes.map(n => Math.round(n.r)), low = known[0], top = known.at(-1), seen = h('div.readout', '–'), value = h('output', '–');
    let mine = null, smooth = null;
    const correct = () => { if (mine === null) return; level = mine; measure(); main.replaceChildren(h('div.sec', h('h2', `Poprawka przy oporze ${level}`), h('p', 'Nie ruszaj pokrętła i kręć równo.')), live(), progress()); };
    steady = null;
    onRead = d => {
      const r = m.read(d.power, d.cadence);
      if (r === null) { smooth = null; seen.textContent = '–'; return; }
      smooth = smooth === null ? r : smooth + (r - smooth) * 0.35;
      seen.textContent = num(smooth);
      if (mine === null) value.textContent = num(smooth);
    };
    put(
      text ? h('p.note', text) : null,
      h('div.sec', h('h2', 'Porównaj z konsolą'), h('p', 'Kręć równo i ustaw dowolny opór. Obie liczby powinny być prawie takie same.')),
      h('div.compare', h('div', h('span', 'Gra odczytuje'), seen), h('div', h('span', 'Na konsoli widzisz'), number(value, d => { mine = clamp((mine ?? Math.round(smooth ?? 30)) + d, 1, 100); value.textContent = String(mine); }))),
      live(),
      h('div.actions', h('button.btn.main', { onclick: () => app.show('home') }, 'Zgadza się'), h('button.btn', { onclick: () => (mine === null ? dialog('Najpierw wpisz liczbę z konsoli', h('p', 'Użyj przycisków − i + obok napisu „Na konsoli widzisz”.'), [['Rozumiem', null, 'main']]) : correct()) }, 'Popraw w tym miejscu')));
    const marks = [...new Set([0, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100, ...known])].sort((a, b) => a - b), rs = [...new Set(points.map(q => q.r))].sort((a, b) => a - b).map(String);
    side.replaceChildren(
      h('div.sec', h('h2', 'Ile watów daje opór'), h('p', `Cała skala z konsoli, od 0 do 100, przy 80 obrotach na minutę. ${low > 0 || top < 100 ? `Opory od ${low} do ${top} masz zmierzone, resztę gra szacuje na podstawie typowego IC8.` : ''}`), lineChart(marks.map(r => ({ label: String(r), x: r, value: m.watts(r), tick: r % 20 === 0, dot: known.includes(r), guess: r < low || r > top })), { unit: 'W', label: 'Moc przy oporze od 0 do 100', head: 'Opór' })),
      h('p', `Zmierzone opory: ${rs.length > 1 ? `${rs.slice(0, -1).join(', ')} i ${rs.at(-1)}` : rs[0]}. Ostatni pomiar ${shortDay(p.opor?.day ?? dayKey())}.`),
      h('div.actions', top < 95 ? h('button.btn', { onclick: () => { extra = true; note = ''; clash = null; level = Math.min(100, Math.max(40, Math.ceil((top + 8) / 10) * 10)); ask(); } }, 'Zmierz wyższy opór') : null, h('button.btn', { onclick: () => { extra = false; points = []; plan = [...PLAN]; step = 0; level = plan[0].r; ask(); } }, 'Zmierz wszystko od nowa')));
  }
  function start() {
    const on = app.link.state === 'on';
    main.replaceChildren(
      h('div.sec', h('h2', 'Żeby opór zgadzał się z konsolą'), h('p', 'Rower nie wysyła liczby z pokrętła. Gra odgadnie ją z watów i kadencji, gdy raz pozna Twój egzemplarz.')),
      h('ol.steps', h('li', 'Ustawiasz na konsoli opór, o który prosi gra. Skala jest ta sama: od 0 do 100.'), h('li', 'Kręcisz równo przez kilkanaście sekund.'), h('li', 'Powtarzasz to pięć lub sześć razy. Całość trwa około trzech minut.')),
      h('p.note', 'Najpierw przejedź kilka minut na rozgrzewkę. Jeśli kolejny opór jest za ciężki, pomiń go.'),
      h('div.actions', on ? h('button.btn.main', { onclick: ask }, 'Zaczynamy') : h('button.btn.main', { onclick: () => { app.afterLink = () => app.show('resistance'); app.connect(); } }, 'Połącz rower')));
    side.replaceChildren(h('div.sec', h('h2', 'Co to zmieni'), h('p', 'Podczas jazdy zobaczysz swój opór, a pod nim na żółto cel, do którego warto dążyć. Zamiast „Dokręć opór” gra powie na przykład „Dokręć opór do ok. 42”. Podpowie też opór pasujący do nachylenia drogi.')));
  }

  const el = sheet(app, 'Kalibracja oporu', null, h('div.cols', main, side));
  app.onInput = d => {
    power.textContent = d.power > 0 ? num(d.power) : '–'; cadence.textContent = d.cadence > 0 ? num(d.cadence) : '–';
    onRead?.(d);
    if (!steady) return;
    if (app.link.state !== 'on') { hint.textContent = 'Brak połączenia z rowerem'; return; }
    const s = steady.push(d);
    bar.firstChild.style.transform = `scaleX(${s.share})`; if (s.hint) hint.textContent = s.hint;
    if (!s.point) return;
    if (!onRead) return done(s.point);
    // Poprawka jednego miejsca wypiera wszystkie pomiary, które się z nią kłócą.
    const q = { r: level, ...s.point };
    points = addPoint(points.filter(o => !conflict([o], q)), q); steady = null; app.audio.step();
    settle('Poprawione.');
  };
  if (saved()) check(); else start();
  return el;
}
