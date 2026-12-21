// Hodowla wierzchowców (content/herds): zwykłe pytania o Stajnie, wybieg i wierzchowce, bez zmian stanu.
// Moduł nie importuje budowania, jednostek ani zakładów, więc korzystają z niego szkolenie, Pobór,
// gospodarka, widok serwera, interfejs i oprawa. W multiplayerze klient liczy to samo ze swojego widoku:
// własne Stajnie, kolejki i dostawy zna w całości.
import { HERDS, STUD } from '../content/herds';
import { UNITS } from '../content/units';
import type { Building, FactionId, GameState, Pen, Settlement } from './types';
import { TERRAIN } from '../content/terrain';
import { derived, fdef, inMap } from './world';

/** świat z hodowlą wierzchowców (nowe partie); dawne zapisy szkolą jeźdźców jak dotąd */
export const mountsOn = (s: GameState): boolean => s.flags.mounts === 1;

/** czy cywilizacja hoduje według tych zasad (Ludzie graczy i boty grające Ludźmi; społeczności SI nie) */
export function mountsRules(s: GameState, f: FactionId): boolean {
  return mountsOn(s) && !!s.factions[f] && !!fdef(s, f).development;
}

/** czy szkolenie tej jednostki zużywa wierzchowca */
export function needsMount(s: GameState, f: FactionId, unit: string): boolean {
  return !!UNITS[unit]?.mount && mountsRules(s, f);
}

const EMPTY: Pen = { ready: 0, prep: [], young: [] };

export function penOf(b: Building): Pen {
  return b.pen ?? EMPTY;
}

/** wybieg budynku do zmiany (tworzony przy pierwszym zwierzęciu) */
export function penFor(b: Building): Pen {
  return (b.pen ??= { ready: 0, prep: [], young: [] });
}

/** poziom Stajni, który obowiązuje teraz (1: zwykłe Stajnie albo zasady nie dotyczą właściciela) */
export function stableTier(s: GameState, b: Building): number {
  return b.type === 'stables' && mountsRules(s, b.faction) ? Math.max(1, Math.min(HERDS.pen.length, b.tier ?? 1)) : 1;
}

export function penCap(s: GameState, b: Building): number {
  return HERDS.pen[stableTier(s, b) - 1];
}

/** zwierzęta na wybiegu: gotowe, ujeżdżane i młode */
export function penAnimals(b: Building): number {
  const p = penOf(b);
  return p.ready + p.prep.length + p.young.length;
}

/** wierzchowce w drodze do tych Stajni (odłów w toku, stado na szlaku) */
export function penIncoming(s: GameState, b: Building): number {
  let n = 0;
  for (const d of s.deliveries ?? []) if (d.cargo === 'mounts' && d.stableId === b.id && d.customer === b.faction && (d.status === 'preparing' || d.status === 'travelling')) n += d.amount;
  return n;
}

/** wierzchowce z tych Stajni w kolejce szkolenia osady (zajmują miejsce, dopóki jeździec nie wyjedzie) */
export function penQueued(s: GameState, b: Building): number {
  const st = s.settlements.find((x) => x.id === b.settlementId);
  let n = 0;
  if (st) for (const q of st.queue) if (q.mount === b.id) n++;
  return n;
}

/** zajęte miejsca: zwierzęta, trwający poród, stada w drodze i wierzchowce w szkoleniu */
export function penUsed(s: GameState, b: Building): number {
  return penAnimals(b) + (penOf(b).breed !== undefined ? 1 : 0) + penIncoming(s, b) + penQueued(s, b);
}

export function penRoom(s: GameState, b: Building): number {
  return Math.max(0, penCap(s, b) - penUsed(s, b));
}

/** Stajnie rozmnażają bladorogi (Stajnie Hodowlane i Dwór Stadniny, rozród niewstrzymany) */
export function breedingOn(s: GameState, b: Building): boolean {
  return stableTier(s, b) >= 2 && !penOf(b).hold;
}

/** Dwór Stadniny rozsyła gotowe wierzchowce do innych Stajni */
export function forwardingOn(s: GameState, b: Building): boolean {
  return stableTier(s, b) >= 3 && !penOf(b).keep;
}

/** wierzchowce, na których można szkolić: gotowe poza parą rozpłodową */
export function mountsFree(s: GameState, b: Building): number {
  const p = penOf(b);
  return Math.max(0, p.ready - (breedingOn(s, b) ? HERDS.pair : 0));
}

/** ukończone Stajnie osady (każda osada ma najwyżej jedne) */
export function stableOf(s: GameState, st: Settlement): Building | undefined {
  return s.buildings.find((b) => b.settlementId === st.id && b.type === 'stables' && b.progress >= 1 && b.faction === st.faction);
}

/** Stajnie pracują: mają obsadę (bez stajennych ujeżdżanie, dorastanie i rozród stoją) */
export function staffed(b: Building): boolean {
  return b.progress >= 1 && b.workers > 0;
}

const plural = (n: number, one: string, few: string, many: string) => (n === 1 ? one : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? few : many);
export const animalsWord = (n: number) => `${n} ${plural(n, 'bladoróg', 'bladorogi', 'bladorogów')}`;

/** dlaczego w tej osadzie nie ma wierzchowca dla jeźdźca (null: jest albo zasada nie obowiązuje) */
export function mountBlock(s: GameState, st: Settlement, unit: string): string | null {
  if (!needsMount(s, st.faction, unit)) return null;
  const b = stableOf(s, st);
  if (!b) return null;
  if (mountsFree(s, b) > 0) return null;
  const p = penOf(b);
  const wait: string[] = [];
  if (p.prep.length) wait.push(`${p.prep.length} w ujeżdżaniu`);
  if (p.young.length) wait.push(`${p.young.length} ${plural(p.young.length, 'młode', 'młode', 'młodych')}`);
  const coming = penIncoming(s, b);
  if (coming) wait.push(`${coming} w drodze`);
  if (p.ready && breedingOn(s, b)) return `Para rozpłodowa nie idzie pod siodło${wait.length ? ` (${wait.join(', ')})` : ''}: wyłącz rozród w Stajniach`;
  return wait.length ? `Brak gotowego wierzchowca: ${wait.join(', ')}` : 'Brak wierzchowca w Stajniach: przeprowadź bladorogi z pastwiska';
}

/** co w całym państwie blokuje szkolenie jeźdźców z braku wierzchowców (do Poboru i panelu planu) */
export function realmMountBlock(s: GameState, f: FactionId, unit: string): string | null {
  if (!needsMount(s, f, unit)) return null;
  let waiting = 0;
  for (const st of s.settlements) {
    if (st.faction !== f) continue;
    const b = stableOf(s, st);
    if (!b) continue;
    if (mountsFree(s, b) > 0) return null;
    waiting += penOf(b).prep.length + penOf(b).young.length + penIncoming(s, b);
  }
  return waiting ? `brak gotowych wierzchowców (${waiting} w przygotowaniu)` : 'brak wierzchowców w Stajniach';
}

/** żywność na sekundę zjadana przez zwierzęta w Stajniach frakcji */
export function penUpkeep(s: GameState, f: FactionId): number {
  if (!mountsRules(s, f)) return 0;
  let n = 0;
  for (const b of s.buildings) if (b.faction === f && b.pen) n += penAnimals(b);
  return n * HERDS.upkeep;
}

/** pola wybiegu wokół Stajni według poziomu (malowane na ziemi; nie blokują przejścia ani budowy) */
export const PEN_LANDS = [1, 3, 4];
const AROUND = [[0, 1], [1, 1], [-1, 1], [1, 0], [-1, 0], [1, -1], [-1, -1], [0, -1]] as const;

/**
 * Wybiegi Stajni na wolnej, własnej ziemi wokół (indeksy pól, w stałej kolejności: najpierw przed stajnią).
 * Tylko oprawa: zwierzęta stoją na nich na mapie, a postawiony tam budynek po prostu zabiera wybieg.
 */
export function penLands(s: GameState, b: Building): number[] {
  if (b.type !== 'stables' || b.progress < 1 || !mountsRules(s, b.faction)) return [];
  const want = PEN_LANDS[stableTier(s, b) - 1];
  const d = derived(s);
  const out: number[] = [];
  for (const [dx, dy] of AROUND) {
    if (out.length >= want) break;
    const x = b.x + dx, y = b.y + dy;
    if (!inMap(s, x, y)) continue;
    const i = y * s.map.w + x;
    if (s.map.owner[i] !== b.faction || d.tileBuilding.has(i) || !TERRAIN[s.map.terrain[i]].buildable) continue;
    if (s.sites.some((site) => site.x === x && site.y === y)) continue;
    out.push(i);
  }
  return out;
}

/** czy osada jest Stadniną (specjalizacja Grodu) */
export function studTown(st: Settlement | undefined): boolean {
  return st?.spec === STUD;
}
