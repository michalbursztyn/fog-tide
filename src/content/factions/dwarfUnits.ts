import type { UnitDef } from '../units';

export const dwarfUnits: UnitDef[] = [
  { id: 'dwarf_guard', art: 'warden', name: 'Tarczownik Progu', desc: 'Wytrzymała straż klanu. Broni kotliny; nie prowadzi wypraw podbojowych.', hp: 100, dmg: 7, range: 1, cooldown: 1.25, speed: 1.25, vision: 4, cost: { food: 28, mat: 22 }, pop: 1, trainTime: 18, upkeep: 0.04, tags: ['melee', 'heavy'], rangedArmor: 0.65, size: 1 },
  { id: 'dwarf_arbalest', art: 'slinger', name: 'Kusznik Klanu', desc: 'Powolny strzelec broniący wejść do krasnoludzkiej siedziby.', hp: 55, dmg: 9, range: 4.5, cooldown: 1.8, speed: 1.2, vision: 6, cost: { food: 25, mat: 26 }, pop: 1, trainTime: 20, upkeep: 0.04, tags: ['ranged'], size: 1 },
  { id: 'dwarf_caravan', art: 'ram', name: 'Wóz Kamiennego Progu', desc: 'Opłacona dostawa do wskazanej osady. Eskortuj ją, aby materiały dotarły na miejsce. Zniszczony transport przepada.', hp: 240, dmg: 0, range: 0, cooldown: 1, speed: 1.25, vision: 4, cost: {}, pop: 0, trainTime: 0, upkeep: 0, tags: ['civil'], rangedArmor: 0.75, size: 1.3 },
];
