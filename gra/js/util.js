// Drobne narzędzia bez zależności od ekranu.

/** Numer wydania gry, ten sam co w sw.js. Zapisuje się przy każdej jeździe. */
export const RELEASE = 60;

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

export function hash(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 16777619); }
  h ^= h >>> 13; h = Math.imul(h, 0x5bd1e995); h ^= h >>> 15;
  return h >>> 0;
}

/** Powtarzalny generator liczb losowych: to samo ziarno daje tę samą trasę. */
export function rng(seed) {
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  next.range = (lo, hi) => lo + (hi - lo) * next();
  next.int = (lo, hi) => Math.floor(next.range(lo, hi + 1));
  next.pick = list => list[Math.floor(next() * list.length)];
  next.shuffle = list => {
    const out = [...list];
    for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(next() * (i + 1)); [out[i], out[j]] = [out[j], out[i]]; }
    return out;
  };
  return next;
}

function cell(ix, iy, seed) {
  let h = Math.imul(ix, 374761393) ^ Math.imul(iy, 668265263) ^ seed;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Gładki szum 2D w zakresie -1..1. */
export function noise2(x, y, seed) {
  const ix = Math.floor(x), iy = Math.floor(y);
  let fx = x - ix, fy = y - iy;
  fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
  const a = cell(ix, iy, seed), b = cell(ix + 1, iy, seed);
  const c = cell(ix, iy + 1, seed), d = cell(ix + 1, iy + 1, seed);
  return (a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy) * 2 - 1;
}

export function fbm(x, y, seed, octaves) {
  let sum = 0, amp = 0.5, total = 0;
  for (let i = 0; i < octaves; i++) {
    sum += amp * noise2(x, y, seed + i * 1013);
    total += amp;
    amp *= 0.5; x = x * 2.03 + 17.3; y = y * 2.03 - 9.1;
  }
  return sum / total;
}

export const num = (n, digits = 0) =>
  n.toLocaleString('pl-PL', { minimumFractionDigits: digits, maximumFractionDigits: digits });

export function clock(seconds) {
  const s = Math.max(0, Math.round(seconds));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60);
  const tail = String(s % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${tail}` : `${m}:${tail}`;
}

/** Polska odmiana: plural(5, 'jazda', 'jazdy', 'jazd') => 'jazd'. */
export function plural(n, one, few, many) {
  const a = Math.abs(n);
  if (a === 1) return one;
  const d = a % 10, t = a % 100;
  return d >= 2 && d <= 4 && !(t >= 12 && t <= 14) ? few : many;
}
export const count = (n, one, few, many) => `${num(n)} ${plural(n, one, few, many)}`;

/** Data lokalna jako RRRR-MM-DD. */
export const dayKey = (date = new Date()) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

/** Poniedziałek tygodnia, w którym leży data, jako RRRR-MM-DD. */
export function weekKey(date = new Date()) {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate(), 12);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return dayKey(d);
}
/** Miesiąc RRRR-MM przesunięty o n miesięcy. */
export function shiftMonth(month, n) {
  const [y, m] = month.split('-').map(Number);
  return dayKey(new Date(y, m - 1 + n, 1, 12)).slice(0, 7);
}
export function shiftWeek(key, weeks) {
  const [y, m, d] = key.split('-').map(Number);
  return dayKey(new Date(y, m - 1, d + weeks * 7, 12));
}

/** Do celu tygodnia liczą się jazdy od 8 minut. */
export const countsForGoal = r => r.sec >= 480;
/** Przejazd na innym rowerze, wpisany ręcznie. Opis w poza.js. */
export const isOutside = r => r.mode === 'poza';

/** Wpisuje do bufora i-ty wektor. Karta graficzna dostaje bufor od nowa tylko wtedy, gdy coś się naprawdę zmieniło. */
export function put(attr, i, x, y, z, w) {
  const a = attr.array, n = attr.itemSize, o = i * n, f = Math.fround;
  if (a[o] === f(x) && a[o + 1] === f(y) && a[o + 2] === f(z) && (n < 4 || a[o + 3] === f(w))) return;
  a[o] = x; a[o + 1] = y; a[o + 2] = z; if (n > 3) a[o + 3] = w;
  attr.needsUpdate = true;
}
