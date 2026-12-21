// Warunki zakończenia: multiplayer kończy się wyłącznie, gdy zostaje jedna cywilizacja.
// Singleplayer zachowuje zwycięstwo przez Serce Ciszy (sprawdza je też smoke).
import test from 'node:test';
import assert from 'node:assert/strict';
import { createWorld } from '../src/sim/mapgen';
import { prime, tick } from '../src/sim/sim';
import { fxQueue } from '../src/sim/world';
import { withPlayer } from '../src/sim/player';
import { captureSettlement, heartHolder, mistImmune } from '../src/sim/units';
import { placementError, spawnUnit } from '../src/sim/build';
import { updateObjectives } from '../src/sim/objectives';
import { OBJECTIVES } from '../src/content/objectives';
import { applyAction, type ActionContext } from '../server/actions';
import type { GameState } from '../src/sim/types';

const world = (names = ['Ala', 'Bartek'], aiCount = 2, seed = 777) => {
  const s = createWorld(seed, 0.85, { names, aiCount });
  prime(s);
  fxQueue.length = 0;
  return s;
};
const context = (): ActionContext => ({ offers: [], nextOffer: 1 });
const conquer = (s: GameState, victim: number, by: number) => {
  for (const st of s.settlements.filter((x) => x.faction === victim)) captureSettlement(s, st, by);
};
const run = (s: GameState, ticks: number) => {
  for (let i = 0; i < ticks && !s.outcome; i++) {
    tick(s);
    fxQueue.length = 0;
  }
};

test('eliminacja AI nie kończy meczu, dopóki zostaje więcej niż jedna cywilizacja', () => {
  const s = world();
  conquer(s, 1, 0);
  assert.equal(s.factions[1].alive, false);
  assert.equal(s.outcome, null);
  conquer(s, 2, 4);
  assert.equal(s.factions[2].alive, false);
  assert.equal(s.outcome, null, 'zostało dwóch ludzi');
  run(s, 20);
  assert.ok(s.time > 0);
  conquer(s, 4, 0);
  assert.equal(s.multiplayer!.winner, 0);
  assert.equal(s.multiplayer!.players[0].outcome?.win, true);
  assert.equal(s.multiplayer!.players[4].outcome?.win, false);
});

test('pokonanie gospodarza nie kończy gry pozostałym; wygrywa ostatnia cywilizacja, także AI', () => {
  const s = world(['Gospodarz', 'Gość'], 1);
  conquer(s, 0, 1);
  assert.equal(s.factions[0].alive, false);
  assert.equal(s.outcome, null);
  assert.equal(s.multiplayer!.players[0].outcome?.win, false);
  const t0 = s.time;
  run(s, 10);
  assert.ok(s.time > t0, 'świat pozostałych graczy toczy się dalej');
  assert.throws(() => applyAction(s, 0, { kind: 'stop', units: [1] }, context()), /zakończyła się/);
  conquer(s, 4, 1);
  assert.equal(s.multiplayer!.winner, 1);
  assert.equal(s.multiplayer!.players[4].outcome?.win, false);
  assert.match(s.outcome!.reason, /pokonuje wszystkich rywali/);
});

test('gdy odpadną wszyscy ludzie, a zostaje kilka AI, mecz trwa do jednego zwycięzcy', () => {
  const s = world();
  conquer(s, 0, 1);
  conquer(s, 4, 2);
  assert.equal(s.outcome, null);
  conquer(s, 2, 1);
  assert.equal(s.multiplayer!.winner, 1);
});

test('Serce Ciszy w multiplayerze: brak zwycięstwa, odporność na mgłę, przejęcie razem z osadą', () => {
  const s = world();
  const ctx = context();
  const st = s.settlements.find((x) => x.faction === 4)!;
  s.factions[4].discoveries.push('tongue');
  s.factions[4].res = { food: 1000, mat: 1000, ess: 1000 };
  let built = false;
  for (let y = st.y - 3; y <= st.y + 3 && !built; y++)
    for (let x = st.x - 3; x <= st.x + 3 && !built; x++)
      if (!placementError(s, 4, 'heart', x, y)) {
        applyAction(s, 4, { kind: 'build', type: 'heart', x, y }, ctx);
        built = true;
      }
  assert.ok(built);
  const heart = s.buildings.find((b) => b.type === 'heart')!;
  heart.progress = 0.999;
  const mine = spawnUnit(s, 'warden', 4, st.x + 0.5, st.y + 0.5);
  const other = spawnUnit(s, 'warden', 0, st.x + 0.5, st.y + 0.5);
  assert.equal(mistImmune(s, mine), false);
  run(s, 30);
  assert.equal(heart.progress, 1);
  assert.equal(s.outcome, null);
  assert.equal(s.multiplayer!.winner, undefined);
  assert.equal(heartHolder(s, 4), true);
  assert.equal(mistImmune(s, mine), true);
  assert.equal(mistImmune(s, other), false);
  // kto zdobędzie osadę, przejmuje Serce
  captureSettlement(s, s.settlements.find((x) => x.id === heart.settlementId)!, 0);
  run(s, 1);
  assert.equal(heartHolder(s, 4), false);
  assert.equal(heartHolder(s, 0), true);
  assert.equal(s.outcome, null);
});

test('ukończenie celów pobocznych nie kończy meczu', () => {
  const s = world();
  for (const f of [0, 4]) {
    s.factions[f].res = { food: 5000, mat: 5000, ess: 5000 };
    for (let i = 0; i < OBJECTIVES.length; i++) withPlayer(s, f, () => updateObjectives(s));
  }
  run(s, 20);
  assert.equal(s.outcome, null);
  assert.equal(s.multiplayer!.winner, undefined);
});

test('wynik meczu przetrwa zapis i wczytanie, a zakończony świat stoi', () => {
  const s = world(['Ala', 'Bartek'], 0);
  conquer(s, 4, 0);
  assert.equal(s.multiplayer!.winner, 0);
  const loaded = JSON.parse(JSON.stringify(s)) as GameState;
  prime(loaded);
  assert.equal(loaded.multiplayer!.winner, 0);
  assert.deepEqual(loaded.multiplayer!.players[4].outcome, s.multiplayer!.players[4].outcome);
  const t = loaded.time;
  tick(loaded);
  assert.equal(loaded.time, t);
  assert.throws(() => applyAction(loaded, 0, { kind: 'stop', units: [1] }, context()), /zakończyła się/);
});

test('singleplayer: Serce Ciszy dalej daje zwycięstwo', () => {
  const s = createWorld(5);
  prime(s);
  const st = s.settlements.find((x) => x.faction === 0)!;
  s.factions[0].discoveries.push('tongue');
  s.factions[0].res = { food: 1000, mat: 1000, ess: 1000 };
  let spot: [number, number] | null = null;
  for (let y = st.y - 3; y <= st.y + 3 && !spot; y++) for (let x = st.x - 3; x <= st.x + 3 && !spot; x++) if (!placementError(s, 0, 'heart', x, y)) spot = [x, y];
  assert.ok(spot);
  s.buildings.push({ id: 99999, type: 'heart', faction: 0, settlementId: st.id, x: spot[0], y: spot[1], progress: 0.999, workers: 0, hp: 400, cooldown: 0, lastAttacked: -99 });
  for (let i = 0; i < 5 && !s.outcome; i++) {
    s.events = [];
    tick(s);
  }
  assert.equal(s.outcome?.win, true);
  assert.match(s.outcome!.reason, /Przypływ został uciszony/);
});

test('poddanie się: osady pustoszeją, gracz przegrywa, a mecz trwa, dopóki zostaje więcej niż jedna cywilizacja', () => {
  const s = world();
  const towns = s.settlements.filter((x) => x.faction === 4).length;
  assert.ok(towns > 0);
  assert.throws(() => applyAction(s, 4, { kind: 'surrender' }, context()), /Potwierdź/, 'poddanie wymaga potwierdzenia');
  applyAction(s, 4, { kind: 'surrender', confirm: true }, context());
  assert.equal(s.factions[4].alive, false);
  assert.equal(s.settlements.filter((x) => x.faction === 4).length, 0);
  assert.equal(s.buildings.filter((x) => x.faction === 4).length, 0);
  assert.equal(s.units.filter((x) => x.faction === 4 && x.hp > 0).length, 0);
  assert.deepEqual(s.multiplayer!.players[4].outcome, { win: false, reason: 'Poddałeś się.' });
  assert.equal(s.outcome, null, 'zostały jeszcze gospodarz i dwie AI');
  run(s, 50);
  assert.throws(() => applyAction(s, 4, { kind: 'surrender', confirm: true }, context()), /zakończyła się/);
  // gdy podda się także przedostatni człowiek przy pokonanych AI, wygrywa ostatnia cywilizacja
  conquer(s, 1, 0);
  conquer(s, 2, 0);
  assert.equal(s.multiplayer!.winner, 0);
});

test('rozkaz dla armii większej niż 100 jednostek jest przyjmowany', () => {
  const s = world();
  const home = s.settlements.find((x) => x.faction === 0)!;
  const ids = Array.from({ length: 150 }, (_, i) => spawnUnit(s, 'warden', 0, home.x + 0.5 + (i % 3), home.y + 0.5).id);
  applyAction(s, 0, { kind: 'move', units: ids, x: home.x + 6, y: home.y }, context());
  assert.ok(ids.every((id) => s.units.find((u) => u.id === id)!.order?.kind === 'move'));
  assert.throws(() => applyAction(s, 0, { kind: 'move', units: [...ids, ids[0]], x: home.x, y: home.y }, context()), /Powtórzone/);
});
