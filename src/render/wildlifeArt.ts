// Dzikie stworzenia między osadami (CRE-02): sylwetki i pozy. Rysujemy w pełnej skali, pixelCanvas
// pomniejsza ×0,5 i dodaje ciemny kontur, tak jak jednostki ras. Światło z lewej i z góry, przygaszone
// barwy łąk, boru, żwiru i szkła. Stworzenia patrzą w prawo (renderer odbija je w marszu w lewo).
// Oswojone (ogar z Psiarni, uwolniony Szczudlarz) dostają obrożę albo uprząż w barwie właściciela.
import { circle, curve, footShadow, line, oval, poly, shade, type Ctx } from './races/types';
import { drawBoulderTroll, drawOldTreant } from './elderCreatures';

/**
 * klatki: postój, dwa kroki biegu, cios, wypas, leżenie, szarża (dwie), zakopany, wychodzenie;
 * drzewiec: w korzeniach, uśpiony w korzeniach, zapuszczanie albo wyrywanie korzeni
 */
export type WildPose = 'idle' | 'step' | 'step2' | 'strike' | 'graze' | 'rest' | 'rage' | 'rage2' | 'buried' | 'rise' | 'root' | 'sleep' | 'dig';

/** płótno w skali 1 (renderer mnoży przez rozmiar jednostki); foot: wiersz, na którym stoją stopy */
export const WILD_CANVAS: Record<string, { w: number; h: number; foot: number }> = {
  palehorn: { w: 38, h: 36, foot: 33 },
  dusk_hound: { w: 38, h: 30, foot: 26 },
  pack_mother: { w: 38, h: 30, foot: 26 },
  moss_aurochs: { w: 44, h: 34, foot: 31 },
  gravel_crawler: { w: 34, h: 24, foot: 20 },
  glass_lurker: { w: 34, h: 32, foot: 27 },
  stilt_strider: { w: 34, h: 47, foot: 44 },
  boulder_troll: { w: 56, h: 44, foot: 40 },
  treant: { w: 48, h: 60, foot: 56 },
};

/** klatki, które dany stwór naprawdę ma (reszta przechodzi na najbliższą) */
export const WILD_FRAMES: Record<string, readonly WildPose[]> = {
  palehorn: ['idle', 'step', 'step2', 'graze'],
  dusk_hound: ['idle', 'step', 'step2', 'strike', 'rest'],
  pack_mother: ['idle', 'step', 'step2', 'strike', 'rest'],
  moss_aurochs: ['idle', 'step', 'step2', 'strike', 'graze', 'rage', 'rage2'],
  gravel_crawler: ['idle', 'step', 'step2', 'strike', 'buried', 'rise'],
  glass_lurker: ['idle', 'step', 'step2', 'strike', 'buried', 'rise'],
  stilt_strider: ['idle', 'step', 'step2', 'strike'],
  boulder_troll: ['idle', 'step', 'step2', 'strike', 'rest', 'rage', 'rage2'],
  treant: ['idle', 'step', 'step2', 'strike', 'root', 'sleep', 'dig'],
};

/** wszystkie klatki stworzenia (do przygotowania tekstur przed pierwszym spotkaniem) */
export function wildFrames(type: string): readonly WildPose[] {
  return WILD_FRAMES[type] ?? ['idle'];
}

export function wildFrame(type: string, pose: WildPose): WildPose {
  const f = WILD_FRAMES[type];
  if (!f || f.includes(pose)) return pose;
  if (pose === 'rage') return f.includes('step') ? 'step' : 'idle';
  if (pose === 'rage2') return 'step2';
  if (pose === 'sleep' && f.includes('root')) return 'root';
  return 'idle';
}

const D = '#1b1622';

/** noga z kolanem: biodro → kolano → stopa */
function leg(c: Ctx, hx: number, hy: number, kx: number, ky: number, fx: number, fy: number, col: string, w: number): void {
  c.strokeStyle = col;
  c.lineWidth = w;
  c.lineCap = 'round';
  c.lineJoin = 'round';
  c.beginPath();
  c.moveTo(hx, hy);
  c.lineTo(kx, ky);
  c.lineTo(fx, fy);
  c.stroke();
  c.lineCap = 'butt';
}

function glow(c: Ctx, x: number, y: number, r: number, col: string): void {
  c.globalAlpha = 0.35;
  circle(c, x, y, r * 2.2, col);
  c.globalAlpha = 1;
  circle(c, x, y, r, col);
}

// ---------------------------------------------------------------- Bladoróg

function palehorn(c: Ctx, pose: WildPose): void {
  const gy = 33;
  footShadow(c, 18, gy, 11);
  const graze = pose === 'graze';
  const body = '#b3ae9e', back = '#8f8a7c', belly = '#d6d0be', legC = '#7a7569', far = '#5f5b52', horn = '#e6e0c6';
  // nogi: w biegu wyciągnięte (step) i podkulone (step2)
  const run = pose === 'step' ? 1 : pose === 'step2' ? -1 : 0;
  const lift = pose === 'step2' ? 2 : 0;
  const legs = (near: boolean) => {
    const col = near ? legC : far;
    const o = near ? 0 : 2;
    // tylne
    leg(c, 11 + o, 23, 10 + o - run * 2, 28, 10 + o - run * 4, gy - lift, col, 1.6);
    // przednie
    leg(c, 23 + o, 23, 24 + o + run * 2, 28 - lift, 23 + o + run * 4, gy - lift, col, 1.6);
    for (const x of [10 + o - run * 4, 23 + o + run * 4]) line(c, x - 0.6, gy - lift, x + 0.9, gy - lift, near ? '#3b352e' : '#2f2a25', 1.4);
  };
  legs(false);
  // tułów
  poly(c, [8, 19, 10, 15, 16, 14, 22, 14.5, 26, 16, 27, 20, 25, 24, 18, 25, 11, 24.5, 8, 22], body, D, 0.8);
  poly(c, [9, 17, 10.5, 15, 16, 14, 22, 14.5, 25.5, 16, 22, 16.6, 16, 16.4, 11, 17.4], back);
  poly(c, [11, 23.6, 18, 24.2, 24.5, 23, 25.5, 21, 18, 22.5, 12, 22], belly);
  for (const [x, y] of [[13, 16.6], [17, 16.2], [21, 16.8], [15, 18.4], [19.5, 18.6]]) circle(c, x, y, 0.85, '#dcd6c3');
  // biały zad i krótki ogon
  oval(c, 8.8, 18.5, 1.8, 2.6, '#ece6d4');
  line(c, 8, 16.6, 6.4, 18.6, '#9a9484', 1.4);
  legs(true);
  if (graze) {
    // łeb przy ziemi
    poly(c, [23, 17, 27, 20, 30, 25, 28.5, 27, 24.5, 21.5], '#a9a493', D, 0.7);
    poly(c, [28, 25, 30.5, 24, 34, 28, 34, 30.5, 31.5, 30.8, 28.5, 28.5], '#bdb8a7', D, 0.7);
    circle(c, 33.6, 30, 0.7, '#3b352e');
    circle(c, 30.6, 26.2, 0.75, D);
    poly(c, [28.6, 25.4, 26.4, 23.6, 28.8, 24.2], '#9a9484');
    // rogi skierowane w przód
    curve(c, 29.5, 24.6, 26.5, 20.5, 28.5, 17.5, horn, 1.3);
    line(c, 27.2, 21.2, 25.3, 20.2, horn, 1);
    curve(c, 30.5, 24.2, 30, 20, 32.5, 18, shade(horn, -0.12), 1.1);
    circle(c, 28.5, 17.5, 0.75, '#fbf5dd');
    circle(c, 32.5, 18, 0.65, '#fbf5dd');
    // kęp trawy przy pysku
    for (const x of [31, 33, 35]) line(c, x, gy, x + 0.6, gy - 2.2, '#6f7f57', 0.9);
    return;
  }
  // szyja i łeb uniesiony
  poly(c, [23, 17, 26, 11, 29, 9, 30.4, 12, 27.4, 18], '#aaa594', D, 0.7);
  line(c, 24, 16, 27, 10.5, '#d0cab8', 0.9);
  poly(c, [28, 8, 31, 7.5, 35, 10, 35.6, 11.6, 32, 12.2, 29, 12], '#bdb8a7', D, 0.7);
  circle(c, 35.1, 11, 0.7, '#3b352e');
  circle(c, 31.2, 9.3, 0.8, D);
  poly(c, [28.6, 8.2, 26.2, 6.6, 28.6, 7.2], '#9a9484', D, 0.5);
  // wysokie, blade rogi w kształcie liry, z odgałęzieniami i jaśniejszymi końcami
  curve(c, 29.4, 7.8, 24.4, 6.2, 25.4, 0.8, horn, 1.5);
  line(c, 25.8, 5, 22.6, 3.6, horn, 1.1);
  line(c, 25, 2.8, 23, 0.8, horn, 1);
  curve(c, 30.6, 7.4, 32.6, 3.6, 35.6, 1.2, shade(horn, -0.14), 1.3);
  line(c, 32.4, 4, 35.4, 4.4, shade(horn, -0.14), 1);
  circle(c, 25.4, 0.9, 0.85, '#fbf5dd');
  circle(c, 35.6, 1.2, 0.75, '#fbf5dd');
}

// ---------------------------------------------------------------- Ogar Zmierzchu i Stara Wadera

function hound(c: Ctx, pose: WildPose, mother: boolean, color: string | null): void {
  const gy = 26;
  const body = mother ? '#66616e' : '#504b5b', belly = mother ? '#8c8695' : '#6b6577', dark = mother ? '#413c49' : '#312d3b';
  const legC = mother ? '#514c59' : '#3e3a48', far = mother ? '#3c3843' : '#2d2a35', head = mother ? '#716b78' : '#5a5466';
  const eye = mother ? '#ffc25e' : '#f0a14c';
  if (pose === 'rest') {
    footShadow(c, 18, gy, 13);
    // leży na boku, łeb uniesiony, uszy czujnie w górze
    curve(c, 8, 21.6, 2.6, 22.4, 3.4, 25.4, '#3e3949', 2.6);
    poly(c, [5, 23, 8, 19, 15, 17.6, 22, 18, 26, 19.6, 26.6, 23.6, 22, 25.6, 8, 25.6, 5, 24.6], body, D, 0.8);
    poly(c, [7, 21, 9, 19, 15, 17.8, 22, 18.2, 25, 19.6, 18, 20.2, 11, 20.4], dark);
    for (let x = 10; x <= 22; x += 2) poly(c, [x, 18.6, x + 1, 16.6, x + 2, 18.6], dark);
    if (mother) line(c, 10, 18.6, 22, 18.8, '#b0aab1', 1);
    poly(c, [18, 25.6, 20, 23.6, 26, 23.6, 26, 25.6], belly);
    line(c, 23, 25, 33, 25.4, legC, 1.9);
    line(c, 22, 25.8, 31.6, 26, far, 1.6);
    poly(c, [23.6, 19, 26.4, 15.6, 29.6, 15, 33.6, 16.6, 35.6, 17.6, 35.4, 19, 31, 19.6, 26.6, 21.4], head, D, 0.7);
    poly(c, [24.8, 16.8, 25.2, 11.4, 27.8, 15.8], dark, D, 0.5);
    poly(c, [27, 15.6, 28.6, 11, 29.8, 15.4], dark, D, 0.5);
    poly(c, [31, 17.6, 35.6, 17.6, 35.4, 19, 31.6, 19.4], mother ? '#b0aab1' : '#3b3646');
    circle(c, 35.2, 18, 0.7, D);
    glow(c, 29.4, 16.6, 0.7, eye);
    if (mother) line(c, 30.6, 15.6, 32.4, 18.8, '#e0d0c2', 0.8);
    if (color) line(c, 24.6, 16.4, 25.8, 20.8, color, 1.7);
    return;
  }
  footShadow(c, 18, gy, 11);
  const L = pose === 'strike' ? 2 : 0;
  const run = pose === 'step' ? 1 : pose === 'step2' ? -1 : 0;
  const lift = pose === 'step2' || pose === 'strike' ? 1.5 : 0;
  const legs = (near: boolean) => {
    const col = near ? legC : far;
    const o = near ? 0 : 1.6;
    // tylne: wysoki, ugięty staw skokowy
    leg(c, 9 + o, 16, 6.6 + o - run * 2, 21.4, 8.6 + o - run * 5 - L, gy - (pose === 'step' ? 1 : 0), col, 2);
    // przednie: długie i proste
    leg(c, 22 + o + L, 16.4, 22.6 + o + run * 2.4 + L, 21.4 - lift, 23 + o + run * 5 + L * 1.5, gy - lift, col, 1.8);
  };
  legs(false);
  // długi, opuszczony ogon
  curve(c, 7.6, 13.6, 2.4, 14.6 - run, 1.6, 19.6, '#3e3949', 2.8);
  line(c, 1.8, 18.6, 1.6, 20.2, mother ? '#b0aab1' : '#76699a', 1.6);
  // smukły tułów z głęboką piersią i podkasanym brzuchem
  poly(c, [7, 13.4, 12, 12, 20, 11.4, 24.6 + L, 12.2, 26.4 + L, 15.6, 24 + L, 19.4, 20, 18.2, 15, 17, 10, 17.2, 7.4, 16.2], body, D, 0.8);
  poly(c, [20, 18, 24 + L, 19.2, 25.8 + L, 16.4, 22 + L, 16, 18, 16.6], belly);
  // grzywa: najeżone włosie wzdłuż grzbietu, najgęstsze na karku
  for (let x = 9; x <= 22.5; x += 1.6) {
    const h = 1.6 + (x - 9) / 13.5 * (mother ? 3.4 : 2.4);
    poly(c, [x, 12.6, x + 0.9 + L * (x / 22), 12.2 - h, x + 1.7, 12.4], dark);
  }
  if (mother) {
    line(c, 9, 12.2, 22, 11.4, '#b0aab1', 1.2);
    for (const x of [13, 17]) line(c, x, 13.2, x + 1, 15.6, '#8a8496', 0.7);
  }
  legs(true);
  // łeb: długi pysk, wysokie, ostre uszy i oczy w kolorze zmierzchu
  const hx = L * 1.6, hy = pose === 'strike' ? 1.6 : 0;
  const H = (pts: number[]) => pts.map((v, i) => v + (i % 2 ? hy : hx));
  poly(c, H([24, 12.4, 26.4, 9.6, 29.4, 9.4, 33, 10.8, 36.4, 11.6, 36.6, 13, 32, 13.8, 27.4, 15.4]), head, D, 0.7);
  poly(c, H([25, 10.6, 25.4, 5, 28, 9.6]), dark, D, 0.5);
  poly(c, H([27.4, 9.6, 29, 5.4, 30.2, 9.8]), dark, D, 0.5);
  poly(c, H([31, 12.2, 36.4, 11.6, 36.6, 13, 32, 13.6]), mother ? '#b0aab1' : '#3b3646');
  circle(c, 36.2 + hx, 12.2 + hy, 0.7, D);
  glow(c, 29.6 + hx, 11 + hy, 0.8, eye);
  if (mother) line(c, 31 + hx, 9.8 + hy, 33 + hx, 13.2 + hy, '#e0d0c2', 0.8);
  else poly(c, H([26.6, 14.8, 29.6, 13.8, 28.4, 16.4]), '#7c7489');
  if (pose === 'strike') {
    // rozwarte szczęki
    poly(c, H([29.6, 13.8, 35.4, 13.6, 34.4, 16.4, 30.6, 15.6]), '#3b3646', D, 0.6);
    line(c, 31 + hx, 13.8 + hy, 35 + hx, 13.6 + hy, '#e8e0cc', 0.8);
  }
  if (color) {
    // obroża oswojonego ogara
    line(c, 24.8 + hx, 11.8 + hy, 26.8 + hx, 15.6 + hy, color, 1.9);
    circle(c, 26.6 + hx, 16.4 + hy, 0.85, '#d9c27a');
  }
}

// ---------------------------------------------------------------- Omszały Tur

function aurochs(c: Ctx, pose: WildPose): void {
  const gy = 31;
  footShadow(c, 21, gy, 17);
  const hide = '#5c4d40', hideDark = '#463b32', hideLight = '#76654f', moss = '#5a6d44', mossLight = '#859a5c', mossDark = '#3f5034';
  const horn = '#d9cfb0', hornFar = '#b6ac8f';
  const rage = pose === 'rage' || pose === 'rage2';
  const run = pose === 'step' || pose === 'rage' ? 1 : pose === 'step2' || pose === 'rage2' ? -1 : 0;
  const legs = (near: boolean) => {
    const col = near ? hideDark : '#352c25';
    const o = near ? 0 : 3;
    for (const [x, d] of [[9 + o, -run], [27 + o, run]] as const) {
      leg(c, x, 21, x + d * 1.5, 26.5, x + d * 3, gy, col, 3.4);
      line(c, x + d * 3 - 1.6, gy - 0.4, x + d * 3 + 1.6, gy - 0.4, '#241e1a', 1.6);
    }
  };
  legs(false);
  // ogon z kępką
  curve(c, 6, 13, 3, 16, 3.6, 21, hideDark, 1.3);
  oval(c, 3.6, 21.6, 1.1, 1.6, mossDark);
  // potężny tułów z garbem na karku
  poly(c, [5, 16, 7, 11, 14, 9, 22, 8, 27, 5.5, 31, 7, 33, 12, 33, 19, 30, 23.5, 22, 24, 12, 24, 6, 21.5], hide, D, 0.9);
  poly(c, [6, 20, 12, 23, 22, 23, 30, 22.8, 32.6, 19, 26, 20, 16, 20.4, 8, 18.6], hideDark);
  poly(c, [27, 9, 31, 8, 32.6, 13, 31, 17, 28, 14], hideLight);
  // płaszcz mchu na grzbiecie i karku, z paprociami i jasnymi kwiatkami
  poly(c, [6, 14, 8, 10, 14, 8, 21, 7.5, 26, 4.5, 31, 6, 33, 10, 31, 12.4, 27, 11.6, 24, 13.2, 20, 12.2, 16, 13.8, 12, 13, 9, 15], moss, D, 0.6);
  poly(c, [9, 10.6, 14, 8.6, 21, 8, 25.6, 5.6, 29, 6, 24, 8.4, 18, 9.6, 12, 10.6], mossLight);
  for (const [x0, y0, y1] of [[10, 14.2, 18], [13.4, 13.2, 17.4], [17.6, 13.6, 18.6], [21.4, 12.6, 16.2], [25, 12.6, 17.2], [29.4, 12, 15.2]]) line(c, x0, y0, x0 + 0.4, y1 - (rage ? 2.5 : 0), mossDark, 1.1);
  for (const [x, y] of [[13, 8.6], [19, 7.8], [24.2, 6.4]]) {
    curve(c, x, y, x - 1.2, y - 2.6, x - 3, y - 3.4, '#7d9452', 0.9);
    curve(c, x, y, x + 1.2, y - 2.6, x + 2.6, y - 3.6, '#6d8447', 0.9);
  }
  for (const [x, y] of [[11, 10.2], [16.4, 9.2], [22, 8.4], [28.4, 7]]) circle(c, x, y, 0.75, '#d8d4ad');
  // grzybki przy ogonie
  line(c, 8.6, 11.4, 8.6, 9.4, '#c9bfa0', 0.8);
  oval(c, 8.6, 9.2, 1.5, 0.8, '#b79b6c');
  legs(true);
  // łeb: nisko, ciężkie czoło z grzywką mchu
  if (pose === 'graze') {
    poly(c, [31, 13, 35, 15, 38.6, 22, 38.6, 28.4, 35, 29.4, 32, 25, 30.6, 18], '#4e4137', D, 0.8);
    oval(c, 36.4, 28, 2.6, 1.6, '#6f5e4c');
    circle(c, 35.6, 19.6, 0.7, '#c9b98a');
    poly(c, [31.6, 15, 35.4, 15.6, 37, 18.6, 33, 18], moss);
    curve(c, 35, 16.6, 40.8, 15.6, 41.6, 10.6, horn, 2.2);
    curve(c, 33.4, 16, 31, 11.6, 33.2, 8.6, hornFar, 1.8);
    for (const x of [38, 40.4, 42]) line(c, x, gy, x + 0.6, gy - 2.6, '#6f7f57', 1);
    return;
  }
  if (rage) {
    // pochylony łeb, rogi do przodu, rozżarzone oko i para z nozdrzy
    poly(c, [31, 13, 36, 14, 41, 18.4, 42, 23.6, 39, 25.4, 35, 23.6, 32, 19.6], '#4e4137', D, 0.8);
    oval(c, 40, 23.6, 2.4, 1.6, '#6f5e4c');
    poly(c, [32, 14, 36, 14.4, 38, 17, 33.6, 17], moss);
    glow(c, 36.6, 17, 0.9, '#ff8a4a');
    curve(c, 36.6, 15, 42.6, 15.4, 43.6, 10.6, horn, 2.4);
    curve(c, 34.6, 14.2, 37.6, 9.4, 40.6, 9, hornFar, 2);
    circle(c, 43.6, 10.6, 0.8, '#3a3128');
    c.globalAlpha = 0.55;
    oval(c, 43, 26.4, 1.6, 1.1, '#d4dad3');
    oval(c, 41, 27.6, 1.3, 0.9, '#d4dad3');
    c.globalAlpha = 1;
    return;
  }
  const up = pose === 'strike' ? -3 : 0;
  poly(c, [31, 11 + up, 36, 10 + up, 40, 13 + up, 41, 18 + up, 38.6, 20.6 + up, 35, 20 + up, 32, 17], '#4e4137', D, 0.8);
  oval(c, 39, 18.6 + up, 2.6, 1.8, '#6f5e4c');
  circle(c, 40.2, 18.2 + up, 0.5, '#2a221c');
  circle(c, 36, 13.2 + up, 0.7, '#c9b98a');
  poly(c, [31.6, 11 + up, 35.6, 10.4 + up, 37.4, 12.4 + up, 33, 13 + up], moss);
  curve(c, 35.4, 11 + up, 41, 10 + up, 41.6, 4.4 + up, horn, 2.4);
  circle(c, 41.6, 4.4 + up, 0.8, '#3a3128');
  curve(c, 34, 10.4 + up, 31, 6 + up, 33.4, 2.6 + up, hornFar, 2);
}

// ---------------------------------------------------------------- Żwirołaz

const GRAVEL = ['#6f6c63', '#878377', '#a09b8d'];

function crawlerBody(c: Ctx, pose: WildPose): void {
  const gy = 20;
  const run = pose === 'step' ? 1 : pose === 'step2' ? -1 : 0;
  // krótkie nogi, po trzy z każdej strony
  for (const [i, x] of [10, 16, 22].entries()) {
    const d = (i % 2 ? -run : run) * 1.6;
    line(c, x + 1.5, 16, x + 2.5 + d, gy, '#3b3833', 1.4);
  }
  // ogon
  oval(c, 5.6, 15.6, 3, 2.6, GRAVEL[0], D, 0, Math.PI * 2, 0.6);
  // segmenty pancerza: od tyłu do przodu, coraz jaśniejsze
  for (let i = 0; i < 4; i++) {
    const x = 9 + i * 4.6, r = 4.6 + (i === 2 ? 0.6 : 0);
    oval(c, x, 13.6, r, r * 0.95, GRAVEL[i % 3], D, Math.PI, Math.PI * 2, 0.7);
    oval(c, x, 13.6, r, 3, GRAVEL[i % 3]);
    curve(c, x - r + 1, 12.4, x, 8.4 - (i === 2 ? 0.6 : 0), x + r - 1, 12.4, '#bcb6a5', 0.7);
    for (let k = 0; k < 3; k++) circle(c, x - 2 + k * 2, 12.2 - (k % 2) * 1.6, 0.45, k % 2 ? '#c4bda9' : '#5a574f');
  }
  // bursztynowe żyłki na grzbiecie
  for (const [x, y] of [[13, 10.4], [20.2, 9.8]]) {
    circle(c, x, y, 1.1, '#d79a3e');
    circle(c, x - 0.3, y - 0.3, 0.45, '#f5c66a');
  }
  oval(c, 17, 16.6, 11, 1.6, '#55534c');
  for (const [i, x] of [10, 16, 22].entries()) {
    const d = (i % 2 ? run : -run) * 1.6;
    line(c, x, 16.4, x - 0.6 + d, gy, '#4a4740', 1.6);
  }
  // łeb z żuwaczkami i bursztynowymi oczami
  poly(c, [25, 11.4, 29, 11.8, 31.4, 14.4, 30.6, 17.4, 26, 17.6, 24.6, 14.4], '#57544c', D, 0.7);
  const open = pose === 'strike' ? 1.4 : 0;
  line(c, 30.4, 15.6, 33 + open * 0.4, 14.6 - open, '#c9b48a', 1);
  line(c, 30.4, 16.8, 33 + open * 0.4, 17.6 + open, '#c9b48a', 1);
  glow(c, 28.6, 13.4, 0.6, '#f2b544');
  glow(c, 30.2, 14.2, 0.5, '#f2b544');
}

function gravelMound(c: Ctx, cx: number, gy: number, rx: number, h: number): void {
  oval(c, cx, gy - 1, rx, h, '#7a766b', D, Math.PI, Math.PI * 2, 0.7);
  oval(c, cx, gy - 1, rx, 1.6, '#6a675e');
  oval(c, cx - rx * 0.25, gy - 1 - h * 0.55, rx * 0.45, h * 0.3, '#9b9687');
  for (let k = 0; k < 9; k++) {
    const x = cx - rx + 1 + ((k * 7) % (rx * 2 - 1)), y = gy - 1 - ((k * 5) % Math.max(1, h)) * 0.8;
    circle(c, x, y, 0.6 + (k % 3) * 0.25, k % 2 ? '#a59f90' : '#5d5a52');
  }
}

function crawler(c: Ctx, pose: WildPose): void {
  const gy = 20;
  if (pose === 'buried') {
    // kopczyk żwiru, z którego wyglądają dwa bursztynowe punkty
    footShadow(c, 17, gy, 12);
    gravelMound(c, 17, gy, 11, 5);
    glow(c, 22.4, gy - 3.4, 0.55, '#f2b544');
    glow(c, 24.2, gy - 3, 0.5, '#f2b544');
    for (const [x, y] of [[6, gy - 0.6], [29, gy - 0.4], [27, gy - 1.6]]) circle(c, x, y, 0.8, '#8f8a7d');
    return;
  }
  footShadow(c, 17, gy, 12);
  if (pose === 'rise') {
    crawlerBody(c, 'idle');
    // wyłazi spod żwiru: dolna połowa jeszcze w kopcu, kamyki pryskają w górę
    gravelMound(c, 17, gy + 0.4, 14, 3.4);
    for (const [x, y] of [[8, 5], [14, 3], [21, 4], [27, 6], [11, 8], [24, 2.4]]) circle(c, x, y, 0.75, '#9b9687');
    return;
  }
  if (pose === 'strike') {
    c.save();
    c.translate(6, gy);
    c.rotate(-0.16);
    c.translate(-6, -gy);
    crawlerBody(c, pose);
    c.restore();
    return;
  }
  crawlerBody(c, pose);
}

// ---------------------------------------------------------------- Odłamnik

const GLASS = { body: '#7fa7a5', light: '#c3e2dc', dark: '#4d6f70', violet: '#8679a3', eye: '#effcff' };

function shard(c: Ctx, x: number, gy: number, w: number, h: number, lean: number, light: boolean): void {
  poly(c, [x - w / 2, gy, x + lean, gy - h, x + w / 2, gy], light ? GLASS.light : GLASS.body, D, 0.6);
  poly(c, [x + lean * 0.4, gy - h * 0.4, x + lean, gy - h, x + w / 2, gy], light ? GLASS.body : GLASS.dark);
}

function lurkerBody(c: Ctx, pose: WildPose): void {
  const gy = 27;
  const run = pose === 'step' ? 1 : pose === 'step2' ? -1 : 0;
  const farLeg = shade(GLASS.dark, -0.25);
  // cztery długie, kanciaste nogi unoszą ciało wysoko jak u pająka
  leg(c, 11, 17, 6 + run, 15, 3.6 - run * 2, gy, farLeg, 1.3);
  leg(c, 18, 16, 23.4 - run, 14.4, 25.4 + run * 2, gy, farLeg, 1.3);
  // odwłok: kryształ odchylony w tył
  poly(c, [4, 15, 7.6, 10.6, 13.6, 10.4, 16.4, 14.4, 13, 18.6, 7, 18.4], GLASS.dark, D, 0.7);
  poly(c, [7.6, 10.6, 13.6, 10.4, 11.6, 14, 6.4, 14.6], GLASS.body);
  poly(c, [8.4, 16.4, 13, 15.6, 11.6, 18.2], GLASS.violet);
  // tułów
  poly(c, [14, 12, 19.4, 9.2, 24, 10.6, 24, 15.6, 18.4, 17.6], GLASS.body, D, 0.7);
  poly(c, [15, 12.4, 19.4, 9.6, 20.6, 12.6], GLASS.light);
  // wysokie kolce na grzbiecie
  for (const [x, h, l] of [[7, 8, -1.6], [10.6, 10.4, 0], [14.6, 8.4, 1.4], [18.4, 5.6, 2]] as const) {
    poly(c, [x, 12, x + 1.1 + l, 12 - h, x + 2.8, 11.4], GLASS.light, D, 0.6);
    poly(c, [x + 1.5, 11.8, x + 1.1 + l, 12 - h, x + 2.8, 11.4], GLASS.body);
  }
  leg(c, 9, 17.6, 5 - run, 16.4, 2.6 + run * 2.4, gy, GLASS.dark, 1.6);
  leg(c, 16, 16.6, 21 + run, 15.4, 22.4 - run * 2.4, gy, GLASS.dark, 1.6);
  for (const x of [2.6 + run * 2.4, 22.4 - run * 2.4]) poly(c, [x - 1, gy, x, gy - 2, x + 1, gy], GLASS.light);
  // łeb-klin z jednym jasnym okiem
  poly(c, [22.6, 9.4, 28, 10, 30.6, 12.6, 25, 14], GLASS.body, D, 0.7);
  poly(c, [23, 9.8, 28, 10.2, 26, 11.4], GLASS.light);
  glow(c, 27.4, 11.4, 0.9, GLASS.eye);
  // kosy: uniesione albo w ciosie
  if (pose === 'strike') {
    line(c, 22.4, 12, 28.4, 14.6, GLASS.dark, 1.8);
    poly(c, [28, 13.6, 34, 18.4, 32.6, 20.6, 28.6, 16], GLASS.light, D, 0.6);
    poly(c, [29.4, 15.4, 34, 18.4, 32.6, 20.6], GLASS.body);
  } else {
    line(c, 22.4, 12, 25, 4.6, GLASS.dark, 1.8);
    poly(c, [24.6, 4.2, 31.6, 7.6, 29.8, 11.2, 26.2, 6.8], GLASS.light, D, 0.6);
    poly(c, [26.2, 6.8, 31.6, 7.6, 29.8, 11.2], GLASS.body);
  }
}

function lurker(c: Ctx, pose: WildPose): void {
  const gy = 27;
  footShadow(c, 17, gy, 11);
  if (pose === 'buried') {
    // pod skorupą: tylko kolce szkła i jeden błysk oka między nimi
    shard(c, 9, gy, 4, 6, -1, false);
    shard(c, 13.4, gy, 4.6, 10, 0.6, true);
    shard(c, 18.6, gy, 3.6, 7, 1.6, false);
    shard(c, 22.6, gy, 3, 4.6, 0.4, true);
    shard(c, 16.4, gy, 2.6, 4, -0.6, true);
    glow(c, 16.2, gy - 2.6, 0.45, GLASS.eye);
    return;
  }
  if (pose === 'rise') {
    lurkerBody(c, 'idle');
    // szkło pęka: odłamki lecą na boki
    shard(c, 8, gy, 4.6, 6, -2, true);
    shard(c, 24, gy, 4, 5, 2, false);
    for (const [x, y, r] of [[4, 12, 0.9], [7, 6, 0.7], [29, 5, 0.8], [32, 13, 0.7], [18, 4, 0.6]]) poly(c, [x - r, y, x, y - r * 1.6, x + r, y], GLASS.light, D, 0.5);
    return;
  }
  lurkerBody(c, pose);
}

// ---------------------------------------------------------------- Szczudlarz

function strider(c: Ctx, pose: WildPose, color: string | null): void {
  const gy = 44;
  footShadow(c, 17, gy, 9);
  const legC = '#3e4038', far = '#2f312b', knee = '#9d9a86';
  const run = pose === 'step' ? 1 : pose === 'step2' ? -1 : 0;
  // cztery szczudła: kolana wysoko, stopy szeroko rozstawione
  const legs = (near: boolean) => {
    const col = near ? legC : far;
    const o = near ? 0 : 1.6;
    const w = near ? 1.5 : 1.2;
    const back = [13 + o, 18, 8.6 + o - run * 2, 30, 11 + o - run * 4, gy] as const;
    const front = [21 + o, 18, 25.4 + o + run * 2, 30 - Math.abs(run), 22.4 + o + run * 4, gy - (pose === 'strike' && near ? 3 : 0)] as const;
    for (const L of [back, front]) {
      leg(c, L[0], L[1], L[2], L[3], L[4], L[5], col, w);
      if (near) circle(c, L[2], L[3], 0.9, knee);
      line(c, L[4] - 1.2, L[5], L[4] + 1.2, L[5], col, 1);
    }
  };
  legs(false);
  // małe ciało wysoko nad ziemią, z omszałym futrem
  oval(c, 17, 15, 7.4, 4.6, '#6e7465', D, 0, Math.PI * 2, 0.8);
  oval(c, 16.4, 13.2, 6.2, 2.4, '#59604f');
  oval(c, 17.6, 17.6, 5, 1.6, '#a5a68f');
  for (const x of [12.6, 15.4, 18.6, 21]) line(c, x, 18.6, x + 0.3, 21.4 + (x % 2), '#59604f', 0.9);
  if (color) {
    // uprząż i derka w barwie właściciela, mały proporzec z tyłu
    poly(c, [13, 11.2, 20, 11, 20.6, 14.4, 13.2, 14.6], color, D, 0.6);
    line(c, 14, 14.6, 14.6, 19, color, 1.2);
    line(c, 20, 14.4, 20.4, 19, color, 1.2);
    line(c, 10.6, 13, 10, 6.4, '#4a3a2a', 0.9);
    poly(c, [10, 6.4, 13.6, 7.4, 10.2, 8.8], color, D, 0.5);
  }
  legs(true);
  // długa szyja i łeb z porożem i zwisającym świetlikiem
  const peck = pose === 'strike';
  const hx = peck ? 4 : 0, hy = peck ? 9 : 0;
  curve(c, 22, 13, 27 + hx * 0.4, 8 + hy * 0.6, 27 + hx, 5 + hy, '#646a5a', 2.6);
  curve(c, 22.4, 12.6, 26.6 + hx * 0.4, 8 + hy * 0.6, 26.6 + hx, 5.2 + hy, '#7b8070', 1);
  poly(c, [25 + hx, 4.4 + hy, 29 + hx, 3.4 + hy, 32.4 + hx, 5.4 + hy, 31.4 + hx, 7 + hy, 27 + hx, 7.4 + hy], '#7b8070', D, 0.7);
  circle(c, 28.6 + hx, 5 + hy, 0.6, D);
  line(c, 26 + hx, 4.2 + hy, 23.6 + hx, 1.6 + hy, '#cfc6a6', 0.9);
  line(c, 24.6 + hx, 2.8 + hy, 25.6 + hx, 1 + hy, '#cfc6a6', 0.8);
  line(c, 27 + hx, 3.8 + hy, 27.6 + hx, 1 + hy, '#b8af90', 0.8);
  line(c, 30 + hx, 7 + hy, 30 + hx, 9.4 + hy, '#5e624f', 0.7);
  glow(c, 30 + hx, 10.4 + hy, 1.2, '#f3d78a');
}

/**
 * Rysuje stworzenie w płótnie WILD_CANVAS (skala 1). color: barwa właściciela oswojonego stworzenia,
 * null dla dzikiego. Zwraca false dla nieznanego typu.
 */
export function drawWildCreature(c: Ctx, type: string, pose: WildPose, color: string | null): boolean {
  const p = wildFrame(type, pose);
  switch (type) {
    case 'palehorn': palehorn(c, p); return true;
    case 'dusk_hound': hound(c, p, false, color); return true;
    case 'pack_mother': hound(c, p, true, color); return true;
    case 'moss_aurochs': aurochs(c, p); return true;
    case 'gravel_crawler': crawler(c, p); return true;
    case 'glass_lurker': lurker(c, p); return true;
    case 'stilt_strider': strider(c, p, color); return true;
    case 'boulder_troll': drawBoulderTroll(c, p, color); return true;
    case 'treant': drawOldTreant(c, p, color); return true;
  }
  return false;
}
