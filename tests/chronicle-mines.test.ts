import test from 'node:test';
import assert from 'node:assert/strict';
import { minesFixture } from '../scripts/mines-fixture';
import { BUILDINGS } from '../src/content/buildings';
import { UNITS } from '../src/content/units';
import { makeBuilding, spawnUnit } from '../src/sim/build';
import { CHRONICLE_KEYS, recordSample } from '../src/sim/chronicle';
import { factionSummaries } from '../src/sim/summary';
import { chronicleHtml } from '../src/ui/chronicle';
import { newKnowledge, project } from '../server/view';
import { finishMatch } from '../src/sim/player';

const key = (name: (typeof CHRONICLE_KEYS)[number]) => CHRONICLE_KEYS.indexOf(name);

test('kronika zachowuje układ pól i liczy tylko żywą armię oraz ukończone działające budowle', () => {
  const { s, townA, townB } = minesFixture();
  s.factions[0].res.iron = 37.9;
  s.buildings.push(makeBuilding(s, 'mine', 0, townA.id, 30, 24, 1));
  s.buildings.push(makeBuilding(s, 'mine', 0, townA.id, 31, 24, 0.5));
  const deadMine = makeBuilding(s, 'mine', 0, townA.id, 32, 24, 1);
  deadMine.hp = 0;
  s.buildings.push(deadMine, makeBuilding(s, 'mine', 4, townB.id, 70, 24, 1));
  spawnUnit(s, 'catapult', 0, 30, 30);
  spawnUnit(s, 'catapult', 0, 31, 30).hp = 0;
  spawnUnit(s, 'catapult', 4, 70, 30);
  spawnUnit(s, 'warden', 0, 30, 31).hp = 0;
  const deadTower = makeBuilding(s, 'tower', 0, townA.id, 33, 24, 1);
  deadTower.hp = 0;
  s.buildings.push(deadTower);
  s.chronicle = { samples: [], events: [] };
  const f = s.factions[0];
  const settlements = s.settlements.filter((st) => st.faction === 0);
  const oldFields = [
    Math.round(settlements.reduce((n, st) => n + st.pop, 0)),
    s.units.filter((u) => u.faction === 0 && u.hp > 0 && UNITS[u.type].dmg > 0).length,
    settlements.length,
    s.buildings.filter((b) => b.faction === 0 && b.hp > 0 && BUILDINGS[b.type].attack && b.progress >= 1).length,
    s.map.owner.filter((owner) => owner === 0).length,
    f.stats.kills, f.stats.unitsLost, f.stats.captured,
    Math.floor(f.res.food), Math.floor(f.res.mat), Math.floor(f.res.ess), f.discoveries.length,
  ];
  recordSample(s);
  const row = s.chronicle.samples[0].f[0];
  assert.deepEqual(CHRONICLE_KEYS.slice(12), ['iron', 'mines', 'catapults']);
  assert.deepEqual(row.slice(0, 12), oldFields);
  assert.deepEqual(row.slice(12), [37, 1, 1]);
  assert.deepEqual(s.chronicle.samples[0].f[4].slice(12), [0, 1, 1]);
});

test('starsze krótsze próbki nie dostają fikcyjnych danych, nowe pola mają podpisy', () => {
  const { s } = minesFixture();
  const oldRow = [20, 4, 1, 0, 30, 0, 0, 0, 100, 100, 20, 0];
  s.chronicle = { samples: [{ t: 0, f: { 0: [...oldRow] } }, { t: 60, f: { 0: [...oldRow] } }], events: [] };
  const summary = factionSummaries(s)[0];
  assert.equal(summary.last.iron, undefined);
  assert.equal(summary.last.mines, undefined);
  assert.equal(summary.last.catapults, undefined);
  assert.doesNotMatch(chronicleHtml(s), /data-chron="(?:iron|mines|catapults)"/);
  s.chronicle.samples.push({ t: 120, f: { 0: [...oldRow, 19, 2, 3] } });
  const html = chronicleHtml(s);
  for (const name of ['iron', 'mines', 'catapults'] as const) {
    assert.ok(html.includes(`data-chron="${name}"`));
    assert.equal(factionSummaries(s)[0].last[name], s.chronicle.samples[2].f[0][key(name)]);
  }
});

test('nowe dane kroniki pozostają ukryte w aktywnym MP i zachowują właściciela po zakończeniu', () => {
  const { s } = minesFixture();
  s.factions[4].res.iron = 53;
  s.chronicle = { samples: [], events: [] };
  recordSample(s);
  const context = { offers: [], nextOffer: 1 };
  assert.equal(project(s, 4, newKnowledge(s), context).chronicle, undefined);
  assert.equal(project(s, 0, newKnowledge(s), context).chronicle, undefined);
  s.multiplayer!.players[4].outcome = { win: false, reason: 'Koniec testu' };
  const ended = project(s, 4, newKnowledge(s), context);
  assert.equal(ended.network!.matchEnded, false, 'koniec udziału przegranego nie oznacza końca symulacji');
  assert.equal(ended.chronicle!.samples[0].f[0][key('iron')], 53);
  assert.equal(project(s, 0, newKnowledge(s), context).chronicle, undefined, 'aktywny przeciwnik nadal bez kroniki');
  finishMatch(s, 0, 'Koniec całej partii');
  for (const actor of [0, 4]) assert.equal(project(s, actor, newKnowledge(s), context).network!.matchEnded, true);
});
