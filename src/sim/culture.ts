// Cechy kultur, które działają tak samo dla ludzi i AI: grzybnia zarasta ziemię,
// osady Grzybni rodzą darmowe Zarodniki. (Odporność Szklanych na mgłę: fdef().mods.mistImmune.)
import { worldRole } from './factions/roles';
import { T } from '../content/terrain';
import { freeTileNear, spawnUnit } from './build';
import { isHuman } from './player';
import { rand } from './rng';
import { commandCap, commandUsed } from './specs';
import type { Faction, GameState, Settlement } from './types';
import { derived, dist, fdef, hasDisc, inMap, log } from './world';

/** co ile sekund osady ludzi Grzybni rodzą Zarodnik (z Pęczniejącą Grzybnią szybciej) */
export const SPAWN_EVERY = 50;
export const SPAWN_EVERY_SWARMING = 30;

/** co 2 s gry */
export function cultureTick(s: GameState): void {
  for (const f of s.factions) {
    if (!f.alive||worldRole(s,f.id)==='mycelium') continue;
    const mods = fdef(s, f.id).mods;
    if (!mods.creep && !mods.spawn) continue;
    const mine = s.settlements.filter((st) => st.faction === f.id);
    if (!mine.length) continue;
    if (mods.creep) creep(s, f, mine);
    // AI Grzybni ma własny rytm wzrostu armii (sim/ai.ts); ludzie dostają stałą zasadę
    if (mods.spawn && !f.ai) spawnFree(s, f, mine, mods.spawn);
  }
}

function spawnFree(s: GameState, f: Faction, mine: Settlement[], unit: string): void {
  const at = f.flags.spawnAt ?? 90;
  if (s.time < at) return;
  f.flags.spawnAt = s.time + (hasDisc(s, f.id, 'swarming') ? SPAWN_EVERY_SWARMING : SPAWN_EVERY);
  let born = 0;
  for (const st of mine) {
    // stolica oraz każdy Gród i Warownia
    if (!st.isCapital && (st.level ?? 1) < 2) continue;
    if (commandUsed(s, f.id) + 1 > commandCap(s, f.id)) break;
    const p = freeTileNear(s, st.x, st.y, 3);
    if (!p) continue;
    const u = spawnUnit(s, unit, f.id, p[0] + 0.5, p[1] + 0.5);
    if (st.rally) {
      u.order = { kind: 'move', x: st.rally.x, y: st.rally.y };
      u.guardX = st.rally.x + 0.5;
      u.guardY = st.rally.y + 0.5;
    }
    born++;
  }
  if (born && isHuman(s, f.id) && (f.flags.spawnLog ?? -999) < s.time - 300) {
    f.flags.spawnLog = s.time;
    log(s, `W osadach kiełkują nowe Zarodniki (${born}).`, 'good', undefined, undefined, false, [f.id]);
  }
}

/** grzybnia zajmuje wolne pola przyległe do własnych ziem (wilgotne chętniej) */
export function creep(s: GameState, f: Faction, mine: Settlement[]): void {
  const { w, owner, creep: cr, terrain, silt } = s.map;
  const tries = hasDisc(s, f.id, 'swarming') ? 8 : 4;
  let changed = false;
  for (const st of mine) {
    for (let k = 0; k < tries; k++) {
      const x = st.x + Math.round((rand(s) - 0.5) * 16);
      const y = st.y + Math.round((rand(s) - 0.5) * 16);
      if (!inMap(s, x, y) || dist(x, y, st.x, st.y) > 8) continue;
      const i = y * w + x;
      if (owner[i] !== -1 || terrain[i] === T.DEEP || terrain[i] === T.MOUNT) continue;
      const adj = [i - 1, i + 1, i - w, i + w].some((j) => j >= 0 && j < owner.length && owner[j] === f.id);
      if (!adj) continue;
      const likes = terrain[i] === T.LOW || terrain[i] === T.FOREST || silt[i] > 0.2;
      if (!likes && rand(s) < 0.5) continue;
      cr[i] = f.id;
      changed = true;
    }
  }
  if (changed) derived(s).territoryDirty = true;
}
