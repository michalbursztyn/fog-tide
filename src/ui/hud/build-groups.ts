// Grupy paska budowy wyprowadzone z własności katalogu budowli (bez zależności od renderera).
// Nowa budowla trafia do grupy sama: zaplecze i Koszary → Wojsko, umocnienia → Obrona, centrum dzielnicy → Dzielnice,
// produkcja i mieszkania → Gospodarka, reszta (Kotwice, Latarnie, Kapliczka) → Mgła i wiedza.
import { BUILD_MENU, BUILDINGS, type BuildingDef } from '../../content/buildings';
import type { GameState } from '../../sim/types';
import type { IconName } from '../kit/icons';

export type BuildGroup = 'economy' | 'army' | 'defense' | 'mist' | 'district';
export const BUILD_GROUPS: { id: BuildGroup; name: string; icon: IconName }[] = [
  { id: 'economy', name: 'Gospodarka', icon: 'field' },
  { id: 'army', name: 'Wojsko', icon: 'swords' },
  { id: 'defense', name: 'Obrona', icon: 'tower' },
  { id: 'mist', name: 'Mgła i wiedza', icon: 'lantern' },
  { id: 'district', name: 'Dzielnice', icon: 'flag' },
];

export function buildGroup(d: BuildingDef): BuildGroup {
  if (d.facility || d.trains) return 'army';
  if (d.wall || d.attack) return 'defense';
  if (d.hub) return 'district';
  if (d.yield || d.housing || d.convert || d.ore) return 'economy';
  return 'mist';
}

/** budowle widoczne na pasku: z odkryć dopiero po zbadaniu, zaplecze Grodu z pierwszym Grodem */
export function buildItems(s: GameState): string[] {
  const f = s.factions[0];
  return BUILD_MENU.filter((id) => {
    const d = BUILDINGS[id];
    if (d.requiresSpec && !s.settlements.some((x) => x.faction === 0 && x.spec === d.requiresSpec)) return false;
    if (d.cultures && !d.cultures.includes(f.defId)) return false;
    if (d.minLevel && !s.settlements.some((x) => x.faction === 0 && (x.level ?? 1) >= d.minLevel!)) return false;
    // Kopalnia istnieje tylko w światach ze złożami (flaga `mines`); dawne zapisy nie dostają pustej opcji
    if (d.worldFlag && !s.flags[d.worldFlag]) return false;
    return !d.requires || f.discoveries.includes(d.requires);
  });
}

