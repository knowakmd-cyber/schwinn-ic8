// Treningi i ich stopnie, test poziomu, strefy mocy. Jazdę na dziś wybiera trener.js.

import { clamp, count, dayKey } from './util.js';

const step = (min, pct, label, cad, more) => ({ sec: Math.round(min * 60), pct, label, cad, ...more });
const times = (n, make) => Array.from({ length: n }, (_, i) => make(i));
const dec = v => String(v).replace('.', ',');

// ---------- klocki, z których składa się każdy trening ----------
const rest = (min, cad = 80) => step(min, 0.5, 'Odpocznij', cad);
/** Rozgrzewka rośnie stopniami: przed spokojną jazdą krótka, przed mocną dłuższa. */
const gentle = [step(2, 0.45, 'Rozgrzewka', 78), step(2, 0.55, 'Rozgrzewka', 82)];
const warm = [step(2.5, 0.48, 'Rozgrzewka', 80), step(2.5, 0.6, 'Rozgrzewka', 85), step(1, 0.72, 'Rozgrzewka', 90)];
const primer = (pct, after) => [step(1, pct, 'Przetarcie', 92), rest(after)];
const cool = [step(2, 0.5, 'Schłodzenie', 80), step(2, 0.42, 'Schłodzenie', 75)];
/** Ten sam odcinek podzielony na równe części. */
const thirds = (min, cad, ...parts) => parts.map(([pct, label]) => step(min / parts.length, pct, label, cad));
/** Długie interwały: powtórzenia, minuty i moc. Im dłuższy odcinek, tym bliżej progu, a na końcu drabinki są cztery po osiem minut. */
const LONG = [[4, 2, 1.12], [5, 2, 1.12], [4, 3, 1.1], [5, 3, 1.1], [4, 4, 1.09], [5, 4, 1.09], [4, 6, 1.06], [5, 5, 1.07], [4, 7, 1.05], [4, 8, 1.04]];
const pause = m => rest(m > 5 ? 3 : m > 3 ? 2.5 : 2);
/** Zmienia długość listy od środka, żeby drabina została drabiną. */
const resize = (list, n) => { const out = [...list], mid = () => Math.floor(out.length / 2); while (out.length > n) out.splice(mid(), 1); while (out.length < n) out.splice(mid(), 0, out[mid()]); return out; };

/**
 * Drabinki: każdy rodzaj treningu ma dziesięć stopni, od krótkiego i łatwego do długiego i trudnego.
 * Trener wybiera stopień osobno dla każdej osoby. Każdy rodzaj ma też trzy wersje: inaczej ułożone, ale na tym samym
 * stopniu podobnie ciężkie. Pierwsza pozycja stopnia to liczba powtórzeń, a make dostaje ją osobno, bo dzień może ją zmienić.
 * make zwraca { warm, sets, rest, cool }. Odpoczynek jest tylko między seriami, po ostatniej zaczyna się schłodzenie.
 */
export const LADDERS = {
  baza: {
    focus: 'Wytrzymałość', zone: 2, flat: true,
    forms: {
      a: {
        tag: 'Równo', why: 'Tempo, przy którym da się rozmawiać. Buduje fundament i nie męczy na jutro.', tip: 'Dziś liczy się spokój. Jeśli brakuje Ci tchu na całe zdanie, zmniejsz opór.', name: () => 'Spokojna baza',
        rungs: [20, 25, 30, 35, 40, 45, 50, 60, 75, 90],
        make: min => { const body = min - 8, n = Math.max(3, 2 * Math.round((body / 6 - 1) / 2) + 1); return { warm: gentle, sets: [times(n, i => step(body / n, i % 2 ? 0.7 : 0.65, i % 2 ? 'Odrobinę mocniej' : 'Równo', i % 2 ? 88 : 85))], cool }; },
      },
      b: {
        tag: 'Z przyspieszeniami', why: 'Ta sama spokojna baza, a co kilka minut pół minuty szybszych nóg. Czas mija prędzej.', tip: 'Przy szybszych nogach nie ruszaj pokrętła. Przyspiesz obroty, a moc sama urośnie.', name: () => 'Baza z przyspieszeniami',
        rungs: [[3, 4], [4, 4.25], [5, 4.5], [6, 4.5], [7, 4.5], [8, 4.5], [9, 4.5], [10, 5], [13, 5], [16, 5]],
        make: ([, m], n) => ({ warm: gentle, sets: times(n, () => [step(m - 0.5, 0.66, 'Równo', 86), step(0.5, 0.75, 'Szybsze nogi', 95, { keep: true })]), cool }),
      },
      c: {
        tag: 'Fale', why: 'Spokojna baza na falach: co jakieś dwie minuty odrobinę mocniej, a potem znów luźno.', tip: 'Na szczycie fali też da się rozmawiać. Zmieniaj opór powoli, bez szarpania.', name: () => 'Falista baza',
        rungs: [[2], [3], [4], [5], [5, 2.25], [6], [7], [9], [11], [14]],
        make: ([, m = 2], n) => ({ warm: gentle, sets: times(n, () => [step(m, 0.62, 'Dolina', 88), step(m, 0.68, 'Pod falę', 85), step(m, 0.74, 'Szczyt fali', 82)]), cool }),
      },
    },
  },
  kadencja: {
    focus: 'Technika', zone: 2,
    forms: {
      a: {
        tag: 'Dwa biegi', why: 'Mały opór i szybkie obroty. Uczy płynnego kręcenia, a przy małym oporze kolana mają lżej.', tip: 'Liczą się obroty, nie waty. Gdy zaczynasz podskakiwać w siodle, zwolnij o pięć.', name: () => 'Lekka noga',
        rungs: [[3, 90], [3, 95], [4, 95], [4, 97], [5, 95], [5, 98], [6, 98], [6, 100], [7, 100], [8, 100]],
        make: ([, cad], n) => ({ warm: gentle, sets: times(n, () => [step(1.5, 0.62, 'Szybciej', cad, { spin: true }), step(1, 0.62, 'Najszybciej', cad + 10, { spin: true })]), rest: () => rest(2), cool }),
      },
      b: {
        tag: 'Schodki', why: 'Co minutę pięć obrotów więcej, aż na szczyt schodków. Noga uczy się przyspieszać bez szarpania.', tip: 'Na każdym schodku rozluźnij ramiona. Szybkość bierze się z luzu, nie z siły.', name: () => 'Schodki obrotów',
        rungs: [[2, 85], [2, 90], [3, 88], [3, 90], [4, 90], [4, 92], [5, 92], [5, 94], [6, 94], [6, 95]],
        make: ([, cad], n) => ({ warm: gentle, sets: times(n, () => times(4, i => step(1, 0.62, 'Schodek', cad + 5 * i, { spin: true, no: [i + 1, 4] }))), rest: () => rest(1.5), cool }),
      },
      c: {
        tag: 'Młynki', why: 'Krótkie młynki co dwie minuty. Szybkie nogi wchodzą w nawyk, zanim zdążą się zmęczyć.', tip: 'Zmniejsz opór tuż przed młynkiem i rozpędzaj nogi stopniowo.', name: ([, cad], n) => `Młynki ${n} × 40 s`,
        rungs: [[6, 98], [7, 100], [8, 100], [9, 102], [10, 102], [11, 104], [13, 104], [14, 106], [15, 108], [17, 110]],
        make: ([, cad], n) => ({ warm: gentle, sets: times(n, () => [step(2 / 3, 0.62, 'Młynek', cad, { spin: true })]), rest: () => step(4 / 3, 0.55, 'Odpocznij', 85), cool }),
      },
    },
  },
  tempo: {
    focus: 'Wytrzymałość', zone: 3,
    forms: {
      a: {
        tag: 'Równo', why: 'Dłuższe odcinki z wyraźnym, ale znośnym wysiłkiem.', tip: 'Początek odcinka ma się wydawać za łatwy. Druga połowa sama to wyrówna.', name: ([, m], n) => `Tempo ${n} × ${m} min`,
        rungs: [[2, 5], [3, 5], [3, 6], [2, 10], [3, 8], [2, 12], [3, 10], [2, 15], [3, 12], [2, 20]],
        make: ([, m], n) => ({ warm, sets: times(n, () => [step(m, m > 9 ? 0.84 : 0.82, 'Tempo', 88)]), rest: () => rest(m > 9 ? 3 : 2), cool }),
      },
      b: {
        tag: 'Dwie kadencje', why: 'Ta sama moc na dwa sposoby: raz szybkie nogi, raz większy opór. Uczy, jak oszczędzać siły.', tip: 'Waty zostają te same. Szybkie nogi to mniejszy opór, wolne to większy.', name: ([, m], n) => `Tempo na zmianę ${n} × ${m} min`,
        rungs: [[2, 5], [3, 5], [3, 6], [2, 10], [3, 8], [2, 12], [3, 10], [2, 15], [3, 12], [2, 20]],
        make: ([, m], n) => { const k = 2 * Math.max(1, Math.round(m / 5)); return { warm, sets: times(n, () => times(k, i => step(m / k, m > 9 ? 0.84 : 0.82, i % 2 ? 'Wolne nogi' : 'Szybkie nogi', i % 2 ? 75 : 95))), rest: () => rest(m > 9 ? 3 : 2), cool }; },
      },
      c: {
        tag: 'Rosnąco', why: 'Każdy odcinek zaczyna się łatwo i dwa razy przyspiesza. Świetna nauka rozkładania sił.', tip: 'Dokręcaj opór dopiero na sygnał. Zapas z początku przyda się na końcówce.', name: ([, m], n) => `Rosnące tempo ${n} × ${m} min`,
        rungs: [[2, 5], [3, 5], [3, 6], [2, 10], [3, 8], [2, 12], [3, 10], [2, 15], [3, 12], [2, 20]],
        make: ([, m], n) => ({ warm, sets: times(n, () => thirds(m, 88, [0.78, 'Tempo'], [m > 9 ? 0.84 : 0.82, 'Mocniej'], [m > 9 ? 0.89 : 0.87, 'Końcówka'])), rest: () => rest(m > 9 ? 3 : 2), cool }),
      },
    },
  },
  podjazdy: {
    focus: 'Podjazdy', zone: 3,
    forms: {
      a: {
        tag: 'Długi podjazd', why: 'Długi, równy wysiłek jak na podjeździe w siodle. Tu liczy się moc, a nie duży opór.', tip: 'Obroty wybierz takie, przy których nogi kręcą lekko. Jeśli odezwą się kolana, zmniejsz opór i kręć szybciej.', name: ([, m], n) => `Podjazdy ${n} × ${m} min`,
        rungs: [[3, 3], [3, 4], [4, 4], [3, 6], [4, 5], [5, 5], [4, 7], [3, 10], [4, 8], [5, 8]],
        make: ([, m], n) => ({ warm, sets: times(n, () => [step(m, 0.88, 'Pod górę', 80)]), rest: () => rest(m > 5 ? 3 : 2, 85), cool }),
      },
      b: {
        tag: 'Z atakami', why: 'Równy podjazd, a w nim dwudziestosekundowe ataki, jak wtedy, gdy ktoś ucieka z grupy.', tip: 'Atakuj nogami, a nie pokrętłem: przyspiesz obroty i wróć do swojego tempa.', name: ([, m], n) => `Podjazdy z atakami ${n} × ${m} min`,
        rungs: [[3, 3], [3, 4], [4, 4], [3, 6], [4, 5], [5, 5], [4, 7], [3, 10], [4, 8], [5, 8]],
        make: ([, m], n) => { const k = Math.round(m / 2); return { warm, sets: times(n, () => times(k, () => [step(m / k - 1 / 3, 0.85, 'Pod górę', 78), step(1 / 3, 1.05, 'Atak', 90, { keep: true })]).flat()), rest: () => rest(m > 5 ? 3 : 2, 85), cool }; },
      },
      c: {
        tag: 'Serpentyny', why: 'Raz łagodniej, raz stromiej, jak na górskiej drodze z zakrętami. Nogi uczą się zmieniać rytm.', tip: 'Na stromym dokręć opór i zwolnij nogi, ale nie schodź poniżej sześćdziesięciu obrotów.', name: ([, m], n) => `Serpentyny ${n} × ${m} min`,
        rungs: [[3, 3], [3, 4], [4, 4], [3, 6], [4, 5], [5, 5], [4, 7], [3, 10], [4, 8], [5, 8]],
        make: ([, m], n) => { const k = 2 * Math.max(1, Math.round(m / 3)); return { warm, sets: times(n, () => times(k, i => step(m / k, i % 2 ? 0.92 : 0.84, i % 2 ? 'Stromo' : 'Łagodnie', i % 2 ? 72 : 82))), rest: () => rest(m > 5 ? 3 : 2, 85), cool }; },
      },
    },
  },
  prog: {
    focus: 'Próg (FTP)', zone: 4,
    forms: {
      a: {
        tag: 'Równo', why: 'Jazda tuż przy granicy, którą da się długo utrzymać. Uczy trzymać mocne tempo coraz dłużej.', tip: 'Pierwsza minuta ma być odrobinę za łatwa. Oddech uspokoi się dopiero po dwóch.', name: ([, m], n) => `Progi ${n} × ${m} min`,
        rungs: [[3, 3], [3, 4], [4, 4], [3, 6], [4, 5], [3, 8], [4, 6], [3, 10], [4, 8], [3, 12]],
        make: ([, m], n) => ({ warm: [...warm, ...primer(0.88, 1)], sets: times(n, () => [step(m, m > 7 ? 0.95 : m > 4 ? 0.96 : 0.98, 'Próg', 90)]), rest: () => rest(m > 7 ? 3 : 2), cool }),
      },
      b: {
        tag: 'Nad i pod', why: 'Trochę pod progiem i na chwilę ponad nim, bez odpoczynku w środku. Uczy odzyskiwać oddech bez zwalniania.', tip: 'Po minucie nad progiem nie odpuszczaj całkiem. Zejdź tylko odrobinę i uspokój oddech.', name: ([, k, u], n) => `Nad i pod progiem ${n} × ${dec(k * (u + 1))} min`,
        rungs: [[3, 1, 2], [2, 2, 2], [3, 2, 1.75], [3, 2, 2], [4, 2, 1.5], [4, 2, 2], [3, 3, 1.75], [3, 3, 2.25], [4, 3, 1.75], [3, 4, 2]],
        make: ([, k, u], n) => ({ warm: [...warm, ...primer(0.88, 1)], sets: times(n, () => times(k, () => [step(u, 0.92, 'Pod progiem', 88), step(1, 1.04, 'Nad progiem', 93)]).flat()), rest: () => rest(k > 2 ? 3 : 2), cool }),
      },
      c: {
        tag: 'Rosnąco', why: 'Każdy odcinek zaczyna się pod progiem, a kończy dokładnie na nim. Mocna końcówka na życzenie.', tip: 'W pierwszej części oszczędzaj siły. Ostatnia trzecia ma być najmocniejsza.', name: ([, m], n) => `Rosnący próg ${n} × ${m} min`,
        rungs: [[3, 3], [3, 4], [4, 4], [3, 6], [4, 5], [3, 8], [4, 6], [3, 10], [4, 8], [3, 12]],
        make: ([, m], n) => ({ warm: [...warm, ...primer(0.88, 1)], sets: times(n, () => thirds(m, 90, [0.91, 'Próg'], [0.96, 'Mocniej'], [1, 'Końcówka'])), rest: () => rest(m > 7 ? 3 : 2), cool }),
      },
    },
  },
  vo2: {
    focus: 'Moc tlenowa', zone: 5,
    forms: {
      a: {
        tag: 'Długie odcinki', why: 'Kilka minut mocno, krótki odpoczynek i jeszcze raz. W badaniach takie odcinki najbardziej podnosiły wydolność.', tip: 'Pierwszą minutę jedź z zapasem. Ostatni odcinek ma być tak samo mocny jak pierwszy.', name: ([, m], n) => `Interwały ${n} × ${m} min`,
        rungs: LONG,
        make: ([, m, pct], n) => ({ warm: [...warm, ...primer(0.92, 1.5)], sets: times(n, () => [step(m, pct, 'Mocno', 92)]), rest: () => pause(m), cool }),
      },
      b: {
        tag: 'Trzydziestki', why: 'Pół minuty mocno, piętnaście sekund lżej i od nowa. Dużo pracy na wysokim tętnie, a koniec odcinka zawsze blisko.', tip: 'W krótkich przerwach nie ruszaj pokrętła. Zwolnij nogi, a przed kolejną trzydziestką znów je rozkręć.', name: ([, sets], n) => `Trzydziestki ${sets} × ${n}`,
        rungs: [[8, 2, 1.12], [10, 2, 1.14], [11, 2, 1.16], [13, 2, 1.16], [9, 3, 1.16], [11, 3, 1.17], [12, 3, 1.17], [13, 3, 1.17], [13, 3, 1.19], [13, 3, 1.2]],
        make: ([, sets, pct], n) => ({ warm: [...warm, ...primer(0.92, 1.5)], sets: times(sets, () => times(n, i => [step(0.5, pct, 'Mocno', 95, { no: [i + 1, n] }), step(0.25, 0.5, 'Zwolnij', 60, { keep: true })]).flat().slice(0, -1)), rest: () => rest(3), cool }),
      },
      c: {
        tag: 'Mocny start', why: 'Pierwsza ćwiartka odcinka mocniej, a reszta trochę lżej. Oddech szybciej wchodzi na wysokie obroty.', tip: 'Na sygnał zejdź z mocy tylko odrobinę. Reszta odcinka dalej ma być ciężka.', name: ([, m], n) => `Mocny start ${n} × ${m} min`,
        rungs: LONG,
        make: ([, m, pct], n) => ({ warm: [...warm, ...primer(0.92, 1.5)], sets: times(n, () => [step(m / 4, Math.round((pct + 0.09) * 100) / 100, 'Mocny start', 96), step(m * 0.75, Math.round((pct - 0.03) * 100) / 100, 'Trzymaj', 90)]), rest: () => pause(m), cool }),
      },
    },
  },
  sprinty: {
    focus: 'Szybkość', zone: 6,
    forms: {
      a: {
        tag: 'Równe zrywy', why: 'Kilka sprintów na całego z długim odpoczynkiem. Więcej powtórzeń nie daje więcej, liczy się jakość.', tip: 'Cel to najmniej, ile ma wyjść. Dokręć opór tuż przed zrywem i ruszaj nogami. Długa przerwa jest po to, żeby następny był tak samo mocny.', name: ([, s], n) => `Zrywy ${n} × ${s} s`,
        rungs: [[4, 10], [5, 10], [6, 10], [5, 15], [6, 15], [5, 20], [6, 20], [5, 25], [5, 30], [6, 30]],
        make: ([, s], n) => ({ warm: [...warm, ...spurts], sets: times(n, () => [sprint(s)]), rest: () => rest(BREATH[s]), cool }),
      },
      b: {
        tag: 'Drabina', why: 'Każdy zryw trochę dłuższy od poprzedniego, a od połowy znów coraz krótsze.', tip: 'Krótkie zrywy na maksa, przy długich zostaw sobie zapas na ostatnie dziesięć sekund.', name: ([list], n) => `Drabina: ${count(n, 'zryw', 'zrywy', 'zrywów')} do ${Math.max(...resize(list, n))} s`,
        rungs: [[10, 15, 15, 10], [10, 15, 15, 15, 10], [10, 15, 20, 15, 10], [10, 20, 20, 20, 10], [10, 15, 20, 20, 15, 10], [15, 20, 25, 20, 15], [15, 20, 25, 25, 20, 15], [15, 20, 30, 30, 20, 15], [15, 25, 30, 30, 25, 15], [20, 25, 30, 30, 25, 20]].map(list => [list]),
        make: ([list], n) => { const L = resize(list, n); return { warm: [...warm, ...spurts], sets: L.map(s => [sprint(s)]), rest: i => rest(BREATH[L[i]]), cool }; },
      },
      c: {
        tag: 'W parach', why: 'Dwa zrywy jeden po drugim, a potem długi oddech. Drugi pokazuje, ile naprawdę masz w nogach.', tip: 'W pierwszym zrywie z pary nie oddawaj wszystkiego. Liczy się, żeby drugi był równie mocny.', name: ([, s], n) => `Podwójne zrywy ${n} × 2 × ${s} s`,
        rungs: [[2, 10], [3, 10], [3, 12], [3, 15], [4, 12], [3, 20], [4, 15], [3, 25], [3, 30], [4, 20]],
        make: ([, s], n) => ({ warm: [...warm, ...spurts], sets: times(n, () => [sprint(s), rest(0.75), sprint(s)]), rest: () => rest(s > 20 ? 4 : 3.5), cool }),
      },
    },
  },
};
/** Ile minut odpoczynku po zrywie trwającym tyle sekund. Za krótki zamienia sprint w zwykły mocny odcinek. */
const BREATH = { 10: 1.75, 15: 2.5, 20: 3, 25: 3.5, 30: 4 };
/** Najmniejsza moc zrywu, bo z góry nic jej nie ogranicza. Im krótszy, tym wyższa. */
const BURST = { 10: 1.9, 12: 1.85, 15: 1.8, 20: 1.75, 25: 1.75, 30: 1.65 };
const sprint = s => step(s / 60, BURST[s], 'Sprint', 105);
const spurts = times(2, () => [step(1 / 6, 1.3, 'Rozpęd', 100), step(5 / 6, 0.5, 'Odpocznij', 80)]).flat();
export const FORMS = ['a', 'b', 'c'];

/**
 * Trening z drabinki. Identyfikator mówi, jak go odtworzyć: prog@3 to stopień 3, prog@3b jego druga wersja,
 * a prog@1/2 jest skrócony do dwóch powtórzeń. W kroku block to numer serii, no to liczby do pokazania („Próg 2 z 4”),
 * a set numeruje serie, gdy no liczy odcinki w środku serii. keep oznacza, że pokrętło zostaje na miejscu, a zmieniają się nogi.
 */
export function rung(kind, level, max, form = 'a') {
  const L = LADDERS[kind], F = L.forms[form], r = F.rungs[level - 1], size = Array.isArray(r) ? (Array.isArray(r[0]) ? r[0].length : r[0]) : undefined, n = size && max ? max : size;
  const p = F.make(r, n), steps = [...p.warm], many = p.sets.length;
  p.sets.forEach((set, i) => {
    if (i && p.rest) steps.push(p.rest(i - 1));
    for (const s of set) steps.push(L.flat ? s : { ...s, block: i + 1, no: s.no ?? (many > 1 && s.label === set[0].label ? [i + 1, many] : undefined), set: s.no && many > 1 ? [i + 1, many] : undefined });
  });
  steps.push(...p.cool);
  return { id: `${kind}@${level}${form === 'a' ? '' : form}${max ? `/${max}` : ''}`, kind, level, form, times: n, name: F.name(r, n), focus: L.focus, zone: L.zone, why: F.why, tip: F.tip, steps };
}
/** prog@3b/2 → prog: rodzaj treningu bez stopnia. */
export const kindOfId = id => String(id ?? '').split('@')[0];
/** Odcinek, o który chodzi w tym treningu. Od niego zależy większość oceny. */
export const isKey = st => Boolean(st.block) && (Boolean(st.spin) || st.pct > 0.75);
/** Nazwa kroku z numerem: „Próg 2 z 4”. */
export const stepName = st => (st.no ? `${st.label} ${st.no[0]} z ${st.no[1]}` : st.label);

const START = {
  id: 'start', name: 'Pierwsze kilometry', focus: 'Rozruch', zone: 1,
  why: 'Lekka jazda na poznanie roweru i kadencji.',
  steps: [step(3, 0.45, 'Spokojnie', 75), step(3, 0.6, 'Trochę mocniej', 80), step(1, 0.75, 'Mocniej', 85), step(2, 0.5, 'Odpocznij', 80), step(1, 0.8, 'Jeszcze raz mocniej', 85), step(2, 0.45, 'Schłodzenie', 75)],
};
const LUZ = {
  id: 'luz', name: 'Rozruszanie', focus: 'Regeneracja', zone: 1,
  why: 'Bez wysiłku, na zmęczone nogi albo gorszy dzień.', tip: 'Dziś nie da się pojechać za lekko. Nogi mają odpocząć, a nie coś udowadniać.',
  steps: [step(4, 0.42, 'Rozgrzewka', 78), ...times(3, () => [step(3, 0.5, 'Lekko i równo', 84), step(1, 0.5, 'Luźne nogi', 92)]).flat(), step(4, 0.42, 'Schłodzenie', 75)],
};
/** Wszystkie rodzaje na średnim stopniu. Trening z numerem stopnia zwraca workoutById. */
export const WORKOUTS = [START, ...Object.keys(LADDERS).map(k => ({ ...rung(k, 3), id: k })), LUZ];
export function workoutById(id) {
  const [, kind, level, form, max] = /^(\w+)@(\d+)([abc]?)(?:\/(\d+))?$/.exec(id) ?? [];
  return kind && LADDERS[kind] ? rung(kind, clamp(Number(level), 1, 10), Number(max) || undefined, form || 'a') : WORKOUTS.find(w => w.id === kindOfId(id));
}
const alike = (a, b) => a.sec === b.sec && a.pct === b.pct && a.label === b.label && a.cad === b.cad;
const calm = s => s.label === 'Rozgrzewka' || s.label === 'Schłodzenie';
/** Co ile kroków lista zaczyna się powtarzać. */
const cycle = list => [1, 2, 3, 4].find(q => list.length > q && list.every((s, i) => alike(s, list[i % q]))) ?? list.length;
/** Wiersze planu: kroki o tej samej nazwie razem. times mówi, ile razy powtarza się dokładnie ten sam. */
function rows(steps) {
  const out = new Map();
  for (const s of steps) {
    const r = out.get(s.label) ?? { label: s.label, key: isKey(s), keep: s.keep, secs: [], lo: s.pct, hi: s.pct, cads: [] };
    r.secs.push(s.sec); r.lo = Math.min(r.lo, s.pct); r.hi = Math.max(r.hi, s.pct); r.cads.push(s.cad); out.set(s.label, r);
  }
  return [...out.values()].map(r => (calm(r) ? { ...r, secs: [r.secs.reduce((a, b) => a + b, 0)], times: 1 } : { ...r, times: r.secs.every(x => x === r.secs[0]) || r.label === 'Odpocznij' ? r.secs.length : 1 }));
}
/** Trening w kilku wierszach: rozgrzewka, powtarzane odcinki pod wspólnym nagłówkiem i schłodzenie. */
export function outline(w) {
  const { steps } = w, last = steps.findLastIndex(s => s.block), from = last < 0 ? steps.findIndex(s => !calm(s)) : steps.findIndex(s => s.block), to = last < 0 ? steps.findLastIndex(s => !calm(s)) : last;
  const body = steps.slice(from, to + 1), n = body.at(-1).block ?? 0, sets = Array.from({ length: n }, (_, i) => body.filter(s => s.block === i + 1)), gaps = body.filter(s => !s.block);
  const same = n > 1 && sets.every(x => x.length === sets[0].length && x.every((s, i) => alike(s, sets[0][i]))), one = n ? sets[0] : body, q = cycle(one), reps = Math.ceil(one.length / q);
  let group;
  if (same) group = { head: `${count(n, 'seria', 'serie', 'serii')}${reps > 1 ? ` po ${reps}` : ''}${gaps.length ? ', między nimi odpoczynek' : ''}`, rows: [...one.slice(0, q).flatMap(s => rows([s])), ...rows(gaps.slice(0, 1))] };
  else if (n) group = { head: `${count(n, 'odcinek', 'odcinki', 'odcinków')}, po każdym odpoczynek`, rows: rows(body) };
  else group = { head: reps > 1 ? (one.length % q ? 'Na zmianę' : `${reps} razy`) : null, rows: reps > 1 ? one.slice(0, q).flatMap(s => rows([s])) : one.flatMap(s => rows([s])) };
  return [{ rows: rows(steps.slice(0, from)) }, group, { rows: rows(steps.slice(to + 1)) }].filter(g => g.rows.length);
}
export const workoutSeconds = w => w.steps.reduce((sum, s) => sum + s.sec, 0);

/** Orientacyjne FTP na start, zanim powstanie wynik testu. */
export const guessFtp = kg => Math.round(clamp(kg * 1.8, 90, 180) / 5) * 5;

/** Test: rozgrzewka, potem co minutę trochę ciężej, aż do odmowy. Wynik to 75% najlepszej minuty. */
export function rampTest(ftp) {
  const add = clamp(Math.round((ftp * 0.11) / 5) * 5, 10, 25);
  const first = Math.max(40, Math.round((ftp * 0.5) / 5) * 5);
  const warm = Math.max(35, Math.round((ftp * 0.42) / 5) * 5);
  const steps = [{ sec: 240, watts: warm, label: 'Rozgrzewka', cad: 80, warm: true }];
  for (let i = 0; i < 30; i++) steps.push({ sec: 60, watts: first + add * i, label: `Stopień ${i + 1}`, cad: 85 });
  return steps;
}
export const ftpFromRamp = bestMinute => Math.round(bestMinute * 0.75);

export const LEVELS = [
  [0, 'Pierwsze obroty'], [1.5, 'Rozkręcanie'], [2.0, 'Solidna baza'], [2.5, 'Mocna noga'],
  [3.0, 'Klubowe tempo'], [3.6, 'Góral z krwi i kości'], [4.2, 'Prawie zawodowo'],
];
/** Opis poziomu z W/kg i próg do następnego. */
export function fitnessLevel(wkg) {
  let i = 0;
  while (i + 1 < LEVELS.length && wkg >= LEVELS[i + 1][0]) i++;
  return { index: i, name: LEVELS[i][1], next: LEVELS[i + 1] ?? null, from: LEVELS[i][0] };
}

export const ZONES = [
  { max: 0.55, name: 'Regeneracja', color: '#8fa3a0' },
  { max: 0.75, name: 'Baza', color: '#3fa7e0' },
  { max: 0.9, name: 'Tempo', color: '#3dbb6a' },
  { max: 1.05, name: 'Próg', color: '#ffc400' },
  { max: 1.2, name: 'Moc tlenowa', color: '#ff8a1f' },
  { max: Infinity, name: 'Sprint', color: '#f0384f' },
];
export const zoneOf = pct => ZONES.findIndex(z => pct <= z.max);

export const daysBetween = (a, b) => Math.round((new Date(`${b}T12:00`) - new Date(`${a}T12:00`)) / 86400000);

/** Obciążenie z ostatnich 7 dni i przeciętny tydzień z ostatnich 28 dni. */
export function trainingLoad(rides, today = dayKey()) {
  let week = 0, month = 0;
  for (const r of rides) {
    const age = daysBetween(r.day, today);
    if (age >= 0 && age < 7) week += r.load;
    if (age >= 0 && age < 28) month += r.load;
  }
  return { week, usual: month / 4 };
}
