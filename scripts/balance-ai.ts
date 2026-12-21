// Długie partie bez przeglądarki: jak rozwijają się frakcje AI, ile prowadzą ofensyw
// i czy potrafią zagrozić graczowi, który się okopuje.
// Ludzkie miejsca prowadzi bot testowy (ten sam silnik decyzji co AI, profil danej kultury),
// opcjonalnie z dodatkową budową wież, jak u gracza grającego defensywnie.
// Użycie: npm run balance:ai -- [--seeds=6] [--minutes=90] [--mode=pve|turtle|pvp|pvp-turtle|ffa] [--json=plik]
// pvp: dwóch ludzi bez AI; pvp-turtle: jeden z nich dobudowuje wieże.
// Plik działa także na starszej wersji kodu (porównanie przed/po).
import { writeFileSync } from 'node:fs';
import { BUILDINGS } from '../src/content/buildings';
import { FACTIONS } from '../src/content/factions';
import { UNITS } from '../src/content/units';
import { placeBuilding, placementError } from '../src/sim/build';
import { createWorld } from '../src/sim/mapgen';
import { prime, tick } from '../src/sim/sim';
import type { GameState } from '../src/sim/types';
import { dist, fxQueue } from '../src/sim/world';

const arg = (name: string, fallback: string) => process.argv.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3) ?? fallback;
const SEEDS = Number(arg('seeds', '6'));
const MINUTES = Number(arg('minutes', '90'));
const MODE = arg('mode', 'pve');
const FIRST = Number(arg('first', '1'));
// kultury ludzkich miejsc, np. --cultures=spore,glass (domyślnie Dom Czuwania)
const CULTURES = arg('cultures', 'kin,kin').split(',');

// profil bota testowego: odpowiada mniej więcej aktywnemu graczowi bez mikrozarządzania
// (Taran trafia do armii tylko wtedy, gdy plik działa na wersji, która go zna)
const kit = (unit: string, weight: number) => (UNITS[unit] ? [{ unit, weight }] : []);
FACTIONS.kin.ai = { aggression: 0.9, maxSettlements: 6, army: [{ unit: 'warden', weight: 2 }, { unit: 'slinger', weight: 2 }, ...kit('ram', 0.4)], playerBias: 0 };

// PvP: boty wszystkich kultur grają tym samym stylem, różni je tylko skład armii,
// żeby porównywać cywilizacje, a nie charaktery AI
if (MODE.startsWith('pvp')) {
  const same = { aggression: 0.9, maxSettlements: 6, playerBias: 0 };
  FACTIONS.kin.ai = { ...same, army: [{ unit: 'warden', weight: 2 }, { unit: 'slinger', weight: 2 }, ...kit('rider', 1), ...kit('mistwalker', 0.8), ...kit('ram', 0.4), ...kit('horn', 0.3), ...kit('lanternkeeper', 0.3)] };
  FACTIONS.spore.ai = { ...same, army: [{ unit: 'sporeling', weight: 2 }, { unit: 'spitter', weight: 1.5 }, { unit: 'bloater', weight: 1 }, ...kit('rootguard', 1), ...kit('burster', 0.5), ...kit('sporemother', 0.3)] };
  FACTIONS.glass.ai = { ...same, army: [{ unit: 'shard', weight: 2 }, { unit: 'mirror', weight: 1 }, { unit: 'colossus', weight: 1 }, { unit: 'choir', weight: 0.5 }, ...kit('lens', 0.35), ...kit('prism', 0.3)] };
}

const botAi = () => ({ thinkAt: 3, attackAt: 600, attacks: 0, targetSettlementId: null, lastExpand: 0, sporeAt: 90, demandAt: 1e9, expedition: null, diploAt: 1e9 });

/** bot defensywny: dobudowuje wieże na granicy od strony najbliższego wroga */
function turtle(s: GameState, f: number): void {
  const mine = s.settlements.filter((st) => st.faction === f);
  for (const st of mine) {
    const have = s.buildings.filter((b) => b.settlementId === st.id && b.type === 'tower').length;
    if (have >= 8) continue;
    const enemy = s.settlements.filter((o) => o.faction !== f).sort((a, b) => dist(a.x, a.y, st.x, st.y) - dist(b.x, b.y, st.x, st.y))[0];
    if (!enemy) continue;
    let best: [number, number] | null = null;
    let bs = Infinity;
    for (let dy = -5; dy <= 5; dy++)
      for (let dx = -5; dx <= 5; dx++) {
        const x = st.x + dx;
        const y = st.y + dy;
        if (placementError(s, f, 'tower', x, y)) continue;
        const sc = dist(x, y, enemy.x, enemy.y);
        if (sc < bs) {
          bs = sc;
          best = [x, y];
        }
      }
    if (best && placeBuilding(s, f, 'tower', best[0], best[1])) return;
  }
}

interface Snapshot {
  minute: number;
  factions: { id: number; name: string; human: boolean; alive: boolean; settlements: number; pop: number; army: number; towers: number; walls: number; siege: number; discoveries: number; attacks: number; captured: number; kills: number; lost: number; ess: number; rituals?: number; heroes?: number; sites?: number }[];
}

function snapshot(s: GameState, humans: number[]): Snapshot {
  return {
    minute: Math.round(s.time / 60),
    factions: s.factions
      .filter((f) => f.id !== 3)
      .map((f) => {
        const st = s.settlements.filter((x) => x.faction === f.id);
        return {
          id: f.id,
          name: f.defId,
          human: humans.includes(f.id),
          alive: f.alive,
          settlements: st.length,
          pop: Math.round(st.reduce((a, b) => a + b.pop, 0)),
          army: s.units.filter((u) => u.faction === f.id && !UNITS[u.type].canFound && UNITS[u.type].dmg > 0).length,
          towers: s.buildings.filter((b) => b.faction === f.id && BUILDINGS[b.type].attack).length,
          walls: s.buildings.filter((b) => b.faction === f.id && (BUILDINGS[b.type] as { wall?: boolean }).wall).length,
          siege: s.units.filter((u) => u.faction === f.id && (UNITS[u.type].siege ?? 1) >= 2 || u.faction === f.id && ['ram', 'burster', 'lens'].includes(u.type)).length,
          discoveries: f.discoveries.length,
          attacks: f.ai?.attacks ?? 0,
          captured: f.stats.captured,
          kills: f.stats.kills,
          lost: f.stats.unitsLost,
          ess: Math.round(f.res.ess),
          rituals: Object.entries(f.flags).filter(([k]) => k.startsWith('ritn:')).reduce((a, [, v]) => a + v, 0),
          heroes: s.units.filter((u) => u.faction === f.id && UNITS[u.type].hero).length + Object.keys(f.flags).filter((k) => k.startsWith('hero:')).length,
          // trzymane miejsca mocy (starsze wersje kodu nie mają władania: 0)
          sites: s.sites.filter((x) => (x as { hold?: { held: boolean; f: number } }).hold?.held && (x as { hold?: { f: number } }).hold!.f === f.id).length,
        };
      }),
  };
}

interface Game {
  seed: number;
  mode: string;
  endMinute: number;
  outcome: string | null;
  winner: number | null;
  eliminated: { id: number; name: string; minute: number }[];
  snapshots: Snapshot[];
}

function play(seed: number): Game {
  const mp = MODE !== 'ffa';
  const pvp = MODE.startsWith('pvp');
  const s = createWorld(seed, 0.85, mp ? { names: ['Bot A', 'Bot B'], aiCount: pvp ? 0 : 2, legacyCultures: CULTURES } : undefined);
  const humans = mp ? s.multiplayer!.humans : [0];
  for (const f of humans) {
    s.factions[f].ai = botAi();
  }
  prime(s);
  const snaps: Snapshot[] = [];
  const eliminated: Game['eliminated'] = [];
  const steps = MINUTES * 600;
  for (let i = 0; i < steps; i++) {
    if (s.events.length) s.events = [];
    tick(s);
    fxQueue.length = 0;
    if (MODE === 'turtle' && i % 50 === 0) for (const f of humans) if (s.factions[f].alive) turtle(s, f);
    if (MODE === 'pvp-turtle' && i % 50 === 0 && s.factions[humans[1]].alive) turtle(s, humans[1]);
    for (const f of s.factions) if (!f.alive && f.id !== 3 && !eliminated.some((e) => e.id === f.id) && (mp ? humans.includes(f.id) || f.id === 1 || f.id === 2 : true) && s.time > 1) {
      if (s.settlements.some((st) => st.faction === f.id)) continue;
      eliminated.push({ id: f.id, name: f.defId, minute: Math.round(s.time / 6) / 10 });
    }
    if (i % 3000 === 0) snaps.push(snapshot(s, humans));
    if (s.outcome) break;
  }
  snaps.push(snapshot(s, humans));
  return {
    seed,
    mode: MODE,
    endMinute: Math.round(s.time / 6) / 10,
    outcome: s.outcome?.reason ?? null,
    winner: s.multiplayer?.winner ?? null,
    eliminated: eliminated.filter((e) => e.minute > 0.1),
    snapshots: snaps,
  };
}

const games: Game[] = [];
const t0 = Date.now();
for (let k = 0; k < SEEDS; k++) {
  const g = play(FIRST + k * 7919);
  games.push(g);
  const last = g.snapshots[g.snapshots.length - 1];
  console.log(`seed ${g.seed} koniec ${g.endMinute} min ${g.outcome ?? '(bez rozstrzygnięcia)'} | eliminacje: ${g.eliminated.map((e) => `${e.name}#${e.id}@${e.minute}`).join(', ') || 'brak'}`);
  for (const f of last.factions) console.log(`   ${f.name}#${f.id}${f.human ? '*' : ' '} ${f.alive ? 'żyje' : 'pokonana'} osady ${f.settlements} lud ${f.pop} armia ${f.army} wieże ${f.towers} mury ${f.walls} machiny ${f.siege} odkr ${f.discoveries} wyprawy ${f.attacks} zdobycze ${f.captured} esencja ${f.ess} rytuały ${f.rituals ?? 0} bohater ${f.heroes ?? 0} miejsca ${f.sites ?? 0}`);
}
console.log(`czas ${((Date.now() - t0) / 1000).toFixed(0)} s`);
const out = arg('json', '');
if (out) writeFileSync(out, JSON.stringify({ mode: MODE, minutes: MINUTES, games }, null, 1));
