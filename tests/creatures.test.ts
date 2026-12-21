// Dźwigacz: pojawia się, wędruje, na postoju daje plon samotnemu oddziałowi, nie przy sporze;
// nikt nie atakuje go samoczynnie; śmierć daje łup, wylew mgły i Mgławce.
import test from 'node:test';
import assert from 'node:assert/strict';
import { T } from '../src/content/terrain';
import { BEAST_FACTION } from '../src/content/factions';
import { createWorld } from '../src/sim/mapgen';
import { prime, tick } from '../src/sim/sim';
import { createSettlement, spawnUnit } from '../src/sim/build';
import { CARAVAN_FROM, caravanGoods, creaturesTick, shellback, SHELLBACK_BOUNTY, SHELLBACK_FROM } from '../src/sim/creatures';
import { attackMult } from '../src/sim/units';
import { damage } from '../src/sim/units';
import { flooded, fxQueue } from '../src/sim/world';
import type { GameState } from '../src/sim/types';

const A = 0;
const B = 4;

function arena(legacyCaravans = false): GameState {
  const s = createWorld(4242, 0.85, { names: ['A', 'B'], aiCount: 0 });
  if (legacyCaravans) delete s.flags.retiredCaravans;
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
  for (const f of s.factions) f.res = { food: 500, mat: 500, ess: 500 };
  Object.assign(s.flags, { nextCalm: 1e9, nextGlassRain: 1e9, nextCaravan: 1e9, nextEclipse: 1e9 });
  createSettlement(s, A, 30, 40, true).pop = 20;
  createSettlement(s, B, 100, 40, true).pop = 20;
  prime(s);
  fxQueue.length = 0;
  return s;
}

test('Dźwigacz wychodzi z mgły po 20. minucie i idzie na postój', () => {
  const s = arena();
  s.time = SHELLBACK_FROM - 10;
  creaturesTick(s);
  assert.equal(shellback(s), undefined);
  s.time = SHELLBACK_FROM;
  creaturesTick(s);
  const sb = shellback(s)!;
  assert.ok(sb);
  assert.equal(sb.faction, BEAST_FACTION);
  assert.equal(sb.order?.kind, 'move');
});

test('na postoju plon dostaje samotny oddział; przy sporze nikt; wieże i wojsko nie atakują go same', () => {
  const s = arena();
  s.time = SHELLBACK_FROM;
  creaturesTick(s);
  const sb = shellback(s)!;
  sb.order = null;
  sb.path = [];
  sb.x = 65.5;
  sb.y = 40.5;
  for (let i = 0; i < 6; i++) spawnUnit(s, 'warden', A, 64 + (i % 3) * 0.8, 42 + Math.floor(i / 3) * 0.6);
  creaturesTick(s); // zaczyna postój
  const ess = s.factions[A].res.ess;
  s.time += 1;
  creaturesTick(s);
  assert.ok(s.factions[A].res.ess > ess, 'samotny oddział zbiera plon');
  for (let i = 0; i < 20; i++) tick(s);
  assert.ok(sb.hp >= 2000 - 1, 'nikt go nie atakuje samoczynnie');
  for (let i = 0; i < 3; i++) spawnUnit(s, 'shard', B, 66 + i * 0.6, 39);
  const ess2 = s.factions[A].res.ess;
  s.time += 1;
  creaturesTick(s);
  assert.equal(s.factions[A].res.ess, ess2, 'przy sporze nikt nie zbiera');
});

test('śmierć Dźwigacza: łup dla zabójcy, wylew mgły i Mgławce', () => {
  const s = arena();
  s.time = SHELLBACK_FROM;
  creaturesTick(s);
  const sb = shellback(s)!;
  sb.x = 65.5;
  sb.y = 40.5;
  const before = s.factions[A].res.ess;
  damage(s, null, A, sb, 99999);
  assert.equal(shellback(s), undefined);
  assert.equal(s.factions[A].res.ess, before + SHELLBACK_BOUNTY.ess);
  assert.equal(flooded(s, 65, 40), true);
  assert.ok(s.units.filter((u) => u.type === 'mistbeast').length >= 3);
});

test('Karawana Bez Twarzy: idzie do stolicy, dowozi towary; napad daje łup i Klątwę Masek', () => {
  const s = arena(true);
  s.time = CARAVAN_FROM;
  creaturesTick(s);
  const cv = s.units.find((u) => u.type === 'caravan' && u.hp > 0)!;
  assert.ok(cv, 'karawana wyrusza');
  assert.equal(cv.order?.kind, 'move');
  const goal = s.settlements.find((st) => st.id === s.flags.caravanGoal)!;
  // dojście: stawiamy wozy przy celu
  cv.x = goal.x + 0.5;
  cv.y = goal.y + 2.5;
  const before = s.factions[goal.faction].res.mat;
  s.time += 1;
  creaturesTick(s);
  assert.equal(cv.hp, 0);
  assert.equal(s.factions[goal.faction].res.mat, before + caravanGoods(s).mat);
  // następna karawana: napad
  s.time = s.flags.caravanNext;
  creaturesTick(s);
  const cv2 = s.units.find((u) => u.type === 'caravan' && u.hp > 0)!;
  const raider = [A, B].find((f) => f !== s.settlements.find((st) => st.id === s.flags.caravanGoal)!.faction)!;
  const w = spawnUnit(s, 'warden', raider, 50, 50);
  const base = attackMult(s, w);
  const ess = s.factions[raider].res.ess;
  damage(s, null, raider, cv2, 99999);
  assert.ok(s.factions[raider].res.ess > ess, 'łup dla napastnika');
  assert.ok(attackMult(s, w) < base * 0.9, 'Klątwa Masek');
});

test('Karawana i Dźwigacz nie kruszą murów: obchodzą je, a karawana do zamkniętej stolicy handluje na jej ziemiach', async () => {
  const { makeBuilding } = await import('../src/sim/build');
  const { rebuildIndex } = await import('../src/sim/world');
  const { breachCost } = await import('../src/sim/units');
  assert.equal(breachCost('caravan'), 0);
  assert.equal(breachCost('shellback'), 0);
  assert.ok(breachCost('leviathan') > 0);
  const s = arena(true);
  // stolica B zamknięta pełnym pierścieniem murów z bramami
  const st = s.settlements.find((x) => x.faction === B)!;
  for (let dy = -4; dy <= 4; dy++)
    for (let dx = -4; dx <= 4; dx++) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) !== 4) continue;
      s.buildings.push(makeBuilding(s, dx === 0 || dy === 0 ? 'gate' : 'wall', B, st.id, st.x + dx, st.y + dy, 1));
    }
  rebuildIndex(s);
  s.flags.caravanCount = 0; // pierwsza karawana idzie do frakcji o indeksie 1 w kolejności (tu: B)
  s.time = CARAVAN_FROM;
  creaturesTick(s);
  const cv = s.units.find((u) => u.type === 'caravan' && u.hp > 0)!;
  const goal = s.settlements.find((x) => x.id === s.flags.caravanGoal)!;
  assert.equal(goal.faction, B);
  s.factions[B].res.mat = 0;
  const before = s.factions[B].res.mat;
  const walls = s.buildings.map((b) => b.hp);
  for (let k = 0; k < 4000 && cv.hp > 0; k++) tick(s);
  assert.equal(cv.hp, 0, 'karawana dotarła');
  assert.ok(s.factions[B].res.mat > before, 'towary dowiezione');
  assert.deepEqual(s.buildings.map((b) => b.hp), walls, 'mury nietknięte');
});

test('Mgławiec bez celu krąży po zalanym lądzie zamiast stać na brzegu', async () => {
  const { updateUnits } = await import('../src/sim/units');
  const s = arena();
  // zalany pas nizin przy głębi, z dala od osad
  for (let y = 10; y <= 20; y++)
    for (let x = 50; x <= 70; x++) {
      const i = y * s.map.w + x;
      s.map.terrain[i] = x < 53 ? T.DEEP : T.LOW;
      s.map.elev[i] = x < 53 ? 0.1 : 0.32;
    }
  s.tide.level = 0.4;
  const beast = spawnUnit(s, 'mistbeast', BEAST_FACTION, 56.5, 15.5);
  const x0 = beast.x, y0 = beast.y;
  let moved = 0;
  for (let k = 0; k < 100; k++) {
    s.time = Math.round((s.time + 0.1) * 1000) / 1000;
    updateUnits(s, 0.1);
    moved = Math.max(moved, Math.hypot(beast.x - x0, beast.y - y0));
  }
  assert.ok(moved > 1.5, `Mgławiec ruszył (${moved.toFixed(2)} pola)`);
  assert.ok(beast.hp > 0 && beast.dryTime === 0, 'krąży po zalanym lądzie');
});

test('Śpiący Legion: strzeżony nic nie daje; po pokonaniu strażników krąg obejmuje granica i budzi wojowników', async () => {
  const { holdTick, holderOf } = await import('../src/sim/resonance');
  const s = arena();
  s.sites.push({ id: 880001, type: 'legion', x: 33, y: 40, visited: false, data: {}, hp: 0 });
  const guard = spawnUnit(s, 'warden_of_deep', BEAST_FACTION, 33.5, 41.5);
  guard.bound = true;
  assert.equal(s.map.owner[40 * s.map.w + 33], A);
  s.time = 100;
  for (let k = 0; k < 90; k++) holdTick(s, 1);
  creaturesTick(s);
  assert.equal(holderOf(s.sites[0]), -1, 'strzeżonego kręgu nie da się objąć');
  assert.equal(s.factions[A].flags['legion880001'], undefined, 'strzeżony krąg milczy');
  guard.hp = 0;
  s.units = s.units.filter((u) => u.hp > 0);
  for (let k = 0; k < 59; k++) holdTick(s, 1);
  assert.equal(holderOf(s.sites[0]), -1, 'granica potrzebuje minuty');
  holdTick(s, 1);
  holdTick(s, 1);
  assert.equal(holderOf(s.sites[0]), A);
  creaturesTick(s);
  assert.ok(s.factions[A].flags['legion880001'] > s.time);
  s.time += 31;
  creaturesTick(s);
  assert.equal(s.units.filter((u) => u.type === 'stoneguard' && u.faction === A).length, 1);
  for (let k = 0; k < 6; k++) { s.time += 241; creaturesTick(s); }
  assert.equal(s.units.filter((u) => u.type === 'stoneguard' && u.faction === A).length, 4, 'najwyżej 4 naraz');
});

test('Topielce: Wielki Przypływ budzi je na zalanych polach, Kotwice chronią, zabity zostawia muł', async () => {
  const { makeBuilding } = await import('../src/sim/build');
  const { derived, rebuildIndex } = await import('../src/sim/world');
  const { tidePhase } = await import('../src/sim/tide');
  const s = arena();
  const st = s.settlements[0];
  for (let x = 32; x <= 34; x++) { s.map.elev[42 * s.map.w + x] = 0.2; s.map.terrain[42 * s.map.w + x] = T.LOW; }
  s.buildings.push(makeBuilding(s, 'farm', A, st.id, 32, 42, 1), makeBuilding(s, 'farm', A, st.id, 34, 42, 1));
  rebuildIndex(s);
  s.time = 700;
  s.tide.peaks[0] = 0.5;
  s.tide.level = 0.5;
  while (tidePhase(s) < 0.4 || tidePhase(s) > 0.55) s.tide.clock += 1;
  derived(s).anchor[42 * s.map.w + 34] = 1;
  creaturesTick(s);
  const drowned = s.units.filter((u) => u.type === 'drowned');
  assert.equal(drowned.length, 1, 'tylko pole bez Kotwicy');
  creaturesTick(s);
  assert.equal(s.units.filter((u) => u.type === 'drowned').length, 1, 'raz na przypływ');
  const silt = s.map.silt[42 * s.map.w + 32];
  damage(s, null, A, drowned[0], 999);
  assert.ok(s.map.silt[42 * s.map.w + 32] > silt, 'muł po Topielcu');
});
