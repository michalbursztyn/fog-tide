// Zakłady osad Ludzi w nowych światach (flaga `works`, content/works.ts).
// Osada ma tyle miejsc na zakłady (Pola, Wyręby, Skraplacze, Sieci, Pracownię), ile pozwala jej poziom.
// Zamiast kolejnych kopii gracz rozbudowuje istniejący zakład w miejscu: rozbudowa trwa, stoi
// w rusztowaniach i zmienia sposób pracy (łany Zagrody, zasięg i sadzenie lasu, kolektor na palach).
// Poziom 3 wymaga pasującej specjalizacji osady. Placówka ponad władzą nie rozbudowuje zakładów.
// Społeczności SI i dawne światy nie podlegają tym zasadom; boty grające Ludźmi tak.
// Ten sam mechanizm rozbudowy w miejscu prowadzi Stajnie (content/herds, flaga `mounts`): Stajnie Hodowlane
// w Grodzie i Dwór Stadniny w Warowni Stadniny. Stajnie nie zajmują miejsca zakładu, tylko zaplecza Koszar.
// Kopalnia (content/mines, flaga `mines`) jest zwykłym zakładem: zajmuje miejsce, poziom 3 ma Gwarectwo.
// W tych samych światach zwykłą Wieżę przebudowuje się w Wieżę Miotającą (content/siege); to nie zakład.
import { BUILDINGS } from '../content/buildings';
import { STABLE_TIERS } from '../content/herds';
import { TOWER_TIERS } from '../content/siege';
import { SPECS } from '../content/specs';
import { T } from '../content/terrain';
import { WORK_PLOTS, WORK_TIERS, type WorkTier } from '../content/works';
import { buildingTerrain, factionBuilding } from './factions/buildings';
import { mountsRules } from './herds-rules';
import { minesRules } from './mines-rules';
import { isHuman } from './player';
import { scaledCost } from './specs';
import type { Building, FactionId, GameState, Settlement } from './types';
import { canAfford, derived, emit, fdef, flooded, inMap, log, LEVELS, pay } from './world';

/** rodzaje zajmujące miejsce zakładu: budowle produkcyjne, przetwórnie i kopalnie z robotnikami */
export const WORK_TYPES = Object.values(BUILDINGS).filter((b) => b.buildable && (b.yield || b.convert || b.ore) && b.workers > 0).map((b) => b.id);

/** czy cywilizacja rozwija zakłady według zasad nowych światów (Ludzie graczy i boty grające Ludźmi) */
export function worksRules(s: GameState, f: FactionId): boolean {
  return !!s.flags.works && !!s.factions[f] && !!fdef(s, f).development;
}

export function isWork(type: string): boolean {
  return WORK_TYPES.includes(type);
}

/** kolejne poziomy rozbudowy w miejscu: zakłady (content/works), Stajnie (content/herds) i Wieża (content/siege) */
export function tiersOf(type: string): WorkTier[] | undefined {
  return WORK_TIERS[type] ?? (type === 'stables' ? STABLE_TIERS : type === 'tower' ? TOWER_TIERS : undefined);
}

/** czy rozbudowa w miejscu danego rodzaju obowiązuje tę cywilizację */
export function tierRules(s: GameState, f: FactionId, type: string): boolean {
  if (type === 'stables') return mountsRules(s, f);
  // kopalnie i wieże miotające idą razem z żelazem (flaga `mines`)
  if (type === 'tower') return minesRules(s, f);
  return type === 'mine' ? minesRules(s, f) && worksRules(s, f) : worksRules(s, f);
}

export function workPlots(st: Settlement): number {
  return WORK_PLOTS[Math.min(st.level ?? 1, WORK_PLOTS.length) - 1];
}

/** zakłady osady, także w budowie */
export function worksIn(s: GameState, st: Settlement): Building[] {
  return s.buildings.filter((b) => b.settlementId === st.id && isWork(b.type));
}

export function plotsUsed(s: GameState, st: Settlement): number {
  return worksIn(s, st).length;
}

/** czy osada jest placówką ponad władzą (oznaczenie z sim/realm, bez importu tamtego modułu) */
function beyond(s: GameState, st: Settlement): boolean {
  return s.factions[st.faction]?.flags[`beyond${st.id}`] !== undefined;
}

/** powód, dla którego osada nie przyjmie kolejnego zakładu (null: jest miejsce albo zasady nie obowiązują) */
export function plotError(s: GameState, f: FactionId, st: Settlement, type: string): string | null {
  if (!worksRules(s, f) || !isWork(type)) return null;
  const used = plotsUsed(s, st);
  const plots = workPlots(st);
  if (used < plots) return null;
  const more = (st.level ?? 1) < WORK_PLOTS.length ? ' rozbuduj osadę albo któryś zakład' : ' rozbuduj któryś zakład';
  return `Brak miejsca na zakład (${used}/${plots}):${more}`;
}

/** poziom zakładu, który obowiązuje teraz (1: zwykły budynek albo zasady nie dotyczą właściciela) */
export function workTier(s: GameState, b: Building): number {
  return b.tier && b.tier > 1 && tiersOf(b.type) && (b.origin === 'kin' || tierRules(s, b.faction, b.type)) ? b.tier : 1;
}

/** opis obowiązującego poziomu (null: zwykły budynek) */
export function tierOf(s: GameState, b: Building): WorkTier | null {
  const t = workTier(s, b);
  return t > 1 ? tiersOf(b.type)![t - 2] : null;
}

/** nazwa zakładu na jego poziomie */
export function workName(s: GameState, b: Building): string {
  return tierOf(s, b)?.name ?? (b.origin ? factionBuilding(s, b.faction, b.type, b.origin).name : fdef(s, b.faction).buildingNames?.[b.type]) ?? factionBuilding(s, b.faction, b.type, b.origin).name;
}

/** miejsca pracy budynku na jego poziomie */
export function workWorkers(s: GameState, b: Building): number {
  return tierOf(s, b)?.workers ?? factionBuilding(s, b.faction, b.type, b.origin).workers;
}

/** kolejny poziom rodzaju (undefined: brak rozbudowy albo najwyższy) */
export function nextTier(type: string, tier: number): WorkTier | undefined {
  return tiersOf(type)?.[tier - 1];
}

export function settlementOf(s: GameState, b: Building): Settlement | undefined {
  return s.settlements.find((st) => st.id === b.settlementId);
}

/** koszt rozbudowy w osadzie zakładu (Warsztat ma tańszą budowę) */
export function upgradeCost(s: GameState, b: Building) {
  const next = nextTier(b.type, b.tier ?? 1);
  return next ? scaledCost(settlementOf(s, b), next.cost) : {};
}

/** dlaczego zakładu nie da się teraz rozbudować (null: można) */
export function upgradeWorkError(s: GameState, b: Building): string | null {
  if (!tiersOf(b.type)) return 'Tego budynku się nie rozbudowuje';
  if (!tierRules(s, b.faction, b.type)) return b.type === 'stables' ? 'Hodowla działa w nowych światach' : b.type === 'mine' ? 'Kopalnie działają w nowych światach' : b.type === 'tower' ? 'Wieże miotające działają w światach z żelazem' : 'Rozbudowa zakładów działa w nowych światach';
  const next = nextTier(b.type, b.tier ?? 1);
  if (!next) return b.type === 'stables' ? 'Najwyższy poziom Stajni' : b.type === 'mine' ? 'Najwyższy poziom kopalni' : b.type === 'tower' ? 'Wieża jest już miotająca' : 'Najwyższy poziom zakładu';
  if (b.progress < 1) return 'Najpierw dokończ budowę';
  if (b.upgrade) return 'Rozbudowa już trwa';
  const st = settlementOf(s, b);
  if (!st || st.faction !== b.faction) return 'Zakład nie należy do twojej osady';
  if (b.origin && b.origin !== s.factions[b.faction].defId) return 'Przejęta budowla zachowuje własne działanie. Ludzkie poziomy wymagają postawienia nowego zakładu.';
  const foodRecovery = factionBuilding(s, b.faction, b.type, b.origin).yield?.res === 'food' && (s.factions[b.faction].res.food <= 8 || (derived(s).rates[b.faction]?.food ?? 0) < -0.05);
  if (beyond(s, st) && !foodRecovery) return b.type === 'tower' ? 'Placówka ponad władzą nie przebudowuje wież' : 'Placówka ponad władzą nie rozbudowuje zakładów';
  if (st.unrestUntil > s.time && !foodRecovery) return 'Niepokój w osadzie';
  if (next.spec && st.spec !== next.spec) return `Tylko w osadzie o specjalizacji ${SPECS[next.spec].name}`;
  if (next.minLevel && (st.level ?? 1) < next.minLevel) return `Wymaga osady na poziomie ${LEVELS[next.minLevel - 1].name}`;
  const cost = upgradeCost(s, b);
  if ((cost.iron ?? 0) > (s.factions[b.faction].res.iron ?? 0)) return `Brak żelaza (${Math.floor(s.factions[b.faction].res.iron ?? 0)}/${cost.iron})`;
  if (!canAfford(s.factions[b.faction], cost)) return 'Brak zasobów';
  return null;
}

/** rozbudowa: koszt od razu, zakład pracuje dalej, nowy poziom po czasie z WORK_TIERS */
export function upgradeWork(s: GameState, b: Building): boolean {
  if (upgradeWorkError(s, b)) return false;
  const tier = (b.tier ?? 1) + 1;
  const next = tiersOf(b.type)![tier - 2];
  pay(s.factions[b.faction], upgradeCost(s, b));
  b.upgrade = { tier, left: next.time, total: next.time };
  emit({ kind: 'built', x: b.x, y: b.y });
  if (isHuman(s, b.faction)) log(s, `Rozbudowa: ${workName(s, b)} → ${next.name} (${next.time} s).`, 'info', b.x, b.y, false, [b.faction]);
  return true;
}

/** trwające rozbudowy zakładów; ukończona zmienia poziom i wygląd */
export function updateWorkUpgrades(s: GameState, dt: number): void {
  for (const b of s.buildings) {
    const u = b.upgrade;
    if (!u) continue;
    u.left -= dt;
    if (u.left > 0) continue;
    delete b.upgrade;
    b.tier = u.tier;
    emit({ kind: 'built', x: b.x, y: b.y });
    if (isHuman(s, b.faction)) log(s, `Ukończono rozbudowę: ${workName(s, b)}`, 'good', b.x, b.y, false, [b.faction]);
  }
}

// ------------------------------------------------------------ sposób pracy

/**
 * Zagroda i Folwark: wolne pola uprawne wokół, które obsiewają (indeksy pól, w stałej kolejności).
 * `wet = false` pomija przypływ: warstwa osad maluje łany niezależnie od chwilowego zalania.
 */
export function workLands(s: GameState, b: Building, wet = true): number[] {
  const t = tierOf(s, b);
  if (b.type !== 'farm' || !t?.fields) return [];
  const def = factionBuilding(s, b.faction, b.type, b.origin);
  const allowed = buildingTerrain(s, b)?.terrain ?? def.terrain ?? [T.LOW, T.MEADOW];
  const d = derived(s);
  const out: number[] = [];
  for (let dy = -1; dy <= 1; dy++)
    for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue;
      const x = b.x + dx, y = b.y + dy;
      if (!inMap(s, x, y)) continue;
      const i = y * s.map.w + x;
      if (!allowed.includes(s.map.terrain[i]) || s.map.owner[i] !== b.faction || d.tileBuilding.has(i) || (wet && flooded(s, x, y))) continue;
      if (s.sites.some((site) => site.x === x && site.y === y)) continue;
      out.push(i);
    }
  return out;
}

/** promień lasu Wyrębu (2: zwykły) */
export function forestReach(s: GameState, b: Building): number {
  return tierOf(s, b)?.forest ?? 2;
}

/** promień zalanych pól Skraplacza (1: zwykły) */
export function floodReach(s: GameState, b: Building): number {
  return tierOf(s, b)?.flood ?? 1;
}

/** dodatkowe miejsce w magazynach z ukończonych zakładów (placówki ponad władzą nie dokładają magazynów) */
export function workStorage(s: GameState, f: FactionId, res: 'food' | 'mat'): number {
  if (!s.flags.works) return 0;
  let n = 0;
  for (const b of s.buildings) {
    if (b.faction !== f || !b.tier || b.tier < 2) continue;
    const add = tierOf(s, b)?.storage?.[res];
    if (!add) continue;
    const st = settlementOf(s, b);
    if (st && !beyond(s, st)) n += add;
  }
  return n;
}
