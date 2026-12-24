// To, co gra pamięta w tej przeglądarce: przerwane partie, ostatnia skończona i ustawienia dźwięku.
import { WERSJA, type Zapis } from './partia';

export type Miejsce = 'sam' | 'siec' | 'film';
/** Przeglądarka może zabronić zapisywania; gra działa wtedy bez pamięci. */
export function czytaj<T>(klucz: string): T | null { try { const t = localStorage.getItem(`przyplyw.${klucz}`); return t ? JSON.parse(t) as T : null; } catch { return null; } }
export function pisz(klucz: string, v: unknown): void { try { if (v === null) localStorage.removeItem(`przyplyw.${klucz}`); else localStorage.setItem(`przyplyw.${klucz}`, JSON.stringify(v)); } catch { /* brak miejsca albo zgody: nic się nie zapisze */ } }
/** Zapis z innej wersji zasad dałby inną partię, więc go nie ma. */
export function zapisana(m: Miejsce): Zapis | null { const z = czytaj<Zapis>(m); return z && z.wersja === WERSJA && Array.isArray(z.rozkazy) ? z : null; }
