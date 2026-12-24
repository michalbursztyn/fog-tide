// Kiedy która kończyna się rusza: krok dobrany do przebytej drogi, zamach w pracy i w walce, spokojny obrót.
import type { Ruch } from './modeleCialo';
import { NOGI_ZWIERZAT } from './modeleLokacji';
import { NOGA, NOGI } from './modeleWojska';

/** Jak szeroko stawia się nogi, w radianach. */
const KROK = 0.55;
const noga = (kto: string): number => NOGI[kto] ?? (NOGI_ZWIERZAT as Record<string, number>)[kto] ?? (kto === 'woz' ? NOGI_ZWIERZAT.kon : NOGA);
/** Ile obrotu kroku przypada na przebytą drogę: stopa stoi w miejscu, a nie ślizga się po ziemi. */
export const krokow = (kto: string, skala: number, droga: number, szeroko = 1): number => (droga * Math.PI) / (2 * noga(kto) * skala * Math.sin(KROK * szeroko));
/** O ile opada ciało, gdy nogi są rozstawione. Zamienia też szerokość kroku z części na radiany. */
export function bieg(kto: string, skala: number, r: Ruch): number {
  r.chod = (r.chod ?? 0) * KROK;
  return noga(kto) * skala * (1 - Math.cos(r.chod)) * Math.sin(r.faza) ** 2;
}
/** Wartość dochodzi do celu, a nie przeskakuje. */
export const dogon = (jest: number, cel: number, o: number): number => (jest < cel ? Math.min(cel, jest + o) : Math.max(cel, jest - o));
export const skrec = (jest: number, cel: number, o: number): number => { const d = Math.atan2(Math.sin(cel - jest), Math.cos(cel - jest)); return Math.abs(d) <= o ? cel : jest + Math.sign(d) * o; };
const gladko = (t: number): number => t * t * (3 - 2 * t);
/** Uderzenie narzędziem: powolny odwód, szybki cios, chwila przerwy. `t` liczy uderzenia. */
export function praca(t: number): number {
  const f = t - Math.floor(t);
  return f < 0.45 ? -0.4 * gladko(f / 0.45) : f < 0.57 ? -0.4 + 1.4 * gladko((f - 0.45) / 0.12) : f < 0.68 ? 1 : 1 - gladko((f - 0.68) / 0.32);
}
