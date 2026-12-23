// Wszystkie liczby gry w jednym miejscu. Panele, podpowiedzi i boty czytają je stąd,
// więc opis na ekranie nigdy nie rozjedzie się z tym, co gra naprawdę liczy.
import { BOR, KOSCI, LEGI, POLANA, POPIEL, TOPIEL, TURNIE, WRZOS } from '../mapa/swiat';

/** Długość jednego kroku symulacji w sekundach. */
export const TIK = 0.25;

export type Kierunek = 'zywnosc' | 'rzemioslo' | 'wojna' | 'szlaki';
export type Rodzaj = 'chata' | 'pole' | 'drwal' | 'kamieniolom' | 'mlyn' | 'warsztat' | 'koszary' | 'targ' | 'schody';

export interface OpisBudynku {
  nazwa: string;
  /** Materiały potrzebne do budowy. */
  koszt: number;
  /** Ilu ludzi musi tu pracować, żeby budynek działał w pełni. */
  ludzie: number;
  /** Ile pracy wymaga budowa; jeden wolny mieszkaniec robi 1 na sekundę. */
  praca: number;
  /** Promień zajmowanego miejsca. */
  r: number;
  /** Zasięg działania, jeśli budynek go ma. */
  zasieg?: number;
  /** Tylko dla osady o tym kierunku. */
  kierunek?: Kierunek;
  opis: string;
}

export const BUDYNKI: Record<Rodzaj, OpisBudynku> = {
  chata: { nazwa: 'Chata', koszt: 20, ludzie: 0, praca: 22, r: 2.5, opis: 'Miejsce dla kolejnych mieszkańców.' },
  pole: { nazwa: 'Pole', koszt: 18, ludzie: 3, praca: 16, r: 4, opis: 'Daje żywność, zależnie od ziemi. Niżej niż główny budynek: o 20% więcej, bo spływa tam woda.' },
  drwal: { nazwa: 'Drwal', koszt: 18, ludzie: 2, praca: 20, r: 2.6, zasieg: 14, opis: 'Daje materiały. Potrzebuje drzew w zasięgu.' },
  kamieniolom: { nazwa: 'Kamieniołom', koszt: 35, ludzie: 4, praca: 36, r: 3.3, zasieg: 13, opis: 'Daje dużo materiałów. Musi stać pod skalną ścianą.' },
  mlyn: { nazwa: 'Młyn', koszt: 60, ludzie: 2, praca: 45, r: 2.8, zasieg: 14, kierunek: 'zywnosc', opis: 'Pola w zasięgu dają o 50% więcej. Młyn stojący wyżej niż główny budynek łapie wiatr: o 75%.' },
  warsztat: { nazwa: 'Warsztat', koszt: 60, ludzie: 2, praca: 45, r: 2.9, zasieg: 14, kierunek: 'rzemioslo', opis: 'Drwale i kamieniołomy w zasięgu dają o 50% więcej.' },
  koszary: { nazwa: 'Koszary', koszt: 55, ludzie: 0, praca: 45, r: 3.2, kierunek: 'wojna', opis: 'Miejsce dla 10 wojowników.' },
  schody: { nazwa: 'Schody', koszt: 25, ludzie: 0, praca: 24, r: 1.5, opis: 'Łączą dwa tarasy przy skalnej ścianie. Otwierają nowe miejsce i skracają drogi.' },
  targ: { nazwa: 'Targ', koszt: 60, ludzie: 2, praca: 45, r: 3.4, kierunek: 'szlaki', opis: 'Wozy do innych Twoich osad i obsadzonych lokacji przywożą żywność i materiały.' },
};
export const RODZAJE = Object.keys(BUDYNKI) as Rodzaj[];

/** Produkcja na minutę przy pełnej obsadzie i wydajności 100%. */
export const Z_POLA = 10;
export const Z_DRWALA = 12;
export const Z_KAMIENIOLOMU = 23;
/** Tyle drzew w zasięgu daje drwalowi pełną wydajność. */
export const DRZEW_NA_DRWALA = 12;
/** Najdalej tyle pól od skalnej ściany może stać kamieniołom. */
export const DO_SKALY = 8;
/** Wolny mieszkaniec zbiera chrust: tyle materiałów na minutę. */
export const Z_CHRUSTU = 1;
export const PREMIA_WARSZTATU = 0.5;
/** Wysokość ma znaczenie w obie strony: niżej lepiej rośnie, wyżej lepiej wieje. */
export const PREMIA_MLYNA_WYZEJ = 0.75;
export const PREMIA_POLA_NIZEJ = 0.2;
/** Najdłuższa droga z głównego budynku do pracy. Taras, na który trzeba iść dalej naokoło, wymaga schodów. */
export const DO_PRACY = 62;
/** Budynek stanie na nierównym, jeśli różnica wysokości nie przekracza tego; resztę wyrównuje podmurówka. */
export const SPADEK = 2.2;
/** Jeden mieszkaniec albo wojownik zjada tyle na minutę. */
export const JE = 1;

/** Ile pole i kamieniołom dają w każdym biomie. Drwalowi wystarczą drzewa. */
export const ZIEMIA: Record<number, { pole: number; skala: number }> = {
  [POLANA]: { pole: 1, skala: 0.8 },
  [LEGI]: { pole: 1.3, skala: 0.8 },
  [BOR]: { pole: 0.7, skala: 1 },
  [TOPIEL]: { pole: 0.8, skala: 0.6 },
  [WRZOS]: { pole: 0.8, skala: 1.15 },
  [KOSCI]: { pole: 0.6, skala: 1.35 },
  [POPIEL]: { pole: 0.5, skala: 1.5 },
  [TURNIE]: { pole: 0.4, skala: 1.6 },
};

export interface OpisPoziomu {
  nazwa: string;
  /** Materiały i liczba mieszkańców potrzebne, żeby wejść na ten poziom. */
  koszt: number;
  ludzie: number;
  praca: number;
  /** Miejsce w głównym budynku i w jednej chacie. */
  miejsce: number;
  chata: number;
  /** Jak daleko od środka można budować. */
  teren: number;
}
/** Poziomy osady; indeks 0 to obóz. */
export const POZIOMY_OSADY: OpisPoziomu[] = [
  { nazwa: 'Obóz', koszt: 0, ludzie: 0, praca: 0, miejsce: 10, chata: 4, teren: 25 },
  { nazwa: 'Osada', koszt: 60, ludzie: 14, praca: 45, miejsce: 14, chata: 6, teren: 29 },
  { nazwa: 'Gród', koszt: 240, ludzie: 34, praca: 130, miejsce: 20, chata: 8, teren: 33 },
];

export interface OpisKierunku {
  nazwa: string;
  /** Nazwa głównego budynku na poziomie 2 i 3. */
  dwor: [string, string];
  skrot: string;
  /** Co daje sam kierunek na poziomie 2 i 3. */
  daje: [string, string];
  budynek: Rodzaj;
}
export const KIERUNKI: Record<Kierunek, OpisKierunku> = {
  zywnosc: { nazwa: 'Żywność', dwor: ['Dwór', 'Wielki dwór'], skrot: 'Szybko rośnie i oswaja stada.', daje: ['Nowy mieszkaniec przybywa o 30% szybciej. Tylko stąd oswoisz tury i konie', 'Nowy mieszkaniec przybywa o 50% szybciej. Tylko stąd oswoisz tury i konie'], budynek: 'mlyn' },
  rzemioslo: { nazwa: 'Rzemiosło', dwor: ['Kuźnica', 'Wielka kuźnica'], skrot: 'Buduje i odbudowuje taniej.', daje: ['Budynki, ulepszenia i odbudowa lokacji tańsze o 25%, a odbudowa 2 razy szybsza', 'Budynki, ulepszenia i odbudowa lokacji tańsze o 40%, a odbudowa 2 razy szybsza'], budynek: 'warsztat' },
  wojna: { nazwa: 'Wojna', dwor: ['Warownia', 'Twierdza'], skrot: 'Ma wojowników, żeby trzymać lokacje.', daje: ['Wojownicy o połowę tańsi', 'Wojownicy o połowę tańsi i szkoleni 2 razy szybciej'], budynek: 'koszary' },
  szlaki: { nazwa: 'Szlaki', dwor: ['Zajazd', 'Wielki zajazd'], skrot: 'Zarabia na osadach i lokacjach.', daje: ['Osadnicy wysłani stąd kosztują o 25% mniej', 'Osadnicy wysłani stąd kosztują o 40% mniej'], budynek: 'targ' },
};
export const KIERUNKOW = Object.keys(KIERUNKI) as Kierunek[];
/** Mnożniki z tabeli powyżej: poziom 2, poziom 3. */
export const TEMPO_ZYWNOSCI = [0.7, 0.5];
export const ZNIZKA_RZEMIOSLA = [0.75, 0.6];
export const ZNIZKA_SZLAKOW = [0.75, 0.6];

/** Co ile sekund przybywa mieszkaniec, gdy jest jedzenie i wolne miejsce. */
export const PRZYROST = 9;
/** Tyle żywności zużywa każdy nowy mieszkaniec, zanim zacznie pracować. */
export const NA_NOWEGO = 3;
/** Każda osada ponad pierwszą spowalnia przyrost we wszystkich o tyle. */
export const WOLNIEJ_NA_OSADE = 0.25;
/** Gdy brakuje jedzenia, co tyle sekund ktoś odchodzi. Mniej niż tylu nie zostaje. */
export const ODCHODZI = 8;
export const NAJMNIEJ_LUDZI = 4;

export const WOJOWNIK = { koszt: 8, praca: 8 };
/** Straż, na którą stać każdą osadę od poziomu 2, i miejsce w jednych koszarach. */
export const STRAZ = 3;
export const W_KOSZARACH = 10;

/** Jeden szlak targu, na minutę; więcej, gdy osady leżą w różnych biomach. */
export const ZE_SZLAKU = 6;
export const INNY_BIOM = 1.5;
/** Ile szlaków obsłuży jeden targ na poziomie 2 i 3. */
export const SZLAKOW = [2, 4];

/** Koszt kolejnej osady, gdy gracz ma ich już `ile`. */
export const kosztOsadnikow = (ile: number) => ({ ludzie: 8 + 4 * (ile - 1), material: 60 + 50 * (ile - 1), zywnosc: 40 + 30 * (ile - 1) });
/** Tylu mieszkańców musi zostać w osadzie, z której wychodzą osadnicy. */
export const ZOSTAJE = 6;
/** Do tej długości drogi osadnicy idą sami; dalej na każde `CO_ILE` potrzebny jest wojownik. */
export const BEZ_ESKORTY = 115;
export const CO_ILE = 25;
/** Najmniejszy odstęp od innej osady: własnej i cudzej. */
export const ODSTEP = 46;
export const ODSTEP_OBCY = 80;
export const PREDKOSC = 3.4;

export const NA_START = { ludzie: 8, zywnosc: 60, material: 110 };
/** Zwrot materiałów za rozebrany budynek. */
export const ZWROT = 0.5;

// ───────── Lokacje, skarby i stada ─────────
/** Skarb biomu masz albo nie masz: drugie takie samo źródło nic nie dodaje. */
export type Skarb = 'woly' | 'konie' | 'smola' | 'popiol' | 'wapno' | 'zelazo' | 'ziola';
export const SKARBY: Record<Skarb, { nazwa: string; daje: string }> = {
  woly: { nazwa: 'Woły', daje: 'Na każdym polu wystarczą 2 osoby zamiast 3' },
  konie: { nazwa: 'Konie', daje: 'Ludzie poza osadami poruszają się dwa razy szybciej i nie potrzebują eskorty' },
  smola: { nazwa: 'Smoła', daje: 'Wszystko buduje się trzy razy szybciej, także na mokrym i na stromym' },
  popiol: { nazwa: 'Popiół', daje: 'Każde pole rodzi jak na najlepszej ziemi: 130%' },
  wapno: { nazwa: 'Wapno', daje: 'Każda chata mieści o 2 osoby więcej' },
  zelazo: { nazwa: 'Żelazo', daje: 'Drwal i kamieniołom potrzebują o 1 osobę mniej' },
  ziola: { nazwa: 'Zioła', daje: 'Ludzie poza osadami nie jedzą z Twoich zapasów' },
};
export const SKARBOW = Object.keys(SKARBY) as Skarb[];
export const LUDZI_Z_WOLAMI = 2;
export const SZYBCIEJ_KONNO = 2;
export const SZYBCIEJ_ZE_SMOLA = 3;
export const SPADEK_ZE_SMOLA = 3.6;
/** Tak głęboka woda nie przeszkadza, gdy budynek stoi na smołowanych palach. */
export const WODA_ZE_SMOLA = 0.8;
export const ZIEMIA_Z_POPIOLEM = 1.3;
export const MIEJSC_Z_WAPNEM = 2;

/** To, co wyprawa przynosi do osady. */
export interface Lup { zywnosc?: number; material?: number; ludzie?: number }
export type TypLokacji =
  | 'woz' | 'spizarnia' | 'tulacze' | 'zbrojownia'
  | 'smolarnia' | 'popielarnia' | 'wapiennik' | 'kopalnia' | 'zielarka' | 'straznica'
  | 'sarny' | 'tury' | 'tabun';
export interface OpisLokacji {
  nazwa: string;
  /** Znalezisko daje coś raz. Ruinę się odbudowuje i obsadza. Na stado się poluje, a część stad da się oswoić. */
  rodzaj: 'znalezisko' | 'ruina' | 'stado';
  opis: string;
  r: number;
  /** Ilu mieszkańców idzie; w ruinie i przy oswojonym stadzie zostają jako załoga. */
  ludzie: number;
  /** Ilu wojowników musi stać w załodze. */
  wojownicy?: number;
  /** Ile sekund zajmuje szukanie albo ile pracy wymaga odbudowa. */
  praca: number;
  /** Materiały na odbudowę albo zagrodę. */
  koszt?: number;
  skarb?: Skarb;
  lup?: Lup;
}
export const LOKACJE: Record<TypLokacji, OpisLokacji> = {
  woz: { nazwa: 'Porzucony wóz', rodzaj: 'znalezisko', opis: 'Złamane koło i skrzynie, których nikt nie zabrał.', r: 2.6, ludzie: 2, praca: 14, lup: { material: 60 } },
  spizarnia: { nazwa: 'Zapomniana ziemianka', rodzaj: 'znalezisko', opis: 'Ktoś schował tu zapasy na zimę.', r: 2.6, ludzie: 2, praca: 14, lup: { zywnosc: 60 } },
  tulacze: { nazwa: 'Obóz tułaczy', rodzaj: 'znalezisko', opis: 'Trzy osoby bez dachu nad głową. Dołączą do osady, która po nie przyjdzie.', r: 2.8, ludzie: 1, praca: 10, lup: { ludzie: 3 } },
  zbrojownia: { nazwa: 'Stara zbrojownia', rodzaj: 'znalezisko', opis: 'Wejście pod ziemię, a za nim broń. Kto po nią pójdzie, wraca jako wojownik.', r: 2.8, ludzie: 3, praca: 18 },
  smolarnia: { nazwa: 'Smolarnia', rodzaj: 'ruina', opis: 'Gliniany piec, w którym wytapiano smołę.', r: 4.6, ludzie: 3, praca: 120, koszt: 90, skarb: 'smola' },
  popielarnia: { nazwa: 'Popielarnia', rodzaj: 'ruina', opis: 'Doły i piece do wypalania popiołu, który użyźnia ziemię.', r: 4.6, ludzie: 3, praca: 120, koszt: 90, skarb: 'popiol' },
  wapiennik: { nazwa: 'Wapiennik', rodzaj: 'ruina', opis: 'Kamienny piec do wypalania wapna z tutejszej skały.', r: 4.6, ludzie: 3, praca: 120, koszt: 90, skarb: 'wapno' },
  kopalnia: { nazwa: 'Kopalnia żelaza', rodzaj: 'ruina', opis: 'Zawalona sztolnia. Na mapie jest tylko jedna.', r: 4.8, ludzie: 4, praca: 180, koszt: 130, skarb: 'zelazo' },
  zielarka: { nazwa: 'Chata zielarki', rodzaj: 'ruina', opis: 'Chata na palach, wokół rosną zioła. Na mapie jest tylko jedna.', r: 4.6, ludzie: 2, praca: 120, koszt: 90, skarb: 'ziola' },
  straznica: { nazwa: 'Strażnica', rodzaj: 'ruina', opis: 'W jej zasięgu Twoi ludzie chodzą bez eskorty, a rywal niczego nie zajmie ani nie założy. Im wyżej stoi, tym dalej sięga.', r: 4.4, ludzie: 0, wojownicy: 2, praca: 90, koszt: 100 },
  sarny: { nazwa: 'Sarny', rodzaj: 'stado', opis: 'Płochliwe, nie da się ich oswoić.', r: 6, ludzie: 3, praca: 16 },
  tury: { nazwa: 'Tury', rodzaj: 'stado', opis: 'Dzikie bydło. Oswojone ciągnie pług.', r: 5, ludzie: 3, praca: 90, koszt: 60, skarb: 'woly' },
  tabun: { nazwa: 'Dzikie konie', rodzaj: 'stado', opis: 'Oswojone niosą ludzi przez całą mapę.', r: 5, ludzie: 3, praca: 90, koszt: 60, skarb: 'konie' },
};
/** Stada oswaja się tylko z osady o tym kierunku; polować może każdy. */
export const OSWAJA: Kierunek = 'zywnosc';
/** Rzemieślnicy odbudowują szybciej, a zniżkę na materiały mają taką samą jak w osadzie. */
export const SZYBCIEJ_RZEMIOSLO = 2;

/** Polowanie: ile osób idzie, jak długo podchodzą zwierzę i ile z niego żywności. */
export const LOWCOW = 3;
export const PODCHODY = 16;
export const ZE_ZWIERZECIA = 32;
/** Stado liczy najwyżej tyle sztuk. Dopóki zostaną co najmniej dwie, przybywa w nim jedna co tyle sekund. */
export const STADO = 6;
export const ODRADZA = 100;
/** Zasięg strażnicy na najniższym tarasie i dodatek za każdy poziom wyżej. */
export const WIDZI = 26;
export const WIDZI_WYZEJ = 8;
/** Jeden szlak targu do obsadzonej lokacji, na minutę. */
export const ZE_SZLAKU_LOKACJI = 6;
