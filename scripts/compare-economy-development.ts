// Porównanie dwóch serii measure-economy-development: mediany z ziaren dla każdej kolumny osobno.
// Wymaga tego samego operatora (hash skryptu) w obu seriach; bilans każdego odczytu musi się zgadzać.
// Użycie: npx tsx scripts/compare-economy-development.ts --before=<etykieta> --after=<etykieta> --out=test-results/<katalog>
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const arg = (name: string) => process.argv.find(a => a.startsWith(`--${name}=`))?.slice(name.length + 3);
const before = arg('before'), after = arg('after'), out = resolve(arg('out') ?? 'test-results/economy-comparison');
assert.ok(before && after, 'Podaj --before i --after');
const path = (label: string) => `test-results/economy-development/${label}/results.json`;
const read = (label: string) => JSON.parse(readFileSync(resolve(path(label)), 'utf8'));
const a = read(before!), b = read(after!);
assert.equal(a.scriptSha256, b.scriptSha256, 'Obie serie muszą mieć ten sam operator pomiarowy');
assert.deepEqual(a.seeds, b.seeds);
assert.equal(a.minutes, b.minutes);

const median = (v: number[]) => { const s = [...v].sort((x, y) => x - y); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const r1 = (v: number) => Math.round(v * 10) / 10;
type Snap = Record<string, any>;
function row(snaps: Snap[]) {
  const pick = (f: (s: Snap) => number) => r1(median(snaps.map(f)));
  const rebuild = (s: Snap) => {
    const done = (s.counters.rebuilds ?? []).filter((x: { at: number; seconds: number | null }) => x.at < s.minute * 60 - 180);
    const ok = done.filter((x: { seconds: number | null }) => x.seconds !== null).map((x: { seconds: number }) => x.seconds);
    return { share: done.length ? ok.length / done.length : NaN, seconds: ok.length ? median(ok) : NaN };
  };
  return {
    towns: pick(s => s.settlements), outposts: pick(s => s.outposts), population: pick(s => s.population), housing: pick(s => s.housing),
    buildings: pick(s => s.buildings), works: pick(s => Object.values(s.works ?? {}).reduce((x: number, y) => x + (y as number), 0)),
    tier2: pick(s => s.tiers?.[2] ?? 0), tier3: pick(s => s.tiers?.[3] ?? 0),
    jobs: pick(s => s.jobs), workers: pick(s => s.workers), idle: pick(s => s.population - s.workers), reserve: pick(s => s.reserve),
    netMat: pick(s => s.counters.netFlow.mat), wastedMat: pick(s => s.counters.discarded.mat),
    wastePct: pick(s => 100 * s.counters.discarded.mat / Math.max(1, s.counters.netFlow.mat)),
    netFood: pick(s => s.counters.netFlow.food), wastedFood: pick(s => s.counters.discarded.food),
    matPerMin: pick(s => s.ratesPerMinute.mat), foodPerMin: pick(s => s.ratesPerMinute.food), essPerMin: pick(s => s.ratesPerMinute.ess),
    paidBuildingsMat: pick(s => s.counters.paidBuildings.mat), paidDevelopmentMat: pick(s => s.counters.paidDevelopment.mat),
    paidWorksMat: pick(s => s.counters.paidWorks?.mat ?? 0), paidWorksEss: pick(s => s.counters.paidWorks?.ess ?? 0), militaryMat: pick(s => s.counters.paidMilitary.mat),
    army: pick(s => s.army.army), cap: pick(s => s.commandCap), recruited: pick(s => s.counters.recruited), lostUnits: pick(s => s.counters.lostUnits),
    lostBuildings: pick(s => s.counters.lostBuildings), firstArmyFull: pick(s => s.counters.firstArmyFull ?? NaN),
    rebuildShare: pick(s => rebuild(s).share), rebuildSeconds: pick(s => rebuild(s).seconds),
    actions: pick(s => s.counters.actions), builds: pick(s => s.counters.built), upgrades: pick(s => s.counters.upgrades), workUpgrades: pick(s => s.counters.workUpgrades ?? 0),
    starving: pick(s => s.counters.starvingSeconds), stopNoTown: pick(s => s.counters.planStops?.['Żadna osada nie może teraz szkolić'] ?? 0),
  };
}
const rows: object[] = [];
let maxLedger = 0;
for (const shape of ['compact', 'wide']) for (const mode of ['peace', 'recruit', 'raids']) for (const minute of [30, 60, 120]) {
  const take = (r: typeof a) => r.results.filter((x: Snap) => x.shape === shape && x.mode === mode).map((x: Snap) => x.snapshots.find((s: Snap) => s.minute === minute)).filter(Boolean) as Snap[];
  const sa = take(a), sb = take(b);
  if (!sa.length || !sb.length) continue;
  for (const s of [...sa, ...sb]) maxLedger = Math.max(maxLedger, ...Object.values(s.ledgerError as Record<string, number>).map(Math.abs));
  rows.push({ shape, mode, minute, before: row(sa), after: row(sb) });
}
assert.ok(maxLedger < 1e-6, `bilans ${maxLedger}`);
const sha = (label: string) => createHash('sha256').update(readFileSync(resolve(path(label)))).digest('hex');
mkdirSync(out, { recursive: true });
const report = { before: { label: before, revision: a.revision, dirty: a.dirty, worksRules: a.worksRules, sourceSha256: a.sourceSha256, file: path(before!), sha256: sha(before!) },
  after: { label: after, revision: b.revision, dirty: b.dirty, worksRules: b.worksRules, sourceSha256: b.sourceSha256, file: path(after!), sha256: sha(after!) },
  scriptSha256: a.scriptSha256, seeds: a.seeds, minutes: a.minutes, maxLedgerError: maxLedger, note: 'Mediany z ziaren liczone osobno dla każdej kolumny; nie są jednym konkretnym przebiegiem.', rows };
writeFileSync(resolve(out, 'comparison.json'), JSON.stringify(report, null, 2) + '\n');
console.log(`Porównanie: ${resolve(out, 'comparison.json')} (${rows.length} wierszy, bilans ≤ ${maxLedger.toExponential(2)})`);
