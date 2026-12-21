// Izolowany pomiar: pamięć zapytania nie może utrzymywać porzuconego świata.
// node --jitless --expose-gc --import tsx scripts/measure-region-cache-lifecycle.mjs [--root=...] [--json=...]
// --jitless usuwa tymczasowe korzenie stosu kompilatora z próby GC; to nie pomiar czasu.
import { writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { setImmediate } from 'node:timers/promises';

if (typeof global.gc !== 'function') throw Error('Uruchom z --expose-gc.');
const arg = key => process.argv.find(a => a.startsWith(`--${key}=`))?.slice(key.length + 3);
const root = resolve(arg('root') ?? '.');
const { createWorld } = await import(pathToFileURL(resolve(root, 'src/sim/mapgen.ts')).href);
const { regions } = await import(pathToFileURL(resolve(root, 'src/sim/regions.ts')).href);

function abandonedWorld(seed) {
  const state = createWorld(seed, .85, { names: ['A', 'B'], aiCount: 0 });
  const components = regions(state, 0, false);
  return { state: new WeakRef(state), terrain: new WeakRef(state.map.terrain), components: new WeakRef(components) };
}

const trials = [];
for (let i = 0; i < 3; i++) {
  const refs = abandonedWorld(777 + i);
  // WeakRef utrzymuje obiekt do końca bieżącego zadania JS. GC musi nastąpić w kolejnym.
  for (let attempt = 0; attempt < 8; attempt++) { await setImmediate(); global.gc(); }
  trials.push({ worldCollected: !refs.state.deref(), terrainCollected: !refs.terrain.deref(), componentsCollected: !refs.components.deref() });
}
const result = { root, trials };
console.log(JSON.stringify(result));
if (arg('json')) await writeFile(arg('json'), JSON.stringify(result, null, 2), { flag: 'wx' });
