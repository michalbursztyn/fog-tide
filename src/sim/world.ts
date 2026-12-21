import { factionRelation } from './factions/relations';
import { factionBuilding } from './factions/buildings';
import { hasResonance } from './resonance';
// Wspólne funkcje pomocnicze i pamięć podręczna danych pochodnych (nie zapisywanych).
import { BUILDINGS } from '../content/buildings';
import { DISCOVERIES, type DiscoveryEffects } from '../content/discoveries';
import { FACTIONS, BEAST_FACTION, type FactionDef } from '../content/factions';
import { isPlayerRace, RACES, ROLE_NAMES, type RaceDef } from '../content/races';
import { UNITS } from '../content/units';
import { TERRAIN } from '../content/terrain';
import type { Building, Faction, FactionId, FoodBalance, Fx, GameState, LogKind, Settlement, Site, Unit } from './types';
import { buildingHousing, isCapstone, specMult } from './specs';
import { activePlayer, humanIds } from './player';

export interface Derived {
  anchor: Uint8Array;
  anchorDirty: boolean;
  territoryDirty: boolean;
  /** rośnie przy każdej zmianie granic (dla renderera) */
  territoryVersion: number;
  terrainVersion: number;
  visible: Uint8Array;
  visions: Record<number, Uint8Array>;
  byId: Map<number, Unit | Building | Settlement | Site>;
  tileBuilding: Map<number, Building>;
  /** bilans zasobów na sekundę dla każdej frakcji (do interfejsu i AI) */
  rates: Record<number, { food: number; mat: number; ess: number }>;
  food: Record<number, FoodBalance>;
  /** rośnie, gdy wyrąb lasu zmienia wygląd pól (dla renderera) */
  cutVersion: number;
  /** rośnie przy każdym przeliczeniu widoczności (renderer maluje mgłę wojny tylko po zmianie) */
  visionVersion: number;
  /** właściciel ukończonego muru, bramy lub wieży na polu (-1: brak); zamyka pole dla ruchu */
  wallOwner: Int16Array;
  /** 1: na polu stoi brama, 0: mur albo nic */
  wallGate: Uint8Array;
  /** liczba ukończonych umocnień zamykających pole (0: wyszukiwanie dróg pomija sprawdzanie murów) */
  wallCount: number;
  /** rośnie przy każdej zmianie murów (renderer łączy odcinki od nowa) */
  wallVersion: number;
  /** multiplayer: frakcje z ukończonym Sercem Ciszy (liczone raz na krok) */
  calm?: { time: number; count: number; factions: number[] };
  /** spójne obszary, do których dojdzie frakcja (sim/regions.ts) */
  regions?: Map<string, { key: string; comp: Int32Array }>;
}

const cache = new WeakMap<GameState, Derived>();

export function derived(s: GameState): Derived {
  let d = cache.get(s);
  if (!d) {
    const n = s.map.w * s.map.h;
    d = {
      anchor: new Uint8Array(n),
      anchorDirty: true,
      territoryDirty: true,
      territoryVersion: 0,
      terrainVersion: 0,
      visible: new Uint8Array(n),
      visions: {},
      byId: new Map(),
      tileBuilding: new Map(),
      rates: {},
      food: {},
      cutVersion: 0,
      visionVersion: 0,
      wallOwner: new Int16Array(n).fill(-1),
      wallGate: new Uint8Array(n),
      wallCount: 0,
      wallVersion: 0,
    };
    cache.set(s, d);
    rebuildIndex(s);
  }
  return d;
}

export const fxQueue: Fx[] = [];
export function emit(fx: Fx): void {
  if (fxQueue.length < 400) fxQueue.push(fx);
}

export function newId(s: GameState): number {
  return s.nextId++;
}

export function idx(s: GameState, x: number, y: number): number {
  return y * s.map.w + x;
}

export function inMap(s: GameState, x: number, y: number): boolean {
  return x >= 0 && y >= 0 && x < s.map.w && y < s.map.h;
}

export function terrainAt(s: GameState, x: number, y: number): number {
  return s.map.terrain[y * s.map.w + x];
}

export function passable(s: GameState, x: number, y: number): boolean {
  return inMap(s, x, y) && TERRAIN[s.map.terrain[y * s.map.w + x]].passable;
}

export function flooded(s: GameState, x: number, y: number): boolean {
  if (!inMap(s, x, y)) return false;
  const i = y * s.map.w + x;
  if (derived(s).anchor[i] !== 0) return false;
  if (s.map.elev[i] < s.tide.level) return true;
  // Zalew Mgły: rytuał zatapia obszar niezależnie od przypływu (Kotwice nadal chronią)
  const z = s.rituals;
  if (z?.length) for (const r of z) if (r.kind === 'flood' && r.until > s.time && (x + 0.5 - r.x) ** 2 + (y + 0.5 - r.y) ** 2 <= r.r * r.r) return true;
  return false;
}

export function dist(ax: number, ay: number, bx: number, by: number): number {
  return Math.hypot(ax - bx, ay - by);
}

// Definicja frakcji z nałożoną oprawą rasy gracza. Mechanika (mods, trainable, startUnits) pochodzi
// zawsze z FACTIONS[defId]; rasa zmienia tylko styl grafiki, nazwy własne i nazwy osad.
const defCache = new WeakMap<Faction, { sig: string; def: FactionDef }>();
export function fdef(s: GameState, f: FactionId): FactionDef {
  const faction = s.factions[f];
  const def = FACTIONS[faction.defId];
  const race = raceOf(s, f);
  if (faction.color === undefined && !race) return def;
  const sig = `${faction.defId}|${faction.race ?? ''}|${faction.color ?? ''}|${faction.css ?? ''}|${faction.name}`;
  const hit = defCache.get(faction);
  if (hit && hit.sig === sig) return hit.def;
  const out: FactionDef = { ...def };
  if (race) Object.assign(out, { style: race.style, short: race.name, desc: race.desc, settlementNames: race.settlementNames, name: faction.name });
  if (faction.color !== undefined) Object.assign(out, { color: faction.color, css: faction.css ?? def.css, name: faction.name });
  defCache.set(faction, { sig, def: out });
  return out;
}

/** rasa gracza (tylko dla frakcji grających wspólnym zestawem zasad) */
export function raceOf(s: GameState, f: FactionId): RaceDef | null {
  const faction = s.factions[f];
  return faction && isPlayerRace(faction.race) ? RACES[faction.race] : null;
}

/** nazwa jednostki w rasie frakcji (np. wspólny strzelec to u Krasnoludów Kusznik) */
export function unitName(s: GameState, f: FactionId, type: string): string {
  return raceOf(s, f)?.units[type]?.name ?? UNITS[type].name;
}

/** nazwy ludów w liczbie mnogiej: rasy graczy w singleplayerze i Szklani Pielgrzymi */
const PLURAL_NAMES = new Set([...Object.values(RACES).map((r) => r.name), FACTIONS.glass.name]);

/** nazwa frakcji z czasownikiem w zgodnej liczbie (gracz w multiplayerze to jedna osoba) */
export function says(s: GameState, f: FactionId, singular: string, plural: string): string {
  const name = s.factions[f].name;
  return `${name} ${PLURAL_NAMES.has(name) ? plural : singular}`;
}

/** wspólna nazwa funkcji jednostki, jednakowa dla wszystkich ras (pusta dla jednostek SI i stworów) */
export function unitRole(type: string): string {
  return ROLE_NAMES[type] ?? '';
}

/** nazwa budynku w kulturze frakcji (np. Koszary ras graczy to Sporangium Grzybni) */
export function buildingName(s: GameState, f: FactionId, type: string): string {
  return fdef(s, f).buildingNames?.[type] ?? BUILDINGS[type].name;
}

/** czy odkrycie jest w ogóle dostępne dla kultury tej frakcji */
export function discoveryFits(s: GameState, f: FactionId, id: string): boolean {
  const c = DISCOVERIES[id]?.cultures;
  return !c || c.includes(s.factions[f].defId);
}

export function hasDisc(s: GameState, f: FactionId, id: string): boolean {
  return s.factions[f].discoveries.includes(id);
}

export function effect(s: GameState, f: FactionId, key: keyof DiscoveryEffects): number {
  let m = 1;
  for (const d of s.factions[f].discoveries) {
    const v = DISCOVERIES[d]?.effects[key];
    if (typeof v === 'number') m *= v;
  }
  return m;
}

export function hasEffect(s: GameState, f: FactionId, key: keyof DiscoveryEffects): boolean {
  return s.factions[f].discoveries.some((d) => !!DISCOVERIES[d]?.effects[key]);
}

export function hostile(s: GameState, a: FactionId, b: FactionId): boolean {
  if (a === b || a < 0 || b < 0) return false;
  if (a === BEAST_FACTION || b === BEAST_FACTION) return true;
  const fa: Faction = s.factions[a];
  const fb: Faction = s.factions[b];
  if (!fa.alive || !fb.alive) return false;
  return factionRelation(s, a, b) === 'war';
}

export function log(s: GameState, text: string, kind: LogKind = 'info', x?: number, y?: number, toast = false, audience?: number[]): void {
  const actor = activePlayer(s);
  audience ??= actor === undefined ? undefined : [actor];
  s.log.push({ t: s.time, text, kind, ...(x===undefined?{}:{x}), ...(y===undefined?{}:{y}), ...(audience ? { audience } : {}) });
  if (s.log.length > 120) s.log.splice(0, s.log.length - 120);
  if (toast) emit({ kind: 'toast', text, tone: kind, audience: audience??(s.multiplayer?humanIds(s):undefined) });
}

export function rebuildIndex(s: GameState): void {
  const d = cache.get(s);
  if (!d) return;
  d.byId.clear();
  d.tileBuilding.clear();
  for (const u of s.units) d.byId.set(u.id, u);
  for (const b of s.buildings) {
    d.byId.set(b.id, b);
    d.tileBuilding.set(b.y * s.map.w + b.x, b);
  }
  for (const st of s.settlements) d.byId.set(st.id, st);
  for (const site of s.sites) d.byId.set(site.id, site);
  refreshWalls(s, d);
}

/** budowla zamyka swoje pole dla ruchu: mur, brama (dla obcych) i wieża */
export function blocksTile(type: string): boolean {
  const def = BUILDINGS[type];
  return !!def && (!!def.wall || !!def.solid);
}

/**
 * Mapa umocnień z ukończonych murów, bram i wież. Wołana przy każdej przebudowie indeksu, ukończeniu
 * umocnienia i zmianie właściciela osady. Wersja rośnie tylko wtedy, gdy umocnienia naprawdę się zmieniły.
 */
export function refreshWalls(s: GameState, d = derived(s)): void {
  const n = s.map.w * s.map.h;
  if (d.wallOwner.length !== n) {
    d.wallOwner = new Int16Array(n).fill(-1);
    d.wallGate = new Uint8Array(n);
  }
  let count = 0;
  let changed = false;
  for (const b of s.buildings) {
    if (!blocksTile(b.type) || b.progress < 1) continue;
    const i = b.y * s.map.w + b.x;
    const gate = BUILDINGS[b.type].gate ? 1 : 0;
    if (d.wallOwner[i] !== b.faction || d.wallGate[i] !== gate) changed = true;
    d.wallOwner[i] = b.faction;
    d.wallGate[i] = gate;
    count++;
  }
  if (count !== d.wallCount || changed) {
    // usunięte odcinki: pełne czyszczenie i ponowny zapis (mury zmieniają się rzadko)
    d.wallOwner.fill(-1);
    d.wallGate.fill(0);
    for (const b of s.buildings) {
      if (!blocksTile(b.type) || b.progress < 1) continue;
      const i = b.y * s.map.w + b.x;
      d.wallOwner[i] = b.faction;
      d.wallGate[i] = BUILDINGS[b.type].gate ? 1 : 0;
    }
    d.wallCount = count;
    d.wallVersion++;
  }
}

/**
 * Czy brama właściciela `owner` otwiera się przed frakcją `f`: dla właściciela i dla tych, z którymi
 * ma trwały pokój. Rozejm wstrzymuje walkę, ale nie wpuszcza obcego wojska za mury.
 */
export function gateOpen(s: GameState, f: FactionId, owner: FactionId): boolean {
  if (f === owner) return true;
  if (f < 0 || owner < 0) return false;
  const a = s.factions[f];
  const b = s.factions[owner];
  return !!a && !!b && a.alive && b.alive && (factionRelation(s, f, owner) === 'peace' || factionRelation(s, f, owner) === 'alliance');
}

/**
 * Czy umocnienie na polu zamyka drogę jednostce tej frakcji. Brama przepuszcza właściciela i jego
 * stronników w pokoju, wieża i mur nikogo.
 * Zwraca 0: wolne, 1: zamknięte (własny, neutralny albo rozejmowy mur), 2: wrogie umocnienie (można je skruszyć).
 */
export function wallBlock(s: GameState, i: number, f: FactionId): 0 | 1 | 2 {
  const d = derived(s);
  if (!d.wallCount) return 0;
  const o = d.wallOwner[i];
  if (o < 0) return 0;
  if (hostile(s, f, o)) return 2;
  return d.wallGate[i] && gateOpen(s, f, o) ? 0 : 1;
}

export function recomputeAnchor(s: GameState): void {
  const d = derived(s);
  d.anchor.fill(0);
  for (const b of s.buildings) {
    const r = factionBuilding(s,b.faction,b.type,b.origin).anchor;
    if (!r || b.progress < 1) continue;
    for (let y = b.y - r; y <= b.y + r; y++)
      for (let x = b.x - r; x <= b.x + r; x++) if (inMap(s, x, y) && dist(x, y, b.x, b.y) <= r + 0.5) d.anchor[idx(s, x, y)] = 1;
  }
  // Port Mgły w Warowni osłania pola wokół ogniska przed zalaniem
  for (const st of s.settlements) {
    if (!isCapstone(st, 'port')) continue;
    for (let y = st.y - 2; y <= st.y + 2; y++)
      for (let x = st.x - 2; x <= st.x + 2; x++) if (inMap(s, x, y) && dist(x, y, st.x, st.y) <= 2.5) d.anchor[idx(s, x, y)] = 1;
  }
  for(const zone of s.rituals??[])if(zone.kind==='sanctuary'&&zone.until>s.time)
    for(let y=Math.floor(zone.y-zone.r);y<=zone.y+zone.r;y++)for(let x=Math.floor(zone.x-zone.r);x<=zone.x+zone.r;x++)
      if(inMap(s,x,y)&&dist(x+.5,y+.5,zone.x,zone.y)<=zone.r)d.anchor[idx(s,x,y)]=1;
  d.anchorDirty = false;
}

export function settlementById(s: GameState, id: number): Settlement | undefined {
  return s.settlements.find((st) => st.id === id);
}

export function housing(s: GameState, st: Settlement): number {
  let h = 0;
  for (const b of s.buildings) if (b.settlementId === st.id && b.progress >= 1) h += buildingHousing(s, b);
  return h;
}

export function garrisonMax(s: GameState, st: Settlement): number {
  const unrest = st.unrestUntil > s.time ? 0.5 : 1;
  return Math.round((60 + st.pop * 6) * effect(s, st.faction, 'garrisonMult') * unrest * (1 + 0.5 * ((st.level ?? 1) - 1)) * specMult(st, 'garrison') * (hasResonance(s, st.faction, 'bulwark') ? 1.25 : 1));
}

/** ziemie osady gracza w nowych światach: Osada, Gród, Warownia (Twierdza w Warowni o pole dalej) */
export const REALM_RADIUS = [4, 5, 6];

/**
 * Promień terytorium osady. Gracze w nowych światach (zasady władzy): stały według poziomu, więc mury
 * nie zostają w środku ziem po każdym przyroście ludności. Społeczności SI i dawne światy: rośnie z ludnością.
 */
export function settlementRadius(st: Settlement, s?: GameState): number {
  const capstone = isCapstone(st, 'fortress') ? 1 : 0;
  if (s?.flags.realm && s.factions[st.faction] && fdef(s, st.faction).development)
    return REALM_RADIUS[Math.min(st.level ?? 1, REALM_RADIUS.length) - 1] + capstone;
  return Math.min(5, 3 + Math.floor(st.pop / 10)) + ((st.level ?? 1) - 1) + capstone;
}

/**
 * poziomy osad; `time`: ile sekund trwa rozbudowa osady ras graczy (u Grzybni i Szklanych od razu),
 * `into`: nazwa w bierniku („rozbudowa w Warownię”)
 */
export const LEVELS = [
  { name: 'Osada', into: 'Osadę', cost: {}, pop: 0, time: 0 },
  { name: 'Gród', into: 'Gród', cost: { mat: 120, ess: 30 }, pop: 18, time: 45 },
  { name: 'Warownia', into: 'Warownię', cost: { mat: 320, ess: 90 }, pop: 32, time: 75 },
];

export function levelName(st: Settlement): string {
  return LEVELS[(st.level ?? 1) - 1].name;
}

export function buildingAt(s: GameState, x: number, y: number): Building | undefined {
  return derived(s).tileBuilding.get(y * s.map.w + x);
}

export function siteAt(s: GameState, x: number, y: number): Site | undefined {
  return s.sites.find((t) => t.x === x && t.y === y);
}

export function nearestSettlement(s: GameState, f: FactionId, x: number, y: number): Settlement | null {
  let best: Settlement | null = null;
  let bd = Infinity;
  for (const st of s.settlements) {
    if (st.faction !== f) continue;
    const d = dist(st.x, st.y, x, y);
    if (d < bd) {
      bd = d;
      best = st;
    }
  }
  return best;
}

export function canAfford(f: Faction, cost: Partial<Record<'food' | 'mat' | 'ess' | 'iron', number>>): boolean {
  return (cost.food ?? 0) <= f.res.food && (cost.mat ?? 0) <= f.res.mat && (cost.ess ?? 0) <= f.res.ess && (cost.iron ?? 0) <= (f.res.iron ?? 0);
}

export function pay(f: Faction, cost: Partial<Record<'food' | 'mat' | 'ess' | 'iron', number>>): void {
  f.res.food -= cost.food ?? 0;
  f.res.mat -= cost.mat ?? 0;
  f.res.ess -= cost.ess ?? 0;
  // żelazo (sim/mines) pojawia się w zapasie dopiero przy pierwszej wpłacie lub wydatku
  if (cost.iron) f.res.iron = (f.res.iron ?? 0) - cost.iron;
}

export function formatTime(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}
