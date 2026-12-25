// Krainy w menu i w wiadomościach: nazwa, znak i jedno zdanie o tym, co dzieli tu graczy. Tylko napisy, bez zasad.
import { KRAINY, krainaMapy, type Kraina } from '../mapa/krainy';

export interface OpisKrainy { nazwa: string; krotko: string; opis: string; znak: string }
const W = '#7fb0c4', L = '#8fa860', G = '#c9c6bd', B = '#6f8f7c';
export const OPISY: Record<Kraina, OpisKrainy> = {
  rzeka: { nazwa: 'Dolina rzeki', krotko: 'Dolina', opis: 'Jedna rzeka płynie między Wami. Przejdziesz ją w ośmiu brodach albo po własnym moście.', znak: `<path d="M27 1C18 6 30 10 20 15S28 23 18 29" stroke="${W}" stroke-width="4"/>` },
  widly: { nazwa: 'Widły dwóch rzek', krotko: 'Widły', opis: 'Dwie rzeki schodzą się w środku. Między nimi leży klin ziemi niczyjej, tak samo daleko od obu stron.', znak: `<path d="M9 1C10 9 17 12 22 18M35 1C34 9 27 12 22 18M22 18V29" stroke="${W}" stroke-width="4"/>` },
  przelecz: { nazwa: 'Przełęcz przez góry', krotko: 'Przełęcz', opis: 'Grzbiet gór dzieli krainę na pół. Najkrócej jest przełęczą pośrodku, a dookoła idzie się długo.', znak: `<path d="M3 27 13 6 21 22M23 22 32 5 41 27" stroke="${G}" stroke-width="3"/><path d="M8 28H36" stroke="${L}" stroke-width="3"/>` },
  jezioro: { nazwa: 'Jezioro z wyspą', krotko: 'Jezioro', opis: 'Pośrodku leży wielkie jezioro, a na nim wyspa. Prowadzą na nią cztery groble, dwie z nich zalewa wiosna, a zimą wejdziesz tam po lodzie.', znak: `<ellipse cx="22" cy="15" rx="17" ry="11" fill="${W}" stroke="none"/><ellipse cx="22" cy="15" rx="6" ry="4.5" fill="${L}" stroke="none"/><path d="M4 15H16M28 15H40" stroke="${L}" stroke-width="2"/>` },
  bagno: { nazwa: 'Wielkie bagno', krotko: 'Bagno', opis: 'Cały środek zajmuje bagno pełne suchych wysp. Dróg jest wiele i trudno ich upilnować, a jesienią wszystko kryje mgła.', znak: `<path d="M5 8H15M22 6H38M9 15H21M28 15H40M4 22H18M25 23H36" stroke="${B}" stroke-width="3"/><circle cx="25" cy="15" r="2.6" fill="${L}" stroke="none"/><circle cx="11" cy="28" r="0" fill="${L}"/>` },
};
const LOSOWA: OpisKrainy = { nazwa: 'Losowa', krotko: 'Losowa', opis: 'Za każdym razem inna kraina.', znak: `<path d="M12 8h7l7 14h8M12 22h7l2-4M24 12l2-4h8M31 4l4 4-4 4M31 18l4 4-4 4" stroke="${G}" stroke-width="2.4"/>` };
export const opisKrainy = (mapa: number): OpisKrainy => OPISY[krainaMapy(mapa)];

/** Rząd krain do wyboru; pod nim zdanie o zaznaczonej. */
export function wyborKrainy(wybrana: Kraina | null): string {
  const karta = (k: Kraina | null, o: OpisKrainy) => `<button class="akcja ${k === wybrana ? 'on' : ''}" aria-pressed="${k === wybrana}" data-kraina="${k ?? ''}" title="${o.nazwa}"><svg viewBox="0 0 44 30" fill="none" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${o.znak}</svg>${o.krotko}</button>`;
  return `<div class="krainy">${karta(null, LOSOWA)}${KRAINY.map((k) => karta(k, OPISY[k])).join('')}</div><p class="oKrainie" role="status">${(wybrana ? OPISY[wybrana] : LOSOWA).opis}</p>`;
}
