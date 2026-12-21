import { dwarvesBuildings } from './dwarvesBuildings';
import type { FactionDef } from './types';

/** Osiedli rzemieślnicy. Umowy i dostawy zastępują ekspansję oraz wyprawy podbojowe. */
export const dwarves: FactionDef = {
  id: 'dwarves', name: 'Krasnoludy Kamiennego Progu', short: 'Krasnoludy',
  color: 0xc6b27b, css: '#c6b27b', style: 'dwarf',
  desc: 'Strzegą kamiennej kotliny. Dotrzymują opłaconych umów i wysyłają wozy z materiałami.',
  trainable: ['dwarf_guard', 'dwarf_arbalest'],
  startUnits: ['dwarf_guard', 'dwarf_guard', 'dwarf_arbalest'],
  mods: { foodUse: 0.8, territoryHeal: 1.2 },
  startStock: { mat: 180, ess: 30 }, capitalLevel: 2,
  initialRelation: 'neutral', homeland: { radius: 8, kind: 'quarry' },
  ai: {
    mode: 'merchant', aggression: 0.2, armyCap: 12, maxSettlements: 1, realmLimit: 2, playerBias: 0,
    army: [{ unit: 'dwarf_guard', weight: 3 }, { unit: 'dwarf_arbalest', weight: 2 }],
    research: [], structures: ['farm', 'lumber', 'huts', 'barracks', 'tower'],
  },
  buildings: dwarvesBuildings,
  buildingNames: { hearth: 'Kamienny Próg', barracks: 'Strażnica Klanu', tower: 'Baszta Runiczna', lumber: 'Kamieniołom', farm: 'Tarasy Uprawne', huts: 'Domostwa Klanu' },
  settlementNames: ['Kamienny Próg', 'Żelazna Kotlina', 'Ostatnia Kuźnia'],
};
