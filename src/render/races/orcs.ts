// Grafika Orków (styl 'orc'): pełny moduł RaceArt. Ciężkie poziome bale na niskich podmurówkach
// z suchego kamienia, niskie szerokie dachy ze zszywanych skór ze skrzyżowanymi drągami na kalenicy,
// żelazne klamry, kosze z żarem i dym palenisk. Wojsko: szerokie barki, szarozielona skóra, małe kły,
// skóry, futra i żelazo; okrągłe tarcze z umbem w barwie właściciela, topory i oszczepy.
// Rysunki są w podkatalogu ./orcs (materiały, budowle, dzielnice, osada, rekwizyty, jednostki).
import type { RaceArt, TownPal } from './types';
import { hexToRgb } from './types';
import { building } from './orcs/buildings';
import { K } from './orcs/kit';
import { prop } from './orcs/props';
import { gateCrest, gatePost, hearth, huts, tower, WALL, wallCrest } from './orcs/settlement';
import { portrait, projectile, unit } from './orcs/units';

/** ubita ciemna ziemia dróg, place z kamiennych płyt, ciemna gleba, jęczmień i rzepa, płoty z bali */
const town: TownPal = {
  roadA: hexToRgb('#7d6a50'),
  roadB: hexToRgb('#6e5c44'),
  roadEdge: hexToRgb('#4f412f'),
  plaza: hexToRgb('#86827a'),
  plaza2: hexToRgb('#6f6b64'),
  soilA: hexToRgb('#4f3c2a'),
  soilB: hexToRgb('#3f3022'),
  crops: [hexToRgb('#c4ab5c'), hexToRgb('#71904a'), hexToRgb('#a88a4e')],
  fence: hexToRgb('#6b4a2c'),
  fenceDark: hexToRgb('#3e2b1c'),
};

export const orcs: RaceArt = {
  style: 'orc',
  palette: (color) => ({ wall: K.logM, roof: K.hide, accent: color, dark: K.dark }),
  town,
  wall: WALL,
  building: (c, type, color) => building(c, type, color),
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
