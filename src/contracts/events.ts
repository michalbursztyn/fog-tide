// Zdarzenia kontrolera sesji: nazwy i argumenty, bez zależności od DOM/Phasera.
import type { Command } from './commands';
import type { GameState, LogKind } from '../sim/types';
import type { MotionUnit } from '../net/motion';
import type { OwnedSample } from '../net/trajectory';

export interface GameEvents {
  state: [];
  speed: [];
  selection: [];
  mode: [];
  focus: [x: number, y: number];
  hover: [tileX: number, tileY: number, screenX: number, screenY: number];
  toast: [text: string, tone: LogKind];
  event: [event: GameState['events'][number]];
  outcome: [outcome: NonNullable<GameState['outcome']>];
  menu: [];
  multiplayer: [];
  /** menu sesji multiplayer (właściciel: MultiplayerUI) */
  'session-menu': [];
  /** okno ustawień albo pomocy otwierane spoza UI gry (menu sesji) */
  'ui-screen': [screen: 'settings' | 'help'];
  'showcase-contacts': [];
  'showcase-focus': [x: number, y: number, zoom: number];
  'showcase-layout': [sidebarWidth: number];
  'showcase-edited': [restore: boolean];
  'terrain-dirty': [tiles: number[]];
  'network-error': [message: string];
  'network-events': [];
  'network-event-result': [text: string];
  'network-update': [];
  'network-motion-clear': [];
  'network-motion-visible': [ids: number[]];
  'network-motion-reset': [units: MotionUnit[], time: number, speed: number, receivedAt: number];
  'network-motion': [units: MotionUnit[], time: number, speed: number, receivedAt: number];
  'network-owned-reset': [units: OwnedSample[], time: number, speed: number, receivedAt: number];
  'network-owned-motion': [units: OwnedSample[], time: number, speed: number, receivedAt: number, gone?: number[]];
  'network-local-order': [command: Command, sequence: number, receivedAt: number];
  'network-order-response': [sequence: number, accepted: boolean, receivedAt: number];
}
