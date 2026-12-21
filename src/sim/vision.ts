// Mgła wojny gracza.
import { factionBuilding } from './factions/buildings';
import { UNITS } from '../content/units';
import { T } from '../content/terrain';
import type { FactionId, GameState, Unit } from './types';
import { BEAST_FACTION } from '../content/factions';
import { exploredFor, humanIds } from './player';
import { derived, settlementRadius } from './world';
import { HOLD_SIGHT, holderOf, resonates, siteResonance } from './resonance';
import { scented, wildHidden } from './wildlife/state';

/** A scout uses an existing hill as a lookout. No persistent bonus/state. */
export function unitVision(s:GameState,u:Unit):number {
  const x=Math.floor(u.x),y=Math.floor(u.y),{w,h,terrain}=s.map;
  const hill=x>=0&&y>=0&&x<w&&y<h&&terrain[y*w+x]===T.HILLS;
  return UNITS[u.type].vision+(UNITS[u.type].lookout&&hill?2:0);
}

export function updateVision(s: GameState): void {
  const d = derived(s);
  const { w, h } = s.map;
  d.visionVersion++;
  if (s.showcase) {
    d.visible.fill(1);
    s.map.explored.fill(1);
    return;
  }
  for (const faction of humanIds(s)) {
  const explored = exploredFor(s, faction);
  const vis = d.visions[faction] ??= new Uint8Array(w * h);
  if (faction === 0) d.visible = vis;
  vis.fill(0);
  const mark = (cx: number, cy: number, r: number) => {
    const x0 = Math.max(0, Math.floor(cx - r));
    const x1 = Math.min(w - 1, Math.ceil(cx + r));
    const y0 = Math.max(0, Math.floor(cy - r));
    const y1 = Math.min(h - 1, Math.ceil(cy + r));
    const r2 = r * r;
    for (let y = y0; y <= y1; y++)
      for (let x = x0; x <= x1; x++) {
        const dx = x + 0.5 - cx;
        const dy = y + 0.5 - cy;
        if (dx * dx + dy * dy <= r2) {
          const i = y * w + x;
          vis[i] = 1;
          explored[i] = 1;
        }
      }
  };
  for (const u of s.units) if (u.faction === faction) mark(u.x, u.y, unitVision(s,u));
  for (const st of s.settlements) if (st.faction === faction) mark(st.x + 0.5, st.y + 0.5, settlementRadius(st, s) + 3);
  for (const b of s.buildings) if (b.faction === faction) mark(b.x + 0.5, b.y + 0.5, factionBuilding(s,b.faction,b.type,b.origin).vision ?? 2);
  for (const r of s.rituals ?? []) if (r.kind === 'reveal' && r.faction === faction && r.until > s.time) mark(r.x, r.y, r.r);
  // trzymane miejsca mocy są posterunkami: widać ich okolicę (Oko Głębi sięga dalej, gdy rezonuje)
  for (const site of s.sites) if (holderOf(site) === faction) mark(site.x + 0.5, site.y + 0.5, resonates(s, site, faction) ? siteResonance(s, site.type, faction)?.sight ?? HOLD_SIGHT : HOLD_SIGHT);
  }
}

export function isVisible(s: GameState, x: number, y: number): boolean {
  const tx = Math.floor(x);
  const ty = Math.floor(y);
  if (tx < 0 || ty < 0 || tx >= s.map.w || ty >= s.map.h) return false;
  return derived(s).visible[ty * s.map.w + tx] === 1;
}

/** z tej odległości (w polach) widać oddział ukryty w borze */
export const FOREST_SIGHT = 2.5;

/**
 * Bór kryje: jednostka stojąca w borze, która nie walczy, jest niewidoczna dla obcych,
 * dopóki ich jednostka albo osada nie podejdzie bliżej niż FOREST_SIGHT. Stwory i olbrzymy się nie kryją.
 */
const concealCache = new WeakMap<GameState, { t: number; viewer: FactionId; m: Map<number, boolean> }>();

export function concealedFrom(s: GameState, u: Unit, viewer: FactionId): boolean {
  if (s.showcase) return false;
  // zakopany Żwirołaz albo Odłamnik pod szkłem: widzi go tylko węch oswojonego ogara (sim/wildlife)
  if (wildHidden(u)) return !scented(s, viewer, u.x, u.y);
  if (u.faction === viewer || u.faction === BEAST_FACTION) return false;
  let c = concealCache.get(s);
  if (!c || c.t !== s.time || c.viewer !== viewer) concealCache.set(s, (c = { t: s.time, viewer, m: new Map() }));
  const known = c.m.get(u.id);
  if (known !== undefined) return known;
  const v = concealedNow(s, u, viewer);
  c.m.set(u.id, v);
  return v;
}

function concealedNow(s: GameState, u: Unit, viewer: FactionId, nose = true): boolean {
  const tx = Math.floor(u.x);
  const ty = Math.floor(u.y);
  if (tx < 0 || ty < 0 || tx >= s.map.w || ty >= s.map.h || s.map.terrain[ty * s.map.w + tx] !== T.FOREST) return false;
  if (u.autoTarget !== null || u.order?.kind === 'attack') return false;
  if ((UNITS[u.type].size ?? 1) >= 2) return false;
  for (const z of s.rituals ?? []) if (z.kind === 'reveal' && z.faction === viewer && z.until > s.time && (z.x - u.x) ** 2 + (z.y - u.y) ** 2 <= z.r * z.r) return false;
  const r2 = FOREST_SIGHT * FOREST_SIGHT;
  for (const o of s.units) if (o.faction === viewer && o.hp > 0 && (o.x - u.x) ** 2 + (o.y - u.y) ** 2 <= r2) return false;
  for (const st of s.settlements) if (st.faction === viewer && (st.x + 0.5 - u.x) ** 2 + (st.y + 0.5 - u.y) ** 2 <= r2 + 4) return false;
  // węch oswojonego Ogara Zmierzchu przebija ukrycie w krótkim promieniu
  if (nose && scented(s, viewer, u.x, u.y)) return false;
  return true;
}

/** Czy patrzący widzi tę jednostkę wyłącznie dzięki węchowi swoich ogarów (ostrzeżenia i znacznik tropiciela). */
export function nosedOut(s: GameState, u: Unit, viewer: FactionId): boolean {
  if (s.showcase || u.hp <= 0 || u.faction === viewer || !scented(s, viewer, u.x, u.y)) return false;
  if (wildHidden(u)) return true;
  if (u.faction === BEAST_FACTION) return false;
  return concealedNow(s, u, viewer, false);
}

/** czy gracz widzi tę jednostkę: pole w zasięgu wzroku i jednostka nie kryje się w borze */
export function unitSeen(s: GameState, u: Unit, viewer: FactionId = 0): boolean {
  return isVisible(s, u.x, u.y) && !concealedFrom(s, u, viewer);
}

/** ukryty w borze cel, którego patrzący z odległości `d` nie dostrzeże (do samoczynnego celowania); węch ogarów `viewer` go odsłania */
export function hiddenInForest(s: GameState, o: Unit, d: number, viewer?: FactionId): boolean {
  if (d <= FOREST_SIGHT || o.faction === BEAST_FACTION) return false;
  const tx = Math.floor(o.x);
  const ty = Math.floor(o.y);
  if (s.map.terrain[ty * s.map.w + tx] !== T.FOREST) return false;
  if (viewer !== undefined && scented(s, viewer, o.x, o.y)) return false;
  return o.autoTarget === null && o.order?.kind !== 'attack' && (UNITS[o.type].size ?? 1) < 2;
}
