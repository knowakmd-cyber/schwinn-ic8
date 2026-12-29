// Pogoda, która zmienia się w czasie jazdy: mgła, chmury, deszcz, kałuże i przejaśnienia.
// Plan zależy tylko od trasy, więc ta sama trasa ma zawsze tę samą pogodę. Na opór, rekordy i duchy nie wpływa.

import { clamp, hash, lerp, rng, smooth } from './util.js';
import { auraName, lookFor } from './look.js';

/** Stany nieba: [zachmurzenie, opad, mgła, mgła przy ziemi, promienie, tęcza]. Zimą opad to śnieg. */
const SKY = {
  slonce: [0, 0, 0, 0, 0.4, 0], obloki: [0.24, 0, 0, 0, 1, 0], chmury: [0.7, 0, 0.06, 0, 0.45, 0],
  mzawka: [0.85, 0.36, 0.24, 0.2, 0, 0], deszcz: [1, 1, 0.26, 0, 0, 0],
  promienie: [0.42, 0.06, 0.05, 0, 1, 0], tecza: [0.26, 0.2, 0, 0, 0.5, 1],
  opary: [0.12, 0, 0.26, 1, 1, 0], mgla: [0.35, 0, 1, 0.8, 0.3, 0],
  snieg: [0.5, 0.45, 0.3, 0, 0.2, 0], zamiec: [1, 1, 0.8, 0, 0, 0],
};
const FIELDS = ['grey', 'rain', 'fog', 'mist', 'beam', 'bow', 'pool', 'damp', 'snow'], W = FIELDS.length;
const WORDS = { obloki: 'obłoki', chmury: 'chmury', mzawka: 'mżawka', deszcz: 'przelotny deszcz', promienie: 'promienie zza chmur', tecza: 'tęcza', opary: 'mgła przy ziemi', mgla: 'gęsta mgła', snieg: 'śnieg', zamiec: 'zamieć', slonce: 'słońce' };

/** Opowieści: po kolei stany nieba i to, jak długo trwają względem siebie. */
const TALES = {
  przelotny: 'slonce 1.4 obloki 1.2 chmury 1 deszcz 2 promienie 1.6 slonce 1.6',
  mzawka: 'obloki 1.2 chmury 1 mzawka 1.6 deszcz 1.2 promienie 1.6 obloki 1.2',
  dolina: 'slonce 1.2 opary 1.8 obloki 1.4 slonce 1.4',
  obloki: 'slonce 1.4 obloki 1.8 chmury 1.2 promienie 1.6 slonce 1.2',
  swit: 'mgla 1.6 opary 1.8 obloki 1.2 slonce 1.6',
  poDeszczu: 'deszcz 2.2 mzawka 1.2 promienie 1.8 slonce 1.6',
  luk: 'mzawka 1 tecza 2.6 slonce 1.6',
  zmierzch: 'obloki 1.6 slonce 1.2 opary 1.6 promienie 1.4',
  sniezek: 'slonce 1.4 chmury 1 snieg 1.6 promienie 1.4 slonce 1.4',
  zadymka: 'zamiec 2.2 snieg 1.4 promienie 1.4 slonce 1.6',
};
const GREEN = { przelotny: 4, dolina: 2, mzawka: 2, obloki: 1 }, TOWN = { przelotny: 4, mzawka: 2, obloki: 2, dolina: 1 }, DRY = { obloki: 3, przelotny: 2, dolina: 1 }, SNOW = { sniezek: 3, dolina: 1 }, DUSK = { zmierzch: 1 };
const FIRST = { poranek: 'swit', deszcz: 'poDeszczu', tecza: 'luk', zamiec: 'zadymka' };
const WET = new Set(['przelotny', 'mzawka', 'poDeszczu', 'luk']); // po deszczu częściej wychodzi słońce niż przychodzi następny deszcz
const TALE = 2600; // tyle metrów po płaskim trwa jedna opowieść, czyli około pięciu minut
const STEP = 25;

/** Czy na tej trasie jest dzień. Noc ma stałą pogodę. */
const daytime = route => route.biome !== 'miasto' && route.aura !== 'noc' && route.aura !== 'mokro';

const known = new WeakMap();
/** Plan pogody dla trasy albo null, gdy jest noc. */
export function weatherOf(route) {
  if (!daytime(route)) return null;
  const was = known.get(route), name = `${route.key}/${route.aura}/${Math.round(route.length)}`;
  if (was?.name === name) return was;
  const plan = make(route, name); known.set(route, plan); return plan;
}

function make(route, name) {
  const { biome, aura } = route, r = rng(hash(`${name}/pogoda`)), cold = biome === 'zima';
  // Pod górę jedzie się wolniej, więc pogoda zmienia się tam na krótszym odcinku.
  const n = Math.max(2, Math.ceil(route.length / STEP) + 1), way = new Float32Array(n), a = {}, b = {};
  for (let i = 1; i < n; i++) { route.at(Math.min((i - 1) * STEP, route.length), a); route.at(Math.min(i * STEP, route.length), b); way[i] = way[i - 1] + STEP + 25 * Math.max(0, b.y - a.y); }
  const total = way[n - 1], many = Math.max(1, Math.round(total / TALE)), pool = aura === 'zachod' ? DUSK : cold ? SNOW : biome === 'kanion' ? DRY : route.place || lookFor(biome).city ? TOWN : GREEN;
  // Tęczę widać tylko z niskim słońcem za plecami, a smugi światła ze słońcem przed nami. Dlatego trasa wybiera jedno z nich.
  const { sun } = lookFor(biome, aura === 'deszcz' ? 'dzien' : aura === 'zamiec' ? 'slonce' : aura), free = ['dzien', 'deszcz'].includes(aura) && !cold && Math.abs(sun.az) > 0.8, bow = aura === 'tecza' || (free && r() < 0.35);
  const place = !free ? sun : bow ? { ...sun, az: 2.9, alt: 0.4 } : { ...sun, az: lookFor(biome).sea ? -0.6 : (r() < 0.5 ? -1 : 1) * r.range(0.35, 0.62), alt: r.range(0.38, 0.48) };
  const list = []; let last = '';
  for (let i = 0; i < many; i++) {
    let tale = i ? null : FIRST[aura];
    if (!tale) { const left = Object.entries(pool).filter(([id]) => id !== last || Object.keys(pool).length < 2).map(([id, w]) => [id, WET.has(last) && WET.has(id) ? w * 0.3 : w]); let roll = r() * left.reduce((sum, [, w]) => sum + w, 0); tale = left.find(([, w]) => (roll -= w) < 0)?.[0] ?? left[0][0]; }
    last = tale; const words = TALES[tale].split(' ');
    for (let k = 0; k < words.length; k += 2) { const id = bow && words[k] === 'promienie' ? 'tecza' : words[k], long = words[k + 1] * r.range(0.85, 1.2), end = list.at(-1); if (end?.id === id) end.long = Math.max(end.long, long); else list.push({ id, long }); }
  }
  const sum = list.reduce((all, q) => all + q.long, 0); let at = 0;
  for (const q of list) { q.w0 = at; at += (q.long / sum) * total; q.w1 = at; }
  // Stan w połowie między środkami sąsiednich odcinków przechodzi łagodnie w następny.
  const table = new Float32Array(n * W), wet0 = SKY[list[0].id][1]; let puddles = cold ? 0 : wet0 > 0.5 ? 0.85 : aura === 'tecza' ? 0.75 : 0, damp = cold ? 0 : wet0 > 0.5 ? 1 : wet0 > 0.1 ? 0.7 : 0, white = wet0 > 0.5 ? 0.8 : 0.15, j = 0;
  for (let i = 0; i < n; i++) {
    const w = way[i], mid = q => (q.w0 + q.w1) / 2; while (j < list.length - 1 && w > mid(list[j + 1])) j++;
    const q = list[j], next = list[j + 1], t = next && w > mid(q) ? smooth(0.22, 0.86, (w - mid(q)) / (mid(next) - mid(q))) : 0;
    for (let f = 0; f < 6; f++) table[i * W + f] = lerp(SKY[q.id][f], SKY[next?.id ?? q.id][f], t);
    const step = i ? w - way[i - 1] : 0, rain = table[i * W + 1];
    // Zimą jezdnia bieleje w trakcie opadów, a potem koła i wiatr powoli ją odsłaniają.
    if (cold) { table[i * W + 8] = white = clamp(white + (rain > 0.1 ? (rain * step) / 420 : -step / 1300), 0.1, 1); continue; }
    // Kałuże rosną w deszczu, a potem schną. Sama jezdnia wysycha szybciej niż kałuże.
    const dry = 0.35 + 0.65 * (1 - table[i * W]);
    puddles = clamp(puddles + (rain > 0.1 ? (rain * step) / 300 : (-dry * step) / 1500), 0, 1); damp = clamp(damp + (rain > 0.1 ? (rain * step) / 220 : (-dry * step) / 650), 0, 1);
    table[i * W + 6] = puddles; table[i * W + 7] = Math.min(damp, puddles * 6);
  }
  return {
    name, cold, sun: place, list,
    /** Pogoda s metrów od startu. */
    at(s, out) {
      const u = clamp(s / STEP, 0, n - 1.001), i = Math.floor(u), t = u - i;
      for (let f = 0; f < W; f++) out[FIELDS[f]] = lerp(table[i * W + f], table[(i + 1) * W + f], t);
      return out;
    },
  };
}

/** Wygląd trasy przy najlepszej pogodzie tego dnia. Resztę dokłada świat w czasie jazdy. */
export function fairLook(route, plan) {
  const { biome, aura } = route, L = lookFor(biome, aura === 'deszcz' ? 'dzien' : aura === 'zamiec' ? 'slonce' : aura);
  return { ...L, sun: plan.sun, rain: 0, rainbow: 0, ...(aura === 'poranek' ? { fog: [60, 800], haze: 0.1, wet: 0.35 } : aura === 'tecza' ? { wet: 0.25 } : {}) };
}

const mix = (a, b, t) => [16, 8, 0].reduce((sum, k) => sum | (Math.round(((a >> k) & 255) * (1 - t) + ((b >> k) & 255) * t) << k), 0);
/** Trzy palety: pogodna, deszczowa i mglista. Świat miesza je według stanu pogody. */
export function palettes(look, biome, plan) {
  const one = ({ sky, sun, ambient, fog = [90, 860] }) => ({ top: sky.top, mid: sky.mid, low: sky.low, sun: sun.color, up: ambient.sky, down: ambient.ground, power: sun.power, soft: ambient.power, near: fog[0], far: fog[1], clouds: sky.clouds, stars: sky.stars ?? 0, aurora: sky.aurora ?? 0 }), fair = one(look);
  // Przy pogodzie słońce jest mocniejsze, a cienie głębsze i chłodniejsze, od błękitu nieba. Kosztuje tyle samo.
  if (!look.night) Object.assign(fair, { power: fair.power * (plan?.cold ? 1.12 : 1.34), soft: fair.soft * 0.93, up: mix(fair.up, fair.top, 0.18) });
  if (!plan) return [fair, fair, fair];
  const foul = plan.cold ? { ...one(lookFor(biome, 'zamiec')), near: 16, far: 380 } : one(lookFor(biome, 'deszcz'));
  // W zamieci tło jest ciemniejsze niż mgła, bo inaczej białych płatków nie widać.
  if (plan.cold) return [fair, foul, { ...foul, top: 0x7d8aa6, mid: 0x9caac2, low: 0xb6c1d4, power: foul.power * 0.7, near: 3, far: 125 }];
  return [fair, foul, { ...fair, top: mix(fair.top, 0xb4c8d8, 0.72), mid: mix(fair.mid, 0xdde5ea, 0.8), low: mix(fair.low, 0xe9ecec, 0.55), up: mix(fair.up, 0xe4eaf0, 0.6), power: fair.power * 0.5, soft: fair.soft * 1.12, near: 3, far: 125, clouds: 0.1, stars: 0, aurora: 0 }];
}

/** Zapowiedź do opisu trasy. */
export function forecast(route) {
  const plan = weatherOf(route), name = auraName(route.biome, route.aura); if (!plan) return name;
  const said = { poranek: 'mgla', deszcz: 'deszcz', tecza: 'tecza', zamiec: 'zamiec' }[route.aura], seen = [...new Set(plan.list.map(q => q.id))].filter(id => id !== 'slonce' && id !== 'obloki' && id !== said).slice(0, 4).map(id => WORDS[id]);
  return `${name}, a po drodze ${seen.length > 1 ? `${seen.slice(0, -1).join(', ')} i ${seen.at(-1)}` : seen[0] ?? WORDS.obloki}`;
}