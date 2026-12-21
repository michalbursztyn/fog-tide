import type { FactionDef } from './types';

export const beast: FactionDef = {
    id: 'beast',
    name: 'Dzikie Mgławce',
    short: 'Mgławce',
    color: 0xb8c7cf,
    css: '#b8c7cf',
    style: 'beast',
    desc: 'Istoty przypływu.',
    trainable: [],
    startUnits: [],
    mods: { mistImmune: true, foodUse: 0, territoryHeal: 0 },
    settlementNames: [],
  };
