// Krasnoludy: wieża, mury i brama. Ciosy z kamienia, miedziane opaski, ciężkie drewniane wrota
// z miedzianymi ćwiekami, kwadratowa wieża pod stromym dachem z łupka.
import { circle, line, poly, rect, shade, type Ctx, type WallMaterial } from '../types';
import { CU, FORGE, OUT, SL, ST, TB } from './kit';

export const wall: WallMaterial = {
  dark: '#2a2724',
  base: '#5f5c56',
  face: '#8a867c',
  top: '#b3afa4',
  high: '#d4d0c4',
  height: 7,
  width: 7,
  threshold: '#8f8a7e',
  beam: TB.m,
};

// ------------------------------------------------------------ wieża

export function tower(c: Ctx, color: string): void {
  // szeroki, skośny cokół
  poly(c, [-18, 5, -17, -7, 6, -7, 6, 7], ST.d, OUT);
  poly(c, [6, 7, 6, -7, 18, -12, 18, 1], ST.dd, OUT);
  line(c, -16.6, -6, -16, 4, ST.l, 1.3);
  for (const x of [-11, -4, 2]) line(c, x, -6.6, x, 6, ST.dd, 0.9);
  // kwadratowy trzon: lico i bok
  poly(c, [-14, -6, -14, -36, 4, -36, 4, -6], ST.m, OUT);
  poly(c, [4, -6, 4, -36, 14, -40, 14, -10], ST.d, OUT);
  for (let k = 0; k < 7; k++) {
    const y = -10 - k * 4.2;
    line(c, -13.4, y, 3.4, y, ST.d, 0.9, 'butt');
    line(c, 4.6, y, 13.4, y - 4, '#5f5c56', 0.9, 'butt');
    const off = k % 2 ? 3 : 0;
    for (let x = -10 + off; x < 3; x += 6) line(c, x, y, x, y - 4.2, ST.d, 0.9, 'butt');
  }
  line(c, -12.8, -35, -12.8, -7, ST.h, 1.5, 'butt');
  // miedziane opaski narożne
  for (const y of [-14, -28]) {
    rect(c, -15, y - 1, 3.2, 2.2, CU.m, OUT, 0.6);
    poly(c, [3, y + 1.2, 3, y - 1, 6, y - 2.2, 6, y], CU.d, OUT, 0.6);
  }
  // wrota z ćwiekami i strzelnice
  c.beginPath();
  c.moveTo(-9, 7);
  c.lineTo(-9, 0);
  c.arc(-5.5, 0, 3.5, Math.PI, 0);
  c.lineTo(-2, 7);
  c.closePath();
  c.fillStyle = TB.m;
  c.fill();
  c.strokeStyle = OUT;
  c.lineWidth = 1;
  c.stroke();
  rect(c, -8.6, 1.5, 6.2, 1.2, CU.m);
  line(c, -5.5, 6.5, -5.5, -2.5, TB.d, 0.9);
  rect(c, -7, -24, 2.4, 6, '#26232a', OUT, 0.6);
  rect(c, 8.2, -27, 2, 5.5, '#26232a');
  // ciepłe okienko strażnicy
  rect(c, -1.4, -15, 2.8, 3.4, FORGE.l, OUT, 0.6);
  // galeria na krokwiach z miedzianą obróbką
  poly(c, [-16.5, -34, -16.5, -39, 5.5, -39, 5.5, -34], ST.l, OUT);
  poly(c, [5.5, -34, 5.5, -39, 16.5, -43.5, 16.5, -38.5], ST.m, OUT);
  for (const x of [-13, -6, 1]) poly(c, [x, -34, x + 1.5, -31.5, x + 3, -34], ST.d, OUT, 0.6);
  line(c, -16.5, -39, 5.5, -39, CU.l, 1.5);
  line(c, 5.5, -39, 16.5, -43.5, CU.m, 1.5);
  // stromy dach z łupka
  poly(c, [-17.5, -38.5, -1.5, -59, 6, -38.5], SL.m, OUT);
  poly(c, [6, -38.5, -1.5, -59, 17.5, -43], SL.d, OUT);
  poly(c, [-17.5, -38.5, -1.5, -59, -5, -38.5], SL.l);
  for (const y of [-43, -48, -53]) {
    const t = (-38.5 - y) / 20.5;
    line(c, -17.5 + 16 * t + 1, y, 6 - 7.5 * t - 0.6, y, SL.d, 0.9, 'butt');
  }
  line(c, -1.5, -59, 6, -38.5, CU.l, 1.4);
  line(c, -1.5, -59, -17.5, -38.5, CU.m, 1.2);
  circle(c, -1.5, -59, 1.4, CU.l, OUT, 0.6);
  // chorągiew rodu spod galerii i proporzec na drzewcu
  poly(c, [-11.5, -33, -3.5, -33, -3.5, -21, -7.5, -23.5, -11.5, -21], color, OUT, 0.8);
  poly(c, [-11.5, -33, -10, -33, -10, -21.8, -11.5, -21], shade(color, 0.3));
  rect(c, -8.3, -30.5, 1.6, 5.5, shade(color, -0.35));
  line(c, -12.5, -33, -2.5, -33, CU.l, 1.4);
  line(c, 12, -42, 12, -54, TB.d, 1.4);
  poly(c, [12.5, -54, 21, -52, 19, -50, 21, -48, 12.5, -48], color, OUT, 0.8);
  circle(c, 12, -54.8, 1, CU.l);
}

// ------------------------------------------------------------ mury

export function wallCrest(c: Ctx, x: number, y: number, dx: number, dy: number, i: number, _color: string): void {
  const m = wall;
  // przednia krawędź korony: tam zaczyna się widoczne lico muru
  const nx = dx >= 0 ? -dy : dy;
  const ny = dx >= 0 ? dx : -dx;
  const ex = x + nx * (m.width / 2);
  const ey = y + ny * (m.width / 2);
  if (ny > 0.3) {
    // spoiny ciosów i miedziana opaska na licu
    line(c, ex - dx * 4, ey + 4.5 - dy * 4, ex + dx * 4, ey + 4.5 + dy * 4, m.base, 0.9, 'butt');
    line(c, ex - dx * 4, ey + 9.5 - dy * 4, ex + dx * 4, ey + 9.5 + dy * 4, m.base, 0.9, 'butt');
    const j = i % 2 ? 2.2 : -2.2;
    line(c, ex + dx * j, ey + 0.6 + dy * j, ex + dx * j, ey + 4.5 + dy * j, m.base, 0.9, 'butt');
    line(c, ex - dx * j, ey + 4.5 - dy * j, ex - dx * j, ey + 9.5 - dy * j, m.base, 0.9, 'butt');
    line(c, ex - dx * 4.2, ey + 2 - dy * 4.2, ex + dx * 4.2, ey + 2 + dy * 4.2, CU.m, 1.5, 'butt');
  }
  // blanki: wysoki ciosowy merlon na przemian z niskim, oba z miedzianą czapą
  const big = i % 2 === 0;
  const h = big ? 9 : 4.5;
  poly(c, [x - 3.5, y + 1, x - 3.5, y - h, x + 3.5, y - h, x + 3.5, y + 1], m.face, m.dark);
  poly(c, [x + 1.4, y + 1, x + 1.4, y - h, x + 3.5, y - h, x + 3.5, y + 1], m.base);
  line(c, x - 2.8, y - h + 0.6, x - 2.8, y + 0.4, m.high, 1.1, 'butt');
  poly(c, [x - 3.5, y - h, x - 2, y - h - 1.8, x + 5, y - h - 1.8, x + 3.5, y - h], m.top, m.dark);
  if (big) {
    rect(c, x - 3.5, y - h + 2.2, 7, 1.7, CU.m);
    rect(c, x + 1.4, y - h + 2.2, 2.1, 1.7, CU.v);
  } else line(c, x - 3, y - h - 0.9, x + 4.5, y - h - 0.9, CU.l, 1.1);
}

/** ostatni filar: brama rysuje tylny filar, ozdobę i przedni filar, więc ozdoba zna oś przejścia */
let lastPost: { x: number; y: number; height: number; side: number } | null = null;

export function gatePost(c: Ctx, x: number, y: number, tx: number, height: number, side: number, color: string): void {
  lastPost = { x, y, height, side };
  const m = wall;
  const w = 5.5;
  poly(c, [x - w, y + 3, tx - w, y - height, tx + w, y - height, x + w, y + 3], m.face, m.dark);
  poly(c, [x + 2, y + 3, tx + 2, y - height, tx + w, y - height, x + w, y + 3], m.base);
  line(c, x - w + 1, y + 2, tx - w + 1, y - height + 1, m.high, 1.3);
  for (let z = 5, k = 0; z < height - 2; z += 5, k++) {
    line(c, x - w + z * side + 0.6, y - z, x + w + z * side - 0.6, y - z, m.dark, 0.9, 'butt');
    const jx = (k % 2 ? 1.5 : -1.5) + z * side;
    line(c, x + jx, y - z, x + jx + 5 * side, y - z - 5, m.dark, 0.9, 'butt');
  }
  // miedziana opaska i tarcza rodu na licu filara
  const bz = height - 7;
  line(c, x - w + bz * side, y - bz, x + w + bz * side, y - bz, CU.m, 1.8, 'butt');
  const sz = height * 0.42;
  const sx = x + sz * side;
  rect(c, sx - 2.6, y - sz - 3.4, 5.2, 6, CU.m, m.dark, 0.7);
  rect(c, sx - 1.8, y - sz - 2.6, 3.6, 4.4, color);
  // kamienna płyta i miedziany hełm
  poly(c, [tx - w - 1, y - height + 1, tx - w - 1, y - height - 2, tx + w + 1, y - height - 2, tx + w + 1, y - height + 1], m.top, m.dark);
  const ax = tx + side * 3;
  poly(c, [tx - w, y - height - 2, ax, y - height - 9, tx + w, y - height - 2], CU.m, m.dark);
  poly(c, [ax, y - height - 9, tx + w, y - height - 2, ax + 1, y - height - 2], CU.d);
  line(c, ax + 1.2, y - height - 6, tx + w - 1.2, y - height - 2.6, CU.v, 1.2);
  circle(c, ax, y - height - 9.6, 1, CU.l);
}

export function gateCrest(c: Ctx, x: number, y: number, color: string): void {
  const m = wall;
  // wrota: oś przejścia z położenia tylnego filara (środek pola to zawsze 32,40)
  const back = lastPost;
  lastPost = null;
  const height = 37 - y;
  if (back && Math.abs(Math.hypot(back.x - 32, back.y - 40) - 10) < 0.6 && Math.abs(back.height - height) < 0.6) {
    let ux = (back.x - 32) / 10;
    let uy = (back.y - 40) / 10;
    if (ux < 0 || (ux === 0 && uy < 0)) {
      ux = -ux;
      uy = -uy;
    }
    const side = back.side;
    const p = (along: number, z: number): [number, number] => [32 + ux * along - uy * 3 + z * side, 40 + uy * along + ux * 3 - z];
    const top = height - 6;
    const q = (pts: [number, number][], fill: string, stroke?: string) => poly(c, pts.flat(), fill, stroke, 0.8);
    q([p(-4.6, 0), p(-4.6, top), p(4.6, top), p(4.6, 0)], TB.m, m.dark);
    q([p(-4.6, 0), p(-4.6, top), p(-3.2, top), p(-3.2, 0)], TB.l);
    for (const a of [-1.6, 1.6]) {
      const [x0, y0] = p(a, 0.6);
      const [x1, y1] = p(a, top - 0.6);
      line(c, x0, y0, x1, y1, TB.d, 0.9, 'butt');
    }
    const [sx0, sy0] = p(0, 0.4);
    const [sx1, sy1] = p(0, top - 0.4);
    line(c, sx0, sy0, sx1, sy1, m.dark, 1.2, 'butt');
    for (const z of [3, top - 3]) {
      const [x0, y0] = p(-4.4, z);
      const [x1, y1] = p(4.4, z);
      line(c, x0, y0, x1, y1, CU.m, 1.5, 'butt');
      for (const a of [-3.2, -1, 1, 3.2]) {
        const [sx, sy] = p(a, z);
        circle(c, sx, sy, 0.7, CU.l);
      }
    }
  }
  // klińcowy kamień nad przejściem z tarczą rodu
  poly(c, [x - 5.5, y + 2, x - 4, y - 4, x + 4, y - 4, x + 5.5, y + 2], m.face, m.dark);
  poly(c, [x + 1.5, y + 2, x + 2, y - 4, x + 4, y - 4, x + 5.5, y + 2], m.base);
  line(c, x - 4, y - 4, x + 4, y - 4, m.high, 1.2);
  poly(c, [x - 2.4, y - 3, x + 2.4, y - 3, x + 2.4, y + 0.6, x, y + 2.2, x - 2.4, y + 0.6], color, m.dark, 0.7);
  line(c, x - 2.4, y - 3, x + 2.4, y - 3, CU.l, 1.1);
  circle(c, x, y - 5.2, 1.2, CU.l, m.dark, 0.5);
}
