// Wszystko, co dzieje się poza osadami: znaleziska, ruiny, stada i ludzie, którzy po nie idą.
// Limitu lokacji nie ma. Hamulcem są ludzie: załoga dalej mieszka i je w swojej osadzie, ale w niej nie pracuje.
import { cos, hypot, sin } from '../mapa/liczby';
import { BOR, KOSCI, LEGI, N, POLANA, POPIEL, TOPIEL, TURNIE, WRZOS, type Punkt } from '../mapa/swiat';
import type { RozkazLudu, Sprawa } from './ludy';
import type { Osada, Stan } from './stan';
import { dlugosc, naDrodze, type Teren } from './teren';
import { ile, wez, zawiera, dodaj, odejmij, type Wojsko } from './walka';
import {
  BOSS, BRAMA_SZYBCIEJ, KIERUNKI, LEGOWISKA, LOKACJE, LOWCOW, LUDY, NAJMNIEJ_LUDZI, OBOZ, ODRADZA, OSWAJA, PODCHODY, PODKOP, POSLOW, PREDKOSC, ROZMOWA, STADO, SZYBCIEJ_KONNO, SZYBCIEJ_RZEMIOSLO, SZYBCIEJ_ZE_SMOLA, TIK,
  WIDZI, WIDZI_WYZEJ, WIELKIE, ZE_ZWIERZECIA, type Bestia, type Lup, type Moc, type OpisLokacji, type Oswojona, type Skarb, type TypLokacji, type TypLudu,
} from './zasady';

/** Bossy z mgły nie należą do żadnego gracza. */
export const MGLA = -1;
export interface Zaloga { gracz: number; /** Osada, w której ci ludzie mieszkają. */ osada: number; ludzie: number; wojsko: Wojsko; /** Droga z osady aż tutaj. */ droga: Punkt[] }
export interface Lokacja extends Punkt {
  id: number; typ: TypLokacji; biom: number; poziom: number;
  /** Znalezisko, z którego ktoś już wszystko zabrał. */
  pusta: boolean;
  /** Ile pracy zostało do odbudowy; null, gdy nikt nie zaczął, 0, gdy działa. */
  budowa: number | null;
  zaloga: Zaloga | null;
  /** Stado: ile zwierząt zostało i za ile sekund przybędzie następne. */
  sztuk: number; odrodzi: number;
  /** Kto pilnuje legowiska, co tam leży i ile razy jest silniejszy niż zwykle. */
  bestie: Wojsko; lup: Lup; moc: number;
  /** Wielkie miejsce: czy pierwsze zajęcie obudzi jeszcze bossa. Boss: ile sekund zbiera siły, zanim ruszy, i na kogo. */
  budzi: boolean; zbiera: number; naKogo: number;
}
/** `bij` to walka z bestiami albo z ludem, `atakuj` z osadą rywala, `wesprzyj` to pomoc własnej osadzie, `posel` niesie zapasy ludowi, a `podkop` i `mgla` to pomoc, którą wysyłają sojuszne ludy. */
export type Cel = 'zbadaj' | 'poluj' | 'zajmij' | 'bij' | 'atakuj' | 'wesprzyj' | 'posel' | 'podkop' | 'mgla';
export interface Oddzial {
  id: number; gracz: number; /** Skąd wyszli: osada albo lokacja ludu, który pomaga sojusznikowi. */ osada: number; /** Numer lokacji albo osady, do której idą. */ miejsce: number; cel: Cel;
  ludzie: number; wojsko: Wojsko; droga: Punkt[]; dlugosc: number; przeszla: number;
  /** `czeka`: ktoś inny już tu walczy albo oddział pilnuje własnej osady do końca zagrożenia. `oboz`: stoi na zgliszczach i czeka, dokąd iść dalej. */
  faza: 'tam' | 'praca' | 'walka' | 'czeka' | 'oboz' | 'powrot';
  /** Jego droga nie zaczyna się w domu: poszedł prosto spod zburzonej osady albo dom przepadł, gdy był w drodze. */
  zPola?: boolean;
  /** Tylko boss: ile razy silniejszy niż zwykle. */
  moc: number;
  /** Sekundy pracy na miejscu. */
  praca: number;
  /** Materiały na odbudowę niesione w tamtą stronę. */
  wiezie: number;
  /** Poselstwo: w jakiej sprawie idzie i co niesie. */
  sprawa?: Sprawa; towar?: Lup;
  lup: Lup;
}
export type RozkazTerenu =
  | RozkazLudu
  | { typ: 'zbadaj'; osada: number; lokacja: number }
  | { typ: 'poluj'; osada: number; lokacja: number }
  /** Odbudowa, oswojenie, przejęcie albo dosłanie żołnierzy do własnej załogi. Puste wojsko znaczy: tylu, ilu trzeba. */
  | { typ: 'zajmij'; osada: number; lokacja: number; wojsko: Wojsko }
  | { typ: 'bij'; osada: number; lokacja: number; wojsko: Wojsko }
  | { typ: 'atakuj'; osada: number; cel: number; wojsko: Wojsko }
  | { typ: 'wesprzyj'; osada: number; cel: number; wojsko: Wojsko }
  | { typ: 'wycofaj'; lokacja: number }
  /** Żołnierze wracają, a na miejscu zostaje najmniejsza straż i robotnicy. */
  | { typ: 'odeslij'; lokacja: number }
  | { typ: 'zawroc'; oddzial: number }
  /** Prosto z obozu na zgliszczach pod następną osadę rywala. */
  | { typ: 'dalej'; oddzial: number; cel: number };
/** Czy rozkaz dotyczy ludzi poza osadą, a nie samej osady. */
export const poleceniePoza = (r: { typ: string }): r is RozkazTerenu => ['zbadaj', 'poluj', 'zajmij', 'bij', 'atakuj', 'wesprzyj', 'wycofaj', 'odeslij', 'zawroc', 'dalej', 'posel', 'popros', 'zlup'].includes(r.typ);
export interface ZdarzenieTerenu {
  typ: 'teren'; co: 'wyruszyli' | 'znalezli' | 'spoznieni' | 'upolowali' | 'zajeli' | 'odbudowali' | 'wrocili';
  gracz: number; lokacja: number; lup?: Lup; /** Komu odebrano albo kto obronił to miejsce. */ rywal?: number;
}
/** Co trzeba wysłać, żeby wykonać rozkaz. */
export interface Potrzeba { ludzie: number; wojsko: Wojsko; /** Najmniej żołnierzy, z którymi można ruszyć. */ min: number; eskorta: number; material: number; /** Sekundy marszu w jedną stronę. */ marsz: number; praca: number }

const odl = (a: Punkt, b: Punkt) => hypot(a.x - b.x, a.z - b.z);
export const opis = (l: Lokacja): OpisLokacji => LOKACJE[l.typ];
/** Promień polany dookoła: drzewa nie mogą zasłaniać budynku ani zwierząt. */
export const przeswit = (typ: TypLokacji): number => ({ stado: 7, znalezisko: LOKACJE[typ].r + 2, ruina: LOKACJE[typ].r + 2, legowisko: LOKACJE[typ].r + 4, wielkie: LOKACJE[typ].r + 3, lud: LOKACJE[typ].r + 3 })[LOKACJE[typ].rodzaj];
/** Środek wielkiego miejsca, czyli znak biomu; załoga stoi obok niego. */
export const znakLokacji = (s: Stan, l: Lokacja): Punkt | null => { const m = opis(l).moc; return m ? s.teren.swiat.znaki[WIELKIE.indexOf(m)] : null; };

// ───────── Rozstawienie na mapie ─────────
interface Kandydat extends Punkt { k: [number, number]; biom: number; poziom: number }
/** Znaleziska każdego gracza: co i jak daleko od jego Polany. Bliskie uczą zasad, dalsze wymagają eskorty. */
const ZNALEZISKA: [TypLokacji, number][] = [['woz', 40], ['tulacze', 66], ['spizarnia', 88], ['zbrojownia', 112], ['woz', 138], ['spizarnia', 165], ['tulacze', 190], ['woz', 225]];
/** Skarb biomów, które leżą tylko po jednej stronie mapy. */
const BOCZNE: [number, TypLokacji][] = [[BOR, 'smolarnia'], [WRZOS, 'tabun'], [POPIEL, 'popielarnia'], [KOSCI, 'wapiennik']];
/** Kto mieszka w legowiskach każdego biomu: małe stworzenia i jedno wielkie. */
const LEZE: Record<number, [TypLokacji, TypLokacji]> = {
  [LEGI]: ['utopce', 'leszy'], [BOR]: ['wilki', 'leszy'], [TOPIEL]: ['utopce', 'leszy'], [WRZOS]: ['wilki', 'gryf'],
  [TURNIE]: ['wilki', 'gryf'], [POPIEL]: ['ghule', 'gryf'], [KOSCI]: ['ghule', 'gryf'], [POLANA]: ['wilki', 'leszy'],
};
/** Jak daleko od Polany leżą kolejne legowiska; numer wielkości jak w `LEGOWISKA`. */
const LEGOWISKA_GRACZA: [number, number][] = [[0, 82], [1, 145], [2, 178]];
const OSWOJONE: Partial<Record<TypLokacji, Oswojona>> = { wilki: 'wilkOswojony', utopce: 'utopiecOswojony', ghule: 'ghulOswojony' };
/** Bestia, którą pogromcy oswajają w tej krainie: ta sama, która mieszka tu w legowiskach. */
export const oswoi = (biom: number): Oswojona => OSWOJONE[(LEZE[biom] ?? LEZE[POLANA])[0]]!;
const GATUNEK: Partial<Record<TypLokacji, Bestia>> = { wilki: 'wilk', utopce: 'utopiec', ghule: 'ghul', leszy: 'leszy', gryf: 'gryf' };
export interface Miejsce extends Punkt { typ: TypLokacji; /** Wielkość legowiska. */ wielkosc?: number }

/**
 * Obaj gracze dostają te same rodzaje miejsc w podobnej odległości od siebie; `koszt` to dojścia z obu Polan.
 * Kopalnia i chata zielarki są po jednej na całą mapę i leżą mniej więcej w połowie drogi.
 */
export function rozstaw(t: Teren, koszt: ArrayLike<number>[]): Miejsce[] {
  const { swiat } = t, wolne: Kandydat[] = [], out: Miejsce[] = [];
  for (let z = 10.5; z < N - 10; z += 3) {
    for (let x = 10.5; x < N - 10; x += 3) {
      const i = t.najblizsze(x, z, 1);
      if (i < 0 || !Number.isFinite(koszt[0][i]) || !Number.isFinite(koszt[1][i])) continue;
      if (swiat.starty.some((p) => odl(p, { x, z }) < 37) || swiat.osady.some((p) => odl(p, { x, z }) < 17) || t.przeszkoda(x, z, 4.6, 1.8)) continue;
      wolne.push({ x, z, k: [koszt[0][i], koszt[1][i]], biom: swiat.biomAt(x, z), poziom: t.poziom(x, z) });
    }
  }
  // Załogi wielkich miejsc stają tuż obok znaku biomu, tam, gdzie obaj gracze mają podobnie daleko
  WIELKIE.forEach((typ, b) => {
    const s = swiat.znaki[b];
    let naj = Infinity, best: Punkt | null = null;
    for (let d = s.r * 0.6; d <= s.r + 8; d += 1.5) for (let a = 0; a < 24; a++) {
      const x = s.x + cos(a * 0.2618) * d, z = s.z + sin(a * 0.2618) * d, i = t.najblizsze(x, z, 1);
      if (i < 0 || !Number.isFinite(koszt[0][i]) || !Number.isFinite(koszt[1][i]) || t.woda(x, z) > 0) continue;
      const [dol, gora] = t.zakres(x, z, 3), w = Math.max(0, gora - dol - 0.8) * 8 + Math.abs(d - s.r) + Math.abs(koszt[0][i] - koszt[1][i]) * 0.15;
      if (w < naj) { naj = w; best = { x, z }; }
    }
    if (best) out.push({ typ, ...best });
  });
  // Ludy mieszkają w biomach wspólnych dla obu graczy: komu dalej do jednego, temu ma być bliżej do drugiego
  const miejscaLudow = (Object.keys(LUDY) as TypLudu[]).map((typ) => wolne.filter((q) => q.biom === LUDY[typ].biom && out.every((p) => odl(p, q) >= 22)).map((q) => {
    let rowno = 0;
    for (let a = 0; a < 12; a++) for (const d of [5, 9]) if (!t.przeszkoda(q.x + cos(a * 0.5236) * d, q.z + sin(a * 0.5236) * d, 2, 2.2)) rowno++;
    return { q, typ, roznica: q.k[0] - q.k[1], w: Math.abs(q.k[0] - q.k[1]) + (q.k[0] + q.k[1]) / 4 - rowno * 4 };
  }).sort((a, b) => a.w - b.w).slice(0, 120));
  let najLudy = Infinity, ludy: Miejsce[] = [];
  for (const a of miejscaLudow[0]) for (const b of miejscaLudow[1]) { const w = a.w + b.w + Math.abs(a.roznica + b.roznica) * 2; if (w < najLudy) { najLudy = w; ludy = [a, b].map(({ q, typ }) => ({ typ, x: q.x, z: q.z })); } }
  out.push(...ludy);
  const luz = (p: Punkt) => out.every((q) => odl(p, q) >= (LOKACJE[q.typ].rodzaj === 'lud' ? 27 : 24));
  /** Para miejsc, po jednym dla każdego gracza, jak najbliżej zadanej odległości i jak najrówniej. */
  const para = (typy: [TypLokacji, TypLokacji] | number, cel: number, biomy?: [number, number], wart: (p: Kandydat) => number = () => 0): void => {
    const moje = [0, 1].map((g) => wolne
      .filter((p) => p.k[g] < p.k[1 - g] * 0.92 && (!biomy || p.biom === biomy[g]) && luz(p))
      .map((p) => ({ p, w: Math.abs(p.k[g] - cel) - wart(p) })).sort((a, b) => a.w - b.w).slice(0, 70));
    let naj = Infinity, best: [Kandydat, Kandydat] | null = null;
    for (const a of moje[0]) for (const b of moje[1]) {
      const w = a.w + b.w + Math.abs(a.p.k[0] - b.p.k[1]) * 2;
      if (w < naj && odl(a.p, b.p) >= 24) { naj = w; best = [a.p, b.p]; }
    }
    best?.forEach((p, g) => out.push(typeof typy === 'number' ? { typ: LEZE[p.biom][typy === LEGOWISKA.length - 1 ? 1 : 0], x: p.x, z: p.z, wielkosc: typy } : { typ: typy[g], x: p.x, z: p.z }));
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
  for (const [typ, cel] of ZNALEZISKA.slice(0, 2)) para([typ, typ], cel);
  for (const [wielkosc, cel] of LEGOWISKA_GRACZA) para(wielkosc, cel);
  for (const [typ, cel] of ZNALEZISKA.slice(2)) para([typ, typ], cel);
  return out;
}

export class Kraina {
  lokacje: Lokacja[] = [];
  oddzialy: Oddzial[] = [];
  private skarby: Set<Skarb | Moc>[] = [];

  constructor(private readonly s: Stan, private readonly nowyId: () => number, miejsca: Miejsce[]) {
    this.lokacje = miejsca.map((m) => this.nowa(m));
    this.przelicz();
  }
  private nowa({ typ, x, z, wielkosc = 0 }: Miejsce): Lokacja {
    const { teren } = this.s, g = GATUNEK[typ], jama = LEGOWISKA[wielkosc];
    return {
      typ, x, z, id: this.nowyId(), biom: teren.swiat.biomAt(x, z), poziom: teren.poziom(x, z), pusta: false, budowa: null, zaloga: null,
      sztuk: LOKACJE[typ].rodzaj === 'stado' ? STADO : 0, odrodzi: ODRADZA,
      bestie: g ? { [g]: jama.ile } : {}, lup: g ? { ...jama.lup } : { ...LOKACJE[typ].lup }, moc: 1, budzi: LOKACJE[typ].rodzaj === 'wielkie', zbiera: 0, naKogo: MGLA,
    };
  }
  /** Boss wychodzi z mgły: na razie stoi i zbiera siły, więc można do niego pójść. */
  boss(p: Punkt, kto: Bestia, moc: number, naKogo: number): Lokacja {
    const l: Lokacja = { ...this.nowa({ typ: 'boss', ...p }), bestie: { [kto]: 1 }, moc, zbiera: BOSS.zbiera, naKogo, lup: { ...BOSS.lup } };
    this.lokacje.push(l); this.s.wersja++;
    return l;
  }

  // ───────── Odczyt ─────────
  lokacja(id: number): Lokacja | undefined { return this.lokacje.find((l) => l.id === id); }
  /** Czy gracz ma teraz ten skarb, czyli czy trzyma choć jedno działające źródło. */
  ma(g: number, skarb: Skarb | Moc): boolean { return this.skarby[g]?.has(skarb) ?? false; }
  /** Mieszkańcy i żołnierze tej osady, którzy są teraz poza nią. */
  poza(osada: number): { ludzie: number; wojownicy: number } {
    let ludzie = 0, wojownicy = 0;
    for (const q of this.oddzialy) if (q.osada === osada) { ludzie += q.ludzie; wojownicy += ile(q.wojsko); }
    for (const { zaloga: q } of this.lokacje) if (q?.osada === osada) { ludzie += q.ludzie; wojownicy += ile(q.wojsko); }
    return { ludzie, wojownicy };
  }
  predkosc(g: number): number { return g === MGLA ? BOSS.predkosc : PREDKOSC * (this.ma(g, 'konie') ? SZYBCIEJ_KONNO : 1) * (this.ma(g, 'brama') ? BRAMA_SZYBCIEJ : 1); }
  /** Droga wojska spod jednej osady pod drugą i czas marszu w sekundach; bez drogi Infinity. */
  droga(z: Osada, cel: Osada): { droga: Punkt[]; t: number } { const cala = this.s.doOsady(z, cel), droga = cel.gracz === z.gracz ? cala : this.s.podMury(cala, cel); return { droga, t: droga.length ? dlugosc(droga) / this.predkosc(z.gracz) : Infinity }; }
  /** Najmniejsza straż, która zostaje w załodze po odesłaniu reszty. */
  straz(l: Lokacja): number { return Math.max(1, opis(l).wojownicy ?? 0); }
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
  /** Oddział gracza, który idzie do tego miejsca albo już w nim jest. */
  idzie(g: number, miejsce: number): Oddzial | undefined { return this.oddzialy.find((q) => q.gracz === g && q.miejsce === miejsce && q.faza !== 'powrot'); }

  /** Ilu ludzi i co musi wyjść z osady; `wojsko` to wybór gracza, a puste znaczy: tylu, ilu trzeba. */
  potrzeba(o: Osada, l: Lokacja, co: Cel, wojsko: Wojsko = {}): Potrzeba {
    const op = opis(l), z = l.zaloga, moja = z?.gracz === o.gracz, eskorta = this.s.eskorta(o, l.x, l.z);
    const marsz = dlugosc(this.s.drogaZ(o, l.x, l.z)) / this.predkosc(o.gracz);
    const z_ = (ludzie: number, min: number, material: number, praca: (ilu: number) => number): Potrzeba => {
      const w = ile(wojsko) ? wojsko : Number.isFinite(min) ? wez(o.wojsko, min) : {};
      return { ludzie, wojsko: w, min, eskorta, material, marsz, praca: praca(Math.max(ile(w), op.wojownicy ?? 0)) };
    };
    if (co === 'poluj') return z_(LOWCOW, eskorta, 0, () => PODCHODY);
    if (co === 'zbadaj') return z_(op.ludzie, eskorta, 0, () => op.praca);
    if (co === 'bij') return z_(0, 1, 0, () => 0);
    // Posłów z darami nikt nie zaczepia, więc idą bez eskorty
    if (co === 'posel') return z_(POSLOW, 0, 0, () => ROZMOWA);
    // Własnej załodze dosyła się tylko żołnierzy; cudzą trzeba pokonać
    const min = Math.max(moja || z ? 1 : (op.wojownicy ?? 0), eskorta);
    return z_(moja ? 0 : op.ludzie, min, l.budowa === null ? this.s.kosztOdbudowy(o, l) : 0, (ilu) => (l.budowa ?? op.praca) / (Math.max(1, op.ludzie + ilu) * this.tempoOdbudowy(o.gracz, o)));
  }
  private tempoOdbudowy(g: number, o: Osada): number { return (o.kierunek === 'rzemioslo' ? SZYBCIEJ_RZEMIOSLO : 1) * (this.ma(g, 'smola') ? SZYBCIEJ_ZE_SMOLA : 1); }

  // ───────── Rozkazy ─────────
  czemuNie(g: number, r: RozkazTerenu): string | null {
    const { s } = this;
    if (r.typ === 'posel' || r.typ === 'popros' || r.typ === 'zlup') return s.ludy.czemuNie(g, r);
    if (r.typ === 'zawroc') { const q = this.oddzialy.find((p) => p.id === r.oddzial); return !q || q.gracz !== g ? 'To nie są Twoi ludzie' : q.faza === 'powrot' ? 'Już wracają' : null; }
    if (r.typ === 'dalej') {
      const q = this.oddzialy.find((p) => p.id === r.oddzial), cel = s.osady.find((p) => p.id === r.cel);
      if (!q || q.gracz !== g || q.faza !== 'oboz') return 'To wojsko nie czeka na rozkaz';
      if (!cel || cel.gracz === g) return 'To nie jest osada rywala';
      return this.zObozu(q, cel).length ? null : 'Nie da się tam dojść';
    }
    if (r.typ === 'wycofaj' || r.typ === 'odeslij') {
      const l = this.lokacja(r.lokacja);
      if (l?.zaloga?.gracz !== g) return 'Nie ma tu Twojej załogi';
      return r.typ === 'odeslij' && ile(l.zaloga.wojsko) <= this.straz(l) ? 'Została już tylko najmniejsza straż' : null;
    }
    const o = s.osady.find((q) => q.id === r.osada);
    if (!o || o.gracz !== g) return 'To nie jest Twoja osada';
    if (r.typ === 'atakuj' || r.typ === 'wesprzyj') {
      const cel = s.osady.find((q) => q.id === r.cel), swoja = r.typ === 'wesprzyj';
      if (!cel || cel === o) return 'Nie ma takiej osady';
      if (swoja !== (cel.gracz === g)) return swoja ? 'To osada rywala' : 'To Twoja osada';
      if (!Number.isFinite(s.daleko(o, cel.x, cel.z + 8))) return 'Nie da się tam dojść';
      return this.brakWojska(o, r.wojsko, 1);
    }
    const l = this.lokacja(r.lokacja);
    if (!l) return 'Nie ma takiego miejsca';
    const op = opis(l), z = l.zaloga;
    if (r.typ === 'zbadaj') {
      if (op.rodzaj !== 'znalezisko') return 'Tu nie ma czego szukać';
      if (l.pusta) return 'Nic tu już nie zostało';
    } else if (r.typ === 'poluj') {
      if (op.rodzaj !== 'stado') return 'Tu nie ma na co polować';
      if (l.budowa !== null) return 'Oswojonych zwierząt się nie poluje';
      if (!l.sztuk) return 'Stado wybito do ostatniej sztuki';
    } else if (r.typ === 'bij') {
      if ((op.rodzaj !== 'legowisko' && op.rodzaj !== 'lud') || l.pusta) return 'Tu nie ma z kim walczyć';
      if (z?.gracz === g) return 'Płacą Ci już hołd';
    } else {
      if (!(op.skarb || op.moc || l.typ === 'straznica' || (op.rodzaj === 'lud' && z?.gracz === g))) return op.rodzaj === 'stado' ? 'Tych zwierząt nie da się oswoić' : 'Tego miejsca się nie obsadza';
      if (z?.gracz === g && !ile(r.wojsko)) return 'Twoja załoga już tu stoi';
      if (op.rodzaj === 'stado' && l.budowa === null) {
        if (o.kierunek !== OSWAJA) return `Oswajać potrafią tylko w osadzie o kierunku ${KIERUNKI[OSWAJA].nazwa}`;
        if (l.sztuk < 2) return 'Za mało zwierząt, żeby je oswoić';
      }
    }
    if (this.idzie(g, l.id)) return 'Twoi ludzie już się tym zajmują';
    const pilne = this.pilnowane(g, l);
    if (pilne && r.typ !== 'bij' && !(l.typ === 'straznica' && z && z.gracz !== g)) return pilne;
    const p = this.potrzeba(o, l, r.typ, 'wojsko' in r ? r.wojsko : {});
    if (!Number.isFinite(p.eskorta)) return 'Nie da się tam dojść';
    if (p.ludzie && o.ludzie - p.ludzie < NAJMNIEJ_LUDZI) return `Za mało ludzi: pójdzie ${p.ludzie}, a ${NAJMNIEJ_LUDZI} musi zostać`;
    const brakWojska = this.brakWojska(o, p.wojsko, p.min, p.eskorta >= p.min && p.eskorta > 0);
    if (brakWojska) return brakWojska;
    const brak = p.material - s.gracze[g].material;
    return brak > 0 ? `Brakuje materiałów: ${Math.ceil(brak)}` : null;
  }
  /** Czy z tej osady da się wysłać poselstwo; o tym, czy lud je przyjmie, decydują `ludy.ts`. */
  czemuNiePosel(g: number, o: Osada, l: Lokacja): string | null {
    if (this.oddzialy.some((q) => q.gracz === g && q.miejsce === l.id && q.cel === 'posel' && q.faza !== 'powrot')) return 'Twoje poselstwo jest już w drodze';
    const p = this.potrzeba(o, l, 'posel');
    if (!Number.isFinite(p.eskorta)) return 'Nie da się tam dojść';
    return o.ludzie - p.ludzie < NAJMNIEJ_LUDZI ? `Za mało ludzi: pójdzie ${p.ludzie}, a ${NAJMNIEJ_LUDZI} musi zostać` : null;
  }
  private brakWojska(o: Osada, w: Wojsko, min: number, daleko = false): string | null {
    if (min > ile(w) && !ile(o.wojsko)) return `Nie ma tu wojska${min > 1 ? `, a potrzeba ${min} żołnierzy` : ''}`;
    if (min > ile(w) && min === 1) return 'Wybierz, kto ma iść';
    if (min > ile(w)) return `${daleko ? 'Daleko' : 'Za mało wojska'}: potrzeba ${min} żołnierzy, ${ile(w) < ile(o.wojsko) ? `idzie ${ile(w)}` : `w osadzie jest ${ile(o.wojsko)}`}`;
    return zawiera(o.wojsko, w) ? null : 'Nie ma tylu żołnierzy w osadzie';
  }

  /** Wykonuje rozkaz, który przeszedł już przez `czemuNie`. */
  wykonaj(g: number, r: RozkazTerenu): void {
    const { s } = this;
    if (r.typ === 'posel' || r.typ === 'popros' || r.typ === 'zlup') { s.ludy.wykonaj(g, r); return; }
    if (r.typ === 'zawroc') { const q = this.oddzialy.find((p) => p.id === r.oddzial)!; q.lup = q.towar ?? { material: q.wiezie || undefined }; q.wiezie = 0; q.towar = undefined; this.zawroc(q); return; }
    if (r.typ === 'dalej') {
      const q = this.oddzialy.find((p) => p.id === r.oddzial)!, cel = s.osada(r.cel), droga = this.zObozu(q, cel);
      Object.assign(q, { miejsce: cel.id, droga, dlugosc: dlugosc(droga), przeszla: 0, faza: 'tam', praca: 0, zPola: true });
      s.zdarzenia.push({ typ: 'wojna', co: 'idzie', kto: g, na: cel.gracz, miejsce: cel.id, oddzial: q.id });
      return;
    }
    if (r.typ === 'wycofaj') { this.doDomu(this.lokacja(r.lokacja)!); this.przelicz(); return; }
    if (r.typ === 'odeslij') {
      const l = this.lokacja(r.lokacja)!, z = l.zaloga!, zostaje = wez(z.wojsko, this.straz(l)), wojsko = { ...z.wojsko };
      odejmij(wojsko, zostaje); z.wojsko = zostaje;
      this.dodaj({ gracz: g, osada: z.osada, miejsce: l.id, cel: 'zajmij', wojsko, droga: [...z.droga].reverse(), faza: 'powrot' });
      return;
    }
    const o = s.osada(r.osada);
    if (r.typ === 'atakuj' || r.typ === 'wesprzyj') {
      const cel = s.osada(r.cel);
      const q = this.wyslij(o, r.typ, cel.id, { ludzie: 0, wojsko: r.wojsko, material: 0, praca: 0 }, r.typ === 'atakuj' ? s.podMury(s.doOsady(o, cel), cel) : s.doOsady(o, cel));
      if (r.typ === 'atakuj') s.zdarzenia.push({ typ: 'wojna', co: 'idzie', kto: g, na: cel.gracz, miejsce: cel.id, oddzial: q.id });
      return;
    }
    const l = this.lokacja(r.lokacja)!, p = this.potrzeba(o, l, r.typ, 'wojsko' in r ? r.wojsko : {});
    const q = this.wyslij(o, r.typ, l.id, p, this.doMiejsca(o, l));
    s.gracze[g].material -= p.material;
    this.zglos('wyruszyli', g, l);
    if (r.typ === 'bij') s.ludy.napasc(g, l);
    if (l.zaloga && l.zaloga.gracz !== g) s.zdarzenia.push({ typ: 'wojna', co: 'idzie', kto: g, na: l.zaloga.gracz, miejsce: l.id, oddzial: q.id });
  }
  /** Droga do lokacji; u ludu kończy się przed bramą. */
  doMiejsca(o: Osada, l: Lokacja): Punkt[] {
    const droga = this.s.drogaZ(o, l.x, l.z), i = opis(l).rodzaj === 'lud' ? droga.findIndex((p) => odl(p, l) <= opis(l).r + 2) : -1;
    return i < 0 ? droga : droga.slice(0, Math.max(2, i + 1));
  }
  /** Droga z obozu na zgliszczach pod mury następnej osady. */
  private zObozu(q: Oddzial, cel: Osada): Punkt[] {
    const p = naDrodze(q.droga, q.dlugosc), droga = this.s.teren.droga(this.s.dojscia(cel), p.x, p.z).reverse();
    return droga.length ? this.s.podMury(droga, cel) : [];
  }
  /** Zwycięzcy zostają na zgliszczach i zabierają łup; kto nie dostanie rozkazu, wraca sam. */
  obozuj(zwyciezcy: Oddzial[], lup: Lup): void {
    zwyciezcy.forEach((q, i) => {
      if (!i) q.lup = { material: (q.lup.material ?? 0) + (lup.material ?? 0), zywnosc: (q.lup.zywnosc ?? 0) + (lup.zywnosc ?? 0), ludzie: (q.lup.ludzie ?? 0) + (lup.ludzie ?? 0) };
      // Sojusznicy zrobili swoje i wracają, własne wojsko czeka
      if (!this.s.ludy.lud(q.osada) && this.s.osady.some((o) => o.gracz !== q.gracz)) { q.faza = 'oboz'; q.praca = OBOZ; q.przeszla = q.dlugosc; } else this.zawroc(q);
    });
  }
  wyslijPosla(o: Osada, l: Lokacja, sprawa: Sprawa, towar: Lup): void {
    Object.assign(this.wyslij(o, 'posel', l.id, this.potrzeba(o, l, 'posel'), this.doMiejsca(o, l)), { sprawa, towar: { ...towar } });
    this.zglos('wyruszyli', o.gracz, l);
  }
  private wyslij(o: Osada, cel: Cel, miejsce: number, p: { ludzie: number; wojsko: Wojsko; material: number; praca: number }, droga: Punkt[]): Oddzial {
    o.ludzie -= p.ludzie; odejmij(o.wojsko, p.wojsko);
    return this.dodaj({ gracz: o.gracz, osada: o.id, miejsce, cel, ludzie: p.ludzie, wojsko: { ...p.wojsko }, droga, faza: 'tam', praca: p.praca, wiezie: p.material });
  }
  /** Wspólne dla wypraw graczy i bossów. */
  dodaj(q: Pick<Oddzial, 'gracz' | 'osada' | 'miejsce' | 'cel' | 'wojsko' | 'droga'> & Partial<Oddzial>): Oddzial {
    const nowy: Oddzial = { id: this.nowyId(), ludzie: 0, dlugosc: dlugosc(q.droga), przeszla: 0, faza: 'tam', praca: 0, wiezie: 0, lup: {}, moc: 1, ...q };
    this.oddzialy.push(nowy);
    return nowy;
  }
  private zglos(co: ZdarzenieTerenu['co'], gracz: number, l: Lokacja, reszta: Partial<ZdarzenieTerenu> = {}): void { this.s.zdarzenia.push({ typ: 'teren', co, gracz, lokacja: l.id, ...reszta }); }

  // ───────── Upływ czasu ─────────
  krok(): void {
    for (const q of [...this.oddzialy]) {
      if (q.faza === 'walka' || !this.oddzialy.includes(q)) continue;
      if (q.faza === 'oboz') { if ((q.praca -= TIK) <= 0) this.zawroc(q); continue; }
      if (q.faza === 'praca') { if ((q.praca -= TIK) <= 0) { if (q.cel === 'podkop') this.podkopane(q); else if (q.cel === 'mgla') { this.s.ludy.zaslon(q); this.zawroc(q); } else this.zrobione(q, this.lokacja(q.miejsce)!); } continue; }
      if (q.faza !== 'czeka') {
        q.przeszla += this.predkosc(q.gracz) * TIK;
        if (q.przeszla < q.dlugosc) continue;
      }
      if (q.faza === 'powrot') this.wDomu(q);
      else this.naMiejscu(q);
    }
    for (const l of this.lokacje) {
      if (l.zaloga && l.budowa) {
        l.budowa = Math.max(0, l.budowa - (l.zaloga.ludzie + ile(l.zaloga.wojsko)) * this.tempoOdbudowy(l.zaloga.gracz, this.s.osada(l.zaloga.osada)) * TIK);
        if (!l.budowa) { this.przelicz(); this.zglos('odbudowali', l.zaloga.gracz, l); }
      }
      if (l.budowa === null && l.sztuk >= 2 && l.sztuk < STADO && (l.odrodzi -= TIK) <= 0) { l.odrodzi = ODRADZA; l.sztuk++; }
    }
  }
  /** Oddział doszedł do celu albo czeka tam na swoją kolej. */
  private naMiejscu(q: Oddzial): void {
    const { wojna } = this.s;
    if (q.cel === 'atakuj' || q.cel === 'wesprzyj' || q.cel === 'podkop' || q.cel === 'mgla') {
      if (!this.s.osady.some((o) => o.id === q.miejsce)) this.zawroc(q);
      else if (q.cel === 'podkop' || q.cel === 'mgla') q.faza = 'praca';
      else if (q.cel === 'atakuj') wojna.zacznij(q);
      else if (wojna.zagrozona(q.miejsce)) q.faza = 'czeka';
      else this.zawroc(q);
      return;
    }
    const l = this.lokacja(q.miejsce);
    if (!l || ((q.cel === 'bij' || q.cel === 'zajmij') && l.pusta)) { if (l) this.zglos('spoznieni', q.gracz, l); this.zawroc(q); return; }
    if (q.cel === 'bij' && l.zaloga?.gracz === q.gracz) this.obsadz(q, l);
    else if (q.cel === 'bij' || (q.cel === 'zajmij' && l.zaloga && l.zaloga.gracz !== q.gracz)) wojna.zacznij(q);
    else if (q.cel === 'zajmij') this.obsadz(q, l);
    else q.faza = 'praca';
  }
  /** Gwarkowie skończyli kopać: mur nad podkopem się zapada. */
  private podkopane(q: Oddzial): void {
    const o = this.s.osady.find((p) => p.id === q.miejsce);
    if (o?.murZycie) {
      o.murZycie = Math.max(0, o.murZycie - this.s.zycieMuru(o) * PODKOP.mur); this.s.wersja++;
      this.s.zdarzenia.push({ typ: 'wojna', co: 'podkopany', kto: q.gracz, na: o.gracz, miejsce: o.id });
    }
    this.zawroc(q);
  }
  /** Koniec szukania albo polowania: ludzie zabierają, co znaleźli, i wracają. */
  private zrobione(q: Oddzial, l: Lokacja): void {
    if (q.cel === 'posel') this.s.ludy.przyjmij(q, l);
    else if (q.cel === 'zbadaj' && !l.pusta) {
      l.pusta = true; q.lup = { ...l.lup };
      if (l.typ === 'zbrojownia') { dodaj(q.wojsko, { wojownik: q.ludzie }); q.ludzie = 0; }
      this.zglos('znalezli', q.gracz, l, { lup: q.lup });
    } else if (q.cel === 'poluj' && l.sztuk && l.budowa === null) {
      l.sztuk--; l.odrodzi = ODRADZA; q.lup = { zywnosc: ZE_ZWIERZECIA };
      this.zglos('upolowali', q.gracz, l, { lup: q.lup });
    } else this.zglos('spoznieni', q.gracz, l);
    this.s.wersja++;
    this.zawroc(q);
  }
  /** Załoga zostaje na miejscu. Jeśli wcześniej trzymał je rywal, jego wojsko już poległo, a robotnicy wracają do siebie. */
  obsadz(q: Oddzial, l: Lokacja): void {
    const z = l.zaloga, g = this.s.gracze[q.gracz];
    this.usun(q);
    if (z?.gracz === q.gracz) { z.ludzie += q.ludzie; dodaj(z.wojsko, q.wojsko); }
    else {
      if (z) { this.doDomu(l, {}, false); this.s.ludy.przejety(l, q.gracz); }
      l.zaloga = { gracz: q.gracz, osada: q.osada, ludzie: q.ludzie, wojsko: q.wojsko, droga: q.droga };
      if (l.budowa === null) l.budowa = opis(l).praca; else g.material += q.wiezie;
      this.zglos('zajeli', q.gracz, l);
      if (l.budzi) { l.budzi = false; this.s.wojna.zbudz(q.gracz, l); }
    }
    this.przelicz();
  }
  usun(q: Oddzial): void { const i = this.oddzialy.indexOf(q); if (i >= 0) this.oddzialy.splice(i, 1); }
  zawroc(q: Oddzial): void {
    // Boss nie ma dokąd wracać: rozpływa się we mgle
    if (q.gracz === MGLA || (!q.ludzie && !ile(q.wojsko))) { this.usun(q); return; }
    // Kto szedł prosto spod innej osady, ten musi dopiero znaleźć drogę do domu
    if (q.zPola) {
      const p = naDrodze(q.droga, q.faza === 'tam' ? q.przeszla : q.dlugosc), droga = this.s.teren.droga(this.s.dojscia(this.s.osada(q.osada)), p.x, p.z).reverse();
      Object.assign(q, { droga, dlugosc: dlugosc(droga), przeszla: 0, faza: 'powrot', zPola: false });
      return;
    }
    if (q.faza === 'tam') q.przeszla = Math.max(0, q.dlugosc - q.przeszla); else q.przeszla = 0;
    q.droga = [...q.droga].reverse(); q.faza = 'powrot';
  }
  /** Załoga zabiera łup i wraca; miejsce zostaje puste. */
  wycofajZ(l: Lokacja, lup: Lup): void { this.doDomu(l, lup); this.przelicz(); }
  /** Odsyła załogę do jej osady. */
  private doDomu(l: Lokacja, lup: Lup = {}, wolni = true): void {
    const z = l.zaloga!;
    l.zaloga = null;
    if (wolni) this.s.ludy.uwolnij(l);
    if (z.ludzie || ile(z.wojsko)) this.dodaj({ gracz: z.gracz, osada: z.osada, miejsce: l.id, cel: 'zajmij', ludzie: z.ludzie, wojsko: z.wojsko, droga: [...z.droga].reverse(), faza: 'powrot', lup: { ...lup } });
  }
  private wDomu(q: Oddzial): void {
    const g = this.s.gracze[q.gracz], l = this.lokacja(q.miejsce), lud = this.s.ludy.lud(q.osada), o = lud ? this.s.osadyGracza(q.gracz)[0] : this.s.osada(q.osada);
    this.usun(q);
    // Wojsko ludu zostaje u siebie, a łup oddaje sojusznikowi
    if (lud) { if (this.s.ludy.wolny(lud)) dodaj(lud.miejsce.bestie, q.wojsko); } else dodaj(o.wojsko, q.wojsko);
    if (o) o.ludzie += q.ludzie + (q.lup.ludzie ?? 0);
    g.zywnosc += q.lup.zywnosc ?? 0; g.material += q.lup.material ?? 0;
    if (l && (q.lup.zywnosc || q.lup.material || q.lup.ludzie)) this.zglos('wrocili', q.gracz, l, { lup: q.lup });
  }
  /** Osada przestała istnieć: jej ludzie poza nią wracają do najbliższej innej, a bez niej idą w rozsypkę. */
  bezDomu(o: Osada, nowa: Osada | null): void {
    for (const l of this.lokacje) if (l.zaloga?.osada === o.id) {
      if (!nowa) { l.zaloga = null; this.s.ludy.uwolnij(l); continue; }
      l.zaloga.osada = nowa.id; l.zaloga.droga = this.s.teren.droga(this.s.dojscia(nowa), l.x, l.z);
    }
    for (const q of [...this.oddzialy]) if (q.osada === o.id && q.gracz !== MGLA) {
      if (!nowa) { this.usun(q); continue; }
      q.osada = nowa.id;
      if (q.faza !== 'powrot') { q.zPola = true; continue; }
      const { x, z } = naDrodze(q.droga, q.przeszla), droga = this.s.teren.droga(this.s.dojscia(nowa), x, z).reverse();
      Object.assign(q, { droga, dlugosc: dlugosc(droga), przeszla: 0 });
    }
    this.przelicz();
  }
  /** Po każdej zmianie załóg: kto ma jakie skarby i moce i dokąd jeżdżą wozy. */
  przelicz(): void {
    this.skarby = this.s.gracze.map((g) => new Set(this.lokacje.flatMap((l) => { const { skarb, moc } = opis(l), k = skarb ?? moc; return k && l.zaloga?.gracz === g.id && l.budowa === 0 ? [k] : []; })));
    this.s.wersja++;
    for (const g of this.s.gracze) this.s.wytyczSzlaki(g.id);
  }
}
