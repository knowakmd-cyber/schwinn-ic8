// Ekran „Zapis na serwerze”: łączenie z serwerem, stan zapisu i dołączanie drugiego urządzenia.

import { count, dayKey } from './util.js';
import { h } from './ui.js';
import { readLink } from './chmura.js';
import { newCode } from './zegarek.js';
import { dialog, sheet } from './screens.js';
import * as P from './profile.js';

const MAKE = 'https://deploy.workers.cloudflare.com/?url=https://github.com/knowakmd-cyber/schwinn-ic8/tree/main/gra/serwer';
/** Dzień i godzina słowami. */
export const when = at => { const d = new Date(at), hour = d.toLocaleTimeString('pl-PL', { hour: '2-digit', minute: '2-digit' }); return dayKey(d) === dayKey() ? `dziś o ${hour}` : `${d.toLocaleDateString('pl-PL', { day: 'numeric', month: 'long' })} o ${hour}`; };
/** Jedno zdanie o stanie zapisu, to samo w ustawieniach i na ekranie zapisu. */
export function cloudState({ state, at, text }) {
  if (state === 'off') return 'Osiągi są tylko na tym urządzeniu.';
  if (state === 'busy') return 'Zapisuję na serwerze…';
  if (state === 'ok') return at ? `Wszystko zapisane, ostatnio ${when(at)}.` : 'Połączono z serwerem.';
  return text;
}
const linkOf = ({ host, code }) => `${location.origin}${location.pathname}#zapis=${host}~${code}`;

/** Nowe zdanie przy każdej zmianie stanu, dopóki element jest na ekranie. */
export function follow(c, el, draw) { draw(); const on = () => (el.isConnected ? draw() : c.removeEventListener('change', on)); c.addEventListener('change', on); return el; }
/** Zdanie pod wynikiem jazdy: czy jest już bezpieczna na serwerze. */
export function savedLine({ cloud: c }) {
  if (!c.on) return null;
  const el = h('p.zapisana', { role: 'status' });
  return follow(c, el, () => { el.textContent = c.state === 'wait' ? 'Zapiszę tę jazdę na serwerze, gdy wróci internet.' : c.state === 'bad' ? c.text : c.state === 'ok' && !c.waiting ? 'Jazda zapisana na serwerze.' : 'Zapisuję jazdę na serwerze…'; });
}

/** given: { host, code } z linku otwartego na tym urządzeniu, go: połącz od razu, bo zgoda już padła. */
export function cloud(app, given = null) {
  const { cloud: c } = app, f = { host: given?.host ?? '', code: given?.code ?? '' }, body = h('div.cols');
  const input = (id, label, key, small) => h('div.field', h('label', { for: id }, label), h('input', { id, type: 'text', value: f[key], autocomplete: 'off', autocapitalize: 'off', spellcheck: false, oninput: e => { f[key] = e.target.value; } }), small ? h('small', small) : null);
  let problem = '', busy = false;
  async function join() {
    const q = readLink(f.host); problem = '';
    if (!q) { problem = 'Wpisz adres serwera. Kończy się na workers.dev.'; return draw(); }
    const code = (f.code.trim() || q.code || '').trim(); busy = true; f.host = q.host; draw();
    try { await c.connect(q.host, code || newCode()); } catch (e) { problem = e.kind === 'kod' && !code ? 'Ten serwer ma już kod. Przepisz go z urządzenia, na którym zapis działa: Ustawienia, Zapis na serwerze.' : e.kind === 'siec' ? 'Nie udało się połączyć z tym adresem. Sprawdź internet i adres.' : e.kind === 'serwer' ? 'Serwer jeszcze nie odpowiada jak trzeba. Spróbuj połączyć za chwilę.' : e.message ?? 'Nie udało się połączyć.'; }
    busy = false; draw();
  }
  const copy = (text, button) => navigator.clipboard.writeText(text).then(() => { button.textContent = 'Skopiowane'; }, () => dialog('Nie udało się skopiować', h('p', 'Przytrzymaj tekst palcem i skopiuj go z menu.'), [['Rozumiem', null, 'main']]));
  const off = () => [
    h('div.stack', h('div.sec', h('h2', 'Osiągi bezpieczne poza tabletem'), h('p', 'Profile, jazdy, rekordy, nagrody i zdjęcia trafią na Twój własny serwer. Przetrwają zmianę tabletu i czyszczenie przeglądarki, a na drugim urządzeniu zobaczysz to samo. Na tablecie zostaje kopia, żeby dało się jeździć bez internetu.')),
      problem ? h('p.note.bad', problem) : null, input('serwer', 'Adres serwera', 'host'), input('kod', 'Kod dostępu', 'code', 'Potrzebny tylko wtedy, gdy serwer działa już z innym urządzeniem.'),
      h('div.actions', h('button.btn.main', { disabled: busy, onclick: join }, busy ? 'Łączę…' : 'Połącz'))),
    h('div.stack', h('div.sec', h('h2', 'Nie masz jeszcze serwera?'), h('ol.kroki',
      h('li', 'Załóż darmowe konto Cloudflare i zaloguj się na GitHubie.'), h('li', 'Dotknij „Utwórz serwer”, wskaż swoje konto GitHub i wybierz Deploy.'), h('li', 'Otwórz na tablecie adres, który dostaniesz, i dotknij „Połącz z grą”.'))),
    h('div.actions', h('a.btn.line', { href: MAKE, target: '_blank', rel: 'noopener noreferrer' }, 'Utwórz serwer'))),
  ];
  const title = h('h2'), line = h('p', { role: 'status' }), crew = h('ul.ludzie');
  const refresh = () => { title.textContent = c.state === 'bad' || c.state === 'wait' ? 'Zapis czeka' : 'Zapis działa'; line.textContent = cloudState(c); crew.replaceChildren(...P.people().map(({ p }, i) => h('li', h('b', P.nameOf(p, i)), h('span', count(p.rides.length, 'jazda', 'jazdy', 'jazd'))))); };
  const on = () => [
    h('div.stack', h('div.sec', title, line), crew,
      h('div.actions', h('button.btn.main', { onclick: () => c.sync() }, 'Zapisz teraz'), h('button.btn', { onclick: () => dialog('Odłączyć to urządzenie?', h('p', 'Osiągi zostaną i tutaj, i na serwerze, ale nowe jazdy nie będą już wysyłane. Zanotuj kod, bo bez niego nie połączysz się ponownie.'), [['Zostaw', null, 'main'], ['Odłącz', () => { c.disconnect(); app.show('cloud'); }, 'warn']]) }, 'Odłącz'))),
    h('div.stack', h('div.sec', h('h2', 'Drugie urządzenie'), h('p', 'Otwórz na nim ten link albo wpisz w grze adres i kod. Kto ma kod, widzi osiągi wszystkich osób, więc nie wysyłaj go obcym.')),
      h('dl.facts.dostep', h('div', h('dt', 'adres'), h('dd', c.link.host)), h('div', h('dt', 'kod'), h('dd', c.link.code))),
      h('div.actions', h('button.btn', { onclick: e => copy(linkOf(c.link), e.currentTarget) }, 'Skopiuj link'), navigator.share ? h('button.btn', { onclick: () => navigator.share({ title: 'Szprycha', url: linkOf(c.link) }).catch(() => {}) }, 'Udostępnij link') : null)),
  ];
  const draw = () => { const live = c.on && !busy; if (live) refresh(); body.replaceChildren(...(live ? on() : off())); };
  follow(c, body, () => { if (c.on && !busy) refresh(); });
  if (given?.go && !c.on) join(); else draw();
  return sheet(app, 'Zapis na serwerze', null, body);
}
