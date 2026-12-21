import test from 'node:test';
import assert from 'node:assert/strict';
import { T } from '../src/content/terrain';
import { createSettlement, makeBuilding } from '../src/sim/build';
import { createWorld } from '../src/sim/mapgen';
import { migrate } from '../src/sim/save';
import { prime } from '../src/sim/sim';
import { exposedBeastSpawn, spawnBeasts } from '../src/sim/tide';
import type { GameState } from '../src/sim/types';
import { derived, flooded, fxQueue, idx, passable, rebuildIndex } from '../src/sim/world';

function arena(): GameState {
  const s = createWorld(9321, 0.85, { names: ['A', 'B'], aiCount: 0 });
  s.units = []; s.buildings = []; s.settlements = []; s.sites = []; s.events = [];
  s.map.terrain.fill(T.LOW); s.map.elev.fill(0.32);
  for (let y = 0; y < s.map.h; y++) for (let x = 0; x < s.map.w; x++) {
    if (x < 2 || y < 2 || x >= s.map.w - 2 || y >= s.map.h - 2) s.map.terrain[idx(s, x, y)] = T.DEEP;
  }
  createSettlement(s, 0, 40, 40, true);
  prime(s);
  s.map.owner.fill(-1); derived(s).territoryVersion++;
  s.flags.frontierBeasts = 1;
  s.time = 1000;
  s.tide.clock = 60; s.tide.cycle = 2; s.tide.level = 0.4;
  s.tide.flavors[0] = 'common';
  fxQueue.length = 0;
  return s;
}

function waves(s: GameState, attempts = 100): number {
  let born = 0;
  for (let k = 0; k < attempts; k++) {
    spawnBeasts(s);
    born += s.units.length;
    s.units = [];
    fxQueue.length = 0;
  }
  return born;
}

test('losowy przypływ i Czarne Słońce nie rodzą istot na zasiedlonych tyłach; dawne zapisy zachowują reguły', () => {
  for (const eclipse of [false, true]) {
    const original = arena();
    // Małe wewnętrzne jezioro 8 pól od osady: historyczny algorytm wybierał jego brzeg.
    for (let y = 36; y <= 44; y++) original.map.terrain[idx(original, 48, y)] = T.DEEP;
    original.map.owner.fill(0); derived(original).territoryVersion++; derived(original).terrainVersion++;
    if (eclipse) original.flags.eclipseUntil = 1100;
    const legacy = structuredClone(original); delete legacy.flags.frontierBeasts;
    assert.ok(waves(legacy) > 0, `odtworzono stary spawn wewnątrz państwa (${eclipse ? 'zaćmienie' : 'przypływ'})`);
    assert.equal(waves(original), 0, 'nowy świat chroni zasiedlone zaplecze');
    assert.equal(migrate(legacy).flags.frontierBeasts, undefined, 'migracja nie dopisuje nowych reguł');
  }
});

test('niezajęta kieszeń za pierścieniem osad nie jest źródłem; otwarcie rubieży odświeża wynik', () => {
  const s = arena();
  for (let y = 32; y <= 48; y++) for (let x = 32; x <= 48; x++) {
    if (Math.max(Math.abs(x - 40), Math.abs(y - 40)) === 8) s.map.owner[idx(s, x, y)] = 0;
  }
  derived(s).territoryVersion++;
  assert.equal(exposedBeastSpawn(s, 40, 40), false, 'niezajęta luka w środku państwa');
  assert.equal(exposedBeastSpawn(s, 52, 40), true, 'odsłonięta dzicz pozostaje groźna');
  s.map.owner[idx(s, 48, 40)] = -1; derived(s).territoryVersion++;
  assert.equal(exposedBeastSpawn(s, 40, 40), true, 'otwarta trasa z zewnętrznej dziczy');
});

test('mury i bramy zamykają źródło za obroną; rozbiórka otwiera drogę, Kotwica chroni lokalnie', () => {
  const s = arena();
  for (let y = 37; y <= 43; y++) for (let x = 37; x <= 43; x++) {
    if (Math.max(Math.abs(x - 40), Math.abs(y - 40)) !== 3) continue;
    s.buildings.push(makeBuilding(s, x === 43 && y === 40 ? 'gate' : 'wall', 0, s.settlements[0].id, x, y, 1));
  }
  rebuildIndex(s);
  assert.equal(exposedBeastSpawn(s, 40, 40), false, 'wróg nie odradza się za ukończoną bramą');
  assert.equal(exposedBeastSpawn(s, 43, 40), false, 'nie powstaje na samym umocnieniu');
  s.buildings = s.buildings.filter(b => b.type !== 'gate'); rebuildIndex(s);
  assert.equal(exposedBeastSpawn(s, 40, 40), true);
  derived(s).anchor[idx(s, 40, 40)] = 1;
  assert.equal(exposedBeastSpawn(s, 40, 40), false, 'lokalna ochrona obejmuje też Czarne Słońce');
});

test('Czarne Słońce szanuje aktywną ochronę przed Mgławcami w nowych światach', () => {
  const s = arena(); s.flags.eclipseUntil = 1100;
  const unprotected = structuredClone(s);
  assert.ok(waves(unprotected) > 0, 'niezabezpieczona rubież nadal jest atakowana');
  s.factions[0].flags.beastWardUntil = 1100;
  assert.equal(waves(s), 0, 'aktywna ochrona nie znika w zaćmieniu');
});

test('jawne gniazdo wewnątrz ziem nadal rodzi istoty, po zniszczeniu przestaje', () => {
  const s = arena(); s.map.owner.fill(0); derived(s).territoryVersion++;
  s.sites.push({ id: s.nextId++, type: 'nest', x: 40, y: 40, hp: 100, visited: false, data: {} });
  assert.ok(waves(s) > 0, 'wyjątek ma widoczne i niszczalne źródło');
  s.sites[0].hp = 0;
  assert.equal(waves(s), 0, 'usunięcie gniazda zabezpiecza ten obszar');
});

test('zewnętrzne wodne brzegi zwykłych światów dają miejsca na fale, nie wyciszają całej mapy', () => {
  for (const seed of [1, 7, 42, 777, 4242, 12345]) {
    const s = createWorld(seed, 0.85, { names: ['A', 'B'], aiCount: 5 });
    s.flags.frontierBeasts = 1;
    prime(s); s.tide.level = 0.42;
    let candidates = 0;
    for (const st of s.settlements) for (let dy = -15; dy <= 15; dy++) for (let dx = -15; dx <= 15; dx++) {
      const x = st.x + dx, y = st.y + dy;
      if (Math.hypot(dx, dy) < 6 || !passable(s, x, y) || !flooded(s, x, y) || !exposedBeastSpawn(s, x, y)) continue;
      let coast = false;
      for (let oy = -3; oy <= 3; oy++) for (let ox = -3; ox <= 3; ox++) {
        if (x + ox >= 0 && y + oy >= 0 && x + ox < s.map.w && y + oy < s.map.h && s.map.terrain[idx(s, x + ox, y + oy)] === T.DEEP) coast = true;
      }
      if (coast) candidates++;
    }
    assert.ok(candidates > 0, `${seed}: pozostało miejsce na realne zagrożenie`);
  }
});

test('fala jest deterministyczna po zapisie i ostrzega gracza najwyżej raz na przypływ', () => {
  const a = arena(); a.flags.eclipseUntil = 1100;
  const b = migrate(JSON.parse(JSON.stringify(a)) as GameState); prime(b);
  // Prime odbudowuje ziemie; oba światy muszą mieć te same granice.
  prime(a);
  for (let k = 0; k < 15; k++) { spawnBeasts(a); spawnBeasts(b); }
  assert.deepEqual(a.units, b.units);
  assert.equal(a.rng, b.rng);
  assert.deepEqual(a.log, b.log);
  assert.equal(a.log.filter(e => e.text.includes('wychodzą z dziczy')).length, 1);
});
