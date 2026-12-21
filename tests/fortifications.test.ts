// Umocnienia w ruchu: wieże zamykają pole, bramy dla właściciela i pokoju, szyk przy murach,
// cele nieosiągalne, przeciskanie się rogiem, duże oddziały w bramie, naprawa, strzelcy na blankach
// i oblężenie zamkniętej osady przez prawdziwe SI.
import test from 'node:test';
import assert from 'node:assert/strict';
import { BUILDINGS } from '../src/content/buildings';
import { T } from '../src/content/terrain';
import { UNITS } from '../src/content/units';
import { createWorld } from '../src/sim/mapgen';
import { prime, tick } from '../src/sim/sim';
import { createSettlement, makeBuilding, REPAIR_CALM, spawnUnit } from '../src/sim/build';
import { cmdMove } from '../src/sim/commands';
import { setTruce } from '../src/sim/diplomacy';
import { formationSlots } from '../src/sim/formation';
import { findPath } from '../src/sim/path';
import { canReach, regions } from '../src/sim/regions';
import { behindWall, breachCost, damage, orderUnit, rampart } from '../src/sim/units';
import { buildingAt, derived, fxQueue, newId, rebuildIndex, wallBlock } from '../src/sim/world';
import type { Building, GameState, Unit } from '../src/sim/types';

const A = 0;
const B = 4;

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
  Object.assign(s.flags, { nextCalm: 1e9, nextGlassRain: 1e9, nextCaravan: 1e9, nextEclipse: 1e9, caravanNext: 1e9, shellbackNext: 1e9 });
  for (const p of Object.values(s.multiplayer!.players)) p.explored.fill(1);
  createSettlement(s, A, 40, 40, true).pop = 30;
  createSettlement(s, B, 90, 40, true).pop = 30;
  prime(s);
  fxQueue.length = 0;
  return s;
}

function finished(s: GameState, type: string, f: number, x: number, y: number): Building {
  const st = s.settlements.find((o) => o.faction === f)!;
  const b: Building = { id: newId(s), type, faction: f, settlementId: st.id, x, y, progress: 1, workers: 0, hp: BUILDINGS[type].hp, cooldown: 0, lastAttacked: -99 };
  s.buildings.push(b);
  rebuildIndex(s);
  return b;
}

/** kwadratowy pierścień: wieże w narożnikach, brama na wschodzie (albo bez bramy) */
function ring(s: GameState, f: number, cx: number, cy: number, r: number, gate = true, towers = true): void {
  for (let y = cy - r; y <= cy + r; y++)
    for (let x = cx - r; x <= cx + r; x++) {
      if (Math.max(Math.abs(x - cx), Math.abs(y - cy)) !== r) continue;
      const corner = Math.abs(x - cx) === r && Math.abs(y - cy) === r;
      finished(s, towers && corner ? 'tower' : gate && x === cx + r && y === cy ? 'gate' : 'wall', f, x, y);
    }
}

const unit = (s: GameState, type: string, f: number, x: number, y: number): Unit => spawnUnit(s, type, f, x + 0.5, y + 0.5);
const xy = (s: GameState, i: number): [number, number] => [i % s.map.w, Math.floor(i / s.map.w)];
const inside = (u: { x: number; y: number }, cx: number, cy: number, r: number) => Math.max(Math.abs(Math.floor(u.x) - cx), Math.abs(Math.floor(u.y) - cy)) < r;
const onFort = (s: GameState, u: Unit) => derived(s).wallOwner[Math.floor(u.y) * s.map.w + Math.floor(u.x)] >= 0 && derived(s).wallGate[Math.floor(u.y) * s.map.w + Math.floor(u.x)] === 0;

function run(s: GameState, seconds: number, each?: () => boolean | void): void {
  for (let t = 0; t < seconds * 10; t++) {
    tick(s);
    fxQueue.length = 0;
    if (each?.()) return;
  }
}

test('wieża zamyka swoje pole: nikt nie przechodzi przez nią, a wróg może ją skruszyć', () => {
  const s = arena();
  const w = s.map.w;
  const t = finished(s, 'tower', A, 50, 40);
  assert.equal(wallBlock(s, 40 * w + 50, A), 1, 'własna wieża zamknięta dla właściciela');
  assert.equal(wallBlock(s, 40 * w + 50, B), 2, 'wroga wieża do skruszenia');
  const own = findPath(s, 48, 40, 52, 40, true, 9000, A, breachCost('warden'));
  assert.ok(own.length && !own.includes(40 * w + 50), 'właściciel obchodzi wieżę');
  // wieża w narożniku pierścienia: pierścień szczelny, bez wieży w narożniku byłaby dziura
  const s2 = arena();
  ring(s2, A, 40, 40, 3, false, true);
  const into = findPath(s2, 50, 40, 40, 40, true, 9000, B, 0);
  for (const i of into) assert.ok(!inside({ x: xy(s2, i)[0], y: xy(s2, i)[1] }, 40, 40, 3), 'osadnicy wroga nie wchodzą przez narożnik z wieżą');
  void t;
});

test('ukończona wieża wypycha jednostki z pola, a nieukończona nie zamyka drogi', () => {
  const s = arena();
  const u = unit(s, 'warden', A, 50, 41);
  const b: Building = { id: newId(s), type: 'tower', faction: A, settlementId: s.settlements[0].id, x: 50, y: 41, progress: 0.99, workers: 0, hp: 100, cooldown: 0, lastAttacked: -99 };
  s.buildings.push(b);
  rebuildIndex(s);
  assert.equal(wallBlock(s, 41 * s.map.w + 50, A), 0, 'plac budowy jest przejezdny');
  run(s, 1);
  assert.equal(b.progress, 1);
  assert.notDeepEqual([Math.floor(u.x), Math.floor(u.y)], [50, 41], 'jednostka zeszła z pola wieży');
});

test('brama: właściciel i pokój przechodzą, rozejm jest zamknięty i nie do skruszenia, wróg musi kruszyć', () => {
  const s = arena();
  const w = s.map.w;
  ring(s, A, 40, 40, 3);
  const gate = 40 * w + 43;
  assert.equal(wallBlock(s, gate, A), 0, 'właściciel');
  assert.equal(wallBlock(s, gate, B), 2, 'wróg kruszy');
  setTruce(s, A, B, 300);
  assert.equal(wallBlock(s, gate, B), 1, 'rozejm nie otwiera bramy');
  const truce = findPath(s, 50, 40, 40, 40, true, 9000, B, breachCost('warden'));
  for (const i of truce) assert.ok(!inside({ x: xy(s, i)[0], y: xy(s, i)[1] }, 40, 40, 3), 'w rozejmie wojsko nie wchodzi za mury');
  s.factions[A].peace[B] = true;
  s.factions[B].peace[A] = true;
  assert.equal(wallBlock(s, gate, B), 0, 'pokój otwiera bramę');
  const peace = findPath(s, 50, 40, 40, 40, true, 9000, B, breachCost('warden'));
  assert.ok(peace.includes(gate), 'w pokoju przez bramę');
  assert.equal(wallBlock(s, 40 * w + 37, B), 1, 'mur w pokoju nadal zamknięty');
});

test('bramy odświeżają osiągalność po pokoju i rozejmie bez przesuwania czasu gry', () => {
  const s = arena();
  ring(s, A, 40, 40, 3);
  const reach = () => canReach(s, B, false, 50, 40, 40, 40);
  assert.equal(reach(), false, 'wrogi pierścień zamknięty');
  s.factions[A].peace[B] = true;
  s.factions[B].peace[A] = true;
  assert.equal(reach(), true, 'pokój otwiera drogę natychmiast');
  assert.strictEqual(regions(s, B, false), regions(s, B, false), 'niezmieniony świat korzysta z pamięci');
  delete s.factions[A].peace[B];
  delete s.factions[B].peace[A];
  setTruce(s, A, B, 300);
  assert.equal(reach(), false, 'rozejm znów zamyka przejście w tym samym kroku');
});

test('osiągalność odświeża się po zmianie terenu bez zmiany czasu ani umocnień', () => {
  const s = arena();
  const reach = () => canReach(s, A, false, 50, 40, 70, 40);
  assert.equal(reach(), true);
  for (let y = 0; y < s.map.h; y++) s.map.terrain[y * s.map.w + 60] = T.DEEP;
  derived(s).terrainVersion++;
  assert.equal(reach(), false, 'nowy kanał odcina drugi brzeg od razu');
  s.map.terrain[40 * s.map.w + 60] = T.MEADOW;
  derived(s).terrainVersion++;
  assert.equal(reach(), true, 'otwarcie przejścia nie wymaga kolejnego ticka');
});

test('po rozbiciu bramy wróg wchodzi tamtędy, a właściciel wciąż wychodzi', () => {
  const s = arena();
  const w = s.map.w;
  ring(s, A, 40, 40, 3);
  const gate = buildingAt(s, 43, 40)!;
  damage(s, null, B, gate, 1e6, undefined, true);
  assert.equal(buildingAt(s, 43, 40), undefined);
  assert.equal(wallBlock(s, 40 * w + 43, B), 0);
  const into = findPath(s, 50, 40, 40, 40, true, 9000, B, 0);
  assert.ok(into.includes(40 * w + 43), 'osadnicy wroga wchodzą przez wyłom');
  assert.equal(into[into.length - 1], 40 * w + 40);
});

test('przepychanie nie przeciska jednostki między odcinkami muru stykającymi się rogami', () => {
  const s = arena();
  // przekątna muru z dziurami tylko po skosie
  for (let k = 0; k < 8; k++) finished(s, 'wall', A, 50 + k, 30 + k);
  const pack: Unit[] = [];
  for (let k = 0; k < 30; k++) pack.push(unit(s, 'warden', A, 53 + (k % 3) * 0.2, 31 + Math.floor(k / 3) * 0.1));
  // oddział stłoczony nad przekątną: przepychanie nie może przenieść nikogo na drugą stronę
  for (const u of pack) orderUnit(s, u, { kind: 'move', x: 54, y: 32 });
  run(s, 20);
  for (const u of pack) assert.ok(Math.floor(u.x) - 50 > Math.floor(u.y) - 30, `jednostka po drugiej stronie muru (${u.x.toFixed(2)}, ${u.y.toFixed(2)})`);
});

test('cel za zamkniętym murem albo za głębią: jednostka odpuszcza, zamiast w kółko szukać drogi', () => {
  const s = arena();
  const w = s.map.w;
  // kanał głębi między wojskami
  for (let y = 0; y < s.map.h; y++) for (let x = 60; x <= 62; x++) s.map.terrain[y * w + x] = T.DEEP;
  derived(s).terrainVersion++;
  const hero = unit(s, 'warden', A, 57, 40);
  hero.stance = 'aggressive';
  const foe = unit(s, 'warden', B, 64, 40);
  foe.stance = 'defensive';
  assert.equal(canReach(s, A, true, 57, 40, 64, 40), false);
  let paths = 0;
  const orig = hero.path;
  void orig;
  run(s, 12, () => {
    if (hero.path.length) paths++;
  });
  assert.equal(hero.autoTarget, null, 'nie ściga celu za głębią');
  assert.ok(hero.x < 60, 'stoi po swojej stronie');
  // rozkaz ataku na nieosiągalny cel wygasa
  orderUnit(s, hero, { kind: 'attack', targetId: foe.id });
  run(s, 3);
  assert.equal(hero.order, null, 'rozkaz ataku wygasł');
  assert.ok(s.log.some((l) => /Nie ma drogi do celu/.test(l.text)), 'gracz dostaje krótką informację');
  // własny pierścień bez bramy: obrońca w środku nie biega pod mur za wrogiem z zewnątrz
  const s2 = arena();
  ring(s2, A, 40, 40, 3, false);
  const guard = unit(s2, 'warden', A, 40, 40);
  guard.stance = 'aggressive';
  unit(s2, 'warden', B, 47, 40).stance = 'defensive';
  let repaths = 0;
  let last = guard.path;
  run(s2, 15, () => {
    if (guard.path !== last && guard.path.length) repaths++;
    last = guard.path;
  });
  assert.ok(repaths <= 2, `obrońca szukał drogi ${repaths} razy`);
  assert.ok(inside(guard, 40, 40, 3));
});

test('szyk przy murze: oddział staje po stronie kliknięcia, nikt nie dostaje miejsca w murze ani za nim', () => {
  const s = arena();
  ring(s, A, 40, 40, 4);
  const group: Unit[] = [];
  for (let i = 0; i < 24; i++) group.push(unit(s, i % 3 ? 'warden' : 'slinger', A, 55 + (i % 4), 36 + Math.floor(i / 4)));
  // kliknięcie tuż przed murem od zewnątrz
  const out = formationSlots(s, group, 45, 40);
  for (const [x, y] of out) {
    assert.ok(Math.max(Math.abs(x - 40), Math.abs(y - 40)) > 4, `pole szyku (${x}, ${y}) w murze albo za nim`);
  }
  assert.equal(new Set(out.map(([x, y]) => `${x},${y}`)).size, out.length, 'pola się nie powtarzają');
  // kliknięcie w środek: wszyscy w środku, żadne pole na murze ani w bramie
  const inn = formationSlots(s, group, 40, 40);
  for (const [x, y] of inn) assert.ok(Math.max(Math.abs(x - 40), Math.abs(y - 40)) < 4, `pole (${x}, ${y}) poza pierścieniem`);
  // kliknięcie w sam mur: szyk po stronie oddziału (na zewnątrz, bo oddział stoi na wschodzie)
  const wall = formationSlots(s, group, 44, 37);
  for (const [x, y] of wall) assert.ok(Math.max(Math.abs(x - 40), Math.abs(y - 40)) > 4, `pole (${x}, ${y}) nie po stronie oddziału`);
});

test('duży oddział wychodzi z pierścienia jedną bramą: wszyscy na zewnątrz, nikt nie stanął na murze', () => {
  const s = arena();
  ring(s, A, 40, 40, 5);
  const army: Unit[] = [];
  for (let i = 0; i < 40; i++) army.push(unit(s, i % 4 === 3 ? 'slinger' : 'warden', A, 37 + (i % 7), 37 + Math.floor(i / 7)));
  cmdMove(s, army, 56, 40);
  let onWall = 0;
  let out = false;
  run(s, 90, () => {
    for (const u of army) if (onFort(s, u)) onWall++;
    out = army.every((u) => !inside(u, 40, 40, 6));
    return out;
  });
  assert.equal(onWall, 0, 'nikt nie wszedł na mur');
  assert.ok(out, `po ${s.time.toFixed(0)} s wciąż w środku: ${army.filter((u) => inside(u, 40, 40, 6)).length}`);
  // i z powrotem do środka
  cmdMove(s, army, 40, 40);
  let back = false;
  run(s, 90, () => {
    for (const u of army) if (onFort(s, u)) onWall++;
    back = army.every((u) => inside(u, 40, 40, 5));
    return back;
  });
  assert.equal(onWall, 0);
  assert.ok(back, 'oddział wrócił przez bramę');
});

test('oblężenie pierścienia z wieżami: armia z taranem robi wyłom i zdobywa osadę', () => {
  const s = arena();
  const home = s.settlements.find((st) => st.faction === A)!;
  ring(s, A, 40, 40, 4);
  home.garrison = 40;
  const army: Unit[] = [];
  for (let i = 0; i < 18; i++) army.push(unit(s, i < 12 ? 'warden' : 'slinger', B, 58 + (i % 3), 36 + Math.floor(i / 3)));
  army.push(unit(s, 'ram', B, 61, 40), unit(s, 'ram', B, 61, 41));
  for (const u of army) orderUnit(s, u, { kind: 'amove', x: home.x, y: home.y });
  let breached = false;
  const segments = () => s.buildings.filter((b) => BUILDINGS[b.type].wall || BUILDINGS[b.type].solid).length;
  const start = segments();
  run(s, 300, () => {
    if (segments() < start) breached = true;
    for (const u of army) if (u.hp > 0 && onFort(s, u)) assert.fail('napastnik na polu muru');
    return home.faction === B;
  });
  assert.ok(breached, 'najpierw wyłom');
  assert.equal(home.faction, B, 'osada zdobyta');
});

test('naprawa: po 20 s spokoju osada łata mur za materiały, a pod ostrzałem nie', () => {
  const twin = () => {
    const s = arena();
    const wall = finished(s, 'wall', A, 44, 40);
    wall.lastAttacked = s.time;
    // poniżej pojemności magazynu, żeby różnica nie znikała w limicie
    s.factions[A].res.mat = 50;
    return { s, wall };
  };
  const hurt = twin();
  const calm = twin();
  hurt.wall.hp = 100;
  run(hurt.s, REPAIR_CALM - 2);
  run(calm.s, REPAIR_CALM - 2);
  assert.equal(hurt.wall.hp, 100, 'w czasie walki bez naprawy');
  run(hurt.s, 12);
  run(calm.s, 12);
  const healed = hurt.wall.hp - 100;
  assert.ok(healed > 0 && hurt.wall.hp <= BUILDINGS.wall.hp, `naprawa ruszyła (${hurt.wall.hp})`);
  const spent = calm.s.factions[A].res.mat - hurt.s.factions[A].res.mat;
  assert.ok(Math.abs(spent - healed / 40) < 0.01, `koszt ${spent.toFixed(3)} za ${healed} pż`);
  // znowu atak: naprawa staje
  hurt.wall.lastAttacked = hurt.s.time;
  const hp = hurt.wall.hp;
  run(hurt.s, 5);
  assert.equal(hurt.wall.hp, hp);
});

test('strzelec za własnym murem sięga dalej i obrywa mniej od pocisków; wojownik i obcy mur bez zmian', () => {
  const s = arena();
  finished(s, 'wall', A, 45, 40);
  const archer = unit(s, 'slinger', A, 44, 40);
  const knight = unit(s, 'warden', A, 44, 41);
  const outside = unit(s, 'slinger', B, 46, 40);
  assert.equal(behindWall(s, archer), true);
  assert.equal(rampart(s, archer), 1, 'strzelec +1 pole');
  assert.equal(rampart(s, knight), 0, 'wręcz bez premii');
  assert.equal(behindWall(s, outside), false, 'wrogi mur nie osłania');
  const hp0 = archer.hp;
  damage(s, outside, B, archer, 10);
  const shotBehind = hp0 - archer.hp;
  const open = unit(s, 'slinger', A, 30, 30);
  const hp1 = open.hp;
  damage(s, outside, B, open, 10);
  assert.ok(shotBehind < hp1 - open.hp, 'za blankami mniej obrażeń od pocisków');
  void UNITS;
});

test('SI oblega zamkniętą osadę gracza: sama robi wyłom w pierścieniu murów i zdobywa osadę', () => {
  // prawdziwy świat i prawdziwe decyzje SI; obie kultury SI, bo każda ma inną machinę
  for (const culture of ['glass', 'spore']) {
    const s = createWorld(4242, 0.85);
    delete s.flags.factionStories; // zachowanie oblężeń z dawnych zapisów
    prime(s);
    const home = s.settlements.find((st) => st.faction === 0 && st.isCapital)!;
    home.level = 2;
    home.pop = 30;
    home.garrison = 20;
    const ring: [number, number][] = [];
    for (let dy = -5; dy <= 5; dy++) for (let dx = -5; dx <= 5; dx++) if (Math.round(Math.hypot(dx, dy)) === 4) ring.push([home.x + dx, home.y + dy]);
    s.buildings = s.buildings.filter((b) => !ring.some(([x, y]) => b.x === x && b.y === y));
    for (const [x, y] of ring) {
      const i = y * s.map.w + x;
      if (s.map.terrain[i] === T.DEEP || s.map.terrain[i] === T.MOUNT) s.map.terrain[i] = T.MEADOW;
      s.buildings.push(makeBuilding(s, x === home.x || y === home.y ? 'gate' : 'wall', 0, home.id, x, y, 1));
    }
    for (const [dx, dy] of [[2, 2], [-2, 2], [0, -2]]) {
      s.buildings = s.buildings.filter((b) => !(b.x === home.x + dx && b.y === home.y + dy));
      s.buildings.push(makeBuilding(s, 'tower', 0, home.id, home.x + dx, home.y + dy, 1));
    }
    rebuildIndex(s);
    for (let k = 0; k < 6; k++) spawnUnit(s, k % 2 ? 'slinger' : 'warden', 0, home.x + 0.5 + (k % 3) - 1, home.y + 1.5);
    const f = s.factions.find((x) => x.ai && x.alive && x.defId === culture)!;
    const cap = s.settlements.find((st) => st.faction === f.id && st.isCapital)!;
    cap.level = 2;
    cap.pop = 35;
    for (const [dx, dy] of [[2, 0], [-2, 0], [0, 2], [0, -2], [2, 2]])
      if (!buildingAt(s, cap.x + dx, cap.y + dy)) {
        s.buildings.push(makeBuilding(s, 'barracks', f.id, cap.id, cap.x + dx, cap.y + dy, 1));
        break;
      }
    f.res = { food: 3000, mat: 3000, ess: 1500 };
    for (const o of s.factions) if (o.ai && o !== f) o.ai.attackAt = 1e9;
    s.time = 1500;
    f.ai!.attackAt = 1500;
    rebuildIndex(s);
    prime(s);
    const way = findPath(s, home.x + 9, home.y, home.x, home.y, false, 20000, f.id, 0);
    assert.notEqual(way.at(-1), home.y * s.map.w + home.x, 'pierścień zamknięty dla wroga');
    let taken = -1;
    let breached = false;
    for (let t = 0; t < 20 * 600 && taken < 0; t++) {
      if (s.events.length) s.events = [];
      tick(s);
      fxQueue.length = 0;
      if (s.outcome) s.outcome = null;
      if (home.faction !== 0) taken = s.time;
      else breached ||= s.buildings.filter((b) => b.settlementId === home.id && BUILDINGS[b.type].wall).length < ring.length;
      if (t % 10 === 0)
        for (const u of s.units) {
          if (u.faction !== f.id || u.hp <= 0) continue;
          const b = buildingAt(s, Math.floor(u.x), Math.floor(u.y));
          assert.ok(!(b && BUILDINGS[b.type].wall && b.faction === 0), `${culture}: jednostka SI stoi na całym murze`);
        }
    }
    assert.ok(breached, `${culture}: SI robi wyłom w pierścieniu`);
    assert.ok(taken > 0, `${culture}: SI zdobywa osadę w 20 minut`);
  }
});
