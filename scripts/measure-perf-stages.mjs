// Ten sam operator i scenariusz dla jawnie wskazanego checkoutu/bazy. Bez serwera,
// pomiar kosztów CPU; miary transportu i klatek są w odrębnych narzędziach.
import { performance } from 'node:perf_hooks';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { makeBattle } from './battle-fixture.ts';

const arg = (key, fallback) => process.argv.find(a => a.startsWith(`--${key}=`))?.slice(key.length + 3) ?? fallback;
const root = resolve(arg('root', '.')), load = p => import(pathToFileURL(resolve(root, p)).href);
const sim = await load('src/sim/sim.ts'), world = await load('src/sim/world.ts');
const map = await load('src/sim/mapgen.ts'), build = await load('src/sim/build.ts');
const units = await load('src/sim/units.ts'), player = await load('src/sim/player.ts');
const view = await load('server/view.ts'), motion = await load('server/motion.ts');
const mods = { ...map, ...build, ...sim, ...units, world, ...player, ...(await load('src/content/terrain.ts')), ...(await load('src/content/buildings.ts')) };
export const distribution = values => {
  const xs = [...values].sort((a, b) => a - b), at = p => xs[Math.min(xs.length - 1, Math.floor(xs.length * p))] ?? 0;
  return { n: xs.length, median: at(.5), p95: at(.95), p99: at(.99), max: xs.at(-1) ?? 0, mean: xs.reduce((a, b) => a + b, 0) / Math.max(1, xs.length) };
};
const rows = [];
for (let repeat = 0; repeat < Number(arg('repeats', '3')); repeat++) for (const scenario of ['start', 'battle-120', 'battle-240']) {
  const state = scenario === 'start' ? map.createWorld(1201, .85, { names: ['A', 'B'], aiCount: 5 }) : makeBattle(mods, Number(scenario.split('-')[1]), 1201, { towns: 8 });
  sim.prime(state);
  const memory = state.multiplayer.humans.map(() => view.newKnowledge(state)), previous = [];
  const times = Object.fromEntries(['tick', 'project', 'delta', 'stringify', 'motion'].map(k => [k, []]));
  const context = { offers: [], nextOffer: 1 };
  const measure = (key, f, warm) => { const at = performance.now(), result = f(); if (!warm) times[key].push(performance.now() - at); return result; };
  for (let i = 0; i < 650; i++) {
    const warm = i < 50;
    measure('tick', () => sim.tick(state), warm); world.fxQueue.length = 0;
    if (i % 2 === 0) for (const [j, actor] of state.multiplayer.humans.entries()) {
      const next = measure('project', () => view.project(state, actor, memory[j], context), warm);
      const patch = measure('delta', () => previous[j] ? view.delta(previous[j], next) : next, warm);
      measure('stringify', () => JSON.stringify(patch), warm); previous[j] = next;
      measure('motion', () => motion.packOwned(motion.ownedSamples(state, actor, new Map(), 1)), warm);
    }
  }
  const row = { scenario, repeat, entities: { units: state.units.length, buildings: state.buildings.length, settlements: state.settlements.length, sites: state.sites.length }, stages: Object.fromEntries(Object.entries(times).map(([key, xs]) => [key, distribution(xs)])), stateSha256: createHash('sha256').update(JSON.stringify(state)).digest('hex') };
  rows.push(row); console.log(JSON.stringify(row));
}
await writeFile(arg('json', 'test-results/perf-01/stages.json'), JSON.stringify({ root, seed: 1201, warmupTicks: 50, measuredTicks: 600, rows }, null, 2), { flag: 'wx' });
