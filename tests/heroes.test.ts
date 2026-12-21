// Bohaterowie kultur: jeden na cywilizację, aury działają, po śmierci powrót po 3 minutach.
import test from 'node:test';
import assert from 'node:assert/strict';
import { T } from '../src/content/terrain';
import { createWorld } from '../src/sim/mapgen';
import { prime } from '../src/sim/sim';
import { createSettlement, makeBuilding, spawnUnit, trainError } from '../src/sim/build';
import { attackMult, damage } from '../src/sim/units';
import { HERO_RESPAWN } from '../src/sim/heroes';
import { fxQueue, rebuildIndex } from '../src/sim/world';
import type { GameState } from '../src/sim/types';

const A = 0;
const B = 4;

function arena(cultures = ['kin', 'spore']): GameState {
  const s = createWorld(4242, 0.85, { names: ['A', 'B'], aiCount: 0, legacyCultures: cultures });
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
  createSettlement(s, A, 30, 40, true).pop = 30;
  createSettlement(s, B, 100, 40, true).pop = 30;
  prime(s);
  fxQueue.length = 0;
  return s;
}

test('bohater: tylko w Grodzie, jeden naraz, powrót po 3 minutach', () => {
  const s = arena();
  const st = s.settlements[0];
  s.buildings.push(makeBuilding(s, 'barracks', A, st.id, 31, 41, 1));
  rebuildIndex(s);
  assert.match(trainError(s, st, 'lanternkeeper') ?? '', /poziomie/);
  st.level = 2;
  assert.equal(trainError(s, st, 'lanternkeeper'), null);
  assert.match(trainError(s, st, 'sporemother') ?? '', /Niedostępne/);
  const hero = spawnUnit(s, 'lanternkeeper', A, 32, 42);
  assert.match(trainError(s, st, 'lanternkeeper') ?? '', /już żyje/);
  damage(s, null, B, hero, 99999);
  assert.match(trainError(s, st, 'lanternkeeper') ?? '', /Wróci/);
  s.time += HERO_RESPAWN + 1;
  assert.equal(trainError(s, st, 'lanternkeeper'), null);
});

test('aura Strażnika Latarni wzmacnia pobliskie wojsko, nie dalekie', () => {
  const s = arena();
  const near = spawnUnit(s, 'warden', A, 50, 50);
  const far = spawnUnit(s, 'warden', A, 70, 50);
  const base = attackMult(s, near);
  spawnUnit(s, 'lanternkeeper', A, 51, 50);
  s.time += 0.1;
  assert.ok(attackMult(s, near) > base * 1.14);
  assert.equal(attackMult(s, far), base);
});

test('Kapłanka chroni, Matka Grzybni odradza poległych jako Zarodniki', () => {
  const s = arena(['glass', 'spore']);
  const guarded = spawnUnit(s, 'shard', A, 50, 50);
  const bare = spawnUnit(s, 'shard', A, 70, 50);
  spawnUnit(s, 'prism', A, 51, 50);
  s.time += 0.1;
  damage(s, null, B, guarded, 10);
  damage(s, null, B, bare, 10);
  assert.ok(guarded.hp > bare.hp);
  spawnUnit(s, 'sporemother', B, 90, 50);
  let reborn = 0;
  for (let i = 0; i < 20; i++) {
    const u = spawnUnit(s, 'bloater', B, 91, 50);
    s.time += 0.1;
    const before = s.units.filter((x) => x.type === 'sporeling' && x.hp > 0).length;
    damage(s, null, A, u, 99999);
    if (s.units.filter((x) => x.type === 'sporeling' && x.hp > 0).length > before) reborn++;
  }
  assert.ok(reborn >= 4 && reborn <= 16, `odrodzeń: ${reborn}`);
});
