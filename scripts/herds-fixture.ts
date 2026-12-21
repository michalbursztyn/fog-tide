// Izolowana scena hodowli wierzchowców do testów i kontroli SP/MP. Nie czyta i nie zapisuje sesji użytkownika.
// Płaska łąka: stolica A (Osada) z Koszarami i Stajniami, druga osada A z Koszarami i Stajniami,
// pastwisko z czterema dzikimi bladorogami trzymane przez A, stolica gracza B i obóz Orków.
import { createWorld } from '../src/sim/mapgen';
import { createSettlement, makeBuilding } from '../src/sim/build';
import { prime } from '../src/sim/sim';
import { T } from '../src/content/terrain';
import { fxQueue, newId, rebuildIndex } from '../src/sim/world';
import { settle } from '../src/sim/wildlife/common';
import type { Building, GameState, Settlement, Site } from '../src/sim/types';

export interface HerdsFixture {
  s: GameState; a: Settlement; a2: Settlement; b: Settlement; camp: Settlement; orc: number;
  pasture: Site; stable: Building; stable2: Building; barracks: Building;
}

export function herdsFixture(): HerdsFixture {
  const s = createWorld(777, .85, { names: ['A', 'B'], aiCount: 5 });
  const orc = s.factions.find((f) => f.defId === 'orcs')!.id;
  s.units = []; s.buildings = []; s.settlements = []; s.sites = []; s.events = []; s.deliveries = [];
  s.map.terrain.fill(T.MEADOW); s.map.elev.fill(.9); s.map.creep.fill(-1); s.map.owner.fill(-1); s.map.cut.fill(0); s.map.silt.fill(0);
  s.map.habitat?.fill(-1);
  Object.assign(s.flags, { nextCalm: 1e9, nextGlassRain: 1e9, nextCaravan: 1e9, nextEclipse: 1e9 });
  s.tide.level = 0.1; s.tide.calmUntil = 1e9;
  for (const p of Object.values(s.multiplayer!.players)) p.explored.fill(1);
  const a = createSettlement(s, 0, 20, 20, true);
  const a2 = createSettlement(s, 0, 20, 42, false);
  const b = createSettlement(s, 4, 80, 75, true);
  const camp = createSettlement(s, orc, 60, 20, true);
  for (const st of [a, a2, b]) st.pop = 30;
  const done = (type: string, st: Settlement, x: number, y: number) => { const bd = makeBuilding(s, type, st.faction, st.id, x, y, 1); s.buildings.push(bd); return bd; };
  for (const st of [a, a2]) {
    for (let k = 0; k < 5; k++) done('huts', st, st.x - 2 + k, st.y + 3);
    for (let k = 0; k < 6; k++) done('farm', st, st.x - 3 + k, st.y - 3);
  }
  const barracks = done('barracks', a, 22, 20);
  const stable = done('stables', a, 23, 22);
  done('barracks', a2, 22, 42);
  const stable2 = done('stables', a2, 23, 44);
  const pasture: Site = { id: newId(s), type: 'pasture', x: 34, y: 20, visited: false, data: { ls: 0, n: 0 }, hp: 0, hold: { f: 0, held: true, p: 1, by: -1, quiet: false } };
  s.sites.push(pasture);
  for (const [dx, dy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) settle(s, pasture, 'palehorn', pasture.x + dx + .5, pasture.y + dy + .5, 'graze').wild!.until = 1e9;
  pasture.data.n = 4;
  for (const f of s.factions) { f.res = { food: 5000, mat: 5000, ess: 5000 }; if (f.ai) { f.ai.thinkAt = 1e9; f.ai.attackAt = 1e9; } }
  s.factions[0].discoveries.push('riding');
  s.factions[4].discoveries.push('riding');
  rebuildIndex(s); prime(s); fxQueue.length = 0;
  return { s, a, a2, b, camp, orc, pasture, stable, stable2, barracks };
}
