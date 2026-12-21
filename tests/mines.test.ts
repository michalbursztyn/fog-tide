// Kopalnie i żelazo (sim/mines): rozmieszczenie złóż, budowa tylko na złożu, poziomy przez wspólną rozbudowę
// zakładów (poziom 3 w Gwarectwie), obsada, wydobycie do wspólnego zapasu żelaza, magazyn i postoje,
// zapis, walidacja serwera i prywatny widok. Katapulta i wieża miotająca mają osobny plik (siege-iron).
import test from 'node:test';
import assert from 'node:assert/strict';
import { createWorld } from '../src/sim/mapgen';
import { prime, tick } from '../src/sim/sim';
import { T } from '../src/content/terrain';
import { IRON, MINING } from '../src/content/mines';
import { WORK_TIERS } from '../src/content/works';
import { createSettlement, foundError, makeBuilding, placeBuilding, placementError, spawnUnit } from '../src/sim/build';
import { minesFixture } from '../scripts/mines-fixture';
import { depositAt, minesOn } from '../src/sim/mines-rules';
import { mineRate, minesTick } from '../src/sim/mines';
import { ironCap, specList } from '../src/sim/specs';
import { upgradeWork, upgradeWorkError, plotsUsed, workPlots } from '../src/sim/works';
import { updateEconomy } from '../src/sim/economy';
import { migrate } from '../src/sim/save';
import { applyAction } from '../server/actions';
import { newKnowledge, project } from '../server/view';
import { fxQueue, rebuildIndex } from '../src/sim/world';
import { captureSettlement } from '../src/sim/units';
import type { Building, GameState } from '../src/sim/types';

const context = () => ({ offers: [], nextOffer: 1 });
const run = (s: GameState, sec: number) => { for (let k = 0; k < sec * 10; k++) { tick(s); fxQueue.length = 0; } };
/** droga po przejezdnym terenie od stolicy do każdego pola */
function paths(s: GameState, x0: number, y0: number): Int32Array {
  const { w, h, terrain } = s.map;
  const out = new Int32Array(w * h).fill(-1);
  const q = [y0 * w + x0];
  out[q[0]] = 0;
  for (let k = 0; k < q.length; k++) {
    const i = q[k], x = i % w, y = (i - x) / w;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
      const j = ny * w + nx;
      if (out[j] >= 0 || terrain[j] === T.DEEP || terrain[j] === T.MOUNT) continue;
      out[j] = out[i] + 1;
      q.push(j);
    }
  }
  return out;
}
/** gotowa kopalnia na złożu A z obsadą */
function mineA(s: GameState, tier = 1): Building {
  const st = s.settlements.find((x) => x.faction === 0 && x.isCapital)!;
  const b = makeBuilding(s, 'mine', 0, st.id, 30, 24, 1);
  if (tier > 1) b.tier = tier;
  s.buildings.push(b);
  rebuildIndex(s);
  return b;
}

test('nowe mapy: każdy człowiek ma osiągalne złoże w podobnej drodze od stolicy, złoża stoją na wzgórzach poza siedzibami SI', () => {
  for (const names of [['A', 'B'], ['A', 'B', 'C', 'D']]) for (const seed of [13, 77, 123, 777, 1201, 2026, 9001, 49152]) {
    const s = createWorld(seed, 0.85, { names, aiCount: 5 });
    prime(s);
    assert.equal(minesOn(s), 1 === s.flags.mines);
    assert.ok(s.deposits!.length >= names.length + 2, `mapa ${seed}: za mało złóż`);
    for (const d of s.deposits!) {
      const i = d.y * s.map.w + d.x;
      assert.equal(s.map.terrain[i], T.HILLS, `mapa ${seed}: złoże poza wzgórzem`);
      assert.ok((s.map.habitat?.[i] ?? -1) < 0, `mapa ${seed}: złoże w siedzibie SI`);
      assert.ok(s.settlements.every((st) => Math.hypot(st.x - d.x, st.y - d.y) >= 6), `mapa ${seed}: złoże przy osadzie`);
    }
    for (const f of s.multiplayer!.humans) {
      const home = s.settlements.find((st) => st.faction === f && st.isCapital)!;
      const p = paths(s, home.x, home.y);
      const near = Math.min(...s.deposits!.map((d) => p[d.y * s.map.w + d.x]).filter((v) => v >= 0));
      assert.ok(near >= 7 && near <= 28, `mapa ${seed}, gracz ${f}: najbliższe złoże ${near} pól drogi`);
    }
    if (names.length > 1) assert.ok(s.deposits!.some((d) => d.rich), `mapa ${seed}: brak spornego bogatego złoża`);
  }
});

test('złoża: to samo ziarno daje te same złoża, gra jednoosobowa ma złoże i bogate cele dalej', () => {
  const a = createWorld(4242, 0.85, { names: ['A', 'B'], aiCount: 3 }), b = createWorld(4242, 0.85, { names: ['A', 'B'], aiCount: 3 });
  assert.deepEqual(a.deposits, b.deposits);
  const solo = createWorld(4242, 0.85);
  assert.ok(solo.deposits!.length >= 3 && solo.deposits!.some((d) => d.rich));
  assert.equal(solo.flags.mines, 1);
  // Gwarectwo istnieje tylko w światach z kopalniami
  assert.ok(specList(solo).some((sp) => sp.id === MINING));
  delete solo.flags.mines;
  assert.ok(!specList(solo).some((sp) => sp.id === MINING));
});

test('budowa: Kopalnia tylko na złożu w ziemiach osady, złoże tylko dla kopalni, zajmuje miejsce zakładu', () => {
  const { s, depositA, rich } = minesFixture();
  assert.equal(placementError(s, 0, 'mine', 31, 24), 'Kopalnia stoi tylko na złożu rudy');
  assert.equal(placementError(s, 0, 'farm', depositA.x, depositA.y), 'Na złożu rudy stawia się tylko Kopalnię');
  assert.equal(placementError(s, 0, 'wall', depositA.x, depositA.y), 'Na złożu rudy stawia się tylko Kopalnię');
  assert.match(placementError(s, 0, 'mine', rich.x, rich.y)!, /poza twoimi ziemiami/);
  assert.match(foundError(s, 0, depositA.x, depositA.y)!, /złożu/);
  assert.equal(placementError(s, 4, 'mine', depositA.x, depositA.y), 'Złoże leży poza twoimi ziemiami: załóż przy nim osadę albo poszerz jej ziemie');
  const st = s.settlements.find((x) => x.faction === 0 && x.isCapital)!;
  const before = plotsUsed(s, st);
  const mat = s.factions[0].res.mat;
  const b = placeBuilding(s, 0, 'mine', depositA.x, depositA.y)!;
  assert.ok(b);
  assert.equal(mat - s.factions[0].res.mat, 50);
  assert.equal(plotsUsed(s, st), before + 1);
  assert.ok(plotsUsed(s, st) <= workPlots(st));
  // dawny świat bez flagi nie ma kopalń w ogóle
  delete s.flags.mines;
  assert.equal(placementError(s, 0, 'mine', depositA.x, depositA.y), 'Niedostępne w tym świecie');
});

test('poziomy: 2 w zwykłej osadzie, 3 tylko w Gwarectwie i bez wymagania Warowni', () => {
  const { s, townA } = minesFixture();
  const b = mineA(s);
  assert.equal(upgradeWorkError(s, b), null, 'poziom 2 w zwykłej Osadzie');
  assert.ok(upgradeWork(s, b));
  run(s, WORK_TIERS.mine[0].time + 1);
  assert.equal(b.tier, 2);
  assert.match(upgradeWorkError(s, b)!, /Gwarectwo/);
  townA.level = 2;
  townA.spec = 'granary';
  assert.match(upgradeWorkError(s, b)!, /Gwarectwo/);
  townA.spec = MINING;
  assert.equal(upgradeWorkError(s, b), null, 'Gród Gwarectwa wystarcza');
  const ess = s.factions[0].res.ess;
  assert.ok(upgradeWork(s, b));
  assert.equal(ess - s.factions[0].res.ess, WORK_TIERS.mine[1].cost.ess);
  run(s, WORK_TIERS.mine[1].time + 1);
  assert.equal(b.tier, 3);
  assert.equal(upgradeWorkError(s, b), 'Najwyższy poziom kopalni');
});

test('wydobycie: żelazo prosto do wspólnego zapasu, poziom, bogate złoże i Gwarectwo zmieniają tempo', () => {
  const { s, townA, rich } = minesFixture();
  const b = mineA(s);
  updateEconomy(s, 1);
  assert.equal(b.workers, 2);
  const one = mineRate(s, b);
  assert.ok(Math.abs(one - IRON.perWorker * 2) < 1e-9);
  const iron = s.factions[0].res.iron ?? 0;
  minesTick(s);
  assert.ok(Math.abs((s.factions[0].res.iron ?? 0) - iron - one) < 1e-6, 'żelazo w zapasie państwa');
  assert.equal((b as Building & { ore?: number }).ore, undefined, 'bez osobnej hałdy');
  b.tier = 2; updateEconomy(s, 1);
  assert.ok(Math.abs(mineRate(s, b) - IRON.perWorker * 3 * 1.35) < 1e-9);
  townA.level = 2; townA.spec = MINING;
  assert.ok(Math.abs(mineRate(s, b) - IRON.perWorker * 3 * 1.35 * 1.2) < 1e-9, 'Gwarectwo +20%');
  // bogate złoże: ×1,5
  const st = createSettlement(s, 0, rich.x, rich.y + 3, false);
  st.pop = 10;
  const r = makeBuilding(s, 'mine', 0, st.id, rich.x, rich.y, 1);
  s.buildings.push(r); rebuildIndex(s); updateEconomy(s, 1);
  assert.ok(Math.abs(mineRate(s, r) / (IRON.perWorker * r.workers) - IRON.rich) < 1e-9);
});

test('magazyn i postoje: pełny magazyn, brak górników, wróg przy kopalni i mgła mają jawny powód', () => {
  const { s, townA, townB } = minesFixture();
  const b = mineA(s);
  updateEconomy(s, 1);
  const cap = ironCap(s, 0);
  assert.equal(cap, IRON.storage.base + IRON.storage.perLevel * 2, 'dwie Osady objęte władzą');
  s.factions[0].res.iron = cap;
  minesTick(s);
  assert.equal(b.stall, 'full');
  assert.equal(s.factions[0].res.iron, cap);
  // Gwarectwo powiększa magazyn, więc kopalnia rusza
  townA.level = 2; townA.spec = MINING;
  assert.equal(ironCap(s, 0), cap + IRON.storage.perLevel + IRON.storage.guild);
  minesTick(s);
  assert.equal(b.stall, undefined);
  // brak ludzi
  townA.pop = 0; updateEconomy(s, 1); minesTick(s);
  assert.equal(b.stall, 'staff');
  townA.pop = 20; updateEconomy(s, 1);
  // wróg przy kopalni (wojna z drugim graczem)
  s.factions[0].peace[4] = false; s.factions[4].peace[0] = false;
  const raider = spawnUnit(s, 'warden', townB.faction, b.x + 1.5, b.y + 1.5);
  minesTick(s);
  assert.equal(b.stall, 'enemy');
  raider.hp = 0;
  s.units = s.units.filter((u) => u.hp > 0);
  minesTick(s);
  assert.equal(b.stall, undefined);
  // mgła zalewa wejście
  s.map.elev[b.y * s.map.w + b.x] = 0.1;
  minesTick(s);
  assert.equal(b.stall, 'flood');
  // utrata osady zmniejsza magazyn: nadwyżka przepada
  s.map.elev[b.y * s.map.w + b.x] = 0.9;
  s.factions[0].res.iron = ironCap(s, 0);
  townA.level = 1; townA.spec = null;
  minesTick(s);
  assert.equal(s.factions[0].res.iron, ironCap(s, 0));
});

test('obsada: priorytet „Żelazo” obsadza kopalnię w pełni przed polami', () => {
  const { s, townA } = minesFixture();
  const b = mineA(s);
  const farm = makeBuilding(s, 'farm', 0, townA.id, 33, 29, 1);
  s.buildings.push(farm); rebuildIndex(s);
  townA.pop = 2;
  updateEconomy(s, 1);
  assert.ok(b.workers < 2, 'bez priorytetu ludzie rozkładają się po zakładach');
  townA.focus = 'ore';
  updateEconomy(s, 1);
  assert.equal(b.workers, 2);
  assert.equal(farm.workers, 0);
  assert.equal(applyAction(s, 0, { kind: 'focus', id: townA.id, focus: 'ore' }, context()), '');
  assert.throws(() => applyAction(s, 0, { kind: 'focus', id: townA.id, focus: 'gold' as never }, context()));
});

test('przejęcie osady: kopalnia przechodzi bez zapasu żelaza; zapis zachowuje złoża, postój i żelazo', () => {
  const { s, townA } = minesFixture();
  const b = mineA(s, 2);
  updateEconomy(s, 1);
  s.factions[0].res.iron = 33;
  b.stall = 'enemy';
  const back = migrate(JSON.parse(JSON.stringify(s)));
  prime(back);
  assert.deepEqual(back.deposits, s.deposits);
  assert.equal(back.factions[0].res.iron, 33);
  assert.equal(back.buildings.find((x) => x.id === b.id)!.stall, 'enemy');
  assert.equal(back.buildings.find((x) => x.id === b.id)!.tier, 2);
  // uszkodzone wartości odpadają
  const bad = JSON.parse(JSON.stringify(s));
  bad.deposits.push({ id: 'x', x: 1e6, y: 3 });
  bad.factions[0].res.iron = 'dużo';
  bad.buildings.find((x: Building) => x.id === b.id).stall = 'nuda';
  migrate(bad);
  assert.equal(bad.deposits.length, s.deposits!.length);
  assert.equal(bad.factions[0].res.iron, undefined);
  assert.equal(bad.buildings.find((x: Building) => x.id === b.id).stall, undefined);
  // przejęcie: zdobywca dostaje kopalnię i poziom, żelazo zostaje w zapasie dawnego właściciela
  captureSettlement(s, townA, 4);
  assert.equal(b.faction, 4);
  assert.equal(b.tier, 2);
  assert.equal(s.factions[0].res.iron, 33);
});

test('serwer i widok: budowa poza złożem i na nieodkrytym polu odrzucona, rywal nie zna cudzego żelaza ani nieodkrytych złóż', () => {
  const { s, depositA, depositB } = minesFixture();
  assert.throws(() => applyAction(s, 0, { kind: 'build', type: 'mine', x: 31, y: 24 }, context()));
  s.multiplayer!.players[0].explored.fill(0);
  for (let y = 20; y < 32; y++) for (let x = 24; x < 36; x++) s.multiplayer!.players[0].explored[y * s.map.w + x] = 1;
  prime(s);
  assert.throws(() => applyAction(s, 0, { kind: 'build', type: 'mine', x: depositB.x, y: depositB.y }, context()));
  assert.equal(applyAction(s, 0, { kind: 'build', type: 'mine', x: depositA.x, y: depositA.y }, context()), '');
  assert.ok(depositAt(s, depositA.x, depositA.y));
  s.factions[0].res.iron = 12;
  const own = project(s, 0, newKnowledge(s), context());
  assert.equal(own.flags.mines, 1);
  assert.equal(own.factions[0].res.iron, 12);
  assert.ok(own.deposits!.some((d) => d.x === depositA.x) && !own.deposits!.some((d) => d.x === depositB.x), 'tylko odkryte złoża');
  const rival = project(s, 4, newKnowledge(s), context());
  assert.equal(rival.factions.find((f) => f.id === 4)!.res.iron, undefined, 'rywal nie widzi cudzego żelaza');
});
