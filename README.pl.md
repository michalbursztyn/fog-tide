# Przypływ Mgły

Strategia czasu rzeczywistego w przeglądarce: zakładasz osady, rozwijasz je w miasta, odkrywasz świat, który oddycha mgłą, i walczysz o niego ze znajomymi w multiplayerze dla 2–4 osób. Napisana w TypeScripcie, cała grafika pikselowa jest rysowana w kodzie.

**[▶ Zagraj w przeglądarce](https://michalbursztyn.github.io/fog-tide/)** · [English version](README.md)

![Rozgrywka: młoda osada, pola i pastwisko dzikich stworzeń](docs/screenshots/gameplay.jpg)

> Najlepiej grać na komputerze, myszą i klawiaturą.

## Gra przede wszystkim na multiplayer

Przypływ Mgły powstał jako gra między ludźmi. Pięć społeczności sterowanych przez komputer celowo nie wchodzi graczom w drogę: żyją własnym życiem, oferują usługi i bronią swoich siedzib, ale nie przejmują rozgrywki. Najlepiej gra się przeciwko innym osobom. W pojedynkę można dobrze poznać gospodarkę, świat i zawartość gry, ale to nie jest pełne wyzwanie.

Wersja w przeglądarce to gra jednoosobowa i Przegląd świata. Multiplayer wymaga uruchomienia małego serwera na jednym komputerze (zobacz [Uruchomienie u siebie](#uruchomienie-u-siebie)).

## Co jest w grze

- **Osady, które rosną na mapie:** Osada → Gród → Warownia, ze specjalizacjami, polami, wyrębami, kopalniami, stajniami i koszarami rozkładanymi pole po polu.
- **Gospodarka i wojsko:** żywność, materiały, Esencja i żelazo; pobór, plany armii, marsz z atakiem i szyki.
- **Fortyfikacje i oblężenia:** palisady przebudowywane w mury, bramy, wieże i katapulty.
- **Żywy świat:** pięć społeczności z własnymi budowlami, jednostkami i krajobrazem (Grzybnia Szeptów, Szklani Pielgrzymi, Orkowie Popielnego Kła, Krasnoludy Kamiennego Progu i Elfy Starego Boru), dzikie stworzenia i ich legowiska, miejsca mocy i ukryte lokacje.
- **Mgła:** wzbiera i opada, zasłania mapę i przynosi ze sobą stworzenia.
- **Przegląd świata:** wystawa całej zawartości gry oraz zwykły wygenerowany świat, oba ze swobodnym edytorem, poziomami budowli, cofaniem i próbami działania.
- **Ziarno świata:** to samo ziarno i te same ustawienia zawsze tworzą ten sam świat.

## Jak to jest zbudowane

- **Jedna symulacja dla obu trybów.** `src/sim` to deterministyczna symulacja ze stałym krokiem 0,1 s, niezależna od DOM i Phasera. W grze jednoosobowej działa w przeglądarce, w multiplayerze ten sam kod działa na serwerze, który jest jedynym źródłem prawdy.
- **Decyduje serwer.** Każde polecenie klienta jest traktowane jako niezaufane i sprawdzane pod kątem własności, widoczności i zasad gry.
- **Mgła wojny pilnowana na serwerze.** Każdy gracz dostaje tylko to, co widzi. Migawki i strumień ruchu 10 Hz podlegają tym samym zasadom ukrycia, łącznie z lasem i zakopanymi stworzeniami.
- **Protokół sieciowy pod małe opóźnienia.** Wersjonowany protokół, zwarte ramki w osobnych strumieniach stanu i ruchu, dekodowanie w Web Workerze, trasy marszu planowane w małych porcjach i oś opóźnień, którą gracz kopiuje do zgłoszenia błędu.
- **Granie z domu.** Launcher multiplayera uruchamia Cloudflare Quick Tunnel, więc znajomi dołączają przez link, bez przekierowywania portów. Pobrany program jest sprawdzany sumą SHA-256.
- **Przyrostowe rysowanie.** Phaser 3 rysuje świat w kawałkach; osady i teren są odmalowywane przyrostowo w budżecie klatki.
- **Zapisy** w przeglądarce (autozapis i trzy miejsca); sesje multiplayer zapisuje gospodarz.

| | |
| --- | --- |
| TypeScript (gra i serwer) | ok. 46 tys. linii w 271 plikach |
| Testy automatyczne | 510 testów (`node:test`), do tego sprawdzanie typów i test dymny symulacji |
| Grafika | bez plików graficznych: każda postać, budowla i pole terenu są rysowane w kodzie |
| Technologie | TypeScript · Phaser 3 · Vite · Node.js · WebSocket (`ws`) · Cloudflare Tunnel · GitHub Actions |

Dokumentacja techniczna: [architektura](ARCHITECTURE.md), [sieć](docs/NETWORK.md), [multiplayer](docs/MULTIPLAYER.md), [wydajność](docs/PERFORMANCE.md), [funkcje](docs/FEATURES.md), [Przegląd świata](docs/SHOWCASE.md), [interfejs](docs/UI.md).

## Zrzuty ekranu

![Menu główne](docs/screenshots/menu.jpg)

![Przegląd świata: wystawa oblężenia z panelem edytora](docs/screenshots/world-overview.jpg)

## Uruchomienie u siebie

Wymagany Node.js 24 lub nowszy.

```bash
npm ci
npm start             # gra jednoosobowa i Przegląd świata, http://localhost:5174
npm test              # typy, test dymny symulacji i 510 testów
npm run build         # wersja statyczna w dist/
```

Na Windowsie wystarczy dwuklik na `graj.bat`.

Multiplayer dla 2–4 osób: na komputerze gospodarza uruchom `graj-multiplayer.bat` (albo `npm run multiplayer`) i wyślij znajomym link z zaproszeniem. Launcher gospodarza działa obecnie na Windowsie; szczegóły w [docs/MULTIPLAYER.md](docs/MULTIPLAYER.md).

### Sterowanie

| Wejście | Akcja |
| --- | --- |
| LPM / przeciągnięcie | wybór jednostki lub grupy; Shift dodaje do wyboru |
| PPM | ruch, atak, zbadanie miejsca lub eskorta |
| Ctrl+PPM lub F | marsz z atakiem |
| WSAD / strzałki / środkowy przycisk | kamera |
| Kółko myszy | przybliżenie |
| Spacja / 1, 2, 3 | pauza / tempo (tylko gra jednoosobowa i Przegląd świata) |
| H / Tab | stolica / kolejna osada |
| J / R | Dowództwo: wojska / pobór |
| O / K | Odkrycia / Kontakty |
| Esc | zakończenie narzędzia, zamknięcie okna lub panelu, odznaczenie, menu |

W multiplayerze czas biegnie dla wszystkich jednakowo: nikt nie pauzuje i nie zmienia tempa.

## O autorze

Autor: **Michał Bursztyn**, student informatyki technicznej na Politechnice Wrocławskiej. Przy tworzeniu gry korzystam z narzędzi AI (Claude Code, Codex). Mój główny projekt to [Imprezograf](https://github.com/michalbursztyn/imprezograf), wspólny album ze zdjęciami z imprezy z pokazem na żywo na telewizorze.

To repozytorium jest publiczną kopią ostatniej sprawdzonej grywalnej wersji (27 października 2026). Historia prac jest w prywatnym repozytorium.

[LinkedIn](https://www.linkedin.com/in/michal-bursztyn/)

## Licencja

Copyright © 2026 Michał Bursztyn. Wszelkie prawa zastrzeżone. Kod jest publiczny, żeby można go było przeczytać i zagrać w grę; nie wolno go kopiować, zmieniać ani wykorzystywać bez zgody autora. Szczegóły w pliku [LICENSE](LICENSE).
