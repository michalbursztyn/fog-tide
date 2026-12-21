import test from 'node:test';
import assert from 'node:assert/strict';
import { createWorld } from '../src/sim/mapgen';
import { migrate } from '../src/sim/save';
import { prime, tick } from '../src/sim/sim';
import { derived, fxQueue } from '../src/sim/world';
import { newKnowledge, project } from '../server/view';

function world(time: number) {
  const s = createWorld(777, 1, { names: ['A', 'B'], aiCount: 0 });
  Object.assign(s.flags, { nextCalm: 1e9, nextGlassRain: 1e9, nextEclipse: 1e9, shellbackNext: 1e9, caravanNext: 1e9, nextCaravan: 1e9 });
  s.time = time; prime(s); fxQueue.length = 0;
  return s;
}

test('nowy zegar: gospodarka nalicza się raz na pełną sekundę, także przy granicach dokładności liczb', () => {
  for (const start of [3.8, 63.8, 255.8, 511.8, 1023.8, 4095.8]) {
    const s = world(start), at: number[] = [];
    for (let n = 0; n < 24; n++) {
      const before = derived(s).rates[0]; tick(s); fxQueue.length = 0;
      if (before !== derived(s).rates[0]) at.push(s.time);
    }
    assert.deepEqual(at, [Math.ceil(start), Math.ceil(start) + 1, Math.ceil(start) + 2]);
  }
});

test('zapis nowego zegara i oba prywatne widoki zachowują regułę; wznowienie jest deterministyczne', () => {
  const a = world(63.8), b = migrate(JSON.parse(JSON.stringify(a)));
  assert.equal(b.flags.preciseTicks, 1); prime(b);
  for (const actor of a.multiplayer!.humans) assert.equal(project(a, actor, newKnowledge(a), { offers: [], nextOffer: 1 }).flags.preciseTicks, 1);
  for (let n = 0; n < 30; n++) { tick(a); tick(b); fxQueue.length = 0; }
  assert.equal(JSON.stringify(a), JSON.stringify(b));
});

test('dawny świat v9 nie dostaje nowego zegara przy migracji i zachowuje poprzedni przebieg', () => {
  const a = world(3.8); delete a.flags.preciseTicks;
  const b = migrate(JSON.parse(JSON.stringify(a))); prime(b);
  assert.equal(b.flags.preciseTicks, undefined);
  const at: number[] = [];
  for (let n = 0; n < 24; n++) {
    const before = derived(a).rates[0]; tick(a); tick(b); fxQueue.length = 0;
    if (before !== derived(a).rates[0]) at.push(a.time);
  }
  assert.deepEqual(at, [4, 4.1, 5, 6], 'utrwalony reproducer poprzedniego naliczania');
  assert.equal(JSON.stringify(a), JSON.stringify(b));
});
