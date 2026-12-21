// Czy gracz zna siedzibę frakcji (odkrył jej osadę). Osobny moduł bez zależności od umów,
// żeby z kontaktu mogły korzystać zaopatrzenie i hodowla bez cyklicznych importów.
import { exploredFor } from '../player';
import type { GameState } from '../types';

export function hasContact(s: GameState, actor: number, target: number): boolean {
  const explored = s.network ? s.map.explored : exploredFor(s, actor);
  return s.settlements.some(st => st.faction === target && explored[st.y * s.map.w + st.x]);
}
