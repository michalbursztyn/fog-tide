# Przegląd świata

Uruchom grę, potem wybierz **Przegląd świata** w menu głównym.
Wybierz jeden z dwóch wariantów. Oba są lokalne, startują z zatrzymanym czasem,
mają pełną widoczność i tę samą pracownię. Nie potrzebujesz scenariusza ani osobnego
serwera. Przegląd dostępny z hosta multiplayer również działa wyłącznie lokalnie.

## Wybór świata

**A. Wystawa zawartości** pokazuje uporządkowaną, przygotowaną mapę aktualnej gry.
Ma 252 × 284 pola (poprzednio 252 × 232; dopisany pas kopalń i oblężenia z żelazem).
Na górze są rozwój Ludzi, katalog budowli, wojsko z barwami i sześć stylów umocnień.
Niżej w jednym rzędzie stoją wszystkie pięć społeczności SI z własnymi jednostkami,
zabudową i krajobrazem. Kolejny pas to lokacje, środowisko, zakłady i hodowla;
niżej są siedliska, Rubieże, kopalnie z Gwarectwem i oblężenie z żelazem, a na dole
**jeden Wolny plac prób 246 × 48 pól** na całą szerokość mapy.
Edycja działa na całej mapie.

**B. Zwykły świat z narzędziami przeglądu** korzysta bezpośrednio z `createMatch`,
czyli generatora i wszystkich ustawień normalnej nowej partii: trudności, rozmiaru,
ukształtowania, rywali, startu i czasu pierwszej wyprawy. Nie dopisuje osad,
eksponatów, zasobów ani odkryć. Zawartość nieobecną w losowaniu dodasz w Edytorze.
Nawigacja obejmuje faktyczne osady, budowle, jednostki i lokacje; katalog odświeża się
podczas symulacji i po edycji. Nie ma przycisków do nieistniejących dzielnic wystawy.

Podaj liczbę lub słowo jako **ziarno**, albo użyj **Losuj ziarno**. **Kopiuj ziarno**
kopiuje numer używany przez generator, także dla ziarna podanego słowem. Ten sam numer
oraz ustawienia odtwarzają ten sam świat. Numer jest widoczny również w pracowni.
**Od nowa**, także z menu pauzy, przywraca wybrany wariant, te same ustawienia i to
samo ziarno. **Losuj nowy świat** jest osobnym przyciskiem i zachowuje ustawienia.

## Bieżąca zawartość i archiwum

Domyślna wystawa pokazuje Ludzi i pięć obecnych społeczności: Grzybnię Szeptów,
Szklanych Pielgrzymów, Orków Popielnego Kła, Krasnoludy Kamiennego Progu i **Elfy
Starego Boru**. Wpis „Elfy” oraz zestaw fortyfikacji prowadzą do obecnej społeczności
SI. Nie ma dawnej neutralnej karawany ani graczy w historycznej oprawie ras.

Opcję **Dołącz archiwum dawnych ras i karawany** zaznacz przed otwarciem wystawy,
jeżeli chcesz porównać zgodność dawnych zapisów. Dodaje wyraźnie nazwaną dzielnicę
na końcu mapy; domyślnie pozostaje ukryta. Historyczne modele i reguły dawnych zapisów
zachowano. W palecie jednostek karawanę odsłania osobna opcja **Archiwum modeli**.
Archiwalna karawana nie uruchamia dawnych losowych dostaw w nowym świecie.

Wystawa obejmuje m.in.:

- Osadę, Gród i Warownię, rozwój w toku oraz każdą obecną specjalizację w Grodzie
  i Warowni; Stadninę znajdziesz przy hodowli.
- Wszystkie bieżące typy budowli i wojska; katalogi własnych budowli społeczności SI,
  przewodnika Elfów, pielgrzymów Szklanych, Ognisko Zarodni i transport Krasnoludów.
- Każdy poziom Pól, Wyrębów i Skraplaczy, rozbudowę każdego z tych rodzajów w toku,
  łany przy gospodarstwach, zaplecze leśne i urządzenia na zalewanej nizinie.
- Trzy poziomy Stajni: pusty i pełny wybieg, ujeżdżanie, parę rozpłodową, młode,
  poród, rozbudowę i trzy fizyczne stada w drodze (pastwisko, Dwór, Orkowie).
- Siedliska i charakterystyczne stany stworzeń: zakopanie, wychodzenie, obronę,
  odpoczynek, rozjuszenie, oswojenie, służbę oraz zakorzenienie i marsz Drzewca.
- Złoża rudy (zwykłe i bogate), trzy poziomy Kopalni: budowę, pracę, rozbudowę w toku i postoje
  (brak górników, pełny magazyn żelaza, zagrożenie), hałdy i górników z wózkami, Gród oraz
  Warownię Gwarectwa z torami i zapleczem górniczym.
- Oblężenie z żelazem: mur z bramą, zwykłą wieżę, Wieżę Miotającą i przebudowę w toku,
  katapultę zwykłą i z bursztynowym rdzeniem, taran oraz kamienie w locie. W **Teście
  działania** katapulty ostrzeliwują umocnienia, a wieża miotająca odpowiada ogniem.
- Lokacje, opuszczoną i obsadzoną Strażnicę, wóz zaopatrzenia; rzeczywiste wydobycie,
  montaż i umowy sprawdzisz ich interakcjami. Róg Echa należy już tylko do dawnych światów
  (archiwum).
- Sześć obecnych stylów murów, narożników, wież i czterech kierunków bram;
  siedem podłoży, cztery biomy siedzib, muł, wyrąb i sterowanie przypływem.

Usunięto drugą, powielającą ludzką warownię z murami, osobne powtórki próbek biomów
już obecnych przy siedzibach, podstawowe zakłady powtarzane w kilku katalogach i osady
używane jedynie jako stojaki na barwy (kolory pokazują teraz oddziały). Poziomy,
charakterystyczne stany, różne style i barwy nadal można porównać obok siebie.

## Oglądanie i próby

Wybierz obszar lub grupę z listy, aby objąć ją kamerą. Wyszukiwarka obejmuje nazwy,
opisy i obszary; rozumie zapis bez polskich znaków. Kliknięcie wyniku przybliża
rzeczywisty obiekt i otwiera jego zwykły panel w zakładce **Obiekt**.

**Podpisy** włącza etykiety, a **☰** zwija dok i powiększa kamerę. Minimapę rozwiniesz
wewnątrz doku; panel, inspektor i minimapa nie przykrywają mapy. Kamera: WSAD,
strzałki lub środkowy przycisk; przybliżenie kółkiem. Pod **Mgła i widoczność** zmienisz
poziom i rodzaj przypływu podczas oglądania.

**Test działania** uruchamia tę samą symulację ruchu, walki, rozwoju, gospodarki,
hodowli, dostaw, kontaktów i SI co w partii. Na zwykłym świecie działają również
normalne wydarzenia i fale Mgławców. Przygotowana wystawa pomija globalne losowe
spotkania, fale oraz cele poradnika; świadome zbadanie lokacji nadal otwiera jej
prawdziwe wydarzenie. Okno zdarzenia może zatrzymać czas, jak w partii.

Pełna widoczność obejmuje aktualny stan i nowo pojawiające się obiekty także podczas
symulacji. Budowla zwycięstwa ani utrata osad nie kończą pracowni ekranem wyniku.
W zwykłym świecie obowiązuje normalna władza; tylko wystawa ma dodatkową władzę dla
swoich przygotowanych osad. Test działania może zmienić lub zniszczyć eksponaty.

**Oglądanie** zatrzymuje świat. **Oddział do prób** daje sześciu wojowników przy
wybranym obiekcie albo grupie. **Zapasy** uzupełnia zasoby i magazyn bursztynu;
wydobycie, wybiegi i dostawy wierzchowców nadal korzystają z właściwych mechanik.
**Kontakty** otwiera prawdziwe umowy. Ruch, atak i eskorta używają zwykłych rozkazów.

## Wspólny edytor

Zakładka **Edytor** udostępnia budowle, jednostki, lokacje, poziomy osad,
podłoże, biomy i usuwanie. Wybierz model, właściciela, etap budowy, **poziom budowli**
i dostępny **stan / wariant**; dla osady wybierz poziom i specjalizację. Miniatury
pochodzą z rzeczywistego renderera, także dla wyższych poziomów zakładów i Stajni.
Warianty obejmują m.in. wybieg, rozbudowę, bursztynowy rdzeń, stado, stany stworzeń
oraz władanie miejscem. Rozwinięte zakłady i hodowla są mechanikami Ludzi; samo nadanie
poziomu budowli w obcej oprawie nie dodaje społeczności SI ludzkiego drzewa rozwoju.

**Postaw kopię** zachowuje poziom, etap, specjalizację i istotne dane wariantu
(zawartość wybiegu, rozbudowę, rdzeń, stan istoty albo miejsca). Kopia otrzymuje nowe
ID; nie jest drugim wykonawcą istniejącego zlecenia transportowego. Rozstawienie
kopii na innym terenie podlega potem normalnym warunkom działania mechaniki.

LPM stawia model. Mury i bramy przeciągasz linią; podłoże, biomy i usuwanie mają
pędzel 1–9 pól. Budowla zastępuje zabudowę na wskazanym polu. Nie ma kosztów,
wymagań badań, blokad terytorium ani podłoża przy swobodnym stawianiu. PPM lub Esc
kończy narzędzie. Edycja zatrzymuje symulację.

**Cofnij / Ponów** i **Ctrl+Z / Ctrl+Y** obsługują do 12 gestów; przeciągnięcie jest
jedną operacją. Uruchomienie czasu czyści historię, aby cofnięcie edycji nie cofnęło
późniejszej walki. Nowy świat i reset odświeżają modele, etykiety, indeks i panele.

## Zapisy, ograniczenia i rozwój

Oba warianty odmawiają ręcznego zapisu i autozapisu do slotów normalnej gry.
Nie są sesjami sieciowymi. **Menu główne** kończy lokalną pracownię; późniejszy start
normalnej partii przywraca zwykłą widoczność, kamerę i zasady.

Od 23.10 starsze lokacje mają kontury i wspólny materiał kamienia ze Strażnicą.
Kości Lewiatana, Wrak Podniebnej Barki, Śpiący Legion i Śpiewający Kamień mają większe
sylwetki oraz dopasowane pole wyboru. Wystawa nadal obejmuje wszystkie typy, także te
nieobecne w losowaniu zwykłego świata. Nowa mapa domyślna ma 107×107 pól, a starsze
miejsca są około 2,5 raza rzadsze; nowsze siedliska i Strażnice mają własne reguły.
Kontrola `npm run verify:sites` sprawdza tekstury, kontury bez ucięcia, kliknięcie dużego
modelu i oba warianty Przeglądu. Opcjonalne `-- --base=<checkout>` porównuje z bazą.

Wystawa służy oglądaniu i próbom, a nie pomiarowi balansu całej partii. Zwykły świat
ma normalne rozmieszczenie i reguły, lecz pełna wiedza i swobodna edycja zmieniają
warunki takiego eksperymentu. Rzadkich obiektów może zabraknąć w pojedynczym losowaniu.

Nora pod Korzeniami, Głazowisko, Śpiący Gaj i Bursztynowe Gniazdo mają przebudowane
sylwetki. Gaj używa tych samych drzew co Stary Bór, a nawis trolla ma chłodne skały
Kamiennej Kotliny. Porównanie zamieszkanych, pustych i przejętych wersji:
`npm run verify:habitats -- --base=<katalog źródeł sprzed zmiany>`; sprawdza także
wybór kursorem oraz obrazy obu wariantów Przeglądu. Zmiana rysunków obejmuje dawne zapisy.

Troll i Drzewiec mają nowe modele i pełne zestawy siedmiu póz. Troll ma widoczne
kończyny i głowę, a Drzewiec twarz, porostową brodę, ramiona i korzenne nogi.
Zachowane są pozy snu, marszu, ataku, zakorzenienia oraz barwy właściciela.
Porównanie i kontrola klatek: `npm run verify:elder-creatures`.

Pracownia nie przechowuje własnego zapisu edycji między uruchomieniami.

Generator wystawy: `src/sim/showcase.ts`; zwykły świat i żywy indeks:
`showcase-world.ts`; wspólne warianty: `showcase-variants.ts`; reset:
`showcase-session.ts`; edycja i historia: `showcase-edit.ts`. Interfejs:
`src/ui/showcase.ts` i `showcase-menu.ts`; podpisy: `src/render/ShowcaseLabels.ts`.
Stan lokalnej nakładki jest w `GameState.showcase`. Zwykłe partie go nie mają.

`npm run verify:showcase:catalog` porównuje wystawę z bieżącymi katalogami, poziomami,
specjalizacjami, społecznościami, biomami i ważnymi stanami. Brak podaje nazwą;
nie sprawdza jedynie liczby dzielnic. Roboczy spis jest w
`test-results/showcase-update/catalog.json`. Testy obejmują cztery ziarna i różne
ustawienia normalnego generatora, reset, kopiowanie, cofanie i ochronę zapisów.

Przed zakończeniem zmiany: `npm run check:area -- showcase`, `npm test`,
`npm run build`, `npm run verify:showcase`, właściwe kontrole zakładów / hodowli
oraz `verify:served` po integracji. Kontrola przeglądarkowa przechodzi przez menu,
oba warianty i archiwum, zwykłe interakcje, edycję, ekran 900 × 700 oraz powrót do
nowej partii. Zrzuty i wyniki aktualizacji: `test-results/showcase-final/`.
