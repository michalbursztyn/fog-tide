import test from 'node:test';
import assert from 'node:assert/strict';
import { createWorld } from '../src/sim/mapgen';
import { prime, tick } from '../src/sim/sim';
import { makeBuilding, spawnUnit } from '../src/sim/build';
import { cmdMove, cmdStop, cmdAttack } from '../src/sim/commands';
import { advanceArmyOrders, applyReadyArmyOrders, armySaveState, armyPlanningStats, hasArmyWork, routePending, withDeferredArmyOrders } from '../src/sim/army-orders';
import { navigationGrid, navigationGoal, CostField, RouteSearch } from '../src/sim/navigation';
import { resumeArmyOrders } from '../server/army-planner';
import { ownedChanges, type OwnedTracker } from '../server/motion';
import { T, TERRAIN } from '../src/content/terrain';
import { derived, rebuildIndex, fxQueue, wallBlock } from '../src/sim/world';
import { breachCost } from '../src/sim/units';
import { updateUnits } from '../src/sim/units';
import type { GameState, Unit } from '../src/sim/types';
import { setTruce } from '../src/sim/diplomacy';

function arena(count = 32) {
  const s = createWorld(9031, .85, { names: ['A', 'B'], aiCount: 0 });
  s.map.terrain.fill(T.MEADOW); s.map.elev.fill(.9); s.map.explored.fill(1);
  s.units = []; s.buildings = []; s.sites = []; s.events = [];
  for (let i = 0; i < count; i++) spawnUnit(s, i % 3 === 0 ? 'herbalist' : 'warden', 0, 15.5 + i % 8, 25.5 + Math.floor(i / 8));
  prime(s); fxQueue.length = 0;
  return s;
}
function drain(s: GameState) {
  for (let guard = 0; hasArmyWork(s); guard++) {
    assert.ok(guard < 100000, 'planner converges');
    assert.ok(advanceArmyOrders(s, 31) <= 31, 'each search respects its work quantum');
  }
  applyReadyArmyOrders(s);
}
function wall(s: GameState, x: number, y: number, faction = 0, type = 'wall') {
  const b = makeBuilding(s, type, faction, s.settlements[0].id, x, y, 1);
  s.buildings.push(b); rebuildIndex(s); return b;
}
function legal(s: GameState, u: Unit) {
  const { w } = s.map;
  // Independent oracle: authoritative collision rules, not the planner's own grid.
  const open = (cell: number, breach = true) => TERRAIN[s.map.terrain[cell]].passable
    && (wallBlock(s, cell, u.faction) === 0 || breach && wallBlock(s, cell, u.faction) === 2 && breachCost(u.type) > 0);
  let previous = Math.floor(u.y) * w + Math.floor(u.x);
  const seen = new Set<number>([previous]);
  for (const cell of u.path) {
    const x = previous % w, y = Math.floor(previous / w), nx = cell % w, ny = Math.floor(cell / w);
    assert.ok(Math.abs(x - nx) <= 1 && Math.abs(y - ny) <= 1 && cell !== previous, 'adjacent steps');
    assert.ok(open(cell), 'terrain/fort allowed by authoritative collision rules');
    if (x !== nx && y !== ny) { assert.ok(open(y * w + nx, false)); assert.ok(open(ny * w + x, false)); }
    assert.equal(seen.has(cell), false, 'no loops in shared corridor or connector');
    seen.add(cell); previous = cell;
  }
}

test('army planner shares the long route but preserves individual formation goals and applies only at an explicit boundary', () => {
  const s = arena(125), units = [...s.units];
  // A lake forces a real detour; near slots must not cut across the obstacle.
  for (let y = 15; y < 65; y++) for (let x = 45; x < 49; x++) s.map.terrain[y * s.map.w + x] = T.DEEP;
  derived(s).terrainVersion++;
  withDeferredArmyOrders(s, () => cmdMove(s, units, 85, 40));
  assert.equal(armyPlanningStats(s).pending, 125);
  while (hasArmyWork(s)) advanceArmyOrders(s, 127);
  assert.ok(units.every(u => !u.path.length && routePending(u)), 'background work never installs a path mid-tick');
  applyReadyArmyOrders(s);
  assert.equal(armyPlanningStats(s).pending, 0);
  for (const u of units) {
    legal(s, u); assert.ok(u.order?.kind === 'move');
    assert.equal(u.path.at(-1), u.order.y * s.map.w + u.order.x, 'own formation slot reached');
  }
});

test('replacement, split selection, stop and death cannot resurrect old work', () => {
  const s = arena(), units = [...s.units], half = units.slice(0, 16);
  withDeferredArmyOrders(s, () => cmdMove(s, units, 90, 90));
  advanceArmyOrders(s, 23);
  withDeferredArmyOrders(s, () => cmdMove(s, half, 30, 70));
  cmdStop(s, units.slice(16, 24)); units[31].hp = 0;
  drain(s);
  for (const u of half) { assert.ok(u.order?.kind === 'move'); assert.ok(u.order.y > 60); legal(s, u); }
  for (const u of units.slice(16, 24)) { assert.equal(u.order, null); assert.deepEqual(u.path, []); }
  for (const u of units.slice(24, 31)) { assert.ok(u.order?.kind === 'move'); assert.ok(u.order.x > 80); legal(s, u); }
  assert.deepEqual(units[31].path, []);
  assert.ok(armyPlanningStats(s).replaced >= 16);
});

test('uncompleted replacement orders keep the committed march instead of freezing units under rapid clicking', () => {
  const s = arena(16), units = [...s.units];
  cmdMove(s, units, 70, 30);
  const before = units.map(u => ({ x: u.x, y: u.y }));
  for (let i = 0; i < 20; i++) {
    withDeferredArmyOrders(s, () => cmdMove(s, units, i % 2 ? 80 : 70, 60));
    // Deliberately prevent the replacement from completing: a harder phase than normal 100 ms clicks.
    advanceArmyOrders(s, 1); updateUnits(s, .1); s.time += .1;
  }
  assert.ok(units.every((u, i) => Math.hypot(u.x - before[i].x, u.y - before[i].y) > .5));
  drain(s); assert.equal(armyPlanningStats(s).pending, 0);
  for (const u of units) legal(s, u);
});

test('new walls invalidate ready work, gates and disconnected civilians keep their movement permissions', () => {
  const s = arena(24), units = [...s.units];
  withDeferredArmyOrders(s, () => cmdMove(s, units, 55, 30));
  while (hasArmyWork(s)) advanceArmyOrders(s, 251);
  for (let y = 0; y < s.map.h; y++) wall(s, 40, y);
  applyReadyArmyOrders(s);
  assert.ok(hasArmyWork(s), 'changed topology restarts work at the boundary');
  drain(s);
  for (const u of units) { legal(s, u); assert.ok(u.path.every(cell => cell % s.map.w < 40), 'sealed own wall stays sealed'); }
  const gate = s.buildings.find(b => b.x === 40 && b.y === 30)!; gate.type = 'gate'; rebuildIndex(s);
  withDeferredArmyOrders(s, () => cmdMove(s, units, 55, 30)); drain(s);
  for (const u of units) { legal(s, u); assert.ok(u.path.some(cell => cell % s.map.w > 40), 'own gate opens a route'); }
});

test('reverse cost field uses destination terrain, mist and breach costs; interleaved searches do not share heap state', () => {
  const s = arena(0), w = s.map.w;
  s.map.terrain.fill(T.DEEP);
  for (let x = 5; x <= 10; x++) s.map.terrain[10 * w + x] = T.MEADOW;
  s.map.terrain[10 * w + 8] = T.FOREST;
  s.map.elev[10 * w + 7] = 0; derived(s).anchor.fill(0); s.tide.level = .5;
  const grid = navigationGrid(s, { faction: 0, avoidMist: true, breach: 0 }), goal = 10 * w + 10, start = 10 * w + 5;
  const field = new CostField(grid, s.map.terrain, goal), search = new RouteSearch(grid, s.map.terrain, start, goal);
  while (!field.done || !search.done) { if (!field.done) assert.ok(field.step(1) <= 1); if (!search.done) assert.ok(search.step(1) <= 1); }
  const path = search.path(), expected = path.reduce((sum, cell) => sum + TERRAIN[s.map.terrain[cell]].cost + grid.cost[cell], 0);
  assert.equal(expected, 4 + 4 * TERRAIN[T.MEADOW].cost + TERRAIN[T.FOREST].cost, 'one flooded cell adds exactly four to five destination costs');
  assert.equal(field.distance[start], expected);
  assert.deepEqual(field.path(start), path);
  assert.equal(search.complete, true);
  assert.equal(navigationGoal(grid, 100, 100), -1);
});

test('armed and unarmed classes remain separate, and a new truce never turns a breach route into an illegal crossing', () => {
  const s = arena(24), units = [...s.units];
  for (let y = 0; y < s.map.h; y++) wall(s, 40, y, 4, y === 30 ? 'gate' : 'wall');
  withDeferredArmyOrders(s, () => cmdMove(s, units, 55, 30)); drain(s);
  for (const u of units) {
    legal(s, u);
    if (u.type === 'herbalist') assert.ok(u.path.every(cell => cell % s.map.w < 40));
    else assert.ok(u.path.some(cell => cell % s.map.w > 40));
  }
  withDeferredArmyOrders(s, () => cmdMove(s, units, 55, 30));
  while (hasArmyWork(s)) advanceArmyOrders(s, 127);
  setTruce(s, 0, 4, 300); applyReadyArmyOrders(s); drain(s);
  for (const u of units) { legal(s, u); assert.ok(u.path.every(cell => cell % s.map.w < 40), 'truce is not permission to use an enemy gate'); }
});

test('attack orders use a common target while unarmed support keeps its previous command', () => {
  const s = arena(24), mine = [...s.units], target = spawnUnit(s, 'warden', 4, 80.5, 35.5);
  rebuildIndex(s);
  withDeferredArmyOrders(s, () => cmdAttack(s, mine, target.id)); drain(s);
  for (const u of mine) {
    if (u.type === 'herbalist') assert.equal(u.order, null);
    else { assert.equal(u.order?.kind, 'attack'); assert.ok(u.path.length > 0); legal(s, u); }
  }
});

test('save during pending work reconstructs from the existing order; newest seq is acknowledged as motion only after a route is ready', () => {
  const s = arena(12), unit = s.units[0], orders = new Map([[unit.id, 5]]), tracker: OwnedTracker = new Map();
  cmdMove(s, s.units, 40, 30);
  const committed = unit.path;
  ownedChanges(s, 0, orders, 1, tracker);
  withDeferredArmyOrders(s, () => cmdMove(s, s.units, 70, 30)); orders.set(unit.id, 6);
  const pending = ownedChanges(s, 0, orders, 1, tracker).owned.find(sample => sample.id === unit.id);
  assert.ok(!pending || pending.seq < 6, 'receipt is not a ready trajectory');
  const restored = JSON.parse(JSON.stringify(armySaveState(s))) as GameState;
  assert.deepEqual(restored.units[0].path, []);
  assert.equal(unit.path, committed, 'saving does not erase the live committed march');
  prime(restored); resumeArmyOrders(restored); drain(restored);
  assert.ok(restored.units.every(u => u.path.length > 0 && !routePending(u)));
  drain(s);
  assert.equal(ownedChanges(s, 0, orders, 1, tracker).owned.find(sample => sample.id === unit.id)!.seq, 6);
  const before = { x: unit.x, y: unit.y }; tick(s);
  assert.ok(Math.hypot(unit.x - before.x, unit.y - before.y) < 1, 'no teleport at plan application');
});
