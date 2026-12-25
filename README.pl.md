<h1 align="center">Przypływ Mgły 3D</h1>

<p align="center">
  Strategia czasu rzeczywistego w przeglądarce: zasiedlasz dziką krainę, budujesz miasta na jej urwiskach i tarasach, budzisz to, co śpi we mgle, i masz zostać ostatni na mapie.
</p>

<p align="center"><a href="README.md">English version</a></p>

![Oblężenie: czerwona armia walczy w wyłomie obok bramy](docs/screenshots/siege.jpg)

> **Gra w trakcie tworzenia.** Ta gałąź to nowa wersja [Przypływu Mgły](https://github.com/michalbursztyn/fog-tide/tree/main), napisana od zera w 3D. Wersja 2D zostaje na `main`. Gra działa w przeglądarce na komputerze, z myszą.

## O grze

- **Jedna zasada zwycięstwa:** wygrywa ostatni gracz, który ma osadę. Partie rozgrywane przez boty trwają około 45 minut.
- **Pięć krain.** Dolina jednej rzeki, widły dwóch rzek, przełęcz przez góry, jezioro z wyspą i wielkie bagno. W każdej coś innego dzieli graczy, więc inaczej się broni i inaczej atakuje. Krainę wybiera się w menu.
- **Miasta dopasowane do terenu.** Mapa ma osiem biomów na pięciu poziomach. Osada może zająć kilka tarasów połączonych schodami. Pola dają więcej poniżej głównego budynku, a wieże biją mocniej powyżej niego.
- **Równe osady bez mozołu.** Budynki same równają do sąsiadów, a przeciągnięcie myszą stawia od razu cały rząd. Pola, które stykają się bokami, zrastają się w łan ze wspólnym płotem i dają więcej. Podświetlona ziemia pokazuje, gdzie budynek stanie i gdzie najlepiej, a przy zakładaniu osady świeci cała mapa.
- **Mur, który dopasowuje się do osady.** Palisada nie jest kołem: otacza domy, warsztaty i wieże, trzyma się tarasów, pola zostawia na zewnątrz i odsuwa się, gdy osada rośnie. Składa się z osobnych odcinków, a na drogach ma bramy. Oblężenie toczy się o ten jeden odcinek, który wskażesz: gdy padnie, przez wyłom wchodzi się do środka, dopóki ktoś go nie naprawi.
- **Najazdy i ogień.** Mały oddział z pochodniami podpala pola i domy poza murem, zabiera, co się da, i ucieka, zanim załoga otworzy bramę. Wojsko, które wedrze się do osady, podpala wszystko, co mija, więc nawet nieudany szturm zostawia ślady. Ogień przeskakuje na budynki, które stoją blisko siebie. Ludzie rzucają pracę i biegną z wiadrami, a spalone budynki odbudowują się bez kosztów, ale potrzebują na to czasu. Studnia nie pozwala ogniowi się rozejść, spichlerz o połowę zmniejsza łup rabusiów, a do karczmy trafiają wieści o miejscach, których nikt jeszcze nie widział.
- **Pory roku.** Zima ścina rzekę lodem i wojsko przejdzie po niej wszędzie, ale pola nic nie dają i żyje się z zapasów. Wiosną woda zalewa połowę brodów, latem wszystko wysycha i łatwo o pożar, a jesienią są podwójne żniwa i mgła, która w dolinach ukrywa maszerujące oddziały. Każda zmiana jest zapowiedziana i widać ją na całej mapie.
- **Cztery kierunki:** Żywność, Rzemiosło, Wojna i Szlaki. Każdy zmienia główny budynek i to, co osada potrafi. Osad może być dowolnie dużo, ale każda następna kosztuje więcej i spowalnia rozwój wszystkich.
- **Osiem odnóg.** Na ostatnim poziomie każdy kierunek dzieli się na dwie, a każda daje coś, czego nie ma nikt inny: przystanie rybackie, bojowe tury, wykopywanie starej broni, katapulty strzelające ponad murem, oswojone bestie, drugi mur, wymianę i najemną kompanię albo przejścia przez mgłę. Większość działa najlepiej w konkretnych krainach. Każda może też postawić własny budynek: zagrodę, w której tury rosną same, szyb ze skarbami, smolarnię, dzięki której katapulty rzucają ogniem, klatki na bestie ze wszystkich krain, trebusz burzący odległe mury, kantor z kompanią weteranów albo wrota we mgle, którymi wojsko wychodzi pod domem rywala.
- **Każdy budynek ulepszysz na jeden z dwóch sposobów.** Chata zostaje długim domem albo domem strażników, którzy strzelają z okien. Drwal zmienia się w tartak, który wycina las do ostatniego drzewa, albo w leśniczówkę, która go sadzi i ukrywa w nim Twoje wojsko. Wieża dostaje balistę na machiny i bossy albo latarnię, która wypatrzy nawet ukrytych. Wybór jest na stałe i widać go z daleka na samym budynku.
- **Miejsca, dla których warto wyjść z domu:** ruiny do odbudowy, siedem skarbów zmieniających gospodarkę, stada do oswojenia i po jednym wielkim miejscu w każdym dzikim biomie.
- **Oddziały z historią.** Oddział, który przeżył najwięcej bitew, dostaje własny znak i proporczyk. Od tej pory starzy uczą w nim nowych, więc bardziej opłaca się go wycofać i uzupełnić niż stracić.
- **Zapasy widać na mapie.** Stos drewna i stóg przy głównym budynku rosną razem z zapasami, także u rywala. Zwiad mówi więc, czy warto go teraz łupić.
- **Trofea na głównym budynku.** Każda osada ma trzy puste miejsca: na skarb, na głowę bestii i na czyn. Każde odblokowuje coś na stałe, a każdy kierunek dostaje co innego: browar i dożynki, strzelców na murze, kuchnię polową i proporzec, jarmark albo własny most. Skarb i głowę musi przynieść oddział przez całą mapę, a rywal może mu je po drodze odebrać.
- **Wojskiem dowodzisz sam.** Zaznaczasz żołnierzy prostokątem i prawym przyciskiem pokazujesz, dokąd mają iść. Maszerują w oddziałach, dzielą się na pół jednym klawiszem, pamiętają grupy i stają wzdłuż narysowanej linii: tarcze z przodu, łucznicy za nimi, konni na skrzydłach. W otwartym polu szarża w bok, włócznie stojące w miejscu i wzgórze nad wrogiem znaczą tyle co liczba żołnierzy.
- **Mgła wojny.** Widzisz tylko to, co widzą Twoje osady i żołnierze. Resztę mapy zakrywają chmury, dopóki ktoś tam nie pójdzie, a wojsko rywala widać tylko tam, gdzie ktoś od Ciebie patrzy. Rywal komputerowy gra na tych samych zasadach: wysyła zwiad, szuka Twoich osad i można go zaskoczyć.
- **Walka, która coś daje.** Bestie pilnują legowisk i zostawiają łup. Łucznicy wymagają wieży, zbrojni żelaza, konni koni, a łowcy pokonanego legowiska.
- **Dwa ludy: można je zjednać albo pokonać.** Gwarkowie to górnicy z kamiennej osady, a Mglarze mieszkają na palach w bagiennej mgle. Dary i przysługi budują zaufanie, z zaufania jest handel, a potem sojusz: bronią Twoich osad, idą z Tobą na wojnę, uczą jednostki, której nikt inny nie wyszkoli, podkopują mury albo zasłaniają mgłą wieże wroga. Po pokonaniu ich wybierasz: stały hołd albo jeden duży łup, po którym zostają same ruiny.
- **Z mgły wychodzą bossy.** Budzi je ten, kto pierwszy zajmie wielkie miejsce. Boss zbiera siły i rusza na osadę, a po pokonaniu zostawia trofeum na całą partię.
- **Koniec bez dobijania.** Kto nie ma już szans, prosi o pokój. Na koniec kronika pokazuje siłę obu stron przez całą partię.
- **Sam albo ze znajomym.** Trzech rywali komputerowych o różnej sile albo partia przez internet: jedna osoba wysyła kod zaproszenia, druga odsyła swój, a przeglądarki łączą się bezpośrednio.
- **Nic nie ginie.** Partia zapisuje się sama, także po zerwaniu połączenia, i oboje mogą do niej wrócić. Skończoną można obejrzeć jeszcze raz, z dowolnej strony.
- **Samouczek w prawdziwej partii.** Dwanaście krótkich kroków ze strzałką, w co kliknąć, a potem gra po prostu toczy się dalej.
- **Bez ukrytych szans.** Przed każdą walką gra pokazuje szacunek policzony z tych samych liczb, które potem rozstrzygają bitwę. Dobrym ustawieniem oddziałów da się go jeszcze odwrócić.

![Dziewięć budynków, a obok każdego dwa jego ulepszenia](docs/screenshots/upgrades.jpg)

![Osada kupców z nagrodami za trofea: jarmark za murem i własny most nad wodospadem](docs/screenshots/trophies.jpg)

![Nocny najazd: pochodnie między płonącymi polami pod osadą](docs/screenshots/raid.jpg)

| | |
| --- | --- |
| ![Boss zbiera siły we mgle](docs/screenshots/boss.jpg) | ![Osada za murem](docs/screenshots/town.jpg) |

![Powtórka skończonej partii: osada za palisadą i pasek powtórki](docs/screenshots/replay.jpg)

| Osada Mglarzy nocą | Osada Gwarków |
| --- | --- |
| ![Trzcinowe domy na palach i zielone latarnie](docs/screenshots/mglarze.jpg) | ![Kamienna hala i szyb za murem](docs/screenshots/gwarkowie.jpg) |

## Jak to jest zrobione

- **Symulacja nic nie wie o grafice.** Działa w stałych krokach po 0,25 s, bez losowości i bez DOM. Te same rozkazy dają zawsze tę samą partię.
- **Jedno wejście.** Gracz, rywal i skrypty balansu wysyłają te same rozkazy. `czemuNie(rozkaz)` zwraca powód odmowy, a gra pokazuje dokładnie to zdanie.
- **Wszystkie liczby w jednym pliku,** `src/gra/zasady.ts`, więc opis na ekranie nie rozjedzie się z obliczeniami.
- **Balans jest mierzony.** `scripts/` rozgrywa całe partie botów bez grafiki, z obu stron każdej mapy.
- **Partia to numer mapy i lista rozkazów.** Zasady nie losują, więc ta sama lista daje tę samą partię co do bitu. Na tym stoją zapis, powtórka i gra przez internet: cała partia waży od 60 do 340 kB, a trzy kwadranse gry odtwarzają się w kilkanaście sekund, z procentem na ekranie.
- **Gra przez internet bez serwera gry.** Obie przeglądarki liczą tę samą partię i przez WebRTC wymieniają tylko rozkazy, cztery małe paczki na sekundę. Co dziesięć sekund porównują skrót całego stanu i umieją odbudować go z rozkazów. Sinusy i odległości liczy `src/mapa/liczby.ts`, bo wbudowane funkcje mogą się między przeglądarkami różnić na ostatnim miejscu.
- **Wszystko powstaje w kodzie,** bez plików graficznych i dźwiękowych, a gotowa gra to jeden plik HTML, który z rywalem komputerowym działa też bez internetu.

## Uruchomienie

Potrzebny jest Node.js 24 lub nowszy.

```bash
npm ci
npm run dev        # http://localhost:5199
npm run build      # jeden plik: dist/index.html
npm run balance -- 13,22 75 rozwoj:zwr/rozwoj:szr   # mapy, minuty, plany
npm run balance:all  # 64 partie naraz i jedno podsumowanie
npm run sync         # dwa udawane komputery z opóźnieniem i zrywanym łączem muszą skończyć tą samą partią
```

## Gra ze znajomym

Oboje potrzebujecie tej samej wersji pliku. Jedna osoba wybiera „Zaproś” i wysyła kod dowolnym komunikatorem, druga wybiera „Mam zaproszenie”, wkleja go i odsyła swój kod. W kodach jest adres komputera w sieci, więc wysyłajcie je tylko komuś, kogo znacie. O ten adres gra pyta publiczne serwery STUN, a sama partia leci prosto między dwoma komputerami. Niektóre sieci firmowe i komórkowe blokują takie połączenia i wtedy partia się nie zacznie.

## O autorze

**Michał Bursztyn**, student informatyki technicznej na Politechnice Wrocławskiej.
