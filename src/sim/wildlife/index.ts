// Życie między osadami (CRE-02): punkt wejścia dla symulacji, widoku serwera i oprawy.
export * from './state';
export { wildControl, homeOf } from './behavior';
export { wildlifeTick, wildHurt, wildSlain, breakSnare } from './lairs';
export { placeWildlife } from './placement';
export { rootGuard, rootPace } from './allies';
