// Zakłady osad w nowych światach: miejsca według poziomu osady, rozbudowa Pól, Wyrębów i Skraplaczy
// w miejscu, Pobór liczący rzeczywiste stanowiska, przejęcie, zniszczenie, zapis i widoki multiplayera.
// Dawne światy oraz społeczności SI nie dziedziczą tych zasad.
import test from 'node:test';
import assert from 'node:assert/strict';
import { T } from '../src/content/terrain';
import { WORK_TIERS } from '../src/content/works';
import { createSettlement, demolish, makeBuilding, placeBuilding, placementError, recomputeTerritory, spawnUnit } from '../src/sim/build';
import { FACTIONS } from '../src/content/factions';
import { cmdUpgradeWork } from '../src/sim/commands';
import { buildingYield, updateEconomy } from '../src/sim/economy';
import { createWorld } from '../src/sim/mapgen';
import { withPlayer } from '../src/sim/player';
import { realmTick } from '../src/sim/realm';
import { reserveFor } from '../src/sim/recruit';
import { migrate } from '../src/sim/save';
import { prime, tick } from '../src/sim/sim';
import { siteBonuses, storageCap } from '../src/sim/specs';
import { captureSettlement, damage } from '../src/sim/units';
import { updateVision } from '../src/sim/vision';
import type { Building, GameState, Settlement } from '../src/sim/types';
import { derived, fxQueue, rebuildIndex } from '../src/sim/world';
void derived;
import { plotError, plotsUsed, upgradeWork, upgradeWorkError, workLands, workPlots, workTier, workWorkers, worksRules } from '../src/sim/works';
import { applyAction } from '../server/actions';
import { newKnowledge, project } from '../server/view';

const A = 0;
const B = 4;

/** płaska łąka z dwoma graczami (bez SI): osada A na (40,40), B na (90,40) */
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

function done(s: GameState, st: Settlement, type: string, x: number, y: number): Building {
  const b = makeBuilding(s, type, st.faction, st.id, x, y, 1);
  s.buildings.push(b);
  rebuildIndex(s);
  return b;
}

const home = (s: GameState, f = A) => s.settlements.find((st) => st.faction === f)!;
const finish = (s: GameState, b: Building) => run(s, Math.ceil(b.upgrade!.total) + 1);

test('nowe światy mają miejsca zakładów według poziomu osady; inne budowle i dawne światy bez limitu', () => {
  const s = arena();
  const st = home(s);
  assert.equal(s.flags.works, 1);
  assert.ok(worksRules(s, A));
  assert.deepEqual([1, 2, 3].map((level) => workPlots({ ...st, level })), [4, 6, 8]);
  s.map.terrain[37 * s.map.w + 38] = T.FOREST;
  for (const [type, x, y] of [['farm', 41, 42], ['farm', 42, 42], ['lumber', 38, 37], ['condenser', 42, 43]] as const) {
    assert.equal(placementError(s, A, type, x, y), null, type);
    placeBuilding(s, A, type, x, y);
  }
  assert.equal(plotsUsed(s, st), 4, 'zakład w budowie zajmuje miejsce');
  assert.equal(placementError(s, A, 'farm', 43, 42), 'Brak miejsca na zakład (4/4): rozbuduj osadę albo któryś zakład');
  // Chaty, Koszary i wieże nie są zakładami
  assert.equal(placementError(s, A, 'huts', 38, 42), null);
  assert.equal(placementError(s, A, 'barracks', 38, 43), null);
  assert.equal(placementError(s, A, 'tower', 37, 40), null);
  st.level = 2;
  assert.equal(placementError(s, A, 'farm', 43, 42), null);
  // dawny świat: ten sam układ bez limitu zakładów
  const old = arena();
  delete old.flags.works;
  const ost = home(old);
  for (let k = 0; k < 6; k++) done(old, ost, 'farm', 38 + k, 42);
  assert.equal(placementError(old, A, 'farm', 42, 43), null);
  assert.equal(worksRules(old, A), false);
});

test('społeczności SI nie dziedziczą limitu zakładów ani rozbudowy', () => {
  const g = createWorld(77, 0.85);
  prime(g);
  assert.equal(g.flags.works, 1);
  for (const f of g.factions) if (f.ai && f.defId !== 'kin') assert.equal(worksRules(g, f.id), false, f.defId);
  const spore = g.settlements.find((x) => g.factions[x.faction].defId === 'spore')!;
  const b = makeBuilding(g, 'farm', spore.faction, spore.id, spore.x + 1, spore.y, 1);
  g.buildings.push(b);
  assert.equal(plotError(g, spore.faction, spore, 'farm'), null);
  assert.match(upgradeWorkError(g, b)!, /nowych światach/);
});

test('Zagroda: rozbudowa płatna od razu, trwa w rusztowaniach, potem 3 robotników i łany na wolnej ziemi', () => {
  const s = arena();
  const st = home(s);
  const farm = done(s, st, 'farm', 42, 42);
  run(s, 2);
  const before = buildingYield(s, farm, 2).food!;
  const res = { ...s.factions[A].res };
  assert.equal(withPlayer(s, A, () => cmdUpgradeWork(s, farm)), null);
  assert.equal(s.factions[A].res.mat, res.mat - WORK_TIERS.farm[0].cost.mat!);
  assert.deepEqual(farm.upgrade, { tier: 2, left: 20, total: 20 });
  assert.equal(upgradeWorkError(s, farm), 'Rozbudowa już trwa');
  assert.equal(workTier(s, farm), 1, 'w trakcie rozbudowy zakład pracuje na dawnym poziomie');
  assert.equal(workWorkers(s, farm), 2);
  finish(s, farm);
  assert.equal(farm.tier, 2);
  assert.equal(farm.upgrade, undefined);
  assert.equal(workWorkers(s, farm), 3);
  assert.equal(workLands(s, farm).length, 8, 'wolna łąka dookoła');
  const label = siteBonuses(s, 'farm', farm.x, farm.y, A, farm.id).find((x) => x.label.startsWith('Sąsiednie pola i łany'));
  assert.ok(label && Math.abs(label.mult - 1.6) < 1e-9, 'łany liczą się do premii, najwyżej 5');
  const after = buildingYield(s, farm, 3).food!;
  assert.ok(after > before * 2, `${after} > 2×${before}`);
  // zabudowanie łanów zmniejsza premię; inne zakłady obok nadal się liczą jak dawniej
  for (const [dx, dy] of [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1]]) done(s, st, 'huts', farm.x + dx, farm.y + dy);
  assert.equal(workLands(s, farm).length, 2);
  // poziom 3 tylko w Spichlerzu
  assert.equal(upgradeWorkError(s, farm), 'Tylko w osadzie o specjalizacji Spichlerz');
  st.level = 2;
  st.spec = 'granary';
  assert.equal(upgradeWorkError(s, farm), null);
  const cap = storageCap(s, A, 'food');
  assert.ok(upgradeWork(s, farm));
  finish(s, farm);
  assert.equal(farm.tier, 3);
  assert.equal(workWorkers(s, farm), 4);
  assert.equal(storageCap(s, A, 'food'), cap + 100, 'spichrz Folwarku');
  assert.equal(upgradeWorkError(s, farm), 'Najwyższy poziom zakładu');
});

test('rozbudowy nie da się zacząć w budowie, w placówce ponad władzą, przy niepokoju ani bez zasobów', () => {
  const s = arena();
  const st = home(s);
  const raw = makeBuilding(s, 'farm', A, st.id, 44, 44, 0.5);
  s.buildings.push(raw);
  rebuildIndex(s);
  assert.equal(upgradeWorkError(s, raw), 'Najpierw dokończ budowę');
  raw.progress = 1;
  s.factions[A].res = { food: 0, mat: 39, ess: 0 };
  assert.equal(upgradeWorkError(s, raw), 'Brak zasobów');
  s.factions[A].res = { food: 900, mat: 900, ess: 900 };
  st.unrestUntil = s.time + 50;
  assert.equal(upgradeWorkError(s, raw), 'Niepokój w osadzie');
  st.unrestUntil = 0;
  // placówka ponad władzą: tylko praca i zakłady poziomu 1
  for (const [k, x] of [52, 62, 72, 30, 20].entries()) createSettlement(s, A, x, 50 + (k % 2) * 10, false);
  realmTick(s);
  const outpost = s.settlements.filter((x) => x.faction === A).find((x) => s.factions[A].flags[`beyond${x.id}`] !== undefined)!;
  assert.ok(outpost, 'jest placówka ponad władzą');
  const far = done(s, outpost, 'farm', outpost.x + 2, outpost.y);
  assert.equal(upgradeWorkError(s, far), 'Placówka ponad władzą nie rozbudowuje zakładów');
  // Chaty i Koszary nie mają poziomów
  assert.equal(upgradeWorkError(s, done(s, st, 'huts', 38, 38)), 'Tego budynku się nie rozbudowuje');
});

test('Leśniczówka sięga 3 pola i sadzi las, a Skraplarnia pracuje pod mgłą z szerszego pasa', () => {
  const s = arena();
  const st = home(s);
  const w = s.map.w;
  for (let y = 30; y <= 36; y++) for (let x = 36; x <= 46; x++) s.map.terrain[y * w + x] = T.FOREST;
  const plain = done(s, st, 'lumber', 38, 33);
  const lodge = done(s, st, 'lumber', 44, 33);
  lodge.tier = 2;
  run(s, 200);
  const cutAround = (b: Building, r: number) => {
    let sum = 0;
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) sum += s.map.cut[(b.y + dy) * w + b.x + dx];
    return sum;
  };
  assert.ok(plain.workers === 2 && lodge.workers === 3);
  assert.ok(cutAround(lodge, 1) < cutAround(plain, 1), 'sadzenie i szerszy zasięg oszczędzają najbliższy las');
  assert.ok(siteBonuses(s, 'lumber', lodge.x, lodge.y, A, lodge.id).some((x) => x.label.includes('zasięg 3')));
  // Skraplacz zalany przestaje pracować, Skraplarnia na palach nie
  const plainC = done(s, st, 'condenser', 36, 46);
  const tower = done(s, st, 'condenser', 46, 46);
  tower.tier = 2;
  for (let y = 43; y <= 49; y++) for (let x = 33; x <= 49; x++) s.map.elev[y * w + x] = 0.05;
  s.tide.level = 0.3;
  derived(s).anchorDirty = true;
  run(s, 2);
  assert.deepEqual(buildingYield(s, plainC, 2), {});
  assert.ok((buildingYield(s, tower, 3).ess ?? 0) > 0.4, 'zbiór z zalanych pól wokół');
});

test('Pobór liczy stanowiska rozbudowanych zakładów, a mniej zakładów zwalnia mieszkańców wyłącznie ponad obsadę', () => {
  const s = arena();
  const st = home(s);
  for (let k = 0; k < 6; k++) done(s, st, 'huts', 34 + k, 46);
  const farms = [0, 1, 2].map((k) => done(s, st, 'farm', 42 + k, 42));
  run(s, 2);
  st.pop = 30;
  assert.equal(reserveFor(s, st, 'economy'), 20, 'próg ziem 20 przy małej obsadzie');
  assert.equal(reserveFor(s, st, 'war'), 6);
  for (const b of farms) b.tier = 3;
  assert.equal(reserveFor(s, st, 'war'), 12, 'Folwarki: 4 stanowiska każdy');
});

test('przejęcie zachowuje ukończony poziom, przerywa rozbudowę bez zwrotu i respektuje miejsca nowego właściciela', () => {
  const s = arena();
  const st = home(s, B);
  const a = done(s, st, 'farm', 91, 42);
  const b = done(s, st, 'farm', 92, 42);
  a.tier = 2;
  const res = { ...s.factions[B].res };
  assert.ok(upgradeWork(s, b));
  const paid = res.mat - s.factions[B].res.mat;
  assert.equal(paid, 40);
  captureSettlement(s, st, A);
  assert.equal(a.faction, A);
  assert.equal(a.tier, 2, 'Zagroda zostaje Zagrodą');
  assert.equal(workTier(s, a), 2);
  assert.equal(b.upgrade, undefined, 'rusztowania przepadają');
  assert.equal(b.tier, undefined);
  assert.equal(s.factions[B].res.mat, res.mat - paid, 'bez zwrotu dla nikogo');
  for (let k = 0; k < 2; k++) done(s, st, 'farm', 88 + k, 42);
  recomputeTerritory(s);
  assert.match(placementError(s, A, 'farm', 90, 43)!, /Brak miejsca na zakład \(4\/4\)/);
});

test('zniszczenie i rozbiórka zwalniają miejsce, nie zwracają kosztów, a odbudowa zaczyna od poziomu 1', () => {
  const s = arena();
  const st = home(s);
  const works = [0, 1, 2, 3].map((k) => done(s, st, 'farm', 42 + k, 42));
  works[0].tier = 3;
  assert.ok(upgradeWork(s, works[1]));
  const res = { ...s.factions[A].res };
  assert.ok(placementError(s, A, 'farm', 42, 44));
  damage(s, null, 4, works[0], 1e6);
  demolish(s, works[1]);
  rebuildIndex(s);
  assert.deepEqual(s.factions[A].res, res, 'nic nie wraca');
  assert.equal(plotsUsed(s, st), 2);
  const again = placeBuilding(s, A, 'farm', 42, 42)!;
  assert.ok(again);
  assert.equal(again.tier, undefined);
  assert.equal(workTier(s, again), 1);
});

test('zapis: poziom i trwająca rozbudowa przetrwają, uszkodzone wartości znikają, przebieg jest deterministyczny', () => {
  const s = arena();
  const st = home(s);
  const farm = done(s, st, 'farm', 44, 44);
  const lumber = done(s, st, 'condenser', 46, 44);
  lumber.tier = 2;
  upgradeWork(s, farm);
  run(s, 5);
  const copy = migrate(JSON.parse(JSON.stringify(s)));
  prime(copy);
  run(s, 30);
  run(copy, 30);
  assert.deepEqual(copy, s);
  assert.equal(copy.buildings.find((b) => b.id === farm.id)!.tier, 2);
  const broken = JSON.parse(JSON.stringify(s)) as GameState;
  const bf = broken.buildings.find((b) => b.id === farm.id)!;
  bf.tier = 7;
  bf.upgrade = { tier: 9, left: 3, total: 0 };
  broken.buildings.find((b) => b.type === 'huts' || b.type === 'hearth')!.tier = 2;
  const fixed = migrate(broken);
  assert.equal(fixed.buildings.find((b) => b.id === farm.id)!.tier, undefined);
  assert.equal(fixed.buildings.find((b) => b.id === farm.id)!.upgrade, undefined);
  assert.ok(fixed.buildings.every((b) => b.type === 'farm' || b.type === 'condenser' || b.tier === undefined));
});

test('multiplayer: rozbudowa przez serwer tylko własnego zakładu, widok pokazuje poziom i rusztowania bez wspólnych referencji', () => {
  const s = arena();
  const ctx = { offers: [], nextOffer: 1 };
  const st = home(s, B);
  const farm = done(s, st, 'farm', 92, 42);
  const mine = done(s, home(s), 'farm', 42, 42);
  assert.throws(() => applyAction(s, A, { kind: 'upgradeWork', id: farm.id }, ctx), /Nieprawidłowy cel rozkazu/);
  assert.throws(() => applyAction(s, B, { kind: 'upgradeWork', id: 'x' as unknown as number }, ctx));
  assert.equal(applyAction(s, B, { kind: 'upgradeWork', id: farm.id }, ctx), '');
  assert.equal(farm.upgrade?.tier, 2);
  assert.throws(() => applyAction(s, B, { kind: 'upgradeWork', id: farm.id }, ctx), /Rozbudowa już trwa/);
  run(s, 0.4);
  const own = project(s, B, newKnowledge(s), ctx);
  assert.equal(own.flags.works, 1);
  const seen = own.buildings.find((b) => b.id === farm.id)!;
  assert.equal(seen.upgrade!.left, Math.ceil(farm.upgrade!.left));
  seen.upgrade!.left = -5;
  assert.notEqual(farm.upgrade!.left, -5, 'kopia widoku nie dotyka stanu');
  // rywal z oddziałem obok widzi rusztowania i poziom, ale nie obsadę
  const memory = newKnowledge(s);
  // pokój: garnizon nie strzela do zwiadowcy, który tylko patrzy
  s.factions[A].peace[B] = true;
  s.factions[B].peace[A] = true;
  const u = spawnUnit(s, 'scout', A, farm.x + 1.5, farm.y + 0.5);
  u.stance = 'defensive';
  updateVision(s);
  const foreign = project(s, A, memory, ctx).buildings.find((b) => b.id === farm.id)!;
  assert.ok(foreign.upgrade, 'rusztowania widać');
  assert.equal(foreign.workers, 0);
  finish(s, farm);
  assert.equal(project(s, A, memory, ctx).buildings.find((b) => b.id === farm.id)!.tier, 2);
  // stan zakładu poza polem widzenia nie odświeża się
  s.units = s.units.filter((x) => x.id !== u.id);
  rebuildIndex(s);
  updateVision(s);
  project(s, A, memory, ctx);
  st.level = 2;
  st.spec = 'granary';
  upgradeWork(s, farm);
  const hidden = project(s, A, memory, ctx).buildings.find((b) => b.id === farm.id)!;
  assert.equal(hidden.upgrade, undefined, 'ukryta rozbudowa nie trafia do pamięci rywala');
  void mine;
});

test('bot grający Ludźmi rozbudowuje zakłady, gdy brakuje miejsc, i respektuje limit', () => {
  const s = createWorld(31, 0.85, { names: ['A', 'Bot'], aiCount: 0 });
  prime(s);
  const prev = FACTIONS.kin.ai;
  FACTIONS.kin.ai = { aggression: 0.2, maxSettlements: 2, army: [{ unit: 'warden', weight: 1 }], playerBias: 0 };
  try {
    const bot = s.factions.find((f) => f.defId === 'kin' && f.id !== A && f.alive)!;
    bot.ai = { thinkAt: 0, attackAt: 1e9, attacks: 0, targetSettlementId: null, lastExpand: 0, sporeAt: 0, demandAt: 1e9, expedition: null, diploAt: 1e9 };
    for (let t = 0; t < 900; t++) {
      for (let k = 0; k < 10; k++) tick(s);
      fxQueue.length = 0;
      bot.res.mat = Math.max(bot.res.mat, 600);
      bot.res.food = Math.max(bot.res.food, 600);
      bot.res.ess = Math.max(bot.res.ess, 300);
    }
    const towns = s.settlements.filter((x) => x.faction === bot.id);
    assert.ok(towns.length > 0);
    for (const st of towns) assert.ok(plotsUsed(s, st) <= workPlots(st), `${st.name}: ${plotsUsed(s, st)}/${workPlots(st)}`);
    assert.ok(s.buildings.some((b) => b.faction === bot.id && ((b.tier ?? 1) > 1 || b.upgrade)), 'bot rozbudował co najmniej jeden zakład');
  } finally {
    FACTIONS.kin.ai = prev;
  }
});

test('gospodarka nowego świata: przydział robotników według stanowisk rozbudowanego zakładu', () => {
  const s = arena();
  const st = home(s);
  const farm = done(s, st, 'farm', 42, 42);
  farm.tier = 2;
  done(s, st, 'lumber', 38, 37).tier = 2;
  st.pop = 5;
  updateEconomy(s, 1);
  assert.equal(farm.workers, 3, 'pola obsadzane w pierwszej kolejności');
  st.pop = 30;
  updateEconomy(s, 1);
  assert.equal(s.buildings.filter((b) => b.settlementId === st.id).reduce((a, b) => a + b.workers, 0), 6);
});
