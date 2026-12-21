// Grafika rozwoju osad: warianty chat, ognisko na każdym poziomie, centra dzielnic i rekwizyty.
import Phaser from 'phaser';
import type { Style } from '../content/factions';
import { BUILDING_STYLES, drawnStyle, raceArt, STYLE_CSS } from './races';
import { buildingKey, circle, drawBuilding, drawWall, flag, house, makeTowerTexture, palette, pixelCanvas, poly, shade, type Pal } from './textures';
import { drawCultureBuilding, drawCultureProp } from './cultureArt';
import { FORTIFICATION_CANVAS, fortificationOutline, gateAxis } from './fortificationArt';
import { drawWoodman, drawWoodpile, HUMAN_WORKS, humanWork, workCanvas, WOODMAN_CANVAS, WOODPILE_CANVAS } from './races/humans/works';
import { humanStables, STABLE_CANVAS } from './races/humans/herds';
import { drawThrowerTower, TOWER_CANVAS } from './towerArt';
import { DEPOSIT_CANVAS, drawDeposit, drawHauler, drawMineHeap, drawWheelFrame, HAULER_CANVAS, HEAP_CANVAS, humanMine, MINE_CANVAS, wheelCanvas } from './races/humans/mines';

type Ctx = CanvasRenderingContext2D;

export const HUT_VARIANTS = 6;

export function hutKey(style: Style, v: number): string {
  return `b_${style}_huts_${v}`;
}

export function hearthKey(style: Style, level: number): string {
  return level <= 1 ? `b_${style}_hearth` : `b_${style}_hearth_${level}`;
}

/** cień pod budynkiem */
function shadow(c: Ctx, cx: number, by: number, rx: number): void {
  c.fillStyle = 'rgba(10,10,20,0.32)';
  c.beginPath();
  c.ellipse(cx + 2, by - 2, rx, rx * 0.3, 0, 0, Math.PI * 2);
  c.fill();
}

/** chaty: 0-2 luźna zabudowa, 3-5 zwarta (gdy obok stoją inne chaty) */
function drawHuts(c: Ctx, style: Style, p: Pal, v: number, color = STYLE_CSS[style]): void {
  const cx = 24;
  const by = 38;
  shadow(c, cx, by, 15);
  const art = raceArt(style);
  if (art) { art.huts(c, v, color, p); return; }
  const dense = v >= 3;
  const k = v % 3;
  if (!dense) {
    if (k === 0) {
      house(c, cx - 7, by - 3, 12, 9, p, style);
      house(c, cx + 8, by - 6, 11, 8, p, style);
    } else if (k === 1) {
      house(c, cx - 2, by - 3, 15, 10, p, style);
      if (style === 'kin') {
        // stóg i płotek
        c.fillStyle = '#c9a24e';
        c.beginPath();
        c.ellipse(cx + 13, by - 6, 4.5, 5, 0, Math.PI, 0);
        c.fill();
        c.fillStyle = '#7b5634';
        for (let i = 0; i < 4; i++) c.fillRect(cx - 18 + i * 3, by - 6, 1.5, 5);
        c.fillRect(cx - 18, by - 5, 10, 1);
      } else circle(c, cx + 12, by - 5, 3.5, p.accent, p.dark);
    } else {
      house(c, cx - 9, by - 5, 11, 8, p, style);
      house(c, cx + 4, by - 2, 13, 9, p, style);
    }
    return;
  }
  // zwarta zabudowa: wyższe, piętrowe domy
  if (style === 'kin') {
    const bw = k === 1 ? 26 : 20;
    const x0 = cx - bw / 2 + (k === 2 ? -2 : 0);
    c.fillStyle = shade(p.wall, -0.06);
    c.fillRect(x0, by - 19, bw, 16);
    c.strokeStyle = p.dark;
    c.lineWidth = 1;
    c.strokeRect(x0, by - 19, bw, 16);
    // belki muru pruskiego
    c.strokeStyle = '#6a4a2c';
    c.beginPath();
    c.moveTo(x0, by - 11);
    c.lineTo(x0 + bw, by - 11);
    for (let i = 1; i < bw / 7; i++) {
      c.moveTo(x0 + i * 7, by - 19);
      c.lineTo(x0 + i * 7, by - 3);
    }
    c.stroke();
    poly(c, [x0 - 2, by - 19, x0 + bw / 2, by - 31, x0 + bw + 2, by - 19], p.roof, p.dark);
    c.fillStyle = '#5a4a3c';
    c.fillRect(x0 + bw - 7, by - 31, 3, 7);
    for (let i = 0; i < Math.floor(bw / 7); i++) {
      c.fillStyle = '#f6d58a';
      c.fillRect(x0 + 3 + i * 7, by - 16, 2.5, 2.5);
    }
    c.fillStyle = '#4a3020';
    c.fillRect(x0 + 4, by - 9, 4, 6);
    if (k === 2) {
      c.fillStyle = '#5f7f3a';
      c.fillRect(cx + 10, by - 6, 8, 4);
      circle(c, cx + 12, by - 7, 1.5, '#e2cf86');
      circle(c, cx + 16, by - 7, 1.5, '#c9a7c9');
    }
  } else if (style === 'spore') {
    house(c, cx - 6, by - 3, 16, 16, p, style);
    house(c, cx + 9, by - 4, 11, 10, p, style);
    if (k > 0) house(c, cx - 15, by - 2, 9, 8, p, style);
  } else {
    house(c, cx - 4, by - 3, 14, 13, p, style);
    house(c, cx + 9, by - 4, 9, 9, p, style);
    if (k > 0) house(c, cx - 14, by - 2, 8, 7, p, style);
  }
}

/** ognisko na poziomie 2 i 3: większa zabudowa centrum */
function drawHearthLevel(c: Ctx, style: Style, color: string, p: Pal, level: number): void {
  const cx = 32;
  const by = 50;
  shadow(c, cx, by, level === 3 ? 28 : 23);
  const art = raceArt(style);
  if (art) art.hearth(c, level, color, p);
  else if (style === 'kin') {
    if (level === 3) {
      // mur z basztami
      c.fillStyle = '#8f8c96';
      c.fillRect(cx - 26, by - 12, 52, 10);
      c.strokeStyle = '#3d3a44';
      c.strokeRect(cx - 26, by - 12, 52, 10);
      for (let i = 0; i < 9; i++) c.fillRect(cx - 26 + i * 6, by - 15, 3, 3);
      for (const tx of [-26, 22]) {
        c.fillStyle = '#9b98a2';
        c.fillRect(cx + tx, by - 24, 8, 22);
        c.strokeRect(cx + tx, by - 24, 8, 22);
        poly(c, [cx + tx - 1, by - 24, cx + tx + 4, by - 31, cx + tx + 9, by - 24], p.roof, p.dark);
      }
    }
    house(c, cx - 13, by - 4, 15, 12, p, style);
    house(c, cx + 13, by - 4, 14, 11, p, style);
    // hala
    c.fillStyle = '#c9b08a';
    c.fillRect(cx - 9, by - 22, 18, 18);
    c.strokeStyle = p.dark;
    c.strokeRect(cx - 9, by - 22, 18, 18);
    poly(c, [cx - 11, by - 22, cx, by - 33, cx + 11, by - 22], p.roof, p.dark);
    c.fillStyle = '#4a3020';
    c.fillRect(cx - 3, by - 12, 6, 8);
    c.fillStyle = '#f6d58a';
    c.fillRect(cx - 7, by - 18, 3, 3);
    c.fillRect(cx + 4, by - 18, 3, 3);
    // wieża z ogniem
    c.fillStyle = '#8c7a62';
    c.fillRect(cx + 4, by - 36, 7, 14);
    c.strokeRect(cx + 4, by - 36, 7, 14);
    poly(c, [cx + 2, by - 36, cx + 7.5, by - 42, cx + 13, by - 36], p.roof, p.dark);
    circle(c, cx + 7.5, by - 30, 2.5, '#ffcf5a');
    c.strokeStyle = '#2b2018';
    c.lineWidth = 1.2;
    c.beginPath();
    c.moveTo(cx + 7.5, by - 41);
    c.lineTo(cx + 7.5, by - 46);
    c.stroke();
    poly(c, [cx + 7.5, by - 46, cx + 15.5, by - 44, cx + 7.5, by - 41.5], color, 'rgba(0,0,0,0.4)');
    if (level === 3) flag(c, cx - 22, by - 30, color);
  } else if (style === 'spore') {
    const caps = level === 3 ? 5 : 3;
    for (let i = 0; i < caps; i++) {
      const x = cx - 18 + (i * 36) / Math.max(1, caps - 1);
      const hgt = 10 + ((i * 7) % 9);
      c.fillStyle = p.wall;
      c.fillRect(x - 2, by - hgt, 4, hgt);
      c.beginPath();
      c.ellipse(x, by - hgt, 7, 5, 0, Math.PI, 0);
      c.closePath();
      c.fillStyle = shade(color, -0.1 + i * 0.05);
      c.fill();
      c.strokeStyle = p.dark;
      c.stroke();
    }
    c.beginPath();
    c.ellipse(cx, by - 20, 15, 13, 0, 0, Math.PI * 2);
    c.fillStyle = p.roof;
    c.fill();
    c.stroke();
    c.beginPath();
    c.ellipse(cx, by - 20, 9, 7, 0, 0, Math.PI * 2);
    c.fillStyle = shade(color, 0.35);
    c.fill();
    circle(c, cx, by - 20, 3.5, '#fff0ff');
  } else {
    const sp = level === 3 ? [-22, -12, 12, 22] : [-16, 16];
    for (const x of sp) {
      const hgt = 18 + Math.abs(x) * 0.4;
      poly(c, [cx + x - 5, by - 2, cx + x, by - hgt - 8, cx + x + 5, by - 2], shade(color, 0.2), p.dark);
    }
    poly(c, [cx - 12, by - 2, cx - 6, by - 32, cx, by - 50, cx + 6, by - 32, cx + 12, by - 2], p.roof, p.dark);
    poly(c, [cx, by - 50, cx + 6, by - 32, cx + 12, by - 2, cx + 1, by - 2], p.wall, p.dark);
    circle(c, cx, by - 30, 3, '#ffffff');
  }
}

/** centra dzielnic (rysowane jednakowo dla wszystkich kultur, kolorem frakcji) */
function drawHub(c: Ctx, type: string, style: Style, color: string, p: Pal): void {
  const cx = 24;
  const by = 38;
  shadow(c, cx, by, 16);
  const art = raceArt(style);
  if (art) { art.building(c, type, color, p); return; }
  if (drawCultureBuilding(c, type, style, color, p)) return;
  switch (type) {
    case 'mill': {
      c.fillStyle = style === 'kin' ? '#d9c7a2' : p.wall;
      c.fillRect(cx - 7, by - 22, 14, 19);
      c.strokeStyle = p.dark;
      c.strokeRect(cx - 7, by - 22, 14, 19);
      poly(c, [cx - 9, by - 22, cx, by - 31, cx + 9, by - 22], p.roof, p.dark);
      c.fillStyle = '#4a3020';
      c.fillRect(cx - 2, by - 10, 4, 7);
      // skrzydła
      c.strokeStyle = '#6b4a2c';
      c.lineWidth = 2;
      const hx = cx;
      const hy = by - 24;
      for (let i = 0; i < 4; i++) {
        const a = Math.PI / 4 + (i * Math.PI) / 2;
        c.beginPath();
        c.moveTo(hx, hy);
        c.lineTo(hx + Math.cos(a) * 16, hy + Math.sin(a) * 16);
        c.stroke();
        c.fillStyle = 'rgba(240,230,205,0.9)';
        c.save();
        c.translate(hx, hy);
        c.rotate(a);
        c.fillRect(5, -1, 11, 4);
        c.restore();
      }
      circle(c, hx, hy, 2, '#3b2b1c');
      c.fillStyle = '#c9a24e';
      c.fillRect(cx + 9, by - 7, 6, 4);
      break;
    }
    case 'bellhouse': {
      c.fillStyle = '#6e7d86';
      c.fillRect(cx - 6, by - 27, 12, 24);
      c.strokeStyle = '#1d262c';
      c.strokeRect(cx - 6, by - 27, 12, 24);
      c.fillStyle = '#2a3238';
      c.fillRect(cx - 4, by - 24, 8, 9);
      poly(c, [cx - 4, by - 16, cx, by - 23, cx + 4, by - 16], '#c9a54e', '#5a4a20');
      poly(c, [cx - 8, by - 27, cx, by - 35, cx + 8, by - 27], '#4d5d66', '#1d262c');
      c.fillStyle = color;
      c.fillRect(cx - 6, by - 14, 12, 2);
      c.strokeStyle = 'rgba(160,230,245,0.8)';
      c.lineWidth = 1.5;
      for (const r of [14, 18]) {
        c.beginPath();
        c.arc(cx, by - 19, r, -0.5, 0.5);
        c.stroke();
        c.beginPath();
        c.arc(cx, by - 19, r, Math.PI - 0.5, Math.PI + 0.5);
        c.stroke();
      }
      break;
    }
    case 'sawmill': {
      c.fillStyle = '#9a7a52';
      c.fillRect(cx - 15, by - 14, 22, 11);
      c.strokeStyle = p.dark;
      c.strokeRect(cx - 15, by - 14, 22, 11);
      poly(c, [cx - 17, by - 14, cx - 4, by - 22, cx + 9, by - 14], style === 'kin' ? p.roof : shade(color, -0.2), p.dark);
      circle(c, cx + 12, by - 10, 6, '#7b5634', '#3b2b1c');
      c.strokeStyle = '#3b2b1c';
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 2;
        c.beginPath();
        c.moveTo(cx + 12, by - 10);
        c.lineTo(cx + 12 + Math.cos(a) * 6, by - 10 + Math.sin(a) * 6);
        c.stroke();
      }
      c.fillStyle = '#c49a6c';
      for (let i = 0; i < 3; i++) {
        c.fillRect(cx - 14 + i * 2, by - 4 - i * 2.5, 12, 2.5);
      }
      flag(c, cx - 12, by - 20, color);
      break;
    }
    case 'armory': {
      c.fillStyle = '#8f8c96';
      c.fillRect(cx - 14, by - 18, 28, 15);
      c.strokeStyle = '#3d3a44';
      c.strokeRect(cx - 14, by - 18, 28, 15);
      for (let i = 0; i < 6; i++) c.fillRect(cx - 14 + i * 5, by - 21, 3, 3);
      c.fillStyle = '#2a2430';
      c.fillRect(cx - 4, by - 12, 8, 9);
      // tarcze na murze
      circle(c, cx - 9, by - 11, 3, color, '#2a2430');
      circle(c, cx + 9, by - 11, 3, color, '#2a2430');
      flag(c, cx, by - 21, color);
      break;
    }
  }
}

function drawProp(c: Ctx, kind: string, color: string): void {
  const cx = 14;
  const by = 24;
  c.fillStyle = 'rgba(10,10,20,0.3)';
  c.beginPath();
  c.ellipse(cx + 1, by - 1, 7, 2, 0, 0, Math.PI * 2);
  c.fill();
  const dark = '#2a2018';
  switch (kind) {
    case 'barrels':
      for (const [x, y] of [
        [-4, 0],
        [3, 0],
        [-0.5, -5],
      ]) {
        c.fillStyle = '#8a6238';
        c.fillRect(cx + x - 3, by + y - 7, 6, 7);
        c.strokeStyle = dark;
        c.strokeRect(cx + x - 3, by + y - 7, 6, 7);
        c.fillStyle = '#5e4426';
        c.fillRect(cx + x - 3, by + y - 5, 6, 1);
      }
      break;
    case 'well':
      c.fillStyle = '#8d8a92';
      c.fillRect(cx - 6, by - 7, 12, 6);
      c.strokeStyle = '#3d3a44';
      c.strokeRect(cx - 6, by - 7, 12, 6);
      c.fillStyle = '#20303a';
      c.fillRect(cx - 4, by - 8, 8, 2);
      c.fillStyle = '#6b4a2c';
      c.fillRect(cx - 6, by - 17, 1.5, 10);
      c.fillRect(cx + 4.5, by - 17, 1.5, 10);
      poly(c, [cx - 8, by - 16, cx, by - 21, cx + 8, by - 16], '#9a4f32', dark);
      break;
    case 'stall':
      c.fillStyle = '#7b5634';
      c.fillRect(cx - 8, by - 7, 16, 5);
      c.strokeStyle = dark;
      c.strokeRect(cx - 8, by - 7, 16, 5);
      c.fillRect(cx - 8, by - 15, 1.5, 8);
      c.fillRect(cx + 6.5, by - 15, 1.5, 8);
      for (let i = 0; i < 4; i++) {
        c.fillStyle = i % 2 ? '#f2efe2' : color;
        c.fillRect(cx - 9 + i * 4.5, by - 17, 4.5, 3);
      }
      circle(c, cx - 4, by - 8, 1.5, '#d8bf63');
      circle(c, cx + 1, by - 8, 1.5, '#c9884e');
      circle(c, cx + 5, by - 8, 1.5, '#8fb85a');
      break;
    case 'haystack':
      c.fillStyle = '#d8b65a';
      c.beginPath();
      c.ellipse(cx, by - 5, 7, 7, 0, Math.PI, 0);
      c.closePath();
      c.fill();
      c.strokeStyle = '#8a6d2c';
      c.stroke();
      c.strokeStyle = '#b8963e';
      c.beginPath();
      c.moveTo(cx - 4, by - 8);
      c.lineTo(cx + 3, by - 10);
      c.stroke();
      break;
    case 'banner':
      c.fillStyle = '#4a3020';
      c.fillRect(cx - 1, by - 22, 2, 22);
      c.fillStyle = '#ffffff';
      c.fillRect(cx + 1, by - 21, 8, 10);
      poly(c, [cx + 1, by - 11, cx + 9, by - 11, cx + 5, by - 8], '#ffffff');
      break;
    case 'lamp':
      c.fillStyle = '#3d3a44';
      c.fillRect(cx - 1, by - 18, 2, 18);
      c.fillRect(cx - 3, by - 20, 6, 3);
      circle(c, cx, by - 17, 2, '#ffd36b');
      break;
    case 'scarecrow':
      c.fillStyle = '#6b4a2c';
      c.fillRect(cx - 1, by - 18, 2, 18);
      c.fillRect(cx - 7, by - 14, 14, 2);
      c.fillStyle = '#8a7448';
      c.fillRect(cx - 4, by - 14, 8, 7);
      circle(c, cx, by - 17, 3, '#d8bf63', dark);
      poly(c, [cx - 4, by - 19, cx, by - 23, cx + 4, by - 19], '#5e4426');
      break;
    case 'logs':
      for (let i = 0; i < 3; i++) {
        c.fillStyle = '#7b5634';
        c.fillRect(cx - 7 + i, by - 4 - i * 3, 14 - i * 2, 3);
        circle(c, cx - 7 + i, by - 2.5 - i * 3, 1.6, '#c49a6c', dark);
      }
      break;
    case 'laundry':
      c.fillStyle = '#6b4a2c';
      c.fillRect(cx - 9, by - 14, 1.5, 14);
      c.fillRect(cx + 7.5, by - 14, 1.5, 14);
      c.strokeStyle = '#d8d0b0';
      c.beginPath();
      c.moveTo(cx - 8, by - 13);
      c.quadraticCurveTo(cx, by - 10, cx + 8, by - 13);
      c.stroke();
      for (const [x, col] of [
        [-5, '#e6dfcc'],
        [-1, color],
        [3, '#c9a7c9'],
      ] as const) {
        c.fillStyle = col;
        c.fillRect(cx + x, by - 12, 3, 5);
      }
      break;
  }
}

export const PROP_KINDS = ['barrels', 'well', 'stall', 'haystack', 'banner', 'lamp', 'scarecrow', 'logs', 'laundry'];
/** tekstura rekwizytu w stylu kultury (Czuwający: drewno i płótno) */
export function propKey(kind: string, style: Style): string {
  style = drawnStyle(style);
  return style === 'kin' || style === 'beast' ? `prop_${kind}` : `prop_${kind}_${style}`;
}
export const HUB_TYPES = ['mill', 'bellhouse', 'sawmill', 'armory'];

export function makeSettlementTextures(scene: Phaser.Scene): void {
  for (const style0 of BUILDING_STYLES) {
    const style = drawnStyle(style0);
    const css = STYLE_CSS[style0];
    const p = palette(style, css);
    for (let v = 0; v < HUT_VARIANTS; v++) pixelCanvas(scene, hutKey(style0, v), 48, 48, (c) => drawHuts(c, style, p, v, css));
    for (const lvl of [2, 3]) pixelCanvas(scene, hearthKey(style0, lvl), 64, 60, (c) => drawHearthLevel(c, style, css, p, lvl));
    for (const t of HUB_TYPES) pixelCanvas(scene, `b_${style0}_${t}`, 48, 48, (c) => drawHub(c, t, style, css, p));
  }
  for (const k of PROP_KINDS) {
    pixelCanvas(scene, `prop_${k}`, 28, 28, (c) => drawProp(c, k, '#f2a541'));
    // rekwizyty z materiału kultury: grzyb i strzępki albo kryształ, a u ras graczy ich własne
    for (const style of ['spore', 'glass'] as const) pixelCanvas(scene, propKey(k, style), 28, 28, (c) => {const art=raceArt(style);if(art)art.prop(c,k,STYLE_CSS[style]);else drawCultureProp(c, k, style);});
    for (const style of ['orc', 'elf', 'dwarf'] as const) {
      const art = raceArt(style);
      if (art) pixelCanvas(scene, propKey(k, style), 28, 28, (c) => art.prop(c, k, '#f2a541'));
    }
  }
}

// ---------------------------------------------------------------- kolory graczy
// Budowle ludzi w multiplayerze mają kolor gracza (flagi, dachy, akcenty), żeby dwie
// cywilizacje tej samej kultury dało się odróżnić. Tekstury powstają leniwie, raz na kolor.

const tint = (base: string, style: Style, color: string) => (color === STYLE_CSS[style] ? base : `${base}_${color.replace('#', '')}`);

/** Płótno 80×88, rysunek przesunięty o (8,18): środek pola trafia w piksel (21,30). */
export const WALL_ORIGIN_Y = FORTIFICATION_CANVAS.originY;

/** odcinek muru połączony z sąsiadami (maski kierunków jak w WALL_DIRS) */
export function ensureWallTexture(scene: Phaser.Scene, style: Style, color: string, mask: number, towers: number, gate: boolean): string {
  const key = `w3_${style}_${color.replace('#', '')}_${mask}_${towers}_${gate ? gateAxis(mask,towers) : 'wall'}`;
  // Margines mieści wysokie filary i połączenia z wieżami we wszystkich kierunkach.
  const {width,height,offsetX,offsetY} = FORTIFICATION_CANVAS;
  pixelCanvas(scene, key, width, height, (c) => { c.translate(offsetX,offsetY); drawWall(c, style, color, mask, towers, gate); },fortificationOutline(style,mask,towers));
  return key;
}

export function ensureBuildingTexture(scene: Phaser.Scene, type: string, style: Style, color: string): string {
  // mur bez sąsiadów rysujemy jako odcinek wschód–zachód (ikona, podgląd budowy)
  if (type === 'wall' || type === 'gate') return ensureWallTexture(scene, style, color, 0b1010, 0, type === 'gate');
  // Kopalnia to zawsze budowla Ludzi przy skale; zdobywca dostaje ją we własnej barwie
  if (type === 'mine') return ensureMineTexture(scene, 1, color).key;
  const key = tint(buildingKey(type, style), style, color);
  const drawn = drawnStyle(style);
  if (type === 'tower') makeTowerTexture(scene,key,drawn,color);
  else if (HUB_TYPES.includes(type)) pixelCanvas(scene, key, 48, 48, (c) => drawHub(c, type, drawn, color, palette(drawn, color)));
  else pixelCanvas(scene, key, 48, 48, (c) => drawBuilding(c, type, style, color));
  return key;
}

export function workKey(type: string, tier: number, style: Style): string {
  return `b_${style}_${type}_t${tier}`;
}

/**
 * Rozbudowany zakład (sim/works): własna bryła Ludzi, na poziomie 3 na większym płótnie.
 * Poziom 1 i style bez takich budowli używają zwykłej tekstury budynku.
 */
export function ensureWorkTexture(scene: Phaser.Scene, type: string, tier: number, style: Style, color: string): { key: string; origin: number } {
  if (type === 'mine') return ensureMineTexture(scene, tier, color);
  // Wieża Miotająca (sim/siege): przebudowa wieży, ta sama skala i punkt oparcia co zwykła wieża
  if (type === 'tower' && tier >= 2) return { key: ensureThrowerTexture(scene, color), origin: TOWER_CANVAS.originY };
  const t = tier >= 3 ? 3 : 2;
  const canvas = workCanvas(type, t);
  if (tier < 2 || drawnStyle(style) !== 'kin' || !HUMAN_WORKS.includes(type)) return { key: ensureBuildingTexture(scene, type, style, color), origin: 0.72 };
  const key = tint(workKey(type, t, style), style, color);
  pixelCanvas(scene, key, canvas.w, canvas.h, (c) => humanWork(c, type, t, color));
  return { key, origin: canvas.origin };
}

/**
 * Stajnie w świecie z hodowlą (sim/herds): bryła poziomu z pustym wybiegiem, na którym renderer stawia
 * bladorogi według stanu. Inne style używają zwykłej tekstury budynku.
 */
export function ensureStableTexture(scene: Phaser.Scene, tier: number, style: Style, color: string): { key: string; origin: number; tier: 1 | 2 | 3 } | null {
  if (drawnStyle(style) !== 'kin') return null;
  const t = (Math.max(1, Math.min(3, tier)) as 1 | 2 | 3);
  const canvas = STABLE_CANVAS[t];
  const key = tint(`b_${style}_stables_pen${t}`, style, color);
  pixelCanvas(scene, key, canvas.w, canvas.h, (c) => humanStables(c, t, color, false));
  return { key, origin: canvas.origin, tier: t };
}

export function ensureHearthTexture(scene: Phaser.Scene, style: Style, color: string, level: number): string {
  if (level <= 1) return ensureBuildingTexture(scene, 'hearth', style, color);
  const key = tint(hearthKey(style, level), style, color);
  const drawn = drawnStyle(style);
  pixelCanvas(scene, key, 64, 60, (c) => drawHearthLevel(c, drawn, color, palette(drawn, color), level));
  return key;
}

export function ensureHutTexture(scene: Phaser.Scene, style: Style, color: string, v: number): string {
  const key = tint(hutKey(style, v), style, color);
  const drawn = drawnStyle(style);
  pixelCanvas(scene, key, 48, 48, (c) => drawHuts(c, drawn, palette(drawn, color), v, color));
  return key;
}

// ---------------------------------------------------------------- kopalnie (sim/mines)

/** Kopalnia danego poziomu w barwie właściciela; punkt oparcia stawia podstawę bryły na środku pola */
export function ensureMineTexture(scene: Phaser.Scene, tier: number, color: string): { key: string; origin: number } {
  const t = (Math.max(1, Math.min(3, tier)) as 1 | 2 | 3);
  const cv = MINE_CANVAS[t];
  const key = `b_mine_t${t}_${color.replace('#', '')}`;
  pixelCanvas(scene, key, cv.w, cv.h, (c) => humanMine(c, t, color));
  return { key, origin: cv.origin };
}

/** sągi przed chatą drwala (Wyrąb Ludzi), etap 1–4 */
export function ensureWoodpileTexture(scene: Phaser.Scene, stage: number): string {
  const key = `lumber_pile_${stage}`;
  pixelCanvas(scene, key, WOODPILE_CANVAS.w, WOODPILE_CANVAS.h, (c) => drawWoodpile(c, stage));
  return key;
}

/** drwal przy pniaku: siekiera w górze albo w chwili uderzenia */
export function ensureWoodmanTexture(scene: Phaser.Scene, strike: boolean): string {
  const key = `lumber_man_${strike ? 1 : 0}`;
  pixelCanvas(scene, key, WOODMAN_CANVAS.w, WOODMAN_CANVAS.h, (c) => drawWoodman(c, strike));
  return key;
}

/** hałda urobku, etap 1–4 */
export function ensureHeapTexture(scene: Phaser.Scene, stage: number): string {
  const key = `mine_heap_${stage}`;
  pixelCanvas(scene, key, HEAP_CANVAS.w, HEAP_CANVAS.h, (c) => drawMineHeap(c, stage));
  return key;
}

/** punkt oparcia obrazków stojących na ziemi: piksel tekstury = 1 + podstawa/2 */
export const groundOrigin = (h: number, base: number) => (1 + base / 2) / (Math.ceil(h / 2) + 2);
export const HEAP_ORIGIN = groundOrigin(HEAP_CANVAS.h, HEAP_CANVAS.base);
export const WOODPILE_ORIGIN = groundOrigin(WOODPILE_CANVAS.h, WOODPILE_CANVAS.base);
export const WOODMAN_ORIGIN = { x: (1 + WOODMAN_CANVAS.foot / 2) / (Math.ceil(WOODMAN_CANVAS.w / 2) + 2), y: groundOrigin(WOODMAN_CANVAS.h, WOODMAN_CANVAS.base) };
export const HAULER_ORIGIN = groundOrigin(HAULER_CANVAS.h, HAULER_CANVAS.base);
export const DEPOSIT_ORIGIN = groundOrigin(DEPOSIT_CANVAS.h, DEPOSIT_CANVAS.base);

/** górnik z wózkiem (tory) albo taczką, z urobkiem albo pusty, w jednej z dwóch faz kroku */
export function ensureHaulerTexture(scene: Phaser.Scene, kind: 'cart' | 'barrow', load: boolean, step: boolean): string {
  const key = `mine_hauler_${kind}_${load ? 1 : 0}_${step ? 1 : 0}`;
  pixelCanvas(scene, key, HAULER_CANVAS.w, HAULER_CANVAS.h, (c) => drawHauler(c, kind, load, step));
  return key;
}

/** klatka obracającego się koła kołowrotu albo koła linowego */
export function ensureWheelTexture(scene: Phaser.Scene, r: number, frame: number): string {
  const key = `mine_wheel_${r}_${frame}`;
  pixelCanvas(scene, key, wheelCanvas(r), wheelCanvas(r), (c) => drawWheelFrame(c, r, frame));
  return key;
}

/** złoże rudy na wzgórzu (zwykłe albo bogate) */
export function ensureDepositTexture(scene: Phaser.Scene, rich: boolean): string {
  const key = `deposit_${rich ? 'rich' : 'plain'}`;
  pixelCanvas(scene, key, DEPOSIT_CANVAS.w, DEPOSIT_CANVAS.h, (c) => drawDeposit(c, rich));
  return key;
}

/** Wieża Miotająca w barwie właściciela, na płótnie wieży */
export function ensureThrowerTexture(scene: Phaser.Scene, color: string): string {
  const key = `b_tower_thrower_${color.replace('#', '')}`;
  const { width, height, offsetX, offsetY } = TOWER_CANVAS;
  pixelCanvas(scene, key, width, height, (c) => { c.translate(offsetX, offsetY); drawThrowerTower(c, color); });
  return key;
}
