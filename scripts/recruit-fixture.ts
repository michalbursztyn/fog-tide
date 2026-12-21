// Kontrolowane państwa do testów i pomiarów Poboru (na wzór audytu strategicznego z 11.10.2026):
// płaska łąka, każda osada to Gród z 6 Chatami, 8 polami, 3 wyrębami na wzgórzach, Skraplaczem,
// Koszarami i 3 wieżami, 24 mieszkańców i 8 żołnierzy na straży.
import { createSettlement, makeBuilding, spawnUnit } from '../src/sim/build';
import { createWorld } from '../src/sim/mapgen';
import { prime } from '../src/sim/sim';
import { storageCap } from '../src/sim/specs';
import { T } from '../src/content/terrain';
import type { GameState } from '../src/sim/types';
import { fxQueue, garrisonMax, rebuildIndex } from '../src/sim/world';

export const BASIC: Record<string, string> = { kin: 'warden', spore: 'sporeling', glass: 'shard' };

export interface RealmOptions {
  cultures?: string[];
  specs?: string[];
  pop?: number;
  standing?: number;
  seed?: number;
}

export function realm(counts: number[], o: RealmOptions = {}): GameState {
  const cultures = o.cultures ?? counts.map(() => 'kin');
  const specs = o.specs ?? counts.map(() => 'port');
  const pop = o.pop ?? 24;
  const standing = o.standing ?? 8;
  const s = createWorld(o.seed ?? 777, 1, { names: counts.map((_, i) => `Pomiar ${i + 1}`), aiCount: 0, legacyCultures: cultures }, { size: { w: 160, h: 120 } });
  s.buildings = [];
  s.settlements = [];
  s.units = [];
  s.sites = [];
  s.events = [];
  s.log = [];
  s.time = 1800;
  s.flags = { difficulty: 1 };
  s.chronicle = { samples: [], events: [] };
  s.map.terrain.fill(T.MEADOW);
  s.map.elev.fill(0.9);
  s.map.silt.fill(0);
  s.map.cut.fill(0);
  s.map.owner.fill(-1);
  s.map.creep.fill(-1);
  s.tide.level = 0.1;
  s.tide.calmUntil = 1e9;
  s.tide.flavors.fill('common');
  const humans = s.multiplayer!.humans;
  let pos = 0;
  for (let side = 0; side < counts.length; side++) {
    const f = humans[side];
    const fac = s.factions[f];
    fac.ai = null;
    fac.discoveries = [];
    for (let j = 0; j < counts[side]; j++) {
      const x = 10 + (pos % 8) * 18;
      const y = 10 + Math.floor(pos / 8) * 18;
      pos++;
      const st = createSettlement(s, f, x, y, j === 0);
      st.level = 2;
      st.spec = specs[side];
      st.pop = pop;
      const add = (type: string, dx: number, dy: number) => s.buildings.push(makeBuilding(s, type, f, st.id, x + dx, y + dy, 1));
      for (let k = 0; k < 6; k++) add('huts', k - 2, 2);
      for (let k = 0; k < 8; k++) add('farm', k < 7 ? k - 3 : -3, k < 7 ? -1 : 0);
      for (let k = 0; k < 3; k++) {
        add('lumber', k - 1, -3);
        s.map.terrain[(y - 3) * s.map.w + x + k - 1] = T.HILLS;
      }
      add('condenser', 3, 0);
      add('barracks', -3, 1);
      for (let k = 0; k < 3; k++) add('tower', k - 1, 4);
      st.garrison = garrisonMax(s, st);
      for (let k = 0; k < standing; k++) spawnUnit(s, BASIC[cultures[side]], f, x + 0.5, y + 5.5);
    }
  }
  rebuildIndex(s);
  prime(s);
  fxQueue.length = 0;
  for (const f of humans) {
    s.factions[f].res = { food: storageCap(s, f, 'food'), mat: storageCap(s, f, 'mat'), ess: 2000 };
  }
  return s;
}
