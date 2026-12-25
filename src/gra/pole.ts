// Wojsko w polu: każdy żołnierz ma swoje miejsce, idzie własnymi nogami i bije tego, kogo dosięgnie.
// Kto wygra, zależy więc od tego, gdzie stoją i skąd przyszli. Wszystko liczy się z obrazu pola z początku
// kroku, a rany zadają obie strony naraz, dlatego nikt nie ma przewagi z tego, że liczy się pierwszy.
import { atan2, cos, hypot, sin } from '../mapa/liczby';
import { N, type Punkt } from '../mapa/swiat';
import type { Przejscie } from './grody';
import { odObrysu, type Obrys } from './obrys';
import { PRZEJAZD, doSzturmu, naMurze, odMuru, odcinekPrzy, odcinekW, przed, srodekOdcinka, wSrodku, wylomy, wzdluz, wzgledem, type Obwod, type Odcinek } from './palisada';
import { konnica, linia, strzelec, ustaw, wKolumnie, wSzyku, przesun, W_ROCIE } from './szyk';
import { dlugosc, naDrodze, type Teren } from './teren';
import { BALISTA, BESTIE, BEZ_OGNIA, CALUN_CZAS, DUZE, GOSCINIEC, JEDNOSTKI, LOWCA_NA_BESTIE, LUSKA_CHRONI, MGLA_TLUMI, MIECZ_BURZY, NA_MURZE, OGIEN, PLATNERZ, POLE, PREDKOSC, PROPORZEC, PSIARNIA, SMOLARNIA, TIK, TREBUSZ, TROFEUM, WALKA, WATAHA, WETERAN, WROTA, type Ktokolwiek } from './zasady';

export interface Zolnierz extends Punkt {
  id: number;
  /** Gdzie stał na początku kroku; ekran płynnie prowadzi go stamtąd tutaj. */
  px: number; pz: number; kat: number; hp: number;
  /** Osada albo lokacja ludu, która go żywi i w której zajmuje miejsce. */
  dom: number;
  /** Kogo bije i za ile sekund uderzy. */
  cel: number; cios: number;
  /** Ile metrów biegnie bez przerwy: od tego zależy siła szarży. */
  rozped: number;
  /** Ile kroków z rzędu nie mógł ruszyć z miejsca. */
  stoi: number;
  /** Dostał zbroję od płatnerza; przeżył bitwę, w której padło wielu, albo wyszedł z placu ćwiczeń. */
  zbroja: boolean; weteran: boolean;
}
/** Kogo albo co oddział ma zaatakować, a budynek podpalić. `x` i `z` wskazują miejsce na murze, w którym ma powstać wyłom, a podpalaczom to, skąd przyszli i dokąd wrócą. */
export interface CelRoty { co: 'rota' | 'forteca' | 'budynek'; id: number; x?: number; z?: number }
/** Oddział: do ośmiu żołnierzy jednego rodzaju, którzy razem idą i razem walczą. */
export interface Rota extends Punkt {
  id: number; gracz: number; kto: Ktokolwiek; ludzie: Zolnierz[];
  /** Kierunek, w którym patrzą. `x` i `z` to środek pierwszego szeregu, a w marszu czoło kolumny. */
  kat: number;
  /** Lokacja, której pilnują; 0, gdy są wolni i słuchają rozkazów w polu. */
  straz: number;
  /** Gdzie mają stać, kiedy nikt ich nie zaczepia. */
  post: Punkt & { kat: number };
  faza: 'stoi' | 'idzie' | 'walczy';
  droga: Punkt[]; dlugosc: number; przeszla: number;
  /** Idą do wrót: na końcu tej drogi wchodzą w mgłę i wychodzą z niej w `do`, a stamtąd idą dalej drogą `potem`. */
  skok: { do: Punkt; potem: Punkt[] } | null;
  cel: CelRoty | null;
  /** Rozkaz marszu wydany w środku walki to odwrót: dopóki wróg jest blisko, nie oglądają się na niego. */
  odwrot: boolean;
  /** Wróg zastał ich na posterunku: przez pierwsze sekundy nadstawiają broń, zamiast wybiegać z szeregu. */
  czekaja: boolean;
  /** Wspólne tempo oddziałów, które idą razem; 0 znaczy: własne. */
  tempo: number;
  /** Pas, którym idą obok innych oddziałów z tego samego rozkazu. */
  bok: number;
  /** Ile razy są silniejsi niż zwykle: bossy i załoga strażnicy. */
  moc: number;
  /** Sojusznicy pod komendą gracza: do której sekundy; 0 znaczy, że są jego własni. */
  do: number;
  /** Skąd zeszli na alarm; gdy wróg odejdzie, wracają tam. */
  dawny: (Punkt & { kat: number }) | null;
  /** Świeżo wyszkoleni idą na miejsce zbiórki i dołączają do stojących tam oddziałów. */
  zbiorka: boolean;
  /** Stoją w lesie swojej leśniczówki i wróg o nich nie wie; liczone co sekundę razem z tym, co widać. */
  ukryta: boolean;
  /** Kryje ich jesienna mgła w dolinie; także w marszu. */
  wMgle: boolean;
  /** Od ilu sekund się biją i od ilu nikt ich nie tknął. */
  wWalce: number; spokoj: number;
  /** Oswojone ghule: ilu poległych już zjadły. */
  zjedli: number;
  /** Numer trofeum, które niosą, i osady, której proporzec mają; 0, gdy nic. */
  niesie: number; proporzec: number;
  /** Ile ciężkich bitew przeżyli, jaki znak za to noszą (0, gdy żaden) i od ilu sekund uczą następnego nowego. */
  bitew: number; znak: number; nauka: number;
  /** Strzelcy, którzy stoją teraz na murze swojej osady. */
  naMurze: boolean;
}
/** Kto strzela z murów: wieża albo główny budynek. */
export interface Strzelec extends Punkt { id: number; wys: number; zasieg: number; sila: number; /** Balista najpierw celuje w machiny i wielkie bestie. */ balista?: boolean; /** Trebusz rzuca rzadko, ale razi wszystkich w tylu metrach od miejsca, w które trafi. */ odlamki?: number }
/** Miejsce, które broni się samo: osada gracza albo ludu. */
export interface Forteca extends Punkt {
  id: number; gracz: number;
  /** Dokąd sięga okolica, którą załoga uważa za swoją. */
  r: number;
  /** Mur z odcinków, które padają osobno; null, gdy go nie ma. Drugi mur jest okrągły i stoi w odległości `r2`. */
  obwod: Obwod | null; r2: number; drugiMur: number;
  /** Główny budynek: ile mu zostało i jaki ma promień. */
  dwor: number; rd: number;
  strzelcy: Strzelec[];
  /** Czy łucznicy wchodzą tu na mur. */
  naMurze: boolean;
}
/** Co gracz ma ze swoich miejsc i trofeów. */
export interface Premie { atak: number; zycie: number; calun: boolean; miecz: boolean; luska: boolean; predkosc: number; /** Ile razy szybciej goją się rany poza osadami. */ leczy: number; /** Katapulty rzucają płonącą smołą. */ smola: boolean }
export interface Pocisk { co: 'strzala' | 'pocisk' | 'belt' | 'smola' | 'glaz'; /** Czyj, jeśli to widać po barwie. */ gracz?: number; x: number; z: number; wys: number; dx: number; dz: number }

/** To, czego pole potrzebuje od reszty gry. */
export interface Otoczenie {
  teren: Teren;
  fortece(): Forteca[];
  premie(gracz: number): Premie;
  /** Wrota we mgle, z których korzysta wojsko tego gracza. */
  przejscia(gracz: number): Przejscie[];
  /** Czy te oddziały są sobie wrogie. */
  wrogie(a: Rota, b: Rota): boolean;
  /** Czy oddział wolno zaatakować tę fortecę. */
  wrogaForteca(a: Rota, f: Forteca): boolean;
  /** Ktoś zadał cios: tu zaczynają się i trwają bitwy. */
  trafil(kto: number, kogo: number, gdzie: Punkt, forteca?: Forteca): void;
  padl(q: Rota, u: Zolnierz, kto: number): void;
  runal(f: Forteca, co: 'mur' | 'drugiMur' | 'dwor', kto: number, odcinek?: Odcinek): void;
  /** Budynek, który da się teraz podpalić, i miejsce tuż przy nim po stronie punktu `z`; null, gdy już płonie albo go nie ma. */
  doPodpalenia(id: number, z: Punkt): { obrys: Obrys; przy: Punkt } | null;
  /** Podpalacze pracują: tyle osobosekund przybyło. */
  podklada(q: Rota, id: number, ile: number): void;
  /** Następny budynek dla oddziału, który skończył z tym; 0, gdy nie ma. */
  nastepny(q: Rota, id: number): number;
}

interface Wpis { u: Zolnierz; q: Rota }
const KRATKA = 4;
/** Tak blisko środka bramy idzie się przejazdem, a nie przez słupki. */
const W_BRAMIE = PRZEJAZD + 0.5;
/** Z tej odległości wojsko rusza do szturmu: idzie już szeroko, a nie w kolumnie. */
export const POD_MUR = 90;
/** Podpalacze obchodzą osady szerokim łukiem: ile razy dłużej wolą iść, niż wejść przez cudzą bramę. */
const OMIJA = 8;
/** Przy murze pracują dwa szeregi: pierwszy rąbie, drugi podaje belki. */
const DRUGI_SZEREG = 0.9;
const klucz = (x: number, z: number): number => ((z / KRATKA) | 0) * 512 + ((x / KRATKA) | 0);
const odl = (a: Punkt, b: Punkt): number => hypot(a.x - b.x, a.z - b.z);
export const srodek = (q: Rota): Punkt => { let x = 0, z = 0; for (const u of q.ludzie) { x += u.x; z += u.z; } const n = q.ludzie.length || 1; return { x: x / n, z: z / n }; };
export const zycie = (k: Ktokolwiek): number => JEDNOSTKI[k].zycie;
/** Czy ten oddział umie podpalać i z ilu metrów. */
export const umiePalic = (k: Ktokolwiek): boolean => !BEZ_OGNIA.includes(k);
/** Czy ten oddział kryje się teraz w lesie: kto rusza albo zaczyna się bić, ten już się nie kryje. */
export const ukryty = (q: Rota): boolean => (q.faza === 'stoi' && (q.ukryta || q.wMgle)) || (q.faza === 'idzie' && q.wMgle);
/** Machiny i wielkie bestie: w nie najpierw mierzy balista. */
export const wielki = (k: Ktokolwiek): boolean => DUZE.includes(k);
const siegaOgniem = (k: Ktokolwiek): number => (k === 'katapulta' ? POLE.katapulta.zasieg * 0.8 : OGIEN.siega);
const bestia = (k: Ktokolwiek): boolean => (BESTIE as Ktokolwiek[]).includes(k);

export class Pole {
  roty: Rota[] = [];
  /** Pociski wystrzelone w ostatnim kroku. Tylko dla ekranu: na grę nie wpływają. */
  pociski: Pocisk[] = [];
  /** Kto w ostatnim kroku przeszedł przez mgłę i dokąd; też tylko dla ekranu. */
  skoki: { rota: number; z: Punkt; do: Punkt }[] = [];
  /** Kto zginął w ostatnim kroku. Także tylko dla ekranu. */
  padli: (Punkt & { kat: number; kto: Ktokolwiek; gracz: number })[] = [];
  /** Numer kroku; ekran poznaje po nim, że coś się zmieniło. */
  tik = 0;
  private kraty = new Map<number, Wpis[]>();
  private poId = new Map<number, Wpis>();
  private tlok = new Map<number, number>();
  private srodki = new Map<number, Punkt>();
  private rany = new Map<number, number>();
  private zabojca = new Map<number, number>();
  private fort: Forteca[] = [];
  private premie = new Map<number, Premie>();
  /** Oddziały z proporcem: kto bije się blisko nich, ten bije mocniej. */
  private sztandary: Rota[] = [];
  /** Kto właśnie dotarł na zbiórkę. */
  private zbierz: Rota[] = [];
  constructor(private readonly o: Otoczenie, private readonly nowyId: () => number) {}

  // ───────── Skład ─────────
  rota(id: number): Rota | undefined { return this.roty.find((q) => q.id === id); }
  /** Stawia nowy oddział. `skad` to miejsce, z którego wychodzą, jeśli inne niż posterunek. */
  postaw(gracz: number, kto: Ktokolwiek, ile: number, dom: number, post: Punkt & { kat: number }, straz = 0, moc = 1, skad: Punkt = post): Rota {
    const q: Rota = { id: this.nowyId(), gracz, kto, ludzie: [], x: skad.x, z: skad.z, kat: post.kat, straz, post: { ...post }, faza: 'stoi', droga: [], dlugosc: 0, przeszla: 0, skok: null, cel: null, odwrot: false, czekaja: false, tempo: 0, bok: 0, do: 0, zbiorka: false, ukryta: false, wMgle: false, dawny: null, moc, wWalce: 0, spokoj: 99, zjedli: 0, niesie: 0, proporzec: 0, bitew: 0, znak: 0, nauka: 0, naMurze: false };
    for (let i = 0; i < ile; i++) this.dolacz(q, dom, skad === post ? this.naMiejsce(q, i, ile, post) : skad);
    this.roty.push(q);
    return q;
  }
  dolacz(q: Rota, dom: number, p: Punkt): Zolnierz {
    const id = this.nowyId(), u: Zolnierz = { id, x: p.x, z: p.z, px: p.x, pz: p.z, kat: q.kat, hp: zycie(q.kto), dom, cel: 0, cios: ((id % 4) + 1) * TIK, rozped: 0, stoi: 0, zbroja: false, weteran: false };
    q.ludzie.push(u);
    return u;
  }
  usun(q: Rota): void { const i = this.roty.indexOf(q); if (i >= 0) this.roty.splice(i, 1); }
  /** Czy to miejsce wypada w samym murze albo po jego drugiej stronie niż posterunek. */
  private wMurze(p: Punkt, post: Punkt): boolean { return this.fort.some((f) => { const w = f.obwod; if (!w) return false; const d = odl(p, w); return d > w.najblizej - 1 && d < w.najdalej + 1 && (Math.abs(odMuru(w, p.x, p.z)) < 0.75 || wSrodku(w, p.x, p.z) !== wSrodku(w, post.x, post.z)); }); }
  /** Nikt nie staje w samym murze: swoi stają tuż za nim, obcy po tej stronie, po której są. */
  private obokMuru<T extends Punkt>(p: T, gracz: number): T {
    const { teren } = this.o;
    for (const f of this.fort) {
      const w = f.obwod, d = w && odl(p, w) < w.najdalej + 2 ? odMuru(w, p.x, p.z) : 9;
      if (!w || Math.abs(d) > 1.6 || odcinekPrzy(w, p).zycie <= 0) continue;
      const m = naMurze(w, wzdluz(w, p.x, p.z)), str = f.gracz === gracz || d < 0 ? -1.8 : 1.8;
      for (const k of [str, -str]) { const n = przed(m, k); if (teren.najblizsze(n.x, n.z, 0) >= 0 && !teren.zabudowane(n.x, n.z)) return { ...p, ...n }; }
    }
    return p;
  }
  /** Miejsce w szyku na posterunku; gdy wypada na ścianie skalnej albo w murze, przysuwa się do środka. */
  private naMiejsce(q: Rota, i: number, n: number, post: Punkt & { kat: number }): Punkt {
    const m = wSzyku(i, n, q.kto), { teren } = this.o;
    for (let k = 1; k > 0.05; k -= 0.25) {
      const p = przesun(post, post.kat, m.bok * k, m.tyl * k);
      if (teren.prosto(post.x, post.z, p.x, p.z) && !this.wMurze(p, post)) return p;
    }
    return post;
  }

  // ───────── Rozkazy ─────────
  /** Oddział idzie do wskazanego miejsca. Zwraca `false`, gdy nie da się tam dojść. */
  poslij(q: Rota, dokad: Punkt & { kat: number }, cel: CelRoty | null = null, tempo = 0, droga?: Punkt[]): boolean {
    // Kto nie umie podpalać, ten osłania podpalaczy
    if (cel?.co === 'budynek') { const c = srodek(q); cel = umiePalic(q.kto) ? { ...cel, x: c.x, z: c.z } : null; }
    const post = cel ? dokad : this.obokMuru(dokad, q.gracz);
    const od = srodek(q), trasa = droga ?? this.trasa(od, post, q.gracz, cel?.co === 'budynek' ? OMIJA : 1);
    if (!trasa.length) return false;
    // Kto dostał rozkaz marszu w środku walki, ten się wycofuje; kto ma kogoś zaatakować, ten nie
    q.odwrot = q.faza === 'walczy' && !cel;
    q.cel = cel; q.post = { ...post }; q.tempo = tempo; q.dawny = null;
    this.wDroge(q, trasa);
    return true;
  }
  stoj(q: Rota): void { const p = srodek(q); q.cel = null; q.skok = null; q.dawny = null; q.odwrot = false; q.droga = []; q.dlugosc = q.przeszla = 0; q.faza = 'stoi'; q.post = this.obokMuru({ x: p.x, z: p.z, kat: q.kat }, q.gracz); }
  /** Jak szybko idzie ten oddział, gdy nic go nie spowalnia. */
  predkosc(q: Rota, premia = this.o.premie(q.gracz).predkosc): number { return PREDKOSC * POLE[q.kto].predkosc * premia * (q.niesie ? TROFEUM.wolniej : 1); }
  /**
   * Wspólny rozkaz dla kilku oddziałów: idą razem, najwyżej po trzy obok siebie, w tempie najwolniejszego, a na
   * miejscu ustawiają się w szyk. Zwraca te, które nie mają tam jak dojść.
   */
  marsz(roty: Rota[], p: Punkt, kat: number, szer = 0, cel: CelRoty | null = null): Rota[] {
    const { teren } = this.o, nieDojda: Rota[] = [], miejsca = ustaw(roty.map((q) => ({ id: q.id, kto: q.kto, ile: q.ludzie.length })), p, kat, szer);
    const post = (q: Rota) => { const m = this.stanie(p, miejsca.get(q.id)!) ?? p; return { ...(cel?.co === 'budynek' && this.zagrodzone(p, m, q.gracz) ? p : m), kat }; };
    // Pod mur wszyscy dochodzą w tej samej chwili: szybsi zwalniają, zamiast stać pod strzałami i czekać na tarany
    const razem = cel?.co === 'forteca' ? roty.filter((q) => odl(srodek(q), p) < POD_MUR) : [], chwila = Math.max(0, ...razem.map((q) => odl(srodek(q), p) / this.predkosc(q)));
    for (const q of razem) { const v = this.predkosc(q), d = odl(srodek(q), p); if (!this.poslij(q, post(q), cel, d < 10 ? v : Math.max(v * 0.4, Math.min(v, d / chwila)))) nieDojda.push(q); q.bok = 0; }
    for (const zostalo = roty.filter((q) => !razem.includes(q)); zostalo.length;) {
      const a = srodek(zostalo[0]), grupa = zostalo.filter((q, i) => { const s = srodek(q); return !i || (odl(s, a) < 24 && teren.prosto(s.x, s.z, a.x, a.z)); });
      for (const q of grupa) zostalo.splice(zostalo.indexOf(q), 1);
      const tempo = Math.min(...grupa.map((q) => this.predkosc(q))), wspolna = grupa.length > 1 && odl(a, p) > 30 ? this.trasa(a, p, grupa[0].gracz, cel?.co === 'budynek' ? OMIJA : 1) : [];
      if (wspolna.length < 3) { for (const q of grupa) { if (!this.poslij(q, post(q), cel, tempo)) nieDojda.push(q); q.bok = 0; } continue; }
      // Kto ma stać z przodu, ten idzie z przodu; za trójką idzie następna trójka
      const kolej = [...grupa].sort((q, r) => linia(q.kto) - linia(r.kto) || odl(srodek(q), p) - odl(srodek(r), p) || q.id - r.id), pasow = Math.min(3, kolej.length);
      kolej.forEach((q, i) => {
        const s = srodek(q), m = post(q), od = wspolna.findIndex((w) => odl(w, a) > 4);
        let do_ = wspolna.length - 1;
        while (do_ > od && (odl(wspolna[do_], p) < 9 || !teren.prosto(wspolna[do_].x, wspolna[do_].z, m.x, m.z))) do_--;
        const droga = do_ > od ? [s, ...wspolna.slice(od, do_ + 1), { x: m.x, z: m.z }] : undefined;
        if (!this.poslij(q, m, cel, tempo, droga)) { nieDojda.push(q); return; }
        q.bok = droga ? (((i % pasow) + 1) % pasow - (pasow - 1) / 2) * 3.3 : 0;
        q.przeszla -= Math.floor(i / pasow) * 6.5;
      });
    }
    return nieDojda;
  }
  /** Punkt w szyku przysunięty do środka na tyle, żeby dało się na nim stanąć. */
  private stanie(p: Punkt, m: Punkt): Punkt | null {
    for (let k = 1; k > 0.05; k -= 0.2) { const x = p.x + (m.x - p.x) * k, z = p.z + (m.z - p.z) * k; if (this.o.teren.prosto(p.x, p.z, x, z)) return { x, z }; }
    return null;
  }
  /** Rozdziela oddział: `ile` ostatnich żołnierzy tworzy nowy, który stoi tuż obok. */
  podziel(q: Rota, ile: number): Rota | null {
    if (ile < 1 || ile >= q.ludzie.length) return null;
    const n: Rota = { ...q, id: this.nowyId(), post: { ...q.post }, droga: [...q.droga], cel: q.cel && { ...q.cel }, niesie: 0, proporzec: 0, bitew: q.znak ? 0 : q.bitew, znak: 0, nauka: 0, ludzie: q.ludzie.splice(q.ludzie.length - ile) };
    this.roty.push(n);
    if (q.faza === 'stoi') {
      const kto = [q, n], gdzie = ustaw(kto.map((r) => ({ id: r.id, kto: r.kto, ile: r.ludzie.length })), q.post, q.post.kat);
      const p = { ...q.post };
      for (const r of kto) { const m = this.stanie(p, gdzie.get(r.id)!) ?? p; r.post = { ...m, kat: p.kat }; r.x = m.x; r.z = m.z; }
    }
    return n;
  }
  /** Łączy oddziały tego samego rodzaju w jak najmniej pełnych. */
  polacz(roty: Rota[]): void {
    const wolne = roty.filter((q) => q.ludzie.length < W_ROCIE).sort((a, b) => b.ludzie.length - a.ludzie.length || a.id - b.id);
    for (const q of wolne) {
      if (!q.ludzie.length) continue;
      const s = srodek(q);
      for (const r of [...wolne].reverse()) {
        if (r === q || !r.ludzie.length || q.ludzie.length >= W_ROCIE || r.kto !== q.kto || r.do !== q.do || r.straz !== q.straz || r.moc !== q.moc || odl(srodek(r), s) > 26) continue;
        q.ludzie.push(...r.ludzie.splice(0, W_ROCIE - q.ludzie.length));
        // To, co nieśli, idzie dalej z tymi samymi ludźmi
        if (!r.ludzie.length) { if (r.niesie && !q.niesie) q.niesie = r.niesie; if (r.proporzec && !q.proporzec) q.proporzec = r.proporzec; if (r.znak && !q.znak) { q.znak = r.znak; q.bitew = r.bitew; } }
      }
    }
    this.roty = this.roty.filter((q) => q.ludzie.length);
  }
  private trasa(a: Punkt, b: Punkt, gracz: number, omijaj = 1): Punkt[] { const { teren } = this.o; return teren.prosto(a.x, a.z, b.x, b.z) && !teren.zabudowane((a.x + b.x) / 2, (a.z + b.z) / 2) && !this.zagrodzone(a, b, gracz) ? [{ x: a.x, z: a.z }, { x: b.x, z: b.z }] : teren.trasa(a.x, a.z, b.x, b.z, gracz, omijaj); }
  /** Czy da się tam dojść bez przebijania się przez cudzy mur. Tylko pyta, niczego nie zmienia. */
  wolnaDroga(a: Punkt, b: Punkt, gracz: number, forty: Forteca[]): boolean {
    const t = this.trasa(a, b, gracz, OMIJA);
    return t.length > 0 && !t.some((p, i) => i > 0 && forty.some((f) => f.gracz !== gracz && f.obwod && this.przecina(f.obwod, t[i - 1].x, t[i - 1].z, p.x, p.z, false)));
  }
  /** Czy na prostej drodze stoi jakikolwiek mur, także własny: swój też przechodzi się tylko bramą. */
  private zagrodzone(a: Punkt, b: Punkt, gracz: number): boolean { return (this.fort.length ? this.fort : this.o.fortece()).some((f) => f.obwod && this.przecina(f.obwod, a.x, a.z, b.x, b.z, f.gracz === gracz)); }
  private wDroge(q: Rota, wprost: Punkt[]): void {
    const skrot = this.przezMgle(q, wprost), trasa = skrot ? skrot.droga : wprost;
    q.skok = skrot && { do: skrot.do, potem: skrot.potem };
    q.droga = trasa; q.dlugosc = dlugosc(trasa);
    // Kolumna rusza od środka oddziału, więc nikt nie musi się najpierw cofać
    q.przeszla = Math.min(q.dlugosc, 1.2); q.bok = 0; q.faza = 'idzie'; q.x = trasa[0].x; q.z = trasa[0].z;
  }

  /** Lód puścił, a część brodów zalało: kto stał na wodzie, wychodzi na najbliższy brzeg, a kto miał przez nią iść, szuka innej drogi. */
  naBrzeg(): void {
    const { teren } = this.o, suchy = (p: Punkt): Punkt | null => { const i = teren.brzeg(p.x, p.z, 0) >= 0 ? -1 : teren.brzeg(p.x, p.z, 16); return i < 0 ? null : { x: (i % N) + 0.5, z: ((i / N) | 0) + 0.5 }; };
    for (const q of this.roty) {
      for (const u of q.ludzie) { const p = suchy({ x: u.x, z: u.z }); if (p) { u.x = u.px = p.x; u.z = u.pz = p.z; } }
      const p = suchy(q), m = suchy(q.post);
      if (p) { q.x = p.x; q.z = p.z; }
      if (m) q.post = { ...q.post, ...m };
      if (q.dawny) { const d = suchy(q.dawny); if (d) q.dawny = { ...q.dawny, ...d }; }
      if (q.faza !== 'idzie' || !q.ludzie.length) continue;
      const dalej = [naDrodze(q.droga, q.przeszla), ...q.droga.filter((_, i) => i && dlugosc(q.droga.slice(0, i + 1)) > q.przeszla)];
      if (dalej.every((w, i) => !i || teren.prosto(dalej[i - 1].x, dalej[i - 1].z, w.x, w.z))) continue;
      const cel = q.skok ? q.skok.potem[q.skok.potem.length - 1] : q.droga[q.droga.length - 1], t = this.trasa(srodek(q), suchy(cel) ?? cel, q.gracz);
      if (t.length) this.wDroge(q, t); else this.stoj(q);
    }
  }
  /** Czy przez wrota Latarników jest wyraźnie bliżej: droga do nich i druga, którą pójdą po wyjściu z mgły. */
  private przezMgle(q: Rota, wprost: Punkt[]): { droga: Punkt[]; do: Punkt; potem: Punkt[] } | null {
    if (q.gracz < 0 || q.straz || q.do) return null;
    const wrota = this.o.przejscia(q.gracz);
    if (!wrota.length) return null;
    const a = wprost[0], b = wprost[wprost.length - 1];
    let naj = dlugosc(wprost) - WROTA.zysk, best: { droga: Punkt[]; do: Punkt; potem: Punkt[] } | null = null;
    for (const p of wrota) {
      if (odl(a, p.z) + odl(p.do, b) >= naj) continue;
      const droga = this.trasa(a, p.z, q.gracz), potem = droga.length ? this.trasa(p.do, b, q.gracz) : [];
      if (!potem.length) continue;
      const razem = dlugosc(droga) + dlugosc(potem);
      if (razem < naj) { naj = razem; best = { droga, do: p.do, potem }; }
    }
    return best;
  }
  /** Oddział stoi przy wrotach: znika we mgle i staje w szyku po drugiej stronie. Gdy wrót już nie ma, idzie pieszo. */
  private wychodzi(q: Rota): void {
    const { do: p } = q.skok!, s = srodek(q), sa = this.o.przejscia(q.gracz).some((w) => odl(w.do, p) < 0.5), post = { ...p, kat: atan2(q.post.z - p.z, q.post.x - p.x) }, n = q.ludzie.length;
    q.skok = null;
    if (sa) {
      this.skoki.push({ rota: q.id, z: s, do: p });
      q.ludzie.forEach((u, i) => { const m = this.naMiejsce(q, i, n, post); u.x = u.px = m.x; u.z = u.pz = m.z; u.kat = post.kat; u.rozped = 0; });
      q.x = p.x; q.z = p.z; q.kat = post.kat;
    }
    const z = sa ? p : s, t = this.trasa(z, q.post, q.gracz);
    if (t.length) this.wDroge(q, t); else { q.faza = 'stoi'; q.post = { ...z, kat: post.kat }; }
  }

  // ───────── Jeden krok ─────────
  krok(): void {
    this.tik++; this.pociski = []; this.skoki = []; this.padli = []; this.rany.clear(); this.zabojca.clear(); this.premie.clear();
    if (!this.roty.length) return;
    this.fort = this.o.fortece();
    this.obraz();
    this.sztandary = this.roty.filter((q) => q.proporzec);
    for (const q of this.roty) this.namysl(q);
    for (const q of this.roty) this.ruch(q);
    this.zMurow();
    this.rozlicz();
    for (const q of this.zbierz.splice(0)) this.polacz(this.roty.filter((r) => r.kto === q.kto && r.gracz === q.gracz && !r.straz && r.faza === 'stoi' && odl(r.post, q.post) < 14));
  }
  /** Zapamiętuje, gdzie kto stoi na początku kroku. */
  private obraz(): void {
    this.kraty.clear(); this.poId.clear(); this.tlok.clear(); this.srodki.clear();
    for (const q of this.roty) {
      this.srodki.set(q.id, srodek(q));
      for (const u of q.ludzie) {
        u.px = u.x; u.pz = u.z;
        const w = { u, q }, k = klucz(u.x, u.z), krata = this.kraty.get(k);
        if (krata) krata.push(w); else this.kraty.set(k, [w]);
        this.poId.set(u.id, w);
        if (u.cel && !strzelec(q.kto)) this.tlok.set(u.cel, (this.tlok.get(u.cel) ?? 0) + 1);
      }
    }
  }
  private premia(g: number): Premie { let p = this.premie.get(g); if (!p) this.premie.set(g, (p = this.o.premie(g))); return p; }

  /** Czy ten odcinek drogi przechodzi przez mur, który stoi. Wyłom przepuszcza wszystkich, a brama tylko swoich. */
  private przecina(w: Obwod, x0: number, z0: number, x1: number, z1: number, swoj: boolean): boolean {
    const L = hypot(x1 - x0, z1 - z0), a = hypot(x0 - w.x, z0 - w.z), b = hypot(x1 - w.x, z1 - w.z);
    if (Math.min(a, b) > w.najdalej + L / 2 || Math.max(a, b) < w.najblizej) return false;
    // Długą drogę sprawdza się po kawałku, bo może wejść do osady i z niej wyjść
    const n = Math.max(1, Math.ceil(L / 3));
    let x = x0, z = z0, w0 = wSrodku(w, x0, z0);
    for (let i = 1; i <= n; i++) {
      const X = x0 + ((x1 - x0) * i) / n, Z = z0 + ((z1 - z0) * i) / n, w1 = wSrodku(w, X, Z);
      if (w0 !== w1) {
        let p = 0, k = 1;
        for (let j = 0; j < 7; j++) { const m = (p + k) / 2; if (wSrodku(w, x + (X - x) * m, z + (Z - z) * m) === w0) p = m; else k = m; }
        const s = wzdluz(w, x + (X - x) * k, z + (Z - z) * k), o = odcinekW(w, s);
        if (o.zycie > 0 && !(swoj && o.brama && Math.abs(wzgledem(w, s, srodekOdcinka(o))) < W_BRAMIE)) return true;
      }
      x = X; z = Z; w0 = w1;
    }
    return false;
  }
  /** Czy między tymi punktami stoi mur, którego ten oddział nie przejdzie. `swoj` pyta też o własny mur, przez który chodzi się tylko bramą. */
  private mur(q: Rota, x0: number, z0: number, x1: number, z1: number, swoj = false): Forteca | null {
    for (const f of this.fort) {
      const moj = f.gracz === q.gracz;
      if (moj ? !swoj || !f.obwod : (!f.obwod && f.drugiMur <= 0) || !this.o.wrogaForteca(q, f)) continue;
      if (f.obwod && this.przecina(f.obwod, x0, z0, x1, z1, moj)) return f;
      if (!moj && f.drugiMur > 0 && hypot(x0 - f.x, z0 - f.z) > f.r2 !== hypot(x1 - f.x, z1 - f.z) > f.r2) return f;
    }
    return null;
  }
  /** Czy stąd do głównego budynku trzeba jeszcze przejść przez mur. */
  private przedMurem(f: Forteca, p: Punkt): boolean { return !!f.obwod && !wSrodku(f.obwod, p.x, p.z); }
  /** Najbliższy wyłom, przez który da się wejść. */
  private wylom(f: Forteca, p: Punkt): Odcinek | null { let best: Odcinek | null = null, naj = Infinity; if (f.obwod) for (const o of wylomy(f.obwod)) { const d = odl(o, p); if (d < naj) { naj = d; best = o; } } return best; }
  /** Odcinek, w którym ten oddział robi wyłom: wskazany w rozkazie albo najbliższy. */
  private odcinek(q: Rota, f: Forteca, p: Punkt): Odcinek { const { cel } = q; return doSzturmu(f.obwod!, cel?.id === f.id && cel.x !== undefined ? { x: cel.x, z: cel.z! } : p); }

  // ───────── Co robi oddział ─────────
  private namysl(q: Rota): void {
    const s = this.srodki.get(q.id)!, { zasieg } = POLE[q.kto], strzela = strzelec(q.kto);
    q.spokoj += TIK;
    q.naMurze = strzela && q.kto !== 'katapulta' && q.faza !== 'idzie' && !q.straz && this.fort.some((f) => { if (!f.naMurze || !f.obwod || f.gracz !== q.gracz || odl(s, f) > f.obwod.najdalej + 1) return false; const d = odMuru(f.obwod, s.x, s.z); return d < 0 && d > -3.4 && odcinekPrzy(f.obwod, s).zycie > 0; });
    if (q.odwrot && !this.najblizszy(q, s, 15)) q.odwrot = false;
    const walczyl = q.faza === 'walczy', dom = q.straz ? undefined : this.fort.find((f) => f.gracz === q.gracz && odl(f, q.post) <= f.r);
    // Wskazany cel, który już nie istnieje, przestaje obowiązywać
    const tenOddzial = q.cel?.co === 'rota' ? this.rota(q.cel.id) : undefined, celRoty = tenOddzial && !ukryty(tenOddzial) ? tenOddzial : undefined, celFort = q.cel?.co === 'forteca' ? this.fort.find((f) => f.id === q.cel!.id) : undefined;
    if (q.cel?.co === 'budynek') { if (!q.odwrot && !this.o.doPodpalenia(q.cel.id, s)) this.dalej(q, s); }
    else if (q.cel && !celRoty && !celFort) { q.cel = null; if (q.faza !== 'stoi') { this.stoj(q); q.faza = 'stoi'; } }
    let wrog = false;
    if (!q.odwrot) {
      // Kto widzi, że obok biją się swoi, ten idzie im na pomoc
      const pomoc = !walczyl && this.roty.some((r) => r.gracz === q.gracz && r !== q && r.faza === 'walczy' && odl(this.srodki.get(r.id)!, s) < 15);
      const promien = (q.kto === 'pies' ? PSIARNIA.siega : Math.max(zasieg + 2, 10) + (q.naMurze ? NA_MURZE.dalej : 0)) + (walczyl || pomoc ? 5 : 0);
      const w = this.najblizszy(q, s, promien, true);
      if (w) wrog = !this.zaDaleko(q, w.u, dom);
      // Kogo mają zaatakować, tego widzą z daleka
      if (!wrog && celRoty && celRoty.ludzie.length) { const c = this.srodki.get(celRoty.id)!; wrog = odl(s, c) < 16 && (strzela || this.osiagalny(q, s, c)); }
      if (!wrog && celFort) {
        const przy = Math.max(3.5, zasieg);
        // Wyłom to droga do środka, więc nikt się przed nim nie zatrzymuje
        if (!this.przedMurem(celFort, s)) wrog = odl(s, celFort) <= celFort.rd + przy;
        else if (!this.wylom(celFort, s)) { const o = this.odcinek(q, celFort, s); wrog = odl(s, o) <= przy + 2; }
      }
    }
    if (wrog) { if (!walczyl) { q.czekaja = q.faza === 'stoi' && !q.cel; q.faza = 'walczy'; q.wWalce = 0; } q.wWalce += TIK; q.x = s.x; q.z = s.z; return; }
    if (walczyl) this.poWalce(q, s, celRoty, celFort);
    // Ruchomy cel: co dwie sekundy sprawdzają, dokąd poszedł
    else if (celRoty && (this.tik + q.id) % 8 === 0) this.gon(q, s, this.srodki.get(celRoty.id)!);
    else if (celFort && q.faza === 'stoi' && (this.tik + q.id) % 8 === 0) this.podForteca(q, s, celFort);
    else if (q.cel?.co === 'budynek' && q.faza === 'stoi') this.podpalaj(q, s);
    else if (!q.cel && !q.odwrot && (q.faza === 'stoi' || q.dawny) && (this.tik + q.id) % 4 === 0) this.alarm(q, s, dom);
  }
  /** Kto czeka w osadzie, ten sam idzie na mur, gdy ktoś ją atakuje, a po wszystkim wraca na swoje miejsce. */
  private alarm(q: Rota, s: Punkt, dom?: Forteca): void {
    // Kto siedzi w zasadzce, ten czeka, aż wróg podejdzie, albo na rozkaz
    if (!dom || q.ukryta) return;
    let wrog: Punkt | null = null, naj = dom.r + 9;
    for (const r of this.roty) { if (r.gracz === q.gracz || ukryty(r) || !this.o.wrogie(q, r)) continue; const c = this.srodki.get(r.id)!, d = odl(c, dom); if (d < naj) { naj = d; wrog = c; } }
    const dawny = q.dawny ?? q.post, w = dom.obwod;
    if (!wrog) { if (q.dawny) { const t = this.trasa(s, dawny, q.gracz); q.post = { ...dawny }; q.dawny = null; if (t.length) this.wDroge(q, t); } return; }
    // Za murem stoi się tuż przy nim, a strzelcy krok dalej; bez muru wychodzi się wrogowi naprzeciw
    let kat = atan2(wrog.z - dom.z, wrog.x - dom.x), cel: Punkt;
    if (w && !wSrodku(w, wrog.x, wrog.z)) {
      // Wyłomu pilnuje się najpierw; oddziały stają obok siebie, a nie w jednym miejscu
      const o = this.wylom(dom, wrog), bliski = o && odl(o, wrog) < 26 ? srodekOdcinka(o) : wzdluz(w, wrog.x, wrog.z), m = naMurze(w, bliski + ((q.id % 5) - 2) * 2.2);
      kat = m.kat;
      cel = [strzelec(q.kto) ? (dom.naMurze ? 1.6 : 3.8) : dom.naMurze ? 3.6 : 1.5, 2.4, 1.2].map((d) => przed(m, -d)).find((p) => !this.o.teren.zabudowane(p.x, p.z)) ?? przed(m, -1.5);
    } else { const d = Math.max(dom.rd + 2, Math.min(naj - 2, w ? 99 : dom.r)); cel = { x: dom.x + cos(kat) * d, z: dom.z + sin(kat) * d }; }
    if (odl(cel, q.post) < 5) return;
    const t = this.trasa(s, cel, q.gracz);
    if (t.length) { this.wDroge(q, t); q.dawny = dawny; q.post = { ...cel, kat }; }
  }
  /** Walka obok się skończyła: wracają do przerwanego rozkazu albo na posterunek. */
  private poWalce(q: Rota, s: Punkt, celRoty?: Rota, celFort?: Forteca): void {
    q.wWalce = 0; q.faza = 'stoi'; q.x = s.x; q.z = s.z;
    if (celRoty) { this.gon(q, s, this.srodki.get(celRoty.id)!); return; }
    if (celFort) { this.podForteca(q, s, celFort); return; }
    if (q.cel?.co === 'budynek') { this.podBudynek(q, s); return; }
    if (odl(s, q.post) > 1.5) { const t = this.trasa(s, q.post, q.gracz); if (t.length) this.wDroge(q, t); else q.post = { ...s, kat: q.kat }; }
  }
  /** Szturm trwa: pod mur, a przez wyłom prosto do głównego budynku. */
  private podForteca(q: Rota, s: Punkt, f: Forteca): void {
    if (this.przedMurem(f, s) && !this.wylom(f, s)) {
      const o = this.odcinek(q, f, s), p = przed(o, 1.8), t = this.trasa(s, p, q.gracz);
      if (t.length) { q.post = { ...p, kat: atan2(o.z - p.z, o.x - p.x) }; this.wDroge(q, t); }
      return;
    }
    const od = odl(s, f), R = f.drugiMur > 0 && od > f.r2 - 0.4 ? f.r2 : f.rd, t = this.trasa(s, f, q.gracz), i = t.findIndex((p) => odl(p, f) <= R + 1.6);
    if (!t.length) return;
    // Ostatni odcinek może być długi, więc drogę ucina się dokładnie tam, gdzie zaczyna się ściana
    const b = t[Math.max(1, i)], a = t[Math.max(1, i) - 1], d = odl(a, b) || 1, k = Math.max(0, d - Math.max(0, R + 1.6 - odl(b, f))) / d, p = { x: a.x + (b.x - a.x) * k, z: a.z + (b.z - a.z) * k };
    q.post = { ...p, kat: atan2(f.z - p.z, f.x - p.x) };
    this.wDroge(q, [...t.slice(0, Math.max(1, i)), p]);
  }
  /** Podpalacze stoją przy celu i podkładają ogień. Gdy ktoś ze swoich już się tym zajmuje, idą do sąsiedniego budynku. */
  private podpalaj(q: Rota, s: Punkt): void {
    const id = q.cel!.id, { obrys } = this.o.doPodpalenia(id, s)!;
    if ((this.tik + q.id) % 8 === 0 && this.roty.some((r) => r !== q && r.id < q.id && r.gracz === q.gracz && r.faza === 'stoi' && r.cel?.co === 'budynek' && r.cel.id === id)) {
      const n = this.o.nastepny(q, id);
      if (n) { q.cel = { ...q.cel!, id: n }; this.podBudynek(q, s); return; }
    }
    const siega = siegaOgniem(q.kto), blisko = q.ludzie.filter((u) => odObrysu(obrys, u.px, u.pz) <= siega);
    if (!blisko.length) { if ((this.tik + q.id) % 8 === 0) this.podBudynek(q, s); return; }
    const { smola } = this.premia(q.gracz), razy = q.kto === 'katapulta' ? OGIEN.katapulta * (smola ? SMOLARNIA.razy : 1) : 1;
    for (const u of blisko) { u.kat = atan2(obrys.z - u.pz, obrys.x - u.px); if (razy > 1 && (this.tik + u.id) % 8 === 0) this.pociski.push({ co: smola ? 'smola' : 'pocisk', x: u.px, z: u.pz, wys: 1.4, dx: obrys.x, dz: obrys.z }); }
    this.o.podklada(q, id, blisko.length * razy * TIK);
  }
  /** Do budynku, który mają podpalić: katapulta staje w pół drogi, skąd już dorzuci. */
  private podBudynek(q: Rota, s: Punkt): void {
    const cel = this.o.doPodpalenia(q.cel!.id, s);
    if (!cel) return;
    const { obrys, przy } = cel, siega = siegaOgniem(q.kto) - 1.4, t = this.trasa(s, przy, q.gracz, OMIJA), i = t.findIndex((p) => odObrysu(obrys, p.x, p.z) <= siega);
    if (!t.length) { q.cel = null; return; }
    let droga = t;
    if (q.kto === 'katapulta' && i > 0) { const a = t[i - 1], b = t[i], n = Math.max(1, Math.ceil(odl(a, b))), k = Array.from({ length: n }, (_, j) => (j + 1) / n).find((v) => odObrysu(obrys, a.x + (b.x - a.x) * v, a.z + (b.z - a.z) * v) <= siega) ?? 1; droga = [...t.slice(0, i), { x: a.x + (b.x - a.x) * k, z: a.z + (b.z - a.z) * k }]; }
    const p = droga[droga.length - 1];
    q.post = { x: p.x, z: p.z, kat: odl(p, obrys) > 0.5 ? atan2(obrys.z - p.z, obrys.x - p.x) : q.kat };
    this.wDroge(q, droga);
  }
  /** Cel już płonie: następny taki sam w pobliżu, a gdy go nie ma, wracają tam, skąd przyszli, żeby nie stać pod strzałami. */
  private dalej(q: Rota, s: Punkt): void {
    const n = this.o.nastepny(q, q.cel!.id), { x, z } = q.cel!;
    if (n) { q.cel = { ...q.cel!, id: n }; if (q.faza !== 'walczy') this.podBudynek(q, s); return; }
    q.cel = null;
    if (x === undefined || z === undefined) return;
    const post = { x, z, kat: q.kat }, t = this.trasa(s, post, q.gracz, OMIJA);
    if (t.length) { q.post = post; if (q.faza !== 'walczy') this.wDroge(q, t); }
  }
  private gon(q: Rota, s: Punkt, c: Punkt): void { const t = this.trasa(s, c, q.gracz); if (t.length) { q.post = { x: c.x, z: c.z, kat: atan2(c.z - s.z, c.x - s.x) }; this.wDroge(q, t); } }
  /** Straż nie odchodzi daleko od miejsca, którego pilnuje, a obrońcy nie wybiegają za swój mur. */
  private zaDaleko(q: Rota, wrog: Punkt, dom?: Forteca): boolean {
    // Psy gonią trochę dalej, niż sięga ich węch, ale zawsze wracają do psiarni
    if (q.kto === 'pies') return odl(q.post, wrog) > PSIARNIA.siega + (q.faza === 'walczy' ? 7 : 0);
    if (q.cel || q.faza === 'idzie' || (q.faza === 'walczy' && !q.czekaja)) return false;
    if (q.straz) return odl(q.post, wrog) > 15;
    if (!dom) return odl(q.post, wrog) > 20;
    if (!dom.obwod) return odl(dom, wrog) > dom.r + 8;
    if (strzelec(q.kto) || wSrodku(dom.obwod, wrog.x, wrog.z)) return false;
    // Przed wyłom wychodzi się najwyżej na kilka kroków
    const o = this.wylom(dom, wrog);
    return !o || odl(o, wrog) > 7;
  }
  private osiagalny(q: Rota, a: Punkt, b: Punkt): boolean { return this.o.teren.prosto(a.x, a.z, b.x, b.z) && !this.mur(q, a.x, a.z, b.x, b.z, true); }
  /** Najbliższy wróg w promieniu; `dojdzie` pomija tych, do których nie ma prostej drogi. */
  private najblizszy(q: Rota, s: Punkt, promien: number, dojdzie = false): Wpis | null {
    const strzela = strzelec(q.kto), mozliwe: { w: Wpis; d: number }[] = [];
    for (const r of this.roty) {
      if (r.gracz === q.gracz || !r.ludzie.length || ukryty(r) || odl(this.srodki.get(r.id)!, s) > promien + 8 || !this.o.wrogie(q, r)) continue;
      let best: Wpis | null = null, naj = promien;
      for (const u of r.ludzie) { const d = hypot(u.px - s.x, u.pz - s.z); if (d < naj) { naj = d; best = this.poId.get(u.id)!; } }
      if (best) mozliwe.push({ w: best, d: naj });
    }
    mozliwe.sort((a, b) => a.d - b.d || a.w.u.id - b.w.u.id);
    if (!dojdzie) return mozliwe[0]?.w ?? null;
    return mozliwe.find(({ w }) => (strzela ? this.trafi(q, s, w.u) : this.osiagalny(q, s, { x: w.u.px, z: w.u.pz })))?.w ?? null;
  }
  /** Czy strzała tam doleci: ludzi za stojącym murem osłania mur, chyba że strzela katapulta. */
  private trafi(q: Rota, z: Punkt, cel: Zolnierz): boolean { return q.kto === 'katapulta' || !this.mur(q, z.x, z.z, cel.px, cel.pz); }

  // ───────── Co robi żołnierz ─────────
  private ruch(q: Rota): void {
    const p = this.premia(q.gracz), v0 = this.predkosc(q, p.predkosc);
    if (q.faza === 'idzie') this.maszeruj(q, v0);
    else if (q.faza === 'stoi') this.szereg(q, v0);
    else for (const u of q.ludzie) this.walcz(q, u, v0, p);
    if (q.spokoj > WALKA.odpoczynek) {
      const uSiebie = this.fort.some((f) => f.gracz === q.gracz && odl(f, q) <= f.r), max = zycie(q.kto);
      for (const u of q.ludzie) if (u.hp < max) u.hp = Math.min(max, u.hp + max * (uSiebie ? WALKA.leczyDom : WALKA.leczyPole * this.premia(q.gracz).leczy) * TIK);
    }
  }
  private wolniej(p: Punkt): number { return this.o.teren.wBrod(p.x, p.z) ? WALKA.wWodzie : 1; }
  private maszeruj(q: Rota, v0: number): void {
    const n = q.ludzie.length, bruk = this.o.teren.naBruku(q.gracz, q.x, q.z) ? GOSCINIEC.szybciej : 1, wlasne = v0 * this.wolniej(q) * bruk * (q.odwrot ? WALKA.odwrot : 1), v = q.tempo && !q.odwrot ? Math.min(wlasne, q.tempo * bruk) : wlasne;
    let zostal = 0;
    // Przez bramę własnej osady przechodzi się wąską kolumną
    const bramy = this.fort.flatMap((f) => (f.gracz === q.gracz && f.obwod && odl(q, f) < f.obwod.najdalej + 14 ? f.obwod.odcinki.filter((o) => o.brama && o.zycie > 0) : []));
    const cele = q.ludzie.map((u, i) => {
      const m = wKolumnie(i, n, q.kto), ile = Math.max(0, q.przeszla - m.tyl), p = naDrodze(q.droga, ile), { teren } = this.o;
      // Na początku i na końcu drogi wszyscy są jeszcze przy swoim miejscu, więc pas dopiero się rozchodzi
      const wBramie = bramy.length > 0 && bramy.some((o) => odl(o, p) < 4.5), bok = wBramie ? Math.max(-1.1, Math.min(1.1, m.bok * 0.5)) : m.bok;
      const pas = wBramie ? 0 : q.bok * Math.min(1, ile / 8, Math.max(0, q.dlugosc - ile) / 8), cel = [przesun(p, p.kat, bok + pas, 0), przesun(p, p.kat, bok, 0)].find((c) => teren.prosto(p.x, p.z, c.x, c.z) && !teren.zabudowane(c.x, c.z)) ?? { x: p.x, z: p.z };
      zostal = Math.max(zostal, hypot(cel.x - u.px, cel.z - u.pz));
      return cel;
    });
    // Czoło czeka na maruderów, żeby oddział się nie rozciągnął
    q.przeszla += v * TIK * (zostal > 7 ? 0 : zostal > 4 ? 0.5 : 1);
    const czolo = naDrodze(q.droga, q.przeszla), brama = this.mur(q, q.x, q.z, czolo.x, czolo.z);
    // Drogę zagradza cudzy mur: trzeba się przez niego przebić
    if (brama) { if (q.cel?.id !== brama.id) q.cel = { co: 'forteca', id: brama.id }; q.faza = 'walczy'; q.wWalce = 0; q.czekaja = false; return; }
    q.x = czolo.x; q.z = czolo.z; q.kat = czolo.kat;
    q.ludzie.forEach((u, i) => this.idz(q, u, cele[i].x, cele[i].z, v * 1.3));
    if (q.przeszla >= q.dlugosc) {
      if (q.skok) { this.wychodzi(q); return; }
      q.faza = 'stoi'; q.x = q.post.x; q.z = q.post.z; q.kat = q.post.kat; q.odwrot = false; q.tempo = 0;
      if (q.zbiorka) { q.zbiorka = false; this.zbierz.push(q); }
    }
  }
  private szereg(q: Rota, v0: number): void {
    const n = q.ludzie.length;
    q.ludzie.forEach((u, i) => {
      const c = this.naMiejsce(q, i, n, q.post), d = hypot(c.x - u.px, c.z - u.pz);
      if (d < 0.12) { u.kat = q.post.kat; u.rozped = 0; u.cel = 0; return; }
      this.idz(q, u, c.x, c.z, Math.min(v0 * 0.9, d / TIK));
      if (d < 0.5) u.kat = q.post.kat;
    });
  }
  private walcz(q: Rota, u: Zolnierz, v0: number, p: Premie): void {
    const op = POLE[q.kto], strzela = strzelec(q.kto), v = v0 * this.wolniej({ x: u.px, z: u.pz });
    u.cios = Math.max(0, u.cios - TIK);
    const c = this.cel(q, u);
    if (c) {
      const dx = c.u.px - u.px, dz = c.u.pz - u.pz, d = hypot(dx, dz), wyzej = this.o.teren.poziom(u.px, u.pz) - this.o.teren.poziom(c.u.px, c.u.pz);
      const siega = strzela ? op.zasieg + Math.max(0, wyzej) * WALKA.dalejZGory + (q.naMurze ? NA_MURZE.dalej : 0) : op.r + POLE[c.q.kto].r + op.zasieg;
      u.cel = c.u.id;
      if (d <= siega) { u.kat = atan2(dz, dx); if (u.cios <= 0) this.uderz(q, u, c, d, wyzej, p); if (u.cios > 0) u.rozped = 0; return; }
      if (q.czekaja && !strzela && q.wWalce < WALKA.czeka && d > WALKA.przedSzereg) { u.kat = atan2(dz, dx); u.rozped = 0; return; }
      this.idz(q, u, c.u.px, c.u.pz, Math.min(v, (d - siega * 0.92) / TIK));
      return;
    }
    u.cel = 0;
    const f = q.cel?.co === 'forteca' ? this.fort.find((g) => g.id === q.cel!.id) : undefined;
    if (f) { this.szturm(q, u, f, v, p); return; }
    const w = this.najblizszy(q, { x: u.px, z: u.pz }, 26);
    if (w && !(q.czekaja && q.wWalce < WALKA.czeka)) this.idz(q, u, w.u.px, w.u.pz, v);
  }
  /** Wybiera przeciwnika: najbliższego, ale nie takiego, którego już obiegło kilku swoich. */
  private cel(q: Rota, u: Zolnierz): Wpis | null {
    const strzela = strzelec(q.kto), op = POLE[q.kto], zasieg = op.zasieg + (q.naMurze ? NA_MURZE.dalej : 0), R = Math.max(zasieg + 4, 11), wskazany = q.cel?.co === 'rota' ? q.cel.id : 0, s = { x: u.px, z: u.pz };
    const stary = u.cel ? this.poId.get(u.cel) : undefined;
    // Kto już się z kimś bije, ten go nie zostawia
    if (stary && stary.u.hp > 0 && (!wskazany || stary.q.id === wskazany || hypot(stary.u.px - u.px, stary.u.pz - u.pz) < 2.4)) {
      const d = hypot(stary.u.px - u.px, stary.u.pz - u.pz);
      if (d <= (strzela ? zasieg : 2.6) && (this.tik + u.id) % 6 && (strzela ? this.trafi(q, s, stary.u) : !this.mur(q, u.px, u.pz, stary.u.px, stary.u.pz, true))) return stary;
    }
    const kand: { w: Wpis; koszt: number }[] = [], K = Math.ceil(R / KRATKA), kx = (u.px / KRATKA) | 0, kz = (u.pz / KRATKA) | 0;
    for (let b = -K; b <= K; b++) for (let a = -K; a <= K; a++) for (const w of this.kraty.get((kz + b) * 512 + kx + a) ?? []) {
      if (w.q.gracz === q.gracz || ukryty(w.q)) continue;
      const d = hypot(w.u.px - u.px, w.u.pz - u.pz);
      if (d > R || !this.o.wrogie(q, w.q)) continue;
      // Wskazany oddział jest ważniejszy niż inni, ale przed kimś, kto stoi tuż obok, trzeba się bronić
      const obcy = wskazany && w.q.id !== wskazany && d > 2.4 ? 14 : 0;
      kand.push({ w, koszt: d + obcy + (strzela ? 0 : 1.2 * ((this.tlok.get(w.u.id) ?? 0) - (u.cel === w.u.id ? 1 : 0))) - (u.cel === w.u.id ? 1.5 : 0) });
    }
    kand.sort((a, b) => a.koszt - b.koszt || a.w.u.id - b.w.u.id);
    for (const { w } of kand.slice(0, 6)) if (strzela ? this.trafi(q, s, w.u) : this.osiagalny(q, s, { x: w.u.px, z: w.u.pz })) return w;
    return null;
  }
  private uderz(q: Rota, u: Zolnierz, c: Wpis, d: number, wyzej: number, p: Premie): void {
    const op = POLE[q.kto], strzela = strzelec(q.kto), J = JEDNOSTKI[q.kto], ofiara = c.q.kto, naBestie = bestia(ofiara), wrog = this.premia(c.q.gracz);
    u.cios = op.co;
    if (J.atak <= 0) return;
    // Całun Zmory: przez pierwsze sekundy walki wróg bije w mgłę
    if (wrog.calun && q.wWalce < CALUN_CZAS) return;
    let moc = J.atak * op.co * q.moc * p.atak;
    if (q.kto === 'lowca' && naBestie) moc *= LOWCA_NA_BESTIE;
    if (q.kto === 'wilkOswojony' && q.ludzie.length >= WATAHA.od) moc *= WATAHA.razy;
    moc *= wyzej > 0 ? WALKA.zGory : wyzej < 0 ? WALKA.podGore : 1;
    if (u.weteran) moc *= WETERAN.atak;
    if (q.naMurze) moc *= NA_MURZE.mocniej;
    if (this.podProporcem(q)) moc *= PROPORZEC.razy;
    const odPrzodu = cos(c.u.kat - atan2(u.pz - c.u.pz, u.px - c.u.px));
    if (odPrzodu < -0.25) moc *= WALKA.odTylu;
    if (strzela) {
      if (q.kto !== 'katapulta') {
        if (d < WALKA.zaBlisko) moc *= WALKA.strzelecZBliska;
        else if ((ofiara === 'wojownik' || ofiara === 'zbrojny') && odPrzodu > -0.25) moc *= WALKA.tarcza;
      }
      if (d >= WALKA.zaBlisko) this.pociski.push({ co: q.kto === 'katapulta' ? 'pocisk' : 'strzala', x: u.px, z: u.pz, wys: 1.4, dx: c.u.px, dz: c.u.pz });
    }
    // Szarża: konni i tury biją z rozpędu, ale włócznie nadstawione od przodu zatrzymują konia
    if (u.rozped > WALKA.rozbieg && (konnica(q.kto) || q.kto === 'turBojowy')) {
      const wlocznie = ofiara === 'wojownik' && odPrzodu > 0.3 && c.u.rozped < 2;
      moc += WALKA.szarza * (wlocznie ? 0.35 : 1) * p.atak;
      if (wlocznie && q.kto === 'konny') this.zran({ u, q }, WALKA.naWlocznie, c.q.gracz);
    }
    u.rozped = 0;
    if (q.kto === 'katapulta') { for (const w of this.wokol(c.u.px, c.u.pz, WALKA.odlamki)) if (w.q.gracz !== q.gracz && this.o.wrogie(q, w.q)) this.zran(w, moc * 0.5, q.gracz); }
    this.zran(c, moc, q.gracz);
    this.o.trafil(q.gracz, c.q.gracz, { x: c.u.px, z: c.u.pz });
  }
  private podProporcem(q: Rota): boolean { return this.sztandary.length > 0 && this.sztandary.some((r) => r.gracz === q.gracz && odl(this.srodki.get(r.id)!, this.srodki.get(q.id)!) < PROPORZEC.siega); }
  /** Mur, a gdy go nie ma, główny budynek. */
  private szturm(q: Rota, u: Zolnierz, f: Forteca, v: number, p: Premie): void {
    if (this.przedMurem(f, { x: u.px, z: u.pz })) { this.podMurem(q, u, f, v, p); return; }
    const od = hypot(u.px - f.x, u.pz - f.z), op = POLE[q.kto], strzela = strzelec(q.kto), drugi = f.drugiMur > 0 && od > f.r2 - 0.4;
    const R = drugi ? f.r2 : f.rd, siega = R + (strzela ? op.zasieg * 0.8 : op.r + 0.5);
    const nx = (u.px - f.x) / (od || 1), nz = (u.pz - f.z) / (od || 1);
    if (od > siega) { this.idz(q, u, f.x + nx * (siega - 0.2), f.z + nz * (siega - 0.2), Math.min(v, Math.max(0.6, od - siega + 0.2) / TIK)); if (od > siega + 0.3) return; }
    u.kat = atan2(-nz, -nx);
    if (u.cios > 0) return;
    u.cios = op.co; u.rozped = 0;
    const burzy = JEDNOSTKI[q.kto].burzy * op.co * (p.miecz ? MIECZ_BURZY : 1);
    if (burzy <= 0) return;
    if (strzela) this.pociski.push({ co: q.kto === 'katapulta' ? 'pocisk' : 'strzala', x: u.px, z: u.pz, wys: 1.4, dx: f.x + nx * R, dz: f.z + nz * R });
    this.o.trafil(q.gracz, f.gracz, { x: u.px, z: u.pz }, f); q.spokoj = 0;
    const co = drugi ? 'drugiMur' : 'dwor', bylo = f[co];
    f[co] = Math.max(0, bylo - burzy);
    if (bylo > 0 && f[co] <= 0) this.o.runal(f, co, q.gracz);
  }
  /** Przed murem: przez wyłom do środka, a gdy wyłomu nie ma, wszyscy biją w jeden odcinek. */
  private podMurem(q: Rota, u: Zolnierz, f: Forteca, v: number, p: Premie): void {
    const w = f.obwod!, tu = { x: u.px, z: u.pz }, dziura = this.wylom(f, tu), o = dziura ?? this.odcinek(q, f, tu), c = srodekOdcinka(o), bok = wzgledem(w, wzdluz(w, u.px, u.pz), c), pol = Math.max(0.4, o.dl / 2 - 0.7), m = naMurze(w, c + Math.max(-pol, Math.min(pol, bok)));
    // Kto stoi z boku, najpierw podchodzi przed wyłom, a dopiero potem skręca w środek
    if (dziura) { const cel = przed(m, Math.abs(bok) > pol + 0.4 ? 1.2 : -3); this.idz(q, u, cel.x, cel.z, v); return; }
    const op = POLE[q.kto], strzela = strzelec(q.kto), dx = m.x - u.px, dz = m.z - u.pz, d = hypot(dx, dz), siega = strzela ? op.zasieg * 0.8 : op.r + 0.5 + DRUGI_SZEREG;
    if (d > siega * (strzela ? 1 : 0.6)) { const cel = przed(m, strzela ? siega - 0.2 : op.r + 0.35); this.idz(q, u, cel.x, cel.z, Math.min(v, Math.max(0.3, hypot(cel.x - u.px, cel.z - u.pz)) / TIK)); }
    if (d > siega + 0.3) return;
    u.kat = atan2(dz, dx);
    if (u.cios > 0) return;
    u.cios = op.co; u.rozped = 0;
    const burzy = JEDNOSTKI[q.kto].burzy * op.co * (p.miecz ? MIECZ_BURZY : 1);
    if (burzy <= 0) return;
    if (strzela) this.pociski.push({ co: q.kto === 'katapulta' ? 'pocisk' : 'strzala', x: u.px, z: u.pz, wys: 1.4, dx: m.x, dz: m.z });
    this.o.trafil(q.gracz, f.gracz, { x: u.px, z: u.pz }, f); q.spokoj = 0;
    const bylo = o.zycie;
    o.zycie = Math.max(0, bylo - burzy);
    if (bylo > 0 && o.zycie <= 0) this.o.runal(f, 'mur', q.gracz, o);
  }
  private *wokol(x: number, z: number, r: number): Generator<Wpis> {
    const K = Math.ceil(r / KRATKA), kx = (x / KRATKA) | 0, kz = (z / KRATKA) | 0;
    for (let b = -K; b <= K; b++) for (let a = -K; a <= K; a++) for (const w of this.kraty.get((kz + b) * 512 + kx + a) ?? []) if (hypot(w.u.px - x, w.u.pz - z) <= r) yield w;
  }
  /** Krok w stronę punktu: omija swoich, nie wchodzi na ściany, w domy i w cudzy mur. */
  private idz(q: Rota, u: Zolnierz, tx: number, tz: number, v: number): void {
    const { teren } = this.o, r = POLE[q.kto].r;
    let dx = tx - u.px, dz = tz - u.pz;
    const d = hypot(dx, dz), krok = Math.min(v * TIK, d);
    let ox = 0, oz = 0;
    const kx = (u.px / KRATKA) | 0, kz = (u.pz / KRATKA) | 0;
    for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) for (const w of this.kraty.get((kz + b) * 512 + kx + a) ?? []) {
      if (w.u === u) continue;
      const X = u.px - w.u.px, Z = u.pz - w.u.pz, l = hypot(X, Z), chce = (r + POLE[w.q.kto].r) * 0.96;
      if (l >= chce) continue;
      // Dwaj w tym samym punkcie rozchodzą się w strony, które wynikają z ich numerów
      const s = (chce - l) * 0.42;
      if (l < 0.02) { ox += cos(u.id * 2.4) * s; oz += sin(u.id * 2.4) * s; } else { ox += (X / l) * s; oz += (Z / l) * s; }
    }
    if (d > 0.01) { dx /= d; dz /= d; u.kat = atan2(dz, dx); }
    const op = hypot(ox, oz), max = Math.max(krok, 0.3), k = op > max ? max / op : 1;
    const wolno = (x: number, z: number) => teren.przejdzie(u.px, u.pz, x, z) && (!teren.zabudowane(x, z) || teren.zabudowane(u.px, u.pz)) && !this.mur(q, u.px, u.pz, x, z, q.faza !== 'idzie');
    for (const [c, s] of OBEJSCIA) {
      const x = u.px + (dx * c - dz * s) * krok + ox * k, z = u.pz + (dx * s + dz * c) * krok + oz * k;
      if (!wolno(x, z)) continue;
      u.x = x; u.z = z; u.rozped = c > 0.8 ? u.rozped + krok : 0; u.stoi = 0;
      return;
    }
    // Zaklinował się między skałą a budynkiem: po dwóch sekundach przeciska się na siłę, ale nigdy przez cudzy mur
    if (krok > 0.05 && ++u.stoi > 8 && !this.mur(q, u.px, u.pz, u.px + dx * krok, u.pz + dz * krok)) { u.x = u.px + dx * krok; u.z = u.pz + dz * krok; }
  }

  // ───────── Rany ─────────
  private zran(c: Wpis, ile: number, kto: number): void {
    // Mglarze osłaniają wszystkich swoich, którzy stoją niedaleko
    let mgla = 0;
    for (const r of this.roty) if (r.gracz === c.q.gracz && r.kto === 'mglarz' && odl(this.srodki.get(r.id)!, { x: c.u.px, z: c.u.pz }) < WALKA.mglaSiega) mgla += r.ludzie.length;
    const rana = (ile * (1 - Math.min(MGLA_TLUMI.najwyzej, MGLA_TLUMI.kazdy * mgla))) / (this.premia(c.q.gracz).zycie * c.q.moc * (c.u.zbroja ? PLATNERZ.zycie : 1));
    this.rany.set(c.u.id, (this.rany.get(c.u.id) ?? 0) + rana);
    if (!this.zabojca.has(c.u.id)) this.zabojca.set(c.u.id, kto);
    c.q.spokoj = 0;
  }
  /** Wieże, domy strażników i główne budynki strzelają do najbliższego wroga, którego dosięgną; balista najpierw do machin i wielkich bestii. Trebusz rzuca rzadziej, ale razi całą gromadę. */
  private zMurow(): void {
    for (const f of this.fort) for (const w of f.strzelcy) {
      const co = w.odlamki ? Math.round(TREBUSZ.co / TIK) : 8;
      if ((this.tik + w.id) % co || w.sila <= 0) continue;
      const najblizej = (tylko?: (k: Ktokolwiek) => boolean): Wpis | null => {
        let best: Wpis | null = null, naj = w.zasieg;
        for (const r of this.roty) {
          if (r.gracz === f.gracz || ukryty(r) || (tylko && !tylko(r.kto)) || odl(this.srodki.get(r.id)!, w) > naj + 8 || !this.o.wrogaForteca(r, f)) continue;
          for (const u of r.ludzie) { const d = hypot(u.px - w.x, u.pz - w.z); if (d < naj && !(w.odlamki && d < TREBUSZ.zBliska)) { naj = d; best = this.poId.get(u.id)!; } }
        }
        return best;
      };
      const best = (w.balista ? najblizej(wielki) : null) ?? najblizej();
      if (!best) continue;
      if (w.odlamki) {
        this.pociski.push({ co: 'glaz', gracz: f.gracz, x: w.x, z: w.z, wys: w.wys, dx: best.u.px, dz: best.u.pz });
        for (const c of this.wokol(best.u.px, best.u.pz, w.odlamki)) if (c.q.gracz !== f.gracz && this.o.wrogaForteca(c.q, f)) this.zran(c, (w.sila * co * TIK) / 3, f.gracz);
        this.o.trafil(f.gracz, best.q.gracz, { x: best.u.px, z: best.u.pz }, f);
        continue;
      }
      this.pociski.push({ co: w.balista ? 'belt' : 'strzala', gracz: f.gracz, x: w.x, z: w.z, wys: w.wys, dx: best.u.px, dz: best.u.pz });
      this.zran(best, w.sila * (w.balista && wielki(best.q.kto) ? BALISTA.mocniej : 1) * 8 * TIK * (this.premia(best.q.gracz).luska ? LUSKA_CHRONI : 1), f.gracz);
      this.o.trafil(f.gracz, best.q.gracz, { x: best.u.px, z: best.u.pz }, f);
    }
  }
  private rozlicz(): void {
    const padli: { w: Wpis; kto: number }[] = [];
    for (const [id, r] of this.rany) { const w = this.poId.get(id)!; w.u.hp -= r; if (w.u.hp <= 1e-9) padli.push({ w, kto: this.zabojca.get(id)! }); }
    for (const { w, kto } of padli) { w.q.ludzie.splice(w.q.ludzie.indexOf(w.u), 1); this.padli.push({ x: w.u.x, z: w.u.z, kat: w.u.kat, kto: w.q.kto, gracz: w.q.gracz }); this.o.padl(w.q, w.u, kto); }
    if (padli.length) this.roty = this.roty.filter((q) => q.ludzie.length);
  }
}
/** Prosto, a gdy się nie da, coraz bardziej w bok: cosinus i sinus skrętu. */
const OBEJSCIA: [number, number][] = [[1, 0], [0.82, 0.57], [0.82, -0.57], [0.34, 0.94], [0.34, -0.94], [-0.17, 0.98], [-0.17, -0.98]];
export { W_ROCIE };
