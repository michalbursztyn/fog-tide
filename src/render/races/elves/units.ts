// Elfy: jednostki (płótno 32×32, środek 16, ziemia 26), portret Strażniczki Blednącej Gwiazdy i strzała.
// Sylwetki wyższe i smuklejsze niż u Ludzi, ale w tym samym polu i z tym samym punktem oparcia.
import { circle, curve, footShadow, legs, line, oval, poly, rect, shade, type Ctx, type Pose } from '../types';
import { CLOTH, CLOTH_L, CYAN_L, D, LEAF, LEAF_D, LIGHT, LIGHT_W, SILVER, WOOD, WOOD_D, WOOD_L, WOOD_M } from './kit';

const SKIN = '#efd9c0';
const HAIR_L = '#e8d9a8';
const HAIR_D = '#4b3b47';
const MOSS = '#5d6e4a';
const GREYBLUE = '#5f7080';
const MAIL = '#8d9aa2';
const cx = 16;
const by = 26;

/** smukłe nogi elfa */
function elfLegs(c: Ctx, x: number, pose: Pose, col: string, len = 7): void {
  legs(c, x, by, pose, col, 1.7, len, 2);
}

/** tułów w kształcie litery V: szersze barki, wąska talia */
function torso(c: Ctx, x: number, top: number, bottom: number, w: number, fill: string): void {
  poly(c, [x - w / 2 + 1.2, bottom, x - w / 2, top, x + w / 2, top, x + w / 2 - 1.2, bottom], fill, D);
  poly(c, [x - w / 2 + 1.2, bottom, x - w / 2, top, x - w / 2 + 2.2, top, x - w / 2 + 2.6, bottom], shade(fill, 0.24));
}

/** głowa ze spiczastymi uszami i długimi włosami opadającymi na plecy */
function head(c: Ctx, x: number, y: number, hair: string, long = true): void {
  if (long) poly(c, [x - 2.8, y - 1.5, x + 1.5, y - 2.6, x + 0.6, y + 3, x - 1.6, y + 6.4, x - 3.6, y + 5.6], hair, D, 0.8);
  for (const s of [-1, 1]) poly(c, [x + s * 2.2, y + 0.6, x + s * 4.8, y - 2.4, x + s * 2.6, y - 1.2], SKIN, D, 0.6);
  circle(c, x, y, 2.7, SKIN, D);
  poly(c, [x - 2.9, y - 0.2, x - 2.4, y - 2.4, x, y - 3.2, x + 2.4, y - 2.4, x + 2.9, y - 0.8, x + 0.6, y - 1.6, x - 1.6, y - 1], hair, D, 0.7);
}

/** długi płaszcz za postacią, rozwiany w lewo */
function cloak(c: Ctx, x: number, top: number, bottom: number, col: string, flow = 0): void {
  poly(c, [x - 2.6, top, x + 2.4, top, x + 1.6, bottom, x - 4.6 - flow, bottom + 0.4, x - 5.4 - flow, bottom - 3], shade(col, -0.1), D);
  poly(c, [x - 2.6, top, x - 1.2, top, x - 3.4 - flow, bottom, x - 5.4 - flow, bottom - 3], shade(col, 0.12));
}

/** tarcza-liść: środek (x,y), szerokość w, wysokość h */
function leafShield(c: Ctx, x: number, y: number, w: number, h: number, color: string): void {
  const path = () => {
    c.beginPath();
    c.moveTo(x, y - h / 2);
    c.quadraticCurveTo(x - w * 0.82, y - h * 0.12, x, y + h / 2);
    c.quadraticCurveTo(x + w * 0.82, y - h * 0.12, x, y - h / 2);
    c.closePath();
  };
  path();
  c.fillStyle = color;
  c.fill();
  c.save();
  path();
  c.clip();
  rect(c, x - w, y - h / 2, w, h, shade(color, 0.2));
  c.restore();
  path();
  c.strokeStyle = SILVER;
  c.lineWidth = 1.2;
  c.stroke();
  c.strokeStyle = D;
  c.lineWidth = 0.6;
  c.stroke();
  line(c, x, y - h / 2 + 1.5, x, y + h / 2 - 1.5, shade(color, -0.4), 1);
  for (const k of [-1, 1]) line(c, x, y - h * 0.05 + k * 2.4, x - w * 0.28, y - h * 0.22 + k * 2.4, shade(color, -0.3), 0.8);
}

/** łuk półksiężyca (ostrze tancerza): środek łuku (x,y), promień r, kąty a0..a1 */
function crescent(c: Ctx, x: number, y: number, r: number, a0: number, a1: number): void {
  c.lineCap = 'round';
  c.strokeStyle = D;
  c.lineWidth = 3;
  c.beginPath();
  c.arc(x, y, r, a0, a1);
  c.stroke();
  c.strokeStyle = '#eef6f8';
  c.lineWidth = 1.8;
  c.beginPath();
  c.arc(x, y, r, a0, a1);
  c.stroke();
  c.lineCap = 'butt';
}

/** koło lekkiego wozu ze szprychami */
function wheel(c: Ctx, x: number, y: number, r: number, pose: Pose): void {
  circle(c, x, y, r, 'rgba(0,0,0,0)', D, 2.6);
  circle(c, x, y, r, 'rgba(0,0,0,0)', WOOD_M, 1.5);
  const a = pose === 'step' ? Math.PI / 6 : 0;
  for (let k = 0; k < 3; k++) {
    const t = a + (k * Math.PI) / 3;
    line(c, x - Math.cos(t) * (r - 0.6), y - Math.sin(t) * (r - 0.6), x + Math.cos(t) * (r - 0.6), y + Math.sin(t) * (r - 0.6), WOOD_L, 0.9);
  }
  circle(c, x, y, 1.1, SILVER, D, 0.5);
}

/** gwiazda o czterech promieniach */
function star(c: Ctx, x: number, y: number, r: number, fill: string, inner = 0.32): void {
  const pts: number[] = [];
  for (let k = 0; k < 8; k++) {
    const a = (k * Math.PI) / 4 - Math.PI / 2;
    const rr = k % 2 ? r * inner : r;
    pts.push(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
  }
  poly(c, pts, fill, D, 0.6);
}

// ------------------------------------------------------------ jednostki

function warden(c: Ctx, color: string, pose: Pose): void {
  footShadow(c, cx, by, 7);
  const lean = pose === 'strike' ? 1.2 : 0;
  cloak(c, cx + lean, by - 16, by - 3, GREYBLUE, pose === 'step' ? 1 : 0);
  elfLegs(c, cx, pose, '#3e4248');
  torso(c, cx + lean, by - 16.5, by - 6.5, 7.4, MAIL);
  rect(c, cx - 1.2 + lean, by - 15.5, 2.4, 9, color);
  rect(c, cx - 3 + lean, by - 8, 6, 1.4, WOOD_D);
  // wysoki srebrny hełm z grzebieniem
  circle(c, cx + lean, by - 18.8, 2.7, SKIN, D);
  poly(c, [cx - 3 + lean, by - 18.6, cx - 2.6 + lean, by - 21.6, cx - 0.4 + lean, by - 24.6, cx + 2.4 + lean, by - 22, cx + 3 + lean, by - 18.6, cx + 1 + lean, by - 19.8], SILVER, D);
  curve(c, cx - 0.4 + lean, by - 24.4, cx - 3.6 + lean, by - 23.6, cx - 5 + lean, by - 19.6, color, 1.3);
  // włócznia z liściastym grotem: w ataku pchnięta naprzód
  if (pose === 'strike') {
    line(c, cx - 1, by - 11, cx + 11.5, by - 14, WOOD_M, 1.4);
    poly(c, [cx + 10.8, by - 15.4, cx + 15.4, by - 14.8, cx + 11.4, by - 12.6], SILVER, D, 0.6);
  } else {
    line(c, cx + 5.5, by - 1, cx + 5.5, by - 20.5, WOOD_M, 1.4);
    poly(c, [cx + 4.3, by - 20.5, cx + 5.5, by - 25, cx + 6.7, by - 20.5], SILVER, D, 0.6);
  }
  // wysoka tarcza-liść w barwie właściciela
  leafShield(c, cx - 4.2 + lean * 0.6, by - 10.4, 11, 16.4, color);
}

function slinger(c: Ctx, color: string, pose: Pose): void {
  footShadow(c, cx, by, 6);
  cloak(c, cx, by - 15.5, by - 3.5, MOSS, pose === 'step' ? 1 : 0);
  // kołczan na plecach
  poly(c, [cx - 5.6, by - 18, cx - 3.6, by - 18.6, cx - 1.6, by - 9, cx - 3.4, by - 8.6], WOOD_D, D, 0.7);
  for (const k of [0, 1.4]) poly(c, [cx - 5.4 + k, by - 18.4, cx - 4.4 + k, by - 21, cx - 3.6 + k, by - 18.6], CLOTH_L, D, 0.5);
  elfLegs(c, cx, pose, '#4a4436');
  torso(c, cx, by - 15.5, by - 6.5, 6.6, '#6f7a5a');
  rect(c, cx - 2.6, by - 8, 5.2, 1.3, WOOD_D);
  // pelerynka właściciela na barkach
  poly(c, [cx - 3.8, by - 15.8, cx + 3.8, by - 15.8, cx + 3.2, by - 12.6, cx, by - 11.4, cx - 3.2, by - 12.6], color, D, 0.8);
  head(c, cx, by - 18.4, HAIR_L);
  if (pose === 'strike') {
    // pełne naciągnięcie: łuk przed sobą, cięciwa przy piersi, strzała w prawo
    const bx = cx + 9;
    c.strokeStyle = D;
    c.lineWidth = 2.6;
    c.beginPath();
    c.moveTo(bx - 2.5, by - 24);
    c.quadraticCurveTo(bx + 3, by - 14, bx - 2.5, by - 4);
    c.stroke();
    c.strokeStyle = WOOD_M;
    c.lineWidth = 1.5;
    c.stroke();
    line(c, bx - 2.5, by - 24, cx + 0.5, by - 14, LIGHT_W, 0.8);
    line(c, cx + 0.5, by - 14, bx - 2.5, by - 4, LIGHT_W, 0.8);
    line(c, cx + 2, by - 13.6, bx + 0.6, by - 14, SKIN, 1.5);
    line(c, cx - 0.5, by - 14, cx + 13.5, by - 14, WOOD_L, 1.1);
    poly(c, [cx + 13, by - 15.3, cx + 15.6, by - 14, cx + 13, by - 12.7], SILVER, D, 0.5);
    poly(c, [cx - 1, by - 15.2, cx + 1.4, by - 14, cx - 1, by - 12.8], color);
  } else {
    // długi łuk wyższy od łucznika, trzymany pionowo
    const bx = cx + 5.6;
    c.strokeStyle = D;
    c.lineWidth = 2.6;
    c.beginPath();
    c.moveTo(bx, by - 24.5);
    c.quadraticCurveTo(bx + 5, by - 13, bx, by - 1.5);
    c.stroke();
    c.strokeStyle = WOOD_M;
    c.lineWidth = 1.5;
    c.stroke();
    line(c, bx, by - 24.5, bx, by - 1.5, LIGHT_W, 0.7);
    line(c, cx + 2.4, by - 13, bx + 2.2, by - 12.6, SKIN, 1.4);
  }
}

function scout(c: Ctx, color: string, pose: Pose): void {
  footShadow(c, cx, by, 6);
  const lean = pose === 'step' ? 1.2 : pose === 'strike' ? 1 : 0.4;
  // ciemnozielony płaszcz rozwiany daleko do tyłu
  poly(c, [cx - 2 + lean, by - 15.5, cx + 1 + lean, by - 15.5, cx - 1, by - 6, cx - 8 - (pose === 'step' ? 1.6 : 0), by - 7.6, cx - 6.4, by - 11], '#3d5236', D);
  poly(c, [cx - 2 + lean, by - 15.5, cx - 0.6 + lean, by - 15.5, cx - 6.4, by - 9, cx - 6.4, by - 11], '#56704a');
  legs(c, cx, by, pose, '#3a3a30', pose === 'step' ? 2.8 : 1.8, 6.6, 1.9);
  torso(c, cx + lean * 0.6, by - 15, by - 6.2, 5.8, '#4c6440');
  // szarfa właściciela przez pierś
  line(c, cx - 2.4 + lean * 0.6, by - 14.6, cx + 2.4 + lean * 0.6, by - 8.4, color, 2);
  // kucyk jasnych włosów rozwiany w biegu
  curve(c, cx - 1.6 + lean, by - 19, cx - 5, by - 19.6, cx - 7.4, by - 16.6 - (pose === 'step' ? 1 : 0), HAIR_L, 1.8);
  head(c, cx + lean, by - 18, HAIR_L, false);
  if (pose === 'strike') {
    line(c, cx + 2 + lean, by - 12, cx + 6.6, by - 13.4, SKIN, 1.3);
    line(c, cx + 6.4, by - 13.6, cx + 12.6, by - 16.6, '#eef4f4', 1.5);
    c.strokeStyle = 'rgba(232,246,248,0.6)';
    c.lineWidth = 1;
    c.beginPath();
    c.arc(cx + 6, by - 12, 7.4, -1.1, 0.3);
    c.stroke();
  } else {
    line(c, cx + 2 + lean, by - 12, cx + 4.6, by - 9.4, SKIN, 1.3);
    line(c, cx + 4.6, by - 9.6, cx + 8.4, by - 6, '#eef4f4', 1.5);
  }
}

function herbalist(c: Ctx, color: string, pose: Pose): void {
  const up = pose === 'strike' ? 1.4 : 0;
  const fx = cx + 6 + (pose === 'strike' ? 0.6 : 0);
  const fy = by - 20.6 - up;
  if (pose === 'strike') {
    oval(c, fx - 1, fy + 2, 9, 5.4, 'rgba(220,246,206,0.22)');
    oval(c, fx, fy + 0.6, 5.4, 4, 'rgba(220,246,206,0.34)');
  } else circle(c, fx, fy, 4.2, 'rgba(220,246,206,0.3)');
  footShadow(c, cx, by, 6);
  legs(c, cx, by, pose, '#5a5a4c', 1.2, 3.6, 1.8);
  head(c, cx, by - 18.6, HAIR_L);
  // jasna, długa szata
  poly(c, [cx - 5, by - 1.6, cx - 3.4, by - 16, cx + 3.4, by - 16, cx + 5, by - 1.6], '#e2ddcb', D);
  poly(c, [cx - 5, by - 1.6, cx - 3.4, by - 16, cx - 1.6, by - 16, cx - 2.6, by - 1.6], '#f4f1e6');
  poly(c, [cx + 2, by - 16, cx + 3.4, by - 16, cx + 5, by - 1.6, cx + 3, by - 1.6], '#c8c2ae');
  rect(c, cx - 4, by - 10, 8, 1.8, color);
  line(c, cx - 4.6, by - 3, cx + 4.6, by - 3, color, 1.2);
  circle(c, cx, by - 18.6, 2.7, SKIN, D);
  poly(c, [cx - 2.9, by - 18.8, cx - 2.4, by - 21, cx, by - 21.8, cx + 2.4, by - 21, cx + 2.9, by - 19.4, cx + 0.6, by - 20.2, cx - 1.6, by - 19.6], HAIR_L, D, 0.7);
  // torba z ziołami
  rect(c, cx - 6.4, by - 9.4, 3.4, 4, WOOD_M, D, 0.6);
  circle(c, cx - 4.8, by - 10, 1.2, LEAF);
  // laska ze świecącym kwiatem
  line(c, cx + 5.6, by - 1, fx, fy + 1.6, WOOD_D, 1.4);
  line(c, cx + 3, by - 12 - up * 0.6, cx + 5.8, by - 12.6 - up * 0.8, SKIN, 1.3);
  for (let k = 0; k < 5; k++) {
    const a = (k * Math.PI * 2) / 5 - Math.PI / 2;
    circle(c, fx + Math.cos(a) * 1.7, fy + Math.sin(a) * 1.7, 1.25, LIGHT, D, 0.4);
  }
  circle(c, fx, fy, 1.1, '#fffbd8');
  if (pose === 'strike') {
    // druga dłoń uniesiona, iskry uzdrowienia
    line(c, cx - 2.4, by - 13, cx - 6, by - 18, SKIN, 1.3);
    for (const [x, y] of [[-7.4, -19.6], [11, -16.4], [1.6, -22.6], [-3.4, -12.6]]) star(c, cx + x, by + y, 1.6, '#f4ffe6', 0.4);
  }
}

function rider(c: Ctx, color: string, pose: Pose): void {
  footShadow(c, cx, by, 11);
  // biały jeleń: smukłe nogi w kłusie przy kroku
  const s = pose === 'step' ? 1.8 : 0;
  for (const [lx, d] of [[-8, -s], [-5, s], [3, -s], [6, s]] as const) {
    line(c, cx + lx, by - 8, cx + lx + d, by - 0.6, D, 2.2, 'butt');
    line(c, cx + lx, by - 8, cx + lx + d, by - 0.6, lx < 0 ? '#cfc8b8' : '#ddd7c8', 1.3, 'butt');
  }
  poly(c, [cx - 10.6, by - 9.6, cx - 11.6, by - 12, cx - 9.4, by - 11.4], '#f4f1ea', D, 0.6);
  oval(c, cx - 2, by - 10.6, 9.4, 3.8, '#e8e4da', D);
  oval(c, cx - 4.4, by - 11.8, 5, 1.8, '#f7f5ef');
  oval(c, cx + 1, by - 9, 5.6, 1.6, '#c9c3b5');
  // szyja i głowa
  poly(c, [cx + 4.6, by - 11.6, cx + 7.4, by - 17, cx + 10, by - 16.2, cx + 8, by - 10.4], '#e8e4da', D);
  poly(c, [cx + 7.2, by - 18, cx + 11.4, by - 17.8, cx + 13.8, by - 15.2, cx + 12.6, by - 14.2, cx + 9, by - 15], '#efebe2', D);
  circle(c, cx + 13.4, by - 15, 0.8, '#3a3236');
  // wysokie, rozgałęzione poroże
  const antler = (x0: number, dir: number) => {
    for (const [w, col] of [[2.4, D], [1.3, '#d8c9a2']] as const) {
      c.strokeStyle = col;
      c.lineWidth = w;
      c.lineCap = 'round';
      c.beginPath();
      c.moveTo(x0, by - 18);
      c.quadraticCurveTo(x0 + dir * 3, by - 21, x0 + dir * 1.4, by - 24.4);
      c.moveTo(x0 + dir * 1.9, by - 20.6);
      c.lineTo(x0 + dir * 4.6, by - 22);
      c.moveTo(x0 + dir * 2.2, by - 23);
      c.lineTo(x0 + dir * 4.4, by - 24);
      c.stroke();
      c.lineCap = 'butt';
    }
  };
  antler(cx + 8.6, -1);
  antler(cx + 10.2, 1);
  // czaprak właściciela
  poly(c, [cx - 6, by - 13.6, cx + 2, by - 13.6, cx + 2.6, by - 9.4, cx - 6.6, by - 9.4], color, D, 0.7);
  line(c, cx - 6, by - 10, cx + 2.4, by - 10, SILVER, 0.9);
  // jeździec w szaroniebieskim płaszczu
  poly(c, [cx - 3, by - 19.6, cx + 0.6, by - 19.6, cx - 1, by - 12.4, cx - 7.4, by - 12.6], GREYBLUE, D);
  torso(c, cx - 1.2, by - 19.6, by - 13, 5.4, MAIL);
  circle(c, cx - 1, by - 21.6, 2.5, SKIN, D);
  poly(c, [cx - 3.6, by - 21.6, cx - 2.6, by - 24, cx - 0.6, by - 25.4, cx + 1.6, by - 23.2, cx + 1.8, by - 21.6], SILVER, D);
  // lanca z proporcem właściciela
  if (pose === 'strike') {
    line(c, cx - 6, by - 16.6, cx + 14.4, by - 15.4, WOOD_L, 1.3);
    poly(c, [cx + 13.6, by - 16.4, cx + 15.8, by - 15.4, cx + 13.6, by - 14.4], SILVER, D, 0.5);
    poly(c, [cx + 8, by - 15.8, cx + 11.6, by - 15.6, cx + 8, by - 13.2], color, D, 0.5);
  } else {
    line(c, cx - 5.4, by - 12, cx + 2.4, by - 25, WOOD_L, 1.3);
    poly(c, [cx + 1.6, by - 24.6, cx + 2.8, by - 25.8, cx + 3, by - 23.8], SILVER, D, 0.5);
    poly(c, [cx + 1.4, by - 23.2, cx + 5.8, by - 21.4, cx + 0.6, by - 21.4], color, D, 0.5);
  }
}

function mistwalker(c: Ctx, color: string, pose: Pose): void {
  // płaszcz rozwiewa się w mgłę wokół stóp
  oval(c, cx - 1, by - 2, 10.6, 3.2, 'rgba(200,228,236,0.5)');
  for (const [x, y, r] of [[-8.6, -5, 1.9], [-10.4, -8.6, 1.4], [-6.4, -2.4, 2.2], [7.6, -3, 1.6]] as const) circle(c, cx + x, by + y, r, 'rgba(224,240,245,0.62)');
  legs(c, cx, by, pose, '#6e8690', 1.8, 6, 1.9);
  poly(c, [cx - 2.4, by - 17, cx + 2.6, by - 17, cx + 3, by - 6, cx - 3, by - 3, cx - 6.4, by - 5.4, cx - 7.6, by - 9], '#b9ccd2', D);
  poly(c, [cx - 2.4, by - 17, cx - 1, by - 17, cx - 5, by - 8, cx - 7.6, by - 9], '#dae7ea');
  torso(c, cx, by - 17, by - 7, 6.4, '#8fa6b0');
  rect(c, cx - 2.8, by - 11, 5.6, 1.8, color);
  poly(c, [cx + 1, by - 11, cx + 2.6, by - 11, cx + 3.6, by - 6.4, cx + 2, by - 7], color, D, 0.5);
  head(c, cx, by - 19.6, '#dfe8ea');
  // pasek osłony na twarzy
  rect(c, cx - 2.4, by - 19.4, 4.8, 1.3, '#6e8690');
  if (pose === 'strike') {
    // obrót w tańcu: jedno ostrze nad głową, drugie w pchnięciu, smuga cięcia
    c.strokeStyle = 'rgba(232,246,250,0.6)';
    c.lineWidth = 1.2;
    c.beginPath();
    c.arc(cx, by - 13, 11, -2.4, 0.4);
    c.stroke();
    line(c, cx - 2.6, by - 15, cx - 6.4, by - 20, '#d4e2e6', 1.3);
    crescent(c, cx - 4.6, by - 21.6, 3.6, Math.PI * 0.75, Math.PI * 1.95);
    line(c, cx + 2.6, by - 14, cx + 8, by - 13, '#d4e2e6', 1.3);
    crescent(c, cx + 10.4, by - 13.4, 3.8, -Math.PI * 0.85, Math.PI * 0.35);
  } else {
    line(c, cx - 2.6, by - 14.6, cx - 5, by - 10.6, '#d4e2e6', 1.3);
    crescent(c, cx - 6.2, by - 10, 3.6, Math.PI * 0.45, Math.PI * 1.55);
    line(c, cx + 2.6, by - 14.6, cx + 5, by - 10.6, '#d4e2e6', 1.3);
    crescent(c, cx + 6.2, by - 10, 3.6, -Math.PI * 0.55, Math.PI * 0.55);
  }
}

function settlers(c: Ctx, color: string, pose: Pose): void {
  footShadow(c, cx, by, 11);
  // lekki wóz pod jasnym płótnem, sadzonki wystają z tyłu
  for (const [x, h] of [[-10.4, 9], [-7.6, 7]] as const) {
    line(c, cx + x, by - 9, cx + x, by - 9 - h * 0.5, WOOD_D, 1.1);
    oval(c, cx + x, by - 9 - h * 0.62, 2.3, 2.6, LEAF, D, 0, Math.PI * 2, 0.6);
    oval(c, cx + x - 0.6, by - 9.6 - h * 0.66, 1, 1, '#a9c48c');
  }
  rect(c, cx - 11, by - 9, 15, 3.4, WOOD, D, 0.8);
  rect(c, cx - 1, by - 9, 5, 3.4, shade(WOOD, -0.16));
  c.beginPath();
  c.moveTo(cx - 9, by - 9);
  c.quadraticCurveTo(cx - 8.6, by - 16, cx - 3, by - 16.2);
  c.quadraticCurveTo(cx + 2.6, by - 16, cx + 3, by - 9);
  c.closePath();
  c.fillStyle = CLOTH_L;
  c.fill();
  c.strokeStyle = D;
  c.lineWidth = 0.9;
  c.stroke();
  for (const x of [-6, -1.2]) curve(c, cx + x, by - 9, cx + x - 0.2, by - 15, cx + x + 0.6, by - 15.4, CLOTH, 1);
  line(c, cx + 4, by - 7, cx + 8.2, by - 8.6, WOOD_M, 1.2);
  wheel(c, cx - 7.6, by - 3.4, 3.2, pose);
  wheel(c, cx + 0.6, by - 3.4, 3.2, pose);
  // proporzec nowej osady
  line(c, cx - 2.6, by - 15.8, cx - 2.6, by - 24.6, WOOD_D, 1.2);
  poly(c, [cx - 2.4, by - 24.6, cx + 4.6, by - 23.2, cx - 2.4, by - 20.6], color, D, 0.7);
  // wędrowiec prowadzi wóz
  cloak(c, cx + 10, by - 13.4, by - 3, MOSS, pose === 'step' ? 0.8 : 0);
  legs(c, cx + 10, by, pose, '#4a4436', 1.4, 5.6, 1.8);
  torso(c, cx + 10, by - 13.4, by - 5.4, 5, '#7c7a5e');
  line(c, cx + 8.4, by - 10.4, cx + 7.8, by - 8.4, SKIN, 1.2);
  head(c, cx + 10, by - 16, HAIR_D);
  rect(c, cx + 8, by - 9.6, 4, 1.2, color);
}

function ram(c: Ctx, color: string, pose: Pose): void {
  c.fillStyle = 'rgba(0,0,0,0.25)';
  c.beginPath();
  c.ellipse(cx, by, 13, 2.5, 0, 0, Math.PI * 2);
  c.fill();
  const push = pose === 'strike' ? 2.4 : 0;
  // żywiczny pień z bursztynowym czołem
  rect(c, cx - 10 + push, by - 12.4, 21, 4.4, '#8a6236', D);
  rect(c, cx - 10 + push, by - 12.4, 21, 1.4, '#a8784a');
  for (const x of [-4, 3]) line(c, cx + x + push, by - 12, cx + x + 1 + push, by - 8.4, '#6a4a2a', 1);
  oval(c, cx + 11 + push, by - 10.2, 2.4, 2.6, '#d9a24a', D);
  oval(c, cx + 10.6 + push, by - 10.8, 1, 1.2, '#f2d08a');
  circle(c, cx + 2 + push, by - 7.4, 0.9, '#d9a24a');
  // daszek z kory i liści na łukowych żebrach
  for (const x of [-11, 3]) line(c, cx + x, by - 5, cx + x + 1.4, by - 15, WOOD_D, 1.5);
  c.beginPath();
  c.moveTo(cx - 14, by - 13);
  c.quadraticCurveTo(cx - 12, by - 21, cx - 3.6, by - 21.4);
  c.quadraticCurveTo(cx + 4.6, by - 21, cx + 7, by - 13);
  c.closePath();
  c.fillStyle = '#6e5a46';
  c.fill();
  c.strokeStyle = D;
  c.lineWidth = 1;
  c.stroke();
  for (const x of [-9, -4, 1]) curve(c, cx + x, by - 13.4, cx + x + 0.4, by - 18, cx + x + 1.6, by - 20, '#8a745c', 1.1);
  for (const [x, y, col] of [[-10, -19.6, LEAF], [-5.6, -21.6, LEAF_D], [-0.6, -21, LEAF], [3.6, -18.6, LEAF_D], [-3, -19, '#a9c48c']] as const) oval(c, cx + x, by + y, 2.6, 1.8, col, D, 0, Math.PI * 2, 0.6);
  rect(c, cx - 13.4, by - 14.4, 20, 1.8, color, D, 0.5);
  wheel(c, cx - 8, by - 3.6, 3.4, pose);
  wheel(c, cx + 3.4, by - 3.6, 3.4, pose);
}

function horn(c: Ctx, color: string, pose: Pose): void {
  footShadow(c, cx, by, 12);
  // smukły wóz
  rect(c, cx - 12, by - 8.6, 18, 2.6, WOOD, D, 0.8);
  poly(c, [cx - 11, by - 8.4, cx - 4, by - 8.4, cx - 5, by - 4.6, cx - 10.4, by - 4.6], color, D, 0.7);
  line(c, cx + 6, by - 7.4, cx + 10, by - 8.4, WOOD_M, 1.2);
  wheel(c, cx - 8.4, by - 3.6, 3.4, pose);
  wheel(c, cx + 3, by - 3.6, 3.4, pose);
  // wielka harfa: pudło rezonansowe po skosie, wygięta szyja i pionowa kolumna z przodu
  const bez = (t: number, a: number, b: number, c2: number, d: number) => (1 - t) ** 3 * a + 3 * (1 - t) ** 2 * t * b + 3 * (1 - t) * t * t * c2 + t ** 3 * d;
  const nx = [cx - 8, cx - 4, cx + 1, cx + 7];
  const ny = [by - 20.4, by - 25, by - 18.6, by - 23.4];
  for (const t of [0.16, 0.3, 0.44, 0.58, 0.72, 0.85]) {
    const x = bez(t, nx[0], nx[1], nx[2], nx[3]);
    const y = bez(t, ny[0], ny[1], ny[2], ny[3]);
    const ysb = by - 9 - (cx + 4 - x) * 0.95;
    line(c, x, y + 0.6, x, Math.min(ysb, by - 9), pose === 'strike' && t > 0.4 && t < 0.75 ? CYAN_L : '#f0f2ea', 1.1);
  }
  const stroke = (w: number, s2: string, draw: () => void) => {
    c.strokeStyle = s2;
    c.lineWidth = w;
    c.lineCap = 'round';
    c.beginPath();
    draw();
    c.stroke();
    c.lineCap = 'butt';
  };
  const neck = () => {
    c.moveTo(nx[0], ny[0]);
    c.bezierCurveTo(nx[1], ny[1], nx[2], ny[2], nx[3], ny[3]);
  };
  const box = () => {
    c.moveTo(cx + 4, by - 9);
    c.lineTo(cx - 8, by - 20.4);
  };
  const column = () => {
    c.moveTo(cx + 6.4, by - 9);
    c.lineTo(cx + 7, by - 23.4);
  };
  stroke(5, D, box);
  stroke(3.6, WOOD_M, box);
  stroke(1.2, WOOD_L, () => { c.moveTo(cx + 2.6, by - 9.6); c.lineTo(cx - 7.6, by - 19.8); });
  stroke(3.2, D, neck);
  stroke(1.9, WOOD_L, neck);
  stroke(3, D, column);
  stroke(1.7, SILVER, column);
  circle(c, cx + 7, by - 23.6, 1.4, SILVER, D, 0.6);
  poly(c, [cx + 7.4, by - 22.4, cx + 10.6, by - 21.2, cx + 10, by - 17.8, cx + 7.6, by - 19.4], color, D, 0.6);
  if (pose === 'strike') {
    c.strokeStyle = '#d6f6ff';
    c.lineWidth = 1.6;
    for (const r of [6, 9.2, 12.2]) {
      c.beginPath();
      c.arc(cx + 2, by - 16, r, -0.75, 0.75);
      c.stroke();
    }
  }
}

function lanternkeeper(c: Ctx, color: string, pose: Pose): void {
  // w ataku gwiezdna latarnia wędruje wyżej i świeci szerzej (sam blask, aura działa tak samo)
  const lx = cx + 7.2;
  const ly = pose === 'strike' ? by - 22 : by - 20.6;
  c.fillStyle = 'rgba(220,236,255,0.3)';
  c.beginPath();
  c.ellipse(lx, ly + 0.8, pose === 'strike' ? 7.4 : 5.4, pose === 'strike' ? 4.2 : 4.6, 0, 0, Math.PI * 2);
  c.fill();
  footShadow(c, cx, by - 0.5, 8);
  legs(c, cx, by, pose, '#3e3c48', 1.4, 3, 1.8);
  // długi płaszcz barwy osady opadający do ziemi
  poly(c, [cx - 6, by - 1.4, cx - 3.8, by - 16, cx, by - 17.6, cx + 3.8, by - 16, cx + 5.6, by - 1.4], color, D);
  poly(c, [cx - 6, by - 1.4, cx - 3.8, by - 16, cx - 1.6, by - 17, cx - 2.6, by - 1.4], 'rgba(255,255,255,0.22)');
  poly(c, [cx - 1.6, by - 15.6, cx + 1.6, by - 15.6, cx + 1.2, by - 2, cx - 1.2, by - 2], '#d9dde0');
  rect(c, cx - 4.6, by - 9, 9.2, 1.4, SILVER);
  circle(c, cx, by - 15, 1.1, '#dfeaff', D, 0.4);
  // długie srebrnojasne włosy i srebrny diadem
  poly(c, [cx - 3, by - 19.6, cx + 2.6, by - 21, cx + 2.2, by - 15, cx - 0.6, by - 12, cx - 3.8, by - 13.6], '#e8e2c6', D, 0.8);
  for (const s of [-1, 1]) poly(c, [cx + s * 2.2, by - 18.2, cx + s * 4.8, by - 21.2, cx + s * 2.6, by - 19.8], SKIN, D, 0.6);
  circle(c, cx, by - 18.8, 2.7, SKIN, D);
  poly(c, [cx - 2.9, by - 18.6, cx - 2.4, by - 21, cx, by - 21.8, cx + 2.4, by - 21, cx + 2.9, by - 19.4, cx + 0.6, by - 20.2, cx - 1.6, by - 19.6], '#e8e2c6', D, 0.7);
  line(c, cx - 2.6, by - 20.4, cx + 2.6, by - 20.4, SILVER, 1.1);
  circle(c, cx, by - 20.8, 0.8, '#dfeaff');
  // długa laska z gwiezdną latarnią
  line(c, cx + 6, by - 1, lx, ly + 2, WOOD_D, 1.5);
  line(c, cx + 3.4, by - 12, cx + 6.2, by - 12.6, SKIN, 1.3);
  star(c, lx, ly, pose === 'strike' ? 3.6 : 3.2, '#eef6ff');
  circle(c, lx, ly, 1.3, '#ffffff');
}

const UNITS: Record<string, (c: Ctx, color: string, pose: Pose) => void> = { warden, slinger, scout, herbalist, mistwalker, settlers, ram, rider, horn, lanternkeeper };

export function unit(c: Ctx, type: string, color: string, pose: Pose): void {
  (UNITS[type] ?? warden)(c, color, pose);
}

// ------------------------------------------------------------ portret i pocisk

export function portrait(c: Ctx, color: string): void {
  // Strażniczka Blednącej Gwiazdy: długie jasne włosy, spiczaste uszy, diadem i gwiezdna latarnia
  const g = c.createRadialGradient(50, 15, 1, 50, 15, 13);
  g.addColorStop(0, 'rgba(226,240,255,0.85)');
  g.addColorStop(1, 'rgba(226,240,255,0)');
  c.fillStyle = g;
  c.fillRect(36, 2, 26, 26);
  // włosy za głową
  poly(c, [17, 30, 19, 12, 31, 6, 42, 11, 45, 30, 46, 52, 38, 56, 24, 56, 15, 52], '#d8cfa8', D, 1.4);
  // płaszcz właściciela i szata
  poly(c, [6, 64, 9, 50, 20, 43, 44, 43, 54, 50, 57, 64], color, D, 1.5);
  poly(c, [6, 64, 9, 50, 20, 43, 24, 43, 15, 64], shade(color, 0.25));
  poly(c, [23, 43, 41, 43, 37, 64, 27, 64], GREYBLUE, D);
  poly(c, [27, 43, 37, 43, 34, 54, 30, 54], '#c8d0d4');
  circle(c, 22, 47, 2.2, SILVER, D);
  circle(c, 42, 47, 2.2, SILVER, D);
  // szyja i twarz
  rect(c, 28, 34, 7, 10, shade(SKIN, -0.08));
  for (const s of [-1, 1]) poly(c, [31.5 + s * 7.4, 27, 31.5 + s * 16, 17.6, 31.5 + s * 8.6, 23.4], SKIN, D, 1.1);
  oval(c, 31.5, 25.5, 8.4, 10.6, SKIN, D);
  oval(c, 28.6, 25, 3, 8.4, shade(SKIN, 0.2));
  // pasma włosów na czole i po bokach
  poly(c, [22.4, 25, 23, 16, 31.5, 13, 40.4, 16, 41, 25, 38.4, 18.4, 31.5, 17, 25, 18.6], '#e6ddb6', D, 1);
  poly(c, [22.6, 24, 24.6, 26, 23.6, 40, 20.6, 46, 19.4, 34], '#e6ddb6', D, 1);
  poly(c, [40.4, 24, 38.6, 26, 39.4, 40, 42.6, 46, 43.6, 34], '#d8cfa8', D, 1);
  // diadem z gwiazdką
  line(c, 23.6, 19.4, 39.4, 19.4, SILVER, 1.6);
  star(c, 31.5, 18.6, 2.6, '#eef6ff', 0.4);
  // oczy, brwi, usta
  for (const x of [27.6, 35.4]) {
    poly(c, [x - 2, 25.4, x, 24.2, x + 2, 25.4, x, 26.4], '#33404a');
    line(c, x - 2.2, 22.6, x + 1.8, 22.2, '#b39f78', 1);
  }
  line(c, 31.4, 26.4, 30.8, 30, '#d3b394', 1);
  line(c, 29.6, 32.4, 33.6, 32.4, '#b9837a', 1.2);
  // długa laska i gwiezdna latarnia
  line(c, 56, 64, 51, 21, WOOD_D, 3);
  line(c, 55.6, 64, 50.6, 21, WOOD_M, 1.4);
  poly(c, [47, 20, 55, 20, 54, 23, 48, 23], SILVER, D);
  star(c, 51, 14, 6.6, '#eef6ff', 0.34);
  circle(c, 51, 14, 2.4, '#ffffff');
}

export function projectile(c: Ctx, color: string): void {
  // strzała z liściastym grotem i lotkami w barwie właściciela
  line(c, 2, 4, 12.5, 4, WOOD, 1.2, 'butt');
  poly(c, [11.6, 2.4, 15.4, 4, 11.6, 5.6, 12.4, 4], SILVER, D, 0.6);
  poly(c, [1, 2, 4.6, 3.6, 2.6, 4], color);
  poly(c, [1, 6, 4.6, 4.4, 2.6, 4], shade(color, -0.25));
  line(c, 6, 4, 9, 4, 'rgba(255,255,255,0.35)', 0.6);
}
