// Kontrolowany rozwój od jednej osady, z płatną rozbudową, Poborem i narzuconymi stratami.
// Pełna pętla tick(.1), lecz uproszczona mapa i operator: to nie jest mecz ani model gracza.
// Operator 2 (etap 1a): ta sama strategia dla każdej wersji. Zakłady rosną proporcjonalnie do mieszkań
// (Pola 1/4, Wyręby 1/6, Skraplacze 1/12 miejsc), a gdy zakładu nie da się postawić, operator rozbudowuje
// istniejący, jeśli badana wersja ma taką regułę (sim/works). W bazie bez niej ten krok nic nie robi.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import type { GameState, Res, Settlement } from '../src/sim/types';

const arg = (name: string, fallback: string) => process.argv.find(a => a.startsWith(`--${name}=`))?.slice(name.length + 3) ?? fallback;
const root = resolve(arg('root', '.'));
const label = arg('label', 'baseline');
const minutes = Number(arg('minutes', '120'));
const seeds = arg('seeds', '777,4242,12345').split(',').map(Number);
assert.match(label, /^[a-z0-9-]+$/);
assert.ok(Number.isInteger(minutes) && minutes >= 1 && minutes <= 180);
assert.ok(seeds.length > 0 && seeds.length <= 10 && seeds.every(Number.isSafeInteger));
const out = resolve('test-results/economy-development', label);
assert.ok(!existsSync(resolve(out, 'results.json')), 'Użyj nowej etykiety; istniejącego pomiaru nie nadpisujemy.');
mkdirSync(out, { recursive: true });

// --root pozwala uruchomić dokładnie ten sam operator na wskazanej bazie i nowej wersji.
const load = <T>(p: string): Promise<T> => import(pathToFileURL(resolve(root, p)).href);
const build = await load<typeof import('../src/sim/build')>('src/sim/build.ts');
const commands = await load<typeof import('../src/sim/commands')>('src/sim/commands.ts');
const { createWorld } = await load<typeof import('../src/sim/mapgen')>('src/sim/mapgen.ts');
const { prime, tick } = await load<typeof import('../src/sim/sim')>('src/sim/sim.ts');
const { T } = await load<typeof import('../src/content/terrain')>('src/content/terrain.ts');
const { UNITS } = await load<typeof import('../src/content/units')>('src/content/units.ts');
const { BUILDINGS } = await load<typeof import('../src/content/buildings')>('src/content/buildings.ts');
const { OBJECTIVES } = await load<typeof import('../src/content/objectives')>('src/content/objectives.ts');
const { derived, fxQueue, housing, rebuildIndex } = await load<typeof import('../src/sim/world')>('src/sim/world.ts');
const { authority, isBeyondAuthority } = await load<typeof import('../src/sim/realm')>('src/sim/realm.ts');
const { commandBreakdown, commandCap, storageCap } = await load<typeof import('../src/sim/specs')>('src/sim/specs.ts');
const { runPlan } = await load<typeof import('../src/sim/recruit')>('src/sim/recruit.ts');
const { damage } = await load<typeof import('../src/sim/units')>('src/sim/units.ts');
const { reserveFor } = await load<typeof import('../src/sim/recruit')>('src/sim/recruit.ts');
// Wersja bez zakładów (np. f472321) nie ma tego modułu: operator po prostu nie może rozbudowywać zakładów.
const works = await load<typeof import('../src/sim/works')>('src/sim/works.ts').catch(() => null);
const { Rng } = await load<typeof import('../src/sim/rng')>('src/sim/rng.ts');
const keys = ['food', 'mat', 'ess'] as const;
const zero = (): Res => ({ food: 0, mat: 0, ess: 0 });
const add = (to: Res, from: Partial<Res>) => { for (const k of keys) to[k] += from[k] ?? 0; };
const rounded = (n: number) => Math.round(n * 100) / 100;
const resRound = (r: Res): Res => Object.fromEntries(keys.map(k => [k, rounded(r[k])])) as Res;
type Mode = 'peace' | 'recruit' | 'raids';
type Shape = 'compact' | 'wide';
const points = Array.from({ length: 8 }, (_, i) => [12 + i % 4 * 14, 12 + Math.floor(i / 4) * 14] as const);

function fixture(seed: number): GameState {
  const s = createWorld(seed, 1, { names: ['Badany', 'Bierny'], aiCount: 0 }, { size: { w: 80, h: 64 } });
  s.settlements = []; s.buildings = []; s.units = []; s.sites = []; s.events = []; s.log = [];
  s.chronicle = { samples: [], events: [] };
  s.flags = { realm: 1, difficulty: 1, retiredCaravans: s.flags.retiredCaravans ?? 0, preciseTicks: s.flags.preciseTicks ?? 0, works: s.flags.works ?? 0,
    nextCalm: 1e9, nextGlassRain: 1e9, nextEclipse: 1e9, nextCaravan: 1e9, caravanNext: 1e9, shellbackNext: 1e9, pilgrimsAt: -1 };
  s.map.terrain.fill(T.MEADOW); s.map.elev.fill(.9); s.map.owner.fill(-1);
  s.map.creep.fill(-1); s.map.cut.fill(0); s.map.silt.fill(0); s.map.habitat?.fill(0);
  s.tide.level = .1; s.tide.calmUntil = 1e9; s.tide.flavors.fill('common');
  const rng = new Rng(seed);
  for (const [x, y] of points) for (let dy = -4; dy <= -2; dy++) for (let dx = -3; dx <= 3; dx++) {
    s.map.terrain[(y + dy) * s.map.w + x + dx] = rng.next() < .35 ? T.HILLS : T.FOREST;
  }
  for (const f of s.factions) { f.ai = null; f.res = { food: 70, mat: 60, ess: 0 }; }
  const st = build.createSettlement(s, 0, points[0][0], points[0][1], true);
  build.createSettlement(s, 4, 70, 55, true);
  s.buildings.push(build.makeBuilding(s, 'farm', 0, st.id, st.x, st.y + 2, 1),
    build.makeBuilding(s, 'lumber', 0, st.id, st.x, st.y - 2, 1));
  for (const [i, type] of ['warden', 'warden', 'scout'].entries()) build.spawnUnit(s, type, 0, st.x + i, st.y + 1);
  rebuildIndex(s); prime(s); fxQueue.length = 0;
  return s;
}

interface Counters {
  actions: number; built: number; upgrades: number; workUpgrades: number; founded: number; recruited: number;
  lostUnits: number; lostBuildings: number; newMilitary: Record<string, number>;
  paidBuildings: Res; paidDevelopment: Res; paidWorks: Res; paidSettlers: Res; paidMilitary: Res;
  netFlow: Res; objectiveRewards: Res; discarded: Res; growthFood: number; shortageFood: number;
  starvingSeconds: number; armyFullSeconds: number; firstArmyFull: number | null; planStops: Record<string, number>;
  economySteps: number; offSecondEconomySteps: number;
  /** narzucone straty armii: ile sekund minęło do odbudowy liczebności sprzed straty (null: nie zdążyła przed kolejną) */
  rebuilds: { at: number; before: number; lost: number; seconds: number | null }[];
}

function place(s: GameState, st: Settlement, type: string): boolean {
  // Jawna walidacja i zwykły koszt; nie przypisujemy gotowych budynków podczas pomiaru.
  const tiles: [number, number][] = [];
  for (let dy = -7; dy <= 7; dy++) for (let dx = -7; dx <= 7; dx++) tiles.push([st.x + dx, st.y + dy]);
  tiles.sort((a, b) => Math.hypot(a[0] - st.x, a[1] - st.y) - Math.hypot(b[0] - st.x, b[1] - st.y));
  for (const [x, y] of tiles) {
    if (build.settlementForBuilding(s, 0, type, x, y)?.id !== st.id || build.placementError(s, 0, type, x, y)) continue;
    return !!build.placeBuilding(s, 0, type, x, y);
  }
  return false;
}

function operator(s: GameState, shape: Shape, mode: Mode, c: Counters): void {
  const mine = s.settlements.filter(st => st.faction === 0);
  const paid = (category: 'paidBuildings' | 'paidDevelopment' | 'paidWorks' | 'paidSettlers', action: () => boolean): boolean => {
    const before = { ...s.factions[0].res };
    if (!action()) return false;
    for (const k of keys) c[category][k] += before[k] - s.factions[0].res[k];
    c.actions++; return true;
  };
  const founder = s.units.find(u => u.faction === 0 && UNITS[u.type].canFound);
  if (founder && founder.order?.kind !== 'found' && points[mine.length]) {
    const [x, y] = points[mine.length];
    if (commands.cmdFound(s, founder, x, y) === null) { c.actions++; return; }
  }
  if (mode !== 'peace' && s.time >= 600 && !s.factions[0].plan) {
    assert.equal(commands.cmdPlan(s, { op: 'keep', unit: 'warden', delta: 300 }), null);
    c.actions++; return;
  }
  const construct = (st: Settlement, type: string) => {
    // brak miejsca na zakład: każde pole i tak zostałoby odrzucone, więc go nie przeszukujemy (ten sam wynik)
    if (works?.plotError(s, 0, st, type)) return false;
    if (!paid('paidBuildings', () => place(s, st, type))) return false;
    c.built++; return true;
  };
  // Najpierw minimum umożliwiające rozwój, następnie ekspansja i rozwój poziomów.
  for (const st of mine) for (const [type, target] of [['huts', 2], ['farm', 2], ['lumber', 1], ['condenser', 1], ['barracks', 1]] as const)
    if (build.buildingCount(s, st, type) < target && construct(st, type)) return;
  const target = shape === 'compact' ? 3 : 8;
  const settlersQueued = mine.some(st => st.queue.some(q => UNITS[q.unit].canFound));
  if (s.time >= 180 && mine.length < target && !founder && !settlersQueued) {
    for (const st of mine) if (st.pop >= 12 && paid('paidSettlers', () => build.enqueueTraining(s, st, 'settlers'))) return;
  }
  for (const [i, st] of mine.entries()) {
    const spec = i % 2 ? 'forge' : 'granary';
    if (!build.upgradeError(s, st, spec) && paid('paidDevelopment', () => build.upgradeSettlement(s, st, spec))) { c.upgrades++; return; }
  }
  for (const st of mine) {
    const huts = Math.min(build.buildingLimit(st, 'huts')!, 5 + 3 * ((st.level ?? 1) - 1));
    if (build.buildingCount(s, st, 'huts') < huts && construct(st, 'huts')) return;
    const cap = housing(s, st);
    // największy względny brak najpierw; przy remisie Pola, Wyręby, Skraplacze
    const goals = ([['farm', Math.ceil(cap / 4)], ['lumber', Math.ceil(cap / 6)], ['condenser', Math.ceil(cap / 12)]] as const)
      .map(([type, target], order) => ({ type, gap: (target - build.buildingCount(s, st, type)) / target, order }))
      .sort((a, b) => b.gap - a.gap || a.order - b.order);
    for (const g of goals) if (g.gap > 0 && construct(st, g.type)) return;
    // brak miejsca na zakład: rozbudowa istniejącego, w tej samej kolejności potrzeb
    if (!works) continue;
    const rank = new Map(goals.map((g, i) => [g.type as string, i]));
    const cands = works.worksIn(s, st).filter(b => rank.has(b.type) && !works.upgradeWorkError(s, b))
      .sort((a, b) => rank.get(a.type)! - rank.get(b.type)! || (a.tier ?? 1) - (b.tier ?? 1) || a.id - b.id);
    if (cands[0] && paid('paidWorks', () => works.upgradeWork(s, cands[0]))) { c.workUpgrades++; return; }
  }
}

function scenario(seed: number, shape: Shape, mode: Mode) {
  const s = fixture(seed), initial = { ...s.factions[0].res };
  const c: Counters = { actions: 0, built: 0, upgrades: 0, workUpgrades: 0, founded: 0, recruited: 0, lostUnits: 0, lostBuildings: 0, newMilitary: {},
    paidBuildings: zero(), paidDevelopment: zero(), paidWorks: zero(), paidSettlers: zero(), paidMilitary: zero(), netFlow: zero(), objectiveRewards: zero(), discarded: zero(),
    growthFood: 0, shortageFood: 0, starvingSeconds: 0, armyFullSeconds: 0, firstArmyFull: null, planStops: {}, economySteps: 0, offSecondEconomySteps: 0, rebuilds: [] };
  const army = () => s.units.filter(u => u.faction === 0 && UNITS[u.type].dmg > 0).length;
  const born = new Set(s.units.map(u => u.id));
  const snapshots: object[] = [];
  const checkpoints = new Set([30, 60, 120, minutes].filter(m => m <= minutes).map(m => m * 60));
  for (let second = 0; second < minutes * 60; second++) {
    if (second % 5 === 0) operator(s, shape, mode, c);
    // odbudowa po narzuconej stracie: pierwsza sekunda, w której armia znów ma liczebność sprzed straty
    const open = c.rebuilds.at(-1);
    if (open && open.seconds === null && army() >= open.before) open.seconds = second - open.at;
    if (mode === 'raids' && second >= 1200) {
      if (second % 180 === 0) {
        const living = s.units.filter(u => u.faction === 0 && UNITS[u.type].dmg > 0);
        const lost = Math.ceil(living.length * .25);
        c.rebuilds.push({ at: second, before: living.length, lost, seconds: null });
        for (const u of living.slice(0, lost)) { damage(s, null, 4, u, 1e6); c.lostUnits++; }
      }
      if (second % 300 === 0) {
        const b = s.buildings.find(b => b.faction === 0 && b.progress >= 1 && ['farm', 'lumber', 'condenser'].includes(b.type));
        if (b) { damage(s, null, 4, b, 1e6); c.lostBuildings++; }
      }
    }
    // Używamy rzeczywistej pętli. Obserwator nie podmienia gospodarki i nie rozdaje zasobów.
    for (let n = 0; n < 10; n++) {
      const before = { ...s.factions[0].res };
      const previousRates = derived(s).rates[0];
      const queues = new Set(s.settlements.flatMap(st => st.faction === 0 ? st.queue : []));
      const population = new Map(s.settlements.filter(st => st.faction === 0).map(st => [st.id, st.pop]));
      const objectives = new Set(s.multiplayer!.players[0].objectives);
      const towns = s.settlements.filter(st => st.faction === 0).length;
      tick(s); fxQueue.length = 0;
      c.founded += s.settlements.filter(st => st.faction === 0).length - towns;
      for (const u of s.units) if (!born.has(u.id)) {
        born.add(u.id);
        if (u.faction === 0 && !UNITS[u.type].canFound) { c.recruited++; c.newMilitary[u.type] = (c.newMilitary[u.type] ?? 0) + 1; }
      }
      // Obserwujemy rzeczywiste wywołania gospodarki, także ewentualne odchylenia zegara bazy.
      if (n === 9) assert.equal(s.time, second + 1, 'pętla musi przesuwać czas bez zatrzymania');
      if (derived(s).rates[0] === previousRates) continue;
      c.economySteps++; if (n !== 9) c.offSecondEconomySteps++;
      const rate = derived(s).rates[0]; add(c.netFlow, rate);
      const military = zero();
      let recruitedPop = 0;
      for (const st of s.settlements) if (st.faction === 0) for (const q of st.queue)
        if (!queues.has(q)) { add(military, UNITS[q.unit].cost); recruitedPop += UNITS[q.unit].pop; }
      add(c.paidMilitary, military);
      const after = s.factions[0].res;
      const rewards = zero();
      for (const id of s.multiplayer!.players[0].objectives) if (!objectives.has(id)) add(rewards, OBJECTIVES.find(o => o.id === id)!.reward);
      add(c.objectiveRewards, rewards);
      for (const k of ['food', 'mat'] as const) c.discarded[k] += Math.max(0, before[k] + rate[k] - storageCap(s, 0, k));
      const foodBeforeGrowth = Math.max(0, Math.min(before.food + rate.food, storageCap(s, 0, 'food')));
      const populationChange = s.settlements.filter(st => st.faction === 0).reduce((v, st) => v + st.pop - (population.get(st.id) ?? 3), recruitedPop);
      const growthFood = Math.max(0, populationChange) * 10;
      assert.ok(Math.abs(foodBeforeGrowth - military.food + rewards.food - after.food - growthFood) < 1e-6, `koszt wzrostu a populacja: ${shape}/${mode}/${second + 1}`);
      c.growthFood += growthFood;
      c.shortageFood += Math.max(0, -(before.food + rate.food));
      if (n === 9 && after.food <= 0) c.starvingSeconds++;
      const command = commandBreakdown(s, 0);
      if (n === 9 && command.army + command.queued + command.towers >= commandCap(s, 0)) c.armyFullSeconds++;
      if (n === 9 && mode !== 'peace' && c.firstArmyFull === null && command.army + command.towers >= commandCap(s, 0)) c.firstArmyFull = second + 1;
      if (n === 9 && s.factions[0].plan) { const stop = runPlan(s, 0, false).stop; if (stop) c.planStops[stop] = (c.planStops[stop] ?? 0) + 1; }
    }
    if (!checkpoints.has(second + 1)) continue;
    const mine = s.settlements.filter(st => st.faction === 0), buildings = s.buildings.filter(b => b.faction === 0);
    const ledgerError = zero();
    for (const k of keys) {
      const expected = initial[k] + c.netFlow[k] + c.objectiveRewards[k] - c.paidBuildings[k] - c.paidDevelopment[k] - c.paidWorks[k] - c.paidSettlers[k] - c.paidMilitary[k]
        - c.discarded[k] - (k === 'food' ? c.growthFood - c.shortageFood : 0);
      ledgerError[k] = expected - s.factions[0].res[k];
      assert.ok(Math.abs(ledgerError[k]) < 1e-6, `Niespójny bilans ${shape}/${mode}/${second + 1}/${k}: ${ledgerError[k]}`);
    }
    assert.ok(c.growthFood >= -1e-6, 'nieujemny koszt wzrostu');
    snapshots.push({ minute: (second + 1) / 60, settlements: mine.length, authority: authority(s, 0), outposts: mine.filter(st => isBeyondAuthority(s, st)).length,
      levels: mine.map(st => st.level), population: rounded(mine.reduce((v, st) => v + st.pop, 0)), housing: mine.reduce((v, st) => v + housing(s, st), 0),
      buildings: buildings.length, construction: buildings.filter(b => b.progress < 1).length,
      jobs: buildings.filter(b => b.progress >= 1).reduce((v, b) => v + (works ? works.workWorkers(s, b) : BUILDINGS[b.type].workers), 0), workers: buildings.reduce((v, b) => v + b.workers, 0),
      works: Object.fromEntries(['farm', 'lumber', 'condenser', 'nets', 'workshop'].map(type => [type, buildings.filter(b => b.type === type).length])),
      tiers: buildings.reduce((m, b) => { if (['farm', 'lumber', 'condenser'].includes(b.type)) m[b.tier ?? 1] = (m[b.tier ?? 1] ?? 0) + 1; return m; }, {} as Record<number, number>),
      plots: works ? { used: mine.reduce((v, st) => v + works.plotsUsed(s, st), 0), total: mine.reduce((v, st) => v + works.workPlots(st), 0) } : null,
      reserve: mine.reduce((v, st) => v + reserveFor(s, st, 'economy'), 0),
      army: commandBreakdown(s, 0), commandCap: commandCap(s, 0), queues: mine.reduce((v, st) => v + st.queue.length, 0),
      stock: resRound(s.factions[0].res), storage: { food: storageCap(s, 0, 'food'), mat: storageCap(s, 0, 'mat') },
      ratesPerMinute: resRound(Object.fromEntries(keys.map(k => [k, derived(s).rates[0][k] * 60])) as Res),
      counters: { ...structuredClone(c), netFlow: resRound(c.netFlow), discarded: resRound(c.discarded), growthFood: rounded(c.growthFood) }, ledgerError });
  }
  return { seed, shape, mode, snapshots };
}

const git = (...args: string[]) => execFileSync('git', args, { cwd: root, encoding: 'utf8', windowsHide: true }).trim();
const source = createHash('sha256');
for (const file of git('ls-files', 'src', 'server').split(/\r?\n/).sort()) source.update(file + '\0').update(readFileSync(resolve(root, file)));
const scriptSha256 = createHash('sha256').update(readFileSync(import.meta.filename)).digest('hex');
const results: ReturnType<typeof scenario>[] = [];
for (const seed of seeds) for (const shape of ['compact', 'wide'] as const) for (const mode of ['peace', 'recruit', 'raids'] as const) {
  const result = scenario(seed, shape, mode); results.push(result);
  console.log(`${seed} ${shape} ${mode}: ${minutes} min, osady ${(result.snapshots.at(-1) as { settlements: number }).settlements}`);
}
const report = { schema: 2, operator: 2, worksRules: !!works, label, generatedAt: new Date().toISOString(), revision: git('rev-parse', 'HEAD'), dirty: !!git('status', '--porcelain'),
  sourceSha256: source.digest('hex'), scriptSha256, minutes, seeds,
  method: { operatorEverySeconds: 5, initial: 'One level-1 capital, population 6, farm, lumber, 70 food, 60 materials, 2 wardens and scout; no later manual grants. Ordinary objective rewards are counted separately.',
    goals: 'compact: 3 towns; wide: 8, including outposts; housing and production scaled to housing, paid upgrades alternating granary/forge.',
    operator2: 'Minimum farm 2, lumber 1, condenser 1, barracks; then works by largest relative gap to farm cap/4, lumber cap/6, condenser cap/12. If no work can be placed and the version has sim/works, upgrade an existing work in the same priority (lowest tier first). Same code for every version.',
    recruitment: 'From minute 10: keep 300 wardens, default economy reserve; command, costs, population and queues are unchanged.',
    raids: 'From minute 20: kill 25% of living army every 180s; destroy one completed production building every 300s; normal rebuilding costs.',
    ledger: 'Net economic flow after upkeep/conversion, storage overflow, population growth food, paid construction/development/settlers/military; error < 1e-6.',
    limitations: 'Controlled unopposed dry map, stationary army, scripted losses, passive second player, no community services, rare goods, research, tactical combat or network. Not a human match, win-rate estimate or FPS measurement. Initial assets are fixtures; later assets use ordinary rules.' }, results };
writeFileSync(resolve(out, 'results.json'), JSON.stringify(report, null, 2) + '\n');
console.log(`Wyniki i bilans: ${resolve(out, 'results.json')}`);
