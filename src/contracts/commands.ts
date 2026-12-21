import type { ContactAction } from '../sim/factions/contacts';
// Wspólny format poleceń klienta, symulacji i serwera. Nie zawiera zasad gry.
// Dane z sieci pozostają unknown do sprawdzenia w server/actions.ts.
import type { ResKey, Stance } from '../sim/types';

export type DiplomacyAction = 'truce' | 'peace' | 'tribute' | 'war' | ResKey;

export function isDiplomacyAction(value: unknown): value is DiplomacyAction {
  return typeof value === 'string' && ['truce', 'peace', 'tribute', 'war', 'food', 'mat', 'ess'].includes(value);
}

export type PlanChange =
  | { op: 'order' | 'keep'; unit: string; delta: number }
  | { op: 'guard'; level: 'economy' | 'war' }
  | { op: 'crisis'; on: boolean }
  | { op: 'settlement'; id: number; on: boolean }
  | { op: 'rally'; x: number; y: number }
  | { op: 'rallyClear' }
  | { op: 'pause'; on: boolean }
  | { op: 'clearOrders' };

/** hodowla wierzchowców (sim/herds): odłów do Stajni (opcjonalnie stały), stały odłów, rozród i rozsyłanie */
export type HerdChange =
  | { op: 'capture'; siteId: number; stableId: number; repeat?: boolean }
  | { op: 'standing'; siteId: number; stableId?: number | null }
  | { op: 'breed'; id: number; on: boolean }
  | { op: 'forward'; id: number; on: boolean };

interface CommandPayloads {
  move: { units: number[]; x: number; y: number; attackMove?: boolean };
  escort: { units: number[]; targetId: number };
  attack: { units: number[]; targetId: number };
  visit: { units: number[]; siteId: number };
  found: { id: number; x: number; y: number };
  stop: { units: number[] };
  stance: { units: number[]; stance: Stance };
  rally: { id: number; x: number; y: number };
  /** priorytet pracy osady; 'ore' obsadza najpierw kopalnie (sim/mines) */
  focus: { id: number; focus: ResKey | 'ore' | null };
  upgrade: { id: number; spec?: string };
  chooseSpec: { id: number; spec: string };
  build: { type: string; x: number; y: number };
  buildLine: { type: string; x0: number; y0: number; x: number; y: number };
  demolish: { id: number };
  upgradeWork: { id: number };
  train: { id: number; type: string };
  cancel: { id: number; index: number };
  plan: PlanChange;
  research: { id: string };
  event: { id: number; choice: number };
  contact: { faction: number; action: ContactAction; settlementId?: number };
  extractAmber: { siteId: number; settlementId: number };
  fitCore: { unitId: number };
  herd: HerdChange;
  diplo: { faction: number; action: DiplomacyAction };
  offer: { id: number; accept: boolean };
  ritual: { id: string; x?: number; y?: number };
  surrender: { confirm: true };
}

export type CommandKind = keyof CommandPayloads;
export type Command = { [K in CommandKind]: { kind: K } & CommandPayloads[K] }[CommandKind];

// Record wymusza uzupełnienie listy przy dodaniu nowego rodzaju polecenia.
const kinds: Record<CommandKind, true> = {
  move: true, escort: true, attack: true, visit: true, found: true, stop: true,
  stance: true, rally: true, focus: true, upgrade: true, chooseSpec: true,
  build: true, buildLine: true, demolish: true, upgradeWork: true, train: true, cancel: true,
  plan: true, research: true, event: true, contact: true, diplo: true, offer: true,
  ritual: true, surrender: true, extractAmber: true, fitCore: true, herd: true,
};

export function isCommandKind(value: unknown): value is CommandKind {
  return typeof value === 'string' && Object.hasOwn(kinds, value);
}

/** Brak obsługi nowego polecenia w switchu staje się błędem kompilacji. */
export function unhandledCommand(kind: never): never {
  throw Error(`Nieobsługiwany rozkaz: ${kind}`);
}
