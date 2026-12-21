// Inwentarz możliwości i ograniczone starcia kontrolne. Nie estymuje win rate ludzi.
// npm run audit:factions -- --baseline=test-results/factions-baseline
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { FACTIONS } from '../src/content/factions';
import { BUILDINGS, BUILD_MENU } from '../src/content/buildings';
import { DISCOVERIES } from '../src/content/discoveries';
import { SPEC_LIST } from '../src/content/specs';
import { RITUALS } from '../src/content/rituals';
import { UNITS } from '../src/content/units';
import { T } from '../src/content/terrain';
import { createWorld } from '../src/sim/mapgen';
import { createSettlement, spawnUnit } from '../src/sim/build';
import { prime, tick } from '../src/sim/sim';
import { orderUnit } from '../src/sim/units';
import { fxQueue } from '../src/sim/world';

const arg = (key: string, fallback: string) => process.argv.find((a) => a.startsWith(`--${key}=`))?.slice(key.length + 3) ?? fallback;
type Backend = { UNITS: typeof UNITS; FACTIONS: typeof FACTIONS; DISCOVERIES: typeof DISCOVERIES; createWorld: typeof createWorld; createSettlement: typeof createSettlement; spawnUnit: typeof spawnUnit; prime: typeof prime; tick: typeof tick; orderUnit: typeof orderUnit; fxQueue: typeof fxQueue };
const current: Backend = { UNITS, FACTIONS, DISCOVERIES, createWorld, createSettlement, spawnUnit, prime, tick, orderUnit, fxQueue };
const backends: Record<string, Backend> = { after: current };
const baseline = arg('baseline', '');
if (baseline) {
  const load = (file: string) => import(pathToFileURL(resolve(baseline, 'src', file + '.ts')).href);
  const [u, f, d, m, b, s, c, w] = await Promise.all(['content/units', 'content/factions', 'content/discoveries', 'sim/mapgen', 'sim/build', 'sim/sim', 'sim/units', 'sim/world'].map(load));
  backends.before = { ...u, ...f, ...d, ...m, ...b, ...s, ...c, ...w };
}

function inventory(b: Backend) {
  return ['kin', 'spore', 'glass'].map((id) => {
    const f = b.FACTIONS[id], definitions = f.trainable.map((type) => b.UNITS[type]);
    const research = Object.values(b.DISCOVERIES).filter((d) => !d.relic && (!d.cultures || d.cultures.includes(id)));
    return {
      culture: id, name: f.name, units: definitions.map((u) => ({ id: u.id, name: u.name, tags: u.tags, requires: u.requires ?? null, minLevel: u.minLevel ?? 1, cost: u.cost, pop: u.pop })),
      totalUnits: definitions.length, regularMilitary: definitions.filter((u) => !u.hero && !u.canFound && u.dmg > 0).length,
      nonCombatSupport: definitions.filter((u) => !u.hero && !u.canFound && u.dmg === 0).length,
      heroes: definitions.filter((u) => u.hero).length, settlers: definitions.filter((u) => u.canFound).length,
      discoveries: research.map((d) => d.id), exclusiveDiscoveries: research.filter((d) => d.cultures).map((d) => d.id),
      regularDiscoveries: research.filter((d) => !d.hidden).length, hiddenResearch: research.filter((d) => d.hidden).length,
      rituals: Object.values(RITUALS).filter((r) => !r.cultures || r.cultures.includes(id)).map((r) => r.id),
      mods: f.mods,
    };
  });
}

const scenarios = [
  { label: 'roj-przeciw-konnicy', cultures: ['spore', 'kin'], a: ['sporeling', 'sporeling', 'sporeling'], b: ['rider', 'rider', 'rider'] },
  { label: 'cierniarze-przeciw-konnicy', cultures: ['spore', 'kin'], a: ['rootguard', 'rootguard', 'rootguard'], b: ['rider', 'rider', 'rider'] },
  { label: 'cierniarze-przeciw-kolosom', cultures: ['spore', 'glass'], a: ['rootguard', 'rootguard', 'rootguard'], b: ['colossus', 'colossus', 'colossus'] },
  { label: 'lustrzaki-przeciw-taranowi', cultures: ['glass', 'kin'], a: ['mirror', 'mirror', 'mirror'], b: ['ram'] },
  { label: 'lustrzaki-przeciw-eskorcie', cultures: ['glass', 'kin'], a: ['mirror', 'mirror', 'mirror'], b: ['ram', 'warden', 'warden', 'warden'] },
];
function duel(b: Backend, scenario: typeof scenarios[number], seed: number, swap: boolean) {
  const s = b.createWorld(seed, 0.85, { names: ['A', 'B'], aiCount: 0, legacyCultures: scenario.cultures });
  s.map.terrain.fill(T.MEADOW); s.map.elev.fill(0.8); s.map.silt.fill(0); s.map.creep.fill(-1);
  s.units = []; s.buildings = []; s.settlements = []; s.sites = []; s.events = [];
  Object.assign(s.flags, { nextCalm: 1e9, nextGlassRain: 1e9, nextCaravan: 1e9, nextEclipse: 1e9, caravanNext: 1e9, shellbackNext: 1e9 });
  b.createSettlement(s, 0, 20, 20, true); b.createSettlement(s, 4, 90, 20, true); b.prime(s);
  const armies = [scenario.a, scenario.b].map((types, side) => types.map((type, i) => b.spawnUnit(s, type, side ? 4 : 0, (side !== Number(swap) ? 66 : 60) + (i % 2) * 0.8, 40.5 + Math.floor(i / 2) * 0.9)));
  for (const [side, army] of armies.entries()) for (const u of army) b.orderUnit(s, u, { kind: 'amove', x: side !== Number(swap) ? 58 : 68, y: 41 });
  let win: number | null = null;
  for (let i = 0; i < 900; i++) {
    b.tick(s); b.fxQueue.length = 0;
    const alive = armies.map((a) => a.filter((u) => u.hp > 0));
    if (!alive[0].length || !alive[1].length) { win = alive[0].length ? 0 : alive[1].length ? 1 : -1; break; }
  }
  const price = (types: string[]) => types.reduce((n, id) => n + (b.UNITS[id].cost.food ?? 0) + (b.UNITS[id].cost.mat ?? 0) + 2 * (b.UNITS[id].cost.ess ?? 0), 0);
  return { seed, swap, winner: win, seconds: s.time, survivors: armies.map((army) => army.filter((u) => u.hp > 0).length), remainingHP: armies.map((army) => Number(army.reduce((n, u) => n + Math.max(0, u.hp), 0).toFixed(2))), weightedCost: [price(scenario.a), price(scenario.b)] };
}

const result = {
  date: '2026-10-11', baselineCommit: 'b6bbb7f61975846bfa0fcc197befa92a571b0a71',
  method: 'Kontrolna sucha łąka, bez AI, bohaterów, odkryć bojowych i leczenia terytorialnego; dwa ziarna i obie strony. Koszt diagnostyczny = food + mat + 2*ess, nie kurs gospodarki. Wyniki nie są win rate pełnych partii.',
  buildings: { types: Object.keys(BUILDINGS).length, playerBuildable: BUILD_MENU.length, ids: BUILD_MENU, settlementLevels: 3, specializations: SPEC_LIST.map((s) => s.id) },
  inventories: Object.fromEntries(Object.entries(backends).map(([name, b]) => [name, inventory(b)])),
  skirmishes: Object.entries(backends).flatMap(([version, b]) => scenarios.filter((sc) => [...sc.a, ...sc.b].every((id) => b.UNITS[id])).map((sc) => ({ version, scenario: sc.label, runs: [77, 4242].flatMap((seed) => [false, true].map((swap) => duel(b, sc, seed, swap))) }))),
};
const out = resolve(arg('out', 'test-results/frakcje/audit.json'));
await mkdir(resolve(out, '..'), { recursive: true }); await writeFile(out, JSON.stringify(result, null, 2) + '\n');
console.log(JSON.stringify({ out, inventories: Object.fromEntries(Object.entries(result.inventories).map(([name, rows]) => [name, rows.map((r) => ({ culture: r.culture, units: r.totalUnits, military: r.regularMilitary, support: r.nonCombatSupport, discoveries: r.regularDiscoveries, exclusive: r.exclusiveDiscoveries.length }))])), skirmishes: result.skirmishes.map((r) => ({ version: r.version, scenario: r.scenario, winsA: r.runs.filter((x) => x.winner === 0).length, winsB: r.runs.filter((x) => x.winner === 1).length, seconds: r.runs.map((x) => x.seconds) })) }, null, 2));
