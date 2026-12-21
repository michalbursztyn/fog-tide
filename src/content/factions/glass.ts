import type { FactionDef } from './types';
import { glassBuildings } from './glassBuildings';

export const glass: FactionDef = {
    id: 'glass',
    name: 'Szklani Pielgrzymi',
    short: 'Szklani',
    color: 0x9da9b8,
    css: '#9da9b8',
    style: 'glass',
    initialRelation:'neutral',capitalLevel:2,startStock:{ess:60},
    desc: 'Wędrowcy przydymionego szkła i opalu. Ich relikwiarze niosą obrzędy chroniące osady przed mgłą. Zawrzyj umowę i osłoń pielgrzymkę na drodze.',
    pitch: ['Mgła nie rani ani nie spowalnia armii. Bez Pieśni Przypływu walczy ona słabiej na zalanych polach.', 'Ogrody Soli rosną na szkliwie; Obróbka Szkliwa otwiera tam także zbiór materiałów.', 'Chóry kruszą skupione budowle, Soczewnice oślepiają wieże, Lustrzaki polują na machiny.'],
    trainable: ['shard', 'mirror', 'colossus', 'lens', 'choir', 'prism', 'settlers'],
    startUnits: ['shard', 'shard', 'mirror'],
    buildingNames: { hearth: 'Ołtarz', huts: 'Kokony', farm: 'Ogród Soli', lumber: 'Szlifiernia', condenser: 'Pryzmat', barracks: 'Kuźnia Szkła', tower: 'Iglica', shrine: 'Kaplica Echa', lighthouse: 'Latarnia Pryzmatu', anchor: 'Kotwica Kryształu', nets: 'Sieć Refrakcji', workshop: 'Huta Esencji', mill: 'Solny Młyn', bellhouse: 'Dzwon Szkła', sawmill: 'Wielka Szlifiernia', armory: 'Zbrojownia Kryształu', wall: 'Kryształowy Mur', gate: 'Brama Światła' },
    mods: { mistImmune: true, foodUse: 0.95, territoryHeal: 1 },
    buildings:glassBuildings,
    ai: {
      mode:'pilgrim',armyCap:18,
      realmLimit: 3, expansionDelay: 300,
      research: ['distill', 'resonance', 'temper', 'tidesong', 'glasswork', 'ramparts', 'silt'],
      specializations: ['port', 'fortress', 'forge'],
      aggression: 0.65,
      maxSettlements: 6,
      army: [
        { unit: 'shard', weight: 2 },
        { unit: 'colossus', weight: 1 },
        { unit: 'choir', weight: 0.6 },
        { unit: 'lens', weight: 0.35 },
        { unit: 'prism', weight: 0.25 },
      ],
      tideRaider: true,
      favoredTerrain: [6],
      demandsTribute: true,
      playerBias: 0.3,
    },
    settlementNames: ['Pryzmat Świtu', 'Iglica', 'Lustro', 'Kryształowy Chór', 'Odbicie'],
  };
