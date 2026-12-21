# Multiplayer przez internet — Cloudflare Quick Tunnel

1. W katalogu gry uruchom `npm ci`, a potem `npm run multiplayer`. Wymagany jest Node.js 24 lub nowszy. Pierwszy start pobiera i oficjalny program Cloudflare, sprawdzając jego SHA-256.
2. Zaczekaj na komunikat **GOTOWE**. Przeglądarka otworzy lokalny panel: `http://localhost:5184`.
3. Wybierz **Multiplayer → Stwórz prywatne lobby**. Ustal 2–4 graczy i 0–5 społeczności SI. W polu **Rola tego komputera** wybierz grę na komputerze serwera albo **Ten komputer tylko jako serwer**.
4. Skopiuj **link zaproszenia** z lobby i wyślij znajomemu. Link zawiera bieżący adres `https://…trycloudflare.com` oraz klucz konkretnego lobby. Znajomy potrzebuje tylko przeglądarki, podaje swoją nazwę i dołącza.
5. Każdy gracz wybiera gotowość. Gospodarz rozpoczyna grę; w trybie samego serwera może to zrobić również pierwszy gracz z zaproszenia. Każdy człowiek prowadzi Ludzi z własną barwą; społeczności świata pozostają SI.

## Komputer tylko jako serwer, gra z laptopa

Przy tworzeniu nowego lobby wybierz **Ten komputer tylko jako serwer** i **2 miejsca dla graczy**. Panel komputera nie zajmuje miejsca, nie tworzy osady ani armii. Otwórz zaproszenie na laptopie i przekaż ten sam link koledze na drugim urządzeniu. Każdy dołącza ze swoją nazwą. Pierwszy dołączony gracz może rozpocząć partię po gotowości obu uczestników.

Lokalny panel i przeglądarkę na komputerze serwera można zamknąć nawet przed rozpoczęciem partii. **Pozostaw uruchomione okno serwera i tunel.** Samo zamknięcie panelu nie wywołuje pauzy ani nie wymaga gotowości dodatkowego gracza. Panel nie pobiera ani nie renderuje świata rozgrywki.

Do zarządzania wrócisz przez **Multiplayer → Powrót do sesji** na komputerze serwera. Możesz tam zapisać lub wstrzymać partię i wystawić link powrotu dowolnemu rozłączonemu graczowi, również pierwszemu. Po restarcie serwera wybór zapisu w lokalnym panelu odzyskuje wyłącznie zarządzanie; miejsca i klucze obu graczy zostają zachowane. Gracze wracają osobistymi linkami, a zmianę adresu tunelu obsługuje nowy link powrotu z panelu.

Tryb wybiera się podczas tworzenia lobby. Trwające i starsze sesje zachowują dotychczasowy sposób hostowania. Opcja **Gram na tym komputerze** działa jak wcześniej.

## Płynność ruchu i diagnostyka (wersja z nowym zegarem)

Ruch jednostek jest przesyłany osobnymi, niewielkimi wiadomościami około **10 razy na sekundę**.
Pozostałe dane świata nadal są synchronizowane rzadziej. Klient rysuje jednostki według
czasu symulacji serwera i dostosowuje niewielki bufor do nieregularności pakietów. Te dane
są tylko do renderowania i nie zmieniają serwerowej symulacji ani uprawnień graczy.

**Naciśnij F8 podczas rozgrywki**, aby włączyć/wyłączyć panel:

- **FPS / klatki >34 ms**: obciążenie renderowania przeglądarki.
- **Ping / RTT jitter**: opóźnienie odpowiedzi serwera i zmienność pomiaru.
- **Pozycje Hz**: faktycznie otrzymane pakiety ruchu na sekundę. Przy normalnej grze celem jest około 10 Hz.
- **Dane KiB/s**: przybliżona ilość odbieranych wiadomości sieciowych.
- **Bufor / jitter / opóźnienie próbek**: parametry wygładzania animacji.
- **Zatrzymania**: licznik przypadków, gdy bufor dogonił najnowszą próbkę i musiał poczekać.
  W długim stabilnym teście powinien wzrastać rzadko. Licznik zeruje się po ponownym połączeniu.

Przy diagnozowaniu sprawdź oba widoki: lokalnego gospodarza oraz znajomego przez Cloudflare.
Jeżeli licznik zatrzymań rośnie pomimo płynnego FPS, sprawdź ping/jitter i Pozycje Hz.
Jeżeli FPS spada, problem leży też po stronie renderowania. To nie jest gwarancja zerowego
opóźnienia na każdym połączeniu.

Nie potrzeba konta Cloudflare, własnej domeny, płatnego planu ani przekierowania portów. Launcher nie zmienia routera, zapory, certyfikatów systemowych ani ochrony antywirusowej. Nie trzeba już korzystać z wcześniejszego publicznego IP i samopodpisanego HTTPS.

## Zamykanie i powrót

Zostaw okno uruchamiania otwarte podczas gry. **Ctrl+C** zapisuje sesje i zamyka tunel. Zapisy powstają w `data/sessions`, z kopią poprzedniego kompletnego zapisu. Autosave działa co 30 sekund. W **Menu** sesji (przycisk Menu albo Esc) gospodarz może zapisać lub wstrzymać partię.

**Czas w multiplayerze.** Gracze nie pauzują i nie zmieniają tempa: nie ma takich przycisków, głosowań ani skrótów (Spacja i 1–3 działają tylko w singleplayerze). Świat działa dalej także wtedy, gdy ktoś czyta decyzję albo ma otwarte menu. Serwer zatrzymuje partię tylko technicznie — po odtworzeniu sesji z zapisu, gdy gospodarz wybierze **Wstrzymaj i zapisz**, gdy gracz straci połączenie (do 60 s albo do jego powrotu) i po awarii symulacji. Pasek sesji pod górnym paskiem pokazuje wtedy przyczynę, a gdy serwer czeka na graczy — przycisk **Gotowy** z liczbą potwierdzeń. Partia rusza, gdy potwierdzą wszyscy połączeni gracze.

Po ponownym uruchomieniu Quick Tunnel ma **inny adres**. Gospodarz wraca przez lokalny panel i zapis na swoim komputerze. Partia czeka na potwierdzenie gotowości graczy. W **Menu** sesji, obok rozłączonego kolegi, wybierz **Nowy link powrotu** i wyślij mu ten link. Odzyskuje dokładnie swoje miejsce, perspektywę i rozwój. Nowy link zastępuje poprzedni klucz tego gracza.

W trakcie jednego uruchomienia osobisty link z przycisku **Kopiuj mój link powrotu** działa również w innej przeglądarce. Zachowaj go dla siebie. Zwykłe zaproszenie służy do zajęcia wolnego miejsca przed startem; nie odzyskuje zajętego miejsca w trwającej partii.

## Lokalny gospodarz i publiczna gra

Panel gospodarza działa wyłącznie na loopback, domyślnie na porcie 5184. Oddzielne wejście dla tunelu działa również wyłącznie na loopback, domyślnie na porcie 5443, przez lokalne HTTP. Publiczne HTTPS oraz WSS zapewnia Cloudflare.

Tunel prowadzi **tylko do wejścia dla gości**. Tworzenie lobby, lista i odzyskiwanie zapisów oraz zamknięcie serwera są na nim blokowane bez względu na adres źródła i nagłówki. Publiczny WebSocket nie przyjmuje klucza lokalnego panelu ani rozkazów administracyjnych. W zwykłym lobby miejsce gospodarza pozostaje lokalne; w trybie samego serwera wszystkie miejsca graczy, także pierwsze, przyjmują publiczne połączenia. Pierwszy gracz może wtedy rozpocząć gotową partię, ale nie otrzymuje uprawnień do zapisów, wstrzymania ani generowania cudzych kluczy. Serwer nadal sprawdza każdy rozkaz gry, własność obiektów i widoczność; klient otrzymuje tylko swoją perspektywę.

`server.env` może zawierać `LOCAL_PORT`, `TUNNEL_PORT` i `DATA_DIR` (wzór: `server.env.example`). Publicznego adresu nie wpisuje się ręcznie. Launcher ignoruje stare `BIND`, `PUBLIC_URL` i ustawienia TLS, więc poprzednia konfiguracja nie wystawi panelu. `npm run internet:setup` tworzy nową konfigurację Quick Tunnel i zachowuje kopię starego pliku. Certyfikaty i dawne kopie konfiguracji pozostają lokalne i ignorowane przez Git.

Nie uruchamiaj własnego tunelu skierowanego na port panelu gospodarza. Do obsługi tunelu używaj launchera gry.

## Gdy uruchomienie nie powiedzie się

- Szczegóły połączenia są w `data/quick-tunnel.log`. Launcher ogłasza gotowość dopiero po otrzymaniu poprawnej odpowiedzi `/health` przez publiczny HTTPS, a nie po samym wydrukowaniu adresu.
- Używany jest zalecany przez Cloudflare tryb `auto`: QUIC, z ewentualnym powrotem do HTTP/2. Na sprawdzonym komputerze QUIC działa; TCP/HTTP2 napotkał błąd weryfikacji certyfikatu. Weryfikacja certyfikatów pozostaje włączona.
- Sieć musi umożliwiać wychodzące połączenie do Cloudflare. Program nie dodaje reguł zapory. Błąd lub zerwane połączenie nie oznaczają gotowości gry przez internet.
- Gdy port jest zajęty, zamknij wcześniejszy serwer albo zmień oba porty w konfiguracji. Ponowne uruchomienie pliku przy działającym tunelu otwiera istniejący panel zamiast tworzyć drugi serwer.
- `graj-multiplayer.bat --check` sprawdza budowanie i start serwera bez tworzenia tunelu. Zwykłe `npm run server` uruchamia sam serwer lokalny, a `npm start` jest podglądem Vite i nie zapewnia multiplayera.

Quick Tunnel jest darmowym rozwiązaniem o losowym, tymczasowym adresie i **bez gwarancji dostępności**. Adres wygasa po zamknięciu procesu tunelu. Limity opisuje [dokumentacja Cloudflare](https://developers.cloudflare.com/tunnel/get-started/quick-tunnels/). Źródłem programu jest [oficjalne wydanie cloudflared](https://github.com/cloudflare/cloudflared/releases/tag/2026.10.0).

## Raporty z rozegranych partii

**data/playtests/** w głównym katalogu aktualnej gry jest stałym, prywatnym
archiwum tekstów z przycisku **Kopiuj** (menu lub wynik partii). Pliki
**data/sessions/** są osobnymi zapisami serwera do wznowienia gry; nie przenosimy
ich do tego archiwum. Dane obu katalogów są ignorowane przez Git.

Zapisz skopiowany tekst do pliku, a następnie w katalogu gry wykonaj:

```powershell
npm run playtest:import -- --match=mecz-2026-10-26-01 --role=host --file="C:\sciezka\raport.txt"
npm run playtest:import -- --match=mecz-2026-10-26-01 --role=guest --file="C:\sciezka\raport-kolegi.txt"
npm run playtest:list
```

Użyj tego samego `--match` dla obu graczy z tej samej partii. Identyfikator zawiera
małe litery, cyfry, myślniki lub podkreślenia; przy kolejnej partii wybierz nowy.
`--role` oznacza perspektywę raportu (`host`, `guest`, `unknown`), a nie komputer,
na którym wykonujesz import. Kilku gości może mieć osobne raporty w jednym meczu.
Jeżeli nie znasz perspektywy, użyj `unknown` i nie zgaduj. Narzędzie nie scala
meczów automatycznie na podstawie podobnego czasu ani ziarna.

Import kopiuje tekst bez zmian, zapisuje nazwę źródła i SHA-256 w `manifest.json`,
pomija identyczną powtórną kopię i odrzuca nadpisanie uszkodzonego archiwum.
Nie usuwa oryginałów, nie odczytuje zapisów sesji i niczego nie wysyła do internetu.
Nie archiwizuje automatycznie schowka ani każdego zakończonego meczu.
Po kolejnych aktualizacjach dane pozostają w tym samym miejscu.

Do nowego raportu warto dopisać oddzielne uwagi: kto grał na komputerze serwera,
kiedy pojawiały się lagi, jak duża była armia, czy problem dotyczył obu graczy
i co robiliście w tej chwili. Nie traktuj daty budowy klienta jako daty meczu.

Etap D zbiera oś opóźnień automatycznie przez całą partię w danej karcie — F8 nie
musi być otwarte. Po meczu każdy gracz kopiuje własny raport. Wspólny raport świata
nie zastąpi pomiarów drugiego komputera. „Kopiuj” próbuje pobrać świeżą próbkę serwera
do 500 ms; gdy nie dotrze, zachowuje poprzednią i podaje jej wiek.
Eksport rozdziela wejście/wysłanie, ACK, pierwszy plan, kolejkę odbioru, dekodowanie,
zastosowanie, klatki i czasy hosta. Zastąpienie rozkazu następnym kliknięciem oraz
ukrycie karty są rozpoznawane osobno. To ograniczone liczniki i krótka historia,
bez nagrywania każdego ruchu. Nadal nie archiwizujemy schowka automatycznie.

Dawne wyniki: raport historyczny. Bieżące kontrole dobierz według DEVELOPMENT.
