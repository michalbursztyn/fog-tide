// Ustawienia partii: domyślne nie zmieniają świata, każda opcja działa i świat żyje kilka minut.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createWorld } from '../src/sim/mapgen';
import { createMatch, defaultSetup, normalizeSetup, readSetup, seedFrom, setupSummary, SETUP, type MatchSetup } from '../src/sim/setup';
import { prime, tick } from '../src/sim/sim';
import { fxQueue } from '../src/sim/world';
import { T } from '../src/content/terrain';
import { SITES } from '../src/content/sites';
import type { GameState } from '../src/sim/types';

const pick = (over: Partial<Record<keyof MatchSetup, string>>): MatchSetup => {
  const s = defaultSetup();
  for (const [k, id] of Object.entries(over)) {
    const g = SETUP.find((x) => x.key === k)!;
    s[g.key] = g.options.findIndex((o) => o.id === id);
    assert.ok(s[g.key] >= 0, `${k}=${id}`);
  }
  return s;
};
const strip = (s: GameState) => {
  const c = structuredClone(s);
  for (const k of Object.keys(c.flags)) if (k.startsWith('setup_')) delete c.flags[k];
  return JSON.stringify(c);
};
const run = (s: GameState, seconds: number) => {
  prime(s);
  for (let i = 0; i < seconds * 10 && !s.outcome; i++) {
    s.events = [];
    tick(s);
    fxQueue.length = 0;
  }
};
const count = (s: GameState, t: number) => s.map.terrain.filter((x) => x === t).length;

test('domyślne ustawienia dają dokładnie ten sam świat co dotąd', () => {
  for (const seed of [1, 777, 4242]) assert.equal(strip(createMatch(seed, defaultSetup())), JSON.stringify(createWorld(seed, 0.85)));
});

test('te same ziarno i ustawienia dają ten sam świat', () => {
  const setup = pick({ size: 'large', shape: 'marsh', rivals: 'glass', start: 'rich', pace: 'calm' });
  assert.equal(JSON.stringify(createMatch(99, setup)), JSON.stringify(createMatch(99, setup)));
  assert.deepEqual(readSetup(createMatch(99, setup)), setup);
});

test('rozmiar mapy zmienia wymiary, a miejsca jedyne w swoim rodzaju zostają pojedyncze', () => {
  for (const [id, w, h] of [['small', 88, 64], ['normal', 107, 107], ['large', 144, 104]] as const) {
    for (const seed of [3, 777]) {
      const s = createMatch(seed, pick({ size: id }));
      assert.equal(s.map.w, w);
      assert.equal(s.map.h, h);
      assert.equal(s.map.terrain.length, w * h);
      assert.equal(s.settlements.filter((st) => st.isCapital).length, 6, `${id}/${seed}: gracz i pięć siedzib SI (społeczności mogą mieć też placówki)`);
      for (const def of Object.values(SITES)) {
        const n = s.sites.filter((x) => x.type === def.id).length;
        if (def.count[1] === 1) assert.ok(n <= 1, `${def.id} na mapie ${id}: ${n}`);
      }
    }
  }
  const small = createMatch(5, pick({ size: 'small' })).sites.length;
  const large = createMatch(5, pick({ size: 'large' })).sites.length;
  assert.ok(large > small, `duża mapa ma więcej miejsc (${large} > ${small})`);
});

test('ukształtowanie zmienia proporcje terenów', () => {
  const base = createMatch(11, defaultSetup());
  const marsh = createMatch(11, pick({ shape: 'marsh' }));
  const high = createMatch(11, pick({ shape: 'highland' }));
  assert.ok(count(marsh, T.LOW) > count(base, T.LOW) * 1.3, 'rozlewiska: więcej nizin');
  assert.ok(count(high, T.LOW) < count(base, T.LOW) * 0.8, 'wyżyny: mniej nizin');
  assert.ok(count(high, T.HILLS) + count(high, T.MOUNT) > count(base, T.HILLS) + count(base, T.MOUNT), 'wyżyny: więcej wzgórz i gór');
});

test('jeden rywal: druga cywilizacja nie bierze udziału, gra toczy się dalej', () => {
  for (const [id, gone] of [['spore', 2], ['glass', 1]] as const) {
    const s = createMatch(21, pick({ rivals: id }));
    assert.equal(s.factions[gone].alive, false);
    assert.equal(s.factions[gone].ai, null);
    assert.equal(s.settlements.filter((x) => x.faction === gone).length, 0);
    assert.equal(s.settlements.filter((st) => st.isCapital).length, 2);
    run(s, 240);
    assert.equal(s.outcome, null, 'brak przedwczesnego zwycięstwa');
    assert.ok(s.settlements.some((x) => x.faction === 3 - gone), 'rywal żyje');
  }
});

test('start i tempo', () => {
  const poor = createMatch(8, pick({ start: 'poor' }));
  assert.deepEqual(poor.factions[0].res, { food: 35, mat: 25, ess: 0 });
  const rich = createMatch(8, pick({ start: 'rich' }));
  assert.equal(rich.factions[0].res.food, 160);
  assert.equal(rich.units.filter((u) => u.faction === 0 && u.type === 'settlers').length, 1);
  const calm = createMatch(8, pick({ pace: 'calm' }));
  for (const f of calm.factions) if (f.ai) assert.ok(f.ai.attackAt >= 1200);
  run(calm, 30);
  assert.equal(calm.outcome, null);
});

test('małe i duże mapy żyją kilka minut', () => {
  for (const id of ['small', 'large']) {
    const s = createMatch(31, pick({ size: id, shape: id === 'small' ? 'highland' : 'marsh' }));
    run(s, 300);
    assert.ok(s.factions.filter((f) => f.alive).length >= 2);
    assert.ok((s.chronicle?.samples.length ?? 0) >= 5);
  }
});

test('opis ustawień, ziarno i odczyt', () => {
  assert.equal(setupSummary(defaultSetup()), 'Normalny');
  assert.equal(setupSummary(pick({ size: 'large', rivals: 'spore' })), 'Normalny · rozmiar mapy: duża · rywale: grzybnia');
  assert.equal(seedFrom('123'), 123);
  assert.equal(seedFrom(' latarnia '), seedFrom('latarnia'));
  assert.deepEqual(normalizeSetup({ size: 9, shape: 2 } as Partial<MatchSetup>), { ...defaultSetup(), shape: 2 });
  assert.equal(readSetup(createWorld(1, 0.85)), null, 'stare partie nie mają ustawień');
});
