// Znaki rozwoju osady na mapie (tylko prezentacja): sztandar specjalizacji przy ognisku Grodu
// i Warowni oraz rekwizyty wojskowej dzielnicy przy Koszarach (stojak z włóczniami, tarcza
// łucznicza). Płótno rekwizytu 28×28, środek podstawy (14,24). Drewno i okucia mają barwy rasy,
// godło i płachta barwę specjalizacji, więc charakter osady widać także w oddaleniu.
import type Phaser from 'phaser';
import type { Style } from '../content/factions';
import { SPECS, SPEC_LIST } from '../content/specs';
import { circle, line, oval, poly, rect, shade, type Ctx } from './races/types';
import { hammers } from './races/humans/mines';
import { BUILDING_STYLES, drawnStyle } from './races';
import { pixelCanvas } from './textures';

interface Fittings {
  wood: string;
  woodL: string;
  metal: string;
  dark: string;
  cloth: string;
}

const FIT: Record<string, Fittings> = {
  kin: { wood: '#6b4a2c', woodL: '#b08a5a', metal: '#a8aeb4', dark: '#2b2018', cloth: '#ece5d2' },
  orc: { wood: '#523822', woodL: '#946c44', metal: '#a2a8ae', dark: '#271c15', cloth: '#ccb088' },
  elf: { wood: '#b89a72', woodL: '#e6d7b6', metal: '#c8d0d4', dark: '#29262f', cloth: '#e6e0cf' },
  dwarf: { wood: '#5e4428', woodL: '#7d5d38', metal: '#d99a5c', dark: '#2a2420', cloth: '#d0ccc0' },
  spore: { wood: '#85608f', woodL: '#d9b8df', metal: '#f2c8f5', dark: '#3a2440', cloth: '#e9dccb' },
  glass: { wood: '#8aa0aa', woodL: '#e8fbff', metal: '#ffffff', dark: '#1e3a48', cloth: '#bfe9f2' },
};
const fit = (style: Style): Fittings => FIT[drawnStyle(style)] ?? FIT.kin;

/** godło specjalizacji na płachcie: środek (x, y) */
function emblem(c: Ctx, spec: string, x: number, y: number, col: string): void {
  switch (spec) {
    case 'granary':
      // snop zboża
      for (const dx of [-2, 0, 2]) line(c, x + dx * 0.5, y + 4, x + dx, y - 2, col, 1.2);
      oval(c, x - 2, y - 3, 1, 2, col);
      oval(c, x, y - 3.6, 1, 2, col);
      oval(c, x + 2, y - 3, 1, 2, col);
      line(c, x - 2, y + 1, x + 2, y + 1, col, 1.2);
      break;
    case 'port':
      // dzwon mgły
      poly(c, [x - 3.6, y + 3, x - 2.6, y - 1, x - 1.4, y - 3.4, x + 1.4, y - 3.4, x + 2.6, y - 1, x + 3.6, y + 3], col);
      circle(c, x, y + 4, 1.1, col);
      break;
    case 'forge':
      // młot
      rect(c, x - 3.6, y - 4, 7.2, 3, col);
      line(c, x, y - 1, x, y + 5, col, 1.6, 'butt');
      break;
    case 'fortress':
      // tarcza z wieżą
      poly(c, [x - 3.6, y - 4, x + 3.6, y - 4, x + 3.6, y, x, y + 4.4, x - 3.6, y], col);
      break;
    case 'mining':
      // pyrlik i żelazko
      hammers(c, x, y + 0.6, col, 0.95);
      break;
  }
}

/** sztandar specjalizacji: wysokie drzewce, poprzeczka i płachta w barwie specjalizacji z godłem */
function drawStandard(c: Ctx, spec: string, style: Style): void {
  const f = fit(style);
  const sp = SPECS[spec];
  const x = 12;
  const by = 25;
  c.fillStyle = 'rgba(10,10,20,0.3)';
  c.beginPath();
  c.ellipse(x + 1, by - 1, 6, 1.8, 0, 0, Math.PI * 2);
  c.fill();
  line(c, x, by, x, 3, f.dark, 3, 'butt');
  line(c, x, by, x, 3, f.wood, 1.6, 'butt');
  circle(c, x, 3, 1.6, f.metal, f.dark, 0.7);
  line(c, x - 1, 6, x + 12, 6, f.dark, 2.6, 'butt');
  line(c, x - 1, 6, x + 12, 6, f.woodL, 1.4, 'butt');
  poly(c, [x + 1, 7, x + 12, 7, x + 12, 21, x + 6.5, 18, x + 1, 21], sp.color, f.dark, 1);
  poly(c, [x + 1, 7, x + 4, 7, x + 4, 19.6, x + 1, 21], shade(sp.color, 0.25));
  emblem(c, spec, x + 6.5, 12.6, shade(sp.color, -0.62));
  rect(c, x - 2.4, by - 2, 4.8, 2, f.woodL, f.dark, 0.7);
}

/** stojak z włóczniami i tarczami (przy Koszarach z zapleczem); barwy neutralne, bo rekwizyt jest wspólny dla właścicieli */
function drawRack(c: Ctx, style: Style): void {
  const color = '#9a8a6a';
  const f = fit(style);
  const x = 14;
  const by = 24;
  c.fillStyle = 'rgba(10,10,20,0.3)';
  c.beginPath();
  c.ellipse(x + 1, by - 1, 8, 2, 0, 0, Math.PI * 2);
  c.fill();
  for (const k of [-5, -1.6, 1.8, 5.2]) {
    line(c, x + k, by - 1, x + k + 0.8, by - 18, f.dark, 2.2);
    line(c, x + k, by - 1, x + k + 0.8, by - 18, f.woodL, 1.1);
    poly(c, [x + k - 0.4, by - 17, x + k + 0.8, by - 21, x + k + 2, by - 17], f.metal, f.dark, 0.6);
  }
  line(c, x - 8, by - 7, x + 8, by - 7, f.dark, 2.8, 'butt');
  line(c, x - 8, by - 7, x + 8, by - 7, f.wood, 1.6, 'butt');
  for (const k of [-6, 6]) line(c, x + k, by, x + k, by - 8, f.wood, 1.6, 'butt');
  circle(c, x - 3.4, by - 3.6, 2.8, color, f.dark, 0.8);
  circle(c, x + 3.6, by - 3.6, 2.8, shade(color, -0.2), f.dark, 0.8);
}

/** tarcza łucznicza na stojaku */
function drawTarget(c: Ctx, style: Style): void {
  const color = '#b8483a';
  const f = fit(style);
  const x = 14;
  const by = 24;
  c.fillStyle = 'rgba(10,10,20,0.3)';
  c.beginPath();
  c.ellipse(x + 1, by - 1, 6, 1.8, 0, 0, Math.PI * 2);
  c.fill();
  line(c, x - 4, by, x, by - 14, f.dark, 2.4);
  line(c, x + 4, by, x, by - 14, f.dark, 2.4);
  line(c, x - 4, by, x, by - 14, f.wood, 1.2);
  circle(c, x, by - 12, 6, f.cloth, f.dark);
  circle(c, x, by - 12, 4, color);
  circle(c, x, by - 12, 1.8, f.dark);
  line(c, x - 4, by - 13, x + 1, by - 13.6, f.woodL, 1);
}

/** wózek górniczy z rudą na krótkim odcinku toru (Gwarectwo, plac kopalni) */
function drawOreCart(c: Ctx, style: Style): void {
  const f = fit(style);
  const x = 14, by = 23;
  c.fillStyle = 'rgba(10,10,20,0.3)';
  c.beginPath();
  c.ellipse(x + 1, by, 11, 2.4, 0, 0, Math.PI * 2);
  c.fill();
  for (let k = -10; k <= 10; k += 4) line(c, x + k, by + 1.5, x + k + 1.5, by - 1.5, f.wood, 1.6, 'butt');
  line(c, x - 12, by - 1, x + 12, by - 1, f.metal, 1, 'butt');
  line(c, x - 12, by + 1, x + 12, by + 1, f.metal, 1, 'butt');
  oval(c, x, by - 9, 6, 3.2, '#5a2c1c', f.dark, 0, Math.PI * 2, 0.8);
  circle(c, x - 2.5, by - 10, 2, '#9a4a2a', f.dark, 0.8);
  circle(c, x + 2.2, by - 10.4, 1.9, '#9a4a2a', f.dark, 0.8);
  rect(c, x - 3, by - 11.4, 2, 2, '#f0a868');
  poly(c, [x - 7, by - 9, x + 7, by - 9, x + 6, by - 3, x - 6, by - 3], f.wood, f.dark, 1.1);
  rect(c, x - 6, by - 8, 2, 4, f.woodL);
  for (const wx of [x - 3.5, x + 3.5]) circle(c, wx, by - 2, 2, f.metal, f.dark, 0.8);
}

/** stos stojaków obudowy z belką na kozłach (Gwarectwo, plac kopalni) */
function drawTimberStack(c: Ctx, style: Style): void {
  const f = fit(style);
  const x = 14, by = 24;
  c.fillStyle = 'rgba(10,10,20,0.3)';
  c.beginPath();
  c.ellipse(x + 1, by - 1, 10, 2.2, 0, 0, Math.PI * 2);
  c.fill();
  for (let r = 0; r < 3; r++)
    for (let k = 0; k < 4 - r; k++) circle(c, x - 6 + k * 4 + r * 2, by - 2.2 - r * 3.6, 2, '#c49a6c', f.dark, 0.8);
  for (const k of [-8, 8]) {
    line(c, x + k - 2, by, x + k + 2, by - 9, f.dark, 2.4);
    line(c, x + k + 2, by, x + k - 2, by - 9, f.dark, 2.4);
  }
  line(c, x - 10, by - 10, x + 10, by - 10, f.dark, 3, 'butt');
  line(c, x - 10, by - 10, x + 10, by - 10, f.woodL, 1.6, 'butt');
}

/** sterta urobku w koszach i lampa górnicza na słupku (Gwarectwo przy ognisku) */
function drawOreBaskets(c: Ctx, style: Style): void {
  const f = fit(style);
  const by = 24;
  c.fillStyle = 'rgba(10,10,20,0.3)';
  c.beginPath();
  c.ellipse(15, by - 1, 10, 2.2, 0, 0, Math.PI * 2);
  c.fill();
  line(c, 22, by, 22, by - 15, f.dark, 2.6, 'butt');
  line(c, 22, by, 22, by - 15, f.woodL, 1.3, 'butt');
  oval(c, 22, by - 12, 4, 3.6, 'rgba(246,213,138,0.35)');
  rect(c, 20, by - 14, 4, 4, '#f6d58a', f.dark, 0.8);
  for (const [x, y] of [[7, by], [13, by + 0.5]] as const) {
    poly(c, [x - 3.5, y - 6, x + 3.5, y - 6, x + 2.6, y, x - 2.6, y], '#ddb95a', f.dark, 0.9);
    line(c, x - 3, y - 3, x + 3, y - 3, '#a8893c', 1, 'butt');
    circle(c, x - 1.2, y - 6.6, 1.7, '#9a4a2a', f.dark, 0.8);
    circle(c, x + 1.6, y - 6.8, 1.5, '#9a4a2a', f.dark, 0.8);
  }
}

export const MILITARY_PROPS = ['rack', 'target'];
/** rekwizyty górnicze: Gwarectwo przy ognisku i plac kopalni (sim/mines) */
export const MINING_PROPS = ['orecart', 'timber', 'ore'];

export function standardKey(spec: string, style: Style): string {
  return `std_${spec}_${drawnStyle(style)}`;
}

export function militaryPropKey(kind: string, style: Style): string {
  return `mprop_${kind}_${drawnStyle(style)}`;
}

/** tekstury sztandarów i rekwizytów wojskowych dla wszystkich stylów budowli (raz, przy starcie) */
export function makeDistrictTextures(scene: Phaser.Scene): void {
  for (const style of BUILDING_STYLES) {
    for (const sp of SPEC_LIST) pixelCanvas(scene, standardKey(sp.id, style), 28, 28, (c) => drawStandard(c, sp.id, style));
    pixelCanvas(scene, militaryPropKey('rack', style), 28, 28, (c) => drawRack(c, style));
    pixelCanvas(scene, militaryPropKey('target', style), 28, 28, (c) => drawTarget(c, style));
    pixelCanvas(scene, militaryPropKey('orecart', style), 28, 28, (c) => drawOreCart(c, style));
    pixelCanvas(scene, militaryPropKey('timber', style), 28, 28, (c) => drawTimberStack(c, style));
    pixelCanvas(scene, militaryPropKey('ore', style), 28, 28, (c) => drawOreBaskets(c, style));
  }
}
