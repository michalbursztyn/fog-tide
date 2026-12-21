// Kontrola kompilatora: nie uruchamia rozkazów ani interfejsu.
import type { Command } from '../src/contracts/commands';
import { game } from '../src/game';

export function checkContracts(accept: (command: Command) => void): void {
  accept({ kind: 'move', units: [1], x: 2, y: 3 });
  accept({ kind: 'plan', op: 'rally', x: 2, y: 3 });
  accept({ kind: 'diplo', faction: 4, action: 'mat' });
  // @ts-expect-error Ruch musi mieć obie współrzędne.
  accept({ kind: 'move', units: [1], x: 2 });
  // @ts-expect-error Polecenie eskorty wymaga identyfikatora celu.
  accept({ kind: 'escort', units: [1], target: 2 });
  // @ts-expect-error Poddanie wymaga jawnego true.
  accept({ kind: 'surrender', confirm: false });
  // @ts-expect-error Zmiana planu zależy od konkretnej operacji.
  accept({ kind: 'plan', op: 'keep', unit: 'warden', on: true });
  // @ts-expect-error Akcja dyplomatyczna ma ustalony katalog.
  accept({ kind: 'diplo', faction: 4, action: 'gift' });
  // @ts-expect-error Literówka w nazwie zdarzenia.
  game.emit('toats', 'tekst', 'info');
  // @ts-expect-error Zdarzenie kamery wymaga dwóch liczb.
  game.emit('focus', 1);
  // @ts-expect-error Odpowiedź rozkazu przyjmuje boolean, nie tekst.
  game.emit('network-order-response', 1, 'true', 100);
  // @ts-expect-error Odbiorca także podlega kontraktowi.
  game.on('hover', (x: string) => { void x; });
}
