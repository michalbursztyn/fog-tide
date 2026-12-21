// Rusztowania budowy i rozbudowy osad (tylko prezentacja). Budowla w budowie wyrasta od dołu w ramie
// z drągów i pomostów; osada w trakcie rozbudowy w Gród albo Warownię stoi w szerszych rusztowaniach
// z żurawiem i stosem materiałów. Materiał rusztowań odpowiada rasie: ciemne deski Ludzi, bale Orków,
// blade drewno Elfów, belki i miedź Krasnoludów. Grzybnia i Szklani rosną po swojemu, bez rusztowań.
import type Phaser from 'phaser';
import type { Style } from '../content/factions';
import { circle, line, poly, rect, type Ctx } from './races/types';
import { pixelCanvas } from './textures';

interface Timber {
  pole: string;
  plank: string;
  rope: string;
  load: string;
  loadD: string;
  dark: string;
}

const TIMBER: Partial<Record<Style, Timber>> = {
  kin: { pole: '#7b5634', plank: '#b08a5a', rope: '#ddd4b6', load: '#c8c1b2', loadD: '#8f8a80', dark: '#2b2018' },
  orc: { pole: '#523822', plank: '#946c44', rope: '#cdb88c', load: '#96948e', loadD: '#6c6a66', dark: '#271c15' },
  elf: { pole: '#b89a72', plank: '#e6d7b6', rope: '#e6e0cf', load: '#e4e2d6', loadD: '#a7aca2', dark: '#29262f' },
  dwarf: { pole: '#5e4428', plank: '#7d5d38', rope: '#c07a45', load: '#b3afa4', loadD: '#7d7a72', dark: '#2a2420' },
};

/** czy styl buduje w rusztowaniach (rasy graczy) */
export function hasScaffold(style: Style): boolean {
  return !!TIMBER[style];
}

/** drąg: jasne drewno z cienką ciemną krawędzią po prawej (rusztowanie bez konturu, żeby było ażurowe) */
function pole(c: Ctx, t: Timber, x0: number, y0: number, x1: number, y1: number, w = 2): void {
  line(c, x0 + 1, y0, x1 + 1, y1, t.dark, w, 'butt');
  line(c, x0, y0, x1, y1, t.pole, w, 'butt');
}

function plank(c: Ctx, t: Timber, x0: number, x1: number, y: number): void {
  rect(c, x0, y - 2, x1 - x0, 2, t.plank);
  rect(c, x0, y, x1 - x0, 1, t.dark);
}

/** stos ciosów i desek przy budowie */
function load(c: Ctx, t: Timber, x: number, y: number): void {
  rect(c, x - 1, y - 5, 8, 6, t.dark);
  rect(c, x, y - 4, 6, 4, t.load);
  rect(c, x + 2, y - 7, 4, 3, t.loadD);
  rect(c, x - 4, y - 2, 4, 2, t.plank);
}

/** rusztowanie pojedynczej budowli: płótno 48×48, środek podstawy (24,38); środek zostaje odsłonięty */
function drawScaffold(c: Ctx, t: Timber): void {
  const by = 38;
  for (const x of [5, 43]) pole(c, t, x, by, x, by - 28);
  for (const x of [15, 33]) pole(c, t, x, by, x, by - 12);
  plank(c, t, 3, 45, by - 12);
  plank(c, t, 3, 13, by - 23);
  plank(c, t, 35, 45, by - 23);
  pole(c, t, 5, by - 2, 15, by - 11, 1.4);
  // drabina z prawej
  line(c, 37, by, 39, by - 12, t.pole, 1.4);
  line(c, 41, by, 43, by - 12, t.pole, 1.4);
  for (let k = 3; k < 12; k += 3) line(c, 37 + (k / 12) * 2, by - k, 41 + (k / 12) * 2, by - k, t.plank, 1.2);
  // ramię z bloczkiem i wiadrem
  pole(c, t, 5, by - 28, 16, by - 31, 1.6);
  line(c, 15, by - 30, 15, by - 20, t.rope, 1);
  rect(c, 13, by - 20, 4, 3, t.load);
  rect(c, 13, by - 17, 4, 1, t.dark);
  load(c, t, 24, by + 1);
}

/** rusztowania rozbudowy osady: płótno 64×60, środek podstawy (32,50); po bokach i z żurawiem nad dachem */
function drawRaise(c: Ctx, t: Timber, color: string): void {
  const by = 50;
  for (const x of [4, 15, 49, 60]) pole(c, t, x, by, x, by - 34);
  for (const y of [by - 13, by - 25]) {
    plank(c, t, 2, 18, y);
    plank(c, t, 46, 62, y);
  }
  pole(c, t, 4, by - 2, 15, by - 12, 1.4);
  pole(c, t, 60, by - 2, 49, by - 12, 1.4);
  pole(c, t, 4, by - 14, 15, by - 24, 1.4);
  // żuraw z ramieniem nad budową
  pole(c, t, 15, by - 34, 36, by - 46, 2);
  pole(c, t, 4, by - 34, 15, by - 42, 1.4);
  line(c, 35, by - 45, 35, by - 32, t.rope, 1);
  rect(c, 32, by - 32, 6, 3, t.load);
  rect(c, 32, by - 29, 6, 1, t.dark);
  // proporzec na szczycie rusztowań
  line(c, 60, by - 34, 60, by - 46, t.dark, 1.6, 'butt');
  poly(c, [60, by - 46, 52, by - 43.6, 60, by - 41], color, t.dark, 0.8);
  load(c, t, 20, by + 3);
  load(c, t, 40, by + 3);
  circle(c, 47, by + 1, 1.6, t.loadD);
}

export function scaffoldKey(style: Style, kind: 'b' | 'h', color = ''): string {
  return `scaffold_${kind}_${style}${color ? `_${color.replace('#', '')}` : ''}`;
}

/** tekstura rusztowania (null: styl bez rusztowań) */
export function ensureScaffoldTexture(scene: Phaser.Scene, style: Style, kind: 'b' | 'h', color = '#f2a541'): string | null {
  const t = TIMBER[style];
  if (!t) return null;
  const key = scaffoldKey(style, kind, kind === 'h' ? color : '');
  // bez ciemnego konturu: rusztowanie ma być ażurowe, a budowla za nim widoczna
  if (kind === 'b') pixelCanvas(scene, key, 48, 48, (c) => drawScaffold(c, t), () => false);
  else pixelCanvas(scene, key, 64, 60, (c) => drawRaise(c, t, color), () => false);
  return key;
}
