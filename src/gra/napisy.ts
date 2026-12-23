// Wspólne kawałki napisów i przycisków, żeby każdy panel mówił tak samo.
export const proc = (v: number) => `${Math.round(v * 100)}%`;
export const minuty = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
/** Polska odmiana: 1 osoba, 2 osoby, 5 osób. */
export const odmiana = (n: number, a: string, b: string, c: string) => `${n} ${n === 1 ? a : n % 10 > 1 && n % 10 < 5 && (n % 100 < 10 || n % 100 > 20) ? b : c}`;
export const osob = (n: number) => odmiana(n, 'osoba', 'osoby', 'osób');
export const wojownikow = (n: number) => odmiana(n, 'wojownik', 'wojowników', 'wojowników');
/** Przycisk z opisem skutków i powodem, dla którego nie da się go teraz użyć. */
export const akcja = (id: string, tytul: string, opis: string, czemu: string | null, atrybuty = '') => `<button class="akcja" data-a="${id}" ${atrybuty} ${czemu ? 'disabled' : ''}>${tytul}<small>${opis}</small>${czemu ? `<small class="czemu">${czemu}</small>` : ''}</button>`;
export const pasekPracy = (czesc: number) => `<div class="pasek"><i style="width:${Math.round(czesc * 100)}%"></i></div>`;
