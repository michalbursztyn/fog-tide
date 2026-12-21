import type { GameState } from './types';

function step(s: number): [number, number] {
  s = (s + 0x6d2b79f5) | 0;
  let t = Math.imul(s ^ (s >>> 15), 1 | s);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return [s, ((t ^ (t >>> 14)) >>> 0) / 4294967296];
}

/** Losowanie zapisywane w stanie gry (deterministyczne po wczytaniu). */
export function rand(state: GameState): number {
  const [s, v] = step(state.rng);
  state.rng = s;
  return v;
}

export function randInt(state: GameState, a: number, b: number): number {
  return a + Math.floor(rand(state) * (b - a + 1));
}

/** Niezależny generator do budowy świata. */
export class Rng {
  private s: number;
  constructor(seed: number) {
    this.s = seed | 0;
  }
  next(): number {
    const [s, v] = step(this.s);
    this.s = s;
    return v;
  }
  int(a: number, b: number): number {
    return a + Math.floor(this.next() * (b - a + 1));
  }
  pick<T>(arr: T[]): T {
    return arr[Math.floor(this.next() * arr.length)];
  }
  shuffle<T>(arr: T[]): T[] {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(this.next() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }
  state(): number {
    return this.s;
  }
}
