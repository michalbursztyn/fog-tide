// Rozwój osad ras graczy: zaplecze Koszar, miejsca według poziomu, pasujące specjalizacje,
// rozbudowa osady w czasie, Pobór według lokalnych możliwości, zapis i widoki multiplayera.
// Grzybnia i Szklani mają po staremu: natychmiastowa rozbudowa i szkolenie przy samych Koszarach.
import test from 'node:test';
import assert from 'node:assert/strict';
import { BUILDINGS } from '../src/content/buildings';
import { T } from '../src/content/terrain';
import { UNITS } from '../src/content/units';
import { createSettlement, enqueueTraining, makeBuilding, placementError, spawnUnit, trainError, upgradeError, upgradeSettlement } from '../src/sim/build';
import { updateVision } from '../src/sim/vision';
import { cmdBuild, cmdPlan, cmdUpgrade } from '../src/sim/commands';
import { createWorld, SAVE_VERSION } from '../src/sim/mapgen';
import { FACILITIES, facilitySlots, localTrainBlock, realmFacilityBlock, recruitXp, slotsUsed, trainTimeFor, trainingTowns } from '../src/sim/military';
import { withPlayer } from '../src/sim/player';
import { reserveFor, runPlan, settlementRecruit, unitBlock } from '../src/sim/recruit';
import { migrate } from '../src/sim/save';
import { prime, tick } from '../src/sim/sim';
import { captureSettlement } from '../src/sim/units';
import type { GameState, Settlement } from '../src/sim/types';
import { fxQueue, rebuildIndex } from '../src/sim/world';
import { applyAction } from '../server/actions';
import { newKnowledge, project } from '../server/view';

const A = 0;
const B = 4;

/** płaska łąka z dwoma graczami ras (bez SI); osada A na (40,40), B na (90,40) */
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
  for (const p of Object.values(s.multiplayer!.players)) p.explored.fill(1);
  createSettlement(s, A, 40, 40, true).pop = 30;
  createSettlement(s, B, 90, 40, true).pop = 30;
  prime(s);
  fxQueue.length = 0;
  return s;
}

const run = (s: GameState, seconds: number) => {
  for (let i = 0; i < seconds * 10; i++) {
    tick(s);
    fxQueue.length = 0;
  }
};

function done(s: GameState, st: Settlement, type: string, x: number, y: number) {
  const b = makeBuilding(s, type, st.faction, st.id, x, y, 1);
  s.buildings.push(b);
  rebuildIndex(s);
  return b;
}

const home = (s: GameState, f = A) => s.settlements.find((st) => st.faction === f)!;

test('jeźdźcy szkolą się tylko w osadzie ze Stajniami; badanie otwiera budowlę, zaplecze szkolenie', () => {
  const s = arena();
  const st = home(s);
  done(s, st, 'barracks', 42, 41);
  assert.equal(trainError(s, st, 'warden'), null, 'piechota przy samych Koszarach');
  assert.equal(trainError(s, st, 'rider'), 'Wymaga odkrycia');
  assert.equal(placementError(s, A, 'stables', 43, 42), 'Wymaga odkrycia');
  s.factions[A].discoveries.push('riding');
  assert.match(trainError(s, st, 'rider')!, /Stajnie w tej osadzie/);
  assert.match(unitBlock(s, A, 'rider')!, /Stajni/);
  assert.equal(withPlayer(s, A, () => cmdBuild(s, 'stables', 43, 42)), null);
  assert.match(trainError(s, st, 'rider')!, /w budowie/);
  run(s, 25);
  // nowy świat: Stajnie stoją puste, jeździec potrzebuje ujeżdżonego bladoroga (łańcuch: tests/mounts.test.ts)
  assert.match(trainError(s, st, 'rider')!, /Brak wierzchowca/);
  assert.match(unitBlock(s, A, 'rider')!, /wierzchowc/);
  s.buildings.find((b) => b.type === 'stables')!.pen = { ready: 1, prep: [], young: [] };
  assert.equal(trainError(s, st, 'rider'), null, 'gotowe i obsadzone Stajnie z wierzchowcem');
  assert.equal(unitBlock(s, A, 'rider'), null);
  assert.deepEqual(trainingTowns(s, A, 'rider').map((x) => x.id), [st.id]);
  // druga osada bez Stajni nie szkoli jeźdźców
  const other = createSettlement(s, A, 60, 40, false);
  other.pop = 20;
  done(s, other, 'barracks', 61, 41);
  assert.match(trainError(s, other, 'rider')!, /Stajnie w tej osadzie/);
  assert.equal(trainError(s, other, 'warden'), null);
});

test('zaplecze stoi przy Koszarach i zajmuje miejsca według poziomu; pasujące do specjalizacji jest bez miejsca', () => {
  const s = arena();
  const st = home(s);
  s.factions[A].discoveries.push('riding', 'herbs', 'mistwalkers');
  assert.match(placementError(s, A, 'stables', 43, 42)!, /Najpierw postaw Koszary/);
  done(s, st, 'barracks', 42, 41);
  assert.match(placementError(s, A, 'stables', 37, 43)!, /Za daleko od Koszar/);
  assert.equal(placementError(s, A, 'drillyard', 43, 42), 'Wymaga osady na poziomie Gród');
  assert.equal(facilitySlots(st), 1);
  done(s, st, 'infirmary', 43, 42);
  assert.match(placementError(s, A, 'stables', 41, 42)!, /Brak miejsca zaplecza \(1\/1\): rozbuduj osadę/);
  st.level = 2;
  st.spec = 'granary';
  assert.equal(facilitySlots(st), 2);
  assert.equal(placementError(s, A, 'stables', 41, 42), null);
  done(s, st, 'stables', 41, 42);
  assert.equal(slotsUsed(s, st), 1, 'w świecie z hodowlą Spichlerz zwalnia miejsce Lazaretu, a Stajnie je zajmują');
  done(s, st, 'mistyard', 44, 40);
  assert.equal(slotsUsed(s, st), 2);
  assert.match(placementError(s, A, 'siegeworks', 43, 39)!, /Brak miejsca zaplecza \(2\/2\)/);
  st.level = 3;
  assert.equal(placementError(s, A, 'siegeworks', 43, 39), null);
  assert.equal(placementError(s, A, 'stables', 40, 43), 'Osada ma już taki budynek');
  // Grzybnia i Szklani nie mają zaplecza ras graczy
  for (const t of FACILITIES) assert.deepEqual(BUILDINGS[t].cultures, ['kin']);
});

test('pasująca specjalizacja przyspiesza szkolenie, a Plac Ćwiczeń daje weteranów (w Twierdzy drugą rangę)', () => {
  const s = arena();
  const st = home(s);
  s.factions[A].discoveries.push('riding');
  done(s, st, 'barracks', 42, 41);
  done(s, st, 'stables', 43, 42);
  run(s, 2);
  assert.equal(trainTimeFor(s, st, 'rider'), UNITS.rider.trainTime);
  st.level = 2;
  // świat z hodowlą: jeźdźców przyspiesza Stadnina, a Spichlerz zielarki z Lazaretu
  st.spec = 'stud';
  assert.equal(trainTimeFor(s, st, 'rider'), UNITS.rider.trainTime * 0.7);
  st.spec = 'granary';
  assert.equal(trainTimeFor(s, st, 'rider'), UNITS.rider.trainTime);
  assert.equal(trainTimeFor(s, st, 'herbalist'), UNITS.herbalist.trainTime * 0.7);
  assert.equal(trainTimeFor(s, st, 'warden'), UNITS.warden.trainTime);
  done(s, st, 'drillyard', 41, 42);
  run(s, 2);
  assert.equal(recruitXp(s, st, 'warden'), 3);
  assert.equal(recruitXp(s, st, 'settlers'), 0, 'osadnicy nie walczą');
  st.spec = 'fortress';
  assert.equal(recruitXp(s, st, 'warden'), 8);
  assert.ok(enqueueTraining(s, st, 'warden'));
  run(s, 15);
  const vet = s.units.find((u) => u.faction === A && u.type === 'warden');
  assert.ok(vet && (vet.xp ?? 0) >= 8, 'weteran z drugą rangą');
});

test('rozbudowa osady ras graczy trwa, specjalizacja obowiązuje po ukończeniu; Grzybnia i Szklani rosną od razu', () => {
  const s = arena();
  const st = home(s);
  st.pop = 30;
  const before = { ...s.factions[A].res };
  assert.equal(withPlayer(s, A, () => cmdUpgrade(s, st, 'forge')), null);
  assert.equal(st.level, 1);
  assert.equal(st.spec, null);
  assert.deepEqual(st.raise, { level: 2, left: 45, total: 45, spec: 'forge' });
  assert.equal(s.factions[A].res.mat, before.mat - 120, 'koszt pobrany od razu');
  assert.equal(upgradeError(s, st), 'Rozbudowa już trwa');
  let raised = false;
  for (let i = 0; i < 460 && !raised; i++) {
    tick(s);
    raised = fxQueue.some((fx) => fx.kind === 'raised' && fx.level === 2);
    fxQueue.length = 0;
  }
  assert.ok(raised, 'efekt ukończenia');
  assert.equal(st.level, 2);
  assert.equal(st.spec, 'forge');
  assert.equal(st.raise, undefined);
  // przejęcie przerywa rozbudowę
  st.pop = 40;
  s.factions[A].res = { food: 900, mat: 900, ess: 900 };
  assert.equal(upgradeError(s, st), null);
  assert.ok(upgradeSettlement(s, st));
  assert.equal(home(s).raise?.level, 3);
  captureSettlement(s, st, B);
  assert.equal(st.raise, undefined);
  assert.equal(st.level, 2);
  // SI Grzybni: od razu, jak dawniej
  const g = createWorld(77, 0.85);
  prime(g);
  const spore = g.settlements.find((x) => x.faction === 1)!;
  spore.pop = 30;
  g.factions[1].res = { food: 900, mat: 900, ess: 900 };
  assert.ok(upgradeSettlement(g, spore, 'granary'));
  assert.equal(spore.level, 2);
  assert.equal(spore.raise, undefined);
});

test('Grzybnia i Szklani szkolą jak dawniej: same Koszary i poziom osady', () => {
  const g = createWorld(77, 0.85);
  prime(g);
  for (const [f, units] of [[1, ['sporeling', 'rootguard', 'spitter', 'bloater']], [2, ['shard', 'mirror', 'colossus', 'choir']]] as const) {
    const st = g.settlements.find((x) => x.faction === f)!;
    st.level=1;st.spec=null; // bazowy czas bez premii specjalizacji nowej siedziby
    for (const u of units) {
      assert.equal(localTrainBlock(g, st, u) === null || localTrainBlock(g, st, u) === 'Wymaga koszar', true);
      assert.equal(realmFacilityBlock(g, f, u), null, `${u}: bez zaplecza`);
      assert.equal(trainTimeFor(g, st, u), UNITS[u].trainTime);
      assert.equal(recruitXp(g, st, u), 0);
    }
  }
});

test('Pobór zleca jeźdźców tylko osadom ze Stajniami, a piechotę kieruje gdzie indziej', () => {
  const s = arena();
  const a = home(s);
  s.factions[A].discoveries.push('riding');
  done(s, a, 'barracks', 42, 41);
  done(s, a, 'stables', 43, 42);
  const b = createSettlement(s, A, 60, 40, false);
  b.pop = 30;
  done(s, b, 'barracks', 61, 41);
  for (const st of [a, b]) for (let k = 0; k < 6; k++) done(s, st, 'huts', st.x - 3 + k, st.y + 3);
  run(s, 2);
  s.buildings.find((x) => x.type === 'stables')!.pen = { ready: 2, prep: [], young: [] };
  a.pop = 30;
  b.pop = 30;
  withPlayer(s, A, () => {
    cmdPlan(s, { op: 'keep', unit: 'rider', delta: 4 });
    cmdPlan(s, { op: 'keep', unit: 'warden', delta: 6 });
  });
  s.factions[A].res = { food: 5000, mat: 5000, ess: 5000 };
  assert.ok(settlementRecruit(s, b, s.factions[A].plan!).ok);
  runPlan(s, A, true);
  assert.ok(a.queue.every((q) => q.unit === 'rider'), `osada ze Stajniami szkoli jeźdźców: ${a.queue.map((q) => q.unit)}`);
  assert.ok(b.queue.length > 0 && b.queue.every((q) => q.unit === 'warden'), `piechota w drugiej osadzie: ${b.queue.map((q) => q.unit)}`);
  // bez Stajni pobór mówi, czego brakuje
  s.buildings = s.buildings.filter((x) => x.type !== 'stables');
  rebuildIndex(s);
  a.queue = [];
  b.queue = [];
  assert.match(unitBlock(s, A, 'rider')!, /Stajni/);
  runPlan(s, A, true);
  assert.ok(![...a.queue, ...b.queue].some((q) => q.unit === 'rider'), 'bez Stajni nikt nie szkoli jeźdźców');
  assert.ok(a.queue.some((q) => q.unit === 'warden'), 'osada bez potrzebnego zaplecza przyjmuje piechotę');
});

test('pobór wojenny zostawia obsadę zaplecza Koszar', () => {
  const s = arena();
  const st = home(s);
  s.factions[A].discoveries.push('riding', 'herbs');
  done(s, st, 'barracks', 42, 41);
  for (let k = 0; k < 6; k++) done(s, st, 'huts', st.x - 3 + k, st.y + 3);
  for (let k = 0; k < 4; k++) done(s, st, 'farm', st.x - 2 + k, st.y - 3);
  const before = reserveFor(s, st, 'war');
  done(s, st, 'stables', 43, 42);
  assert.equal(reserveFor(s, st, 'war'), before + 1);
});

test('zapis 6: trwająca rozbudowa przetrwa zapis, uszkodzona znika, starszy zapis wczytuje się bez niej', () => {
  assert.equal(SAVE_VERSION, 9);
  const s = arena();
  const st = home(s);
  st.pop = 30;
  upgradeSettlement(s, st, 'port');
  run(s, 10);
  const copy = migrate(JSON.parse(JSON.stringify(s)));
  prime(copy);
  run(s, 40);
  run(copy, 40);
  assert.deepEqual(copy, s);
  assert.equal(home(copy).level, 2);
  const broken = JSON.parse(JSON.stringify(s)) as GameState;
  broken.settlements[0].raise = { level: 9, left: 3, total: 0 };
  assert.equal(migrate(broken).settlements[0].raise, undefined);
  const old = JSON.parse(JSON.stringify(arena())) as GameState;
  old.version = 5;
  assert.equal(migrate(old).version, SAVE_VERSION);
});

test('multiplayer: rozkazy budowy zaplecza przez serwer, a widok rywala nie zdradza wybranej specjalizacji', () => {
  const s = arena();
  const ctx = { offers: [], nextOffer: 1 };
  const st = home(s, B);
  done(s, st, 'barracks', 92, 41);
  s.factions[B].discoveries.push('herbs');
  assert.throws(() => applyAction(s, B, { kind: 'build', type: 'infirmary', x: 87, y: 43 }, ctx), /Za daleko od Koszar/);
  assert.equal(applyAction(s, B, { kind: 'build', type: 'infirmary', x: 93, y: 42 }, ctx), '');
  assert.ok(s.buildings.some((b) => b.type === 'infirmary' && b.faction === B));
  st.pop = 30;
  assert.equal(applyAction(s, B, { kind: 'upgrade', id: st.id, spec: 'fortress' }, ctx), '');
  assert.equal(st.raise?.spec, 'fortress');
  // właściciel widzi swój wybór; gospodarz z oddziałem przy osadzie widzi rusztowania, ale nie specjalizację
  const own = project(s, B, newKnowledge(s), ctx).settlements.find((x) => x.faction === 0)!;
  assert.equal(own.raise?.spec, 'fortress');
  spawnUnit(s, 'scout', A, st.x + 2.5, st.y + 0.5);
  updateVision(s);
  const foreign = project(s, A, newKnowledge(s), ctx).settlements.find((x) => x.id === st.id)!;
  assert.ok(foreign.raise, 'rusztowania widać');
  assert.equal(foreign.raise!.spec, undefined, 'wyboru nie widać');
  own.raise!.left = -1;
  assert.notEqual(st.raise!.left, -1, 'kopia widoku nie dotyka stanu');
});
