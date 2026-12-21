// Sylwetki wędrowców: stopy mają stały punkt oparcia, dekoracje mieszczą się w płótnie.
import { WILD_CANVAS } from './wildlifeArt';
import { DRIVE_CANVAS } from './races/humans/herds';
import { DRIVE } from '../content/herds';
type Ctx = CanvasRenderingContext2D;
export const CREATURE_CANVAS: Record<string, { w: number; h: number; foot: number }> = {
  shellback: { w: 54, h: 44, foot: 36 }, caravan: { w: 56, h: 40, foot: 33 },
  leviathan: { w: 48, h: 42, foot: 32 }, warden_of_deep: { w: 44, h: 42, foot: 32 },
};

export function creatureOriginY(type: string, size: number): number {
  const a = CREATURE_CANVAS[type] ?? WILD_CANVAS[type] ?? (type === DRIVE ? DRIVE_CANVAS : undefined);
  return a ? (a.foot * size + 2) / (2 * (Math.ceil(Math.round(a.h * size) / 2) + 2)) : .82;
}

function oval(c: Ctx, x: number, y: number, rx: number, ry: number, fill: string, edge?: string) {
  c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); c.fillStyle = fill; c.fill();
  if (edge) { c.strokeStyle = edge; c.lineWidth = .8; c.stroke(); }
}
function shape(c: Ctx, points: number[], fill: string, edge = '#252e29') {
  c.beginPath(); c.moveTo(points[0], points[1]);
  for (let i = 2; i < points.length; i += 2) c.lineTo(points[i], points[i + 1]);
  c.closePath(); c.fillStyle = fill; c.fill(); c.strokeStyle = edge; c.lineWidth = .8; c.stroke();
}
function line(c: Ctx, points: number[], color: string, width = 1) {
  c.beginPath(); c.moveTo(points[0], points[1]);
  for (let i = 2; i < points.length; i += 2) c.lineTo(points[i], points[i + 1]);
  c.strokeStyle = color; c.lineWidth = width; c.stroke();
}

export function drawWorldCreature(c: Ctx, type: string): boolean {
  if (type === 'shellback') {
    oval(c, 27, 37, 22, 3, '#242d2a66');
    // Dalekie nogi, pancerz, bliskie nogi: czytelna głębia i ciężar.
    for (const x of [13, 34]) shape(c, [x, 26, x + 5, 26, x + 6, 35, x - 1, 35], '#556251');
    shape(c, [6, 27, 8, 18, 15, 12, 27, 10, 38, 16, 43, 29, 36, 33, 14, 33], '#536953');
    shape(c, [8, 23, 13, 16, 22, 12, 31, 13, 24, 20, 12, 25], '#7e9661');
    shape(c, [24, 20, 31, 13, 38, 18, 41, 27, 32, 29], '#657a53');
    // Duże płyty pancerza pozostają czytelne po pikselizacji.
    line(c, [8, 25, 17, 22, 24, 26, 32, 22, 39, 25], '#344d42', 1.3);
    line(c, [17, 22, 17, 30], '#344d42'); line(c, [24, 26, 25, 32], '#344d42');
    line(c, [32, 22, 34, 31], '#344d42');
    shape(c, [6, 29, 14, 31, 35, 31, 43, 28, 41, 32, 32, 35, 15, 35, 7, 32], '#b4a576');
    line(c, [10, 30, 21, 33, 34, 32, 40, 30], '#d1c08c');
    for (const x of [11, 32]) {
      shape(c, [x, 29, x + 5, 30, x + 6, 37, x - 1, 37, x - 2, 35], '#859079');
      line(c, [x, 35, x + 4, 35], '#bec4a2');
      for (let n = 0; n < 3; n++) line(c, [x + n * 1.5, 36, x + n * 1.5, 37.5], '#ded1ae');
    }
    // Szyja, łagodny profil i jasno świecące oko.
    shape(c, [40, 26, 44, 22, 43, 19, 46, 17, 51, 19, 51, 23, 47, 25, 45, 31, 40, 31], '#9aab85');
    line(c, [46, 23, 50, 23], '#4a5c49');
    oval(c, 47.5, 20.3, 1.1, 1, '#fff0b2');
    // Sad na grzbiecie: taras, stawek i ruiny z widocznym prześwitem łuku.
    oval(c, 24, 16, 14, 4, '#405f40', '#283d32');
    oval(c, 24, 14.5, 13, 3.3, '#8ba36b');
    oval(c, 29, 14.5, 4, 1.4, '#5bafad', '#d5dcac');
    line(c, [27, 14, 30, 14], '#bfe9cc');
    shape(c, [14, 15, 14, 6, 17, 6, 17, 15], '#b0ac91');
    shape(c, [22, 14, 22, 6, 25, 6, 25, 14], '#8d9985');
    shape(c, [13, 6, 16, 3, 23, 3, 25, 6, 22, 8, 21, 6, 17, 6, 16, 8], '#d8d0ad');
    line(c, [14, 8, 16, 8], '#e1dbb9'); line(c, [23, 10, 25, 10], '#c5ccaa');
    shape(c, [33, 14, 34, 6, 36, 6, 36, 15], '#6b5941');
    oval(c, 35, 6, 5, 3.8, '#386149'); oval(c, 33, 4.5, 3.5, 2.6, '#799a5b');
    oval(c, 37, 4.5, 2, 1.5, '#a0b977');
    for (const [x, y] of [[11, 18], [18, 16], [28, 19], [36, 20]]) {
      line(c, [x, y, x, y + 2], '#d8d7b6'); oval(c, x, y, 1.7, 1, '#c6dc9b');
    }
    line(c, [17, 16, 15, 20, 17, 24], '#a3ac64'); line(c, [34, 16, 36, 20], '#9ba663');
    return true;
  }
  if (type === 'caravan') {
    oval(c, 28, 35, 23, 2.5, '#24252d66');
    // Duży wóz i zaprzęg z oddzielnymi nogami i porożem.
    for (const x of [37, 44]) for (const offset of [0, 2]) line(c, [x, 25, x + offset, 33], offset ? '#b4a07b' : '#5e5142', 1.5);
    shape(c, [33, 20, 37, 17, 46, 18, 48, 23, 44, 27, 35, 25], '#8b795b');
    shape(c, [44, 20, 45, 12, 48, 11, 52, 15, 52, 18, 48, 19], '#b2a17d');
    line(c, [47, 12, 44, 8, 42, 9, 41, 6], '#e0d1a5', 1.2);
    line(c, [46, 10, 48, 6, 50, 7, 51, 4], '#e0d1a5', 1.2);
    line(c, [48, 15, 51, 15], '#dfd8c2', 1.5);
    line(c, [27, 26, 39, 22], '#74664a', 1.5);
    for (const x of [12, 26]) { oval(c, x, 31, 4, 4, '#3c3830', '#a4936c'); oval(c, x, 31, 1, 1, '#d1bd8a'); line(c, [x - 2, 29, x + 2, 33], '#95866a'); }
    shape(c, [7, 22, 30, 22, 30, 29, 7, 29], '#80634b');
    line(c, [8, 25, 29, 25], '#b49c6c');
    shape(c, [6, 22, 8, 12, 13, 7, 24, 7, 29, 12, 31, 22], '#c3bca0');
    shape(c, [6, 22, 8, 12, 13, 7, 16, 8, 12, 15, 11, 22], '#e2d9b4');
    for (const x of [16, 22, 27]) line(c, [x, 9, x + 2, 21], '#8d9278');
    line(c, [6, 22, 31, 22], '#e5dcb9', 1.4);
    // Podwieszone maski i kupiec na koźle odróżniają karawanę od machiny oblężniczej.
    for (const x of [13, 22]) { line(c, [x, 21, x, 26], '#5a503f'); oval(c, x, 25, 1.3, 1.7, '#eee4c7'); }
    shape(c, [29, 22, 30, 17, 34, 17, 35, 23], '#49445b'); oval(c, 32, 15, 2.1, 2.6, '#ece6cc', '#51483c');
    line(c, [32, 17, 34, 20], '#8f8699');
    line(c, [35, 19, 35, 26], '#786844'); oval(c, 35, 25, 2, 2.5, '#ab7b3d'); oval(c, 35, 25, 1, 1.5, '#ffe3a2');
    return true;
  }
  return false;
}
