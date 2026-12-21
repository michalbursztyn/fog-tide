import type { GameState } from '../types';
import { rebuildIndex } from '../world';
import { guidesTick } from './guides';
import { pilgrimagesTick } from './pilgrims';
import { myceliumTick } from './mycelium';
export { seedFactionStories } from './mycelium';

/** Wspólny zegar, niezależne moduły zachowań każdej społeczności. */
export function factionStoriesTick(s:GameState):void {
  if(!s.flags.factionStories)return;
  const dirty=[guidesTick(s),pilgrimagesTick(s),myceliumTick(s)];
  if(dirty.some(Boolean))rebuildIndex(s);
}
