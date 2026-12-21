// Pojedynki armii o równym koszcie na płaskiej łące, bez gospodarki i budowli.
// Mierzy samą walkę: która kultura wygrywa starcie oddziałów i ile jej zostaje.
// Użycie: npx tsx scripts/balance-duel.ts [--budget=1200] [--seeds=8]
import { UNITS } from '../src/content/units';
import { T } from '../src/content/terrain';
import { createWorld } from '../src/sim/mapgen';
import { prime, tick } from '../src/sim/sim';
import { spawnUnit } from '../src/sim/build';
import { orderUnit } from '../src/sim/units';
import { fxQueue } from '../src/sim/world';

const arg = (name: string, fallback: string) => process.argv.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3) ?? fallback;
const BUDGET = Number(arg('budget', '1200'));
const SEEDS = Number(arg('seeds', '8'));

const COMPS: Record<string, Record<string, number>> = {
  'kin-wczesni': { warden: 1, slinger: 1 },
  'kin-pelni': { warden: 2, slinger: 2, rider: 1, mistwalker: 1 },
  'spore-wczesni': { sporeling: 3, bloater: 1 },
  'spore-pelni': { sporeling: 3, bloater: 1, spitter: 1.5 },
  'glass-wczesni': { shard: 2, mirror: 1 },
  'glass-pelni': { shard: 2, colossus: 1, mirror: 1 },
};
const price = (u: string) => { const c = UNITS[u].cost; return (c.food ?? 0) + (c.mat ?? 0) + 2 * (c.ess ?? 0); };

function army(comp: Record<string, number>): string[] {
  const total = Object.values(comp).reduce((a, b) => a + b, 0);
  const out: string[] = [];
  for (const [u, w] of Object.entries(comp)) {
    const n = Math.max(1, Math.round((BUDGET * w / total) / price(u)));
    for (let i = 0; i < n; i++) out.push(u);
  }
  return out;
}

function duel(a: string, b: string, seed: number): { win: 0 | 1 | -1; left: number } {
  const s = createWorld(seed, 1, { names: ['A', 'B'], aiCount: 0 });
  for (let i = 0; i < s.map.w * s.map.h; i++) { s.map.terrain[i] = T.MEADOW; s.map.elev[i] = 0.8; s.map.creep[i] = -1; }
  s.units = []; s.buildings = []; s.settlements = []; s.sites = []; s.events = [];
  Object.assign(s.flags, { nextCalm: 1e9, nextGlassRain: 1e9, nextCaravan: 1e9, nextEclipse: 1e9 });
  s.factions[0].defId = a.split('-')[0];
  s.factions[4].defId = b.split('-')[0];
  prime(s);
  const sides = [army(COMPS[a]), army(COMPS[b])];
  sides[0].forEach((u, i) => spawnUnit(s, u, 0, 40 + (i % 6) * 0.8, 40 + Math.floor(i / 6) * 0.8));
  sides[1].forEach((u, i) => spawnUnit(s, u, 4, 52 + (i % 6) * 0.8, 40 + Math.floor(i / 6) * 0.8));
  for (const u of s.units) orderUnit(s, u, { kind: 'amove', x: u.faction === 0 ? 60 : 36, y: 42 });
  for (let t = 0; t < 1800; t++) {
    tick(s);
    fxQueue.length = 0;
    const alive = [0, 4].map((f) => s.units.filter((u) => u.faction === f && u.hp > 0));
    if (!alive[0].length || !alive[1].length) {
      const w = alive[0].length ? 0 : alive[1].length ? 1 : -1;
      const left = w < 0 ? 0 : alive[w].reduce((a2, u) => a2 + price(u.type), 0) / BUDGET;
      return { win: w as 0 | 1 | -1, left };
    }
  }
  return { win: -1, left: 0 };
}

const names = Object.keys(COMPS);
for (let i = 0; i < names.length; i++) for (let j = i + 1; j < names.length; j++) {
  const [a, b] = [names[i], names[j]];
  if (a.split('-')[0] === b.split('-')[0]) continue;
  if (a.split('-')[1] !== b.split('-')[1]) continue;
  let wa = 0, wb = 0, la = 0, lb = 0;
  for (let k = 0; k < SEEDS; k++) {
    const r = k % 2 ? duel(b, a, 11 + k) : duel(a, b, 11 + k);
    const winner = r.win < 0 ? null : (k % 2 ? [b, a] : [a, b])[r.win];
    if (winner === a) { wa++; la += r.left; } else if (winner === b) { wb++; lb += r.left; }
  }
  console.log(`${a.padEnd(14)} ${wa}:${wb} ${b.padEnd(14)} | zostaje ${(wa ? la / wa * 100 : 0).toFixed(0)}% / ${(wb ? lb / wb * 100 : 0).toFixed(0)}%`);
}
