// Krasnoludy: rekwizyty osad (płótno 28×28, środek podstawy 14,24). Beczki w miedzianych obręczach,
// kamienna studnia pod łupkiem, kamienne latarnie, snopy żyta, kloce i ciosy.
import { circle, curve, line, oval, poly, rect, shade, type Ctx } from '../types';
import { CU, FORGE, IRON, OUT, SL, ST, TB } from './kit';

const x = 14;
const y = 24;

function barrel(c: Ctx, bx: number, bb: number): void {
  poly(c, [bx - 3.2, bb, bx - 3.6, bb - 3.5, bx - 3.2, bb - 7, bx + 3.2, bb - 7, bx + 3.6, bb - 3.5, bx + 3.2, bb], TB.l, OUT, 0.8);
  poly(c, [bx + 1, bb, bx + 1.2, bb - 7, bx + 3.2, bb - 7, bx + 3.6, bb - 3.5, bx + 3.2, bb], TB.m);
  for (const yy of [bb - 1.6, bb - 5.4]) line(c, bx - 3.4, yy, bx + 3.4, yy, CU.m, 1.2, 'butt');
  oval(c, bx, bb - 7, 3.2, 1, '#8a6a46', OUT, 0, Math.PI * 2, 0.6);
}

export function prop(c: Ctx, kind: string, color: string): void {
  c.fillStyle = 'rgba(10,10,20,0.3)';
  c.beginPath();
  c.ellipse(x + 1, y - 1, 8, 2.2, 0, 0, Math.PI * 2);
  c.fill();
  switch (kind) {
    case 'barrels':
      // beczki w miedzianych obręczach i skrzynia na rudę
      rect(c, x + 1, y - 6, 7, 6, TB.m, OUT, 0.8);
      line(c, x + 1.5, y - 3, x + 7.5, y - 3, TB.d, 0.9);
      circle(c, x + 4.5, y - 7, 1.4, ST.m, OUT, 0.5);
      circle(c, x + 6.4, y - 6.8, 1.2, ST.l, OUT, 0.5);
      barrel(c, x - 4, y);
      barrel(c, x - 0.5, y - 5);
      return;
    case 'well':
      // kamienna cembrowina, kołowrót z miedzianym wiadrem pod łupkowym daszkiem
      line(c, x - 6, y - 4, x - 6, y - 16, TB.m, 1.8, 'butt');
      line(c, x + 6, y - 4, x + 6, y - 16, TB.m, 1.8, 'butt');
      line(c, x - 7, y - 12.5, x + 7, y - 12.5, TB.d, 1.4);
      line(c, x + 1, y - 12, x + 1, y - 8.5, '#c9bfa8', 0.8);
      rect(c, x - 0.2, y - 8.8, 2.6, 2.4, CU.m, OUT, 0.5);
      poly(c, [x - 8.5, y - 15.5, x, y - 20.5, x + 8.5, y - 15.5], SL.m, OUT);
      poly(c, [x - 8.5, y - 15.5, x, y - 20.5, x - 4, y - 15.5], SL.l);
      line(c, x - 8.5, y - 15.5, x + 8.5, y - 15.5, CU.m, 1.2);
      poly(c, [x - 7, y, x - 7, y - 5.5, x + 7, y - 5.5, x + 7, y], ST.m, OUT);
      oval(c, x, y - 5.5, 7, 1.8, ST.l, OUT, 0, Math.PI * 2, 0.8);
      oval(c, x, y - 5.5, 4.8, 1, '#20303a');
      line(c, x - 3, y - 4.5, x - 3, y - 0.5, ST.d, 0.9);
      line(c, x + 3, y - 3, x + 3, y, ST.d, 0.9);
      return;
    case 'stall':
      // kamienna lada, słupki z bali i pasiaste płótno
      line(c, x - 8, y - 6, x - 8, y - 15, TB.m, 1.6, 'butt');
      line(c, x + 8, y - 6, x + 8, y - 15, TB.m, 1.6, 'butt');
      for (let i = 0; i < 4; i++) poly(c, [x - 10 + i * 5, y - 14, x - 9 + i * 5, y - 18, x - 4 + i * 5, y - 18, x - 5 + i * 5, y - 14], i % 2 ? '#e6dcc6' : color, OUT, 0.6);
      poly(c, [x - 9, y, x - 9, y - 6.5, x + 9, y - 6.5, x + 9, y], ST.m, OUT);
      line(c, x - 8.4, y - 5.8, x + 8.4, y - 5.8, ST.l, 1);
      line(c, x - 3, y - 6, x - 3, y - 0.5, ST.d, 0.9);
      line(c, x + 3, y - 6, x + 3, y - 0.5, ST.d, 0.9);
      // towar: rzepa, ruda i miedziany dzbanek
      circle(c, x - 5.5, y - 7.6, 1.5, '#c9a27a', OUT, 0.5);
      circle(c, x - 2.5, y - 7.6, 1.5, IRON.l, OUT, 0.5);
      poly(c, [x + 2, y - 6.5, x + 2.4, y - 10, x + 5, y - 10, x + 5.4, y - 6.5], CU.m, OUT, 0.6);
      circle(c, x + 7, y - 7.6, 1.3, '#8fb85a', OUT, 0.5);
      return;
    case 'haystack':
      // kopka snopów żyta przewiązana powrósłem
      for (const [dx, h, lean] of [[-5, 9, -1.5], [5, 9, 1.5], [-2, 12, -0.5], [2, 12, 0.5]] as const) {
        poly(c, [x + dx - 2.6, y, x + dx + lean - 1, y - h, x + dx + lean + 1, y - h, x + dx + 2.6, y], '#c9b26a', OUT, 0.7);
        line(c, x + dx - 1, y - 1, x + dx + lean - 0.3, y - h + 1, '#e2cf86', 0.9);
      }
      line(c, x - 6.5, y - 5, x + 6.5, y - 5, TB.m, 1.2);
      return;
    case 'banner':
      // wysoki drzewiec na kamiennej stopie, jasne płótno (barwione na kolor specjalizacji)
      poly(c, [x - 3.5, y, x - 3, y - 3, x + 3, y - 3, x + 3.5, y], ST.m, OUT, 0.8);
      rect(c, x - 1, y - 20, 2, 17, TB.m, OUT, 0.6);
      line(c, x + 0.5, y - 19.5, x + 10, y - 19.5, CU.m, 1.4);
      poly(c, [x + 1.5, y - 19, x + 9.5, y - 19, x + 9.5, y - 8.5, x + 5.5, y - 11, x + 1.5, y - 8.5], '#f4f1e8', OUT, 0.8);
      line(c, x + 2.5, y - 17, x + 8.5, y - 17, '#c9c2b6', 1.2);
      circle(c, x, y - 20.6, 1.3, CU.l, OUT, 0.5);
      return;
    case 'lamp':
      // kamienna latarnia: słup z ciosów, izba z ciepłym światłem, miedziany daszek
      circle(c, x, y - 15, 5.5, 'rgba(255,200,120,0.3)');
      poly(c, [x - 3.4, y, x - 3, y - 2.5, x + 3, y - 2.5, x + 3.4, y], ST.d, OUT, 0.8);
      rect(c, x - 2, y - 11, 4, 8.5, ST.m, OUT, 0.8);
      line(c, x - 1.2, y - 10.5, x - 1.2, y - 3, ST.h, 1);
      rect(c, x - 3.4, y - 18, 6.8, 7, ST.l, OUT, 0.8);
      rect(c, x - 2, y - 16.6, 4, 4.4, FORGE.m);
      circle(c, x, y - 14.4, 1.2, FORGE.w);
      poly(c, [x - 4.5, y - 18, x, y - 21.5, x + 4.5, y - 18], CU.m, OUT, 0.8);
      poly(c, [x, y - 21.5, x + 4.5, y - 18, x + 1, y - 18], CU.v);
      return;
    case 'scarecrow':
      // strach na wróble w garnku-hełmie i z brodą ze słomy
      line(c, x, y, x, y - 18, TB.m, 1.8, 'butt');
      line(c, x - 7, y - 13, x + 7, y - 13, TB.m, 1.6);
      poly(c, [x - 4, y - 13.5, x + 4, y - 13.5, x + 4.5, y - 6, x - 4.5, y - 6], '#7a6a4e', OUT, 0.8);
      rect(c, x - 4.5, y - 9, 9, 1.4, shade(color, -0.2));
      circle(c, x, y - 16.5, 2.8, '#d8bf63', OUT, 0.8);
      poly(c, [x - 2.6, y - 16, x + 2.6, y - 16, x + 1.5, y - 11.5, x, y - 10.5, x - 1.5, y - 11.5], '#e2cf86', OUT, 0.6);
      oval(c, x, y - 18.4, 3.4, 2.4, IRON.m, OUT, Math.PI, Math.PI * 2, 0.8);
      line(c, x - 3.6, y - 18.4, x + 3.6, y - 18.4, CU.m, 1.1);
      for (const s of [-1, 1]) line(c, x + s * 7, y - 13, x + s * 8, y - 11, '#e2cf86', 1.2);
      return;
    case 'logs':
      // kloce i ciosany blok
      poly(c, [x + 2, y, x + 2, y - 5, x + 8, y - 5, x + 8, y], ST.l, OUT, 0.8);
      poly(c, [x + 8, y, x + 8, y - 5, x + 10, y - 6, x + 10, y - 1], ST.m, OUT, 0.8);
      line(c, x + 2.5, y - 2.5, x + 7.5, y - 2.5, ST.d, 0.8);
      for (let i = 0; i < 3; i++) {
        const yy = y - 1.8 - i * 3;
        const x0 = x - 9 + i * 1.2;
        poly(c, [x0, yy - 1.6, x0 + 10 - i * 1.6, yy - 1.6, x0 + 10 - i * 1.6, yy + 1.6, x0, yy + 1.6], TB.m, OUT, 0.7);
        oval(c, x0, yy, 1.7, 1.7, '#c49a6c', OUT, 0, Math.PI * 2, 0.6);
        circle(c, x0, yy, 0.6, '#8a6a46');
      }
      return;
    case 'laundry':
      // sznur między słupkami: skórzane fartuchy, koszule i chusta rodu
      line(c, x - 9, y, x - 9, y - 15, TB.m, 1.6, 'butt');
      line(c, x + 9, y, x + 9, y - 15, TB.m, 1.6, 'butt');
      curve(c, x - 9, y - 14, x, y - 11, x + 9, y - 14, '#d8d0b0', 0.9);
      poly(c, [x - 7, y - 13.2, x - 3.5, y - 12.6, x - 3.8, y - 6, x - 6.8, y - 6.4], '#8a5f3c', OUT, 0.6);
      poly(c, [x - 2.5, y - 12.5, x + 1.5, y - 12.5, x + 1.5, y - 7, x - 2.5, y - 7], color, OUT, 0.6);
      poly(c, [x + 2.8, y - 12.6, x + 6.8, y - 13.2, x + 7, y - 8, x + 3, y - 7.5], '#e6dfcc', OUT, 0.6);
      return;
  }
}
