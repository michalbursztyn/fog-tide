// Koszt hodowli wierzchowców (sim/herds) przy dużej liczbie Stajni, stad i transportów.
// Ta sama późna wojna z measure:perf:stages (makeBattle, 120 jednostek na stronę, po 8 osad), w dwóch wariantach
// na bieżącym kodzie: bez stad oraz z pełnymi wybiegami we wszystkich osadach, rozrodem, Dworami Stadniny,
// stadami w drodze i odłowem na pastwiskach. Mierzy krok symulacji, projekcję, deltę i JSON dla obu graczy
// oraz sam herdsTick. Porównanie z bazą bez hodowli: measure:perf:stages -- --root=<baza>.
// Użycie: node --import tsx scripts/measure-herds.mjs --json=test-results/mounts/perf-herds.json [--repeats=3]
import { performance } from 'node:perf_hooks';
import { writeFile, mkdir } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { makeBattle } from './battle-fixture.ts';
import * as map from '../src/sim/mapgen.ts';
import * as build from '../src/sim/build.ts';
import * as sim from '../src/sim/sim.ts';
import * as units from '../src/sim/units.ts';
import * as world from '../src/sim/world.ts';
import * as player from '../src/sim/player.ts';
import * as view from '../server/view.ts';
import { T } from '../src/content/terrain.ts';
import { BUILDINGS } from '../src/content/buildings.ts';
import { herdsTick } from '../src/sim/herds.ts';
import { settle } from '../src/sim/wildlife/common.ts';

const arg = (key, fallback) => process.argv.find((a) => a.startsWith(`--${key}=`))?.slice(key.length + 3) ?? fallback;
const mods = { ...map, ...build, ...sim, ...units, world, ...player, T, BUILDINGS };
const distribution = (values) => {
  const xs = [...values].sort((a, b) => a - b), at = (p) => xs[Math.min(xs.length - 1, Math.floor(xs.length * p))] ?? 0;
  return { n: xs.length, median: at(0.5), p95: at(0.95), p99: at(0.99), max: xs.at(-1) ?? 0, mean: xs.reduce((a, b) => a + b, 0) / Math.max(1, xs.length) };
};

/** pełna hodowla w każdej osadzie obu stron, stada w drodze i odłów na pastwiskach */
function addHerds(s) {
  s.flags.mounts = 1;
  s.flags.wildlife = 1;
  const free = (x, y) => world.inMap(s, x, y) && world.passable(s, x, y) && !world.buildingAt(s, x, y);
  let stables = 0, drives = 0, pastures = 0;
  for (const st of s.settlements) {
    const bar = s.buildings.find((b) => b.settlementId === st.id && b.type === 'barracks');
    if (!bar) continue;
    const spot = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1]].map(([dx, dy]) => [bar.x + dx, bar.y + dy]).find(([x, y]) => free(x, y));
    if (!spot) continue;
    st.spec = stables % 2 ? 'stud' : st.spec;
    const tier = st.spec === 'stud' ? (st.level >= 3 ? 3 : 2) : 1;
    const b = build.makeBuilding(s, 'stables', st.faction, st.id, spot[0], spot[1], 1);
    b.tier = tier;
    b.pen = { ready: [2, 4, 6][tier - 1], prep: tier > 1 ? [s.time + 30] : [], young: tier > 1 ? [s.time + 50] : [] };
    s.buildings.push(b);
    stables++;
  }
  world.rebuildIndex(s);
  const stableList = s.buildings.filter((b) => b.type === 'stables');
  for (const f of s.multiplayer.humans) {
    const mine = stableList.filter((b) => b.faction === f);
    for (let k = 0; k < 6; k++) {
      const to = mine[k % mine.length];
      const x = Math.max(3, Math.min(s.map.w - 4, to.x + (k % 2 ? 14 : -14))), y = Math.max(3, Math.min(s.map.h - 4, to.y + (k % 3) * 4 - 4));
      const u = build.spawnUnit(s, 'herd_drive', f, x + 0.5, y + 0.5);
      u.herd = 2;
      units.orderUnit(s, u, { kind: 'move', x: to.x, y: to.y + 1 });
      (s.deliveries ??= []).push({ id: world.newId(s), customer: f, supplier: f, cargo: 'mounts', origin: 'stud', stableId: to.id, settlementId: to.settlementId, amount: 2, unitId: u.id, status: 'travelling', startedAt: s.time, at: [u.x, u.y] });
      drives++;
    }
    for (let k = 0; k < 2; k++) {
      const home = mine[k];
      const px = Math.max(4, Math.min(s.map.w - 5, home.x + (f === 0 ? 9 : -9))), py = Math.max(4, Math.min(s.map.h - 5, home.y + k * 3));
      const site = { id: world.newId(s), type: 'pasture', x: px, y: py, visited: false, data: { ls: 0, n: 4 }, hp: 0, hold: { f, held: true, p: 1, by: -1, quiet: false } };
      s.sites.push(site);
      for (const [dx, dy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) settle(s, site, 'palehorn', px + dx + 0.5, py + dy + 0.5, 'graze');
      s.factions[f].flags[`herdOrder.${site.id}`] = home.id;
      pastures++;
    }
  }
  world.rebuildIndex(s);
  sim.prime(s);
  return { stables, drives, pastures };
}

const rows = [];
for (let repeat = 0; repeat < Number(arg('repeats', '3')); repeat++) for (const variant of ['bez-stad', 'pelna-hodowla']) {
  const state = makeBattle(mods, 120, 1201, { towns: 8 });
  const load = variant === 'pelna-hodowla' ? addHerds(state) : { stables: 0, drives: 0, pastures: 0 };
  const memory = state.multiplayer.humans.map(() => view.newKnowledge(state)), previous = [];
  const times = Object.fromEntries(['tick', 'herds', 'project', 'delta', 'stringify'].map((k) => [k, []]));
  const context = { offers: [], nextOffer: 1 };
  const measure = (key, f, warm) => { const at = performance.now(), result = f(); if (!warm) times[key].push(performance.now() - at); return result; };
  for (let i = 0; i < 650; i++) {
    const warm = i < 50;
    measure('tick', () => sim.tick(state), warm);
    world.fxQueue.length = 0;
    if (i % 10 === 0) measure('herds', () => herdsTick(state), warm);
    if (i % 2 === 0) for (const [j, actor] of state.multiplayer.humans.entries()) {
      const next = measure('project', () => view.project(state, actor, memory[j], context), warm);
      const patch = measure('delta', () => (previous[j] ? view.delta(previous[j], next) : next), warm);
      measure('stringify', () => JSON.stringify(patch), warm);
      previous[j] = next;
    }
  }
  const herd = state.buildings.filter((b) => b.pen).reduce((n, b) => n + b.pen.ready + b.pen.prep.length + b.pen.young.length, 0);
  const row = { variant, repeat, load, after: { animals: herd, drives: state.units.filter((u) => u.type === 'herd_drive' && u.hp > 0).length, units: state.units.length, buildings: state.buildings.length }, stages: Object.fromEntries(Object.entries(times).map(([k, xs]) => [k, distribution(xs)])) };
  rows.push(row);
  console.log(JSON.stringify({ variant, repeat, load, tick: row.stages.tick.median.toFixed(3), herds: row.stages.herds.median.toFixed(3), project: row.stages.project.median.toFixed(3) }));
}
const out = resolve(arg('json', 'test-results/mounts/perf-herds.json'));
await mkdir(dirname(out), { recursive: true });
await writeFile(out, JSON.stringify({ seed: 1201, warmupTicks: 50, measuredTicks: 600, rows }, null, 2));
