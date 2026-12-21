# Krajobrazy siedzib SI

W menu **Przegląd świata → Biomy i krajobrazy** są próbki czterech krajobrazów.
Większe zestawienia z zabudową znajdują się w obszarach Orków, Krasnoludów, Grzybni i Elfów.
Nowa partia generuje je automatycznie przy odpowiednich siedzibach.

- **Kamienna Kotlina**: łupkowe warstwy podłoża, żyły minerałów, bazaltowe filary,
  poszarpane progi i chłodne iglaki. Skały na wzgórzach są odmienną formacją od turni.
- **Popielne Pogranicze**: rdzawa glina, popiół, spękania, czerwone ostańce,
  zwęglone pnie i niskie, rozłożyste ciernie.
- **Las Wielkich Kapeluszy**: ciemna, brunatnośliwkowa ściółka, przygaszone
  strzępki, grube skręcone trzony, nieregularne kapelusze i piętrowe huby.
  Paleta korzysta z materiałów frakcji. Turkusowe kapelusze i jasne, regularne
  blaszki z pierwszego przeglądu zostały odrzucone po uwadze użytkownika.

- **Stary Bór**: ciemne, mszyste podłoże, stare drzewa o grubych bladych pniach,
  warstwowe korony, porosty, korzenie i kamienie graniczne. To krajobraz neutralnej
  straży Elfów. Wyrąb w ich gaju wywołuje osobiste ostrzeżenie i może prowadzić do wojny.

## Zasady i interakcje

Biom to stała warstwa krajobrazu (`map.habitat`), nie kolor aktualnego właściciela.
Podbój ani umowa nie przemalowują ziemi. Pod spodem pozostaje jawny typ podłoża:
gąszcz kapeluszy działa jak bór (spowolnienie, ukrycie, wyrąb i odrost), wzgórza
dają dotychczasową osłonę i zasięg, turnie są nieprzejezdne, a wysokość decyduje
o zalaniu. Nazwa biomu i reguła podłoża są w informacji pod kursorem; osłona
w gąszczu jest opisana również przy jednostce. Nie ma nowych ukrytych mnożników
ataku ani osobnego drzewa rozwoju Ludzi dla tych terenów.
Posiadanie biomu nie włącza umów handlowych. Karty i powiadomienia kontaktów
wynikają z roli SI (`ai.mode`), dlatego Grzybnia zachowuje własny sposób kontaktu.

Nowe światy Grzybni mają skupiska grzybowego boru przeplatane polanami. Istniejący
**Szepczący Krąg** otrzymuje polanę na obrzeżu tego biomu, jeśli jest tam wolne
miejsce. Nadal używa istniejącego zdarzenia i zasad władania; nie dokładamy drugiej
kopii nagrody. Pozostałe miejsca nie są przesuwane. Generowanie nie zużywa do tego
dodatkowych losowań symulacji. Bez odpowiedniej siedziby lub miejsca zostaje dawny
układ Kręgu.

Budynki i drogi wycinają widoczne polany. Kolor polany, ślady po wyrębie grzybów
oraz minimapa korzystają z palety biomu. Zmiana terenu unieważnia również warstwę
osad, żeby nie zostawiać zielonych plam pod zabudową.

## Pracownia

Turnie zachowują pikselowy rysunek i gęste rozmieszczenie. Osiem sylwetek obejmuje
pochylone szczyty, rozszczepione korony i szersze ściany. Większe formacje skupiają
się w części pasm, nadal zachodząc na mniejsze skały u podnóża. Jasne płaszczyzny,
chłodniejsze cienie, warstwy, szczeliny i rumowiska korzystają z palety okolicy;
wyższe szczyty mają czapy śnieżne z poszarpaną granicą i jęzorami w żlebach.
Niższe turnie zachowują odsłoniętą skałę, a ciepłe Pogranicze i Grzybnia własną geologię.
To oprawa istniejącego podłoża, bez zmiany przechodniości, wysokości mapy lub zapisu.

W **Edytor → Podłoże** wybierz np. Bór, Łąkę lub Wzgórza. Następnie w
**Biomy frakcji** namaluj wybrany krajobraz. Pędzel biomu zachowuje wysokość
i typ podłoża; przeciągnięcie jest jednym gestem. **Zwykły krajobraz** usuwa
biom bez usuwania obiektów i zmiany podłoża. Wybranie zwykłego podłoża również
usuwa biom. Pędzle mają podglądy, rozmiar i obsługują **Cofnij / Ponów**.

## Moduły i zgodność

- `content/biomes.ts`: stałe identyfikatory, nazwy i opisy; bez zależności od Ludzi.
- `sim/factions/homelands.ts`: regiony nowych map i położenie Kręgu.
- `render/homelandTerrainArt.ts`: własne podłoża, skały, ciernie i wspólny atlas.
- `sim/factions/homelands.ts`: w nowych światach płat 1,3× promienia z katalogu, o nieregularnym
  brzegu (szum zmienia zasięg o −28%…+27%), z płatami wokół placówek społeczności. Dawne mapy
  zachowują swój zapisany krajobraz.
- `render/myceliumArt.ts`: paleta i organiczne sylwetki dzikiej Grzybni oraz źródła.
- `render/elderwoodArt.ts`: własne stare drzewa, korzenie, porosty i kamienie gaju.
- `render/terrainArt.ts`: składanie terenu, warstwy cieni i globalna kolejność formacji.
- `render/uplandArt.ts`: ograniczony atlas turni w pięciu rozmiarach i ośmiu
  wariantach, z osobnymi paletami krajobrazów; wzgórza zachowują swój rysunek.
- `render/townArt.ts`: oczyszczanie pod zabudowę i ślady wyrębu.

Zapis jest w wersji **8**. `habitat` zachowuje znaczenie wartości **1**, **2** i **3**;
**4** oznacza Stary Bór. Nowe zachowania społeczności są oddzielone flagą factionStories. Dawne zapisy bez tej warstwy
nie dostają jej automatycznie. Istniejące krajobrazy 1/2 otrzymują nową grafikę;
nowy region Grzybni powstaje przy generowaniu nowego świata lub mapy pracowni.
Nie wprowadzamy go do starych światów podczas migracji.

Serwer przesyła biom tylko zgodnie z odkryciem mapy. Pole 10 przyrostowej tablicy
kafla zachowuje kontrakt. Grafika nie korzysta z właściciela, RNG symulacji ani
kolejności renderowania. Formacje mieszczą się w marginesie dwóch pól; skończony
atlas ma warianty i nie tworzy osobnej tekstury dla każdego pola.

Kontrole: `npm test`, `npm run verify:biomes`, `npm run verify:mountains`, `npm run verify:showcase`,
`npm run verify:world-factions`, budowa, launcher użytkownika i `verify:served`.
Dowody lokalne trafiają do ignorowanego `test-results/biomes/`.
Porównanie turni z dokładną bazą sprzed zmiany, atlas wariantów, kontrola wycinków
i podgląd z menu: `test-results/mountain-art/` (lub katalog wskazany przez `--out`).
