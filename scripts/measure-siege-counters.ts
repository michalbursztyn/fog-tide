// Małe, legalne układy obrony i kontr. Bez strojenia parametrów ani dowodzenia za człowieka.
// Nie mierzy dostępu do żelaza/wierzchowców, ekonomii ani umiejętności gracza.
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { T } from '../src/content/terrain';
import { UNITS } from '../src/content/units';
import { createSettlement, makeBuilding, placementError, spawnUnit } from '../src/sim/build';
import { createWorld } from '../src/sim/mapgen';
import { prime, tick } from '../src/sim/sim';
import { orderUnit, towerStats } from '../src/sim/units';
import { fxQueue, rebuildIndex } from '../src/sim/world';
import type { GameState } from '../src/sim/types';

const out = resolve(process.argv.find(a => a.startsWith('--out='))?.slice(6) ?? 'test-results/repairs-20261024/siege-counters.json');
mkdirSync(dirname(out), { recursive: true });

function arena(seed: number): GameState {
  const s = createWorld(seed, .85, { names: ['A', 'B'], aiCount: 0 });
  s.units = []; s.buildings = []; s.settlements = []; s.sites = []; s.events = [];
  s.map.terrain.fill(T.MEADOW); s.map.elev.fill(.8); s.map.creep.fill(-1); s.map.owner.fill(-1); s.map.cut.fill(0); s.map.silt.fill(0);
  for (const f of s.factions) { f.ai = null; f.res = { food: 9000, mat: 9000, ess: 9000, iron: 1000 }; }
  const a = createSettlement(s, 0, 15, 50, true), b = createSettlement(s, 4, 70, 50, true);
  a.level = b.level = 2; a.pop = b.pop = 30;
  Object.assign(s.flags, { nextCalm: 1e9, nextGlassRain: 1e9, nextEclipse: 1e9, shellbackNext: 1e9 });
  prime(s); fxQueue.length = 0;
  return s;
}

function advance(s: GameState, done: () => boolean, limit = 120): void {
  while (s.time < limit && !done()) { tick(s); fxQueue.length = 0; }
}

const ranges = [];
for (const tier of [1, 2]) for (const hill of [false, true]) for (const seed of [1001, 1002, 1003]) {
  const s = arena(seed), st = s.settlements[1];
  assert.equal(placementError(s, 4, 'tower', 65, 50), null, 'wieża na prawidłowym polu');
  const tower = makeBuilding(s, 'tower', 4, st.id, 65, 50, 1); tower.tier = tier;
  s.buildings.push(tower); if (hill) s.map.terrain[50 * s.map.w + 65] = T.HILLS;
  rebuildIndex(s); prime(s);
  const cat = spawnUnit(s, 'catapult', 0, 55.5, 50.5);
  orderUnit(s, cat, { kind: 'attack', targetId: tower.id });
  let firstShot = -1, firstShotDistance = -1;
  advance(s, () => {
    if (firstShot < 0 && s.shells?.some(sh => sh.sourceId === cat.id)) {
      firstShot = s.time; firstShotDistance = Math.hypot(cat.x - tower.x - .5, cat.y - tower.y - .5);
    }
    return !s.buildings.includes(tower) || cat.hp <= 0;
  });
  ranges.push({ tier, hill, seed, towerRange: towerStats(s, tower).range, firstShot: +firstShot.toFixed(1), firstShotDistance: +firstShotDistance.toFixed(2), towerDestroyed: !s.buildings.includes(tower), seconds: s.time, catapultHp: cat.hp });
}

const counters = [];
for (const type of ['warden', 'rider']) for (const escorted of [false, true]) for (const approach of ['front-amove', 'flank-focus']) for (const seed of [1001, 1002, 1003]) {
  const s = arena(seed), cats = [0, 1, 2].map(k => spawnUnit(s, 'catapult', 0, 45.5, 46.5 + k * 1.5));
  const guards = escorted ? [0, 1, 2, 3, 4, 5].map(k => spawnUnit(s, 'warden', 0, 49.5, 45.5 + k)) : [];
  // Front: zwykły marsz z atakiem. Flanka: obejście osłony i jawne celowanie w machiny.
  const attackers = [0, 1, 2, 3].map(k => spawnUnit(s, type, 4, approach === 'front-amove' ? 55.5 : 35.5, 46 + k * 1.1));
  for (const u of attackers) orderUnit(s, u, approach === 'front-amove' ? { kind: 'amove', x: 45, y: 48 } : { kind: 'attack', targetId: cats[0].id });
  if (approach === 'flank-focus') {
    while (s.time < 120 && !cats.every(c => c.hp <= 0) && !attackers.every(u => u.hp <= 0)) {
      const target = cats.find(c => c.hp > 0)!;
      for (const u of attackers) if (u.hp > 0 && (!u.order || u.order.kind !== 'attack' || u.order.targetId !== target.id)) orderUnit(s, u, { kind: 'attack', targetId: target.id });
      tick(s); fxQueue.length = 0;
    }
  } else {
    advance(s, () => cats.every(c => c.hp <= 0) || attackers.every(u => u.hp <= 0));
  }
  counters.push({ type, escorted, approach, seed, seconds: s.time, catapultsLost: cats.filter(u => u.hp <= 0).length, attackersLost: attackers.filter(u => u.hp <= 0).length, guardsLost: guards.filter(u => u.hp <= 0).length });
}

const result = { scope: 'combat-only deterministic fixtures, legal single-tower placement; frontal amove and focused flank counters; no balance changes', definitions: { catapult: UNITS.catapult, rider: UNITS.rider }, ranges, counters };
writeFileSync(out, JSON.stringify(result, null, 2));
console.log(JSON.stringify({ ranges, counters }, null, 2));
