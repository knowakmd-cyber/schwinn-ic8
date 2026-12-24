// Zegarek Garmin: pobranie danych przez pośrednika, ekran przed treningiem i ekran połączenia.

import { clamp, dayKey, num } from './util.js';
import { h, meter, stepper } from './ui.js';
import { workoutById, workoutSeconds } from './training.js';
import { FEEL, HRV, current, fit, judge, knows, mayAdd } from './gotowosc.js';
import { dialog, options, sheet, stepBars } from './screens.js';
import * as P from './profile.js';

const KEY_PAGE = 'https://connect.garmin.com/app/settings/personalApiToken', CLOUD = 'https://deploy.workers.cloudflare.com/?url=https://github.com/knowakmd-cyber/schwinn-ic8/tree/main/gra/posrednik';
const PROBLEM = {
  kod: 'Kod dostępu się nie zgadza. Porównaj sekret KOD w Cloudflare z kodem w grze.',
  klucz: 'Garmin nie przyjął klucza. Mógł wygasnąć, wtedy utwórz nowy i podmień sekret GARMIN w Cloudflare.',
  sekrety: 'Pośrednik działa, ale brakuje mu sekretów GARMIN i KOD. Dodasz je w Cloudflare: Settings, Variables and Secrets.',
  limit: 'Garmin prosi o przerwę, bo zapytań było za dużo. Spróbuj za kilka minut.',
  garmin: 'Garmin teraz nie odpowiada. Spróbuj za chwilę.',
};
const time = at => new Date(at).toLocaleTimeString('pl-PL', { hour: '2-digit', minute: '2-digit' });
/** Garmin podaje czas UTC bez oznaczenia strefy. */
const utc = t => { const at = Date.parse(/Z|[+-]\d\d:?\d\d$/.test(t) ? t : `${t}Z`); return Number.isFinite(at) ? at : null; };
const whole = v => (Number.isFinite(v) ? Math.round(v) : null);

export const newCode = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), (b, i) => (i && i % 4 === 0 ? '-' : '') + 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[b % 32]).join('');
export function cleanUrl(text) {
  try { const u = new URL(/^https?:\/\//i.test(text.trim()) ? text.trim() : `https://${text.trim()}`); return u.protocol === 'https:' && u.hostname.includes('.') ? u.origin + u.pathname.replace(/\/+$/, '') : null; } catch { return null; }
}

/** Pyta pośrednika o dzisiejsze liczby. Rzuca błąd z opisem dla człowieka. */
export async function fetchShape({ url, code }, now = Date.now()) {
  let r;
  try { r = await fetch(`${url}?day=${dayKey(new Date(now))}`, { headers: { Authorization: `Bearer ${code}` }, cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(12000) }); } catch { throw new Error('Nie udało się połączyć z pośrednikiem. Sprawdź internet i adres.'); }
  let d = null;
  try { d = await r.json(); } catch { /* to nie pośrednik */ }
  if (!r.ok || !d || d.error) throw new Error(PROBLEM[d?.error] ?? 'Pod tym adresem nie ma pośrednika Szprychy.');
  const shape = {
    at: now, source: 'zegarek', battery: whole(d.battery), wake: whole(d.wake), rest: whole(d.rest), usual: whole(d.usual), sync: d.sync ? utc(String(d.sync)) : null,
    hrv: d.hrv && HRV[d.hrv.status] ? { status: d.hrv.status, night: whole(d.hrv.night), week: whole(d.hrv.week), low: whole(d.hrv.low), high: whole(d.hrv.high) } : null,
    sleep: d.sleep && (d.sleep.sec || d.sleep.score) ? { sec: whole(d.sleep.sec), score: whole(d.sleep.score) } : null,
  };
  if (shape.battery === null && !shape.hrv && !shape.sleep) throw new Error('Garmin nie ma jeszcze danych z dzisiaj. Otwórz Garmin Connect w telefonie, żeby zegarek je wysłał.');
  return shape;
}

const fact = (label, value) => h('div', h('dt', label), h('dd', value));
const sleepText = s => [s.sec ? `${Math.floor(Math.round(s.sec / 60) / 60)} h ${Math.round(s.sec / 60) % 60} min` : null, s.score ? `ocena ${s.score}` : null].filter(Boolean).join(', ');
function readings(r) {
  return h('div.stack',
    r.battery === null ? null : h('div.battery', h('div.num', String(r.battery)), h('div', h('h2', 'Body Battery'), meter(r.battery / 100, 'ok'), r.wake ? h('small', `Po przebudzeniu ${r.wake}`) : null)),
    h('dl.facts', r.hrv ? fact('stan HRV', HRV[r.hrv.status]) : null, r.hrv?.week ? fact(r.hrv.low ? `HRV z tygodnia, norma ${r.hrv.low} do ${r.hrv.high}` : 'HRV z tygodnia', `${r.hrv.week} ms`) : null, r.sleep ? fact('sen', sleepText(r.sleep)) : null, r.rest ? fact(r.usual ? `tętno spoczynkowe, zwykle ${r.usual}` : 'tętno spoczynkowe', num(r.rest)) : null));
}

// ---------- przed treningiem ----------
export function before(app, cfg) {
  const { p } = app, link = app.demo ? null : P.watch(), test = cfg.mode === 'test', w = test ? null : workoutById(cfg.workout), bonus = mayAdd(p);
  const left = h('div.stack'), right = h('div.stack');
  let r = current(p), hand = r?.source === 'reczne' || (!link && !app.demo), busy = false, problem = '';
  if (hand && r?.source !== 'reczne') r = null;

  const keep = () => { if (r) { p.shape = r; app.save(); } }, go = level => { keep(); app.startRide({ ...cfg, level }); };
  async function load() {
    busy = true; problem = ''; draw();
    try { r = await app.readWatch(); hand = false; } catch (e) { problem = e.message; if (!r) hand = true; }
    busy = false; if (left.isConnected) draw();
  }
  function manual() {
    const value = h('output', r?.battery === null || !r ? '?' : String(r.battery));
    const put = part => { r = { battery: null, hrv: null, sleep: null, ...(r?.source === 'reczne' ? r : {}), at: Date.now(), source: 'reczne', ...part }; };
    const set = part => { put(part); draw(); };
    // Przy samej liczbie lewa strona zostaje na miejscu, żeby działało przytrzymanie przycisku.
    const step = d => { put({ battery: clamp((r?.battery ?? 50 - d) + d, 5, 100) }); value.textContent = String(r.battery); right.replaceChildren(...plan().filter(Boolean)); };
    const feel = options('Jak się dziś czujesz?', FEEL.map((name, id) => ({ id, name })), r?.feel ?? null, v => set({ feel: v }));
    return [
      link ? null : feel,
      h('div.pick', h('span', link ? 'Body Battery z zegarka' : 'Body Battery, jeśli masz zegarek Garmin'), stepper(value, d => step(d * 5), { big: true })),
      options('Stan HRV', [{ id: null, name: 'Nie wiem' }, { id: 'BALANCED', name: 'Zrównoważony' }, { id: 'UNBALANCED', name: 'Niezrównoważony' }, { id: 'LOW', name: 'Niski lub słaby' }], r?.hrv?.status ?? null, v => set({ hrv: v ? { status: v } : null })),
      link ? feel : null,
      h('div.actions', link ? h('button.btn', { onclick: load }, 'Pobierz z zegarka') : h('button.btn', { onclick: () => app.show('watch') }, 'Połącz zegarek Garmin'), h('button.btn', { onclick: () => { p.settings.check = false; app.save(); app.startRide({ ...cfg, level: 2 }); } }, 'Nie pytaj więcej')),
    ];
  }
  function draw() {
    const old = r?.sync && Date.now() - r.sync > 2 * 3600e3;
    left.replaceChildren(...[
      problem ? h('p.note.bad', problem) : null,
      ...(busy ? [h('p.say', 'Pobieram dane z zegarka…')] : hand ? manual() : [
        readings(r),
        h('p', { style: { color: 'var(--ink-2)' } }, app.demo ? 'Przykładowe dane, tak wygląda odczyt z zegarka Garmin.' : r.sync ? `Zegarek wysłał dane o ${time(r.sync)}.${old ? ' Otwórz Garmin Connect w telefonie, a potem odśwież, żeby wynik był świeży.' : ''}` : `Pobrane o ${time(r.at)}.`),
        app.demo ? null : h('div.actions', h('button.btn', { onclick: load }, 'Odśwież'), h('button.btn', { onclick: () => { hand = true; r = null; draw(); } }, 'Wpisz ręcznie')),
      ])].filter(Boolean));
    right.replaceChildren(...plan().filter(Boolean));
  }
  function plan() {
    const v = knows(r) ? judge(r) : null;
    const head = v ? h('div.sec', h('h2', v.name), h('p', v.why)) : h('div.sec', h('h2', busy ? 'Chwila…' : 'Ile masz dziś sił?'), h('p', busy ? 'Za moment dopasuję trening.' : 'Powiedz, jak się czujesz, a trening dopasuje się do tego, co dziś dasz radę zrobić.'));
    if (test) {
      const easy = v && v.level < 2, instead = easy && fit(workoutById('baza'), v.level);
      return [head, easy ? h('p.note', 'Test na zmęczonych nogach pokaże mniej, niż naprawdę potrafisz, i ustawi za łatwe treningi.') : null, h('div.actions',
        easy ? h('button.btn.main', { onclick: () => app.startRide({ mode: 'trening', workout: 'baza', level: v.level }) }, `Zamiast testu: ${instead.name}`) : null,
        h(`button.btn${easy ? '' : '.main'}`, { onclick: () => go(2) }, easy ? 'Zrób test mimo to' : 'Zaczynam test'))];
    }
    const mine = v ? fit(w, v.level, { bonus }) : { ...w, change: null }, minutes = q => `${Math.round(workoutSeconds(q) / 60)} min`;
    const bars = (q, label) => h('div.planrow', stepBars(q.steps), h('span', h('b', q.name), h('small', label)), h('span.big', minutes(q)));
    return [head, bars(mine, mine.change ?? w.why), mine.change ? bars(w, 'Pierwotny plan') : null, h('div.actions',
      h('button.btn.main', { disabled: busy, onclick: () => go(v?.level ?? 2) }, mine.change ? 'Jedź dopasowany' : 'Jedziemy'),
      mine.change ? h('button.btn', { onclick: () => go(2) }, 'Jedź według planu') : null,
      h('button.btn', { onclick: () => { keep(); app.show('workout', w.id); } }, 'Zobacz plan'))];
  }
  if (link && !hand && (!r || Date.now() - r.at > 5 * 60e3)) load(); else draw();
  return sheet(app, 'Przed startem', null, h('div.cols', left, right));
}

// ---------- połączenie ----------
export function watch(app) {
  const { p } = app, id = P.current(), saved = app.demo ? null : P.watch(), f = { url: saved?.url ?? '', code: P.watch(true)?.code ?? newCode() };
  const state = h('div.stack'), web = (href, text) => h('a.btn.line', { href, target: '_blank', rel: 'noopener noreferrer' }, text);
  const copy = (text, button) => navigator.clipboard.writeText(text).then(() => { button.textContent = 'Skopiowane'; }, () => dialog('Nie udało się skopiować', h('p', 'Przytrzymaj tekst palcem i skopiuj go z menu.'), [['Rozumiem', null, 'main']]));
  // Kod musi przetrwać zamknięcie gry w trakcie zakładania pośrednika.
  if (!saved && !app.demo) P.setWatch({ url: '', code: f.code }, id);
  const say = (...kids) => state.replaceChildren(...kids.filter(Boolean));
  const shown = (r, url = saved?.url) => { const twin = P.watchTwin(url, id); say(h('p.note', `Zegarek przypisany${p.name ? `: ${p.name}` : ' do tego profilu'}. Dane pobrane o ${time(r.at)}.`), twin ? h('p.note.bad', `Ten sam zegarek ma też ${twin}, więc obie osoby zobaczą te same dane. Odłącz go w profilu, do którego nie należy.`) : null, readings(r)); };
  async function check() {
    const url = cleanUrl(f.url);
    if (!url || !f.code.trim()) return say(h('p.note.bad', 'Wklej adres pośrednika. Kończy się na workers.dev.'));
    say(h('p.say', 'Sprawdzam połączenie…'));
    try {
      const r = await fetchShape({ url, code: f.code.trim() });
      if (app.p !== p) return; // w tym czasie wybrano inną osobę
      P.setWatch({ url, code: f.code.trim() }, id); p.shape = r; p.settings.check = true; app.trouble = ''; app.save(); app.audio.step(); shown(r, url);
    } catch (e) { say(h('p.note.bad', e.message)); }
  }
  const input = (id, label, key, extra) => h('div.field', h('label', { for: id }, label), h('div.inline', h('input', { id, type: 'text', value: f[key], autocomplete: 'off', autocapitalize: 'off', spellcheck: false, oninput: e => { f[key] = e.target.value; } }), extra));
  if (saved) { const r = current(p); r?.source === 'zegarek' ? shown(r) : say(h('p.note', 'Zegarek jest przypisany do tego profilu. Dane pobiorą się, gdy go wybierzesz, i jeszcze raz tuż przed treningiem.')); }
  const drop = () => { P.setWatch(null, id); if (p.shape?.source === 'zegarek') p.shape = null; app.trouble = ''; app.save(); app.show('watch'); };
  return sheet(app, p.name ? `Zegarek Garmin: ${p.name}` : 'Zegarek Garmin', null, h('div.cols',
    h('div.stack',
      h('div.sec', h('h2', 'Połącz raz, potem dzieje się samo'), h('p', 'Garmin nie pozwala stronom czytać danych wprost, więc pomaga mały pośrednik na Twoim darmowym koncie Cloudflare. Klucz do Garmina wklejasz tylko tam. Zegarek należy do profilu, w którym go połączysz, a jego dane pobierają się po wybraniu tego profilu.')),
      h('ol.steps.guide',
        h('li', h('b', 'Klucz Garmina.'), ' Zaloguj się do Garmin Connect, wybierz Create Key i ważność na rok. Skopiuj klucz, bo zobaczysz go tylko raz.', h('div.actions', web(KEY_PAGE, 'Otwórz Garmin Connect'))),
        h('li', h('b', 'Pośrednik.'), ' Załóż darmowe konto Cloudflare i połącz je z GitHubem. W pole GARMIN wklej klucz, w pole KOD kod dostępu obok, a potem naciśnij Deploy.', h('div.actions', web(CLOUD, 'Otwórz Cloudflare'))),
        h('li', h('b', 'Adres.'), ' Gdy pośrednik będzie gotowy, skopiuj jego adres z końcówką workers.dev, wklej go obok i naciśnij „Sprawdź i zapisz”.')),
      h('p.note', 'Najwygodniej zrobić to na komputerze. Na tablecie wybierz potem ten sam profil i wpisz w tym miejscu ten sam adres i kod.')),
    h('div.stack',
      input('adres', 'Adres pośrednika', 'url'),
      input('kod', 'Kod dostępu (sekret KOD)', 'code', h('button.btn', { onclick: e => copy(f.code, e.currentTarget) }, 'Kopiuj')),
      h('div.actions', h('button.btn.main', { onclick: check, disabled: Boolean(app.demo) }, 'Sprawdź i zapisz'), saved ? h('button.btn.warn', { onclick: drop }, 'Odłącz zegarek') : null),
      state,
      options('Pytaj o siły przed treningiem', [{ id: true, name: 'Tak' }, { id: false, name: 'Nie' }], p.settings.check, v => { p.settings.check = v; app.save(); app.show('watch'); }),
      h('p', { style: { color: 'var(--ink-2)' } }, 'Bez połączenia też się da: przed treningiem powiesz, jak się czujesz, albo wpiszesz Body Battery ręcznie. Odczyty zostają tylko na tym urządzeniu.'))));
}
