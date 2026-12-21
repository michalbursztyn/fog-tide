# Wydajność — zasady kolejnych zmian

Czytaj przed zmianą kodu gry: symulacji, renderera, rozkazów, sieci lub UI.
To zasady ochrony działającej gry.

## Zachowaj ukończony etap A

Etap A (`09f65ba`) usuwa duże odmalowania mapy. Kontrola historii wymaga tej bazy,
a `protectedFeatures` pilnuje obecności modułów i testów. To ochrona przed starą
bazą lub przypadkowym usunięciem, nie dowód wydajności każdej przyszłej zmiany.

- `WorldLayers`, `redrawQueue`, `townChanges`, `townInfluence`: małe zadania
  odmalowania, łączenie powtórzeń i pierwszeństwo kadru. Budżet jest sprawdzany
  między zadaniami; pojedyncze drogie zadanie nadal może go przekroczyć.
- Sama wysokość terenu, HP lub rozkaz nie mogą odmalowywać wszystkich osad.
  Nowy poziom, właściciel, budowla czy mur muszą jednak unieważnić właściwy obraz.
- Zachowaj pamięć geometrii dróg, ponowne użycie rekwizytów, kolejność rysowania
  i lokalne przesyłanie pikseli na GPU. Większy budynek wymaga poprawnego obszaru
  wpływu, także przy brzegu mapy. Nie zmieniaj oprawy przy okazji optymalizacji.
- Nowo odkryty teren odsłaniaj po ukończeniu jego obrazu. Zmiana świata musi
  wyczyścić stare zadania i pamięć. `flushRedraws()` służy kontrolom, nie każdej klatce.

Dokładne pomiary i ograniczenia: raport A.
Etap A sam nie naprawia planowania ani wszystkich lagów.

## Zachowaj ukończony etap B

Wymagana historia obejmuje `f8d0f2d`; poprzednich przodków nie usunięto.

- `navigation` i `army-orders`: wspólne pola kosztu/korytarze dla rzeczywistych
  klas przechodzenia; oddzielne końce szyku, bramy, narożniki, mgła i kruszenie murów.
  Rozproszone, odcięte grupy mają własne podejścia. Trasy mogą różnić się od dawnego A*.
- `server/army-planner`: porcje po 256 operacji wyszukiwania, docelowo około 2 ms
  między obiegami. To granica sprawdzana między porcjami, nie twardy limit czasu
  pojedynczej inicjalizacji/JIT/GC. Wyniki zatwierdzaj na jawnej granicy obiegu hosta
  między krokami symulacji; zachowaj kontrolę nowego rozkazu, pozycji i przeszkód.
- Nowy zamiar zastępuje pracę tylko wskazanych jednostek. Do ukończenia planu
  zachowaj dotychczasowy marsz, aby częste kliknięcia nie głodziły ruchu.
  Stop ma działać od razu. Gotowości trasy nie zastępuje szybki ACK.
- `armySaveState` zapisuje oczekujący nowy cel bez starej trasy; wznowienie odbudowuje
  plan bez zmiany formatu zapisu. Kopia do zapisu nie zmienia bieżącego marszu.
- Klient wysyła rozkaz przed lokalną prognozą. Prognoza ma ograniczoną pracę
  niezależnie od długości pełnej trasy; semantyka i progi `OwnedMotion` pozostają bez zmian.

Próby, ograniczenia i porównanie dwóch wariantów: raport B.
Odbiór na odległych urządzeniach pozostaje osobnym sprawdzeniem.

## Zachowaj ukończony etap C

Wymagana historia obejmuje `5dff2c3`, zachowując wszystkich poprzednich przodków.

- `streams: 2` jest opcjonalną zdolnością klienta, nie zmianą reguł ani zapisu.
  Bez negocjacji zachowaj dawny JSON/gzip. Nowy klient musi też odczytać dawny serwer.
- Stan i ruch mają osobne uporządkowane kolejki kompresji i odbioru. Wyłącznie
  krótkie `result`, `pong`, `error` mogą je wyprzedzić. TCP nie pozwala wyprzedzić
  bajtów już wysłanych. Nie pomijaj patchy ani przyrostowych tras.
- Każdy ruch wskazuje migawkę `base`, a patch wskazuje `baseRevision`.
  Ruch wyprzedzający migawkę czeka w ograniczonej pamięci; stary nie ożywia jednostek.
  Brak podstawy, przepełnienie lub błąd dekodera wymaga świeżego świata/powrotu.
- Binarny ruch zachowuje dokładnie istniejącą publiczną precyzję, identyfikatory,
  sekwencje i zegary. Dla danych poza jego zakresem użyj JSON, nie dodatkowego zaokrąglania.
  Podczas częstych zmian rozkazu wysyłaj sekundę dokładnej trasy; odświeżaj ją przed
  wygaśnięciem i wracaj do 2,4 s po uspokojeniu wejścia. Progi `OwnedMotion` są bez zmian.
- Dekompresja i parsowanie dużych wiadomości pracują w module-workerze. Awaria
  uruchomienia ma tryb zgodności; awaria po przekazaniu bufora nie może zgubić aktualizacji.
  Zamknięcie połączenia kończy worker i uniemożliwia zaległe mutacje świata.
- Mała edycja HP, rozkazu lub zasobów nie zastępuje całego obiektu. Zachowaj jego
  tożsamość; zmiany składu i geometrii/właściciela fortyfikacji przebudowują indeks.
  Starszy patch nie cofa położeń używanych do zaznaczania ani nie przywraca zmarłych.
- `measure:perf:wire` domyślnie sprawdza nowe strumienie, grupę 125 i rozkazy co 100 ms.
  `--streams=1` zachowuje kontrolę dawnej ścieżki; `--interval`, `--group`, `--seconds`,
  `--cases`, `--root` muszą być podane jawnie przy porównaniu. Wynik obejmuje także
  zgodność prywatnych widoków po opróżnieniu łącza i rzeczywisty powrót klienta.
  `jsonTextUnits` nie obejmuje binarnego ruchu; bajty na łączu opisuje operator TCP.

Metoda, poprawa i nadal przeciążone 32 KB/s: raport C.

## Zachowaj diagnostykę etapu D

Wymagana historia obejmuje `c6c45ba` oprócz wszystkich poprzednich przodków.

- `diagnostic-stats`, `net/diagnostics`, `server/diagnostics`: stałe histogramy,
  32 skoki klienta, 12 skoków hosta, do 512 rozkazów klienta /128 planów serwera.
  Nie zastępuj tego nieograniczonym logiem każdego kliknięcia. Histogramy nie sortują
  próbek w każdej klatce; percentyle w eksporcie są górnymi granicami przedziałów.
- Zdarzenie wejścia → wysłanie pochodzi z ograniczonego zakresu konkretnego gestu
  mapy/klawiatury/UI. Programowy rozkaz bez gestu ma tylko przygotowanie → wysłanie.
  Nowa interakcja powinna przechodzić przez ten sam pomiar, bez opóźniania wysyłki.
- ACK, pierwszy odebrany plan i pierwszy widoczny ruch to różne chwile. Serwer
  mierzy przyjęcie → publikacja pierwszej/całej grupy; to obejmuje zatwierdzenie,
  kadencję wysyłki i ewentualne oczekiwanie na bufor. Nie nazywaj tego samym CPU planera.
- Szybkie zastąpienie rozkazu nie jest awarią planowania. Zachowaj liczniki zastąpień,
  wygaśnięć, odrzuceń oraz kodów przyczyn. Powrót nie może kojarzyć starego `seq` z nowym.
- Widoczne klatki są mierzone automatycznie bez F8. Ukrycie/powrót karty zeruje
  poprzedni czas; nie wpisuj wielominutowego uśpienia jako laga walki. Aktualizacja
  sceny nie obejmuje całego GPU; odstęp klatek też nie wskazuje sam przyczyny.
- `diagnostics: 1` to opcjonalna zdolność. Wyłącznie własne liczniki i zagregowane
  czasy hosta; żadnych kluczy, celów, ID ani położeń cudzych jednostek. Dane nie
  trafiają do zapisu ani na publiczny endpoint. Parser klienta kopiuje allowlistę.
- Próbka co 5 s jest best effort: pomiń ją przy buforze ≥64 KiB. Ręczne odświeżenie
  najwyżej raz na 2 s; „Kopiuj” czeka maks. 500 ms i podaje wiek ostatniej próbki.
  Nie odejmuj zegarów dwóch komputerów. Nie wyprowadzaj opóźnienia samego internetu
  z czasu dekodowania/odpowiedzi lub interwału ruchu.

Raport D opisuje testy, narzut
i granicę dowodów. Realny mecz dwóch odległych ludzi pozostaje odbiorem użytkownika.

## Obciążenie i poprawność

- Klikanie rozkazów co **100–150 ms** podczas walki jest normalne. Sprawdź zmianę
  celu, podział i ponowne zaznaczenie armii oraz rozkazy przy murach. Pojedyncze
  rozkazy dla kilku jednostek nie potwierdzają działania dużej bitwy.
- Punkt odniesienia z realnej partii ma 1237 budowli, 170 jednostek świata,
  w tym 125 jednostek gospodarza. Rozbudowę badaj też przy większej armii;
  wielkość i częstotliwość rozkazów wpisz do wyniku. Nie zmniejszaj armii, aby ukryć koszt.
- Zachowaj autorytatywny serwer, prywatne widoki i `OwnedMotion`: jeden właściciel
  pozycji wizualnej. Nie przyspieszaj ruchu teleportami, nieograniczonym przewidywaniem
  ani pomijaniem walidacji. Nowa jednostka ma działać także w sieci i po ponownym połączeniu.
- Nowy system nie powinien skanować całego świata osobno dla każdej jednostki
  i każdego kliknięcia. Sprawdź indeksy przestrzenne, pamięć wyników, unieważnianie,
  alokacje i rozłożenie pracy. Zachowaj kolejność oraz wynik symulacji przy czystym refaktorze.

## Jak wykazać poprawę i uniknąć pozornych wyników

1. Ustal dokładną bazę, stan, sprzęt, liczbę jednostek i budowli, trasę połączenia
   oraz serię rozkazów. Porównuj równoważne warunki. Odróżniaj lokalną parę klientów,
   emulację internetu, publiczny tunel i prawdziwą grę na dwóch komputerach.
2. Oddziel koszt symulacji, planowania serwera, lokalnej obsługi kliknięcia przed wysłaniem,
   projekcji widoku, kompresji/kolejek, transmisji i renderowania/UI. Dobry ping
   nie wyklucza blokady przed wysłaniem. Czas oczekiwania na gzip nie jest samym czasem CPU.
3. Podawaj p95/p99, maksimum, długie zadania i wiek/kolejkę rozkazów tam, gdzie
   są mierzone. Średni FPS ani średni RTT nie wystarczą. Jeśli blokada ogranicza
   liczbę wygenerowanych kliknięć, zaznacz to; nie porównuj ich jak identycznego ruchu.
4. Mierz w prawdziwej przeglądarce. Wynik Canvas lub atrap Phaser nie zastępuje
   końcowego renderera i GPU. Nie obiecuj tych samych milisekund na każdym sprzęcie.
5. Dodając koszt w częstej ścieżce, dodaj lub rozszerz scenariusz odtwarzający
   obciążenie. Testuj zachowanie i granice pracy; unikaj kruchych progów czasu
   zależnych od komputera. Zachowaj raport sprzed zmiany, a nowy wynik datuj.

## Dobierz kontrolę do zmiany

- Mapa i odmalowania: `npm run check:area -- performance` oraz
  `npm run verify:layers -- --base=<dokładna-baza> --out=test-results/<nowy-katalog>`.
  Opcjonalne `--state=<plik>` przyjmuje przygotowany prywatny widok do porównania
  obrazu; nie zastępuje walidacji sieci ani dowodu zdalnej gry. Sprawdź także widok
  normalnego świata i pracowni, jeśli zmiana ich dotyczy.
- Symulacja bez zmiany reguł: `npm run verify:simulation-parity -- --base=<dokładna-baza>`.
- Planowanie: `npm run measure:army-orders -- --state=<prywatny-zapis> --out=test-results/<nowy-plik>.json`.
  `--size=250` / `--size=500` powiększa zaznaczoną armię w odizolowanej kopii.
  To porównanie CPU z synchroniczną ścieżką referencyjną; nie mierzy internetu ani FPS.
- Sieć lub ruch: prawdziwy serwer i dwa klienty, częste rozkazy, przeszkody,
  prywatność, rozłączenie/powrót i końcowe pozycje na ekranie. Parametry pomiarów
  dobieraj do zmiany; historyczne domyślne bazy nie są bieżącą grą.
- Ciężkie pomiary uruchamiaj osobno od testów z progami czasowymi, aby nie obciążały się nawzajem.

Raporty ludzi: lokalne `data/playtests/`. Surowe sesje: `data/sessions/`.
Żaden z tych katalogów nie trafia do Git ani do publicznego katalogu gry.
