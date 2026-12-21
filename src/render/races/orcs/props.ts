// Orkowie: rekwizyty osad (płótno 28×28, środek podstawy 14,24; rysunek w x 2..26, y 2..27).
import { circle, line, oval, poly, rect, shade, type Ctx } from '../types';
import { fireBasket, K, post } from './kit';

const D = K.dark;
const x = 14;
const y = 24;

/** beczka z drewna w żelaznych obręczach: środek dna (bx,b); krawędzie na parzystych jednostkach */
function barrel(c: Ctx, bx: number, b: number): void {
  rect(c, bx - 3, b - 8, 6, 8, '#8a6440', D);
  rect(c, bx - 2.5, b - 7.5, 1.5, 7, '#a88050');
  rect(c, bx - 3, b - 5, 6, 2, K.ironD);
  rect(c, bx - 2.5, b - 7.5, 5, 1.5, '#c8a272');
}

export function prop(c: Ctx, kind: string, color: string): void {
  c.fillStyle = 'rgba(10,10,20,0.3)';
  c.beginPath();
  c.ellipse(x + 1, y - 1, 7.5, 2, 0, 0, Math.PI * 2);
  c.fill();
  switch (kind) {
    case 'barrels': {
      // trzy beczki w żelaznych obręczach i tobół skór
      oval(c, x - 7, y - 2.6, 3, 2.4, K.hideM, D);
      barrel(c, 15, y - 6);
      barrel(c, 11, y);
      barrel(c, 18, y);
      break;
    }
    case 'well': {
      // kamienna cembrowina, kozioł z bali z kołowrotem i daszek ze skóry
      post(c, x - 7, y - 2, y - 16, 2, K.log);
      post(c, x + 7, y - 2, y - 16, 2, K.log);
      line(c, x - 7, y - 13.6, x + 7, y - 13.6, K.logL, 1.8);
      line(c, x + 1, y - 13, x + 1, y - 9, K.rope, 1);
      rect(c, x - 0.4, y - 9.6, 2.8, 2.6, K.logM, D, 0.6);
      poly(c, [x - 9.4, y - 15.4, x, y - 20.6, x + 9.4, y - 15.4], K.hide, D);
      poly(c, [x - 9.4, y - 15.4, x, y - 20.6, x - 0.4, y - 15.4], K.hideL);
      rect(c, x - 7, y - 7, 14, 5.4, K.stoneM, D);
      for (const [dx, dy] of [[-6.4, -6.4], [-1.4, -6.4], [3.6, -6.4], [-4, -3.8], [1, -3.8]] as const) rect(c, x + dx, y + dy, 4, 2, dx < -3 ? K.stoneL : K.stone);
      oval(c, x, y - 7, 7, 1.8, K.stoneL, D, 0, Math.PI * 2, 0.7);
      oval(c, x, y - 7.2, 5, 1, '#1d2830');
      break;
    }
    case 'stall': {
      // lada z bali pod daszkiem ze skór w pasy barwy właściciela
      post(c, x - 8, y - 1.6, y - 15, 1.8, K.log);
      post(c, x + 8, y - 1.6, y - 15, 1.8, K.log);
      rect(c, x - 9, y - 7.4, 18, 4.6, K.logM, D);
      rect(c, x - 8.6, y - 7, 17.2, 1.2, K.logL);
      for (let i = 0; i < 4; i++) poly(c, [x - 10 + i * 5, y - 17.6, x - 5 + i * 5, y - 17.6, x - 5.4 + i * 5, y - 14, x - 10.4 + i * 5, y - 14], i % 2 ? K.hideL : color, D, 0.6);
      circle(c, x - 5, y - 8.6, 1.6, '#c8b0b6', D, 0.5);
      poly(c, [x - 6.4, y - 9.4, x - 5, y - 11.6, x - 3.6, y - 9.4], K.turnip);
      oval(c, x + 0.4, y - 8.8, 2, 1.5, '#8a6a48', D, 0, Math.PI * 2, 0.5);
      oval(c, x + 5, y - 8.8, 1.8, 1.8, '#9a7a5a', D, 0, Math.PI * 2, 0.5);
      break;
    }
    case 'haystack': {
      // snopek jęczmienia przewiązany sznurem
      poly(c, [x - 7, y - 0.6, x - 4.6, y - 9.6, x - 1, y - 14, x + 1.4, y - 14, x + 5, y - 9.6, x + 7, y - 0.6], K.barley, '#6e5a26');
      poly(c, [x - 7, y - 0.6, x - 4.6, y - 9.6, x - 1, y - 14, x - 1, y - 0.6], shade(K.barley, 0.2));
      for (const dx of [-4, 0, 4]) line(c, x + dx * 0.6, y - 12, x + dx, y - 1.2, '#9a8444', 1);
      rect(c, x - 5.6, y - 8.4, 11.2, 1.4, K.rope);
      poly(c, [x - 2, y - 13.6, x - 0.4, y - 17, x + 1.4, y - 13.6], '#d8c278');
      break;
    }
    case 'banner': {
      // chorągiew klanu na drzewcu z poprzeczką (biała płachta: renderer barwi ją kolorem specjalizacji)
      line(c, x - 1, y, x - 1, y - 21, K.logD, 2, 'butt');
      poly(c, [x - 2.2, y - 21, x - 1, y - 24.4, x + 0.2, y - 21], K.ironL, D, 0.6);
      line(c, x - 2.4, y - 20, x + 9.4, y - 20, K.logM, 1.6);
      poly(c, [x, y - 19.4, x + 9, y - 19.4, x + 9, y - 8.4, x + 4.5, y - 11, x, y - 8.4], '#ffffff', D, 0.7);
      poly(c, [x + 6, y - 19.4, x + 9, y - 19.4, x + 9, y - 8.4, x + 6, y - 10.2], '#e4e0d8');
      rect(c, x + 1.2, y - 17, 6.6, 1.6, '#d6d2ca');
      break;
    }
    case 'lamp': {
      // żelazny kosz z ogniem na drzewcu
      line(c, x, y, x, y - 14, D, 2.6);
      line(c, x, y, x, y - 14, K.logM, 1.6);
      line(c, x - 2.4, y, x, y - 3, K.ironD, 1.2);
      line(c, x + 2.4, y, x, y - 3, K.ironD, 1.2);
      fireBasket(c, x, y - 16.4, 0.95);
      break;
    }
    case 'scarecrow': {
      // krzyż z żerdzi w płaszczu ze skóry i hełmie z rogami, szmata właściciela
      post(c, x, y, y - 16, 2.2, K.log);
      line(c, x - 7.4, y - 13, x + 7.4, y - 13, K.logL, 1.8);
      poly(c, [x - 6.4, y - 13.6, x + 6.4, y - 13.6, x + 5, y - 5, x + 1, y - 6.4, x - 2, y - 5, x - 5.4, y - 6], K.hideM, D);
      poly(c, [x - 6.4, y - 13.6, x - 2, y - 13.6, x - 3.4, y - 6, x - 5.4, y - 6], K.hideL);
      poly(c, [x + 4.4, y - 13, x + 8.4, y - 12.4, x + 7.6, y - 8, x + 4.4, y - 9.6], color, D, 0.6);
      circle(c, x, y - 17, 2.8, '#b8a07a', D, 0.8);
      line(c, x - 2.6, y - 18.6, x - 5.4, y - 21.6, '#ddd2b4', 1.5);
      line(c, x + 2.6, y - 18.6, x + 5.4, y - 21.6, '#c8bc9c', 1.5);
      poly(c, [x - 3.4, y - 17.6, x, y - 20.6, x + 3.4, y - 17.6], K.iron, D, 0.7);
      break;
    }
    case 'logs': {
      // stos bali czołami do widza
      const ends: [number, number][] = [[11, 16], [17, 16], [8, 21], [14, 21], [20, 21]];
      for (const [ex, ey] of ends) {
        line(c, ex, ey, ex + 5, ey - 2, D, 5.6, 'butt');
        line(c, ex, ey, ex + 5, ey - 2, K.log, 4.4, 'butt');
      }
      for (const [ex, ey] of ends) circle(c, ex, ey, 2.5, ex < 15 ? K.logEndL : K.logEndD, D, 0.8);
      break;
    }
    case 'laundry': {
      // rama z rozpiętą skórą i sznur z chustą w barwie właściciela
      post(c, x - 9, y - 1, y - 15, 1.8, K.log);
      post(c, x + 9, y - 1, y - 15, 1.8, K.log);
      line(c, x - 9, y - 13.6, x + 9, y - 13.6, K.rope, 1.1);
      poly(c, [x - 7.4, y - 13.4, x - 1.6, y - 13.4, x - 1.2, y - 6, x - 4.4, y - 7.4, x - 7.6, y - 5.6], '#b08a5c', D, 0.7);
      poly(c, [x - 7.4, y - 13.4, x - 5.4, y - 13.4, x - 5.6, y - 6.6, x - 7.6, y - 5.6], '#c49e70');
      poly(c, [x + 0.4, y - 13.4, x + 4, y - 13.4, x + 4.2, y - 7.4, x + 0.2, y - 8], color, D, 0.6);
      poly(c, [x + 5, y - 13.4, x + 7.6, y - 13.4, x + 7.4, y - 9, x + 5.2, y - 9.4], '#d8ccb0', D, 0.6);
      break;
    }
  }
}
