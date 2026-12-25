// Warsztat: części roweru i to, co zmieniają w jeździe. Marki są zmyślone. Proporcje biorą się z testów prawdziwych części:
// najwięcej dają koła i rama aero, potem kierownica i opony, a woskowany łańcuch i łożyska po parę watów. Skala jest łagodniejsza niż w testach,
// żeby o wyniku dalej decydowały nogi. Najlżejszy zestaw waży 6,8 kg, czyli tyle, ile dopuszczają przepisy wyścigów.

import { BIKE_KG, FLAT } from './physics.js';

export const PART_SLOTS = [
  { id: 'rama', name: 'Rama' }, { id: 'kola', name: 'Koła' }, { id: 'opony', name: 'Opony' }, { id: 'naped', name: 'Przerzutki' },
  { id: 'lancuch', name: 'Łańcuch' }, { id: 'kolka', name: 'Łożyska' }, { id: 'kierownica', name: 'Kierownica' }, { id: 'siodlo', name: 'Siodło' },
];
/**
 * kg: zmiana wagi roweru, cda: oporu powietrza (m²), crr: toczenia, eff: ile więcej mocy dochodzi do koła,
 * rough: jaka część kary za bruk i szuter zostaje, calm: jak szybko spada Rytm, boost: ile razy dłużej działa dopalacz.
 * top: najlepsza w swoim rodzaju, komplet takich odblokowuje rower specjalny (full).
 */
export const PARTS = [
  { id: 'c-alu', slot: 'rama', name: 'Aluminium', note: 'Okrągłe rury, spawy i linki na wierzchu.', price: 0, level: 1 },
  { id: 'c-karbon', slot: 'rama', name: 'Karbon', note: 'Lżejsza i gładsza, linki schowane w środku.', price: 320, level: 4, kg: -0.45, cda: -0.004 },
  { id: 'c-aero', slot: 'rama', name: 'Karbon aero', note: 'Rury o przekroju skrzydła. Na szybkie, płaskie trasy.', price: 620, level: 8, kg: -0.25, cda: -0.013, top: true },
  { id: 'c-gora', slot: 'rama', name: 'Karbon piórko', note: 'Najlżejsza rama w warsztacie. Na długie podjazdy.', price: 620, level: 8, kg: -0.7, cda: -0.003, top: true },
  { id: 'c-zorza', slot: 'rama', name: 'Zorza', note: 'Rower specjalny: szybki jak aero, lekki jak piórko, a za kołem ciągnie smugę światła.', price: 0, level: 1, kg: -0.7, cda: -0.013, boost: 1.5, full: true },
  { id: 'c-kola24', slot: 'kola', name: 'Aluminiowe 24', note: 'Niska obręcz i dużo szprych.', price: 0, level: 1 },
  { id: 'c-kola35', slot: 'kola', name: 'Karbonowe 35', note: 'Lekkie, dobre w góry.', price: 260, level: 3, kg: -0.28, cda: -0.005 },
  { id: 'c-kola50', slot: 'kola', name: 'Karbonowe 50', note: 'Wysoka obręcz tnie powietrze.', price: 380, level: 6, kg: -0.12, cda: -0.011, top: true },
  { id: 'c-dysk', slot: 'kola', name: 'Pełny dysk', note: 'Jak w jeździe na czas. Najszybsze na płaskim, ale cięższe.', price: 700, level: 10, kg: 0.15, cda: -0.016, top: true },
  { id: 'c-op25', slot: 'opony', name: 'Treningowe 25', note: 'Twarde i trwałe.', price: 0, level: 1 },
  { id: 'c-op28', slot: 'opony', name: 'Szybkie 28', note: 'Miękka guma, jasny bok.', price: 60, level: 1, kg: -0.04, crr: -0.0005 },
  { id: 'c-op30', slot: 'opony', name: 'Bezdętkowe 30', note: 'Bez dętki, więc toczą się najlżej.', price: 160, level: 4, kg: -0.06, crr: -0.0009, top: true },
  { id: 'c-op35', slot: 'opony', name: 'Szutrowe 35', note: 'Szerokie, z klockami. Na bruk, szuter i śnieg.', price: 140, level: 3, kg: 0.15, crr: 0.0002, rough: 0.55 },
  { id: 'c-kogut', slot: 'naped', name: 'Kogut 8', note: '8 biegów, linki i hamulce na obręcz.', price: 0, level: 1 },
  { id: 'c-jastrzab', slot: 'naped', name: 'Jastrząb 11', note: '11 biegów i hamulce tarczowe.', price: 180, level: 2, kg: -0.22, eff: 0.002, calm: 0.9 },
  { id: 'c-halny', slot: 'naped', name: 'Halny 12', note: '12 biegów, karbonowa korba.', price: 360, level: 6, kg: -0.42, eff: 0.003, calm: 0.8, top: true },
  { id: 'c-halny-e', slot: 'naped', name: 'Halny 12 E', note: 'Elektryczna zmiana biegów, bez linek.', price: 650, level: 9, kg: -0.36, eff: 0.003, calm: 0.6, top: true },
  { id: 'c-stal', slot: 'lancuch', name: 'Stalowy na oleju', note: 'Zbiera kurz i trze.', price: 0, level: 1 },
  { id: 'c-czarny', slot: 'lancuch', name: 'Czarny powlekany', note: 'Twarda powłoka, mniejsze tarcie.', price: 40, level: 1, eff: 0.006 },
  { id: 'c-wosk', slot: 'lancuch', name: 'Złoty woskowany', note: 'Wosk zamiast oleju: czysty i cichy.', price: 130, level: 3, eff: 0.012, top: true },
  { id: 'c-kulki', slot: 'kolka', name: 'Stalowe', note: 'Zwykłe kulki w suporcie i kółkach przerzutki.', price: 0, level: 1 },
  { id: 'c-ceramika', slot: 'kolka', name: 'Ceramiczne', note: 'Gładsze kulki w suporcie i piastach.', price: 120, level: 3, eff: 0.003, crr: -0.0001 },
  { id: 'c-duze', slot: 'kolka', name: 'Ceramiczne i duże kółka', note: 'Łańcuch mniej się zgina na większych kółkach przerzutki.', price: 280, level: 7, eff: 0.005, crr: -0.0002, top: true },
  { id: 'c-okragla', slot: 'kierownica', name: 'Okrągła', note: 'Aluminiowa, z linkami przed ramą.', price: 0, level: 1 },
  { id: 'c-waska', slot: 'kierownica', name: 'Wąska karbonowa', note: 'Węższy chwyt, mniej wiatru.', price: 110, level: 2, kg: -0.1, cda: -0.004 },
  { id: 'c-skrzydlo', slot: 'kierownica', name: 'Skrzydło', note: 'Kierownica i mostek z jednego kawałka karbonu.', price: 340, level: 7, kg: -0.06, cda: -0.008, top: true },
  { id: 'c-siodlo', slot: 'siodlo', name: 'Szerokie', note: 'Miękkie i ciężkie.', price: 0, level: 1 },
  { id: 'c-krotkie', slot: 'siodlo', name: 'Krótkie z wycięciem', note: 'Wygodniej w pochyleniu.', price: 70, level: 2, kg: -0.07, calm: 0.9 },
  { id: 'c-siodlo-k', slot: 'siodlo', name: 'Karbonowe', note: 'Cienka skorupa zamiast gąbki.', price: 240, level: 5, kg: -0.14, calm: 0.9, top: true },
];
const byId = new Map(PARTS.map(i => [i.id, i]));
/** Części, z którymi zaczyna każdy. */
export const START_PARTS = PARTS.filter(i => !i.price && !i.full).map(i => i.id);
export const SPECIAL = PARTS.find(i => i.full);
/** Miejsca w rowerze, do których jest już najlepsza część. */
export const topSlots = owned => PART_SLOTS.filter(s => PARTS.some(i => i.slot === s.id && i.top && owned.includes(i.id)));
export const fullyBuilt = owned => topSlots(owned).length === PART_SLOTS.length;
export const startKit = () => Object.fromEntries(START_PARTS.map(id => [byId.get(id).slot, id]));
/** Zamontowane części w kolejności PART_SLOTS. */
const fitted = kit => PART_SLOTS.map(({ id }) => byId.get(kit?.[id]) ?? PARTS.find(i => i.slot === id));
/** Numery części do modelu 3D: { rama: 0–3, kola: 0–3, … }, 0 to część startowa. */
export const gearOf = kit => Object.fromEntries(fitted(kit).map(i => [i.slot, PARTS.filter(q => q.slot === i.slot).indexOf(i)]));
/** Ile watów oszczędza część przy 35 km/h na płaskim, w porównaniu ze startową. */
export const wattsOf = i => Math.round(-(i.cda ?? 0) * 551 - (i.crr ?? 0) * 8400 + (i.eff ?? 0) * 220);
/** Co ten rower robi z mocą kolarza o wadze kg. Wynik idzie wprost do physics.js. */
export function bikeBody(kg, kit) {
  const list = fitted(kit), sum = key => list.reduce((a, i) => a + (i[key] ?? 0), 0), times = key => list.reduce((a, i) => a * (i[key] ?? 1), 1), bike = Math.round((BIKE_KG + sum('kg')) * 100) / 100;
  return { bike, mass: kg + bike, base: kg + BIKE_KG, cda: FLAT.cda + sum('cda'), crr: FLAT.crr + sum('crr'), eff: 1 + sum('eff'), rough: times('rough'), calm: times('calm'), boost: times('boost') };
}
