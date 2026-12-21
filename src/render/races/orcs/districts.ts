// Orkowie: centra dzielnic (młyn, dzwonnica-gong, tartak z kieratem, kuźnia-zbrojownia) i Serce Ciszy.
// Płótno 48×48, środek podstawy (24,38).
import { circle, line, oval, poly, rect, shade, type Ctx } from '../types';
import { door, fireBasket, flagPole, glowWindow, hall, hipRoof, K, logEnd, logWall, post, roundShield, smoke, stoneBase } from './kit';

const D = K.dark;
const cx = 24;
const by = 38;

/** Młyn: przysadzista wieża z bali na kamieniu, jasne skrzydła z rozpiętych skór i worki ziarna */
export function mill(c: Ctx, color: string): void {
  stoneBase(c, 14, 32, 34, 38);
  logWall(c, 16, 20, 32, 32);
  hipRoof(c, 12, 36, 20, 12, 8, K.thatch, { kind: 'thatch' });
  door(c, 25, 38, 6, 8, color);
  glowWindow(c, 18, 24);
  oval(c, 39, 34, 3, 3.6, '#c8b07e', D);
  oval(c, 43, 35, 2.6, 3, '#b49c6c', D);
  // skrzydła: drągi z bali i jasne skóry rozpięte na ramach
  const hx = 24;
  const hy = 16;
  for (let i = 0; i < 4; i++) {
    const a = Math.PI / 4 + (i * Math.PI) / 2 + 0.12;
    c.save();
    c.translate(hx, hy);
    c.rotate(a);
    line(c, 1, 0, 15, 0, K.logD, 2.2);
    rect(c, 4, 1, 10, 4.4, '#dcc6a0', D, 0.8);
    rect(c, 4.4, 1.4, 9.2, 1.4, '#efe0c2');
    line(c, 9, 1.2, 9, 5, K.hideD, 1);
    c.restore();
  }
  circle(c, hx, hy, 2.6, color, D);
  circle(c, hx, hy, 1, K.ironL);
}

/** Dzwonnica Mgły: wielki żelazny gong między dwoma słupami pod daszkiem ze skór */
export function bellhouse(c: Ctx, color: string): void {
  for (const s of [-1, 1]) {
    stoneBase(c, cx + s * 12 - 3.6, by - 5, cx + s * 12 + 3.6, by - 1.4);
    post(c, cx + s * 12, by - 4.6, by - 29, 3.6, s < 0 ? K.logM : K.log);
  }
  rect(c, cx - 16, by - 31.4, 32, 3.2, K.logM, D, 0.8);
  rect(c, cx - 15.6, by - 31, 31.2, 1.1, K.logL);
  logEnd(c, cx - 16, by - 29.8, 1.8, true);
  logEnd(c, cx + 16, by - 29.8, 1.8, false);
  poly(c, [cx - 16.6, by - 31.4, cx - 10.6, by - 36, cx + 10.6, by - 36, cx + 16.6, by - 31.4], K.hide, D);
  poly(c, [cx - 16.6, by - 31.4, cx - 10.6, by - 36, cx - 6.6, by - 36, cx - 11, by - 31.4], K.hideL);
  // wstęgi właściciela na końcach belki
  for (const s of [-1, 1]) poly(c, [cx + s * 14.8 - 1.4, by - 28.4, cx + s * 14.8 + 1.4, by - 28.4, cx + s * 14.8 + 1.2, by - 19.6, cx + s * 14.8, by - 21.2, cx + s * 14.8 - 1.2, by - 19.6], color, D, 0.6);
  // łańcuchy i gong
  line(c, cx - 4, by - 28.2, cx - 3, by - 24.6, K.ironM, 1.3);
  line(c, cx + 4, by - 28.2, cx + 3, by - 24.6, K.ironM, 1.3);
  circle(c, cx, by - 16.4, 9, K.iron, D, 1.2);
  circle(c, cx + 0.6, by - 15.8, 7.2, '#5a5f66');
  c.strokeStyle = K.ironL;
  c.lineWidth = 1.5;
  c.beginPath();
  c.arc(cx, by - 16.4, 7.8, Math.PI * 1.02, Math.PI * 1.55);
  c.stroke();
  circle(c, cx, by - 16.4, 3.2, K.ironM, D, 0.8);
  circle(c, cx - 0.8, by - 17.2, 1.2, K.ironL);
  // pałka gongu oparta o słup
  line(c, cx + 7.4, by - 1.4, cx + 9.4, by - 9.6, K.logL, 1.5);
  oval(c, cx + 9.6, by - 10.6, 2, 1.7, K.hideM, D, 0, Math.PI * 2, 0.7);
  // kręgi dźwięku, które odpychają mgłę
  c.strokeStyle = 'rgba(160,230,245,0.8)';
  c.lineWidth = 1.5;
  for (const r of [12.4, 16.4]) {
    c.beginPath();
    c.arc(cx, by - 16.4, r, -0.42, 0.42);
    c.stroke();
    c.beginPath();
    c.arc(cx, by - 16.4, r, Math.PI - 0.42, Math.PI + 0.42);
    c.stroke();
  }
}

/** Tartak: kierat (wielkie koło deptakowe) napędza piłę ramową pod wiatą, obok stos desek */
export function sawmill(c: Ctx, color: string): void {
  const wx = cx - 10;
  const wy = by - 14;
  const R = 10;
  line(c, wx - 5.4, by - 1.6, wx, wy, K.logD, 2.2);
  line(c, wx + 5.4, by - 1.6, wx, wy, K.logD, 2.2);
  c.strokeStyle = D;
  c.lineWidth = 3.8;
  c.beginPath();
  c.arc(wx, wy, R, 0, Math.PI * 2);
  c.stroke();
  c.strokeStyle = K.logM;
  c.lineWidth = 2.6;
  c.beginPath();
  c.arc(wx, wy, R, 0, Math.PI * 2);
  c.stroke();
  c.strokeStyle = K.logL;
  c.lineWidth = 1.2;
  c.beginPath();
  c.arc(wx, wy, R + 0.4, Math.PI * 0.95, Math.PI * 1.6);
  c.stroke();
  for (let k = 0; k < 6; k++) {
    const a = (k * Math.PI) / 3 + 0.3;
    line(c, wx, wy, wx + Math.cos(a) * (R - 1), wy + Math.sin(a) * (R - 1), K.log, 1.5);
  }
  for (let k = 0; k < 12; k++) {
    const a = (k * Math.PI) / 6;
    line(c, wx + Math.cos(a) * (R - 1.6), wy + Math.sin(a) * (R - 1.6), wx + Math.cos(a) * (R + 1), wy + Math.sin(a) * (R + 1), K.logEndD, 1.2);
  }
  circle(c, wx, wy, 2.2, K.iron, D, 0.8);
  circle(c, wx, wy, 1, color);
  // wiata nad piłą
  post(c, cx + 3, by - 1.6, by - 19.6, 2, K.log);
  post(c, cx + 19.6, by - 1.6, by - 19.6, 2, K.log);
  // bal na kozłach i piła ramowa
  for (const x of [5, 16]) {
    line(c, cx + x - 2, by - 1.6, cx + x, by - 7, K.logD, 1.4);
    line(c, cx + x + 2, by - 1.6, cx + x, by - 7, K.logD, 1.4);
  }
  line(c, cx + 3.4, by - 9, cx + 19.6, by - 9, D, 5.6, 'butt');
  line(c, cx + 3.4, by - 9, cx + 19.6, by - 9, K.log, 4.4, 'butt');
  line(c, cx + 3.4, by - 10.4, cx + 19.6, by - 10.4, K.logL, 1.2, 'butt');
  logEnd(c, cx + 3.4, by - 9, 2.3, true);
  rect(c, cx + 9.4, by - 18.4, 7.4, 1.6, K.logL, D, 0.6);
  line(c, cx + 10, by - 18, cx + 10, by - 4.4, K.logL, 1.3);
  line(c, cx + 16.2, by - 18, cx + 16.2, by - 4.4, K.logL, 1.3);
  line(c, cx + 13.1, by - 17, cx + 13.1, by - 4.6, K.ironL, 1.5);
  line(c, wx + 2, wy - 3, cx + 10, by - 17.4, K.rope, 1);
  poly(c, [cx + 0.4, by - 19, cx + 4.4, by - 25.6, cx + 20.4, by - 25.6, cx + 22.4, by - 19], K.hide, D);
  poly(c, [cx + 0.4, by - 19, cx + 4.4, by - 25.6, cx + 7.4, by - 25.6, cx + 4.4, by - 19], K.hideL);
  line(c, cx + 13, by - 25, cx + 13.4, by - 19.6, shade(K.hide, -0.3), 1);
  flagPole(c, cx + 20.4, by - 25.4, 7, color, -1);
  // stos desek z przodu
  for (let k = 0; k < 3; k++) rect(c, cx - 1.4 + k * 0.8, by - 3.4 - k * 1.9, 12 - k * 1.6, 1.9, k % 2 ? K.logEndL : K.logEndD, D, 0.5);
}

/** Zbrojownia: kuźnia z bali z kamiennym kominem, otwarte palenisko, kowadło, tarcze i topory */
export function armory(c: Ctx, color: string): void {
  // kamienny komin z żarem i iskrami
  stoneBase(c, cx + 6.4, by - 28, cx + 13.4, by - 3);
  rect(c, cx + 5.8, by - 29.6, 8.2, 2, K.stoneD, D, 0.6);
  circle(c, cx + 9.9, by - 31, 3, 'rgba(255,154,60,0.45)');
  smoke(c, cx + 9, by - 33, 1, 'rgba(150,144,138,0.6)');
  for (const [x, y] of [[6.6, -34.4], [12.6, -33.6], [11, -35.4]] as const) circle(c, cx + x, by + y, 0.9, K.emberL);
  hall(c, cx - 15, cx + 6, by - 2, by - 14, by - 22.6, 6, { horns: true, stone: 3.4, ends: 'l' });
  // otwarte palenisko z pomarańczowym żarem
  circle(c, cx - 3.6, by - 7, 6.4, 'rgba(255,154,60,0.3)');
  rect(c, cx - 8.4, by - 11.4, 9.6, 8, '#24150d', D, 0.8);
  rect(c, cx - 7.4, by - 7.4, 7.6, 3.8, K.ember);
  rect(c, cx - 6.4, by - 6.6, 4, 1.8, K.emberL);
  rect(c, cx - 9, by - 13, 11, 1.8, color);
  // kowadło
  poly(c, [cx - 6, by - 0.6, cx - 5.2, by - 2.6, cx - 7.6, by - 4.4, cx + 0.4, by - 4.4, cx + 2.2, by - 3.4, cx - 0.8, by - 2.6, cx, by - 0.6], K.iron, D, 0.8);
  rect(c, cx - 7, by - 4.4, 6.6, 0.9, K.ironL);
  roundShield(c, cx - 12, by - 9.6, 2.9, color);
  roundShield(c, cx + 3.6, by - 9.6, 2.6, color);
  // topory oparte o ścianę
  for (const x of [-18.6, -16.4]) {
    line(c, cx + x, by - 1, cx + x + 1.2, by - 11.4, D, 2);
    line(c, cx + x, by - 1, cx + x + 1.2, by - 11.4, K.logL, 1.1);
    poly(c, [cx + x + 1, by - 11.2, cx + x + 3.8, by - 12.6, cx + x + 3.6, by - 8.4, cx + x + 0.8, by - 9.4], K.ironM, D, 0.6);
  }
  glowWindow(c, cx + 2, by - 12.6, 2.2, 2);
}

/** Serce Ciszy: kamienny dolmen okuty żelazem na schodkowym kopcu, a w nim jasne serce-kamień w aureoli */
export function heart(c: Ctx, color: string): void {
  circle(c, cx, 18, 16, 'rgba(255,232,170,0.34)');
  circle(c, cx, 18, 12.5, 'rgba(255,240,200,0.7)');
  stoneBase(c, 8, 32, 40, 38);
  stoneBase(c, 12, 28, 36, 32);
  for (const s of [-1, 1]) {
    const x = cx + s * 9;
    rect(c, x - 3, 8, 6, 20, s < 0 ? K.stoneL : K.stoneM, D);
    rect(c, x - 2.6, 8.4, 2, 19.2, s < 0 ? '#cfccc4' : K.stoneL);
    rect(c, x - 3, 20, 6, 2, K.iron);
  }
  rect(c, 10, 4, 28, 5, K.stoneM, D);
  rect(c, 10.5, 4.5, 27, 1.6, K.stoneL);
  for (const x of [13, 35]) poly(c, [x - 2, 9, x + 2, 9, x + 2, 20, x, 18, x - 2, 20], color, D, 0.7);
  // jasne serce-kamień w żelaznym pierścieniu
  circle(c, cx, 18, 8.4, 'rgba(255,246,214,0.75)');
  c.strokeStyle = K.ironD;
  c.lineWidth = 2;
  c.beginPath();
  c.arc(cx, 18, 6.6, 0, Math.PI * 2);
  c.stroke();
  circle(c, cx, 18, 5, '#fff3c4', D);
  circle(c, cx - 1, 17, 2.6, '#ffffff');
  fireBasket(c, 9, 29, 0.8, false);
  fireBasket(c, 39, 29, 0.8, false);
}
