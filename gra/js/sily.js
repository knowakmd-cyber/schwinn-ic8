// Siły na dziś: samopoczucie i liczby przepisane z zegarka. Ekran przed treningiem i osobny ekran z domu.

import { clamp, dayKey } from './util.js';
import { h, stepper } from './ui.js';
import { workoutById, workoutSeconds } from './training.js';
import { FEEL, askMode, current, draft, fit, judge, knows, mayAdd, noteRest, setAskMode, usualRest } from './gotowosc.js';
import { options, sheet, stepBars } from './screens.js';
import { readings, time } from './zegarek.js';
import * as P from './profile.js';

const HRVS = [{ id: null, name: 'Nie wiem' }, { id: 'BALANCED', name: 'Zrównoważony' }, { id: 'UNBALANCED', name: 'Niezrównoważony' }, { id: 'LOW', name: 'Niski lub słaby' }];
const sleepText = sec => `${Math.floor(sec / 3600)} h${sec % 3600 ? ' 30 min' : ''}`;

/** Pola do wpisania. Każde można pominąć. change dostaje odczyt po każdej zmianie, a null po wyczyszczeniu. */
function entry(app, first, change, more = []) {
  const { p } = app, box = h('div.stack.wpis'); let r = first;
  const put = part => { r = { battery: null, hrv: null, sleep: null, rest: null, ...r, at: Date.now(), source: 'reczne', ...part }; r.usual = usualRest(p); change(r); };
  // Przy liczbach pola zostają na miejscu, żeby działało przytrzymanie przycisku.
  const amount = (label, read, step) => { const out = h('output', read()); return h('div.pick', h('span', label), stepper(out, d => { step(d); out.textContent = read(); }, { less: `${label}: mniej`, more: `${label}: więcej` })); };
  const draw = () => {
    const numbers = askMode(p) === 'liczby', usual = usualRest(p);
    box.replaceChildren(...[
      options('Jak się dziś czujesz?', FEEL.map((name, id) => ({ id, name })), r?.feel ?? null, v => { put({ feel: v }); draw(); }),
      ...(numbers ? [
        h('div.two',
          amount('Body Battery', () => String(r?.battery ?? '?'), d => put({ battery: clamp((r?.battery ?? 50 - d * 5) + d * 5, 5, 100) })),
          amount('Sen', () => (r?.sleep?.sec ? sleepText(r.sleep.sec) : '?'), d => put({ sleep: { sec: clamp((r?.sleep?.sec ?? 25200 - d * 1800) + d * 1800, 7200, 43200), score: null } })),
          amount(usual ? `Tętno spoczynkowe, zwykle ${usual}` : 'Tętno spoczynkowe', () => String(r?.rest ?? '?'), d => { const from = p.rests.at(-1)?.v ?? 55; put({ rest: clamp((r?.rest ?? from - d) + d, 30, 110) }); })),
        options('Stan HRV', HRVS, r?.hrv?.status ?? null, v => { put({ hrv: v ? { status: v } : null }); draw(); }),
        h('p.small', `Przepisz z zegarka to, co masz pod ręką. Puste pola niczego nie zmieniają.${usual ? '' : ' Zwykłe tętno spoczynkowe gra pozna po trzech dniach.'}`),
      ] : []),
      h('div.actions', h('button.btn', { onclick: () => { setAskMode(p, numbers ? 'czucie' : 'liczby'); if (numbers && r) put({ battery: null, hrv: null, sleep: null, rest: null }); app.save(); draw(); } }, numbers ? 'Bez liczb z zegarka' : 'Wpiszę też liczby z zegarka'), numbers && r ? h('button.btn', { onclick: () => { r = null; change(null); draw(); } }, 'Wyczyść') : null, ...more),
    ]);
  };
  draw(); return box;
}
const verdict = r => { const v = knows(r) ? judge(r) : null; return { v, head: v ? h('div.sec', h('h2', v.name), h('p', v.why)) : null }; };
/** Zapisuje odczyt w profilu. Pusty kasuje to, co było wpisane ręcznie. */
function keep(app, r) {
  const { p } = app;
  if (r) { p.shape = r; if (r.source === 'reczne' && r.rest) noteRest(p, r.rest); } else if (p.shape?.source === 'reczne') p.shape = null;
  app.save();
}

// ---------- z ekranu głównego ----------
export function sily(app) {
  const { p } = app, right = h('div.stack'); let later = 0;
  const show = r => right.replaceChildren(verdict(r).head ?? h('div.sec', h('h2', 'Ile masz dziś sił?'), h('p', 'Zaznacz samopoczucie albo wpisz liczby, a dopasuję do nich dzisiejszą jazdę.')), h('p', { style: { color: 'var(--ink-2)' } }, 'Body Battery i samopoczucie są ważne przez trzy godziny, reszta przez cały dzień. Wszystko zostaje na tym urządzeniu.'), h('div.actions', h('button.btn.main', { onclick: () => { clearTimeout(later); keep(app, now); app.show('home'); } }, 'Zapisz')));
  let now = draft(p);
  const left = entry(app, now, r => { now = r; show(r); clearTimeout(later); later = setTimeout(() => { if (app.p === p) keep(app, r); }, 300); });
  show(now);
  return sheet(app, 'Siły na dziś', null, h('div.cols', left, right));
}

// ---------- przed treningiem ----------
export function before(app, cfg) {
  const { p } = app, link = app.demo ? null : P.watch(), test = cfg.mode === 'test', w = test ? null : workoutById(cfg.workout), bonus = mayAdd(p);
  const left = h('div.stack'), right = h('div.stack');
  let r = current(p), hand = !link || r?.source === 'reczne', busy = false, problem = '';
  if (hand) r = draft(p);

  const go = level => { if (r) keep(app, r); app.startRide({ ...cfg, level }); }, replan = () => right.replaceChildren(...plan().filter(Boolean));
  async function load() {
    busy = true; problem = ''; draw();
    try { r = await app.readWatch(); hand = false; } catch (e) { problem = e.message; if (!r) hand = true; }
    busy = false; if (left.isConnected) draw();
  }
  const manual = () => entry(app, r, next => { r = next; replan(); }, [
    link ? h('button.btn', { onclick: load }, 'Pobierz z zegarka') : null,
    h('button.btn', { onclick: () => { setAskMode(p, 'nie'); app.save(); app.startRide({ ...cfg, level: 2 }); } }, 'Nie pytaj więcej')]);
  function draw() {
    const old = r?.sync && Date.now() - r.sync > 2 * 3600e3;
    left.replaceChildren(...[
      problem ? h('p.note.bad', problem) : null,
      ...(busy ? [h('p.say', 'Pobieram dane z zegarka…')] : hand ? [manual()] : [
        readings(r),
        h('p', { style: { color: 'var(--ink-2)' } }, r.sync ? `Zegarek wysłał dane o ${time(r.sync)}.${old ? ' Otwórz Garmin Connect w telefonie, a potem odśwież, żeby wynik był świeży.' : ''}` : `Pobrane o ${time(r.at)}.`),
        h('div.actions', h('button.btn', { onclick: load }, 'Odśwież'), h('button.btn', { onclick: () => { hand = true; r = null; draw(); } }, 'Wpisz ręcznie')),
      ])].filter(Boolean));
    replan();
  }
  function plan() {
    const { v, head: known } = verdict(r);
    const head = known ?? h('div.sec', h('h2', busy ? 'Chwila…' : 'Ile masz dziś sił?'), h('p', busy ? 'Za moment dopasuję trening.' : 'Powiedz, jak się czujesz, a trening dopasuje się do tego, co dziś dasz radę zrobić.'));
    if (test) {
      const easy = v && v.level < 2, instead = easy && fit(workoutById('baza'), v.level);
      return [head, easy ? h('p.note', 'Test na zmęczonych nogach pokaże mniej, niż naprawdę potrafisz, i ustawi za łatwe treningi.') : null, h('div.actions',
        easy ? h('button.btn.main', { onclick: () => { keep(app, r); app.startRide({ mode: 'trening', workout: 'baza', level: v.level }); } }, `Zamiast testu: ${instead.name}`) : null,
        h(`button.btn${easy ? '' : '.main'}`, { onclick: () => go(2) }, easy ? 'Zrób test mimo to' : 'Zaczynam test'))];
    }
    const mine = v ? fit(w, v.level, { bonus }) : { ...w, change: null }, minutes = q => `${Math.round(workoutSeconds(q) / 60)} min`;
    const bars = (q, label) => h('div.planrow', stepBars(q.steps), h('span', h('b', q.name), h('small', label)), h('span.big', minutes(q)));
    return [head, bars(mine, mine.change ?? w.why), mine.change ? bars(w, 'Pierwotny plan') : null, h('div.actions',
      h('button.btn.main', { disabled: busy, onclick: () => go(v?.level ?? 2) }, mine.change ? 'Jedź dopasowany' : 'Jedziemy'),
      mine.change ? h('button.btn', { onclick: () => go(2) }, 'Jedź według planu') : null,
      h('button.btn', { onclick: () => { if (r) keep(app, r); app.show('workout', w.id); } }, 'Zobacz plan'))];
  }
  if (link && !hand && (!r || Date.now() - r.at > 5 * 60e3)) load(); else draw();
  return sheet(app, 'Przed startem', null, h('div.cols', left, right));
}

/** Tabliczka na ekranie głównym: ocena sił albo zaproszenie do wpisania liczb, jeśli ta osoba je wpisuje. */
export function silyPlate(app, body, fresh) {
  const { p } = app, open = () => app.show('sily'), hour = body ? new Date(body.at).toLocaleTimeString('pl-PL', { hour: '2-digit', minute: '2-digit' }) : '';
  if (fresh && (body.battery ?? body.hrv ?? body.sleep ?? body.rest)) return h('button.plate.shape', { onclick: open }, h('span.num', body.battery === null ? '–' : String(body.battery)), h('span', h('b', fresh.name), h('small', body.battery === null ? `Wpisane o ${hour}` : `Body Battery o ${hour}`)));
  if (fresh || app.demo || askMode(p) !== 'liczby' || p.rides.at(-1)?.day === dayKey()) return null;
  return h('button.plate.shape', { onclick: open }, h('span.num', '?'), h('span', h('b', 'Ile masz dziś sił?'), h('small', 'Wpisz liczby z zegarka, a dopasuję jazdę.')));
}
