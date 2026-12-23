// Wszystko, co dzieje się poza osadami: znaleziska, ruiny, stada i ludzie, którzy po nie idą.
// Limitu lokacji nie ma. Hamulcem są ludzie: załoga dalej mieszka i je w swojej osadzie, ale w niej nie pracuje.
import { BOR, KOSCI, LEGI, N, POPIEL, TOPIEL, TURNIE, WRZOS, type Punkt } from '../mapa/swiat';
import type { Osada, Stan } from './stan';
import { dlugosc, type Teren } from './teren';
import {
  LOKACJE, LOWCOW, NAJMNIEJ_LUDZI, ODRADZA, OSWAJA, PODCHODY, PREDKOSC, STADO, SZYBCIEJ_KONNO, SZYBCIEJ_RZEMIOSLO, SZYBCIEJ_ZE_SMOLA, TIK, WIDZI, WIDZI_WYZEJ,
  ZE_ZWIERZECIA, KIERUNKI, type Lup, type OpisLokacji, type Skarb, type TypLokacji,
} from './zasady';

export interface Zaloga { gracz: number; /** Osada, w której ci ludzie mieszkają. */ osada: number; ludzie: number; wojownicy: number; /** Droga z osady aż tutaj. */ droga: Punkt[] }
export interface Lokacja extends Punkt {
  id: number; typ: TypLokacji; biom: number; poziom: number;
  /** Znalezisko, z którego ktoś już wszystko zabrał. */
  pusta: boolean;
  /** Ile pracy zostało do odbudowy; null, gdy nikt nie zaczął, 0, gdy działa. */
  budowa: number | null;
  zaloga: Zaloga | null;
  /** Stado: ile zwierząt zostało i za ile sekund przybędzie następne. */
  sztuk: number; odrodzi: number;
}
export interface Oddzial {
  id: number; gracz: number; osada: number; lokacja: number; cel: 'zbadaj' | 'poluj' | 'zajmij';
  ludzie: number; wojownicy: number; droga: Punkt[]; dlugosc: number; przeszla: number;
  faza: 'tam' | 'praca' | 'powrot';
  /** Sekundy pracy na miejscu. */
  praca: number;
  /** Materiały na odbudowę niesione w tamtą stronę. */
  wiezie: number;
  lup: Lup;
}
export type RozkazTerenu =
  | { typ: 'zbadaj'; osada: number; lokacja: number }
  | { typ: 'poluj'; osada: number; lokacja: number }
  /** Odbudowa, oswojenie, przejęcie albo dosłanie wojowników do własnej załogi. */
  | { typ: 'zajmij'; osada: number; lokacja: number; wojownicy: number }
  | { typ: 'wycofaj'; lokacja: number }
  | { typ: 'zawroc'; oddzial: number };
/** Czy rozkaz dotyczy ludzi poza osadą, a nie samej osady. */
export const poleceniePoza = (r: { typ: string }): r is RozkazTerenu => ['zbadaj', 'poluj', 'zajmij', 'wycofaj', 'zawroc'].includes(r.typ);
export interface ZdarzenieTerenu {
  typ: 'teren'; co: 'wyruszyli' | 'znalezli' | 'spoznieni' | 'upolowali' | 'zajeli' | 'odbudowali' | 'wyparli' | 'odparci' | 'wrocili';
  gracz: number; lokacja: number; lup?: Lup; /** Komu odebrano albo kto obronił to miejsce. */ rywal?: number;
}
/** Co trzeba wysłać, żeby wykonać rozkaz. */
export interface Potrzeba { ludzie: number; wojownicy: number; eskorta: number; material: number; /** Sekundy marszu w jedną stronę. */ marsz: number; praca: number }

const odl = (a: Punkt, b: Punkt) => Math.hypot(a.x - b.x, a.z - b.z);
export const opis = (l: Lokacja): OpisLokacji => LOKACJE[l.typ];
/** Promień polany dookoła: drzewa nie mogą zasłaniać budynku ani zwierząt. */
export const przeswit = (typ: TypLokacji): number => (LOKACJE[typ].rodzaj === 'stado' ? 7 : LOKACJE[typ].r + 2);

// ───────── Rozstawienie na mapie ─────────
interface Kandydat extends Punkt { k: [number, number]; biom: number; poziom: number }
/** Znaleziska każdego gracza: co i jak daleko od jego Polany. Bliskie uczą zasad, dalsze wymagają eskorty. */
const ZNALEZISKA: [TypLokacji, number][] = [['woz', 40], ['tulacze', 66], ['spizarnia', 88], ['zbrojownia', 112], ['woz', 138], ['spizarnia', 165], ['tulacze', 190], ['woz', 225]];
/** Skarb biomów, które leżą tylko po jednej stronie mapy. */
const BOCZNE: [number, TypLokacji][] = [[BOR, 'smolarnia'], [WRZOS, 'tabun'], [POPIEL, 'popielarnia'], [KOSCI, 'wapiennik']];

/**
 * Obaj gracze dostają te same rodzaje miejsc w podobnej odległości od siebie; `koszt` to dojścia z obu Polan.
 * Kopalnia i chata zielarki są po jednej na całą mapę i leżą mniej więcej w połowie drogi.
 */
export function rozstaw(t: Teren, koszt: ArrayLike<number>[]): { typ: TypLokacji; x: number; z: number }[] {
  const { swiat } = t, wolne: Kandydat[] = [], out: { typ: TypLokacji; x: number; z: number }[] = [];
  for (let z = 10.5; z < N - 10; z += 3) {
    for (let x = 10.5; x < N - 10; x += 3) {
      const i = t.najblizsze(x, z, 1);
      if (i < 0 || !Number.isFinite(koszt[0][i]) || !Number.isFinite(koszt[1][i])) continue;
      if (swiat.starty.some((p) => odl(p, { x, z }) < 37) || swiat.osady.some((p) => odl(p, { x, z }) < 17) || t.przeszkoda(x, z, 4.6, 1.8)) continue;
      wolne.push({ x, z, k: [koszt[0][i], koszt[1][i]], biom: swiat.biomAt(x, z), poziom: t.poziom(x, z) });
    }
  }
  const luz = (p: Punkt) => out.every((q) => odl(p, q) >= 24);
  /** Para miejsc, po jednym dla każdego gracza, jak najbliżej zadanej odległości i jak najrówniej. */
  const para = (typy: [TypLokacji, TypLokacji], cel: number, biomy?: [number, number], wart: (p: Kandydat) => number = () => 0): void => {
    const moje = [0, 1].map((g) => wolne
      .filter((p) => p.k[g] < p.k[1 - g] * 0.92 && (!biomy || p.biom === biomy[g]) && luz(p))
      .map((p) => ({ p, w: Math.abs(p.k[g] - cel) - wart(p) })).sort((a, b) => a.w - b.w).slice(0, 70));
    let naj = Infinity, best: [Kandydat, Kandydat] | null = null;
    for (const a of moje[0]) for (const b of moje[1]) {
      const w = a.w + b.w + Math.abs(a.p.k[0] - b.p.k[1]) * 2;
      if (w < naj && odl(a.p, b.p) >= 24) { naj = w; best = [a.p, b.p]; }
    }
    best?.forEach((p, g) => out.push({ typ: typy[g], x: p.x, z: p.z }));
  };
  // Najpierw to, co musi leżeć w swoim biomie, potem reszta w wolnych miejscach
  const przewaga = (b: number) => { const p = swiat.znaki[b], i = t.najblizsze(p.x, p.z + 6); return koszt[0][i] - koszt[1][i]; };
  const boki = [...BOCZNE].sort((a, b) => przewaga(a[0]) - przewaga(b[0]));
  for (const [i, j, cel] of [[0, 3, 125], [1, 2, 155]]) para([boki[i][1], boki[j][1]], cel, [boki[i][0], boki[j][0]]);
  para(['tury', 'tury'], 125, [LEGI, LEGI]);
  // Kopalnia i zielarka są wspólne: komu dalej do jednej, temu ma być bliżej do drugiej
  const wspolne = [TURNIE, TOPIEL].map((biom) => wolne.filter((q) => q.biom === biom && luz(q)).map((q) => ({ q, roznica: q.k[0] - q.k[1], w: Math.abs(q.k[0] - q.k[1]) + (q.k[0] + q.k[1]) / 2 })).sort((a, b) => a.w - b.w).slice(0, 120));
  let naj = Infinity, best: Kandydat[] = [];
  for (const a of wspolne[0]) for (const b of wspolne[1]) { const w = a.w + b.w + Math.abs(a.roznica + b.roznica) * 2; if (w < naj) { naj = w; best = [a.q, b.q]; } }
  best.forEach((p, i) => out.push({ typ: (['kopalnia', 'zielarka'] as const)[i], x: p.x, z: p.z }));
  para(['straznica', 'straznica'], 135, undefined, (p) => p.poziom * 14);
  para(['sarny', 'sarny'], 62);
  for (const [typ, cel] of ZNALEZISKA) para([typ, typ], cel);
  return out;
}

export class Kraina {
  lokacje: Lokacja[] = [];
  oddzialy: Oddzial[] = [];
  private skarby: Set<Skarb>[] = [];

  constructor(private readonly s: Stan, private readonly nowyId: () => number, miejsca: { typ: TypLokacji; x: number; z: number }[]) {
    this.lokacje = miejsca.map((m) => ({
      ...m, id: nowyId(), biom: s.teren.swiat.biomAt(m.x, m.z), poziom: s.teren.poziom(m.x, m.z), pusta: false, budowa: null, zaloga: null,
      sztuk: LOKACJE[m.typ].rodzaj === 'stado' ? STADO : 0, odrodzi: ODRADZA,
    }));
    this.przelicz();
  }

  // ───────── Odczyt ─────────
  lokacja(id: number): Lokacja | undefined { return this.lokacje.find((l) => l.id === id); }
  /** Czy gracz ma teraz ten skarb, czyli czy trzyma choć jedno działające źródło. */
  ma(g: number, skarb: Skarb): boolean { return this.skarby[g]?.has(skarb) ?? false; }
  /** Mieszkańcy i wojownicy tej osady, którzy są teraz poza nią. */
  poza(osada: number): { ludzie: number; wojownicy: number } {
    let ludzie = 0, wojownicy = 0;
    for (const q of this.oddzialy) if (q.osada === osada) { ludzie += q.ludzie; wojownicy += q.wojownicy; }
    for (const { zaloga: q } of this.lokacje) if (q?.osada === osada) { ludzie += q.ludzie; wojownicy += q.wojownicy; }
    return { ludzie, wojownicy };
  }
  predkosc(g: number): number { return PREDKOSC * (this.ma(g, 'konie') ? SZYBCIEJ_KONNO : 1); }
  zasieg(l: Lokacja): number { return WIDZI + WIDZI_WYZEJ * l.poziom; }
  /** Strażnica gracza `g`, która obejmuje to miejsce. */
  strzeze(g: number, p: Punkt): Lokacja | undefined {
    return this.lokacje.find((l) => l.typ === 'straznica' && l.zaloga?.gracz === g && l.budowa === 0 && odl(l, p) <= this.zasieg(l));
  }
  /** Dlaczego gracz nie może nic zrobić w tym miejscu, bo pilnuje go rywal. */
  pilnowane(g: number, p: Punkt): string | null {
    return this.s.gracze.some((q) => q.id !== g && this.strzeze(q.id, p)) ? 'W zasięgu strażnicy rywala: najpierw trzeba ją przejąć' : null;
  }
  /** Czy miejsce jest zajęte przez lokację. */
  zajete(x: number, z: number, r: number): boolean { return this.lokacje.some((l) => odl(l, { x, z }) < opis(l).r + r && !(l.pusta || (opis(l).rodzaj === 'stado' && !l.sztuk))); }
  idzie(g: number, lokacja: number): Oddzial | undefined { return this.oddzialy.find((q) => q.gracz === g && q.lokacja === lokacja && q.faza !== 'powrot'); }

  /** Ilu ludzi i co musi wyjść z osady; `wojownicy` to liczba, o którą prosi gracz. */
  potrzeba(o: Osada, l: Lokacja, co: Oddzial['cel'], wojownicy = 0): Potrzeba {
    const op = opis(l), z = l.zaloga, moja = z?.gracz === o.gracz, eskorta = this.s.eskorta(o, l.x, l.z);
    const marsz = dlugosc(this.s.teren.droga(this.s.dojscia(o), l.x, l.z)) / this.predkosc(o.gracz);
    if (co === 'poluj') return { ludzie: LOWCOW, wojownicy: eskorta, eskorta, material: 0, marsz, praca: PODCHODY };
    if (co === 'zbadaj') return { ludzie: op.ludzie, wojownicy: eskorta, eskorta, material: 0, marsz, praca: op.praca };
    // Własnej załodze dosyła się tylko wojowników; cudzą trzeba przewyższyć
    const straz = moja ? 1 : Math.max(op.wojownicy ?? 0, z ? z.wojownicy + 1 : 0), ile = Math.max(wojownicy, straz, eskorta);
    const rece = Math.max(1, op.ludzie + Math.max(ile, op.wojownicy ?? 0)) * this.tempoOdbudowy(o.gracz, o);
    return { ludzie: moja ? 0 : op.ludzie, wojownicy: ile, eskorta, material: l.budowa === null ? this.s.kosztOdbudowy(o, l) : 0, marsz, praca: (l.budowa ?? op.praca) / rece };
  }
  private tempoOdbudowy(g: number, o: Osada): number { return (o.kierunek === 'rzemioslo' ? SZYBCIEJ_RZEMIOSLO : 1) * (this.ma(g, 'smola') ? SZYBCIEJ_ZE_SMOLA : 1); }

  // ───────── Rozkazy ─────────
  czemuNie(g: number, r: RozkazTerenu): string | null {
    const { s } = this;
    if (r.typ === 'zawroc') { const q = this.oddzialy.find((p) => p.id === r.oddzial); return !q || q.gracz !== g ? 'To nie są Twoi ludzie' : q.faza === 'powrot' ? 'Już wracają' : null; }
    const l = this.lokacja(r.lokacja);
    if (!l) return 'Nie ma takiego miejsca';
    if (r.typ === 'wycofaj') return l.zaloga?.gracz === g ? null : 'Nie ma tu Twojej załogi';
    const o = s.osady.find((q) => q.id === r.osada), op = opis(l), z = l.zaloga;
    if (!o || o.gracz !== g) return 'To nie jest Twoja osada';
    if (r.typ === 'zbadaj') {
      if (op.rodzaj !== 'znalezisko') return 'Tu nie ma czego szukać';
      if (l.pusta) return 'Nic tu już nie zostało';
    } else if (r.typ === 'poluj') {
      if (op.rodzaj !== 'stado') return 'Tu nie ma na co polować';
      if (l.budowa !== null) return 'Oswojonych zwierząt się nie poluje';
      if (!l.sztuk) return 'Stado wybito do ostatniej sztuki';
    } else {
      if (op.rodzaj === 'znalezisko' || !(op.skarb || l.typ === 'straznica')) return op.rodzaj === 'stado' ? 'Tych zwierząt nie da się oswoić' : 'Tego miejsca się nie obsadza';
      if (z?.gracz === g && r.wojownicy < 1) return 'Twoja załoga już tu stoi';
      if (op.rodzaj === 'stado' && l.budowa === null) {
        if (o.kierunek !== OSWAJA) return `Oswajać potrafią tylko w osadzie o kierunku ${KIERUNKI[OSWAJA].nazwa}`;
        if (l.sztuk < 2) return 'Za mało zwierząt, żeby je oswoić';
      }
    }
    if (this.idzie(g, l.id)) return 'Twoi ludzie już się tym zajmują';
    const pilne = this.pilnowane(g, l);
    if (pilne && !(l.typ === 'straznica' && z && z.gracz !== g)) return pilne;
    const p = this.potrzeba(o, l, r.typ, r.typ === 'zajmij' ? r.wojownicy : 0);
    if (!Number.isFinite(p.eskorta)) return 'Nie da się tam dojść';
    if (p.ludzie && o.ludzie - p.ludzie < NAJMNIEJ_LUDZI) return `Za mało ludzi: pójdzie ${p.ludzie}, a ${NAJMNIEJ_LUDZI} musi zostać`;
    if (p.wojownicy > o.wojownicy) {
      const ile = `potrzeba ${p.wojownicy} wojowników, jest ${o.wojownicy}`;
      return p.eskorta >= p.wojownicy ? `Daleko: ${ile}` : z && z.gracz !== g ? `Załoga rywala: ${ile}` : `Za mało wojowników: ${ile}`;
    }
    const brak = p.material - s.gracze[g].material;
    return brak > 0 ? `Brakuje materiałów: ${Math.ceil(brak)}` : null;
  }

  /** Wykonuje rozkaz, który przeszedł już przez `czemuNie`. */
  wykonaj(g: number, r: RozkazTerenu): void {
    const { s } = this;
    if (r.typ === 'zawroc') { const q = this.oddzialy.find((p) => p.id === r.oddzial)!; q.lup = { material: q.wiezie || undefined }; q.wiezie = 0; this.zawroc(q); return; }
    const l = this.lokacja(r.lokacja)!;
    if (r.typ === 'wycofaj') { this.doDomu(l); this.przelicz(); return; }
    const o = s.osada(r.osada), p = this.potrzeba(o, l, r.typ, r.typ === 'zajmij' ? r.wojownicy : 0), droga = s.teren.droga(s.dojscia(o), l.x, l.z);
    o.ludzie -= p.ludzie; o.wojownicy -= p.wojownicy; s.gracze[g].material -= p.material;
    this.oddzialy.push({ id: this.nowyId(), gracz: g, osada: o.id, lokacja: l.id, cel: r.typ, ludzie: p.ludzie, wojownicy: p.wojownicy, droga, dlugosc: dlugosc(droga), przeszla: 0, faza: 'tam', praca: p.praca, wiezie: p.material, lup: {} });
    this.zglos('wyruszyli', g, l, { rywal: l.zaloga && l.zaloga.gracz !== g ? l.zaloga.gracz : undefined });
  }
  private zglos(co: ZdarzenieTerenu['co'], gracz: number, l: Lokacja, reszta: Partial<ZdarzenieTerenu> = {}): void { this.s.zdarzenia.push({ typ: 'teren', co, gracz, lokacja: l.id, ...reszta }); }

  // ───────── Upływ czasu ─────────
  krok(): void {
    for (const q of [...this.oddzialy]) {
      const l = this.lokacja(q.lokacja)!;
      if (q.faza === 'praca') { if ((q.praca -= TIK) <= 0) this.zrobione(q, l); continue; }
      q.przeszla += this.predkosc(q.gracz) * TIK;
      if (q.przeszla < q.dlugosc) continue;
      if (q.faza === 'powrot') this.wDomu(q, l);
      else if (q.cel === 'zajmij') this.zajmij(q, l);
      else q.faza = 'praca';
    }
    for (const l of this.lokacje) {
      if (l.zaloga && l.budowa) {
        l.budowa = Math.max(0, l.budowa - (l.zaloga.ludzie + l.zaloga.wojownicy) * this.tempoOdbudowy(l.zaloga.gracz, this.s.osada(l.zaloga.osada)) * TIK);
        if (!l.budowa) { this.przelicz(); this.zglos('odbudowali', l.zaloga.gracz, l); }
      }
      if (l.budowa === null && l.sztuk >= 2 && l.sztuk < STADO && (l.odrodzi -= TIK) <= 0) { l.odrodzi = ODRADZA; l.sztuk++; }
    }
  }
  /** Koniec szukania albo polowania: ludzie zabierają, co znaleźli, i wracają. */
  private zrobione(q: Oddzial, l: Lokacja): void {
    if (q.cel === 'zbadaj' && !l.pusta) {
      l.pusta = true; q.lup = { ...opis(l).lup };
      if (l.typ === 'zbrojownia') { q.wojownicy += q.ludzie; q.ludzie = 0; }
      this.zglos('znalezli', q.gracz, l, { lup: q.lup });
    } else if (q.cel === 'poluj' && l.sztuk && l.budowa === null) {
      l.sztuk--; l.odrodzi = ODRADZA; q.lup = { zywnosc: ZE_ZWIERZECIA };
      this.zglos('upolowali', q.gracz, l, { lup: q.lup });
    } else this.zglos('spoznieni', q.gracz, l);
    this.s.wersja++;
    this.zawroc(q);
  }
  /** Załoga zostaje na miejscu. Kto przyjdzie z większą liczbą wojowników, ten przejmuje lokację, a słabsi wracają do siebie. */
  private zajmij(q: Oddzial, l: Lokacja): void {
    const z = l.zaloga, g = this.s.gracze[q.gracz];
    if (z && z.gracz !== q.gracz && z.wojownicy >= q.wojownicy) {
      this.zglos('odparci', q.gracz, l, { rywal: z.gracz });
      q.lup = { material: q.wiezie || undefined }; q.wiezie = 0;
      this.zawroc(q);
      return;
    }
    this.oddzialy.splice(this.oddzialy.indexOf(q), 1);
    if (z?.gracz === q.gracz) { z.ludzie += q.ludzie; z.wojownicy += q.wojownicy; }
    else {
      if (z) { this.doDomu(l); this.zglos('wyparli', q.gracz, l, { rywal: z.gracz }); }
      l.zaloga = { gracz: q.gracz, osada: q.osada, ludzie: q.ludzie, wojownicy: q.wojownicy, droga: q.droga };
      if (l.budowa === null) l.budowa = opis(l).praca; else g.material += q.wiezie;
      if (!z) this.zglos('zajeli', q.gracz, l);
    }
    this.przelicz();
  }
  private zawroc(q: Oddzial): void {
    if (q.faza === 'tam') q.przeszla = Math.max(0, q.dlugosc - q.przeszla); else q.przeszla = 0;
    q.droga = [...q.droga].reverse(); q.faza = 'powrot';
  }
  /** Odsyła załogę do jej osady. */
  private doDomu(l: Lokacja): void {
    const z = l.zaloga!;
    l.zaloga = null;
    const droga = [...z.droga].reverse();
    this.oddzialy.push({ id: this.nowyId(), gracz: z.gracz, osada: z.osada, lokacja: l.id, cel: 'zajmij', ludzie: z.ludzie, wojownicy: z.wojownicy, droga, dlugosc: dlugosc(droga), przeszla: 0, faza: 'powrot', praca: 0, wiezie: 0, lup: {} });
  }
  private wDomu(q: Oddzial, l: Lokacja): void {
    const o = this.s.osada(q.osada), g = this.s.gracze[q.gracz];
    this.oddzialy.splice(this.oddzialy.indexOf(q), 1);
    o.ludzie += q.ludzie + (q.lup.ludzie ?? 0); o.wojownicy += q.wojownicy;
    g.zywnosc += q.lup.zywnosc ?? 0; g.material += q.lup.material ?? 0;
    if (q.lup.zywnosc || q.lup.material || q.lup.ludzie) this.zglos('wrocili', q.gracz, l, { lup: q.lup });
  }
  /** Po każdej zmianie załóg: kto ma jakie skarby i dokąd jeżdżą wozy. */
  private przelicz(): void {
    this.skarby = this.s.gracze.map((g) => new Set(this.lokacje.flatMap((l) => { const { skarb } = opis(l); return skarb && l.zaloga?.gracz === g.id && l.budowa === 0 ? [skarb] : []; })));
    this.s.wersja++;
    for (const g of this.s.gracze) this.s.wytyczSzlaki(g.id);
  }
}
