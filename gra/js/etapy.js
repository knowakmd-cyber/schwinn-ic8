// Wyścig wieloetapowy: siedem etapów w cztery tygodnie, trzy klasyfikacje i trzy koszulki. Same zasady, bez ekranu.

import { dayKey, hash, rng } from './util.js';
import { RIVALS } from './rivals.js';

export const LEGS = [
  { name: 'Na rozgrzewkę', kind: 'plaska', minutes: 14, note: 'Płasko, więc rządzą sprinterzy.' },
  { name: 'Przez pagórki', kind: 'pagorki', minutes: 17, note: 'Pierwsze punkty dla górali.' },
  { name: 'Ulicami miasta', kind: 'plaska', city: true, minutes: 15, note: 'Szybko, wśród tłumu kibiców.' },
  { name: 'Ścianki', kind: 'scianki', minutes: 18, note: 'Krótkie i strome, jedna po drugiej.' },
  { name: 'Agrafki', kind: 'serpentyny', minutes: 20, note: 'Długi podjazd zakręt za zakrętem.' },
  { name: 'Etap królewski', kind: 'gory', minutes: 24, note: 'Najtrudniejszy dzień wyścigu.' },
  { name: 'Wielki finał', kind: 'wyprawa', minutes: 25, final: true, note: 'Punkty i bonifikaty liczą się podwójnie.' },
];
/** Klasyfikacje od najważniejszej. design 4 to grochy, opis wzorów w rivals.js i materials.js. */
export const RANKS = {
  lider: { name: 'Generalna', who: 'lidera', color: 0xffd21f, design: 0, accent: 0x23303b },
  sprint: { name: 'Sprinterska', who: 'sprintera', color: 0x14984a, design: 0, accent: 0xffffff },
  gory: { name: 'Górska', who: 'górala', color: 0xf5f5f0, design: 4, accent: 0xd7263d },
};
export const KINDS = Object.keys(RANKS);
const BONUS = [10, 6, 4], FINISH = [20, 15, 11, 8, 6, 4, 2, 1], CREST = [6, 4, 3, 2, 1], GATE = [5, 3, 2, 1], HILLS = [[90, [8, 6, 4, 2, 1]], [40, [5, 3, 2, 1]], [0, [3, 2, 1]]];
/** Punkty za kolejne miejsca na bramie w środku etapu. */
export const gatePoints = (type, gain = 0, final = false) => (type === 'sprint' ? GATE : HILLS.find(([m]) => gain >= m)[1]).map(v => v * (final ? 2 : 1));

const EDGE = { plaska: 0.08, pagorki: 0.04, scianki: -0.03, serpentyny: -0.06, gory: -0.07 };
/** Mnożnik mocy na danym terenie: sprinterzy mają swoje dni na płaskim, a górale w górach. */
export const formOn = (type, kind) => 1 + (EDGE[kind] ?? 0) * (type === 'sprinter' ? 1 : type === 'gorski' ? -1 : 0);

/** Zapis na nową edycję. Skład dobiera się tak, żeby w każdej klasyfikacji było z kim walczyć. W demo na żaden etap nie trzeba czekać. */
export function enroll(p, now = new Date()) {
  const no = p.tourNo = (p.tourNo ?? 0) + 1, r = rng(hash(`peleton/${no}/${p.created}/${dayKey(now)}`)), of = type => r.shuffle(RIVALS.filter(q => q.type === type)).slice(0, 2);
  const sure = [...of('gorski'), ...of('sprinter')], rest = r.shuffle(RIVALS.filter(q => !sure.includes(q))).slice(0, 5);
  return (p.tour = { no, start: dayKey(p.demo ? new Date(now - 28 * 86400e3) : now), rivals: [...sure, ...rest].map(q => q.id), done: [], specs: [] });
}
export const over = t => t.done.length >= LEGS.length;
/** Dwa etapy na tydzień. Spóźnienie nic nie kosztuje, etap po prostu czeka. */
export function opensOn(t, i) { const [y, m, d] = t.start.split('-').map(Number); return dayKey(new Date(y, m - 1, d + 7 * Math.floor(i / 2), 12)); }
export const legOpen = (t, i, now = new Date()) => i === t.done.length && dayKey(now) >= opensOn(t, i);

/** Tabela klasyfikacji po n etapach: czas z bonifikatami albo punkty. gap: strata do pierwszego miejsca. */
export function standings(t, kind, n = t.done.length) {
  const legs = t.done.slice(0, n), time = id => legs.reduce((a, d) => a + d.times[id] - (d.bonus[id] ?? 0), 0);
  const rows = ['ja', ...t.rivals].map(id => ({ id, me: id === 'ja', time: time(id), value: kind === 'lider' ? time(id) : legs.reduce((a, d) => a + (d[kind][id] ?? 0), 0) }));
  rows.sort((a, b) => (kind === 'lider' ? 0 : b.value - a.value) || a.time - b.time || (a.me ? -1 : 1));
  return rows.map(r => ({ ...r, gap: Math.abs(r.value - rows[0].value) }));
}
/** Kto w czym jedzie. Lider kilku klasyfikacji zakłada ważniejszą koszulkę, a drugą wozi następny w tabeli. */
export function wearers(t, n = t.done.length) {
  const out = {};
  if (n) for (const kind of KINDS) { const row = standings(t, kind, n).find(r => !out[r.id] && (kind === 'lider' || r.value > 0)); if (row) out[row.id] = kind; }
  return out;
}
const leads = (t, kind, n) => { const top = n ? standings(t, kind, n)[0] : null; return Boolean(top?.me && (kind === 'lider' || top.value > 0)); };

/** Dopisuje ukończony etap. result: wynik jazdy z kolejnością na mecie i na bramach. */
export function noteLeg(p, { no, leg }, { order, gates = [] }, now = new Date()) {
  const t = p.tour;
  if (!t || t.no !== no || leg !== t.done.length || over(t)) return null;
  const { final, kind } = LEGS[leg], k = final ? 2 : 1, d = { day: dayKey(now), place: order.findIndex(o => o.id === 'ja') + 1, times: {}, bonus: {}, sprint: {}, gory: {} }, add = (box, id, v) => { if (v) box[id] = (box[id] ?? 0) + v; };
  const flat = !['gory', 'serpentyny', 'scianki'].includes(kind); // na metach w górach jest mniej punktów dla sprinterów
  order.forEach((o, i) => { d.times[o.id] = Math.round(o.time * 10) / 10; add(d.bonus, o.id, (BONUS[i] ?? 0) * k); add(d.sprint, o.id, ((flat ? FINISH : CREST)[i] ?? 0) * k); });
  for (const g of gates) gatePoints(g.type, g.gain, final).forEach((v, i) => { if (g.order[i]) add(d[g.type === 'sprint' ? 'sprint' : 'gory'], g.order[i], v); });
  t.done.push(d);
  const n = t.done.length, table = standings(t, 'lider'), ranks = Object.fromEntries(KINDS.map(q => [q, standings(t, q).findIndex(r => r.me) + 1]));
  const out = { no, leg, place: d.place, ranks, gap: table.find(r => r.me).gap, ahead: table[1].gap, sprint: d.sprint.ja ?? 0, gory: d.gory.ja ?? 0, over: over(t), took: KINDS.filter(q => leads(t, q, n) && !leads(t, q, n - 1)), lost: KINDS.filter(q => !leads(t, q, n) && leads(t, q, n - 1)), coins: 0, xp: 60 };
  if (out.over) {
    out.won = KINDS.filter(q => leads(t, q, n));
    out.coins = ([250, 170, 120][ranks.lider - 1] ?? 70) + 60 * out.won.length;
    out.xp = 400 + 100 * out.won.length;
    out.fresh = out.won.filter(q => !p.trophies.includes(q));
    p.trophies.push(...out.fresh);
    p.tours.push({ no, day: d.day, ranks, won: out.won });
  }
  return out;
}
