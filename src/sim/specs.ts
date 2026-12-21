import { buildingTerrain, factionBuilding } from './factions/buildings';
// Specjalizacje osad i bonusy z położenia budynków.
import { cultureTerrainFor } from '../content/buildings';
import { CAPSTONE_FACTOR, SPECS, SPEC_LIST, type SpecDef } from '../content/specs';
import { T } from '../content/terrain';
import type { Building, GameState, Settlement } from './types';
import { UNITS } from '../content/units';
import { derived } from './world';
import { forestReach, tierOf, workLands, workStorage } from './works';
import { mountsOn } from './herds-rules';
import { minesOn } from './mines-rules';
import { IRON, MINING } from '../content/mines';

type NumKey = 'food' | 'mat' | 'ess' | 'mist' | 'convert' | 'growth' | 'garrison' | 'trainTime' | 'towerDmg' | 'buildCost' | 'iron';

export function specOf(st: Settlement | undefined): SpecDef | null {
  return st?.spec ? SPECS[st.spec] ?? null : null;
}

/** specjalizacje dostępne w tym świecie (Stadnina tylko z hodowlą wierzchowców, Gwarectwo tylko ze złożami rudy) */
export function specList(s: GameState): SpecDef[] {
  return SPEC_LIST.filter((sp) => (!sp.mountsOnly || mountsOn(s)) && (!sp.minesOnly || minesOn(s)));
}

export function specAvailable(s: GameState, id: string | null | undefined): boolean {
  return !!id && specList(s).some((sp) => sp.id === id);
}

/** zaplecze Koszar pasujące do specjalizacji w tym świecie (Spichlerz z hodowlą: Lazaret zamiast Stajni; Gwarectwo: brak) */
export function specAffinity(s: GameState, sp: SpecDef): string | null {
  return (mountsOn(s) && sp.mounts?.affinity) || sp.affinity || null;
}

/** co specjalizacja daje wojsku osady w tym świecie */
export function specWar(s: GameState, sp: SpecDef): string {
  return (mountsOn(s) && sp.mounts?.war) || sp.war;
}

/** mnożnik z specjalizacji (1 = brak). W Warowni premia jest większa o CAPSTONE_FACTOR. */
export function specMult(st: Settlement | undefined, key: NumKey): number {
  const spec = specOf(st);
  const v = spec?.[key];
  if (v === undefined) return 1;
  return (st?.level ?? 1) >= 3 ? 1 + (v - 1) * CAPSTONE_FACTOR : v;
}

export function isCapstone(st: Settlement | undefined, spec: string): boolean {
  return st?.spec === spec && (st.level ?? 1) >= 3;
}

// ------------------------------------------------------------ położenie

export interface SiteBonus {
  label: string;
  /** mnożnik wydajności (1 = neutralny) */
  mult: number;
}

function at(s: GameState, x: number, y: number): Building | undefined {
  return derived(s).tileBuilding.get(y * s.map.w + x);
}

/** ile gotowych budynków danego typu stoi obok (8 sąsiadów), z wyłączeniem samego pola */
export function neighbours(s: GameState, type: string, x: number, y: number, faction: number, selfId = -1): number {
  let n = 0;
  for (let dy = -1; dy <= 1; dy++)
    for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue;
      const b = at(s, x + dx, y + dy);
      if (b && b.id !== selfId && b.type === type && b.faction === faction && b.progress >= 1) n++;
    }
  return n;
}

/**
 * dostępność lasu w obrębie 5×5: pola leśne (z uwzględnieniem wyrąbu) i wzgórza. Większy zasięg
 * (Leśniczówka, promień 3) jest przeliczany na skalę 5×5: rzadszy las daje tyle samo co dawniej.
 */
export function forestAvail(s: GameState, x: number, y: number, r = 2): number {
  const { w, h, terrain, cut } = s.map;
  let a = 0;
  for (let dy = -r; dy <= r; dy++)
    for (let dx = -r; dx <= r; dx++) {
      const xx = x + dx;
      const yy = y + dy;
      if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
      const i = yy * w + xx;
      if (terrain[i] === T.FOREST) a += 1 - (cut?.[i] ?? 0);
      else if (terrain[i] === T.HILLS) a += 0.7;
    }
  return r === 2 ? a : (a * 25) / (2 * r + 1) ** 2;
}

export function forestFactor(avail: number): number {
  return Math.max(0.45, Math.min(1.25, 0.45 + avail * 0.08));
}

export const CLUSTER_STEP = 0.12;
export const CLUSTER_MAX = 3;

/** bonusy z otoczenia dla budynku, który stoi (lub stanąłby) na danym polu */
export function siteBonuses(s: GameState, type: string, x: number, y: number, faction: number, selfId = -1): SiteBonus[] {
  const out: SiteBonus[] = [];
  // rozbudowany zakład (sim/works) zmienia sposób pracy: łany Zagrody, zasięg Leśniczówki
  const self = selfId >= 0 ? (derived(s).byId.get(selfId) as Building | undefined) : undefined;
  const def = factionBuilding(s, faction, type, self?.origin);
  const tier = self ? tierOf(s, self) : null;
  if (type === 'farm' || type === 'nets') {
    const lands = tier?.fields ? workLands(s, self!).length : 0;
    const n = Math.min(tier?.fields ?? CLUSTER_MAX, neighbours(s, type, x, y, faction, selfId) + lands);
    if (n > 0) out.push({ label: lands ? `Sąsiednie pola i łany (${n})` : `Sąsiednie ${type === 'farm' ? 'pola' : 'sieci'} (${n})`, mult: 1 + CLUSTER_STEP * n });
  }
  const hub = hubFor(s, type, x, y, faction);
  const hubDef = hub ? factionBuilding(s, hub.faction, hub.type, hub.origin) : undefined;
  if (hubDef?.hub && hubDef.hub.mult !== 1) out.push({ label: `${hubDef.name} w pobliżu`, mult: hubDef.hub.mult });
  if (type === 'lumber' && def.yield) {
    const fac = s.factions[faction];
    const rule = self ? buildingTerrain(s, self) : cultureTerrainFor(def, fac.defId, fac.discoveries);
    if (rule?.forestIndependent?.includes(s.map.terrain[y * s.map.w + x])) {
      out.push({ label: rule.placement ?? 'Materiały ze szkliwa: bez wyrębu i zależności od lasu', mult: 1 });
    } else {
      const reach = self ? forestReach(s, self) : 2;
      const a = forestAvail(s, x, y, reach);
      const f = forestFactor(a);
      const where = reach > 2 ? ` (zasięg ${reach})` : '';
      out.push({ label: (f >= 1 ? 'Gęsty las wokół' : f > 0.7 ? 'Rzadszy las wokół' : 'Prawie wyrąbany las') + where, mult: f });
    }
  }
  return out;
}

/** najbliższe centrum dzielnicy, które wzmacnia budynek tego typu na tym polu */
export function hubFor(s: GameState, type: string, x: number, y: number, faction: number): Building | null {
  for (const b of s.buildings) {
    const h = factionBuilding(s, b.faction, b.type, b.origin).hub;
    if (!h || b.faction !== faction || b.progress < 1 || !h.types.includes(type)) continue;
    if (Math.hypot(b.x - x, b.y - y) <= h.radius + 0.5) return b;
  }
  return null;
}

export function siteMult(s: GameState, type: string, x: number, y: number, faction: number, selfId = -1): number {
  return siteBonuses(s, type, x, y, faction, selfId).reduce((a, b) => a * b.mult, 1);
}

/** miejsca mieszkalne jednego budynku z uwzględnieniem sąsiedztwa */
export function buildingHousing(s: GameState, b: Building): number {
  const base = factionBuilding(s, b.faction, b.type, b.origin).housing ?? 0;
  if (b.type !== 'huts' || b.progress < 1) return base;
  let extra = 0;
  if (neighbours(s, 'huts', b.x, b.y, b.faction, b.id) >= 2) extra += 1;
  for (let dy = -2; dy <= 2 && extra < 2; dy++)
    for (let dx = -2; dx <= 2; dx++) {
      const o = at(s, b.x + dx, b.y + dy);
      if (o && o.type === 'shrine' && o.progress >= 1) {
        extra += 1;
        break;
      }
    }
  return base + extra;
}

// ------------------------------------------------------------ dowodzenie

/** oznaczenie placówki ponad władzą (realmTick); bez importu sim/realm, który zależy od world */
function beyond(s: GameState, st: Settlement): boolean {
  return s.factions[st.faction]?.flags[`beyond${st.id}`] !== undefined;
}

export const COMMAND_BASE = 8;
export const COMMAND_PER_LEVEL = 5;

export function commandCap(s: GameState, f: number): number {
  let c = 0;
  for (const st of s.settlements) {
    // placówka ponad władzą (sim/realm) nie wystawia załóg
    if (st.faction !== f || beyond(s, st)) continue;
    c += COMMAND_BASE + COMMAND_PER_LEVEL * ((st.level ?? 1) - 1);
    const spec = specOf(st);
    if (spec?.command) c += Math.round(spec.command * ((st.level ?? 1) >= 3 ? 1.6 : 1));
  }
  return c;
}

export function commandBreakdown(s: GameState, f: number): { army: number; queued: number; towers: number; soldiers: number } {
  const n = { army: 0, queued: 0, towers: 0, soldiers: 0 };
  // załogi wież: obrona i armia korzystają z tego samego limitu
  for (const b of s.buildings) if (b.faction === f) n.towers += factionBuilding(s, b.faction, b.type, b.origin).command ?? 0;
  for (const u of s.units) if (u.faction === f && !UNITS[u.type].tags.includes('civil')) { n.army += UNITS[u.type].pop; n.soldiers++; }
  for (const st of s.settlements)
    if (st.faction === f) for (const q of st.queue) if (!UNITS[q.unit].tags.includes('civil')) n.queued += UNITS[q.unit].pop;
  return n;
}

export function commandUsed(s: GameState, f: number): number {
  const n = commandBreakdown(s, f);
  return n.army + n.queued + n.towers;
}

export function scaledCost<T extends Partial<Record<'food' | 'mat' | 'ess', number>>>(st: Settlement | undefined, cost: T): T {
  const m = specMult(st, 'buildCost');
  if (m === 1) return cost;
  const out: Record<string, number> = {};
  for (const [k, v] of Object.entries(cost)) out[k] = Math.max(1, Math.round((v as number) * m));
  return out as T;
}

/** pojemność magazynów żywności i materiałów (oraz żelaza w światach z kopalniami): rośnie z rozwojem osad */
export function storageCap(s: GameState, f: number, res: 'food' | 'mat' | 'iron'): number {
  if (res === 'iron') return ironCap(s, f);
  let c = 150;
  for (const st of s.settlements) {
    if (st.faction !== f || beyond(s, st)) continue;
    c += 100 * (st.level ?? 1);
    if (res === 'food' && st.spec === 'granary') c += 150 * ((st.level ?? 1) - 1);
    if (res === 'mat' && st.spec === 'forge') c += 150 * ((st.level ?? 1) - 1);
  }
  return c + workStorage(s, f, res);
}

/** magazyn żelaza (sim/mines): podstawa, poziomy osad objętych władzą i dodatek Gwarectwa; bez kopalń zero */
export function ironCap(s: GameState, f: number): number {
  if (!minesOn(s)) return 0;
  const k = IRON.storage;
  let c = k.base;
  for (const st of s.settlements) {
    if (st.faction !== f || beyond(s, st)) continue;
    c += k.perLevel * (st.level ?? 1);
    if (st.spec === MINING) c += k.guild * ((st.level ?? 1) - 1);
  }
  return c;
}
