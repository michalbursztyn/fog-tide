// Oblężenie z żelazem w nowych światach (content/siege, flaga `mines`): katapulta Ludzi zamiast Rogu Echa
// i wieża miotająca jako przebudowa zwykłej wieży (sim/works). Oba pociski są stanem świata (`s.shells`):
// lecą łukiem do punktu wskazanego przy strzale i dopiero po czasie lotu ranią wszystko wrogie w promieniu.
// Cel nie jest śledzony, więc wojsko, które zejdzie z miejsca uderzenia, unika trafienia.
// Bez losowania przy lądowaniu: obrażenia losuje już sam strzał (sim/units: attack).
import { CATAPULT, CORE_SHARE, EDGE, HORN, THROWER, type LobDef } from '../content/siege';
import { UNITS } from '../content/units';
import { DISCOVERIES } from '../content/discoveries';
import { minesRules } from './mines-rules';
import type { Building, FactionId, GameState, Shell, Unit } from './types';
import { damage } from './units';
import { hiddenInForest } from './vision';
import { passiveTarget } from './creatures';
import { dist, emit, fdef, hostile, inMap, newId } from './world';
import { garrisonOf, isStronghold } from './strongholds';
import { coreSiege } from './supply-rules';

/** światy z żelazem: Ludzie mają katapultę i wieżę miotającą (dawne światy i społeczności SI nie) */
export const ironSiege = (s: GameState, f: FactionId): boolean => minesRules(s, f);

/** lista szkolenia frakcji: w światach z żelazem Ludzie szkolą katapultę zamiast Rogu Echa */
export function trainableFor(s: GameState, f: FactionId): string[] {
  const list = fdef(s, f).trainable;
  return ironSiege(s, f) ? list.map((u) => (u === HORN ? CATAPULT : u)) : list;
}

/** nazwa i opis odkrycia w tym świecie (Akustyka Echa otwiera w światach z żelazem katapultę) */
export function discoveryText(s: GameState, id: string): { name: string; desc: string } {
  const d = DISCOVERIES[id];
  if (!d) return { name: id, desc: '' };
  return s.flags.mines === 1 && d.ironText ? d.ironText : { name: d.name, desc: d.desc };
}

/** wieża przebudowana w miotającą */
export function towerThrows(s: GameState, b: Building): boolean {
  return b.type === 'tower' && (b.tier ?? 1) >= 2 && ironSiege(s, b.faction);
}

/** czas lotu pocisku na odległość d pól */
export const flightTime = (lob: LobDef, d: number): number => lob.flight + lob.perTile * d;

/** wyrzut pocisku: od teraz leci do (x,y); obrażenia zadaje dopiero lądowanie (updateShells) */
export function launch(s: GameState, sh: Omit<Shell, 'id' | 't0' | 't1'>, lob: LobDef): Shell {
  const t0 = s.time;
  const shell: Shell = { ...sh, id: newId(s), t0, t1: Math.round((t0 + flightTime(lob, dist(sh.x0, sh.y0, sh.x, sh.y))) * 1000) / 1000 };
  (s.shells ??= []).push(shell);
  return shell;
}

/** strzał katapulty: kamień w środek celu; budowle dostają pełne obrażenia z mnożnikiem oblężniczym */
export function catapultShot(s: GameState, u: Unit, tx: number, ty: number, amount: number): void {
  const def = UNITS[u.type];
  const lob = def.lob!;
  emit({ kind: 'launch', id: u.id, x: u.x, y: u.y });
  launch(s, {
    faction: u.faction, from: 'unit', sourceId: u.id, x0: u.x, y0: u.y - 0.3, x: tx, y: ty,
    dmg: amount * (def.siege ?? 1) * coreSiege(u), unitDmg: amount * lob.unitMult, radius: lob.radius,
    arc: lob.arc, ...((def.siege ?? 1) >= 2 ? { siege: 1 as const } : {}), ...(u.amberCore ? { amber: 1 as const } : {}),
  }, lob);
}

/**
 * Cel wieży miotającej: wrogie wojsko między minimalnym a pełnym zasięgiem, najlepiej tam, gdzie stoi
 * najwięcej wrogów naraz (ostrzał obszarowy). Remis rozstrzyga bliższy, a potem pierwszy w tablicy.
 */
export function throwTarget(s: GameState, b: Building, range: number, minRange: number): Unit | null {
  const cx = b.x + 0.5, cy = b.y + 0.5;
  const cands: Unit[] = [];
  for (const u of s.units) {
    if (u.hp <= 0 || Math.abs(u.x - cx) > range || Math.abs(u.y - cy) > range) continue;
    if (!hostile(s, b.faction, u.faction) || passiveTarget(u)) continue;
    const d = dist(cx, cy, u.x, u.y);
    if (d > range || d < minRange || hiddenInForest(s, u, d, b.faction)) continue;
    cands.push(u);
  }
  let best: Unit | null = null, bs = -1, bd = Infinity;
  const r = THROWER.lob.radius;
  for (const u of cands) {
    let n = 0;
    for (const o of cands) if (Math.abs(o.x - u.x) <= r && Math.abs(o.y - u.y) <= r && dist(o.x, o.y, u.x, u.y) <= r) n++;
    const d = dist(cx, cy, u.x, u.y);
    if (n > bs || (n === bs && d < bd)) (bs = n), (bd = d), (best = u);
  }
  return best;
}

/** strzał wieży miotającej w miejsce, w którym cel stoi teraz */
export function towerShot(s: GameState, b: Building, t: Unit, mult: number): void {
  emit({ kind: 'launch', x: b.x + 0.5, y: b.y - 0.6 });
  const dmg = THROWER.dmg * mult;
  launch(s, { faction: b.faction, from: 'tower', sourceId: b.id, x0: b.x + 0.5, y0: b.y - 1.1, x: t.x, y: t.y, dmg, unitDmg: dmg * THROWER.lob.unitMult, radius: THROWER.lob.radius, arc: THROWER.lob.arc }, THROWER.lob);
}

/** siła uderzenia w odległości d od środka: pełna w rdzeniu, słabnie do EDGE na brzegu */
export function falloff(d: number, radius: number): number {
  const core = radius * CORE_SHARE;
  return d <= core ? 1 : Math.max(EDGE, 1 - ((1 - EDGE) * (d - core)) / Math.max(0.01, radius - core));
}

/** lądowanie: rany wrogiego wojska, budowli, osad i Strażnic w promieniu uderzenia */
function land(s: GameState, sh: Shell): void {
  emit({ kind: 'impact', x: sh.x, y: sh.y, radius: sh.radius, heavy: !!sh.siege });
  const attacker = sh.from === 'unit' ? s.units.find((u) => u.id === sh.sourceId && u.hp > 0) ?? null : null;
  const tower = sh.from === 'tower' ? s.buildings.find((b) => b.id === sh.sourceId) : undefined;
  const r = sh.radius;
  const hit: [Unit, number][] = [];
  for (const u of s.units) {
    if (u.hp <= 0 || Math.abs(u.x - sh.x) > r || Math.abs(u.y - sh.y) > r || !hostile(s, sh.faction, u.faction)) continue;
    const d = dist(u.x, u.y, sh.x, sh.y);
    if (d <= r) hit.push([u, d]);
  }
  for (const [u, d] of hit) if (u.hp > 0) damage(s, attacker, sh.faction, u, sh.unitDmg * falloff(d, r), tower);
  // budowle: pole liczy się, gdy uderzenie sięga jego środka z zapasem pół pola
  const raw = !!sh.siege;
  for (const b of s.buildings.slice()) {
    if (b.type === 'hearth' || !hostile(s, sh.faction, b.faction)) continue;
    const d = dist(b.x + 0.5, b.y + 0.5, sh.x, sh.y);
    if (d > r + 0.5) continue;
    damage(s, raw ? null : attacker, sh.faction, b, sh.dmg * falloff(Math.max(0, d - 0.5), r), undefined, raw);
  }
  for (const st of s.settlements.slice()) {
    if (!hostile(s, sh.faction, st.faction)) continue;
    const d = dist(st.x + 0.5, st.y + 0.5, sh.x, sh.y);
    if (d <= r + 0.5) damage(s, raw ? null : attacker, sh.faction, st, sh.dmg * falloff(Math.max(0, d - 0.5), r), undefined, raw);
  }
  for (const site of s.sites.slice()) {
    if (!isStronghold(site) || garrisonOf(site) < 0 || !hostile(s, sh.faction, garrisonOf(site))) continue;
    const d = dist(site.x + 0.5, site.y + 0.5, sh.x, sh.y);
    if (d <= r + 0.5) damage(s, raw ? null : attacker, sh.faction, site, sh.dmg * falloff(Math.max(0, d - 0.5), r), undefined, raw);
  }
}

/** pociski, którym minął czas lotu, spadają w tej kolejności, w jakiej je wystrzelono */
export function updateShells(s: GameState): void {
  const list = s.shells;
  if (!list?.length) return;
  const due: Shell[] = [];
  s.shells = list.filter((sh) => (s.time + 1e-6 >= sh.t1 ? (due.push(sh), false) : true));
  for (const sh of due) land(s, sh);
  if (!s.shells.length) delete s.shells;
}

/** zapis: pociski w locie z poprawnymi liczbami; uszkodzone pomijamy */
export function sanitizeShells(s: GameState): void {
  if (s.shells === undefined) return;
  const ok = (v: unknown) => typeof v === 'number' && Number.isFinite(v);
  s.shells = (Array.isArray(s.shells) ? s.shells : []).filter((sh) => sh && Number.isInteger(sh.id) && Number.isInteger(sh.faction) && !!s.factions[sh.faction]
    && (sh.from === 'unit' || sh.from === 'tower') && [sh.x0, sh.y0, sh.x, sh.y, sh.t0, sh.t1, sh.dmg, sh.unitDmg, sh.radius, sh.arc].every(ok)
    && inMap(s, Math.floor(sh.x), Math.floor(sh.y)) && sh.t1 >= sh.t0 && sh.radius > 0 && sh.radius < 4);
  if (!s.shells.length) delete s.shells;
}
