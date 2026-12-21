import type { FactionDef } from './types';

export const kin: FactionDef = {
    id: 'kin',
    name: 'Ludzie',
    short: 'Ludzie',
    color: 0xf2a541,
    css: '#f2a541',
    style: 'kin',
    desc: 'Lud, który nauczył się żyć z oddechem mgły. Wszechstronna armia i wiele dróg rozwoju.',
    pitch: ['Pełny zestaw wojska: piechota tarczowa, strzelcy, zwiad, kawaleria, uzdrowiciele, wojownicy mgły, taran i machina rezonansu.', 'Wojownicy mgły po odkryciu leczą się w mgle; pozostała armia wymaga ochrony.', 'Ludność zużywa o 15% mniej żywności niż bazowo.'],
    trainable: ['warden', 'slinger', 'scout', 'settlers', 'herbalist', 'rider', 'mistwalker', 'ram', 'horn', 'lanternkeeper'],
    startUnits: ['warden', 'warden', 'scout'],
    development: true,
    mods: { foodUse: 0.85, territoryHeal: 0.8 },
    settlementNames: ['Czuwanie', 'Brzask', 'Przystań Popiołu', 'Rdzawy Gród', 'Cicha Wola', 'Ostoja', 'Wrzosowe Echo', 'Kres', 'Latarnia', 'Mostek', 'Sól Ziemi', 'Ostatni Brzeg'],
  };

/** Ścieżka badań ludzkich botów i narzędzi testowych. SI świata ma własne profile. */
export const humanResearch = ['silt', 'distill', 'riding', 'temper', 'acoustics', 'ramparts', 'mistwalkers'];
