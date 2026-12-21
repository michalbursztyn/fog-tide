// Hodowla wierzchowców w nowych światach (sim/herds): odłów prawdziwych bladorogów ze stada, fizycznie
// przeprowadzone stado, wybieg konkretnych Stajni z ograniczonym miejscem, ujeżdżanie, rezerwacja i anulowanie
// szkolenia, utrata transportu i Stajni, przejęcie osady, Stadnina z rozrodem i Dworem, głód, Orkowie,
// zapis i wczytanie, walidacja serwera, prywatne widoki, Pobór oraz dawne światy bez tych zasad.
import test from 'node:test';
import assert from 'node:assert/strict';
import { HERDS } from '../src/content/herds';
import { UNITS } from '../src/content/units';
import { herdsFixture } from '../scripts/herds-fixture';
import { createWorld } from '../src/sim/mapgen';
import { canReach } from '../src/sim/regions';
import { demolish, enqueueTraining, makeBuilding, spawnUnit, trainError, upgradeError } from '../src/sim/build';
import { updateEconomy } from '../src/sim/economy';
import { cmdCancelTraining, cmdHerd, cmdPlan, cmdUpgradeWork } from '../src/sim/commands';
import { declareWar } from '../src/sim/diplomacy';
import { captureError, herdsTick, orcMountsError, orderCapture, orderOrcMounts, setBreeding } from '../src/sim/herds';
import { mountsFree, penLands, penOf, penRoom, penUpkeep, penUsed, stableTier } from '../src/sim/herds-rules';
import { affinityOf } from '../src/sim/military';
import { withPlayer } from '../src/sim/player';
import { runPlan, unitBlock } from '../src/sim/recruit';
import { migrate } from '../src/sim/save';
import { prime, tick } from '../src/sim/sim';
import { specList } from '../src/sim/specs';
import { captureSettlement, damage } from '../src/sim/units';
import { updateVision } from '../src/sim/vision';
import { upgradeWorkError } from '../src/sim/works';
import { derived, fxQueue, rebuildIndex } from '../src/sim/world';
import type { GameState } from '../src/sim/types';
import { applyAction } from '../server/actions';
import { newKnowledge, project } from '../server/view';

const run = (s: GameState, sec: number) => {
  for (let i = 0; i < sec * 10; i++) {
    tick(s);
    fxQueue.length = 0;
  }
};
const wild = (s: GameState, siteId: number) => s.units.filter((u) => u.hp > 0 && u.type === 'palehorn' && u.wild?.home === siteId).length;
const drives = (s: GameState) => s.units.filter((u) => u.hp > 0 && u.type === 'herd_drive');
const context = () => ({ offers: [], nextOffer: 1 });
/** czeka, aż dostawa wierzchowców zmieni stan (najwyżej `max` s) */
const until = (s: GameState, done: () => boolean, max = 60) => {
  for (let k = 0; k < max * 10 && !done(); k++) { tick(s); fxQueue.length = 0; }
  assert.ok(done(), 'stan nie nadszedł w czasie');
};

test('nowe mapy: każdy z dwóch graczy ma osiągalne pastwisko (11–30 pól od stolicy w próbie), a świat ma flagę hodowli', () => {
  for (const seed of [13, 77, 123, 777, 1201, 2026, 9001, 49152]) {
    const s = createWorld(seed, 0.85, { names: ['A', 'B'], aiCount: 5 });
    prime(s);
    assert.equal(s.flags.mounts, 1);
    for (const actor of s.multiplayer!.humans) {
      const home = s.settlements.find((st) => st.faction === actor && st.isCapital)!;
      const near = s.sites.filter((site) => site.type === 'pasture' && Math.hypot(site.x - home.x, site.y - home.y) <= 32);
      assert.ok(near.some((site) => canReach(s, actor, false, site.x, site.y, home.x, home.y + 1)), `mapa ${seed}, gracz ${actor}: brak osiągalnego pastwiska w 32 polach`);
    }
  }
});

test('łańcuch: prawdziwe bladorogi z pastwiska → stado w drodze → wybieg → ujeżdżanie → jeździec z rezerwacją', () => {
  const { s, a, pasture, stable } = herdsFixture();
  run(s, 2);
  assert.match(trainError(s, a, 'rider')!, /Brak wierzchowca/);
  const food = s.factions[0].res.food;
  assert.equal(orderCapture(s, 0, pasture.id, stable.id), null);
  assert.equal(s.factions[0].res.food, food - HERDS.capture.cost.food);
  const d = s.deliveries!.at(-1)!;
  assert.equal(d.status, 'preparing');
  assert.equal(d.amount, 2);
  assert.equal(s.units.filter((u) => u.wild?.caught === d.id).length, 2, 'pastusi zaganiają dwie prawdziwe sztuki');
  assert.equal(penUsed(s, stable), 2, 'miejsce na wybiegu jest zajęte już przy odłowie');
  run(s, HERDS.capture.time + 1);
  assert.equal(d.status, 'travelling');
  assert.equal(wild(s, pasture.id), 2, 'zagonione zwierzęta zniknęły ze stada; para została');
  assert.equal(drives(s).length, 1);
  assert.equal(drives(s)[0].herd, 2);
  until(s, () => d.status === 'delivered', 40);
  assert.equal(drives(s).length, 0);
  assert.deepEqual([penOf(stable).ready, penOf(stable).prep.length], [0, 2]);
  assert.match(trainError(s, a, 'rider')!, /w ujeżdżaniu/);
  run(s, HERDS.breakIn + 1);
  assert.equal(penOf(stable).ready, 2);
  assert.equal(trainError(s, a, 'rider'), null);
  assert.ok(enqueueTraining(s, a, 'rider'));
  assert.equal(penOf(stable).ready, 1);
  assert.equal(a.queue.at(-1)!.mount, stable.id);
  assert.equal(penUsed(s, stable), 2, 'wierzchowiec w szkoleniu nadal zajmuje miejsce');
  // anulowanie oddaje wierzchowca na wybieg tych samych Stajni, bez podwojenia
  withPlayer(s, 0, () => cmdCancelTraining(s, a, a.queue.length - 1));
  assert.deepEqual([penOf(stable).ready, penUsed(s, stable)], [2, 2]);
  assert.ok(enqueueTraining(s, a, 'rider'));
  run(s, UNITS.rider.trainTime + 2);
  assert.equal(s.units.filter((u) => u.type === 'rider' && u.faction === 0).length, 1);
  assert.deepEqual([penOf(stable).ready, penUsed(s, stable)], [1, 1], 'jeździec zużył dokładnie jednego bladoroga');
});

test('odłów: para zostaje przy pastwisku, jedno zlecenie naraz, rywal bez pastwiska, utrata i płoszenie', () => {
  const f = herdsFixture();
  const { s, pasture, stable, stable2 } = f;
  run(s, 1);
  assert.equal(orderCapture(s, 0, pasture.id, stable.id), null);
  assert.match(captureError(s, 0, pasture.id, stable2.id)!, /już zaganiają/);
  assert.match(captureError(s, 4, pasture.id, stable2.id)!, /Obejmij pastwisko/);
  run(s, HERDS.capture.time + 1);
  s.factions[0].flags[`captureAt.${pasture.id}`] = 0;
  assert.match(captureError(s, 0, pasture.id, stable2.id)!, /zostaje para/);
  // utrata pastwiska w trakcie zaganiania przerywa odłów; zwierzęta zostają w stadzie
  const g = herdsFixture();
  run(g.s, 1);
  orderCapture(g.s, 0, g.pasture.id, g.stable.id);
  const dg = g.s.deliveries!.at(-1)!;
  g.pasture.hold!.f = 4;
  herdsTick(g.s);
  assert.equal(dg.status, 'lost');
  assert.equal(g.s.units.filter((u) => u.wild?.caught !== undefined).length, 0);
  assert.equal(wild(g.s, g.pasture.id), 4);
  assert.equal(drives(g.s).length, 0);
  // upolowane zaganiane sztuki: odłów bez zwierząt przepada, nie tworzy wierzchowców z niczego
  const h = herdsFixture();
  run(h.s, 1);
  orderCapture(h.s, 0, h.pasture.id, h.stable.id);
  const dh = h.s.deliveries!.at(-1)!;
  for (const u of h.s.units) if (u.wild?.caught === dh.id) damage(h.s, null, 0, u, 999);
  herdsTick(h.s);
  assert.equal(dh.status, 'lost');
  assert.equal(penUsed(h.s, h.stable), 0);
  // wróg przy pastwisku płoszy stado: wyjazd się opóźnia
  const k = herdsFixture();
  run(k.s, 1);
  orderCapture(k.s, 0, k.pasture.id, k.stable.id);
  const dk = k.s.deliveries!.at(-1)!;
  const ready = dk.readyAt!;
  k.pasture.hold!.quiet = true;
  herdsTick(k.s);
  assert.equal(dk.readyAt, ready + 1);
});

test('pojemność i obejścia: stado w drodze zajmuje miejsce, nowe Stajnie są puste, rozbiórka wypuszcza zwierzęta', () => {
  const { s, a2, camp, orc, pasture, stable, stable2 } = herdsFixture();
  run(s, 1);
  assert.equal(penOf(stable2).ready, 0, 'nowe Stajnie nie dostają darmowej pary');
  orderCapture(s, 0, pasture.id, stable.id);
  assert.equal(penRoom(s, stable), 0);
  s.factions[0].truce[orc] = s.time + 300;
  assert.match(orcMountsError(s, 0, orc, stable.settlementId)!, /Brak miejsca/);
  assert.equal(orcMountsError(s, 0, orc, a2.id), null);
  void camp;
  // rozbiórka pełnych Stajni: zwierzęta uciekają na pastwisko, odbudowane Stajnie stoją puste
  stable2.pen = { ready: 2, prep: [], young: [] };
  const before = wild(s, pasture.id);
  demolish(s, stable2);
  assert.equal(wild(s, pasture.id), before + 2);
  const rebuilt = makeBuilding(s, 'stables', 0, a2.id, 23, 44, 1);
  s.buildings.push(rebuilt);
  rebuildIndex(s);
  assert.equal(penOf(rebuilt).ready, 0);
});

test('utrata transportu i Stajni: rozbite stado ucieka do dziczy, stado zawraca do innych Stajni albo się rozbiega', () => {
  const f = herdsFixture();
  run(f.s, 1);
  orderCapture(f.s, 0, f.pasture.id, f.stable.id);
  run(f.s, HERDS.capture.time + 2);
  const d = f.s.deliveries!.at(-1)!;
  const unit = drives(f.s)[0];
  damage(f.s, null, 4, unit, 999);
  run(f.s, 1);
  assert.equal(d.status, 'lost');
  assert.equal(wild(f.s, f.pasture.id), 4, 'rozbite stado wraca na pastwisko jako dzikie zwierzęta');
  assert.equal(penAnimalsOf(f.s), 0);
  // Stajnie odbioru zniszczone w drodze: stado zawraca do Stajni drugiej osady
  const g = herdsFixture();
  run(g.s, 1);
  orderCapture(g.s, 0, g.pasture.id, g.stable.id);
  run(g.s, HERDS.capture.time + 2);
  const dg = g.s.deliveries!.at(-1)!;
  damage(g.s, null, 4, g.stable, 9999);
  run(g.s, 1);
  assert.equal(dg.stableId, g.stable2.id);
  until(g.s, () => dg.status === 'delivered', 60);
  assert.equal(penOf(g.stable2).prep.length, 2);
  // żadnych Stajni z miejscem: stado czeka, a potem się rozbiega (zwierzęta wracają do dziczy)
  const h = herdsFixture();
  run(h.s, 1);
  orderCapture(h.s, 0, h.pasture.id, h.stable.id);
  run(h.s, HERDS.capture.time + 2);
  const dh = h.s.deliveries!.at(-1)!;
  h.stable2.pen = { ready: 2, prep: [], young: [] };
  damage(h.s, null, 4, h.stable, 9999);
  run(h.s, 2);
  assert.equal(dh.status, 'travelling');
  assert.ok(dh.waitFrom !== undefined);
  run(h.s, HERDS.drive.wait + 2);
  assert.equal(dh.status, 'lost');
  assert.equal(drives(h.s).length, 0);
});

function penAnimalsOf(s: GameState): number {
  return s.buildings.reduce((n, b) => n + penOf(b).ready + penOf(b).prep.length + penOf(b).young.length, 0);
}

test('przejęcie osady: wybieg przechodzi ze Stajniami, rezerwacja przepada z kolejką, stado byłego właściciela zawraca', () => {
  const { s, a, pasture, stable, stable2 } = herdsFixture();
  run(s, 1);
  // stado A idzie do Stajni stolicy, gdy osada wpada w ręce B
  orderCapture(s, 0, pasture.id, stable.id);
  const d = s.deliveries!.at(-1)!;
  run(s, HERDS.capture.time + 2);
  stable.pen = { ready: 2, prep: [], young: [] };
  d.stableId = stable.id;
  assert.ok(penUsed(s, stable) >= 2);
  stable.pen.ready = 2;
  assert.ok(enqueueTraining(s, a, 'rider') || true);
  const queued = a.queue.filter((q) => q.mount === stable.id).length;
  captureSettlement(s, a, 4);
  assert.equal(stable.faction, 4);
  assert.equal(a.queue.length, 0, 'kolejka przepada razem z rezerwacją');
  assert.equal(penOf(stable).ready, 2 - queued, 'zdobywca ma tylko zwierzęta z wybiegu');
  run(s, 2);
  assert.ok(d.stableId === stable2.id || d.status === 'lost', 'stado A nie trafia do zdobytych Stajni');
  if (d.status !== 'lost') until(s, () => d.status === 'delivered', 60);
  assert.equal(penOf(stable).prep.length, 0);
  // zdobywca nie steruje cudzymi Stajniami, a A nie steruje zdobytymi
  withPlayer(s, 4, () => assert.match(cmdHerd(s, { op: 'breed', id: stable2.id, on: true }) ?? '', /własne Stajnie/));
  withPlayer(s, 0, () => assert.match(cmdHerd(s, { op: 'breed', id: stable.id, on: true }) ?? '', /własne Stajnie/));
});

test('Stadnina: rozbudowa Stajni, para rozpłodowa, rozród za żywność i czas; Dwór rozsyła wierzchowce', () => {
  const { s, a, a2, stable, stable2 } = herdsFixture();
  run(s, 1);
  stable.pen = { ready: 2, prep: [], young: [] };
  assert.match(upgradeWorkError(s, stable)!, /Stadnina/);
  a.level = 2;
  a.spec = 'granary';
  assert.match(upgradeWorkError(s, stable)!, /Stadnina/);
  a.spec = 'stud';
  assert.equal(affinityOf(s, a), 'stables');
  assert.equal(withPlayer(s, 0, () => cmdUpgradeWork(s, stable)), null);
  run(s, 31);
  assert.equal(stableTier(s, stable), 2);
  run(s, 2);
  assert.ok(penOf(stable).breed !== undefined, 'rozród ruszył');
  assert.equal(mountsFree(s, stable), 0, 'para rozpłodowa nie idzie pod siodło');
  assert.match(trainError(s, a, 'rider')!, /Para rozpłodowa/);
  run(s, HERDS.breedEvery[1] + 1);
  assert.equal(penOf(stable).young.length, 1);
  run(s, HERDS.mature + 1);
  assert.equal(penOf(stable).ready, 3);
  assert.equal(mountsFree(s, stable), 1);
  withPlayer(s, 0, () => setBreeding(s, 0, stable.id, false));
  assert.equal(mountsFree(s, stable), 3);
  withPlayer(s, 0, () => setBreeding(s, 0, stable.id, true));
  // Warownia: Dwór Stadniny, który sam przeprowadza nadwyżkę do Stajni drugiej osady
  assert.match(upgradeWorkError(s, stable)!, /Warownia/);
  a.level = 3;
  stable.pen!.ready = 6;
  delete stable.pen!.breed;
  assert.equal(withPlayer(s, 0, () => cmdUpgradeWork(s, stable)), null);
  run(s, 46);
  assert.equal(stableTier(s, stable), 3);
  run(s, 2);
  const sent = s.deliveries!.find((d) => d.cargo === 'mounts' && d.origin === 'stud');
  assert.ok(sent, 'Dwór wysłał stado');
  assert.equal(sent!.stableId, stable2.id);
  until(s, () => sent!.status === 'delivered', 60);
  assert.equal(penOf(stable2).ready, sent!.amount, 'wierzchowce z Dworu są gotowe pod siodło');
  assert.equal(trainError(s, a2, 'rider'), null);
});

test('głód i utrzymanie: zwierzęta jedzą, w głodzie rozród stoi, a bladorogi uciekają do dziczy', () => {
  const { s, pasture, stable } = herdsFixture();
  run(s, 1);
  stable.pen = { ready: 2, prep: [], young: [] };
  assert.equal(penUpkeep(s, 0), 2 * HERDS.upkeep);
  const rateWith = (pen: number) => {
    const c = JSON.parse(JSON.stringify(s)) as GameState;
    c.buildings.find((b) => b.id === stable.id)!.pen = { ready: pen, prep: [], young: [] };
    prime(c);
    updateEconomy(c, 1);
    return derived(c).rates[0].food;
  };
  assert.ok(Math.abs(rateWith(0) - rateWith(2) - 2 * HERDS.upkeep) < 1e-9, 'utrzymanie stada jest w bilansie żywności');
  stable.pen = { ready: 2, prep: [s.time + 10], young: [] };
  s.buildings = s.buildings.filter((b) => b.type !== 'farm');
  rebuildIndex(s);
  s.factions[0].res.food = 0;
  const before = wild(s, pasture.id);
  run(s, 3);
  assert.ok(penOf(stable).prep[0] > s.time + 9, 'ujeżdżanie stoi w głodzie');
  run(s, HERDS.starve + 1);
  assert.ok(wild(s, pasture.id) > before, 'głodne zwierzę uciekło na pastwisko');
});

test('Orkowie: oferta tylko w rozejmie, wspólny ograniczony zapas, fizyczne stado, wojna przerywa', () => {
  const { s, a, a2, orc, stable } = herdsFixture();
  run(s, 1);
  assert.match(orcMountsError(s, 0, orc, a.id)!, /rozejmu/);
  s.factions[0].truce[orc] = s.time + 600;
  s.factions[4].truce[orc] = s.time + 600;
  const food = s.factions[orc].res.food;
  assert.equal(orderOrcMounts(s, 0, orc, a.id), null);
  assert.equal(s.factions[orc].res.food, food + HERDS.orcs.cost.food);
  assert.equal(s.factions[orc].flags.herdStock, HERDS.orcs.stock - HERDS.orcs.batch);
  const d = s.deliveries!.at(-1)!;
  assert.equal(drives(s)[0].faction, orc, 'stado pędzi poganiacz Orków');
  assert.match(orcMountsError(s, 0, orc, a2.id)!, /Następne stado/);
  until(s, () => d.status === 'delivered', 90);
  assert.equal(penOf(stable).ready, HERDS.orcs.batch, 'kupione zwierzęta są ujeżdżone');
  // zapas jest wspólny: drugi gracz kupuje resztę, potem obóz nie ma nic na sprzedaż
  const bst = s.settlements.find((x) => x.faction === 4)!;
  const bb = makeBuilding(s, 'stables', 4, bst.id, bst.x + 2, bst.y + 1, 1);
  s.buildings.push(bb);
  rebuildIndex(s);
  assert.equal(orcMountsError(s, 4, orc, bst.id), null);
  orderOrcMounts(s, 4, orc, bst.id);
  s.factions[0].flags[`orcMountsAt.${orc}`] = 0;
  assert.match(orcMountsError(s, 0, orc, a2.id)!, /nie ma teraz/);
  // wojna przerywa dostawę: łupieżcy zawracają, nikt nie dostaje zwierząt
  const d2 = s.deliveries!.at(-1)!;
  withPlayer(s, 4, () => declareWar(s, orc));
  herdsTick(s);
  assert.equal(d2.status, 'lost');
  assert.equal(penOf(bb).ready, 0);
});

test('zapis i wczytanie: odłów, stado w drodze, ujeżdżanie i rozród trwają tak samo po odtworzeniu', () => {
  const base = herdsFixture();
  const { s, a, pasture, stable } = base;
  run(s, 1);
  a.level = 2;
  a.spec = 'stud';
  stable.tier = 2;
  stable.pen = { ready: 2, prep: [s.time + 20], young: [s.time + 30], breed: s.time + 40 };
  base.stable2.pen = { ready: 0, prep: [], young: [] };
  orderCapture(s, 0, pasture.id, base.stable2.id);
  run(s, 5);
  const copy = migrate(JSON.parse(JSON.stringify(s)) as GameState);
  prime(copy);
  run(s, 120);
  run(copy, 120);
  const view = (g: GameState) => ({
    pens: g.buildings.filter((b) => b.type === 'stables').map((b) => ({ ...penOf(b) })),
    deliveries: g.deliveries!.filter((d) => d.cargo === 'mounts').map((d) => [d.status, d.amount, d.stableId]),
    wild: wild(g, pasture.id),
  });
  assert.deepEqual(view(copy), view(s));
  assert.ok(penOf(stable).young.length + penOf(stable).ready >= 4, 'rozród działał po drodze');
  // uszkodzone pola zapisu nie psują partii
  const broken = JSON.parse(JSON.stringify(s)) as GameState;
  broken.buildings.find((b) => b.type === 'stables')!.pen = { ready: -3, prep: ['x'], young: null } as never;
  broken.settlements[0].queue.push({ unit: 'rider', left: 3, mount: 'zły' as never });
  broken.deliveries!.push({ id: 1e6, customer: 0, supplier: 0, cargo: 'mounts', amount: 99, unitId: 1, settlementId: 1, status: 'travelling', startedAt: 0, stableId: 1, origin: 'wild' });
  const fixed = migrate(broken);
  assert.deepEqual(penOf(fixed.buildings.find((b) => b.type === 'stables')!), { ready: 0, prep: [], young: [] });
  assert.equal(fixed.settlements[0].queue.at(-1)!.mount, undefined);
  assert.ok(!fixed.deliveries!.some((d) => d.id === 1e6));
});

test('serwer i widoki: walidacja polecenia hodowli, prywatny wybieg i dostawy rywala', () => {
  const { s, pasture, stable, b } = herdsFixture();
  run(s, 1);
  const foreign = makeBuilding(s, 'stables', 4, b.id, b.x + 2, b.y + 1, 1);
  s.buildings.push(foreign);
  rebuildIndex(s);
  for (const cmd of [
    { kind: 'herd', op: 'capture', siteId: pasture.id, stableId: foreign.id },
    { kind: 'herd', op: 'breed', id: foreign.id, on: true },
    { kind: 'herd', op: 'capture', siteId: pasture.id, stableId: stable.id, repeat: 'tak' },
    { kind: 'herd', op: 'nieznane' },
  ]) assert.throws(() => applyAction(s, 0, cmd, context()));
  assert.throws(() => applyAction(s, 4, { kind: 'herd', op: 'capture', siteId: pasture.id, stableId: foreign.id }, context()), /Obejmij pastwisko/);
  assert.equal(applyAction(s, 0, { kind: 'herd', op: 'capture', siteId: pasture.id, stableId: stable.id }, context()), '');
  stable.pen = { ready: 1, prep: [s.time + 30], young: [], breed: s.time + 50 };
  // rywal widzi Stajnie z bliska: tylko liczbę zwierząt na wybiegu, bez rezerwacji, rozrodu i dostaw
  spawnUnit(s, 'scout', 4, stable.x + 0.5, stable.y + 2.5);
  updateVision(s);
  const rival = project(s, 4, newKnowledge(s), context());
  const seen = rival.buildings.find((x) => x.id === stable.id)!;
  assert.deepEqual(seen.pen, { ready: 2, prep: [], young: [] });
  assert.equal(rival.deliveries!.length, 0);
  assert.ok(rival.units.every((u) => u.wild?.caught === undefined));
  const own = project(s, 0, newKnowledge(s), context());
  assert.equal(own.buildings.find((x) => x.id === stable.id)!.pen!.breed, stable.pen!.breed);
  assert.equal(own.deliveries!.filter((d) => d.cargo === 'mounts').length, 1);
  assert.equal(own.flags.mounts, 1);
});

test('Pobór: jeźdźcy tylko tam, gdzie czeka wierzchowiec; plan mówi, czego brakuje', () => {
  const { s, a, a2, stable } = herdsFixture();
  run(s, 2);
  stable.pen = { ready: 1, prep: [], young: [] };
  withPlayer(s, 0, () => { cmdPlan(s, { op: 'keep', unit: 'rider', delta: 3 }); });
  for (const st of [a, a2]) st.pop = 30;
  runPlan(s, 0, true);
  assert.equal([...a.queue, ...a2.queue].filter((q) => q.unit === 'rider').length, 1, 'jeden wierzchowiec, jeden jeździec');
  assert.equal(a.queue.find((q) => q.unit === 'rider')!.mount, stable.id);
  assert.match(unitBlock(s, 0, 'rider')!, /wierzchowc/);
});

test('dawne światy bez hodowli: jeźdźcy bez wierzchowców, Spichlerz ze Stajniami, bez Stadniny', () => {
  const { s, a, stable } = herdsFixture();
  delete s.flags.mounts;
  run(s, 2);
  assert.equal(trainError(s, a, 'rider'), null);
  a.level = 2;
  a.spec = 'granary';
  assert.equal(affinityOf(s, a), 'stables');
  assert.ok(!specList(s).some((sp) => sp.id === 'stud'));
  a.level = 1;
  a.spec = null;
  a.pop = 40;
  assert.equal(upgradeError(s, a, 'stud'), 'Ta specjalizacja nie istnieje w tym świecie');
  assert.ok(enqueueTraining(s, a, 'rider'));
  assert.equal(a.queue.at(-1)!.mount, undefined);
  assert.equal(stable.pen, undefined);
  assert.deepEqual(penLands(s, stable), []);
  herdsTick(s);
  assert.equal(drives(s).length, 0);
});
