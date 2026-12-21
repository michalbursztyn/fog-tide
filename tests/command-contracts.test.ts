import test from 'node:test';
import assert from 'node:assert/strict';
import { isCommandKind } from '../src/contracts/commands';
import { applyAction } from '../server/actions';
import { createWorld } from '../src/sim/mapgen';
import { prime } from '../src/sim/sim';

test('kontrakt rozkazów nie uznaje pól prototypu za polecenia', () => {
  for (const name of ['toString', '__proto__', 'constructor', 'unknown', null, 4]) assert.equal(isCommandKind(name), false);
  assert.equal(isCommandKind('move'), true);
  assert.equal(isCommandKind('plan'), true);
});

test('dokładne typy klienta nie zastępują walidacji danych i własności na serwerze', () => {
  const s = createWorld(777, .85, { names: ['A', 'B'], aiCount: 2 });
  prime(s);
  const context = { offers: [], nextOffer: 1 }, other = s.units.find(u => u.faction === 4)!;
  assert.ok(other);
  for (const command of [
    { kind: 'move', units: [other.id], x: 10, y: 10 },
    { kind: 'move', units: 'all', x: 10, y: 10 },
    { kind: 'build', type: 'farm', x: NaN, y: 10 },
    { kind: 'plan', op: 'pause', on: 'true' },
    { kind: 'surrender', confirm: false },
    { kind: 'toString' },
  ]) assert.throws(() => applyAction(s, 0, command, context));
  assert.equal(s.factions[0].alive, true);
  assert.equal(s.outcome, null);
  assert.equal(context.offers.length, 0);
});
