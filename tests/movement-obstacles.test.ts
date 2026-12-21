import test from 'node:test';
import assert from 'node:assert/strict';
import { BEAST_FACTION } from '../src/content/factions';
import { T } from '../src/content/terrain';
import { createSettlement, makeBuilding, spawnUnit } from '../src/sim/build';
import { createWorld } from '../src/sim/mapgen';
import { prime } from '../src/sim/sim';
import type { GameState, Unit } from '../src/sim/types';
import { orderUnit, updateUnits } from '../src/sim/units';
import { derived, fxQueue, rebuildIndex, wallBlock } from '../src/sim/world';

function arena(): GameState {
  const s = createWorld(9321, 0.85, { names: ['A', 'B'], aiCount: 0 });
  s.map.terrain.fill(T.MEADOW); s.map.elev.fill(0.8);
  s.units = []; s.buildings = []; s.settlements = []; s.sites = []; s.events = [];
  createSettlement(s, 0, 20, 20, true);
  createSettlement(s, 4, 80, 80, true);
  prime(s);
  fxQueue.length = 0;
  return s;
}

function run(s: GameState, seconds: number, each?: () => void): void {
  for (let k = 0; k < seconds * 10; k++) {
    s.time = Math.round((s.time + 0.1) * 1000) / 1000;
    updateUnits(s, 0.1);
    fxQueue.length = 0;
    each?.();
  }
}

function fort(s: GameState, x: number, y: number, faction = 4, type = 'wall') {
  const b = makeBuilding(s, type, faction, s.settlements.find(st => st.faction === faction)!.id, x, y, 1);
  s.buildings.push(b);
  rebuildIndex(s);
  return b;
}

function isOnClosedFort(s: GameState, u: Unit): boolean {
  return wallBlock(s, Math.floor(u.y) * s.map.w + Math.floor(u.x), u.faction) !== 0;
}

test('Dźwigacz, wóz i osadnicy obchodzą wrogi mur ukończony po wydaniu rozkazu', () => {
  for (const [type, faction] of [['shellback', BEAST_FACTION], ['supply_cart', 0], ['settlers', 0]] as const) {
    const s = arena();
    const u = spawnUnit(s, type, faction, 40.5, 40.5);
    u.bound = true;
    orderUnit(s, u, { kind: 'move', x: 44, y: 40 });
    assert.ok(u.path.includes(40 * s.map.w + 41), `${type}: początkowa droga prosto`);
    const wall = fort(s, 41, 40);
    const hp = wall.hp;
    run(s, 20, () => assert.equal(isOnClosedFort(s, u), false, `${type}: bez przechodzenia przez mur`));
    assert.ok(Math.hypot(u.x - 44.5, u.y - 40.5) < 0.1, `${type}: dotarł objazdem zamiast stać pod murem (${u.x}, ${u.y})`);
    assert.equal(wall.hp, hp, `${type}: nie atakuje muru`);
    assert.equal(u.breach, undefined, `${type}: nie podejmuje niewykonalnego wyłomu`);
  }
});

test('Dźwigacz kończy nieosiągalny marsz zamiast bez końca czekać na wyłom', () => {
  const s = arena();
  const u = spawnUnit(s, 'shellback', BEAST_FACTION, 40.5, 40.5); u.bound = true;
  orderUnit(s, u, { kind: 'move', x: 44, y: 40 });
  for (let y = 0; y < s.map.h; y++) fort(s, 41, y);
  run(s, 4);
  assert.equal(u.order, null);
  assert.equal(u.breach, undefined);
  assert.ok(u.x < 41, 'nie przenika zamkniętej ściany');
});

test('Drzewiec i zwykłe wojsko przechodzą własną bramą bez stawania na murze', () => {
  const s = arena();
  for (let y = 37; y <= 43; y++) for (let x = 37; x <= 43; x++) {
    if (Math.max(Math.abs(x - 40), Math.abs(y - 40)) !== 3) continue;
    fort(s, x, y, 0, x === 43 && y === 40 ? 'gate' : 'wall');
  }
  const units = ['treant', 'warden', 'slinger'].map((type, k) => {
    const u = spawnUnit(s, type, 0, 40.5, 39.5 + k);
    if (type === 'treant') u.wild = { home: -1, mode: 'graze', until: 3 };
    orderUnit(s, u, { kind: 'move', x: 48, y: 40 + k });
    return u;
  });
  run(s, 35, () => { for (const u of units) assert.equal(isOnClosedFort(s, u), false, `${u.type}: poza zamkniętymi polami`); });
  for (const [k, u] of units.entries()) assert.ok(Math.hypot(u.x - 48.5, u.y - 40.5 - k) < 0.5, `${u.type}: dotarł przez bramę`);
});

test('uzbrojony Drzewiec nadal robi wyłom we wrogiej fortyfikacji', () => {
  const s = arena();
  for (let y = 38; y <= 42; y++) for (let x = 38; x <= 42; x++) {
    if (Math.max(Math.abs(x - 40), Math.abs(y - 40)) !== 2) continue;
    fort(s, x, y).hp = 12;
  }
  const u = spawnUnit(s, 'treant', 0, 45.5, 40.5);
  u.wild = { home: -1, mode: 'graze', until: 3 };
  orderUnit(s, u, { kind: 'move', x: 40, y: 40 });
  run(s, 40, () => assert.equal(isOnClosedFort(s, u), false, 'do środka dopiero po wyłomie'));
  assert.ok(derived(s).wallCount < 16, 'uzbrojony drzewiec skruszył mur');
  assert.ok(Math.hypot(u.x - 40.5, u.y - 40.5) < 0.5, 'dotarł za mur');
});
