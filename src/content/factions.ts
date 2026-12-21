/** Katalog świata. Reguły i oprawa poszczególnych frakcji są w osobnych modułach. */
export type { Style, AiProfile, FactionDef } from './factions/types';
import { kin } from './factions/kin';
import { spore } from './factions/spore';
import { glass } from './factions/glass';
import { beast } from './factions/beast';
import { orcs } from './factions/orcs';
import { dwarves } from './factions/dwarves';
import { elves } from './factions/elves';
import type { FactionDef } from './factions/types';
export const FACTIONS: Record<string, FactionDef> = { kin, spore, glass, beast, orcs, dwarves, elves };
/** Nie zmieniamy dawnych indeksów: stare zapisy mają Mgławce pod 3. */
export const FACTION_ORDER = ['kin', 'spore', 'glass', 'beast'];
export const BEAST_FACTION = 3;
export const AI_FACTIONS = ['spore', 'glass', 'orcs', 'dwarves', 'elves'];
export const playerFactionId = (seat: number) => seat === 0 ? 0 : FACTION_ORDER.length + seat - 1;
