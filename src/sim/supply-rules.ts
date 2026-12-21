import { AMBER } from '../content/supply';
import type { GameState, Unit } from './types';

export const supplyOn = (s: GameState): boolean => s.flags.strategicSupply === 1;
export const amberStock = (s: GameState, f: number): number => Math.max(0, s.factions[f]?.flags.amberStock ?? 0);
export function amberIncoming(s: GameState, f: number): number {
  return (s.deliveries ?? []).filter(d => d.cargo === 'amber' && d.customer === f && (d.status === 'preparing' || d.status === 'travelling')).reduce((n, d) => n + d.amount, 0);
}
export const amberRoom = (s: GameState, f: number): boolean => amberStock(s, f) + amberIncoming(s, f) + AMBER.batch <= AMBER.capacity;
export const coreCount = (s: GameState, f: number): number => s.units.filter(u => u.hp > 0 && u.faction === f && u.amberCore).length;
/** Bonus tylko przeciw budowlom; zwykły atak i parametry wojska pozostają bez zmian. */
/** machiny z bursztynowym rdzeniem: Róg Echa w dawnych światach, katapulta w światach z żelazem (sim/siege) */
export const CORE_MACHINES = ['horn', 'catapult'];
export const coreSiege = (u: Unit): number => CORE_MACHINES.includes(u.type) && u.amberCore ? AMBER.siegeMult : 1;
/** machina, w której ten świat montuje rdzeń (katapulta w światach z żelazem, dawniej Róg Echa) */
export const coreMachine = (s: GameState): string => (s.flags.mines === 1 ? 'catapult' : 'horn');
/** nazwa tej machiny w przypadkach do komunikatów (`own`: „własną katapultę” / „własny Róg Echa”) */
export const coreMachineName = (s: GameState) => (s.flags.mines === 1 ? { nom: 'Katapulta', acc: 'katapultę', ins: 'katapultą', gen: 'katapulty', own: 'własną katapultę' } : { nom: 'Róg Echa', acc: 'Róg Echa', ins: 'Rogiem Echa', gen: 'Rogu Echa', own: 'własny Róg Echa' });
