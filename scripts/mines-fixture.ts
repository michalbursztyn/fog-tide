// Izolowana scena kopalń dla dwóch graczy (SP/MP). Nie czyta i nie zapisuje sesji użytkownika.
// Każdy gracz ma osadę pod pasmem turni ze złożem w swoich ziemiach; między nimi leży bogate złoże.
import { createWorld } from '../src/sim/mapgen';
import { createSettlement, makeBuilding, spawnUnit } from '../src/sim/build';
import { prime } from '../src/sim/sim';
import { T } from '../src/content/terrain';
import { fxQueue, rebuildIndex } from '../src/sim/world';

export function minesFixture() {
  const s = createWorld(778, .85, { names: ['A', 'B'], aiCount: 0 });
  s.units = []; s.buildings = []; s.settlements = []; s.sites = []; s.events = [];
  s.map.terrain.fill(T.MEADOW); s.map.elev.fill(.9); s.map.creep.fill(-1); s.map.owner.fill(-1); s.map.cut.fill(0); s.map.silt.fill(0);
  s.map.habitat?.fill(-1);
  Object.assign(s.flags, { nextCalm: 1e9, nextGlassRain: 1e9, nextCaravan: 1e9, nextEclipse: 1e9 });
  for (const p of Object.values(s.multiplayer!.players)) p.explored.fill(1);
  const w = s.map.w;
  // pasmo turni z wzgórzami u stóp nad osadami obu graczy
  for (const x0 of [24, 64]) for (let x = x0; x <= x0 + 16; x++) {
    s.map.terrain[22 * w + x] = T.MOUNT;
    s.map.terrain[23 * w + x] = T.MOUNT;
    s.map.terrain[24 * w + x] = T.HILLS;
    if (x % 3) s.map.terrain[25 * w + x] = T.HILLS;
  }
  for (let x = 46; x <= 54; x++) { s.map.terrain[33 * w + x] = T.MOUNT; s.map.terrain[34 * w + x] = T.HILLS; }
  s.deposits = [{ id: 1, x: 30, y: 24 }, { id: 2, x: 70, y: 24 }, { id: 3, x: 50, y: 34, rich: 1 }];
  s.flags.mines = 1;
  const townA = createSettlement(s, 0, 30, 28, true), townB = createSettlement(s, 4, 70, 28, true);
  townA.pop = townB.pop = 20;
  // druga osada każdego gracza: przejęcie jednej nie kończy partii
  createSettlement(s, 0, 30, 60, false).pop = 8; createSettlement(s, 4, 70, 60, false).pop = 8;
  s.buildings.push(makeBuilding(s, 'huts', 0, townA.id, 28, 29, 1), makeBuilding(s, 'huts', 4, townB.id, 68, 29, 1));
  // zwiadowca B obserwuje złoże A z daleka od garnizonu
  const scoutB = spawnUnit(s, 'scout', 4, 36.5, 26.5);
  scoutB.stance = 'defensive';
  s.factions[0].peace[4] = true; s.factions[4].peace[0] = true;
  for (const f of s.factions) f.res = { food: 1000, mat: 1000, ess: 1000 };
  rebuildIndex(s); prime(s); fxQueue.length = 0;
  return { s, townA, townB, scoutB, depositA: s.deposits[0], depositB: s.deposits[1], rich: s.deposits[2] };
}
