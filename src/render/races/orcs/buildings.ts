// Orkowie: budowle gospodarcze i wojskowe (płótno 48×48, środek podstawy 24,38).
// Każda budowla ma własną bryłę z bali, kamienia, skór i żelaza; kolor właściciela w akcentach.
// Krawędzie prostokątów leżą na parzystych jednostkach, linie o grubości 2 na nieparzystych:
// po pomniejszeniu ×0,5 trafiają w siatkę pikseli i nie rozmywają się.
import { circle, curve, line, oval, poly, rect, shade, type Ctx } from '../types';
import { clamp, door, fireBasket, flagPole, glowWindow, hall, K, logEnd, post, roundShield, smoke, stake, stoneBase, tripodFire, warBanner } from './kit';
import { armory, bellhouse, heart, mill, sawmill } from './districts';
import { huts } from './settlement';
import { orcFacility } from './military';

const D = K.dark;
const cx = 24;
const by = 38;

/** Ognisko osady: hala wodza z kamienną podmurówką, kosz ognia na trójnogu i wysoka chorągiew */
function hearth(c: Ctx, color: string): void {
  hall(c, 14, 34, by, 22, 12, 8, { horns: true, stone: 6, over: 6 });
  door(c, 25, by, 6, 10, color);
  glowWindow(c, 16, 26);
  smoke(c, 27, 9, 2);
  warBanner(c, 9, by, 31, color, 8, 10);
  tripodFire(c, 40, by, 9, 1.15);
}

/** Pola: ciemna ziemia, jęczmień z tyłu, rzepa z przodu, płot z żerdzi i spichlerzyk na kamieniach */
function farm(c: Ctx, color: string): void {
  const fl = (y: number) => cx - 19 + ((by - 4 - y) / 17) * 9;
  const fr = (y: number) => cx + 10 + ((by - 4 - y) / 17) * 9;
  poly(c, [cx - 19, by - 4, cx - 10, by - 21, cx + 19, by - 21, cx + 10, by - 4], '#4f3c2a', 'rgba(0,0,0,0.45)');
  for (let r = 0; r < 3; r++) {
    const y = by - 18 + r * 3;
    for (let x = fl(y) + 2; x < fr(y) - 1.5; x += 3) {
      line(c, x, y + 0.6, x + 0.5, y - 2.4, '#9a8444', 1.2);
      oval(c, x + 0.6, y - 2.6, 1, 1.4, K.barley);
    }
  }
  for (let r = 0; r < 3; r++) {
    const y = by - 6 - r * 3;
    for (let x = fl(y) + 2.6 + (r % 2) * 1.6; x < fr(y) - 2; x += 3.4) {
      circle(c, x, y + 0.2, 1, '#cbb4b8');
      poly(c, [x - 1.6, y - 0.2, x - 0.6, y - 2.8, x, y - 0.9, x + 0.8, y - 3, x + 1.6, y - 0.2], K.turnip);
    }
  }
  // spichlerzyk na kamiennych słupkach
  const gx = 38;
  for (const x of [-4, 2]) rect(c, gx + x, 16, 2, 4, K.stoneM, D, 0.7);
  rect(c, gx - 5, 14, 10, 2, K.logL, D, 0.6);
  rect(c, gx - 4, 8, 8, 6, K.log, D, 0.8);
  poly(c, [gx - 6, 9, gx, 3, gx + 6, 9], K.hideM, D);
  poly(c, [gx - 6, 9, gx, 3, gx, 9], K.hideL);
  // płot z żerdzi z przodu i z lewej
  for (let k = 0; k <= 5; k++) post(c, 6 + k * 6, by - 2, by - 8, 2, K.log);
  line(c, 5, by - 6, 35, by - 6, K.logL, 1.4);
  line(c, 5, by - 3, 35, by - 3, K.logD, 1.4);
  line(c, 5, by - 6, 14, by - 21, K.logL, 1.2);
  flagPole(c, 35, by - 2, 12, color);
}

/** Wyrąb: stos bali czołami do widza, wiata z polanami i pieniek z toporem */
function lumber(c: Ctx, color: string): void {
  // wiata ze skór na dwóch słupach, pod nią polana
  post(c, 31, by, 22, 2, K.log);
  post(c, 43, by, 22, 2, K.log);
  for (let r = 0; r < 2; r++) for (let k = 0; k < 3; k++) logEnd(c, 34 + k * 3.6 + r * 1.6, by - 3 - r * 3.4, 1.8, (k + r) % 2 === 0);
  poly(c, [28, 22, 32, 15, 44, 15, 45, 22], K.hide, D);
  poly(c, [28, 22, 32, 15, 35, 15, 32, 22], K.hideL);
  line(c, 28, 22, 45, 22, K.logD, 1.6);
  flagPole(c, 43, 22, 9, color, -1);
  // stos bali
  const logs: [number, number][] = [[14, 25], [20, 25], [17, 19.5], [11, 31], [17, 31], [23, 31]];
  for (const [x, y] of logs) {
    line(c, x, y, x + 8, y - 3, D, 6.4, 'butt');
    line(c, x, y, x + 8, y - 3, K.log, 5, 'butt');
    line(c, x, y - 2, x + 8, y - 5, K.logL, 1.2, 'butt');
  }
  for (const [x, y] of logs) logEnd(c, x, y, 2.9, x < 18);
  // pieniek z wbitym toporem
  rect(c, 26, by - 6, 6, 4, K.log, D, 0.7);
  oval(c, 29, by - 6, 3, 1.4, K.logEndL, D, 0, Math.PI * 2, 0.7);
  line(c, 29, by - 6.4, 33, by - 13, K.logL, 1.6);
  poly(c, [27.4, by - 6.4, 29.6, by - 9.6, 30.8, by - 6.2], K.ironL, D, 0.6);
}

/** Skraplacz: lejek ze skór na trójnogu z bali zbiera mgłę do kamiennej cysterny z esencją */
function condenser(c: Ctx, color: string): void {
  oval(c, cx, by - 3, 15, 3.8, 'rgba(159,232,255,0.22)');
  line(c, 27, by - 8, 25, 6, K.logD, 2);
  stoneBase(c, 14, 28, 34, 36);
  rect(c, 14, 32, 20, 2, color);
  oval(c, cx, 28.4, 10, 2.8, K.stoneL, D);
  oval(c, cx, 28.4, 8, 1.9, K.mist);
  oval(c, cx - 2.4, 28, 2.6, 0.8, '#dcf8ff');
  // lejek ze zszywanych skór
  poly(c, [14, 12, 34, 12, 26, 24, 22, 24], K.hide, D);
  poly(c, [14, 12, 20, 12, 23, 24, 22, 24], K.hideL);
  poly(c, [29, 12, 34, 12, 26, 24, 25, 24], K.hideD);
  oval(c, cx, 12, 10, 2.6, K.hideD, D);
  oval(c, cx, 11.6, 8, 1.6, 'rgba(159,232,255,0.9)');
  rect(c, 22, 24, 4, 2, K.iron);
  circle(c, cx, 27, 1.1, K.mistL);
  // przednie nogi trójnogu i wiązanie ze szmatą właściciela
  line(c, 12, by - 2, 23, 5, D, 3);
  line(c, 12, by - 2, 23, 5, K.logL, 2);
  line(c, 36, by - 2, 25, 5, D, 3);
  line(c, 36, by - 2, 25, 5, K.logM, 2);
  rect(c, 22, 6, 4, 2, K.rope);
  poly(c, [26, 7, 32, 5, 30.4, 8, 32, 11, 26, 9.6], color, D, 0.6);
  curve(c, 9, 17, 13, 12, 17, 8.4, 'rgba(210,236,244,0.75)', 1.8);
  curve(c, 39, 21, 37, 15, 33, 9, 'rgba(210,236,244,0.75)', 1.8);
}

/** Koszary: długa hala wojowników, tarcze na ścianie, stojak z włóczniami i chorągiew */
function barracks(c: Ctx, color: string): void {
  hall(c, 10, 32, by, 24, 14, 7, { horns: true, stone: 4, over: 4 });
  door(c, 21, by, 6, 10, color);
  roundShield(c, 14, 29, 3.2, color);
  roundShield(c, 28, 29, 3.2, color);
  smoke(c, 18, 11, 2);
  // stojak z włóczniami
  post(c, 37, by, 26, 2, K.log);
  post(c, 45, by, 26, 2, K.log);
  line(c, 36, 29, 46, 29, K.logL, 1.6);
  for (const x of [39, 41, 43]) {
    line(c, x, by - 1, x + 0.6, 17, K.logL, 1.2);
    poly(c, [x - 0.6, 17.4, x + 0.6, 13.6, x + 1.8, 17.4], K.ironL, D, 0.5);
  }
  warBanner(c, 5, by, 26, color, 7, 9);
}

/** Kotwica Mgły: menhir w żelaznych obręczach przykuty łańcuchami do palików, z błękitnym znakiem */
function anchor(c: Ctx, color: string): void {
  oval(c, cx, by - 3, 16, 4.4, 'rgba(159,232,255,0.26)');
  for (const s of [-1, 1]) {
    const sx = cx + s * 15;
    curve(c, cx + s * 6, 27, cx + s * 11, 32, sx, 31.6, K.ironD, 2.2);
    curve(c, cx + s * 6, 27, cx + s * 11, 32, sx, 31.6, K.ironM, 1);
    post(c, sx, by - 2, 30, 2, K.log);
    rect(c, sx - 2, 29, 4, 2, K.iron);
  }
  flagPole(c, 39, 30, 10, color);
  // menhir
  poly(c, [17.6, 35, 16.6, 21, 19.2, 9, 24.4, 4.6, 28.8, 9, 31, 22, 30.4, 35], K.stone, D);
  poly(c, [17.6, 35, 16.6, 21, 19.2, 9, 24.4, 4.6, 22.8, 18, 21.8, 35], K.stoneM);
  poly(c, [27.2, 35, 28.2, 18, 28.8, 9, 31, 22, 30.4, 35], K.stoneD);
  for (const [y, w] of [[26, 8], [12, 6]] as const) {
    rect(c, cx - w, y, w * 2, 2, K.iron, D, 0.6);
    rect(c, cx - w + 1, y, 2, 1, K.ironL);
  }
  poly(c, [16, 28, 20, 28, 19.4, 34, 18, 32.4, 16.6, 34], color, D, 0.6);
  // błękitny wyryty znak i blask
  circle(c, cx, 19, 5, 'rgba(159,232,255,0.32)');
  c.strokeStyle = K.mistL;
  c.lineWidth = 1.6;
  c.beginPath();
  c.arc(cx, 19, 3, 0, Math.PI * 2);
  c.stroke();
  line(c, cx + 0.2, 14.6, cx + 0.2, 23.4, K.mistL, 1.4);
  c.strokeStyle = 'rgba(159,232,255,0.85)';
  c.lineWidth = 1.8;
  c.beginPath();
  c.arc(cx, 29, 11.4, 0.18 * Math.PI, 0.82 * Math.PI);
  c.stroke();
}

/** Sieci Mgielne: sieci z grubego sznura między zaostrzonymi palami, pływaki ze skór i złowiona esencja */
function nets(c: Ctx, color: string): void {
  const posts: [number, number][] = [[9, 12], [25, 9], [39, 13]];
  for (let k = 0; k < 2; k++) {
    const [ax, at] = posts[k];
    const [bx, bt] = posts[k + 1];
    const x0 = ax + 1.6;
    const x1 = bx - 1.6;
    const t0 = at + 3;
    const t1 = bt + 3;
    const mx = (x0 + x1) / 2;
    const bot = by - 7;
    c.save();
    c.beginPath();
    c.moveTo(x0, t0);
    c.quadraticCurveTo(mx, (t0 + t1) / 2 + 5, x1, t1);
    c.lineTo(x1, bot);
    c.quadraticCurveTo(mx, bot + 2.4, x0, bot);
    c.closePath();
    c.clip();
    for (let d = -26; d < 26; d += 5) {
      line(c, x0 + d, bot + 3, x0 + d + 22, t0 - 19, 'rgba(214,196,150,0.8)', 1);
      line(c, x0 + d, t0 - 19, x0 + d + 22, bot + 3, 'rgba(214,196,150,0.8)', 1);
    }
    c.restore();
    curve(c, x0 - 1, t0, mx, (t0 + t1) / 2 + 5, x1 + 1, t1, K.rope, 1.8);
    curve(c, x0 - 1, bot, mx, bot + 2.4, x1 + 1, bot, K.logEndD, 1.6);
    for (const f of [0.25, 0.75]) oval(c, x0 + (x1 - x0) * f, bot + 1.8, 1.6, 1.3, K.hideL, D, 0, Math.PI * 2, 0.6);
    circle(c, mx - 2, (t0 + bot) / 2 + 3, 1.8, K.mistL);
    circle(c, mx + 3, bot - 3, 1.4, K.mistL);
  }
  for (const [x, t] of posts) stake(c, x, by - 2, by - 2 - t, 3.6, x < cx ? K.logM : K.log);
  for (const [x, t] of posts) clamp(c, x - 2, t + 6, 4, 2);
  flagPole(c, 43, by - 2, 20, color, -1);
}

/** Pracownia Esencji: kamienny piec-kopuła z fioletowym żarem, miech ze skóry i wiata z naczyniami */
function workshop(c: Ctx, color: string): void {
  post(c, 43, by, 23, 2, K.log);
  poly(c, [29, 24, 32, 18, 45, 19, 45, 24.6], K.hide, D);
  poly(c, [29, 24, 32, 18, 35, 18.2, 32.6, 24.2], K.hideL);
  poly(c, [36, 24.4, 42, 24.6, 42, 30, 39, 28.4, 36, 30], color, D, 0.6);
  // stół z naczyniami esencji
  rect(c, 34, 30, 10, 2, K.logL, D, 0.6);
  line(c, 35, 32, 35, by - 1, K.logD, 1.4);
  line(c, 43, 32, 43, by - 1, K.logD, 1.4);
  oval(c, 37, 28.4, 1.6, 1.9, K.violet, D, 0, Math.PI * 2, 0.6);
  oval(c, 41, 28.6, 1.4, 1.6, K.mist, D, 0, Math.PI * 2, 0.6);
  // miech
  poly(c, [27, 32, 33, 29, 33, 35, 27, 34], K.leather, D, 0.7);
  // piec-kopuła z kamienia
  c.save();
  c.beginPath();
  c.ellipse(19, by - 2, 12, 18, 0, Math.PI, Math.PI * 2);
  c.closePath();
  c.fillStyle = K.stoneM;
  c.fill();
  c.strokeStyle = D;
  c.lineWidth = 1;
  c.stroke();
  c.clip();
  rect(c, 6, 4, 8, 34, K.stoneL);
  rect(c, 24, 4, 8, 34, K.stone);
  let row = 0;
  for (let y = by - 5; y > 18; y -= 4, row++) for (let x = 8 + (row % 2) * 3; x < 31; x += 6) rect(c, x, y, 1, 2, K.stoneD);
  rect(c, 6, 26, 26, 2, K.iron);
  c.restore();
  // fioletowy żar w otworze
  circle(c, 19, 31, 6.4, 'rgba(185,156,255,0.35)');
  poly(c, [15, 36, 15, 30, 19, 27, 23, 30, 23, 36], '#2a1c2e', D, 0.8);
  poly(c, [16, 36, 16, 30.6, 19, 28.4, 22, 30.6, 22, 36], K.violet);
  rect(c, 18, 32, 2, 2, '#efe6ff');
  // komin i fioletowy dym
  rect(c, 16, 15, 6, 5, K.iron, D, 0.8);
  rect(c, 16.6, 15.4, 1.6, 4.2, K.ironM);
  circle(c, 19, 11.4, 2.6, 'rgba(185,156,255,0.85)');
  circle(c, 21.4, 7, 2.2, 'rgba(185,156,255,0.62)');
  circle(c, 24.2, 3.6, 1.6, 'rgba(185,156,255,0.45)');
}

/** Kapliczka Ciszy: rzeźbiony słup klanu między kamieniami, ze wstęgami i spokojnym ciepłym światłem */
function shrine(c: Ctx, color: string): void {
  oval(c, cx, by - 4, 15, 4.4, K.stoneM, D);
  oval(c, cx - 1, by - 4.8, 12.6, 3.2, K.stoneL);
  for (const s of [-1, 1]) {
    const x = cx + s * 12;
    poly(c, [x - 3, 34, x - 3, 24, x, 20, x + 3, 24, x + 3, 34], s < 0 ? K.stoneM : K.stone, D);
    poly(c, [x - 3, 34, x - 3, 24, x, 20, x - 1, 34], s < 0 ? K.stoneL : K.stoneM);
  }
  // słup z bala z rzeźbionymi pierścieniami
  rect(c, 22, 8, 6, 26, K.logM, D);
  rect(c, 22.5, 8.5, 2, 25, shade(K.logM, 0.25));
  for (const y of [26, 20]) rect(c, 22, y, 6, 2, K.logD);
  rect(c, 22.8, 14, 1.6, 1.6, '#1d140e');
  rect(c, 25.6, 14, 1.6, 1.6, '#1d140e');
  rect(c, 23, 17, 1.2, 2, K.emberW);
  rect(c, 25.8, 17, 1.2, 2, K.emberW);
  // ramiona z deską i wstęgi w barwie właściciela
  rect(c, 16, 10, 18, 2, K.logL, D, 0.7);
  for (const x of [18, 30]) poly(c, [x - 1.4, 12, x + 1.4, 12, x + 1.2, 21, x, 19.4, x - 1.2, 21], color, D, 0.6);
  poly(c, [19, 8.4, 25, 3.4, 31, 8.4], K.hide, D);
  poly(c, [19, 8.4, 25, 3.4, 25, 8.4], K.hideL);
  // misa z łagodnym, ciepłym światłem
  circle(c, cx, 28.6, 6.4, 'rgba(255,226,160,0.36)');
  poly(c, [19.6, 31.6, 20.8, 34.4, 27.2, 34.4, 28.4, 31.6], K.stoneM, D, 0.7);
  oval(c, cx, 31.6, 4.4, 1.4, K.stoneL, D, 0, Math.PI * 2, 0.6);
  poly(c, [21.8, 31.4, 23.4, 27.6, 24, 25.4, 24.8, 27.8, 26.2, 31.4], '#ffd98a');
  poly(c, [23, 31.4, 24, 27.8, 25, 31.4], '#fff3c4');
}

/** Latarnia: kamienna stopa, rusztowanie z bali i wielki kosz ognia rzucający snop światła */
function lighthouse(c: Ctx, color: string): void {
  c.fillStyle = 'rgba(255,236,170,0.5)';
  c.beginPath();
  c.moveTo(27, 6);
  c.lineTo(45.6, 2.4);
  c.lineTo(45.6, 15);
  c.closePath();
  c.fill();
  stoneBase(c, 14, 30, 34, by);
  line(c, 21, 30, 22, 10, K.logD, 2);
  line(c, 27, 30, 26, 10, K.logD, 2);
  line(c, 17, 28.6, 29.4, 17, K.log, 1.6);
  line(c, 31, 28.6, 18.6, 17, K.log, 1.6);
  line(c, 18, 19, 30, 19, K.logM, 2);
  for (const s of [-1, 1]) {
    line(c, cx + s * 8, 30.4, cx + s * 5, 10, D, 3.4);
    line(c, cx + s * 8, 30.4, cx + s * 5, 10, s < 0 ? K.logL : K.logM, 2.4);
  }
  rect(c, 16, 12, 16, 3, K.logL, D, 0.8);
  poly(c, [18, 15, 22, 15, 22, 23, 20, 21.4, 18, 23], color, D, 0.7);
  circle(c, cx, 8, 5, 'rgba(255,170,80,0.35)');
  fireBasket(c, cx, 10, 1.3, false);
}

export function building(c: Ctx, type: string, color: string): void {
  if (orcFacility(c, type, color)) return;
  switch (type) {
    case 'hearth': hearth(c, color); break;
    case 'huts': huts(c, 0, color); break;
    case 'farm': farm(c, color); break;
    case 'lumber': lumber(c, color); break;
    case 'condenser': condenser(c, color); break;
    case 'barracks': barracks(c, color); break;
    case 'anchor': anchor(c, color); break;
    case 'nets': nets(c, color); break;
    case 'workshop': workshop(c, color); break;
    case 'shrine': shrine(c, color); break;
    case 'lighthouse': lighthouse(c, color); break;
    case 'heart': heart(c, color); break;
    case 'mill': mill(c, color); break;
    case 'bellhouse': bellhouse(c, color); break;
    case 'sawmill': sawmill(c, color); break;
    case 'armory': armory(c, color); break;
    default: hearth(c, color);
  }
}
