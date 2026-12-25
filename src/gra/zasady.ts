// Wszystkie liczby gry w jednym miejscu. Panele, podpowiedzi i boty czytają je stąd,
// więc opis na ekranie nigdy nie rozjedzie się z tym, co gra naprawdę liczy.
import { BOR, KOSCI, LEGI, POLANA, POPIEL, TOPIEL, TURNIE, WRZOS } from '../mapa/swiat';

/** Długość jednego kroku symulacji w sekundach. */
export const TIK = 0.25;

export type Kierunek = 'zywnosc' | 'rzemioslo' | 'wojna' | 'szlaki';
/** Odnoga kierunku, wybierana przy przejściu na najwyższy poziom. Każda dodaje coś, czego nie umie nikt inny. */
export type Odnoga = 'rybacy' | 'hodowcy' | 'kopacze' | 'ciesle' | 'pogromcy' | 'twierdza' | 'kupcy' | 'latarnicy';
export type Rodzaj = 'chata' | 'pole' | 'drwal' | 'kamieniolom' | 'mlyn' | 'warsztat' | 'koszary' | 'targ' | 'schody' | 'wieza' | 'przystan' | 'studnia' | 'spichlerz' | 'karczma'
  | 'browar' | 'psiarnia' | 'cegielnia' | 'platnerz' | 'kuchnia' | 'plac' | 'jarmark' | 'gosciniec' | 'most'
  | 'zagroda' | 'szyb' | 'smolarnia' | 'klatki' | 'trebusz' | 'kantor' | 'wrota';

export interface OpisBudynku {
  nazwa: string;
  /** Materiały potrzebne do budowy. */
  koszt: number;
  /** Ilu ludzi musi tu pracować, żeby budynek działał w pełni. */
  ludzie: number;
  /** Ile pracy wymaga budowa; jeden wolny mieszkaniec robi 1 na sekundę. */
  praca: number;
  /** Z grubsza promień budynku: do zaznaczania i sprzątania trawy. */
  r: number;
  /** Połowa długości i połowa szerokości zajmowanego miejsca; dokładnie tyle nie może zająć nic innego. */
  bok: readonly [number, number];
  /** Zasięg działania, jeśli budynek go ma. */
  zasieg?: number;
  /** Tylko dla osady o tym kierunku. */
  kierunek?: Kierunek;
  /** Tylko dla osady o tej odnodze. */
  odnoga?: Odnoga;
  /** Dopiero wtedy, gdy na głównym budynku osady wisi to trofeum. */
  trofeum?: Gablota;
  /** W osadzie wystarczy jeden: następny nic by nie dodał, więc nie da się go postawić. */
  jeden?: boolean;
  /** Kamień i woda: ogień się tego nie ima. */
  niepalny?: boolean;
  opis: string;
}

// ───────── Pory roku ─────────
export type Pora = 'wiosna' | 'lato' | 'jesien' | 'zima';
/** Kolejność pór; partia zaczyna się pierwszą z nich. */
export const PORY: Pora[] = ['wiosna', 'lato', 'jesien', 'zima'];
/** Ile sekund trwa każda pora i na ile przed końcem gra zapowiada następną. */
export const ROK = { pora: 240, zapowiedz: 45 };
/** Ile razy więcej niż zwykle dają pola: żniwa oddają to, czego zabraknie zimą. */
export const PLON: Record<Pora, number> = { wiosna: 1, lato: 1, jesien: 2, zima: 0 };
/** Boty odkładają na zimę tyle razy więcej, niż wychodzi z rachunku, bo przez ten czas ludzi jeszcze przybędzie. */
export const ZAPAS_NA_ZIME = 1.3;
/** Latem wszystko jest suche: tyle razy szybciej podkłada się ogień i tyle razy dalej przeskakuje. */
export const SUSZA = { szybciej: 2, dalej: 2 };
/** Kogo kryje jesienna mgła, tego widać dopiero z tylu metrów. */
export const OPARY = { zdradza: 14 };
/** Wiosenna woda: jaką część brodów zalewa i jak szeroko. */
export const POWODZ = { brodow: 0.5, promien: 8 };
/** Od tej głębokości bród po wiosennych roztopach jest nie do przejścia. */
export const GLEBOKO_W_BRODZIE = 0.02;

// ───────── Ogień, zapasy i goście ─────────
/** Kto podpala, jak długo się pali i jak szybko gasną pożary. */
export const OGIEN = {
  /** Tyle osobosekund trwa podłożenie ognia, czyli ośmiu ludziom dwie sekundy. Katapulta robi za sześciu. */ podklada: 16, katapulta: 6,
  /** Z tylu metrów się podkłada i tak daleko oddział sam przechodzi do następnego celu. */ siega: 3.4, dalej: 13,
  /** Tyle sekund ogień rośnie, a potem tyle sekund pole albo budynek płonie do cna. */ rosnie: 12, pole: 40, budynek: 75,
  /** Gdy tyle spłonie, ogień przeskakuje na wszystko palne, co stoi najwyżej o tyle metrów dalej. */ przeskakuje: 0.5, przeskok: 2.2,
  /** Przy jednym pożarze jest miejsce dla tylu ludzi, dobiegają po tylu sekundach, a jeden gasiłby największy ogień tyle sekund. */ gasi: 6, dobiega: 4, gasnie: 60,
  /** Przy studni gasi się tyle razy szybciej. Gdy wróg jest tak blisko, nikt nie wychodzi gasić ani odbudowywać. */ studnia: 3, wrog: 12,
  /** To, co spłonęło, stawia się bez materiałów, ale wymaga tyle razy więcej pracy niż nowe i mieszczą się przy tym tylko dwie osoby. */ odbudowa: 3, naraz: 2,
  /** Co podpalacze zabierają ze sobą: żywność z pola i taką część ceny budynku. */ zPola: 15, zBudynku: 0.4,
  /** Tyle budynków podpala boss, który splądrował osadę. */ boss: 4,
};
/** Spichlerz: jaka część strat w zapasach zostaje i o ile więcej dają pola osady. */
export const SPICHLERZ = { traci: 0.5, pola: 0.1 };
/** Karczma: ile czeka się na nowego mieszkańca w porównaniu ze zwykłym tempem i co ile sekund ktoś opowiada o nieznanym miejscu. */
export const KARCZMA = { czeka: 0.85, plotka: 180 };
/** Studnia pilnuje wszystkiego, co stoi w tylu metrach od niej. */
export const STUDNIA_SIEGA = 16;

// ───────── Trofea osad ─────────
/** Trzy miejsca na głównym budynku każdej osady: na skarb z ruin albo stad, na głowę bestii i na znak czynu. */
export type Gablota = 'skarb' | 'bestia' | 'czyn';
export const GABLOTY: Gablota[] = ['skarb', 'bestia', 'czyn'];
/** Kto niesie trofeum, idzie trochę wolniej. Podnosi je ten, kto podejdzie na tyle metrów. */
export const TROFEUM = { wolniej: 0.85, siega: 2.6 };
/** Browar: co ile sekund ściąga jedną osobę, ile żywności to kosztuje i ile zapasów zostawia w spokoju. */
export const BROWAR = { co: 15, zywnosc: 10, zapas: 60 };
/** Cegielnia: jaka część ceny budynków, ulepszeń i murów zostaje we wszystkich osadach gracza. */
export const CEGLY = 0.88;
/** Dachówki z cegielni: tyle razy dłużej podkłada się ogień pod dom w jej osadzie. Ogień na taki dom też nie przeskoczy. */
export const DACHOWKI = 2;
/** Kuchnia polowa: jaką część porcji zjada wojsko poza osadami i ile razy szybciej goją mu się tam rany. */
export const KUCHNIA = { je: 0.6, leczy: 3 };
/** Jarmark: co ile sekund są nowe oferty i ile ich jest do wyboru. */
export const JARMARK = { co: 90, naraz: 3 };
/** Za co i co można dostać na jarmarku. Materiały i żywność w dobrej cenie, ludzie i najemnicy, którzy szukają miejsca. */
export type Oferta = 'zboze' | 'budulec' | 'wedrowcy' | 'najemnicy' | 'osadnicze';
export const OFERTY: Record<Oferta, { nazwa: string; placi: { material?: number; zywnosc?: number }; daje: { material?: number; zywnosc?: number; ludzie?: number; wojownik?: number } }> = {
  zboze: { nazwa: 'Wozy zboża', placi: { material: 60 }, daje: { zywnosc: 100 } },
  budulec: { nazwa: 'Bale i cegły', placi: { zywnosc: 60 }, daje: { material: 100 } },
  wedrowcy: { nazwa: 'Wędrowni rzemieślnicy', placi: { zywnosc: 40 }, daje: { ludzie: 4 } },
  najemnicy: { nazwa: 'Straż karawany', placi: { material: 30, zywnosc: 30 }, daje: { wojownik: 4 } },
  osadnicze: { nazwa: 'Skrzynie po kupcu', placi: {}, daje: { material: 25, zywnosc: 25 } },
};
export const OFERT = Object.keys(OFERTY) as Oferta[];
/** Psiarnia: ile ma psów, z ilu metrów wyczują obcego i co ile sekund wychowa następnego. */
export const PSIARNIA = { psow: 4, siega: 26, co: 20 };
/** Płatnerz: ile materiałów kosztuje zbroja, co ile sekund jest gotowa i ile razy więcej wytrzyma ten, kto ją nosi. */
export const PLATNERZ = { koszt: 4, co: 2, zycie: 1.25 };
/** Weteranem zostaje ten, kto przeżył bitwę, w której padło co najmniej tylu wrogów. Bije tyle razy mocniej. */
export const WETERAN = { padlo: 5, atak: 1.15 };
/** Znak oddziału: po ilu takich bitwach może go dostać, co ile sekund postoju jeden nowy uczy się od starych i ile oddziałów gracza naraz może nosić znak. */
export const ZNAKI = { bitew: 2, uczy: 8, ile: 6 };
/** Gościniec: ile razy szybciej idzie wojsko po szlakach z tej osady i jak szeroki jest bruk. */
export const GOSCINIEC = { szybciej: 1.35, bok: 2.6 };
/** Dożynki: z ilu pól musi być łan, co ile sekund się zaczynają, ile trwają i ile razy więcej robi wtedy każdy w osadzie. */
export const DOZYNKI = { lan: 6, co: 150, trwa: 60, razy: 1.5 };
/** Strzelcy na murze: o ile metrów dalej sięgają i ile razy mocniej biją. */
export const NA_MURZE = { dalej: 4, mocniej: 1.15 };
/** Proporzec: ilu wrogów musi paść w bitwie, w ilu metrach od niego bije się mocniej, ile razy i po ilu sekundach szyją nowy. */
export const PROPORZEC = { padlo: 6, siega: 14, razy: 1.15, nowy: 90 };
/** Most: przez ile krain muszą iść szlaki, ile żywności i materiałów na minutę dokłada szlak, który nim jedzie, i jak szeroka może być rzeka. */
export const MOST = { krain: 3, myto: 4, najdluzszy: 17, odOsady: 150 };

// ───────── Budynki odnóg ─────────
/** Zagroda: co ile sekund dorasta w niej tur bojowy, a co ile na otwartej ziemi. */
export const ZAGRODA = { co: 90, pastwisko: 60 };
/** Szyb: jaką część zwykłego czasu czeka się na znalezisko i które z kolei jest skarbem. */
export const SZYB = { czeka: 0.7, skarb: 3 };
/** Smolarnia: ile razy szybciej podpalają katapulty, ile razy dłużej gasi się po nich pożar i za ilu ludzi podpala katapulta, która szturmuje mur. */
export const SMOLARNIA = { razy: 2, gasnie: 2, szturm: 1 };
/** Klatki: jaką część zwykłej ceny kosztują tu oswojone bestie. */
export const KLATKI = { cena: 0.75 };
/** Trebusz: co ile sekund rzuca, ile sekund głaz leci w mur, ile materiałów kosztuje rzut, ile zabiera murowi i jak daleko sięga. Oblegających razi z bliższa, za darmo i wszystkich, którzy stoją obok siebie. */
export const TREBUSZ = { co: 12, lot: 2, koszt: 5, mur: 60, siega: 130, obrona: 45, sila: 3, odlamki: 3, zBliska: 9 };
/** Mur pod ostrzałem naprawia się dopiero po tylu sekundach spokoju. */
export const POD_OSTRZALEM = 20;
/** Kupcy: po tylu sekundach stawi się następna najemna kompania. */
export const KOMPANIA_CO = 40;
/** Kantor: jaką część zwykłego czasu czeka się na następną kompanię. */
export const KANTOR = { czeka: 0.5 };
/** Wrota we mgle: jak daleko od osady i jak blisko niej mogą stać; tylu metrów drogi musi oszczędzić przejście, żeby ktoś z niego skorzystał. */
export const WROTA = { odOsady: 280, najblizej: 70, zysk: 40 };

/** O ile więcej dają pola przy młynie, pola przy młynie na wzniesieniu, a o ile drwale i kamieniołomy przy warsztacie. */
export const PREMIA_MLYNA = 0.75;
export const PREMIA_MLYNA_WYZEJ = 1;
export const PREMIA_WARSZTATU = 0.75;

export const BUDYNKI: Record<Rodzaj, OpisBudynku> = {
  chata: { nazwa: 'Chata', koszt: 20, ludzie: 0, praca: 22, r: 2.5, bok: [2.3, 2.3], opis: 'Miejsce dla kolejnych mieszkańców.' },
  pole: { nazwa: 'Pole', koszt: 18, ludzie: 3, praca: 16, r: 4, bok: [3.4, 2.6], opis: 'Daje żywność, zależnie od ziemi. Niżej niż główny budynek: o 20% więcej, bo spływa tam woda. Pola stykające się bokami tworzą łan: każdy taki bok daje 5% więcej, najwyżej 15%.' },
  drwal: { nazwa: 'Drwal', koszt: 18, ludzie: 2, praca: 20, r: 2.6, bok: [2.5, 2.5], zasieg: 14, opis: 'Daje materiały. Potrzebuje drzew w zasięgu.' },
  kamieniolom: { nazwa: 'Kamieniołom', koszt: 35, ludzie: 4, praca: 36, r: 3.3, bok: [3.2, 2.6], zasieg: 13, niepalny: true, opis: 'Daje dużo materiałów. Musi stać pod skalną ścianą.' },
  studnia: { nazwa: 'Studnia', koszt: 25, ludzie: 0, praca: 24, r: 1.6, bok: [1.5, 1.5], zasieg: STUDNIA_SIEGA, niepalny: true, opis: `W jej zasięgu pożary gasi się ${OGIEN.studnia} razy szybciej, a ogień nie przeskakuje z budynku na budynek.` },
  spichlerz: { nazwa: 'Spichlerz', koszt: 50, ludzie: 0, praca: 40, r: 2.7, bok: [2.6, 2.3], jeden: true, opis: `Pola tej osady dają o ${SPICHLERZ.pola * 100}% więcej, bo ziarno się nie marnuje. Podpalacze, bossy i ten, kto zburzy osadę, zabierają o połowę mniej zapasów. Wystarczy jeden.` },
  karczma: { nazwa: 'Karczma', koszt: 50, ludzie: 1, praca: 42, r: 2.9, bok: [2.8, 2.5], jeden: true, opis: `Na nowego mieszkańca czeka się o ${Math.round((1 - KARCZMA.czeka) * 100)}% krócej. Co ${KARCZMA.plotka / 60} minuty podróżni opowiadają o miejscu, którego jeszcze nie znasz. Wystarczy jedna.` },
  mlyn: { nazwa: 'Młyn', koszt: 60, ludzie: 2, praca: 45, r: 2.8, bok: [2.7, 2.3], zasieg: 14, kierunek: 'zywnosc', opis: `Pola w zasięgu dają o ${PREMIA_MLYNA * 100}% więcej. Młyn stojący wyżej niż główny budynek łapie wiatr: o ${PREMIA_MLYNA_WYZEJ * 100}%.` },
  warsztat: { nazwa: 'Warsztat', koszt: 60, ludzie: 2, praca: 45, r: 2.9, bok: [2.6, 2.6], zasieg: 14, kierunek: 'rzemioslo', opis: `Drwale i kamieniołomy w zasięgu dają o ${PREMIA_WARSZTATU * 100}% więcej. Buduje tarany.` },
  koszary: { nazwa: 'Koszary', koszt: 55, ludzie: 0, praca: 45, r: 3.2, bok: [3, 3], kierunek: 'wojna', opis: 'Miejsce dla 6 żołnierzy.' },
  wieza: { nazwa: 'Wieża', koszt: 70, ludzie: 1, praca: 50, r: 1.9, bok: [1.9, 1.9], niepalny: true, opis: 'Strzela do wszystkich, którzy atakują tę osadę. Wyżej niż główny budynek: o połowę mocniej. Pozwala szkolić łuczników.' },
  schody: { nazwa: 'Schody', koszt: 25, ludzie: 0, praca: 24, r: 1.5, bok: [1.5, 1], niepalny: true, opis: 'Łączą dwa tarasy przy skalnej ścianie. Otwierają nowe miejsce i skracają drogi.' },
  targ: { nazwa: 'Targ', koszt: 60, ludzie: 2, praca: 45, r: 3.4, bok: [3.1, 3], kierunek: 'szlaki', opis: 'Wozy do innych Twoich osad i obsadzonych lokacji przywożą żywność i materiały.' },
  przystan: { nazwa: 'Przystań', koszt: 45, ludzie: 2, praca: 36, r: 2.6, bok: [2.7, 2.5], zasieg: 11, odnoga: 'rybacy', opis: 'Daje dużo żywności na każdej ziemi. Musi stać nad wodą, a przystanie stojące blisko siebie dzielą się rybami.' },
  // Każdy kosztuje tyle samo i potrzebuje tylu samo ludzi, więc żaden typ osady nie ma łatwiej
  browar: { nazwa: 'Browar', koszt: 90, ludzie: 2, praca: 60, r: 3.1, bok: [3, 2.6], kierunek: 'zywnosc', trofeum: 'skarb', jeden: true, opis: `Co ${BROWAR.co} s ściąga jedną osobę do tej z Twoich osad, w której jest najwięcej miejsca. Kosztuje to ${BROWAR.zywnosc} żywności.` },
  psiarnia: { nazwa: 'Psiarnia', koszt: 90, ludzie: 2, praca: 60, r: 3.2, bok: [3, 2.8], zasieg: PSIARNIA.siega, kierunek: 'zywnosc', trofeum: 'bestia', jeden: true, opis: `Psy, a jest ich ${PSIARNIA.psow}, same rzucają się na każdego obcego, który podejdzie na ${PSIARNIA.siega} m. Najlepiej stoi między polami.` },
  cegielnia: { nazwa: 'Cegielnia', koszt: 90, ludzie: 2, praca: 60, r: 3.2, bok: [3, 2.8], kierunek: 'rzemioslo', trofeum: 'skarb', jeden: true, niepalny: true, opis: `Dachówki na wszystkich domach w tej osadzie: ogień nie przeskakuje z domu na dom, a podpalaczom każdy zajmuje ${DACHOWKI} razy więcej czasu. Budynki, ulepszenia i mury we wszystkich Twoich osadach kosztują o ${Math.round((1 - CEGLY) * 100)}% mniej.` },
  platnerz: { nazwa: 'Płatnerz', koszt: 90, ludzie: 2, praca: 60, r: 3, bok: [2.9, 2.6], kierunek: 'rzemioslo', trofeum: 'bestia', jeden: true, opis: `Oddział, który stanie w tej osadzie, dostaje lepsze tarcze i hełmy: wytrzymuje o ${Math.round((PLATNERZ.zycie - 1) * 100)}% więcej, na stałe. Jeden żołnierz to ${PLATNERZ.koszt} materiałów i ${PLATNERZ.co} s.` },
  kuchnia: { nazwa: 'Kuchnia polowa', koszt: 90, ludzie: 2, praca: 60, r: 3, bok: [2.9, 2.6], kierunek: 'wojna', trofeum: 'skarb', jeden: true, opis: `Całe Twoje wojsko poza osadami je o ${Math.round((1 - KUCHNIA.je) * 100)}% mniej, a rany goją mu się tam ${KUCHNIA.leczy} razy szybciej.` },
  plac: { nazwa: 'Plac ćwiczeń', koszt: 90, ludzie: 2, praca: 60, r: 3.4, bok: [3.2, 3], kierunek: 'wojna', trofeum: 'bestia', jeden: true, opis: `Nowi żołnierze z tej osady od razu są weteranami: biją o ${Math.round((WETERAN.atak - 1) * 100)}% mocniej.` },
  jarmark: { nazwa: 'Jarmark', koszt: 90, ludzie: 2, praca: 60, r: 3.4, bok: [3.2, 3], kierunek: 'szlaki', trofeum: 'skarb', jeden: true, opis: `Co ${JARMARK.co} s kupcy przywożą ${JARMARK.naraz} oferty, a Ty wybierasz jedną.` },
  gosciniec: { nazwa: 'Gościniec', koszt: 90, ludzie: 2, praca: 60, r: 3, bok: [2.9, 2.6], kierunek: 'szlaki', trofeum: 'bestia', jeden: true, opis: `Bruk na wszystkich szlakach z tej osady: Twoje wojsko idzie po nim o ${Math.round((GOSCINIEC.szybciej - 1) * 100)}% szybciej.` },
  most: { nazwa: 'Most', koszt: 60, ludzie: 0, praca: 60, r: 2.4, bok: [2, 1.6], kierunek: 'szlaki', trofeum: 'czyn', jeden: true, niepalny: true, opis: `Stawiasz go na rzece, gdzie chcesz. Każdy Twój szlak, który nim jedzie, daje o ${MOST.myto} żywności i ${MOST.myto} materiały więcej na minutę.` },
  // Budynki odnóg kosztują tyle samo co nagrody za trofea i też wystarczy jeden
  zagroda: { nazwa: 'Zagroda', koszt: 90, ludzie: 2, praca: 60, r: 3.4, bok: [3.2, 3], odnoga: 'hodowcy', jeden: true, opis: `Co ${ZAGRODA.co} s dorasta w niej tur bojowy, za darmo, o ile jest dla niego miejsce w wojsku. Na otwartej ziemi co ${ZAGRODA.pastwisko} s.` },
  szyb: { nazwa: 'Szyb', koszt: 90, ludzie: 2, praca: 60, r: 3, bok: [2.8, 2.7], odnoga: 'kopacze', jeden: true, opis: `Kopacze znajdują coś o ${Math.round((1 - SZYB.czeka) * 100)}% częściej, a co trzecie znalezisko to skarb, który można zawiesić na głównym budynku dowolnej osady.` },
  smolarnia: { nazwa: 'Smolarnia', koszt: 90, ludzie: 2, praca: 60, r: 3.1, bok: [3, 2.6], odnoga: 'ciesle', jeden: true, opis: `Wszystkie Twoje katapulty rzucają płonącą smołą: podpalają ${SMOLARNIA.razy} razy szybciej, a pożar po nich gasi się ${SMOLARNIA.gasnie} razy dłużej. W szturmie podpalają też domy za murem.` },
  klatki: { nazwa: 'Klatki', koszt: 90, ludzie: 2, praca: 60, r: 3.3, bok: [3.1, 2.8], odnoga: 'pogromcy', jeden: true, opis: `Pogromcy oswajają tu bestie ze wszystkich krain: wilki, utopce i ghule. Każda kosztuje o ${Math.round((1 - KLATKI.cena) * 100)}% mniej.` },
  trebusz: { nazwa: 'Trebusz', koszt: 90, ludzie: 2, praca: 60, r: 3.3, bok: [3.1, 3], zasieg: TREBUSZ.siega, odnoga: 'twierdza', jeden: true, opis: `Co ${TREBUSZ.co} s rzuca kamieniem w mur najbliższej znanej osady rywala, z ${TREBUSZ.siega} m, za ${TREBUSZ.koszt} materiałów. Pod ostrzałem nikt muru nie naprawi. Tych, którzy oblegają tę osadę, razi za darmo.` },
  kantor: { nazwa: 'Kantor', koszt: 90, ludzie: 2, praca: 60, r: 3, bok: [2.9, 2.6], odnoga: 'kupcy', jeden: true, opis: `Najemna kompania to weterani w dobrych zbrojach: biją o ${Math.round((WETERAN.atak - 1) * 100)}% mocniej i wytrzymują o ${Math.round((PLATNERZ.zycie - 1) * 100)}% więcej. Następna stawia się po ${KOMPANIA_CO * KANTOR.czeka} s zamiast po ${KOMPANIA_CO}.` },
  wrota: { nazwa: 'Wrota we mgle', koszt: 90, ludzie: 2, praca: 60, r: 2.7, bok: [2, 2.4], odnoga: 'latarnicy', jeden: true, opis: `Stawiasz je daleko od osady, najlepiej pod bokiem rywala. Wojsko wchodzi w mgłę przy głównym budynku i od razu wychodzi przy wrotach. Tak samo wraca. Rywal może je spalić, a gasić nie ma kto.` },
};
/** Budynek, który może postawić tylko gród z tą odnogą. */
export const BUDYNEK_ODNOGI = Object.fromEntries((Object.keys(BUDYNKI) as Rodzaj[]).flatMap((r) => (BUDYNKI[r].odnoga ? [[BUDYNKI[r].odnoga, r]] : []))) as Record<Odnoga, Rodzaj>;
/** Nagrody za trofea: co odblokowuje które miejsce w osadzie o danym kierunku. `budynek` trzeba jeszcze postawić, reszta działa sama. */
export const NAGRODY: Record<Kierunek, Record<Gablota, { nazwa: string; budynek?: Rodzaj; daje: string }>> = {
  zywnosc: {
    skarb: { nazwa: 'Browar', budynek: 'browar', daje: BUDYNKI.browar.opis }, bestia: { nazwa: 'Psiarnia', budynek: 'psiarnia', daje: BUDYNKI.psiarnia.opis },
    czyn: { nazwa: 'Dożynki', daje: `Co ${DOZYNKI.co} s zaczynają się dożynki i przez ${DOZYNKI.trwa} s każdy w tej osadzie robi o połowę więcej.` },
  },
  rzemioslo: {
    skarb: { nazwa: 'Cegielnia', budynek: 'cegielnia', daje: BUDYNKI.cegielnia.opis }, bestia: { nazwa: 'Płatnerz', budynek: 'platnerz', daje: BUDYNKI.platnerz.opis },
    czyn: { nazwa: 'Strzelcy na murze', daje: `Twoi łucznicy w tej osadzie stają na murze: strzelają o ${NA_MURZE.dalej} m dalej i o ${Math.round((NA_MURZE.mocniej - 1) * 100)}% mocniej.` },
  },
  wojna: {
    skarb: { nazwa: 'Kuchnia polowa', budynek: 'kuchnia', daje: BUDYNKI.kuchnia.opis }, bestia: { nazwa: 'Plac ćwiczeń', budynek: 'plac', daje: BUDYNKI.plac.opis },
    czyn: { nazwa: 'Proporzec', daje: `Jeden oddział z tej osady niesie proporzec. Wszyscy Twoi w promieniu ${PROPORZEC.siega} m biją o ${Math.round((PROPORZEC.razy - 1) * 100)}% mocniej. Gdy przepadnie, nowy jest gotowy po ${PROPORZEC.nowy} s.` },
  },
  szlaki: {
    skarb: { nazwa: 'Jarmark', budynek: 'jarmark', daje: BUDYNKI.jarmark.opis }, bestia: { nazwa: 'Gościniec', budynek: 'gosciniec', daje: BUDYNKI.gosciniec.opis },
    czyn: { nazwa: 'Własny most', budynek: 'most', daje: BUDYNKI.most.opis },
  },
};
export const RODZAJE = Object.keys(BUDYNKI) as Rodzaj[];

// ───────── Ulepszenia budynków ─────────
/** Każdy budynek, który ma każda osada, i jeden własny każdego kierunku ulepsza się raz: na jeden z dwóch sposobów i na stałe. */
export type Ulepszenie =
  | 'dlugiDom' | 'straznicy' | 'trojpolowka' | 'pastwisko' | 'tartak' | 'lesniczowka' | 'wykop' | 'kamieniarze' | 'balista' | 'latarnia'
  | 'smigi' | 'piekarnia' | 'kuznia' | 'ciesielnia' | 'izby' | 'strzelnica' | 'sklad' | 'przewoznicy';
/** Od tego poziomu osady można ulepszać budynki. */
export const ULEPSZA_OD = 1;
/** Ile materiałów i pracy kosztuje ulepszenie; oba do wyboru zawsze tyle samo. */
export const PRZEROBKA: Partial<Record<Rodzaj, { koszt: number; praca: number }>> = {
  chata: { koszt: 35, praca: 26 }, pole: { koszt: 25, praca: 18 }, drwal: { koszt: 30, praca: 22 }, kamieniolom: { koszt: 45, praca: 34 }, wieza: { koszt: 60, praca: 44 },
  mlyn: { koszt: 70, praca: 45 }, warsztat: { koszt: 70, praca: 45 }, koszary: { koszt: 70, praca: 45 }, targ: { koszt: 70, praca: 45 },
};
/** Długi dom: ile osób więcej na każdym poziomie osady. */
export const DLUGI_DOM = [0, 4, 5];
/** Dom strażników: jak mocno i jak daleko mieszkańcy strzelają z okien. */
export const STRAZNICY = { sila: 0.5, siega: 13 };
export const TROJPOLOWKA = 0.25;
/** Pastwisko: jaka część plonu i ilu ludzi do pracy. */
export const PASTWISKO = { plon: 0.5, ludzie: 1 };
/** Tartak: o ile więcej materiałów i co ile sekund znika jedno drzewo. */
export const TARTAK = { wiecej: 0.5, co: 40 };
/**
 * Leśniczówka: co ile sekund sadzi drzewo, ile najwyżej ich doda i jak kryje las. Oddział ukrywa się, gdy w promieniu
 * `wokol` metrów rośnie co najmniej `drzew` drzew, i pokazuje się temu, kto podejdzie na `zdradza` metrów.
 */
export const LESNICZOWKA = { co: 12, najwiecej: 24, drzew: 4, wokol: 6, zdradza: 8 };
export const GLEBSZY_WYKOP = 0.25;
/** Kamieniarze: jaka część zwykłej ceny muru i ile razy szybsza naprawa. */
export const KAMIENIARZE = { koszt: 0.75, naprawa: 4 };
/** Balista: ile razy mocniej bije machiny i wielkie bestie i o ile metrów dalej sięga. */
export const BALISTA = { mocniej: 3, dalej: 6 };
/** Latarnia: jak daleko widzi i o ile metrów dalej sięgają strzelcy w jej osadzie. */
export const LATARNIA = { widzi: 62, dalej: 3 };
export const DLUGIE_SMIGI = 20;
/** Piekarnia: jaką część zwykłej porcji zjada mieszkaniec. */
export const PIEKARNIA = 0.7;
export const KUZNIA = 0.7;
/** Ciesielnia: ile razy szybciej się buduje i jaka część ceny machin zostaje. */
export const CIESIELNIA = { szybciej: 2, machiny: 0.6 };
export const DLUGIE_IZBY = 3;
/** Strzelnica: jaka część zwykłego czasu szkolenia. */
export const STRZELNICA = 0.6;
export const SKLAD = 1;
export const PRZEWOZNICY = 1.3;
const mniej = (k: number) => `${Math.round((1 - k) * 100)}%`, wiecej = (k: number) => `${Math.round(k * 100)}%`;
export interface OpisUlepszenia {
  z: Rodzaj; nazwa: string; daje: string;
  /** Wystarczy jeden taki budynek w osadzie: następny nic już nie dodaje. */
  jeden?: boolean;
}
export const ULEPSZENIA: Record<Ulepszenie, OpisUlepszenia> = {
  dlugiDom: { z: 'chata', nazwa: 'Długi dom', daje: `Mieści o ${DLUGI_DOM[1]} osoby więcej, a w grodzie o ${DLUGI_DOM[2]}.` },
  straznicy: { z: 'chata', nazwa: 'Dom strażników', daje: `Mieszkańcy strzelają z okien do wroga, który podejdzie na ${STRAZNICY.siega} m. Trzy takie domy biją jak jedna wieża.` },
  trojpolowka: { z: 'pole', nazwa: 'Trójpolówka', daje: `Zboże rośnie na zmianę, więc pole daje o ${wiecej(TROJPOLOWKA)} więcej.` },
  pastwisko: { z: 'pole', nazwa: 'Pastwisko', daje: `Wystarczy ${PASTWISKO.ludzie} osoba, ale żywności jest o połowę mniej. Trawa się nie pali i zatrzymuje ogień.` },
  tartak: { z: 'drwal', nazwa: 'Tartak', daje: `Daje o ${wiecej(TARTAK.wiecej)} więcej, ale co ${TARTAK.co} s ubywa w pobliżu jedno drzewo. Bez lasu stanie.` },
  lesniczowka: { z: 'drwal', nazwa: 'Leśniczówka', daje: `Pracuje pełną parą nawet bez drzew i sama sadzi las. Twój oddział, który w nim stanie, jest niewidoczny, dopóki wróg nie podejdzie na ${LESNICZOWKA.zdradza} m.` },
  wykop: { z: 'kamieniolom', nazwa: 'Głęboki wykop', daje: `Daje o ${wiecej(GLEBSZY_WYKOP)} więcej.` },
  kamieniarze: { z: 'kamieniolom', nazwa: 'Kamieniarze', daje: `Mur tej osady kosztuje o ${mniej(KAMIENIARZE.koszt)} mniej, a po walce naprawia się ${KAMIENIARZE.naprawa} razy szybciej.`, jeden: true },
  balista: { z: 'wieza', nazwa: 'Balista', daje: `Najpierw celuje w tarany, katapulty, tury i bossy i bije je ${BALISTA.mocniej} razy mocniej. Sięga o ${BALISTA.dalej} m dalej.` },
  latarnia: { z: 'wieza', nazwa: 'Latarnia', daje: `Widzi prawie dwa razy dalej i wypatrzy tych, którzy kryją się w lesie. Wszyscy strzelcy tej osady sięgają o ${LATARNIA.dalej} m dalej.`, jeden: true },
  smigi: { z: 'mlyn', nazwa: 'Długie śmigi', daje: `Działa na pola w promieniu ${DLUGIE_SMIGI} m zamiast ${BUDYNKI.mlyn.zasieg} i nawet nisko łapie wiatr: pola dają o ${wiecej(PREMIA_MLYNA_WYZEJ)} więcej.` },
  piekarnia: { z: 'mlyn', nazwa: 'Piekarnia', daje: `Mieszkańcy tej osady jedzą o ${mniej(PIEKARNIA)} mniej.`, jeden: true },
  kuznia: { z: 'warsztat', nazwa: 'Kuźnia', daje: `Żołnierze szkoleni w tej osadzie kosztują o ${mniej(KUZNIA)} mniej materiałów.`, jeden: true },
  ciesielnia: { z: 'warsztat', nazwa: 'Ciesielnia', daje: `Wszystko w tej osadzie buduje się ${CIESIELNIA.szybciej} razy szybciej, a tarany i katapulty kosztują o ${mniej(CIESIELNIA.machiny)} mniej.`, jeden: true },
  izby: { z: 'koszary', nazwa: 'Długie izby', daje: `Mieszczą o ${DLUGIE_IZBY} żołnierzy więcej.` },
  strzelnica: { z: 'koszary', nazwa: 'Strzelnica', daje: `Szkolenie w tej osadzie trwa o ${mniej(STRZELNICA)} krócej.`, jeden: true },
  sklad: { z: 'targ', nazwa: 'Skład', daje: 'Targ obsługuje o jeden szlak więcej.' },
  przewoznicy: { z: 'targ', nazwa: 'Przewoźnicy', daje: `Każdy szlak tego targu daje o ${wiecej(PRZEWOZNICY - 1)} więcej.` },
};
export const ULEPSZEN = Object.keys(ULEPSZENIA) as Ulepszenie[];
/** Dwa ulepszenia do wyboru dla tego budynku; puste, gdy nie da się go ulepszyć. */
export const doWyboru = (r: Rodzaj): Ulepszenie[] => ULEPSZEN.filter((u) => ULEPSZENIA[u].z === r);

/** Produkcja na minutę przy pełnej obsadzie i wydajności 100%. */
export const Z_POLA = 10;
export const Z_DRWALA = 12;
export const Z_KAMIENIOLOMU = 23;
export const Z_PRZYSTANI = 22;
/** Tak blisko brzegu musi stać przystań i tak głęboka musi tam być woda. */
export const DO_WODY = 4.2;
export const GLEBOKO = 0.15;
/** Tyle drzew w zasięgu daje drwalowi pełną wydajność. */
export const DRZEW_NA_DRWALA = 12;
/** Najdalej tyle pól od skalnej ściany może stać kamieniołom. */
export const DO_SKALY = 8;
/** Wolny mieszkaniec zbiera chrust: tyle materiałów na minutę. */
export const Z_CHRUSTU = 1;
/** Wysokość ma znaczenie w obie strony: niżej lepiej rośnie, wyżej lepiej wieje. */
export const PREMIA_POLA_NIZEJ = 0.2;
/** Pola, które stykają się bokami, tworzą łan: każdy taki bok to mniej zawracania pługiem. Liczą się najwyżej trzy. */
export const PREMIA_LANU = 0.05;
export const BOKOW_LANU = 3;
/** W tę stronę stoi przodem główny budynek każdej osady, więc według niej ustawiają się pierwsze rzędy. */
export const OS_OSADY = 1.9;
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
  { nazwa: 'Gród', koszt: 300, ludzie: 34, praca: 130, miejsce: 20, chata: 8, teren: 33 },
];

export interface OpisKierunku {
  nazwa: string;
  /** Nazwa głównego budynku na poziomie 2; na poziomie 3 nazywa go odnoga. */
  dwor: string;
  skrot: string;
  /** Co daje sam kierunek na poziomie 2 i 3. */
  daje: string[];
  /** To, co kierunek daje od razu i co nie rośnie z poziomem. */
  stale: string;
  budynek: Rodzaj;
}
/** Tyle materiałów dostaje za każdego pokonanego wroga gracz, który ma osadę o kierunku Wojna; druga taka osada nic nie dodaje. */
export const LUP_WAROWNI = 9;
/** Liczby kierunków: poziom 2, poziom 3. */
export const TEMPO_ZYWNOSCI = [0.75, 0.55];
/** O tyle więcej daje każde pole w osadzie o kierunku Żywność. */
export const PLON_ZYWNOSCI = 0.5;
export const ZNIZKA_RZEMIOSLA = [0.75, 0.62];
export const ZNIZKA_SZLAKOW = [0.75, 0.6];
/** Ile razy więcej wojska niż zwykle utrzyma bez koszar osada o takim kierunku. */
export const WIECEJ_WOJSKA: Partial<Record<Kierunek, number>> = { szlaki: 1.5, rzemioslo: 1.25 };
/** Wojna szkoli taniej; Szlaki najmują drożej, ale nie zabierają mieszkańca. */
export const ZNIZKA_WOJNY = 0.7;
export const DROZSI_NAJEMNICY = 2;
/** Tyle razy więcej wytrzymują mury Rzemiosła. */
export const MUR_RZEMIOSLA = 2;
/** Mnożnik słowami, żeby opis zawsze zgadzał się z liczbą. */
const razy = (k: number): string => (k === 1.5 ? 'o połowę więcej' : Number.isInteger(k) ? `${k} razy więcej` : `o ${wiecej(k - 1)} więcej`);
export const KIERUNKI: Record<Kierunek, OpisKierunku> = {
  zywnosc: { nazwa: 'Żywność', dwor: 'Dwór', skrot: 'Szybko rośnie, ma lepsze pola i oswaja stada.', daje: TEMPO_ZYWNOSCI.map((k) => `Na nowego mieszkańca czeka się o ${mniej(k)} krócej`), stale: `Pola dają o ${wiecej(PLON_ZYWNOSCI)} więcej. Tylko stąd oswoisz tury i konie.`, budynek: 'mlyn' },
  rzemioslo: { nazwa: 'Rzemiosło', dwor: 'Kuźnica', skrot: 'Buduje taniej i ma najmocniejsze mury.', daje: ZNIZKA_RZEMIOSLA.map((k) => `Wszystko, co się buduje, kosztuje o ${mniej(k)} mniej`), stale: `Mury wytrzymują ${razy(MUR_RZEMIOSLA)}, lokacje odbudowuje 2 razy szybciej, a wojska mieści ${razy(WIECEJ_WOJSKA.rzemioslo!)}.`, budynek: 'warsztat' },
  wojna: { nazwa: 'Wojna', dwor: 'Warownia', skrot: 'Ma najwięcej wojska.', daje: [`Żołnierze o ${mniej(ZNIZKA_WOJNY)} tańsi`, `Żołnierze o ${mniej(ZNIZKA_WOJNY)} tańsi i szkoleni 2 razy szybciej`], stale: `Za każdego pokonanego wroga dostajesz ${LUP_WAROWNI} materiałów, za potwory też.`, budynek: 'koszary' },
  szlaki: { nazwa: 'Szlaki', dwor: 'Zajazd', skrot: 'Zarabia na osadach i lokacjach, ma najtańszych sojuszników.', daje: ZNIZKA_SZLAKOW.map((k) => `Osadnicy wysłani stąd kosztują o ${mniej(k)} mniej`), stale: `Żołnierze to najemnicy: ${DROZSI_NAJEMNICY} razy drożsi, ale mieści się ich ${razy(WIECEJ_WOJSKA.szlaki!)} i nie ubywa przez nich mieszkańców. Dary stąd dają o połowę więcej przychylności, a pomoc sojuszników kosztuje jej o połowę mniej.`, budynek: 'targ' },
};
export const KIERUNKOW = Object.keys(KIERUNKI) as Kierunek[];

// ───────── Odnogi ─────────
export interface OpisOdnogi {
  kierunek: Kierunek;
  nazwa: string;
  /** Nazwa głównego budynku na poziomie 3. */
  dwor: string;
  daje: string;
  /** Biomy, w których ta odnoga działa najlepiej. Nad wodę i na wysokość patrzy się osobno. */
  biomy: number[];
}
/** Tur pasie się sam tylko na otwartej ziemi; gdzie indziej trzeba mu dowozić paszę. */
export const PASTWISKA = [LEGI, WRZOS, POLANA];
/** Katapulty buduje się z długich pni. */
export const PUSZCZA = [BOR];
/** Tu pod ziemią leży najwięcej: stare kurhany i zasypane popiołem osady. */
export const STARE_ZIEMIE = [KOSCI, POPIEL];
/** Kopacze: co ile sekund coś znajdą zwykle i na starych ziemiach, ile materiałów i ilu mieszkańców uzbroi jedno znalezisko. */
export const WYKOP = { co: 100, stareZiemie: 55, material: 80, zbroi: 2 };
/** Drugi mur twierdzy: ile wytrzyma na najniższym tarasie i ile dodaje każdy poziom wyżej. */
export const DRUGI_MUR = { zycie: 320, wyzej: 140 };
/** Kupcy: ile oddają za ile bierzesz, o ile lepiej za każdą krainę na szlakach, i najemna kompania od ręki. */
export const KURS = { bierze: 60, daje: 36, zaKraine: 6 };
export const KOMPANIA = { material: 100, zywnosc: 90, wojsko: { wojownik: 3, lucznik: 2 }, co: KOMPANIA_CO };
/** Ilu poległych wrogów musi paść, żeby jeden wstał jako ghul po stronie tego, kto ma ghule. */
export const GHUL_Z = 3;
/** Od tylu oswojonych wilków wataha bije mocniej. */
export const WATAHA = { od: 5, razy: 1.5 };
export const ODNOGI: Record<Odnoga, OpisOdnogi> = {
  rybacy: { kierunek: 'zywnosc', nazwa: 'Rybacy', dwor: 'Dwór rybacki', biomy: [LEGI, TOPIEL, TURNIE], daje: `Nowy budynek nad wodą: Przystań. Dwie osoby łowią ${Z_PRZYSTANI} żywności na minutę, niezależnie od ziemi` },
  hodowcy: { kierunek: 'zywnosc', nazwa: 'Hodowcy', dwor: 'Dwór hodowców', biomy: PASTWISKA, daje: 'Nowy żołnierz: tur bojowy. Płaci się za niego żywnością, nie zabiera mieszkańca i taranuje mury. Na otwartej ziemi jest dużo tańszy' },
  kopacze: { kierunek: 'rzemioslo', nazwa: 'Kopacze', dwor: 'Dom kopaczy', biomy: STARE_ZIEMIE, daje: `Co ${WYKOP.co} s wykopują coś spod ziemi: materiały albo starą broń, która zamienia mieszkańców w zbrojnych. Ty wybierasz, czego szukają. Na Kościskach i Popielisku znajdują prawie 2 razy szybciej` },
  ciesle: { kierunek: 'rzemioslo', nazwa: 'Cieśle', dwor: 'Dom machin', biomy: PUSZCZA, daje: 'Nowa machina: katapulta. Razi obrońców ponad murem, zanim jeszcze runie. W Starym Borze jest dużo tańsza' },
  pogromcy: { kierunek: 'wojna', nazwa: 'Pogromcy bestii', dwor: 'Dom pogromców', biomy: [BOR, TOPIEL, WRZOS, POPIEL, KOSCI], daje: 'Oswajają bestie z tej krainy i biorą je do wojska za samą żywność. Wilki biją mocniej w watasze, utopce wytrzymują najwięcej, a ghule wskrzeszają poległych' },
  twierdza: { kierunek: 'wojna', nazwa: 'Twierdza', dwor: 'Twierdza', biomy: [TURNIE], daje: 'Drugi mur wokół głównego budynku. Gdy padnie pierwszy, obrońcy cofają się za niego i walczą dalej bez strat. Im wyżej leży osada, tym jest mocniejszy' },
  kupcy: { kierunek: 'szlaki', nazwa: 'Kupcy', dwor: 'Dom kupców', biomy: [], daje: 'Wymiana żywności na materiały i odwrotnie w każdej chwili oraz najemna kompania, która staje pod bronią od razu. Im więcej różnych krain łączą Twoje osady, tym lepszy kurs' },
  latarnicy: { kierunek: 'szlaki', nazwa: 'Latarnicy', dwor: 'Dom latarników', biomy: [], daje: 'Kto stąd wyrusza, przechodzi przez mgłę i wychodzi z niej przy tej Twojej osadzie albo lokacji, z której jest najbliżej do celu' },
};
export const ODNOG = Object.keys(ODNOGI) as Odnoga[];
export const odnogi = (k: Kierunek): Odnoga[] => ODNOG.filter((q) => ODNOGI[q].kierunek === k);

/** Co ile sekund przybywa mieszkaniec, gdy jest jedzenie i wolne miejsce. */
export const PRZYROST = 9;
/** Tyle żywności zużywa każdy nowy mieszkaniec, zanim zacznie pracować. */
export const NA_NOWEGO = 3;
/** Każda osada ponad pierwszą spowalnia przyrost i szkolenie we wszystkich o tyle: inaczej po przegranej bitwie wielkie państwo miałoby nową armię w dwie minuty. */
export const WOLNIEJ_NA_OSADE = 0.25;
/** Gdy brakuje jedzenia, co tyle sekund ktoś odchodzi. Mniej niż tylu nie zostaje. */
export const ODCHODZI = 8;
export const NAJMNIEJ_LUDZI = 4;

/** Ilu żołnierzy utrzyma osada na każdym poziomie i ilu mieści się w jednych koszarach. */
export const STRAZ = [0, 7, 17];
export const W_KOSZARACH = 6;

/** Jeden szlak targu, na minutę; więcej, gdy osady leżą w różnych biomach. */
export const ZE_SZLAKU = 6;
export const INNY_BIOM = 1.5;
/** Ile szlaków obsłuży jeden targ na poziomie 2 i 3. */
export const SZLAKOW = [2, 4];

/** Koszt kolejnej osady, gdy gracz ma ich już `ile`. */
export const kosztOsadnikow = (ile: number) => ({ ludzie: 8 + 3 * (ile - 1) + (ile - 1) * (ile - 1), material: 60 + 50 * (ile - 1) + 20 * (ile - 1) * (ile - 1), zywnosc: 40 + 30 * (ile - 1) + 5 * (ile - 1) * (ile - 1) });
/** Tylu mieszkańców musi zostać w osadzie, z której wychodzą osadnicy. */
export const ZOSTAJE = 6;
/** Najmniejszy odstęp od innej osady: własnej i cudzej. */
export const ODSTEP = 46;
export const ODSTEP_OBCY = 80;
export const PREDKOSC = 3.4;

export const NA_START = { ludzie: 8, zywnosc: 60, material: 110 };
/** Pierwsza drużyna każdego gracza: od niej zaczyna się odkrywanie mapy. */
export const POCZATEK: Partial<Record<Jednostka, number>> = { wojownik: 4 };
/** Zwrot materiałów za rozebrany budynek. */
export const ZWROT = 0.5;

// ───────── Lokacje, skarby i stada ─────────
/** Skarb biomu masz albo nie masz: drugie takie samo źródło nic nie dodaje. */
export type Skarb = 'woly' | 'konie' | 'smola' | 'popiol' | 'wapno' | 'zelazo' | 'ziola';
export const SKARBY: Record<Skarb, { nazwa: string; daje: string }> = {
  woly: { nazwa: 'Woły', daje: 'Na każdym polu wystarczą 2 osoby zamiast 3' },
  konie: { nazwa: 'Konie', daje: 'Ludzie bez broni chodzą dwa razy szybciej, wojsko o 15% szybciej, a osada umie szkolić konnych' },
  smola: { nazwa: 'Smoła', daje: 'Wszystko buduje się trzy razy szybciej, także na mokrym i na stromym' },
  popiol: { nazwa: 'Popiół', daje: 'Każde pole rodzi jak na najlepszej ziemi: 130%' },
  wapno: { nazwa: 'Wapno', daje: 'Każda chata mieści o 2 osoby więcej' },
  zelazo: { nazwa: 'Żelazo', daje: 'Drwal i kamieniołom potrzebują o 1 osobę mniej' },
  ziola: { nazwa: 'Zioła', daje: 'Ludzie poza osadami nie jedzą z Twoich zapasów' },
};
export const SKARBOW = Object.keys(SKARBY) as Skarb[];
export const LUDZI_Z_WOLAMI = 2;
export const SZYBCIEJ_KONNO = 2;
export const KONIE_WOJSKU = 1.15;
export const SZYBCIEJ_ZE_SMOLA = 3;
export const SPADEK_ZE_SMOLA = 3.6;
/** Tak głęboka woda nie przeszkadza, gdy budynek stoi na smołowanych palach. */
export const WODA_ZE_SMOLA = 0.8;
export const ZIEMIA_Z_POPIOLEM = 1.3;
export const MIEJSC_Z_WAPNEM = 2;

/** Co z danego skarbu wisi na głównym budynku: tyle, ile uniesie jeden oddział. */
export const PAMIATKI: Record<Skarb, string> = { woly: 'jarzmo wołów', konie: 'srebrne siodło', smola: 'beczka smoły', popiol: 'urna popiołu', wapno: 'bryła wapna', zelazo: 'sztaba żelaza', ziola: 'kosz ziół' };

/** To, co wyprawa przynosi do osady. */
export interface Lup { zywnosc?: number; material?: number; ludzie?: number }
export type TypLokacji =
  | 'woz' | 'spizarnia' | 'tulacze' | 'zbrojownia'
  | 'smolarnia' | 'popielarnia' | 'wapiennik' | 'kopalnia' | 'zielarka' | 'straznica'
  | 'sarny' | 'tury' | 'tabun'
  | 'wilki' | 'utopce' | 'ghule' | 'leszy' | 'gryf'
  | Moc | 'boss' | TypLudu;
export interface OpisLokacji {
  nazwa: string;
  /**
   * Znalezisko daje coś raz. Ruinę się odbudowuje i obsadza. Na stado się poluje, a część stad da się oswoić.
   * Legowisko trzeba zdobyć w walce, a łup zabiera zwycięzca. Wielkie miejsce daje moc temu, kto je obsadzi, ale budzi bossa.
   * Lud mieszka u siebie i rządzi się sam; wszystko o nim jest w `LUDY`.
   */
  rodzaj: 'znalezisko' | 'ruina' | 'stado' | 'legowisko' | 'wielkie' | 'lud';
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
  moc?: Moc;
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
  straznica: { nazwa: 'Strażnica', rodzaj: 'ruina', opis: 'Widzi przez mgłę najdalej ze wszystkich miejsc, a w jej zasięgu rywal niczego nie zajmie ani nie założy. Im wyżej stoi, tym dalej sięga. Jej załoga bije i wytrzymuje o 30% więcej.', r: 4.4, ludzie: 0, wojownicy: 2, praca: 90, koszt: 100 },
  sarny: { nazwa: 'Sarny', rodzaj: 'stado', opis: 'Płochliwe, nie da się ich oswoić.', r: 6, ludzie: 3, praca: 16 },
  tury: { nazwa: 'Tury', rodzaj: 'stado', opis: 'Dzikie bydło. Oswojone ciągnie pług.', r: 5, ludzie: 3, praca: 90, koszt: 60, skarb: 'woly' },
  wilki: { nazwa: 'Wilcza jama', rodzaj: 'legowisko', opis: 'Wataha znosi tu wszystko, co zostało po podróżnych.', r: 3.6, ludzie: 0, praca: 0 },
  utopce: { nazwa: 'Leże utopców', rodzaj: 'legowisko', opis: 'Zatopiony wóz, a pod nim ktoś jeszcze się rusza.', r: 3.6, ludzie: 0, praca: 0 },
  ghule: { nazwa: 'Rozkopany kurhan', rodzaj: 'legowisko', opis: 'Ghule wygrzebały groby razem z tym, co w nich leżało.', r: 3.6, ludzie: 0, praca: 0 },
  leszy: { nazwa: 'Ostoja leszego', rodzaj: 'legowisko', opis: 'Leszy strzeże swojego kręgu i nie wpuszcza tu nikogo.', r: 4.4, ludzie: 0, praca: 0 },
  gryf: { nazwa: 'Gniazdo gryfa', rodzaj: 'legowisko', opis: 'Gniazdo z połamanych masztów i wozów, pełne błyskotek.', r: 4.4, ludzie: 0, praca: 0 },
  lipa: { nazwa: 'Samotna lipa', rodzaj: 'wielkie', opis: 'Od pokoleń zawiera się pod nią śluby i umowy.', r: 4, ludzie: 0, wojownicy: 4, praca: 160, koszt: 150, moc: 'lipa' },
  pradab: { nazwa: 'Pradąb', rodzaj: 'wielkie', opis: 'Najstarsze drzewo na mapie. Kto przy nim stoi, twardnieje jak kora.', r: 4, ludzie: 0, wojownicy: 4, praca: 160, koszt: 150, moc: 'pradab' },
  wierzba: { nazwa: 'Wiedźmia wierzba', rodzaj: 'wielkie', opis: 'Między jej gałęziami słychać głosy tych, co odeszli.', r: 4, ludzie: 0, wojownicy: 4, praca: 160, koszt: 150, moc: 'wierzba' },
  glazy: { nazwa: 'Stosy głazów', rodzaj: 'wielkie', opis: 'Ułożyli je ci, którzy umieli rozmawiać z mgłą.', r: 4, ludzie: 0, wojownicy: 4, praca: 160, koszt: 150, moc: 'glazy' },
  brama: { nazwa: 'Skalna brama', rodzaj: 'wielkie', opis: 'Kto przez nią przejdzie, zna już wszystkie skróty.', r: 4, ludzie: 0, wojownicy: 4, praca: 160, koszt: 150, moc: 'brama' },
  krater: { nazwa: 'Żarzący się krater', rodzaj: 'wielkie', opis: 'Tak gorący, że stal hartuje się w nim sama.', r: 4, ludzie: 0, wojownicy: 4, praca: 160, koszt: 150, moc: 'krater' },
  olbrzym: { nazwa: 'Szkielet olbrzyma', rodzaj: 'wielkie', opis: 'Z jego kości mieli się mąkę, po której nikt nie bywa głodny.', r: 4, ludzie: 0, wojownicy: 4, praca: 160, koszt: 150, moc: 'olbrzym' },
  boss: { nazwa: 'Coś z mgły', rodzaj: 'legowisko', opis: 'Wyszło z mgły i zbiera siły, zanim ruszy.', r: 5, ludzie: 0, praca: 0 },
  tabun: { nazwa: 'Dzikie konie', rodzaj: 'stado', opis: 'Oswojone niosą ludzi przez całą mapę.', r: 5, ludzie: 3, praca: 90, koszt: 60, skarb: 'konie' },
  gwarkowie: { nazwa: 'Gwarkowie', rodzaj: 'lud', opis: 'Górniczy lud, który wyszedł spod ziemi i nigdy się do końca nie przyzwyczaił do słońca.', r: 9, ludzie: 0, wojownicy: 4, praca: 0 },
  mglarze: { nazwa: 'Mglarze', rodzaj: 'lud', opis: 'Mieszkają tam, gdzie mgła nie opada nigdy, i twierdzą, że to ona wybrała ich.', r: 9, ludzie: 0, wojownicy: 4, praca: 0 },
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

// ───────── Wojsko i bestie ─────────
/** Każdą jednostkę odblokowuje się inaczej: poziomem, budynkiem, skarbem, pokonaniem bestii albo sojuszem z ludem. */
export type Jednostka = 'wojownik' | 'lucznik' | 'zbrojny' | 'konny' | 'lowca' | 'taran' | 'mlotnik' | 'mglarz' | 'turBojowy' | 'katapulta' | Oswojona;
/** Bestie w służbie pogromców; które, zależy od krainy. */
export type Oswojona = 'wilkOswojony' | 'utopiecOswojony' | 'ghulOswojony';
export type Bestia = 'wilk' | 'utopiec' | 'ghul' | 'leszy' | 'gryf' | Boss;
/** Psów z psiarni nikt nie szkoli i nikt nimi nie dowodzi. */
export type Pies = 'pies';
export type Boss = 'zmora' | 'kosciej' | 'zmij';
export type Ktokolwiek = Jednostka | Bestia | Pies;
export interface OpisJednostki {
  /** Odmiana: 1 wojownik, 2 wojownicy, 5 wojowników. */
  nazwa: [string, string, string];
  /** Obrażenia na sekundę i ile ich wytrzyma. */
  atak: number;
  zycie: number;
  /** Obrażenia na sekundę zadawane murom i głównemu budynkowi. */
  burzy: number;
  /** Kto ginie pierwszy: 0 stoi z przodu, 3 z tyłu. */
  szereg: number;
  opis: string;
}
export const JEDNOSTKI: Record<Ktokolwiek, OpisJednostki> = {
  wojownik: { nazwa: ['wojownik', 'wojownicy', 'wojowników'], atak: 1, zycie: 20, burzy: 0.8, szereg: 1, opis: 'Tani, z tarczą na strzały i włócznią na konnych' },
  lucznik: { nazwa: ['łucznik', 'łucznicy', 'łuczników'], atak: 2.1, zycie: 12, burzy: 0.2, szereg: 2, opis: 'Strzela z daleka, a z wyższego tarasu jeszcze dalej. Z bliska prawie bezbronny' },
  zbrojny: { nazwa: ['zbrojny', 'zbrojni', 'zbrojnych'], atak: 1.2, zycie: 48, burzy: 1.2, szereg: 0, opis: 'Stoi z przodu i przyjmuje ciosy' },
  konny: { nazwa: ['konny', 'konni', 'konnych'], atak: 1.4, zycie: 24, burzy: 0.4, szereg: 1, opis: 'Szybki, a z rozpędu uderza kilkanaście razy mocniej. Uważaj na włócznie od przodu' },
  lowca: { nazwa: ['łowca bestii', 'łowcy bestii', 'łowców bestii'], atak: 1, zycie: 22, burzy: 0.4, szereg: 1, opis: 'Bestie i bossów bije 4 razy mocniej' },
  taran: { nazwa: ['taran', 'tarany', 'taranów'], atak: 0, zycie: 60, burzy: 9, szereg: 3, opis: 'Burzy mury i budynki, z ludźmi nie walczy' },
  mlotnik: { nazwa: ['młotnik', 'młotnicy', 'młotników'], atak: 1.5, zycie: 38, burzy: 3, szereg: 0, opis: 'Walczy z ludźmi i kruszy mury prawie 4 razy szybciej niż wojownik' },
  mglarz: { nazwa: ['mglarz', 'mglarze', 'mglarzy'], atak: 1.2, zycie: 16, burzy: 0.2, szereg: 2, opis: 'Każdy osłabia o 4% ciosy i strzały wrogów stojących blisko niego, wszyscy razem najwyżej o 40%' },
  turBojowy: { nazwa: ['tur bojowy', 'tury bojowe', 'turów bojowych'], atak: 1.8, zycie: 58, burzy: 5, szereg: 0, opis: 'Szarżuje na wroga i taranuje mury rogami' },
  katapulta: { nazwa: ['katapulta', 'katapulty', 'katapult'], atak: 3, zycie: 30, burzy: 4, szereg: 3, opis: 'Rzuca kamieniami ponad murem i rani wszystkich, którzy stoją obok siebie' },
  wilkOswojony: { nazwa: ['oswojony wilk', 'oswojone wilki', 'oswojonych wilków'], atak: 1.3, zycie: 20, burzy: 0.2, szereg: 1, opis: `W watasze, czyli od ${WATAHA.od} sztuk, bije o połowę mocniej` },
  utopiecOswojony: { nazwa: ['oswojony utopiec', 'oswojone utopce', 'oswojonych utopców'], atak: 1, zycie: 46, burzy: 0.4, szereg: 0, opis: 'Staje z przodu i trudno go dobić' },
  ghulOswojony: { nazwa: ['oswojony ghul', 'oswojone ghule', 'oswojonych ghuli'], atak: 1.2, zycie: 26, burzy: 0.6, szereg: 1, opis: `Zjada poległych: co ${GHUL_Z}. ofiara obok niego to kolejny Twój ghul` },
  pies: { nazwa: ['pies', 'psy', 'psów'], atak: 1.3, zycie: 18, burzy: 0, szereg: 1, opis: 'Pilnuje pól i rzuca się na każdego obcego' },
  wilk: { nazwa: ['wilk', 'wilki', 'wilków'], atak: 1.2, zycie: 16, burzy: 0, szereg: 1, opis: 'Poluje w stadzie' },
  utopiec: { nazwa: ['utopiec', 'utopce', 'utopców'], atak: 1, zycie: 20, burzy: 0, szereg: 1, opis: 'Wciąga pod wodę' },
  ghul: { nazwa: ['ghul', 'ghule', 'ghuli'], atak: 1.1, zycie: 18, burzy: 0, szereg: 1, opis: 'Żywi się poległymi' },
  leszy: { nazwa: ['leszy', 'leszy', 'leszych'], atak: 7, zycie: 260, burzy: 0, szereg: 0, opis: 'Pan lasu' },
  gryf: { nazwa: ['gryf', 'gryfy', 'gryfów'], atak: 8, zycie: 230, burzy: 0, szereg: 0, opis: 'Pan gór' },
  zmora: { nazwa: ['Zmora', 'Zmory', 'Zmor'], atak: 8, zycie: 300, burzy: 5, szereg: 0, opis: 'Jest wszędzie tam, gdzie gęstnieje mgła' },
  kosciej: { nazwa: ['Kościej', 'Kościeje', 'Kościejów'], atak: 9, zycie: 340, burzy: 9, szereg: 0, opis: 'Umarł już tyle razy, że przestał liczyć' },
  zmij: { nazwa: ['Żmij', 'Żmije', 'Żmijów'], atak: 11, zycie: 380, burzy: 6, szereg: 0, opis: 'Pierwszy, który nauczył się latać we mgle' },
};
/** Jak kto walczy w polu: dokąd sięga, jak szybko idzie (1 to zwykły marsz), ile miejsca zajmuje i co ile sekund uderza. */
export interface WPolu { zasieg: number; predkosc: number; r: number; co: number }
const wPolu = (predkosc = 1, r = 0.48, zasieg = 0.5, co = 1): WPolu => ({ zasieg, predkosc, r, co });
export const POLE: Record<Ktokolwiek, WPolu> = {
  wojownik: wPolu(), lucznik: wPolu(1.05, 0.48, 11, 2), zbrojny: wPolu(0.85, 0.5), konny: wPolu(1.7, 0.7, 0.7), lowca: wPolu(1.1), taran: wPolu(0.65, 1.5, 0.6, 2), mlotnik: wPolu(0.85, 0.52), mglarz: wPolu(1, 0.48, 8, 2),
  turBojowy: wPolu(1, 1.05, 0.6, 1.5), katapulta: wPolu(0.6, 1.5, 17, 4), wilkOswojony: wPolu(1.55, 0.6), utopiecOswojony: wPolu(0.9, 0.6), ghulOswojony: wPolu(1.15, 0.6),
  pies: wPolu(1.7, 0.5),
  wilk: wPolu(1.5, 0.6), utopiec: wPolu(0.9, 0.6), ghul: wPolu(1.1, 0.6), leszy: wPolu(0.8, 1.4, 1, 1.5), gryf: wPolu(1.2, 1.6, 1, 1.5), zmora: wPolu(0.7, 1.4, 1.2, 1.5), kosciej: wPolu(0.7, 1.5, 1.2, 1.5), zmij: wPolu(0.75, 2.1, 1.4, 1.5),
};
export const BESTIE: Bestia[] = ['wilk', 'utopiec', 'ghul', 'leszy', 'gryf', 'zmora', 'kosciej', 'zmij'];
/** Co w polu daje przewagę. Wszystkie liczby widać też w panelu oddziału. */
export const WALKA = {
  /** Cios w plecy i ramię: tyle razy mocniejszy. */ odTylu: 1.5,
  /** Z wyższego tarasu bije się mocniej, pod górę słabiej, a strzały lecą dalej o tyle metrów na każdy poziom. */ zGory: 1.25, podGore: 0.8, dalejZGory: 2.5,
  /** Tarcza zatrzymuje część strzał, gdy leci z przodu. */ tarcza: 0.6,
  /** Łucznik, do którego ktoś dobiegł. */ zaBlisko: 2.6, strzelecZBliska: 0.35,
  /** Szarża: po tylu metrach biegu cios jest o tyle mocniejszy, ale kto wpadnie od przodu na włócznie, sam dostaje. */ rozbieg: 7, szarza: 16, naWlocznie: 13,
  /** Kto stał, gdy podszedł wróg, przez tyle sekund trzyma szereg i wychodzi najwyżej o tyle metrów. */ czeka: 4, przedSzereg: 3.2,
  /** Kto się wycofuje, biegnie trochę szybciej, więc da się oderwać od wroga. */ odwrot: 1.15,
  /** W wodzie idzie się tyle razy wolniej. */ wWodzie: 0.6,
  /** Pocisk katapulty rani też tych, którzy stoją obok. */ odlamki: 2.2,
  /** Na jaką odległość sięga mgła mglarzy. */ mglaSiega: 12,
  /** Po tylu spokojnych sekundach rany się goją: taka część zdrowia na sekundę, w osadzie szybciej. */ odpoczynek: 8, leczyPole: 0.008, leczyDom: 0.04,
};
/** Jak daleko kto widzi, w metrach; `wyzej` to dodatek za każdy poziom terenu. */
export const WZROK = { osada: [44, 48, 52], wieza: 34, oddzial: 24, ludzie: 13, zaloga: 28, straznica: 56, wyzej: 0.12 };
/** Czym płaci się za żołnierza i skąd wiadomo, jak go szkolić. */
export const SZKOLENIE: Record<Jednostka, { /** Materiały. */ koszt: number; /** Żywność, jeśli to nią się płaci. */ zywnosc?: number; praca: number; wymaga: string; /** Zwierzęta i bestie nie zabierają mieszkańca. */ bezLudzi?: boolean }> = {
  wojownik: { koszt: 10, praca: 8, wymaga: 'poziom Osada' },
  lucznik: { koszt: 18, praca: 9, wymaga: 'wieża w tej osadzie' },
  zbrojny: { koszt: 45, praca: 13, wymaga: 'skarb Żelazo' },
  konny: { koszt: 32, praca: 11, wymaga: 'skarb Konie' },
  lowca: { koszt: 20, praca: 10, wymaga: 'pokonane legowisko' },
  taran: { koszt: 110, praca: 20, wymaga: 'warsztat w tej osadzie' },
  mlotnik: { koszt: 60, praca: 14, wymaga: 'sojusz z Gwarkami' },
  mglarz: { koszt: 40, praca: 12, wymaga: 'sojusz z Mglarzami' },
  turBojowy: { koszt: 0, zywnosc: 75, praca: 14, wymaga: 'gród hodowców', bezLudzi: true },
  katapulta: { koszt: 140, praca: 20, wymaga: 'gród cieśli' },
  wilkOswojony: { koszt: 0, zywnosc: 45, praca: 12, wymaga: 'gród pogromców', bezLudzi: true },
  utopiecOswojony: { koszt: 0, zywnosc: 60, praca: 14, wymaga: 'gród pogromców', bezLudzi: true },
  ghulOswojony: { koszt: 0, zywnosc: 50, praca: 13, wymaga: 'gród pogromców', bezLudzi: true },
};
/** Żołnierze, których umie wyszkolić tylko gród z daną odnogą. */
export const Z_ODNOGI: Partial<Record<Jednostka, Odnoga>> = { turBojowy: 'hodowcy', katapulta: 'ciesle', wilkOswojony: 'pogromcy', utopiecOswojony: 'pogromcy', ghulOswojony: 'pogromcy' };
/** Tur na pastwisku i katapulta w puszczy: jaka część zwykłej ceny. */
export const TANIEJ_U_SIEBIE = 0.6;
/** Zwierzęta i taran nie podłożą ognia; robią to ludzie, a katapulta rzuca nim z daleka, także ponad murem. */
export const BEZ_OGNIA: Ktokolwiek[] = ['taran', 'turBojowy', 'wilkOswojony', 'utopiecOswojony', 'ghulOswojony', 'pies', 'wilk', 'utopiec', 'ghul', 'leszy', 'gryf', 'zmora', 'kosciej', 'zmij'];
/** Ludzie: tylko oni noszą zbroje i trofea, zostają weteranami i po śmierci wstają jako ghule. */
export const LUDZIE: Ktokolwiek[] = ['wojownik', 'lucznik', 'zbrojny', 'konny', 'lowca', 'mlotnik', 'mglarz'];
/** Machiny nie idą na bestie ani na pomoc: same się nie obronią. */
export const MACHINY: Jednostka[] = ['taran', 'katapulta'];
/** Wielkie cele, w które balista mierzy najpierw. */
export const DUZE: Ktokolwiek[] = ['taran', 'katapulta', 'turBojowy', 'leszy', 'gryf', 'zmora', 'kosciej', 'zmij'];
export const JEDNOSTEK = Object.keys(SZKOLENIE) as Jednostka[];
/** Szarża konnych rani tylko ludzi i bestie, więc mur zabiera im cały impet. */
export const SZARZA = { czas: 10, razy: 2, tur: 1.7 };
export const LOWCA_NA_BESTIE = 4;
/** O tyle każdy mglarz osłabia ciosy wroga i tyle najwyżej potrafią razem. */
export const MGLA_TLUMI = { kazdy: 0.04, najwyzej: 0.4 };
/** Załoga działającej strażnicy bije i wytrzymuje tyle razy więcej. */
export const OBRONA_STRAZNICY = 1.3;

// ───────── Obrona osad ─────────
/** Mur: dopóki stoi, obrońcom nic się nie dzieje. `zycie` to wytrzymałość jednego odcinka, bo pada tylko ten, w który biją. Indeks 0 to brak muru. */
export const MURY = [
  { nazwa: '', koszt: 0, praca: 0, zycie: 0, poziom: 0 },
  { nazwa: 'Palisada', koszt: 160, praca: 90, zycie: 440, poziom: 1 },
  { nazwa: 'Kamienny mur', koszt: 700, praca: 240, zycie: 1040, poziom: 2 },
];
/** Brama to najsłabsze miejsce muru: wytrzymuje taką część tego, co zwykły odcinek. */
export const BRAMA_SLABSZA = 0.7;
/** Nowy odcinek przesuniętego muru stoi od razu, ale zaczyna z taką częścią wytrzymałości. */
export const NOWY_ODCINEK = 0.5;
/** Zanim wyłom znów stanie się murem, trzeba uprzątnąć gruz: to tyle pracy, co odbudowa takiej części odcinka. */
export const GRUZ = 0.25;
/** Wytrzymałość głównego budynku na każdym poziomie i to, jak mocno strzela z niego straż. */
/** Ile miejsca i jak równego potrzebuje główny budynek nowej osady. */
export const OSADA_PLAC = { r: 6, spadek: 2.4 };
export const DWOR = { zycie: [140, 320, 640], atak: [1, 2, 3] };
export const WIEZA_BIJE = 1.5;
export const WIEZA_WYZEJ = 1.5;
/** Na ile metrów strzela wieża. */
export const WIEZA_SIEGA = 20;
/** Tyle wież pomieści osada na każdym poziomie. */
export const WIEZ = [0, 2, 4];
/** Bez walki mur i główny budynek odzyskują tyle na sekundę. */
export const NAPRAWA = 3;
/** Zburzona osada: część zapasów rywala, zwrot za budynki i część mieszkańców idą do zwycięzcy. */
export const ZDOBYCZ = { zapasy: 0.35, budynki: 0.5, ludzie: 0.3 };

/** Bitwa: na jaką odległość wszystko, co się bije, to jedno starcie, po ilu sekundach ciszy się kończy, z jak bliska osada bije na alarm i co ile sekund robi to znowu. */
export const BITWA = { zasieg: 34, cisza: 6, alarm: 30, znow: 60, ghule: 14 };
/** Lud, który pomaga sojusznikowi, oddaje mu oddział pod komendę na tyle sekund. */
export const POD_KOMENDA = 240;
/** Kiedy rywal proponuje, że się podda: najwcześniej w tej sekundzie i gdy ma mniej niż część `sila` siły
 * zwycięzcy albo przez `dlugo` sekund bez przerwy mniej niż część `slabnie`. */
export const KAPITULACJA = { od: 900, sila: 0.22, ponownie: 300, slabnie: 0.35, dlugo: 300 };

// ───────── Legowiska, wielkie miejsca i bossy ─────────
/** Kto mieszka w jamie danej wielkości i co się tam zdobywa. */
export const LEGOWISKA = [
  { nazwa: 'małe', ile: 3, lup: { material: 90, zywnosc: 40 } },
  { nazwa: 'średnie', ile: 7, lup: { material: 170, zywnosc: 80, ludzie: 2 }, glowa: true },
  { nazwa: 'duże', ile: 1, lup: { material: 320, zywnosc: 120, ludzie: 3 }, glowa: true },
] as { nazwa: string; ile: number; lup: Lup; /** Czy zostaje z niego głowa warta miejsca na głównym budynku. */ glowa?: boolean }[];
/** Moc wielkiego miejsca: masz ją, dopóki stoi tam Twoja załoga. */
export type Moc = 'lipa' | 'pradab' | 'wierzba' | 'glazy' | 'brama' | 'krater' | 'olbrzym';
/** Kolejność taka jak biomów w `swiat.ts`. */
export const WIELKIE: Moc[] = ['lipa', 'pradab', 'wierzba', 'glazy', 'brama', 'krater', 'olbrzym'];
export const MOCE: Record<Moc, string> = {
  lipa: 'Nowi mieszkańcy przybywają o połowę szybciej',
  pradab: 'Twoi żołnierze wytrzymują o 25% więcej',
  wierzba: 'Co drugi poległy żołnierz wraca do osady',
  glazy: 'Bossy z mgły zawsze idą na rywala',
  brama: 'Ludzie bez broni chodzą o połowę szybciej, a wojsko o 20%',
  krater: 'Twoi żołnierze biją o 25% mocniej',
  olbrzym: 'Twoje wojsko nie zjada zapasów',
};
export const LIPA_TEMPO = 1.5;
export const PRADAB_ZYCIE = 1.25;
export const BRAMA_SZYBCIEJ = 1.5;
export const BRAMA_WOJSKU = 1.2;
export const KRATER_ATAK = 1.25;
/** Pierwsze zajęcie wielkiego miejsca budzi bossa. Zbiera siły tyle sekund, potem rusza. Każdy następny jest mocniejszy. */
export const BOSSY: Boss[] = ['zmora', 'kosciej', 'zmij'];
export const BOSS = { zbiera: 80, predkosc: 2.4, mocniej: 0.3, lup: { material: 260, zywnosc: 160 } as Lup, /** Czego pozbawia osadę, która mu ulegnie. */ zabiera: 0.4 };
/** Trofeum bossa zostaje na zawsze przy głównym budynku. */
export const TROFEA: Record<Boss, { nazwa: string; daje: string }> = {
  zmora: { nazwa: 'Całun Zmory', daje: 'W każdej walce wróg zaczyna bić dopiero po 8 sekundach' },
  kosciej: { nazwa: 'Miecz Kościeja', daje: 'Mury i budynki rywala kruszą się 2 razy szybciej' },
  zmij: { nazwa: 'Łuska Żmija', daje: 'Strzały z wież i głównych budynków ranią Twoich ludzi o połowę słabiej' },
};
export const CALUN_CZAS = 8;
export const MIECZ_BURZY = 2;
export const LUSKA_CHRONI = 0.5;

// ───────── Ludy ─────────
/** Każdy lud mieszka w jednym biomie, chce czegoś innego i co innego umie. */
export type TypLudu = 'gwarkowie' | 'mglarze';
/** To, co gracz robi na mapie i co ludy oceniają. */
export type Czyn = 'legowisko' | 'boss' | 'budzi';
export interface OpisLudu {
  /** Mianownik, dopełniacz i narzędnik: Gwarkowie, Gwarków, z Gwarkami. */
  nazwa: [string, string, string];
  biom: number;
  /** Co przyjmują w darze i na wymianę, a co za to dają. */
  chce: 'zywnosc' | 'material';
  daje: 'zywnosc' | 'material';
  /** Ile biorą i ile oddają przy jednej wymianie. */
  wymiana: [number, number];
  jednostka: Jednostka;
  /** Kto pilnuje ich domu na początku partii. */
  wojsko: Partial<Record<Jednostka, number>>;
  mur: number; dwor: number;
  /** Obrażenia na sekundę z ich wież. */
  strzaly: number;
  /** O ile zmienia się przychylność za czyny na mapie. */
  ocenia: Partial<Record<Czyn, number>>;
  /** O co potrafią poprosić oprócz zapasów: które miejsca mają działać i czy chcą, żeby bić bestie. */
  prosi: { zajmij: TypLokacji[]; pokonaj: boolean };
  /** To, co dla sojusznika robi tylko ten lud. */
  czyn: { co: 'podkop' | 'mgla'; nazwa: string; /** Prosimy o kogo, o co: o podkop, o mgłę. */ biernik: string; opis: string };
  /** Co płacą na minutę po podbiciu i co zabiera ten, kto ich złupi. */
  hold: Lup;
  lup: Lup;
}
export const PODKOP = { kopie: 2, trwa: 20 };
/** Mgła nad osadą rywala: ilu Mglarzy ją niesie i ile sekund się trzyma. */
export const ZASLONA = { niesie: 2, trwa: 90 };
export const LUDY: Record<TypLudu, OpisLudu> = {
  gwarkowie: {
    nazwa: ['Gwarkowie', 'Gwarków', 'Gwarkami'], biom: TURNIE, chce: 'zywnosc', daje: 'material', wymiana: [60, 90], jednostka: 'mlotnik', wojsko: { mlotnik: 5 }, mur: 300, dwor: 200, strzaly: 2,
    ocenia: { legowisko: 8, boss: 15, budzi: -10 }, prosi: { zajmij: ['kopalnia', 'straznica'], pokonaj: true },
    czyn: { co: 'podkop', nazwa: 'Podkop', biernik: 'podkop', opis: `Dwóch kopie pod murem rywala przez ${PODKOP.trwa} s, a potem ten odcinek muru się zapada i zostaje wyłom` },
    hold: { material: 60 }, lup: { material: 600, zywnosc: 100, ludzie: 4 },
  },
  mglarze: {
    nazwa: ['Mglarze', 'Mglarzy', 'Mglarzami'], biom: TOPIEL, chce: 'material', daje: 'zywnosc', wymiana: [80, 70], jednostka: 'mglarz', wojsko: { mglarz: 7 }, mur: 0, dwor: 260, strzaly: 4,
    ocenia: { budzi: 15, boss: -6 }, prosi: { zajmij: ['zielarka', 'wierzba', 'glazy', 'pradab'], pokonaj: false },
    czyn: { co: 'mgla', nazwa: 'Mgła na wieże', biernik: 'mgłę na wieże', opis: `Dwóch zanosi mgłę nad osadę rywala i przez ${ZASLONA.trwa} s nikt stamtąd nie strzela: ani wieże, ani główny budynek` },
    hold: { zywnosc: 45 }, lup: { material: 250, zywnosc: 350, ludzie: 4 },
  },
};
/** Od tylu przychylności jest umowa, od tylu sojusz. Sojusz trwa, dopóki nie spadnie poniżej `SOJUSZ_DO` albo rywal nie ma o `PRZEWAGA` więcej. */
export const UMOWA = 30;
export const SOJUSZ = 70;
export const SOJUSZ_DO = 50;
export const PRZEWAGA = 10;
/** Ilu mieszkańców idzie w poselstwie i ile sekund rozmawiają. */
export const POSLOW = 2;
export const ROZMOWA = 6;
/** Pierwszy dar i to, ile razy większy musi być każdy następny. */
export const DAR = { ile: 40, drozej: 1.3, daje: 10 };
/** Posłowie z osady o kierunku Szlaki zdobywają tyle razy więcej przychylności za dar. */
export const POSLOWIE_SZLAKOW = 1.5;
/** Kto ma osadę o kierunku Szlaki, ten płaci za pomoc sojuszników tylko taką część przychylności. */
export const POMOC_SZLAKOW = 0.5;
/** Prośba: kiedy pierwsza, ile czekają, po jakim czasie następna, ile zapasów chcą i ile przychylności dają. */
export const PROSBA = { pierwsza: 100, czeka: 300, przerwa: 60, ile: 60, wiecej: 15, daje: 20 };
/** Ile przychylności kosztuje prośba sojusznika. */
export const CENA = { obrona: 10, atak: 25, czyn: 15 };
/** Co ile sekund mogą powtórzyć to, co umieją tylko oni. */
export const CZYN_CO = 240;
/** Po napaści nie rozmawiają przez tyle sekund. */
export const URAZA = 300;
/** O tyle spada przychylność u innych ludów po złupieniu sąsiadów. */
export const ZLUPIENIE_BOLI = 30;
/** Osadnicy na ruinach złupionego ludu mają z czego budować: tyle razy tańsze materiały. Ruiny liczą się w tym promieniu. */
export const RUINY = { taniej: 0.5, r: 12 };
/** Jak szybko przybywa im żołnierzy, jaką część mogą wysłać i kiedy rośnie ich osada. */
export const STAN_LUDU = { co: 18, wysyla: 0.5, najmniej: 3, progi: [4, 10], zaRozmiar: 2, zaCzas: 360 };
/** Ile tego, co mają, przysyłają na minutę komuś, z kim mają umowę, i ile sojusznikowi. */
export const HANDEL = { umowa: 8, sojusz: 16 };
/** Szlak targu do ludu, z którym jest umowa, na minutę. */
export const ZE_SZLAKU_LUDU = 10;
