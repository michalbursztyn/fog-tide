import { FACTIONS } from '../../content/factions';
import type { GameState } from '../types';

/** Dawne światy zachowują dotychczasowy rytm Grzybni i Szklanych. */
export function worldRole(s:GameState,faction:number) {
  if(!s.factions[faction]?.ai)return undefined;
  const def=FACTIONS[s.factions[faction]?.defId];
  const mode=def?.ai?.mode;
  return mode==='pilgrim'||mode==='mycelium' ? s.flags.factionStories ? mode : undefined : mode;
}
export const PACT_KEYS=['charter.','passage.','pilgrimPact.','sporePact.'] as const;
