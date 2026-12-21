import test from 'node:test';
import assert from 'node:assert/strict';
import { minesFixture } from '../scripts/mines-fixture';
import { makeBuilding } from '../src/sim/build';
import { planOf, runPlan } from '../src/sim/recruit';
import { prime } from '../src/sim/sim';
import { rebuildIndex } from '../src/sim/world';
import { UNITS } from '../src/content/units';
import { applyAction } from '../server/actions';

function ironPlan(iron?: number) {
  const { s, townA } = minesFixture();
  s.factions[0].res = { food: 2000, mat: 2000, ess: 2000, ...(iron === undefined ? {} : { iron }) };
  s.factions[0].discoveries.push('acoustics');
  townA.level = 2;
  townA.pop = 30;
  const bar = makeBuilding(s, 'barracks', 0, townA.id, 32, 30, 1);
  const shop = makeBuilding(s, 'siegeworks', 0, townA.id, 33, 31, 1);
  shop.workers = 2;
  s.buildings.push(bar, shop);
  rebuildIndex(s);
  prime(s);
  planOf(s, 0).orders.catapult = 1;
  return { s, townA };
}

for (const iron of [undefined, 0, 19]) {
  test(`Pobór pokazuje brak żelaza do katapulty (zapas ${iron}) bez zmiany planu i zasobów`, () => {
    const { s, townA } = ironPlan(iron);
    const before = JSON.stringify(s.factions[0]);
    assert.equal(runPlan(s, 0, false).stop, 'Brakuje żelaza (Katapulta)');
    assert.equal(JSON.stringify(s.factions[0]), before, 'podgląd niczego nie zmienia');
    assert.equal(runPlan(s, 0, true).stop, 'Brakuje żelaza (Katapulta)');
    assert.equal(townA.queue.length, 0);
    assert.equal(s.factions[0].plan!.orders.catapult, 1);
    assert.equal(s.factions[0].res.iron, iron);
  });
}

test('Pobór z wystarczającym żelazem zleca katapultę i płaci za nią raz', () => {
  const cost = UNITS.catapult.cost.iron!;
  const { s, townA } = ironPlan(cost);
  assert.equal(runPlan(s, 0, false).stop, null);
  runPlan(s, 0, true);
  assert.equal(townA.queue.filter((q) => q.unit === 'catapult').length, 1);
  assert.equal(s.factions[0].res.iron, 0);
  assert.equal(s.factions[0].plan!.orders.catapult, undefined);
  runPlan(s, 0, true);
  assert.equal(townA.queue.length, 1);
  assert.equal(s.factions[0].res.iron, 0);
});

for (const unit of ['catapult', 'warden']) {
  test(`anulowanie szkolenia przez serwer zwraca pełny koszt ${unit} dokładnie raz`, () => {
    const { s, townA } = ironPlan(unit === 'catapult' ? UNITS.catapult.cost.iron! : undefined);
    const before = { ...s.factions[0].res };
    const pop = townA.pop;
    const context = { offers: [], nextOffer: 1 };
    applyAction(s, 0, { kind: 'train', id: townA.id, type: unit }, context);
    assert.equal(townA.queue.length, 1);
    assert.equal(s.factions[0].res.iron, unit === 'catapult' ? 0 : undefined);
    applyAction(s, 0, { kind: 'cancel', id: townA.id, index: 0 }, context);
    assert.deepEqual(s.factions[0].res, before, 'pełny pierwotny zapas, także obecność pola żelaza');
    assert.equal(townA.pop, pop);
    assert.equal(townA.queue.length, 0);
    applyAction(s, 0, { kind: 'cancel', id: townA.id, index: 0 }, context);
    assert.deepEqual(s.factions[0].res, before, 'ponowne anulowanie nie zwraca niczego');
    assert.equal(townA.pop, pop);
  });
}
