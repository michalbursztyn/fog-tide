// CPU/operator comparison, not an Internet or FPS test. Never changes the input save.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { createHash } from 'node:crypto';
import { createWorld } from '../src/sim/mapgen';
import { migrate } from '../src/sim/save';
import { prime } from '../src/sim/sim';
import { spawnUnit } from '../src/sim/build';
import { applyAction, type ActionContext } from '../server/actions';
import { advanceArmyOrders, applyReadyArmyOrders, armyPlanningStats, hasArmyWork, withDeferredArmyOrders } from '../src/sim/army-orders';
import { localMovePlans } from '../src/net/trajectory';
import { newKnowledge, project } from '../server/view';
import { derived, fxQueue, rebuildIndex } from '../src/sim/world';
import { TERRAIN } from '../src/content/terrain';
import type { GameState } from '../src/sim/types';

const argument = (name: string, fallback = '') => process.argv.find(a => a.startsWith(`--${name}=`))?.slice(name.length + 3) ?? fallback;
const stateFile = argument('state'), size = Number(argument('size', '0')), rounds = Number(argument('rounds', '3'));
if (!Number.isSafeInteger(size) || size < 0 || size > 600 || !Number.isSafeInteger(rounds) || rounds < 1 || rounds > 20) throw Error('size: 0–600, rounds: 1–20.');
const out = resolve(argument('out', `test-results/army-orders-${new Date().toISOString().replace(/[:.]/g, '-')}.json`));
const input = stateFile ? readFileSync(resolve(stateFile)) : null;
const context = (): ActionContext => ({ offers: [], nextOffer: 1 });
function fixture(): GameState {
  const data = input ? JSON.parse(input.toString('utf8')) : null;
  const state = data ? migrate(data.lobby?.state ?? data) : createWorld(9031, .85, { names: ['A', 'B'], aiCount: 0 });
  state.outcome = null;
  if (state.multiplayer) for (const player of Object.values(state.multiplayer.players)) player.outcome = null;
  prime(state);
  const own = state.units.filter(u => u.faction === 0 && u.hp > 0), count = size || (input ? own.length : 125);
  if (own.length > count) state.units = state.units.filter(u => u.faction !== 0 || own.indexOf(u) < count);
  const cells: number[] = [];
  for (let i = 0; i < state.map.terrain.length; i++) if (TERRAIN[state.map.terrain[i]].passable && derived(state).wallOwner[i] < 0) cells.push(i);
  for (let i = own.length; i < count; i++) {
    const cell = input && own.length ? Math.floor(own[i % own.length].y) * state.map.w + Math.floor(own[i % own.length].x) : cells[(i * 71) % cells.length];
    spawnUnit(state, ['warden', 'slinger', 'herbalist', 'catapult'][i % 4], 0, cell % state.map.w + .5, Math.floor(cell / state.map.w) + .5);
  }
  rebuildIndex(state); fxQueue.length = 0;
  return state;
}
const legacy = fixture(), planned = fixture(), ids = legacy.units.filter(u => u.faction === 0 && u.hp > 0).map(u => u.id);
const targets = [[46, 95], [95, 25], [25, 15], [46, 39], [38, 99], [95, 95], [4, 4], [55, 55], [40, 8]];
const rows = [];
for (let round = 0; round < rounds; round++) for (const [rawX, rawY] of targets) {
  const x = Math.min(rawX, legacy.map.w - 1), y = Math.min(rawY, legacy.map.h - 1);
  const command = { kind: 'move', units: ids, x, y };
  let start = performance.now(); applyAction(legacy, 0, command, context()); const eagerMs = performance.now() - start;
  const previousNodes = armyPlanningStats(planned).nodes;
  start = performance.now(); withDeferredArmyOrders(planned, () => applyAction(planned, 0, command, context())); const acceptMs = performance.now() - start;
  const slices = [];
  while (hasArmyWork(planned)) {
    start = performance.now(); advanceArmyOrders(planned, 256); slices.push(performance.now() - start);
  }
  start = performance.now(); applyReadyArmyOrders(planned); const applyMs = performance.now() - start;
  const stats = armyPlanningStats(planned);
  if (stats.pending) throw Error('Planner pozostawił nieukończony rozkaz.');
  rows.push({ round, target: [x, y], eagerMs, acceptMs, planCpuMs: slices.reduce((sum, value) => sum + value, 0),
    maxQuantumMs: Math.max(...slices), applyMs, nodes: stats.nodes - previousNodes,
    legacySteps: legacy.units.filter(u => ids.includes(u.id)).reduce((sum, u) => sum + u.path.length, 0),
    plannedSteps: planned.units.filter(u => ids.includes(u.id)).reduce((sum, u) => sum + u.path.length, 0) });
}
const view = project(planned, 0, newKnowledge(planned), context());
const origins = new Map(view.units.filter(u => u.faction === 0).map(u => [u.id, { x: u.x, y: u.y }]));
const preview = targets.map(([x, y]) => { const at = performance.now(); const plans = localMovePlans(view, ids, origins, Math.min(x, view.map.w - 1), Math.min(y, view.map.h - 1), 1); return { ms: performance.now() - at, units: plans.size }; });
const result = { scope: 'CPU only: current synchronous reference vs deferred shared corridors, fixed untouched start positions; no live simulation, WAN or browser FPS',
  inputSha256: input ? createHash('sha256').update(input).digest('hex') : null, synthetic: !input,
  map: [planned.map.w, planned.map.h], buildings: planned.buildings.length, worldUnits: planned.units.length, selectedUnits: ids.length,
  rounds, warmupRound: rounds > 1 ? 0 : null, rows, preview };
mkdirSync(dirname(out), { recursive: true }); writeFileSync(out, JSON.stringify(result, null, 2));
const steady = rows.filter(row => rounds === 1 || row.round > 0);
const worst = (key: 'eagerMs' | 'acceptMs' | 'planCpuMs' | 'maxQuantumMs') => Math.max(...steady.map(row => row[key]));
console.log(JSON.stringify({ out, selectedUnits: ids.length, worldUnits: planned.units.length, buildings: planned.buildings.length,
  worst: { eagerMs: worst('eagerMs'), acceptMs: worst('acceptMs'), planCpuMs: worst('planCpuMs'), maxQuantumMs: worst('maxQuantumMs') } }));
