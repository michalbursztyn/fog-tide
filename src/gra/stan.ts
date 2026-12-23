// Stan gry i jej reguły, bez grafiki i bez losowości: te same rozkazy dają zawsze tę samą grę.
// Człowiek, bot, a później gracz po sieci wydają te same rozkazy i podlegają tym samym zakazom.
import { hash } from '../mapa/szum';
import { NAZWY, pole, type Punkt } from '../mapa/swiat';
import { Kraina, przeswit, opis, poleceniePoza, rozstaw, type Lokacja, type RozkazTerenu, type ZdarzenieTerenu } from './lokacje';
import { dlugosc, odSchodow, type Dojscia, type Schody, type Teren } from './teren';
import {
  BEZ_ESKORTY, BUDYNKI, CO_ILE, DO_PRACY, DO_SKALY, DRZEW_NA_DRWALA, INNY_BIOM, JE, KIERUNKI, LUDZI_Z_WOLAMI, MIEJSC_Z_WAPNEM, NA_START, NAJMNIEJ_LUDZI, NA_NOWEGO, ODCHODZI, ODSTEP,
  ODSTEP_OBCY, POZIOMY_OSADY, PREMIA_MLYNA_WYZEJ, PREMIA_POLA_NIZEJ, PREMIA_WARSZTATU, PRZYROST, SPADEK, SPADEK_ZE_SMOLA, STRAZ, SZLAKOW, SZYBCIEJ_ZE_SMOLA, TEMPO_ZYWNOSCI, TIK, WOJOWNIK, WODA_ZE_SMOLA, WOLNIEJ_NA_OSADE,
  W_KOSZARACH, Z_CHRUSTU, Z_DRWALA, Z_KAMIENIOLOMU, Z_POLA, ZE_SZLAKU, ZE_SZLAKU_LOKACJI, ZIEMIA, ZIEMIA_Z_POPIOLEM, ZNIZKA_RZEMIOSLA, ZNIZKA_SZLAKOW, ZOSTAJE, ZWROT, kosztOsadnikow,
  type Kierunek, type Rodzaj,
} from './zasady';

export interface Gracz {
  id: number; nazwa: string; zywnosc: number; material: number;
  /** Bilans na minutę z ostatniego kroku. */
  bilans: { zywnosc: number; material: number };
}
export interface Osada extends Punkt {
  id: number; gracz: number; nazwa: string; biom: number;
  /** 0 obóz, 1 osada, 2 gród. */
  poziom: number; kierunek: Kierunek | null;
  ludzie: number; wojownicy: number;
  /** Ile sekund do następnego mieszkańca i do odejścia z głodu. */
  przybedzie: number; odejdzie: number;
  /** Trwające ulepszenie głównego budynku. */
  ulepsza: { kierunek: Kierunek; praca: number; razem: number } | null;
  szkoli: { ile: number; czas: number };
  /** Wolni ludzie po obsadzeniu pracy; to oni budują. */
  wolni: number;
}
export interface Budynek extends Punkt {
  id: number; rodzaj: Rodzaj; osada: number; obrot: number;
  /** Ile pracy zostało do końca budowy; 0 to gotowy. */
  budowa: number; pracuje: number; wydajnosc: number; wstrzymany: boolean;
  /** Tylko dla schodów: skąd i dokąd prowadzą. */
  schody?: Schody;
}
export interface Wyprawa {
  id: number; gracz: number; z: number; ludzie: number; wojownicy: number; droga: Punkt[]; dlugosc: number; przeszla: number; cel: Punkt;
}
/** Wozy targu: `do` to numer osady albo obsadzonej lokacji. */
export interface Szlak { targ: number; z: number; do: number; droga: Punkt[]; dlugosc: number; daje: number }
export type Zdarzenie =
  | { typ: 'gotowe'; budynek: number } | { typ: 'ulepszona' | 'zalozona' | 'glod' | 'wojownik'; osada: number } | { typ: 'wyszli'; wyprawa: number } | ZdarzenieTerenu;

export type Rozkaz =
  | { typ: 'buduj'; osada: number; rodzaj: Rodzaj; x: number; z: number; obrot: number }
  | { typ: 'ulepsz'; osada: number; kierunek?: Kierunek }
  | { typ: 'osadnicy'; osada: number; x: number; z: number }
  | { typ: 'szkol'; osada: number }
  | { typ: 'wstrzymaj'; budynek: number }
  | { typ: 'rozbierz'; budynek: number }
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
/** Tyle miejsca zostaje dookoła głównego budynku: tam leżą skarby i chodzą ludzie. */
export const DZIEDZINIEC = PROMIEN_DWORU[2] + 1.2;
const odl = (a: Punkt, b: Punkt) => Math.hypot(a.x - b.x, a.z - b.z);

export class Stan {
  czas = 0;
  gracze: Gracz[] = [];
  osady: Osada[] = [];
  budynki: Budynek[] = [];
  wyprawy: Wyprawa[] = [];
  szlaki: Szlak[] = [];
  /** Lokacje, stada i ludzie poza osadami. */
  readonly kraina: Kraina;
  /** Rośnie przy każdej zmianie, którą widać na mapie. */
  wersja = 0;
  zdarzenia: Zdarzenie[] = [];
  readonly wyciete: Uint8Array;
  private nast = 1;
  private readonly dojsciaZ = new Map<number, Dojscia>();

  constructor(readonly teren: Teren, nazwy: string[]) {
    this.wyciete = new Uint8Array(teren.drzewa.length);
    nazwy.forEach((nazwa, id) => {
      this.gracze.push({ id, nazwa, zywnosc: NA_START.zywnosc, material: NA_START.material, bilans: { zywnosc: 0, material: 0 } });
      const p = teren.swiat.starty[id];
      this.zaloz(id, p.x, p.z, NA_START.ludzie, 0);
    });
    const miejsca = rozstaw(teren, this.osady.slice(0, 2).map((o) => this.dojscia(o).koszt));
    for (const m of miejsca) this.wytnij(m.x, m.z, przeswit(m.typ));
    this.kraina = new Kraina(this, () => this.nast++, miejsca);
  }

  // ───────── Odczyt ─────────
  osada(id: number): Osada { return this.osady.find((o) => o.id === id)!; }
  budynek(id: number): Budynek | undefined { return this.budynki.find((b) => b.id === id); }
  osadyGracza(g: number): Osada[] { return this.osady.filter((o) => o.gracz === g); }
  budynkiOsady(id: number): Budynek[] { return this.budynki.filter((b) => b.osada === id); }
  gotowe(id: number, rodzaj: Rodzaj): Budynek[] { return this.budynki.filter((b) => b.osada === id && b.rodzaj === rodzaj && !b.budowa); }
  /** Osady, które gracz ma i które są w drodze. */
  ileOsad(g: number): number { return this.osadyGracza(g).length + this.wyprawy.filter((w) => w.gracz === g).length; }
  miejsc(o: Osada): number { const p = POZIOMY_OSADY[o.poziom]; return p.miejsce + this.gotowe(o.id, 'chata').length * (p.chata + (this.kraina.ma(o.gracz, 'wapno') ? MIEJSC_Z_WAPNEM : 0)); }
  /** Wszyscy, którzy tu mieszkają, także ci, którzy są teraz poza osadą. */
  mieszkancy(o: Osada): number { return o.ludzie + this.kraina.poza(o.id).ludzie; }
  /** Ilu ludzi potrzeba do pełnej pracy; skarby potrafią tę liczbę zmniejszyć. */
  rak(g: number, r: Rodzaj): number {
    const { ludzie } = BUDYNKI[r];
    if (r === 'pole') return this.kraina.ma(g, 'woly') ? LUDZI_Z_WOLAMI : ludzie;
    return (r === 'drwal' || r === 'kamieniolom') && this.kraina.ma(g, 'zelazo') ? ludzie - 1 : ludzie;
  }
  miejscWojownikow(o: Osada): number { return (o.poziom ? STRAZ : 0) + this.gotowe(o.id, 'koszary').length * W_KOSZARACH; }
  /** Co ile sekund przybywa ktoś w tej osadzie. */
  tempo(o: Osada): number {
    const wolniej = 1 + WOLNIEJ_NA_OSADE * (this.osadyGracza(o.gracz).length - 1);
    return PRZYROST * wolniej * (o.kierunek === 'zywnosc' ? TEMPO_ZYWNOSCI[o.poziom - 1] : 1);
  }
  private znizka(o: Osada): number { return o.kierunek === 'rzemioslo' ? ZNIZKA_RZEMIOSLA[o.poziom - 1] : 1; }
  kosztBudynku(o: Osada, r: Rodzaj): number { return Math.round(BUDYNKI[r].koszt * this.znizka(o)); }
  kosztUlepszenia(o: Osada): number { return Math.round((POZIOMY_OSADY[o.poziom + 1]?.koszt ?? 0) * this.znizka(o)); }
  kosztOdbudowy(o: Osada, l: Lokacja): number { return Math.round((opis(l).koszt ?? 0) * this.znizka(o)); }
  kosztWojownika(o: Osada): number { return WOJOWNIK.koszt * (o.kierunek === 'wojna' ? 0.5 : 1); }
  kosztOsady(o: Osada): { ludzie: number; material: number; zywnosc: number } {
    const k = kosztOsadnikow(this.ileOsad(o.gracz)), z = o.kierunek === 'szlaki' ? ZNIZKA_SZLAKOW[o.poziom - 1] : 1;
    return { ludzie: Math.ceil(k.ludzie * z), material: Math.round(k.material * z), zywnosc: Math.round(k.zywnosc * z) };
  }
  dojscia(o: Osada): Dojscia {
    let d = this.dojsciaZ.get(o.id);
    if (!d) this.dojsciaZ.set(o.id, (d = this.teren.dojscia(o.x, o.z + PROMIEN_DWORU[0] + 2)));
    return d;
  }
  /** Ilu wojowników musi iść z osadnikami; Infinity, gdy nie ma drogi. */
  eskorta(o: Osada, x: number, z: number): number {
    const i = this.teren.najblizsze(x, z), k = i < 0 ? Infinity : this.dojscia(o).koszt[i];
    if (!Number.isFinite(k)) return Infinity;
    if (this.kraina.ma(o.gracz, 'konie') || this.kraina.strzeze(o.gracz, { x, z })) return 0;
    return Math.max(0, Math.ceil((k - BEZ_ESKORTY) / CO_ILE));
  }

  /** O ile poziomów wyżej (na plus) albo niżej (na minus) od głównego budynku leży to miejsce. */
  wyzej(o: Osada, x: number, z: number): number { return this.teren.poziom(x, z) - this.teren.poziom(o.x, o.z); }
  /** Czy ludzie z osady dojdą tu do pracy, nie idąc za daleko naokoło. */
  dojda(o: Osada, x: number, z: number): boolean {
    const i = this.teren.najblizsze(x, z, 4);
    return i >= 0 && this.dojscia(o).koszt[i] <= DO_PRACY;
  }

  /** Jak dobrze budynek działałby w tym miejscu, od 0 wzwyż. `pomin` to on sam, gdy już stoi. */
  ocena(o: Osada, rodzaj: Rodzaj, x: number, z: number, pomin = -1): { ile: number; drzew: number; /** Premia młyna albo warsztatu. */ premia: number; nizej: boolean; /** Ile innych kamieniołomów bierze tę samą skałę. */ dzieli: number } {
    const p = { x, z }, ziemia = ZIEMIA[this.teren.swiat.biomAt(x, z)], rodzi = this.kraina.ma(o.gracz, 'popiol') ? Math.max(ziemia.pole, ZIEMIA_Z_POPIOLEM) : ziemia.pole;
    const wZasiegu = (r: Rodzaj) => this.budynki.filter((b) => b.rodzaj === r && !b.budowa && b.pracuje === BUDYNKI[r].ludzie && odl(b, p) <= BUDYNKI[r].zasieg!);
    if (rodzaj === 'pole') {
      const mlyny = wZasiegu('mlyn'), nizej = this.wyzej(o, x, z) < 0;
      const premia = !mlyny.length ? 0 : mlyny.some((b) => this.wyzej(this.osada(b.osada), b.x, b.z) > 0) ? PREMIA_MLYNA_WYZEJ : PREMIA_WARSZTATU;
      return { ile: rodzi * (1 + premia + (nizej ? PREMIA_POLA_NIZEJ : 0)), drzew: 0, premia, nizej, dzieli: 0 };
    }
    const warsztat = () => (wZasiegu('warsztat').length ? PREMIA_WARSZTATU : 0);
    if (rodzaj === 'drwal') {
      // Drzewo w zasięgu kilku drwali dzieli się między nich, więc stawianie ich obok siebie nic nie daje.
      const inni = this.budynki.filter((b) => b.rodzaj === 'drwal' && b.id !== pomin && odl(b, p) < BUDYNKI.drwal.zasieg! * 2);
      let drzew = 0;
      for (const i of this.teren.drzewaW(x, z, BUDYNKI.drwal.zasieg!)) {
        if (!this.wyciete[i]) drzew += 1 / (1 + inni.filter((b) => odl(b, this.teren.drzewa[i]) <= BUDYNKI.drwal.zasieg!).length);
      }
      const premia = warsztat();
      return { ile: Math.min(1, drzew / DRZEW_NA_DRWALA) * (1 + premia), drzew, premia, nizej: false, dzieli: 0 };
    }
    if (rodzaj === 'kamieniolom') {
      const obok = this.budynki.filter((b) => b.rodzaj === 'kamieniolom' && b.id !== pomin && odl(b, p) <= BUDYNKI.kamieniolom.zasieg!).length;
      const premia = warsztat();
      return { ile: (ziemia.skala / (1 + obok)) * (1 + premia), drzew: 0, premia, nizej: false, dzieli: obok };
    }
    return { ile: 1, drzew: 0, premia: 0, nizej: false, dzieli: 0 };
  }
  /** Produkcja budynku na minutę przy pełnej obsadzie. */
  static zMinuty(r: Rodzaj): number { return r === 'pole' ? Z_POLA : r === 'drwal' ? Z_DRWALA : r === 'kamieniolom' ? Z_KAMIENIOLOMU : 0; }

  // ───────── Rozkazy ─────────
  /** Dlaczego gracz nie może wydać tego rozkazu; null, gdy może. */
  czemuNie(g: number, r: Rozkaz): string | null {
    const gracz = this.gracze[g];
    if (poleceniePoza(r)) return this.kraina.czemuNie(g, r);
    if (r.typ === 'wstrzymaj' || r.typ === 'rozbierz') {
      const b = this.budynek(r.budynek);
      if (!b || this.osada(b.osada).gracz !== g) return 'To nie jest Twój budynek';
      return r.typ === 'rozbierz' && this.odetnie(b) ? 'Najpierw rozbierz to, do czego prowadzą tylko te schody' : null;
    }
    const o = this.osady.find((q) => q.id === r.osada);
    if (!o || o.gracz !== g) return 'To nie jest Twoja osada';
    if (r.typ === 'buduj') {
      const op = BUDYNKI[r.rodzaj], k = this.kosztBudynku(o, r.rodzaj);
      if (op.kierunek && (o.kierunek !== op.kierunek || !o.poziom)) return `Wymaga kierunku: ${KIERUNKI[op.kierunek].nazwa}`;
      if (gracz.material < k) return `Brakuje materiałów: ${Math.ceil(k - gracz.material)}`;
      return this.czemuNieTu(o, r.rodzaj, r.x, r.z);
    }
    if (r.typ === 'ulepsz') {
      const p = POZIOMY_OSADY[o.poziom + 1], k = this.kosztUlepszenia(o);
      if (!p) return 'To już najwyższy poziom';
      if (o.ulepsza) return 'Ulepszenie już trwa';
      if (!o.kierunek && !r.kierunek) return 'Wybierz kierunek';
      if (this.mieszkancy(o) < p.ludzie) return `Potrzeba ${p.ludzie} mieszkańców, jest ${this.mieszkancy(o)}`;
      return gracz.material < k ? `Brakuje materiałów: ${Math.ceil(k - gracz.material)}` : null;
    }
    if (r.typ === 'szkol') {
      if (!this.miejscWojownikow(o)) return 'Straż można mieć od poziomu Osada';
      // Wojownik poza osadą dalej zajmuje w niej miejsce, więc wysłanie go nie daje następnego
      if (o.wojownicy + o.szkoli.ile + this.kraina.poza(o.id).wojownicy >= this.miejscWojownikow(o)) return o.kierunek === 'wojna' ? 'Brak miejsca: postaw koszary' : 'Bez koszar więcej się nie zmieści';
      if (o.ludzie <= NAJMNIEJ_LUDZI) return 'Za mało mieszkańców';
      return gracz.material < this.kosztWojownika(o) ? 'Brakuje materiałów' : null;
    }
    const k = this.kosztOsady(o);
    if (!o.poziom) return 'Najpierw rozbuduj obóz w osadę';
    if (o.ludzie < k.ludzie + ZOSTAJE) return `Potrzeba ${k.ludzie + ZOSTAJE} mieszkańców: ${k.ludzie} pójdzie, ${ZOSTAJE} zostanie`;
    if (gracz.material < k.material) return `Brakuje materiałów: ${Math.ceil(k.material - gracz.material)}`;
    if (gracz.zywnosc < k.zywnosc) return `Brakuje żywności na drogę: ${Math.ceil(k.zywnosc - gracz.zywnosc)}`;
    const tu = this.czemuNieOsada(g, r.x, r.z);
    if (tu) return tu;
    const e = this.eskorta(o, r.x, r.z);
    if (!Number.isFinite(e)) return 'Nie da się tam dojść';
    return e > o.wojownicy ? `Daleko: potrzeba ${e} wojowników eskorty, jest ${o.wojownicy}` : null;
  }
  /** Sam powód związany z miejscem, bez pytania o materiały. */
  czemuNieTu(o: Osada, rodzaj: Rodzaj, x: number, z: number): string | null {
    const op = BUDYNKI[rodzaj], p = { x, z };
    if (odl(o, p) > POZIOMY_OSADY[o.poziom].teren) return 'Za daleko od osady';
    if (this.osady.some((q) => odl(q, p) < DZIEDZINIEC + op.r)) return 'Za blisko głównego budynku';
    if (this.budynki.some((b) => odl(b, p) < BUDYNKI[b.rodzaj].r + op.r)) return 'Miejsce zajęte';
    if (this.budynki.some((b) => b.schody && odSchodow(b.schody, x, z) < op.r + 1.3)) return 'Tędy biegną schody';
    if (rodzaj === 'schody') {
      const s = this.teren.schody(x, z);
      if (typeof s === 'string') return s;
      if (!this.dojda(o, s.dol.x, s.dol.z) && !this.dojda(o, s.gora.x, s.gora.z)) return 'Żaden koniec schodów nie ma dojścia z osady';
      if (this.budynki.some((b) => b.rodzaj !== 'schody' && odSchodow(s, b.x, b.z) < BUDYNKI[b.rodzaj].r + 1.3)) return 'Miejsce zajęte';
      return this.osady.some((q) => odSchodow(s, q.x, q.z) < PROMIEN_DWORU[2] + 1) ? 'Tu stoi główny budynek' : null;
    }
    const smola = this.kraina.ma(o.gracz, 'smola'), zle = this.teren.przeszkoda(x, z, op.r, smola ? SPADEK_ZE_SMOLA : SPADEK, smola ? WODA_ZE_SMOLA : 0);
    if (zle) return zle;
    if (this.kraina.zajete(x, z, op.r)) return 'Miejsce zajęte';
    if (!this.dojda(o, x, z)) return 'Nie ma tu bliskiej drogi: postaw schody';
    if (rodzaj === 'drwal' && this.ocena(o, 'drwal', x, z).drzew < 2) return 'Brak wolnych drzew w zasięgu';
    if (rodzaj === 'kamieniolom') {
      const doSciany = this.doSciany(x, z);
      if (doSciany > DO_SKALY) return 'Za daleko od skalnej ściany';
    }
    return null;
  }
  doSciany(x: number, z: number): number { return this.teren.swiat.krawedz[pole(x, z)]; }
  czemuNieOsada(g: number, x: number, z: number): string | null {
    const p = { x, z };
    for (const q of [...this.osady, ...this.wyprawy.map((w) => ({ ...w.cel, gracz: w.gracz }))]) {
      if (odl(q, p) < (q.gracz === g ? ODSTEP : ODSTEP_OBCY)) return q.gracz === g ? 'Za blisko Twojej osady' : 'Za blisko osady rywala';
    }
    if (this.kraina.zajete(x, z, 8)) return 'Za blisko lokacji';
    return this.kraina.pilnowane(g, p) ?? this.teren.przeszkoda(x, z, 6, 2.4);
  }
  /** Czy po rozebraniu tych schodów któryś budynek zostałby bez dojścia. */
  private odetnie(b: Budynek): boolean {
    if (!b.schody || b.budowa) return false;
    this.przejscia(b);
    const zle = this.budynki.some((q) => q !== b && !q.schody && !this.dojda(this.osada(q.osada), q.x, q.z));
    this.przejscia();
    return zle;
  }
  /** Po każdej zmianie schodów wszystkie drogi liczą się od nowa. */
  private przejscia(bez?: Budynek): void {
    this.teren.otworz(this.budynki.flatMap((b) => (b.schody && !b.budowa && b !== bez ? [b.schody] : [])));
    this.dojsciaZ.clear();
  }

  /** Wykonuje rozkaz albo zwraca powód odmowy. */
  rozkaz(g: number, r: Rozkaz): string | null {
    const zle = this.czemuNie(g, r);
    if (zle) return zle;
    const gracz = this.gracze[g];
    this.wersja++;
    if (poleceniePoza(r)) { this.kraina.wykonaj(g, r); return null; }
    if (r.typ === 'wstrzymaj') { const b = this.budynek(r.budynek)!; b.wstrzymany = !b.wstrzymany; return null; }
    if (r.typ === 'rozbierz') {
      const b = this.budynek(r.budynek)!;
      gracz.material += this.kosztBudynku(this.osada(b.osada), b.rodzaj) * (b.budowa ? 1 : ZWROT);
      this.budynki.splice(this.budynki.indexOf(b), 1);
      if (b.schody) this.przejscia();
      this.wytyczSzlaki(g);
      return null;
    }
    const o = this.osada(r.osada);
    if (r.typ === 'buduj') {
      gracz.material -= this.kosztBudynku(o, r.rodzaj);
      const b: Budynek = { id: this.nast++, rodzaj: r.rodzaj, osada: o.id, x: r.x, z: r.z, obrot: r.obrot, budowa: BUDYNKI[r.rodzaj].praca, pracuje: 0, wydajnosc: 0, wstrzymany: false };
      if (r.rodzaj === 'schody') {
        const s = this.teren.schody(r.x, r.z) as Schody;
        Object.assign(b, { schody: s, x: (s.dol.x + s.gora.x) / 2, z: (s.dol.z + s.gora.z) / 2, obrot: s.kat });
        for (const p of [s.dol, b, s.gora]) this.wytnij(p.x, p.z, 1);
      } else this.wytnij(r.x, r.z, BUDYNKI[r.rodzaj].r);
      this.budynki.push(b);
    } else if (r.typ === 'ulepsz') {
      gracz.material -= this.kosztUlepszenia(o);
      const praca = POZIOMY_OSADY[o.poziom + 1].praca;
      o.ulepsza = { kierunek: o.kierunek ?? r.kierunek!, praca, razem: praca };
    } else if (r.typ === 'szkol') {
      gracz.material -= this.kosztWojownika(o);
      o.ludzie--; o.szkoli.ile++;
    } else {
      const k = this.kosztOsady(o), e = this.eskorta(o, r.x, r.z), droga = this.teren.droga(this.dojscia(o), r.x, r.z);
      gracz.material -= k.material; gracz.zywnosc -= k.zywnosc; o.ludzie -= k.ludzie; o.wojownicy -= e;
      const id = this.nast++;
      this.wyprawy.push({ id, gracz: g, z: o.id, ludzie: k.ludzie, wojownicy: e, droga, dlugosc: dlugosc(droga), przeszla: 0, cel: { x: r.x, z: r.z } });
      this.zdarzenia.push({ typ: 'wyszli', wyprawa: id });
    }
    return null;
  }

  private zaloz(gracz: number, x: number, z: number, ludzie: number, wojownicy: number): void {
    const id = this.nast++, uzyte = new Set(this.osady.map((o) => o.nazwa)), biom = this.teren.swiat.biomAt(x, z);
    const spis = NAZWY_OSAD[biom], od = Math.floor(hash(x, z, 5) * spis.length);
    const nazwa = [...spis.slice(od), ...spis.slice(0, od)].find((n) => !uzyte.has(n)) ?? `${NAZWY[biom]} ${id}`;
    this.osady.push({ id, gracz, nazwa, x, z, biom, poziom: 0, kierunek: null, ludzie, wojownicy, przybedzie: PRZYROST, odejdzie: ODCHODZI, ulepsza: null, szkoli: { ile: 0, czas: 0 }, wolni: ludzie });
    this.wytnij(x, z, PROMIEN_DWORU[2]);
    this.zdarzenia.push({ typ: 'zalozona', osada: id });
    this.wytyczSzlaki(gracz);
    this.wersja++;
  }
  private wytnij(x: number, z: number, r: number): void { for (const i of this.teren.drzewaW(x, z, r + 1)) this.wyciete[i] = 1; }

  /** Każdy targ łączy się z osadami i obsadzonymi lokacjami, najpierw z tymi, które dają najwięcej; jednego miejsca nie obsługują dwa targi. */
  wytyczSzlaki(g: number): void {
    if (!this.kraina) return;
    this.szlaki = this.szlaki.filter((s) => this.osada(s.z).gracz !== g);
    const zajete = new Set<string>(), para = (a: number, b: number) => (this.osady.some((o) => o.id === b) ? `${Math.min(a, b)}|${Math.max(a, b)}` : `${b}`);
    for (const o of this.osadyGracza(g)) {
      const targ = this.gotowe(o.id, 'targ')[0];
      if (!targ) continue;
      const d = this.dojscia(o);
      const cele = [
        ...this.osadyGracza(g).filter((q) => q !== o).map((q) => ({ id: q.id, x: q.x, z: q.z + PROMIEN_DWORU[0] + 2, daje: ZE_SZLAKU * (q.biom !== o.biom ? INNY_BIOM : 1) })),
        ...this.kraina.lokacje.filter((l) => l.zaloga?.gracz === g && l.budowa === 0).map((l) => ({ id: l.id, x: l.x, z: l.z, daje: ZE_SZLAKU_LOKACJI })),
      ].filter((c) => !zajete.has(para(o.id, c.id))).map((c) => ({ ...c, k: d.koszt[this.teren.najblizsze(c.x, c.z)] }))
        .filter((c) => Number.isFinite(c.k)).sort((a, b) => b.daje - a.daje || a.k - b.k).slice(0, SZLAKOW[o.poziom - 1]);
      for (const c of cele) {
        zajete.add(para(o.id, c.id));
        const droga = this.teren.droga(d, c.x, c.z);
        this.szlaki.push({ targ: targ.id, z: o.id, do: c.id, droga, dlugosc: dlugosc(droga), daje: c.daje });
      }
    }
  }

  // ───────── Upływ czasu ─────────
  krok(): void {
    this.czas += TIK;
    const min = TIK / 60;
    for (const g of this.gracze) g.bilans = { zywnosc: 0, material: 0 };
    for (const o of this.osady) {
      this.obsadz(o);
      this.gracze[o.gracz].bilans.material += o.wolni * Z_CHRUSTU;
    }
    for (const b of this.budynki) {
      const g = this.gracze[this.osada(b.osada).gracz], rak = this.rak(g.id, b.rodzaj);
      if (b.budowa) { b.wydajnosc = 0; continue; }
      if (!Stan.zMinuty(b.rodzaj)) { b.wydajnosc = rak ? b.pracuje / rak : 1; continue; }
      b.wydajnosc = b.pracuje ? this.ocena(this.osada(b.osada), b.rodzaj, b.x, b.z, b.id).ile * (b.pracuje / rak) : 0;
      g.bilans[b.rodzaj === 'pole' ? 'zywnosc' : 'material'] += Stan.zMinuty(b.rodzaj) * b.wydajnosc;
    }
    for (const s of this.szlaki) {
      const targ = this.budynek(s.targ)!, g = this.gracze[this.osada(s.z).gracz];
      g.bilans.zywnosc += s.daje * targ.wydajnosc; g.bilans.material += s.daje * targ.wydajnosc;
    }
    for (const g of this.gracze) {
      const gospodarze = this.osadyGracza(g.id);
      g.bilans.zywnosc -= gospodarze.reduce((s, o) => { const p = this.kraina.poza(o.id); return s + o.ludzie + o.wojownicy + o.szkoli.ile + (this.kraina.ma(g.id, 'ziola') ? 0 : p.ludzie + p.wojownicy); }, 0) * JE;
      g.material += g.bilans.material * min;
      g.zywnosc = Math.max(0, g.zywnosc + g.bilans.zywnosc * min);
    }
    for (const o of this.osady) this.ludnosc(o);
    for (const o of this.osady) this.budowa(o);
    this.kraina.krok();
    for (const w of [...this.wyprawy]) {
      w.przeszla += this.kraina.predkosc(w.gracz) * TIK;
      if (w.przeszla < w.dlugosc) continue;
      this.wyprawy.splice(this.wyprawy.indexOf(w), 1);
      this.zaloz(w.gracz, w.cel.x, w.cel.z, w.ludzie, w.wojownicy);
    }
  }
  private obsadz(o: Osada): void {
    // Najpierw pola, żeby osada nie zagłodziła się przez złą kolejność; potem reszta tak, jak stawiano.
    const praca = this.budynkiOsady(o.id).filter((b) => !b.budowa).sort((a, b) => Number(b.rodzaj === 'pole') - Number(a.rodzaj === 'pole') || a.id - b.id);
    let wolni = o.ludzie;
    for (const b of praca) { b.pracuje = b.wstrzymany ? 0 : Math.min(wolni, this.rak(o.gracz, b.rodzaj)); wolni -= b.pracuje; }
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
      else if ((o.przybedzie = Math.max(0, o.przybedzie - TIK)) === 0 && g.zywnosc >= NA_NOWEGO) {
        o.ludzie++; g.zywnosc -= NA_NOWEGO; o.przybedzie = this.tempo(o);
      }
    }
    if (o.szkoli.ile) {
      o.szkoli.czas += TIK * (o.kierunek === 'wojna' && o.poziom === 2 ? 2 : 1);
      if (o.szkoli.czas >= WOJOWNIK.praca) { o.szkoli = { ile: o.szkoli.ile - 1, czas: 0 }; o.wojownicy++; this.zdarzenia.push({ typ: 'wojownik', osada: o.id }); }
    }
  }
  /** Wolni ludzie budują po kolei; gdy nikogo nie ma, dorywczo pomaga jedna osoba. */
  private budowa(o: Osada): void {
    const szybko = this.kraina.ma(o.gracz, 'smola') ? SZYBCIEJ_ZE_SMOLA : 1;
    let rece = Math.max(1, o.wolni) * TIK * szybko;
    if (o.ulepsza) {
      const ile = Math.min(o.ulepsza.praca, rece, 6 * TIK * szybko);
      o.ulepsza.praca -= ile; rece -= ile;
      if (o.ulepsza.praca <= 1e-6) {
        o.kierunek = o.ulepsza.kierunek; o.poziom++; o.ulepsza = null; this.wersja++;
        this.zdarzenia.push({ typ: 'ulepszona', osada: o.id }); this.wytyczSzlaki(o.gracz);
      }
    }
    for (const b of this.budynki) {
      if (rece <= 0) break;
      if (b.osada !== o.id || !b.budowa) continue;
      const ile = Math.min(b.budowa, rece, 4 * TIK * szybko);
      b.budowa -= ile; rece -= ile;
      if (b.budowa <= 1e-6) {
        b.budowa = 0; this.wersja++; this.zdarzenia.push({ typ: 'gotowe', budynek: b.id });
        if (b.schody) this.przejscia();
        if (b.rodzaj === 'targ' || b.schody) this.wytyczSzlaki(o.gracz);
      }
    }
  }
}
