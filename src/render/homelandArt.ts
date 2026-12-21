import { circle, line, oval, poly, rect, type Ctx, type Pose } from './races/types';

/** Dedykowany wóz dostawczy, a nie przemalowany taran. Płótno jednostki 32×32. */
export function supplyWagon(c: Ctx, color: string, pose: Pose): void {
  const bounce = pose === 'step' ? -0.5 : 0;
  c.save(); c.translate(0, bounce);
  oval(c, 16, 27, 13, 3, '#10202755');
  line(c, 2, 22, 9, 20, '#63482f', 2);
  poly(c, [7,15,23,12,28,17,27,24,11,27,6,22], '#70513a', '#253036', 1);
  poly(c, [7,15,23,12,28,17,12,21], '#b69a69', '#4c4640', .7);
  rect(c, 12, 15, 9, 6, '#9da9a7', '#4b5c61', .7);
  poly(c, [12,15,18,12,24,14,21,16], '#d0d0b9', '#52636a', .6);
  line(c, 10, 20, 26, 17, '#d2b778', 1.5);
  line(c, 17, 14, 18, 23, '#3c4648', 1);
  for (const [x, y] of [[10,24],[25,22]]) {
    circle(c, x, y, 3.3, '#26343a', '#17252a', .8);
    circle(c, x, y, 2, '#a48c62'); line(c, x - 2, y, x + 2, y, '#3f4b4c', .8);
    line(c, x, y - 2, x, y + 2, '#3f4b4c', .8);
  }
  line(c, 25, 18, 25, 4, '#5f5644', 1.1);
  poly(c, [25,4,30,5,29,11,25,10], color, '#303b3e', .6);
  line(c, 27, 6, 27, 9, '#eee0ac', 1); line(c, 26, 7, 29, 7, '#eee0ac', 1);
  c.restore();
}
