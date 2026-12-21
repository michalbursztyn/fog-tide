import test from 'node:test';
import assert from 'node:assert/strict';
import { createWorld } from '../src/sim/mapgen';
import { createSettlement } from '../src/sim/build';
import { prime } from '../src/sim/sim';
import { rebuildIndex, derived, newId } from '../src/sim/world';
import { T } from '../src/content/terrain';
import { BUILDINGS } from '../src/content/buildings';
import { ART } from '../src/render/terrainArt';
import { paintTown, townProps } from '../src/render/townArt';
import { TownChanges } from '../src/render/townChanges';
import { RedrawQueue } from '../src/render/redrawQueue';
import type { Building, GameState } from '../src/sim/types';

function fixture(): GameState {
  const s = createWorld(777, .85, { names: ['A', 'B'], aiCount: 0 });
  const w = 35, h = 31, n = w * h;
  Object.assign(s.map, { w, h, terrain: Array(n).fill(T.FOREST), elev: Array(n).fill(.7), silt: Array(n).fill(.5), owner: Array(n).fill(0), cut: Array(n).fill(.7), habitat: Array(n).fill(-1), explored: Array(n).fill(1), creep: Array(n).fill(-1) });
  for (const p of Object.values(s.multiplayer!.players)) p.explored = [...s.map.explored];
  s.buildings = []; s.settlements = []; s.sites = []; s.deposits = []; s.units = [];
  for (const f of s.factions) f.ai = null;
  createSettlement(s, 0, 9, 9, true); createSettlement(s, 4, 24, 19, true);
  for (const [j, st] of s.settlements.entries()) {
    st.level = 3; st.spec = j ? 'mining' : 'granary';
    for (const [type, x, y, tier] of [
      ['farm', st.x - 2, st.y + 1, 3], ['farm', st.x - 3, st.y + 1, 1],
      ['lumber', st.x + 3, st.y, 3], ['stables', st.x, st.y + 3, 3],
      ['barracks', st.x + 2, st.y + 2, 1], ['armory', st.x + 4, st.y + 2, 1],
      ['mine', st.x - 2, st.y - 3, 3], ['huts', st.x + 1, st.y - 2, 1],
    ] as const) add(s, type, st.id, st.faction, x, y, tier);
  }
  prime(s); s.map.owner.fill(0); for (let y = 13; y < h; y++) for (let x = 17; x < w; x++) s.map.owner[y * w + x] = 4;
  return s;
}
function add(s: GameState, type: string, town: number, faction: number, x: number, y: number, tier = 1): Building {
  const b: Building = { id: newId(s), type, settlementId: town, faction, x, y, tier, progress: 1, workers: 0, hp: BUILDINGS[type].hp, cooldown: 0, lastAttacked: -99 };
  s.buildings.push(b); rebuildIndex(s); return b;
}
function raster(s: GameState): Uint8ClampedArray {
  const px = new Uint8ClampedArray(s.map.w * s.map.h * ART * ART * 4);
  paintTown(px, s.map.w * ART, s.map.h * ART, s); return px;
}
function samePixels(actual: Uint8ClampedArray, expected: Uint8ClampedArray, w: number, label = 'pixels'): void {
  let n = 0; const first: number[][] = [];
  for (let i = 0; i < actual.length; i++) if (actual[i] !== expected[i]) {
    n++; if (first.length < 8) first.push([Math.floor(i / 4) % w, Math.floor(i / 4 / w), i % 4, actual[i], expected[i]]);
  }
  assert.equal(n, 0, label + ' ' + JSON.stringify({ mismatchedBytes: n, first }));
}

test('redraw jobs coalesce repeated edits, prioritize the viewport, and retain offscreen work', () => {
  const q = new RedrawQueue(35, 31);
  for (let i = 0; i < 200; i++) q.tile(17 * 35 + 17, 2);
  assert.ok(q.size <= 9); const size = q.size;
  q.tile(0, 0); assert.equal(q.size, size + 1);
  assert.deepEqual(q.take({ x0: 0, y0: 0, x1: 4, y1: 4 }), { x0: 0, y0: 0, x1: 4, y1: 4 });
  assert.ok(q.hasTile(17 * 35 + 17)); let count = 0;
  while (q.take({ x0: 0, y0: 0, x1: 4, y1: 4 })) count++;
  assert.equal(count, size); assert.equal(q.size, 0);
});

test('clipped town raster matches full painting on every patch including partial edges', () => {
  const s = fixture(), expected = raster(s), q = new RedrawQueue(s.map.w, s.map.h);
  q.mark({ x0: 0, y0: 0, x1: s.map.w, y1: s.map.h });
  const actual = new Uint8ClampedArray(expected.length);
  let r; while ((r = q.take({ x0: 31, y0: 27, x1: 35, y1: 31 }))) paintTown(actual, s.map.w * ART, s.map.h * ART, s, r);
  samePixels(actual, expected, s.map.w * ART);
});

test('incremental towns preserve fields, roads, pens, mine yards, captures, razing and editor moves', () => {
  const s = fixture(), tracker = new TownChanges(), q = new RedrawQueue(s.map.w, s.map.h), actual = raster(s);
  tracker.scan(s, q); q.clear();
  const run = (label: string, edit: () => void) => {
    edit(); rebuildIndex(s); tracker.scan(s, q); let r;
    while ((r = q.take({ x0: 0, y0: 0, x1: 35, y1: 31 }))) paintTown(actual, s.map.w * ART, s.map.h * ART, s, r);
    samePixels(actual, raster(s), s.map.w * ART, label);
  };
  run('local terrain, habitat and clearing', () => { for (const i of [5 * 35 + 7, 18 * 35 + 23, 0, 35 * 31 - 1]) { s.map.terrain[i] = T.MEADOW; s.map.habitat![i] = 1; s.map.cut[i] = 0; } });
  run('work tiers and foreign origin', () => { const b = s.buildings.find(b => b.type === 'farm')!; b.tier = 1; b.origin = 'spore'; });
  run('farm adjacency and connected crop seed', () => { const st = s.settlements[0]; add(s, 'farm', st.id, 0, 7, 10); });
  run('occupied pen candidate', () => { const b = s.buildings.find(b => b.type === 'stables')!; add(s, 'huts', b.settlementId, b.faction, b.x, b.y + 1); });
  run('territory and crop ripeness', () => { s.map.owner[11 * 35 + 8] = 4; s.map.silt[10 * 35 + 6] = .99; });
  run('capture', () => { const st = s.settlements[0]; st.faction = 4; for (const b of s.buildings) if (b.settlementId === st.id) b.faction = 4; });
  run('move core and distant lumber', () => { s.settlements[0].x++; const b = s.buildings.find(b => b.type === 'lumber')!; b.x = 32; b.y = 3; });
  run('remove a field and a works building', () => { s.buildings = s.buildings.filter(b => b.type !== 'farm' && b.type !== 'armory'); });
  run('raze a settlement while its old buildings remain in remembered knowledge', () => { s.settlements.shift(); });
  run('style and order changes', () => { s.buildings.reverse(); s.settlements.reverse(); s.factions[4].color = 0xff3399; });
});

test('height-only and combat/order updates do not redraw towns or recreate props', () => {
  const s = fixture(), tracker = new TownChanges(), q = new RedrawQueue(s.map.w, s.map.h);
  tracker.scan(s, q); q.clear(); const before = raster(s), props = townProps(s);
  for (let i = 0; i < s.map.elev.length; i++) s.map.elev[i] += .02;
  for (const b of s.buildings) { b.hp--; b.cooldown++; }
  s.time += .1; derived(s).terrainVersion++; derived(s).visionVersion++;
  assert.equal(tracker.scan(s, q), false); assert.equal(q.size, 0);
  samePixels(raster(s), before, s.map.w * ART); assert.deepEqual(townProps(s), props);
});

test('joining and splitting fields invalidates crop colours across settlement boundaries', () => {
  const s = fixture(), left = s.settlements[0], right = s.settlements[1];
  s.map.owner.fill(0);
  for (let x = 3; x < 32; x++) if (x !== 16) add(s, 'farm', x < 16 ? left.id : right.id, 0, x, 15);
  const tracker = new TownChanges(), q = new RedrawQueue(s.map.w, s.map.h), pixels = raster(s);
  tracker.scan(s, q); q.clear();
  for (const edit of [
    () => { add(s, 'farm', left.id, 0, 16, 15); },
    () => { s.buildings = s.buildings.filter(b => !(b.x === 3 && b.y === 15)); },
    () => { s.buildings = s.buildings.filter(b => !(b.x === 16 && b.y === 15)); },
  ]) {
    edit(); rebuildIndex(s); tracker.scan(s, q); let region;
    while ((region = q.take({ x0: 0, y0: 0, x1: 12, y1: 12 }))) paintTown(pixels, s.map.w * ART, s.map.h * ART, s, region);
    samePixels(pixels, raster(s), s.map.w * ART, 'connected crops');
  }
});

test('edge nurseries retain the old flat-index footprint when upgraded or removed', () => {
  const s = fixture(); s.buildings = []; s.settlements = []; rebuildIndex(s);
  const lumber = add(s, 'lumber', 999, 0, s.map.w - 1, 5, 1);
  const tracker = new TownChanges(), q = new RedrawQueue(s.map.w, s.map.h), pixels = raster(s);
  tracker.scan(s, q); q.clear();
  for (const edit of [() => { lumber.tier = 3; }, () => { s.buildings = []; }]) {
    edit(); rebuildIndex(s); tracker.scan(s, q); let r;
    while ((r = q.take({ x0: 0, y0: 0, x1: 8, y1: 8 }))) paintTown(pixels, s.map.w * ART, s.map.h * ART, s, r);
    samePixels(pixels, raster(s), s.map.w * ART, 'map edge');
  }
});
