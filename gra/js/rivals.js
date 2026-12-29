// Wirtualni rywale: postacie, sposób jazdy i skład ligi.

import { clamp, hash, rng, smooth } from './util.js';

export const DIVISIONS = ['Liga Podwórkowa', 'Liga Gminna', 'Liga Powiatowa', 'Liga Wojewódzka', 'Liga Krajowa', 'Liga Światowa'];
export const POINTS = [25, 20, 16, 13, 11, 9, 7, 5, 3, 1];

export const TYPES = {
  gorski: { name: 'góral', note: 'najmocniejszy na podjazdach' },
  sprinter: { name: 'sprinter', note: 'uważaj na finiszu' },
  tempo: { name: 'metronom', note: 'jedzie równo od startu do mety' },
  harpagan: { name: 'harpagan', note: 'rusza za mocno i słabnie' },
  spryciarz: { name: 'spryciarz', note: 'siedzi na kole i atakuje na końcu' },
};

// Wygląd postaci: karnacja, włosy, zarost (0..1), fryzura (kobiety mają długie włosy), kolor dodatków i wzór koszulki (0 pas, 1 dół, 2 ramiona, 3 boki).
export const SKINS = [0xf0c4a4, 0xe3ab88, 0xc98a62, 0x96603f, 0x5c3a28];
export const HAIRS = [0x1d1713, 0x4a2f1e, 0x8a5a30, 0xd9b45c, 0xb3472a, 0xa9a9a6];
/** Oczy: brązowe, niebieskie i zielone, tak jak maluje je materials.js. */
export const EYES = [0x6b4529, 0x5785ad, 0x5d7c4e];
/** Ci jeżdżą bez okularów. */
const BARE = ['grazyna', 'kuba', 'zosia', 'olek', 'tola', 'baca', 'kaja', 'gustaw'];
const B = (skin, hair, beard, tail, accent, design) => ({ sex: tail ? 'k' : 'm', skin: SKINS[skin], hair: HAIRS[hair], beard, tail, accent, design, eyes: skin > 2 ? 0 : (hair + skin) % 3 });
const BODIES = {
  wiesiek: B(1, 5, 0.9, false, 0xf4f1e8, 0), grazyna: B(0, 4, 0, 'warkocz', 0xffffff, 3), turbo: B(1, 3, 0, true, 0x1d2124, 1), kuba: B(1, 1, 0.35, false, 0xf7e01e, 2), zosia: B(0, 2, 0, 'luzne', 0xffc8f2, 1),
  bartek: B(1, 2, 0.8, false, 0x23303b, 0), ines: B(3, 0, 0, 'kok', 0xf7b801, 2), olek: B(0, 4, 0.85, false, 0xf2f2ee, 1), magda: B(1, 1, 0, true, 0x4a2a66, 3), baca: B(2, 5, 1, false, 0xd7263d, 0),
  tola: B(0, 3, 0, 'warkocz', 0xffffff, 2), leon: B(4, 0, 0.5, false, 0xffffff, 3), ruta: B(1, 4, 0, 'luzne', 0xf4d35e, 1), hubert: B(1, 0, 1, false, 0xff7f2a, 2), kaja: B(2, 0, 0, 'kok', 0x2b2d42, 0),
  zenek: B(1, 5, 0.6, false, 0xffe0b0, 1), mira: B(3, 1, 0, 'warkocz', 0xeef6d0, 3), igor: B(1, 0, 0.7, false, 0xf7b801, 0), nela: B(0, 2, 0, true, 0x1b4332, 2), gustaw: B(4, 0, 0, false, 0xffd166, 1),
};
const R = (id, name, type, color, kg, quips) => ({ id, name, type, color, kg, quips, body: { ...BODIES[id], glasses: !BARE.includes(id), girth: 1 + (kg - (BODIES[id].sex === 'k' ? 61 : 73)) * 0.0055 } });
export const RIVALS = [
  R('wiesiek', 'Stary Wiesiek', 'tempo', 0x3d5a80, 82, ['Za moich czasów jeździło się bez przerzutek.', 'Spokojnie, meta nie ucieknie.', 'Kolano strzyka, ale jadę.']),
  R('grazyna', 'Grażyna z Podjazdu', 'gorski', 0xd7263d, 60, ['Pod górkę to ja dopiero się rozkręcam.', 'Ten podjazd jest mój.', 'Na szczycie czekam z herbatą.']),
  R('turbo', 'Halina Turbo', 'sprinter', 0xf7b801, 66, ['Finisz jest mój, rozumiemy się?', 'Zostaw mi trochę asfaltu.', 'Trzysta metrów i po sprawie.']),
  R('kuba', 'Kuba Łańcuch', 'harpagan', 0x2a9d4b, 75, ['Pełny gaz od startu!', 'Po co się oszczędzać?', 'Chyba trochę przesadzam…']),
  R('zosia', 'Zosia Wiatr', 'spryciarz', 0x7b4fd0, 58, ['Dziękuję za osłonę od wiatru.', 'Ładne koło. Posiedzę tu chwilę.', 'Jeszcze nie teraz…']),
  R('bartek', 'Bartek Kolba', 'tempo', 0xff7f2a, 84, ['Równo, równo, równo.', 'Liczę obroty, nie przeszkadzaj.', 'Tętno w normie.']),
  R('ines', 'Ines Volta', 'sprinter', 0x00a6a6, 62, ['Czujesz to napięcie?', 'Zaraz będzie iskrzyć.', 'Do zobaczenia za metą.']),
  R('olek', 'Olek Hamulec', 'harpagan', 0x9c3848, 79, ['Hamulce są dla słabych!', 'Pierwszy kilometr zawsze wygrywam.', 'Ktoś widział moje płuca?']),
  R('magda', 'Magda Przerzutka', 'spryciarz', 0xe56aa1, 63, ['Wrzucam lżej i czekam.', 'Twoje koło jest bardzo wygodne.', 'Plan jest prosty: ostatni kilometr.']),
  R('baca', 'Baca Franek', 'gorski', 0x6b705c, 72, ['Hej, pod górę nogi same niosą.', 'Owce szybciej schodzą z hali.', 'Dychaj, dychaj.']),
  R('tola', 'Tola Sprężyna', 'sprinter', 0x118ab2, 57, ['Sprężam się!', 'Raz, dwa i mnie nie ma.', 'Łap koło, jeśli potrafisz.']),
  R('leon', 'Leon Kadencja', 'tempo', 0x4361ee, 70, ['Dziewięćdziesiąt obrotów i ani jednego mniej.', 'Miękko w kolanach.', 'Rytm to wszystko.']),
  R('ruta', 'Ruta Pokrzywa', 'harpagan', 0x588157, 61, ['Kto ostatni, ten myje rowery!', 'Nie oglądam się za siebie.', 'Piecze? Ma piec.']),
  R('hubert', 'Hubert Smar', 'spryciarz', 0x495057, 88, ['Łańcuch jak masełko.', 'Nie zmieniam, wieje.', 'Jeszcze chwilę odpocznę za Tobą.']),
  R('kaja', 'Kaja Serpentyna', 'gorski', 0xff595e, 54, ['Zakręt, zakręt i widok.', 'Im stromiej, tym ciszej.', 'Lubię, kiedy boli w dobrym rytmie.']),
  R('zenek', 'Zenek Dętka', 'tempo', 0xbc6c25, 90, ['Dwie bary w kołach, sto w głowie.', 'Mam zapasową dętkę i plan.', 'Dojadę choćby na feldze.']),
  R('mira', 'Mira Asfalt', 'sprinter', 0x1b998b, 65, ['Gładko dziś, co?', 'Na prostej nie mam litości.', 'Finisz pachnie gumą.']),
  R('igor', 'Igor Grzmot', 'harpagan', 0x5f0f40, 81, ['Słyszysz grzmot? To ja.', 'Atak najlepszą obroną!', 'Burza przeszła, nogi też…']),
  R('nela', 'Nela Pędziwiatr', 'spryciarz', 0x8ac926, 56, ['Wieje, ale nie na mnie.', 'Prowadź, świetnie Ci idzie.', 'Zaraz się zdziwisz.']),
  R('gustaw', 'Gustaw Korba', 'gorski', 0x6a4c93, 68, ['Korba w dół, świat w dół.', 'Szczyt widać, szczyt czuć.', 'Oddychaj nosem.']),
];
export const rivalById = id => RIVALS.find(r => r.id === id);

/** Stały skład dziewięciu rywali dla danej ligi. */
export const leagueRivals = (division, season = 0) =>
  rng(hash(`liga/${division}/${season}`)).shuffle(RIVALS).slice(0, 9);

/** Moc wyścigowa w ułamku FTP zależnie od czasu trwania. */
export const raceEffort = minutes => clamp(1.2 - 0.075 * Math.log(Math.max(minutes, 2)), 0.9, 1.15);

const SPREAD = [1.09, 1.05, 1.02, 0.99, 0.965, 0.94, 0.91, 0.87, 0.82];

/**
 * Ustawia siłę rywali względem Ciebie. Kto jest mocniejszy, zależy od postaci i dnia,
 * a poziom całej stawki od ligi i ostatnich wyników (scale). base: Twoja masa na zwykłym rowerze,
 * żeby lżejszy rower nie wzmacniał rywali.
 */
export function lineup({ rivals, seed, ftp, mass, base = mass, scale, minutes }) {
  const r = rng(hash(`forma/${seed}`));
  const order = rivals
    .map(v => ({ v, form: (hash(v.id) % 100) / 100 + r() * 0.9 }))
    .sort((a, b) => b.form - a.form);
  const effort = raceEffort(minutes);
  return order.map(({ v }, i) => {
    const total = v.kg + 8.5;
    return {
      ...v,
      mass: total,
      power: ftp * effort * scale * SPREAD[Math.min(i, SPREAD.length - 1)] * (total / base) ** 0.72,
    };
  });
}

/**
 * Peleton trzyma się razem: kto odjechał, trochę odpuszcza, a kto został, dokłada sił. Im bliżej mety, tym słabiej, więc o miejscach decydują nogi.
 * gap: metry przed główną grupą, progress: 0..1 trasy.
 */
export const bunch = (gap, progress) => 1 + (gap > 0 ? -0.1 : 0.1) * smooth(8, 75, Math.abs(gap)) * (1 - smooth(0.65, 0.9, progress));

/** Gdzie w wyścigu ktoś zaatakuje: co około 1,7 km, ale nie na początku i nie w końcówce. */
export function raidPlan(key, length) {
  const r = rng(hash(`ataki/${key}`)), n = clamp(Math.round((length - 1200) / 1700), 1, 6);
  return Array.from({ length: n }, (_, i) => length * (0.2 + 0.62 * ((i + 0.3 + r() * 0.4) / n)));
}

/** Mnożnik mocy wynikający ze stylu jazdy. progress: 0..1 trasy, left: metry do mety. */
export function styleFactor(type, grade, progress, left) {
  const up = grade > 0.025, down = grade < -0.02;
  let f = up ? 1.07 : down ? 0.72 : 1;
  if (type === 'gorski') f *= up ? 1.05 : 0.975;
  else if (type === 'sprinter') f *= left < 350 ? 1.32 : up ? 0.965 : 0.995;
  else if (type === 'harpagan') f *= progress < 0.25 ? 1.12 : progress > 0.7 ? 0.93 : 1;
  else if (type === 'spryciarz') f *= left < 900 ? 1.1 : 0.985;
  if (left < 220) f *= 1.12;
  return f;
}
