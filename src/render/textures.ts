import { drawSporeNest } from './myceliumArt';
import { UNITS } from '../content/units';
import { drawSiteArt, siteFrame, SITE_TYPES } from './siteArt';
import { drawStronghold, STRONGHOLD_CANVAS } from './strongholdArt';
import { drawCultureBuilding, drawCultureSettlers } from './cultureArt';
import { drawFortification as drawWall } from './fortificationArt';
import { drawTower, TOWER_CANVAS } from './towerArt';
import { CREATURE_CANVAS, drawWorldCreature } from './creatureArt';
import { DRIVE_CANVAS, herdDrive } from './races/humans/herds';
import { DRIVE } from '../content/herds';
import { drawWildCreature, WILD_CANVAS, wildFrame, wildFrames, type WildPose } from './wildlifeArt';
import { drawLair, LAIR_CANVAS, LAIR_LOOKS } from './lairArt';
import { BEAST_FACTION } from '../content/factions';
import { drawAmberCart, drawAmberCore } from './supplyArt';
// Cała grafika jest rysowana proceduralnie na canvasie przy starcie gry.
import Phaser from 'phaser';
import type { Style } from '../content/factions';
import { BUILDING_STYLES, drawnStyle, raceArt, STYLE_CSS, unitArt } from './races';
import { circle, poly, shade, type Pal, type Pose } from './races/types';
import { humanFacility } from './races/humans/military';
import { lumberYard } from './races/humans/works';
export { circle, poly, shade, type Pal } from './races/types';

export const TILE = 32;

type Ctx = CanvasRenderingContext2D;


/**
 * Rysuje w pełnej skali do płótna o połowie rozmiaru, potem robi z tego pixel art:
 * twarde krawędzie przezroczystości i ciemny kontur. W świecie wyświetlane w skali 2.
 */
export function pixelCanvas(scene: Phaser.Scene, key: string, w: number, h: number, draw: (c: Ctx) => void, outlineAt?: (x:number,y:number) => boolean): void {
  if (scene.textures.exists(key)) return;
  const pw = Math.ceil(w / 2) + 2;
  const ph = Math.ceil(h / 2) + 2;
  const tex = scene.textures.createCanvas(key, pw, ph)!;
  const c = tex.getContext();
  c.save();
  c.translate(1, 1);
  c.scale(0.5, 0.5);
  draw(c);
  c.restore();
  const img = c.getImageData(0, 0, pw, ph);
  const d = img.data;
  const solid = new Uint8Array(pw * ph);
  for (let i = 0; i < pw * ph; i++) {
    const a = d[i * 4 + 3];
    if (a >= 150) {
      // odwrócenie premnożenia przy półprzezroczystych krawędziach
      const k = 255 / a;
      d[i * 4] = Math.min(255, d[i * 4] * (a < 255 ? k * 0.92 : 1));
      d[i * 4 + 1] = Math.min(255, d[i * 4 + 1] * (a < 255 ? k * 0.92 : 1));
      d[i * 4 + 2] = Math.min(255, d[i * 4 + 2] * (a < 255 ? k * 0.92 : 1));
      d[i * 4 + 3] = 255;
      solid[i] = 1;
    } else if (a >= 45) {
      d[i * 4 + 3] = 100;
    } else d[i * 4 + 3] = 0;
  }
  for (let y = 0; y < ph; y++)
    for (let x = 0; x < pw; x++) {
      const i = y * pw + x;
      if (solid[i]) continue;
      const n = (x > 0 && solid[i - 1]) || (x < pw - 1 && solid[i + 1]) || (y > 0 && solid[i - pw]) || (y < ph - 1 && solid[i + pw]);
      if (n && (!outlineAt || outlineAt(x,y))) {
        d[i * 4] = 22;
        d[i * 4 + 1] = 17;
        d[i * 4 + 2] = 28;
        d[i * 4 + 3] = 255;
      }
    }
  c.putImageData(img, 0, 0);
  tex.refresh();
}

function canvas(scene: Phaser.Scene, key: string, w: number, h: number, draw: (c: Ctx) => void): void {
  if (scene.textures.exists(key)) return;
  const tex = scene.textures.createCanvas(key, w, h)!;
  draw(tex.getContext());
  tex.refresh();
}

// ---------------------------------------------------------------- budynki

export function palette(style: Style, color: string): Pal {
  const art = raceArt(style);
  if (art) return art.palette(color);
  if (style === 'spore') return { wall: '#e9dccb', roof: color, accent: '#f2c8f5', dark: '#3a2440' };
  if (style === 'glass') return { wall: '#bfe9f2', roof: color, accent: '#ffffff', dark: '#1e3a48' };
  return { wall: '#c9b08a', roof: '#9a4f32', accent: color, dark: '#2b2018' };
}

export function flag(c: Ctx, x: number, y: number, color: string): void {
  c.strokeStyle = '#2b2018';
  c.lineWidth = 1.2;
  c.beginPath();
  c.moveTo(x, y);
  c.lineTo(x, y - 12);
  c.stroke();
  poly(c, [x, y - 12, x + 8, y - 9.5, x, y - 7], color, 'rgba(0,0,0,0.4)');
}

export function house(c: Ctx, x: number, y: number, w: number, h: number, p: Pal, style: Style): void {
  if (style === 'spore') {
    c.fillStyle = p.wall;
    c.fillRect(x - w * 0.22, y - h, w * 0.44, h);
    c.strokeStyle = p.dark;
    c.lineWidth = 1;
    c.strokeRect(x - w * 0.22, y - h, w * 0.44, h);
    c.beginPath();
    c.ellipse(x, y - h, w * 0.6, h * 0.55, 0, Math.PI, 0);
    c.closePath();
    c.fillStyle = p.roof;
    c.fill();
    c.stroke();
    for (let k = 0; k < 3; k++) circle(c, x - w * 0.3 + k * w * 0.28, y - h - h * 0.25 + (k % 2) * 3, 1.6, p.accent);
    return;
  }
  if (style === 'glass') {
    poly(c, [x - w / 2, y, x - w / 4, y - h * 1.4, x, y - h * 1.9, x + w / 4, y - h * 1.4, x + w / 2, y], p.roof, p.dark);
    poly(c, [x, y - h * 1.9, x + w / 4, y - h * 1.4, x + w / 2, y, x + 2, y], p.wall, p.dark);
    c.fillStyle = 'rgba(255,255,255,0.8)';
    c.fillRect(x - w / 6, y - h * 1.2, 1.5, h * 0.7);
    return;
  }
  c.fillStyle = p.wall;
  c.fillRect(x - w / 2, y - h, w, h);
  c.strokeStyle = p.dark;
  c.lineWidth = 1;
  c.strokeRect(x - w / 2, y - h, w, h);
  poly(c, [x - w / 2 - 2, y - h, x, y - h - h * 0.8, x + w / 2 + 2, y - h], p.roof, p.dark);
  c.fillStyle = '#4a3020';
  c.fillRect(x - 2, y - h * 0.55, 4, h * 0.55);
  c.fillStyle = '#f6d58a';
  c.fillRect(x + w / 4 - 1, y - h * 0.75, 2.5, 2.5);
}

export function drawBuilding(c: Ctx, type: string, style: Style, color: string): void {
  if(type==='spore_nest'){drawSporeNest(c);return;}
  style = drawnStyle(style);
  if (type === 'tower') { drawTower(c,style,color); return; }
  const p = palette(style, color);
  const cx = 24;
  const by = 38;
  // cień
  c.fillStyle = 'rgba(10,10,20,0.35)';
  c.beginPath();
  c.ellipse(cx + 2, by - 2, 17, 5, 0, 0, Math.PI * 2);
  c.fill();
  // rasy graczy inne niż Ludzie mają pełny własny zestaw budowli
  const art = raceArt(style);
  if (art) { art.building(c, type, color, p); return; }
  // zaplecze Koszar Ludzi; Grzybnia i Szklani mają je tylko w zdobytych osadach ras graczy
  if (humanFacility(c, type, color)) return;
  // Grzybnia i Szklani mają własne bryły budowli, które u Czuwających są domami z kamienia
  if (drawCultureBuilding(c, type, style, color, p)) return;
  switch (type) {
    case 'hearth': {
      if (style === 'spore') {
        c.beginPath();
        c.ellipse(cx, by - 14, 15, 12, 0, 0, Math.PI * 2);
        c.fillStyle = p.roof;
        c.fill();
        c.strokeStyle = p.dark;
        c.stroke();
        c.beginPath();
        c.ellipse(cx, by - 14, 9, 7, 0, 0, Math.PI * 2);
        c.fillStyle = shade(color, 0.35);
        c.fill();
        circle(c, cx, by - 14, 3.5, '#fff0ff');
        for (let k = 0; k < 6; k++) {
          const a = (k / 6) * Math.PI * 2;
          c.strokeStyle = shade(color, -0.3);
          c.lineWidth = 2;
          c.beginPath();
          c.moveTo(cx + Math.cos(a) * 14, by - 14 + Math.sin(a) * 10);
          c.lineTo(cx + Math.cos(a) * 21, by - 10 + Math.sin(a) * 8);
          c.stroke();
        }
      } else if (style === 'glass') {
        poly(c, [cx - 12, by - 2, cx - 6, by - 30, cx, by - 44, cx + 6, by - 30, cx + 12, by - 2], p.roof, p.dark);
        poly(c, [cx, by - 44, cx + 6, by - 30, cx + 12, by - 2, cx + 1, by - 2], p.wall, p.dark);
        poly(c, [cx - 20, by - 2, cx - 16, by - 18, cx - 12, by - 2], shade(color, 0.3), p.dark);
        poly(c, [cx + 13, by - 2, cx + 17, by - 22, cx + 21, by - 2], shade(color, 0.2), p.dark);
        circle(c, cx, by - 26, 3, '#ffffff');
      } else {
        // dom z wieżą i ogniem
        house(c, cx - 9, by - 3, 14, 11, p, style);
        house(c, cx + 10, by - 3, 13, 10, p, style);
        c.fillStyle = '#8c7a62';
        c.fillRect(cx - 4, by - 26, 8, 23);
        c.strokeStyle = p.dark;
        c.strokeRect(cx - 4, by - 26, 8, 23);
        poly(c, [cx - 6, by - 26, cx, by - 32, cx + 6, by - 26], p.roof, p.dark);
        circle(c, cx, by - 20, 2.5, '#ffcf5a');
        c.strokeStyle = '#2b2018';
        c.lineWidth = 1.2;
        c.beginPath();
        c.moveTo(cx, by - 31);
        c.lineTo(cx, by - 36);
        c.stroke();
        poly(c, [cx, by - 36, cx + 8, by - 34, cx, by - 31.5], color, 'rgba(0,0,0,0.4)');
      }
      break;
    }
    case 'huts':
      house(c, cx - 8, by - 3, 13, 10, p, style);
      house(c, cx + 8, by - 5, 12, 9, p, style);
      break;
    case 'farm': {
      const soil = style === 'spore' ? '#5b4a50' : style === 'glass' ? '#9fb7bf' : '#7a6040';
      const crop = style === 'spore' ? shade(color, 0.2) : style === 'glass' ? '#e8fbff' : '#d8bf63';
      poly(c, [cx - 18, by - 8, cx - 6, by - 20, cx + 18, by - 20, cx + 8, by - 6], soil, 'rgba(0,0,0,0.35)');
      for (let k = 0; k < 5; k++) {
        c.strokeStyle = crop;
        c.lineWidth = 2;
        c.beginPath();
        c.moveTo(cx - 15 + k * 4.5, by - 8 - k * 0.3);
        c.lineTo(cx - 4 + k * 4.5, by - 19);
        c.stroke();
      }
      if (style === 'kin') flag(c, cx + 16, by - 18, color);
      break;
    }
    case 'lumber': {
      // Ludzie: chata drwala, rdzeń całej linii Wyrębu (poziomy 2 i 3 rozbudowują tę samą bryłę)
      if (style === 'kin') lumberYard(c, 1, color, by);
      else if (style === 'spore') {
        for (let k = 0; k < 4; k++) {
          c.strokeStyle = shade(color, -0.4);
          c.lineWidth = 2.5;
          c.beginPath();
          c.moveTo(cx - 12 + k * 7, by - 4);
          c.quadraticCurveTo(cx - 8 + k * 6, by - 18, cx - 4 + k * 5, by - 26);
          c.stroke();
        }
        circle(c, cx, by - 22, 5, p.roof, p.dark);
      } else {
        poly(c, [cx - 14, by - 4, cx - 8, by - 18, cx - 2, by - 4], '#9fd6e3', p.dark);
        circle(c, cx + 8, by - 10, 7, '#7fc6d6', p.dark);
        c.strokeStyle = '#ffffff';
        c.beginPath();
        c.arc(cx + 8, by - 10, 4, 0, Math.PI);
        c.stroke();
      }
      break;
    }
    case 'condenser': {
      if (style === 'spore') {
        c.beginPath();
        c.ellipse(cx, by - 12, 10, 12, 0, 0, Math.PI * 2);
        c.fillStyle = shade(color, -0.2);
        c.fill();
        c.strokeStyle = p.dark;
        c.stroke();
        circle(c, cx, by - 16, 4, '#9fe8ff');
      } else if (style === 'glass') {
        poly(c, [cx - 10, by - 4, cx, by - 34, cx + 10, by - 4], '#e2f8ff', p.dark);
        poly(c, [cx, by - 34, cx + 10, by - 4, cx + 2, by - 4], color, p.dark);
        circle(c, cx, by - 20, 2.5, '#ffffff');
      } else {
        c.fillStyle = '#6e6458';
        c.fillRect(cx - 3, by - 30, 6, 26);
        c.strokeStyle = p.dark;
        c.strokeRect(cx - 3, by - 30, 6, 26);
        c.beginPath();
        c.ellipse(cx, by - 30, 12, 4, 0, 0, Math.PI * 2);
        c.fillStyle = '#b8c9cf';
        c.fill();
        c.stroke();
        circle(c, cx, by - 14, 5, '#7fd8ef', p.dark);
        circle(c, cx - 1.5, by - 15.5, 1.5, '#ffffff');
      }
      break;
    }
    case 'barracks': {
      if (style === 'kin') {
        c.fillStyle = '#8f7d63';
        c.fillRect(cx - 16, by - 18, 32, 15);
        c.strokeStyle = p.dark;
        c.strokeRect(cx - 16, by - 18, 32, 15);
        for (let k = 0; k < 5; k++) c.fillRect(cx - 16 + k * 7, by - 22, 4, 4);
        c.fillStyle = '#3d2c20';
        c.fillRect(cx - 3, by - 11, 6, 8);
        flag(c, cx - 12, by - 22, color);
        flag(c, cx + 12, by - 22, color);
      } else if (style === 'spore') {
        for (let k = 0; k < 3; k++) house(c, cx - 11 + k * 11, by - 3 - (k % 2) * 3, 12, 12 + (k % 2) * 3, p, style);
      } else {
        for (let k = 0; k < 3; k++) house(c, cx - 11 + k * 11, by - 3, 9, 9 + (k % 2) * 4, p, style);
      }
      break;
    }
    case 'anchor': {
      c.fillStyle = '#5c6b74';
      c.fillRect(cx - 3, by - 30, 6, 27);
      c.strokeStyle = '#1d262c';
      c.strokeRect(cx - 3, by - 30, 6, 27);
      c.strokeStyle = '#9fe8ff';
      c.lineWidth = 2;
      c.beginPath();
      c.arc(cx, by - 12, 9, 0.1 * Math.PI, 0.9 * Math.PI);
      c.stroke();
      circle(c, cx, by - 32, 4, '#9fe8ff', '#1d262c');
      c.fillStyle = color;
      c.fillRect(cx - 6, by - 26, 12, 2);
      break;
    }
    case 'nets': {
      c.strokeStyle = '#6b5a3c';
      c.lineWidth = 2;
      for (const x of [-14, 14]) {
        c.beginPath();
        c.moveTo(cx + x, by - 4);
        c.lineTo(cx + x, by - 26);
        c.stroke();
      }
      c.strokeStyle = '#d8d0b0';
      c.lineWidth = 1;
      for (let k = 0; k < 5; k++) {
        c.beginPath();
        c.moveTo(cx - 14, by - 24 + k * 4);
        c.quadraticCurveTo(cx, by - 18 + k * 4, cx + 14, by - 24 + k * 4);
        c.stroke();
      }
      for (let k = 0; k < 6; k++) {
        c.beginPath();
        c.moveTo(cx - 12 + k * 5, by - 22);
        c.lineTo(cx - 12 + k * 5, by - 6);
        c.stroke();
      }
      circle(c, cx - 5, by - 12, 2, '#9fe8ff');
      circle(c, cx + 6, by - 9, 1.6, '#9fe8ff');
      flag(c, cx + 14, by - 26, color);
      break;
    }
    case 'workshop': {
      house(c, cx - 4, by - 3, 20, 14, p, 'kin');
      c.fillStyle = '#5d5248';
      c.fillRect(cx + 8, by - 27, 6, 12);
      c.strokeStyle = p.dark;
      c.strokeRect(cx + 8, by - 27, 6, 12);
      circle(c, cx + 11, by - 30, 3, 'rgba(185,156,255,0.8)');
      circle(c, cx + 13, by - 34, 2, 'rgba(185,156,255,0.5)');
      circle(c, cx - 4, by - 8, 3, '#b99cff', p.dark);
      break;
    }
    case 'shrine': {
      poly(c, [cx - 10, by - 3, cx - 10, by - 18, cx + 10, by - 18, cx + 10, by - 3], '#b9b2a4', p.dark);
      poly(c, [cx - 13, by - 18, cx, by - 30, cx + 13, by - 18], '#6e7d8c', p.dark);
      c.fillStyle = '#2a2430';
      c.fillRect(cx - 3, by - 13, 6, 10);
      circle(c, cx, by - 22, 2.5, '#fff3c4');
      c.fillStyle = color;
      c.fillRect(cx - 10, by - 6, 20, 2);
      break;
    }
    case 'lighthouse': {
      poly(c, [cx - 7, by - 3, cx - 4, by - 27, cx + 4, by - 27, cx + 7, by - 3], '#d9d2c0', p.dark);
      c.fillStyle = '#a0402c';
      c.fillRect(cx - 6, by - 11, 12, 4);
      c.fillRect(cx - 5, by - 20, 10, 4);
      c.fillStyle = '#3a3040';
      c.fillRect(cx - 5, by - 32, 10, 5);
      circle(c, cx, by - 29.5, 2.6, '#fff2a8');
      poly(c, [cx - 6, by - 32, cx, by - 36, cx + 6, by - 32], '#a0402c', p.dark);
      c.fillStyle = 'rgba(255,240,170,0.55)';
      c.beginPath();
      c.moveTo(cx + 3, by - 29.5);
      c.lineTo(cx + 21, by - 35);
      c.lineTo(cx + 21, by - 23);
      c.closePath();
      c.fill();
      break;
    }
    case 'heart': {
      for (let r = 20; r > 4; r -= 4) {
        circle(c, cx, by - 20, r, `rgba(255,${200 + r},${150 + r * 3},${0.12 + (20 - r) / 40})`);
      }
      poly(c, [cx - 12, by - 3, cx - 6, by - 30, cx + 6, by - 30, cx + 12, by - 3], '#d9d2c0', '#3a3020');
      circle(c, cx, by - 30, 7, '#fff3c4', '#3a3020');
      circle(c, cx, by - 30, 3, '#ffffff');
      break;
    }
  }
}

// ---------------------------------------------------------------- mury

export { WALL_DIRS } from './fortificationArt';
export { drawWall };

export function buildingKey(type: string, style: Style): string {
  return `b_${style}_${type}`;
}

export function makeTowerTexture(scene: Phaser.Scene, key: string, style: Style, color: string): void {
  const {width,height,offsetX,offsetY}=TOWER_CANVAS;
  pixelCanvas(scene,key,width,height,(c)=>{c.translate(offsetX,offsetY);drawTower(c,style,color);});
}

export function makeBuildingTextures(scene: Phaser.Scene): void {
  const types = ['hearth', 'huts', 'farm', 'lumber', 'condenser', 'barracks', 'tower', 'anchor', 'heart', 'nets', 'workshop', 'shrine', 'lighthouse', 'stables', 'infirmary', 'drillyard', 'siegeworks', 'mistyard'];
  for (const style of BUILDING_STYLES) {
    const css = STYLE_CSS[style];
    for (const t of types) {
      if (t === 'tower') makeTowerTexture(scene,buildingKey(t,style),style,css);
      else pixelCanvas(scene, buildingKey(t, style), 48, 48, (c) => drawBuilding(c, t, style, css));
    }
    // ikony murów do paska budowy: odcinek wschód–zachód
    for (const t of ['wall', 'gate']) pixelCanvas(scene, buildingKey(t, style), 64, 64, (c) => drawWall(c, style, css, 0b1010, 0, t === 'gate'));
  }
}

// ---------------------------------------------------------------- jednostki

function drawUnit(c: Ctx, type: string, color: string): void {
  const dark = '#1b1622';
  const cx = 16;
  const by = 26;
  const body = (fill: string, x = cx, w = 8, h = 11) => {
    poly(c, [x - w / 2, by, x - w / 2 + 1, by - h, x + w / 2 - 1, by - h, x + w / 2, by], fill, dark);
  };
  switch (type) {
    case 'warden':
      body('#5b6470');
      circle(c, cx, by - 14, 3.5, '#e2c3a0', dark);
      poly(c, [cx - 4, by - 16, cx, by - 20, cx + 4, by - 16], '#8d97a3', dark);
      circle(c, cx - 4, by - 6, 5, color, dark, 1.2);
      circle(c, cx - 4, by - 6, 1.5, shade(color, -0.4));
      c.strokeStyle = '#d7d7d7';
      c.lineWidth = 1.5;
      c.beginPath();
      c.moveTo(cx + 5, by - 3);
      c.lineTo(cx + 5, by - 20);
      c.stroke();
      break;
    case 'slinger':
      body('#6b5c48');
      circle(c, cx, by - 14, 3.5, '#e2c3a0', dark);
      poly(c, [cx - 4.5, by - 13, cx, by - 20, cx + 4.5, by - 13], color, dark);
      c.strokeStyle = '#3b2e22';
      c.lineWidth = 1;
      c.beginPath();
      c.moveTo(cx + 3, by - 9);
      c.quadraticCurveTo(cx + 10, by - 18, cx + 7, by - 22);
      c.stroke();
      circle(c, cx + 7, by - 22, 1.5, '#a0a0a0');
      break;
    case 'scout':
      body(color, cx, 7, 10);
      circle(c, cx, by - 13, 3.2, '#e2c3a0', dark);
      poly(c, [cx - 4, by - 13, cx, by - 19, cx + 4, by - 13], shade(color, -0.35), dark);
      c.strokeStyle = '#f4f1e8';
      c.lineWidth = 1.5;
      c.beginPath();
      c.moveTo(cx + 2, by - 17);
      c.lineTo(cx + 7, by - 23);
      c.stroke();
      break;
    case 'settlers':
      c.fillStyle = '#7b5634';
      c.fillRect(cx - 8, by - 9, 14, 6);
      c.strokeStyle = dark;
      c.strokeRect(cx - 8, by - 9, 14, 6);
      circle(c, cx - 5, by - 2, 3, '#5a4030', dark);
      circle(c, cx + 3, by - 2, 3, '#5a4030', dark);
      circle(c, cx - 1, by - 13, 5, '#d8c7a3', dark);
      poly(c, [cx + 6, by - 20, cx + 8, by - 9, cx + 10, by - 9], color, dark);
      break;
    case 'mistwalker':
      c.fillStyle = 'rgba(190,225,235,0.5)';
      c.beginPath();
      c.ellipse(cx, by - 3, 9, 3, 0, 0, Math.PI * 2);
      c.fill();
      body('#a7c3cc', cx, 8, 15);
      circle(c, cx, by - 18, 3.5, '#d4e6ea', dark);
      c.fillStyle = color;
      c.fillRect(cx - 4, by - 11, 8, 2);
      c.strokeStyle = '#e8f7fb';
      c.lineWidth = 1.5;
      c.beginPath();
      c.moveTo(cx + 6, by - 2);
      c.lineTo(cx + 6, by - 22);
      c.stroke();
      break;
    case 'horn':
      circle(c, cx - 6, by - 3, 3.5, '#5a4030', dark);
      circle(c, cx + 6, by - 3, 3.5, '#5a4030', dark);
      c.strokeStyle = '#c9a54e';
      c.lineWidth = 5;
      c.beginPath();
      c.moveTo(cx - 8, by - 8);
      c.quadraticCurveTo(cx + 2, by - 6, cx + 6, by - 18);
      c.stroke();
      circle(c, cx + 7, by - 19, 5, '#e6c873', dark);
      circle(c, cx + 7, by - 19, 2.5, '#5a4030');
      c.fillStyle = color;
      c.fillRect(cx - 9, by - 10, 4, 4);
      break;
    case 'herbalist':
      body('#6f8a5a', cx, 8, 12);
      circle(c, cx, by - 15, 3.5, '#e2c3a0', dark);
      poly(c, [cx - 4.5, by - 14, cx, by - 21, cx + 4.5, by - 14], '#4f6b45', dark);
      c.fillStyle = color;
      c.fillRect(cx - 4, by - 8, 8, 2);
      c.fillStyle = '#7a5a3a';
      c.fillRect(cx + 4, by - 9, 4, 5);
      circle(c, cx + 6, by - 10, 2, '#9fe0a0');
      break;
    case 'ram':
      // taran: buda na kołach pod dachem ze skór, z okutą belką wysuniętą do przodu
      c.fillStyle = 'rgba(0,0,0,0.25)';
      c.beginPath();
      c.ellipse(cx, by, 13, 2.5, 0, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = '#6b4a2c';
      c.fillRect(cx - 6, by - 12, 21, 4);
      c.strokeStyle = dark;
      c.lineWidth = 1;
      c.strokeRect(cx - 6, by - 12, 21, 4);
      poly(c, [cx + 14, by - 13, cx + 18, by - 10, cx + 14, by - 7], '#a7b0b8', dark);
      poly(c, [cx - 13, by - 5, cx - 10, by - 19, cx + 6, by - 19, cx + 9, by - 5], '#8d6c4a', dark);
      c.strokeStyle = '#5e4630';
      c.lineWidth = 1;
      for (let k = 0; k < 3; k++) {
        c.beginPath();
        c.moveTo(cx - 9 + k * 6, by - 18);
        c.lineTo(cx - 11 + k * 7, by - 6);
        c.stroke();
      }
      c.fillStyle = color;
      c.fillRect(cx - 11, by - 9, 19, 2);
      circle(c, cx - 8, by - 3, 3.6, '#4a3424', dark);
      circle(c, cx + 5, by - 3, 3.6, '#4a3424', dark);
      circle(c, cx - 8, by - 3, 1.2, '#a7b0b8');
      circle(c, cx + 5, by - 3, 1.2, '#a7b0b8');
      break;
    case 'rider':
      // łoś
      poly(c, [cx - 10, by - 6, cx - 9, by - 13, cx + 6, by - 13, cx + 8, by - 6], '#6b5038', dark);
      c.fillStyle = '#4a3624';
      for (const lx of [-8, -4, 3, 6]) c.fillRect(cx + lx, by - 6, 1.6, 6);
      poly(c, [cx + 6, by - 13, cx + 12, by - 16, cx + 13, by - 12, cx + 8, by - 10], '#7b5e42', dark);
      c.strokeStyle = '#e6dcc4';
      c.lineWidth = 1.5;
      c.beginPath();
      c.moveTo(cx + 10, by - 16);
      c.lineTo(cx + 8, by - 22);
      c.moveTo(cx + 11, by - 16);
      c.lineTo(cx + 14, by - 21);
      c.stroke();
      // jeździec
      poly(c, [cx - 4, by - 13, cx - 3, by - 21, cx + 2, by - 21, cx + 3, by - 13], color, dark);
      circle(c, cx - 0.5, by - 24, 3, '#e2c3a0', dark);
      c.strokeStyle = '#d7d7d7';
      c.beginPath();
      c.moveTo(cx - 6, by - 14);
      c.lineTo(cx + 2, by - 30);
      c.stroke();
      break;
    case 'sporeling':
      c.fillStyle = '#efe2d2';
      c.fillRect(cx - 2, by - 8, 4, 8);
      c.beginPath();
      c.ellipse(cx, by - 9, 7, 5, 0, Math.PI, 0);
      c.closePath();
      c.fillStyle = color;
      c.fill();
      c.strokeStyle = dark;
      c.stroke();
      circle(c, cx - 3, by - 11, 1.2, '#fff');
      circle(c, cx + 2, by - 12, 1, '#fff');
      break;
    case 'sniffer':
      // wysoki grzyb na dwóch grubych strzępkach, kapelusz wysunięty do przodu i długi wąs-węch
      c.strokeStyle = '#cdbca4';
      c.lineWidth = 2.6;
      c.lineCap = 'round';
      c.beginPath();
      c.moveTo(cx - 5, by);
      c.lineTo(cx - 1, by - 11);
      c.moveTo(cx + 5, by);
      c.lineTo(cx + 1, by - 11);
      c.stroke();
      c.lineCap = 'butt';
      c.fillStyle = '#efe2d2';
      c.fillRect(cx - 2.5, by - 18, 5, 8);
      c.strokeStyle = dark;
      c.lineWidth = 1;
      c.strokeRect(cx - 2.5, by - 18, 5, 8);
      c.beginPath();
      c.ellipse(cx + 2, by - 18, 9, 4.5, -0.2, Math.PI, 0);
      c.closePath();
      c.fillStyle = color;
      c.fill();
      c.stroke();
      c.strokeStyle = shade(color, 0.5);
      c.lineWidth = 2.2;
      c.beginPath();
      c.moveTo(cx + 9, by - 19);
      c.quadraticCurveTo(cx + 15, by - 21, cx + 15, by - 13);
      c.stroke();
      circle(c, cx - 2, by - 21, 1.4, '#fff');
      circle(c, cx + 3, by - 22, 1.2, '#fff');
      break;
    case 'rootguard':
      // Cierniarz: rozłożyste korzenie, wąski hełm grzyba i dwie długie chitynowe piki.
      c.strokeStyle = '#d7c8af';
      c.lineWidth = 2.4;
      c.beginPath();
      c.moveTo(cx - 7, by); c.lineTo(cx - 2, by - 10);
      c.moveTo(cx + 7, by); c.lineTo(cx + 2, by - 10);
      c.stroke();
      poly(c, [cx - 4, by - 7, cx - 3, by - 19, cx + 3, by - 19, cx + 4, by - 7], '#c8b793', dark);
      poly(c, [cx - 7, by - 19, cx - 3, by - 22, cx + 2, by - 24, cx + 7, by - 19], color, dark);
      circle(c, cx - 1, by - 21, 1.1, '#fff0ff');
      for (const side of [-1, 1]) {
        c.strokeStyle = '#e9dccb'; c.lineWidth = 1.5;
        c.beginPath(); c.moveTo(cx + side * 4, by - 4); c.lineTo(cx + side * 9, by - 24); c.stroke();
        poly(c, [cx + side * 7, by - 21, cx + side * 11, by - 25, cx + side * 11, by - 20], '#f4e5ba', dark);
      }
      break;
    case 'spitter':
      // tykwa z wielkim worem kwasu i grubą rurą wycelowaną przed siebie
      poly(c, [cx - 3, by, cx - 6, by - 8, cx - 7, by - 15, cx - 3, by - 21, cx + 3, by - 21, cx + 6, by - 15, cx + 5, by - 8, cx + 3, by], color, dark);
      circle(c, cx - 5, by - 9, 4.2, '#9fe05a', '#24400e');
      circle(c, cx - 6, by - 10, 1.4, '#e6ffb8');
      c.strokeStyle = dark;
      c.lineWidth = 6.5;
      c.beginPath();
      c.moveTo(cx + 2, by - 16);
      c.lineTo(cx + 12, by - 21);
      c.stroke();
      c.strokeStyle = shade(color, -0.25);
      c.lineWidth = 4.5;
      c.beginPath();
      c.moveTo(cx + 2, by - 16);
      c.lineTo(cx + 12, by - 21);
      c.stroke();
      circle(c, cx + 13, by - 21.5, 2.6, '#b8f06a', '#24400e');
      circle(c, cx + 14, by - 15, 1.6, '#b8f06a');
      circle(c, cx + 1, by - 19, 1.3, shade(color, 0.5));
      break;
    case 'mirror':
      // smukły kryształ z dwoma ostrzami jak skrzydła, lustrzany połysk
      c.fillStyle = 'rgba(0,0,0,0.25)';
      c.beginPath();
      c.ellipse(cx, by, 6, 1.5, 0, 0, Math.PI * 2);
      c.fill();
      poly(c, [cx - 4, by - 14, cx - 12, by - 19, cx - 6, by - 10], shade(color, 0.3), dark);
      poly(c, [cx + 4, by - 14, cx + 12, by - 19, cx + 6, by - 10], shade(color, 0.3), dark);
      poly(c, [cx, by - 23, cx + 4, by - 12, cx, by - 4, cx - 4, by - 12], color, dark);
      poly(c, [cx, by - 23, cx + 4, by - 12, cx, by - 12], '#ffffff');
      c.fillStyle = 'rgba(255,255,255,0.9)';
      c.fillRect(cx - 2, by - 17, 1, 4);
      break;
    case 'choir':
      // trzy śpiewające kryształy na kamiennej podstawie i fale rezonansu
      poly(c, [cx - 11, by, cx - 9, by - 4, cx + 9, by - 4, cx + 11, by], '#55606a', dark);
      poly(c, [cx - 8, by - 4, cx - 7, by - 16, cx - 5, by - 19, cx - 3, by - 4], color, dark);
      poly(c, [cx - 2, by - 4, cx - 1, by - 22, cx + 1, by - 27, cx + 3, by - 4], shade(color, 0.15), dark);
      poly(c, [cx + 4, by - 4, cx + 5, by - 14, cx + 7, by - 17, cx + 9, by - 4], color, dark);
      poly(c, [cx - 1, by - 22, cx + 1, by - 27, cx + 1, by - 9], '#ffffff');
      c.strokeStyle = 'rgba(220,250,255,0.8)';
      c.lineWidth = 1;
      c.beginPath();
      c.arc(cx + 1, by - 21, 7, -0.95, -0.2);
      c.stroke();
      c.beginPath();
      c.arc(cx + 1, by - 21, 10.5, -0.85, -0.3);
      c.stroke();
      break;
    case 'bloater':
      c.fillStyle = '#efe2d2';
      c.fillRect(cx - 4, by - 8, 8, 8);
      circle(c, cx, by - 14, 10, color, dark);
      circle(c, cx - 4, by - 17, 2, shade(color, 0.5));
      circle(c, cx + 4, by - 12, 1.6, shade(color, 0.5));
      circle(c, cx + 1, by - 20, 1.3, shade(color, 0.5));
      break;
    case 'burster':
      // nabrzmiała purchawka z pękającymi, świecącymi żyłami na krótkich nóżkach
      c.fillStyle = '#efe2d2';
      c.fillRect(cx - 5, by - 4, 3, 4);
      c.fillRect(cx + 2, by - 4, 3, 4);
      circle(c, cx, by - 11, 8.5, shade(color, -0.1), dark);
      c.strokeStyle = '#ffd36a';
      c.lineWidth = 1.2;
      c.beginPath();
      c.moveTo(cx - 6, by - 13);
      c.lineTo(cx - 2, by - 10);
      c.lineTo(cx - 3, by - 6);
      c.moveTo(cx + 1, by - 18);
      c.lineTo(cx + 2, by - 13);
      c.lineTo(cx + 6, by - 11);
      c.stroke();
      circle(c, cx - 2, by - 10, 1.5, '#fff3b0');
      circle(c, cx + 2, by - 13, 1.2, '#fff3b0');
      circle(c, cx - 4, by - 16, 1.6, shade(color, 0.5));
      circle(c, cx + 5, by - 7, 1.2, shade(color, 0.5));
      break;
    case 'lens':
      // Soczewnica: pionowy dysk kryształu nad unoszącymi się odłamkami, z jasnym ogniskiem
      c.fillStyle = 'rgba(0,0,0,0.25)';
      c.beginPath();
      c.ellipse(cx, by, 7, 1.8, 0, 0, Math.PI * 2);
      c.fill();
      poly(c, [cx - 6, by - 2, cx - 4, by - 6, cx - 2, by - 2], shade(color, 0.2), dark);
      poly(c, [cx + 2, by - 2, cx + 4, by - 7, cx + 6, by - 2], shade(color, 0.1), dark);
      c.beginPath();
      c.ellipse(cx, by - 16, 6.5, 9.5, 0, 0, Math.PI * 2);
      c.fillStyle = color;
      c.fill();
      c.strokeStyle = dark;
      c.lineWidth = 1;
      c.stroke();
      c.beginPath();
      c.ellipse(cx + 1, by - 16, 4, 7, 0, 0, Math.PI * 2);
      c.fillStyle = 'rgba(235,252,255,0.8)';
      c.fill();
      circle(c, cx + 1, by - 16, 2.4, '#ffffff');
      c.strokeStyle = 'rgba(255,250,210,0.9)';
      c.lineWidth = 1;
      c.beginPath();
      c.moveTo(cx + 3, by - 16);
      c.lineTo(cx + 14, by - 19);
      c.moveTo(cx + 3, by - 15);
      c.lineTo(cx + 14, by - 12);
      c.stroke();
      break;
    case 'shard':
      c.fillStyle = 'rgba(0,0,0,0.25)';
      c.beginPath();
      c.ellipse(cx, by, 5, 1.5, 0, 0, Math.PI * 2);
      c.fill();
      poly(c, [cx, by - 24, cx + 6, by - 13, cx, by - 4, cx - 6, by - 13], color, dark);
      poly(c, [cx, by - 24, cx + 6, by - 13, cx, by - 13], '#ffffff');
      break;
    case 'colossus':
      poly(c, [cx - 9, by, cx - 7, by - 16, cx - 3, by - 22, cx + 3, by - 22, cx + 7, by - 16, cx + 9, by], color, dark);
      poly(c, [cx - 3, by - 22, cx, by - 28, cx + 3, by - 22], '#e8fbff', dark);
      poly(c, [cx + 3, by - 22, cx + 7, by - 16, cx + 9, by, cx + 3, by], 'rgba(255,255,255,0.45)');
      circle(c, cx, by - 15, 2, '#ffffff');
      break;
    case 'mistbeast': {
      // przygarbiony drapieżnik z mgły: smugi z tyłu, pazury, grzbiet z kolców i świecące oczy
      c.fillStyle = 'rgba(20,30,40,0.22)';
      c.beginPath();
      c.ellipse(cx, by, 9, 2, 0, 0, Math.PI * 2);
      c.fill();
      c.strokeStyle = 'rgba(205,226,238,0.55)';
      c.lineWidth = 2;
      for (const [y0, y1] of [[-9, -13], [-6, -7], [-11, -17]]) {
        c.beginPath();
        c.moveTo(cx - 6, by + y0);
        c.quadraticCurveTo(cx - 11, by + y0 - 1, cx - 15, by + y1);
        c.stroke();
      }
      c.strokeStyle = '#a9c3d2';
      c.lineWidth = 2;
      for (const [x, d] of [[-6, -2], [-2, 1], [3, -1], [7, 2]]) {
        c.beginPath();
        c.moveTo(cx + x, by - 6);
        c.lineTo(cx + x + d, by);
        c.stroke();
      }
      poly(c, [cx - 9, by - 6, cx - 8, by - 12, cx - 2, by - 16, cx + 5, by - 15, cx + 9, by - 10, cx + 8, by - 5, cx + 1, by - 5, cx - 5, by - 4], 'rgba(200,220,232,0.92)', '#55687a');
      c.fillStyle = 'rgba(112,134,166,0.6)';
      c.beginPath();
      c.ellipse(cx - 1, by - 9, 5, 3, 0, 0, Math.PI * 2);
      c.fill();
      for (const x of [-5, -1, 3]) poly(c, [cx + x - 1.5, by - 13 - (x === -1 ? 2 : 0), cx + x, by - 18 - (x === -1 ? 2 : 0), cx + x + 1.5, by - 13 - (x === -1 ? 2 : 0)], '#eef6fa', '#55687a');
      poly(c, [cx + 5, by - 15, cx + 12, by - 14, cx + 14, by - 10, cx + 10, by - 8, cx + 7, by - 10], '#e7f1f6', '#55687a');
      c.fillStyle = '#f8fbfc';
      c.fillRect(cx + 10, by - 9, 1, 2);
      c.fillRect(cx + 12, by - 10, 1, 2);
      circle(c, cx + 10, by - 12.5, 2.6, 'rgba(127,240,255,0.35)');
      circle(c, cx + 10, by - 12.5, 1.3, '#7ff0ff');
      break;
    }
    case 'leviathan': {
      // olbrzymi wąż z głębi: łuki cielska wynurzające się z mgły, płetwy i świecące oczy
      c.fillStyle = 'rgba(200,225,235,0.45)';
      c.beginPath();
      c.ellipse(cx, by - 1, 15, 3.5, 0, 0, Math.PI * 2);
      c.fill();
      const hump = (x: number, r: number, col: string) => {
        c.beginPath();
        c.arc(x, by - 1, r, Math.PI, 0);
        c.lineTo(x + r - 2.5, by - 1);
        c.arc(x, by - 1, r - 2.5, 0, Math.PI, true);
        c.closePath();
        c.fillStyle = col;
        c.fill();
        c.strokeStyle = dark;
        c.lineWidth = 1;
        c.stroke();
      };
      hump(cx - 9, 4.5, '#24414f');
      hump(cx - 1, 6, '#2c5161');
      poly(c, [cx - 2, by - 7, cx - 1, by - 11, cx + 1, by - 7], '#7fd8ef', dark);
      // szyja i głowa
      c.strokeStyle = dark;
      c.lineWidth = 6.5;
      c.beginPath();
      c.moveTo(cx + 6, by - 1);
      c.quadraticCurveTo(cx + 9, by - 14, cx + 6, by - 20);
      c.stroke();
      c.strokeStyle = '#2f5869';
      c.lineWidth = 4.5;
      c.beginPath();
      c.moveTo(cx + 6, by - 1);
      c.quadraticCurveTo(cx + 9, by - 14, cx + 6, by - 20);
      c.stroke();
      poly(c, [cx + 1, by - 19, cx + 5, by - 25, cx + 13, by - 23, cx + 14, by - 19, cx + 8, by - 17], '#33627a', dark);
      poly(c, [cx + 4, by - 24, cx + 2, by - 29, cx + 7, by - 25], '#7fd8ef', dark);
      circle(c, cx + 9, by - 21.5, 1.6, '#9ff4ff');
      circle(c, cx + 12, by - 21, 1.2, '#9ff4ff');
      c.fillStyle = '#e8f7fb';
      c.fillRect(cx + 12, by - 19, 1, 2);
      c.fillRect(cx + 10, by - 18.5, 1, 1.5);
      break;
    }
    case 'lanternkeeper': {
      // Strażnik Latarni: wysoka postać w płaszczu barwy frakcji, kaptur, laska z latarnią
      c.fillStyle = 'rgba(255,214,120,0.28)';
      c.beginPath();
      c.ellipse(cx + 7, by - 21, 6, 6, 0, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = 'rgba(0,0,0,0.3)';
      c.beginPath();
      c.ellipse(cx, by - 1, 8, 2.2, 0, 0, Math.PI * 2);
      c.fill();
      poly(c, [cx - 6, by - 1, cx - 4, by - 15, cx, by - 18, cx + 4, by - 15, cx + 6, by - 1], color, dark);
      poly(c, [cx - 6, by - 1, cx - 4, by - 15, cx - 1, by - 17, cx - 2, by - 1], 'rgba(255,255,255,0.18)');
      poly(c, [cx - 3.5, by - 15, cx, by - 22, cx + 3.5, by - 15, cx, by - 13], '#3a3340', dark);
      circle(c, cx, by - 16.5, 1.8, '#e8cfa8');
      poly(c, [cx - 6, by - 2, cx + 6, by - 2, cx + 5, by - 4, cx - 5, by - 4], '#c9a24a', dark);
      c.strokeStyle = '#5b4630';
      c.lineWidth = 1.5;
      c.beginPath();
      c.moveTo(cx + 6, by - 1);
      c.lineTo(cx + 7, by - 23);
      c.stroke();
      poly(c, [cx + 5, by - 23, cx + 9, by - 23, cx + 9.5, by - 18, cx + 4.5, by - 18], '#3a2f25', dark);
      c.fillStyle = '#ffd77a';
      c.fillRect(cx + 5.5, by - 22, 3, 3.4);
      circle(c, cx + 7, by - 20.3, 1, '#fff3c8');
      break;
    }
    case 'sporemother': {
      // Matka Grzybni: wysoki trzon z fałdami, szeroki kapelusz w kolorze frakcji, chmura zarodników
      c.fillStyle = 'rgba(0,0,0,0.3)';
      c.beginPath();
      c.ellipse(cx, by - 1, 10, 2.6, 0, 0, Math.PI * 2);
      c.fill();
      poly(c, [cx - 5, by - 1, cx - 4, by - 13, cx + 4, by - 13, cx + 5, by - 1], '#e7dcc6', dark);
      for (const y of [-4, -8]) poly(c, [cx - 5, by + y, cx + 5, by + y, cx + 4.5, by + y - 1.5, cx - 4.5, by + y - 1.5], '#cbbd9f');
      circle(c, cx - 1.6, by - 10, 0.9, '#3a2a3a');
      circle(c, cx + 1.6, by - 10, 0.9, '#3a2a3a');
      c.beginPath();
      c.moveTo(cx - 12, by - 13);
      c.quadraticCurveTo(cx, by - 27, cx + 12, by - 13);
      c.closePath();
      c.fillStyle = color;
      c.fill();
      c.strokeStyle = dark;
      c.lineWidth = 1;
      c.stroke();
      poly(c, [cx - 12, by - 13, cx + 12, by - 13, cx + 10, by - 11.5, cx - 10, by - 11.5], '#a8987c', dark);
      for (const [x, y] of [[-6, -18], [0, -22], [5, -17], [-2, -16]]) circle(c, cx + x, by + y, 1.4, 'rgba(255,255,255,0.55)');
      for (const [x, y] of [[-10, -24], [9, -25], [13, -20], [-14, -19], [2, -28]]) circle(c, cx + x, by + y, 0.9, 'rgba(214,240,170,0.8)');
      break;
    }
    case 'prism': {
      // Pryzmatyczna Kapłanka: smukła kryształowa sylwetka, aureola rozszczepionego światła
      c.strokeStyle = 'rgba(255,190,240,0.55)';
      c.lineWidth = 1;
      c.beginPath();
      c.arc(cx, by - 17, 8, Math.PI * 1.05, Math.PI * 1.95);
      c.stroke();
      c.strokeStyle = 'rgba(160,240,255,0.6)';
      c.beginPath();
      c.arc(cx, by - 17, 6.5, Math.PI * 1.05, Math.PI * 1.95);
      c.stroke();
      c.fillStyle = 'rgba(0,0,0,0.25)';
      c.beginPath();
      c.ellipse(cx, by - 1, 7, 2, 0, 0, Math.PI * 2);
      c.fill();
      poly(c, [cx - 5, by - 1, cx - 2, by - 16, cx + 2, by - 16, cx + 5, by - 1], 'rgba(190,230,245,0.9)', dark);
      poly(c, [cx - 5, by - 1, cx - 2, by - 16, cx, by - 16, cx - 1, by - 1], 'rgba(255,255,255,0.45)');
      poly(c, [cx - 2.5, by - 16, cx, by - 22, cx + 2.5, by - 16, cx, by - 14], color, dark);
      circle(c, cx, by - 18, 0.9, '#ffffff');
      for (const k of [-1, 1]) poly(c, [cx + k * 2, by - 13, cx + k * 7, by - 18, cx + k * 6, by - 15], 'rgba(200,240,255,0.85)', dark);
      break;
    }
    case 'drowned': {
      // Topielec: blada, przygarbiona postać ociekająca mgłą, wodorosty na ramionach, puste oczy
      c.fillStyle = 'rgba(200,225,235,0.4)';
      c.beginPath();
      c.ellipse(cx, by - 1, 8, 2.4, 0, 0, Math.PI * 2);
      c.fill();
      poly(c, [cx - 4, by - 1, cx - 4, by - 12, cx - 1, by - 15, cx + 3, by - 13, cx + 4, by - 1], '#8fa7ae', dark);
      poly(c, [cx - 4, by - 1, cx - 4, by - 12, cx - 2, by - 14, cx - 2, by - 1], '#b3c7cb');
      circle(c, cx + 1, by - 16, 3, '#a9bcc0', dark, 0.8);
      c.fillStyle = '#e6fbff';
      c.fillRect(cx, by - 16.6, 1, 1);
      c.fillRect(cx + 2, by - 16.6, 1, 1);
      for (const [x, y] of [[-4, -12], [2, -13], [-1, -7]]) poly(c, [cx + x, by + y, cx + x + 1, by + y + 5, cx + x + 2, by + y], '#4f7a5a');
      poly(c, [cx + 3, by - 12, cx + 7, by - 9, cx + 6, by - 7, cx + 3, by - 9], '#8fa7ae', dark);
      c.fillStyle = 'rgba(214,234,242,0.7)';
      c.fillRect(cx - 5, by - 2, 10, 1.5);
      break;
    }
    case 'stoneguard': {
      // Kamienny Wojownik: szara bryła z pęknięciami, mech na ramionach, oczy żarzą się barwą pana
      c.fillStyle = 'rgba(0,0,0,0.3)';
      c.beginPath();
      c.ellipse(cx, by - 1, 8, 2.2, 0, 0, Math.PI * 2);
      c.fill();
      for (const x of [-3, 1]) poly(c, [cx + x, by - 1, cx + x, by - 6, cx + x + 2.5, by - 6, cx + x + 2.5, by - 1], '#6d7470', dark);
      poly(c, [cx - 6, by - 6, cx - 5, by - 16, cx + 5, by - 16, cx + 6, by - 6], '#8a9390', dark);
      poly(c, [cx - 6, by - 6, cx - 5, by - 16, cx - 2, by - 16, cx - 3, by - 6], '#a7aea8');
      poly(c, [cx - 3, by - 16, cx - 2.5, by - 21, cx + 2.5, by - 21, cx + 3, by - 16], '#9aa29c', dark);
      c.fillStyle = color;
      c.fillRect(cx - 1.8, by - 19.2, 1.2, 1);
      c.fillRect(cx + 0.6, by - 19.2, 1.2, 1);
      c.strokeStyle = '#4b5257';
      c.lineWidth = 0.7;
      c.beginPath();
      c.moveTo(cx - 1, by - 15);
      c.lineTo(cx + 1, by - 11);
      c.lineTo(cx, by - 8);
      c.stroke();
      poly(c, [cx + 5, by - 15, cx + 9, by - 14, cx + 9, by - 7, cx + 5, by - 6], '#77817c', dark);
      for (const [x, y] of [[-5, -16], [3, -16]]) poly(c, [cx + x, by + y, cx + x + 2.5, by + y - 1, cx + x + 2.5, by + y + 1], '#5f8a55');
      break;
    }
    case 'warden_of_deep': {
      // prastary strażnik: kamienny korpus porośnięty glonami, oddzielne kamienne ramiona,
      // spódnica z mgły i jedno wielkie oko; jasne płaszczyzny, żeby po pikselizacji nie zlał się w bryłę
      c.fillStyle = 'rgba(200,225,235,0.45)';
      c.beginPath();
      c.ellipse(cx, by - 1, 15, 4, 0, 0, Math.PI * 2);
      c.fill();
      for (const k of [-1, 1]) {
        poly(c, [cx + k * 15, by - 2, cx + k * 15, by - 12, cx + k * 12.5, by - 16, cx + k * 10.5, by - 13, cx + k * 11, by - 2], '#66747d', dark);
        poly(c, [cx + k * 15, by - 2, cx + k * 15, by - 12, cx + k * 13.5, by - 14, cx + k * 13, by - 2], '#8a979c');
        poly(c, [cx + k * 15.5, by - 1, cx + k * 14, by - 4, cx + k * 12, by - 1], '#dfe9ea', dark);
      }
      poly(c, [cx - 8.5, by - 1, cx - 8, by - 17, cx - 4, by - 23, cx + 4, by - 23, cx + 8, by - 17, cx + 8.5, by - 1], '#4a5864', dark);
      poly(c, [cx - 8, by - 17, cx - 4, by - 23, cx - 1, by - 23, cx - 3, by - 2, cx - 8.5, by - 1], '#6d7b84');
      poly(c, [cx - 5, by - 23, cx - 2, by - 25.5, cx + 2, by - 25.5, cx + 5, by - 23], '#8a979c', dark);
      for (const [x, y, w] of [[-7, -11, 4], [3, -7, 4], [2, -21, 3]]) poly(c, [cx + x, by + y, cx + x + w, by + y - 1, cx + x + w, by + y + 1.5, cx + x, by + y + 2], '#6f9a72');
      circle(c, cx, by - 15, 5.5, '#0d1a22', '#9ff4ff', 1.2);
      circle(c, cx, by - 15, 3.2, 'rgba(159,244,255,0.55)');
      circle(c, cx, by - 15, 1.7, '#e2fcff');
      c.fillStyle = 'rgba(214,234,242,0.75)';
      c.beginPath();
      c.ellipse(cx, by - 2, 11, 3, 0, 0, Math.PI * 2);
      c.fill();
      break;
    }
    default:
      body(color);
  }
}

export function unitKey(type: string, faction: number): string {
  return `u_${type}_${faction}`;
}

/**
 * Tekstura jednostki. Rasy graczy mają trzy pozy (bezczynność, krok, atak); jednostki SI i stwory jedną.
 * Wielkość płótna zależy tylko od typu jednostki, więc poza ani rasa nie zmieniają punktu oparcia.
 */
export function ensureUnitTexture(scene: Phaser.Scene, type: string, faction: number, color: string, size = 1, style?: Style, pose: Pose | WildPose = 'idle', core = false, herd = 0): string {
  if (WILD_CANVAS[type]) return ensureWildTexture(scene, type, faction, color, size, pose as WildPose);
  if (type === DRIVE) return ensureDriveTexture(scene, faction, color, size, style, pose === 'step', herd);
  style=UNITS[type]?.style??style;
  const races = unitArt(style);
  const raced = !!races && !CREATURE_CANVAS[type];
  // osadnicy wyglądają inaczej w każdej kulturze SI (pozostałe jednostki i tak należą do jednej kultury)
  const variant = raced ? style! : type === 'settlers' && style && style !== 'kin' ? style : null;
  const frame = raced && pose !== 'idle' ? `_${pose}` : '';
  const key = `${unitKey(type, faction)}_${color.replace('#','')}${variant ? `_${variant}` : ''}_${size}${frame}${core?'_amber':''}`;
  // większe jednostki rysujemy na większym płótnie, żeby skala w świecie była zawsze 2
  const art = CREATURE_CANVAS[type];
  const width = Math.round((art?.w ?? 32) * size), height = Math.round((art?.h ?? 32) * size);
  pixelCanvas(scene, key, width, height, (c) => {
    c.scale(size, size);
    if (type === 'supply_cart') { drawAmberCart(c,color,pose as Pose); return; }
    if (art) {
      if (drawWorldCreature(c, type)) return;
      c.translate((art.w - 32) / 2, art.foot - 26);
    }
    if (raced && races!.unit(c, type, color, pose as Pose)) { if(core) drawAmberCore(c, type); return; }
    if (!variant || !drawCultureSettlers(c, variant, color)) drawUnit(c, type, color);
    if(core) drawAmberCore(c);
  });
  return key;
}

/** Przeprowadzane stado (sim/herds): poganiacz i tyle bladorogów, ile idzie na postronkach (do trzech na rysunku). */
function ensureDriveTexture(scene: Phaser.Scene, faction: number, color: string, size: number, style: Style | undefined, step: boolean, herd: number): string {
  const n = Math.max(1, Math.min(3, herd || 2));
  const orc = style === 'orc';
  const key = `${unitKey(DRIVE, faction)}_${color.replace('#', '')}_${orc ? 'orc' : 'kin'}_${size}_${n}${step ? '_step' : ''}`;
  pixelCanvas(scene, key, Math.round(DRIVE_CANVAS.w * size), Math.round(DRIVE_CANVAS.h * size), (c) => {
    c.scale(size, size);
    herdDrive(c, color, n, orc, step);
  });
  return key;
}

/** Dzikie stworzenie (CRE-02): własne klatki; oswojone nosi obrożę lub uprząż w barwie właściciela. */
function ensureWildTexture(scene: Phaser.Scene, type: string, faction: number, color: string, size: number, pose: WildPose): string {
  const art = WILD_CANVAS[type];
  const tame = faction !== BEAST_FACTION;
  const frame = wildFrame(type, pose);
  const key = `${unitKey(type, faction)}_${tame ? color.replace('#', '') : 'wild'}_${size}_${frame}`;
  pixelCanvas(scene, key, Math.round(art.w * size), Math.round(art.h * size), (c) => {
    c.scale(size, size);
    drawWildCreature(c, type, frame, tame ? color : null);
  });
  return key;
}

/** czy jednostka ma klatki marszu i ataku (rasy graczy, szklani, dzikie stworzenia) */
export function unitHasPoses(type: string, style?: Style): boolean {
  if (WILD_CANVAS[type] || type === DRIVE) return true;
  return !!unitArt(UNITS[type]?.style??style) && !CREATURE_CANVAS[type] && ['settlers', 'warden', 'slinger', 'scout', 'herbalist', 'rider', 'mistwalker', 'ram', 'horn', 'catapult', 'lanternkeeper'].includes(UNITS[type]?.art??type)||style==='glass'&&['shard','mirror','colossus','lens','choir','prism','glass_procession'].includes(type);
}

/** Klatki gotowe przed pierwszą walką, bez synchronicznych odczytów canvas podczas animacji. */
export function prepareUnitPoses(scene: Phaser.Scene, type: string, faction: number, color: string, style: Style): void {
  if (!unitHasPoses(type, style)) return;
  if (type === DRIVE) return;
  for (const pose of WILD_CANVAS[type] ? wildFrames(type) : ['idle','step','strike']) ensureUnitTexture(scene, type, faction, color, UNITS[type].size, style, pose as WildPose);
}

/** stworzenia, które gracz może oswoić, wynająć albo obudzić (CRE-02) */
const TAME_TYPES = ['dusk_hound', 'stilt_strider', 'boulder_troll', 'treant'];

/**
 * Klatki dzikich stworzeń gotowe przy zmianie świata: wszystkie dzikie i te, które mogą przejść
 * pod władzę frakcji, w barwach żywych frakcji. Nie zależy od tego, co gracz widzi.
 */
export function prepareWildPoses(scene: Phaser.Scene, factions: readonly { id: number; css: string }[]): void {
  for (const type of Object.keys(WILD_CANVAS)) {
    if (!UNITS[type]) continue;
    for (const pose of wildFrames(type)) ensureWildTexture(scene, type, BEAST_FACTION, '', UNITS[type].size, pose);
    if (!TAME_TYPES.includes(type)) continue;
    for (const f of factions) for (const pose of wildFrames(type)) ensureWildTexture(scene, type, f.id, f.css, UNITS[type].size, pose);
  }
}

/** portret bohatera rasy (płótno 64×64, pikselizowane jak reszta grafiki) */
export function ensurePortraitTexture(scene: Phaser.Scene, style: Style, color: string): string | null {
  const art = unitArt(style);
  if (!art) return null;
  const key = `portrait_${style}_${color.replace('#', '')}`;
  pixelCanvas(scene, key, 64, 64, (c) => art.portrait(c, color));
  return key;
}

/** pocisk strzelca rasy (16×8, skierowany w prawo); null = świetlisty punkt jak dotąd */
export function ensureProjectileTexture(scene: Phaser.Scene, style: Style, color: string): string | null {
  const art = unitArt(style);
  if (!art) return null;
  const key = `proj_${style}_${color.replace('#', '')}`;
  canvas(scene, key, 16, 8, (c) => art.projectile(c, color));
  return key;
}

// ---------------------------------------------------------------- miejsca

export function makeSiteTextures(scene: Phaser.Scene): void {
  for (const type of SITE_TYPES) {
    const {w,h}=siteFrame(type);
    canvas(scene, `site_${type}`, w, h, c => drawSiteArt(c,type));
  }
  // legowiska dzikich stworzeń: osobna tekstura dla każdego stanu
  for (const [type, looks] of Object.entries(LAIR_LOOKS))
    for (const look of looks) pixelCanvas(scene, look === 'live' ? `site_${type}` : `site_${type}_${look}`, LAIR_CANVAS.width, LAIR_CANVAS.height, (c) => drawLair(c, type, look));
  ensureStrongholdTexture(scene);
}

/** Strażnica: ruina (bez koloru) albo obsadzona, z proporcem w kolorze załogi; tworzona przy pierwszym użyciu */
export function ensureStrongholdTexture(scene: Phaser.Scene, color?: string): string {
  const key = color ? `site_watchtower_${color.replace('#', '')}` : 'site_watchtower';
  pixelCanvas(scene, key, STRONGHOLD_CANVAS.width, STRONGHOLD_CANVAS.height, (c) => drawStronghold(c, !!color, color));
  return key;
}

// ---------------------------------------------------------------- różne

export function makeMiscTextures(scene: Phaser.Scene): void {
  canvas(scene, 'shadow', 10, 4, (c) => {
    c.fillStyle = 'rgba(10,8,18,0.4)';
    c.fillRect(2, 0, 6, 4);
    c.fillRect(0, 1, 10, 2);
  });
  canvas(scene, 'dot', 8, 8, (c) => {
    const g = c.createRadialGradient(4, 4, 0, 4, 4, 4);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g;
    c.fillRect(0, 0, 8, 8);
  });
  canvas(scene, 'glow', 64, 64, (c) => {
    const g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(255,255,255,0.9)');
    g.addColorStop(0.4, 'rgba(255,255,255,0.35)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g;
    c.fillRect(0, 0, 64, 64);
  });
  canvas(scene, 'haze', 256, 256, (c) => {
    const img = c.createImageData(256, 256);
    for (let y = 0; y < 256; y++)
      for (let x = 0; x < 256; x++) {
        // kafelkowalny szum: suma sinusów
        const v =
          0.5 +
          0.25 * Math.sin((x / 256) * Math.PI * 4 + Math.sin((y / 256) * Math.PI * 2) * 2) +
          0.25 * Math.sin((y / 256) * Math.PI * 6 + Math.cos((x / 256) * Math.PI * 2) * 1.5);
        const i = (y * 256 + x) * 4;
        img.data[i] = 220;
        img.data[i + 1] = 232;
        img.data[i + 2] = 240;
        img.data[i + 3] = Math.max(0, Math.min(255, v * v * 255));
      }
    c.putImageData(img, 0, 0);
  });
}

export function makeAllTextures(scene: Phaser.Scene): void {
  makeBuildingTextures(scene);
  makeSiteTextures(scene);
  makeMiscTextures(scene);
}
