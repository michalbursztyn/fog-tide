// Rytuały Mgły: koszt, odnowienie, skutki i obsługa przez serwer.
import test from 'node:test';
import assert from 'node:assert/strict';
import { T } from '../src/content/terrain';
import { BEAST_FACTION } from '../src/content/factions';
import { createWorld } from '../src/sim/mapgen';
import { prime, tick } from '../src/sim/sim';
import { createSettlement, spawnUnit } from '../src/sim/build';
import { castRitual, ritualCost, ritualError } from '../src/sim/rituals';
import { flooded, fxQueue } from '../src/sim/world';
import { towerStats } from '../src/sim/units';
import { siteResonance } from '../src/sim/resonance';
import { applyAction } from '../server/actions';
import { newKnowledge, project } from '../server/view';
import type { GameState } from '../src/sim/types';

const A = 0;
const B = 4;

function arena(): GameState {
  const s = createWorld(4242, 0.85, { names: ['A', 'B'], aiCount: 0 });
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
  // reguły rytuałów dotyczą dawnych zapisów; nowe światy nie dają ich graczom (UI-04, test na końcu)
  delete s.flags.retiredRites;
  for (const p of Object.values(s.multiplayer!.players)) p.explored.fill(1);
  createSettlement(s, A, 40, 40, true).pop = 30;
  createSettlement(s, B, 90, 40, true).pop = 30;
  s.time = 400;
  prime(s);
  fxQueue.length = 0;
  return s;
}

test('rytuały: dostępne od 6. minuty, odnowienie i rosnący koszt', () => {
  const s = arena();
  s.time = 100;
  assert.match(ritualError(s, A, 'silence') ?? '', /minucie/);
  s.time = 400;
  assert.equal(ritualError(s, A, 'silence'), null);
  const c0 = ritualCost(s, A, 'silence');
  const ess = s.factions[A].res.ess;
  castRitual(s, A, 'silence');
  assert.equal(s.factions[A].res.ess, ess - c0);
  assert.ok(s.tide.calmUntil >= s.time + 59);
  assert.match(ritualError(s, A, 'silence') ?? '', /Odnawia/);
  assert.ok(ritualCost(s, A, 'silence') > c0);
});

test('Zalew zatapia obszar: wieże w nim słabną, a strefa znika po czasie', () => {
  const s = arena();
  const p = { x: 90.5, y: 40.5 };
  assert.equal(flooded(s, 90, 40), false);
  assert.equal(ritualError(s, A, 'flood', p.x, p.y), null);
  castRitual(s, A, 'flood', p.x, p.y);
  assert.equal(flooded(s, 90, 40), true);
  assert.equal(flooded(s, 70, 40), false);
  const tower = { id: 999999, type: 'tower', faction: B, settlementId: s.settlements[1].id, x: 91, y: 41, progress: 1, workers: 0, hp: 200, cooldown: 0, lastAttacked: -99 };
  assert.equal(towerStats(s, tower).flooded, true);
  for (let i = 0; i < 31 * 10; i++) tick(s);
  assert.equal(flooded(s, 90, 40), false);
  assert.equal((s.rituals ?? []).length, 0);
});

test('Wezwanie Mgławców wymaga wrogiej osady i wysyła stwory', () => {
  const s = arena();
  assert.match(ritualError(s, A, 'beckon', 60, 60) ?? '', /wrogą osadę/);
  const before = s.units.filter((u) => u.faction === BEAST_FACTION).length;
  castRitual(s, A, 'beckon', 90.5, 40.5);
  const beasts = s.units.filter((u) => u.faction === BEAST_FACTION);
  assert.ok(beasts.length - before >= 3);
  assert.ok(beasts.every((u) => u.order?.kind === 'attack'));
});

test('Oczyszczenie leczy własne jednostki w promieniu, nie cudze', () => {
  const s = arena();
  const mine = spawnUnit(s, 'warden', A, 50, 50);
  const theirs = spawnUnit(s, 'warden', B, 51, 50);
  mine.hp = 10;
  theirs.hp = 10;
  castRitual(s, A, 'purify', 50, 50);
  assert.ok(mine.hp > 30);
  assert.equal(theirs.hp, 10);
});

test('multiplayer: rytuał przez serwer, strefa widoczna tylko w zasięgu wzroku', () => {
  const s = arena();
  applyAction(s, A, { kind: 'ritual', id: 'flood', x: 41.5, y: 41.5 }, { offers: [], nextOffer: 1 });
  assert.equal(s.rituals?.length, 1);
  assert.throws(() => applyAction(s, A, { kind: 'ritual', id: 'flood', x: 41.5, y: 41.5 }, { offers: [], nextOffer: 1 }), /Odnawia/);
  const mine = project(s, A, newKnowledge(s), { offers: [], nextOffer: 1 });
  assert.equal(mine.rituals?.length, 1);
});

test('Rezonans: miejsce mocy na własnych ziemiach od razu działa dla właściciela (dochód albo zdolność)', async () => {
  const { hasResonance, holdTick } = await import('../src/sim/resonance');
  const { garrisonMax } = await import('../src/sim/world');
  const s = arena();
  const st = s.settlements[0];
  const base = garrisonMax(s, st);
  s.sites.push({ id: 777001, type: 'monolith', x: 41, y: 42, visited: false, data: {}, hp: 0 });
  s.time += 0.1;
  assert.equal(hasResonance(s, A, 'bulwark'), false, 'zanim symulacja ustali władanie, nic nie działa');
  holdTick(s, 1);
  s.time += 0.1;
  assert.equal(s.map.owner[42 * s.map.w + 41], A);
  assert.equal(hasResonance(s, A, 'bulwark'), true);
  assert.equal(hasResonance(s, B, 'bulwark'), false);
  assert.ok(garrisonMax(s, st) > base * 1.2);
  const c0 = ritualCost(s, A, 'flood');
  s.sites.push({ id: 777002, type: 'observatory', x: 39, y: 42, visited: true, data: {}, hp: 0 });
  holdTick(s, 1);
  s.time += 0.1;
  assert.ok(ritualCost(s, A, 'flood') < c0);
});

test('rytuały kultur: tylko własna kultura; Latarnie odsłaniają bór, Wysyp daje Zarodniki, Wieczne Szkło odbudowuje', async () => {
  const { concealedFrom, updateVision } = await import('../src/sim/vision');
  const { makeBuilding } = await import('../src/sim/build');
  const { rebuildIndex } = await import('../src/sim/world');
  const s = arena();
  s.factions[A].defId = 'kin';
  s.factions[B].defId = 'spore';
  assert.match(ritualError(s, A, 'bloom', 41.5, 41.5) ?? '', /kultury/);
  // Latarnie: ukryty w borze oddział staje się widoczny
  for (let y = 58; y <= 62; y++) for (let x = 58; x <= 62; x++) s.map.terrain[y * s.map.w + x] = T.FOREST;
  const hidden = spawnUnit(s, 'sporeling', B, 60.5, 60.5);
  spawnUnit(s, 'scout', A, 55.5, 60.5);
  assert.equal(concealedFrom(s, hidden, A), true);
  castRitual(s, A, 'lanterns', 60.5, 60.5);
  s.time += 0.1;
  updateVision(s);
  assert.equal(concealedFrom(s, hidden, A), false);
  // Wysyp: tylko na własnej ziemi
  assert.match(ritualError(s, B, 'bloom', 41.5, 41.5) ?? '', /twojej ziemi/);
  const before = s.units.filter((u) => u.faction === B && u.type === 'sporeling').length;
  castRitual(s, B, 'bloom', 90.5, 41.5);
  assert.equal(s.units.filter((u) => u.faction === B && u.type === 'sporeling').length - before, 6);
  // Wieczne Szkło
  s.factions[B].defId = 'glass';
  const st = s.settlements[1];
  const wall = makeBuilding(s, 'tower', B, st.id, 92, 42, 1);
  wall.hp = 10;
  s.buildings.push(wall);
  rebuildIndex(s);
  castRitual(s, B, 'eternal', 91.5, 41.5);
  assert.ok(wall.hp > 10);
});

test('UI-04: nowy świat nie daje graczom rytuałów, także przez serwer; dawny zapis je zachowuje', () => {
  const s = arena();
  s.flags.retiredRites = 1;
  assert.match(ritualError(s, A, 'silence') ?? '', /nie są dostępne/);
  assert.throws(() => applyAction(s, A, { kind: 'ritual', id: 'silence' }, { offers: [], nextOffer: 1 }), /nie są dostępne/);
  assert.equal(s.tide.calmUntil < s.time + 59, true);
  // miejsca mocy, które dawały zniżki na rytuały, dają graczowi dochód; SI zachowuje dawny rezonans
  const ai = s.factions.find((f) => !s.multiplayer!.humans.includes(f.id))!.id;
  assert.equal(siteResonance(s, 'harpstone', A)?.power, undefined);
  assert.equal(siteResonance(s, 'harpstone', A)?.income?.res, 'ess');
  assert.equal(siteResonance(s, 'observatory', A)?.sight, 11);
  assert.equal(siteResonance(s, 'harpstone', ai)?.power, 'echo');
  delete s.flags.retiredRites;
  assert.equal(ritualError(s, A, 'silence'), null);
  assert.equal(siteResonance(s, 'observatory', A)?.power, 'stars');
});
