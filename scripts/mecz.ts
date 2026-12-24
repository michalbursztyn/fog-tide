// Wspólne dla skryptów: mecz dwóch botów bez obrazu i jego wynik.
import { rozsyp } from '../src/mapa/rozsyp';
import { stworz } from '../src/mapa/swiat';
import { Bot, type Plan } from '../src/gra/bot';
import { Stan, type Zdarzenie } from '../src/gra/stan';
import { Teren } from '../src/gra/teren';
import { ile } from '../src/gra/walka';
import { BUDYNKI, LOKACJE, ODNOGI, POZIOMY_OSADY, type Kierunek, type Odnoga } from '../src/gra/zasady';

const K: Record<string, Kierunek> = { z: 'zywnosc', r: 'rzemioslo', w: 'wojna', s: 'szlaki' };
/** Zapis planu: styl i kierunki kolejnych osad, na przykład rozwoj:zrs; z minusem na końcu bot nie rusza lokacji, a z „x” nie rozmawia z ludami. Po plusie odnogi do porównań: rozwoj:zrs+rybacy. */
export const plan = (t: string): Plan => { const [styl, reszta] = t.split(':'), [k, ...q] = reszta.split('+'); return { odnogi: Object.fromEntries((q as Odnoga[]).map((o) => [ODNOGI[o].kierunek, o])), styl: styl as Plan['styl'], kierunki: [...k.replace(/[-x]/g, '')].map((c) => K[c]), teren: !k.endsWith('-'), ludy: !k.endsWith('x') }; };

const gotowe = new Map<number, { w: ReturnType<typeof stworz>; sztuki: ReturnType<typeof rozsyp>['sztuki'] }>();
/** Mapa liczy się raz, mecze na niej są osobne. */
export function nowyTeren(uklad: number): Teren {
  const m = gotowe.get(uklad) ?? gotowe.set(uklad, (() => { const w = stworz(uklad); return { w, sztuki: rozsyp(w, true).sztuki }; })()).get(uklad)!;
  return new Teren(m.w, m.sztuki);
}
export const nowyStan = (uklad: number): Stan => new Stan(nowyTeren(uklad), ['Zachód', 'Wschód']);
export interface Wynik { ludzi: number; zywnosc: number; material: number; punkty: number }

/** Rozgrywa mecz i zwraca wynik obu stron: ludzie, produkcja i wartość tego, co zbudowano, w jednej liczbie do porównań. */
export function rozegraj(s: Stan, plany: [Plan, Plan], minuty: number, naZdarzenie: (z: Zdarzenie) => void = () => {}, coKrok: () => void = () => {}): [Wynik, Wynik] {
  const boty = plany.map((p, g) => new Bot(g, p)), wydane = [0, 0];
  while (s.czas < minuty * 60 && s.wygral === null) {
    for (const b of boty) b.krok(s);
    s.krok();
    for (const z of s.zdarzenia.splice(0)) {
      if (z.typ === 'gotowe') { const b = s.budynek(z.budynek); if (!b) continue; wydane[s.osada(b.osada).gracz] += BUDYNKI[b.rodzaj].koszt; }
      if (z.typ === 'ulepszona') { const o = s.osada(z.osada); if (o) wydane[o.gracz] += POZIOMY_OSADY[o.poziom].koszt; }
      if (z.typ === 'teren' && z.co === 'odbudowali') wydane[z.gracz] += LOKACJE[s.kraina.lokacja(z.lokacja)!.typ].koszt ?? 0;
      naZdarzenie(z);
    }
    coKrok();
  }
  return [0, 1].map((g) => {
    const b = s.gracze[g].bilans, ludzi = s.osadyGracza(g).reduce((n, o) => { const p = s.kraina.poza(o.id); return n + o.ludzie + ile(o.wojsko) + p.ludzie + p.wojownicy; }, 0), zywnosc = b.zywnosc + ludzi;
    return { ludzi, zywnosc, material: b.material, punkty: Math.round(ludzi * 5 + (zywnosc + b.material) * 3 + wydane[g] * 0.3) };
  }) as [Wynik, Wynik];
}
