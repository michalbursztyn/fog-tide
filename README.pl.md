<p align="center">
  <img src="docs/art/troll.gif" width="240" height="220" alt="Troll Głazownik: animowana grafika pikselowa rysowana w całości w kodzie">
</p>

<h1 align="center">Przypływ Mgły</h1>

<p align="center">
  Strategia czasu rzeczywistego w przeglądarce: zakładasz osady, rozwijasz je w miasta, odkrywasz świat, który oddycha mgłą, i walczysz o niego ze znajomymi w multiplayerze dla 2–4 osób. Napisana w TypeScripcie, każda postać jest rysowana w kodzie.
</p>

<p align="center">
  <a href="https://michalbursztyn.github.io/fog-tide/"><img alt="Zagraj w przeglądarce" src="https://img.shields.io/badge/%E2%96%B6%20zagraj-w%20przegl%C4%85darce-5f8a3c?style=for-the-badge"></a>
</p>

<p align="center">
  <a href="https://github.com/michalbursztyn/fog-tide/actions/workflows/tests.yml"><img alt="Testy" src="https://github.com/michalbursztyn/fog-tide/actions/workflows/tests.yml/badge.svg"></a>
  <img alt="510 testów automatycznych" src="https://img.shields.io/badge/testy-510-2f7d4a">
  <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&amp;logoColor=white">
  <img alt="Phaser 3" src="https://img.shields.io/badge/Phaser-3-6b4fbb">
  <img alt="Multiplayer: 2–4 osoby" src="https://img.shields.io/badge/multiplayer-2%E2%80%934%20osoby-b5762e">
  <br>
  <a href="README.md">English version</a>
</p>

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

## Stworzenia z mgły

W grze nie ma plików graficznych. Każde stworzenie jest rysowane w kodzie, klatka po klatce, a te animacje powstały prosto z tego kodu, bez tła.

Najwięcej pracy dostały olbrzymy: każdy troll i każdy drzewiec ma własny wygląd, a każdy z nich chodzi, bierze zamach, rzuca, ryczy i odpoczywa na osobnych klatkach. *(Trolle i drzewce poniżej to najnowsza wersja z prac nad grą; wersja do zagrania ma jeszcze poprzednie rysunki.)*

<table>
  <tr>
    <td align="center" valign="bottom"><img src="docs/art/troll-0.gif" width="144" height="132" alt="Troll Głazownik"><br><sub><b>Głazownik</b><br>łupkowe narośla, kamienny młot</sub></td>
    <td align="center" valign="bottom"><img src="docs/art/troll-1.gif" width="144" height="132" alt="Troll Mszarz"><br><sub><b>Mszarz</b><br>mech, paprocie, maczuga z kłody</sub></td>
    <td align="center" valign="bottom"><img src="docs/art/troll-2.gif" width="144" height="132" alt="Troll Żyłowiec"><br><sub><b>Żyłowiec</b><br>kryształy bursztynu</sub></td>
    <td align="center" valign="bottom"><img src="docs/art/troll-3.gif" width="144" height="132" alt="Troll Siwy"><br><sub><b>Siwy</b><br>stary troll z głazem</sub></td>
  </tr>
  <tr>
    <td align="center" valign="bottom"><img src="docs/art/treant-0.gif" width="126" height="132" alt="Drzewiec Bladokory"><br><sub><b>Bladokory</b><br>blada, skręcona kora</sub></td>
    <td align="center" valign="bottom"><img src="docs/art/treant-1.gif" width="126" height="132" alt="Drzewiec Brzozowiec"><br><sub><b>Brzozowiec</b><br>brzoza z elfich ogrodów</sub></td>
    <td align="center" valign="bottom"><img src="docs/art/treant-2.gif" width="126" height="132" alt="Drzewiec Mchobrody"><br><sub><b>Mchobrody</b><br>stara kora pod mchem</sub></td>
    <td align="center" valign="bottom"><img src="docs/art/treant-3.gif" width="126" height="132" alt="Drzewiec Wierzbiec"><br><sub><b>Wierzbiec</b><br>srebrzysta wierzba</sub></td>
  </tr>
</table>

I reszta dzikiego życia między osadami:

<table>
  <tr>
    <td align="center" valign="bottom"><img src="docs/art/palehorn.gif" width="84" height="80" alt="Bladoróg"><br><sub><b>Bladoróg</b></sub></td>
    <td align="center" valign="bottom"><img src="docs/art/dusk_hound.gif" width="80" height="68" alt="Ogar Zmierzchu"><br><sub><b>Ogar Zmierzchu</b></sub></td>
    <td align="center" valign="bottom"><img src="docs/art/pack_mother.gif" width="108" height="88" alt="Stara Wadera"><br><sub><b>Stara Wadera</b></sub></td>
    <td align="center" valign="bottom"><img src="docs/art/moss_aurochs.gif" width="126" height="99" alt="Omszały Tur"><br><sub><b>Omszały Tur</b></sub></td>
  </tr>
  <tr>
    <td align="center" valign="bottom"><img src="docs/art/gravel_crawler.gif" width="76" height="56" alt="Żwirołaz"><br><sub><b>Żwirołaz</b></sub></td>
    <td align="center" valign="bottom"><img src="docs/art/glass_lurker.gif" width="80" height="76" alt="Odłamnik"><br><sub><b>Odłamnik</b></sub></td>
    <td align="center" valign="bottom"><img src="docs/art/stilt_strider.gif" width="105" height="141" alt="Szczudlarz"><br><sub><b>Szczudlarz</b></sub></td>
    <td></td>
  </tr>
</table>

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
