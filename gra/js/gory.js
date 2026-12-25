// Słynne podjazdy: prawdziwe góry w wybranej skali, także na raty. Same dane i zasady, bez ekranu.
// Profile policzone z dróg OpenStreetMap (ODbL) i wysokości z modelu terenu EU-DEM, w promilach na równych odcinkach od dołu do góry.

import { clamp } from './util.js';

export const CLIMBS = [
  { id: 'gliczarow', name: 'Gliczarów Górny', where: 'Podhale, Polska', km: 4.5, from: 706, biome: 'laki', turn: 'wije', note: 'Krótko i stromo, z widokiem na Tatry.', grades: [8, 86, 108, 96, 89, 9, 27, 18, 100] },
  { id: 'rownica', name: 'Równica', where: 'Ustroń, Polska', km: 5.3, from: 392, biome: 'jesien', turn: 'zakosy', note: 'Beskidzki klasyk na pierwszy duży podjazd.', grades: [58, 82, 67, 126, 56, 103, 48, 73, 81, 53, 24] },
  { id: 'calobra', name: 'Sa Calobra', where: 'Majorka, Hiszpania', km: 10.2, from: 22, biome: 'kanion', turn: 'zakosy', note: 'Od morza w górę, agrafka za agrafką.', grades: [64, 88, 8, 108, 46, 93, 80, 40, 66, 97] },
  { id: 'karkonoska', name: 'Przełęcz Karkonoska', where: 'Karkonosze, Polska', km: 13.2, from: 362, biome: 'tatry', turn: 'wije', note: 'Dół jest łagodny, ale ostatnie pięć kilometrów to ściana.', grades: [34, 48, 51, 99, 33, 3, -28, 39, 84, 136, 80, 103, 139] },
  { id: 'huez', name: 'Alpe d’Huez', where: 'Alpy, Francja', km: 13.6, from: 723, biome: 'tatry', turn: 'zakosy', note: 'Najsłynniejsze 21 zakrętów kolarstwa.', grades: [96, 89, 95, 77, 101, 75, 81, 87, 80, 82, 95, 64, 69, 70] },
  { id: 'tourmalet', name: 'Col du Tourmalet', where: 'Pireneje, Francja', km: 19.1, from: 713, biome: 'laki', turn: 'wije', note: 'Długo i równo, a najtrudniej jest na końcu.', grades: [34, 73, 73, 79, 73, 72, 79, 82, 82, 61, 52, 64, 79, 81, 61, 94, 72, 87, 101] },
  { id: 'ventoux', name: 'Mont Ventoux', where: 'Prowansja, Francja', km: 21.4, from: 311, biome: 'kanion', turn: 'wije', note: 'Łagodny początek, a potem piętnaście kilometrów bez litości.', grades: [21, 32, 45, 60, 56, 49, 120, 83, 107, 89, 95, 101, 85, 94, 65, 57, 85, 59, 68, 87, 98] },
  { id: 'stelvio', name: 'Stelvio', where: 'Alpy, Włochy', km: 24.9, from: 911, biome: 'zima', turn: 'zakosy', note: 'Najwyższy z całej ósemki, 48 agrafek aż pod śnieg.', grades: [29, 58, 58, 57, 59, 68, 59, 70, 86, 53, 78, 76, 93, 48, 113, 80, 108, 83, 78, 91, 87, 82, 80, 89, 75] },
];
export const climbById = id => CLIMBS.find(q => q.id === id) ?? null;
/** Skala zmienia stromość, a droga zostaje tak samo długa. */
export const SCALES = [50, 75, 100, 125];
export const SECTIONS = 10; // tyle bram dzieli podjazd
export const gainOf = (q, scale = 100) => Math.round((q.grades.reduce((a, g) => a + g, 0) / q.grades.length) * q.km * scale / 100);
export const topOf = q => q.from + gainOf(q);
/** Podjazd miesiąca zmienia się pierwszego dnia. */
export const climbOfMonth = (now = new Date()) => CLIMBS[(now.getFullYear() * 12 + now.getMonth() + 3) % CLIMBS.length];
export const climbSpec = (id, scale) => { const q = climbById(id); return { seed: id, kind: 'szczyt', km: q.km, biome: q.biome, steep: scale / 100, v: 2 }; };
/** Skala na początek, dobrana do siły w watach na kilogram. */
export const scaleFor = wkg => (wkg < 2 ? 50 : wkg < 2.8 ? 75 : 100);

/** Kawałki trasy dla generatora. */
export function ascent(q, meters, steep) {
  const len = meters / q.grades.length;
  return q.grades.map((g, i) => ({ len, grade: (g / 1000) * steep, type: g < 0 ? 'zjazd' : 'podjazd', turn: q.turn === 'zakosy' && g > 40 ? 'zakosy' : i % 3 ? 'wije' : undefined }));
}

// ---------- postęp gracza: p.climbs[id] = { at, sec, best, done } i w każdym z nich wartość dla skali ----------
export const logOf = (p, id) => p.climbs?.[id] ?? { at: {}, sec: {}, best: {}, done: {} };
/** Metry od dołu, z których rusza następna rata. */
export const reached = (p, id, scale) => logOf(p, id).at[scale] ?? 0;
export const scaleOpen = (p, id, scale) => scale <= 100 || Boolean(p.demo || logOf(p, id).done[100]);
export const conquered = p => Object.values(p.climbs ?? {}).filter(q => Object.values(q.done).some(Boolean)).length;
export function restart(p, id, scale) { const log = p.climbs?.[id]; if (log) { delete log.at[scale]; delete log.sec[scale]; } }
/** Dukaty za szczyt: pełna nagroda za pierwszy raz w tej skali, potem ćwiartka. W swoim miesiącu góra płaci podwójnie, ale tylko raz. */
export function prizeFor(q, scale, first, month) { return Math.max(5, Math.round((gainOf(q, scale) / 10) * (first ? 1 : 0.25) * (month ? 2 : 1) / 5) * 5); }

/** Dopisuje przejazd. climb: { id, scale, at } z wyniku jazdy. */
export function noteClimb(p, { id, scale, at }, { seconds, complete }, now = new Date()) {
  const info = climbById(id), log = ((p.climbs ??= {})[id] ??= { at: {}, sec: {}, best: {}, done: {} }), sec = (log.sec[scale] ?? 0) + seconds;
  if (!complete) { log.at[scale] = Math.round(at); log.sec[scale] = sec; return { info, scale, share: clamp(at / (info.km * 1000), 0, 1), left: info.km - at / 1000 }; }
  const first = !log.done[scale], before = log.best[scale] ?? null, stamp = `${now.getFullYear()}-${now.getMonth() + 1}`, month = climbOfMonth(now) === info && log.month !== stamp;
  log.done[scale] = (log.done[scale] ?? 0) + 1; delete log.at[scale]; delete log.sec[scale];
  if (before === null || sec < before) log.best[scale] = sec;
  if (month) log.month = stamp;
  return { info, scale, share: 1, total: sec, first, before, month, coins: prizeFor(info, scale, first, month), xp: Math.round(gainOf(info, scale) * (first ? 0.3 : 0.1)), opens: first && scale === 100 };
}
