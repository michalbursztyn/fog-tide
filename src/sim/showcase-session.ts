import { createShowcase } from './showcase';
import { createShowcaseWorld } from './showcase-world';
import type { GameState } from './types';
export function resetShowcase(s:GameState):GameState {
  return s.showcase?.variant==='world'?createShowcaseWorld(s.seed,s.showcase.setup):createShowcase(s.showcase?.archive);
}
