import test from 'node:test';
import assert from 'node:assert/strict';
import { createWorld } from '../src/sim/mapgen';
import { createSettlement, spawnUnit } from '../src/sim/build';
import { prime, tick } from '../src/sim/sim';
import { fxQueue, rebuildIndex } from '../src/sim/world';
import { updateVision } from '../src/sim/vision';
import { T } from '../src/content/terrain';
import { cmdEscort, cmdStop } from '../src/sim/commands';
import { creaturesTick, shellbackHarvest, SHELLBACK_YIELD } from '../src/sim/creatures';
import { orderUnit, updateUnits } from '../src/sim/units';
import { migrate } from '../src/sim/save';
import { applyAction } from '../server/actions';
import { newKnowledge, project } from '../server/view';
import { creatureInfo } from '../src/ui/creature-info';
import { bindCommands } from '../src/net/bridge';

function arena() {
  const s = createWorld(4242, .85, { names: ['A', 'B'], aiCount: 0 });
  s.units = []; s.buildings = []; s.settlements = []; s.sites = []; s.events = [];
  s.map.terrain.fill(T.MEADOW); s.map.elev.fill(.8); s.map.explored.fill(1);
  createSettlement(s, 0, 20, 30, true); createSettlement(s, 4, 100, 30, true);
  s.time = 100; s.flags.caravanNext = 1e9; s.flags.shellbackNext = 1e9;
  const sb = spawnUnit(s, 'shellback', 3, 30.5, 30.5); sb.bound = true;
  const army = Array.from({ length: 6 }, (_, i) => spawnUnit(s, 'warden', 0, 29 + i % 3, 32 + Math.floor(i / 3) * .2));
  prime(s); updateVision(s); fxQueue.length = 0;
  return { s, sb, army };
}

test('plon: progi, pełne tempo, zasięg, spór i rzeczywisty przyrost zgadzają się z opisem', () => {
  const { s, sb, army } = arena(); s.flags.shellbackRestUntil = 145;
  for (const u of army.slice(1)) u.x = 60;
  assert.equal(shellbackHarvest(s, sb).owner, -1);
  army[1].x = 30;
  assert.equal(shellbackHarvest(s, sb).factor, 2 / 6);
  const before = s.factions[0].res.food; creaturesTick(s);
  assert.ok(Math.abs(s.factions[0].res.food - before - SHELLBACK_YIELD.food / 3) < 1e-8);
  for (const u of army) { u.x = 30; u.y = 32; }
  spawnUnit(s, 'settlers', 4, 30, 31);
  spawnUnit(s, 'warden', 4, 31, 31);
  assert.equal(shellbackHarvest(s, sb).factor, 1, 'jeden obcy wojownik nie jest oddziałem');
  spawnUnit(s, 'warden', 4, 31, 32);
  assert.equal(shellbackHarvest(s, sb).contested, true);
  const mat = s.factions[0].res.mat; creaturesTick(s);
  assert.equal(s.factions[0].res.mat, mat);
  s.flags.shellbackRestUntil = 99;
  assert.equal(shellbackHarvest(s, sb).owner, -1, 'brak zbioru w marszu');
});

test('eskorta podąża za ruchomym Dźwigaczem, zbiera na postoju i nie rani go', () => {
  const { s, sb, army } = arena();
  assert.equal(cmdEscort(s, army, sb.id), null);
  orderUnit(s, sb, { kind: 'move', x: 40, y: 30 });
  for (let i = 0; i < 220; i++) { tick(s); fxQueue.length = 0; }
  assert.ok(sb.x > 39);
  assert.equal(sb.hp, 2000);
  assert.ok(army.every(u => u.order?.kind === 'escort'));
  assert.ok(army.every(u => Math.hypot(u.x - sb.x, u.y - sb.y) < 3.5));
  assert.equal(shellbackHarvest(s, sb).factor, 1);
  assert.match(creatureInfo(s, sb)!.state, /Zbierasz/);
  cmdStop(s, army);
  assert.ok(army.every(u => u.order === null && u.path.length === 0));
});

test('eskorta przestaje śledzić cel po utracie widoczności lub śmierci', () => {
  const { s, sb, army } = arena();
  assert.equal(cmdEscort(s, army, sb.id), null);
  sb.x = 80; updateVision(s); updateUnits(s, .1);
  assert.ok(army.every(u => u.order === null && u.path.length === 0));
  assert.match(cmdEscort(s, army, sb.id)!, /pola widzenia/);
  sb.x = 30.5; updateVision(s); cmdEscort(s, army, sb.id); sb.hp = 0;
  updateUnits(s, .1); assert.ok(army.every(u => u.order === null));
});

test('eskorta broni karawany przed pobliskim wrogiem i zachowuje rozkaz', () => {
  const { s, sb, army } = arena(); sb.type = 'caravan'; sb.hp = 420;
  s.flags.caravanGoal = s.settlements[1].id;
  const enemy = spawnUnit(s, 'mistbeast', 3, army[0].x, army[0].y + .5); enemy.bound = true;
  rebuildIndex(s); updateVision(s); cmdEscort(s, army, sb.id);
  for (let i = 0; i < 50; i++) { s.time += .1; updateUnits(s, .1); }
  assert.ok(enemy.hp < 45, 'eskorta atakuje napastnika');
  assert.ok(army.every(u => u.order?.kind === 'escort'));
  assert.equal(sb.hp, 420, 'nie atakuje karawany');
});

test('serwer sprawdza własność oddziału, widoczność i rodzaj eskortowanego celu', () => {
  const { s, sb, army } = arena(), ctx = { offers: [], nextOffer: 1 };
  const other = spawnUnit(s, 'warden', 4, 30.5, 31.5); updateVision(s);
  assert.throws(() => applyAction(s, 4, { kind: 'escort', units: [army[0].id], targetId: sb.id }, ctx));
  applyAction(s, 4, { kind: 'escort', units: [other.id], targetId: sb.id }, ctx);
  assert.equal(other.order?.kind, 'escort');
  assert.throws(() => applyAction(s, 4, { kind: 'escort', units: [other.id], targetId: army[0].id }, ctx));
  sb.x = 70; updateVision(s);
  assert.throws(() => applyAction(s, 4, { kind: 'escort', units: [other.id], targetId: sb.id }, ctx));
});

test('widok drugiego gracza poprawnie mapuje zbiór; ukryty Dźwigacz nie zdradza statusu', () => {
  const { s, sb, army } = arena(); s.flags.shellbackRestUntil = 145;
  for (const u of army) u.x = 20;
  spawnUnit(s, 'warden', 4, 31, 31); spawnUnit(s, 'warden', 4, 31, 32); updateVision(s);
  const view = project(s, 4, newKnowledge(s), { offers: [], nextOffer: 1 });
  assert.equal(view.flags.shellbackClaimant, 0);
  assert.match(creatureInfo(view, view.units.find(u => u.id === sb.id)!)!.state, /Zbierasz/);
  sb.x = 70; updateVision(s);
  const hidden = project(s, 4, newKnowledge(s), { offers: [], nextOffer: 1 });
  assert.equal(hidden.flags.shellbackRestUntil, 0); assert.equal(hidden.flags.shellbackClaimant, -1);
  assert.ok(!hidden.units.some(u => u.id === sb.id));
});

test('eskorta przeżywa zapis i wczytanie; klient sieciowy wysyła rozkaz bez mutacji świata', () => {
  const { s, sb, army } = arena(); cmdEscort(s, army, sb.id);
  const loaded = migrate(JSON.parse(JSON.stringify(s))); prime(loaded);
  assert.deepEqual(loaded.units.find(u => u.id === army[0].id)!.order, { kind: 'escort', targetId: sb.id });
  const sent: unknown[] = []; bindCommands(s, c => sent.push(c));
  const before = JSON.stringify(s); cmdEscort(s, army, sb.id);
  assert.equal(JSON.stringify(s), before);
  assert.deepEqual(sent, [{ kind: 'escort', units: army.map(u => u.id), targetId: sb.id }]);
});

test('zielarz w eskorcie nadal leczy, a nieprzejezdna ściana nie pozwala teleportować eskorty', () => {
  const { s, sb, army } = arena();
  const healer = spawnUnit(s, 'herbalist', 0, 30, 32); army[0].hp = 30;
  rebuildIndex(s); updateVision(s); cmdEscort(s, [healer], sb.id);
  updateUnits(s, .1); assert.ok(army[0].hp > 30, 'leczenie działa również podczas eskorty');
  for (const u of army) { u.x = 30.5; u.y = 30.5; }
  sb.x = 34.5;
  for (let y = 0; y < s.map.h; y++) s.map.terrain[y * s.map.w + 32] = T.MOUNT;
  updateVision(s); cmdEscort(s, army, sb.id);
  for (let i = 0; i < 100; i++) { s.time += .1; updateUnits(s, .1); updateVision(s); }
  assert.ok(army.every(u => u.x < 32), 'bez przeskakiwania przez nieprzejezdny teren');
});
