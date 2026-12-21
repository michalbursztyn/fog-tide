import { orcsBuildings } from './orcsBuildings';
import type { FactionDef } from './types';

/** Łupieżcy: skończona siedziba, własne wojsko i wyprawy. Nie dziedziczą koszar Ludzi. */
export const orcs: FactionDef = {
  id: 'orcs', name: 'Orkowie Popielnego Kła', short: 'Orkowie',
  color: 0xb86b48, css: '#b86b48', style: 'orc',
  desc: 'Obozy łupieżców. Zwiastują najazd bębnami, zabierają zapasy i wracają do siebie.',
  trainable: ['orc_raider', 'orc_hunter', 'orc_brute'],
  startUnits: ['orc_raider', 'orc_raider', 'orc_hunter'],
  mods: { foodUse: 0.9, territoryHeal: 0.9 },
  startStock: { ess: 12 },
  initialRelation: 'war', homeland: { radius: 8, kind: 'camp' },
  ai: {
    mode: 'raider', aggression: 0.45, armyCap: 18, maxSettlements: 1, realmLimit: 2, playerBias: 0.2,
    army: [{ unit: 'orc_raider', weight: 3 }, { unit: 'orc_hunter', weight: 2 }, { unit: 'orc_brute', weight: 1 }],
    research: [], structures: ['farm', 'lumber', 'huts', 'barracks', 'tower'],
  },
  buildings: orcsBuildings,
  buildingNames: { hearth: 'Krąg Wodza', barracks: 'Plac Łupieżców', tower: 'Czatownia', huts: 'Namioty', farm: 'Zagroda', lumber: 'Skład Pni' },
  settlementNames: ['Popielny Kieł', 'Krąg Bębnów', 'Czarna Palisada'],
};
