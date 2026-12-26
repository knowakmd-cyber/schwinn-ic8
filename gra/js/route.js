// Generator tras. Ta sama specyfikacja {seed, kind, km, biome, steep} zawsze daje tę samą trasę,
// więc można ją zapisać jako krótki klucz i ścigać się na niej ze swoim rekordem.

import { clamp, hash, lerp, noise2, rng, smooth } from './util.js';
import { estimateTime, FLAT } from './physics.js';
import { SURFACES, figures, planSectors, planViews } from './plan.js';
import { OWNER_NAMES, PLACE_NAMES, isCity } from './miasta.js';
import { SECTIONS, ascent, climbById } from './gory.js';
import { forkPlan, splitSeed, turned } from './rozjazdy.js';
import { openPlace } from './miejsca.js';

export const KINDS = {
  plaska: { name: 'Płasko', hint: 'szybko i równo' },
  pagorki: { name: 'Pagórki', hint: 'krótkie podjazdy' },
  gory: { name: 'Góry', hint: 'długi podjazd' },
  scianki: { name: 'Ścianki', hint: 'krótko i stromo' },
  serpentyny: { name: 'Serpentyny', hint: 'zakosami na przełęcz' },
  wyprawa: { name: 'Wyprawa', hint: 'wszystkiego po trochu' },
};
/** Wersja generatora. Trasy zapisane wcześniej zostają takie, jakie były. */
export const VERSION = 2;

export const BIOMES = {
  laki: { name: 'Łąki', level: 1 },
  tatry: { name: 'Góry i świerki', level: 1 },
  wybrzeze: { name: 'Wybrzeże', level: 1 },
  jesien: { name: 'Złota jesień', level: 3 },
  kanion: { name: 'Czerwony kanion', level: 5 },
  zima: { name: 'Zimowa dolina', level: 7 },
  miasto: { name: 'Nocne miasto', level: 10 },
  sady: { name: 'Kwitnące sady', level: 13 },
  wroclaw: { name: 'Wrocław', level: 1, city: true },
  paryz: { name: 'Paryż', level: 1, city: true },
  nowyjork: { name: 'Nowy Jork', level: 1, city: true },
  tokio: { name: 'Tokio', level: 1, city: true },
};

/** Trudność w kolorach szlaków. */
export const BLAZES = [
  { id: 'zielony', name: 'Szlak zielony', note: 'łatwy' },
  { id: 'niebieski', name: 'Szlak niebieski', note: 'umiarkowany' },
  { id: 'czerwony', name: 'Szlak czerwony', note: 'wymagający' },
  { id: 'czarny', name: 'Szlak czarny', note: 'bardzo trudny' },
];

const PLACES = {
  laki: ['Dolina', 'Łąki', 'Droga', 'Pola', 'Ścieżka'],
  tatry: ['Przełęcz', 'Grań', 'Dolina', 'Hala', 'Szlak'],
  wybrzeze: ['Zatoka', 'Klify', 'Wybrzeże', 'Przylądek', 'Mierzeja'],
  jesien: ['Las', 'Aleja', 'Wzgórza', 'Dolina', 'Trakt'],
  kanion: ['Kanion', 'Wąwóz', 'Skały', 'Pustkowie', 'Brama'],
  zima: ['Dolina', 'Przełęcz', 'Lodowiec', 'Trakt', 'Polana'],
  miasto: ['Bulwary', 'Aleja', 'Dzielnica', 'Obwodnica', 'Mosty'],
  sady: ['Sady', 'Ogrody', 'Wzgórza', 'Aleja', 'Dolina'],
  ...PLACE_NAMES,
};
const OWNERS = {
  laki: ['Rudego Lisa', 'Leniwych Bocianów', 'Dzikich Maków', 'Zagubionego Kapelusza', 'Tysiąca Świerszczy', 'Wesołego Młynarza', 'Bosych Stóp', 'Siedmiu Wiatraków'],
  tatry: ['Srebrnego Jelenia', 'Śpiących Olbrzymów', 'Ostatniego Śniegu', 'Starego Bacy', 'Białej Sowy', 'Trzech Wodospadów', 'Zbójeckiego Skarbu', 'Orlich Piór'],
  wybrzeze: ['Zatopionych Dzwonów', 'Starego Latarnika', 'Dziewiątej Fali', 'Bursztynowej Mewy', 'Słonego Wiatru', 'Zielonej Butelki', 'Dwóch Kotwic', 'Ciekawskich Fok'],
  jesien: ['Miedzianych Liści', 'Ostatnich Grzybiarzy', 'Pierwszej Mgły', 'Bezsennego Borsuka', 'Rudych Wiewiórek', 'Dymiących Ognisk', 'Cichego Leśniczego', 'Złotych Kasztanów'],
  kanion: ['Czerwonego Słońca', 'Uśpionego Węża', 'Tysiąca Ech', 'Samotnego Kaktusa', 'Zakurzonych Butów', 'Płonących Skał', 'Wędrownego Sępa', 'Suchej Rzeki'],
  zima: ['Zorzy Polarnej', 'Skrzypiącego Śniegu', 'Białych Wilków', 'Zamarzniętej Rzeki', 'Lodowych Lampionów', 'Długiej Nocy', 'Śnieżnego Zająca', 'Gorącej Herbaty'],
  miasto: ['Neonowych Kotów', 'Ostatniego Tramwaju', 'Bezsennych Okien', 'Mokrego Asfaltu', 'Elektrycznych Snów', 'Nocnych Kurierów', 'Tysiąca Świateł', 'Pustych Parkingów'],
  sady: ['Różowego Deszczu', 'Pracowitych Pszczół', 'Tysiąca Płatków', 'Pierwszego Pocałunku', 'Śpiewających Szpaków', 'Majowego Poranka', 'Jedwabnych Wstążek', 'Białego Kota'],
  ...OWNER_NAMES,
};
/** Właściciele pasujący do każdej krainy. */
const ANYONE = ['Zgubionej Pompki', 'Pękniętej Szprychy', 'Wesołego Łańcucha', 'Trzech Kogutów', 'Ostatniego Zakrętu', 'Siódmego Biegu', 'Cichych Hamulców', 'Upartego Osła', 'Drugiego Oddechu', 'Czwartej Kawy', 'Zapomnianej Kanapki', 'Krzywej Korby', 'Szalonego Listonosza', 'Niedzielnych Kolarzy', 'Małych Zwycięstw', 'Wielkiej Pętli', 'Pustego Bidonu', 'Dzielnych Łydek', 'Starej Dętki', 'Dobrych Nóg'];
const CLIMBS = ['Diabelski Garb', 'Kozia Ściana', 'Wilczy Próg', 'Babia Zmarszczka', 'Zerwane Kolano', 'Płonące Uda', 'Orla Drabina', 'Smocza Szyja', 'Kamienny Język', 'Ciężka Łapa', 'Wietrzne Siodło', 'Ostatnia Prosta w Górę'];
const SPRINTS = ['Kurza Stopka', 'Przy Młynie', 'Szybka Prosta', 'Zajęcza Miedza', 'Stary Most', 'Pod Lipami', 'Kamień Milowy', 'Błędne Koło'];

const DS = 4;       // odstęp próbek w metrach
const SPREAD = 0.36; // o ile radianów rozchodzi się każda z dróg na rozjeździe
const PRE = 480;    // droga przed startem
const POST = 1600;  // droga za metą
const APART = 40;   // o tyle przed startem stoi meta pętli, żeby dwie bramy nie stały w jednym miejscu

export const routeKey = s => [s.seed, s.kind, s.km, s.biome, s.steep, ...(s.v ? [s.v] : [])].join('~');
export function specFromKey(key) {
  const [seed, kind, km, biome, steep, v] = key.split('~');
  return { seed, kind, km: Number(km), biome, steep: Number(steep), ...(v ? { v: Number(v) } : {}) };
}

/** Średnia ruchoma na sumach prefiksowych. */
const blurs = n => (src, half) => {
  const sums = new Float64Array(n + 1), out = new Float64Array(n);
  for (let i = 0; i < n; i++) sums[i + 1] = sums[i] + src[i];
  for (let i = 0; i < n; i++) {
    const a = Math.max(0, i - half), b = Math.min(n - 1, i + half);
    out[i] = (sums[b + 1] - sums[a]) / (b - a + 1);
  }
  return out;
};

function sections(kind, meters, steep, r) {
  const out = [];
  let left = meters, high = 0;
  const add = (len, grade, type) => {
    len = Math.min(len, left);
    if (len < 40) { left = 0; return; }
    out.push({ len, grade, type });
    left -= len; high += len * grade;
  };
  const down = (len, grade) => {
    if (high < 8) return;
    add(Math.min(len, (high * 0.95) / grade), -grade, 'zjazd');
  };
  add(r.range(260, 420), 0.002, 'plasko');
  while (left > 0) {
    if (kind === 'plaska') {
      add(r.range(700, 1700), r.range(-0.004, 0.007), 'plasko');
      if (r() < 0.45) { add(r.range(220, 480), r.range(0.02, 0.035) * steep, 'podjazd'); add(r.range(80, 200), 0, 'plasko'); down(r.range(250, 500), 0.022); }
    } else if (kind === 'pagorki') {
      add(r.range(380, 1200), r.range(0.03, 0.058) * steep, 'podjazd');
      add(r.range(80, 260), 0.004, 'plasko');
      down(r.range(350, 1100), r.range(0.028, 0.05));
      add(r.range(420, 1000), r.range(-0.004, 0.006), 'plasko');
    } else {
      add(r.range(1500, 4200), r.range(0.045, 0.07) * steep, 'podjazd');
      add(r.range(120, 320), 0.004, 'plasko');
      down(r.range(900, 2600), r.range(0.04, 0.06));
      add(r.range(500, 900), 0.002, 'plasko');
    }
  }
  return out;
}

export class Route {
  constructor(spec) {
    this.spec = spec;
    this.key = routeKey(spec);
    // Trasa z rozjazdami ma jedno ziarno niezależnie od wyborów, więc droga przed rozjazdem się nie zmienia.
    const plan = spec.kind === 'rozjazdy' ? forkPlan(spec) : null;
    this.seed = hash(`${plan ? splitSeed(spec.seed).base : spec.seed}/${spec.kind}/${spec.biome}`);
    this.place = spec.kind === 'okolica' ? openPlace(spec.seed) : null; // prawdziwe miejsce z miejsca.js
    this.length = plan ? plan.length : this.place ? this.place.length - APART : Math.round(spec.km * 1000);
    this.forks = plan ? plan.forks : [];
    this.biome = spec.biome;
    this.rich = (spec.v ?? 1) >= 2 || !['plaska', 'pagorki', 'gory'].includes(spec.kind);
    this.sectors = []; this.rivers = []; this.sights = []; this.scenes = []; this.aura = 'dzien';
    const r = rng(this.seed);
    this.name = `${r.pick(PLACES[spec.biome])} ${r.pick(r() < 0.5 ? OWNERS[spec.biome] : ANYONE)}`;

    this.climb = spec.kind === 'szczyt' ? climbById(spec.seed) : null; // słynny podjazd z gory.js
    if (this.climb) this.name = this.climb.name;
    if (this.place) this.#realStreets(r); else this.#invent(plan, spec, r);

    const perKm = this.ascent / (this.length / 1000);
    const score = perKm + (this.length / 1000) * 0.55;
    this.blaze = BLAZES[score < 11 ? 0 : score < 24 ? 1 : score < 42 ? 2 : 3];
  }

  /** Trasa wymyślona z ziarna: profil, przebieg, odcinki, zadania i widoki. */
  #invent(plan, spec, r) {
    const parts = plan ? plan.parts : this.climb ? ascent(this.climb, this.length, spec.steep) : this.rich ? figures(spec.kind, this.length, spec.steep, r, isCity(spec.biome)) : sections(spec.kind, this.length, spec.steep, r);
    this.#buildProfile(parts, spec);
    if (this.rich) this.#windingPath(parts); else this.#buildPath();
    this.#findSegments(parts, r);
    if (this.rich) {
      this.sectors = planSectors(this, parts, r);
      this.#planTasks(parts, r);
      planViews(this, rng(hash(`${this.key}/widoki`)));
    } else this.#planEvents(r);
  }

  /** Trasa po prawdziwych ulicach: pętla z mapy, powtórzona przed startem i za metą. */
  #realStreets(r) {
    const P = this.place, n = this.n = Math.ceil((PRE + this.length + POST) / DS) + 1, blur = this.blur = blurs(n), p = {};
    this.name = P.name; this.climbs = [];
    for (const k of ['X', 'Y', 'Z', 'T', 'G']) this[k] = new Float64Array(n);
    for (let i = 0; i < n; i++) { const [x, z] = P.on(i * DS - PRE); this.X[i] = x; this.Z[i] = z; this.Y[i] = P.height(x, z); }
    for (let i = 0; i < n; i++) {
      const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1); let t = Math.atan2(this.Z[b] - this.Z[a], this.X[b] - this.X[a]);
      if (i) t += Math.round((this.T[i - 1] - t) / (2 * Math.PI)) * 2 * Math.PI; // kierunek jest ciągły, więc po pętli różni się o pełny obrót
      this.T[i] = t;
    }
    const soft = blur(blur(this.Y, 6), 5); for (let i = 1; i < n; i++) this.G[i] = (soft[i] - soft[i - 1]) / DS;
    this.base = blur(this.Y, 60); this.ascent = 0; this.top = 0;
    for (let i = 0; i < n; i++) { const s = i * DS - PRE; if (s > 0 && s <= this.length) { this.ascent += Math.max(0, this.G[i]) * DS; this.top = Math.max(this.top, this.Y[i]); } }
    this.ascent = Math.round(this.ascent);
    this.sprints = P.sprints.map(([s, name]) => { const s0 = Math.round(P.fromMap(s)); return { type: 'sprint', s0, s1: s0 + 200, name }; });
    const sett = P.streets.map((q, i) => ({ ...q, end: P.streets[i + 1]?.s ?? this.length })).filter(q => q.surface === 3);
    for (const q of sett) { const last = this.sectors.at(-1); if (last && q.s - last.s1 < 40) last.s1 = q.end; else this.sectors.push({ type: 'bruk', surface: 'bruk', s0: q.s, s1: q.end, name: P.setts[q.name] ?? q.name }); }
    this.#planTasks([], r);
    this.scenes = P.scenes.map(([id, a, b]) => ({ id, s0: P.fromMap(a), s1: P.fromMap(b) }));
    this.sights = P.sights.map(q => { const o = P.near(q.x, q.z, 8), at = this.at(o.s, p); return { len: 20, ...q, s: o.s, side: Math.sign(o.w), y: P.height(q.x, q.z), sin: Math.sin(at.heading), cos: Math.cos(at.heading) }; });
    this.marks = P.marks.map(([s, name, text]) => ({ s: P.fromMap(s), name, text }));
  }

  #buildProfile(parts, spec) {
    const n = Math.ceil((PRE + this.length + POST) / DS) + 1;
    this.n = n;
    const raw = new Float64Array(n);
    let k = 0, end = PRE;
    for (const p of parts) {
      p.s0 = end - PRE; end += p.len; p.s1 = end - PRE;
      for (; k < n && k * DS < end; k++) raw[k] = k * DS < PRE ? 0 : p.grade;
    }
    // Drobne falowanie, żeby podjazd nie był idealną rampą.
    const wobble = this.rich ? 0.006 : spec.kind === 'gory' ? 0.013 : 0.007;
    for (let i = 0; i < n; i++) {
      const s = i * DS;
      if (s > PRE && s < PRE + this.length) raw[i] += noise2(s / 170, 3.7, this.seed) * wobble * (Math.abs(raw[i]) > 0.015 ? 1 : 0.35);
    }
    const blur = this.blur = blurs(n); // dwa przejścia dają łagodne wejście w podjazd
    this.G = this.rich ? blur(blur(raw, 9), 7) : blur(blur(raw, 12), 10); // krótkie ścianki nie mogą się rozmyć
    this.Y = new Float64Array(n);
    let low = Infinity;
    for (let i = 1; i < n; i++) this.Y[i] = this.Y[i - 1] + this.G[i] * DS;
    if (this.forks.length) low = 0; else for (let i = 0; i < n; i++) low = Math.min(low, this.Y[i]);
    this.ascent = 0;
    this.top = 0;
    for (let i = 0; i < n; i++) {
      this.Y[i] -= low;
      const s = i * DS - PRE;
      if (s > 0 && s <= this.length) {
        if (this.G[i] > 0) this.ascent += this.G[i] * DS;
        this.top = Math.max(this.top, this.Y[i]);
      }
    }
    this.ascent = Math.round(this.ascent);
    this.base = blur(this.Y, 60); // łagodna wysokość okolicy
  }

  // Kierunek jazdy nigdy nie odchyla się od osi X o więcej niż ok. 60°, więc droga się nie przecina,
  // a teren można budować jako siatkę wzdłuż X.
  #buildPath() {
    const n = this.n, twist = { plaska: 0.62, pagorki: 0.85, gory: 0.8 }[this.spec.kind];
    this.X = new Float64Array(n);
    this.Z = new Float64Array(n);
    this.T = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      const s = i * DS;
      const wide = noise2(s / 330, 11.1, this.seed + 7) * 1.25 + noise2(s / 150, 5.2, this.seed + 9) * 0.35;
      const steep = clamp((this.G[i] - 0.035) / 0.02, 0, 1);
      const zigzag = Math.sin((s / 230) * Math.PI) * 0.95 * steep;
      const straight = this.spec.biome === 'miasto' ? 0.55 : 1;
      let t = clamp(wide * twist * straight * (1 - steep * 0.6) + zigzag, -1.05, 1.05);
      // Prosty wyjazd ze startu.
      const fromStart = Math.abs(s - PRE);
      if (fromStart < 160) t *= fromStart / 160;
      this.T[i] = t;
    }
    for (let pass = 0; pass < 3; pass++) {
      for (let i = 4; i < n - 4; i++) this.T[i] = (this.T[i - 4] + this.T[i - 2] + this.T[i] + this.T[i + 2] + this.T[i + 4]) / 5;
    }
    for (let i = 1; i < n; i++) {
      const t = (this.T[i] + this.T[i - 1]) / 2;
      this.X[i] = this.X[i - 1] + Math.cos(t) * DS;
      this.Z[i] = this.Z[i - 1] + Math.sin(t) * DS;
    }
  }

  /** Droga z zakosami na podjazdach i krętymi odcinkami tam, gdzie zaplanowały je figury. */
  #windingPath(parts) {
    const n = this.n, { kind, biome } = this.spec, city = biome === 'miasto' || isCity(biome) ? 0.6 : 1;
    const twist = { plaska: 0.66, pagorki: 0.85, gory: 0.75, scianki: 0.8, serpentyny: 0.7, wyprawa: 0.85, szczyt: 0.75, rozjazdy: 0.75 }[kind] * city;
    const mask = turn => {
      const a = new Float64Array(n);
      for (const p of parts) if (p.turn === turn) for (let i = Math.ceil((p.s0 + PRE) / DS); i * DS < p.s1 + PRE; i++) a[i] = 1;
      return this.blur(a, 14);
    };
    const wije = mask('wije'), zakosy = mask('zakosy'), start = PRE, meta = PRE + this.length;
    this.X = new Float64Array(n); this.Z = new Float64Array(n); this.T = new Float64Array(n);
    let phase = 0, bends = 0; const V = this.V = new Float64Array(n); // V: o ile droga odchyla się na rozjeździe
    for (let i = 0; i < n; i++) {
      const s = i * DS, W = wije[i], K = zakosy[i], steep = clamp((this.G[i] - 0.035) / 0.02, 0, 1) * (1 - Math.max(W, K));
      // Zakosy różnej długości: raz ciasno, raz długa prosta do następnej agrafki.
      phase += (Math.PI * DS) / (215 + 55 * noise2(s / 400, 2.2, this.seed + 15));
      bends += (Math.PI * DS) / (118 + 34 * noise2(s / 300, 6.1, this.seed + 17));
      const wide = noise2(s / 330, 11.1, this.seed + 7) * 1.25 + noise2(s / 150, 5.2, this.seed + 9) * 0.35;
      let t = wide * twist * (1 - 0.8 * Math.max(W, K)) * (1 - steep * 0.5);
      t += K * city * 1.04 * Math.tanh(2 * Math.sin(phase)) + W * city * 0.74 * Math.sin(bends) + steep * city * 0.55 * Math.sin((s / 230) * Math.PI);
      t = clamp(t, -1.05, 1.05);
      // Prosty wyjazd ze startu i spokojniejsza ostatnia prosta.
      const fromStart = Math.abs(s - start), toMeta = Math.abs(s - meta);
      if (fromStart < 160) t *= fromStart / 160;
      if (toMeta < 200) t *= lerp(0.3, 1, toMeta / 200);
      for (const f of this.forks) { const d = s - PRE - f.s; if (d < -180 || d > 420) continue; t *= d < 0 ? -d / 180 : smooth(110, 420, d); if (d > 0) V[i] = (f.side === 'L' ? -1 : 1) * SPREAD * smooth(0, 44, d) * (1 - smooth(230, 400, d)); }
      this.T[i] = t;
    }
    for (const A of this.forks.length ? [this.T, V] : [this.T]) for (let pass = 0; pass < 3; pass++) for (let i = 4; i < n - 4; i++) A[i] = (A[i - 4] + A[i - 2] + A[i] + A[i + 2] + A[i + 4]) / 5;
    for (let i = 0; this.forks.length && i < n; i++) this.T[i] = clamp(this.T[i] + V[i], -1.05, 1.05);
    for (let i = 1; i < n; i++) {
      const t = (this.T[i] + this.T[i - 1]) / 2;
      this.X[i] = this.X[i - 1] + Math.cos(t) * DS;
      this.Z[i] = this.Z[i - 1] + Math.sin(t) * DS;
    }
  }

  #findSegments(parts, r) {
    this.climbs = [];
    this.sprints = [];
    if (this.climb) {
      // Dziesięć równych odcinków, każdy z własną bramą i medalem. Progi są niższe, bo góra trwa dłużej niż jeden podjazd.
      const len = this.length / SECTIONS;
      for (let i = 0; i < SECTIONS; i++) { const s0 = i * len, s1 = s0 + len, gain = this.heightAt(s1) - this.heightAt(s0); this.climbs.push({ type: 'podjazd', s0, s1, gain: Math.round(gain), grade: gain / len, name: `Odcinek ${i + 1} z ${SECTIONS}`, goal: [0.6, 0.72, 0.85] }); }
      return;
    }
    const climbNames = r.shuffle(CLIMBS), sprintNames = r.shuffle(SPRINTS);
    if (this.rich) {
      // Podjazd ze stopniami to jeden odcinek, choć składa się z kilku kawałków.
      const groups = new Map();
      for (const p of parts) if (p.climb) { const g = groups.get(p.climb) ?? groups.set(p.climb, { s0: p.s0, s1: p.s1 }).get(p.climb); g.s1 = p.s1; }
      for (const { s0, s1 } of groups.values()) {
        const len = s1 - s0, gain = this.heightAt(s1) - this.heightAt(s0);
        if (len < 190 || gain < 10) continue;
        this.climbs.push({ type: 'podjazd', s0, s1, gain: Math.round(gain), grade: gain / len, name: this.forks.length ? CLIMBS[hash(`${this.seed}/${Math.round(s0)}`) % CLIMBS.length] : climbNames[this.climbs.length % climbNames.length], ...(len < 480 ? { goal: [0.85, 1.03, 1.2] } : {}) });
      }
    }
    for (const p of parts) {
      if (this.rich || p.type !== 'podjazd' || p.len < 300) continue;
      const gain = this.heightAt(p.s1) - this.heightAt(p.s0);
      if (gain < 12) continue;
      this.climbs.push({
        type: 'podjazd', s0: p.s0, s1: p.s1, gain: Math.round(gain), grade: gain / p.len,
        name: climbNames[this.climbs.length % climbNames.length],
      });
    }
    let last = -900;
    const limit = Math.max(1, Math.round(this.length / 3500));
    for (const p of parts) {
      if (p.type !== 'plasko' || p.turn || p.len < 420 || this.sprints.length >= limit) continue;
      const s0 = p.s0 + (p.len - 200) / 2;
      if (s0 < 700 || s0 - last < 1400 || s0 + 200 > this.length - 250 || this.forks.some(f => s0 > f.s - 640 && s0 < f.s + 420)) continue;
      this.sprints.push({ type: 'sprint', s0, s1: s0 + 200, name: sprintNames[this.sprints.length % sprintNames.length] });
      last = s0;
    }
  }

  // Zając i młynek trafiają tam, gdzie nie ma sprintu ani mety. Na długim podjeździe zając też pomaga.
  #planEvents(r) {
    this.events = [];
    const busy = [...this.sprints.map(p => [p.s0 - 350, p.s1 + 120]), ...this.climbs.map(c => [c.s0 - 200, c.s0 + 250])];
    const kinds = r.shuffle(['zajac', 'mlynek', 'kontra', 'zajac', 'mlynek']);
    let s = r.range(550, 750), i = 0;
    while (s < this.length - 700) {
      if (!busy.some(([a, b]) => s > a && s < b)) {
        const uphill = this.gradeAt(s + 100) > 0.03;
        this.events.push({ type: uphill ? 'zajac' : kinds[i++ % kinds.length], s0: s });
        s += r.range(1100, 1700);
      } else s += 120;
    }
  }

  /** Radary na zjazdach, a między nimi zadania dobrane do terenu. */
  #planTasks(parts, r) {
    const radars = [];
    for (const p of parts) {
      if (p.type !== 'zjazd' || p.len < 320 || p.grade > -0.03 || p.s0 < 500 || p.s0 > this.length - 700 || this.forks.some(f => p.s0 > f.s - 900 && p.s0 < f.s)) continue;
      if (radars.length && p.s0 - radars.at(-1).s0 < 2200) continue;
      const s0 = Math.round(p.s0 + 30);
      radars.push({ type: 'radar', s0, s1: Math.round(Math.min(s0 + 420, p.s1 - 20)) });
    }
    const busy = [...this.sprints.map(p => [p.s0 - 350, p.s1 + 120]), ...this.climbs.map(c => [c.s0 - 200, c.s0 + 250]), ...this.sectors.map(q => [q.s0 - 330, q.s1 + 60]), ...radars.map(q => [q.s0 - 520, q.s1 + 120]), ...this.forks.map(f => [f.s - 800, f.s + 160])];
    const flat = r.shuffle(['zajac', 'mlynek', 'kontra', 'zrywy', 'rowno', 'zajac']), hill = r.shuffle(['zajac', 'rowno']);
    let s = r.range(550, 750), i = 0, k = 0;
    this.events = radars;
    while (s < this.length - 700) {
      if (!busy.some(([a, b]) => s > a && s < b)) {
        this.events.push({ type: this.gradeAt(s + 100) > 0.03 ? hill[k++ % hill.length] : flat[i++ % flat.length], s0: s });
        s += r.range(1000, 1500);
      } else s += 90;
    }
    this.events.sort((a, b) => a.s0 - b.s0);
  }

  /** Odcinek bruku, szutru albo śniegu w tym miejscu. */
  sectorAt(s) { return this.sectors.find(q => s >= q.s0 && s < q.s1) ?? null; }
  /** Opór toczenia: na asfalcie najmniejszy. */
  crrAt(s) { const q = this.sectors.length ? this.sectorAt(s) : null; return q ? FLAT.crr * SURFACES[q.surface].crr : FLAT.crr; }
  /** W treningu liczy się tylko zadana moc, więc droga jest gładka i bez premii. */
  plain() { this.sprints = []; this.climbs = []; this.sectors = []; this.events = []; }

  /** Druga droga na rozjeździe: ten sam początek, a potem skręt w przeciwną stronę. Punkty co 4 m. */
  armOf(f) {
    if (f.arm) return f.arm;
    const i0 = Math.floor((PRE + f.s) / DS), n = 82, x = [this.X[i0]], z = [this.Z[i0]], y = [this.Y[i0]], t = [this.T[i0]], T = i => clamp(this.T[i] - 2 * this.V[i], -1.05, 1.05);
    for (let k = 1; k < n; k++) { const i = i0 + k, a = (T(i) + T(i - 1)) / 2; x.push(x[k - 1] + Math.cos(a) * DS); z.push(z[k - 1] + Math.sin(a) * DS); y.push(this.Y[i]); t.push(T(i)); }
    return (f.arm = { n, x, z, y, t, s0: i0 * DS - PRE, x0: x[0], x1: x[n - 1] });
  }
  /** Zmiana drogi w trakcie jazdy. Wszystko przed rozjazdem zostaje, jak było. */
  turn(f, side) {
    const next = getRoute(turned(this.spec, f.no, side)), at = q => q.s0 ?? q.s, lists = {}, { name, aura } = this;
    for (const k of ['sprints', 'climbs', 'sectors', 'events', 'rivers', 'sights', 'scenes', 'forks']) lists[k] = [...this[k].filter(q => at(q) < f.s - 1), ...next[k].filter(q => at(q) >= f.s - 1)];
    Object.assign(this, next, lists, { name, aura });
  }

  #index(s) { return clamp((s + PRE) / DS, 0, this.n - 1.001); }
  #read(array, s) { const f = this.#index(s), i = Math.floor(f); return lerp(array[i], array[i + 1], f - i); }
  heightAt(s) { return this.#read(this.Y, s); }
  gradeAt(s) { return this.#read(this.G, s); }
  baseAt(s) { return this.#read(this.base, s); }

  /** Pozycja na osi drogi. */
  at(s, out = {}) {
    const f = this.#index(s), i = Math.floor(f), t = f - i;
    out.x = lerp(this.X[i], this.X[i + 1], t);
    out.y = lerp(this.Y[i], this.Y[i + 1], t);
    out.z = lerp(this.Z[i], this.Z[i + 1], t);
    out.heading = lerp(this.T[i], this.T[i + 1], t);
    out.grade = lerp(this.G[i], this.G[i + 1], t);
    return out;
  }

  /** Odległość wzdłuż drogi dla danej współrzędnej X (droga zawsze biegnie w stronę +X). */
  sAtX(x) {
    let lo = 0, hi = this.n - 1;
    if (x <= this.X[0]) return -PRE;
    if (x >= this.X[hi]) return (hi * DS) - PRE;
    while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (this.X[mid] <= x) lo = mid; else hi = mid; }
    return (lo + (x - this.X[lo]) / (this.X[hi] - this.X[lo])) * DS - PRE;
  }

  get start() { return -PRE; }
  get end() { return this.length + POST; }

  /** Przeszkody i odcinki, które warto pokazać na profilu. */
  get segments() { return [...this.sprints, ...this.climbs, ...this.sectors].sort((a, b) => a.s0 - b.s0); }
}

const cache = new Map();
/** Trasy zostają w pamięci od najdawniej do ostatnio używanej. Ekran z trasami pokazuje ich naraz ponad trzydzieści. */
export function getRoute(spec) {
  const key = routeKey(spec), route = cache.get(key) ?? new Route(spec);
  cache.delete(key); cache.set(key, route);
  if (cache.size > 48) cache.delete(cache.keys().next().value);
  return route;
}

/** Stromość dobrana do siły: początkujący dostaje łagodniejsze góry. */
export const steepFor = wkg => Math.round(clamp(0.5 + wkg * 0.17, 0.65, 1.15) * 20) / 20;

/** Dobiera długość tak, żeby jazda trwała mniej więcej tyle minut. */
export function specForTime({ seed, kind, biome, minutes, ftp, mass, body = { mass }, wkg, effort = 0.72 }) {
  const steep = steepFor(wkg);
  let km = minutes * { plaska: 0.42, pagorki: 0.34, gory: 0.22, scianki: 0.3, serpentyny: 0.24, wyprawa: 0.32 }[kind];
  for (let i = 0; i < 3; i++) {
    const t = estimateTime(new Route({ seed, kind, biome, steep, km: Math.max(1.5, km), v: VERSION }), ftp * effort, body) / 60;
    km *= clamp(minutes / t, 0.4, 2.2);
  }
  return { seed, kind, biome, steep, km: Math.round(clamp(km, 1.5, 60) * 2) / 2, v: VERSION };
}
