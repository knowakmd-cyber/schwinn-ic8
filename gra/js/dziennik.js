// Ekran „Połącz z Tempo” i to, co widać po jeździe: czy dziennik treningów już ją odebrał.

import { count } from './util.js';
import { h } from './ui.js';
import { readCode } from './tempo.js';
import { dialog, options, sheet } from './screens.js';
import { follow, when } from './zapis.js';
import * as P from './profile.js';

const STOP = {
  dostep: 'Tempo nie rozpoznaje już tego tabletu. Sprawdź, czy wybrany jest właściwy profil, albo połącz go nowym kodem.',
  profil: 'Profil na tym tablecie został podmieniony, więc wysyłanie stanęło. Jeśli to ta sama osoba, połącz ją nowym kodem.',
  brak: 'Dane dostępowe zniknęły z pamięci tabletu. Połącz tę osobę nowym kodem.',
};
/** Dlaczego wpis nie poszedł: z tabletu albo z odpowiedzi Tempo. */
const WHY = {
  start: 'nie wiadomo, kiedy się zaczęła', zegar: 'zegar tabletu zmienił się w trakcie jazdy, więc godziny się nie zgadzają', pola: 'zapis jazdy jest niepełny', rozmiar: 'opis jazdy jest za duży', zmiana: 'przebieg zmienił się od pierwszej próby',
  409: 'jest już tam zapisana z inną treścią', 413: 'dane są za duże', 415: 'ten format nie jest obsługiwany', 422: 'dane uznano za niepoprawne',
};
const whyOf = q => `${WHY[q.why] ?? `błąd ${q.why}`}${q.error ? ` (${q.error})` : ''}`;
const RATED = { 409: 'w Tempo jest już inna ocena tej jazdy albo brakuje jej podsumowania' };
const SKIP = { brak: 'Szczegóły tej jazdy nie zapisały się na tablecie, więc do Tempo poszło samo podsumowanie.', luki: 'W przebiegu brakuje części sekund, więc do Tempo poszło samo podsumowanie.', dlugi: 'Przebieg tej jazdy jest za długi dla Tempo, więc poszło samo podsumowanie.' };

/** Jedno zdanie o stanie wysyłki, to samo w ustawieniach i na ekranie połączenia. */
export function tempoState({ state, why, waiting, last, quiet }) {
  if (state === 'stop') return `Sprawdź połączenie. ${STOP[why] ?? STOP.dostep}`;
  if (state === 'busy') return 'Wysyłam do Tempo…';
  if (state === 'wait') return `Czeka na wysłanie: ${count(waiting, 'jazda', 'jazdy', 'jazd')}.${quiet ? ' Tempo prosi o krótką przerwę, potem gra spróbuje sama.' : ''}`;
  return last ? `Wszystko wysłane, ostatnio ${when(last)}.` : 'Połączono. Pierwsza jazda pójdzie sama, gdy tylko ją skończysz.';
}
/** Zdania o jednej jeździe: podsumowanie, przebieg i ocena osobno. */
function lines(e, open) {
  const { rides, samples, rpe } = e.parts, out = [];
  out.push(rides.s === 'ok' ? 'Tempo odebrało jazdę. Jeśli Garmin zapisał ją także, Tempo może zapytać, czy to ten sam trening.' : rides.s === 'blad' ? `${e.body ? 'Tempo nie przyjęło tej jazdy' : 'Tej jazdy nie da się wysłać do Tempo'}: ${whyOf(rides)}.` : 'Czeka na wysłanie do Tempo.');
  if (samples && rides.s !== 'blad') out.push(samples.s === 'ok' ? 'Przebieg co sekundę też jest w Tempo.' : samples.s === 'pominiete' ? SKIP[samples.why] : samples.s === 'blad' ? `Przebieg co sekundę nie dotarł: ${whyOf(samples)}.` : 'Przebieg co sekundę czeka na wysłanie.');
  if (rpe && rides.s !== 'blad') out.push(rpe.s === 'ok' ? 'Ocena wysiłku jest w Tempo.' : rpe.s === 'blad' ? `Ocena wysiłku nie dotarła: ${RATED[rpe.why] ?? whyOf(rpe)}.` : 'Ocena wysiłku czeka na wysłanie.');
  else if (open && rides.s !== 'blad') out.push('Ocena wysiłku pójdzie do Tempo, gdy zamkniesz to podsumowanie.');
  return out;
}
const failed = e => Object.values(e.parts).some(q => q.s === 'blad') && (e.body || e.parts.rides.s !== 'blad');
/** Wymienia zawartość tylko wtedy, gdy się zmieniła, żeby przycisk nie znikał spod palca. */
function fill(el, key, make) { const now = JSON.stringify(key); if (el.shown === now) return; el.shown = now; el.replaceChildren(...make().filter(Boolean)); }
const again = (t, e) => h('button.btn', { onclick: () => t.retry(e.rideId) }, 'Ponów');

/** Pod wynikiem jazdy: co się z nią dzieje w drodze do Tempo. */
export function tempoLine({ tempo: t, p }, { ride }) {
  const mark = P.tempoId(); if (!mark) return null;
  const el = h('div.tempo', { role: 'status' });
  return follow(t, el, () => {
    const { view } = t, e = view.entries.get(ride.rideId), say = [], stop = view.state === 'stop', redo = ride.tempo === mark && e && failed(e) && !stop;
    if (ride.tempo !== mark) say.push('Ta jazda zaczęła się przed połączeniem z Tempo, więc zostaje tylko tutaj.');
    else if (stop && e?.parts.rides.s !== 'ok') say.push(`Sprawdź połączenie z Tempo. ${STOP[view.why] ?? ''} Jazda poczeka na tablecie.`);
    else say.push(...(e ? lines(e, ride.rpe !== undefined && p.rides.some(r => r.id === ride.id)) : ['Czeka na wysłanie do Tempo.']));
    fill(el, [say, Boolean(redo)], () => [...say.map(q => h('p', q)), redo ? again(t, e) : null]);
  });
}

const STEPS = ['Otwórz Tempo na telefonie i wejdź w Połączenia.', 'Wybierz „Szprycha · Schwinn IC8” i dotknij „Pokaż kod parowania”.', 'Przepisz kod tutaj. Działa 10 minut i tylko raz.'];
export function tempo(app) {
  const { tempo: t, p } = app, name = P.nameOf(p, P.people().findIndex(x => x.id === P.current())), body = h('div.cols'); let problem = '', busy = false, renew = false;
  const input = h('input', { id: 'kod-tempo', type: 'text', autocomplete: 'off', autocapitalize: 'characters', spellcheck: false, maxlength: '24', placeholder: 'ABCD-EFGH-JK23' });
  async function join(code) {
    busy = true; problem = ''; input.value = ''; draw();
    try { await t.pair(code); renew = false; } catch (e) { problem = e.message; }
    busy = false; draw();
  }
  function ask() {
    const code = readCode(input.value); if (!code) { problem = 'Kod ma 12 znaków, na przykład ABCD-EFGH-JK23. Nie ma w nim cyfr 0 i 1 ani liter O i I.'; return draw(); }
    const { waiting } = t.view;
    dialog(`Połączyć z Tempo: ${name}?`, h('div.stack', h('p', `Do dziennika będą trafiać nowe jazdy tej osoby i jej ocena wysiłku. Pozostałe osoby z tabletu nie są łączone.`), h('p', `Nowe połączenie zastępuje poprzednie. Jeśli z tym dziennikiem łączył się inny tablet albo inna osoba, jej jazdy przestaną tam trafiać.${waiting ? ` Czekające jazdy (${waiting}) pójdą do dziennika, z którego pochodzi ten kod.` : ''}`)), [['Połącz', () => join(code), 'main'], ['Anuluj']]);
  }
  const form = () => [
    h('div.stack', h('div.sec', h('h2', `Jazdy do dziennika: ${name}`), h('p', 'Po każdej jeździe Tempo dostanie jej podsumowanie: czas, moc, kadencję, tętno i dystans, a po treningu także Twoją ocenę wysiłku. Bez imienia, wagi i zdjęć. Gdy nie ma internetu, jazda poczeka na tablecie.')),
      problem ? h('p.note.bad', { role: 'alert' }, problem) : null,
      h('div.field', h('label', { for: 'kod-tempo' }, 'Kod parowania'), input, h('small', 'Myślniki możesz pominąć.')),
      h('div.actions', h('button.btn.main', { disabled: busy, onclick: ask }, busy ? 'Łączę…' : 'Połącz z Tempo'), renew ? h('button.btn', { disabled: busy, onclick: () => { renew = false; problem = ''; draw(); } }, 'Wróć do połączenia') : null)),
    h('div.stack', h('div.sec', h('h2', 'Skąd wziąć kod?'), h('ol.kroki', STEPS.map(q => h('li', q))))),
  ];
  const title = h('h2'), line = h('p', { role: 'status' }), acts = h('div.actions'), bad = h('div.stack'), deep = h('div'), facts = h('dl.facts');
  const off = () => dialog('Odłączyć Tempo?', h('div.stack', h('p', `Tablet przestanie wysyłać jazdy i usunie dane dostępowe${t.view.waiting ? ` razem z tym, co jeszcze czeka na wysłanie (${count(t.view.waiting, 'jazda', 'jazdy', 'jazd')})` : ''}. Historia jazd w grze zostaje.`), h('p', 'Dostęp możesz też unieważnić w Tempo: Połączenia, Szprycha · Schwinn IC8, „Odłącz tablet”.')),
    [['Zostaw', null, 'main'], ['Odłącz', async () => { const clean = await t.disconnect(); problem = clean ? '' : 'Wysyłanie jest wyłączone, ale dane dostępowe znikną z tabletu dopiero przy następnym uruchomieniu gry. Dla pewności dotknij w Tempo „Odłącz tablet”.'; draw(); }, 'warn']]);
  const refresh = () => {
    const { view } = t, { state, why } = view;
    title.textContent = state === 'stop' ? 'Sprawdź połączenie' : `Połączono: ${name}`; line.textContent = state === 'stop' ? STOP[why] ?? STOP.dostep : tempoState(view).replace('Połączono. ', '');
    fill(facts, [view.last, view.waiting], () => [h('div', h('dt', 'ostatnia udana wysyłka'), h('dd', view.last ? when(view.last) : 'jeszcze nie było')), h('div', h('dt', 'czeka na wysłanie'), h('dd', String(view.waiting)))]);
    fill(acts, [state === 'stop', why], () => [state === 'stop' ? h('button.btn.main', { onclick: () => { renew = true; draw(); } }, 'Wpisz nowy kod') : h('button.btn.main', { onclick: () => t.now() }, 'Wyślij teraz'), state === 'stop' && why === 'dostep' ? h('button.btn', { onclick: () => t.resume() }, 'Sprawdź ponownie') : null, h('button.btn', { onclick: off }, 'Odłącz')]);
    fill(bad, [state === 'stop', view.bad.slice(0, 5).map(e => [e.rideId, e.parts])], () => view.bad.slice(0, 5).map(e => h('div.note.bad', h('b', `${e.name}, ${when(e.id)}`), ...lines(e).filter(q => /^(Tempo nie|Tej jazdy|.* nie dotarł)/.test(q)).map(q => h('p', q)), failed(e) && state !== 'stop' ? again(t, e) : null)));
    fill(deep, [view.samples], () => [options('Wysyłaj też przebieg jazdy co sekundę', [{ id: false, name: 'Nie' }, { id: true, name: 'Tak' }], Boolean(view.samples), v => t.setSamples(v)), h('small.dopisek', 'Moc, kadencja, prędkość i wysokość z każdej sekundy, a jeśli było mierzone, także tętno. Plik idzie dopiero po jeździe. Zmiana działa od następnej jazdy.')]);
  };
  const linked = () => [h('div.stack', h('div.sec', title, line), facts, acts, bad), h('div.stack', deep, h('div.sec', h('h2', 'Gdy jazda jest też w Garminie'), h('p', 'Tempo samo porównuje oba zapisy. Gdy nie ma pewności, czeka na Twoją decyzję w dzienniku.')))];
  const draw = () => { const on = Boolean(P.tempoId()) && !busy && !renew; if (on) refresh(); body.replaceChildren(...(on ? linked() : form())); if (!on && problem) body.querySelector('.note')?.scrollIntoView?.({ block: 'nearest' }); };
  follow(t, body, () => { if (P.tempoId() && !busy && !renew) refresh(); });
  draw();
  return sheet(app, 'Dziennik Tempo', null, body);
}
