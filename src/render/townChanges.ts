import type { GameState } from '../sim/types';
import { workTier } from '../sim/works';
import { derived } from '../sim/world';
import { fieldComponents } from './townArt';
import type { RedrawQueue } from './redrawQueue';
import { townInfluences } from './townInfluence';

interface Item { key: string; x: number; y: number; town?: number; field?: boolean }
const item = (key: unknown[], x: number, y: number, town?: number, field?: boolean): Item => ({ key: JSON.stringify(key), x, y, town, field });

/** Render-only snapshots. Network replaces entity objects; identity is deliberately irrelevant. */
export class TownChanges {
  private buildings = new Map<number, Item>();
  private towns = new Map<number, Item>();
  private places = new Map<string, Item>();
  private terrain: number[] = [];
  private habitat: number[] = [];
  private owner: number[] = [];
  private cut: number[] = [];
  private silt: number[] = [];
  private explored: number[] = [];
  private fields = new Map<number, number>();
  private style = '';
  private initialized = false;
  private influences: ReturnType<typeof townInfluences> = [];

  /** Returns whether the cheap prop list needs reconciliation. HP, orders and resources do not redraw towns. */
  scan(s: GameState, dirty: RedrawQueue): boolean {
    const all = () => dirty.mark({ x0: 0, y0: 0, x1: s.map.w, y1: s.map.h });
    let props = false, fieldsChanged = false;
    const influences = townInfluences(s);
    if (influences !== this.influences) for (const v of [...this.influences, ...influences]) for (const r of v.output) dirty.mark(r);
    const cores = new Set<number>();
    const local = (v: Item) => {
      dirty.tile(Math.floor(v.y) * s.map.w + Math.floor(v.x), 5); props = true;
      // Legacy flat-index neighbour/nursery lookups can wrap across a map edge.
      if (v.x < 5) dirty.mark({ x0: s.map.w - 5, y0: v.y - 6, x1: s.map.w, y1: v.y + 7 });
      if (v.x >= s.map.w - 5) dirty.mark({ x0: 0, y0: v.y - 6, x1: 5, y1: v.y + 7 });
    };
    const style = JSON.stringify([s.seed, s.factions.map(f => [f.defId, f.race, f.color, f.css, f.discoveries]), s.flags.works, s.flags.mounts, s.flags.mines]);
    if (style !== this.style) { all(); props = true; this.style = style; }
    const buildings = new Map<number, Item>();
    for (const b of s.buildings) buildings.set(b.id, item([b.type, b.x, b.y, b.faction, b.origin, b.originAdapted, b.settlementId, b.progress >= 1, workTier(s, b)], b.x, b.y, b.settlementId, b.type === 'farm' || b.type === 'nets'));
    const towns = new Map<number, Item>();
    for (const st of s.settlements) towns.set(st.id, item([st.x, st.y, st.level, st.spec, st.faction], st.x, st.y));
    const changed = (before: Map<number, Item>, after: Map<number, Item>, town: boolean) => {
      for (const [id, v] of before) if (after.get(id)?.key !== v.key) {
        local(v); if (town) cores.add(id); else if (v.town !== undefined) cores.add(v.town);
        fieldsChanged ||= !!v.field;
      }
      for (const [id, v] of after) if (before.get(id)?.key !== v.key) {
        local(v); if (town) cores.add(id); else if (v.town !== undefined) cores.add(v.town);
        fieldsChanged ||= !!v.field;
      }
    };
    changed(this.buildings, buildings, false); changed(this.towns, towns, true);
    // Road topology is confined to nine tiles from its hearth. Include margins and old/new cores.
    for (const id of cores) for (const st of [this.towns.get(id), towns.get(id)]) if (st)
      dirty.mark({ x0: st.x - 11, y0: st.y - 11, x1: st.x + 12, y1: st.y + 12 });
    // Upgrading/capturing/moving a settlement also affects its distant works and nurseries.
    for (const [id, st] of towns) if (this.towns.get(id)?.key !== st.key)
      for (const v of [...this.buildings.values(), ...buildings.values()]) if (v.town === id) local(v);
    for (const id of this.towns.keys()) if (!towns.has(id)) for (const v of this.buildings.values()) if (v.town === id) local(v);
    // Connected fields use the first building in array order as their colour seed.
    if (fieldsChanged) {
      const fields = fieldComponents(s);
      for (const [i, root] of fields) if (this.fields.get(i) !== root) dirty.tile(i, 1);
      for (const i of this.fields.keys()) if (!fields.has(i)) dirty.tile(i, 1);
      this.fields = fields;
    }
    const oldOrder = [...this.buildings.keys()].filter(id => buildings.has(id));
    const newOrder = [...buildings.keys()].filter(id => this.buildings.has(id));
    if (oldOrder.some((id, i) => id !== newOrder[i])) all();
    const oldTowns = [...this.towns.keys()].filter(id => towns.has(id));
    const newTowns = [...towns.keys()].filter(id => this.towns.has(id));
    if (oldTowns.some((id, i) => id !== newTowns[i])) all();
    const places = new Map<string, Item>();
    for (const site of s.sites) places.set('s' + site.id, item([], site.x, site.y));
    for (const dep of s.deposits ?? []) places.set('d' + dep.id, item([], dep.x, dep.y));
    for (const [key, v] of this.places) { const n = places.get(key); if (!n || n.x !== v.x || n.y !== v.y) local(v); }
    for (const [key, v] of places) { const n = this.places.get(key); if (!n || n.x !== v.x || n.y !== v.y) local(v); }
    const tiles = derived(s).tileBuilding;
    for (let i = 0; i < s.map.terrain.length; i++) {
      const t = s.map.terrain[i], habitat = s.map.habitat?.[i] ?? -1, owner = s.map.owner[i], cut = s.map.cut[i], silt = s.map.silt[i], explored = s.map.explored[i];
      // Height and visibility alone do not affect a pixel of paintTown.
      if (t !== this.terrain[i] || habitat !== this.habitat[i] || owner !== this.owner[i]) { dirty.tile(i, 3); props = true; }
      if (t !== this.terrain[i]) for (const v of influences) {
        const x = i % s.map.w, y = Math.floor(i / s.map.w), r = v.source;
        if (x >= r.x0 && y >= r.y0 && x < r.x1 && y < r.y1) for (const out of v.output) dirty.mark(out);
      }
      if (cut !== this.cut[i]) dirty.tile(i, 2);
      if (silt !== this.silt[i]) { const b = tiles.get(i); if (b?.type === 'farm' || b?.type === 'nets') dirty.tile(i, 0); }
      if (explored !== this.explored[i]) props = true;
      this.terrain[i] = t; this.habitat[i] = habitat; this.owner[i] = owner; this.cut[i] = cut; this.silt[i] = silt; this.explored[i] = explored;
    }
    this.buildings = buildings; this.towns = towns; this.places = places;
    this.influences = influences;
    if (!this.initialized) { all(); this.initialized = true; }
    return props;
  }
}
