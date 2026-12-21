// Laboratorium oblężeń: kontrolowana mapa, prawdziwa symulacja walki.
// Mierzy, ile kosztuje i jak długo trwa przełamanie obrony z wież, wojska i garnizonu.
// Użycie: npm run balance:siege -- [--seeds=3] [--json=plik] [--quick]
// Ten sam plik można uruchomić na starszej wersji kodu (porównanie przed/po).
import { writeFileSync } from 'node:fs';
import { BUILDINGS } from '../src/content/buildings';
import { T } from '../src/content/terrain';
import { UNITS } from '../src/content/units';
import { TOWER_TIERS } from '../src/content/siege';
import { createSettlement, spawnUnit } from '../src/sim/build';
import { createWorld } from '../src/sim/mapgen';
import { flagsFor } from '../src/sim/player';
import { prime, tick } from '../src/sim/sim';
import type { Building, GameState } from '../src/sim/types';
import { orderUnit } from '../src/sim/units';
import { derived, fxQueue, garrisonMax, newId, rebuildIndex } from '../src/sim/world';

const arg = (name: string, fallback: string) => process.argv.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3) ?? fallback;
const SEEDS = Number(arg('seeds', '3'));
const QUICK = process.argv.includes('--quick');
const LIMIT = Number(arg('minutes', '8')) * 60;

const DEF = 0;
const ATT = 4;

interface Defense {
  id: string;
  label: string;
  rows: number;
  /** zwarty blok wież (kolumny × wiersze) zamiast rzadkich szeregów */
  block?: [number, number];
  fortress: boolean;
  armory: boolean;
  ramparts: boolean;
  wardens: number;
  slingers: number;
  /** kwadratowy pierścień murów o tym promieniu wokół osady (brama od strony obrońcy) */
  walls?: number;
  /** ile wież (od pierwszego szeregu) przebudowano w Wieże Miotające (sim/siege, światy z żelazem) */
  throwers?: number;
}

interface Army {
  id: string;
  label: string;
  faction: 'kin' | 'spore' | 'glass';
  mix: { unit: string; share: number }[];
  discoveries?: string[];
  /** machiny ostrzeliwują obronę, a reszta czeka poza zasięgiem wież i rusza po zniszczeniu pierwszego szeregu albo po 4 minutach */
  standoff?: boolean;
}

const DEFENSES: Defense[] = [
  { id: 'bare', label: 'Gród bez wież', rows: 0, fortress: false, armory: false, ramparts: false, wardens: 0, slingers: 0 },
  { id: 'row1', label: '1 szereg wież', rows: 1, fortress: false, armory: false, ramparts: false, wardens: 0, slingers: 0 },
  { id: 'row2', label: '2 szeregi wież', rows: 2, fortress: false, armory: false, ramparts: false, wardens: 0, slingers: 0 },
  { id: 'row3', label: '3 szeregi wież', rows: 3, fortress: false, armory: false, ramparts: false, wardens: 0, slingers: 0 },
  { id: 'row3arm', label: '3 szeregi + Twierdza, Zbrojownia, Wały', rows: 3, fortress: true, armory: true, ramparts: true, wardens: 0, slingers: 0 },
  { id: 'block', label: 'Zwarty blok 4×5 wież', rows: 0, block: [4, 5], fortress: false, armory: false, ramparts: false, wardens: 0, slingers: 0 },
  { id: 'blockarm', label: 'Zwarty blok 4×5 + Twierdza, Zbrojownia, Wały', rows: 0, block: [4, 5], fortress: true, armory: true, ramparts: true, wardens: 0, slingers: 0 },
  { id: 'row2army', label: '2 szeregi + 12 obrońców', rows: 2, fortress: false, armory: false, ramparts: false, wardens: 6, slingers: 6 },
  { id: 'row3full', label: '3 szeregi + Twierdza/Zbrojownia/Wały + 12 obrońców', rows: 3, fortress: true, armory: true, ramparts: true, wardens: 6, slingers: 6 },
  { id: 'row2wall', label: '2 szeregi wież w pierścieniu murów', rows: 2, fortress: false, armory: false, ramparts: false, wardens: 0, slingers: 0, walls: 9 },
  { id: 'fullwall', label: '3 szeregi + Twierdza/Zbrojownia/Wały + 12 obrońców + mury', rows: 3, fortress: true, armory: true, ramparts: true, wardens: 6, slingers: 6, walls: 9 },
  // wieże miotające (żelazo): pierwszy szereg przebudowany
  { id: 'row2throw', label: '2 szeregi, pierwszy miotający', rows: 2, fortress: false, armory: false, ramparts: false, wardens: 0, slingers: 0, throwers: 7 },
  { id: 'row2wallthrow', label: '2 szeregi w murach, pierwszy miotający', rows: 2, fortress: false, armory: false, ramparts: false, wardens: 0, slingers: 0, walls: 9, throwers: 7 },
  { id: 'fullwallthrow', label: 'pełna obrona z murami, pierwszy szereg miotający', rows: 3, fortress: true, armory: true, ramparts: true, wardens: 6, slingers: 6, walls: 9, throwers: 7 },
];

const ARMIES: Army[] = [
  { id: 'kin-line', label: 'Czuwający: strażnicy i procarze', faction: 'kin', mix: [{ unit: 'warden', share: 0.5 }, { unit: 'slinger', share: 0.5 }] },
  { id: 'kin-siege', label: 'Czuwający: z Rogami Echa', faction: 'kin', mix: [{ unit: 'warden', share: 0.45 }, { unit: 'slinger', share: 0.3 }, { unit: 'horn', share: 0.25 }], discoveries: ['acoustics'] },
  { id: 'kin-veteran', label: 'Czuwający: Hartowane Ostrza, zielarki', faction: 'kin', mix: [{ unit: 'warden', share: 0.5 }, { unit: 'slinger', share: 0.35 }, { unit: 'herbalist', share: 0.15 }], discoveries: ['temper', 'herbs'] },
  { id: 'spore', label: 'Grzybnia: zarodniki i purchawce', faction: 'spore', mix: [{ unit: 'sporeling', share: 0.6 }, { unit: 'bloater', share: 0.4 }] },
  { id: 'glass', label: 'Szklani: odłamki i kolosy', faction: 'glass', mix: [{ unit: 'shard', share: 0.6 }, { unit: 'colossus', share: 0.4 }] },
  // armie z nowymi machinami (dostępne od Grodu, bez ukrytych odkryć)
  { id: 'kin-ram', label: 'Czuwający: z Taranami', faction: 'kin', mix: [{ unit: 'warden', share: 0.45 }, { unit: 'slinger', share: 0.35 }, { unit: 'ram', share: 0.2 }] },
  { id: 'spore-burst', label: 'Grzybnia: z Pękaczami', faction: 'spore', mix: [{ unit: 'sporeling', share: 0.45 }, { unit: 'bloater', share: 0.3 }, { unit: 'burster', share: 0.25 }] },
  { id: 'glass-lens', label: 'Szklani: z Soczewnicami', faction: 'glass', mix: [{ unit: 'shard', share: 0.55 }, { unit: 'colossus', share: 0.3 }, { unit: 'lens', share: 0.15 }] },
  // światy z żelazem: katapulty zamiast Rogów Echa, z taranami i bez
  { id: 'kin-cat', label: 'Ludzie: z katapultami', faction: 'kin', mix: [{ unit: 'warden', share: 0.45 }, { unit: 'slinger', share: 0.3 }, { unit: 'catapult', share: 0.25 }], discoveries: ['acoustics'] },
  { id: 'kin-catram', label: 'Ludzie: katapulty i tarany', faction: 'kin', mix: [{ unit: 'warden', share: 0.4 }, { unit: 'slinger', share: 0.25 }, { unit: 'catapult', share: 0.2 }, { unit: 'ram', share: 0.15 }], discoveries: ['acoustics'] },
  { id: 'kin-catwait', label: 'Ludzie: katapulty ostrzeliwują, wojsko czeka', faction: 'kin', mix: [{ unit: 'warden', share: 0.45 }, { unit: 'slinger', share: 0.3 }, { unit: 'catapult', share: 0.25 }], discoveries: ['acoustics'], standoff: true },
  { id: 'kin-hornwait', label: 'Ludzie: Rogi Echa ostrzeliwują, wojsko czeka', faction: 'kin', mix: [{ unit: 'warden', share: 0.45 }, { unit: 'slinger', share: 0.3 }, { unit: 'horn', share: 0.25 }], discoveries: ['acoustics'], standoff: true },
];

const SIZES = arg('sizes', '') ? arg('sizes', '').split(',').map(Number) : QUICK ? [30] : [20, 40, 60];
// zawężenie do wybranych obron i armii: --defenses=row3full,fullwall --armies=spore,spore-burst
const pick = <T extends { id: string }>(list: T[], name: string): T[] => {
  const ids = arg(name, '').split(',').filter(Boolean);
  return ids.length ? list.filter((x) => ids.includes(x.id)) : list;
};

function arena(seed: number): GameState {
  const s = createWorld(seed, 0.85, { names: ['Obrońca', 'Napastnik'], aiCount: 2 });
  const { w, h } = s.map;
  for (let i = 0; i < w * h; i++) {
    s.map.terrain[i] = T.MEADOW;
    s.map.elev[i] = 0.8;
    s.map.silt[i] = 0;
    s.map.creep[i] = -1;
    s.map.cut[i] = 0;
  }
  s.units = [];
  s.buildings = [];
  s.settlements = [];
  s.sites = [];
  s.events = [];
  for (const f of s.factions) {
    if (f.ai) f.ai = null;
    f.res = { food: 9000, mat: 9000, ess: 9000 };
  }
  for (const f of s.multiplayer!.humans) Object.assign(flagsFor(s, f), { nextCalm: 1e9, nextGlassRain: 1e9, nextCaravan: 1e9, nextEclipse: 1e9 });
  Object.assign(s.flags, { nextCalm: 1e9, nextGlassRain: 1e9, nextCaravan: 1e9, nextEclipse: 1e9 });
  for (const p of Object.values(s.multiplayer!.players)) p.explored.fill(1);
  return s;
}

function building(s: GameState, type: string, f: number, sid: number, x: number, y: number): Building {
  const b: Building = { id: newId(s), type, faction: f, settlementId: sid, x, y, progress: 1, workers: 0, hp: BUILDINGS[type].hp, cooldown: 0, lastAttacked: -99 };
  s.buildings.push(b);
  return b;
}

/** wartość zasobów: Esencja ×2, żelazo ×3 (rzadki towar z kopalń) */
const value = (c: Partial<Record<'food' | 'mat' | 'ess' | 'iron', number>>) => (c.food ?? 0) + (c.mat ?? 0) + 2 * (c.ess ?? 0) + 3 * (c.iron ?? 0);
function cost(unit: string): number {
  return value(UNITS[unit].cost);
}

function towerCost(): number {
  return value(BUILDINGS.tower.cost);
}

interface Result {
  defense: string;
  army: string;
  size: number;
  seed: number;
  captured: boolean;
  seconds: number;
  attackersLost: number;
  attackCost: number;
  attackLostCost: number;
  towers: number;
  towersLost: number;
  defenseCost: number;
  defendersLost: number;
}

function run(defense: Defense, army: Army, size: number, seed: number): Result {
  const s = arena(seed);
  const attFaction = army.faction === 'kin' ? ATT : army.faction === 'spore' ? 1 : 2;
  for (const f of s.factions) f.alive = f.id === DEF || f.id === attFaction || f.id === 3;
  s.factions[attFaction].discoveries = [...(army.discoveries ?? [])];
  s.factions[DEF].discoveries = defense.ramparts ? ['ramparts'] : [];

  const cy = Math.floor(s.map.h / 2);
  const home = createSettlement(s, DEF, 70, cy, true);
  home.pop = 40;
  home.level = defense.fortress ? 3 : 2;
  home.spec = defense.fortress ? 'fortress' : 'granary';
  // zaplecze ataku: osada, żeby frakcja żyła i miała gdzie się leczyć
  const base = createSettlement(s, attFaction, 12, cy, true);
  base.pop = 30;
  base.level = 2;
  base.spec = 'granary';

  let towers = 0;
  for (let r = 0; r < defense.rows; r++) {
    const x = 66 - r * 2;
    for (let y = cy - 6; y <= cy + 6; y += 2) {
      building(s, 'tower', DEF, home.id, x, y + (r % 2));
      towers++;
    }
  }
  if (defense.block) {
    const [cols, rows] = defense.block;
    for (let c = 0; c < cols; c++)
      for (let r = 0; r < rows; r++) {
        building(s, 'tower', DEF, home.id, 63 + c, cy - 2 + r);
        towers++;
      }
  }
  if (defense.armory) building(s, 'armory', DEF, home.id, 67, cy + 1);
  let defenseCost = towers * towerCost();
  // przebudowa najbardziej wysuniętych wież w miotające (wspólny limit wież: to te same wieże)
  const front = s.buildings.filter((b) => b.type === 'tower' && b.faction === DEF).sort((a, b) => a.x - b.x || a.y - b.y).slice(0, defense.throwers ?? 0);
  for (const b of front) { b.tier = 2; defenseCost += value(TOWER_TIERS[0].cost); }
  if (defense.walls) {
    const r = defense.walls;
    for (let y = cy - r; y <= cy + r; y++)
      for (let x = home.x - r; x <= home.x + r; x++) {
        if (Math.max(Math.abs(x - home.x), Math.abs(y - cy)) !== r) continue;
        const type = x === home.x + r && y === cy ? 'gate' : 'wall';
        building(s, type, DEF, home.id, x, y);
        defenseCost += (BUILDINGS[type].cost.mat ?? 0);
      }
  }
  for (let i = 0; i < defense.wardens + defense.slingers; i++) {
    const type = i < defense.wardens ? 'warden' : 'slinger';
    const u = spawnUnit(s, type, DEF, 63.5 - (i % 2), cy - 5.5 + i);
    u.guardX = u.x;
    u.guardY = u.y;
    defenseCost += cost(type);
  }
  rebuildIndex(s);
  prime(s);
  home.garrison = garrisonMax(s, home);
  base.garrison = garrisonMax(s, base);
  derived(s).territoryDirty = true;
  const initialTowers = s.buildings.filter((b) => b.type === 'tower' && b.faction === DEF).length;
  const defenders = s.units.filter((u) => u.faction === DEF).length;

  const attackers: number[] = [];
  let attackCost = 0;
  let k = 0;
  for (const m of army.mix) {
    const n = Math.round(size * m.share);
    for (let i = 0; i < n; i++, k++) {
      const u = spawnUnit(s, m.unit, attFaction, 22 + (k % 6) * 0.7, cy - 4 + Math.floor(k / 6) * 0.7);
      attackers.push(u.id);
      attackCost += cost(m.unit);
    }
  }
  // przy odstępie wojsko staje 10 pól przed najbardziej wysuniętą wieżą (poza zasięgiem także wieży miotającej)
  const frontX = Math.min(home.x - 4, ...s.buildings.filter((b) => b.faction === DEF && BUILDINGS[b.type].attack).map((b) => b.x)) - 10;
  const waiting = new Set<number>();
  for (const id of attackers) {
    const u = derived(s).byId.get(id) as (typeof s.units)[number];
    const machine = (UNITS[u.type].siege ?? 1) >= 2;
    if (army.standoff && !machine) { orderUnit(s, u, { kind: 'move', x: frontX, y: Math.round(u.y) }); waiting.add(id); }
    else orderUnit(s, u, { kind: 'amove', x: home.x, y: home.y });
  }
  fxQueue.length = 0;
  let captured = false;
  let firstBreach = -1;
  const walls0 = derived(s).wallCount;
  const firstRow = () => s.buildings.filter((b) => b.faction === DEF && BUILDINGS[b.type].attack && b.x <= frontX + 12).length;
  while (s.time < LIMIT) {
    tick(s);
    fxQueue.length = 0;
    if (waiting.size && (firstRow() === 0 || s.time > 240)) {
      for (const id of waiting) { const u = derived(s).byId.get(id) as (typeof s.units)[number] | undefined; if (u && u.hp > 0) orderUnit(s, u, { kind: 'amove', x: home.x, y: home.y }); }
      waiting.clear();
    }
    if (firstBreach < 0 && derived(s).wallCount < walls0) firstBreach = s.time;
    if (home.faction !== DEF) {
      captured = true;
      break;
    }
    if (!s.units.some((u) => u.faction === attFaction)) break;
  }
  if (process.argv.includes('--debug')) {
    const left = s.units.filter((u) => u.faction === attFaction);
    console.log(`[${defense.id}/${army.id}] garnizon ${home.garrison.toFixed(0)} mury ${derived(s).wallCount} pierwszy wyłom ${firstBreach.toFixed(1)} s, koniec ${s.time.toFixed(0)} s`);
    for (const u of left) console.log(`  ${u.type} (${u.x.toFixed(1)},${u.y.toFixed(1)}) hp ${u.hp.toFixed(0)} rozkaz ${u.order?.kind ?? '-'} cel ${u.autoTarget ?? '-'} wyłom ${u.breach ?? '-'} ścieżka ${u.pathIdx}/${u.path.length}`);
  }
  const alive = new Set(s.units.map((u) => u.id));
  let lostCost = 0;
  let lost = 0;
  for (const id of attackers) if (!alive.has(id)) lost++;
  // koszt strat liczony proporcjonalnie do składu
  lostCost = attackers.length ? (attackCost * lost) / attackers.length : 0;
  const towersLeft = s.buildings.filter((b) => b.type === 'tower' && b.faction === DEF).length;
  return {
    defense: defense.id,
    army: army.id,
    size,
    seed,
    captured,
    seconds: Math.round(s.time),
    attackersLost: lost,
    attackCost,
    attackLostCost: Math.round(lostCost),
    towers: initialTowers,
    towersLost: initialTowers - towersLeft,
    defenseCost,
    defendersLost: defenders - s.units.filter((u) => u.faction === DEF).length,
  };
}

const results: Result[] = [];
const t0 = Date.now();
const defenses = pick(DEFENSES, 'defenses');
const armies = pick(ARMIES, 'armies');
for (const d of defenses)
  for (const a of armies)
    for (const size of SIZES)
      for (let seed = 1; seed <= SEEDS; seed++) results.push(run(d, a, size, 1000 + seed));

console.log(`Laboratorium oblężeń: ${results.length} bitew, ${((Date.now() - t0) / 1000).toFixed(1)} s, limit ${LIMIT / 60} min`);
console.log('obrona'.padEnd(10), 'armia'.padEnd(12), 'n'.padStart(3), 'zdobyto'.padStart(8), 'czas s'.padStart(7), 'straty'.padStart(7), 'wieże zn.'.padStart(10), 'koszt strat'.padStart(12), 'koszt obr.'.padStart(11));
for (const d of defenses)
  for (const a of armies)
    for (const size of SIZES) {
      const rs = results.filter((r) => r.defense === d.id && r.army === a.id && r.size === size);
      const avg = (f: (r: Result) => number) => rs.reduce((x, r) => x + f(r), 0) / rs.length;
      const won = rs.filter((r) => r.captured);
      console.log(
        d.id.padEnd(10),
        a.id.padEnd(12),
        String(size).padStart(3),
        `${won.length}/${rs.length}`.padStart(8),
        (won.length ? (won.reduce((x, r) => x + r.seconds, 0) / won.length).toFixed(0) : '-').padStart(7),
        avg((r) => r.attackersLost).toFixed(1).padStart(7),
        `${avg((r) => r.towersLost).toFixed(1)}/${rs[0].towers}`.padStart(10),
        avg((r) => r.attackLostCost).toFixed(0).padStart(12),
        String(rs[0].defenseCost).padStart(11),
      );
    }
const out = arg('json', '');
if (out) writeFileSync(out, JSON.stringify({ limitSeconds: LIMIT, seeds: SEEDS, results }, null, 1));
