// Kronika partii: co minutę zapisujemy rozwój każdej frakcji, a wielkie wydarzenia trafiają
// na osobną, trwałą listę. Służy ekranowi końca gry i analizie rozegranych partii.
import { BUILDINGS } from '../content/buildings';
import { BEAST_FACTION } from '../content/factions';
import { UNITS } from '../content/units';
import type { Chronicle, GameState } from './types';
import { recordRosterAudit } from './match-audit';

/** kolejność wartości w próbce; nowe klucze tylko dopisujemy na końcu (starsze próbki są krótsze) */
export const CHRONICLE_KEYS = ['pop', 'army', 'settlements', 'towers', 'land', 'kills', 'lost', 'captured', 'food', 'mat', 'ess', 'disc', 'iron', 'mines', 'catapults'] as const;
export type ChronicleKey = (typeof CHRONICLE_KEYS)[number];
export const CHRONICLE_EVERY = 60;
const MAX_EVENTS = 400;

export function chronicle(s: GameState): Chronicle {
  return (s.chronicle ??= { samples: [], events: [] });
}

export function recordSample(s: GameState): void {
  const c = chronicle(s);
  if (c.samples.length && c.samples[c.samples.length - 1].t === s.time) return;
  const row: Record<number, number[]> = {};
  const land: Record<number, number> = {};
  for (const o of s.map.owner) if (o >= 0) land[o] = (land[o] ?? 0) + 1;
  for (const f of s.factions) {
    if (f.id === BEAST_FACTION) continue;
    let pop = 0;
    let settlements = 0;
    for (const st of s.settlements) if (st.faction === f.id) (pop += st.pop), settlements++;
    let army = 0, catapults = 0;
    const counts: Record<string, number> = {};
    for (const u of s.units) if (u.faction === f.id && u.hp > 0) {
      if (UNITS[u.type].dmg > 0) army++;
      if (UNITS[u.type].dmg > 0) counts[u.type] = (counts[u.type] ?? 0) + 1;
      if (u.type === 'catapult') catapults++;
    }
    let towers = 0, mines = 0;
    for (const b of s.buildings) if (b.faction === f.id && b.progress >= 1 && b.hp > 0) {
      if (BUILDINGS[b.type].attack) towers++;
      if (b.type === 'mine') mines++;
    }
    row[f.id] = [
      Math.round(pop), army, settlements, towers, land[f.id] ?? 0, f.stats.kills, f.stats.unitsLost, f.stats.captured,
      Math.floor(f.res.food), Math.floor(f.res.mat), Math.floor(f.res.ess), f.discoveries.length,
      Math.floor(f.res.iron ?? 0), mines, catapults,
    ];
    recordRosterAudit(s, f.id, counts);
  }
  c.samples.push({ t: Math.round(s.time), f: row });
}

/** wydarzenie warte zapamiętania na całą partię (podboje, eliminacje, wielkie budowle) */
export function chronicleEvent(s: GameState, text: string, faction?: number): void {
  const c = chronicle(s);
  c.events.push({ t: Math.round(s.time), text, ...(faction === undefined ? {} : { f: faction }) });
  if (c.events.length > MAX_EVENTS) c.events.splice(0, c.events.length - MAX_EVENTS);
}
