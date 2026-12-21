// Krasnoludy: budowle 48×48 (środek podstawy 24,38), chaty i ogniska Grodu i Warowni (64×60, 32,50).
// Kamienne cokoły, ciemne belki, miedziane rynny i kalenice z patyną, strome dachy z łupka
// i ciemnej dachówki, kominy z żarem kuźni. Barwa właściciela: chorągwie, proporce, drzwi, tarcze.
import { circle, curve, line, oval, poly, rect, shade, type Ctx, type Pal } from '../types';
import { ashlar, box, boxTop, chimney, CU, door, ESS, flag, FORGE, hangBanner, IRON, litEdge, MIST, MIST_L, OUT, roof, ST, TB, SL, win, downpipe, type RoofKind } from './kit';
import { dwarfFacility } from './military';

const cx = 24;
const by = 38;

interface House {
  x0: number;
  x1: number;
  base: number;
  wallH: number;
  rh: number;
  d: number;
  roof: RoofKind;
  color: string;
  /** piętro z ciemnych bali nad kamiennym parterem (wysokość parteru) */
  upper?: number;
  chimney?: number;
  door?: number;
  doorPaint?: boolean;
  wins?: number[];
  pipe?: boolean;
}

/** dom krasnoludów: kamienny parter na cokole, opcjonalne piętro z bali, stromy dach i komin */
function house(c: Ctx, h: House): number {
  const { x0, x1, base, wallH, d } = h;
  const eave = base - wallH;
  const ridge = eave - h.rh - d * 0.25;
  if (h.chimney !== undefined) chimney(c, h.chimney, ridge - 4, eave - 1);
  box(c, x0, x1, eave, base, d, ST.m, ST.d);
  if (h.upper) {
    // piętro z ciemnych bali: pionowe deski i gruba belka stropowa z miedzianymi kotwami
    const fy = base - h.upper;
    poly(c, [x0 - 0.8, fy, x0 - 0.8, eave, x1 + 0.8, eave, x1 + 0.8, fy], TB.m, OUT);
    for (let x = x0 + 3; x < x1 - 1; x += 3.2) line(c, x, eave + 0.6, x, fy - 0.6, TB.d, 0.9, 'butt');
    poly(c, [x1 + 0.8, fy, x1 + 0.8, eave, x1 + d, eave - d * 0.5, x1 + d, fy - d * 0.5], shade(TB.m, -0.3), OUT);
    rect(c, x0 - 1.4, fy - 0.4, x1 - x0 + 2.8, 2, TB.d, OUT, 0.6);
    for (const x of [x0 + 1.5, x1 - 1.5]) rect(c, x - 0.8, fy - 0.2, 1.6, 1.6, CU.l);
    ashlar(c, x0, x1, fy + 1.6, base - 3, ST.d, 3.6, 5.5);
  } else ashlar(c, x0, x1, eave, base - 3, ST.d, 3.6, 5.5);
  // cokół z dużych ciosów
  poly(c, [x0 - 1, base + 0.5, x0 - 1, base - 3, x1 + 1, base - 3, x1 + 1, base + 0.5], ST.d, OUT);
  poly(c, [x1 + 1, base + 0.5, x1 + 1, base - 3, x1 + d, base - 3 - d * 0.5, x1 + d, base - d * 0.5], ST.dd, OUT);
  for (let x = x0 + 4; x < x1; x += 6) line(c, x, base - 2.6, x, base, ST.dd, 0.9, 'butt');
  litEdge(c, x0, h.upper ? base - h.upper : eave, base - 3);
  if (h.door !== undefined) door(c, h.door, base - 0.2, 3.6, 6.2, h.doorPaint ? shade(h.color, -0.12) : undefined);
  for (const x of h.wins ?? []) win(c, x, h.upper ? eave + 2.5 : eave + 2.6);
  if (h.pipe) downpipe(c, x1 - 0.6, eave + 0.6, base - 3);
  return roof(c, x0, x1, eave, h.rh, d, h.roof, h.upper ? shade(TB.m, -0.3) : ST.d);
}

/** blanki z ciosów z miedzianymi czapami */
function merlons(c: Ctx, x0: number, x1: number, top: number, n: number, w: number, h: number, face: string = ST.l): void {
  const step = (x1 - x0 - w) / Math.max(1, n - 1);
  for (let i = 0; i < n; i++) {
    const x = x0 + i * step;
    poly(c, [x, top, x, top - h, x + w, top - h, x + w, top], face, OUT);
    rect(c, x + w * 0.62, top - h + 0.5, w * 0.38 - 0.4, h - 0.6, ST.d);
    rect(c, x - 0.3, top - h - 0.9, w + 0.6, 1.4, CU.m);
  }
}

/** kowadło: stopa z kamienia i stalowy róg */
function anvil(c: Ctx, x: number, y: number): void {
  rect(c, x - 2, y - 3, 4, 3, ST.d, OUT, 0.7);
  poly(c, [x - 4.5, y - 3, x - 3, y - 5.5, x + 3.5, y - 5.5, x + 4.5, y - 4.4, x + 2, y - 3], IRON.m, OUT, 0.7);
  line(c, x - 3, y - 5, x + 3, y - 5, IRON.l, 0.9);
}

/** mgielne krople: małe błękitne kule z jaśniejszym środkiem */
function drop(c: Ctx, x: number, y: number, r = 1.6): void {
  circle(c, x, y, r + 1.2, 'rgba(159,232,255,0.3)');
  circle(c, x, y, r, MIST_L);
}

// ------------------------------------------------------------ budowle

function hearth1(c: Ctx, color: string): void {
  // hala rodu za wieżą paleniska
  house(c, { x0: 7, x1: 27, base: by - 1, wallH: 10, rh: 9, d: 4, roof: 'slate', color, chimney: 12, wins: [11, 16], pipe: false });
  // wejście do hali: łukowe wrota z blaskiem paleniska
  c.beginPath();
  c.moveTo(18, by - 1);
  c.lineTo(18, by - 6);
  c.arc(21, by - 6, 3, Math.PI, 0);
  c.lineTo(24, by - 1);
  c.closePath();
  c.fillStyle = FORGE.d;
  c.fill();
  c.strokeStyle = OUT;
  c.stroke();
  rect(c, 19.4, by - 6.5, 3.2, 5.5, FORGE.m);
  circle(c, 21, by - 3, 1.2, FORGE.w);
  // kwadratowa wieża paleniska z miedzianym wieńcem
  box(c, 27, 36, by - 25, by, 4, ST.m, ST.d);
  ashlar(c, 27, 36, by - 25, by - 1, ST.d, 4, 5);
  litEdge(c, 27, by - 25, by);
  boxTop(c, 26, 37, by - 25, 4, ST.l);
  rect(c, 26, by - 26.8, 11, 2, CU.m, OUT, 0.6);
  poly(c, [37, by - 24.8, 37, by - 26.8, 41, by - 28.8, 41, by - 26.8], CU.d, OUT, 0.6);
  // żar w koronie i dym
  oval(c, 33, by - 28, 3.6, 1.6, FORGE.d);
  circle(c, 33, by - 28.6, 1.8, FORGE.l);
  circle(c, 35, by - 32, 2, 'rgba(160,156,152,0.6)');
  // chorągiew rodu i okienko wieży
  hangBanner(c, 31.5, by - 22, 5, 9, color, shade(color, -0.35));
  win(c, 31.5, by - 10, 2.6, 3.4);
  flag(c, 28, by - 26, color, 9);
}

function farm(c: Ctx, color: string): void {
  // pole żyta i kartofli na ciemnej ziemi
  const soil = '#4e3d2c';
  poly(c, [4, by - 3, 13, by - 20, 43, by - 20, 35, by - 3], soil, 'rgba(0,0,0,0.4)');
  for (let k = 0; k < 6; k++) {
    const t0 = (k + 0.5) / 6;
    const y = by - 3 - 17 * t0;
    const xl = 4 + 9 * t0 + 1.5;
    const xr = 35 + 8 * t0 - 1.5;
    if (k % 2 === 0) {
      line(c, xl, y, xr, y, '#a8904e', 2.4, 'butt');
      for (let x = xl + 1; x < xr; x += 2.6) line(c, x, y + 0.6, x + 0.6, y - 2.2, '#d6be6e', 1.1);
    } else {
      for (let x = xl + 1.5; x < xr - 1; x += 3.4) {
        circle(c, x, y, 1.6, '#55703a');
        circle(c, x - 0.4, y - 0.5, 0.9, '#7f9c52');
      }
    }
  }
  // ziemianka: kamienne czoło w pagórku z darni
  oval(c, 13, by - 20, 8, 7, '#5b6a40', OUT, Math.PI, Math.PI * 2);
  oval(c, 11, by - 23, 4, 2.4, '#71824f');
  poly(c, [9.5, by - 20, 9.5, by - 25, 16.5, by - 25, 16.5, by - 20], ST.m, OUT);
  door(c, 13, by - 20, 3.6, 4.6);
  rect(c, 9, by - 26.4, 8, 1.6, SL.m, OUT, 0.6);
  // niski murek z polnych kamieni wzdłuż pola
  for (let x = 6; x < 35; x += 3.2) {
    oval(c, x, by - 2.6, 1.9, 1.5, x % 2 ? ST.m : ST.l, OUT, 0, Math.PI * 2, 0.7);
  }
  // snopek żyta i proporzec rodu
  poly(c, [33, by - 6, 35, by - 13, 37, by - 6], '#c9b26a', OUT, 0.7);
  line(c, 33.6, by - 9, 36.4, by - 9, TB.m, 1);
  flag(c, 38, by - 15, color, 12);
}

function lumber(c: Ctx, color: string): void {
  // żuraw z bali nad ciosanym blokiem: wyrąb i łom w jednym
  line(c, 8, by - 2, 16, by - 30, TB.d, 2.6);
  line(c, 8, by - 2, 16, by - 30, TB.m, 1.6);
  line(c, 23, by - 3, 16, by - 30, TB.d, 2.6);
  line(c, 23, by - 3, 16, by - 30, TB.l, 1.6);
  line(c, 11, by - 14, 21, by - 13, TB.m, 1.4);
  line(c, 16, by - 29, 29, by - 27, TB.d, 1.8);
  line(c, 28, by - 27, 28, by - 19, '#c9bfa8', 0.9);
  // ciosany blok na linie i bloki na ziemi
  box(c, 25, 31, by - 19, by - 14, 2, ST.l, ST.m);
  box(c, 11, 18, by - 7, by - 1, 3, ST.l, ST.m);
  box(c, 19, 24, by - 5, by, 2, ST.m, ST.d);
  line(c, 12, by - 4, 17, by - 4, ST.d, 0.9);
  // stos bali pod zadaszeniem z łupka
  line(c, 32, by - 2, 32, by - 15, TB.d, 1.8);
  line(c, 41, by - 6, 41, by - 19, TB.d, 1.8);
  for (let k = 0; k < 3; k++) {
    const y = by - 3 - k * 3.4;
    poly(c, [31 - k, y + 1.6, 31 - k, y - 1.6, 41 - k * 0.5, y - 3.2, 41 - k * 0.5, y], TB.m, OUT, 0.7);
    oval(c, 31 - k, y, 1.7, 1.7, '#c49a6c', OUT, 0, Math.PI * 2, 0.7);
    circle(c, 31 - k, y, 0.6, '#8a6a46');
  }
  poly(c, [29.5, by - 14, 30.5, by - 18, 43, by - 22, 43, by - 18], SL.m, OUT);
  line(c, 29.5, by - 14, 43, by - 18, CU.m, 1.3);
  // pieniek z siekierą
  oval(c, 36, by - 1.5, 2.8, 1.4, '#c49a6c', OUT, 0, Math.PI * 2, 0.7);
  line(c, 35, by - 2, 37.5, by - 6, TB.l, 1);
  poly(c, [36.6, by - 6.8, 39, by - 6.2, 38.2, by - 4.6], IRON.l, OUT, 0.5);
  flag(c, 16, by - 30, color, 6);
}

function condenser(c: Ctx, color: string): void {
  // miedziany alembik: lejek łapie mgłę, kocioł skrapla, szklany zbiornik świeci esencją
  box(c, 9, 33, by - 6, by - 1, 4, ST.m, ST.d);
  litEdge(c, 9, by - 6, by - 1);
  rect(c, 9, by - 4.6, 24, 1.8, color);
  // wężownica do zbiornika
  curve(c, 25, by - 16, 31, by - 20, 31, by - 13, CU.d, 2.4);
  curve(c, 25, by - 16, 31, by - 20, 31, by - 13, CU.l, 1.2);
  // rura i lejek mgły
  rect(c, 16.6, by - 30, 3.2, 10, CU.m, OUT, 0.8);
  rect(c, 16.6, by - 30, 1.2, 10, CU.l);
  poly(c, [8, by - 34, 28, by - 34, 20.5, by - 28, 16, by - 28], CU.m, OUT);
  poly(c, [8, by - 34, 13, by - 34, 17.4, by - 28, 16, by - 28], CU.l);
  poly(c, [22, by - 34, 28, by - 34, 20.5, by - 28, 19.5, by - 30], CU.d);
  oval(c, 18, by - 34, 9.6, 1.8, MIST_L, OUT, 0, Math.PI * 2, 0.8);
  // kocioł z nitowaną obręczą i patyną
  oval(c, 18, by - 14, 8.5, 7.5, CU.m, OUT);
  oval(c, 15.5, by - 16.5, 4, 3.6, CU.l);
  oval(c, 22.5, by - 11, 4.2, 3.4, CU.d);
  line(c, 9.8, by - 13, 26.2, by - 13, CU.d, 1.6);
  for (let x = 11.5; x < 26; x += 3) circle(c, x, by - 13, 0.7, CU.l);
  oval(c, 13, by - 10, 2.6, 1.6, CU.v);
  oval(c, 23.5, by - 18, 2, 1.3, CU.vd);
  // szklany zbiornik esencji
  poly(c, [29, by - 7, 29, by - 21, 37, by - 21, 37, by - 7], MIST, OUT);
  poly(c, [29, by - 7, 29, by - 21, 31.4, by - 21, 31.4, by - 7], '#d8f8ff');
  poly(c, [34.6, by - 7, 34.6, by - 21, 37, by - 21, 37, by - 7], '#4aa9c4');
  rect(c, 28.2, by - 23, 9.6, 2.2, CU.m, OUT, 0.7);
  rect(c, 28.2, by - 8, 9.6, 2, CU.d, OUT, 0.7);
  circle(c, 33, by - 15, 1.4, '#ffffff');
  // krople mgły ściekające do lejka
  drop(c, 5.5, by - 30, 1.2);
  drop(c, 31, by - 31, 1.3);
}

function barracks(c: Ctx, color: string): void {
  // długa sala ćwiczeń pod ciemną dachówką
  house(c, { x0: 5, x1: 35, base: by - 1, wallH: 11, rh: 8, d: 5, roof: 'tile', color, chimney: 31, pipe: true });
  for (const x of [9, 30]) win(c, x, by - 9.5, 2.6, 3.2);
  // wieżyczka bramna z blankami na środku lica
  box(c, 15, 27, by - 19, by, 3, ST.l, ST.m);
  ashlar(c, 15, 27, by - 19, by - 1, ST.d, 4, 6);
  litEdge(c, 15, by - 19, by);
  merlons(c, 15, 27, by - 19, 4, 2.6, 3.2);
  door(c, 21, by - 0.3, 6, 9.5);
  for (const y of [by - 3, by - 6.5]) rect(c, 18.4, y, 5.2, 1.1, CU.m);
  // chorągwie rodu na licu i stojak z młotami
  hangBanner(c, 11, by - 11, 4.4, 8, color, shade(color, -0.35));
  hangBanner(c, 31, by - 11, 4.4, 8, color, shade(color, -0.35));
  line(c, 38, by - 1, 38, by - 9, TB.d, 1.4);
  line(c, 43, by - 3, 43, by - 11, TB.d, 1.4);
  line(c, 37, by - 8, 44, by - 10, TB.m, 1.2);
  for (const x of [39.5, 41.8]) {
    line(c, x, by - 1.5, x, by - 9.5, TB.l, 1);
    rect(c, x - 1.4, by - 11, 2.8, 2, IRON.l, OUT, 0.5);
  }
}

function anchor(c: Ctx, color: string): void {
  // kamienny słup przykuty łańcuchami do ziemi; w miedzianej klatce świeci rdzeń, który trzyma mgłę
  oval(c, cx, by - 3, 17, 4.5, 'rgba(159,232,255,0.22)');
  oval(c, cx, by - 14, 13, 4, 'rgba(0,0,0,0)', MIST_L, Math.PI, Math.PI * 2, 1.6);
  // łańcuchy do kotew
  const chain = (x0: number, y0: number, x1: number, y1: number) => {
    const n = 7;
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const x = x0 + (x1 - x0) * t;
      const y = y0 + (y1 - y0) * t + Math.sin(t * Math.PI) * 2.5;
      oval(c, x, y, 1.3, 0.9, i % 2 ? IRON.l : IRON.m, OUT, 0, Math.PI * 2, 0.5);
    }
  };
  chain(cx - 5, by - 20, cx - 16, by - 3);
  chain(cx + 6, by - 21, cx + 17, by - 4);
  for (const [x, y] of [[cx - 16, by - 3], [cx + 17, by - 4]] as const) {
    rect(c, x - 1.4, y - 2.6, 2.8, 3.4, IRON.d, OUT, 0.6);
    rect(c, x - 2, y - 3.2, 4, 1.2, CU.m);
  }
  // słup: lico i bok
  poly(c, [cx - 7, by - 1, cx - 5, by - 25, cx + 3, by - 25, cx + 4, by - 1], ST.m, OUT);
  poly(c, [cx + 4, by - 1, cx + 3, by - 25, cx + 6, by - 26.5, cx + 7.5, by - 2.5], ST.d, OUT);
  line(c, cx - 5.8, by - 2, cx - 4.2, by - 24, ST.h, 1.3);
  for (const y of [by - 7, by - 19]) {
    poly(c, [cx - 7, y + 1.2, cx - 6.8, y - 1.2, cx + 7.6, y - 2.6, cx + 7.8, y], CU.m, OUT, 0.6);
    line(c, cx - 6, y - 0.6, cx - 2, y - 0.9, CU.l, 0.9);
  }
  rect(c, cx - 5.6, by - 14.5, 9.2, 2.4, color);
  // miedziana klatka z rdzeniem esencji
  circle(c, cx, by - 30, 6, 'rgba(159,232,255,0.35)');
  circle(c, cx, by - 30, 3.8, MIST_L, OUT);
  circle(c, cx - 1, by - 31, 1.4, '#ffffff');
  for (const x of [-4, 0, 4]) line(c, cx + x, by - 25, cx + x * 0.55, by - 34.5, CU.m, 1.2);
  line(c, cx - 4.5, by - 26, cx + 4.5, by - 26, CU.d, 1.4);
  circle(c, cx, by - 35, 1.2, CU.l);
  oval(c, cx, by - 14, 13, 4, 'rgba(0,0,0,0)', MIST_L, 0, Math.PI, 1.6);
}

function heart(c: Ctx, color: string): void {
  // Serce Ciszy: kamień serca w miedzianej oprawie między dwoma filarami, na trzech stopniach
  for (let r = 21; r > 4; r -= 4) circle(c, cx, by - 21, r, `rgba(255,${200 + r},${150 + r * 3},${0.12 + (21 - r) / 42})`);
  box(c, 6, 39, by - 4, by, 3, ST.m, ST.d);
  box(c, 9, 36, by - 8, by - 4, 3, ST.l, ST.m);
  box(c, 12, 33, by - 12, by - 8, 3, ST.m, ST.d);
  for (const [x0, x1, y] of [[6, 39, by - 4], [9, 36, by - 8], [12, 33, by - 12]] as const) line(c, x0 + 0.6, y + 0.8, x1 - 0.6, y + 0.8, ST.h, 1);
  // runiczne znaki żarzą się na stopniach
  for (const x of [13, 19, 26, 32]) rect(c, x, by - 2.8, 1.6, 1.8, FORGE.l);
  // filary z miedzianymi czapami i nadproże
  for (const x0 of [13, 28]) {
    box(c, x0, x0 + 5, by - 30, by - 12, 2, ST.l, ST.m);
    litEdge(c, x0, by - 30, by - 12);
    poly(c, [x0 - 0.8, by - 30, x0 + 2.5, by - 34, x0 + 5.8, by - 30], CU.m, OUT);
    poly(c, [x0 + 2.5, by - 34, x0 + 5.8, by - 30, x0 + 3.4, by - 30], CU.v);
    hangBanner(c, x0 + 2.5, by - 26, 4, 8, color, shade(color, -0.35));
  }
  rect(c, 17, by - 29, 12, 2.6, ST.m, OUT, 0.8);
  // kamień serca
  circle(c, cx - 1, by - 19, 7, 'rgba(255,240,190,0.55)');
  poly(c, [cx - 1, by - 27, cx + 4.5, by - 20, cx - 1, by - 12.5, cx - 6.5, by - 20], '#fff3c4', '#3a3020');
  poly(c, [cx - 1, by - 27, cx + 4.5, by - 20, cx - 1, by - 20], '#ffffff');
  poly(c, [cx - 1, by - 12.5, cx + 4.5, by - 20, cx - 1, by - 20], '#ffe39a');
  for (const [x, y] of [[-7, -20], [5, -20], [-1, -28], [-1, -12]] as const) circle(c, cx + x, by + y, 1.2, CU.l, OUT, 0.5);
  circle(c, cx - 1, by - 20, 1.6, '#ffffff');
}

function nets(c: Ctx, color: string): void {
  // sieci mgielne na grubych słupach z kamiennymi stopami, z kołowrotem do zwijania
  for (const x of [8, 40]) {
    box(c, x - 3, x + 3, by - 4, by, 2, ST.m, ST.d);
    rect(c, x - 1.4, by - 28, 2.8, 24, TB.m, OUT, 0.8);
    rect(c, x - 1.4, by - 28, 1, 24, TB.l);
    rect(c, x - 2, by - 22, 4, 1.4, CU.m);
  }
  rect(c, 6, by - 29.5, 36, 2.2, TB.d, OUT, 0.8);
  // splot sieci
  for (let k = 0; k < 5; k++) curve(c, 9.4, by - 25 + k * 4, 24, by - 20 + k * 4, 38.6, by - 25 + k * 4, '#d8d0b0', 1);
  for (let k = 0; k < 7; k++) {
    const x = 12 + k * 4;
    line(c, x, by - 25 + Math.sin(((x - 9) / 30) * Math.PI) * 5, x, by - 8 + Math.sin(((x - 9) / 30) * Math.PI) * 2, '#c9c0a0', 0.9);
  }
  // miedziane pływaki i złapane krople mgły
  for (const x of [14, 24, 34]) circle(c, x, by - 23 + Math.sin(((x - 9) / 30) * Math.PI) * 5, 1.2, CU.l, OUT, 0.5);
  drop(c, 18, by - 14);
  drop(c, 29, by - 11, 1.4);
  drop(c, 23, by - 19, 1.2);
  // kołowrót
  oval(c, 8, by - 13, 2.8, 3.2, TB.l, OUT);
  line(c, 8, by - 13, 3.8, by - 16, CU.m, 1.2);
  flag(c, 8, by - 29, color, 7);
}

function workshop(c: Ctx, color: string): void {
  // warsztat pod łupkiem i butelkowy piec, z którego bije fioletowy dym esencji
  house(c, { x0: 5, x1: 22, base: by - 1, wallH: 9, rh: 8, d: 4, roof: 'slate', color, door: 10, doorPaint: true, wins: [17] });
  // piec
  poly(c, [24, by, 25.5, by - 12, 29.5, by - 24, 34.5, by - 24, 38.5, by - 12, 40, by], ST.m, OUT);
  poly(c, [32, by - 24, 34.5, by - 24, 38.5, by - 12, 40, by, 33, by], ST.d);
  poly(c, [24, by, 25.5, by - 12, 29.5, by - 24, 30.6, by - 24, 27.4, by - 12, 26.4, by], ST.h);
  for (const y of [by - 8, by - 17]) {
    const w = y > by - 12 ? 7.4 : 4.9;
    line(c, cx + 8 - w, y, cx + 8 + w, y, CU.m, 1.6, 'butt');
  }
  rect(c, 28.6, by - 26.5, 6.8, 2.6, ST.dd, OUT, 0.7);
  // fioletowe palenisko i dym esencji
  c.beginPath();
  c.moveTo(29, by);
  c.lineTo(29, by - 4);
  c.arc(32, by - 4, 3, Math.PI, 0);
  c.lineTo(35, by);
  c.closePath();
  c.fillStyle = '#5a3a8a';
  c.fill();
  c.strokeStyle = OUT;
  c.stroke();
  circle(c, 32, by - 3, 2, ESS);
  circle(c, 31.6, by - 3.4, 0.9, '#efe6ff');
  circle(c, 32.5, by - 29.5, 2.8, 'rgba(185,156,255,0.85)');
  circle(c, 35, by - 33, 2.2, 'rgba(185,156,255,0.6)');
  circle(c, 31, by - 34.5, 1.5, 'rgba(185,156,255,0.45)');
  // kowadło i fiolka esencji na ławie
  anvil(c, 18, by + 0.5);
  rect(c, 40.5, by - 5, 4, 1.4, TB.m, OUT, 0.5);
  circle(c, 42.5, by - 6.6, 1.4, ESS, OUT, 0.5);
}

function shrine(c: Ctx, color: string): void {
  // kapliczka przodków: kamienna nisza pod dachem z zieleniejącej miedzi, z ciepłym światłem
  for (const x of [9, 39]) {
    rect(c, x - 1.6, by - 9, 3.2, 8, ST.m, OUT, 0.8);
    rect(c, x - 2.2, by - 11.6, 4.4, 2.8, ST.l, OUT, 0.7);
    circle(c, x, by - 10.2, 1, FORGE.l);
  }
  box(c, 8, 40, by - 3, by, 3, ST.d, ST.dd);
  box(c, 14, 33, by - 20, by - 3, 3, ST.m, ST.d);
  ashlar(c, 14, 33, by - 20, by - 3, ST.d, 4, 5);
  litEdge(c, 14, by - 20, by - 3);
  // dach z patyną
  poly(c, [11.5, by - 19.5, 23.5, by - 31, 35.5, by - 19.5], CU.v, OUT);
  poly(c, [23.5, by - 31, 35.5, by - 19.5, 38.5, by - 21, 26.5, by - 32.5], CU.vd, OUT);
  poly(c, [11.5, by - 19.5, 23.5, by - 31, 23.5, by - 28, 14.5, by - 19.5], '#8cc0aa');
  line(c, 11.5, by - 19.5, 35.5, by - 19.5, CU.m, 1.6);
  circle(c, 23.5, by - 32, 1.3, CU.l);
  // nisza ze światłem
  c.beginPath();
  c.moveTo(19.5, by - 4);
  c.lineTo(19.5, by - 12);
  c.arc(23.5, by - 12, 4, Math.PI, 0);
  c.lineTo(27.5, by - 4);
  c.closePath();
  c.fillStyle = '#3a2a24';
  c.fill();
  c.strokeStyle = OUT;
  c.stroke();
  circle(c, 23.5, by - 10, 4.4, 'rgba(255,214,140,0.5)');
  rect(c, 22, by - 8, 3, 4, ST.l);
  circle(c, 23.5, by - 10, 1.9, FORGE.w);
  // płótno rodu na stopniu
  poly(c, [16, by - 3.5, 31, by - 3.5, 30, by - 0.5, 17, by - 0.5], color, OUT, 0.7);
  line(c, 17, by - 2.2, 30, by - 2.2, shade(color, 0.35), 0.9);
}

function lighthouse(c: Ctx, color: string): void {
  // snop światła nad mgłą
  c.fillStyle = 'rgba(255,240,170,0.5)';
  c.beginPath();
  c.moveTo(27, by - 29);
  c.lineTo(45, by - 35);
  c.lineTo(45, by - 22);
  c.closePath();
  c.fill();
  // smukła kamienna wieża z ciemnymi pasami ciosów
  poly(c, [15, by - 1, 17.5, by - 25, 26.5, by - 25, 29, by - 1], ST.m, OUT);
  poly(c, [29, by - 1, 26.5, by - 25, 29.5, by - 26.5, 32.5, by - 2.5], ST.d, OUT);
  poly(c, [15, by - 1, 17.5, by - 25, 19.5, by - 25, 17.5, by - 1], ST.h);
  for (const y of [by - 8, by - 17]) {
    const t = (by - y) / 24;
    poly(c, [15 + 2.5 * t, y + 2, 15 + 2.5 * t + 0.2, y - 1, 29 - 2.5 * t + 3.4, y - 2.6, 29 - 2.5 * t + 3.4, y + 0.4], ST.dd, OUT, 0.6);
  }
  door(c, 21, by - 1, 4, 6, shade(color, -0.15));
  // galeria z miedzianą balustradą
  poly(c, [14.5, by - 24, 14.5, by - 26.5, 33.5, by - 26.5, 33.5, by - 24], ST.l, OUT);
  line(c, 15, by - 28.5, 33, by - 28.5, CU.m, 1.2);
  // izba latarni i kopuła z patyną
  rect(c, 18, by - 32, 9, 5.6, CU.d, OUT, 0.8);
  rect(c, 19.4, by - 31, 6.2, 4, FORGE.l);
  circle(c, 22.5, by - 29, 1.8, '#ffffff');
  poly(c, [17, by - 32, 22.5, by - 36.5, 28, by - 32], CU.v, OUT);
  poly(c, [17, by - 32, 22.5, by - 36.5, 21, by - 32], '#8cc0aa');
  hangBanner(c, 22, by - 23.5, 5, 7, color, shade(color, -0.35));
}

function mill(c: Ctx, color: string): void {
  // okrągły kamienny młyn ze stromą czapą z łupka; jedno płótno skrzydeł w barwie rodu
  poly(c, [15, by - 1, 16, by - 22, 32, by - 22, 33, by - 1], ST.m, OUT);
  poly(c, [27, by - 1, 28, by - 22, 32, by - 22, 33, by - 1], ST.d);
  poly(c, [15, by - 1, 16, by - 22, 19, by - 22, 18.5, by - 1], ST.h);
  for (const y of [by - 6, by - 11, by - 16]) curve(c, 15.5, y, 24, y + 1.6, 32.5, y, ST.d, 0.9);
  door(c, 22, by - 1, 4, 6.4);
  poly(c, [13.5, by - 21.5, 24, by - 33, 34.5, by - 21.5], SL.m, OUT);
  poly(c, [24, by - 33, 34.5, by - 21.5, 28, by - 21.5], SL.d);
  poly(c, [13.5, by - 21.5, 24, by - 33, 21, by - 23], SL.l);
  line(c, 13.5, by - 21.5, 34.5, by - 21.5, CU.m, 1.4);
  // skrzydła na krzyż ukośny
  const hx = 24;
  const hy = by - 20;
  for (let i = 0; i < 4; i++) {
    const a = Math.PI / 4 + (i * Math.PI) / 2;
    const ex = hx + Math.cos(a) * 15;
    const ey = hy + Math.sin(a) * 13.5;
    line(c, hx, hy, ex, ey, TB.d, 1.8);
    c.save();
    c.translate(hx, hy);
    c.rotate(Math.atan2(ey - hy, ex - hx));
    const len = Math.hypot(ex - hx, ey - hy);
    poly(c, [4.5, 0.8, len, 0.8, len, 4.4, 4.5, 4.4], i === 1 ? color : '#e6dcc6', OUT, 0.7);
    line(c, 4.5 + (len - 4.5) / 2, 0.8, 4.5 + (len - 4.5) / 2, 4.4, TB.m, 0.8);
    c.restore();
  }
  circle(c, hx, hy, 2.2, CU.m, OUT);
  // żarna i worki mąki
  oval(c, 37.5, by - 4.5, 3.4, 4.5, ST.l, OUT);
  circle(c, 37.5, by - 4.5, 1, ST.dd);
  for (const x of [9, 12.5]) {
    oval(c, x, by - 2.8, 2.4, 2.8, '#d8ccae', OUT, 0, Math.PI * 2, 0.7);
    line(c, x - 1, by - 5, x + 1, by - 5, TB.m, 0.9);
  }
}

function bellhouse(c: Ctx, color: string): void {
  // kamienna dzwonnica z otwartą izbą i wielkim spiżowym dzwonem; kręgi tonu odpychają mgłę
  c.strokeStyle = 'rgba(160,230,245,0.8)';
  c.lineWidth = 1.5;
  for (const r of [14, 18.5]) {
    c.beginPath();
    c.arc(24, by - 18, r, -0.5, 0.5);
    c.stroke();
    c.beginPath();
    c.arc(24, by - 18, r, Math.PI - 0.5, Math.PI + 0.5);
    c.stroke();
  }
  box(c, 16, 30, by - 24, by, 4, ST.m, ST.d);
  ashlar(c, 16, 30, by - 24, by - 1, ST.d, 4, 5);
  litEdge(c, 16, by - 24, by);
  // izba dzwonu
  c.beginPath();
  c.moveTo(18.5, by - 10);
  c.lineTo(18.5, by - 18);
  c.arc(23, by - 18, 4.5, Math.PI, 0);
  c.lineTo(27.5, by - 10);
  c.closePath();
  c.fillStyle = '#26232a';
  c.fill();
  c.strokeStyle = OUT;
  c.stroke();
  line(c, 18.5, by - 21, 27.5, by - 21, TB.m, 1.6);
  poly(c, [20.6, by - 19.6, 25.4, by - 19.6, 26, by - 15, 27.6, by - 11.6, 18.4, by - 11.6, 20, by - 15], '#c98f4f', OUT, 0.8);
  poly(c, [20.6, by - 19.6, 22, by - 19.6, 21.4, by - 15, 19.8, by - 11.6, 18.4, by - 11.6, 20, by - 15], '#e8b878');
  circle(c, 23, by - 10.8, 1, '#7a4f2a');
  rect(c, 16, by - 8, 14, 2, color);
  door(c, 23, by - 0.3, 3.6, 5.4);
  // stroma piramida z łupka i miedziany grot
  poly(c, [14, by - 24, 24.5, by - 34.5, 30, by - 24], SL.m, OUT);
  poly(c, [30, by - 24, 24.5, by - 34.5, 34.5, by - 26], SL.d, OUT);
  poly(c, [14, by - 24, 24.5, by - 34.5, 19, by - 24], SL.l);
  line(c, 14, by - 24, 30, by - 24, CU.m, 1.4);
  circle(c, 24.5, by - 35, 1.2, CU.l);
}

function sawmill(c: Ctx, color: string): void {
  // otwarta szopa tartaku na kamiennych słupach, wielka piła tarczowa i stos desek
  for (const x of [8, 22]) box(c, x - 1.6, x + 1.6, by - 14, by, 1.5, ST.m, ST.d);
  poly(c, [4, by - 13, 9, by - 22, 26, by - 22, 31, by - 13], SL.m, OUT);
  poly(c, [4, by - 13, 9, by - 22, 11.5, by - 22, 7, by - 13], SL.l);
  line(c, 4, by - 13, 31, by - 13, CU.m, 1.5);
  line(c, 9, by - 22, 26, by - 22, CU.l, 1.2);
  // kłoda na wózku, sunąca pod piłę
  rect(c, 6, by - 6, 22, 2, TB.d, OUT, 0.6);
  poly(c, [7, by - 6, 7, by - 10, 26, by - 10, 26, by - 6], TB.m, OUT, 0.8);
  line(c, 8, by - 9, 25, by - 9, TB.l, 0.9);
  oval(c, 7, by - 8, 1.6, 2, '#c49a6c', OUT, 0, Math.PI * 2, 0.6);
  // piła tarczowa z zębami i miedzianą piastą, napędzana kołem zębatym
  const sx = 29;
  const sy = by - 12;
  c.fillStyle = IRON.l;
  c.beginPath();
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    const r = i % 2 ? 7.2 : 8.6;
    if (i === 0) c.moveTo(sx + Math.cos(a) * r, sy + Math.sin(a) * r);
    else c.lineTo(sx + Math.cos(a) * r, sy + Math.sin(a) * r);
  }
  c.closePath();
  c.fill();
  c.strokeStyle = OUT;
  c.lineWidth = 1;
  c.stroke();
  circle(c, sx, sy, 5.4, '#b9c0c6');
  oval(c, sx - 2, sy - 2, 2.2, 1.6, '#e2e6e8');
  circle(c, sx, sy, 2, CU.m, OUT, 0.7);
  box(c, 34, 42, by - 6, by, 2, ST.m, ST.d);
  // deski
  for (let k = 0; k < 3; k++) rect(c, 34 - k * 0.5, by - 8.5 - k * 2.1, 10, 2, k % 2 ? '#c49a6c' : '#b08758', OUT, 0.6);
  flag(c, 36.5, by - 14.5, color, 9);
}

function armory(c: Ctx, color: string): void {
  // przysadzista zbrojownia-kuźnia z blankami, jarzące się wrota i tarcze rodu na licu
  chimney(c, 33, by - 27, by - 18);
  box(c, 7, 37, by - 17, by, 4, ST.m, ST.d);
  ashlar(c, 7, 37, by - 17, by - 1, ST.d, 4, 6);
  litEdge(c, 7, by - 17, by);
  boxTop(c, 7, 37, by - 17, 4, ST.dd);
  merlons(c, 7, 37, by - 17, 6, 3.4, 3.4);
  poly(c, [37, by - 17, 37, by - 20.4, 41, by - 22.4, 41, by - 19], ST.d, OUT, 0.8);
  // wrota kuźni
  c.beginPath();
  c.moveTo(18, by);
  c.lineTo(18, by - 8);
  c.arc(22, by - 8, 4, Math.PI, 0);
  c.lineTo(26, by);
  c.closePath();
  c.fillStyle = FORGE.d;
  c.fill();
  c.strokeStyle = OUT;
  c.stroke();
  rect(c, 19.5, by - 8, 5, 8, FORGE.m);
  circle(c, 22, by - 3.5, 1.8, FORGE.w);
  line(c, 17.5, by - 12.6, 26.5, by - 12.6, CU.m, 1.6);
  // prostokątne tarcze w barwie rodu z miedzianym okuciem
  for (const x of [12, 32]) {
    rect(c, x - 3, by - 13, 6, 8, CU.m, OUT, 0.8);
    rect(c, x - 2, by - 12, 4, 6, color);
    rect(c, x - 2, by - 12, 1.4, 6, shade(color, 0.3));
    circle(c, x, by - 9, 0.9, CU.l);
  }
  anvil(c, 41, by + 0.5);
}

function hearthBuilding(c: Ctx, type: string, color: string): void {
  switch (type) {
    case 'hearth': hearth1(c, color); break;
    case 'farm': farm(c, color); break;
    case 'lumber': lumber(c, color); break;
    case 'condenser': condenser(c, color); break;
    case 'barracks': barracks(c, color); break;
    case 'anchor': anchor(c, color); break;
    case 'heart': heart(c, color); break;
    case 'nets': nets(c, color); break;
    case 'workshop': workshop(c, color); break;
    case 'shrine': shrine(c, color); break;
    case 'lighthouse': lighthouse(c, color); break;
    case 'mill': mill(c, color); break;
    case 'bellhouse': bellhouse(c, color); break;
    case 'sawmill': sawmill(c, color); break;
    case 'armory': armory(c, color); break;
    case 'huts': huts(c, 0, color); break;
    default: hearth1(c, color);
  }
}

export function building(c: Ctx, type: string, color: string, _p: Pal): void {
  if (dwarfFacility(c, type, color)) return;
  hearthBuilding(c, type, color);
}

// ------------------------------------------------------------ chaty

/** stos polan pod ścianą */
function woodpile(c: Ctx, x: number, y: number): void {
  for (let k = 0; k < 3; k++) for (let i = 0; i < 3 - k; i++) oval(c, x + i * 2.6 + k * 1.3, y - 1.3 - k * 2.3, 1.4, 1.3, '#b08758', OUT, 0, Math.PI * 2, 0.6);
}

/** niski murek z kamieni polnych */
function stoneFence(c: Ctx, x0: number, x1: number, y: number): void {
  for (let x = x0; x <= x1; x += 2.8) oval(c, x, y - 1.3, 1.7, 1.4, Math.round(x) % 2 ? ST.m : ST.l, OUT, 0, Math.PI * 2, 0.6);
}

export function huts(c: Ctx, v: number, color: string): void {
  switch (v % 6) {
    case 0:
      // dwie kamienne chałupy: łupek i dachówka
      house(c, { x0: 25, x1: 36, base: by - 4, wallH: 7, rh: 7, d: 4, roof: 'tile', color, door: 30, doorPaint: true, chimney: 33 });
      house(c, { x0: 8, x1: 21, base: by - 1, wallH: 8, rh: 8, d: 4, roof: 'slate', color, door: 13, doorPaint: true, wins: [18], chimney: 11, pipe: true });
      break;
    case 1:
      // chałupa z kuźniczym kominem, stos drewna i murek
      house(c, { x0: 12, x1: 29, base: by - 2, wallH: 9, rh: 9, d: 5, roof: 'slate', color, door: 17, doorPaint: true, wins: [24], chimney: 26, pipe: true });
      woodpile(c, 5, by - 1);
      stoneFence(c, 30, 41, by);
      flag(c, 39, by - 2, color, 10);
      break;
    case 2: {
      // dom wkopany w pagórek: kamienne czoło, okrągłe drzwi, komin z darni
      chimney(c, 15, by - 22, by - 14);
      oval(c, 17, by - 2, 14, 13, '#5b6a40', OUT, Math.PI, Math.PI * 2);
      oval(c, 13, by - 9, 7, 4.4, '#71824f');
      oval(c, 24, by - 6, 6, 4, '#4c5a36');
      poly(c, [11, by - 1, 11, by - 9, 23, by - 9, 23, by - 1], ST.m, OUT);
      ashlar(c, 11, 23, by - 9, by - 1, ST.d, 3.6, 5);
      circle(c, 17, by - 4.6, 3.2, shade(color, -0.12), OUT);
      line(c, 17, by - 7.6, 17, by - 1.6, shade(color, -0.4), 0.9);
      circle(c, 18.2, by - 4.6, 0.6, CU.l);
      rect(c, 10, by - 10.4, 14, 1.8, SL.m, OUT, 0.6);
      win(c, 21.3, by - 7.4, 2, 2.2);
      // szopa z dachówką
      house(c, { x0: 31, x1: 39, base: by - 1, wallH: 6, rh: 6, d: 3, roof: 'tile', color, door: 35 });
      break;
    }
    case 3:
      // zwarta zabudowa: wysoki dom, kamienny parter i piętro z bali
      house(c, { x0: 11, x1: 31, base: by - 1, wallH: 17, rh: 10, d: 5, roof: 'slate', color, upper: 9, door: 16, doorPaint: true, wins: [15, 21, 27], chimney: 27, pipe: true });
      win(c, 25, by - 7, 2.6, 3);
      break;
    case 4:
      // dwa wąskie, wysokie domy w pierzei
      house(c, { x0: 7, x1: 19, base: by - 3, wallH: 14, rh: 10, d: 4, roof: 'slate', color, upper: 7, wins: [10, 15], chimney: 9 });
      house(c, { x0: 20, x1: 33, base: by - 1, wallH: 13, rh: 9, d: 5, roof: 'tile', color, door: 25, doorPaint: true, wins: [29, 24], chimney: 30, pipe: true });
      win(c, 11, by - 9, 2.4, 2.8);
      break;
    default: {
      // kamienica z okrągłą wieżyczką pod stożkiem z łupka
      house(c, { x0: 6, x1: 25, base: by - 1, wallH: 15, rh: 9, d: 4, roof: 'tile', color, upper: 8, door: 11, doorPaint: true, wins: [10, 16, 21], chimney: 9 });
      poly(c, [27, by, 27, by - 22, 37, by - 22, 37, by], ST.m, OUT);
      poly(c, [33, by, 33, by - 22, 37, by - 22, 37, by], ST.d);
      poly(c, [27, by, 27, by - 22, 29, by - 22, 29, by], ST.h);
      for (const y of [by - 6, by - 12, by - 18]) curve(c, 27.4, y, 32, y + 1.4, 36.6, y, ST.d, 0.9);
      win(c, 31, by - 17, 2.4, 3);
      poly(c, [25.5, by - 21.5, 32, by - 33, 38.5, by - 21.5], SL.m, OUT);
      poly(c, [32, by - 33, 38.5, by - 21.5, 34, by - 21.5], SL.d);
      line(c, 25.5, by - 21.5, 38.5, by - 21.5, CU.m, 1.4);
      flag(c, 32, by - 32, color, 4);
      win(c, 21, by - 7, 2.4, 3);
    }
  }
}

// ------------------------------------------------------------ ognisko Grodu i Warowni (64×60)

/** hala rodu z wieżą paleniska; base to linia ziemi, s skala wieży */
function keep(c: Ctx, base: number, color: string, tower: number): void {
  // boczny dom kowala z lewej
  house(c, { x0: 4, x1: 15, base: base + 1, wallH: 8, rh: 8, d: 4, roof: 'tile', color, door: 9, doorPaint: true, chimney: 7 });
  // wielka hala
  house(c, { x0: 15, x1: 42, base, wallH: 12, rh: 11, d: 6, roof: 'slate', color, wins: [19, 24, 38], chimney: 20, pipe: false });
  c.beginPath();
  c.moveTo(28, base);
  c.lineTo(28, base - 6);
  c.arc(31.5, base - 6, 3.5, Math.PI, 0);
  c.lineTo(35, base);
  c.closePath();
  c.fillStyle = FORGE.d;
  c.fill();
  c.strokeStyle = OUT;
  c.stroke();
  rect(c, 29.4, base - 6.5, 4.2, 6.2, FORGE.m);
  circle(c, 31.5, base - 2.8, 1.4, FORGE.w);
  hangBanner(c, 24, base - 11, 4.4, 8, color, shade(color, -0.35));
  // wieża paleniska
  const top = base - tower;
  box(c, 43, 53, top, base + 1, 4, ST.m, ST.d);
  ashlar(c, 43, 53, top, base, ST.d, 4, 5);
  litEdge(c, 43, top, base + 1);
  boxTop(c, 42, 54, top, 4, ST.l);
  rect(c, 42, top - 1.8, 12, 2, CU.m, OUT, 0.6);
  poly(c, [54, top + 0.2, 54, top - 1.8, 58, top - 3.8, 58, top - 1.8], CU.d, OUT, 0.6);
  oval(c, 50, top - 3, 4, 1.7, FORGE.d);
  circle(c, 50, top - 3.6, 2, FORGE.l);
  circle(c, 52.5, top - 7, 2.2, 'rgba(160,156,152,0.6)');
  hangBanner(c, 48, top + 3, 5.4, 10, color, shade(color, -0.35));
  win(c, 48, base - 9, 2.6, 3.4);
  door(c, 48, base + 0.8, 3.6, 5, shade(color, -0.15));
  flag(c, 44, top - 1, color, 8);
}

/** kwadratowa baszta z miedzianym hełmem */
function bastion(c: Ctx, x0: number, x1: number, top: number, bot: number, color: string, banner = false): void {
  box(c, x0, x1, top, bot, 3, ST.m, ST.d);
  ashlar(c, x0, x1, top, bot - 1, ST.d, 4, 4);
  litEdge(c, x0, top, bot);
  const mx = (x0 + x1) / 2 + 1.5;
  poly(c, [x0 - 1, top + 0.5, mx, top - 9, x1 + 1, top + 0.5], CU.m, OUT);
  poly(c, [mx, top - 9, x1 + 1, top + 0.5, x1 + 4, top - 1.2], CU.d, OUT);
  poly(c, [x0 - 1, top + 0.5, mx, top - 9, mx - 1, top + 0.5], CU.l);
  line(c, mx + 1.4, top - 5, x1 - 0.4, top - 0.4, CU.v, 1.4);
  circle(c, mx, top - 9.5, 1.1, CU.l);
  rect(c, (x0 + x1) / 2 - 1, top + 4, 2, 3.4, '#26232a');
  if (banner) hangBanner(c, (x0 + x1) / 2, top + 9, 4, 6, color, shade(color, -0.35));
}

export function hearth(c: Ctx, level: number, color: string): void {
  if (level < 3) {
    keep(c, 49, color, 30);
    // kowadło i kosz z węglem przed halą
    anvil(c, 22, 51);
    rect(c, 38, 48, 4, 3, IRON.m, OUT, 0.6);
    circle(c, 40, 47.5, 1.6, FORGE.m);
    return;
  }
  // Warownia: tylne baszty, hala na tarasie, gruby kamienny mur z basztami z przodu
  bastion(c, 4, 11, 22, 40, color);
  bastion(c, 50, 57, 20, 40, color);
  poly(c, [10, 38, 10, 31, 51, 31, 51, 38], ST.d, OUT);
  merlons(c, 11, 49, 31, 7, 2.8, 2.8, ST.m);
  keep(c, 43, color, 31);
  // przedni mur
  box(c, 6, 55, 41, 54, 0, ST.m, ST.d);
  ashlar(c, 6, 55, 41, 53, ST.d, 4, 6);
  litEdge(c, 6, 41, 54);
  line(c, 6.5, 46.5, 54.5, 46.5, CU.m, 1.4);
  line(c, 6.5, 49.5, 54.5, 49.5, color, 1.6);
  merlons(c, 7, 52.5, 41, 10, 2.8, 3);
  // brama w baszcie bramnej
  box(c, 25, 39, 35, 55, 2, ST.l, ST.m);
  ashlar(c, 25, 39, 35, 54, ST.d, 4, 5);
  litEdge(c, 25, 35, 55);
  merlons(c, 25, 39, 35, 4, 2.8, 3.2);
  c.beginPath();
  c.moveTo(28.5, 55);
  c.lineTo(28.5, 46);
  c.arc(32, 46, 3.5, Math.PI, 0);
  c.lineTo(35.5, 55);
  c.closePath();
  c.fillStyle = TB.m;
  c.fill();
  c.strokeStyle = OUT;
  c.stroke();
  line(c, 32, 54.6, 32, 43.2, TB.d, 0.9);
  for (const y of [47.5, 51.5]) {
    rect(c, 28.8, y, 6.4, 1.2, CU.m);
  }
  hangBanner(c, 32, 36.5, 4.6, 6, color, shade(color, -0.35));
  // przednie baszty
  bastion(c, 3, 11, 33, 56, color, true);
  bastion(c, 49, 57, 33, 56, color, true);
}
