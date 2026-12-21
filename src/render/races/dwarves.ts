// Krasnoludy: pełny moduł grafiki zgodny z kontraktem RaceArt (./types.ts).
// Kamienne cokoły i mury z ciosów, ciemne belki, miedziane okucia i rynny z patyną, strome dachy
// z łupka i ciemnej dachówki, kominy z żarem kuźni. Wojsko niskie i krępe: brody, kolczugi, hełmy,
// młoty i kusze. Rysunki w ./dwarves/*.ts, tutaj tylko zestawienie modułu.
import type { RaceArt, TownPal } from './types';
import { building, hearth, huts } from './dwarves/buildings';
import { gateCrest, gatePost, tower, wall, wallCrest } from './dwarves/defense';
import { prop } from './dwarves/props';
import { portrait, projectile, unit } from './dwarves/units';

/** brukowane szare drogi, place z płyt, ciemna ziemia, żyto i kartofle, niskie kamienne murki */
const town: TownPal = {
  roadA: [142, 139, 132],
  roadB: [124, 121, 115],
  roadEdge: [88, 85, 80],
  plaza: [161, 157, 148],
  plaza2: [134, 130, 122],
  soilA: [78, 61, 44],
  soilB: [63, 49, 34],
  crops: [[201, 178, 106], [111, 143, 74], [168, 144, 90]],
  fence: [150, 146, 136],
  fenceDark: [85, 82, 76],
};

export const dwarves: RaceArt = {
  style: 'dwarf',
  palette: (color) => ({ wall: '#9a968c', roof: '#4f5662', accent: color, dark: '#2a2420' }),
  town,
  wall,
  building: (c, type, color, p) => building(c, type, color, p),
  huts: (c, variant, color) => huts(c, variant, color),
  hearth: (c, level, color) => hearth(c, level, color),
  tower,
  wallCrest,
  gatePost,
  gateCrest,
  prop,
  unit,
  portrait,
  projectile,
};
