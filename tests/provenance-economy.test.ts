import test from 'node:test';
import assert from 'node:assert/strict';
import { T } from '../src/content/terrain';
import { makeBuilding } from '../src/sim/build';
import { buildingYield } from '../src/sim/economy';
import { createWorld } from '../src/sim/mapgen';
import { captureSettlement } from '../src/sim/units';
import { updateVision } from '../src/sim/vision';
import { derived, rebuildIndex } from '../src/sim/world';

test('przejęty elficki skład nadal zbiera opadłe drewno niezależnie od dostępności lasu', () => {
  const s = createWorld(1729, .85);
  const st = s.settlements.find(st => st.faction === 6)!;
  assert.ok(st);
  const b = makeBuilding(s, 'lumber', 6, st.id, 30, 30, 1);
  s.buildings = [b];
  for (const f of s.factions) f.discoveries = [];
  for (const st of s.settlements) { st.spec = null; st.unrestUntil = 0; }
  for (let y = 27; y <= 33; y++) for (let x = 27; x <= 33; x++) {
    const i = y * s.map.w + x;
    s.map.terrain[i] = T.MEADOW; s.map.elev[i] = .95; s.map.cut[i] = 0;
  }
  s.map.terrain[30 * s.map.w + 30] = T.FOREST;
  rebuildIndex(s);
  const before = buildingYield(s, b, 2).mat;
  assert.equal(before, .52);
  captureSettlement(s, st, 0);
  assert.equal(b.origin, 'elves');
  st.unrestUntil = 0;
  assert.equal(buildingYield(s, b, 2).mat, before, 'pochodzenie zachowuje brak zależności od wyrębu');
  // Dalsza zmiana właściciela nie nadpisuje oryginalnego katalogu.
  captureSettlement(s, st, 4);
  st.unrestUntil = 0;
  assert.equal(b.origin, 'elves');
  assert.equal(buildingYield(s, b, 2).mat, before);
});

test('przejęta czatownia zachowuje zasięg widzenia własnego katalogu', () => {
  const s = createWorld(1729, .85);
  const b = makeBuilding(s, 'tower', 0, 1, 30, 30, 1);
  b.origin = 'elves';
  s.buildings = [b]; s.units = []; s.settlements = []; s.sites = [];
  s.map.explored.fill(0);
  rebuildIndex(s); updateVision(s);
  assert.equal(derived(s).visible[30 * s.map.w + 38], 1, 'elficki zasięg 8, nie ludzki 7');
  assert.equal(derived(s).visible[30 * s.map.w + 39], 0);
});
