// Krótkie pomiary Poboru (przed/po) na kontrolowanych państwach z audytu strategicznego.
//   npx tsx scripts/recruit-bench.ts            pełny zestaw (gracz i SI)
//   npx tsx scripts/recruit-bench.ts --before   tylko części, które działają też na starej wersji
// Front jest umowny: każda ukończona jednostka ponad stałą armię odchodzi na wojnę i ginie, więc plan
// stale uzupełnia straty. „Przed”: gracz klika jedną jednostkę w jednej osadzie, 30 zleceń na minutę,
// zostawia 12 mieszkańców (jak w audycie). „Po”: jeden plan (stały skład) i domyślna ochrona zaplecza.
import { writeFileSync } from 'node:fs';
import { enqueueTraining, trainError } from '../src/sim/build';
import { captureSettlement } from '../src/sim/units';
import { tick } from '../src/sim/sim';
import { withPlayer } from '../src/sim/player';
import { commandCap, commandUsed } from '../src/sim/specs';
import { UNITS } from '../src/content/units';
import type { GameState } from '../src/sim/types';
import { fxQueue, rebuildIndex } from '../src/sim/world';
import { recomputeTerritory } from '../src/sim/build';
import { BASIC, realm } from './recruit-fixture';

const BEFORE = process.argv.includes('--before');
const MIN = Number(process.argv.find((a) => a.startsWith('--minutes='))?.slice(10) ?? 10);
const r1 = (v: number) => Math.round(v * 10) / 10;

interface Side { f: number; culture: string; policy: 'manual' | 'plan'; done: number; actions: number; minFood: number; starve: number; credit: number; cursor: number }

async function planCmd(s: GameState, f: number, change: Record<string, unknown>): Promise<void> {
  const { cmdPlan } = await import('../src/sim/commands');
  withPlayer(s, f, () => (cmdPlan as (s: GameState, c: unknown) => string | null)(s, change));
}

async function chamber(name: string, counts: number[], o: { cultures?: string[]; specs?: string[]; capture?: number; policy: 'manual' | 'plan'; standing?: number }) {
  const cultures = o.cultures ?? counts.map(() => 'kin');
  const s = realm(counts, { cultures, specs: o.specs, standing: o.standing ?? 8 });
  const humans = s.multiplayer!.humans;
  if (o.capture) {
    for (const st of s.settlements.filter((x) => x.faction === humans[1]).slice(-o.capture)) captureSettlement(s, st, humans[0]);
    rebuildIndex(s);
    recomputeTerritory(s);
    // obie strony straciły po 30 żołnierzy w bitwach o te osady
    for (const f of humans) {
      const dead = new Set(s.units.filter((u) => u.faction === f).slice(0, 30).map((u) => u.id));
      s.units = s.units.filter((u) => !dead.has(u.id));
    }
  }
  const sides: Side[] = humans.map((f, i) => ({ f, culture: cultures[i], policy: o.policy, done: 0, actions: 0, minFood: Infinity, starve: 0, credit: 0, cursor: 0 }));
  const standing = new Set(s.units.map((u) => u.id));
  if (o.policy === 'plan') for (const side of sides) {
    await planCmd(s, side.f, { op: 'keep', unit: BASIC[side.culture], delta: 300 });
    side.actions++;
  }
  const t0 = performance.now();
  let ticks = 0;
  const popStart = sides.map((side) => s.settlements.filter((st) => st.faction === side.f).reduce((n, st) => n + st.pop, 0));
  for (let sec = 0; sec < MIN * 60; sec++) {
    for (const side of sides) {
      if (side.policy !== 'manual') continue;
      // ręczny gracz: 30 kliknięć na minutę, po kolei w osadach, zostawia 12 mieszkańców
      side.credit += 30 / 60;
      const mine = s.settlements.filter((st) => st.faction === side.f);
      const unit = BASIC[side.culture];
      for (let k = 0; k < mine.length && side.credit >= 1; k++) {
        const st = mine[(side.cursor + k) % mine.length];
        if (st.queue.length >= 1 || st.pop - UNITS[unit].pop < 12 || trainError(s, st, unit)) continue;
        if (enqueueTraining(s, st, unit)) (side.credit--, side.actions++);
      }
      side.cursor = (side.cursor + 1) % Math.max(1, mine.length);
    }
    for (let t = 0; t < 10; t++) {
      tick(s);
      ticks++;
      fxQueue.length = 0;
      const born = s.units.filter((u) => !standing.has(u.id) && humans.includes(u.faction));
      if (born.length) {
        for (const u of born) sides[humans.indexOf(u.faction)].done += UNITS[u.type].pop;
        s.units = s.units.filter((u) => standing.has(u.id) || !humans.includes(u.faction));
      }
    }
    for (const side of sides) {
      const food = s.factions[side.f].res.food;
      side.minFood = Math.min(side.minFood, food);
      if (food <= 0) side.starve++;
    }
  }
  const ms = (performance.now() - t0) / ticks;
  return {
    name,
    policy: o.policy,
    minutes: MIN,
    sides: sides.map((side, i) => ({
      culture: side.culture,
      settlements: s.settlements.filter((st) => st.faction === side.f).length,
      completedPop: side.done,
      perMinute: r1(side.done / MIN),
      playerActions: side.actions,
      popStart: Math.round(popStart[i]),
      popEnd: Math.round(s.settlements.filter((st) => st.faction === side.f).reduce((n, st) => n + st.pop, 0)),
      minFood: Math.round(side.minFood),
      starvingSeconds: side.starve,
    })),
    ratio: r1((sides[0].done / Math.max(1, sides[1].done)) * 100) / 100,
    msPerTick: Math.round(ms * 1000) / 1000,
  };
}

/** SI z dużym państwem: ile płatnych zleceń na minutę i czy armia ma granice */
async function aiChamber(culture: string, losses: boolean) {
  const s = realm([15, 1], { cultures: [culture, 'kin'], pop: 30, standing: 0 });
  const [a] = s.multiplayer!.humans;
  s.factions[a].ai = { thinkAt: 0, attackAt: 1e9, attacks: 0, targetSettlementId: null, lastExpand: s.time, sporeAt: s.time + 50, demandAt: 1e9, expedition: null, diploAt: 1e9 };
  s.factions[a].discoveries = culture === 'glass' ? ['resonance'] : culture === 'spore' ? ['acidspores', 'thorns'] : [];
  s.time = 3600;
  const standing = new Set(s.units.map((u) => u.id));
  let maxArmy = 0;
  let minFood = Infinity;
  const t0 = performance.now();
  for (let sec = 0; sec < MIN * 60; sec++) {
    for (let t = 0; t < 10; t++) {
      tick(s);
      fxQueue.length = 0;
      const born = s.units.filter((u) => u.faction === a && !standing.has(u.id));
      for (const u of born) standing.add(u.id);
      if (losses) s.units = s.units.filter((u) => u.faction !== a || UNITS[u.type].canFound);
    }
    minFood = Math.min(minFood, s.factions[a].res.food);
    maxArmy = Math.max(maxArmy, s.units.filter((u) => u.faction === a && !UNITS[u.type].canFound).length);
  }
  // wszystkie nowe jednostki (u Grzybni także darmowe Zarodniki)
  const paid = standing.size;
  const mine = s.settlements.filter((st) => st.faction === a);
  return {
    culture,
    losses,
    settlements: mine.length,
    unitsTrained: paid,
    perMinute: r1(paid / MIN),
    maxArmy,
    commandCap: commandCap(s, a),
    commandUsed: commandUsed(s, a),
    minFood: Math.round(minFood),
    popEnd: Math.round(mine.reduce((n, st) => n + st.pop, 0)),
    minSettlementPop: r1(Math.min(...mine.map((st) => st.pop))),
    msPerTick: Math.round(((performance.now() - t0) / (MIN * 600)) * 1000) / 1000,
  };
}

const out: Record<string, unknown> = { minutes: MIN, version: BEFORE ? 'przed' : 'po' };
const policies: ('manual' | 'plan')[] = BEFORE ? ['manual'] : ['manual', 'plan'];
const rows = [];
for (const policy of policies) {
  rows.push(await chamber('15–15', [15, 15], { policy }));
  rows.push(await chamber('18–12', [18, 12], { policy }));
  rows.push(await chamber('15–15, przejęcie 3 osad', [15, 15], { policy, capture: 3 }));
}
if (!BEFORE) {
  for (const culture of ['spore', 'glass']) rows.push(await chamber(`18–12 ${culture}`, [18, 12], { policy: 'plan', cultures: [culture, culture] }));
  for (const spec of ['granary', 'fortress']) rows.push(await chamber(`18–12 ${spec}`, [18, 12], { policy: 'plan', specs: [spec, spec] }));
}
out.player = rows;
out.ai = [];
for (const culture of ['spore', 'glass']) for (const losses of [true, false]) (out.ai as unknown[]).push(await aiChamber(culture, losses));
const file = process.argv.find((a) => a.startsWith('--out='))?.slice(6);
if (file) writeFileSync(file, JSON.stringify(out, null, 2));
for (const r of rows) console.log(`${r.policy.padEnd(6)} ${r.name.padEnd(26)} ${r.sides.map((x) => `${x.settlements} osad: ${x.perMinute}/min, akcje ${x.playerActions}, ludność ${x.popStart}→${x.popEnd}, min. żywność ${x.minFood}, głód ${x.starvingSeconds}s`).join(' | ')} · stosunek ${r.ratio} · ${r.msPerTick} ms/krok`);
for (const r of out.ai as Awaited<ReturnType<typeof aiChamber>>[]) console.log(`SI ${r.culture} ${r.losses ? 'ze stratami' : 'bez strat'}: ${r.perMinute}/min, armia max ${r.maxArmy}, dowodzenie ${r.commandUsed}/${r.commandCap}, min. żywność ${r.minFood}, najmniejsza osada ${r.minSettlementPop} lud., ${r.msPerTick} ms/krok`);
