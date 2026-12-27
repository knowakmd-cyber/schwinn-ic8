// Co Halina opowiada przy zabytkach. Każde minięcie to następna historia, a poznane zostają w albumie przy pocztówce.
// Fakty sprawdzone w grudniu 2026 na stronach miast, muzeów i samych zabytków.

import { LANDMARKS } from './miasta.js';

export const STORIES = {
  ratusz: ['Ten ratusz budowano około dwustu pięćdziesięciu lat. Nikt się tu nie spieszył.', 'W czasie wojny trafiła w niego bomba, ale nie wybuchła. Dlatego wygląda prawie tak jak dawniej.', 'W ozdobach naprzeciwko wejścia do Piwnicy Świdnickiej ukryto dwanaście żołędzi. Spróbuj je kiedyś policzyć.'],
  katedra: ['Latarnik chodzi tu w pelerynie i cylindrze. Co wieczór ma do zapalenia około stu latarni.', 'Pierwsze latarnie gazowe zapalono we Wrocławiu w 1846 roku. Te na Ostrowie świecą do dziś.'],
  hala: ['Kopuła ma około 65 metrów średnicy. Gdy ją skończono, nie było na świecie większej.', 'Budowali ją od 1911 do 1913 roku. Kopułę tworzą trzydzieści dwa ogromne żebra z betonu.'],
  skytower: ['Winda na 49. piętro jedzie około 45 sekund. Rowerem trwałoby to trochę dłużej.', 'Z góry widać Ślężę, a przy dobrej pogodzie nawet Śnieżkę.'],
  grunwaldzki: ['Otwarto go w 1910 roku i przyjechał na to sam cesarz. Most nazywał się wtedy Cesarski.', 'Krąży legenda o pilocie, który przeleciał pod tym mostem. My zostańmy na górze.'],
  krasnale: ['Pierwszy był Papa Krasnal. Stoi na Świdnickiej od 2001 roku i wciąż jest największy.', 'Krasnale przypominają Pomarańczową Alternatywę, która w latach osiemdziesiątych żartowała z władzy na ulicach.'],

  eiffel: ['Tę wieżę maluje się mniej więcej co siedem lat. Za każdym razem idzie na to około 60 ton farby.', 'Trzyma ją dwa i pół miliona nitów. W upał robi się wyższa o kilkanaście centymetrów, bo żelazo się rozszerza.'],
  triumf: ['W 1919 roku Charles Godefroy przeleciał pod tym łukiem samolotem. Rower tym bardziej się zmieści.', 'Pod łukiem płonie wieczny ogień. Od 1923 roku podsyca się go każdego wieczoru.'],
  notredame: ['Na dachu zakrystii stoją ule. Pszczoły przeżyły pożar w 2019 roku.', 'Największy dzwon ma na imię Emmanuel i waży około 13 ton. To tyle, co półtora tysiąca rowerów.'],
  sacre: ['Ten kamień bieleje na deszczu, więc bazylika myje się sama.', 'Dzwon waży tu około 19 ton. Podobno ciągnęło go na wzgórze dwadzieścia osiem koni, więc nie narzekaj na podjazd.'],
  luwr: ['Luwr zaczynał jako twierdza, i to w 1190 roku. Potem mieszkali tu królowie, a muzeum przyszło na końcu.', 'W 1911 roku ktoś ukradł stąd Mona Lisę. Odnalazła się dopiero po dwóch latach.'],
  moulin: ['W kwietniu 2024 roku skrzydła tego wiatraka w nocy odpadły. Od lipca 2025 znowu się kręcą.', 'Słynie z kankana. Gdy skrzydła wróciły na miejsce, zatańczono go na ulicy przed wejściem.'],

  wolnosc: ['Przypłynęła tu w 350 częściach, zapakowana w 214 skrzyń. Takie większe meble do złożenia.', 'Na początku była brązowa. Zielona zrobiła się z czasem, bo tak starzeje się miedź.'],
  empire: ['Postawili go w 410 dni. A piorun trafia w niego około dwudziestu pięciu razy w roku.', 'Co roku ludzie wbiegają tu po schodach na 86. piętro. To 1576 stopni, my mamy wygodniej.'],
  chrysler: ['Iglicę złożono po kryjomu w środku, a potem wysunięto w półtorej godziny, żeby zaskoczyć konkurencję.', 'Na rogach 61. piętra siedzą orły, a niektóre ozdoby wzorowano na korkach chłodnic samochodów.'],
  brooklyn: ['Pierwsza przejechała po nim Emily Roebling, która pomogła dokończyć budowę. Na kolanach wiozła koguta, na znak zwycięstwa.', 'W dniu otwarcia był najdłuższym mostem wiszącym na świecie.'],
  flatiron: ['Oficjalnie nazywał się Fuller Building, ale przezwisko wygrało.', 'Na tym rogu mocno wieje. Szkielet policzono na wiatr cztery razy silniejszy niż najgorszy w okolicy.'],
  wtc: ['Winda na 102. piętro jedzie tu 47 sekund.', 'Taras widokowy otwarto w 2015 roku. Jest prawie 390 metrów nad ziemią.'],

  tokyotower: ['Około jednej trzeciej stali pochodzi ze złomu, z czołgów uszkodzonych w wojnie w Korei.', 'Zbudowali ją w półtora roku i otwarto ją dwa dni przed Bożym Narodzeniem 1958 roku.'],
  skytree: ['Sześćset trzydzieści cztery czyta się po japońsku mu-sa-shi. Tak nazywała się dawniej ta okolica.', 'W środku stoi betonowy słup, podobnie jak w starych pagodach. Tłumi kołysanie w czasie trzęsień ziemi.'],
  kaminarimon: ['Brama spłonęła w 1865 roku i na porządną odbudowę czekała dziewięćdziesiąt pięć lat.', 'Ten wielki lampion ma prawie cztery metry i co jakieś dziesięć lat wiesza się nowy.'],
  pagoda: ['Ma 53 metry i należy do najwyższych pagód w Japonii.', 'Ta stoi od 1973 roku. Poprzednią kazał postawić szogun w 1648, ale spłonęła w czasie wojny.'],
  hachiko: ['Pierwszy pomnik przetopiono w czasie wojny. Nowy zrobił w 1948 roku syn tamtego rzeźbiarza.', 'Tu się wszyscy umawiają. W Tokio wystarczy powiedzieć: pod psem.'],
  zamek: ['Główna wieża zamku spłonęła w 1657 roku. Była najwyższa w Japonii i nigdy jej nie odbudowano.', 'Do góry Fudżi jest stąd około stu kilometrów, a i tak było ją widać z wieży.'],
};

/** Ile historii o tym zabytku już padło. */
export const heard = (p, id) => Math.min(p.tales[id] ?? 0, STORIES[id]?.length ?? 0);
/** Następna historia. Gdy padły wszystkie, lecą od początku. told() zapisuje, że naprawdę ją usłyszano. */
export function tale(p, id) {
  const list = STORIES[id]; if (!list) return null;
  const n = p.tales[id] ?? 0; return { text: list[n % list.length], mood: 'radosc', told: () => { p.tales[id] = n + 1; } };
}
/** Poznane i wszystkie historie z jednego miasta. */
export function talesOf(p, city) {
  const ids = Object.keys(LANDMARKS).filter(id => LANDMARKS[id].city === city); return { have: ids.reduce((a, id) => a + heard(p, id), 0), all: ids.reduce((a, id) => a + STORIES[id].length, 0) };
}
