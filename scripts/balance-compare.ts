// Porównanie dwóch przebiegów balance-ai (np. przed i po zmianach).
// Użycie: npx tsx scripts/balance-compare.ts przed.json po.json [kolejne.json...]
import { readFileSync } from 'node:fs';

interface Faction { id: number; name: string; human: boolean; alive: boolean; settlements: number; pop: number; army: number; towers: number; discoveries: number; attacks: number; captured: number; ess: number; walls?: number; siege?: number; kills?: number; lost?: number }
interface Snapshot { minute: number; factions: Faction[] }
interface Game { seed: number; endMinute: number; outcome: string | null; winner: number | null; eliminated: { id: number; name?: string; minute: number }[]; snapshots: Snapshot[] }
interface Run { mode: string; minutes: number; games: Game[] }

const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
const fmt = (v: number, d = 1) => v.toFixed(d);
/** wartość albo kreska, gdy plik (starszy format) nie ma tego pola */
const opt = (v: number | null, d = 1) => (v === null ? '–' : fmt(v, d));
const median = (xs: number[]) => {
  if (!xs.length) return null;
  const v = xs.slice().sort((a, b) => a - b);
  const m = Math.floor(v.length / 2);
  return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2;
};
/** czy którakolwiek migawka w pliku ma dane pole (nowsze pliki: mury, machiny, straty) */
const hasField = (run: Run, key: keyof Faction) => run.games.some((g) => g.snapshots.some((s) => s.factions.some((f) => f[key] !== undefined)));

/** ludzie (lub prowadzące ich boty), którzy mieli osadę na starcie */
function humanStats(run: Run) {
  const survived: number[] = [];
  const peak = { towers: [] as number[], walls: [] as number[], siege: [] as number[] };
  const lost: number[] = [];
  for (const g of run.games) {
    const start = new Set(g.snapshots[0].factions.filter((f) => f.human && f.settlements > 0).map((f) => f.id));
    if (!start.size) continue;
    for (const id of start) {
      const out = g.eliminated.find((e) => e.id === id);
      survived.push(out ? out.minute : g.endMinute);
    }
    for (const key of ['towers', 'walls', 'siege'] as const)
      peak[key].push(Math.max(0, ...g.snapshots.flatMap((s) => s.factions.filter((f) => start.has(f.id)).map((f) => f[key] ?? 0))));
    const last = g.snapshots[g.snapshots.length - 1];
    lost.push(last.factions.filter((f) => start.has(f.id)).reduce((a, f) => a + (f.lost ?? 0), 0));
  }
  return {
    humansSurvived: survived.length ? avg(survived) : null,
    medianEnd: median(run.games.filter((g) => g.outcome).map((g) => g.endMinute)),
    humanTowers: survived.length ? avg(peak.towers) : null,
    humanWalls: survived.length && hasField(run, 'walls') ? avg(peak.walls) : null,
    humanSiege: survived.length && hasField(run, 'siege') ? avg(peak.siege) : null,
    humanLost: survived.length && hasField(run, 'lost') ? avg(lost) : null,
  };
}

function summary(run: Run) {
  const ai = (f: Faction) => !f.human && (f.name === 'spore' || f.name === 'glass');
  const resolved = run.games.filter((g) => g.outcome);
  const aiWins = resolved.filter((g) => {
    const last = g.snapshots[g.snapshots.length - 1];
    const alive = last.factions.filter((f) => f.alive);
    return alive.length === 1 && ai(alive[0]);
  }).length;
  const survival: Record<string, number[]> = {};
  const attacks: number[] = [];
  const lateAttacks: number[] = [];
  const captures: number[] = [];
  const peakSettlements: number[] = [];
  const discoveries: number[] = [];
  const hoard: number[] = [];
  for (const g of run.games) {
    const last = g.snapshots[g.snapshots.length - 1];
    const mid = g.snapshots.find((s) => s.minute >= 30);
    // frakcje AI nieobecne od startu (np. PvP bez AI) pomijamy
    const present = new Set(g.snapshots[0].factions.filter((f) => f.settlements > 0).map((f) => f.id));
    for (const f of last.factions.filter((x) => ai(x) && present.has(x.id))) {
      const out = g.eliminated.find((e) => e.id === f.id);
      (survival[f.name] ??= []).push(out ? out.minute : g.endMinute);
      attacks.push(f.attacks);
      const at30 = mid?.factions.find((x) => x.id === f.id);
      if (at30?.alive) lateAttacks.push(f.attacks - at30.attacks);
      captures.push(f.captured);
      peakSettlements.push(Math.max(...g.snapshots.map((s) => s.factions.find((x) => x.id === f.id)?.settlements ?? 0)));
      discoveries.push(f.discoveries);
      hoard.push(Math.max(...g.snapshots.map((s) => s.factions.find((x) => x.id === f.id)?.ess ?? 0)));
    }
  }
  return {
    mode: run.mode,
    games: run.games.length,
    resolved: resolved.length,
    avgEnd: avg(resolved.map((g) => g.endMinute)),
    aiWins,
    survivalSpore: avg(survival.spore ?? []),
    survivalGlass: avg(survival.glass ?? []),
    attacks: avg(attacks),
    lateAttacks: avg(lateAttacks),
    captures: avg(captures),
    peakSettlements: avg(peakSettlements),
    discoveries: avg(discoveries),
    hoard: avg(hoard),
    ...humanStats(run),
  };
}

const runs = process.argv.slice(2).map((file) => ({ file, run: JSON.parse(readFileSync(file, 'utf8')) as Run }));
const rows = runs.map(({ file, run }) => ({ file, ...summary(run) }));
const cols: [string, (r: (typeof rows)[number]) => string][] = [
  ['tryb', (r) => r.mode],
  ['partie rozstrzygnięte', (r) => `${r.resolved}/${r.games}`],
  ['śr. koniec (min)', (r) => fmt(r.avgEnd)],
  ['wygrane AI', (r) => String(r.aiWins)],
  ['Grzybnia przetrwała (min)', (r) => fmt(r.survivalSpore)],
  ['Szklani przetrwali (min)', (r) => fmt(r.survivalGlass)],
  ['wyprawy AI / partia', (r) => fmt(r.attacks)],
  ['wyprawy AI po 30. min', (r) => fmt(r.lateAttacks)],
  ['zdobyte osady AI', (r) => fmt(r.captures)],
  ['maks. osad AI', (r) => fmt(r.peakSettlements)],
  ['odkrycia AI', (r) => fmt(r.discoveries)],
  ['maks. zapas Esencji AI', (r) => fmt(r.hoard, 0)],
  // ludzie (boty w miejscu ludzi): w pvp i pvp-turtle to jedyne frakcje na mapie
  ['ludzie przetrwali (min)', (r) => opt(r.humansSurvived)],
  ['mediana końca (min)', (r) => opt(r.medianEnd)],
  ['maks. wież ludzi', (r) => opt(r.humanTowers)],
  ['maks. murów ludzi', (r) => opt(r.humanWalls)],
  ['maks. machin ludzi', (r) => opt(r.humanSiege)],
  ['straty ludzi / partia', (r) => opt(r.humanLost)],
];
const names = rows.map((r) => r.file.split(/[\\/]/).pop()!);
console.log(['plik', ...names].join(' | '));
for (const [name, f] of cols) console.log([name, ...rows.map(f)].join(' | '));

// mapy obok siebie: przebieg tej samej mapy w każdym pliku
const seeds = runs.map(({ run }) => run.games.map((g) => g.seed).join(','));
if (runs.length && seeds.every((x) => x === seeds[0])) {
  console.log('');
  console.log(['mapa', ...names].join(' | '));
  runs[0].run.games.forEach((g0, k) => {
    const cells = runs.map(({ run }) => {
      const g = run.games[k];
      const end = g.outcome ? `koniec ${g.endMinute} min` : `${g.endMinute} (nierozstrz.)`;
      const out = g.eliminated.map((e) => `${e.name ?? '?'}#${e.id}@${e.minute}`).join(', ');
      return out ? `${end}: ${out}` : end;
    });
    console.log([`seed ${g0.seed}`, ...cells].join(' | '));
  });
} else if (runs.length > 1) console.log('\npliki mają różne mapy, pomijam tabelę map');
