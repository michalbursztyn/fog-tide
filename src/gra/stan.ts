// Stan gry i jej reguły, bez grafiki i bez losowości: te same rozkazy dają zawsze tę samą grę.
// Człowiek, bot, a później gracz po sieci wydają te same rozkazy i podlegają tym samym zakazom.
import { atan2, cos, hypot, sin } from '../mapa/liczby';
import { hash } from '../mapa/szum';
import { NAZWY, pole, type Punkt } from '../mapa/swiat';
import { Grody, type ZdarzenieGrodu } from './grody';
import { Kraina, oswoi, przeswit, opis, poleceniePoza, rozstaw, type Lokacja, type RozkazTerenu, type ZdarzenieTerenu } from './lokacje';
import { Ludy, type ZdarzenieLudu } from './ludy';
import { Mgla } from './mgla';
import { Ogien, type ZdarzenieOgnia } from './ogien';
import { obrys, obrysBudynku, odObrysu, odstep, przerwa, styk, type Obrys } from './obrys';
import { W_MURZE, ksztalt, odCudzego, odMuru, odcinekPrzy, pola, styka, wSrodku, wytycz, type Obwod } from './palisada';
import { dlugosc, odSchodow, schodyObok, type Dojscia, type Schody, type Teren } from './teren';
import { Trofea, rozkazTrofeum, type RozkazTrofeum, type TrofeaOsady, type Zegary, type ZdarzenieTrofeum } from './trofea';
import { Pory, type ZdarzeniePory } from './pory';
import { ile } from './walka';
import { Wojna, rozkazWojska, type RozkazWojska, type ZdarzenieWojny } from './wojna';
import {
  KANTOR, KLATKI, SZYB, TREBUSZ, ZAGRODA, BRAMA_SLABSZA, DOZYNKI, KUCHNIA, MOST, NOWY_ODCINEK, OGIEN, BUDYNKI, DO_PRACY, DO_SKALY, DO_WODY, DROZSI_NAJEMNICY, DRUGI_MUR, DRZEW_NA_DRWALA, DWOR, GLEBOKO, KAPITULACJA, KOMPANIA, KURS, ODNOGI, PASTWISKA, PUSZCZA, STARE_ZIEMIE, TANIEJ_U_SIEBIE, WYKOP, Z_PRZYSTANI, odnogi, INNY_BIOM, JE, KARCZMA, KIERUNKI, LIPA_TEMPO, LUDZI_Z_WOLAMI, MURY, MUR_RZEMIOSLA, MIEJSC_Z_WAPNEM, NA_START, NAJMNIEJ_LUDZI, NA_NOWEGO, ODCHODZI, ODSTEP,
  ODSTEP_OBCY, OSADA_PLAC, POZIOMY_OSADY, PREMIA_MLYNA, PREMIA_MLYNA_WYZEJ, PREMIA_POLA_NIZEJ, PREMIA_LANU, BOKOW_LANU, PREMIA_WARSZTATU, PRZYROST, RUINY, SPADEK, SPADEK_ZE_SMOLA, SPICHLERZ, STRAZ, SZKOLENIE, SZLAKOW, SZYBCIEJ_ZE_SMOLA, TEMPO_ZYWNOSCI, TIK, WIEZ, WODA_ZE_SMOLA, WOLNIEJ_NA_OSADE,
  BALISTA, CIESIELNIA, DLUGIE_IZBY, DLUGIE_SMIGI, DLUGI_DOM, GLEBSZY_WYKOP, KAMIENIARZE, KUZNIA, LATARNIA, LESNICZOWKA, MACHINY, PASTWISKO, PIEKARNIA, PLON_ZYWNOSCI, PRZEROBKA, PRZEWOZNICY, SKLAD, STRAZNICY, STRZELNICA, TARTAK, TROJPOLOWKA, ULEPSZA_OD, ULEPSZENIA, WIEZA_BIJE, WIEZA_SIEGA, WIEZA_WYZEJ,
  WIECEJ_WOJSKA, W_KOSZARACH, Z_CHRUSTU, Z_DRWALA, Z_KAMIENIOLOMU, Z_POLA, ZE_SZLAKU, ZE_SZLAKU_LOKACJI, ZE_SZLAKU_LUDU, ZIEMIA, ZIEMIA_Z_POPIOLEM, ZDOBYCZ, ZNIZKA_RZEMIOSLA, ZNIZKA_SZLAKOW, ZNIZKA_WOJNY, ZOSTAJE, ZWROT, kosztOsadnikow,
  type Boss, type Jednostka, type Ktokolwiek, type Kierunek, type Lup, type Odnoga, type Rodzaj, type Ulepszenie,
} from './zasady';

export interface Gracz {
  id: number; nazwa: string; zywnosc: number; material: number;
  /** Bilans na minutę z ostatniego kroku. */
  bilans: { zywnosc: number; material: number };
  /** Bossy, które pokonał; każdy zostawia trofeum na zawsze. */
  trofea: Boss[];
  /** Czy zdobył już jakieś legowisko: od tej chwili szkoli łowców. */
  pokonal: boolean;
  /** Jaką część zwykłych zbiorów dostaje: tylko rywal na innym poziomie niż Zwykły ma tu coś innego niż 1. */
  zbiera: number;
  /** Od której sekundy może znów zaproponować, że się podda. */
  podda: number;
}
export interface Osada extends Punkt {
  id: number; gracz: number; nazwa: string; biom: number;
  /** 0 obóz, 1 osada, 2 gród. */
  poziom: number; kierunek: Kierunek | null; odnoga: Odnoga | null;
  ludzie: number;
  /** Dokąd idą świeżo wyszkoleni; null znaczy, że zostają w osadzie. */
  zbiorka: Punkt | null;
  /** Mur: 0 brak, 1 palisada, 2 kamienny. Ile zostało głównemu budynkowi. */
  mur: number; dwor: number;
  /** Którędy biegnie mur i ile zostało każdemu odcinkowi; wytyczony już wtedy, gdy zaczyna się budowa. */
  obwod: Obwod | null;
  /** Ile zostało drugiemu murowi twierdzy. */
  drugiMur: number;
  /** Kiedy ostatnio trafił w mur trebusz rywala. */
  ostrzal: number;
  /** Kopacze: czego szukają i za ile sekund coś znajdą. Kupcy: za ile sekund stawi się następna kompania. */
  kopie: 'zapasy' | 'bron'; znajdzie: number; kompania: number;
  /** Trwająca budowa muru. */
  umacnia: { praca: number; razem: number } | null;
  /** Ile sekund do następnego mieszkańca i do odejścia z głodu. */
  przybedzie: number; odejdzie: number;
  /** Trwające ulepszenie głównego budynku. */
  ulepsza: { kierunek: Kierunek; odnoga: Odnoga | null; praca: number; razem: number } | null;
  /** Kto się teraz szkoli, po kolei, i ile trwa już szkolenie pierwszego. */
  szkoli: { kolejka: Jednostka[]; czas: number };
  /** Wolni ludzie po obsadzeniu pracy; to oni budują. Ilu z nich gasi teraz pożary. */
  wolni: number; gasi: number;
  /** Za ile sekund ktoś w karczmie opowie o nieznanym miejscu. */
  plotka: number;
  /** Co wisi na głównym budynku, zegary nagród za to i która z kolei paczka ofert leży na jarmarku. */
  trofea: TrofeaOsady; zegar: Zegary; jarmark: { nr: number; wzieta: boolean };
}
export interface Budynek extends Punkt {
  id: number; rodzaj: Rodzaj; osada: number; obrot: number;
  /** Ile pracy zostało do końca budowy; 0 to gotowy. */
  budowa: number; pracuje: number; wydajnosc: number; wstrzymany: boolean;
  /** Jak dobre jest to miejsce; liczone co sekundę, bo zmienia się tylko z otoczeniem. */
  jakosc: number;
  /** Jak mocno się pali (0 to wcale, 1 najmocniej), jaka część już spłonęła, od ilu sekund płonie i ilu ludzi go gasi. */
  ogien: number; spalone: number; plonie: number; gasi: number;
  /** Ile osobosekund podpalacze już się tu uwijają. Płonącą smołę gasi się dłużej. */
  podlozony: number; smola: boolean;
  /** Jedno z dwóch ulepszeń, wybrane na stałe, i to, które właśnie powstaje. */
  ulepszenie: Ulepszenie | null; przerabia: { na: Ulepszenie; praca: number; razem: number } | null;
  /** Tylko dla schodów i mostów: skąd i dokąd prowadzą. */
  schody?: Schody;
}
export interface Wyprawa {
  id: number; gracz: number; z: number; ludzie: number; /** Materiały na nową osadę: przepadają, gdy ktoś ich napadnie. */ wiezie: number; droga: Punkt[]; dlugosc: number; przeszla: number; cel: Punkt;
}
/** Wozy targu: `do` to numer osady albo obsadzonej lokacji. */
export interface Szlak { targ: number; z: number; do: number; droga: Punkt[]; dlugosc: number; daje: number; /** Most, przez który jadą wozy. */ most?: number }
export type Zdarzenie =
  | { typ: 'gotowe'; budynek: number } | { typ: 'przerobiony'; budynek: number } | /** Tartak wyciął ostatnie drzewo w zasięgu. */ { typ: 'bezLasu'; budynek: number } | { typ: 'ulepszona' | 'zalozona' | 'glod' | 'umocniona'; osada: number } | { typ: 'wyszkolony'; osada: number; jednostka: Jednostka } | { typ: 'wyszli'; wyprawa: number }
  | { typ: 'wykopane'; osada: number; lup?: Lup; uzbrojeni?: number } | { typ: 'poddaje'; gracz: number } | { typ: 'odmowa'; gracz: number }
  /** Podróżni opowiedzieli w karczmie o lokacji albo o osadzie rywala. */
  | { typ: 'plotka'; osada: number; miejsce: number }
  | { typ: 'koniec'; wygral: number } | ZdarzenieOgnia | ZdarzenieGrodu | ZdarzenieTrofeum | ZdarzenieTerenu | ZdarzenieWojny | ZdarzenieLudu | ZdarzeniePory;

export type Rozkaz =
  | { typ: 'buduj'; osada: number; rodzaj: Rodzaj; x: number; z: number; obrot: number }
  /** Do poziomu Osada potrzebny jest kierunek, a do poziomu Gród jego odnoga. */
  | { typ: 'ulepsz'; osada: number; kierunek?: Kierunek; odnoga?: Odnoga }
  | { typ: 'kop'; osada: number; czego: 'zapasy' | 'bron' }
  /** Kupcy: co chcesz dostać. */
  | { typ: 'handluj'; osada: number; po: 'zywnosc' | 'material' | 'kompania' }
  | { typ: 'poddaj' }
  | { typ: 'przyjmij'; zgoda: boolean }
  | { typ: 'osadnicy'; osada: number; x: number; z: number }
  | { typ: 'szkol'; osada: number; jednostka: Jednostka }
  | { typ: 'umocnij'; osada: number }
  | { typ: 'wstrzymaj'; budynek: number }
  | { typ: 'rozbierz'; budynek: number }
  /** Ulepsza budynek na jeden z dwóch sposobów; dopóki trwa praca, można ją przerwać i odzyskać materiały. */
  | { typ: 'przerob'; budynek: number; na: Ulepszenie }
  | { typ: 'przerwij'; budynek: number }
  | RozkazTrofeum
  | RozkazWojska
  | RozkazTerenu;

/** Nazwy osad według krainy, w kolejności biomów ze `swiat.ts`. */
const NAZWY_OSAD = [
  ['Olszyny', 'Zawodzie', 'Jarząbki', 'Rogoźno', 'Brzegi'],
  ['Dębowiec', 'Borowa', 'Czarnolas', 'Sowiniec', 'Zarębie'],
  ['Mokradła', 'Trzciniec', 'Żabieniec', 'Grobla', 'Bagienko'],
  ['Wrzosowo', 'Wichrowo', 'Pustkowie', 'Wilcze Doły', 'Jałowiec'],
  ['Skałka', 'Przełaz', 'Zagórze', 'Krzemień', 'Orle'],
  ['Pogorzel', 'Żarnowo', 'Smolnica', 'Popielec', 'Węglisko'],
  ['Kamionka', 'Biała Góra', 'Kostrzyca', 'Wapienniki', 'Kurhany'],
  ['Podgrodzie', 'Lipiny', 'Brzezina', 'Zielona', 'Łąki'],
];
export const PROMIEN_DWORU = [4.4, 5.2, 6];
/** Dokąd sięga okolica osady: stąd widać wroga i stąd bronią jej wieże. Mur biegnie bliżej, tam gdzie stoją budynki. */
export const granica = (poziom: number) => POZIOMY_OSADY[poziom].teren + 4.5;
/** Tyle miejsca zostaje dookoła głównego budynku: tam leżą skarby i chodzą ludzie. */
export const DZIEDZINIEC = PROMIEN_DWORU[2] + 1.2;
const odl = (a: Punkt, b: Punkt) => hypot(a.x - b.x, a.z - b.z);

export class Stan {
  czas = 0;
  gracze: Gracz[] = [];
  osady: Osada[] = [];
  budynki: Budynek[] = [];
  wyprawy: Wyprawa[] = [];
  szlaki: Szlak[] = [];
  /** Lokacje, stada i ludzie poza osadami. */
  readonly kraina: Kraina;
  readonly wojna: Wojna;
  /** Pożary: kto podpala, kto gasi i co spłonęło. */
  readonly ogien: Ogien;
  /** Ludy, które mieszkają na mapie i mają własne zdanie o graczach. */
  readonly ludy: Ludy;
  /** Trofea osad: co leży na mapie, kto co niesie i co z tego mają osady. */
  readonly trofea: Trofea;
  /** Budynki odnóg: zagroda, szyb, trebusz i wrota we mgle. */
  readonly grody: Grody;
  /** Pora roku i to, co ze sobą przynosi. */
  readonly pory: Pory;
  /** Kto co widzi i co już odkrył. */
  readonly mgla: Mgla;
  /** Zgliszcza zburzonych osad. */
  zgliszcza: (Punkt & { poziom: number })[] = [];
  /** Kto wygrał; null, dopóki na mapie jest więcej niż jeden gracz. */
  wygral: number | null = null;
  /** Kto prosi o koniec wojny i czeka na odpowiedź. */
  poddaje: number | null = null;
  /** Rośnie przy każdej zmianie, którą widać na mapie. */
  wersja = 0;
  zdarzenia: Zdarzenie[] = [];
  readonly wyciete: Uint8Array;
  /** Drzewa posadzone przez leśniczych: gdzie i o której sekundzie. */
  posadzone: (Punkt & { od: number })[] = [];
  private nast = 1;
  private readonly dojsciaZ = new Map<number, Dojscia>();
  private readonly dojsciaL = new Map<number, Dojscia>();
  /** Tylko najbliższa okolica osady: na pytania o drogę do pracy wystarcza, a liczy się kilkanaście razy szybciej. */
  private readonly okolice = new Map<number, Dojscia>();
  /** Drogi od najbliższego z miejsc, z których wychodzą ludzie latarników: po jednej tablicy na gracza. */
  private readonly ujscia = new Map<number, { klucz: string; d: Dojscia }>();
  private readonly nadWoda = new Map<number, number>();

  constructor(readonly teren: Teren, nazwy: string[]) {
    this.wyciete = new Uint8Array(teren.drzewa.length);
    this.pory = new Pory(this);
    nazwy.forEach((nazwa, id) => {
      this.gracze.push({ id, nazwa, zywnosc: NA_START.zywnosc, material: NA_START.material, bilans: { zywnosc: 0, material: 0 }, trofea: [], pokonal: false, zbiera: 1, podda: KAPITULACJA.od });
      const p = teren.swiat.starty[id];
      this.zaloz(id, p.x, p.z, NA_START.ludzie);
    });
    const miejsca = rozstaw(teren, this.osady.slice(0, 2).map((o) => this.dojscia(o).koszt));
    for (const m of miejsca) this.wytnij(m.x, m.z, przeswit(m.typ));
    this.kraina = new Kraina(this, () => this.nast++, miejsca);
    this.ludy = new Ludy(this);
    this.ogien = new Ogien(this);
    this.wojna = new Wojna(this, () => this.nast++);
    this.trofea = new Trofea(this, () => this.nast++);
    this.grody = new Grody(this);
    this.mgla = new Mgla(this);
    this.przebuduj();
    this.wojna.zasiedl();
    this.kraina.przelicz();
    this.mgla.przelicz();
  }

  // ───────── Odczyt ─────────
  osada(id: number): Osada { return this.osady.find((o) => o.id === id)!; }
  budynek(id: number): Budynek | undefined { return this.budynki.find((b) => b.id === id); }
  osadyGracza(g: number): Osada[] { return this.osady.filter((o) => o.gracz === g); }
  /** Budynki każdej osady, spisane raz i trzymane do następnej zmiany w `budynki`. */
  private spis = new Map<number, Budynek[]>();
  budynkiOsady(id: number): Budynek[] { return this.spis.get(id) ?? this.spis.set(id, this.budynki.filter((b) => b.osada === id)).get(id)!; }
  /** Budynki, które działają: ani w budowie, ani w ogniu. */
  gotowe(id: number, rodzaj: Rodzaj): Budynek[] { return this.budynkiOsady(id).filter((b) => b.rodzaj === rodzaj && !b.budowa && !b.ogien); }
  /** Ulepszone budynki tego rodzaju, które działają: stoją, nie płoną i ma w nich kto pracować. */
  ulepszone(o: Osada, u: Ulepszenie): Budynek[] { return this.gotowe(o.id, ULEPSZENIA[u].z).filter((b) => b.ulepszenie === u && (b.pracuje > 0 || !BUDYNKI[b.rodzaj].ludzie)); }
  dziala(o: Osada, u: Ulepszenie): boolean { return this.ulepszone(o, u).length > 0; }
  /** Kamień i woda nie płoną, a pastwisko to sama trawa. */
  niepalny(b: Budynek): boolean { return !!BUDYNKI[b.rodzaj].niepalny || b.ulepszenie === 'pastwisko'; }
  /** Dom pod dachówką: w jego osadzie działa cegielnia. */
  dachowki(b: Budynek): boolean { return b.rodzaj !== 'pole' && this.gotowe(b.osada, 'cegielnia').length > 0; }
  /** Ile materiałów włożono w ten budynek, licząc po zwykłych cenach. */
  wartosc(b: Budynek): number { return BUDYNKI[b.rodzaj].koszt + (b.ulepszenie ? PRZEROBKA[b.rodzaj]!.koszt : 0); }
  /** Kto strzela w tej osadzie do wrogów: główny budynek, wieże i domy strażników. */
  strzelcy(o: Osada): { id: number; x: number; z: number; wys: number; zasieg: number; sila: number; balista?: boolean; odlamki?: number }[] {
    const dalej = this.dziala(o, 'latarnia') ? LATARNIA.dalej : 0, out: ReturnType<Stan['strzelcy']> = [{ id: o.id, x: o.x, z: o.z, wys: 6 + o.poziom * 2, zasieg: granica(o.poziom) + 3 + dalej, sila: DWOR.atak[o.poziom] }];
    for (const b of this.gotowe(o.id, 'wieza')) if (b.pracuje >= BUDYNKI.wieza.ludzie) {
      const wyzej = this.wyzej(o, b.x, b.z) > 0, balista = b.ulepszenie === 'balista';
      out.push({ id: b.id, x: b.x, z: b.z, wys: 7, zasieg: WIEZA_SIEGA + (wyzej ? 4 : 0) + (balista ? BALISTA.dalej : 0) + dalej, sila: WIEZA_BIJE * (wyzej ? WIEZA_WYZEJ : 1), balista: balista || undefined });
    }
    for (const b of this.ulepszone(o, 'straznicy')) out.push({ id: b.id, x: b.x, z: b.z, wys: 3, zasieg: STRAZNICY.siega + dalej, sila: STRAZNICY.sila });
    const trebusz = this.grody.budynek(o, 'trebusz');
    if (trebusz) out.push({ id: trebusz.id, x: trebusz.x, z: trebusz.z, wys: 6, zasieg: TREBUSZ.obrona, sila: TREBUSZ.sila, odlamki: TREBUSZ.odlamki });
    return out;
  }
  /** Ile szlaków obsłuży ten targ i ile razy więcej przywozi każdy z nich. */
  ileSzlakow(o: Osada, targ: Budynek): number { return SZLAKOW[Math.max(0, o.poziom - 1)] + (targ.ulepszenie === 'sklad' ? SKLAD : 0); }
  zeSzlaku(targ: Budynek): number { return targ.ulepszenie === 'przewoznicy' ? PRZEWOZNICY : 1; }
  /** Ile żywności na minutę zjadają mieszkańcy tej osady, razem z tymi, którzy się szkolą. */
  jedza(o: Osada): number { return (o.ludzie + o.szkoli.kolejka.length) * (this.dziala(o, 'piekarnia') ? PIEKARNIA : 1); }
  /** Ile drzew rośnie w tym kole: starych, których nikt nie wyciął, i posadzonych. */
  drzew(p: Punkt, r: number): number { return this.teren.drzewaW(p.x, p.z, r).reduce((n, i) => n + (this.wyciete[i] ? 0 : 1), 0) + this.posadzone.filter((d) => odl(d, p) <= r).length; }
  /** Leśniczówka, w której lesie kryje się oddział stojący w tym miejscu. Za własnym murem nikt się nie chowa: stamtąd biegnie się go bronić. */
  wLesie(g: number, p: Punkt): Budynek | undefined {
    if (this.osady.some((o) => o.gracz === g && o.mur && o.obwod && wSrodku(o.obwod, p.x, p.z))) return undefined;
    const b = this.budynki.find((q) => q.ulepszenie === 'lesniczowka' && !q.budowa && !q.ogien && odl(q, p) <= BUDYNKI.drwal.zasieg! && this.osada(q.osada).gracz === g);
    return b && this.drzew(p, LESNICZOWKA.wokol) >= LESNICZOWKA.drzew ? b : undefined;
  }
  /** Jaką część zwykłych strat w zapasach ponosi ta osada: spichlerz zmniejsza je o połowę. */
  traci(o: Osada): number { return this.gotowe(o.id, 'spichlerz').length ? SPICHLERZ.traci : 1; }
  /** Czy w osadzie działa karczma. */
  karczma(o: Osada): boolean { return this.gotowe(o.id, 'karczma').some((b) => b.pracuje > 0); }
  usunBudynki(ktore: Budynek[]): void { this.budynki = this.budynki.filter((b) => !ktore.includes(b)); this.spis.clear(); this.przebuduj(); }
  /** Żołnierze omijają domy: po każdej budowie i rozbiórce teren dowiaduje się, gdzie coś stoi. */
  private przebuduj(): void {
    this.teren.zabuduj([
      ...this.osady.map((o) => ({ x: o.x, z: o.z, r: PROMIEN_DWORU[o.poziom] - 0.4 })),
      ...(this.ludy?.lista ?? []).filter((l) => !l.miejsce.pusta).map(({ miejsce: m }) => ({ x: m.x, z: m.z, r: 2.6 })),
    ], this.budynki.filter((b) => b.rodzaj !== 'pole' && !b.schody).map((b) => { const q = obrysBudynku(b); return { ...q, a: q.a - 0.4, b: q.b - 0.4 }; }));
  }
  /** Osady, które gracz ma i które są w drodze. */
  ileOsad(g: number): number { return this.osadyGracza(g).length + this.wyprawy.filter((w) => w.gracz === g).length; }
  miejsc(o: Osada): number { const p = POZIOMY_OSADY[o.poziom]; const chaty = this.gotowe(o.id, 'chata'); return p.miejsce + chaty.length * (p.chata + (this.kraina.ma(o.gracz, 'wapno') ? MIEJSC_Z_WAPNEM : 0)) + chaty.filter((b) => b.ulepszenie === 'dlugiDom').length * DLUGI_DOM[o.poziom]; }
  /** Wszyscy, którzy tu mieszkają, także ci, którzy są teraz poza osadą. */
  mieszkancy(o: Osada): number { return o.ludzie + this.kraina.poza(o.id).ludzie; }
  /** Ilu ludzi potrzeba do pełnej pracy; skarby potrafią tę liczbę zmniejszyć. */
  rak(g: number, r: Rodzaj): number {
    const { ludzie } = BUDYNKI[r];
    if (r === 'pole') return this.kraina.ma(g, 'woly') ? LUDZI_Z_WOLAMI : ludzie;
    return (r === 'drwal' || r === 'kamieniolom') && this.kraina.ma(g, 'zelazo') ? ludzie - 1 : ludzie;
  }
  /** Ilu ludzi potrzebuje do pełnej pracy ten budynek. */
  rakDo(b: Budynek): number { return b.ulepszenie === 'pastwisko' ? PASTWISKO.ludzie : this.rak(this.osada(b.osada).gracz, b.rodzaj); }
  /** Pole, na którym zimą nie ma nic do roboty. */
  spi(b: Pick<Budynek, 'rodzaj'>): boolean { return b.rodzaj === 'pole' && this.pory.odlogiem; }
  /** Ilu z tych, którzy są teraz wolni, wróci na wiosnę na pola. */
  wrocaNaPola(o: Osada): number { return this.pory.odlogiem ? Math.min(o.wolni, this.budynkiOsady(o.id).reduce((n, b) => n + (this.spi(b) && !b.budowa && !b.wstrzymany ? this.rakDo(b) : 0), 0)) : 0; }
  /** Żołnierze tej osady, także ci w drodze i na służbie w lokacjach. */
  wojskaOsady(o: Osada): number { return this.wojna.zDomu(o.id) + this.kraina.poza(o.id).wojownicy; }
  miejscWojownikow(o: Osada): number { return Math.round(STRAZ[o.poziom] * ((o.kierunek && WIECEJ_WOJSKA[o.kierunek]) || 1)) + this.gotowe(o.id, 'koszary').reduce((n, b) => n + W_KOSZARACH + (b.ulepszenie === 'izby' ? DLUGIE_IZBY : 0), 0); }
  /** Tyle razy wolniej rosną i szkolą osady gracza, który ma ich wiele. */
  private wolniej(gracz: number): number { return 1 + WOLNIEJ_NA_OSADE * (this.osadyGracza(gracz).length - 1); }
  /** Ile sekund trwa w tej osadzie szkolenie jednego żołnierza. */
  czasSzkolenia(o: Osada, kto: Jednostka): number { return (SZKOLENIE[kto].praca * this.wolniej(o.gracz) * (this.dziala(o, 'strzelnica') ? STRZELNICA : 1)) / (o.kierunek === 'wojna' && o.poziom === 2 ? 2 : 1); }
  /** Co ile sekund przybywa ktoś w tej osadzie. */
  tempo(o: Osada): number {
    return ((PRZYROST * this.wolniej(o.gracz)) / (this.kraina.ma(o.gracz, 'lipa') ? LIPA_TEMPO : 1)) * (o.kierunek === 'zywnosc' ? TEMPO_ZYWNOSCI[o.poziom - 1] : 1) * (this.karczma(o) ? KARCZMA.czeka : 1);
  }
  private znizka(o: Osada): number { return (o.kierunek === 'rzemioslo' ? ZNIZKA_RZEMIOSLA[o.poziom - 1] : 1) * this.trofea.cegly(o.gracz); }
  kosztBudynku(o: Osada, r: Rodzaj): number { return Math.round(BUDYNKI[r].koszt * this.znizka(o)); }
  /** Ile kosztuje w tej osadzie ulepszenie takiego budynku. */
  kosztPrzerobki(o: Osada, r: Rodzaj): number { return Math.round((PRZEROBKA[r]?.koszt ?? 0) * this.znizka(o)); }
  kosztUlepszenia(o: Osada): number { return Math.round((POZIOMY_OSADY[o.poziom + 1]?.koszt ?? 0) * this.znizka(o)); }
  kosztOdbudowy(o: Osada, l: Lokacja): number { return Math.round((opis(l).koszt ?? 0) * this.znizka(o)); }
  kosztMuru(o: Osada): number { return Math.round((MURY[o.mur + 1]?.koszt ?? 0) * this.znizka(o) * (this.dziala(o, 'kamieniarze') ? KAMIENIARZE.koszt : 1)); }
  /** Ile wytrzyma jeden odcinek muru tej osady; `poziom` pozwala zapytać o następny. */
  zycieMuru(o: Osada, poziom = o.mur): number { return MURY[poziom].zycie * (o.kierunek === 'rzemioslo' ? MUR_RZEMIOSLA : 1); }
  zycieOdcinka(o: Osada, brama: boolean, poziom = o.mur): number { return this.zycieMuru(o, poziom) * (brama ? BRAMA_SLABSZA : 1); }
  /** Mur, który naprawdę stoi; null, gdy go nie ma albo dopiero się buduje. */
  murOsady(o: Osada): Obwod | null { return o.mur ? o.obwod : null; }
  /** Ile zostało najsłabszemu odcinkowi, pod który da się podejść; 0, gdy jest wyłom albo nie ma muru. */
  najslabszy(o: Osada): number { const w = this.murOsady(o); return w ? Math.max(0, Math.min(...w.odcinki.filter((q) => q.dostep).map((q) => q.zycie))) : 0; }
  /** Teren dowiaduje się, gdzie stoją mury, bramy i wyłomy: tego trzymają się wszystkie drogi. */
  ogrodz(): void { this.teren.ogrodz(this.osady.flatMap((o) => { const w = this.murOsady(o); return w ? pola(w, o.gracz) : []; })); }
  /** Jak pobiegnie mur, gdy stanie dookoła tego, co jest teraz w osadzie, i jeszcze tych budynków. */
  planMuru(o: Osada, nowe?: (Obrys & { rodzaj: Rodzaj })[]): Obwod { return wytycz(this, o, ksztalt(this, o, o.obwod ?? undefined, nowe), o.obwod); }
  /** Czy mur stoi na drodze temu budynkowi albo zostawia za sobą coś, co ma otaczać. */
  zaMurem(o: Osada, q: Obrys & { rodzaj: Rodzaj }): boolean { const w = o.obwod; return !!w && (styka(w, q) || (W_MURZE.has(q.rodzaj) && !wSrodku(w, q.x, q.z))); }
  /** Osada wyrosła poza mur: cieśle go przesuwają. W czasie bitwy nikt tego nie robi. */
  private poszerz(o: Osada): void {
    const w = o.obwod;
    if (!w || this.wojna.bitwa(o.id)) return;
    const blisko = this.budynki.filter((b) => odl(b, o) < w.najdalej + 14), schody = blisko.some((b) => b.schody && !b.budowa && wSrodku(w, b.schody.dol.x, b.schody.dol.z) !== wSrodku(w, b.schody.gora.x, b.schody.gora.z) && !w.odcinki.some((q) => q.brama && odl(q, b) < 4));
    if (!schody && !blisko.some((b) => !b.schody && (b.osada === o.id || !W_MURZE.has(b.rodzaj)) && this.zaMurem(o, { ...obrysBudynku(b), rodzaj: b.osada === o.id ? b.rodzaj : 'pole' }))) return;
    const n = this.planMuru(o);
    if (!schody && n.r.every((v, i) => v === w.r[i])) return;
    for (const q of n.odcinki) {
      const st = Math.abs(odMuru(w, q.x, q.z)) < 1.2 ? odcinekPrzy(w, q) : null, pelne = this.zycieOdcinka(o, q.brama);
      q.zycie = !o.mur ? 0 : st ? Math.min(pelne, st.zycie > 0 ? (st.zycie / this.zycieOdcinka(o, st.brama)) * pelne : st.zycie) : pelne * NOWY_ODCINEK;
    }
    o.obwod = n; this.ogrodz(); this.zMuru(o); this.wersja++;
  }
  kosztJednostki(o: Osada, j: Jednostka): { material: number; zywnosc: number } {
    const usiebie = (j === 'turBojowy' && PASTWISKA.includes(o.biom)) || (j === 'katapulta' && PUSZCZA.includes(o.biom)) ? TANIEJ_U_SIEBIE : 1, k = usiebie * (o.kierunek === 'wojna' ? ZNIZKA_WOJNY : o.kierunek === 'szlaki' ? DROZSI_NAJEMNICY : 1) * (SZKOLENIE[j].bezLudzi && this.grody.budynek(o, 'klatki') ? KLATKI.cena : 1);
    const zwarsztatu = (this.dziala(o, 'kuznia') ? KUZNIA : 1) * (MACHINY.includes(j) && this.dziala(o, 'ciesielnia') ? CIESIELNIA.machiny : 1);
    return { material: Math.round(SZKOLENIE[j].koszt * k * zwarsztatu), zywnosc: Math.round((SZKOLENIE[j].zywnosc ?? 0) * k) };
  }
  /** Ile wytrzyma drugi mur twierdzy; 0, gdy osada nie jest twierdzą. */
  zycieDrugiegoMuru(o: Osada): number { return o.odnoga === 'twierdza' ? DRUGI_MUR.zycie + DRUGI_MUR.wyzej * this.teren.poziom(o.x, o.z) : 0; }
  /** Co ile sekund kopacze coś tu znajdą. */
  coIleWykop(o: Osada): number { return (STARE_ZIEMIE.includes(o.biom) ? WYKOP.stareZiemie : WYKOP.co) * (this.grody.budynek(o, 'szyb') ? SZYB.czeka : 1); }
  /** Różne krainy, w których gracz ma osady: im więcej, tym lepszy kurs u kupców. */
  krain(g: number): number { return new Set(this.osadyGracza(g).map((o) => o.biom)).size; }
  kurs(g: number): number { return Math.min(KURS.bierze, KURS.daje + KURS.zaKraine * (this.krain(g) - 1)); }
  /** Jak silny jest gracz: ludzie, wojsko i to, co zbudował. */
  sila(g: number): number { return this.osadyGracza(g).reduce((n, o) => n + this.mieszkancy(o) + this.wojskaOsady(o) * 2 + o.poziom * 10, 0); }
  /** Czy ta osada umie szkolić taką jednostkę. */
  umie(o: Osada, j: Jednostka): boolean {
    if (!o.poziom) return false;
    if (j === 'lucznik') return this.gotowe(o.id, 'wieza').length > 0;
    if (j === 'zbrojny') return this.kraina.ma(o.gracz, 'zelazo');
    if (j === 'konny') return this.kraina.ma(o.gracz, 'konie');
    if (j === 'lowca') return this.gracze[o.gracz].pokonal;
    if (j === 'mlotnik') return this.ludy.sojusz(o.gracz, 'gwarkowie');
    if (j === 'mglarz') return this.ludy.sojusz(o.gracz, 'mglarze');
    if (j === 'turBojowy') return o.odnoga === 'hodowcy';
    if (j === 'katapulta') return o.odnoga === 'ciesle';
    if (j === 'wilkOswojony' || j === 'utopiecOswojony' || j === 'ghulOswojony') return o.odnoga === 'pogromcy' && (oswoi(o.biom) === j || !!this.grody.budynek(o, 'klatki'));
    return j !== 'taran' || this.gotowe(o.id, 'warsztat').length > 0;
  }
  kosztOsady(o: Osada, gdzie?: Punkt): { ludzie: number; material: number; zywnosc: number } {
    const k = kosztOsadnikow(this.ileOsad(o.gracz)), z = o.kierunek === 'szlaki' ? ZNIZKA_SZLAKOW[o.poziom - 1] : 1, ruiny = gdzie && this.ludy.ruiny(gdzie) ? RUINY.taniej : 1;
    return { ludzie: Math.ceil(k.ludzie * z), material: Math.round(k.material * z * ruiny), zywnosc: Math.round(k.zywnosc * z) };
  }
  dojscia(o: Osada): Dojscia {
    let d = this.dojsciaZ.get(o.id);
    if (!d) this.dojsciaZ.set(o.id, (d = this.teren.dojscia(o.x, o.z + PROMIEN_DWORU[0] + 2)));
    return d;
  }
  /**
   * Skąd naprawdę idą ludzie, których ta osada wysyła w dane miejsce. Zwykle od siebie, a od latarników
   * z tej własnej osady, obsadzonej lokacji albo tych wrót, z których jest najbliżej: resztę drogi przechodzą przez mgłę.
   */
  wyjscie(o: Osada, x: number, z: number): { d: Dojscia; skad: Osada | Lokacja | Budynek } {
    const i = this.teren.najblizsze(x, z);
    if (o.odnoga !== 'latarnicy' || i < 0) return { d: this.dojscia(o), skad: o };
    const osady = [o, ...this.osadyGracza(o.gracz).filter((q) => q !== o).sort((a, b) => a.id - b.id)], lokacje = this.kraina.lokacje.filter((l) => l.zaloga?.gracz === o.gracz && l.budowa === 0);
    const wrota = osady.flatMap((q) => this.grody.budynek(q, 'wrota') ?? []);
    const z0 = (q: Osada | Lokacja | Budynek): Punkt => ('dwor' in q ? { x: q.x, z: q.z + PROMIEN_DWORU[0] + 2 } : 'obrot' in q ? this.grody.przyWrotach(q) : q), miejsca: (Osada | Lokacja | Budynek)[] = [...osady, ...lokacje, ...wrota], klucz = miejsca.map((q) => q.id).sort((a, b) => a - b).join();
    let u = this.ujscia.get(o.gracz);
    if (u?.klucz !== klucz) this.ujscia.set(o.gracz, (u = { klucz, d: this.teren.odWielu(miejsca.map(z0)) }));
    const pierwsze = this.teren.poczatek(u.d, i), skad = miejsca.find((q) => { const p = z0(q); return this.teren.najblizsze(p.x, p.z) === pierwsze; }) ?? o;
    if ('dwor' in skad || odl(skad, { x, z }) >= 1) return { d: u.d, skad };
    // Do obsadzonej lokacji ludzie nie wychodzą z niej samej, tylko z następnego najbliższego miejsca
    let best: { d: Dojscia; skad: Osada | Lokacja } = { d: this.dojscia(o), skad: o };
    for (const q of osady) { const d = this.dojscia(q); if (d.koszt[i] < best.d.koszt[i]) best = { d, skad: q }; }
    for (const l of lokacje) {
      if (l === skad) continue;
      let d = this.dojsciaL.get(l.id);
      if (!d) this.dojsciaL.set(l.id, (d = this.teren.dojscia(l.x, l.z)));
      if (d.koszt[i] < best.d.koszt[i]) best = { d, skad: l };
    }
    return best;
  }
  /** Jak daleko jest z tej osady w dane miejsce; Infinity, gdy nie ma drogi. */
  daleko(o: Osada, x: number, z: number): number { const i = this.teren.najblizsze(x, z); return i < 0 ? Infinity : this.wyjscie(o, x, z).d.koszt[i]; }
  /** Droga, którą pójdą ludzie z tej osady w dane miejsce. */
  drogaZ(o: Osada, x: number, z: number): Punkt[] { const { d, skad } = this.wyjscie(o, x, z), droga = this.teren.droga(d, x, z); return 'obwod' in skad ? this.przezBrame(skad, droga) : droga; }
  /** Droga z tej osady, bez oglądania się na przejścia Latarników. */
  drogaOd(o: Osada, x: number, z: number): Punkt[] { return this.przezBrame(o, this.teren.droga(this.dojscia(o), x, z)); }
  /** Dojścia nie wiedzą o murze, więc początek drogi wytycza się jeszcze raz: ze środka najbliższą bramą. */
  private przezBrame(o: Osada, droga: Punkt[]): Punkt[] {
    const w = this.murOsady(o), koniec = droga[droga.length - 1];
    if (!w || droga.length < 2) return droga;
    const i = droga.findIndex((p) => hypot(p.x - w.x, p.z - w.z) > w.najdalej + 4), p = i < 0 ? koniec : droga[i];
    if (i < 0 && wSrodku(w, koniec.x, koniec.z)) return droga;
    const t = this.teren.trasa(droga[0].x, droga[0].z, p.x, p.z, o.gracz);
    return t.length ? (i < 0 ? t : [...t, ...droga.slice(i + 1)]) : droga;
  }
  /** Droga z jednej osady pod drugą. */
  doOsady(z: Osada, cel: Osada): Punkt[] { return this.drogaZ(z, cel.x, cel.z + PROMIEN_DWORU[0] + 2); }
  /** Ta sama droga, ale tylko do granicy osady: dalej trzeba się przebić. */
  podMury(droga: Punkt[], cel: Osada): Punkt[] {
    const r = granica(cel.poziom) + 1.5, w = this.murOsady(cel), i = droga.findIndex((p) => (w ? wSrodku(w, p.x, p.z) || odMuru(w, p.x, p.z) < 1.5 : odl(p, cel) <= r));
    return i < 0 ? droga : droga.slice(0, Math.max(2, i + 1));
  }
  /** O ile poziomów wyżej (na plus) albo niżej (na minus) od głównego budynku leży to miejsce. */
  wyzej(o: Osada, x: number, z: number): number { return this.teren.poziom(x, z) - this.teren.poziom(o.x, o.z); }
  /** Czy ten młyn łapie pełny wiatr: stoi na wzniesieniu albo ma długie śmigi. */
  wieje(b: Pick<Budynek, 'osada' | 'x' | 'z' | 'ulepszenie'>): boolean { return b.ulepszenie === 'smigi' || this.wyzej(this.osada(b.osada), b.x, b.z) > 0; }
  /** Czy ludzie z osady dojdą tu do pracy, nie idąc za daleko naokoło. */
  dojda(o: Osada, x: number, z: number): boolean {
    const i = this.teren.najblizsze(x, z, 4);
    if (i < 0) return false;
    let d = this.dojsciaZ.get(o.id) ?? this.okolice.get(o.id);
    if (!d) this.okolice.set(o.id, (d = this.teren.dojscia(o.x, o.z + PROMIEN_DWORU[0] + 2, DO_PRACY)));
    return d.koszt[i] <= DO_PRACY;
  }

  /** Którymi bokami to pole styka się z innymi polami tego samego gracza, po jednym bicie na bok jak w `styk`. Bez `wszystkie` liczą się tylko te, na których już coś rośnie. */
  miedze(g: number, q: Obrys, pomin = -1, wszystkie = false): number {
    let boki = 0;
    for (const b of this.budynki) {
      if (b.rodzaj !== 'pole' || b.id === pomin || (b.budowa && !wszystkie) || Math.abs(b.x - q.x) + Math.abs(b.z - q.z) > 12 || this.osada(b.osada).gracz !== g) continue;
      const k = styk(q, obrysBudynku(b));
      if (k >= 0) boki |= 1 << k;
    }
    return boki;
  }
  /** Na ile metrów działa ten budynek. */
  zasieg(b: Budynek): number { return b.ulepszenie === 'smigi' ? DLUGIE_SMIGI : BUDYNKI[b.rodzaj].zasieg ?? 0; }
  /** Jak dobra jest tu ziemia pod pole dla tego gracza. */
  private rodzi(g: number, p: Punkt): number { const { pole } = ZIEMIA[this.teren.swiat.biomAt(p.x, p.z)]; return this.kraina.ma(g, 'popiol') ? Math.max(pole, ZIEMIA_Z_POPIOLEM) : pole; }
  /** Ile żywności na minutę dołożą temu młynowi długie śmigi, gdy na polach pracuje komplet ludzi. */
  zeSmigami(m: Budynek): number {
    const g = this.osada(m.osada).gracz;
    return this.budynki.filter((q) => q.rodzaj === 'pole' && !q.budowa && odl(q, m) <= DLUGIE_SMIGI && this.osada(q.osada).gracz === g)
      .reduce((n, q) => n + Stan.zMinuty('pole') * (PREMIA_MLYNA_WYZEJ - this.ocena(this.osada(q.osada), 'pole', q.x, q.z, q.obrot, q.id).premia) * this.rodzi(g, q) * (q.ulepszenie === 'pastwisko' ? PASTWISKO.plon : 1), 0);
  }
  /** Jak dobrze budynek działałby w tym miejscu, od 0 wzwyż. `pomin` to on sam, gdy już stoi, a `u` to jego ulepszenie. */
  ocena(o: Osada, rodzaj: Rodzaj, x: number, z: number, kat: number, pomin = -1, u: Ulepszenie | null = null): { ile: number; drzew: number; /** Premia młyna albo warsztatu. */ premia: number; nizej: boolean; /** Ile innych kamieniołomów bierze tę samą skałę. */ dzieli: number; /** Iloma bokami pole styka się z innymi. */ lan: number; /** Osada ma spichlerz, więc ziarno się nie marnuje. */ spichlerz?: boolean } {
    const p = { x, z }, ziemia = ZIEMIA[this.teren.swiat.biomAt(x, z)], rodzi = this.rodzi(o.gracz, p);
    const wZasiegu = (r: Rodzaj) => this.budynki.filter((b) => b.rodzaj === r && !b.budowa && b.pracuje === BUDYNKI[r].ludzie && odl(b, p) <= this.zasieg(b));
    if (rodzaj === 'pole') {
      const mlyny = wZasiegu('mlyn'), nizej = this.wyzej(o, x, z) < 0, spichlerz = this.gotowe(o.id, 'spichlerz').length > 0;
      const premia = !mlyny.length ? 0 : mlyny.some((b) => this.wieje(b)) ? PREMIA_MLYNA_WYZEJ : PREMIA_MLYNA;
      const boki = this.miedze(o.gracz, obrys('pole', x, z, kat), pomin), lan = (boki & 1) + ((boki >> 1) & 1) + ((boki >> 2) & 1) + (boki >> 3);
      return { ile: rodzi * (1 + premia + (nizej ? PREMIA_POLA_NIZEJ : 0) + Math.min(BOKOW_LANU, lan) * PREMIA_LANU + (spichlerz ? SPICHLERZ.pola : 0) + (o.kierunek === 'zywnosc' ? PLON_ZYWNOSCI : 0) + (u === 'trojpolowka' ? TROJPOLOWKA : 0)) * (u === 'pastwisko' ? PASTWISKO.plon : 1), drzew: 0, premia, nizej, dzieli: 0, lan, spichlerz };
    }
    const warsztat = () => (wZasiegu('warsztat').length ? PREMIA_WARSZTATU : 0);
    if (rodzaj === 'drwal') {
      // Drzewo w zasięgu kilku drwali dzieli się między nich, więc stawianie ich obok siebie nic nie daje.
      // Leśniczy bierze tylko to, co sam posadził, więc nikomu niczego nie zabiera
      const inni = this.budynki.filter((b) => b.rodzaj === 'drwal' && b.id !== pomin && b.ulepszenie !== 'lesniczowka' && odl(b, p) < BUDYNKI.drwal.zasieg! * 2), naDrwala = (d: Punkt) => 1 / (1 + inni.filter((b) => odl(b, d) <= BUDYNKI.drwal.zasieg!).length);
      let drzew = 0;
      for (const i of this.teren.drzewaW(x, z, BUDYNKI.drwal.zasieg!)) {
        if (!this.wyciete[i]) drzew += naDrwala(this.teren.drzewa[i]);
      }
      for (const d of this.posadzone) if (odl(d, p) <= BUDYNKI.drwal.zasieg!) drzew += naDrwala(d);
      const premia = warsztat();
      return { ile: (u === 'lesniczowka' ? 1 : Math.min(1, drzew / DRZEW_NA_DRWALA)) * (1 + premia + (u === 'tartak' ? TARTAK.wiecej : 0)), drzew, premia, nizej: false, dzieli: 0, lan: 0 };
    }
    if (rodzaj === 'kamieniolom') {
      const obok = this.budynki.filter((b) => b.rodzaj === 'kamieniolom' && b.id !== pomin && odl(b, p) <= BUDYNKI.kamieniolom.zasieg!).length;
      const premia = warsztat();
      return { ile: (ziemia.skala / (1 + obok)) * (1 + premia + (u === 'wykop' ? GLEBSZY_WYKOP : 0)), drzew: 0, premia, nizej: false, dzieli: obok, lan: 0 };
    }
    if (rodzaj === 'przystan') {
      const obok = this.budynki.filter((b) => b.rodzaj === 'przystan' && b.id !== pomin && odl(b, p) <= BUDYNKI.przystan.zasieg!).length;
      return { ile: 1 / (1 + obok), drzew: 0, premia: 0, nizej: false, dzieli: obok, lan: 0 };
    }
    return { ile: 1, drzew: 0, premia: 0, nizej: false, dzieli: 0, lan: 0 };
  }
  /** W którą stronę jest stąd do wody, nad którą da się łowić; null, gdy brzeg jest za daleko. */
  katWody(x: number, z: number): number | null {
    let sx = 0, sz = 0, n = 0;
    // Kałuża nie wystarczy: woda ma być przy końcu pomostu i jeszcze kawałek dalej
    for (let k = 0; k < 16; k++) { const a = k * 0.3927, c = cos(a), q = sin(a), gleboko = (d: number) => this.teren.woda(x + c * d, z + q * d) > GLEBOKO; if (gleboko(DO_WODY) && gleboko(DO_WODY + 3)) { sx += c; sz += q; n++; } }
    return n > 2 ? atan2(sz, sx) : null;
  }
  /** Ile przystani, które nie dzielą się rybami, zmieści się nad wodą wokół tej osady. */
  miejscNadWoda(o: Osada): number {
    const bylo = this.nadWoda.get(o.id);
    if (bylo !== undefined) return bylo;
    const R = POZIOMY_OSADY[2].teren, wolne: Punkt[] = [], { r, zasieg } = BUDYNKI.przystan;
    for (let i = 0; i < 260; i++) {
      const a = i * 2.39996, d = DZIEDZINIEC + r + (R - DZIEDZINIEC - r) * Math.sqrt((i + 0.5) / 260), p = { x: o.x + cos(a) * d, z: o.z + sin(a) * d };
      if (wolne.every((q) => odl(p, q) > zasieg!) && this.katWody(p.x, p.z) !== null && !this.teren.przeszkoda(p.x, p.z, r, SPADEK) && this.dojda(o, p.x, p.z)) wolne.push(p);
    }
    this.nadWoda.set(o.id, wolne.length);
    return wolne.length;
  }
  /** Czemu tej odnogi nie da się tu wybrać; null, gdy się da. */
  czemuNieOdnoga(o: Osada, q: Odnoga): string | null { return q === 'rybacy' && !this.miejscNadWoda(o) ? 'W pobliżu nie ma brzegu, na którym stanęłaby przystań' : null; }
  /** Produkcja budynku na minutę przy pełnej obsadzie. */
  static zMinuty(r: Rodzaj): number { return r === 'pole' ? Z_POLA : r === 'drwal' ? Z_DRWALA : r === 'kamieniolom' ? Z_KAMIENIOLOMU : r === 'przystan' ? Z_PRZYSTANI : 0; }

  // ───────── Rozkazy ─────────
  /** Dlaczego gracz nie może wydać tego rozkazu; null, gdy może. */
  czemuNie(g: number, r: Rozkaz): string | null {
    const gracz = this.gracze[g];
    if (poleceniePoza(r)) return this.kraina.czemuNie(g, r);
    if (rozkazTrofeum(r)) return this.trofea.czemuNie(g, r);
    if (rozkazWojska(r)) return this.wojna.czemuNie(g, r);
    if (r.typ === 'wstrzymaj' || r.typ === 'rozbierz' || r.typ === 'przerob' || r.typ === 'przerwij') {
      const b = this.budynek(r.budynek);
      if (!b || this.osada(b.osada).gracz !== g) return 'To nie jest Twój budynek';
      if (r.typ === 'przerwij') return b.przerabia ? null : 'Nikt tu teraz niczego nie ulepsza';
      if (r.typ === 'przerob') return this.czemuNiePrzerobka(b, r.na);
      return r.typ === 'rozbierz' && this.odetnie(b) ? 'Najpierw rozbierz to, do czego prowadzą tylko te schody' : null;
    }
    if (r.typ === 'poddaj') return this.poddaje !== null ? 'Ktoś już o to prosi' : null;
    if (r.typ === 'przyjmij') return this.poddaje === null || this.poddaje === g ? 'Nikt się teraz nie poddaje' : null;
    const o = this.osady.find((q) => q.id === r.osada);
    if (!o || o.gracz !== g) return 'To nie jest Twoja osada';
    if (r.typ === 'kop') return o.odnoga !== 'kopacze' ? 'Kopać potrafią tylko w grodzie z odnogą Kopacze' : o.kopie === r.czego ? 'Właśnie tego szukają' : null;
    if (r.typ === 'handluj') return this.czemuNieHandel(o, r.po);
    if (r.typ === 'buduj') {
      const op = BUDYNKI[r.rodzaj], k = this.kosztBudynku(o, r.rodzaj);
      if (op.kierunek && (o.kierunek !== op.kierunek || !o.poziom)) return `Wymaga kierunku: ${KIERUNKI[op.kierunek].nazwa}`;
      if (op.trofeum && !o.trofea[op.trofeum]) return `Wymaga trofeum: ${{ skarb: 'przynieś tu skarb', bestia: 'przynieś tu głowę bestii', czyn: 'dokonaj czynu' }[op.trofeum]}`;
      if (op.odnoga && o.odnoga !== op.odnoga) return `Wymaga grodu z odnogą ${ODNOGI[op.odnoga].nazwa}`;
      if (gracz.material < k) return `Brakuje materiałów: ${Math.ceil(k - gracz.material)}`;
      if (op.jeden && this.budynkiOsady(o.id).some((b) => b.rodzaj === r.rodzaj)) return 'Wystarczy jeden taki budynek w osadzie';
      if (r.rodzaj === 'wieza' && this.budynkiOsady(o.id).filter((b) => b.rodzaj === 'wieza').length >= WIEZ[o.poziom]) return WIEZ[o.poziom] ? `Więcej wież się tu nie zmieści: ${WIEZ[o.poziom]}` : 'Wieże można stawiać od poziomu Osada';
      return this.czemuNieTu(o, r.rodzaj, r.x, r.z, r.obrot);
    }
    if (r.typ === 'ulepsz') {
      const p = POZIOMY_OSADY[o.poziom + 1], k = this.kosztUlepszenia(o);
      if (!p) return 'To już najwyższy poziom';
      if (o.ulepsza) return 'Ulepszenie już trwa';
      if (!o.kierunek && !r.kierunek) return 'Wybierz kierunek';
      if (o.poziom === 1) {
        if (!r.odnoga || !odnogi(o.kierunek!).includes(r.odnoga)) return 'Wybierz, kim będzie ten gród';
        const zle = this.czemuNieOdnoga(o, r.odnoga);
        if (zle) return zle;
      }
      if (this.mieszkancy(o) < p.ludzie) return `Potrzeba ${p.ludzie} mieszkańców, jest ${this.mieszkancy(o)}`;
      return gracz.material < k ? `Brakuje materiałów: ${Math.ceil(k - gracz.material)}` : null;
    }
    if (r.typ === 'umocnij') {
      const m = MURY[o.mur + 1], k = this.kosztMuru(o);
      if (!m) return 'Mocniejszego muru już nie ma';
      if (o.umacnia) return 'Mur już się buduje';
      if (o.poziom < m.poziom) return `Wymaga poziomu ${POZIOMY_OSADY[m.poziom].nazwa}`;
      return gracz.material < k ? `Brakuje materiałów: ${Math.ceil(k - gracz.material)}` : null;
    }
    if (r.typ === 'szkol') {
      if (!this.miejscWojownikow(o)) return 'Wojsko można mieć od poziomu Osada';
      if (!this.umie(o, r.jednostka)) return `Wymaga: ${SZKOLENIE[r.jednostka].wymaga}`;
      // Żołnierz poza osadą dalej zajmuje w niej miejsce, więc wysłanie go nie daje następnego
      if (this.wojskaOsady(o) + o.szkoli.kolejka.length >= this.miejscWojownikow(o)) return o.kierunek === 'wojna' ? 'Brak miejsca: postaw koszary' : 'Brak miejsca: więcej zmieści wyższy poziom albo koszary w osadzie o kierunku Wojna';
      if (this.zabieraLudzi(o, r.jednostka) && o.ludzie <= NAJMNIEJ_LUDZI) return 'Za mało mieszkańców';
      return this.brakuje(gracz, this.kosztJednostki(o, r.jednostka));
    }
    const k = this.kosztOsady(o, r);
    if (!o.poziom) return 'Najpierw rozbuduj obóz w osadę';
    if (o.ludzie < k.ludzie + ZOSTAJE) return `Potrzeba ${k.ludzie + ZOSTAJE} mieszkańców: ${k.ludzie} pójdzie, ${ZOSTAJE} zostanie`;
    if (gracz.material < k.material) return `Brakuje materiałów: ${Math.ceil(k.material - gracz.material)}`;
    if (gracz.zywnosc < k.zywnosc) return `Brakuje żywności na drogę: ${Math.ceil(k.zywnosc - gracz.zywnosc)}`;
    if (this.wojna.bitwa(o.id)) return 'Osada jest atakowana';
    const tu = this.czemuNieOsada(g, r.x, r.z);
    if (tu) return tu;
    return Number.isFinite(this.daleko(o, r.x, r.z)) ? null : 'Nie da się tam dojść';
  }
  /** Czy szkolenie takiego żołnierza zabiera osadzie mieszkańca: zwierząt i najemników to nie dotyczy. */
  private zabieraLudzi(o: Osada, j: Jednostka): boolean { return o.kierunek !== 'szlaki' && !SZKOLENIE[j].bezLudzi; }
  private brakuje(g: Gracz, k: { material: number; zywnosc: number }): string | null {
    return g.material < k.material ? `Brakuje materiałów: ${Math.ceil(k.material - g.material)}` : g.zywnosc < k.zywnosc ? `Brakuje żywności: ${Math.ceil(k.zywnosc - g.zywnosc)}` : null;
  }
  private czemuNiePrzerobka(b: Budynek, na: Ulepszenie): string | null {
    const o = this.osada(b.osada), op = ULEPSZENIA[na], k = this.kosztPrzerobki(o, b.rodzaj), { material } = this.gracze[o.gracz];
    if (op.z !== b.rodzaj) return 'Tego budynku nie da się tak ulepszyć';
    if (b.ulepszenie) return 'Ten budynek jest już ulepszony, a wybór jest na stałe';
    if (b.przerabia) return 'Ulepszenie już trwa';
    if (o.poziom < ULEPSZA_OD) return `Budynki ulepsza się od poziomu ${POZIOMY_OSADY[ULEPSZA_OD].nazwa}`;
    if (b.ogien) return 'Najpierw trzeba ugasić pożar';
    if (b.budowa) return b.spalone ? 'Najpierw trzeba to odbudować' : 'Najpierw trzeba skończyć budowę';
    if (op.jeden && this.budynkiOsady(o.id).some((q) => q.ulepszenie === na || q.przerabia?.na === na)) return 'W tej osadzie już jest, a drugi nic by nie dodał';
    return material < k ? `Brakuje materiałów: ${Math.ceil(k - material)}` : null;
  }
  private czemuNieHandel(o: Osada, po: 'zywnosc' | 'material' | 'kompania'): string | null {
    const g = this.gracze[o.gracz];
    if (o.odnoga !== 'kupcy') return 'Wymagają grodu z odnogą Kupcy';
    if (po !== 'kompania') return this.brakuje(g, { material: po === 'zywnosc' ? KURS.bierze : 0, zywnosc: po === 'material' ? KURS.bierze : 0 });
    if (o.kompania > 0) return `Następna kompania stawi się za ${Math.ceil(o.kompania)} s`;
    if (this.wojna.bitwa(o.id)) return 'Osada jest atakowana, nikt tu teraz nie dojdzie';
    if (this.wojskaOsady(o) + o.szkoli.kolejka.length + ile(KOMPANIA.wojsko) > this.miejscWojownikow(o)) return `Brak miejsca: potrzeba ${ile(KOMPANIA.wojsko)} wolnych miejsc dla żołnierzy`;
    return this.brakuje(g, KOMPANIA);
  }
  /** Sam powód związany z miejscem, bez pytania o materiały. */
  czemuNieTu(o: Osada, rodzaj: Rodzaj, x: number, z: number, kat: number): string | null {
    if (rodzaj === 'most') return this.czemuNieMost(o, x, z);
    if (rodzaj === 'wrota') return this.grody.czemuNieWrota(o, x, z, kat);
    const p = { x, z }, q = obrys(rodzaj, x, z, kat);
    if (odl(o, p) > POZIOMY_OSADY[o.poziom].teren) return 'Za daleko od osady';
    if (this.osady.some((w) => odObrysu(q, w.x, w.z) < DZIEDZINIEC)) return 'Za blisko głównego budynku';
    if (this.budynki.some((b) => !b.schody && Math.abs(b.x - x) + Math.abs(b.z - z) < 13 && odstep(q, obrysBudynku(b)) < przerwa(rodzaj, b.rodzaj) - 0.03)) return 'Miejsce zajęte';
    if (this.budynki.some((b) => b.schody && schodyObok(b.schody, q))) return 'Tędy biegną schody';
    if (rodzaj === 'schody') {
      const s = this.teren.schody(x, z);
      if (typeof s === 'string') return s;
      if (!this.dojda(o, s.dol.x, s.dol.z) && !this.dojda(o, s.gora.x, s.gora.z)) return 'Żaden koniec schodów nie ma dojścia z osady';
      if (this.budynki.some((b) => !b.schody && schodyObok(s, obrysBudynku(b)))) return 'Miejsce zajęte';
      return this.osady.some((q) => odSchodow(s, q.x, q.z) < PROMIEN_DWORU[2] + 1) ? 'Tu stoi główny budynek' : null;
    }
    const smola = this.kraina.ma(o.gracz, 'smola'), zle = this.teren.przeszkodaPod(q, smola ? SPADEK_ZE_SMOLA : SPADEK, smola ? WODA_ZE_SMOLA : 0);
    if (zle) return zle;
    if (this.kraina.zajetePod(q)) return 'Miejsce zajęte';
    const mur = this.osady.find((w) => w.obwod && (w !== o ? styka(w.obwod, q, odCudzego(rodzaj)) : this.wojna.bitwa(o.id) && styka(w.obwod, q)));
    if (mur) return mur === o ? 'Trwa szturm, więc muru nie da się teraz przesunąć' : 'Za blisko muru sąsiedniej osady';
    if (!this.dojda(o, x, z)) return 'Nie ma tu bliskiej drogi: postaw schody';
    if (rodzaj === 'drwal' && this.ocena(o, 'drwal', x, z, kat).drzew < 2) return 'Brak wolnych drzew w zasięgu';
    if (rodzaj === 'przystan' && this.katWody(x, z) === null) return 'Za daleko od wody';
    if (rodzaj === 'kamieniolom') {
      const doSciany = this.doSciany(x, z);
      if (doSciany > DO_SKALY) return 'Za daleko od skalnej ściany';
    }
    return null;
  }
  /** Most stoi z dala od osady, więc obowiązują go inne zakazy: rzeka, dojście choć z jednej strony i nic obcego obok. */
  private czemuNieMost(o: Osada, x: number, z: number): string | null {
    if (!this.mgla.odkryl(o.gracz, { x, z })) return 'Tego miejsca jeszcze nie odkryłeś';
    const m = this.teren.most(x, z);
    if (typeof m === 'string') return m;
    if (odl(o, m.dol) > MOST.odOsady) return 'Za daleko od osady';
    if (this.osady.some((q) => q.gracz !== o.gracz && odl(q, m.dol) < ODSTEP_OBCY)) return 'Za blisko osady rywala';
    if (this.osady.some((q) => odSchodow(m, q.x, q.z) < DZIEDZINIEC + 1)) return 'Za blisko głównego budynku';
    if (this.budynki.some((b) => (b.schody ? odSchodow(b.schody, (m.dol.x + m.gora.x) / 2, (m.dol.z + m.gora.z) / 2) < 6 : schodyObok(m, obrysBudynku(b))))) return 'Miejsce zajęte';
    if (this.osady.some((w) => w.obwod && [m.dol, m.gora].some((p) => Math.abs(odMuru(w.obwod!, p.x, p.z)) < 2))) return 'Za blisko muru';
    return [m.dol, m.gora].some((p) => Number.isFinite(this.dojscia(o).koszt[this.teren.najblizsze(p.x, p.z)] ?? Infinity)) ? null : 'Nie da się tam dojść';
  }
  doSciany(x: number, z: number): number { return this.teren.swiat.krawedz[pole(x, z)]; }
  czemuNieOsada(g: number, x: number, z: number): string | null {
    const p = { x, z };
    if (!this.mgla.odkryl(g, p)) return 'Tego miejsca jeszcze nie odkryłeś';
    for (const q of [...this.osady, ...this.wyprawy.map((w) => ({ ...w.cel, gracz: w.gracz }))]) {
      if (odl(q, p) < (q.gracz === g ? ODSTEP : ODSTEP_OBCY)) return q.gracz === g ? 'Za blisko Twojej osady' : 'Za blisko osady rywala';
    }
    if (this.kraina.zajete(x, z, 8)) return 'Za blisko lokacji';
    return this.kraina.pilnowane(g, p) ?? this.teren.przeszkoda(x, z, OSADA_PLAC.r, OSADA_PLAC.spadek);
  }
  /** Czy po rozebraniu tych schodów któryś budynek zostałby bez dojścia. */
  private odetnie(b: Budynek): boolean {
    if (!b.schody || b.budowa) return false;
    // To tylko pytanie: policzone drogi odkłada się na bok i zaraz przywraca
    const mapy = [this.dojsciaZ, this.dojsciaL, this.okolice, this.ujscia, this.nadWoda] as Map<number, unknown>[], kopie = mapy.map((m) => [...m]);
    this.przejscia(b);
    const zle = this.budynki.some((q) => q !== b && !q.schody && !this.dojda(this.osada(q.osada), q.x, q.z));
    this.przejscia();
    mapy.forEach((m, k) => { for (const [id, d] of kopie[k]) m.set(id, d); });
    return zle;
  }
  /** Po każdej zmianie schodów wszystkie drogi liczą się od nowa. */
  private przejscia(bez?: Budynek): void {
    this.teren.otworz(this.budynki.flatMap((b) => (b.schody && !b.budowa && b !== bez ? [b.schody] : [])));
    this.dojsciaZ.clear(); this.dojsciaL.clear(); this.okolice.clear(); this.ujscia.clear(); this.nadWoda.clear();
  }

  /** Wykonuje rozkaz albo zwraca powód odmowy. */
  rozkaz(g: number, r: Rozkaz): string | null {
    const zle = this.wygral !== null ? 'Ta gra już się skończyła' : this.czemuNie(g, r);
    if (zle) return zle;
    const gracz = this.gracze[g];
    this.wersja++;
    if (poleceniePoza(r)) { this.kraina.wykonaj(g, r); return null; }
    if (rozkazTrofeum(r)) { this.trofea.wykonaj(g, r); return null; }
    if (rozkazWojska(r)) { this.wojna.wykonaj(g, r); return null; }
    if (r.typ === 'wstrzymaj') { const b = this.budynek(r.budynek)!; b.wstrzymany = !b.wstrzymany; return null; }
    if (r.typ === 'rozbierz') {
      const b = this.budynek(r.budynek)!;
      const dom = this.osada(b.osada), ulepszenie = b.ulepszenie || b.przerabia ? this.kosztPrzerobki(dom, b.rodzaj) : 0, czesc = b.ogien || b.spalone ? ZWROT * (1 - b.spalone) : b.budowa ? 1 : ZWROT;
      gracz.material += this.kosztBudynku(dom, b.rodzaj) * czesc + ulepszenie * (b.przerabia ? 1 : czesc);
      this.usunBudynki([b]);
      if (b.schody) this.przejscia();
      this.wytyczSzlaki(g);
      return null;
    }
    if (r.typ === 'przerob') {
      const b = this.budynek(r.budynek)!, { praca } = PRZEROBKA[b.rodzaj]!;
      gracz.material -= this.kosztPrzerobki(this.osada(b.osada), b.rodzaj);
      b.przerabia = { na: r.na, praca, razem: praca };
      return null;
    }
    if (r.typ === 'przerwij') { const b = this.budynek(r.budynek)!; gracz.material += this.kosztPrzerobki(this.osada(b.osada), b.rodzaj); b.przerabia = null; return null; }
    if (r.typ === 'poddaj') { this.poddaje = g; gracz.podda = this.czas + KAPITULACJA.ponownie; this.zdarzenia.push({ typ: 'poddaje', gracz: g }); return null; }
    if (r.typ === 'przyjmij') {
      const kto = this.poddaje!;
      this.poddaje = null;
      if (r.zgoda) { this.wygral = g; this.zdarzenia.push({ typ: 'koniec', wygral: g }); } else this.zdarzenia.push({ typ: 'odmowa', gracz: kto });
      return null;
    }
    const o = this.osada(r.osada);
    if (r.typ === 'kop') { o.kopie = r.czego; return null; }
    if (r.typ === 'handluj') {
      if (r.po === 'kompania') { gracz.material -= KOMPANIA.material; gracz.zywnosc -= KOMPANIA.zywnosc; const kantor = !!this.grody.budynek(o, 'kantor'); for (const [k, n] of Object.entries(KOMPANIA.wojsko) as [Jednostka, number][]) this.wojna.wyszkoleni(o, k, n, false, { weteran: kantor, zbroja: kantor }); o.kompania = KOMPANIA.co * (kantor ? KANTOR.czeka : 1); return null; }
      const daje = r.po === 'zywnosc' ? 'material' : 'zywnosc';
      gracz[daje] -= KURS.bierze; gracz[r.po] += this.kurs(g);
      return null;
    }
    if (r.typ === 'buduj') {
      gracz.material -= this.kosztBudynku(o, r.rodzaj);
      const b: Budynek = { id: this.nast++, rodzaj: r.rodzaj, osada: o.id, x: r.x, z: r.z, obrot: r.obrot, budowa: BUDYNKI[r.rodzaj].praca, pracuje: 0, wydajnosc: 0, wstrzymany: false, jakosc: -1, ogien: 0, spalone: 0, plonie: 0, gasi: 0, podlozony: 0, smola: false, ulepszenie: null, przerabia: null };
      if (r.rodzaj === 'schody' || r.rodzaj === 'most') {
        const s = this.teren[r.rodzaj](r.x, r.z) as Schody;
        Object.assign(b, { schody: s, x: (s.dol.x + s.gora.x) / 2, z: (s.dol.z + s.gora.z) / 2, obrot: s.kat });
        for (const p of [s.dol, b, s.gora]) this.wytnij(p.x, p.z, 1);
      } else this.wytnij(r.x, r.z, BUDYNKI[r.rodzaj].r);
      this.budynki.push(b); this.spis.clear(); this.przebuduj(); this.ustap(b);
      for (const q of this.osadyGracza(g)) this.poszerz(q);
    } else if (r.typ === 'ulepsz') {
      gracz.material -= this.kosztUlepszenia(o);
      const praca = POZIOMY_OSADY[o.poziom + 1].praca;
      o.ulepsza = { kierunek: o.kierunek ?? r.kierunek!, odnoga: o.poziom === 1 ? r.odnoga! : null, praca, razem: praca };
    } else if (r.typ === 'szkol') {
      const k = this.kosztJednostki(o, r.jednostka);
      gracz.material -= k.material; gracz.zywnosc -= k.zywnosc;
      if (this.zabieraLudzi(o, r.jednostka)) o.ludzie--;
      o.szkoli.kolejka.push(r.jednostka);
    } else if (r.typ === 'umocnij') {
      gracz.material -= this.kosztMuru(o);
      const { praca } = MURY[o.mur + 1];
      o.umacnia = { praca, razem: praca }; o.obwod ??= this.planMuru(o);
    } else {
      const k = this.kosztOsady(o, r), droga = this.drogaZ(o, r.x, r.z);
      gracz.material -= k.material; gracz.zywnosc -= k.zywnosc; o.ludzie -= k.ludzie;
      const id = this.nast++;
      this.wyprawy.push({ id, gracz: g, z: o.id, ludzie: k.ludzie, wiezie: k.material, droga, dlugosc: dlugosc(droga), przeszla: 0, cel: { x: r.x, z: r.z } });
      this.zdarzenia.push({ typ: 'wyszli', wyprawa: id });
    }
    return null;
  }

  /** Oddział, który czekał akurat tam, gdzie ktoś zaczął budować, przechodzi obok. */
  private ustap(b: Budynek): void {
    if (b.rodzaj === 'pole') return;
    for (const q of this.wojna.pole.roty) if (!q.straz && q.faza === 'stoi' && odObrysu(obrysBudynku(b), q.post.x, q.post.z) < 1.6) { const o = this.osada(b.osada); if (o.gracz === q.gracz) this.wojna.pole.poslij(q, this.wojna.plac(o, q)); }
  }
  /** Kto stoi tam, gdzie właśnie stanął mur, ten wchodzi za niego. */
  private zMuru(o: Osada): void {
    const w = this.murOsady(o);
    if (w) for (const q of this.wojna.pole.roty) if (!q.straz && q.faza === 'stoi' && q.gracz === o.gracz && Math.abs(odMuru(w, q.post.x, q.post.z)) < 1.3 && odl(q.post, o) < w.najdalej + 2) this.wojna.pole.poslij(q, this.wojna.plac(o, q));
  }
  private zaloz(gracz: number, x: number, z: number, ludzie: number): void {
    const id = this.nast++, uzyte = new Set(this.osady.map((o) => o.nazwa)), biom = this.teren.swiat.biomAt(x, z);
    const spis = NAZWY_OSAD[biom], od = Math.floor(hash(x, z, 5) * spis.length);
    const nazwa = [...spis.slice(od), ...spis.slice(0, od)].find((n) => !uzyte.has(n)) ?? `${NAZWY[biom]} ${id}`;
    this.osady.push({ id, gracz, nazwa, x, z, biom, poziom: 0, kierunek: null, odnoga: null, ludzie, zbiorka: null, mur: 0, obwod: null, drugiMur: 0, ostrzal: -999, kopie: 'zapasy', znajdzie: 0, kompania: 0, dwor: DWOR.zycie[0], umacnia: null, przybedzie: PRZYROST, odejdzie: ODCHODZI, ulepsza: null, szkoli: { kolejka: [], czas: 0 }, wolni: ludzie, gasi: 0, plotka: KARCZMA.plotka, trofea: { skarb: null, bestia: null, czyn: false }, zegar: { browar: 0, jarmark: 0, psy: 0, zbroje: 0, dozynki: 0, proporzec: 0, zagroda: PASTWISKA.includes(biom) ? ZAGRODA.pastwisko : ZAGRODA.co, trebusz: 0, wykopane: 0 }, jarmark: { nr: 0, wzieta: true } });
    this.wytnij(x, z, PROMIEN_DWORU[2]); this.przebuduj();
    this.zdarzenia.push({ typ: 'zalozona', osada: id });
    this.wytyczSzlaki(gracz);
    this.wersja++;
  }
  /** Osada przegrała. Zwycięzca zabiera część zapasów i ludzi, reszta ucieka do najbliższej innej osady swojego gracza. */
  zburz(o: Osada, kto: number): void {
    const g = this.gracze[o.gracz], budynki = this.budynkiOsady(o.id), wartosc = budynki.reduce((n, b) => n + this.wartosc(b), 0) + POZIOMY_OSADY.slice(0, o.poziom + 1).reduce((n, p) => n + p.koszt, 0);
    const jency = Math.floor(o.ludzie * ZDOBYCZ.ludzie), zapasy = ZDOBYCZ.zapasy * this.traci(o), lup: Lup = { material: Math.round(g.material * zapasy + wartosc * ZDOBYCZ.budynki), zywnosc: Math.round(g.zywnosc * zapasy), ludzie: jency };
    g.material *= 1 - zapasy; g.zywnosc *= 1 - zapasy;
    const dalej = this.osadyGracza(o.gracz).filter((q) => q !== o).map((q) => ({ q, k: this.dojscia(q).koszt[this.teren.najblizsze(o.x, o.z + 8)] })).sort((a, b) => a.k - b.k)[0]?.q ?? null;
    if (dalej) dalej.ludzie += Math.min(o.ludzie - jency, Math.max(0, this.miejsc(dalej) - this.mieszkancy(dalej)));
    this.osady.splice(this.osady.indexOf(o), 1);
    this.usunBudynki(budynki); this.ogrodz();
    this.szlaki = this.szlaki.filter((q) => q.z !== o.id && q.do !== o.id);
    this.zgliszcza.push({ x: o.x, z: o.z, poziom: o.poziom });
    if (budynki.some((b) => b.schody)) this.przejscia(); else { this.dojsciaZ.delete(o.id); this.okolice.delete(o.id); }
    this.kraina.bezDomu(o, dalej);
    this.kraina.wozem(kto, o, lup);
    this.trofea.wypadaja(o, kto);
    const zapiski = kto >= 0 ? this.mgla.zdradz(kto, o.gracz) : 0;
    this.zdarzenia.push({ typ: 'wojna', co: 'zburzona', kto, na: o.gracz, miejsce: o.id, nazwa: o.nazwa, gdzie: { x: o.x, z: o.z }, lup, ilu: zapiski || undefined });
    const zyja = this.gracze.filter((q) => this.ileOsad(q.id));
    if (zyja.length === 1) { this.wygral = zyja[0].id; this.zdarzenia.push({ typ: 'koniec', wygral: this.wygral }); }
  }
  private wytnij(x: number, z: number, r: number): void { for (const i of this.teren.drzewaW(x, z, r + 1)) this.wyciete[i] = 1; if (this.posadzone.length) this.posadzone = this.posadzone.filter((d) => hypot(d.x - x, d.z - z) > r + 1); }

  /** Każdy targ łączy się z osadami i obsadzonymi lokacjami, najpierw z tymi, które dają najwięcej; jednego miejsca nie obsługują dwa targi. */
  wytyczSzlaki(g: number): void {
    if (!this.wojna) return;
    this.szlaki = this.szlaki.filter((s) => this.osada(s.z).gracz !== g);
    const zajete = new Set<string>(), para = (a: number, b: number) => (this.osady.some((o) => o.id === b) ? `${Math.min(a, b)}|${Math.max(a, b)}` : `${b}`);
    const mosty = this.budynki.filter((b) => b.rodzaj === 'most' && !b.budowa && this.osada(b.osada).gracz === g);
    for (const o of this.osadyGracza(g)) {
      const targ = this.gotowe(o.id, 'targ')[0];
      if (!targ) continue;
      const d = this.dojscia(o), razy = this.zeSzlaku(targ);
      const cele = [
        ...this.osadyGracza(g).filter((q) => q !== o).map((q) => ({ id: q.id, x: q.x, z: q.z + PROMIEN_DWORU[0] + 2, daje: ZE_SZLAKU * (q.biom !== o.biom ? INNY_BIOM : 1) })),
        ...this.kraina.lokacje.filter((l) => l.zaloga?.gracz === g && l.budowa === 0).map((l) => ({ id: l.id, x: l.x, z: l.z, daje: ZE_SZLAKU_LOKACJI })),
        ...this.ludy.lista.filter((l) => this.ludy.umowa(g, l)).map(({ miejsce: l }) => ({ id: l.id, x: l.x, z: l.z, daje: ZE_SZLAKU_LUDU })),
      ].filter((c) => !zajete.has(para(o.id, c.id))).map((c) => ({ ...c, k: d.koszt[this.teren.najblizsze(c.x, c.z)] }))
        .filter((c) => Number.isFinite(c.k)).sort((a, b) => b.daje - a.daje || a.k - b.k).slice(0, this.ileSzlakow(o, targ));
      for (const c of cele) {
        zajete.add(para(o.id, c.id));
        const droga = this.teren.droga(d, c.x, c.z), most = mosty.find((b) => droga.some((p) => odl(p, b) < 2.2));
        this.szlaki.push({ targ: targ.id, z: o.id, do: c.id, droga, dlugosc: dlugosc(droga), daje: c.daje * razy + (most ? MOST.myto : 0), most: most?.id });
      }
    }
  }

  // ───────── Las ─────────
  /** Tartak wycina drzewo za drzewem, zaczynając od najbliższych, a leśniczy sadzi nowe tam, gdzie nic nie stoi. */
  private las(b: Budynek, tik: number): void {
    const { zasieg } = BUDYNKI.drwal, co = b.ulepszenie === 'tartak' ? TARTAK.co : LESNICZOWKA.co;
    if (!b.pracuje || (tik + b.id * 7) % Math.round(co / TIK)) return;
    if (b.ulepszenie === 'tartak') {
      const stare = this.teren.drzewaW(b.x, b.z, zasieg!).filter((i) => !this.wyciete[i]).map((i) => ({ i, d: odl(this.teren.drzewa[i], b) })), nowe = this.posadzone.map((p, i) => ({ i: -1 - i, d: odl(p, b) })).filter((q) => q.d <= zasieg!);
      const [cel, nast] = [...stare, ...nowe].sort((a, q) => a.d - q.d || a.i - q.i);
      if (!cel) return;
      if (cel.i >= 0) this.wyciete[cel.i] = 1; else this.posadzone.splice(-1 - cel.i, 1);
      if (!nast) this.zdarzenia.push({ typ: 'bezLasu', budynek: b.id });
      this.wersja++;
      return;
    }
    if (this.posadzone.filter((p) => odl(p, b) <= zasieg!).length >= LESNICZOWKA.najwiecej) return;
    const p = this.gdzieSadzic(b);
    if (p) { this.posadzone.push({ ...p, od: this.czas }); this.wersja++; }
  }
  /** Najbliższe leśniczówce miejsce na nowe drzewo: równo rozsiane, z dala od domów, dróg do nich i muru. */
  private gdzieSadzic(b: Budynek): Punkt | null {
    const { zasieg } = BUDYNKI.drwal;
    for (let i = 0; i < 60; i++) {
      const a = i * 2.39996 + b.id, d = 4 + (zasieg! - 4.5) * Math.sqrt((i + 0.5) / 60), p = { x: b.x + cos(a) * d, z: b.z + sin(a) * d };
      if (this.teren.drzewaW(p.x, p.z, 2).some((k) => !this.wyciete[k]) || this.posadzone.some((q) => odl(q, p) < 2)) continue;
      if (this.teren.przeszkoda(p.x, p.z, 0.8, SPADEK) || this.osady.some((o) => odl(o, p) < DZIEDZINIEC || (o.obwod && Math.abs(odMuru(o.obwod, p.x, p.z)) < 1.8)) || this.kraina.zajete(p.x, p.z, 1)) continue;
      if (this.budynki.some((q) => Math.abs(q.x - p.x) + Math.abs(q.z - p.z) < 14 && odObrysu(obrysBudynku(q), p.x, p.z) < 1.3)) continue;
      return p;
    }
    return null;
  }

  // ───────── Upływ czasu ─────────
  krok(): void {
    this.czas += TIK;
    this.pory.krok();
    const min = TIK / 60, tik = Math.round(this.czas / TIK);
    for (const g of this.gracze) g.bilans = { zywnosc: 0, material: 0 };
    this.pory.zeruj();
    for (const o of this.osady) {
      this.obsadz(o);
      this.gracze[o.gracz].bilans.material += o.wolni * Z_CHRUSTU;
    }
    for (const b of this.budynki) {
      const dom = this.osada(b.osada), g = this.gracze[dom.gracz], rak = this.rakDo(b);
      if (b.budowa || b.ogien) { b.wydajnosc = 0; continue; }
      if (b.ulepszenie === 'tartak' || b.ulepszenie === 'lesniczowka') this.las(b, tik);
      if (!Stan.zMinuty(b.rodzaj)) { b.wydajnosc = rak ? b.pracuje / rak : 1; continue; }
      if (b.jakosc < 0 || (tik + b.id) % 4 === 0) b.jakosc = this.ocena(this.osada(b.osada), b.rodzaj, b.x, b.z, b.obrot, b.id, b.ulepszenie).ile;
      b.wydajnosc = b.jakosc * (b.pracuje / rak) * (this.trofea.dozynki(dom) ? DOZYNKI.razy : 1);
      // Zimą nikt tu nie pracuje, więc liczy się to, co pole da, gdy ludzie wrócą
      if (b.rodzaj === 'pole') { const zwykle = this.pory.odlogiem ? (b.wstrzymany ? 0 : b.jakosc) : b.wydajnosc; b.wydajnosc *= this.pory.plon; this.pory.zPola(g.id, Z_POLA * zwykle, Z_POLA * b.wydajnosc); }
      g.bilans[b.rodzaj === 'pole' || b.rodzaj === 'przystan' ? 'zywnosc' : 'material'] += Stan.zMinuty(b.rodzaj) * b.wydajnosc;
    }
    for (const s of this.szlaki) {
      const targ = this.budynek(s.targ)!, g = this.gracze[this.osada(s.z).gracz];
      g.bilans.zywnosc += s.daje * targ.wydajnosc; g.bilans.material += s.daje * targ.wydajnosc;
    }
    this.ludy.krok();
    for (const g of this.gracze) {
      const gospodarze = this.osadyGracza(g.id);
      g.bilans.zywnosc *= g.zbiera; g.bilans.material *= g.zbiera;
      const syte = this.kraina.ma(g.id, 'olbrzym'), ziola = this.kraina.ma(g.id, 'ziola'), { wDomu, poza } = this.wojna.jedzacy(g.id);
      g.bilans.zywnosc -= (gospodarze.reduce((n, o) => { const p = this.kraina.poza(o.id); return n + this.jedza(o) + (ziola ? 0 : p.ludzie + p.wojownicy); }, 0) + (syte ? 0 : wDomu + (ziola ? 0 : poza * (this.trofea.ma(g.id, 'kuchnia') ? KUCHNIA.je : 1)))) * JE;
      g.material += g.bilans.material * min;
      g.zywnosc = Math.max(0, g.zywnosc + g.bilans.zywnosc * min);
    }
    for (const o of this.osady) this.ludnosc(o);
    this.ogien.krok();
    for (const o of this.osady) { this.budowa(o); this.odnoga(o); this.plotki(o); }
    this.kraina.krok();
    this.wojna.krok();
    this.trofea.krok();
    this.grody.krok();
    for (const w of [...this.wyprawy]) {
      w.przeszla += this.kraina.predkosc(w.gracz) * TIK;
      if (w.przeszla < w.dlugosc) continue;
      this.wyprawy.splice(this.wyprawy.indexOf(w), 1);
      this.zaloz(w.gracz, w.cel.x, w.cel.z, w.ludzie);
    }
    if (tik % 4 === 0) this.mgla.przelicz();
    if (tik % 40 === 7) for (const o of this.osady) this.poszerz(o);
  }
  private obsadz(o: Osada): void {
    // Najpierw pola, żeby osada nie zagłodziła się przez złą kolejność; potem nagrody za trofea, a reszta tak, jak stawiano.
    const zywi = (b: Budynek) => (b.rodzaj === 'pole' || b.rodzaj === 'przystan' ? 2 : BUDYNKI[b.rodzaj].trofeum || BUDYNKI[b.rodzaj].odnoga ? 1 : 0);
    const praca = this.budynkiOsady(o.id).filter((b) => !b.budowa && !b.ogien).sort((a, b) => zywi(b) - zywi(a) || a.id - b.id);
    let wolni = o.ludzie;
    for (const b of praca) { b.pracuje = b.wstrzymany || this.spi(b) ? 0 : Math.min(wolni, this.rakDo(b)); wolni -= b.pracuje; }
    o.wolni = wolni;
  }
  private ludnosc(o: Osada): void {
    const g = this.gracze[o.gracz];
    if (g.zywnosc <= 0 && g.bilans.zywnosc < 0) {
      o.przybedzie = this.tempo(o);
      if ((o.odejdzie -= TIK) <= 0) {
        o.odejdzie = ODCHODZI;
        if (o.ludzie > NAJMNIEJ_LUDZI) { o.ludzie--; this.zdarzenia.push({ typ: 'glod', osada: o.id }); }
      }
    } else {
      o.odejdzie = ODCHODZI;
      if (this.mieszkancy(o) >= this.miejsc(o)) o.przybedzie = this.tempo(o);
      else if ((o.przybedzie = Math.max(0, o.przybedzie - TIK)) === 0 && g.zywnosc >= NA_NOWEGO + (this.pory.odlogiem ? this.pory.naZime(g.id) : 0)) {
        o.ludzie++; g.zywnosc -= NA_NOWEGO; o.przybedzie = this.tempo(o);
      }
    }
    const [kto] = o.szkoli.kolejka;
    if (kto) {
      o.szkoli.czas += TIK;
      if (o.szkoli.czas >= this.czasSzkolenia(o, kto)) { o.szkoli = { kolejka: o.szkoli.kolejka.slice(1), czas: 0 }; this.wojna.wyszkoleni(o, kto, 1, false, { weteran: !!this.trofea.dziala(o, 'plac') }); this.zdarzenia.push({ typ: 'wyszkolony', osada: o.id, jednostka: kto }); }
    }
  }
  /** To, co gród robi sam z siebie dzięki swojej odnodze. */
  private odnoga(o: Osada): void {
    o.kompania = Math.max(0, o.kompania - TIK);
    if (o.odnoga !== 'kopacze' || (o.znajdzie -= TIK) > 0) return;
    o.znajdzie = this.coIleWykop(o);
    if (this.grody.wykopany(o)) return;
    // Broń bez rąk i bez miejsca w wojsku na nic się nie zda: wtedy biorą to, co da się zużyć
    const zbroi = o.kopie === 'bron' ? Math.min(WYKOP.zbroi, o.ludzie - NAJMNIEJ_LUDZI, this.miejscWojownikow(o) - this.wojskaOsady(o) - o.szkoli.kolejka.length) : 0;
    if (zbroi > 0) { o.ludzie -= zbroi; this.wojna.wyszkoleni(o, 'zbrojny', zbroi); this.zdarzenia.push({ typ: 'wykopane', osada: o.id, uzbrojeni: zbroi }); }
    else { this.gracze[o.gracz].material += WYKOP.material; this.zdarzenia.push({ typ: 'wykopane', osada: o.id, lup: { material: WYKOP.material } }); }
  }
  /** Do karczmy zaglądają podróżni i opowiadają o najbliższym miejscu, którego gracz jeszcze nie zna. */
  private plotki(o: Osada): void {
    if (!this.karczma(o) || (o.plotka -= TIK) > 0) return;
    o.plotka = KARCZMA.plotka;
    const g = o.gracz, lokacje = this.kraina.lokacje.filter((l) => !l.pusta && !this.mgla.odkryl(g, l)), obce = this.osady.filter((q) => q.gracz !== g && !this.mgla.zna(g, q));
    const cel = [...lokacje, ...obce].sort((a, b) => odl(a, o) - odl(b, o) || a.id - b.id)[0];
    if (!cel) return;
    this.mgla.opowiedz(g, cel, 'dwor' in cel);
    this.zdarzenia.push({ typ: 'plotka', osada: o.id, miejsce: cel.id });
  }
  /** Wolni ludzie budują po kolei; gdy nikogo nie ma, dorywczo pomaga jedna osoba. Kto gasi pożar, ten nie buduje. */
  private budowa(o: Osada): void {
    const szybko = (this.kraina.ma(o.gracz, 'smola') ? SZYBCIEJ_ZE_SMOLA : 1) * (this.dziala(o, 'ciesielnia') ? CIESIELNIA.szybciej : 1);
    let rece = Math.max(1, o.wolni - o.gasi) * TIK * szybko;
    if (o.ulepsza) {
      const ile = Math.min(o.ulepsza.praca, rece, 6 * TIK * szybko);
      o.ulepsza.praca -= ile; rece -= ile;
      if (o.ulepsza.praca <= 1e-6) {
        o.kierunek = o.ulepsza.kierunek; o.odnoga = o.ulepsza.odnoga; o.poziom++; o.ulepsza = null; o.dwor = DWOR.zycie[o.poziom]; this.wersja++; this.przebuduj();
        o.drugiMur = this.zycieDrugiegoMuru(o); o.znajdzie = this.coIleWykop(o);
        this.zdarzenia.push({ typ: 'ulepszona', osada: o.id }); this.wytyczSzlaki(o.gracz);
      }
    }
    if (o.umacnia && rece > 0 && !this.wojna.bitwa(o.id)) {
      const ile_ = Math.min(o.umacnia.praca, rece, 5 * TIK * szybko);
      o.umacnia.praca -= ile_; rece -= ile_;
      if (o.umacnia.praca <= 1e-6) { o.umacnia = null; o.mur++; for (const q of o.obwod!.odcinki) q.zycie = this.zycieOdcinka(o, q.brama); this.ogrodz(); this.zMuru(o); this.wersja++; this.zdarzenia.push({ typ: 'umocniona', osada: o.id }); }
    }
    for (const b of this.budynki) {
      if (rece <= 0) break;
      // Spalonego nikt nie odbudowuje pod okiem wroga
      if (b.osada !== o.id || !b.budowa || (b.spalone && this.ogien.wrog(b))) continue;
      const ile = Math.min(b.budowa, rece, (b.spalone ? OGIEN.naraz : 4) * TIK * szybko);
      b.budowa -= ile; rece -= ile;
      if (b.budowa <= 1e-6) {
        b.budowa = b.spalone = 0; this.wersja++; this.zdarzenia.push({ typ: 'gotowe', budynek: b.id });
        if (b.schody) this.przejscia();
        if (b.rodzaj === 'targ' || b.schody) this.wytyczSzlaki(o.gracz);
      }
    }
    // Najpierw to, czego jeszcze nie ma, potem ulepszenia tego, co już stoi; budynek cały czas pracuje
    for (const b of this.budynki) {
      if (rece <= 0) break;
      if (b.osada !== o.id || !b.przerabia || b.budowa || b.ogien) continue;
      const ile = Math.min(b.przerabia.praca, rece, 4 * TIK * szybko);
      b.przerabia.praca -= ile; rece -= ile;
      if (b.przerabia.praca > 1e-6) continue;
      b.ulepszenie = b.przerabia.na; b.przerabia = null; b.jakosc = -1; this.wersja++;
      this.zdarzenia.push({ typ: 'przerobiony', budynek: b.id });
      if (b.rodzaj === 'targ') this.wytyczSzlaki(o.gracz);
    }
  }
}
