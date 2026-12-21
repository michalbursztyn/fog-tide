// Izolowana scena zakładów dla dwóch graczy (SP/MP). Nie czyta i nie zapisuje sesji użytkownika.
import { createWorld } from '../src/sim/mapgen';
import { createSettlement, makeBuilding, spawnUnit } from '../src/sim/build';
import { prime } from '../src/sim/sim';
import { T } from '../src/content/terrain';
import { fxQueue, rebuildIndex } from '../src/sim/world';

export function worksFixture() {
  const s = createWorld(778, .85, { names: ['A', 'B'], aiCount: 0 });
  s.units = []; s.buildings = []; s.settlements = []; s.sites = []; s.events = [];
  s.map.terrain.fill(T.MEADOW); s.map.elev.fill(.9); s.map.creep.fill(-1); s.map.owner.fill(-1); s.map.cut.fill(0); s.map.silt.fill(0);
  Object.assign(s.flags, { nextCalm: 1e9, nextGlassRain: 1e9, nextCaravan: 1e9, nextEclipse: 1e9 });
  for (const p of Object.values(s.multiplayer!.players)) p.explored.fill(1);
  const townA = createSettlement(s, 0, 30, 30, true), townB = createSettlement(s, 4, 70, 30, true);
  townA.pop = townB.pop = 20;
  // druga osada każdego gracza: przejęcie jednej nie kończy partii
  createSettlement(s, 0, 30, 60, false).pop = 8; createSettlement(s, 4, 70, 60, false).pop = 8;
  const farmA = makeBuilding(s, 'farm', 0, townA.id, 32, 32, 1), farmB = makeBuilding(s, 'farm', 4, townB.id, 72, 32, 1);
  s.buildings.push(farmA, farmB, makeBuilding(s, 'huts', 0, townA.id, 28, 31, 1), makeBuilding(s, 'huts', 4, townB.id, 68, 31, 1));
  // zwiadowca B obserwuje zakład A z daleka od garnizonu
  const scoutB = spawnUnit(s, 'scout', 4, 34.5, 35.5);
  scoutB.stance = 'defensive';
  s.factions[0].peace[4] = true; s.factions[4].peace[0] = true;
  for (const f of s.factions) f.res = { food: 1000, mat: 1000, ess: 1000 };
  rebuildIndex(s); prime(s); fxQueue.length = 0;
  return { s, townA, townB, farmA, farmB, scoutB };
}
