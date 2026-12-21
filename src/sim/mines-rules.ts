// Kopalnie (content/mines): zwykłe pytania o złoża, zapas żelaza i plac kopalni, bez zmian stanu.
// Moduł nie zależy od budowania, jednostek ani gospodarki, więc korzystają z niego reguły budowy,
// specjalizacje, widok serwera, interfejs i oprawa. W multiplayerze klient liczy to samo ze swojego
// widoku: zna własne kopalnie w całości oraz złoża na polach, które odkrył.
import { TERRAIN } from '../content/terrain';
import { exploredFor } from './player';
import type { Building, Deposit, FactionId, GameState } from './types';
import { workTier } from './works';
import { derived, fdef, inMap } from './world';

/** świat ze złożami rudy, kopalniami i żelazem (nowe partie); dawne zapisy ich nie mają */
export const minesOn = (s: GameState): boolean => s.flags.mines === 1;

/** czy cywilizacja kopie i używa żelaza według tych zasad (Ludzie graczy i boty grające Ludźmi; społeczności SI nie) */
export function minesRules(s: GameState, f: FactionId): boolean {
  return minesOn(s) && !!s.factions[f] && !!fdef(s, f).development;
}

export function depositAt(s: GameState, x: number, y: number): Deposit | undefined {
  const list = s.deposits;
  if (!list) return undefined;
  for (const d of list) if (d.x === x && d.y === y) return d;
  return undefined;
}

/** złoże pod kopalnią (brak: kopalnia z pracowni bez złoża albo uszkodzony zapis) */
export function depositOf(s: GameState, b: Building): Deposit | undefined {
  return b.type === 'mine' ? depositAt(s, b.x, b.y) : undefined;
}

/** złoża, które gracz zna (odkryte pola); w widoku klienta są to wszystkie, które dostał */
export function knownDeposits(s: GameState, f: FactionId): Deposit[] {
  const explored = exploredFor(s, f);
  return (s.deposits ?? []).filter((d) => explored[d.y * s.map.w + d.x]);
}

/** żelazo w zapasie państwa */
export function ironOf(s: GameState, f: FactionId): number {
  return Math.max(0, s.factions[f]?.res.iron ?? 0);
}

/**
 * Wysokość hałdy na placu kopalni (0–4): sama oprawa, bez osobnego zapasu. Rośnie z poziomem kopalni,
 * a gdy wydobycie stoi przy pełnym magazynie, urobek piętrzy się do szczytu.
 */
export function heapStage(s: GameState, b: Building): number {
  if (b.type !== 'mine' || b.progress < 1) return 0;
  if (b.stall === 'full') return 4;
  return Math.max(1, Math.min(3, workTier(s, b)));
}

/** pola placu urobku wokół kopalni według poziomu (malowane na ziemi; nie blokują przejścia ani budowy) */
export const MINE_LANDS = [1, 2, 3];
/** najpierw przed wejściem i po bokach; za kopalnią jest skała */
const AROUND = [[0, 1], [1, 1], [-1, 1], [1, 0], [-1, 0]] as const;

/**
 * Plac urobku na wolnej, własnej ziemi przed kopalnią (indeksy pól, w stałej kolejności). Tylko oprawa:
 * na pierwszym polu leży hałda, dalej tor i składy drewna. Postawiony tam budynek po prostu zabiera plac.
 */
export function mineLands(s: GameState, b: Building): number[] {
  if (b.type !== 'mine' || b.progress < 1) return [];
  const want = MINE_LANDS[Math.max(1, Math.min(3, workTier(s, b))) - 1];
  const d = derived(s);
  const out: number[] = [];
  for (const [dx, dy] of AROUND) {
    if (out.length >= want) break;
    const x = b.x + dx, y = b.y + dy;
    if (!inMap(s, x, y)) continue;
    const i = y * s.map.w + x;
    if (s.map.owner[i] !== b.faction || d.tileBuilding.has(i) || !TERRAIN[s.map.terrain[i]].buildable) continue;
    if (s.sites.some((site) => site.x === x && site.y === y) || depositAt(s, x, y)) continue;
    out.push(i);
  }
  return out;
}

const plural = (n: number, one: string, few: string, many: string) => (n === 1 ? one : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? few : many);
export const depositsWord = (n: number) => `${n} ${plural(n, 'złoże', 'złoża', 'złóż')}`;
