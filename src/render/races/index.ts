import { glassArt } from '../glass';
import { glassUnit,glassPortrait,glassProjectile } from '../glass/units';
import { supplyWagon } from '../homelandArt';
// Rejestr grafiki ras graczy. Styl 'kin' (Ludzie) ma budowle w dotychczasowych modułach renderera,
// a tutaj tylko jednostki, portret i pocisk; pozostałe rasy dostarczają pełny RaceArt.
import { UNITS } from '../../content/units';
import type { Style } from '../../content/factions';
import { dwarves } from './dwarves';
import { elves } from './elves';
import { humansUnits } from './humans';
import { orcs } from './orcs';
import type { Ctx, Pose, RaceArt } from './types';

/** style czterech ras graczy */
export const PLAYER_STYLES: Style[] = ['kin', 'orc', 'elf', 'dwarf'];
/** wszystkie style z grafiką budowli (rasy graczy i frakcje SI) */
export const BUILDING_STYLES: Style[] = ['kin', 'orc', 'elf', 'dwarf', 'spore', 'glass'];

/** domyślny kolor właściciela, dla którego tekstury powstają przy starcie (w singleplayerze gracz jest zawsze pomarańczowy) */
export const STYLE_CSS: Record<Style, string> = {
  kin: '#f2a541',
  orc: '#f2a541',
  elf: '#f2a541',
  dwarf: '#f2a541',
  spore: '#c95bd6',
  glass: '#9da9b8',
  beast: '#b8c7cf',
};

const ART: Partial<Record<Style, RaceArt | null>> = { orc: orcs, elf: elves, dwarf: dwarves, glass:glassArt };

/** pełna grafika rasy (budowle, osady, mury, jednostki); null dla Ludzi, SI i ras jeszcze bez modułu */
export function raceArt(style: Style | undefined): RaceArt | null {
  return (style && ART[style]) || null;
}

/** styl, którym faktycznie rysujemy budowle: rasa bez modułu korzysta z architektury Ludzi */
export function drawnStyle(style: Style): Style {
  return (style === 'orc' || style === 'elf' || style === 'dwarf') && !raceArt(style) ? 'kin' : style;
}

export interface UnitArt {
  unit(c: Ctx, type: string, color: string, pose: Pose): boolean;
  portrait(c: Ctx, color: string): void;
  projectile(c: Ctx, color: string): void;
}

/** jednostki z pozami (wszystkie cztery rasy); null dla SI i stworów */
export function unitArt(style: Style | undefined): UnitArt | null {
  if(style==='glass')return {unit:glassUnit,portrait:glassPortrait,projectile:glassProjectile};
  if (style === 'kin') return humansUnits;
  const art = raceArt(style);
  if (!art) return style === 'orc' || style === 'elf' || style === 'dwarf' ? humansUnits : null;
  return {
    unit: (c, type, color, pose) => {
      if (type === 'dwarf_caravan') { supplyWagon(c, color, pose); return true; }
      type = UNITS[type]?.art ?? type;
      if (!['settlers', 'warden', 'slinger', 'scout', 'herbalist', 'rider', 'mistwalker', 'ram', 'horn', 'lanternkeeper'].includes(type)) return false;
      art.unit(c, type, color, pose);
      return true;
    },
    portrait: (c, color) => art.portrait(c, color),
    projectile: (c, color) => art.projectile(c, color),
  };
}
