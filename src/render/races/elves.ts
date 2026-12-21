// Grafika Elfów (styl 'elf'): pełny moduł RaceArt. Smukłe konstrukcje z bladego drewna na jasnych
// kamiennych cokołach, ostrołukowe żebra, łagodnie wygięte dachy w szałwii i łupku, zużyte płótna
// i dyskretne chłodne światła. Rysunki są w podkatalogu ./elves (materiały, budowle, osada, jednostki).
import type { RaceArt, TownPal } from './types';
import { hexToRgb } from './types';
import { building } from './elves/buildings';
import { D, SAGE, WOOD } from './elves/kit';
import { gateCrest, gatePost, hearth, huts, prop, tower, WALL, wallCrest } from './elves/settlement';
import { portrait, projectile, unit } from './elves/units';

const town: TownPal = {
  roadA: hexToRgb('#c6c1ad'),
  roadB: hexToRgb('#b4af9a'),
  roadEdge: hexToRgb('#8b8774'),
  plaza: hexToRgb('#d3d2c6'),
  plaza2: hexToRgb('#b7b8ac'),
  soilA: hexToRgb('#4f4233'),
  soilB: hexToRgb('#433829'),
  crops: [hexToRgb('#a9c98a'), hexToRgb('#d9cf8f'), hexToRgb('#8fb89a')],
  fence: hexToRgb('#cdbf98'),
  fenceDark: hexToRgb('#857556'),
};

export const elves: RaceArt = {
  style: 'elf',
  palette: (color) => ({ wall: WOOD, roof: SAGE, accent: color, dark: D }),
  town,
  wall: WALL,
  building(c, type, color) {
    if (type === 'huts') huts(c, 0, color);
    else building(c, type, color);
  },
  huts: (c, variant, color) => huts(c, variant, color),
  hearth: (c, level, color) => hearth(c, level, color),
  tower: (c, color) => tower(c, color),
  wallCrest,
  gatePost,
  gateCrest,
  prop,
  unit,
  portrait,
  projectile,
};
