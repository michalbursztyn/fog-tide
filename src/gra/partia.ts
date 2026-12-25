// Partia to mapa i lista rozkazów. Zasady nie losują, więc te same rozkazy w tych samych chwilach zawsze dają tę
// samą grę. Dzięki temu zapis waży kilkanaście kilobajtów, powtórka jest za darmo, a w sieci lecą tylko rozkazy.
import { hash } from '../mapa/szum';
import { Bot, RYWALE, type Plan } from './bot';
import { Stan, type Rozkaz } from './stan';
import type { Teren } from './teren';
import { BUDYNKI, JEDNOSTKI, KIERUNKI, ODNOGI, OFERTY, ULEPSZENIA } from './zasady';

/** Rozkaz w dzienniku: przed którym tikiem, czyj i jaki. */
export type Wpis = [tik: number, gracz: number, rozkaz: Rozkaz];
/** Za kogo gra bot, od którego tiku i na jakim poziomie. */
export interface Zastepca { gracz: number; od: number; trudnosc: number }
export interface Zapis {
  /** Z jakich zasad pochodzi: po zmianie zasad te same rozkazy dałyby inną grę. */
  wersja: string;
  id: string; mapa: number; ja: number; bot: Zastepca | null; tiki: number; rozkazy: Wpis[];
  /** Czas gry w sekundach i kto wygrał, żeby pokazać to w menu bez odtwarzania. */
  czas: number; wygral: number | null;
}
declare const __WERSJA__: string;
/** Odcisk kodu zasad i mapy, wstawiany przy budowaniu. Dwie strony mogą grać razem tylko z takim samym. */
export const WERSJA: string = typeof __WERSJA__ === 'string' ? __WERSJA__ : 'skrypt';

const PLANY: Plan['kierunki'][] = [['zywnosc', 'rzemioslo', 'szlaki'], ['rzemioslo', 'zywnosc', 'wojna'], ['wojna', 'zywnosc', 'rzemioslo'], ['szlaki', 'zywnosc', 'rzemioslo']];

export class Partia {
  readonly stan: Stan;
  /** Ile tików już minęło; rozkaz z tym numerem działa przed następnym. */
  tiki = 0;
  readonly rozkazy: Wpis[] = [];
  bot: Zastepca | null = null;
  private gracz: Bot | null = null;
  constructor(readonly id: string, readonly mapa: number, teren: Teren) { this.stan = new Stan(teren, ['Rywal', 'Rywal']); }

  /** Od tej chwili za gracza gra bot. Rywal gra tymi samymi rozkazami co człowiek; kierunki zależą od mapy, więc mecze się różnią. */
  wpuscBota(b: Zastepca): void {
    this.bot = b;
    this.gracz = new Bot(b.gracz, { styl: 'rozwoj', kierunki: PLANY[Math.floor(hash(this.mapa, 3, 9) * PLANY.length)], atakOd: RYWALE[b.trudnosc].atakOd });
    this.stan.gracze[b.gracz].zbiera = RYWALE[b.trudnosc].zbiera;
  }
  /** Wykonuje rozkaz od razu i zapisuje go w dzienniku albo zwraca powód odmowy. */
  rozkaz(g: number, r: Rozkaz): string | null {
    const zle = this.stan.rozkaz(g, r);
    if (!zle) this.rozkazy.push([this.tiki, g, r]);
    return zle;
  }
  krok(): void { this.gracz?.krok(this.stan); this.stan.krok(); this.tiki++; }

  zapis(ja: number): Zapis { return { wersja: WERSJA, id: this.id, mapa: this.mapa, ja, bot: this.bot, tiki: this.tiki, rozkazy: this.rozkazy, czas: this.stan.czas, wygral: this.stan.wygral }; }
}

/** Puszcza zapisaną partię od początku. Bot nie ma wpisów w dzienniku, bo za każdym razem robi dokładnie to samo. */
export class Powtorka {
  private i = 0;
  constructor(readonly p: Partia, readonly z: Zapis) {}
  get koniec(): boolean { return this.p.tiki >= this.z.tiki; }
  /** Rozkazy wydane przed następnym tikiem; bot wchodzi do gry w tym samym miejscu co wtedy. */
  private rozkazy(): void {
    const { p, z } = this;
    if (z.bot && !p.bot && p.tiki >= z.bot.od) p.wpuscBota(z.bot);
    for (; this.i < z.rozkazy.length && z.rozkazy[this.i][0] <= p.tiki; this.i++) p.rozkaz(z.rozkazy[this.i][1], z.rozkazy[this.i][2]);
  }
  /** Jeden tik; `false`, gdy zapis się skończył. */
  tik(): boolean { this.rozkazy(); if (this.koniec) return false; this.p.krok(); if (this.koniec) this.rozkazy(); return true; }
}

/** Skrót wszystkiego, co składa się na stan gry. Dwie strony porównują go co jakiś czas, żeby wiedzieć, że grają w to samo. */
export function odcisk(s: Stan): number {
  const t = JSON.stringify([s.czas, s.wygral, s.poddaje, s.gracze, s.osady, s.budynki, s.posadzone, s.wyprawy, s.szlaki, s.zgliszcza, s.kraina.lokacje, s.kraina.oddzialy, s.wojna.pole.roty, s.wojna.bitwy, s.trofea.lista, s.ludy.lista, s.mgla.poznane.map((q) => q.size), s.gracze.map((g) => s.mgla.czesc(g.id))]);
  let h = 2166136261;
  for (let i = 0; i < t.length; i++) h = Math.imul(h ^ t.charCodeAt(i), 16777619);
  return h >>> 0;
}

const LICZBY = ['osada', 'budynek', 'lokacja', 'cel', 'oddzial', 'naRote', 'naOsade', 'naBudynek', 'ilu', 'trofeum'], TYPY = ['przynies', 'oferta', 'buduj', 'ulepsz', 'kop', 'handluj', 'poddaj', 'przyjmij', 'osadnicy', 'szkol', 'umocnij', 'wstrzymaj', 'rozbierz', 'przerob', 'przerwij', 'zbadaj', 'poluj', 'zajmij', 'wycofaj', 'zawroc', 'posel', 'popros', 'zlup', 'marsz', 'stoj', 'dodomu', 'podziel', 'polacz', 'zbiorka'];
/** Z większą liczbą oddziałów w jednym rozkazie nikt nie gra, a z sieci może przyjść wszystko. */
const ROT = 200;
/** Czy to, co przyszło z sieci, wygląda jak rozkaz. Czy wolno go wykonać, rozstrzygają potem zasady. */
export function toRozkaz(v: unknown): v is Rozkaz {
  if (!v || typeof v !== 'object') return false;
  const r = v as Record<string, unknown>, ma = (k: string, spis: object) => r[k] === undefined || (typeof r[k] === 'string' && Object.hasOwn(spis, r[k]));
  if (!TYPY.includes(r.typ as string) || !ma('rodzaj', BUDYNKI) || !ma('jednostka', JEDNOSTKI) || !ma('kierunek', KIERUNKI) || !ma('odnoga', ODNOGI) || !ma('na', ULEPSZENIA) || !ma('ktora', OFERTY)) return false;
  if (r.typ === 'oferta' && r.ktora === undefined) return false;
  if (r.typ === 'przerob' && r.na === undefined) return false;
  if (LICZBY.some((k) => r[k] !== undefined && !Number.isInteger(r[k])) || ['x', 'z', 'obrot', 'kat', 'szer'].some((k) => r[k] !== undefined && !Number.isFinite(r[k]))) return false;
  if (r.typ === 'buduj' && (r.rodzaj === undefined || !['x', 'z', 'obrot'].every((k) => Number.isFinite(r[k])))) return false;
  if (r.typ === 'osadnicy' && !['x', 'z'].every((k) => Number.isFinite(r[k]))) return false;
  if (r.typ === 'szkol' && r.jednostka === undefined) return false;
  if (r.typ === 'marsz' && !['x', 'z', 'kat', 'szer'].every((k) => Number.isFinite(r[k]))) return false;
  if (['przynies', 'zajmij', 'marsz', 'stoj', 'dodomu', 'podziel', 'polacz'].includes(r.typ as string)) return Array.isArray(r.roty) && r.roty.length <= ROT && r.roty.every(Number.isInteger);
  return true;
}
