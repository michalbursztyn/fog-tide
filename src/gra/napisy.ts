// Wspólne kawałki napisów i przycisków, żeby każdy panel mówił tak samo.
import { rodzaje, type Wojsko } from './walka';
import { JEDNOSTKI, type Ktokolwiek, type Lup } from './zasady';

export const proc = (v: number) => `${Math.round(v * 100)}%`;
export const minuty = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
export const liczba = (v: number) => (Math.round(v * 10) / 10).toString().replace('.', ',');
/** Polska odmiana: 1 osoba, 2 osoby, 5 osób. */
export const odmiana = (n: number, a: string, b: string, c: string) => `${n} ${n === 1 ? a : n % 10 > 1 && n % 10 < 5 && (n % 100 < 10 || n % 100 > 20) ? b : c}`;
export const razy = (n: number) => `${liczba(n)} razy`;
export const osob = (n: number) => odmiana(n, 'osoba', 'osoby', 'osób');
export const zolnierzy = (n: number) => odmiana(n, 'żołnierz', 'żołnierze', 'żołnierzy');
/** Po „z”: padnie 1 z 3 wrogów. */
export const wrogow = (n: number) => `${n} ${n === 1 ? 'wroga' : 'wrogów'}`;
export const duza = (t: string) => t[0].toUpperCase() + t.slice(1);
export const mala = (t: string) => t[0].toLowerCase() + t.slice(1);
/** Skład oddziału: „3 wojownicy, 5 łuczników”; samotny boss występuje z imienia. */
export const sklad = (w: Wojsko) => rodzaje(w).map((k: Ktokolwiek) => (w[k] === 1 && JEDNOSTKI[k].nazwa[0] === duza(JEDNOSTKI[k].nazwa[0]) ? JEDNOSTKI[k].nazwa[0] : odmiana(w[k]!, ...JEDNOSTKI[k].nazwa))).join(', ');
export const opisLupu = (l: Lup) => [l.zywnosc && `${Math.round(l.zywnosc)} żywności`, l.material && `${Math.round(l.material)} materiałów`, l.ludzie && osob(l.ludzie)].filter(Boolean).join(', ');
/** Przycisk z opisem skutków i powodem, dla którego nie da się go teraz użyć. */
export const akcja = (id: string, tytul: string, opis: string, czemu: string | null, atrybuty = '') => `<button class="akcja" data-a="${id}" ${atrybuty} ${czemu ? 'disabled' : ''}>${tytul}<small>${opis}</small>${czemu ? `<small class="czemu">${czemu}</small>` : ''}</button>`;
export const pasekPracy = (czesc: number) => `<div class="pasek"><i style="width:${Math.round(Math.max(0, Math.min(1, czesc)) * 100)}%"></i></div>`;
