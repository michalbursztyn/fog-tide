# Pięć społeczności świata

Nowe partie mają Ludzi dla wszystkich graczy oraz pięć niezależnych społeczności SI.
Ich barwy i sylwetki oznaczają mieszkańców świata, nie dodatkowe rasy do wyboru.

## Role i kontakt

| Społeczność | Rola | Namacalna interakcja |
| --- | --- | --- |
| Orkowie Popielnego Kła | ograniczone wyprawy łupieżcze | ostrzeżenie 45 s, rabunek i odwrót; okup daje 6 minut rozejmu, w którym obóz sprzedaje ujeżdżone bladorogi |
| Krasnoludy Kamiennego Progu | neutralni rzemieślnicy | przymierze kupieckie, fizyczny wóz z materiałami i prawo przejścia |
| Elfy Starego Boru | neutralna straż gaju | prawo boru, przejście przez bramy, przewodnik pod komendą gracza |
| Szklani Pielgrzymi | neutralni wędrowcy i obrzędy | eskortowana pielgrzymka i faktyczna, czasowa ochrona osady przed mgłą |
| Grzybnia Szeptów | lokalny rozrost i obrona źródeł | niszczalne Ogniska Zarodni; po poznaniu Pieśni — symbioza i wymiana |

Nowe światy (flaga `realm`): społeczność ma na starcie 1–3 osady, stolicę i 0–2 placówki
7–12 pól od niej (Orkowie, Krasnoludy i Elfy najwyżej jedną, Grzybnia i Szklani dwie; własne
losowanie `planOutposts`, budżet `realmLimit`). Krajobraz siedziby jest o 30% szerszy, ma
nieregularny brzeg z niskiego szumu i osobne płaty wokół placówek; pole należy do najbliższej
siedziby SI, a 10 pól wokół stolic graczy zostaje zwykłym krajobrazem (`seedHomelands`).

Kontakt wymaga odkrycia siedziby albo jej placówki. Panel Kontakty podaje warunki, koszty, przyczynę
niedostępności i czas umowy. Umowy oraz ostrzeżenia należą do konkretnego gracza:
wojna z jednym człowiekiem nie zerwie umowy z drugim. Kontakt nie zatrzymuje świata.

## Elfy

Stary Bór ma własne podłoże, stare drzewa, porosty, korzenie i kamienie graniczne.
Przejście przez otwarty las nie rozpoczyna wojny. Rzeczywisty wyrąb przez drwali
człowieka w elfim gaju wywołuje osobiste ostrzeżenie: 45 sekund na zatrzymanie
wyrębu. Dalszy wyrąb po tym terminie wywołuje wojnę i zamyka bramy. Samo wejście,
cudzy wyrąb ani odrost lasu nie obciążają gracza.

- Przejście: 40 żywności + 25 materiałów, 10 minut. Otwiera bramy i przewodnika.
- Przewodnik: 60 żywności + 15 Esencji, 8 minut. Fizycznie pojawia się przy gaju,
  należy do zamawiającego i wykonuje zwykłe rozkazy. Widzi 9 pól, na wzgórzach 11.
  Nie zajmuje osad i nie zużywa miejsc ludności. Jeden czynny przewodnik na gracza.
- Wygaśnięcie służby, upadek siedziby lub wojna kończą kontrakt przewodnika.
- Zadośćuczynienie po wojnie: 80 żywności + 50 materiałów. Przywraca neutralność,
  nie odnawia dawnych umów. Kolejne pojednanie najwcześniej po 3 minutach.

## Szklani

Przydymione szkło, opal i stary metal współdzielą paletę ze szkliwem. Cała oprawa
jest w render/glass: budynki, centra osad, wieże, materiały bram, jednostki z pozami,
portret i pociski. Geometria łączenia murów i rzeczywiste przejście bramy pozostają wspólne.
Pod zabudową szkliwo tworzy polany w swoim materiale, bez białych plam i krystalicznego tłoku.

- Umowa pielgrzymia: 40 żywności + 20 Esencji, 10 minut i prawo przejścia.
- Pielgrzymka do własnej osady: 60 żywności + 30 materiałów. Relikwiarz fizycznie
  wędruje do wskazanego celu. Obca osada, niedrożna droga i brak wyjścia są odrzucane przed zapłatą.
- Po dotarciu trzeba osłaniać 30-sekundowy obrzęd. Dopiero jego ukończenie daje
  krąg bez mgły w promieniu 7 pól na 3 minuty. To strefa sanctuary w silniku zalewania,
  a nie sam efekt graficzny ani dotychczasowe Oczyszczenie leczące jednostki.
- Zniszczenie relikwiarza, utrata celu, wojna, upadek dostawcy lub brak dotarcia przez
  10 minut oznaczają utratę wyprawy, bez ochrony i zwrotu zapłaty. Czynny kontrakt
  może zostać ukończony po wygaśnięciu samej umowy pielgrzymiej.
- Jedna czynna wyprawa na gracza; odstęp między zaproszeniami wynosi 10 minut.
  Po wojnie dostępne jest zadośćuczynienie jak u Elfów.

## Grzybnia

Nowe mapy otrzymują do trzech Ognisk Zarodni przy siedzibie, w granicach grzybowego
krajobrazu. Są budowlami z własnym HP, opisem i zwykłym celem ataku PPM. Źródła
nie odradzają się po zniszczeniu. Rodzą co 90 sekund Zarodnika, do 6 obrońców blisko
źródła i 18 jednostek całej straży. Wolna, przejezdna ziemia zarasta tylko do 3 pól
od czynnego źródła. Nie jest to przemalowywanie biomu ani nieograniczona ekspansja.
Zniszczenie usuwa rozrost tego źródła poza zasięgiem innych czynnych ognisk.

Pieśń Zarodników w istniejącym Szepczącym Kręgu otwiera kontakt z umysłem Grzybni.
Symbioza kosztuje 60 żywności + 20 Esencji i trwa 10 minut. W jej czasie 60 żywności
można wymienić na 20 Esencji z zapasów frakcji; kolejna porcja dojrzewa 3 minuty.
Bez Pieśni, umowy, zapasów albo po ponowieniu nie pobiera się kosztu.

## Ludzie: władza, ziemie i Strażnice

Nowe światy mają flagę `realm` (sim/realm). Dotyczy wyłącznie frakcji z rozwojem Ludzi
(`development`), także botów testowych; społeczności SI zachowują własne budżety i ziemie.

- Władza = 2 + poziom stolicy + obsadzone Strażnice. To miękki limit: osadę można założyć
  i zdobyć zawsze. Osada ponad władzą (najpierw objęte najpóźniej) jest placówką przygraniczną:
  60% pracy, 35% przyrostu, bez rozbudowy, bez dowodzenia i magazynów. Oznaczenie `beyond<id>` leży we flagach frakcji, więc widok
  gracza w multiplayerze zgadza się z serwerem. Gracz zawsze zajmuje zdobytą osadę;
  porzucanie placówek przy podboju (`makeRoomForCapture`) dotyczy tylko SI.
- Ziemie osady gracza: 4 / 5 / 6 pól według poziomu, Twierdza w Warowni +1. Nowa osada stoi
  co najmniej 8 pól od innych. Mury, bramy i wieże stają także do 3 pól za granicą, na wolnej
  ziemi (`frontierTile`), i są tam łatane jak na własnej.
- Wieża Ludzi w nowych światach: 260 HP, zwykła broń zadaje jej połowę obrażeń (`fortified: 0.5`),
  machiny pełne. Dawne światy dostają przez `factionBuilding` dawną wieżę (160 HP), a katalogi
  wież SI pozostały bez zmian. `verify:world-legacy` potwierdza identyczną kontynuację zapisów.
- Opuszczone Strażnice (sim/strongholds, render/strongholdArt): przy dwóch graczach cztery,
  po jednej bliżej każdego i dwie sporne w połowie drogi; własne losowanie po reszcie świata.
  Ruinę obsadza wojsko stojące przy wieży (połowa tempa miejsca mocy) albo, wolniej, granica.
  Obsadzona ma 900 HP (start 35%), strzela 9 obrażeń co 1,3 s na 5 pól (wzgórze +1), widzi
  8 pól, obejmuje ziemie w promieniu 3 i daje +1 władzy. Zdalne umocnienia mają powiązanie
  ze Strażnicą (`Building.strongholdId`); najbliższa osada zapewnia zaplecze i limit wież.
  Po obsadzeniu przez rywala mury, bramy i wieże przechodzą z nią, a zaplecze zmienia się
  na jego osadę. Samo skruszenie nie oddaje murów. Mury osady w pobliżu nie są automatycznie
  częścią Strażnicy; starsze zapisy uzupełniają związek wyłącznie poza zasięgiem osad.
  Wróg nie zbija wpływu, dopóki wieża stoi: musi ją skruszyć
  (zwykła broń 30%), wtedy wraca ruina. Bez wroga przez 15 s załoga łata 5 HP/s za materiały.

## Ludzie: zakłady osad (nowe światy, od 20.10.2026)

Flaga `works` (sim/works, content/works) dotyczy tylko frakcji z rozwojem Ludzi, także botów;
społeczności SI i dawne światy jej nie mają. Liczby są w jednym katalogu, panel i grafika je czytają.

- Miejsca zakładów: Osada 4, Gród 6, Warownia 8. Zakładem jest każda budowla z produkcją
  lub przetwarzaniem i robotnikami: Pola, Wyrąb, Skraplacz, Sieci Mgielne, Pracownia Esencji.
  Zakład w budowie zajmuje miejsce; Chaty, Koszary, zaplecze, wieże i mury nie są zakładami.
  Gdy zakładów jest więcej niż miejsc (np. po zdobyciu osady), działają dalej, ale nowych nie ma.
- Rozbudowa w miejscu, płatna od razu, w rusztowaniach; zakład pracuje dalej na dawnym poziomie:
  Pola → Zagroda (3 robotników, łany: wolna ziemia uprawna wokół liczy się jak sąsiednie Pola,
  do 5) → Folwark (4, łany do 8, +100 miejsca na żywność). Wyrąb → Leśniczówka (3, las w promieniu
  3 zamiast 2, wycięty bór w tym promieniu odrasta ×4) → Ciesielnia (4, +100 miejsca na materiały).
  Skraplacz → Skraplarnia (3, na palach pracuje pod mgłą, zalane pola w promieniu 2) →
  Destylarnia Mgły (4, promień 3, Esencja ×1,2). Szerszy zasięg mgły jest przeliczany na udział
  zalanych pól, więc daje pewniejszy zbiór, a nie wielokrotność.
- Koszt i czas: poziom 2 to 40 materiałów (Skraplarnia +10 Esencji), 20 s; poziom 3 to 80 mat.
  i 15 Esencji (Destylarnia 70 i 25), 35 s. Warsztat obniża koszt jak przy budowie.
  Poziom 2 ma każda osada objęta władzą, poziom 3 wyłącznie osada o pasującej specjalizacji:
  Spichlerz (Folwark), Warsztat (Ciesielnia), Port Mgły (Destylarnia). Placówka ponad władzą
  i osada w niepokoju nie rozbudowują zakładów.
- Rozbiórka i zniszczenie zwalniają miejsce bez zwrotu kosztów; odbudowa zaczyna od poziomu 1.
  Przy zdobyciu osady ukończony poziom przechodzi na nowego właściciela, a trwająca rozbudowa
  przepada razem z zapłaconym kosztem, tak jak rozbudowa osady.
- Pobór liczy stanowiska według poziomu zakładu. Formuła ochrony zaplecza się nie zmieniła:
  wolni mieszkańcy ponad obsadę zakładów i próg ziem są rekrutami. Wynik pomiaru: rejestr ECO-01.
- Bot grający Ludźmi respektuje miejsca (ta sama walidacja budowy), a przy ich braku albo
  nadwyżce materiałów rozbudowuje zakład, najpierw potrzebny rodzaj i ten ze specjalizacji.
- Zapis pozostaje v9: `Building.tier` i `Building.upgrade` są opcjonalne, migracja usuwa
  uszkodzone wartości. Protokół 7 (polecenie `upgradeWork`). Serwer sprawdza własność celu;
  rywal widzi poziom i rusztowania tylko w zasięgu wzroku, bez obsady.

## Ludzie: hodowla wierzchowców (nowe światy, od 21.10.2026)

Flaga `mounts` (content/herds, sim/herds-rules, sim/herds, panele ui/herds) dotyczy frakcji z rozwojem
Ludzi, także botów; społeczności SI i dawne światy jej nie mają. Tam jeźdźcy szkolą się jak dotąd,
a Spichlerz nadal zwalnia miejsce Stajni. Nowe światy z 20–21.10 zapisane przed tą zmianą też jej nie mają.

- Łańcuch: Pastwisko Bladorogów → odłów → przeprowadzane stado (jednostka `herd_drive`) → wybieg
  konkretnych Stajni → ujeżdżanie 45 s → Jeździec na Bladorogu, którego szkolenie zużywa jednego
  bladoroga. Polowanie, wypas i odłów biorą te same zwierzęta stada; nie ma osobnego licznika.
- Odłów zleca panel pastwiska trzymanego przez gracza (wojskiem albo granicą), gdy nie stoi przy nim
  wróg: 20 żywności, do 2 sztuk, pastusi zaganiają je 30 s, potem pastwisko odpoczywa 45 s; przy
  pastwisku zawsze zostaje para, żeby stado odrastało. Jedno zlecenie naraz na pastwisko. Stały odłów
  powtarza zlecenie, gdy stado odrośnie, jest miejsce i żywność.
- Wybieg: Stajnie 2, Stajnie Hodowlane 5, Dwór Stadniny 8 miejsc. Miejsce zajmują zwierzęta (gotowe,
  ujeżdżane, młode), trwający poród, stada w drodze i wierzchowce zarezerwowane w kolejce szkolenia.
  Zwierzę zjada 1,2 żywności na minutę. Bez stajennych i w głodzie ujeżdżanie, dorastanie i rozród stoją.
- Rezerwacja: zlecenie jeźdźca (ręczne, Pobór, bot) zdejmuje gotowego wierzchowca z wybiegu Stajni tej
  osady do kolejki. Anulowanie oddaje go tylko do tych Stajni właściciela; gdy ich już nie ma, zwierzę
  ucieka do dziczy. Przejęcie osady usuwa kolejkę razem z rezerwacją, a wybieg przechodzi ze Stajniami.
- Stadnina, nowa specjalizacja Grodu: Stajnie bez miejsca zaplecza, jeźdźcy o 30% szybciej, rozbudowa
  Stajni w miejscu (ten sam mechanizm co zakłady): Stajnie Hodowlane w Grodzie Stadniny (40 żywności,
  60 materiałów, 30 s, 2 stajennych) i Dwór Stadniny w Warowni Stadniny (60 żyw., 110 mat., 20 Esencji,
  45 s, 3 stajennych). Rozród: para gotowych bladorogów zostaje na wybiegu i nie idzie pod siodło;
  co 120 s (Dwór: 80 s) daje młode za 25 żywności, gdy jest wolne miejsce; młode dorasta 75 s.
  Rozród można wstrzymać, wtedy para idzie pod siodło. Dwór sam przeprowadza do 2 gotowych wierzchowców
  (poza parą i jednym zapasowym) do najbliższych Stajni innej osady, w których gotowych jest mniej niż 2;
  najwyżej jedno stado naraz, co 60 s. Rozsyłanie można wyłączyć.
- Spichlerz w tych światach wspiera Lazaret (bez miejsca zaplecza, zielarki o 30% szybciej); żywność,
  przyrost, Młyn, magazyn i Folwark bez zmian. Dawne zapisy zachowują dawne przypisanie.
- Straty bez duplikatów: rozbite stado, zniszczone lub rozebrane Stajnie i głód (co 45 s jedno zwierzę
  z każdych Stajni) wypuszczają zwierzęta do dziczy, na najbliższe pastwisko z miejscem; nikt ich nie
  przejmuje. Stado, którego Stajnie zniknęły, zawraca do innych własnych Stajni z miejscem albo czeka
  90 s i się rozbiega. Utrata pastwiska w trakcie zaganiania przerywa odłów bez zwrotu. Nowe i odbudowane
  Stajnie stoją puste; rozbiórka niczego nie zwraca.
- Orkowie Popielnego Kła: w czasie rozejmu (np. po okupie) sprzedają 2 ujeżdżone bladorogi za
  80 żywności i 30 materiałów, jedno stado na 5 minut dla gracza. Zapas obozu (4) jest wspólny dla
  wszystkich ludzi i odrasta o jedno zwierzę co 3 minuty. Poganiacz Orków przyprowadza stado do
  wybranych Stajni; wojna z obozem przerywa dostawę. Sojusz nie jest potrzebny.
- Mapa: każdy etap ma własną bryłę (Stajnie, Stajnie Hodowlane z zadaszonym paśnikiem, Dwór Stadniny
  z siodlarnią), a wybiegi zajmują do 1/3/4 wolnych pól własnej ziemi wokół (malowane na ziemi, nie blokują
  przejścia ani budowy). Bladorogi stoją na wybiegu w liczbie zwierząt; słupki i proporce mają barwę właściciela.
- Widok i serwer: rywal w zasięgu wzroku widzi Stajnie, ich etap, liczbę zwierząt i przeprowadzane stada;
  rezerwacje, rozród, czasy, zlecenia i dostawy zna tylko właściciel. Serwer sprawdza własność Stajni
  i pastwiska oraz wszystkie warunki. Zapis pozostaje v9: `Building.pen`, `TrainOrder.mount`, dostawy
  `cargo: 'mounts'` i `Unit.herd` są opcjonalne i czyszczone przy wczytaniu. Protokół 8.
- Bot grający Ludźmi ustawia stały odłów z trzymanego pastwiska do najbliższych Stajni.

## Ludzie: kopalnie, żelazo i oblężenie z żelazem (nowe światy, od 23.10.2026)

Flaga `mines` (content/mines, content/siege, sim/mines-rules, sim/mines, sim/siege, panele ui/mines)
dotyczy frakcji z rozwojem Ludzi, także botów; społeczności SI i dawne światy jej nie mają. Tam nie ma złóż,
żelaza, Gwarectwa ani katapult, a Ludzie szkolą Róg Echa jak dotąd. Nowe światy zapisane przed tą zmianą też
jej nie mają (migracja nie dopisuje flagi ani złóż).

- Złoża rudy (`s.deposits`, bogate z `rich`) generuje mapgen na wzgórzach, poza siedzibami SI i co najmniej
  6 pól od osad. Kopalnię stawia się tylko na złożu w ziemiach własnej osady i zajmuje ona miejsce zakładu;
  na złożu nie stanie inny budynek ani nowa osada. Złoża zna tylko gracz, który odkrył ich pole.
- Kopalnia: 50 materiałów, 20 s, 2 górników, 3 żelaza na minutę. Rozbudowa w miejscu tym samym mechanizmem co
  zakłady: Kopalnia Szybowa w każdej osadzie (70 mat., 10 Esencji, 30 s, 3 górników, ×1,35) i Głęboki Szyb tylko
  w osadzie Gwarectwa (120 mat., 25 Esencji, 45 s, 4 górników, ×1,7). Bogate złoże daje ×1,5. Innych wymagań
  poziomu osady nie ma; Gwarectwo jako specjalizacja wybiera się w Grodzie jak pozostałe.
- Żelazo trafia od razu do wspólnego zapasu gracza (`Faction.res.iron`), tak jak żywność i materiały; nie ma
  wozów, hałdy jako zapasu ani huty. Hałda przy kopalni jest tylko oprawą (rośnie z poziomem, przy pełnym
  magazynie piętrzy się do szczytu). Magazyn: 40 + 20 za każdy poziom osady objętej władzą, Gwarectwo +40 za
  każdy poziom ponad Osadę. Ponad pojemność żelazo nie przybywa.
- Postój (`Building.stall`, liczony w symulacji i pokazywany w panelu): zalanie mgłą, wróg bliżej niż 3 pola,
  brak górników, pełny magazyn. Priorytet pracy osady „Żelazo” obsadza najpierw kopalnie.
- Gwarectwo, nowa specjalizacja Grodu tylko w tych światach: Głęboki Szyb, żelazo z kopalń osady +20%
  (w Warowni +32%), większy magazyn. Bez miejsca zaplecza Koszar.
- Żelazo zużywa się tylko przy szkoleniu katapulty i przebudowie wieży, nie przy strzale. Innych zastosowań nie ma.
- Katapulta zastępuje Róg Echa graczy (`trainableFor`; ten sam Warsztat Machin i to samo odkrycie, w tych
  światach nazwane Mechaniką Oblężniczą): 10 żywności, 60 mat., 10 Esencji, 20 żelaza; 120 PŻ, zasięg 8 (na
  wzgórzu 9), 18 obrażeń co 5 s, ×4,5 przeciw budowlom, prędkość 0,85; strzela tylko w budowle. Bursztynowy
  rdzeń z Warsztatu Machin jest opcjonalny i działa jak dawniej (+30% przeciw budowlom).
- Wieża Miotająca: przebudowa zwykłej Wieży w miejscu za 40 mat., 10 Esencji i 25 żelaza (35 s), w tym samym
  limicie wież. Zasięg 6 (na wzgórzu 7), 12 obrażeń co 5 s w promieniu 1,1 pola, nie strzela bliżej niż 2 pola,
  celuje w skupiska. Katapulta sięga dalej nawet wtedy, gdy wieża stoi na wzgórzu.
- Pociski (`s.shells`) lecą naprawdę: uderzają w punkt wybrany przy strzale po czasie lotu (ok. 1,1 s + 0,12 s
  na pole), w pełnej sile w środku i słabiej ku brzegowi. Wojsko, które zejdzie z miejsca uderzenia, unika
  trafienia. Pociski ranią tylko wrogów: katapulta zadaje wojsku w promieniu 60% swoich obrażeń, wieża pełne.
- Taran nie wymaga żelaza i nadal jest podstawowym sposobem na umocnienia.
- Widok i serwer: rywal widzi kopalnię, jej poziom i hałdę w zasięgu wzroku, ale nie zna obsady, postoju ani
  cudzego żelaza; pociski widzi tylko na widocznych polach. Serwer sprawdza złoże, ziemię i koszt. Zapis
  pozostaje v9: `deposits`, `shells`, `Building.stall` i `res.iron` są opcjonalne i czyszczone przy wczytaniu.
  Protokół 9.
- Bot grający Ludźmi nie buduje jeszcze kopalń i nie szkoli katapult; oblega taranem.

## Wspólne fundamenty i niezależność

Od napraw 25.10 budowla przejęta wraz z osadą lub Strażnicą zachowuje `origin`
(katalog źródłowej społeczności) i ewentualne odblokowane przystosowanie terenu
`originAdapted`. Produkcja, robotnicy, HP, widzenie, zasięgi i istniejący wygląd
korzystają z tego katalogu; właściciel i jego barwy są niezależne. Kolejne zdobycie
nie nadpisuje pochodzenia. Nowe budynki nadal powstają z katalogu budującej frakcji.
Obcy zakład nie korzysta z ludzkich poziomów; nie jest to system adaptacji/autonomii SI.
Wcześniejsze zapisy bez pochodzenia już zdobytych budowli zachowują zastany katalog,
bo nie da się bezpiecznie odgadnąć starego właściciela.

W trakcie niepokoju praca produkująca jedzenie ma dolny próg 60% przed zarazą/zalaniem;
pozostała gospodarka zachowuje pełne kary. Przy niedoborze lub zapasie ≤8 własne
Pola/Sieci można normalnie opłaconą rozbudową ratować mimo niepokoju i placówki.
Koszty, wymagania poziomu/specjalizacji i zasady innych zakładów zostają.

Nowe światy mają `frontierBeasts=1`: losowe fale zwykłe i zaćmieniowe powstają poza
ziemiami osad i umocnieniami, w zewnętrznie połączonej dziczy; jawne niszczalne gniazda
zachowują własną rolę. Migracja nie dopisuje tej flagi dawnym światom.

Każda SI ma własny katalog budynków w content/factions. Dane Grzybni i Szklanych
wydzielono jako jawne wartości, bez importowania BUILDINGS Ludzi w czasie gry.
Własne pozostają wojsko, badania, struktury gospodarki i profile. Wspólny silnik
obsługuje ruch, walkę, produkcję, kolejki, widoczność i zapis; nie kopiujemy silnika
na pięć sposobów. factionBuilding jest wejściem do statystyk budowli SI.

Zachowania są rozdzielone: orcs, guides/forestLaw, pilgrims i mycelium. stories
jest tylko wspólnym zegarem. regionalAI utrzymuje ograniczoną straż siedziby,
a własne moduły obsługują wyprawy, służbę i źródła. Rozwój ludzkich Koszar nie
odblokowuje wojsk SI. Do zadania wybierz project:context -- elves, glass lub mycelium.

Neutralne siedziby Elfów, Krasnoludów i Szklanych mogą pozostać przy zwycięstwie.
Czasowy okup lub symbioza nie uznają wrogiej cywilizacji za trwale pokonaną.
Stały pokój pozostaje pełnoprawnym rozwiązaniem konfliktu.

## Zapis, sieć i kontrola

Zapis 9 dodaje władzę i Strażnice tylko w nowych światach (flaga `realm`); dawny świat po
wczytaniu nie dostaje Strażnic ani limitu osad. Host zachowuje kopię v8 przed migracją sesji,
a bieżący protokół 10 wymaga odświeżenia starszego klienta przed dołączeniem. Serwer przyjmuje atak na Strażnicę tylko
wtedy, gdy obsadza ją wróg, a władanie i wytrzymałość cudzej wieży widać wyłącznie w zasięgu wzroku.

Zapis 8 rozpoznaje nowe treści i umowy. Migracja zachowuje stare frakcje, rasy,
indeksy graczy, osady, biomy i reguły. Nowe zachowania Grzybni i Szklanych włącza
wyłącznie flaga factionStories nowych światów. Stary zapis nie otrzymuje Elfów,
ognisk ani przebudowanego świata. Host zachowuje kopię v7 przed migracją sesji.

Od protokołu 3 serwer sprawdza odkrycie, rolę,
zasoby, własność celu, drogę i wyjście. Wysyła tylko własne przewodniki, własne
kontrakty pielgrzymek i osobiste terminy umów. Pozycje nieodkrytych źródeł, cudze
umowy i trasy nie trafiają do widoku. Wszystkie nowe treści są w stałej pracowni,
a edytor obejmuje również Stary Bór, przewodnika, pielgrzymów i Ogniska Zarodni.

Kontrole: npm test; verify:world-factions; verify:showcase; verify:world-legacy
ze wskazaną bazą; measure:world-factions; build, launcher użytkownika i verify:served.
Pomiary i obrazy zapisują się w test-results/world-factions oraz test-results/faction-review.
Próby 30-minutowe służą sprawdzeniu limitów i przepływów; nie zastępują długiej gry człowieka.
