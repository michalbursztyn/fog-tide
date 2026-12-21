// Regresje balansu i walki: wieże, oblężenie, marsz z atakiem, dowodzenie, AI.
// Pełne porównania na wielu seedach: scripts/balance-siege.ts i scripts/balance-ai.ts.
import test from 'node:test';
import assert from 'node:assert/strict';
import { BUILDINGS } from '../src/content/buildings';
import { T } from '../src/content/terrain';
import { createSettlement, placementError, spawnUnit, trainError } from '../src/sim/build';
import { createWorld } from '../src/sim/mapgen';
import { flagsFor } from '../src/sim/player';
import { prime, tick } from '../src/sim/sim';
import { commandCap, commandUsed } from '../src/sim/specs';
import type { Building, GameState } from '../src/sim/types';
import { orderUnit, towerDamageMult, updateDefenses } from '../src/sim/units';
import { AI_PEACE, updateAI } from '../src/sim/ai';
import { derived, fxQueue, garrisonMax, newId, rebuildIndex } from '../src/sim/world';

/** płaska, sucha mapa bez miejsc i zdarzeń; frakcje 0 i 4 to ludzie */
function arena(): GameState {
  const s = createWorld(4242, 0.85, { names: ['Obrońca', 'Napastnik'], aiCount: 2 });
  for (let i = 0; i < s.map.w * s.map.h; i++) {
    s.map.terrain[i] = T.MEADOW;
    s.map.elev[i] = 0.8;
    s.map.creep[i] = -1;
  }
  s.units = [];
  s.buildings = [];
  s.settlements = [];
  s.sites = [];
  for (const f of s.factions) {
    f.ai = null;
    f.res = { food: 5000, mat: 5000, ess: 5000 };
  }
  for (const f of s.multiplayer!.humans) Object.assign(flagsFor(s, f), { nextCalm: 1e9, nextGlassRain: 1e9, nextCaravan: 1e9, nextEclipse: 1e9 });
  Object.assign(s.flags, { nextCalm: 1e9, nextGlassRain: 1e9, nextCaravan: 1e9, nextEclipse: 1e9 });
  return s;
}
const tower = (s: GameState, f: number, sid: number, x: number, y: number): Building => {
  const b: Building = { id: newId(s), type: 'tower', faction: f, settlementId: sid, x, y, progress: 1, workers: 0, hp: BUILDINGS.tower.hp, cooldown: 0, lastAttacked: -99 };
  s.buildings.push(b);
  return b;
};
const run = (s: GameState, seconds: number, stop: () => boolean = () => false) => {
  for (let i = 0; i < seconds * 10 && !stop(); i++) {
    tick(s);
    fxQueue.length = 0;
  }
};

test('marsz z atakiem: po potyczce oddział idzie dalej do celu, zamiast stanąć', () => {
  const s = arena();
  createSettlement(s, 0, 70, 40, true);
  createSettlement(s, 4, 10, 40, true);
  prime(s);
  const enemy = spawnUnit(s, 'scout', 0, 30.5, 40.5);
  enemy.hp = 1;
  const u = spawnUnit(s, 'warden', 4, 22.5, 40.5);
  orderUnit(s, u, { kind: 'amove', x: 50, y: 40 });
  run(s, 30, () => Math.hypot(u.x - 50.5, u.y - 40.5) < 2.5);
  assert.equal(enemy.hp <= 0, true, 'wróg po drodze pokonany');
  assert.ok(Math.hypot(u.x - 50.5, u.y - 40.5) < 2.5, `oddział dotarł do celu marszu (x=${u.x.toFixed(1)})`);
});

test('wieże: pancerz przeciw pociskom działa także na strzały wież, a premie się sumują', () => {
  const s = arena();
  const home = createSettlement(s, 0, 40, 40, true);
  createSettlement(s, 4, 10, 40, true);
  const t = tower(s, 0, home.id, 40, 36);
  rebuildIndex(s);
  prime(s);
  const heavy = spawnUnit(s, 'colossus', 4, 40.5, 33.5);
  s.factions[4].alive = true;
  const before = heavy.hp;
  updateDefenses(s, 0.1);
  const hit = before - heavy.hp;
  assert.ok(hit > 0 && hit < BUILDINGS.tower.attack!.dmg * 0.6, `kolos otrzymał ${hit.toFixed(2)}`);
  // Twierdza w Warowni, Zbrojownia i Wały: 1 + 0,48 + 0,4 + 0,5, nie 1,48 × 1,4 × 1,5
  home.level = 3;
  home.spec = 'fortress';
  s.factions[0].discoveries.push('ramparts');
  s.buildings.push({ id: newId(s), type: 'armory', faction: 0, settlementId: home.id, x: 41, y: 37, progress: 1, workers: 0, hp: 220, cooldown: 0, lastAttacked: -99 });
  rebuildIndex(s);
  assert.equal(Math.round(towerDamageMult(s, t) * 100) / 100, 2.38);
});

test('ostrzelana jednostka odpowiada ogniem wieży, a machina oblężnicza najpierw szuka wież', () => {
  const s = arena();
  const home = createSettlement(s, 0, 40, 40, true);
  createSettlement(s, 4, 10, 40, true);
  const t = tower(s, 0, home.id, 30, 40);
  rebuildIndex(s);
  prime(s);
  const w = spawnUnit(s, 'warden', 4, 26.5, 40.5);
  updateDefenses(s, 0.1);
  assert.equal(w.autoTarget, t.id);
  s.factions[4].discoveries.push('acoustics');
  const horn = spawnUnit(s, 'horn', 4, 25.5, 43.5);
  spawnUnit(s, 'scout', 0, 26.5, 44.5);
  run(s, 1);
  assert.equal(horn.autoTarget, t.id, 'Róg Echa celuje w wieżę, nie w zwiadowcę obok');
});

test('wieża zajmuje miejsce w limicie dowodzenia: obrona i armia dzielą jeden budżet', () => {
  const s = arena();
  const home = createSettlement(s, 0, 40, 40, true);
  home.pop = 30;
  s.buildings.push({ id: newId(s), type: 'barracks', faction: 0, settlementId: home.id, x: 41, y: 41, progress: 1, workers: 0, hp: 120, cooldown: 0, lastAttacked: -99 });
  rebuildIndex(s);
  prime(s);
  const cap = commandCap(s, 0);
  // wieże liczone jak z innych osad: tu sprawdzamy limit dowodzenia, nie limit wież na osadę
  for (let i = 0; i < cap; i++) tower(s, 0, -1, 36 + (i % 4), 37 + Math.floor(i / 4));
  rebuildIndex(s);
  derived(s).territoryDirty = true;
  prime(s);
  assert.equal(commandUsed(s, 0), cap);
  assert.match(trainError(s, home, 'warden') ?? '', /Limit dowodzenia/);
  let blocked = '';
  for (let y = 37; y <= 44 && !blocked; y++) for (let x = 36; x <= 44 && !blocked; x++) {
    const e = placementError(s, 0, 'tower', x, y);
    if (e && /dowodzenia/.test(e)) blocked = e;
  }
  assert.match(blocked, /wieża potrzebuje załogi/);
});

test('oblężenie: 3 szeregi umocnionych wież z premiami i 12 obrońcami odpierają 40 zwykłych żołnierzy, ale padają przed 40 z taranami', () => {
  const battle = (size: number, rams = 0) => {
    const s = arena();
    const home = createSettlement(s, 0, 70, 40, true);
    home.pop = 40;
    home.level = 3;
    home.spec = 'fortress';
    s.factions[0].discoveries.push('ramparts');
    createSettlement(s, 4, 12, 40, true);
    for (let r = 0; r < 3; r++) for (let y = 34; y <= 46; y += 2) tower(s, 0, home.id, 66 - r * 2, y + (r % 2));
    s.buildings.push({ id: newId(s), type: 'armory', faction: 0, settlementId: home.id, x: 67, y: 41, progress: 1, workers: 0, hp: 220, cooldown: 0, lastAttacked: -99 });
    for (let i = 0; i < 12; i++) {
      const d = spawnUnit(s, i < 6 ? 'warden' : 'slinger', 0, 63.5 - (i % 2), 34.5 + i);
      d.guardX = d.x;
      d.guardY = d.y;
    }
    rebuildIndex(s);
    prime(s);
    home.garrison = garrisonMax(s, home);
    const army = Array.from({ length: size }, (_, k) => spawnUnit(s, k < rams ? 'ram' : k % 2 ? 'slinger' : 'warden', 4, 22 + (k % 6) * 0.7, 36 + Math.floor(k / 6) * 0.7));
    for (const u of army) orderUnit(s, u, { kind: 'amove', x: home.x, y: home.y });
    run(s, 480, () => home.faction !== 0 || !s.units.some((u) => u.faction === 4));
    return home.faction === 4;
  };
  assert.equal(battle(40), false, 'zwykła broń zadaje wieżom połowę obrażeń: sama piechota i procarze nie przełamią');
  assert.equal(battle(40, 8), true, 'tarany kruszą wieże w pełni');
  assert.equal(battle(20, 4), false);
});

test('Szklani nie głodują: Ogrody Soli rosną na szkliwie, a frakcja przetrwa start na wielu mapach', () => {
  const s0 = arena();
  const glass = createSettlement(s0, 2, 40, 40, true);
  s0.map.terrain[39 * s0.map.w + 41] = T.GLASS;
  prime(s0);
  assert.equal(placementError(s0, 2, 'farm', 41, 39), null);
  assert.match(placementError(s0, 0, 'farm', 41, 39) ?? 'brak', /Wymaga terenu|terytorium/);
  void glass;
  for (const seed of [15839, 7920, 1, 23758]) {
    const s = createWorld(seed, 0.85, { names: ['A', 'B'], aiCount: 2 });
    prime(s);
    for (let i = 0; i < 6000; i++) {
      tick(s);
      fxQueue.length = 0;
    }
    const pop = s.settlements.filter((x) => x.faction === 2).reduce((a, b) => a + b.pop, 0);
    assert.ok(pop > 12, `seed ${seed}: Szklani po 10 min mają ${pop.toFixed(0)} mieszkańców`);
  }
});

test('AI kupuje odkrycia za Esencję jak gracz, zamiast ją gromadzić', () => {
  const s = createWorld(777, 0.85, { names: ['A', 'B'], aiCount: 2 });
  prime(s);
  s.factions[1].res.ess = 500;
  s.factions[1].ai!.thinkAt = 0;
  updateAI(s);
  assert.ok(s.factions[1].discoveries.length >= 1);
  assert.ok(s.factions[1].res.ess < 500);
});

test('dawna SI nie wyprawia się na inną SI przed 15. minutą, a potem już tak', () => {
  const s = arena();
  delete s.flags.factionStories;
  s.factions[1].ai = structuredClone(createWorld(4242, 0.85, { names: ['Obrońca', 'Napastnik'], aiCount: 2 }).factions[1].ai);
  const home = createSettlement(s, 1, 40, 40, true);
  const prey = createSettlement(s, 2, 54, 40, true);
  home.pop = prey.pop = 20;
  for (let i = 0; i < 14; i++) spawnUnit(s, 'sporeling', 1, 42.5 + (i % 4), 38.5 + Math.floor(i / 4));
  prime(s);
  const plan = (time: number) => {
    s.time = time;
    Object.assign(s.factions[1].ai!, { thinkAt: 0, attackAt: 0, expedition: null, targetSettlementId: null });
    updateAI(s);
    return s.factions[1].ai!.targetSettlementId;
  };
  assert.equal(plan(800), null, 'w 13. minucie Szklani są jeszcze poza celem');
  assert.equal(plan(AI_PEACE + 5), prey.id, 'po okresie ochronnym wyprawa rusza');
});
