// Na czym opierają się treningi: zasada, co mówią o niej badania i gdzie to sprawdzić. Same dane, ekran jest w trening.js.
// Publikacje pochodzą z bazy PubMed (grudzień 2026). Każdy wpis: [autorzy i rok, DOI].

export const PROOF = { mocne: 'Dobrze zbadane', czesciowe: 'Zbadane częściowo', praktyka: 'Praktyka trenerska' };
export const SCIENCE = [
  { name: 'Interwały po kilka minut', proof: 'mocne', text: 'W przeglądzie 53 badań najwięcej dawały odcinki od dwóch minut wzwyż i co najmniej kwadrans mocnej jazdy razem. U amatorów, którzy dwa razy w tygodniu jeździli 4 × 8 minut, forma rosła dwa razy bardziej niż przy 4 × 4 i 4 × 16. Dlatego interwały kończą się na 4 × 8.',
    from: [['Wen i in., 2019', '10.1016/j.jsams.2019.01.013'], ['Seiler i in., 2013', '10.1111/j.1600-0838.2011.01351.x'], ['Rosenblat i in., 2020', '10.1007/s40279-020-01264-1']] },
  { name: 'Trzydziestki', proof: 'czesciowe', text: 'Serie po 30 sekund mocno i 15 lżej dały wytrenowanym kolarzom więcej niż odcinki pięciominutowe o tym samym wysiłku. U amatorów wynik może być inny, więc to jedna z trzech wersji, a nie jedyna.',
    from: [['Rønnestad i in., 2015', '10.1111/sms.12165'], ['Rønnestad i in., 2020', '10.1111/sms.13627']] },
  { name: 'Mocny start odcinka', proof: 'czesciowe', text: 'Zmienna moc w środku odcinka wydłuża czas z najgłębszym oddechem. Nie wiadomo jeszcze, czy z tego bierze się większy postęp, a jedno małe badanie nie znalazło różnicy.',
    from: [['Bossi i in., 2020', '10.1123/ijspp.2019-0260'], ['Schoenmakers i in., 2026', '10.1186/s13102-026-01766-x'], ['Miller i in., 2023', '10.3390/sports11120238']] },
  { name: 'Kilka zrywów, nie kilkanaście', proof: 'mocne', text: 'Przegląd 78 badań: sprinty podnoszą wydolność, ale większa ich liczba w jednym treningu nic nie zmienia. Każdy kolejny jest za to mniej przyjemny, zwłaszcza długi. Dlatego zrywów jest najwyżej osiem.',
    from: [['Hutchinson i in., 2026', '10.1111/sms.70347'], ['Metcalfe i in., 2022', '10.3389/fspor.2022.815555']] },
  { name: 'Mocne i spokojne jazdy w tygodniu', proof: 'czesciowe', text: 'Kto ma mało czasu, najwięcej zyskuje na mocnych odcinkach: tak wyszło u 84 osób jeżdżących trzy razy w tygodniu. Żaden podział nie jest wyraźnie najlepszy, a u amatorów lekko wygrywa ten, w którym najwięcej jest jazdy spokojnej, potem średniej, a najmniej bardzo mocnej.',
    from: [['Inglis i in., 2024', '10.1249/MSS.0000000000003406'], ['Rosenblat i in., 2025', '10.1007/s40279-024-02149-3']] },
  { name: 'Test i poprawki FTP', proof: 'czesciowe', text: 'Moc z testu, w którym co minutę jest ciężej, dobrze przewiduje FTP całej grupy. U jednej osoby stały mnożnik, tutaj 75%, potrafi się jednak mylić. Dlatego gra poprawia FTP po treningach: w górę, gdy są za łatwe, i w dół, gdy są za ciężkie.',
    from: [['Denham i in., 2020', '10.1519/JSC.0000000000002253'], ['Iannetta i in., 2020', '10.1249/MSS.0000000000002147']] },
  { name: 'Pytanie „Jak ciężko było?”', proof: 'mocne', text: 'Własna ocena wysiłku od 0 do 10 dobrze oddaje obciążenie treningiem. Najlepiej działa razem z mocą i tętnem, więc gra patrzy na wszystkie trzy.',
    from: [['Haddad i in., 2017', '10.3389/fnins.2017.00612'], ['Denham i in., 2026', '10.1080/02640414.2026.2673477']] },
  { name: 'Tętno w mocnych odcinkach', proof: 'czesciowe', text: 'U trenujących kolarzy tętno dochodziło średnio do 89% maksymalnego w odcinkach po 16 minut, do 91% w ośmiominutowych i do 94% w czterominutowych. Na tej podstawie gra ocenia, czy odcinek był dość mocny.',
    from: [['Seiler i Sylta, 2017', '10.1123/ijspp.2016-0464']] },
  { name: 'Siły przed jazdą', proof: 'czesciowe', text: 'Samopoczucie pokazuje zmęczenie lepiej niż pomiary, dlatego waży najwięcej. Trening układany według HRV daje tylko niewielką przewagę, a po krótkiej nocy wyniki są średnio o kilka procent słabsze.',
    from: [['Saw i in., 2016', '10.1136/bjsports-2015-094758'], ['Manresa-Rocamora i in., 2021', '10.3390/ijerph181910299'], ['Craven i in., 2022', '10.1007/s40279-022-01706-y']] },
  { name: 'Lżejszy tydzień', proof: 'praktyka', text: 'Przed ważnym startem najlepiej działa jazda krótsza mniej więcej o połowę, ale dalej z mocnymi odcinkami. Tak wygląda czwarty tydzień. To, że lżejszy ma być akurat co czwarty, wynika z praktyki, a nie z badań.',
    from: [['Wang i in., 2023', '10.1371/journal.pone.0282838']] },
  { name: 'Obroty', proof: 'czesciowe', text: 'Nie ma mocnych dowodów, że wolne obroty z dużym oporem dają więcej, a szybkie i wolne podnosiły wydolność podobnie. Dlatego podjazdy jedziesz swoim rytmem, a szybkie nogi są tylko ćwiczeniem techniki.',
    from: [['Hansen i Rønnestad, 2017', '10.1123/ijspp.2016-0574'], ['Kristoffersen i in., 2014', '10.3389/fphys.2014.00034'], ['Ludyga i in., 2017', '10.1080/02640414.2016.1198045']] },
  { name: 'Co jest naszym ustawieniem', proof: 'praktyka', text: 'Badania pokazują kierunek, a nie gotowy plan. Podział na dziesięć stopni, dokładne liczby powtórzeń, 3% jednej poprawki FTP i ostrzeżenie przed cięższym tygodniem ustawiliśmy sami. Na to ostatnie nie ma dowodu, że chroni przed kontuzją.',
    from: [['Impellizzeri i in., 2020', '10.1123/ijspp.2019-0864']] },
  { name: 'Czego rower nie zastąpi', proof: 'czesciowe', text: 'Ćwiczenia siłowe z dużym ciężarem poprawiają jazdę na rowerze, choć pewność tych wyników jest niska. Gra ich nie planuje, ale warto o nich pamiętać.',
    from: [['Llanos-Lagos i in., 2026', '10.1007/s00421-025-05883-2']] },
];
