import type { UnitDef } from '../units';

export const orcUnits: UnitDef[] = [
  { noCapture: true, id: 'orc_raider', art: 'scout', name: 'Łupieżca Kła', desc: 'Szybki napastnik. Rabuje zapasy podczas wyprawy i wraca do obozu.', hp: 55, dmg: 6, range: 1, cooldown: 0.95, speed: 2.35, vision: 5, cost: { food: 24, mat: 8 }, pop: 1, trainTime: 13, upkeep: 0.05, tags: ['melee', 'light'], bonus: { civil: 1.4 }, size: 1 },
  { noCapture: true, id: 'orc_hunter', art: 'slinger', name: 'Łowca Popiołu', desc: 'Wspiera łupieżców miotanymi oszczepami. Słaby pod ostrzałem umocnień.', hp: 38, dmg: 6, range: 3.6, cooldown: 1.4, speed: 1.9, vision: 6, cost: { food: 22, mat: 12 }, pop: 1, trainTime: 15, upkeep: 0.04, tags: ['ranged'], size: 1 },
  { noCapture: true, id: 'orc_brute', art: 'warden', name: 'Łamacz Kła', desc: 'Ciężki osłaniacz najazdu. Jest powolniejszy od łupieżców.', hp: 100, dmg: 9, range: 1.1, cooldown: 1.3, speed: 1.45, vision: 4, cost: { food: 38, mat: 22 }, pop: 2, trainTime: 23, upkeep: 0.07, tags: ['melee', 'heavy'], rangedArmor: 0.8, size: 1.15 },
];
