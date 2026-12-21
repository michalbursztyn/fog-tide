import type { GameState } from '../sim/types';
import type { Command } from '../contracts/commands';
export type { Command } from '../contracts/commands';
type Sink = (command: Command) => void;
const states = new WeakMap<object, Sink>();
export function bindCommands(s: GameState, sink: Sink): void {
  states.set(s, sink);
  for (const entity of [...s.units, ...s.settlements, ...s.buildings]) states.set(entity, sink);
}
export function sendCommand(target: object, command: Command): boolean {
  const sink = states.get(target);
  if (!sink) return false;
  sink(command);
  return true;
}
