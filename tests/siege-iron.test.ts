// Oblężenie z żelazem (sim/siege): katapulta zamiast Rogu Echa, wieża miotająca jako przebudowa wieży,
// pociski lecące łukiem do punktu (uniki ruchomego wojska), bursztynowy rdzeń na katapulcie, wspólny
// limit wież, zużycie żelaza przy szkoleniu i przebudowie, zapis pocisków w locie i prywatny widok.
import test from 'node:test';
import assert from 'node:assert/strict';
import { minesFixture } from '../scripts/mines-fixture';
import { CATAPULT, THROWER, TOWER_TIERS } from '../src/content/siege';
import { UNITS } from '../src/content/units';
import { AMBER } from '../src/content/supply';
import { T } from '../src/content/terrain';
import { buildingCount, enqueueTraining, makeBuilding, spawnUnit, trainError, towerLimit } from '../src/sim/build';
import { prime, tick } from '../src/sim/sim';
import { throwTarget, towerThrows, trainableFor, updateShells } from '../src/sim/siege';
import { orderUnit, towerStats, updateDefenses, updateUnits } from '../src/sim/units';
import { upgradeWork, upgradeWorkError } from '../src/sim/works';
import { migrate } from '../src/sim/save';
import { newKnowledge, project, projectFx } from '../server/view';
import { fxQueue, rebuildIndex } from '../src/sim/world';
import { updateVision } from '../src/sim/vision';
import { coreError, fitAmberCore } from '../src/sim/supply';
import type { Building, GameState } from '../src/sim/types';

const context = () => ({ offers: [], nextOffer: 1 });
/** wojna między graczami, Warsztat Machin i badanie u A, Gród obrońców B z murem i wieżą */
function siege() {
  const f = minesFixture();
  const { s, townA, townB } = f;
  s.factions[0].peace[4] = false; s.factions[4].peace[0] = false;
  for (const k of [0, 4]) s.factions[k].res = { food: 2000, mat: 2000, ess: 2000, iron: 0 };
  s.factions[0].discoveries.push('acoustics');
  townA.level = 2; townA.pop = 30;
  const bar = makeBuilding(s, 'barracks', 0, townA.id, 32, 30, 1);
  const shop = makeBuilding(s, 'siegeworks', 0, townA.id, 33, 31, 1);
  shop.workers = 2;
  s.buildings.push(bar, shop);
  // osada B na otwartym polu z wieżą przed ogniskiem
  const tower = makeBuilding(s, 'tower', 4, townB.id, 70, 34, 1);
  s.buildings.push(tower);
  rebuildIndex(s); prime(s); fxQueue.length = 0;
  return { ...f, tower, shop, bar };
}
const steps = (s: GameState, n: number) => { for (let k = 0; k < n; k++) { tick(s); fxQueue.length = 0; } };

test('Ludzie w świecie z żelazem szkolą katapultę zamiast Rogu Echa; szkolenie zużywa żelazo, dawne światy mają Róg', () => {
  const { s, townA } = siege();
  assert.ok(trainableFor(s, 0).includes(CATAPULT) && !trainableFor(s, 0).includes('horn'));
  assert.equal(trainError(s, townA, 'horn'), 'Niedostępne');
  assert.equal(trainError(s, townA, CATAPULT), `Brak żelaza (0/${UNITS[CATAPULT].cost.iron})`);
  s.factions[0].res.iron = 25;
  assert.equal(trainError(s, townA, CATAPULT), null);
  assert.ok(enqueueTraining(s, townA, CATAPULT));
  assert.equal(s.factions[0].res.iron, 25 - UNITS[CATAPULT].cost.iron!);
  // taran nadal bez żelaza
  assert.equal(UNITS.ram.cost.iron, undefined);
  s.factions[0].res.iron = 0;
  assert.equal(trainError(s, townA, 'ram'), null);
  delete s.flags.mines;
  assert.ok(trainableFor(s, 0).includes('horn') && !trainableFor(s, 0).includes(CATAPULT));
});

test('katapulta: kamień leci łukiem, rani dopiero po lądowaniu; budowla dostaje pełne obrażenia oblężnicze', () => {
  const { s, tower } = siege();
  const cat = spawnUnit(s, CATAPULT, 0, tower.x + 0.5, tower.y + 0.5 + 7.5);
  cat.stance = 'aggressive';
  const hp = tower.hp;
  let fired = 0;
  for (let k = 0; k < 40 && !fired; k++) { tick(s); fired = s.shells?.length ?? 0; fxQueue.length = 0; }
  assert.equal(fired, 1, 'wystrzał');
  const sh = s.shells![0];
  assert.equal(tower.hp, hp, 'przed lądowaniem bez obrażeń');
  assert.ok(sh.t1 - sh.t0 > 1.5, 'lot trwa ponad półtorej sekundy');
  assert.ok(Math.abs(sh.dmg / sh.unitDmg - UNITS[CATAPULT].siege! / UNITS[CATAPULT].lob!.unitMult) < 1e-9);
  while (s.shells?.some((x) => x.id === sh.id)) { tick(s); fxQueue.length = 0; }
  assert.ok(hp - tower.hp >= UNITS[CATAPULT].dmg * UNITS[CATAPULT].siege! * 0.85 * 0.39, `obrażenia wieży ${hp - tower.hp}`);
});

test('uniki: oddział, który zejdzie z miejsca uderzenia, nie odnosi ran; ten, który stoi, dostaje', () => {
  const { s, tower } = siege();
  const stay = spawnUnit(s, 'warden', 4, 60.5, 40.5), move = spawnUnit(s, 'warden', 4, 62.5, 40.5);
  stay.hp = move.hp = 500;
  s.shells = [
    { id: 9001, faction: 0, from: 'unit', sourceId: -1, x0: 60.5, y0: 48, x: stay.x, y: stay.y, t0: s.time, t1: s.time + 1.5, dmg: 50, unitDmg: 30, radius: 1.1, arc: 3, siege: 1 },
    { id: 9002, faction: 0, from: 'unit', sourceId: -1, x0: 62.5, y0: 48, x: move.x, y: move.y, t0: s.time, t1: s.time + 1.5, dmg: 50, unitDmg: 30, radius: 1.1, arc: 3, siege: 1 },
  ];
  move.x += 2.5;
  for (let k = 0; k < 16; k++) { s.time = Math.round((s.time + 0.1) * 1000) / 1000; updateShells(s); }
  assert.ok(stay.hp < 500, 'stojący trafiony');
  assert.equal(move.hp, 500, 'ruchomy uniknął');
  assert.equal(s.shells, undefined);
  void tower;
});

test('wieża miotająca: przebudowa za żelazo w ramach tego samego limitu wież, dalszy ostrzał obszarowy, z bliska nie trafia', () => {
  const { s, tower, townB } = siege();
  assert.match(upgradeWorkError(s, tower)!, /Brak żelaza/);
  s.factions[4].res.iron = 40;
  const count = buildingCount(s, townB, 'tower');
  assert.ok(upgradeWork(s, tower));
  assert.equal(s.factions[4].res.iron, 40 - TOWER_TIERS[0].cost.iron!);
  steps(s, (TOWER_TIERS[0].time + 1) * 10);
  assert.equal(tower.tier, 2);
  assert.ok(towerThrows(s, tower));
  assert.equal(buildingCount(s, townB, 'tower'), count, 'przebudowa nie zajmuje nowego miejsca');
  assert.ok(buildingCount(s, townB, 'tower') <= towerLimit(townB));
  const st = towerStats(s, tower);
  assert.equal(st.range, THROWER.range);
  assert.equal(st.minRange, THROWER.minRange);
  // z bliska nie strzela, a z kilku celów wybiera skupisko
  const cx = tower.x + 0.5, cy = tower.y + 0.5;
  const close = spawnUnit(s, 'warden', 0, cx + 1.2, cy);
  assert.equal(throwTarget(s, tower, st.range, st.minRange), null);
  const lone = spawnUnit(s, 'scout', 0, cx, cy + 4);
  const group = [0, 0.5, 1].map((d) => spawnUnit(s, 'warden', 0, cx + 5, cy - 1 + d));
  assert.ok(group.includes(throwTarget(s, tower, st.range, st.minRange)!), 'skupisko ma pierwszeństwo');
  void close; void lone;
  tower.cooldown = 0;
  updateDefenses(s, 0.1);
  assert.equal(s.shells?.length, 1);
  assert.equal(s.shells![0].from, 'tower');
});

test('zasięgi: katapulta ostrzeliwuje wieżę miotającą spoza jej zasięgu, także gdy wieża stoi na wzgórzu', () => {
  const { s, tower } = siege();
  tower.tier = 2;
  s.map.terrain[tower.y * s.map.w + tower.x] = T.HILLS;
  const st = towerStats(s, tower);
  assert.equal(st.range, THROWER.range + 1);
  assert.ok(UNITS[CATAPULT].range > st.range, `katapulta ${UNITS[CATAPULT].range} > wieża ${st.range}`);
  const cat = spawnUnit(s, CATAPULT, 0, tower.x + 0.5, tower.y + 0.5 + UNITS[CATAPULT].range - 0.1);
  assert.equal(throwTarget(s, tower, st.range, st.minRange), null, 'wieża nie sięga katapulty');
  cat.stance = 'aggressive';
  for (let k = 0; k < 60 && !s.shells?.some((x) => x.from === 'unit'); k++) { updateUnits(s, 0.1); s.time = Math.round((s.time + 0.1) * 1000) / 1000; }
  assert.ok(s.shells?.some((x) => x.from === 'unit'), 'katapulta strzela do wieży');
  assert.ok(Math.hypot(cat.x - tower.x - 0.5, cat.y - tower.y - 0.5) > st.range, 'z miejsca poza zasięgiem wieży');
});

test('bursztynowy rdzeń przechodzi na katapultę: opcjonalny, +30% przeciw budowlom', () => {
  const { s, shop } = siege();
  const cat = spawnUnit(s, CATAPULT, 0, shop.x + 1.5, shop.y + 0.5);
  s.factions[0].flags.amberStock = 2;
  assert.equal(coreError(s, 0, cat.id), null);
  const horn = spawnUnit(s, 'horn', 0, shop.x + 1.5, shop.y + 1.5);
  assert.match(coreError(s, 0, horn.id)!, /katapult/);
  assert.equal(fitAmberCore(s, 0, cat.id), null);
  const target = makeBuilding(s, 'wall', 4, s.settlements.find((x) => x.faction === 4)!.id, cat.x + 6, cat.y, 1);
  s.buildings.push(target); rebuildIndex(s);
  // mury nie są celem samoczynnym: katapulta kruszy je na rozkaz
  orderUnit(s, cat, { kind: 'attack', targetId: target.id });
  for (let k = 0; k < 80 && !s.shells?.length; k++) { updateUnits(s, 0.1); s.time = Math.round((s.time + 0.1) * 1000) / 1000; }
  const sh = s.shells![0];
  assert.equal(sh.amber, 1);
  assert.ok(Math.abs(sh.dmg / sh.unitDmg - (UNITS[CATAPULT].siege! * AMBER.siegeMult) / UNITS[CATAPULT].lob!.unitMult) < 1e-9);
});

test('zapis i widok: pocisk w locie wraca z zapisu i spada; rywal widzi tylko pociski w zasięgu wzroku', () => {
  const { s, tower } = siege();
  s.shells = [{ id: 9100, faction: 0, from: 'unit', sourceId: -1, x0: 70.5, y0: 42, x: tower.x + 0.5, y: tower.y + 0.5, t0: s.time, t1: s.time + 1.2, dmg: 60, unitDmg: 10, radius: 1.1, arc: 3, siege: 1 }];
  const back = migrate(JSON.parse(JSON.stringify(s)));
  prime(back);
  assert.equal(back.shells!.length, 1);
  const t = back.buildings.find((b) => b.id === tower.id)!;
  const hp = t.hp;
  steps(back, 14);
  assert.ok(t.hp < hp, 'pocisk z zapisu spada');
  const broken = JSON.parse(JSON.stringify(s));
  broken.shells.push({ id: 'x', faction: 0, from: 'unit', x0: 1, y0: 1, x: 1e9, y: 1, t0: 0, t1: 1, dmg: 1, unitDmg: 1, radius: 1, arc: 1 });
  migrate(broken);
  assert.equal(broken.shells.length, 1);
  // widok: obrońca B widzi pocisk spadający na jego wieżę; ślepy rywal nie
  updateVision(s);
  const seen = project(s, 4, newKnowledge(s), context());
  assert.equal(seen.shells!.length, 1);
  assert.equal(seen.shells![0].faction, 4, 'faction przemapowana dla widza');
  for (const u of s.units) if (u.faction === 4) u.hp = 0;
  s.units = s.units.filter((u) => u.hp > 0);
  s.buildings = s.buildings.filter((b) => b.faction !== 4);
  s.settlements = s.settlements.filter((st) => st.faction !== 4 || st.isCapital === false);
  rebuildIndex(s); updateVision(s);
  const blind = project(s, 4, newKnowledge(s), context());
  assert.equal(blind.shells!.length, 0);
  assert.deepEqual(projectFx(s, 4, [{ kind: 'impact', x: tower.x + 0.5, y: tower.y + 0.5, radius: 1, heavy: true }]).length, 0);
});

test('dawne światy: zwykła wieża się nie przebudowuje, Róg Echa i jego rdzeń działają jak dotąd', () => {
  const { s, tower, shop } = siege();
  delete s.flags.mines;
  assert.match(upgradeWorkError(s, tower)!, /światach z żelazem/);
  const horn = spawnUnit(s, 'horn', 0, shop.x + 1.5, shop.y + 0.5);
  s.factions[0].flags.amberStock = 2;
  assert.equal(coreError(s, 0, horn.id), null);
  void (null as unknown as Building);
});
