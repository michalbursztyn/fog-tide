// Przypadki brzegowe murów i bram: stawianie linią, mury ukośne, bramy i rozbiórka.
import test from 'node:test';
import assert from 'node:assert/strict';
import { BUILDINGS } from '../src/content/buildings';
import { T } from '../src/content/terrain';
import { createWorld } from '../src/sim/mapgen';
import { prime, tick } from '../src/sim/sim';
import { createSettlement, demolish, linePoints, MAX_LINE, placeLine, spawnUnit } from '../src/sim/build';
import { findPath } from '../src/sim/path';
import { orderUnit } from '../src/sim/units';
import { buildingAt, fxQueue, newId, rebuildIndex } from '../src/sim/world';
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

/** pole indeksu jako [x, y] */
const xy = (s: GameState, i: number): [number, number] => [i % s.map.w, Math.floor(i / s.map.w)];

test('linia muru: oba końce, kolejne pola sąsiadują, bez powtórzeń (poziomo, pionowo, ukośnie, krzywo)', () => {
  const cases: [number, number, number, number][] = [
    [0, 0, 5, 0],
    [5, 0, 0, 0],
    [0, 0, 0, 6],
    [0, 6, 0, 0],
    [0, 0, 4, 4],
    [4, 4, 0, 0],
    [0, 0, 7, 3],
    [7, 3, 0, 0],
    [2, 9, -3, 1],
  ];
  for (const [x0, y0, x1, y1] of cases) {
    const pts = linePoints(x0, y0, x1, y1);
    const label = `(${x0},${y0}) → (${x1},${y1})`;
    assert.deepEqual(pts[0], [x0, y0], `${label}: początek`);
    assert.deepEqual(pts[pts.length - 1], [x1, y1], `${label}: koniec`);
    for (let k = 1; k < pts.length; k++) {
      const dx = Math.abs(pts[k][0] - pts[k - 1][0]);
      const dy = Math.abs(pts[k][1] - pts[k - 1][1]);
      assert.ok(dx <= 1 && dy <= 1 && dx + dy > 0, `${label}: pola ${k - 1} i ${k} nie sąsiadują`);
    }
    assert.equal(new Set(pts.map(([x, y]) => `${x},${y}`)).size, pts.length, `${label}: powtórzone pole`);
  }
});

test('linia dłuższa niż MAX_LINE ma dokładnie MAX_LINE pól i zaczyna się w punkcie startu', () => {
  const pts = linePoints(3, 2, 3 + MAX_LINE * 2, 9);
  assert.equal(pts.length, MAX_LINE);
  assert.deepEqual(pts[0], [3, 2]);
});

test('mur przez pole, na którym nie wolno budować: to pole jest pominięte, reszta stoi', () => {
  const s = arena();
  const w = s.map.w;
  s.map.terrain[43 * w + 40] = T.MOUNT;
  prime(s);
  const { placed, error } = placeLine(s, A, 'wall', 37, 43, 43, 43);
  assert.equal(placed, 6);
  assert.equal(error, 'Tu nie da się budować');
  assert.equal(buildingAt(s, 40, 43), undefined, 'na turni nic nie stanęło');
  for (const x of [37, 38, 39, 41, 42, 43]) assert.equal(buildingAt(s, x, 43)?.type, 'wall', `odcinek na (${x}, 43)`);
});

test('dawny świat: mur wychodzący poza ziemie osady stoi tylko na własnych ziemiach, a błąd mówi dlaczego', () => {
  const s = arena();
  delete s.flags.realm;
  prime(s);
  const w = s.map.w;
  const { placed, error } = placeLine(s, A, 'wall', 40, 44, 40, 50);
  const own = [44, 45, 46, 47, 48, 49, 50].filter((y) => s.map.owner[y * w + 40] === A);
  assert.ok(own.length >= 1 && own.length < 7, 'linia zaczyna się na własnych ziemiach i z nich wychodzi');
  assert.equal(placed, own.length);
  assert.equal(error, 'Tylko na własnym terytorium');
  for (let y = 44; y <= 50; y++) assert.equal(!!buildingAt(s, 40, y), own.includes(y), `pole (40, ${y})`);
});

test('mur ukośny (odcinki stykające się rogami) zamyka przejście wrogowi bez kruszenia', () => {
  const s = arena();
  const cx = 60, cy = 40;
  for (let y = cy - 3; y <= cy + 3; y++)
    for (let x = cx - 3; x <= cx + 3; x++) if (Math.abs(x - cx) + Math.abs(y - cy) === 3) finished(s, 'wall', A, x, y);
  const path = findPath(s, 66, 40, cx, cy, true, 9000, B, 0);
  if (path.length) {
    const [ex, ey] = xy(s, path[path.length - 1]);
    assert.ok(Math.abs(ex - cx) + Math.abs(ey - cy) > 3, `trasa kończy się na zewnątrz rombu, a nie na (${ex}, ${ey})`);
  }
  for (const i of path) {
    const [x, y] = xy(s, i);
    assert.ok(Math.abs(x - cx) + Math.abs(y - cy) > 3, `trasa wchodzi do rombu na (${x}, ${y})`);
  }
});

test('brama przepuszcza właściciela, a wróg bez kruszenia nie wejdzie do pierścienia', () => {
  const s = arena();
  const w = s.map.w;
  ring(s, A, 40, 40, 3);
  const out = findPath(s, 40, 40, 50, 40, true, 9000, A, 0);
  assert.ok(out.length, 'właściciel wychodzi');
  assert.ok(out.includes(40 * w + 43), 'wychodzi przez bramę');
  const into = findPath(s, 50, 40, 40, 40, true, 9000, B, 0);
  for (const i of into) {
    const [x, y] = xy(s, i);
    assert.ok(Math.max(Math.abs(x - 40), Math.abs(y - 40)) > 3, `wróg wszedł na (${x}, ${y})`);
  }
});

test('wrogi Strażnik w marszu z atakiem nie znajdzie się w pierścieniu, dopóki stoją wszystkie odcinki', () => {
  const s = arena();
  ring(s, A, 40, 40, 3);
  const segments = s.buildings.filter((b) => BUILDINGS[b.type].wall).length;
  const u = unit(s, 'warden', B, 50, 40);
  orderUnit(s, u, { kind: 'amove', x: 40, y: 40 });
  let breached = false;
  for (let i = 0; i < 600; i++) {
    tick(s);
    fxQueue.length = 0;
    if (s.buildings.filter((b) => BUILDINGS[b.type].wall).length < segments) {
      breached = true;
      break;
    }
    if (u.hp <= 0) break;
    const inside = Math.max(Math.abs(Math.floor(u.x) - 40), Math.abs(Math.floor(u.y) - 40)) < 3;
    assert.ok(!inside, `Strażnik w środku pierścienia po ${s.time.toFixed(1)} s, choć mur stoi`);
  }
  assert.ok(breached || u.hp <= 0 || s.time >= 60, 'test sprawdził pełną minutę albo do wyłomu');
});

test('mur bez bramy zamyka także właściciela, a rozbiórka odcinka otwiera drogę', () => {
  const s = arena();
  const w = s.map.w;
  ring(s, A, 40, 40, 3, false);
  const shut = findPath(s, 40, 40, 50, 40, true, 9000, A, 0);
  for (const i of shut) {
    const [x, y] = xy(s, i);
    assert.ok(Math.max(Math.abs(x - 40), Math.abs(y - 40)) < 3, `właściciel wyszedł przez mur na (${x}, ${y})`);
  }
  demolish(s, buildingAt(s, 43, 40)!);
  const open = findPath(s, 40, 40, 50, 40, true, 9000, A, 0);
  const [ex, ey] = xy(s, open[open.length - 1]);
  assert.deepEqual([ex, ey], [50, 40], 'trasa dochodzi do celu');
  assert.ok(open.includes(40 * w + 43), 'przez pole po rozebranym odcinku');
});
