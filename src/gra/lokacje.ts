// Wszystko, co dzieje się poza osadami: znaleziska, ruiny, stada i ludzie, którzy po nie idą.
// Limitu lokacji nie ma. Hamulcem są ludzie: załoga dalej mieszka i je w swojej osadzie, ale w niej nie pracuje.
import { cos, hypot, sin } from '../mapa/liczby';
import { BOR, KOSCI, LEGI, N, POLANA, POPIEL, TOPIEL, TURNIE, WRZOS, type Punkt } from '../mapa/swiat';
import { LUD, type RozkazLudu, type Sprawa } from './ludy';
import { odObrysu, type Obrys } from './obrys';
import { doSzturmu } from './palisada';
import type { Rota } from './pole';
import type { Osada, Stan } from './stan';
import { dlugosc, naDrodze, type Teren } from './teren';
import { dodaj, ile, rodzaje, type Wojsko } from './walka';
import {
  BOSS, BRAMA_SZYBCIEJ, JEDNOSTEK, KIERUNKI, LEGOWISKA, LOKACJE, LOWCOW, LUDY, MACHINY, NAJMNIEJ_LUDZI, OBRONA_STRAZNICY, ODRADZA, OSWAJA, PODCHODY, POSLOW, PREDKOSC, ROZMOWA, STADO, SZYBCIEJ_KONNO, SZYBCIEJ_RZEMIOSLO, SZYBCIEJ_ZE_SMOLA, TIK,
  WIDZI, WIDZI_WYZEJ, WIELKIE, ZE_ZWIERZECIA, type Bestia, type Lup, type Moc, type OpisLokacji, type Oswojona, type Skarb, type TypLokacji, type TypLudu,
} from './zasady';

/** Bossy z mgły nie należą do żadnego gracza. */
export const MGLA = -1;
/** Kto trzyma to miejsce. Żołnierze stoją obok na własnych nogach: to oddziały, które mają je w polu `straz`. */
export interface Zaloga { gracz: number; /** Osada, w której mieszkają robotnicy. */ osada: number; ludzie: number; /** Droga z osady aż tutaj. */ droga: Punkt[] }
export interface Lokacja extends Punkt {
  id: number; typ: TypLokacji; biom: number; poziom: number;
  /** Znalezisko, z którego ktoś już wszystko zabrał. */
  pusta: boolean;
  /** Ile pracy zostało do odbudowy; null, gdy nikt nie zaczął, 0, gdy działa. */
  budowa: number | null;
  zaloga: Zaloga | null;
  /** Stado: ile zwierząt zostało i za ile sekund przybędzie następne. */
  sztuk: number; odrodzi: number;
  /** Bestie na początek partii, zanim staną na mapie jako oddział, i to, co leży w ich legowisku. */
  poczatek: Wojsko; lup: Lup;
  /** Wielkość legowiska: numer w `LEGOWISKA`. */
  wielkosc: number;
  /** Odbudowane źródło oddało już skarb, który można zawiesić w osadzie. */
  dala?: boolean;
  /** Kto zapłacił już za odbudowę miejsca, które stawiają sami żołnierze. */
  oplacil?: number;
  /** Wielkie miejsce: czy pierwsze zajęcie obudzi jeszcze bossa. Boss: ile sekund zbiera siły, zanim ruszy, i na kogo. */
  budzi: boolean; zbiera: number; naKogo: number;
}
/** Po co idą: `posel` niesie zapasy ludowi, `podkop` i `mgla` to pomoc sojusznych ludów, a `lup` to wóz ze zdobyczą albo ludzie, którzy po prostu wracają. */
export type Cel = 'zbadaj' | 'poluj' | 'zajmij' | 'posel' | 'podkop' | 'mgla' | 'lup';
/** Ludzie bez broni w drodze: badacze, łowcy, robotnicy, posłowie i wozy. Wojsko chodzi osobno, w `pole.ts`. */
export interface Oddzial {
  id: number; gracz: number; /** Skąd wyszli: osada albo lokacja ludu, który pomaga sojusznikowi. */ osada: number; /** Numer lokacji albo osady, do której idą. */ miejsce: number; cel: Cel;
  ludzie: number; /** Broń ze zbrojowni i ludy, które niosą mgłę albo kopią. */ wojsko: Wojsko; droga: Punkt[]; dlugosc: number; przeszla: number;
  /** `czeka`: robotnicy są na miejscu, ale nie doszła jeszcze straż. */
  faza: 'tam' | 'praca' | 'czeka' | 'powrot';
  /** Dom przepadł, gdy byli w drodze, więc droga powrotna prowadzi gdzie indziej. */
  zPola?: boolean;
  /** Raz już ich napadnięto: nie mają nic przy sobie, więc nikt ich nie goni. */
  sploszeni?: boolean;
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
  /** Odbudowa, oswojenie albo przejęcie. Z osady idą robotnicy, a pilnują wskazane oddziały; bez wskazania osada wyznacza tylu żołnierzy, ilu trzeba. */
  | { typ: 'zajmij'; osada: number; lokacja: number; roty: number[] }
  | { typ: 'wycofaj'; lokacja: number }
  | { typ: 'zawroc'; oddzial: number };
/** Czy rozkaz dotyczy ludzi poza osadą, a nie samej osady. */
export const poleceniePoza = (r: { typ: string }): r is RozkazTerenu => ['zbadaj', 'poluj', 'zajmij', 'wycofaj', 'zawroc', 'posel', 'popros', 'zlup'].includes(r.typ);
export interface ZdarzenieTerenu {
  typ: 'teren'; co: 'wyruszyli' | 'znalezli' | 'spoznieni' | 'upolowali' | 'zajeli' | 'odbudowali' | 'wrocili' | 'napad';
  gracz: number; lokacja: number; lup?: Lup; /** Komu odebrano to miejsce albo kto napadł na drodze. */ rywal?: number; /** Do której osady wrócili. */ dom?: number; gdzie?: Punkt;
}
/** Co trzeba wysłać, żeby wykonać rozkaz. */
export interface Potrzeba { ludzie: number; /** Tylu żołnierzy musi stanąć na miejscu. */ min: number; material: number; /** Sekundy marszu w jedną stronę. */ marsz: number; praca: number }

const odl = (a: Punkt, b: Punkt) => hypot(a.x - b.x, a.z - b.z);
export const opis = (l: Lokacja): OpisLokacji => LOKACJE[l.typ];
/** Promień polany dookoła: drzewa nie mogą zasłaniać budynku ani zwierząt. */
export const przeswit = (typ: TypLokacji): number => ({ stado: 7, znalezisko: LOKACJE[typ].r + 2, ruina: LOKACJE[typ].r + 2, legowisko: LOKACJE[typ].r + 4, wielkie: LOKACJE[typ].r + 3, lud: LOKACJE[typ].r + 3 })[LOKACJE[typ].rodzaj];
/** Środek wielkiego miejsca, czyli znak biomu; załoga stoi obok niego. */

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
export const GATUNEK: Partial<Record<TypLokacji, Bestia>> = { wilki: 'wilk', utopce: 'utopiec', ghule: 'ghul', leszy: 'leszy', gryf: 'gryf' };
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

  constructor(private readonly s: Stan, private readonly nowyId: () => number, miejsca: Miejsce[]) { this.lokacje = miejsca.map((m) => this.nowa(m)); }
  private nowa({ typ, x, z, wielkosc = 0 }: Miejsce): Lokacja {
    const { teren } = this.s, g = GATUNEK[typ], jama = LEGOWISKA[wielkosc];
    return {
      typ, x, z, id: this.nowyId(), biom: teren.swiat.biomAt(x, z), poziom: teren.poziom(x, z), pusta: false, budowa: null, zaloga: null,
      sztuk: LOKACJE[typ].rodzaj === 'stado' ? STADO : 0, odrodzi: ODRADZA,
      poczatek: g ? { [g]: jama.ile } : {}, lup: g ? { ...jama.lup } : { ...LOKACJE[typ].lup }, budzi: LOKACJE[typ].rodzaj === 'wielkie', zbiera: 0, naKogo: MGLA, wielkosc,
    };
  }
  /** Boss wychodzi z mgły: na razie stoi i zbiera siły, więc można do niego pójść. */
  boss(p: Punkt, naKogo: number): Lokacja {
    const l: Lokacja = { ...this.nowa({ typ: 'boss', ...p }), zbiera: BOSS.zbiera, naKogo, lup: { ...BOSS.lup } };
    this.lokacje.push(l); this.s.wersja++;
    return l;
  }

  // ───────── Odczyt ─────────
  lokacja(id: number): Lokacja | undefined { return this.lokacje.find((l) => l.id === id); }
  /** Czy gracz ma teraz ten skarb, czyli czy trzyma choć jedno działające źródło. */
  ma(g: number, skarb: Skarb | Moc): boolean { return this.skarby[g]?.has(skarb) ?? false; }
  /** Mieszkańcy tej osady, którzy są teraz poza nią, i broń, którą niosą ze zbrojowni. */
  poza(osada: number): { ludzie: number; wojownicy: number } {
    let ludzie = 0, wojownicy = 0;
    for (const q of this.oddzialy) if (q.osada === osada) { ludzie += q.ludzie; wojownicy += ile(q.wojsko); }
    for (const { zaloga: q } of this.lokacje) if (q?.osada === osada) ludzie += q.ludzie;
    return { ludzie, wojownicy };
  }
  /** Jak szybko idą ludzie bez broni. */
  predkosc(g: number): number { return PREDKOSC * (this.ma(g, 'konie') ? SZYBCIEJ_KONNO : 1) * (this.ma(g, 'brama') ? BRAMA_SZYBCIEJ : 1); }
  /** Gdzie jest teraz ta kolumna. */
  gdzie(q: { droga: Punkt[]; dlugosc: number; przeszla: number; faza?: Oddzial['faza'] }): Punkt { return naDrodze(q.droga, q.faza === 'praca' || q.faza === 'czeka' ? q.dlugosc : q.przeszla); }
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
  /** To samo dla prostokąta, na którym ma stanąć budynek. */
  zajetePod(q: Obrys): boolean { return this.lokacje.some((l) => odObrysu(q, l.x, l.z) < opis(l).r && !(l.pusta || (opis(l).rodzaj === 'stado' && !l.sztuk))); }
  /** Ludzie gracza, którzy idą do tego miejsca albo już w nim są. */
  idzie(g: number, miejsce: number): Oddzial | undefined { return this.oddzialy.find((q) => q.gracz === g && q.miejsce === miejsce && q.faza !== 'powrot'); }
  /** Czy to miejsce da się obsadzić. */
  doObsady(l: Lokacja): boolean { const op = opis(l); return !!(op.skarb || op.moc || l.typ === 'straznica'); }
  /** Żołnierze gracza wyznaczeni do pilnowania tego miejsca, także ci w drodze, a niżej tylko ci, którzy już przy nim stoją. */
  wyznaczeni(g: number, l: Lokacja): number { let n = 0; for (const q of this.s.wojna.pole.roty) if (q.gracz === g && q.straz === l.id) n += q.ludzie.length; return n; }
  naStrazy(g: number, l: Lokacja): number { let n = 0; for (const q of this.s.wojna.pole.roty) if (q.gracz === g && q.straz === l.id && odl(q, l) < opis(l).r + 9) n += q.ludzie.length; return n; }

  /** Ilu ludzi i co musi wyjść z osady; `min` to żołnierze, którzy muszą stanąć na miejscu. */
  potrzeba(o: Osada, l: Lokacja, co: Cel): Potrzeba {
    const op = opis(l), z = l.zaloga, droga = this.s.drogaZ(o, l.x, l.z), marsz = droga.length ? dlugosc(droga) / this.predkosc(o.gracz) : Infinity;
    if (co === 'poluj') return { ludzie: LOWCOW, min: 0, material: 0, marsz, praca: PODCHODY };
    if (co === 'zbadaj') return { ludzie: op.ludzie, min: 0, material: 0, marsz, praca: op.praca };
    if (co === 'posel') return { ludzie: POSLOW, min: 0, material: 0, marsz, praca: ROZMOWA };
    // Własnej załodze dosyła się tylko żołnierzy; cudzą trzeba pokonać
    const min = z ? 1 : (op.wojownicy ?? 0), ludzie = z?.gracz === o.gracz ? 0 : op.ludzie;
    return { ludzie, min, material: l.budowa === null ? this.s.kosztOdbudowy(o, l) : 0, marsz, praca: (l.budowa ?? op.praca) / (Math.max(1, op.ludzie + min) * this.tempoOdbudowy(o.gracz, o)) };
  }
  private tempoOdbudowy(g: number, o: Osada): number { return (o.kierunek === 'rzemioslo' ? SZYBCIEJ_RZEMIOSLO : 1) * (this.ma(g, 'smola') ? SZYBCIEJ_ZE_SMOLA : 1); }

  // ───────── Rozkazy ─────────
  czemuNie(g: number, r: RozkazTerenu): string | null {
    const { s } = this;
    if (r.typ === 'posel' || r.typ === 'popros' || r.typ === 'zlup') return s.ludy.czemuNie(g, r);
    if (r.typ === 'zawroc') { const q = this.oddzialy.find((p) => p.id === r.oddzial); return !q || q.gracz !== g ? 'To nie są Twoi ludzie' : q.faza === 'powrot' ? 'Już wracają' : null; }
    if (r.typ === 'wycofaj') return this.lokacja(r.lokacja)?.zaloga?.gracz === g ? null : 'Nie ma tu Twojej załogi';
    const o = s.osady.find((q) => q.id === r.osada);
    if (!o || o.gracz !== g) return 'To nie jest Twoja osada';
    const l = this.lokacja(r.lokacja);
    if (!l) return 'Nie ma takiego miejsca';
    if (!s.mgla.odkryl(g, l)) return 'Tego miejsca jeszcze nie odkryłeś';
    const op = opis(l), z = l.zaloga;
    if (r.typ === 'zbadaj') {
      if (op.rodzaj !== 'znalezisko') return 'Tu nie ma czego szukać';
      if (l.pusta) return 'Nic tu już nie zostało';
    } else if (r.typ === 'poluj') {
      if (op.rodzaj !== 'stado') return 'Tu nie ma na co polować';
      if (l.budowa !== null) return 'Oswojonych zwierząt się nie poluje';
      if (!l.sztuk) return 'Stado wybito do ostatniej sztuki';
    } else {
      if (!(this.doObsady(l) || (op.rodzaj === 'lud' && z))) return op.rodzaj === 'stado' ? 'Tych zwierząt nie da się oswoić' : 'Tego miejsca się nie obsadza';
      if (op.rodzaj === 'stado' && l.budowa === null) {
        if (o.kierunek !== OSWAJA) return `Oswajać potrafią tylko w osadzie o kierunku ${KIERUNKI[OSWAJA].nazwa}`;
        if (l.sztuk < 2) return 'Za mało zwierząt, żeby je oswoić';
      }
      // Własnej załodze i cudzemu miejscu potrzeba samych żołnierzy
      const roty = this.wskazani(g, r.roty), n = roty.reduce((q, p) => q + p.ludzie.length, 0);
      if (z) return n ? null : z.gracz === g ? 'Zaznacz oddział, który ma tu stanąć' : 'Pilnuje tego rywal: zaznacz oddział i zaatakuj';
      if (l.oplacil === g) return 'Twoi żołnierze już tam idą';
      const jest = n + this.wyznaczeni(g, l) + (r.roty.length ? 0 : ile(bezMachin(s.wojna.wojsko(o))));
      if ((op.wojownicy ?? 0) > jest) return `Musi tu stanąć ${op.wojownicy} żołnierzy, ${r.roty.length ? 'idzie' : 'w osadzie jest'} ${jest}`;
    }
    if (this.idzie(g, l.id)) return 'Twoi ludzie już się tym zajmują';
    const pilne = this.pilnowane(g, l);
    if (pilne) return pilne;
    const p = this.potrzeba(o, l, r.typ);
    if (!Number.isFinite(p.marsz)) return 'Nie da się tam dojść';
    if (p.ludzie && o.ludzie - p.ludzie < NAJMNIEJ_LUDZI) return `Za mało ludzi: pójdzie ${p.ludzie}, a ${NAJMNIEJ_LUDZI} musi zostać`;
    const brak = p.material - s.gracze[g].material;
    return brak > 0 ? `Brakuje materiałów: ${Math.ceil(brak)}` : null;
  }
  private wskazani(g: number, ids: number[]): Rota[] { return this.s.wojna.pole.roty.filter((q) => q.gracz === g && ids.includes(q.id)); }
  /** Czy z tej osady da się wysłać poselstwo; o tym, czy lud je przyjmie, decydują `ludy.ts`. */
  czemuNiePosel(g: number, o: Osada, l: Lokacja): string | null {
    if (this.oddzialy.some((q) => q.gracz === g && q.miejsce === l.id && q.cel === 'posel' && q.faza !== 'powrot')) return 'Twoje poselstwo jest już w drodze';
    const p = this.potrzeba(o, l, 'posel');
    if (!Number.isFinite(p.marsz)) return 'Nie da się tam dojść';
    return o.ludzie - p.ludzie < NAJMNIEJ_LUDZI ? `Za mało ludzi: pójdzie ${p.ludzie}, a ${NAJMNIEJ_LUDZI} musi zostać` : null;
  }

  /** Wykonuje rozkaz, który przeszedł już przez `czemuNie`. */
  wykonaj(g: number, r: RozkazTerenu): void {
    const { s } = this;
    if (r.typ === 'posel' || r.typ === 'popros' || r.typ === 'zlup') { s.ludy.wykonaj(g, r); return; }
    if (r.typ === 'zawroc') { const q = this.oddzialy.find((p) => p.id === r.oddzial)!; q.lup = q.towar ?? { material: q.wiezie || undefined }; q.wiezie = 0; q.towar = undefined; this.zawroc(q); return; }
    if (r.typ === 'wycofaj') { const l = this.lokacja(r.lokacja)!; s.wojna.doDomu(s.wojna.straz(l)); this.doDomu(l); this.przelicz(); return; }
    const o = s.osada(r.osada), l = this.lokacja(r.lokacja)!, p = this.potrzeba(o, l, r.typ);
    if (r.typ === 'zajmij') {
      const roty = this.wskazani(g, r.roty), brakuje = r.roty.length ? 0 : p.min - this.wyznaczeni(g, l);
      s.wojna.obsada(brakuje > 0 ? s.wojna.wydziel(o, brakuje) : roty, l);
      if (l.zaloga) return;
      if (!p.ludzie) { s.gracze[g].material -= p.material; l.oplacil = g; return; }
    }
    this.wyslij(o, r.typ, l.id, p, this.doMiejsca(o, l));
    s.gracze[g].material -= p.material;
    this.zglos('wyruszyli', g, l);
  }
  /** Droga do lokacji; u ludu kończy się przed bramą. */
  doMiejsca(o: Osada, l: Lokacja): Punkt[] {
    const droga = this.s.drogaZ(o, l.x, l.z), i = opis(l).rodzaj === 'lud' ? droga.findIndex((p) => odl(p, l) <= opis(l).r + 2) : -1;
    return i < 0 ? droga : droga.slice(0, Math.max(2, i + 1));
  }
  wyslijPosla(o: Osada, l: Lokacja, sprawa: Sprawa, towar: Lup): void {
    Object.assign(this.wyslij(o, 'posel', l.id, this.potrzeba(o, l, 'posel'), this.doMiejsca(o, l)), { sprawa, towar: { ...towar } });
    this.zglos('wyruszyli', o.gracz, l);
  }
  private wyslij(o: Osada, cel: Cel, miejsce: number, p: Potrzeba, droga: Punkt[]): Oddzial {
    o.ludzie -= p.ludzie;
    return this.dodaj({ gracz: o.gracz, osada: o.id, miejsce, cel, ludzie: p.ludzie, wojsko: {}, droga, praca: p.praca, wiezie: p.material });
  }
  dodaj(q: Pick<Oddzial, 'gracz' | 'osada' | 'miejsce' | 'cel' | 'wojsko' | 'droga'> & Partial<Oddzial>): Oddzial {
    const nowy: Oddzial = { id: this.nowyId(), ludzie: 0, dlugosc: dlugosc(q.droga), przeszla: 0, faza: 'tam', praca: 0, wiezie: 0, lup: {}, ...q };
    this.oddzialy.push(nowy);
    return nowy;
  }
  /** Łup zdobyty przez wojsko jedzie wozem do najbliższej osady zwycięzcy. Kto go dogoni, ten ma go dla siebie. */
  wozem(g: number, skad: Punkt, lup: Lup, miejsce = 0): void {
    const { s } = this, o = s.osadyGracza(g).map((q) => ({ q, k: s.daleko(q, skad.x, skad.z) })).filter((q) => Number.isFinite(q.k)).sort((a, b) => a.k - b.k)[0]?.q;
    if (!o || !(lup.material || lup.zywnosc || lup.ludzie)) return;
    this.dodaj({ gracz: g, osada: o.id, miejsce, cel: 'lup', wojsko: {}, droga: s.drogaOd(o, skad.x, skad.z).reverse(), faza: 'powrot', lup: { ...lup } });
  }
  private zglos(co: ZdarzenieTerenu['co'], gracz: number, l: Lokacja, reszta: Partial<ZdarzenieTerenu> = {}): void { this.s.zdarzenia.push({ typ: 'teren', co, gracz, lokacja: l.id, ...reszta }); }

  // ───────── Upływ czasu ─────────
  krok(): void {
    for (const q of [...this.oddzialy]) {
      if (!this.oddzialy.includes(q)) continue;
      if (q.faza === 'praca') { if ((q.praca -= TIK) <= 0) { if (q.cel === 'podkop') this.podkopane(q); else if (q.cel === 'mgla') { this.s.ludy.zaslon(q); this.zawroc(q); } else this.zrobione(q, this.lokacja(q.miejsce)!); } continue; }
      if (q.faza !== 'czeka') {
        q.przeszla += this.predkosc(q.gracz) * TIK;
        if (q.przeszla < q.dlugosc) continue;
      }
      if (q.faza === 'powrot') this.wDomu(q);
      else this.naMiejscu(q);
    }
    if (Math.round(this.s.czas / TIK) % 2) this.napady();
    for (const l of this.lokacje) {
      if (this.doObsady(l) || l.zaloga) this.czyje(l);
      if (l.zaloga && l.budowa) {
        l.budowa = Math.max(0, l.budowa - (l.zaloga.ludzie + this.naStrazy(l.zaloga.gracz, l)) * this.tempoOdbudowy(l.zaloga.gracz, this.s.osada(l.zaloga.osada)) * TIK);
        if (!l.budowa) { this.przelicz(); this.zglos('odbudowali', l.zaloga.gracz, l); this.s.trofea.zeZrodla(l, l.zaloga.gracz); }
      }
      if (l.budowa === null && l.sztuk >= 2 && l.sztuk < STADO && (l.odrodzi -= TIK) <= 0) { l.odrodzi = ODRADZA; l.sztuk++; }
    }
  }
  /** Miejsce należy do tego, kto przy nim stoi. Cudze przechodzi z rąk do rąk, gdy nie ma już kto go bronić. */
  private czyje(l: Lokacja): void {
    const { s } = this, z = l.zaloga, stoja = s.gracze.filter((g) => this.naStrazy(g.id, l));
    if (z) {
      const wrog = stoja.find((g) => g.id !== z.gracz);
      if (wrog && !stoja.some((g) => g.id === z.gracz)) { this.obsadz(wrog.id, l, 0); return; }
      // Bez robotników i bez żołnierzy nikt już tego nie pilnuje
      if (!z.ludzie && !s.wojna.straz(l).length) { this.doDomu(l); this.przelicz(); }
      return;
    }
    if (l.oplacil !== undefined && l.budowa === null && !s.wojna.pole.roty.some((q) => q.straz === l.id && q.gracz === l.oplacil)) { s.gracze[l.oplacil].material += opis(l).koszt ?? 0; l.oplacil = undefined; }
    if (stoja.length !== 1 || opis(l).rodzaj === 'lud') return;
    const g = stoja[0].id, op = opis(l);
    if (l.budowa !== null) { if (!op.ludzie || this.naStrazy(g, l)) this.obsadz(g, l, 0); return; }
    // Wielkie miejsca i strażnice odbudowują sami żołnierze
    if (!op.ludzie && l.oplacil === g && this.naStrazy(g, l) >= (op.wojownicy ?? 1)) this.obsadz(g, l, 0);
  }
  /** Żołnierze rywala łapią na drodze ludzi bez broni: łup i towar biorą sobie, a ludzie uciekają do domu. */
  private napady(): void {
    const { s } = this, roty = s.wojna.pole.roty.filter((q) => q.gracz >= 0 && !q.straz && q.faza !== 'walczy');
    const lapie = (g: number, p: Punkt) => roty.find((q) => q.gracz !== g && odl(q, p) < 8 && q.ludzie.some((u) => odl(u, p) < 3.2) && s.teren.prosto(q.ludzie[0].x, q.ludzie[0].z, p.x, p.z));
    for (const q of [...this.oddzialy]) {
      if (q.sploszeni || q.cel === 'podkop' || q.cel === 'mgla') continue;
      const p = this.gdzie(q), kto = lapie(q.gracz, p);
      if (!kto) continue;
      const lup: Lup = { material: (q.lup.material ?? 0) + (q.towar?.material ?? 0) + q.wiezie || undefined, zywnosc: (q.lup.zywnosc ?? 0) + (q.towar?.zywnosc ?? 0) || undefined };
      s.zdarzenia.push({ typ: 'teren', co: 'napad', gracz: q.gracz, lokacja: q.miejsce, lup, rywal: kto.gracz, gdzie: { x: p.x, z: p.z } });
      q.lup = {}; q.towar = undefined; q.wiezie = 0; q.sploszeni = true;
      this.wozem(kto.gracz, p, lup);
      if (q.faza !== 'powrot') this.zawroc(q); else if (!q.ludzie && !ile(q.wojsko)) this.usun(q);
    }
    for (const w of [...s.wyprawy]) {
      const p = this.gdzie(w), kto = lapie(w.gracz, p);
      if (!kto) continue;
      s.wyprawy.splice(s.wyprawy.indexOf(w), 1);
      const lup = { material: Math.round(w.wiezie * 0.5) };
      s.zdarzenia.push({ typ: 'teren', co: 'napad', gracz: w.gracz, lokacja: 0, lup, rywal: kto.gracz, gdzie: { x: p.x, z: p.z } });
      this.wozem(kto.gracz, p, lup);
      const dom = s.osady.find((o) => o.id === w.z) ?? s.osadyGracza(w.gracz)[0];
      if (dom) this.dodaj({ gracz: w.gracz, osada: dom.id, miejsce: 0, cel: 'lup', wojsko: {}, ludzie: w.ludzie, droga: s.drogaOd(dom, p.x, p.z).reverse(), faza: 'powrot', sploszeni: true });
    }
  }
  /** Oddział doszedł do celu albo czeka tam na swoją kolej. */
  private naMiejscu(q: Oddzial): void {
    const { s } = this;
    if (q.cel === 'podkop' || q.cel === 'mgla') { if (s.osady.some((o) => o.id === q.miejsce)) q.faza = 'praca'; else this.zawroc(q); return; }
    const l = this.lokacja(q.miejsce);
    if (q.cel !== 'zajmij') { q.faza = 'praca'; return; }
    // Ktoś był szybszy: robotnicy wracają z materiałami
    if (!l || l.pusta || (l.zaloga && l.zaloga.gracz !== q.gracz) || s.gracze.some((g) => g.id !== q.gracz && this.naStrazy(g.id, l))) { if (l) this.zglos('spoznieni', q.gracz, l); q.lup = { material: q.wiezie || undefined }; this.zawroc(q); return; }
    if (this.naStrazy(q.gracz, l) < (opis(l).wojownicy ?? 0)) { q.faza = 'czeka'; return; }
    this.usun(q);
    this.obsadz(q.gracz, l, q.ludzie, q.osada, q.wiezie);
  }
  /** Gwarkowie skończyli kopać: mur nad podkopem się zapada. */
  private podkopane(q: Oddzial): void {
    const o = this.s.osady.find((p) => p.id === q.miejsce);
    const w = o && this.s.murOsady(o);
    if (o && w) {
      const p = this.gdzie(q), odc = doSzturmu(w, p);
      if (odc.zycie > 0) this.s.wojna.zawal(o, odc);
      this.s.wersja++;
      this.s.zdarzenia.push({ typ: 'wojna', co: 'podkopany', kto: q.gracz, na: o.gracz, miejsce: o.id, gdzie: { x: odc.x, z: odc.z } });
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
  /** Miejsce przechodzi do gracza `g`. Robotnicy poprzedniego właściciela wracają do siebie. */
  obsadz(g: number, l: Lokacja, ludzie: number, osada?: number, wiezie = 0): void {
    const { s } = this, z = l.zaloga;
    if (z?.gracz === g) { z.ludzie += ludzie; s.gracze[g].material += wiezie; this.przelicz(); return; }
    const dom = osada ?? s.osadyGracza(g).map((o) => ({ o, k: s.daleko(o, l.x, l.z) })).sort((a, b) => a.k - b.k)[0]?.o.id;
    if (dom === undefined) return;
    if (z) { this.doDomu(l, {}, false); s.ludy.przejety(l, g); }
    l.zaloga = { gracz: g, osada: dom, ludzie, droga: s.drogaOd(s.osada(dom), l.x, l.z) };
    if (l.budowa === null) l.budowa = opis(l).praca; else s.gracze[g].material += wiezie;
    l.oplacil = undefined;
    this.zglos('zajeli', g, l, z ? { rywal: z.gracz } : {});
    if (l.budzi) { l.budzi = false; s.wojna.zbudz(g, l); }
    this.przelicz();
  }
  usun(q: Oddzial): void { const i = this.oddzialy.indexOf(q); if (i >= 0) this.oddzialy.splice(i, 1); }
  zawroc(q: Oddzial): void {
    if (!q.ludzie && !ile(q.wojsko)) { this.usun(q); return; }
    // Dom przepadł, gdy byli w drodze: muszą znaleźć drogę do następnego
    if (q.zPola) {
      const p = this.gdzie(q), droga = this.s.drogaOd(this.s.osada(q.osada), p.x, p.z).reverse();
      Object.assign(q, { droga, dlugosc: dlugosc(droga), przeszla: 0, faza: 'powrot', zPola: false });
      return;
    }
    if (q.faza === 'tam') q.przeszla = Math.max(0, q.dlugosc - q.przeszla); else q.przeszla = 0;
    q.droga = [...q.droga].reverse(); q.faza = 'powrot';
  }
  /** Załoga zabiera łup i wraca; miejsce zostaje puste. */
  wycofajZ(l: Lokacja, lup: Lup): void { this.s.wojna.doDomu(this.s.wojna.straz(l)); this.wozem(l.zaloga!.gracz, l, lup, l.id); this.doDomu(l); this.przelicz(); }
  /** Odsyła robotników do ich osady i zostawia miejsce puste. */
  private doDomu(l: Lokacja, lup: Lup = {}, wolni = true): void {
    const z = l.zaloga!;
    l.zaloga = null;
    if (wolni) this.s.ludy.uwolnij(l);
    if (z.ludzie) this.dodaj({ gracz: z.gracz, osada: z.osada, miejsce: l.id, cel: 'zajmij', ludzie: z.ludzie, wojsko: {}, droga: [...z.droga].reverse(), faza: 'powrot', lup: { ...lup } });
  }
  private wDomu(q: Oddzial): void {
    const { s } = this, g = s.gracze[q.gracz], l = this.lokacja(q.miejsce), lud = s.ludy.lud(q.osada), o = lud ? undefined : s.osady.find((p) => p.id === q.osada);
    this.usun(q);
    // Wojsko ludu zostaje u siebie
    if (lud) { if (s.ludy.wolny(lud)) for (const k of rodzaje(q.wojsko)) s.wojna.osiedl(q.wojsko[k]!, k, LUD, lud.miejsce); return; }
    if (o) { o.ludzie += q.ludzie + (q.lup.ludzie ?? 0); for (const k of rodzaje(q.wojsko)) s.wojna.wyszkoleni(o, k, q.wojsko[k]!); }
    g.zywnosc += q.lup.zywnosc ?? 0; g.material += q.lup.material ?? 0;
    if (q.lup.zywnosc || q.lup.material || q.lup.ludzie) s.zdarzenia.push({ typ: 'teren', co: 'wrocili', gracz: q.gracz, lokacja: l?.id ?? 0, lup: q.lup, dom: q.osada });
  }
  /** Osada przestała istnieć: jej ludzie poza nią wracają do najbliższej innej, a bez niej idą w rozsypkę. */
  bezDomu(o: Osada, nowa: Osada | null): void {
    for (const l of this.lokacje) if (l.zaloga?.osada === o.id) {
      if (!nowa) { l.zaloga = null; this.s.ludy.uwolnij(l); continue; }
      l.zaloga.osada = nowa.id; l.zaloga.droga = this.s.drogaOd(nowa, l.x, l.z);
    }
    for (const q of [...this.oddzialy]) if (q.osada === o.id) {
      if (!nowa) { this.usun(q); continue; }
      q.osada = nowa.id;
      if (q.faza !== 'powrot') { q.zPola = true; continue; }
      const { x, z } = naDrodze(q.droga, q.przeszla), droga = this.s.drogaOd(nowa, x, z).reverse();
      Object.assign(q, { droga, dlugosc: dlugosc(droga), przeszla: 0 });
    }
    if (nowa) for (const q of this.s.wojna.pole.roty) for (const u of q.ludzie) if (u.dom === o.id) u.dom = nowa.id;
    this.przelicz();
  }
  /** Po każdej zmianie załóg: kto ma jakie skarby i moce i dokąd jeżdżą wozy. */
  przelicz(): void {
    this.skarby = this.s.gracze.map((g) => new Set(this.lokacje.flatMap((l) => { const { skarb, moc } = opis(l), k = skarb ?? moc; return k && l.zaloga?.gracz === g.id && l.budowa === 0 ? [k] : []; })));
    for (const q of this.s.wojna.pole.roty) { const l = q.straz && q.gracz >= 0 ? this.lokacja(q.straz) : undefined; if (l) q.moc = l.typ === 'straznica' && l.budowa === 0 && l.zaloga?.gracz === q.gracz ? OBRONA_STRAZNICY : 1; }
    this.s.wersja++;
    for (const g of this.s.gracze) this.s.wytyczSzlaki(g.id);
  }
}
export const bezMachin = (w: Wojsko): Wojsko => { const out: Wojsko = {}; for (const k of JEDNOSTEK) if (!MACHINY.includes(k) && w[k]) out[k] = w[k]; return out; };
