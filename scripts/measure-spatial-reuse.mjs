// Ten sam operator obu wersji, przemiennie przed/po. Mierzy tylko przebudowę siatki,
// nie czas symulacji ani klatek. Liczy tożsamości rzeczywiście zwróconych buforów.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { writeFile } from 'node:fs/promises';
import { performance } from 'node:perf_hooks';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { makeBattle } from './battle-fixture.ts';

const arg = (key, fallback) => process.argv.find(a => a.startsWith(`--${key}=`))?.slice(key.length + 3) ?? fallback;
const before = resolve(arg('before', 'test-results/technical-20261022/baseline')), after = resolve(arg('after', '.'));
const load = (root, path) => import(pathToFileURL(resolve(root, path)).href);
const [map, build, sim, units, world, player, terrain, buildings] = await Promise.all([
  'sim/mapgen', 'sim/build', 'sim/sim', 'sim/units', 'sim/world', 'sim/player', 'content/terrain', 'content/buildings',
].map(path => load(before, `src/${path}.ts`)));
const fixture = makeBattle({ ...map, ...build, ...sim, ...units, world, ...player, ...terrain, ...buildings }, 240, 1201, { towns: 8 });
const fixtureSha256 = createHash('sha256').update(JSON.stringify(fixture)).digest('hex');
const { w, h } = fixture.map, count = 2000;
const versions = { before: await load(before, 'src/sim/spatial.ts'), after: await load(after, 'src/sim/spatial.ts') };

function run(api, allocations = false) {
  let grid, allocatedBytes = 0, allocatedBuffers = 0;
  const seen = allocations ? new WeakSet() : null;
  const at = performance.now();
  for (let i = 0; i < count; i++) {
    grid = api.unitGrid(fixture.units, w, h, i % 2 ? 0 : .5, grid);
    if (seen) for (const buffer of [grid.head.buffer, grid.next.buffer]) if (!seen.has(buffer)) {
      seen.add(buffer); allocatedBytes += buffer.byteLength; allocatedBuffers++;
    }
  }
  const ms = performance.now() - at;
  const hash = createHash('sha256').update(new Uint8Array(grid.head.buffer)).update(new Uint8Array(grid.next.buffer)).digest('hex');
  const candidates = [];
  for (const [x, y, r] of [[12, 40, 1], [50, 50, 5], [75, 60, 15], [0, 0, 200]]) {
    const n = api.query(grid, fixture.units, x, y, r);
    candidates.push(Array.from(api.nearOut().subarray(0, n)));
  }
  return { ms, allocatedBytes, allocatedBuffers, gridSha256: hash, candidates };
}

// Rozgrzewka obu modułów. Zliczanie alokacji jest poza pomiarem czasu.
for (const api of Object.values(versions)) run(api);
const allocation = Object.fromEntries(Object.entries(versions).map(([name, api]) => [name, run(api, true)]));
assert.equal(allocation.before.gridSha256, allocation.after.gridSha256);
assert.deepEqual(allocation.before.candidates, allocation.after.candidates);
const times = { before: [], after: [] };
for (let repeat = 0; repeat < 7; repeat++) for (const name of repeat % 2 ? ['after', 'before'] : ['before', 'after']) times[name].push(run(versions[name]).ms);
const result = { before, after, fixtureSha256, map: { w, h }, units: fixture.units.length, rebuilds: count, repeats: 7,
  allocation, times, medians: Object.fromEntries(Object.entries(times).map(([name, values]) => [name, [...values].sort((a, b) => a - b)[3]])) };
console.log(JSON.stringify(result));
await writeFile(arg('json', 'test-results/technical-20261022/spatial-reuse.json'), JSON.stringify(result, null, 2), { flag: 'wx' });
