// Ludzie: jednostki, portret bohatera i pocisk. Budowle Ludzi to dotychczasowa architektura
// Domu Czuwania (textures.ts, settlementArt.ts, towerArt.ts, fortificationArt.ts), wzorzec dla innych ras.
import { circle, curve, footShadow, legs, line, oval, pennant, poly, rect, shade, type Ctx, type Pose } from './types';

const D = '#1b1622';
const SKIN = '#e2c3a0';
const cx = 16;
const by = 26;

function wheel(c: Ctx, x: number, y: number, r: number, pose: Pose, rim = '#4a3424', hub = '#a7b0b8'): void {
  circle(c, x, y, r, rim, D);
  const a = pose === 'step' ? Math.PI / 4 : 0;
  for (let k = 0; k < 2; k++) {
    const t = a + (k * Math.PI) / 2;
    line(c, x - Math.cos(t) * (r - 0.8), y - Math.sin(t) * (r - 0.8), x + Math.cos(t) * (r - 0.8), y + Math.sin(t) * (r - 0.8), shade(rim, 0.35), 0.8);
  }
  circle(c, x, y, r * 0.32, hub);
}

/** tułów: trapez od pasa do barków */
function torso(c: Ctx, x: number, top: number, bottom: number, w: number, fill: string): void {
  poly(c, [x - w / 2, bottom, x - w / 2 + 1, top, x + w / 2 - 1, top, x + w / 2, bottom], fill, D);
  poly(c, [x - w / 2, bottom, x - w / 2 + 1, top, x - w / 2 + 2.6, top, x - w / 2 + 1.8, bottom], shade(fill, 0.22));
}

function warden(c: Ctx, color: string, pose: Pose): void {
  footShadow(c, cx, by, 7);
  legs(c, cx, by, pose, '#3b3a40');
  const lean = pose === 'strike' ? 1.2 : 0;
  torso(c, cx + lean, by - 15, by - 4, 9, '#5b6470');
  rect(c, cx - 1.5 + lean, by - 14, 3, 10, color);
  circle(c, cx + lean, by - 17.5, 3.4, SKIN, D);
  // hełm z nosalem
  poly(c, [cx - 3.8 + lean, by - 18, cx + lean, by - 22.5, cx + 3.8 + lean, by - 18], '#8d97a3', D);
  line(c, cx + 0.6 + lean, by - 18, cx + 0.6 + lean, by - 15.6, '#8d97a3', 1);
  // włócznia: w ataku pchnięta do przodu
  if (pose === 'strike') {
    line(c, cx + 1, by - 11, cx + 11.5, by - 14.5, '#7a5a3a', 1.4);
    poly(c, [cx + 10.6, by - 16, cx + 14, by - 15.2, cx + 11, by - 13.2], '#d7d7d7', D, 0.6);
  } else {
    line(c, cx + 5.5, by - 2, cx + 5.5, by - 21, '#7a5a3a', 1.4);
    poly(c, [cx + 4.4, by - 21, cx + 5.5, by - 24.5, cx + 6.6, by - 21], '#d7d7d7', D, 0.6);
  }
  // okrągła tarcza z umbem w barwie właściciela
  circle(c, cx - 4 + lean * 0.5, by - 9, 5.2, color, D, 1.2);
  circle(c, cx - 4 + lean * 0.5, by - 9, 3.4, shade(color, -0.18));
  circle(c, cx - 4 + lean * 0.5, by - 9, 1.4, '#c9c3b2', D, 0.6);
}

function slinger(c: Ctx, color: string, pose: Pose): void {
  footShadow(c, cx, by, 6);
  legs(c, cx, by, pose, '#4a3b2c');
  torso(c, cx, by - 14, by - 4, 8, '#6b5c48');
  rect(c, cx - 4, by - 7, 8, 1.6, '#3b2e22');
  circle(c, cx, by - 16.5, 3.3, SKIN, D);
  // kaptur w barwie osady
  poly(c, [cx - 4.4, by - 15, cx - 2.4, by - 20.5, cx + 1, by - 21.5, cx + 4.4, by - 15.5, cx + 2.5, by - 17.5, cx - 2, by - 17.5], color, D);
  if (pose === 'strike') {
    // ramię w górze i świszczący łuk procy
    line(c, cx + 2.5, by - 13, cx + 5.5, by - 18.5, SKIN, 1.6);
    c.strokeStyle = 'rgba(230,220,200,0.85)';
    c.lineWidth = 0.9;
    c.beginPath();
    c.arc(cx + 6, by - 21, 3.6, -Math.PI * 0.9, Math.PI * 0.4);
    c.stroke();
    circle(c, cx + 9.4, by - 19.8, 1.4, '#a0a0a0', D, 0.5);
  } else {
    line(c, cx + 3, by - 12, cx + 6, by - 8, SKIN, 1.5);
    curve(c, cx + 6, by - 8, cx + 8, by - 5, cx + 7, by - 2, '#3b2e22', 0.9);
    circle(c, cx + 7, by - 2, 1.2, '#a0a0a0');
  }
  // sakwa z kamieniami
  oval(c, cx - 4.5, by - 7, 2, 2.4, '#8a6a46', D);
}

function scout(c: Ctx, color: string, pose: Pose): void {
  footShadow(c, cx, by, 6);
  legs(c, cx, by, pose, '#3e3428', pose === 'step' ? 2.6 : 2);
  torso(c, cx, by - 13, by - 4, 7, color);
  // płaszcz rozwiany do tyłu
  poly(c, [cx - 3, by - 13, cx - 7, by - 6 - (pose === 'step' ? 1 : 0), cx - 3.5, by - 5], shade(color, -0.35), D);
  circle(c, cx, by - 15.5, 3.1, SKIN, D);
  poly(c, [cx - 3.8, by - 15, cx, by - 20.5, cx + 3.8, by - 15, cx + 1, by - 16.6], shade(color, -0.35), D);
  if (pose === 'strike') {
    line(c, cx + 2, by - 11, cx + 9, by - 14, '#f4f1e8', 1.4);
  } else {
    line(c, cx + 2.5, by - 9, cx + 6.5, by - 16, '#f4f1e8', 1.4);
  }
  rect(c, cx - 3.5, by - 8, 7, 1.2, '#3b2e22');
}

function herbalist(c: Ctx, color: string, pose: Pose): void {
  footShadow(c, cx, by, 6);
  legs(c, cx, by, pose, '#3b3f2c', 1.4, 3.5);
  // długa suknia
  poly(c, [cx - 5, by - 2, cx - 3, by - 14, cx + 3, by - 14, cx + 5, by - 2], '#6f8a5a', D);
  poly(c, [cx - 5, by - 2, cx - 3, by - 14, cx - 1.6, by - 14, cx - 3, by - 2], '#88a46f');
  rect(c, cx - 4, by - 9, 8, 1.6, color);
  circle(c, cx, by - 16.5, 3.3, SKIN, D);
  poly(c, [cx - 4.4, by - 15.5, cx, by - 22, cx + 4.4, by - 15.5, cx + 1.4, by - 17.5], '#4f6b45', D);
  // torba ziół
  rect(c, cx + 3.5, by - 10, 4, 4.6, '#7a5a3a', D, 0.6);
  circle(c, cx + 5.5, by - 10.8, 1.6, '#9fe0a0');
  if (pose === 'strike') {
    // dłoń uniesiona nad rannym, zielona poświata
    line(c, cx - 2, by - 12, cx - 6, by - 19, SKIN, 1.5);
    circle(c, cx - 6.5, by - 20.5, 3, 'rgba(159,224,160,0.45)');
    circle(c, cx - 6.5, by - 20.5, 1.3, '#d8ffd0');
  }
}

function mistwalker(c: Ctx, color: string, pose: Pose): void {
  oval(c, cx, by - 2, 10, 3.2, 'rgba(190,225,235,0.55)');
  legs(c, cx, by, pose, '#7d97a0', 2, 4);
  poly(c, [cx - 5.5, by - 2, cx - 4, by - 17, cx + 4, by - 17, cx + 5.5, by - 2], '#a7c3cc', D);
  poly(c, [cx - 5.5, by - 2, cx - 4, by - 17, cx - 2, by - 17, cx - 3, by - 2], '#c9e0e6');
  rect(c, cx - 4.5, by - 11, 9, 2, color);
  circle(c, cx, by - 19.5, 3.4, '#d4e6ea', D);
  poly(c, [cx - 3.8, by - 19, cx, by - 24, cx + 3.8, by - 19, cx, by - 20.5], '#8fb0ba', D);
  // glewia: w ataku cięcie po skosie
  if (pose === 'strike') {
    line(c, cx - 2, by - 20, cx + 10.5, by - 7, '#e8f7fb', 1.5);
    poly(c, [cx + 9, by - 10, cx + 13, by - 5, cx + 11.5, by - 10.5], '#f4fbfc', D, 0.6);
  } else {
    line(c, cx + 6.5, by - 1, cx + 6.5, by - 21, '#e8f7fb', 1.5);
    poly(c, [cx + 5.5, by - 21, cx + 7.5, by - 25, cx + 8.5, by - 20], '#f4fbfc', D, 0.6);
  }
  // smugi mgły
  for (const [x, y] of [[-8, -6], [8, -4], [-6, -13]] as const) circle(c, cx + x, by + y, 1.4, 'rgba(220,240,246,0.6)');
}

function settlers(c: Ctx, color: string, pose: Pose): void {
  footShadow(c, cx, by, 11);
  // wóz z dobytkiem pod płótnem
  rect(c, cx - 10, by - 9, 15, 5, '#7b5634', D);
  oval(c, cx - 2.5, by - 9, 7.5, 5, '#d8c7a3', D, Math.PI, Math.PI * 2);
  line(c, cx - 7, by - 12, cx + 2, by - 12, '#b8a684', 0.8);
  line(c, cx + 5, by - 6, cx + 9, by - 6.5, '#5a4030', 1.2);
  wheel(c, cx - 7, by - 2.6, 3, pose, '#5a4030');
  wheel(c, cx + 2, by - 2.6, 3, pose, '#5a4030');
  // proporzec nowej osady zatknięty na wozie, osadnik ciągnie dyszel
  pennant(c, cx - 9, by - 8, color, 15);
  legs(c, cx + 10.5, by, pose, '#4a3b2c', 1.5, 4);
  torso(c, cx + 10.5, by - 11, by - 4, 6, '#8a7458');
  circle(c, cx + 10.5, by - 13, 2.6, SKIN, D);
  poly(c, [cx + 8, by - 13, cx + 10.5, by - 16.5, cx + 13, by - 13], color, D, 0.6);
}

function ram(c: Ctx, color: string, pose: Pose): void {
  c.fillStyle = 'rgba(0,0,0,0.25)';
  c.beginPath();
  c.ellipse(cx, by, 13, 2.5, 0, 0, Math.PI * 2);
  c.fill();
  const push = pose === 'strike' ? 2 : 0;
  rect(c, cx - 9 + push, by - 12, 18, 4, '#6b4a2c', D);
  poly(c, [cx + 9 + push, by - 13, cx + 12 + push, by - 10, cx + 9 + push, by - 7], '#a7b0b8', D);
  poly(c, [cx - 14, by - 5, cx - 11, by - 19, cx + 4, by - 19, cx + 7, by - 5], '#8d6c4a', D);
  for (let k = 0; k < 3; k++) line(c, cx - 10 + k * 6, by - 18, cx - 12 + k * 7, by - 6, '#5e4630', 1);
  rect(c, cx - 12, by - 9, 18, 2, color);
  wheel(c, cx - 9, by - 3, 3.6, pose);
  wheel(c, cx + 3, by - 3, 3.6, pose);
}

function rider(c: Ctx, color: string, pose: Pose): void {
  footShadow(c, cx, by, 11);
  // bladoróg: jasna sierść, ciemniejszy grzbiet, biały zad i blade rogi jak lira; nogi w kłusie przy kroku
  const s = pose === 'step' ? 1.6 : 0;
  for (const [lx, d, col] of [[-8, -s, '#5f5b52'], [-4, s, '#7a7569'], [3, -s, '#5f5b52'], [6.5, s, '#7a7569']] as const) {
    line(c, cx + lx, by - 7, cx + lx + d, by, col, 1.6, 'butt');
    line(c, cx + lx + d - 0.6, by, cx + lx + d + 0.8, by, '#3b352e', 1.2);
  }
  poly(c, [cx - 11, by - 7, cx - 10, by - 13, cx + 6, by - 13.5, cx + 8.5, by - 7], '#b3ae9e', D);
  poly(c, [cx - 10, by - 12.4, cx - 9.4, by - 13.4, cx + 5, by - 13.6, cx + 2, by - 12.2], '#8f8a7c');
  poly(c, [cx - 8, by - 7.4, cx + 7, by - 7.4, cx + 7.6, by - 8.8, cx - 8, by - 8.6], '#d6d0be');
  oval(c, cx - 10.4, by - 10.4, 1.4, 2.2, '#ece6d4');
  // szyja i łeb uniesiony w prawo
  poly(c, [cx + 5, by - 12.5, cx + 9, by - 17, cx + 12.6, by - 16.2, cx + 13.2, by - 13.4, cx + 9.6, by - 12.4, cx + 7.6, by - 9.6], '#aaa594', D);
  circle(c, cx + 11, by - 15.6, 0.7, D);
  // rogi: dwa łuki z jaśniejszymi końcami
  curve(c, cx + 9.6, by - 17, cx + 6.6, by - 18.6, cx + 7.4, by - 22.6, '#e6e0c6', 1.3);
  curve(c, cx + 11, by - 17, cx + 12.4, by - 19.6, cx + 14.6, by - 21.2, '#cfc9b0', 1.1);
  line(c, cx + 7.4, by - 19.4, cx + 5.6, by - 20.2, '#e6e0c6', 0.9);
  // czaprak w barwie właściciela
  rect(c, cx - 5, by - 14, 8, 4, color, D, 0.6);
  // jeździec
  poly(c, [cx - 4, by - 13, cx - 3, by - 19.5, cx + 2, by - 19.5, cx + 3, by - 13], '#5b6470', D);
  circle(c, cx - 0.5, by - 21.5, 2.8, SKIN, D);
  poly(c, [cx - 3.3, by - 22, cx - 0.5, by - 24.8, cx + 2.3, by - 22], '#8d97a3', D);
  if (pose === 'strike') line(c, cx - 6, by - 17, cx + 14, by - 15, '#d7d7d7', 1.3);
  else line(c, cx - 6, by - 14, cx + 1.5, by - 25, '#d7d7d7', 1.3);
}

function horn(c: Ctx, color: string, pose: Pose): void {
  footShadow(c, cx, by, 12);
  rect(c, cx - 11, by - 8, 17, 4, '#6b4a2c', D);
  wheel(c, cx - 7, by - 3, 3.5, pose, '#5a4030');
  wheel(c, cx + 4, by - 3, 3.5, pose, '#5a4030');
  // mosiężny róg na stojaku
  line(c, cx - 5, by - 8, cx - 3, by - 14, '#5a4030', 1.5);
  c.strokeStyle = '#c9a54e';
  c.lineWidth = 4.5;
  c.lineCap = 'round';
  c.beginPath();
  c.moveTo(cx - 10, by - 11);
  c.quadraticCurveTo(cx - 1, by - 9, cx + 3, by - 17);
  c.stroke();
  c.lineCap = 'butt';
  circle(c, cx + 4, by - 18.5, 5, '#e6c873', D);
  circle(c, cx + 4, by - 18.5, 2.6, '#5a4030');
  rect(c, cx - 11, by - 12, 4, 3, color, D, 0.6);
  if (pose === 'strike') {
    c.strokeStyle = 'rgba(255,236,170,0.85)';
    c.lineWidth = 1;
    for (const r of [6.8, 9]) {
      c.beginPath();
      c.arc(cx + 4, by - 18.5, r, -0.6, 0.6);
      c.stroke();
    }
  }
}

/**
 * Katapulta (sim/siege): podwozie z dwoma kołami, rama z wyściełaną poprzeczką i ramię na skręconej
 * wiązce lin. W spoczynku i w marszu ramię leży do tyłu z kamieniem w czerpaku; w strzale uderza
 * w poprzeczkę, a czerpak jest pusty. Okucia z żelaza, barwa właściciela na proporcu i owijce podwozia.
 */
function catapult(c: Ctx, color: string, pose: Pose): void {
  footShadow(c, cx, by, 13);
  const iron = '#7d868f', wood = '#7a5634', woodL = '#a07a4c', woodD = '#4e3622';
  // rama z poprzeczką (za ramieniem)
  line(c, cx + 3, by - 8, cx + 4.5, by - 20, D, 3, 'butt');
  line(c, cx + 3, by - 8, cx + 4.5, by - 20, woodL, 1.6, 'butt');
  line(c, cx + 9, by - 8, cx + 6.5, by - 20, D, 3, 'butt');
  line(c, cx + 9, by - 8, cx + 6.5, by - 20, wood, 1.6, 'butt');
  rect(c, cx + 2, by - 22, 7, 2.6, '#d8c48a', D, 0.8);
  // podwozie z żelaznymi okuciami
  rect(c, cx - 12, by - 9, 24, 4, wood, D);
  rect(c, cx - 12, by - 9, 24, 1.2, woodL);
  for (const x of [cx - 8, cx + 6]) rect(c, x, by - 9, 1.6, 4, iron);
  rect(c, cx - 12.5, by - 8.5, 3, 3, color, D, 0.6);
  // wiązka lin i ramię
  const px = cx + 1, py = by - 8;
  const strike = pose === 'strike';
  const ax = strike ? cx + 5 : cx - 10.5, ay = strike ? by - 20.5 : by - 13;
  line(c, px, py, ax, ay, D, 3.2, 'round');
  line(c, px, py, ax, ay, woodL, 1.8, 'round');
  circle(c, px, py, 2.4, '#5e4a36', D, 0.8);
  circle(c, px, py, 1, iron);
  // czerpak na końcu ramienia: z kamieniem przed strzałem, pusty po nim
  oval(c, ax, ay, 2.6, 1.8, woodD, D, 0, Math.PI * 2, 0.8);
  if (!strike) {
    circle(c, ax, ay - 1.4, 2.1, '#9a958a', D, 0.7);
    rect(c, ax - 1.4, ay - 2.6, 1.2, 1.2, '#d6d1c4');
  } else {
    c.strokeStyle = 'rgba(255,244,214,0.8)';
    c.lineWidth = 0.9;
    c.beginPath();
    c.arc(px, py, 13, -2.2, -1.6);
    c.stroke();
  }
  wheel(c, cx - 7, by - 3, 3.7, pose, '#5a4030');
  wheel(c, cx + 7, by - 3, 3.7, pose, '#5a4030');
  pennant(c, cx + 7.5, by - 20, color, 4, D);
}

function lanternkeeper(c: Ctx, color: string, pose: Pose): void {
  // w ataku latarnia wędruje wyżej i świeci szerzej (sam blask: aura działa tak samo)
  const lx = cx + 7;
  const ly = pose === 'strike' ? by - 21.5 : by - 20;
  c.fillStyle = 'rgba(255,214,120,0.28)';
  c.beginPath();
  c.ellipse(lx, ly, pose === 'strike' ? 7 : 5, pose === 'strike' ? 3.8 : 4.6, 0, 0, Math.PI * 2);
  c.fill();
  footShadow(c, cx, by - 0.5, 8);
  legs(c, cx, by, pose, '#3a3340', 1.6, 3);
  // długi płaszcz z ciemnej wełny; barwa właściciela na pelerynie i pasie, mosiądz marszałka
  poly(c, [cx - 6, by - 2, cx - 4, by - 15, cx, by - 17, cx + 4, by - 15, cx + 6, by - 2], '#4a4038', D);
  poly(c, [cx - 6, by - 2, cx - 4, by - 15, cx - 1.5, by - 16.5, cx - 2.5, by - 2], '#5f544a');
  rect(c, cx - 1, by - 13, 2, 11, color);
  poly(c, [cx - 6, by - 14.5, cx - 3.5, by - 17, cx + 3.5, by - 17, cx + 6, by - 14.5, cx + 4.5, by - 10.5, cx - 4.5, by - 10.5], color, D);
  poly(c, [cx - 6, by - 14.5, cx - 3.5, by - 17, cx - 1, by - 17, cx - 3, by - 10.5, cx - 4.5, by - 10.5], shade(color, 0.25));
  rect(c, cx - 5, by - 7, 10, 1.6, '#c9a24a');
  // kaptur odsłania twarz
  poly(c, [cx - 3.6, by - 15.5, cx - 2.6, by - 20.5, cx, by - 22.5, cx + 2.6, by - 20.5, cx + 3.6, by - 15.5], '#3a3340', D);
  circle(c, cx, by - 17.6, 2, '#e8cfa8');
  rect(c, cx - 1.2, by - 18.2, 2.4, 0.8, '#5a4636');
  line(c, cx + 6, by - 1, lx, ly - 2, '#5b4630', 1.5);
  poly(c, [lx - 2, ly - 2, lx + 2, ly - 2, lx + 2.5, ly + 3, lx - 2.5, ly + 3], '#3a2f25', D);
  rect(c, lx - 1.5, ly - 1, 3, 3.4, '#ffd77a');
  circle(c, lx, ly + 0.7, 1, '#fff3c8');
}

const UNITS: Record<string, (c: Ctx, color: string, pose: Pose) => void> = { warden, slinger, scout, herbalist, mistwalker, settlers, ram, rider, horn, catapult, lanternkeeper };

export const humansUnits = {
  unit(c: Ctx, type: string, color: string, pose: Pose): boolean {
    const draw = UNITS[type];
    if (!draw) return false;
    draw(c, color, pose);
    return true;
  },
  portrait(c: Ctx, color: string): void {
    // Marszałek Latarni: kaptur, ogorzała twarz, płaszcz barwy osady i blask latarni
    const g = c.createRadialGradient(46, 26, 2, 46, 26, 20);
    g.addColorStop(0, 'rgba(255,214,120,0.75)');
    g.addColorStop(1, 'rgba(255,214,120,0)');
    c.fillStyle = g;
    c.fillRect(24, 4, 40, 44);
    poly(c, [8, 64, 12, 44, 22, 36, 42, 36, 52, 44, 56, 64], color, D, 1.5);
    poly(c, [8, 64, 12, 44, 22, 36, 26, 36, 18, 64], shade(color, 0.25));
    poly(c, [20, 40, 26, 36, 38, 36, 44, 40, 40, 46, 24, 46], '#c9a24a', D);
    poly(c, [18, 30, 22, 10, 32, 4, 42, 10, 46, 30, 40, 38, 24, 38], '#3a3340', D, 1.5);
    oval(c, 32, 26, 9, 11, SKIN, D);
    oval(c, 29, 26, 3, 9, shade(SKIN, 0.18));
    rect(c, 27, 24, 3, 1.6, '#2a2026');
    rect(c, 34, 24, 3, 1.6, '#2a2026');
    line(c, 28, 32, 36, 32, '#a07c62', 1.2);
    line(c, 32, 26, 31, 30, '#c9a684', 1);
    line(c, 54, 64, 50, 22, '#5b4630', 3);
    poly(c, [45, 14, 55, 14, 56, 26, 44, 26], '#3a2f25', D);
    rect(c, 46.5, 16, 7, 8, '#ffd77a');
    circle(c, 50, 20, 2.2, '#fff3c8');
  },
  projectile(c: Ctx): void {
    // kamień z procy
    circle(c, 11, 4, 2.6, '#9a958c', D);
    circle(c, 10.2, 3.2, 0.9, '#d6d1c4');
    line(c, 2, 4, 7, 4, 'rgba(230,220,200,0.5)', 1.2);
  },
};
