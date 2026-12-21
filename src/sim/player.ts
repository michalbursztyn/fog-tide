import type { GameState, LogEntry } from './types';
import { chronicleEvent, recordSample } from './chronicle';

// Kontekst jest synchroniczny i nigdy nie pochodzi z komunikatu klienta.
const actors = new WeakMap<GameState, number>();
export const playerId = (s: GameState): number => actors.get(s) ?? 0;
export const activePlayer = (s: GameState): number | undefined => actors.get(s);
/** rozgrywka wieloosobowa: na serwerze (multiplayer) i w widoku klienta (network) */
export const isMultiplayer = (s: GameState): boolean => !!(s.multiplayer || s.network);
export const humanIds = (s: GameState): number[] => s.multiplayer?.humans ?? [0];
export const isHuman = (s: GameState, f: number): boolean => humanIds(s).includes(f);
export function withPlayer<T>(s: GameState, f: number, fn: () => T): T {
  const previous = actors.get(s);
  actors.set(s, f);
  try { return fn(); } finally {
    if (previous === undefined) actors.delete(s); else actors.set(s, previous);
  }
}
export const exploredFor = (s: GameState, f = playerId(s)): number[] =>
  s.multiplayer?.players[f].explored ?? s.map.explored;
export const flagsFor = (s: GameState, f = playerId(s)): Record<string, number> =>
  s.multiplayer?.players[f].flags ?? s.flags;
export const objectivesFor = (s: GameState, f = playerId(s)): string[] =>
  s.multiplayer?.players[f].objectives ?? s.objectives;
export function finishMatch(s: GameState, winner: number, reason: string): void {
  if(s.showcase)return;
  s.outcome = { win: winner === 0, reason };
  chronicleEvent(s, reason, winner);
  recordSample(s);
  if (s.multiplayer) {
    s.multiplayer.winner = winner;
    for (const f of s.multiplayer.humans) s.multiplayer.players[f].outcome = { win: f === winner, reason };
  }
}
export function privateLog(entry: LogEntry, f: number): LogEntry {
  return { ...entry, audience: [f] };
}
