import { orcRaid } from './orcs';
import { FACTIONS } from '../../content/factions';
import { UNITS } from '../../content/units';
import type { Faction, GameState, Settlement, Unit } from '../types';
import { dist } from '../world';
import { orderUnit } from '../units';

interface Services {
  economy(s: GameState, f: Faction, st: Settlement): void;
  recruit(s: GameState, f: Faction, mine: Settlement[], home: Settlement, army: Unit[], target: number, fortified: boolean): void;
}

/** Siedziby świata używają wspólnej gospodarki i walki, własnego celu oraz rytmu wypraw. */
export function regionalAI(s: GameState, f: Faction, services: Services): void {
  const prof = FACTIONS[f.defId].ai!;
  const mine = s.settlements.filter(st => st.faction === f.id);
  const home = mine.find(st => st.isCapital) ?? mine[0];
  if (!home) return;
  for (const st of mine) services.economy(s, f, st);
  const army = s.units.filter(u => u.faction === f.id && UNITS[u.type].dmg > 0);
  const target = Math.min(prof.armyCap ?? 12, Math.floor(4 + s.time / 90 * prof.aggression));
  services.recruit(s, f, mine, home, army, target, false);
  // Rzemieślnicy pilnują siedziby. Wóz nie jest częścią garnizonu ani planu wypraw.
  if (prof.mode !== 'raider') {
    for (const u of army) if (!u.autoTarget && !u.order && dist(u.x, u.y, home.x, home.y) > 7) orderUnit(s, u, { kind: 'move', x: home.x, y: home.y + 2 });
    return;
  }
  orcRaid(s, f, home, army);
}
