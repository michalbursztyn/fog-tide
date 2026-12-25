// Wojna na mapie: czyje są oddziały, co stoi na ich drodze, kto zginął i co z tego wynika. Samo chodzenie i bicie
// się liczy `pole.ts`; tutaj są osady, mury, bitwy, o których warto powiedzieć graczowi, trofea i bossy z mgły.
import { atan2, cos, hypot, sin } from '../mapa/liczby';
import type { Punkt } from '../mapa/swiat';
import type { Przejscie } from './grody';
import { GATUNEK, MGLA, opis, type Lokacja } from './lokacje';
import { LUD, opisLudu } from './ludy';
import { obrysBudynku, odObrysu, type Obrys } from './obrys';
import { doSzturmu, odMuru, okrag, przed, wSrodku, wylomy, type Obwod, type Odcinek } from './palisada';
import { Pole, srodek, ukryty, umiePalic, zycie, type Forteca, type Otoczenie, type Premie, type Rota, type Zolnierz } from './pole';
import { DZIEDZINIEC, PROMIEN_DWORU, granica, type Budynek, type Osada, type Stan } from './stan';
import { W_ROCIE, strzelec } from './szyk';
import { ile, przewidz, rodzaje, strona, type Prognoza, type Starcie, type Strona, type Wojsko } from './walka';
import {
  KUCHNIA, LUDZIE, PLATNERZ, POD_OSTRZALEM, WETERAN, ZNAKI, LUP_WAROWNI, NA_MURZE, GRUZ, BITWA, BOSS, BOSSY, BRAMA_WOJSKU, DWOR, GHUL_Z, JEDNOSTEK, KONIE_WOJSKU, KAMIENIARZE, KRATER_ATAK, LEGOWISKA, MACHINY, NAPRAWA, POCZATEK, POZIOMY_OSADY, PRADAB_ZYCIE, TIK, WIEZA_SIEGA,
  type Boss, type Jednostka, type Ktokolwiek, type Lup,
} from './zasady';

/** Bitwa trwa, dopóki w okolicy padają ciosy. */
export interface Bitwa extends Punkt {
  id: number; /** Numer osady albo lokacji, o którą walczą; 0 w otwartym polu. */ miejsce: number;
  /** Kto atakuje: numer gracza albo `MGLA`. */ kto: number; /** Kto się broni: gracz, `MGLA`, gdy to bestie, albo `LUD`. */ na: number;
  od: number; /** Kiedy padł ostatni cios. */ ostatni: number; polegli: [Wojsko, Wojsko]; /** Materiały, które Warownie obu stron zebrały z pokonanych. */ zebrane: [number, number];
  /** Ilu żołnierzy miała tu każda ze stron, gdy było ich najwięcej. */ ilu: [number, number];
}
export interface ZdarzenieWojny {
  typ: 'wojna'; co: 'idzie' | 'walka' | 'mur' | 'wynik' | 'zburzona' | 'budzi' | 'rusza' | 'padl' | 'spladrowal' | 'podkopany' | 'zdobyte' | 'znak';
  /** Kto to zrobił i komu; `MGLA` to bestie albo boss, `LUD` to mieszkańcy, którzy nie są niczyi. */
  kto: number; na: number; miejsce: number; /** Runął drugi mur twierdzy, a nie pierwszy. */ drugi?: boolean; glaz?: true; /** Pękła brama, a nie zwykły odcinek. */ brama?: boolean;
  wygrana?: boolean; polegli?: [Wojsko, Wojsko]; zebrane?: [number, number]; lup?: Lup; boss?: Boss; nazwa?: string; gdzie?: Punkt; ilu?: number; /** Oddział, który dostał własny znak. */ rota?: number;
}
export type RozkazWojska =
  /** Oddziały idą w szyku na wskazane miejsce; `naRote` i `naOsade` znaczą, że mają kogoś albo coś zaatakować, a `naBudynek`, że mają go podpalić. */
  | { typ: 'marsz'; roty: number[]; x: number; z: number; kat: number; szer: number; naRote?: number; naOsade?: number; naBudynek?: number }
  | { typ: 'stoj'; roty: number[] }
  /** Do najbliższej własnej osady. */
  | { typ: 'dodomu'; roty: number[] }
  /** Bez liczby dzieli na pół, z liczbą odłącza tylu żołnierzy. */
  | { typ: 'podziel'; roty: number[]; ilu?: number }
  | { typ: 'polacz'; roty: number[] }
  /** Dokąd idą świeżo wyszkoleni z tej osady; bez punktu zostają w niej. */
  | { typ: 'zbiorka'; osada: number; x?: number; z?: number };
export const rozkazWojska = (r: { typ: string }): r is RozkazWojska => ['marsz', 'stoj', 'dodomu', 'podziel', 'polacz', 'zbiorka'].includes(r.typ);

const odl = (a: Punkt, b: Punkt) => hypot(a.x - b.x, a.z - b.z);
/** Kto po śmierci może wstać jako ghul. */
const czlowiek = (k: Ktokolwiek): boolean => LUDZIE.includes(k);
/** Psy się nie liczą: nikt nie zostaje weteranem ani nie zdobywa łupu za psa. */
const bezPsow = (w: Wojsko): number => ile(w) - (w.pies ?? 0);

export class Wojna implements Otoczenie {
  readonly pole: Pole;
  bitwy: Bitwa[] = [];
  /** Ile bossów wyszło już z mgły. */
  obudzone = 0;
  readonly teren;
  private forty: Forteca[] = [];
  private runely: { id: number; kto: number }[] = [];
  /** Kiedy ostatnio ostrzegł gracza o wojsku pod tym miejscem. */
  private readonly ostrzegl = new Map<string, number>();
  /** Ilu poległych czeka na powrót spod wierzby. */
  private readonly wierzba: number[];
  constructor(private readonly s: Stan, private readonly nowyId: () => number) {
    this.teren = s.teren; this.pole = new Pole(this, nowyId);
    this.wierzba = s.gracze.map(() => 0);
  }
  /** Bestie w legowiskach, wojsko ludów i pierwsza drużyna każdego gracza. */
  zasiedl(): void {
    const { s } = this;
    for (const l of s.kraina.lokacje) { for (const k of rodzaje(l.poczatek)) this.osiedl(l.poczatek[k]!, k, MGLA, l); l.poczatek = {}; }
    for (const { miejsce, typ } of s.ludy.lista) for (const k of rodzaje(opisLudu({ typ }).wojsko)) this.osiedl(opisLudu({ typ }).wojsko[k as Jednostka]!, k, LUD, miejsce);
    for (const o of s.osady) for (const k of JEDNOSTEK) if (POCZATEK[k]) this.wyszkoleni(o, k, POCZATEK[k]!, true);
  }

  // ───────── To, o co pyta pole bitwy ─────────
  fortece(): Forteca[] { return (this.forty = this.spiszFortece()); }
  /** To samo dla pytań z ekranu: niczego nie zapamiętuje. */
  private spiszFortece(): Forteca[] {
    const { s } = this, out: Forteca[] = [];
    for (const o of s.osady) {
      const r = granica(o.poziom), strzelcy: Forteca['strzelcy'] = s.ludy.zaslona(o.id) > 0 ? [] : s.strzelcy(o);
      out.push({ id: o.id, gracz: o.gracz, x: o.x, z: o.z, r, obwod: s.murOsady(o), r2: PROMIEN_DWORU[o.poziom] + 5, drugiMur: o.drugiMur, dwor: o.dwor, rd: PROMIEN_DWORU[o.poziom], strzelcy, naMurze: s.trofea.naMurze(o) });
    }
    for (const l of s.ludy.lista) if (s.ludy.wolny(l)) {
      const { miejsce: m } = l, r = opis(m).r + 1;
      out.push({ id: m.id, gracz: LUD, x: m.x, z: m.z, r, obwod: this.obwodLudu(l), r2: 0, drugiMur: 0, dwor: l.dwor, rd: 3.4, strzelcy: [{ id: m.id, x: m.x, z: m.z, wys: 6, zasieg: r + 7, sila: opisLudu(l).strzaly }], naMurze: false });
    }
    return out;
  }
  /** Osady ludów mają zwykłą okrągłą palisadę, która pada od razu cała. */
  private readonly murLudu = new Map<number, Obwod>();
  private obwodLudu(l: { miejsce: Lokacja; mur: number }): Obwod | null {
    if (l.mur <= 0) return null;
    const m = l.miejsce, w = this.murLudu.get(m.id) ?? this.murLudu.set(m.id, okrag(m, opis(m).r + 1, l.mur)).get(m.id)!;
    w.odcinki[0].zycie = l.mur;
    return w;
  }
  przejscia(g: number): Przejscie[] { return this.s.grody.przejscia(g); }
  premie(g: number): Premie {
    if (g < 0) return { atak: 1, zycie: 1, calun: false, miecz: false, luska: false, predkosc: 1, leczy: 1, smola: false };
    const { kraina } = this.s, { trofea } = this.s.gracze[g];
    return {
      atak: kraina.ma(g, 'krater') ? KRATER_ATAK : 1, zycie: kraina.ma(g, 'pradab') ? PRADAB_ZYCIE : 1, calun: trofea.includes('zmora'), miecz: trofea.includes('kosciej'), luska: trofea.includes('zmij'),
      predkosc: (kraina.ma(g, 'konie') ? KONIE_WOJSKU : 1) * (kraina.ma(g, 'brama') ? BRAMA_WOJSKU : 1), leczy: this.s.trofea.ma(g, 'kuchnia') ? KUCHNIA.leczy : 1, smola: this.s.trofea.ma(g, 'smolarnia'),
    };
  }
  wrogie(a: Rota, b: Rota): boolean {
    if (a.gracz === b.gracz) return false;
    if (a.gracz >= 0 && b.gracz >= 0) return true;
    const lud = a.gracz === LUD ? a : b.gracz === LUD ? b : null, inny = lud === a ? b : a;
    if (!lud) return true;
    // Lud bije tylko tego, kto na niego napadł
    return inny.gracz >= 0 && (this.s.ludy.lud(lud.straz)?.uraza[inny.gracz] ?? 0) > this.s.czas;
  }
  wrogaForteca(a: Rota, f: Forteca): boolean {
    if (f.gracz >= 0) return a.gracz !== f.gracz && a.gracz !== LUD;
    return a.gracz >= 0 && (this.s.ludy.lud(f.id)?.uraza[a.gracz] ?? 0) > this.s.czas;
  }
  trafil(kto: number, kogo: number, gdzie: Punkt, f?: Forteca): void {
    const { s } = this;
    let b = this.bitwy.find((q) => ((q.kto === kto && q.na === kogo) || (q.kto === kogo && q.na === kto)) && odl(q, gdzie) < BITWA.zasieg);
    if (!b) {
      const miejsce = f?.id ?? this.tutaj(gdzie), pan = this.pan(miejsce), odwrotnie = pan === kto || (pan === null && kto < 0 && kogo >= 0);
      b = { id: this.nowyId(), miejsce, x: gdzie.x, z: gdzie.z, kto: odwrotnie ? kogo : kto, na: odwrotnie ? kto : kogo, od: s.czas, ostatni: s.czas, polegli: [{}, {}], zebrane: [0, 0], ilu: [0, 0] };
      this.bitwy.push(b);
      s.zdarzenia.push({ typ: 'wojna', co: 'walka', kto: b.kto, na: b.na, miejsce, gdzie: { x: b.x, z: b.z } });
    }
    b.ostatni = s.czas;
    if (f && !b.miejsce) b.miejsce = f.id;
    b.x += (gdzie.x - b.x) * 0.03; b.z += (gdzie.z - b.z) * 0.03;
  }
  /** Osada albo lokacja, przy której leży ten punkt; 0 w otwartym polu. */
  private tutaj(p: Punkt): number {
    const { s } = this;
    return (s.osady.find((o) => odl(o, p) < granica(o.poziom) + 12) ?? s.kraina.lokacje.find((l) => !l.pusta && odl(l, p) < opis(l).r + 14 && (l.zaloga || opis(l).rodzaj === 'legowisko' || opis(l).rodzaj === 'lud')))?.id ?? 0;
  }
  /** Do kogo należy to miejsce; null, gdy do nikogo. */
  private pan(miejsce: number): number | null {
    const o = this.s.osady.find((q) => q.id === miejsce), l = this.s.kraina.lokacja(miejsce);
    return o ? o.gracz : l ? (l.zaloga?.gracz ?? (opis(l).rodzaj === 'lud' ? LUD : opis(l).rodzaj === 'legowisko' ? MGLA : null)) : null;
  }
  padl(q: Rota, u: Zolnierz, kto: number): void {
    const { s } = this, p = { x: u.x, z: u.z }, b = this.bitwy.find((r) => (r.kto === q.gracz || r.na === q.gracz) && odl(r, p) < BITWA.zasieg + 10);
    if (b) { const w = b.polegli[b.kto === q.gracz ? 0 : 1]; w[q.kto] = (w[q.kto] ?? 0) + 1; }
    if (q.gracz >= 0 && !q.do && q.kto !== 'pies' && s.kraina.ma(q.gracz, 'wierzba') && ++this.wierzba[q.gracz] % 2 === 0) {
      const dom = s.osady.find((o) => o.id === u.dom) ?? s.osadyGracza(q.gracz)[0];
      if (dom) this.wyszkoleni(dom, q.kto, 1);
    }
    if (kto >= 0 && kto !== q.gracz && q.kto !== 'pies' && s.osadyGracza(kto).some((o) => o.kierunek === 'wojna')) { s.gracze[kto].material += LUP_WAROWNI; if (b && (b.kto === kto || b.na === kto)) b.zebrane[b.kto === kto ? 0 : 1] += LUP_WAROWNI; }
    if (kto >= 0 && czlowiek(q.kto)) {
      const g = this.pole.roty.find((r) => r.gracz === kto && r.kto === 'ghulOswojony' && r.ludzie.length < W_ROCIE && odl(srodek(r), p) < BITWA.ghule);
      if (g && ++g.zjedli % GHUL_Z === 0) { const n = this.pole.dolacz(g, g.ludzie[0]?.dom ?? 0, p); n.cios = 1; }
    }
    if ((BOSSY as Ktokolwiek[]).includes(q.kto)) this.padlBoss(q.kto as Boss, kto, p);
    const l = q.gracz === MGLA && q.straz ? s.kraina.lokacja(q.straz) : undefined;
    if (l && kto >= 0 && !q.ludzie.length && !this.pole.roty.some((r) => r !== q && r.straz === l.id && r.gracz === MGLA)) this.oczyszczone(l, kto);
  }
  runal(f: Forteca, co: 'mur' | 'drugiMur' | 'dwor', kto: number, q?: Odcinek): void {
    if (co === 'dwor') { this.runely.push({ id: f.id, kto }); return; }
    const o = q && this.s.osady.find((r) => r.id === f.id);
    if (o) this.zawal(o, q);
    this.s.wersja++;
    this.s.zdarzenia.push({ typ: 'wojna', co: 'mur', kto, na: f.gracz, miejsce: f.id, drugi: co === 'drugiMur' || undefined, brama: q?.brama || undefined, gdzie: q && { x: q.x, z: q.z } });
  }
  doPodpalenia(id: number, z: Punkt): { obrys: Obrys; przy: Punkt } | null { const { s } = this, b = s.budynek(id); return b && s.ogien.palny(b) ? { obrys: obrysBudynku(b), przy: s.ogien.przy(b, z) } : null; }
  podklada(q: Rota, id: number, ile: number): void { this.s.ogien.podklada(q, id, ile); }
  nastepny(q: Rota, id: number): number { return this.s.ogien.nastepny(q, id)?.id ?? 0; }
  /** Odcinek pada: zostaje wyłom z gruzem, przez który od tej chwili prowadzą drogi. */
  zawal(o: Osada, q: Odcinek): void { q.zycie = -this.s.zycieOdcinka(o, q.brama) * GRUZ; this.s.ogrodz(); }

  // ───────── Odczyt ─────────
  bitwa(miejsce: number): Bitwa | undefined { return this.bitwy.find((b) => b.miejsce === miejsce); }
  rotyGracza(g: number): Rota[] { return this.pole.roty.filter((q) => q.gracz === g); }
  /** Wolne oddziały w tej osadzie: nikogo innego nie pilnują i stoją w jej obrębie. */
  wOsadzie(o: Osada): Rota[] { const r = granica(o.poziom) + 7; return this.pole.roty.filter((q) => q.gracz === o.gracz && !q.straz && !q.do && odl(srodek(q), o) < r); }
  /** Kto z wojska jest teraz w osadzie. Obcy (`oczami`) nie wie o tych, którzy kryją się w lesie. */
  wojsko(o: Osada, oczami = o.gracz): Wojsko { return this.sklad(this.wOsadzie(o).filter((q) => oczami === o.gracz || !ukryty(q))); }
  sklad(roty: Rota[]): Wojsko { const w: Wojsko = {}; for (const q of roty) w[q.kto] = (w[q.kto] ?? 0) + q.ludzie.length; return w; }
  /** Straż lokacji: żołnierze załogi, bestie albo wojsko ludu. */
  straz(l: Lokacja): Rota[] { const g = l.zaloga?.gracz; return this.pole.roty.filter((q) => q.straz === l.id && (g === undefined ? q.gracz < 0 : q.gracz === g)); }
  bronia(l: Lokacja): Wojsko { return this.sklad(this.straz(l)); }
  /** Żołnierze, którzy zajmują miejsce w tej osadzie, gdziekolwiek są. */
  zDomu(dom: number): number { let n = 0; for (const q of this.pole.roty) for (const u of q.ludzie) if (u.dom === dom) n++; return n; }
  /** Ilu żołnierzy gracza stoi w jego osadach, a ilu jest poza nimi: ci drudzy z Ziołami nie jedzą z zapasów. */
  jedzacy(g: number): { wDomu: number; poza: number } {
    const domy = this.s.osadyGracza(g);
    let wDomu = 0, poza = 0;
    for (const q of this.pole.roty) if (q.gracz === g && !q.do && q.kto !== 'pies') { if (domy.some((o) => odl(o, q) < granica(o.poziom) + 7)) wDomu += q.ludzie.length; else poza += q.ludzie.length; }
    return { wDomu, poza };
  }
  /** Wrogie oddziały, które mają zaatakować tę osadę albo już są blisko niej. */
  wrogowie(osada: number): Rota[] {
    const o = this.s.osada(osada), r = granica(o.poziom) + BITWA.alarm;
    return this.pole.roty.filter((q) => q.gracz !== o.gracz && q.gracz !== LUD && !q.straz && !ukryty(q) && ((q.gracz === MGLA && q.cel?.id === osada) || odl(srodek(q), o) < r));
  }
  zagrozona(osada: number): boolean { return !!this.bitwa(osada) || this.wrogowie(osada).length > 0; }
  /** Jak mocno strzelają razem główny budynek, wieże z obsadą i domy strażników; te ostatnie sięgają blisko, więc liczą się w połowie. */
  strzaly(o: Osada): number {
    if (this.s.ludy.zaslona(o.id)) return 0;
    return this.s.strzelcy(o).reduce((n, q) => n + q.sila * (q.zasieg < WIEZA_SIEGA ? 0.5 : 1), 0);
  }
  private strona(g: number, grupy: Wojsko[], moc = 1): Strona {
    if (g < 0) return strona(grupy, { sila: moc, zycie: moc, bestie: g === MGLA });
    const { atak, zycie: z, ...reszta } = this.premie(g), q = this.jakosci[g] ?? { atak: 1, zycie: 1 };
    return strona(grupy, { ...reszta, sila: moc * atak * q.atak, zycie: z * moc * q.zycie });
  }
  /** Ile średnio dodają wojsku gracza weterani i zbroje. Liczy się na końcu kroku, a nie przy pytaniu, żeby ekran niczego nie zmieniał. */
  private jakosci: { atak: number; zycie: number }[] = [];
  private przelicz(): void {
    this.jakosci = this.s.gracze.map(({ id }) => {
      let n = 0, w = 0, z = 0;
      for (const q of this.pole.roty) if (q.gracz === id && q.kto !== 'pies') for (const u of q.ludzie) { n++; if (u.weteran) w++; if (u.zbroja) z++; }
      return { atak: 1 + (n ? w / n : 0) * (WETERAN.atak - 1), zycie: 1 + (n ? z / n : 0) * (PLATNERZ.zycie - 1) };
    });
  }
  /** Szacunek walki o to miejsce: kto tam broni, jaki stoi mur i jak mocno strzelają. */
  starcie(miejsce: number, atakuje: { gracz: number; wojsko: Wojsko; moc?: number }, oczami = atakuje.gracz): Starcie | null {
    const { s } = this, o = s.osady.find((q) => q.id === miejsce), l = s.kraina.lokacja(miejsce), atak = this.strona(atakuje.gracz, [atakuje.wojsko], atakuje.moc);
    if (o) return { atak, obrona: this.strona(o.gracz, [this.wojsko(o, oczami)]), mur: s.najslabszy(o), drugiMur: o.drugiMur, dwor: o.dwor, strzaly: this.strzaly(o), zMuru: s.trofea.naMurze(o) ? NA_MURZE.mocniej : 1, czas: 0 };
    if (!l) return null;
    const lud = l.zaloga ? undefined : s.ludy.lud(l.id), roty = this.straz(l);
    return { atak, obrona: this.strona(l.zaloga?.gracz ?? (lud ? LUD : MGLA), [this.sklad(roty)], roty[0]?.moc ?? 1), mur: lud?.mur ?? 0, drugiMur: 0, dwor: lud?.dwor ?? 0, strzaly: lud ? opisLudu(lud).strzaly : 0, czas: 0 };
  }
  /** Jak zapewne skończy się atak tego wojska, jeśli nikt więcej nie dojdzie. Ustawienie i teren mogą to zmienić. */
  prognoza(gracz: number, wojsko: Wojsko, miejsce: number, mur?: number): Prognoza | null { const st = this.starcie(miejsce, { gracz, wojsko }); if (st && mur !== undefined) st.mur = Math.max(0, mur); return st && przewidz(st); }
  /** Ile wież razem z głównym budynkiem dosięga do tego miejsca i jak mocno biją. */
  ogien(o: Osada, p: Punkt): { ilu: number; sila: number } { const l = this.spiszFortece().find((f) => f.id === o.id)?.strzelcy.filter((q) => odl(q, p) <= q.zasieg) ?? []; return { ilu: l.length, sila: l.reduce((n, q) => n + q.sila, 0) }; }
  /** Szacunek starcia oddziałów w otwartym polu. */
  wPolu(moi: Rota[], ich: Rota[]): Prognoza { return przewidz({ atak: this.strona(moi[0]?.gracz ?? MGLA, [this.sklad(moi)], moi[0]?.moc), obrona: this.strona(ich[0]?.gracz ?? MGLA, [this.sklad(ich)], ich[0]?.moc), mur: 0, drugiMur: 0, dwor: 0, strzaly: 0, czas: 0 }); }

  // ───────── Skład wojska ─────────
  /** Nowi żołnierze stają w osadzie: najpierw uzupełniają niepełne oddziały, potem tworzą nowe. */
  wyszkoleni(o: Osada, kto: Ktokolwiek, ilu: number, odRazu = false, { weteran = false, zbroja = false, skad }: { weteran?: boolean; zbroja?: boolean; /** Skąd wychodzą, jeśli nie z głównego budynku. */ skad?: Punkt } = {}): void {
    const wyjscie = skad ?? { x: o.x, z: o.z + PROMIEN_DWORU[o.poziom] + 1.6 }, zbiorka = odRazu ? null : o.zbiorka;
    for (let n = ilu; n > 0;) {
      const q = zbiorka ? undefined : this.wOsadzie(o).find((r) => r.kto === kto && r.ludzie.length < W_ROCIE && r.faza === 'stoi' && r.moc === 1);
      if (q) { const u = this.pole.dolacz(q, o.id, wyjscie); u.weteran = weteran && czlowiek(kto); u.zbroja = zbroja && czlowiek(kto); n--; continue; }
      const m = Math.min(n, W_ROCIE), post = this.plac(o), r = odRazu ? this.pole.postaw(o.gracz, kto, m, o.id, post) : this.pole.postaw(o.gracz, kto, m, o.id, post, 0, 1, wyjscie);
      if (czlowiek(kto)) for (const u of r.ludzie) { u.weteran = weteran; u.zbroja = zbroja; }
      if (zbiorka && !this.pole.marsz([r], zbiorka, atan2(zbiorka.z - o.z, zbiorka.x - o.x)).length) r.zbiorka = true;
      n -= m;
    }
  }
  /** Wolne miejsce, na którym oddział czeka w osadzie: równo, blisko środka i nie pod budynkiem. */
  plac(o: Osada, bez?: Rota): Punkt & { kat: number } {
    const { s } = this, wrog = s.osady.filter((q) => q.gracz !== o.gracz && s.mgla.zna(o.gracz, q)).sort((a, b) => odl(a, o) - odl(b, o))[0], przod = wrog ? atan2(wrog.z - o.z, wrog.x - o.x) : 1.5708, inni = this.pole.roty.filter((q) => q !== bez && odl(q.post, o) < 60);
    const wolno = (x: number, z: number) => s.teren.najblizsze(x, z, 0) >= 0 && !s.teren.zabudowane(x, z);
    let best: Punkt | null = null, naj = Infinity;
    for (let d = DZIEDZINIEC + 2; d < POZIOMY_OSADY[o.poziom].teren; d += 3.2) for (let i = 0; i < 20; i++) {
      const a = przod + ((i % 2 ? 1 : -1) * Math.ceil(i / 2) * 6.2832) / 20, x = o.x + cos(a) * d, z = o.z + sin(a) * d, koszt = d + Math.ceil(i / 2) * 0.9;
      const mur = s.murOsady(o), wewn = !mur || odMuru(mur, x, z) < 0;
      if (mur && Math.abs(odMuru(mur, x, z)) < 1.7) continue;
      // Kto nie mieści się w murach, ten staje za nimi, ale tylko wtedy
      if (koszt + (wewn ? 0 : 60) >= naj || !wolno(x, z) || !wolno(x + 1.6, z) || !wolno(x - 1.6, z) || !wolno(x, z + 1.6) || !wolno(x, z - 1.6)) continue;
      if (inni.some((q) => odl(q.post, { x, z }) < 5.4) || s.budynki.some((b) => odObrysu(obrysBudynku(b), x, z) < 1.8) || !s.dojda(o, x, z)) continue;
      naj = koszt + (wewn ? 0 : 60); best = { x, z };
    }
    const p = best ?? { x: o.x, z: o.z + DZIEDZINIEC + 1 };
    return { ...p, kat: atan2(p.z - o.z, p.x - o.x) };
  }
  /** Miejsce straży przy lokacji: kolejne oddziały stają dookoła. */
  posterunek(l: Punkt, r: number, nr: number, ku = 1.5708): Punkt & { kat: number } {
    for (let i = 0; i < 24; i++) {
      const a = ku + (nr * 2.0944 + ((i % 2 ? 1 : -1) * Math.ceil(i / 2) * 6.2832) / 24), d = r + (i > 12 ? 0.5 : 1.8), x = l.x + cos(a) * d, z = l.z + sin(a) * d;
      if (this.teren.prosto(l.x, l.z, x, z) || i === 23) return { x, z, kat: a };
    }
    return { x: l.x, z: l.z, kat: ku };
  }
  /** Dokłada żołnierzy do straży tego miejsca. */
  osiedl(ilu: number, kto: Ktokolwiek, g: number, l: Lokacja, moc = 1): void {
    for (let n = ilu; n > 0;) {
      const roty = this.straz(l), q = roty.find((r) => r.kto === kto && r.ludzie.length < W_ROCIE && r.faza === 'stoi');
      const post = this.posterunek(l, opis(l).rodzaj === 'lud' ? 5 : 1, roty.length), m = q ? 1 : Math.min(n, W_ROCIE);
      if (q) this.pole.dolacz(q, l.id, q); else this.pole.postaw(g, kto, m, l.id, post, l.id, moc);
      n -= m;
    }
  }
  /** Zabiera ludziom z tych oddziałów `ilu` żołnierzy: znikają z pola i idą w kolumnie z ludem. */
  zabierz(roty: Rota[], ilu: number): Wojsko {
    const w: Wojsko = {};
    for (const q of roty) while (ilu > 0 && q.ludzie.length) { q.ludzie.pop(); ilu--; w[q.kto] = (w[q.kto] ?? 0) + 1; }
    this.pole.roty = this.pole.roty.filter((q) => q.ludzie.length);
    return w;
  }
  /** Wybiera spośród wolnych oddziałów osady dokładnie tylu żołnierzy; większy oddział dzieli. Machin nie bierze. */
  wydziel(o: Osada, ilu: number): Rota[] {
    const out: Rota[] = [];
    for (const q of this.wOsadzie(o).filter((r) => r.faza !== 'walczy' && !MACHINY.includes(r.kto as Jednostka)).sort((a, b) => JEDNOSTEK.indexOf(a.kto as Jednostka) - JEDNOSTEK.indexOf(b.kto as Jednostka) || a.ludzie.length - b.ludzie.length || a.id - b.id)) {
      if (ilu <= 0) break;
      const r = q.ludzie.length > ilu ? this.pole.podziel(q, ilu)! : q;
      out.push(r); ilu -= r.ludzie.length;
    }
    return out;
  }
  /** Oddział przestaje pilnować lokacji i znów jest wolny. */
  zwolnij(q: Rota): void { q.straz = 0; q.moc = 1; }
  doDomu(roty: Rota[]): void {
    for (const q of roty) {
      const s = srodek(q), o = this.s.osadyGracza(q.gracz).sort((a, b) => odl(a, s) - odl(b, s))[0];
      if (!o) continue;
      this.zwolnij(q);
      this.pole.poslij(q, this.plac(o, q));
    }
  }

  // ───────── Rozkazy ─────────
  private moje(g: number, ids: number[]): Rota[] { const nr_ = new Set(ids); return this.pole.roty.filter((q) => q.gracz === g && q.kto !== 'pies' && nr_.has(q.id)); }
  czemuNie(g: number, r: RozkazWojska): string | null {
    const { s } = this;
    if (r.typ === 'zbiorka') {
      if (s.osady.find((q) => q.id === r.osada)?.gracz !== g) return 'To nie jest Twoja osada';
      return r.x === undefined || r.z === undefined || s.teren.najblizsze(r.x, r.z) >= 0 ? null : 'Nie da się tam dojść';
    }
    const roty = this.moje(g, r.roty);
    if (!roty.length) return 'Nikt nie jest zaznaczony';
    if (r.typ === 'podziel') return roty.some((q) => q.ludzie.length > (r.ilu ?? 1)) ? null : 'Tego oddziału nie da się już podzielić';
    if (r.typ !== 'marsz') return null;
    if (r.naOsade) {
      const o = s.osady.find((q) => q.id === r.naOsade), l = s.ludy.lud(r.naOsade);
      if (!o && !l) return 'Tej osady już nie ma';
      if (o ? o.gracz === g : l!.miejsce.zaloga?.gracz === g) return 'To Twoje miejsce';
      if (l?.miejsce.pusta) return 'Nikt tu już nie mieszka';
      if (!(o ? s.mgla.zna(g, o) : s.mgla.odkryl(g, l!.miejsce))) return 'Tego miejsca jeszcze nie odkryłeś';
    }
    if (r.naBudynek) {
      const b = s.budynek(r.naBudynek);
      if (!b) return 'Tego budynku już nie ma';
      if (s.osada(b.osada).gracz === g) return 'To Twój budynek';
      if (!s.mgla.zna(g, b)) return 'Tego miejsca jeszcze nie odkryłeś';
      if (s.niepalny(b)) return b.ulepszenie === 'pastwisko' ? 'Trawa na pastwisku się nie pali' : 'Tego nie da się podpalić';
      if (b.ogien) return 'To już płonie';
      if (b.budowa) return b.spalone ? 'To już spłonęło' : 'Nie ma tu jeszcze co palić';
      if (!roty.some((q) => umiePalic(q.kto))) return 'Zwierzęta i tarany nie podłożą ognia';
    }
    const c = srodek(roty[0]);
    return s.teren.najblizsze(r.x, r.z) < 0 || !s.teren.polaczone(c.x, c.z, r.x, r.z) ? 'Nie da się tam dojść' : null;
  }
  wykonaj(g: number, r: RozkazWojska): void {
    const { s, pole } = this;
    if (r.typ === 'zbiorka') { s.osada(r.osada).zbiorka = r.x === undefined || r.z === undefined ? null : { x: r.x, z: r.z }; return; }
    const roty = this.moje(g, r.roty);
    if (r.typ === 'podziel') { for (const q of roty) pole.podziel(q, r.ilu ?? Math.floor(q.ludzie.length / 2)); return; }
    if (r.typ === 'polacz') { pole.polacz(roty); return; }
    if (r.typ === 'stoj') { for (const q of roty) pole.stoj(q); return; }
    if (r.typ === 'dodomu') { this.doDomu(roty); return; }
    for (const q of roty) this.zwolnij(q);
    if (r.naOsade) {
      const lud = s.ludy.lud(r.naOsade);
      if (lud && s.ludy.wolny(lud)) s.ludy.napasc(g, lud.miejsce);
      // Lud, którego pilnuje rywal, to zwykła lokacja: trzeba pobić jego straż
      if (lud && !s.ludy.wolny(lud)) { this.obsada(roty, lud.miejsce); return; }
      this.naOsade(roty, r.naOsade, { x: r.x, z: r.z });
      return;
    }
    if (r.naBudynek) { this.podpal(roty, r.naBudynek); return; }
    pole.marsz(roty, { x: r.x, z: r.z }, r.kat, r.szer, r.naRote && pole.rota(r.naRote) ? { co: 'rota', id: r.naRote } : null);
  }
  /** Oddziały idą pod mury i zaczynają szturm. `gdzie` wskazuje miejsce na murze; bez niego biją tam, dokąd prowadzi droga, a więc zwykle w bramę. */
  naOsade(roty: Rota[], id: number, gdzie?: Punkt): Rota[] {
    const cel = this.s.osady.find((q) => q.id === id), w = cel && this.s.murOsady(cel), c0 = srodek(roty[0]);
    if (cel && w && !wSrodku(w, c0.x, c0.z)) {
      const dziury = wylomy(w).sort((a, b) => odl(a, c0) - odl(b, c0)), droga = this.teren.trasa(c0.x, c0.z, cel.x, cel.z + PROMIEN_DWORU[0] + 2, roty[0].gracz);
      const q = dziury[0] ?? doSzturmu(w, gdzie && odMuru(w, gdzie.x, gdzie.z) > -2.5 ? gdzie : droga.find((p) => wSrodku(w, p.x, p.z)) ?? c0), pod = przed(q, 2.6);
      return this.pole.marsz(roty, pod, atan2(q.z - pod.z, q.x - pod.x), 0, { co: 'forteca', id, x: q.x, z: q.z });
    }
    const o = this.s.osady.find((q) => q.id === id), l = this.s.kraina.lokacja(id), m: Punkt = o ?? l!, r = o ? granica(o.poziom) : opis(l!).r + 1, c = srodek(roty[0]), droga = this.teren.trasa(c.x, c.z, m.x, m.z + (o ? PROMIEN_DWORU[0] + 2 : 0), roty[0].gracz);
    const pod = droga.find((p) => odl(p, m) <= r + 2.5) ?? c;
    return this.pole.marsz(roty, pod, atan2(m.z - pod.z, m.x - pod.x), 0, { co: 'forteca', id });
  }
  /** Czy z tego miejsca da się dojść do budynku, nie przebijając się po drodze przez żaden mur. */
  dojdzie(b: Budynek, z: Punkt, g: number): boolean { return this.s.ogien.dostepny(b, z) && this.pole.wolnaDroga(z, this.s.ogien.przy(b, z), g, this.spiszFortece()); }
  /** Oddziały idą podpalić budynek. Stoi za całym murem? Najpierw trzeba się przebić, chyba że idą same katapulty. */
  podpal(roty: Rota[], id: number): Rota[] {
    const { s } = this, b = s.budynek(id)!, c = srodek(roty[0]), p = s.ogien.przy(b, c);
    if (!this.dojdzie(b, c, roty[0].gracz) && !roty.every((q) => q.kto === 'katapulta')) return this.naOsade(roty, b.osada, b);
    return this.pole.marsz(roty, p, atan2(p.z - c.z, p.x - c.x), 0, { co: 'budynek', id });
  }
  /** Oddziały idą pilnować lokacji. */
  obsada(roty: Rota[], l: Lokacja): void {
    const stoi = this.pole.roty.filter((q) => q.straz === l.id && !roty.includes(q)).length;
    roty.forEach((q, i) => { q.straz = l.id; q.moc = 1; const c = srodek(q); this.pole.poslij(q, this.posterunek(l, opis(l).r, stoi + i, atan2(c.z - l.z, c.x - l.x))); });
  }

  // ───────── Upływ czasu ─────────
  krok(): void {
    const { s, pole } = this;
    pole.krok();
    for (const f of this.forty) {
      const o = s.osady.find((q) => q.id === f.id), l = o ? undefined : s.ludy.lud(f.id);
      if (o) { o.drugiMur = f.drugiMur; o.dwor = f.dwor; } else if (l) { l.mur = f.obwod?.odcinki[0].zycie ?? 0; l.dwor = f.dwor; }
    }
    this.forty = [];
    for (const q of pole.roty) if (q.gracz === MGLA && !q.straz && q.cel?.co === 'forteca') this.plondruje(q, q.cel.id);
    for (const { id, kto } of this.runely.splice(0)) this.zdobyta(id, kto);
    this.ucza();
    for (const b of this.bitwy) {
      const ilu: [number, number] = [0, 0];
      for (const q of pole.roty) if ((q.gracz === b.kto || q.gracz === b.na) && q.kto !== 'pies' && odl(q, b) < BITWA.zasieg) ilu[q.gracz === b.kto ? 0 : 1] += q.ludzie.length;
      b.ilu = [Math.max(b.ilu[0], ilu[0]), Math.max(b.ilu[1], ilu[1])];
    }
    for (const b of [...this.bitwy]) if (s.czas - b.ostatni > BITWA.cisza) this.koniec(b);
    for (const o of s.osady) if (!this.bitwa(o.id)) {
      let zamkniete = false;
      const naprawa = NAPRAWA * (s.dziala(o, 'kamieniarze') ? KAMIENIARZE.naprawa : 1);
      if (o.mur && s.czas - o.ostrzal > POD_OSTRZALEM) for (const q of o.obwod!.odcinki) { const bylo = q.zycie; q.zycie = Math.min(s.zycieOdcinka(o, q.brama), bylo + naprawa * TIK); if (bylo <= 0 && q.zycie > 0) zamkniete = true; }
      if (zamkniete) { s.ogrodz(); s.wersja++; }
      o.dwor = Math.min(DWOR.zycie[o.poziom], o.dwor + NAPRAWA * TIK);
      o.drugiMur = Math.min(s.zycieDrugiegoMuru(o), o.drugiMur + naprawa * TIK);
    }
    for (const l of s.kraina.lokacje) if (l.zbiera && !l.pusta && !this.bitwa(l.id) && (l.zbiera = Math.max(0, l.zbiera - TIK)) === 0) this.wyrusza(l);
    // Sojusznicy oddani pod komendę wracają do siebie, gdy minie ich czas i nikt ich nie trzyma
    for (const q of pole.roty) if (q.do && s.czas >= q.do && q.faza !== 'walczy') s.ludy.wracaj(q);
    if (Math.round(s.czas / TIK) % 4 === 1) { this.wypatruj(); this.przelicz(); }
  }
  /** Ostrzega, gdy wojsko rywala pierwszy raz pokaże się w pobliżu czegoś, co należy do gracza. */
  private wypatruj(): void {
    const { s } = this;
    for (const { id: g } of s.gracze) {
      const moje = [...s.osadyGracza(g).map((o) => ({ id: o.id, x: o.x, z: o.z, r: granica(o.poziom) + BITWA.alarm })), ...s.kraina.lokacje.filter((l) => l.zaloga?.gracz === g).map((l) => ({ id: l.id, x: l.x, z: l.z, r: opis(l).r + BITWA.alarm }))];
      for (const m of moje) {
        let ilu = 0, kto = 0, gdzie: Punkt | null = null;
        for (const q of this.pole.roty) if (q.gracz !== g && q.gracz !== LUD && !q.straz && odl(q, m) < m.r && s.mgla.widziRote(g, q)) { ilu += q.ludzie.length; kto = q.gracz; gdzie ??= { x: q.x, z: q.z }; }
        const k = `${g}|${m.id}`;
        if (!ilu) continue;
        if (s.czas - (this.ostrzegl.get(k) ?? -999) > BITWA.znow) s.zdarzenia.push({ typ: 'wojna', co: 'idzie', kto, na: g, miejsce: m.id, ilu, gdzie: gdzie! });
        this.ostrzegl.set(k, s.czas);
      }
    }
  }
  private koniec(b: Bitwa): void {
    const { s } = this, zyje = (g: number) => this.pole.roty.some((q) => q.gracz === g && odl(srodek(q), b) < BITWA.zasieg);
    this.bitwy.splice(this.bitwy.indexOf(b), 1);
    s.wersja++;
    // Kto odszedł, ten przegrał; gdy zostali jedni i drudzy, nikt niczego nie rozstrzygnął na korzyść atakujących
    s.zdarzenia.push({ typ: 'wojna', co: 'wynik', kto: b.kto, na: b.na, miejsce: b.miejsce, gdzie: { x: b.x, z: b.z }, wygrana: zyje(b.kto) && !zyje(b.na), polegli: b.polegli, zebrane: b.zebrane });
    // Kto to przeżył, ten umie więcej, a wygrana z rywalem może być czynem, o którym się śpiewa
    for (const [g, i] of [[b.kto, 0], [b.na, 1]] as const) {
      if (g < 0) continue;
      const wrog = i ? b.kto : b.na, padlo = bezPsow(b.polegli[1 - i]), moi = this.pole.roty.filter((q) => q.gracz === g && czlowiek(q.kto) && !q.do && odl(srodek(q), b) < BITWA.zasieg);
      if (padlo >= WETERAN.padlo) {
        for (const q of moi) { q.bitew++; for (const u of q.ludzie) u.weteran = true; }
        this.dajZnak(g, wrog, b, moi);
      }
      if (wrog >= 0 && moi.length && !zyje(wrog)) s.trofea.zwyciestwo(g, b.miejsce, { moich: b.ilu[i], wrogow: b.ilu[1 - i], padlo }, moi);
    }
  }
  /** Po bitwie znak dostaje jeden oddział: ten, który przeżył ich najwięcej, a wśród równych ten, który najwięcej przecierpiał. Każdy znak gracz ma tylko raz. */
  private dajZnak(g: number, wrog: number, b: Bitwa, moi: Rota[]): void {
    const rany = (q: Rota) => q.ludzie.reduce((n, u) => n + u.hp, 0) / (W_ROCIE * zycie(q.kto));
    const q = moi.filter((r) => !r.znak && r.bitew >= ZNAKI.bitew).sort((a, c) => c.bitew - a.bitew || rany(a) - rany(c) || a.id - c.id)[0];
    if (!q) return;
    for (let k = 0; k < ZNAKI.ile; k++) {
      const z = 1 + ((q.id + k) % ZNAKI.ile);
      if (this.pole.roty.some((r) => r.gracz === g && r.znak === z)) continue;
      q.znak = z; q.nauka = 0;
      this.s.zdarzenia.push({ typ: 'wojna', co: 'znak', kto: g, na: wrog, miejsce: b.miejsce, gdzie: srodek(q), rota: q.id });
      return;
    }
  }
  /** W oddziale ze znakiem starzy uczą nowych, dopóki stoją w spokoju. */
  private ucza(): void {
    for (const q of this.pole.roty) {
      if (!q.znak || q.faza !== 'stoi') continue;
      const u = q.ludzie.find((p) => !p.weteran);
      if (!u) q.nauka = 0; else if ((q.nauka += TIK) >= ZNAKI.uczy) { u.weteran = true; q.nauka = 0; }
    }
  }
  /** Główny budynek runął: osada przestaje istnieć, a lud zaczyna płacić hołd. */
  private zdobyta(id: number, kto: number): void {
    const { s } = this, o = s.osady.find((q) => q.id === id), l = s.ludy.lud(id);
    if (o) { if (kto === MGLA) this.spladruj(o); else s.zburz(o, kto); return; }
    if (l && kto >= 0 && s.ludy.wolny(l)) {
      for (const q of this.pole.roty.filter((r) => r.straz === id && r.gracz === LUD)) this.pole.usun(q);
      const roty = this.rotyGracza(kto).filter((q) => q.cel?.id === id).sort((a, b) => b.ludzie.length - a.ludzie.length || a.id - b.id);
      s.ludy.podbij(kto, l.miejsce);
      if (roty[0]) this.obsada([roty[0]], l.miejsce);
    }
  }
  /** Legowisko bez bestii: łup jedzie wozem do najbliższej osady zwycięzcy. */
  private oczyszczone(l: Lokacja, g: number): void {
    const { s } = this;
    if (l.pusta) return;
    l.pusta = true; s.gracze[g].pokonal = true; s.wersja++;
    if (l.typ !== 'boss') {
      s.ludy.czyn(g, 'legowisko', l.id); s.kraina.wozem(g, l, l.lup, l.id);
      const g_ = opis(l).rodzaj === 'legowisko' && GATUNEK[l.typ];
      if (g_ && LEGOWISKA[l.wielkosc].glowa) s.trofea.nowe('bestia', g_, l, g);
    }
    s.zdarzenia.push({ typ: 'wojna', co: 'zdobyte', kto: g, na: MGLA, miejsce: l.id, lup: l.lup });
  }

  // ───────── Bossy z mgły ─────────
  /** Kto pierwszy zajmie wielkie miejsce, ten budzi bossa. Boss idzie po niego, chyba że słuchają go stosy głazów. */
  zbudz(g: number, l: Lokacja): void {
    const { s } = this, straznik = s.gracze.find((q) => s.kraina.ma(q.id, 'glazy') || (l.typ === 'glazy' && q.id === g)), rywale = s.gracze.filter((q) => q.id !== straznik?.id && s.osadyGracza(q.id).length);
    const naKogo = straznik && rywale.length ? rywale[0].id : g, boss = BOSSY[this.obudzone % BOSSY.length], moc = 1 + BOSS.mocniej * this.obudzone++;
    s.ludy.czyn(g, 'budzi', l.id);
    const p = this.zMgly(naKogo);
    if (!p) return;
    const nowy = s.kraina.boss(p, naKogo);
    this.osiedl(1, boss, MGLA, nowy, moc);
    for (const { id } of s.gracze) s.mgla.odslon(id, p, 11);
    s.zdarzenia.push({ typ: 'wojna', co: 'budzi', kto: MGLA, na: naKogo, miejsce: nowy.id, boss });
  }
  /** Miejsce, w którym zbiera się mgła: nisko, z dala od osad i w podobnej odległości od celu. */
  private zMgly(g: number): Punkt | null {
    const { s } = this, { swiat } = s.teren, dom = s.osadyGracza(g).map((o) => s.dojscia(o).koszt);
    const kand = [...swiat.miejsca, ...swiat.osady]
      .filter((p) => !s.osady.some((o) => hypot(o.x - p.x, o.z - p.z) < 50) && !s.kraina.lokacje.some((l) => !l.pusta && hypot(l.x - p.x, l.z - p.z) < 13))
      .map((p) => ({ p, k: Math.min(...dom.map((d) => d[s.teren.najblizsze(p.x, p.z)])) })).filter((q) => Number.isFinite(q.k));
    return kand.sort((a, b) => Math.abs(a.k - 170) + a.p.poziom * 40 - Math.abs(b.k - 170) - b.p.poziom * 40)[0]?.p ?? null;
  }
  private wyrusza(l: Lokacja): void {
    const { s } = this, zywi = s.osadyGracza(l.naKogo).length ? l.naKogo : s.osady[0]?.gracz, boss = this.straz(l)[0];
    l.pusta = true;
    const cel = s.osadyGracza(zywi ?? 0).map((o) => ({ o, k: s.dojscia(o).koszt[s.teren.najblizsze(l.x, l.z)] })).sort((a, b) => a.k - b.k)[0]?.o;
    if (!cel || !boss) return;
    boss.straz = 0;
    this.naOsade([boss], cel.id);
    s.wersja++;
    s.zdarzenia.push({ typ: 'wojna', co: 'rusza', kto: MGLA, na: cel.gracz, miejsce: cel.id, boss: boss.kto as Boss });
  }
  private padlBoss(boss: Boss, g: number, gdzie: Punkt): void {
    if (g < 0) return;
    const { s } = this, gracz = s.gracze[g];
    gracz.pokonal = true;
    if (!gracz.trofea.includes(boss)) gracz.trofea.push(boss);
    s.kraina.wozem(g, gdzie, BOSS.lup);
    s.trofea.nowe('bestia', boss, gdzie, g);
    s.ludy.czyn(g, 'boss', 0);
    s.zdarzenia.push({ typ: 'wojna', co: 'padl', kto: g, na: MGLA, miejsce: this.tutaj(gdzie), gdzie, boss, lup: BOSS.lup });
  }
  /** Boss nie burzy osady: gdy nie ma już kto jej bronić, bierze swoje i odchodzi. */
  private plondruje(q: Rota, id: number): void {
    const o = this.s.osady.find((p) => p.id === id), c = srodek(q);
    if (!o) { this.pole.usun(q); return; }
    if (q.faza !== 'walczy' || o.drugiMur > 0 || odl(c, o) > PROMIEN_DWORU[o.poziom] + 4 || this.rotyGracza(o.gracz).some((r) => !strzelec(r.kto) && odl(srodek(r), c) < 14)) return;
    this.spladruj(o);
  }
  private spladruj(o: Osada): void {
    const { s } = this, g = s.gracze[o.gracz], k = BOSS.zabiera * s.traci(o), lup = { material: Math.round(g.material * k), zywnosc: Math.round(g.zywnosc * k) };
    g.material -= lup.material; g.zywnosc -= lup.zywnosc; o.dwor = Math.max(o.dwor, DWOR.zycie[o.poziom] * 0.4);
    for (const q of this.pole.roty.filter((r) => r.gracz === MGLA && !r.straz && r.cel?.id === o.id)) this.pole.usun(q);
    s.ogien.odBossa(o.id);
    s.wersja++;
    s.zdarzenia.push({ typ: 'wojna', co: 'spladrowal', kto: MGLA, na: o.gracz, miejsce: o.id, lup });
  }
  /** Nazwa miejsca do wieści i paneli. */
  nazwa(miejsce: number, gdzie?: Punkt): string {
    const { s } = this, o = s.osady.find((q) => q.id === miejsce), l = s.kraina.lokacja(miejsce);
    if (o) return o.nazwa;
    if (l) return opis(l).nazwa;
    if (!gdzie) return '';
    const blisko = [...s.osady.map((q) => ({ n: q.nazwa, d: odl(q, gdzie) }))].sort((a, b) => a.d - b.d)[0];
    return blisko && blisko.d < 90 ? `pole koło osady ${blisko.n}` : 'otwarte pole';
  }
}
export { zycie };
