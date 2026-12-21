import { supplyWagon } from './homelandArt';
import { circle, line, oval, poly, rect, type Ctx, type Pose } from './races/types';

/** Bursztyn jest ładunkiem, a nie kolejną barwą frakcji. */
export function drawAmberCart(c: Ctx, color: string, pose: Pose): void {
  supplyWagon(c,color,pose);
  for (const [x,y] of [[12,14],[19,12],[24,15]]) {
    poly(c,[x-3,y+2,x-2,y-3,x+1,y-5,x+3,y-1,x+2,y+3], '#a96c32','#362f29',.8);
    poly(c,[x-2,y-3,x+1,y-5,x,y+1], '#e4b56b');
  }
}

/** Osadzony w obejmie rdzeń na stojaku Rogu Echa, bez przebarwiania jednostki. */
export function drawAmberCore(c: Ctx, type = 'horn'): void {
  // katapulta: bursztynowa bryła w okuciu na podwoziu, przed wiązką lin
  if (type === 'catapult') {
    oval(c,21,15.5,4.5,3,'rgba(242,165,65,0.35)');
    rect(c,18.5,13,5,4.6,'#514736','#211d20',.7);
    poly(c,[19.2,16.6,19.2,13.8,21,12,22.8,14,22.2,16.6],'#c8873e','#302721',.8);
    poly(c,[19.2,13.8,21,12,21,15.6],'#f0c47a');
    return;
  }
  rect(c,10,13,7,8,'#514736','#211d20',.7);
  poly(c,[11,18,11,13,14,10,17,14,16,19], '#b47b3c','#302721',.8);
  poly(c,[11,13,14,10,14,17], '#ebbe73');
  line(c,10,15,17,15,'#6c6050',1);
  circle(c,14,13,1,'#f3d79a');
}
