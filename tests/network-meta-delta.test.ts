import test from 'node:test';
import assert from 'node:assert/strict';
import { createWorld } from '../src/sim/mapgen';
import { prime } from '../src/sim/sim';
import { updateVision } from '../src/sim/vision';
import { power } from '../src/sim/diplomacy';
import { delta, newKnowledge, project } from '../server/view';
import type { GameState } from '../src/sim/types';

const context = { offers: [], nextOffer: 1 };
const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value));

test('patch network: unchanged metadata is omitted, changed and emptied values merge without losing state', () => {
  const s = createWorld(1201, .85, { names: ['A', 'B'], aiCount: 5 });
  prime(s); updateVision(s);
  const initial = project(s, 0, newKnowledge(s), context);
  const client = clone(initial.network!);
  let previous = initial;
  const next = clone(initial);
  assert.deepEqual(delta(previous, next).network, {});
  const changes: Partial<NonNullable<GameState['network']>>[] = [
    { rates: { food: 2, mat: 3, ess: 0 } },
    { offers: [{ id: 17, from: 4, kind: 'truce', expires: 200 }] },
    { strength: { 4: 'podobna do twojej' } },
    { humans: [0, 4, 5] },
    { offers: [], strength: {}, rates: { food: 0, mat: 0, ess: 0 }, humans: [] },
  ];
  for (const change of changes) {
    const current = clone(previous);
    Object.assign(current.network!, change);
    const metadata = delta(previous, current).network;
    assert.deepEqual(metadata, change);
    Object.assign(client, clone(metadata));
    assert.deepEqual(client, current.network);
    previous = current;
  }
});

test('private strength labels remain equal to military power and remembered contact for every player', () => {
  const s = createWorld(1201, .85, { names: ['A', 'B'], aiCount: 5 });
  prime(s); updateVision(s);
  for (const actor of s.multiplayer!.humans) {
    const memory = newKnowledge(s), view = project(s, actor, memory, context);
    const expected: Record<number, string> = {}, swap = (f: number) => f === actor ? 0 : f === 0 ? actor : f;
    for (const f of s.factions) if (f.id !== actor && f.id !== 3) {
      const contact = Object.values(memory.settlements).some(st => st.faction === f.id);
      const ratio = (power(s, f.id) + 1) / (power(s, actor) + 1);
      expected[swap(f.id)] = !contact ? 'nieznana' : ratio > 1.6 ? 'znacznie większa od twojej' : ratio > 1.15 ? 'większa od twojej' : ratio > .85 ? 'podobna do twojej' : ratio > .55 ? 'mniejsza od twojej' : 'znacznie mniejsza od twojej';
    }
    assert.deepEqual(view.network!.strength, expected);
  }
});
