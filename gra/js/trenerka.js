// Halina: postać, dymek trenerki i jej ekran. Zasady i teksty są w trener.js, a model 3D w halina.js.
// Gdy urządzenie nie uruchomi drugiego obrazu 3D, zostaje rysunek z czterech warstw (tułów, głowa, ręce):
// oddech i machanie robi wtedy sama karta graficzna, a przerysowuje się tylko mrugnięcie i ruch ust.

import { count, num, plural } from './util.js';
import { h, icon, lineChart, meter, tidy } from './ui.js';
import { workoutById, workoutSeconds } from './training.js';
import { GOALS, MINUTES, PHASES, SKILLS, another, asTip, coach, cycleGoal, fitness, hello, insights, kindName, sessions, swap, tasks, today, weekPlan } from './trener.js';
import { EFFORT, asks, rate } from './wysilek.js';
import { options, sheet, shortDay, stepBars } from './screens.js';
import { outsideButton } from './dopisz.js';
import * as P from './profile.js';
import { halina } from './halina.js';

const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const FUR = '#b87b43', DARK = '#4a3021', PALE = '#fbeed6', TAN = '#e6bd8a', HOOF = '#2a1f1a', HORN = '#38302d', GREEN = '#1f8a4c', YELLOW = '#ffc400', INK = '#14211d';

// ---------- rysunek ----------
const mirror = part => `${part}<g transform="matrix(-1 0 0 1 240 0)">${part}</g>`;
const BODY = `
  <ellipse cx="120" cy="307" rx="56" ry="7" fill="${INK}" opacity=".18"/>
  ${mirror(`<path d="M103 240 100 288" stroke="${DARK}" stroke-width="21" stroke-linecap="round"/>
    <path d="M89.500 263h21.500l-.800 15h-21.500Z" fill="#fff"/><path d="M89.300 267h21.500l-.200 4h-21.500Z" fill="#d7263d"/>
    <path d="M87 291c0-6 5-8 12.500-8s13 2 13 8l2.500 12c.500 3-1.500 4-4 4H87c-3 0-4.500-1.500-4-4Z" fill="${HOOF}"/><path d="M99.500 291v16" stroke="${TAN}" stroke-width="1.600" opacity=".55"/>`)}
  <path d="M80 218c-1 14-1 28 1 40 12 5 25 4 36-1l3-12 3 12c11 5 24 6 36 1 2-12 2-26 1-40Z" fill="${INK}"/>
  <path d="M82 226c-1 8-1 18 0 28l5 1.500c-1-10-1-20 0-29.500Zm76 0c1 8 1 18 0 28l-5 1.500c1-10 1-20 0-29.500Z" fill="${GREEN}"/>
  <path d="M97 122c0 14-3 24-9 31l32 14 32-14c-6-7-9-17-9-31Z" fill="${FUR}"/>
  <path d="M84 151c6-6 14-8 20-9 5 6 27 6 32 0 6 1 14 3 20 9 7 20 8 48 4 71-24 6-56 6-80 0-4-23-3-51 4-71Z" fill="${GREEN}"/>
  <path d="M77.700 184c28 5 56.600 5 84.600 0 .400 5 .500 10 .300 15-28 5-57.200 5-85.200 0-.200-5-.100-10 .300-15Z" fill="${YELLOW}"/>
  <path d="M120 147v78" stroke="#166a39" stroke-width="2"/>
  <path d="M104 142c5 10 27 10 32 0l4 2c-6 14-34 14-40 0Z" fill="#fff"/>
  <path d="M106 146c2 16 7 23 14 28 7-5 12-12 14-28" fill="none" stroke="#d7263d" stroke-width="2.600"/>
  <path d="M112 173h13l8-3v5l-5 2a8 8 0 1 1-16-4Z" fill="#dfe6e3"/><circle cx="119.500" cy="178" r="3.200" fill="${INK}"/>`;

const EYES = {
  open: mirror(`<ellipse cx="101.500" cy="85" rx="9.500" ry="10.500" fill="#fff"/><ellipse cx="102.800" cy="86" rx="6.600" ry="8" fill="${INK}"/><path d="M91.500 80c2-8 18-8 20 0-6-3.500-14-3.500-20 0Z" fill="#6d4a33"/><circle cx="100.500" cy="83.500" r="2.600" fill="#fff"/><circle cx="105" cy="89.500" r="1.300" fill="#fff" opacity=".7"/>`),
  shut: mirror(`<path d="M92 86c5 5 14 5 19 0" fill="none" stroke="${PALE}" stroke-width="3.200" stroke-linecap="round"/>`),
  glad: mirror(`<path d="M92 88c3-10 16-10 19 0" fill="none" stroke="${PALE}" stroke-width="3.800" stroke-linecap="round"/>`),
};
const MOUTHS = {
  spokoj: `<path d="M111 135c5 4.500 13 4.500 18 0" fill="none" stroke="${HOOF}" stroke-width="2.600" stroke-linecap="round"/>`,
  radosc: `<path d="M109 133.500c3 12 19 12 22 0-7 2.500-15 2.500-22 0Z" fill="${HOOF}"/><path d="M114.500 141c3 2.500 8 2.500 11 0-2-3.500-9-3.500-11 0Z" fill="#e2687a"/>`,
  troska: `<path d="M112 139c4-4.500 12-4.500 16 0" fill="none" stroke="${HOOF}" stroke-width="2.600" stroke-linecap="round"/>`,
  mowi: `<ellipse cx="120" cy="137" rx="6.500" ry="5" fill="${HOOF}"/><ellipse cx="120" cy="139.500" rx="4" ry="2" fill="#e2687a"/>`,
};
MOUTHS.duma = MOUTHS.radosc;
const BROWS = { spokoj: 'M92 70c5-3 11-3 16 0', radosc: 'M92 67c5-4 11-4 16 0', duma: 'M92 68c5-4 11-4 16 0', troska: 'M92 73c5-1 11-4 16-8' };
const head = mood => `
  ${mirror(`<g class="ucho"><path d="M91 70C76 50 58 46 46 52c4 16 22 30 44 30Z" fill="${FUR}"/><path d="M88 71C76 58 64 54 54 56c6 11 19 19 34 21Z" fill="#f0c7a6"/></g>`)}
  <path d="M120 44c27 0 37 16 35 38-2 19-12 32-16 47-3 13-10 19-19 19s-16-6-19-19c-4-15-14-28-16-47-2-22 8-38 35-38Z" fill="${TAN}"/>
  <path d="M120 50c8 0 11 10 11 26 0 18 3 32 6 44 2 15-7 25-17 25s-19-10-17-25c3-12 6-26 6-44 0-16 3-26 11-26Z" fill="${PALE}"/>
  ${mirror(`<path d="M89 62c8-4 18-1 21 9 3 13 2 33 2 49-1 4-6 4-8-1-3-12-9-22-13-30-4-9-6-18-2-27Z" fill="${DARK}"/>`)}
  <path d="M110 118c4-4 16-4 20 0 2 6-5 12-10 12s-12-6-10-12Z" fill="${HOOF}"/><path d="M114 119.500c3-1.500 6-1.500 8-.500" stroke="#fff" stroke-width="1.800" stroke-linecap="round" opacity=".6" fill="none"/>
  ${mood === 'radosc' || mood === 'duma' ? mirror('<ellipse cx="94" cy="105" rx="6" ry="4" fill="#ef9a86" opacity=".65"/>') : ''}
  <g class="oczy">${EYES[mood === 'duma' ? 'glad' : 'open']}</g><g class="powieki">${EYES.shut}</g>
  ${mirror(`<path d="${BROWS[mood]}" fill="none" stroke="${PALE}" stroke-width="3" stroke-linecap="round"/>`)}
  <g class="usta">${MOUTHS[mood]}</g><g class="gada">${MOUTHS.mowi}</g>
  <path d="M84 62c-2-22 14-32 36-32s38 10 36 32c-20-8-52-8-72 0Z" fill="${YELLOW}"/>
  <path d="M112 30.400c5-.500 11-.500 16 0l2.500 26.200c-7-.700-14-.700-21 0Z" fill="#fff"/><path d="M115.500 30.100c3-.200 6-.200 9 0l1.300 26.100c-4-.200-8-.200-11.600 0Z" fill="#d7263d"/>
  <path d="M92 60c3-17 13-22 28-22s25 5 28 22c-17-7-39-7-56 0Z" fill="#e0a800"/><path d="M95 58c4-12 12-16 25-16s21 4 25 16c-16-5-34-5-50 0Z" fill="${YELLOW}"/>
  ${mirror(`<path d="M94 42c-1-10-1-20-4-28-2-7-9-9-14-4-2 2-2 5-1 7 1-3 5-4 7-1 3 8 3 19 4 30 2 2 6 0 8-4Z" fill="${HORN}"/><path d="M86.500 35l7-2m-7.500-5 7-2m-8.500-4.500 6-2" stroke="#8a7c74" stroke-width="1.500" stroke-linecap="round"/>`)}`;

/** Ręka przez łokieć do dłoni. Dłoń to raciczka. */
const limb = ([sx, sy], [ex, ey], [hx, hy], held = '') => {
  const mx = sx + (ex - sx) * 0.72, my = sy + (ey - sy) * 0.72, a = (Math.atan2(hy - ey, hx - ex) * 180) / Math.PI - 90;
  return `<path d="M${mx} ${my}L${ex} ${ey}L${hx} ${hy}" fill="none" stroke="${FUR}" stroke-width="15" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M${sx} ${sy}L${mx} ${my}" stroke="#196f3d" stroke-width="24" stroke-linecap="round"/><path d="M${sx} ${sy}L${mx} ${my}" stroke="${GREEN}" stroke-width="20.500" stroke-linecap="round"/>
    ${held}<g transform="translate(${hx} ${hy}) rotate(${a})"><path d="M-9-3c0-5 18-5 18 0l2 13c.400 3-1.200 4-4 4H-7c-2.800 0-4.400-1-4-4Z" fill="${HOOF}"/><path d="M0 2v12" stroke="${TAN}" stroke-width="1.500" opacity=".6"/></g>`;
};
const L = [87, 160], R = [153, 160];
const CLOCK = `<g transform="translate(136 172)"><rect x="-3.500" y="-20" width="7" height="6" rx="1.500" fill="#8d9aa3"/><circle r="15" fill="#8d9aa3"/><circle r="11.500" fill="#fff"/><path class="wskazowka" d="M0 2V-9" stroke="#d7263d" stroke-width="2.400" stroke-linecap="round"/></g>`;
const BOARD = `<g transform="rotate(-9 96 192)"><rect x="70" y="166" width="46" height="56" rx="4" fill="#7b5a3d"/><rect x="74" y="172" width="38" height="46" fill="#fff"/><rect x="84" y="162" width="18" height="8" rx="2" fill="#8d9aa3"/><path d="M79 182h18m-18 8h27m-27 8h22m-22 8h25" stroke="#aebbb5" stroke-width="2.600"/><path d="m102 181 3 3 5-6" fill="none" stroke="${GREEN}" stroke-width="2.800"/></g>`;
const PENCIL = '<path d="m136 186-14 13-3 5 5-2 15-13Z" fill="#ffc400" stroke="#14211d" stroke-width="1"/>';
/** Dla każdej pozy lewa i prawa ręka. */
const POSES = {
  spokoj: [limb(L, [60, 188], [83, 209]), limb(R, [180, 188], [157, 209])],
  macha: [limb(L, [60, 188], [83, 209]), limb(R, [185, 176], [198, 132])],
  kciuk: [limb(L, [60, 188], [83, 209]), limb(R, [184, 188], [186, 148])],
  stoper: [limb(L, [60, 188], [83, 209]), limb(R, [176, 198], [146, 188], CLOCK)],
  notes: [limb(L, [66, 198], [84, 214], BOARD), limb(R, [178, 200], [144, 194], PENCIL)],
  wskazuje: [limb(L, [60, 188], [83, 209]), limb(R, [186, 164], [216, 142])],
};
/** part: cala, popiersie (do pasa) albo glowa. solo: Halina jest na ekranie sama, bez sceny z rowerzystą. */
export function figure({ mood = 'spokoj', pose = 'spokoj', part = 'cala', solo = true } = {}) {
  const box = h(`div.trenerka.${part}`, { 'aria-hidden': 'true' });
  if (part === 'glowa') {
    const shots = heads.get(mood);
    if (shots) { box.classList.add('zywa'); box.append(...shots); if (!still()) live(box); return box; }
  } else {
    const H = halina();
    if (H) {
      box.classList.add('zywa'); H[still() ? 'still' : 'show'](box, { mood, pose, part, solo });
      H.onLost = () => {
        const last = H.box ?? box, look = { mood: H.mood, pose: H.pose, part: H.part ?? part };
        last.classList.remove('zywa'); sketch(last, look);
        H.onBack = () => { if (!last.isConnected) return; last.replaceChildren(); last.classList.add('zywa'); H[still() ? 'still' : 'show'](last, { ...look, solo }); };
      };
      if (solo && !still()) H.grab(box);
      return box;
    }
  }
  return sketch(box, { mood, pose, part });
}
/** Zdjęcia głowy z modelu 3D, po trzy na każdą minę. Powstają raz, za zasłoną przed pierwszą jazdą. */
const heads = new Map();
export function prepareHeads() {
  const H = heads.size ? null : halina(), size = Math.round(7 * parseFloat(getComputedStyle(document.documentElement).fontSize) * Math.min(devicePixelRatio || 1, 2)); // 7rem jak w style.css
  if (H) for (const mood of ['spokoj', 'radosc', 'duma', 'troska']) { const shots = H.portrait(mood, size); shots.forEach((c, i) => { c.className = ['c-cisza', 'c-mowi', 'c-mruga'][i]; }); heads.set(mood, shots); }
}
/** Halina jako rysunek. */
function sketch(box, { mood, pose, part }) {
  const view = part === 'cala' ? '0 0 240 316' : part === 'glowa' ? '40 2 160 150' : '0 0 240 204';
  const layer = (cls, art) => `<svg class="${cls}" viewBox="${view}">${art}</svg>`;
  box.innerHTML = part === 'glowa' ? layer('t-glowa', head(mood)) : [layer('t-tulow', BODY), layer(`t-lewa ${pose}`, POSES[pose][0]), layer('t-glowa', head(mood)), layer(`t-prawa ${pose}`, POSES[pose][1])].join('');
  if (!still()) live(box);
  return box;
}
/** Mruganie i strzyganie uszami w nieregularnych odstępach, dopóki postać jest na ekranie. */
function live(box) {
  const flash = (cls, ms) => { box.classList.add(cls); setTimeout(() => box.classList.remove(cls), ms); };
  const next = () => setTimeout(() => { if (!box.isConnected) return; flash('mruga', 130); if (Math.random() < 0.3) flash('strzyze', 170); next(); }, 1800 + Math.random() * 4200);
  next();
}

/** Tekst w dymku pojawia się literka po literce, a Halina rusza ustami. Miejsce na cały tekst jest zajęte od razu. */
let spoken = '';
export function speech(who, words, { again = false } = {}) {
  const text = tidy(words);
  const seen = h('span'), rest = h('span.reszta', text), line = h('p.mowa', { 'aria-label': text }, seen, rest);
  if (still() || (text === spoken && !again)) { seen.textContent = text; rest.textContent = ''; return line; }
  spoken = text;
  let i = 0, shown = false, wait = 0;
  const timer = setInterval(() => {
    if (!line.isConnected) { if (shown || ++wait > 60) clearInterval(timer); return; }
    shown = true;
    i = Math.min(text.length, i + 2); seen.textContent = text.slice(0, i); rest.textContent = text.slice(i);
    who.classList.toggle('mowi', i < text.length && !/[.!?]/.test(text[i - 1]) && Math.floor(i / 6) % 2 === 0);
    if (i >= text.length) clearInterval(timer);
  }, 38);
  return line;
}

// ---------- ekran główny ----------
/** Popiersie nad tabliczką z tym, co Halina ma dziś do powiedzenia. */
export function coachPlate(app) {
  const say = hello(app.p, new Date(), app.others()), who = figure({ ...say, part: 'popiersie', solo: false }), { met, stars } = coach(app.p);
  return h('button.trener-dom', { onclick: () => app.show('trainer') }, who,
    h('span.plate', speech(who, say.text), h('span.dalej', met ? 'Plan, zadania i postępy' : 'Poznajmy się', met && stars ? h('span.gwiazdki', icon('gwiazda', '#dba000'), num(stars)) : null)));
}
/** Komentarz po jeździe. */
export function coachNote(app, out) {
  if (!out.coach) return null;
  const who = figure({ mood: out.coach.mood, pose: out.coach.mood === 'troska' ? 'spokoj' : 'kciuk', part: 'popiersie' });
  return h('div.trener-ocena', who, h('div', h('h2', 'Halina o tej jeździe'), speech(who, out.coach.text, { again: true }), effort(app, out), h('div.actions', h('button.btn', { onclick: () => app.show('trainer') }, 'Plan i zadania'))));
}

/** Pytanie po treningu. Odpowiedź od razu poprawia stopień albo FTP, a dopóki widać podsumowanie, można zmienić zdanie. */
function effort(app, out) {
  if (!asks(out.ride)) return null;
  const box = h('div.wysilek'), draw = () => box.replaceChildren(
    options('Jak ciężko było?', EFFORT, out.ride.rpe ?? null, v => { const q = rate(app.p, out.ride, v, out.undo); out.undo = q.undo; out.answer = q.text; app.save(); draw(); }),
    h('p', { role: 'status' }, out.answer ?? 'Oceń cały trening, a dopasuję do tego następne.'));
  draw(); return box;
}

// ---------- ekran trenerki ----------
const TABS = [['plan', 'Plan'], ['zadania', 'Zadania'], ['postepy', 'Postępy'], ['cel', 'Cel']];
export function trainer(app, open = 'plan') {
  const { p } = app, c = coach(p), now = new Date(), stage = h('div.scena'), right = h('div.stack'), bar = h('div.opts');
  let tab = c.met ? open : 'cel';
  const talk = (mood, pose, text, again = false) => { const who = figure({ mood, pose }); stage.replaceChildren(h('div.dymek', speech(who, text, { again })), who); };
  const save = () => app.save();
  function go(id, words) {
    tab = id; title.textContent = c.met ? 'Halina, Twoja trenerka' : 'Poznaj Halinę';
    bar.replaceChildren(...(c.met ? TABS : []).map(([k, name]) => h(`button.btn${k === tab ? '.main' : ''}`, { 'aria-pressed': String(k === tab), onclick: () => { if (k !== tab) go(k); } }, name)));
    const say = words ?? intro(p, tab, now, app.others());
    talk(say.mood, say.pose, say.text);
    draw(); page.querySelector('.body').scrollTop = 0;
  }
  const draw = () => right.replaceChildren(...{ plan, zadania, postepy, cel }[tab]().flat().filter(Boolean));

  // ----- plan -----
  function plan() {
    const wp = weekPlan(p, now), list = sessions(p, wp), tip = today(p, now), goal = cycleGoal(p, now), pickId = list.findIndex(s => !s.ride && s.kind === tip.kindId);
    save();
    return [
      p.ftpSource === 'szacunek' ? null : h('ol.cykl', { 'aria-label': 'Cztery tygodnie cyklu' }, PHASES.map((f, i) => h(`li${i === wp.phase ? '.teraz' : i < wp.phase ? '.byl' : ''}`, h('b', f.name), h('small', i === wp.phase ? 'ten tydzień' : i === 3 ? 'test' : ''))),
      ),
      h('div.sec', h('h2', p.ftpSource === 'szacunek' ? 'Pierwszy tydzień' : PHASES[wp.phase].name), h('p', p.ftpSource === 'szacunek' ? 'Zaczynamy od lekkiej jazdy i testu. Potem układam cykl na cztery tygodnie.' : PHASES[wp.phase].note),
        h('div.list', list.map((s, i) => row(s, i, i === pickId, tip))),
        h('div.actions', { style: { marginTop: '1rem' } }, outsideButton(app))),
      pickId < 0 && list.some(s => !s.ride) ? h('div.note', h('b', `Na dziś: ${tip.title}. `), tip.why, h('div.actions', { style: { marginTop: '.7rem' } }, h('button.btn.dark', { onclick: () => app.startSuggested(tip) }, 'Jedź'))) : null,
      goal ? h('div.sec', h('h2', `Cel cyklu: ${num(goal.target)} W`), h('p', `Zaczęło się od ${num(goal.from)} W, teraz masz ${num(p.ftp)} W. Sprawdzimy to w tygodniu od ${shortDay(goal.testWeek)}. To kierunek, a nie obietnica: ciało rośnie we własnym tempie.`), h('div', { style: { maxWidth: '42rem', marginTop: '.6rem' } }, meter(goal.share, 'ok'))) : null,
      h('details', h('summary', 'Skąd taki plan?'), h('ul.zasady', ['Mocne jazdy są najwyżej dwie w tygodniu i nigdy dzień po dniu, a reszta jest spokojna.', 'Trzy tygodnie pracy, a w czwartym krótsze jazdy i test.', 'Każdy rodzaj treningu ma dziesięć stopni. Udany podnosi Cię o jeden, za ciężki obniża.', 'Po treningu pytam, jak ciężko było. Dwa za łatwe albo za ciężkie z rzędu poprawiają też FTP.', 'Zaliczam też jazdy spoza planu i na innym rowerze, jeśli wysiłek był podobny.', 'Samopoczucie i liczby wpisane przed jazdą mogą zamienić mocną jazdę na lekką.'].map(t => h('li', t))), h('div.actions', { style: { marginTop: '.7rem' } }, h('button.btn', { onclick: () => app.show('science') }, 'Na czym to się opiera'))),
    ];
  }
  function row(s, i, pick, tip) {
    const mine = pick ? tip : asTip(p, s), w = mine.type === 'trening' ? workoutById(mine.workout) : null, min = w ? workoutSeconds(w) / 60 : s.kind === 'test' ? 15 : s.kind === 'wyscig' ? null : mine.minutes;
    const lighter = !s.ride && s.kind !== 'luz' && !pick && p.ftpSource !== 'szacunek';
    return h(`div.row.sesja${s.ride ? '.zrobione' : ''}${pick ? '.dzis' : ''}`,
      s.ride ? h('span.ptaszek', '✓') : w ? stepBars(w.steps) : h('span.znak', icon({ test: 'strzalka', wyscig: 'flaga' }[s.kind] ?? 'gora')),
      h('span', h('b', s.ride ? kindName(s.kind) : mine.title), h('small', s.ride ? `${s.ride.name}, ${shortDay(s.ride.day)}` : mine.why)),
      h('span.big', s.ride ? `${Math.round(s.ride.sec / 60)} min` : min ? `${Math.round(min)} min` : ''),
      s.ride ? h('span') : h('span.actions', lighter ? h('button.btn', { onclick: () => { swap(p, i, now); save(); go('plan', { mood: 'spokoj', pose: 'kciuk', text: 'Zamienione na lżejszą. Zmiana planu to nie porażka, tylko rozsądek.' }); } }, 'Lżej') : null, h(`button.btn.${pick ? 'main' : 'dark'}`, { onclick: () => app.startSuggested(mine) }, 'Jedź')));
  }

  // ----- zadania -----
  function zadania() {
    const list = tasks(p, now, app.others()), gifts = P.SHOP.filter(i => i.stars).sort((a, b) => a.stars - b.stars), next = gifts.find(i => i.stars > c.stars), before = gifts.filter(i => i.stars <= c.stars).at(-1)?.stars ?? 0;
    save();
    return [
      h('div.zadania', list.map(t => h(`div.zadanie${t.weekly ? '.tydzien' : ''}`,
        h('span.kiedy', t.weekly ? 'do niedzieli' : `do ${shortDay(t.m.until)}`), h('h2', t.name), h('p', t.tip),
        t.yes ? null : h('div', meter(t.share, 'ok'), h('small', `${num(Math.floor(t.value))} z ${num(t.target)} ${t.unit}`)),
        h('div.nagroda', h('span', icon('gwiazda', '#dba000'), '1'), h('span', `+${t.xp} pkt`), h('span', icon('moneta'), '25')),
        h('div.actions', t.go ? h('button.btn.dark', { onclick: () => app.startSuggested(t.go()) }, 'Jedź po to') : null, h('button.btn', { onclick: () => { another(p, t.m, now, app.others()); save(); go('zadania', { mood: 'radosc', pose: 'wskazuje', text: ['Dobrze, wymyślam coś innego.', 'To może to?', 'Mam jeszcze jeden pomysł.'][c.n % 3] }); } }, 'Wymyśl inne'))))),
      h('div.sec', h('h2', h('span.gwiazdki', icon('gwiazda', '#dba000'), num(c.stars)), ' ', plural(c.stars, 'gwiazdka', 'gwiazdki', 'gwiazdek')),
        h('p', `Jedna za każde zadanie, dwie za cały plan tygodnia. ${c.done ? `Zrobione zadania: ${num(c.done)}. ` : ''}${next ? `Przy ${next.stars} czeka prezent: ${{ helmet: 'kask', jersey: 'koszulka', bike: 'rama' }[next.slot]} „${next.name}”.` : 'Wszystkie rzeczy ode mnie są już Twoje.'}`),
        next ? h('div', { style: { maxWidth: '42rem', marginTop: '.6rem' } }, meter((c.stars - before) / (next.stars - before), 'xp')) : null,
        h('div.shop.prezenty', gifts.map(i => h(`div.item${i.stars <= c.stars ? '' : '.brak'}`, h('span.swatch', { style: { '--c': `#${i.color.toString(16).padStart(6, '0')}` } }), h('b', i.name), h('small', i.stars <= c.stars ? 'czeka w garażu' : `za ${count(i.stars, 'gwiazdkę', 'gwiazdki', 'gwiazdek')}`))))),
    ];
  }

  // ----- postępy -----
  function postepy() {
    const line = fitness(p, now), seen = insights(p, now), log = c.log.slice(-8), first = c.log.length ? null : h('p.empty', 'Pierwszy tydzień podsumuję w poniedziałek.');
    return [
      h('div.uwagi', seen.slice(0, seen.length > 3 ? 4 : seen.length).map(i => h(`div.uwaga.${i.mood}`, h('h2', i.title), h('p', i.text)))),
      h('div.cols',
        h('div.sec', h('h2', 'Twoje stopnie'), h('p', 'Od jednego do dziesięciu, dla każdego rodzaju wysiłku osobno.'),
          h('dl.stopnie', Object.entries(c.skill).map(([k, v]) => h('div', h('dt', SKILLS[k]), h('dd', { 'aria-label': `stopień ${v} z 10` }, Array.from({ length: 10 }, (_, i) => h(i < v ? 'i.jest' : 'i'))), h('b', String(v)))))),
        h('div.sec', h('h2', 'Kondycja'), h('p', 'Ile pracy ciało ma za sobą: średnia z sześciu tygodni, świeże jazdy liczą się mocniej.'),
          line.length > 1 ? lineChart(line.map(x => ({ label: shortDay(x.day), value: x.value })), { unit: 'pkt', digits: 1, label: 'Kondycja w kolejnych tygodniach' }) : h('p.empty', 'Linia pojawi się po dwóch tygodniach jazdy.')),
        h('div.sec', h('h2', 'Tydzień po tygodniu'), first ?? h('table', h('thead', h('tr', h('th', 'Tydzień od'), h('th.r', 'Plan'), h('th.r', 'Minuty'), h('th.r', 'FTP'))), h('tbody', [...log].reverse().map(l => h(`tr${l.done >= l.planned ? '.up' : ''}`, h('td', shortDay(l.week)), h('td.r', `${l.done} z ${l.planned}`), h('td.r', num(l.min)), h('td.r', num(l.ftp))))))),
        h('div.sec', h('h2', 'Więcej liczb'), h('p', 'Wykres FTP, rekordy mocy i kalendarz są w Postępie.'), h('div.actions', { style: { marginTop: '.7rem' } }, h('button.btn', { onclick: () => app.show('progress', 'forma') }, 'Forma'), h('button.btn', { onclick: () => app.show('progress', 'kalendarz') }, 'Kalendarz')))),
    ];
  }

  // ----- cel -----
  function cel() {
    const set = (fn, text) => v => { fn(v); c.met ? (weekPlan(p, now), save(), go('cel', { mood: 'radosc', pose: 'kciuk', text })) : draw(); };
    return [
      options('Na czym najbardziej Ci zależy?', Object.entries(GOALS).map(([id, g]) => ({ id, name: g.name, note: g.note })), c.goal, set(v => { c.goal = v; }, 'Dobrze, układam plan pod ten cel.')),
      options('Ile masz czasu na jedną jazdę?', MINUTES.map(n => ({ id: n, name: `${n} min` })), c.minutes, set(v => { c.minutes = v; }, 'Zapisane. Żaden trening nie będzie dużo dłuższy.')),
      options('Ile jazd w tygodniu?', [2, 3, 4, 5, 6].map(n => ({ id: n, name: String(n) })), p.goal, set(v => { p.goal = v; }, 'Lepiej mniej, a regularnie. Plan już się przeliczył.')),
      options('Podpowiedzi podczas jazdy', [{ id: true, name: 'Tak' }, { id: false, name: 'Nie' }], c.hints, set(v => { c.hints = v; }, c.hints ? 'Będę cicho. Odezwę się tylko w treningu, gdy trzeba coś zmienić.' : 'Będę się odzywać co kilka minut.')),
      c.met ? null : h('div.actions', h('button.btn.main', { onclick: () => { c.met = true; weekPlan(p, now); save(); go('plan', { mood: 'radosc', pose: 'kciuk', text: 'Gotowe, oto pierwszy tydzień. Plan będzie się zmieniał razem z Tobą.' }); } }, 'Ułóż mój plan')),
      h('p.note', 'Halina to postać z gry, a plan powstaje z prostych zasad i Twoich jazd. To nie jest porada lekarska. Przy bólu w klatce, zawrotach głowy lub duszności przerwij jazdę.'),
    ];
  }

  const page = sheet(app, '', bar, h('div.trener', stage, right)), title = page.querySelector('h1');
  go(tab, c.met ? null : hello(p, now));
  return page;
}
function intro(p, tab, now, others) {
  const c = coach(p);
  if (tab === 'plan') return hello(p, now, others);
  if (tab === 'zadania') return { mood: 'radosc', pose: 'wskazuje', text: c.done ? `Trzy nowe pomysły, policzone z Twoich jazd. ${count(c.done, 'zadanie', 'zadania', 'zadań')} już za Tobą.` : 'Te zadania są tylko dla Ciebie, bo liczę je z Twoich jazd. Gdy któreś zrobisz, wymyślę następne.' };
  if (tab === 'cel') return { mood: 'spokoj', pose: 'notes', text: 'Cel możesz zmienić, kiedy chcesz. Zrobione jazdy i stopnie zostają.' };
  const top = insights(p, now)[0];
  return { mood: top.mood === 'spokoj' ? 'spokoj' : top.mood, pose: 'notes', text: { duma: 'Zobacz, ile się zmieniło. To wszystko Twoja praca.', troska: 'Jest jedna rzecz, na którą trzeba uważać. Reszta wygląda dobrze.', spokoj: 'Oto, co widzę w Twoich jazdach.' }[top.mood] };
}
