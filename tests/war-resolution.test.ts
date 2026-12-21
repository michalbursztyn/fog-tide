// Pakiet „wojna się rozstrzyga”: limit wież na osadę, ochrona świeżej zdobyczy, poddanie się, pokój AI na start.
import test from 'node:test';
import assert from 'node:assert/strict';
import { T } from '../src/content/terrain';
import { createWorld } from '../src/sim/mapgen';
import { prime } from '../src/sim/sim';
import { createSettlement, makeBuilding, placementError, towerLimit } from '../src/sim/build';
import { CAPTURE_GRACE, captureSettlement, damage } from '../src/sim/units';
import { fxQueue, rebuildIndex } from '../src/sim/world';
import { applyAction } from '../server/actions';
import type { GameState } from '../src/sim/types';

const A = 0;
const B = 4;

function arena(): GameState {
  const s = createWorld(4242, 0.85, { names: ['A', 'B'], aiCount: 0 });
  const { w, h } = s.map;
  for (let i = 0; i < w * h; i++) {
    s.map.terrain[i] = T.MEADOW;
    s.map.elev[i] = 0.8;
    s.map.silt[i] = 0;
    s.map.creep[i] = -1;
    s.map.cut[i] = 0;
  }
  s.units = [];
  s.buildings = [];
  s.settlements = [];
  s.sites = [];
  s.events = [];
  for (const f of s.factions) f.res = { food: 5000, mat: 5000, ess: 5000 };
  Object.assign(s.flags, { nextCalm: 1e9, nextGlassRain: 1e9, nextCaravan: 1e9, nextEclipse: 1e9 });
  createSettlement(s, A, 40, 40, true).pop = 30;
  createSettlement(s, B, 90, 40, true).pop = 30;
  prime(s);
  fxQueue.length = 0;
  return s;
}

test('limit wież: 3 w osadzie, więcej po rozbudowie i w Twierdzy', () => {
  const s = arena();
  const st = s.settlements[0];
  assert.equal(towerLimit(st), 3);
  for (let i = 0; i < 3; i++) {
    const b = makeBuilding(s, 'tower', A, st.id, 37 + i, 37, 1);
    s.buildings.push(b);
  }
  rebuildIndex(s);
  assert.match(placementError(s, A, 'tower', 43, 43, false) ?? '', /Limit wież/);
  st.level = 2;
  assert.equal(towerLimit(st), 5);
  assert.equal(placementError(s, A, 'tower', 43, 43, false)?.startsWith('Limit wież') ?? false, false);
  st.level = 3;
  st.spec = 'fortress';
  assert.equal(towerLimit(st), 11);
});

test('świeżo zdobyta osada ma garnizon i 20 s ochrony przed odbiciem', () => {
  const s = arena();
  const st = s.settlements[1];
  captureSettlement(s, st, A);
  assert.equal(st.faction, A);
  assert.ok(st.garrison >= 25);
  st.garrison = 1;
  damage(s, null, B, st, 50);
  assert.equal(st.faction, A, 'w okresie ochronnym osada nie zmienia właściciela');
  assert.equal(st.garrison, 0);
  s.time += CAPTURE_GRACE + 1;
  assert.equal(st.faction, A);
});

test('poddanie się w multiplayerze kończy grę gracza i zwalnia teren', () => {
  const s = arena();
  assert.throws(() => applyAction(s, B, { kind: 'surrender' }, { offers: [], nextOffer: 1 }));
  applyAction(s, B, { kind: 'surrender', confirm: true }, { offers: [], nextOffer: 1 });
  assert.equal(s.factions[B].alive, false);
  assert.equal(s.settlements.some((x) => x.faction === B), false);
  assert.equal(s.multiplayer!.players[B].outcome?.win, false);
  assert.equal(s.multiplayer!.winner, A);
});

test('Bór kryje: oddział w borze niewidoczny z daleka, widoczny z bliska i gdy walczy', async () => {
  const { concealedFrom } = await import('../src/sim/vision');
  const { newKnowledge, project } = await import('../server/view');
  const { spawnUnit } = await import('../src/sim/build');
  const s = arena();
  for (let y = 38; y <= 44; y++) for (let x = 62; x <= 68; x++) s.map.terrain[y * s.map.w + x] = T.FOREST;
  const hidden = spawnUnit(s, 'warden', B, 65.5, 41.5);
  const scout = spawnUnit(s, 'scout', A, 60.5, 41.5);
  for (const p of Object.values(s.multiplayer!.players)) p.explored.fill(1);
  prime(s);
  assert.equal(concealedFrom(s, hidden, A), true, 'z 5 pól nie widać');
  const far = project(s, A, newKnowledge(s), { offers: [], nextOffer: 1 });
  assert.equal(far.units.some((u) => u.id === hidden.id), false, 'serwer nie wysyła ukrytego oddziału');
  scout.x = 63.6;
  s.time += 0.1;
  assert.equal(concealedFrom(s, hidden, A), false, 'z bliska widać');
  scout.x = 60.5;
  hidden.autoTarget = scout.id;
  s.time += 0.1;
  assert.equal(concealedFrom(s, hidden, A), false, 'walczący się zdradza');
});

test('wysoka pozycja: strzelec na wzgórzu sięga o 1 pole dalej, wojownik wręcz nie', async () => {
  const { highGround } = await import('../src/sim/units');
  const { spawnUnit } = await import('../src/sim/build');
  const s = arena();
  s.map.terrain[50 * s.map.w + 50] = T.HILLS;
  const archer = spawnUnit(s, 'slinger', A, 50.5, 50.5);
  const brute = spawnUnit(s, 'warden', A, 50.5, 50.5);
  assert.equal(highGround(s, archer), 1);
  assert.equal(highGround(s, brute), 0);
  archer.x = 52.5;
  assert.equal(highGround(s, archer), 0);
});
