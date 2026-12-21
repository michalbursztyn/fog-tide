# Architektura bieżącej gry

## Przepływ

```text
UI (DOM) / WorldScene (Phaser)
    -> sim/commands -> wykonanie lokalne w SP
                    -> net/bridge + net/client -> server/actions -> ta sama symulacja w MP

server/index -> sim/tick -> server/view (wiedza konkretnego gracza) -> net/client
    -> WorldScene (obiekty, ruch, sterowanie) + WorldLayers (mapa i nakładki) + UI
```

`src/contracts/commands.ts` określa format poleceń. Serwer sprawdza niezaufane dane,
własność, widoczność i reguły przed wykonaniem. `src/contracts/events.ts` opisuje
zdarzenia `game.on/emit`; kontroler sesji (`game.ts`) trzyma stan, zaznaczenie i tryb kursora.
Kontrakty nie wykonują symulacji. `sim/commands.ts` ma adapter wysyłki do multiplayera;
pozostała symulacja nie zależy od DOM ani Phasera.

## Podział

| Miejsce | Odpowiedzialność |
| --- | --- |
| `src/content/` | definicje jednostek, budowli, odkryć, ras i wydarzeń; część wydarzeń ma callbacki efektów |
| `src/sim/types.ts` | serializowalny stan; dane pochodne są poza nim |
| `src/sim/sim.ts` | stały krok 0,1 s, kolejność i harmonogram aktualizacji |
| `src/sim/build.ts`, `economy.ts`, `specs.ts` | budowanie, szkolenie, gospodarka i specjalizacje |
| `src/sim/works.ts`, `src/content/works.ts` | zakłady osad Ludzi w nowych światach (flaga `works`): miejsca według poziomu osady, rozbudowa w miejscu i jej sposób pracy; panel `ui/works.ts`, bryły `render/races/humans/works.ts` |
| `src/sim/herds.ts`, `herds-rules.ts`, `src/content/herds.ts` | hodowla wierzchowców Ludzi w nowych światach (flaga `mounts`): odłów z pastwiska, przeprowadzane stado (`herd_drive`), wybieg Stajni z pojemnością i rezerwacjami, Stadnina z rozrodem i Dworem Stadniny, oferta Orków; etapy Stajni idą przez wspólną rozbudowę w miejscu `sim/works` (`tiersOf`, `tierRules`); panele `ui/herds.ts`, bryły i stado `render/races/humans/herds.ts`, wybiegi na ziemi w `townArt`, bladorogi na wybiegu w `WorldScene.syncPen`, Przegląd `sim/herds-showcase.ts` |
| `src/sim/mines.ts`, `mines-rules.ts`, `mines-placement.ts`, `src/content/mines.ts` | kopalnie Ludzi w nowych światach (flaga `mines`): złoża rudy z mapgen (`s.deposits`), trzy poziomy Kopalni w mechanizmie zakładów, Gwarectwo, wydobycie żelaza prosto do `f.res.iron` z limitem magazynu i przyczyną postoju (`Building.stall`); panel `ui/mines.ts`, bryły `render/races/humans/mines.ts` |
| `src/sim/siege.ts`, `src/content/siege.ts` | żelazne oblężenie w światach `mines`: katapulta zamiast Rogu Echa (`trainableFor`), przebudowa Wieży w Wieżę Miotającą, pociski łukowe `s.shells` lądujące w punkcie (`updateShells` po `updateDefenses`); oprawa `render/siegeArt.ts`, `towerArt.ts` |
| `src/sim/recruit.ts` | plan armii i centralny Pobór; te same koszty i kolejki co ręczne szkolenie |
| `src/sim/military.ts` | rozwój osad ras graczy: zaplecze Koszar (miejsca, specjalizacje, lokalne szkolenie), rozbudowa w czasie; Grzybni i Szklanych nie dotyczy |
| `src/sim/units.ts` | ruch, wybór celów, walka, obrona i przejmowanie osad |
| `src/sim/path.ts`, `regions.ts`, `formation.ts`, `movement.ts` | droga, osiągalność, szyk i krok ruchu |
| `src/sim/world.ts` | wspólne reguły świata i pamięć `derived`, w tym umocnienia |
| `src/sim/player.ts` | identyfikacja człowieka i kontekst wykonującego gracza |
| `src/sim/vision.ts`, `resonance.ts`, `creatures.ts` | widoczność, miejsca mocy i stworzenia |
| `src/sim/wildlife/`, `src/content/wildlife.ts` | legowiska, stada, sfory, oswajanie i zachowania dużych stworzeń; oddzielone od rozwoju Ludzi |
| `src/sim/supply-rules.ts`, `supply.ts`, `src/content/supply.ts` | bursztyn w nowych światach: pojemność i rezerwacje, wydobycie, fizyczne dostawy i rdzeń istniejącego Rogu Echa; wspólne z hodowlą są `Delivery` (`cargo`), wyjazd `departure` i eskorta transportu |
| `src/sim/realm.ts`, `strongholds.ts` | władza graczy w nowych światach (limit osad, niepokój ponad nią) i Opuszczone Strażnice: obsadzanie przez `resonance`, ostrzał w `units.updateDefenses`, ziemie w `build.recomputeTerritory` |
| `src/sim/save.ts` | zgodne migracje i zapis lokalny; wersje w `mapgen.ts` |
| `src/sim/showcase.ts`, `showcase-edit.ts`, `src/ui/showcase.ts`, `src/render/ShowcaseLabels.ts` | lokalny przegląd pełnej zawartości, swobodny edytor z historią, dokowane panele i dopasowana kamera; bez zapisów partii i bez sesji sieciowej |
| `server/index.ts` | host, lobby, transport, harmonogram, trwałe sesje |
| `server/actions.ts`, `view.ts`, `motion.ts` | walidacja rozkazów, prywatne projekcje i próbki ruchu |
| `src/net/` | klient, adapter poleceń, trajektorie i prezentacja ruchu |
| `src/render/WorldScene.ts` | scena, obiekty, kamera, wejście gracza, efekty |
| `src/render/WorldLayers.ts` | tekstury terenu i nakładek, osady, granice, mgła; bez kontrolera gry |
| `src/render/redrawQueue.ts`, `townChanges.ts`, `townInfluence.ts` | ograniczona kolejka małych aktualizacji obrazu, wykrywanie rzeczywistych zmian otoczenia osad i zasięgu dawnych pędzli; bez zmiany symulacji i rozkazów |
| `src/render/*Art.ts`, `races/` | proceduralna grafika; wspólne pędzle w `races/types.ts`; zaplecze Koszar ras w `races/*/military.ts`, rusztowania w `constructionArt.ts`, sztandary i rekwizyty dzielnic w `districtArt.ts`; Strażnica w `strongholdArt.ts` (ruina i obsadzona, wymiary w `siteArt.siteFrame`) |
| `src/ui/` | panele i sterowanie w DOM; `ui.ts` koordynuje akcje i okna |
| `src/ui/kit/`, `src/ui/styles/` | wspólna oprawa: skala i piksel oprawy, krój pikselowy, ikony, pomocnicze HTML (koszt, przycisk, sekcja); style według obszarów |
| `src/ui/hud/`, `panels/`, `command/`, `screens/` | górny pasek i pasek budowy; panel zaznaczenia; Dowództwo (Wojska i Pobór); menu, Odkrycia, wydarzenia — opis w [docs/UI.md](docs/UI.md) |

Symulacja korzysta ze zwykłych danych JSON i deterministycznego generatora losowego.
Indeksy, siatki i pamięci podręczne nie są zapisywane; `prime()` odtwarza dane pochodne.
Zachowaj kolejność wywołań w `tick()`. Multiplayer zatrzymuje zdarzenia osobno dla
graczy, natomiast oczekujące zdarzenie SP zatrzymuje lokalną symulację.

W multiplayerze lokalny gracz jest mapowany na frakcję 0 w widoku klienta.
Identyfikator kanoniczny gracza pochodzi z lobby i może zmienić się po wyjściu kogoś
przed startem. Prywatne dane i stan zapisu są inne niż ograniczony widok klienta.

## Grafika i rasy

- Teren jest malowany w `terrainArt.ts`, 16 pikseli grafiki na pole. SP używa jednej tekstury, MP fragmentów 16×16 pól i odświeżania zmienionych obszarów. Determinizm dekoracji zależy od współrzędnych świata i ziarna, nie kolejności renderowania.
- `WorldLayers` zachowuje harmonogram nakładek i częściowy upload do GPU. Podłoże oraz otoczenie osad odświeża zadaniami 4×4 pola, łączonymi według obszaru, z budżetem około 2 ms na warstwę i pierwszeństwem kadru. Wzrost wersji wysokości/terenu nie oznacza odmalowania wszystkich osad; `TownChanges` porównuje faktyczne dane oprawy. `townArt` zachowuje geometrię dróg do zmiany zabudowy. Rekwizyty są uzgadniane po kluczach, a nowo poznany teren czeka pod mgłą na gotowy obraz. `flushRedraws()` kończy kolejki przy wczytaniu/kontroli obrazu, nie w zwykłej klatce. Przy zmianie świata moduł usuwa poprzednie tekstury i kolejki.
- `textures.ts` i moduły grafiki ras tworzą tekstury przez `pixelCanvas`. `RaceArt` określa skalę, punkty oparcia i wygląd; nie zmienia rozmiaru logicznego jednostek ani budowli.
- Nowe partie graczy: Ludzie (`PLAYER_RACES = humans`). `content/races.ts` nadal czyta oprawę dawnych zapisów. Orkowie i Krasnoludy używają jej jako grafiki SI, z własnym wojskiem i budowlami.
- `content/factions/`: osobne definicje i wojsko; nowe SI mają własne katalogi budowli. `factionBuilding` wybiera parametry według właściciela. `sim/factions/`: kontakty, umowy, najazdy, krajobrazy i budżet ekspansji.
- `map.habitat` przechowuje rodzaj krajobrazu, nie identyfikator właściciela. Serwer ujawnia go jak teren. `deliveries` i terminy umów widzi tylko zamawiający. Neutralność i prawa bram mają jedno źródło w `factions/relations.ts`.
- Trzy biomy siedzib mają katalog w `content/biomes.ts`, podłoża i atlas w `render/homelandTerrainArt.ts`, a Grzybnia osobny moduł `render/myceliumArt.ts`. `homeland` opisuje krajobraz; dostęp do kontaktów wynika z `ai.mode`. Zmiana biomu nie zmienia ludzkiego rozwoju ani typu kontaktów frakcji.
- Nowe AI są dopisywane po ludziach: dawni gracze nadal mają indeksy 0,4,5,6, Mgławce 3. Nie zakładaj stałego indeksu nowej frakcji; wyszukuj `defId`.

## Dodawanie funkcji

Treść zaczynaj od `content/`, a zachowanie od istniejących reguł `sim/`.
Nowy rozkaz: kontrakt -> wykonanie -> walidacja serwera -> UI -> testy. Nowe pole
stanu: migracja/domknięcie wartości domyślnych -> projekcja prywatnego widoku ->
zapis/wczytanie -> test. Nowa grafika: kontrakt skali -> rzeczywista tekstura -> kontrola w grze.

Pozostały dług: wzajemne zależności wewnątrz części symulacji, większe `units.ts`,
`ui.ts` i host serwera. Rozdzielaj je przy pracy w danym obszarze, z porównaniem
zachowania; nie zastępuj ich przypadkowymi plikami o arbitralnej liczbie linii.
