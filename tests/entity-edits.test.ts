import test from 'node:test';
import assert from 'node:assert/strict';
import { createWorld } from '../src/sim/mapgen';
import { prime, tick } from '../src/sim/sim';
import { updateVision } from '../src/sim/vision';
import { delta, newKnowledge, project } from '../server/view';
import { applyEntities, type EntityKey } from '../src/net/entity-patch';
import { fxQueue } from '../src/sim/world';
import type { GameState } from '../src/sim/types';

const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value));
const keys: EntityKey[] = ['units', 'buildings', 'sites', 'settlements', 'factions'];
const withoutPositions = (s: GameState) => s.units.map(({ x: _x, y: _y, ...rest }) => rest);
const context = { offers: [], nextOffer: 1 };

test('compact patches reproduce every public entity field for both players, without repeating unit positions', () => {
  const s = createWorld(927, .85, { names: ['A', 'B'], aiCount: 5 }); prime(s);
  const memories = [newKnowledge(s), newKnowledge(s)], actors = [0, 4];
  let previous = actors.map((actor, i) => project(s, actor, memories[i], context));
  const clients = clone(previous);
  let edits = 0;
  for (let step = 0; step < 400; step++) {
    tick(s); fxQueue.length = 0; if (step % 2) continue; updateVision(s);
    for (let i = 0; i < actors.length; i++) {
      const next = project(s, actors[i], memories[i], context), patch = clone(delta(previous[i], next, true));
      for (const key of keys) if (key in patch) {
        edits += (patch[key] as { edit?: unknown[] }).edit?.length ?? 0;
        applyEntities(clients[i], key, patch[key]);
      }
      assert.deepEqual(withoutPositions(clients[i]), withoutPositions(clone(next)));
      for (const key of keys.filter(key => key !== 'units')) assert.deepEqual(clients[i][key], clone(next[key]));
      previous[i] = next;
    }
  }
  assert.ok(edits > 0, 'exercise field edits rather than only full object replacement');
});

test('field edits preserve object identity and delete optional values without rebuilding an unrelated index', () => {
  const s = createWorld(927, .85, { names: ['A', 'B'], aiCount: 0 }); prime(s);
  const previous = project(s, 0, newKnowledge(s), context), client = clone(previous), next = clone(previous);
  next.units[0].hp--; next.units[0].breach = 987;
  const before = client.units[0], patch = delta(previous, next, true);
  const objectPatch = patch.units as { set: unknown[]; edit: unknown[] };
  assert.equal(objectPatch.set.length, 0);
  assert.equal(applyEntities(client, 'units', objectPatch), false);
  assert.equal(client.units[0], before); assert.equal(before.hp, next.units[0].hp); assert.equal(before.breach, 987);
  const after = clone(next); delete after.units[0].breach;
  applyEntities(client, 'units', delta(next, after, true).units);
  assert.equal('breach' in before, false);
  assert.ok(JSON.stringify(objectPatch).length < JSON.stringify(delta(previous, next).units).length);
});

test('malformed field edits cannot partially mutate entities or modify identity/prototypes', () => {
  const s = createWorld(927, .85, { names: ['A', 'B'], aiCount: 0 }); prime(s);
  const id = s.units[0].id, original = clone(s.units);
  for (const edit of [
    [[id, { hp: 1 }], [99999999, { hp: 2 }]],
    [[id, { id: 999 }]],
    [[id, JSON.parse('{"__proto__":{"polluted":true}}')]],
    [[id, {}, ['constructor']]],
  ]) assert.throws(() => applyEntities(s, 'units', { set: [], del: [], edit }));
  assert.deepEqual(s.units, original);
  assert.equal((Object.prototype as { polluted?: boolean }).polluted, undefined);
});
