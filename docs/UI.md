# Interfejs gry: układ, zasady obsługi i wspólna oprawa

Dokument opisuje obowiązujący interfejs Przypływu Mgły. Kod: `src/ui/`, wspólne
podstawy w `src/ui/kit/`, style w `src/ui/styles/`. Przy dodawaniu budynku, surowca,
oferty społeczności albo nowego panelu korzystaj z elementów opisanych niżej,
zamiast kopiować całe panele lub dopisywać wyjątki CSS.

## 1. Mapa ekranów przed przebudową (21.10.2026, baza `718e25a`)

| Ekran / warstwa | Funkcja | Problem znaleziony w przeglądzie |
| --- | --- | --- |
| Menu główne | start SP, MP, wczytanie, Przegląd świata, pomoc | brak ustawień; przyciski jak formularz; tytuł bez oprawy świata |
| Nowa gra | rasa, ustawienia, ziarno | jedna karta „rasy” udaje wybór; przy 1366 × 768 przycisk startu poza oknem |
| Górny pasek | zasoby, ludność, władza, dowodzenie, mgła, czas, tempo, Pobór, Armia, Kontakty, Odkrycia, dźwięk, Menu | jeden ciąg 20 elementów; liczba wojska tylko w panelu Armii; tempo także w MP |
| Kronika (lewa góra) | ostatnie wpisy z przejściem kamery | czytelna, ale bez hierarchii |
| Cele (prawa góra) | aktywne cele z nagrodą | znikają pod Armią/Poborem bez sygnału |
| Panel zaznaczenia (lewy dół) | osada, budynek, jednostka, oddział, lokacja, obca jednostka, stan bezczynny | każdy rodzaj ma inny porządek; główna akcja często pod opisem; długie opisy stale na wierzchu |
| Pasek budowy (dół) | wszystkie budowle naraz | przy rozwoju zawija się w dwa rzędy i zasłania mapę |
| Minimapa (prawy dół) | podgląd i przewijanie | duża ramka z pustą czernią na starcie |
| Armia (J) | przegląd oddziałów | osobne okno od Poboru, to samo miejsce, dwa przyciski |
| Pobór (R) | plan armii państwa | gęsta tabela; dowodzenie opisane trzeci raz |
| Odkrycia | badania + Rytuały Mgły | długa siatka kart bez grup; rytuały gracza (UI-04) |
| Kontakty | społeczności SI, gracze MP | długie karty w dwóch kolumnach, trudno znaleźć działanie |
| Wydarzenie / decyzja | opis i wybory | ogólne okno; brak oprawy miejsca i oddzielenia kosztów |
| Przerwa (SP), Menu (MP), Sesja (MP) | zapis, pomoc, wyjście, sesja | w MP dwa menu: gra i „Sesja”; głosowanie nad tempem i pauzy |
| Pasek sesji MP | status, wydarzenia, oferty, „Sesja” | oznaczenie „Multiplayer ×1”, oferty SI w pasku |
| Wynik, Przebieg partii | podsumowanie, kronika, rewanż | spójne funkcje, ogólny wygląd |
| Lobby, panel serwera, łączenie | MP | formularz w osobnym stylu |
| Przegląd świata | dok pracowni | osobny zestaw stylów |
| Dymki, komunikaty, alarmy | podpowiedzi, toasty, zagrożenia | trzy różne style ramek |

Powtórzenia i konflikty: osobne Armia i Pobór na tym samym miejscu; dwa menu w MP;
przyciski tempa w MP, mimo że czasem steruje serwer; skrót Spacja/1–3 wysyłał prośby
o pauzę i głosowanie w MP; cztery kopie `costHtml` i lokalne `esc` w modułach; emoji
(🔇, ⚙) obok rysowanej grafiki jednostek. Rytuały gracza w Odkryciach (UI-04).

## 2. Zasady obsługi

**Stałe miejsca podczas gry**

- Górny lewy: **stan państwa** — zapasy (żywność, materiały, Esencja z przyrostem),
  ludność, władza nad osadami, wojsko (liczba żołnierzy) i dowodzenie (punkty).
  To pięć różnych pojęć; każde ma własną ikonę, podpis w dymku i rozbicie.
- Górny środek: **mgła i czas** — przypływ, prognoza, zegar; w SP także tempo.
- Górny prawy: **nawigacja** — Dowództwo, Odkrycia, Kontakty, Menu.
- Lewa krawędź: kronika. Prawa krawędź: cele i alarmy albo panel Dowództwa.
- Lewy dół: **panel zaznaczenia**. Dół: pasek budowy w grupach. Prawy dół: minimapa.

**Panel zaznaczenia** ma zawsze ten sam porządek: nagłówek z obrazem, nazwą i stanem;
główna dostępna akcja; najważniejsze liczby; sekcje rozwijane (szczegóły, opisy,
rzadkie czynności); na końcu czynności nieodwracalne (np. rozbiórka). Rozwinięcie
sekcji jest zapamiętywane dla rodzaju panelu, a odświeżanie danych nie przebudowuje
węzłów (`patchPanel`), więc przewinięcie, fokus i wybór zostają na miejscu.

**Okna i warstwy**

- Jedno okno blokujące mapę naraz (`modal.ts`). Otwarcie kolejnego zastępuje
  poprzednie, nie tworzy stosu. Okno MP (sesja, lobby) i okno gry mają jednego właściciela.
- Panele dokowane (Dowództwo, pracownia Przeglądu) nie blokują mapy, ale zamykają się
  po otwarciu okna. Dowództwo ma zakładki **Wojska** (J) i **Pobór** (R); drugi raz ten
  sam klawisz zamyka panel.
- **Esc**: najpierw kończy tryb kursora (budowa, ruch z atakiem, zbiórka), potem zamyka
  okno albo panel dokowany, potem czyści zaznaczenie, na końcu otwiera Menu.
  Przycisk „Wróć” w podoknie prowadzi do okna nadrzędnego (np. Wczytaj → Menu).
- Kliknięcia i kółko nad panelem nie trafiają do mapy. Skróty mapy nie działają, gdy
  fokus jest w polu tekstowym, liście lub oknie.

**Czas**

- SP: okno Menu i Odkrycia zatrzymują czas i przywracają poprzednie tempo; tempo
  zmienia pasek mgły i czasu albo Spacja / 1–3.
- MP: gracze nie zmieniają tempa ani nie pauzują. Brak przycisków, głosowań i skrótów.
  Zostaje techniczne zatrzymanie serwera (odtworzenie sesji, wstrzymanie i zapis,
  rozłączenie gracza, awaria symulacji) z opisem przyczyny i — gdy wymaga tego serwer —
  przyciskiem potwierdzenia gotowości do wznowienia.
- Przegląd świata zachowuje własne narzędzia oglądania i testu działania.

## 3. Wspólna oprawa (`src/ui/kit/`, `src/ui/styles/`)

Styl pochodzi z rysunku świata: ciemne drewno i mosiądz Ludzi, wapień ksiąg, fiolet
Esencji, chłodny błękit mgły i światło latarni. Ramki są rysowane pikselami (obrys,
fazowane narożniki, okucia), bez zaokrągleń i rozmycia. Efekty magiczne zostają przy
Esencji i mgle; animacje są krótkie, a **Ustawienia → Animacje i efekty → Ograniczone** je wyłącza.

| Element | Gdzie | Zasada |
| --- | --- | --- |
| Piksel oprawy | `kit/scale.ts` → `--px`, `--px3` | zawsze cały piksel urządzenia przy każdym skalowaniu systemu (125%, 150%) i UI; ramki i ikony nie rozmywają się |
| Skala tekstu i odstępów | `styles/tokens.css` (`--fs-*`, `--sp-*`) | rozmiary mnożone przez `--ui`; najmniejszy tekst 12 px × skala |
| Wielkość interfejsu | Ustawienia: Auto, 85–150% | Auto: 100% na 1366 × 768, 115% od 1600 × 960, 130% od 2200 × 1300 |
| Kroje | `fonts/`, `kit/pixel-font.ts` | Cormorant Garamond (tytuły), Nunito Sans (tekst, pełne polskie znaki), własny krój pikselowy **Przyplyw Pixel** (cyfry, etykiety, klawisze) generowany w czasie startu jako TrueType; zawsze w wielokrotności piksela oprawy |
| Paleta | `kit/pixel-art.ts` (`PAL`), `tokens.css` | wspólna dla ikon, herbu i ramek; materiały: drewno, kamień, wapień, ziarno, Esencja, mgła, latarnia, zagrożenie, zieleń, stal, mosiądz |
| Ikony | `kit/icons.ts`, `ico(name)` | siatka 10 × 10 w palecie, ta sama rodzina dla zasobów, pojęć państwa, nawigacji, rozkazów i społeczności; emoji nie są używane |
| Materiały paneli | `styles/kit.css` | `.f-panel` (drewno, okna i panele HUD), `.f-brass` (okucia narożników), `.f-plaque` (tabliczki), `.f-card` (karta w panelu), `.f-inset` (wnęka), `.f-paper` (karty atlasu Odkryć) |
| Przyciski | `button()` w `kit/html.ts`, `.btn` | `btn-primary` (główna akcja), `btn-danger`, `btn-ghost`, rozmiary `btn-s`/`btn-l`, `btn-icon`; stany `.on` (wybrany), `.dis` + powód w dymku (niedostępny), `.poor` (brak zasobów) |
| Koszty | `cost()`, `costPop()`, `costTime()` | brakujący zasób na czerwono; ten sam zapis w pasku budowy, panelach, Odkryciach i Kontaktach |
| Sekcje | `fold(key, …)` | zwijana sekcja z zapamiętanym stanem dla klucza (np. `settlement.works`) |
| Liczby panelu | `tally()` w `panels/common.ts`, `kv()` | pasek trzech najważniejszych liczb albo lista klucz–wartość |
| Stany | `chip(text, tone)` | `good`, `warn`, `bad`, `mist`, `lantern`; ta sama barwa znaczy wszędzie to samo |
| Dymki | `data-tip`, `data-tipfn` | krótka pierwsza linia jako nagłówek; dymki z funkcją (`build:`, `res:` …) liczą treść przy pokazaniu |

## 4. Moduły interfejsu

- `ui.ts` — koordynator: tworzy stałe elementy, rozdziela akcje `data-act`, otwiera okna.
- `context.ts` — `UiCtx`: dostęp do tekstur gry jako obrazków w całych pikselach oprawy
  (jednostki, budynki, ogniska, portrety, siedziby).
- `hud/` — górny pasek (`topbar.ts`), pasek budowy w grupach (`buildbar.ts`,
  `build-groups.ts`), kronika i cele (`feed.ts`), dymek mapy (`maptip.ts`).
- `panels/` — panel zaznaczenia: `selection.ts` wybiera rodzaj, a `settlement.ts`,
  `building.ts`, `unit.ts`, `site.ts` składają go z `common.ts` (nagłówek, akcje, liczby, stopka).
- `command/` — Dowództwo: `dock.ts` (zakładki, podsumowanie), `forces.ts` (Wojska),
  `levy.ts` (Pobór).
- `screens/` — menu główne, wczytywanie, przerwa, ustawienia, pomoc (`menu.ts`),
  Odkrycia (`discoveries.ts`), wydarzenia i decyzje (`event.ts`), herb (`crest.ts`).
- `contacts.ts` + `storyContacts.ts` — lista społeczności i karta wybranej: relacja,
  umowy, oferty z kosztem, trwające dostawy. Nowa oferta to obiekt `Offer`, nie nowy panel.
- `multiplayer.ts` — łączenie, lobby, panel serwera, pasek i menu sesji.
- `showcase.ts`, `showcase-menu.ts` — pracownia i wejście Przeglądu świata.
- Bloki domenowe używane przez panele: `settlement.ts`, `works.ts`, `herds.ts`, `mines.ts`,
  `supply.ts`, `wildlife-info.ts`, `creature-info.ts`.

Dane i polecenia pozostają w `sim/` i `contracts/`: moduły UI tylko składają HTML
z gotowych funkcji zasad (koszty, błędy, blokady) i wysyłają akcje przez `game`.

## 5. Dodawanie zawartości

- **Budowla**: wpis w `content/buildings.ts`. Grupę paska budowy wyznacza katalog
  (`buildGroup`: zaplecze/szkolenie → Wojsko, mur/atak → Obrona, centrum → Dzielnica,
  produkcja/mieszkania → Gospodarka, reszta → Mgła). Panel budynku i dymek liczą się same.
- **Surowiec lub pojęcie państwa**: ikona w `kit/icons.ts`, nazwa w `RES_NAME`/dymku
  `topbar.ts`; koszt pokaże `cost()`.
- **Oferta społeczności**: zwróć `Offer` z kosztem i akcją w `contacts.ts` albo
  `storyContacts.ts`; karta ją ułoży.
- **Nowe okno**: `openOverlay(name, html)` w `ui.ts` z `.modal` i nagłówkiem
  `screen-head`; zamknięcie `data-act="close"`, Esc i modalność działają bez dodatków.
- Style dopisuj do pliku obszaru w `styles/`; nie dodawaj `!important` ani warstw nadpisań.

## 6. Kontrole

- `npm test` — `tests/ui-kit.test.ts`: krój (TrueType, polskie znaki, cyfry), ikony
  w palecie, piksel oprawy przy skalowaniu, grupy budowy, brak tempa z UI w MP.
- `npm run verify:ui` — przepływy SP i MP w prawdziwym interfejsie.
- `npm run verify:ui-layout` — 1366 × 768, 1920 × 1080, skalowanie systemu 125% i 150%,
  powiększony interfejs: kluczowe akcje widoczne, paski nieucięte, panele HUD się nie
  nakładają, okna mieszczą się na ekranie. Zrzuty w `test-results/ui-layout`.
- `npm run verify:dedicated-host` — dwóch graczy i panel serwera bez sterowania czasem.
