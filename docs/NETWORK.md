# Architektura multiplayera

Rozkazy marszu (etap B) przechodzą zwykłą walidację własności i celu. Host układa
wspólne korytarze klas ruchu w krótkich porcjach między obiegami, a gotowe trasy
zatwierdza na jawnej granicy między krokami. Nowszy zamiar unieważnia pracę tylko
objętych nim jednostek; do ukończenia zastępstwa trwa poprzedni marsz. Gotowość
przedawnionej pracy nie może wskrzesić rozkazu po Stop, śmierci ani przejęciu.
Odpowiedź `result` potwierdza przyjęcie; własna próbka ruchu dostaje nowy `seq`
dopiero po zatwierdzeniu trasy. W trakcie planowania zachowuje poprzednią sekwencję.
Wysyłka klienta wyprzedza ograniczoną lokalną prognozę. Zapis oczekującego nowego
celu pomija starą trasę, a odtworzenie ją planuje; protokół i format zapisu bez zmiany.
Szczegóły ochrony regresji: [PERFORMANCE](PERFORMANCE.md).

Aktualny protokół: **10** (pochodzenie przejętych budowli, własny bilans żywności i jawny globalny koniec; 9: kopalnie, żelazo i pociski; 8: hodowla wierzchowców; 7: zakłady osad; 6: Troll, Drzewiec i zaopatrzenie). Rywal widzi cudzy wybieg tylko jako liczbę zwierząt w zasięgu wzroku; rezerwacje, rozród, zlecenia odłowu i dostawy wierzchowców trafiają wyłącznie do właściciela.
`network.food` zawiera ostatni bilans tylko odbiorcy: produkcję, mieszkańców, wojsko,
zwierzęta, wzrost i wiersze własnych osad. Ich ID są ID obiektów, nie indeksami frakcji.
`Building.origin` jest jawne przy widocznej budowli, aby klient używał jej oryginalnego
katalogu i oprawy; nie ujawnia zasobów, obsady ani pełnych badań dawnego właściciela.
`network.matchEnded` odróżnia własną porażkę od zamrożenia całego świata po zakończeniu.
Zachowanie ruchu `OwnedMotion`, jego kadencja i prywatność pozostają bez zmian.
Poziom zakładu i rusztowania rozbudowy są jawne jak bryła budynku, ale tylko w zasięgu wzroku; obsady cudzych zakładów widok nie zdradza.
Zapis pozostaje v9. Klient deklaruje protokół przy dołączeniu. Serwer odrzuca brak
lub inną wersję przed zajęciem miejsca i wysłaniem świata; aktualny klient zatrzymuje
również odbiór świata od niezgodnego serwera. Komunikat wskazuje odświeżenie strony.
Ruch 10 Hz respektuje te same zasady ukrycia co migawki, także las i zakopane stworzenia.
Nowe zamówienia i zapas bursztynu są widoczne wyłącznie zamawiającemu; widoczny na mapie
wóz oraz zamontowany rdzeń są jawne jak inne obserwowane jednostki.

`src/sim` pozostaje wspólną, deterministyczną symulacją singleplayera i multiplayera, bez DOM i Phasera. Serwer tworzy świat, sprawdza rozkazy i wykonuje jego kroki. Klient multiplayer nie wykonuje własnych kroków symulacji ani nie zapisuje serwerowego świata do slotów singleplayera.

`src/sim/player.ts` zapewnia kontekst człowieka dla istniejących mechanik. Ludzie korzystają z tej samej kultury i zawartości. Oryginalne cywilizacje AI i bestie zachowują własne identyfikatory. Kliencki widok mapuje własną frakcję na identyfikator 0 wymagany przez dotychczasowy interfejs.

`server/actions.ts` rozpatruje żądania bez przyjmowania stanu klienta. Weryfikuje typ, własność, zasoby i widoczność celu. `server/view.ts` tworzy osobne perspektywy, utrwala ostatnio widziane informacje oraz filtruje prywatne efekty, zdarzenia, odkrycia i zasoby. Pierwszy komunikat zawiera snapshot; kolejne przesyłają zmienione pola i kafle.

PERF-01 dodaje opcjonalne `wire: 'gzip-v1'` w `join`. Klient deklaruje je tylko,
gdy obsługuje `DecompressionStream`. Większe wiadomości JSON są wtedy przesyłane
jako binarny gzip, krótkie odpowiedzi pozostają tekstem. Kolejki w
`server/transport.ts` i `src/net/wire.ts` zachowują wspólną kolejność obu formatów
dla klientów bez nowszej zdolności `streams`.
Oczekująca kompresja liczy się do obciążenia połączenia. Przepełnienie albo błąd
rozpakowania kończy połączenie i wymaga nowej migawki po powrocie; nie pomija
wybranych patchy. Zamknięty odbiornik nie wykonuje zaległych aktualizacji.
Starsze klienty i serwery nadal używają JSON; dodatkowo negocjowane jest standardowe
`permessage-deflate`. Próba Quick Tunnel wykazała brak tego rozszerzenia na publicznym
WSS, dlatego poprawa przez internet nie opiera się wyłącznie na nim. Format zapisu
i zawartość prywatnego widoku pozostają te same. Gzip nie jest
uprawnieniem do wysyłania binarnych rozkazów; ich dotychczasowa walidacja pozostaje.

Etap C dodaje opcjonalne `streams: 2` w `join`. Protokół pozostaje 10, zapis v9.
Po negocjacji duży stan i ruch mają osobne kolejki; krótkie potwierdzenia rozkazów,
pong i błędy nie czekają na kompresję mapy. Kolejność stanów i kolejność ruchu
pozostają zachowane osobno. Nie można wyprzedzić danych już przekazanych do TCP.
Brak zdolności zachowuje dawny strumień; nowy klient rozumie też dawny gzip/JSON.

Ramka `PMF2` ma 6-bajtowy nagłówek: magic, kanał (stan/ruch), format (JSON,
gzip JSON, binarny ruch, gzip binarnego ruchu). Binarny ruch używa różnic liczb
całkowitych i wspólnego słownika prędkości, zachowując publiczne 0,01 pola cudzych
położeń, 0,00001 własnych oraz 0,0001 s trasy. Dane poza zakresem wracają do JSON.
Podczas szybkiego zastępowania rozkazów własna trasa zawiera sekundę zamiast 2,4 s
przyszłości; odświeżenie przed jej wygaśnięciem i powrót do dłuższej trasy są
po stronie serwera. Częstotliwość wejścia i progi prezentacji `OwnedMotion` są bez zmian.
Pomijana jest tylko dokładnie identyczna próbka tej samej chwili bez nowych tras
ani usunięć; każdy nowy krok zachowuje próbkę ruchu.

Migawka i ruch mają `base` — rewizję migawki, nie ostatniego patcha. Ruch z nowej
epoki czeka do zainstalowania migawki i resetu modelu; stara epoka jest odrzucana.
Bufor ma granicę 64 ramek / miliona elementów liczbowych. Patch ma `baseRevision`;
brak zgodnej podstawy wywołuje nową migawkę. Nie pomijamy wybranych aktualizacji.
Zmiany obiektów używają `set`, `del`, opcjonalnie `edit: [id, pola, usuniętePola?][]`.
Zasoby frakcji też mają taki delta-format. Edycje zachowują tożsamość obiektów;
indeksy przebudowują się przy zmianie składu i mapy fortyfikacji. Po scaleniu stanu
klient odtwarza nowsze położenia i widoczność, aby stary patch nie cofał ruchu.

`decode-worker` rozpakowuje i parsuje duże wiadomości poza wątkiem interfejsu.
Bufory są przekazywane dopiero po potwierdzeniu uruchomienia workera. Niedostępność
na starcie uruchamia ten sam ograniczony dekoder lokalnie; awaria po przekazaniu
danych kończy połączenie, aby wrócić z pełną migawką. Zamknięcie kończy zaległą pracę.
Kolejka surowych danych ma granicę 8 MiB, rozpakowana wiadomość 32 MiB.

Etap D dodaje opcjonalne `diagnostics: 1` w `join`, potwierdzane w `joined`.
Serwer co 5 s wysyła `diagnostics` wyłącznie do negocjującego gracza; panel bez
miejsca nie dostaje tych danych. Pakiet zawiera własne rozkazy i zagregowane czasy
kroku, porcji planera, przygotowania widoku, obiegu hosta oraz własnego połączenia.
Nie zawiera kluczy, pozycji, ID, składów ani celów armii. Pamięć działa poza stanem
gry i zapisem. Błąd rozkazu może mieć stały `code`; stare formaty zachowują się jak dotąd.
Ręczne `diagnostics` jest limitowane do jednego odświeżenia na 2 s; próbki są pomijane
przy buforze ≥64 KiB. Klient „Kopiuj” czeka do 500 ms, następnie eksportuje ostatnią
próbkę z wiekiem. Brak zdolności starego serwera nie wywołuje nowego żądania.
Histogramy i krótkie historie są ograniczone; szczegóły [PERFORMANCE](PERFORMANCE.md).

F8 działa w SP i MP, pokazuje percentyle z ostatnich 240 rzeczywistych klatek.
Licznik JSON opisuje znaki po rozpakowaniu, bez binarnego ruchu. F8 pokazuje teraz
rozmiar odebranych danych na WebSocket; osobny operator TCP obejmuje również narzut
transmisji. Eksport „Kopiuj” zawiera liczniki workera i kolejki odbioru.
Lokalne `createHost().transportStats()` obejmuje kolejki i format transmisji,
bez kluczy oraz danych świata; nie ma publicznego endpointu diagnostyki.

`server/index.ts` zarządza lobby, kluczami miejsc, sekwencjami wiadomości, limitami, technicznym zatrzymaniem i zapisem. Interfejs gracza nie wysyła pauzy ani tempa (przyciski, głosowania i skróty Spacja/1–3 działają tylko lokalnie); `game.setSpeed` przy `game.remote` ignoruje wywołania inne niż stan z serwera. Jedynym poleceniem czasu z klienta zostaje potwierdzenie gotowości po zatrzymaniu (`speed` z wartością 1), które serwer liczy jak dotąd. Status lobby podaje przyczynę zatrzymania w `hold` (`restored`, `suspended`, `error`, rozłączenie) i `holdUntil`, a pasek sesji ją objaśnia. Klucze graczy są losowe, a na dysku pozostają ich hashe. Pliki zapisu zawierają kompletny autorytatywny świat oraz pamięć widoczności. Zapis: plik tymczasowy + fsync, poprzedni kompletny plik jako `.bak`, zmiana nazwy. Po restarcie sesja zostaje zatrzymana; czas nie nadrabia nieobecności serwera. Nieaktywne, wczytane zapisy nie są nadpisywane samym startem aplikacji.

Launcher `scripts/launch-multiplayer.ts` uruchamia tę samą instancję gry na dwóch odrębnych listenerach:

- lokalny panel gospodarza (HTTP, loopback:5184): zarządzanie lobby i zapisami oraz opcjonalna gra gospodarza;
- wejście tunelu (HTTP, loopback:5443): statyczny klient gry, minimalny health i WebSocket dla gości, bez administracji.

Uprawnienie administracyjne należy do listenera. Ani Origin, ani adres z nagłówków, ani pozornie lokalny nadawca nie mogą nadać go publicznemu żądaniu. Tunel jest skierowany tylko na drugi listener. W zwykłym lobby gość nie może uwierzytelnić miejsca gospodarza przez publiczny WebSocket; start, zapis, wstrzymanie i generowanie kluczy są lokalnymi czynnościami gospodarza. Mutacje panelu wymagają również lokalnego Origin i źródła loopback.

Opcjonalny tryb `dedicated` rozdziela lokalne zarządzanie od wszystkich miejsc graczy. Lobby przechowuje osobny `managerTokenHash`; panel ma `seat=-1`, `actor=-1`, nie otrzymuje snapshotów, patchy ani ruchu. Nie uczestniczy w gotowości, głosowaniach i wykrywaniu rozłączeń graczy. Publiczne miejsce 0 jest wtedy zwykłym człowiekiem z osobnym kluczem; może rozpocząć partię po gotowości wszystkich graczy, ale nie może zarządzać zapisem, wstrzymaniem ani kluczami. Zamknięcie panelu nie zatrzymuje partii. Odtworzenie panelu przez `/api/recover` obraca klucz zarządzania, zachowując klucze graczy. Dawne lobby bez tego pola zachowują reguły lokalnego gospodarza na miejscu 0. Rozszerzenie wiadomości jest opcjonalne; panel wymaga nowego klienta deklarującego obsługę `manager` przy dołączeniu.

`npm run verify:dedicated-host` sprawdza prawdziwy interfejs z dwiema osobnymi przeglądarkowymi tożsamościami i zamkniętym panelem. Dodanie `-- --built` sprawdza gotową paczkę zamiast Vite. Testy `dedicated-host.test.ts` obejmują także restart, prywatność, odmowę administracji przez wejście gościnne i rotację klucza pierwszego gracza.

`cloudflared` jest osobnym procesem podrzędnym. Launcher pobiera przypięte oficjalne wydanie i sprawdza SHA-256, używa jawnego pustego configu i protokołu auto. Wykrywa URL w wyjściu programu, sprawdza `/health` przez publiczny HTTPS i dopiero wtedy ustawia adres zaproszeń; lokalny panel otwiera wcześniej. Zmiana adresu aktualizuje zaproszenia już połączonych gospodarzy. Zamknięcie serwera kończy także proces tunelu. Certyfikaty i ustawienia sieci systemowej pozostają poza launcherem.

Ponieważ domena Quick Tunnel się zmienia, gospodarz może wystawić rozłączonemu gościowi nowy link powrotu do tego samego miejsca. Rotacja zastępuje klucz i zapisuje go przed przekazaniem linku. Gość pozostaje zwykłym graczem. Dane lokalne i binaria nie są wersjonowane.
