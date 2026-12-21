// Diagnostyka stworów w długich partiach bez przeglądarki: Lewiatan, Dźwigacz, Karawana, Topielce,
// Mgławce i strażnicy miejsc. Pokazuje, czy stwory docierają do celu, czy utykają i jak kończą.
// Użycie: npx tsx scripts/creature-report.ts [--seeds=4] [--minutes=50] [--mode=pve|pvp]
import { FACTIONS } from '../src/content/factions';
import { UNITS } from '../src/content/units';
import { createWorld } from '../src/sim/mapgen';
import { prime, tick } from '../src/sim/sim';
import type { GameState } from '../src/sim/types';
import { fxQueue } from '../src/sim/world';

const arg = (name: string, fallback: string) => process.argv.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3) ?? fallback;
const SEEDS = Number(arg('seeds', '4'));
const MINUTES = Number(arg('minutes', '50'));
const MODE = arg('mode', 'pve');
FACTIONS.kin.ai = { aggression: 0.9, maxSettlements: 6, army: [{ unit: 'warden', weight: 2 }, { unit: 'slinger', weight: 2 }], playerBias: 0 };
const botAi = () => ({ thinkAt: 3, attackAt: 600, attacks: 0, targetSettlementId: null, lastExpand: 0, sporeAt: 90, demandAt: 1e9, expedition: null, diploAt: 1e9 });

interface Track { type: string; born: number; x0: number; y0: number; lastX: number; lastY: number; still: number; maxStill: number; path: number; end?: string; died?: number; victims: number }

function play(seed: number) {
  const s: GameState = createWorld(seed, 0.85, { names: ['Bot A', 'Bot B'], aiCount: MODE === 'pvp' ? 0 : 2 });
  for (const f of s.multiplayer!.humans) s.factions[f].ai = botAi();
  prime(s);
  const tracks = new Map<number, Track>();
  let lostToBeasts = 0;
  for (let i = 0; i < MINUTES * 600; i++) {
    if (s.events.length) s.events = [];
    const beasts = s.units.filter((u) => u.faction === 3).map((u) => ({ id: u.id, dry: u.dryTime, x: u.x, y: u.y }));
    const lost = s.factions.reduce((a, f) => a + f.stats.unitsLost, 0);
    tick(s);
    // straty zadane przez stwory: ginące jednostki frakcji przy żywym stworze w zasięgu
    const lostNow = s.factions.reduce((a, f) => a + f.stats.unitsLost, 0);
    if (lostNow > lost) {
      for (const d of fxQueue) if (d.kind === 'death' && d.faction !== 3 && s.units.some((b) => b.faction === 3 && Math.hypot(b.x - d.x, b.y - d.y) < 2.5)) lostToBeasts++;
    }
    fxQueue.length = 0;
    const now = new Set(s.units.map((u) => u.id));
    for (const b of beasts) {
      if (now.has(b.id)) continue;
      const t = tracks.get(b.id);
      if (t && !t.end) {
        t.end = b.dry > 11.8 ? 'rozpłynął się' : 'zginął lub odszedł';
        t.died = s.time;
      }
    }
    if (i % 10 !== 0) continue;
    for (const u of s.units) {
      if (u.faction !== 3) continue;
      let t = tracks.get(u.id);
      if (!t) tracks.set(u.id, (t = { type: u.type, born: s.time, x0: u.x, y0: u.y, lastX: u.x, lastY: u.y, still: 0, maxStill: 0, path: 0, victims: 0 }));
      const d = Math.hypot(u.x - t.lastX, u.y - t.lastY);
      t.path += d;
      if (d < 0.05) t.still += 1;
      else t.still = 0;
      t.maxStill = Math.max(t.maxStill, t.still);
      t.lastX = u.x;
      t.lastY = u.y;
    }
  }
  return { s, tracks, lostToBeasts };
}

for (let k = 0; k < SEEDS; k++) {
  const seed = 1 + k * 7919;
  const { s, tracks, lostToBeasts } = play(seed);
  const by = new Map<string, Track[]>();
  for (const t of tracks.values()) by.set(t.type, [...(by.get(t.type) ?? []), t]);
  console.log(`seed ${seed} (${s.map.w}×${s.map.h}), ${MINUTES} min, jednostek frakcji poległych przy stworach: ${lostToBeasts}`);
  for (const [type, list] of by) {
    const life = list.map((t) => ((t.died ?? s.time) - t.born) / 60);
    const stuck = list.filter((t) => t.maxStill >= 30).length;
    const ends = list.reduce((a, t) => ((a[t.end ?? 'żyje'] = (a[t.end ?? 'żyje'] ?? 0) + 1), a), {} as Record<string, number>);
    console.log(`  ${UNITS[type]?.name ?? type} ×${list.length}: życie śr. ${(life.reduce((a, b) => a + b, 0) / list.length).toFixed(1)} min, droga śr. ${(list.reduce((a, t) => a + t.path, 0) / list.length).toFixed(0)} pól, stał ≥30 s: ${stuck}, ${JSON.stringify(ends)}`);
    if (['leviathan', 'shellback', 'caravan'].includes(type))
      for (const t of list) console.log(`     ${type} od ${(t.born / 60).toFixed(1)} min z (${t.x0.toFixed(0)},${t.y0.toFixed(0)}) do (${t.lastX.toFixed(0)},${t.lastY.toFixed(0)}) droga ${t.path.toFixed(0)} najdłuższy postój ${t.maxStill} s ${t.end ?? 'żyje'} ${t.died ? (t.died / 60).toFixed(1) : ''}`);
  }
  const ch = (s.chronicle?.events ?? []).filter((e) => /Karawan|Dźwigacz|Lewiatan|Legion|obejmuje/.test(e.text)).map((e) => `${(e.t / 60).toFixed(1)} ${e.text}`);
  for (const l of ch) console.log('    kronika ' + l);
}
