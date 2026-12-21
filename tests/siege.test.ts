import test from 'node:test';
import assert from 'node:assert/strict';
import { BUILDINGS } from '../src/content/buildings';
import { FACTIONS } from '../src/content/factions';
import { T } from '../src/content/terrain';
import { UNITS } from '../src/content/units';
import { createWorld } from '../src/sim/mapgen';
import { prime, tick } from '../src/sim/sim';
import { buildingCount, buildingLimit, createSettlement, linePoints, placeLine, placementError, spawnUnit, trainError } from '../src/sim/build';
import { cmdMove } from '../src/sim/commands';
import { formationSlots } from '../src/sim/formation';
import { findPath } from '../src/sim/path';
import { breachCost, captureSettlement, CAPTURE_GRACE, holdLeft, orderUnit, towerStats } from '../src/sim/units';
import { derived, fxQueue, garrisonMax, newId, rebuildIndex, wallBlock } from '../src/sim/world';
import { applyAction } from '../server/actions';
import type { Building, GameState, Unit } from '../src/sim/types';

const A = 0;
const B = 4;

/** płaska łąka bez stworów i zdarzeń, dwie wrogie osady daleko od siebie */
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

function finished(s: GameState, type: string, f: number, x: number, y: number): Building {
  const st = s.settlements.find((o) => o.faction === f)!;
  const b: Building = { id: newId(s), type, faction: f, settlementId: st.id, x, y, progress: 1, workers: 0, hp: BUILDINGS[type].hp, cooldown: 0, lastAttacked: -99 };
  s.buildings.push(b);
  rebuildIndex(s);
  return b;
}

/** kwadratowy pierścień muru wokół (cx, cy) z bramą po wschodniej stronie */
function ring(s: GameState, f: number, cx: number, cy: number, r: number, gate = true): void {
  for (let y = cy - r; y <= cy + r; y++)
    for (let x = cx - r; x <= cx + r; x++) {
      if (Math.max(Math.abs(x - cx), Math.abs(y - cy)) !== r) continue;
      finished(s, gate && x === cx + r && y === cy ? 'gate' : 'wall', f, x, y);
    }
}

const unit = (s: GameState, type: string, f: number, x: number, y: number): Unit => spawnUnit(s, type, f, x + 0.5, y + 0.5);

test('mur zamyka drogę: swoi idą przez bramę, osadnicy wroga nie wejdą, wojsko wroga musi kruszyć', () => {
  const s = arena();
  ring(s, A, 40, 40, 3);
  const w = s.map.w;
  assert.equal(derived(s).wallCount, 24);
  const own = findPath(s, 40, 40, 50, 40, true, 9000, A, breachCost('warden'));
  assert.ok(own.length);
  assert.ok(own.every((i) => wallBlock(s, i, A) === 0), 'własne jednostki omijają własny mur');
  assert.ok(own.includes(40 * w + 43), 'wychodzą bramą');
  // osadnicy wroga nie mogą wejść do środka: trasa kończy się przed murem
  const settlers = findPath(s, 50, 40, 40, 40, true, 9000, B, breachCost('settlers'));
  const end = settlers[settlers.length - 1];
  assert.ok(Math.max(Math.abs((end % w) - 40), Math.abs(Math.floor(end / w) - 40)) > 3);
  // wojsko wroga idzie przez mur (najtańszy wyłom to brama od wschodu)
  const army = findPath(s, 50, 40, 40, 40, true, 9000, B, breachCost('warden'));
  assert.equal(army[army.length - 1], 40 * w + 40);
  assert.ok(army.some((i) => wallBlock(s, i, B) === 2));
  // bez murów ścieżka jest taka sama jak dawniej (parametry murów nie zmieniają wyniku)
  const s2 = arena();
  assert.deepEqual(findPath(s2, 50, 40, 40, 40, true), findPath(s2, 50, 40, 40, 40, true, 9000, B, 12));
});

test('przekątna między stykającymi się rogami odcinkami muru jest zamknięta', () => {
  const s = arena();
  for (const [x, y] of linePoints(30, 30, 36, 36)) finished(s, 'wall', A, x, y);
  // przejście z (31,30) do (30,31) przecina linię po przekątnej
  const p = findPath(s, 31, 30, 30, 31, true, 9000, B, 0);
  const w = s.map.w;
  for (let k = 1; k < p.length; k++) {
    const a = p[k - 1];
    const b = p[k];
    const dx = (b % w) - (a % w);
    const dy = Math.floor(b / w) - Math.floor(a / w);
    if (dx && dy) assert.ok(wallBlock(s, Math.floor(a / w) * w + (b % w), B) === 0 && wallBlock(s, Math.floor(b / w) * w + (a % w), B) === 0);
  }
  assert.ok(p.every((i) => wallBlock(s, i, B) === 0));
});

test('strażnik kruszy mur powoli, taran szybko; po wyłomie idą dalej do celu', () => {
  for (const type of ['warden', 'ram']) {
    const s = arena();
    ring(s, A, 60, 40, 2, false);
    const u = unit(s, type, B, 66, 40);
    orderUnit(s, u, { kind: 'move', x: 60, y: 40 });
    let broken = -1;
    for (let i = 0; i < 2400; i++) {
      tick(s);
      fxQueue.length = 0;
      if (broken < 0 && derived(s).wallCount < 16) broken = s.time;
      if (Math.floor(u.x) === 60 && Math.floor(u.y) === 40) break;
    }
    assert.ok(broken > 0, `${type}: mur nie padł`);
    assert.equal(Math.floor(u.x), 60, `${type}: nie dotarł do środka`);
    assert.equal(Math.floor(u.y), 40);
    if (type === 'ram') assert.ok(broken < 20, `taran kruszy mur w kilka sekund (${broken})`);
    else assert.ok(broken > 60, `strażnik potrzebuje ponad minuty (${broken})`);
  }
});

test('mur odbiera zwykłej broni 70% obrażeń, wieża połowę, machiny biją w pełni', () => {
  const s = arena();
  const wall = finished(s, 'wall', A, 60, 40);
  const tower = finished(s, 'tower', A, 60, 44);
  const huts = finished(s, 'huts', A, 60, 48);
  const hit = (type: string, target: Building) => {
    const u = unit(s, type, B, target.x + 1, target.y);
    const before = target.hp;
    orderUnit(s, u, { kind: 'attack', targetId: target.id });
    for (let i = 0; i < 4 && before === target.hp; i++) {
      tick(s);
      fxQueue.length = 0;
    }
    u.hp = 0;
    tick(s);
    return before - target.hp;
  };
  const wardenWall = hit('warden', wall);
  const wardenTower = hit('warden', tower);
  const wardenHuts = hit('warden', huts);
  // pojedynczy cios ma rozrzut 0,85–1,15: porównujemy z marginesem
  assert.ok(wardenWall > 0 && wardenWall < wardenHuts * 0.4, `mur ${wardenWall} vs chaty ${wardenHuts}`);
  assert.ok(wardenTower > wardenHuts * 0.35 && wardenTower < wardenHuts * 0.7, `wieża ${wardenTower} vs chaty ${wardenHuts}`);
  const ramWall = hit('ram', wall);
  assert.ok(ramWall > 45, `taran: ${ramWall}`);
});

test('Pękacz wybucha przy wieży, rani budowle w promieniu i ginie', () => {
  const s = arena();
  const tower = finished(s, 'tower', A, 60, 40);
  const wall = finished(s, 'wall', A, 61, 40);
  const far = finished(s, 'wall', A, 64, 40);
  // wieża bez obsługi: test sprawdza sam wybuch
  tower.cooldown = 1e9;
  const b1 = unit(s, 'burster', B, 63, 41);
  orderUnit(s, b1, { kind: 'amove', x: 60, y: 40 });
  for (let i = 0; i < 100 && s.units.includes(b1); i++) {
    tick(s);
    fxQueue.length = 0;
  }
  assert.ok(!s.units.includes(b1), 'pękacz zginął w wybuchu');
  assert.ok(tower.hp < BUILDINGS.tower.hp && tower.hp > 0);
  assert.ok(wall.hp <= BUILDINGS.wall.hp - UNITS.burster.burst!.dmg + 1e-6, 'wybuch kruszy mur w pełni');
  assert.equal(far.hp, BUILDINGS.wall.hp);
});

test('wieże: wzgórza +1 zasięgu, zalanie mgłą skraca zasięg, Soczewnica oślepia (bez kumulacji)', () => {
  const s = arena();
  const base = finished(s, 'tower', A, 50, 40);
  const hill = finished(s, 'tower', A, 50, 50);
  s.map.terrain[50 * s.map.w + 50] = T.HILLS;
  assert.equal(towerStats(s, base).range, BUILDINGS.tower.attack!.range);
  assert.equal(towerStats(s, hill).range, BUILDINGS.tower.attack!.range + 1);
  s.map.elev[40 * s.map.w + 50] = 0.1;
  s.tide.level = 0.4;
  const wet = towerStats(s, base);
  assert.ok(wet.flooded && wet.range < BUILDINGS.tower.attack!.range && wet.cooldown > BUILDINGS.tower.attack!.cooldown);
  s.tide.level = 0;
  unit(s, 'lens', B, 53, 40);
  unit(s, 'lens', B, 52, 41);
  const dz = towerStats(s, base);
  assert.ok(dz.dazzled);
  assert.equal(dz.range, BUILDINGS.tower.attack!.range - UNITS.lens.dazzle!.range);
  assert.equal(dz.cooldown, BUILDINGS.tower.attack!.cooldown * UNITS.lens.dazzle!.cooldown);
  assert.ok(!towerStats(s, hill).dazzled, 'Soczewnica działa tylko w swoim promieniu');
});

test('Soczewnica w marszu z atakiem staje przed wieżą, a wieża bez niej sięga dalej', () => {
  const s = arena();
  const tower = finished(s, 'tower', A, 60, 40);
  const lens = unit(s, 'lens', B, 72, 40);
  orderUnit(s, lens, { kind: 'amove', x: 60, y: 40 });
  for (let i = 0; i < 200; i++) {
    tick(s);
    fxQueue.length = 0;
  }
  const d = Math.hypot(lens.x - tower.x - 0.5, lens.y - tower.y - 0.5);
  assert.ok(d <= UNITS.lens.dazzle!.radius && d > towerStats(s, tower).range, `stoi ${d.toFixed(2)} pola od wieży`);
  assert.equal(lens.hp, UNITS.lens.hp, 'oślepiona wieża nie sięga Soczewnicy');
});

test('nowe jednostki: każda kultura ma machinę od poziomu Grodu', () => {
  const s = arena();
  const st = s.settlements.find((x) => x.faction === A)!;
  finished(s, 'barracks', A, 42, 41);
  assert.match(trainError(s, st, 'ram')!, /Gród/);
  st.level = 2;
  // rasy graczy budują machiny w Warsztacie Machin przy Koszarach
  assert.match(trainError(s, st, 'ram')!, /Warsztat Machin/);
  finished(s, 'siegeworks', A, 43, 42).workers = 1;
  assert.equal(trainError(s, st, 'ram'), null);
  for (const [culture, kit] of [['kin', 'ram'], ['spore', 'burster'], ['glass', 'lens']] as const) {
    const def = FACTIONS[culture];
    assert.ok(def.trainable.includes(kit), `${culture}: ${kit}`);
    assert.ok(!UNITS[kit].requires, 'bez ukrytych odkryć');
  }
});

test('szyk: wręcz z przodu, strzelcy w środku, taran z tyłu; pola nie powtarzają się', () => {
  const s = arena();
  const group: Unit[] = [];
  for (let i = 0; i < 5; i++) group.push(unit(s, 'slinger', A, 30 + (i % 3), 50 + i));
  for (let i = 0; i < 5; i++) group.push(unit(s, 'warden', A, 31 + (i % 2), 50 + i));
  group.push(unit(s, 'ram', A, 30, 49));
  const slots = formationSlots(s, group, 60, 52);
  const xs = (type: string) => group.map((u, i) => [u, slots[i]] as const).filter(([u]) => u.type === type).map(([, p]) => p[0]);
  assert.ok(Math.min(...xs('warden')) > Math.max(...xs('slinger')), 'strażnicy przed procarzami (marsz na wschód)');
  assert.ok(Math.min(...xs('slinger')) > Math.max(...xs('ram')), 'taran za strzelcami');
  assert.equal(new Set(slots.map(([x, y]) => `${x},${y}`)).size, slots.length);
  // jedna jednostka idzie dokładnie w kliknięte miejsce
  assert.deepEqual(formationSlots(s, [group[0]], 61.25, 52.75), [[61.25, 52.75]]);
  cmdMove(s, group, 60, 52);
  group.forEach((u, i) => {
    const o = u.order as { x: number; y: number };
    assert.deepEqual([o.x, o.y], slots[i]);
  });
});

test('mur stawiany linią: pomija zajęte pola, kończy się z zasobami; serwer przyjmuje rozkaz linii', () => {
  const s = arena();
  finished(s, 'wall', A, 40, 43);
  s.factions[A].res.mat = 8 * 3;
  const r = placeLine(s, A, 'wall', 37, 43, 43, 43);
  assert.equal(r.placed, 3);
  assert.equal(s.buildings.filter((b) => b.type === 'wall').length, 4);
  // multiplayer: rozkaz linii idzie przez walidację serwera
  s.factions[B].res.mat = 500;
  const before = s.buildings.length;
  applyAction(s, B, { kind: 'buildLine', type: 'wall', x0: 86, y0: 42, x: 92, y: 42 }, { offers: [], nextOffer: 1 });
  assert.equal(s.buildings.length, before + 7);
  assert.throws(() => applyAction(s, B, { kind: 'buildLine', type: 'tower', x0: 86, y0: 41, x: 92, y: 41 }, { offers: [], nextOffer: 1 }));
  assert.equal(placementError(s, A, 'wall', 40, 43), 'Pole zajęte');
});

test('zapis z murami: po wczytaniu mury znów zamykają drogę, symulacja się zgadza', () => {
  const a = arena();
  ring(a, A, 40, 40, 4);
  const u = unit(a, 'warden', B, 56, 40);
  orderUnit(a, u, { kind: 'amove', x: 40, y: 40 });
  for (let i = 0; i < 300; i++) {
    tick(a);
    fxQueue.length = 0;
  }
  const b = JSON.parse(JSON.stringify(a)) as GameState;
  prime(b);
  assert.equal(derived(b).wallCount, derived(a).wallCount);
  for (let i = 0; i < 600; i++) {
    tick(a);
    tick(b);
    fxQueue.length = 0;
  }
  assert.equal(JSON.stringify(a), JSON.stringify(b));
});

test('machiny nie zajmują osad, a obrońcy przy ognisku wstrzymują przejęcie, aż padną', () => {
  const s = arena();
  const town = s.settlements.find((x) => x.faction === A)!;
  // same tarany: garnizon spada do zera, ale osada zostaje przy właścicielu
  const rams = [0, 1, 2].map((k) => unit(s, 'ram', B, town.x + 1, town.y + k - 1));
  for (const r of rams) orderUnit(s, r, { kind: 'attack', targetId: town.id });
  for (let i = 0; i < 600; i++) {
    tick(s);
    fxQueue.length = 0;
  }
  assert.equal(town.faction, A);
  assert.ok(town.garrison < 1, `garnizon rozbity (${town.garrison})`);
  // obrońca przy ognisku i oddział napastnika z rozkazem ataku na osadę: najpierw walka z obrońcą
  const guard = unit(s, 'warden', A, town.x, town.y + 1);
  guard.hp = 30;
  const army = [0, 1, 2, 3].map((k) => unit(s, 'warden', B, town.x + 2, town.y - 1 + k));
  for (const u of army) orderUnit(s, u, { kind: 'attack', targetId: town.id });
  let fallen = -1;
  for (let i = 0; i < 600 && town.faction === A; i++) {
    tick(s);
    fxQueue.length = 0;
    if (fallen < 0 && guard.hp <= 0) fallen = s.time;
    if (guard.hp > 0) assert.equal(town.faction, A, 'osada nie przechodzi, dopóki obrońca żyje');
  }
  assert.ok(fallen > 0, 'obrońca padł');
  assert.equal(town.faction, B, 'potem oddział zajmuje osadę');
});

test('świeżo zdobytej osady nikt nie odbije przez 20 s, a nowa załoga ma ponad 1/3 garnizonu', () => {
  const s = arena();
  const town = s.settlements.find((x) => x.faction === A)!;
  town.pop = 40;
  // druga osada, żeby utrata pierwszej nie wyeliminowała frakcji
  createSettlement(s, A, 40, 62, false);
  captureSettlement(s, town, B);
  assert.equal(town.faction, B);
  assert.ok(town.garrison >= Math.max(25, garrisonMax(s, town) * 0.35) - 1e-9);
  assert.equal(holdLeft(s, town), CAPTURE_GRACE);
  // dawny właściciel wraca z oddziałem, a nowa załoga nie ma przy ognisku nikogo
  town.garrison = 1;
  const back = [0, 1, 2, 3].map((k) => unit(s, 'warden', A, town.x + 1, town.y - 1 + k));
  for (const u of back) orderUnit(s, u, { kind: 'attack', targetId: town.id });
  let retaken = -1;
  const t0 = s.time;
  for (let i = 0; i < 400 && retaken < 0; i++) {
    tick(s);
    fxQueue.length = 0;
    if ((town.faction as number) === A) retaken = s.time - t0;
  }
  assert.ok(retaken >= CAPTURE_GRACE - 0.11, `odbita po ${retaken.toFixed(1)} s`);
  assert.ok(retaken < CAPTURE_GRACE + 5, 'po okresie ochronnym oddział odbija osadę');
});

test('limit wież na osadę: Osada 3, Gród 5, Warownia 8, Twierdza o 3 więcej', () => {
  const s = arena();
  const st = s.settlements.find((o) => o.faction === A)!;
  assert.deepEqual([1, 2, 3].map((level) => buildingLimit({ ...st, level }, 'tower')), [3, 5, 8]);
  assert.equal(buildingLimit({ ...st, level: 2, spec: 'fortress' }, 'tower'), 8);
  assert.equal(buildingLimit(st, 'wall'), null);
  const spots: [number, number][] = [[37, 37], [43, 37], [37, 43], [43, 43], [40, 36]];
  for (const [x, y] of spots.slice(0, 3)) finished(s, 'tower', A, x, y);
  assert.equal(buildingCount(s, st, 'tower'), 3);
  assert.match(placementError(s, A, 'tower', 43, 43) ?? '', /Limit wież w tej osadzie: 3 \(rozbuduj osadę\)/);
  st.level = 2;
  assert.equal(placementError(s, A, 'tower', 43, 43), null);
  // stare wieże ponad limit zostają, nowych nie wolno stawiać (i to samo dla przeciwnika w multiplayerze)
  finished(s, 'tower', A, 43, 43);
  finished(s, 'tower', A, 40, 36);
  st.level = 1;
  assert.equal(buildingCount(s, st, 'tower'), 5);
  assert.ok(placementError(s, A, 'tower', 36, 40));
  assert.ok(s.buildings.filter((b) => b.type === 'tower' && b.faction === A).every((b) => b.hp > 0));
});
