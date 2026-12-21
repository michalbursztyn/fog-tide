// Wyłącznie prezentacja: orientacja wynika z sąsiadów, bez stanu w zapisie i sieci.
// Mury są niskie i lekkie (w skali chat i ludzi), brama to wyraźna przerwa z dwoma filarami,
// progiem drogi i otwartymi skrzydłami; każda kultura ma własny materiał i sylwetkę.
import type { Style } from '../content/factions';
import { drawnStyle, raceArt } from './races';
import type { RaceArt, WallMaterial } from './races/types';

type Ctx = CanvasRenderingContext2D;
type Point = readonly [number, number];
export const WALL_DIRS: readonly Point[] = [[0,-1],[1,0],[0,1],[-1,0],[1,-1],[1,1],[-1,1],[-1,-1]];
export type GateAxis = 'horizontal' | 'vertical' | 'diagonal-down' | 'diagonal-up';
const AXES: readonly { name: GateAxis; bits: number; vector: Point }[] = [
  { name: 'horizontal', bits: 0b00001010, vector: [1,0] },
  { name: 'vertical', bits: 0b00000101, vector: [0,1] },
  { name: 'diagonal-down', bits: 0b10100000, vector: [Math.SQRT1_2,Math.SQRT1_2] },
  { name: 'diagonal-up', bits: 0b01010000, vector: [Math.SQRT1_2,-Math.SQRT1_2] },
];

/** Przekątne nie tworzą dodatkowego trójkąta obok połączenia bocznego. */
export function visibleWallMask(mask: number, towers = 0): number {
  let visible = (mask | towers) & 255;
  for (let k = 4; k < 8; k++) {
    const [dx,dy] = WALL_DIRS[k];
    if (visible & (1 << (dy < 0 ? 0 : 2)) || visible & (1 << (dx > 0 ? 1 : 3))) visible &= ~(1 << k);
  }
  return visible;
}

/** Para naprzeciwległych sąsiadów wyznacza oś; na narożu remis ma stałe rozstrzygnięcie. */
export function gateAxis(mask: number, towers = 0): GateAxis {
  const visible = visibleWallMask(mask,towers);
  let best = AXES[0], score = -1;
  for (const axis of AXES) {
    const bits = visible & axis.bits;
    const pair = bits === axis.bits;
    let value = pair ? 10 : 0;
    for (let k = 0; k < 8; k++) if (bits & (1 << k)) value += mask & (1 << k) ? 3 : 2;
    if (value > score) { best = axis; score = value; }
  }
  return best.name;
}

export function wallArms(mask: number, towers = 0): { x: number; y: number; length: number; direction: number }[] {
  const visible = visibleWallMask(mask,towers);
  return WALL_DIRS.flatMap(([dx,dy],k) => {
    if (!(visible & (1 << k))) return [];
    const length = towers & (1 << k) ? (k >= 4 ? 24 * Math.SQRT2 : 24) : (k >= 4 ? 16 * Math.SQRT2 : 16);
    const d = Math.hypot(dx,dy);
    return [{ x: dx / d, y: dy / d, length, direction:k }];
  });
}

function polygon(c: Ctx, points: readonly Point[], fill: string, outline?: string): void {
  c.beginPath(); c.moveTo(...points[0]);
  for (const point of points.slice(1)) c.lineTo(...point);
  c.closePath(); c.fillStyle = fill; c.fill();
  if (outline) { c.strokeStyle = outline; c.lineWidth = 1; c.stroke(); }
}
function line(c: Ctx, a: Point, b: Point, color: string, width = 1): void {
  c.beginPath(); c.moveTo(...a); c.lineTo(...b); c.strokeStyle = color; c.lineWidth = width; c.lineCap = 'round'; c.stroke();
}
function ellipse(c: Ctx, x: number, y: number, rx: number, ry: number, color: string, outline?: string): void {
  c.beginPath(); c.ellipse(x,y,rx,ry,0,0,Math.PI*2); c.fillStyle = color; c.fill();
  if (outline) { c.strokeStyle = outline; c.lineWidth = 1; c.stroke(); }
}
function tint(color: string, light: number): string {
  const n = parseInt(color.slice(1),16);
  const component = (shift: number) => { const v = (n >> shift) & 255; return Math.round(light > 0 ? v + (255-v)*light : v*(1+light)); };
  return `rgb(${component(16)},${component(8)},${component(0)})`;
}

/** Materiał i bryła muru każdej kultury: niski wał (height) o szerokości korony (width). */
const MATERIALS = {
  kin: { dark:'#3b3530', base:'#77705f', face:'#a29a85', top:'#cdc5aa', high:'#ebe2c6', height:7, width:6 },
  spore: { dark:'#3a2a33', base:'#7c6450', face:'#a88b6a', top:'#cfb38c', high:'#f1e0bc', height:6, width:8 },
  glass: { dark:'#1d4656', base:'#2f6a80', face:'#57a9bf', top:'#a9e3ee', high:'#f2ffff', height:3, width:6 },
} as const;
type Mat = Pick<WallMaterial, 'dark' | 'base' | 'face' | 'top' | 'high' | 'height' | 'width'>;

function materialOf(style: Style): Mat {
  return raceArt(style)?.wall ?? MATERIALS[style === 'spore' || style === 'glass' ? style : 'kin'];
}

/** Połowa szerokości przejścia w bramie (pole ma 32 jednostki: przejście ~18, filary po bokach). */
const GATE_HALF = 9;

export const FORTIFICATION_CANVAS = { width:80, height:88, offsetX:8, offsetY:18, originY:30/46 } as const;

/** Kontur nie zamyka końca odcinka, który przechodzi w następne pole muru. */
export function fortificationOutline(style: Style, mask: number, towers: number): (x:number,y:number) => boolean {
  const mat = materialOf(drawnStyle(style));
  const arms = wallArms(mask,towers).filter((a) => !(towers & (1 << a.direction)));
  // tylko wnętrze szerokości muru (z blankami nad koroną): boczne krawędzie zostają ciągłe przez szew
  const rise = mat.height + 4;
  const half = mat.width/2 + 0.5;
  return (px,py) => {
    const x = (px-0.5)*2 - FORTIFICATION_CANVAS.offsetX - 32;
    const y = (py-0.5)*2 - FORTIFICATION_CANVAS.offsetY - 40;
    for (const arm of arms) for (let z=0;z<=rise;z++) {
      const along = arm.x*x+arm.y*(y+z), across = -arm.y*x+arm.x*(y+z);
      if (along >= arm.length-1 && along <= arm.length+3 && Math.abs(across) <= half) return false;
    }
    return true;
  };
}

type Arm = { x: number; y: number; length: number; direction: number };

/** Ciągła bryła wału: kolejne warstwy wstęgi wzdłuż ramion, od podstawy do korony. */
function ribbon(c: Ctx, arms: readonly Arm[], start: number, width: number, fill: string, z: number, offset = 0, cap = true, round = false): void {
  c.strokeStyle = fill; c.lineWidth = width; c.lineCap = round ? 'round' : 'butt'; c.lineJoin = 'round';
  for (const arm of arms) {
    c.beginPath();
    c.moveTo(32+arm.x*start-arm.y*offset,40+arm.y*start+arm.x*offset-z);
    c.lineTo(32+arm.x*arm.length-arm.y*offset,40+arm.y*arm.length+arm.x*offset-z);
    c.stroke();
  }
  if (cap && !start) ellipse(c,32,40-z,width/2,width/2,fill);
}

/** Punkty dekoracji co `step` jednostek, w fazie wspólnej dla sąsiednich pól (szew niewidoczny). */
function marks(arms: readonly Arm[], start: number, step: number): { x: number; y: number; ax: number; ay: number; i: number }[] {
  const out: { x: number; y: number; ax: number; ay: number; i: number }[] = [];
  for (const arm of arms) {
    const s = step * (arm.direction >= 4 ? Math.SQRT2 : 1);
    for (let t = s / 2; t <= arm.length - 1; t += s) {
      if (t < start + 1) continue;
      out.push({ x: 32+arm.x*t, y: 40+arm.y*t, ax: arm.x, ay: arm.y, i: Math.round(t / s - 0.5) + arm.direction * 7 });
    }
  }
  return out.sort((a,b) => a.y-b.y || a.x-b.x);
}

/** Prostopadłościan o podstawie (x±r, y±r) i wysokości h: lico, ocieniony bok i wierzch. */
function block(c: Ctx, x: number, y: number, r: number, h: number, mat: Mat, z = 0): void {
  polygon(c,[[x-r,y+r-z],[x-r,y+r-z-h],[x+r,y+r-z-h],[x+r,y+r-z]],mat.face,mat.dark);
  polygon(c,[[x+r*0.35,y+r-z],[x+r*0.35,y+r-z-h],[x+r,y+r-z-h],[x+r,y+r-z]],mat.base);
  polygon(c,[[x-r,y-r-z-h],[x+r,y-r-z-h],[x+r,y+r-z-h],[x-r,y+r-z-h]],mat.top,mat.dark);
  line(c,[x-r+0.8,y-r-z-h+0.8],[x+r-0.8,y-r-z-h+0.8],mat.high,1);
}

/** Środek pola (32,40); cały obiekt jest wznoszony w osi świata, a nie obracany jako bitmapa. */
export function drawFortification(c: Ctx, style: Style, color: string, mask: number, towers: number, gate: boolean): void {
  style = drawnStyle(style === 'beast' ? 'kin' : style);
  const art = raceArt(style);
  const mat = materialOf(style);
  const axis = AXES.find((a) => a.name === gateAxis(mask,towers))!;
  const arms: Arm[] = wallArms(mask,towers);
  if (gate) {
    // brama zawsze ma ramiona w swojej osi: to one niosą filary i przerwę w murze
    for (const sign of [-1,1]) {
      const dir = WALL_DIRS.findIndex(([dx,dy]) => Math.abs(dx/Math.hypot(dx,dy) - axis.vector[0]*sign) < 1e-6 && Math.abs(dy/Math.hypot(dx,dy) - axis.vector[1]*sign) < 1e-6);
      if (!arms.some((a) => a.direction === dir)) arms.push({ x: axis.vector[0]*sign, y: axis.vector[1]*sign, length: dir >= 4 ? 16*Math.SQRT2 : 16, direction: dir });
    }
  }
  const start = gate ? GATE_HALF + 3 : 0;
  const lone = !gate && arms.length <= 1;
  const joint = !gate && (arms.length >= 3 || (arms.length === 2 && Math.abs(arms[0].x + arms[1].x) + Math.abs(arms[0].y + arms[1].y) > 0.1));
  c.save();
  // miękki cień na ziemi po stronie światła (prawy dół)
  c.globalAlpha = 0.22; ribbon(c,arms,start,mat.width+5,'#151a20',-2,2); c.globalAlpha = 1;
  if (gate) drawThreshold(c,style,axis.vector);
  if (art) drawRaceWall(c,art,mat,color,arms,start,lone || joint);
  else if (style === 'kin') drawKinWall(c,mat,color,arms,start,lone || joint);
  else if (style === 'spore') drawSporeWall(c,mat,color,arms,start,lone || joint);
  else drawGlassWall(c,mat,color,arms,start,lone || joint);
  if (gate) drawGate(c,style,mat,color,axis.vector);
  c.restore();
}

/** Materiały i detale ras na niskiej bryle nowszych fortyfikacji. */
function drawRaceWall(c: Ctx, art: RaceArt, mat: Mat, color: string, arms: readonly Arm[], start: number, post: boolean): void {
  const h = mat.height;
  for (let z = 0; z <= h; z++) ribbon(c,arms,start,mat.width,z < 2 ? mat.base : mat.face,z);
  ribbon(c,arms,start,mat.width,mat.top,h);
  ribbon(c,arms,start,1,mat.high,h,-mat.width/2+1);
  ribbon(c,arms,start,1,tint(color,-0.08),h-1,mat.width/2-0.5,false);
  for (const p of marks(arms,start,8)) {
    c.save();
    c.translate(p.x,p.y-h);
    c.scale(0.5,0.5);
    art.wallCrest(c,0,0,p.ax,p.ay,p.i,color);
    c.restore();
  }
  if (post) block(c,32,40,mat.width/2+0.5,h+2,mat);
}

// ---------------------------------------------------------------- Dom Czuwania: kamień i blanki

function drawKinWall(c: Ctx, mat: Mat, color: string, arms: readonly Arm[], start: number, post: boolean): void {
  const h = mat.height;
  for (let z = 0; z <= h; z++) ribbon(c,arms,start,mat.width,z < 2 ? mat.base : mat.face,z);
  // spoina w połowie lica i pas w kolorze właściciela tuż pod koroną
  ribbon(c,arms,start,mat.width,'#8b8473',3.5,0,false);
  ribbon(c,arms,start,mat.width,mat.face,4.2,0,false);
  ribbon(c,arms,start,mat.width,tint(color,-0.05),h-1,0,false);
  ribbon(c,arms,start,mat.width,mat.top,h);
  ribbon(c,arms,start,1,mat.high,h,-mat.width/2+1);
  // ciemniejsza krawędź po stronie cienia: mur biegnący na wprost kamery też ma bryłę
  ribbon(c,arms,start,1,'#a49c84',h,mat.width/2-1,false);
  // kamienie w licu: krótkie pionowe spoiny na przemian (lico widać tylko w murze, który biegnie w bok)
  for (const p of marks(arms,start,8)) {
    if (Math.abs(p.ay) > 0.9) continue;
    const off = p.i % 2 ? 2 : -2;
    line(c,[p.x+p.ax*off,p.y+p.ay*off-1],[p.x+p.ax*off,p.y+p.ay*off-3],'#837c6a');
  }
  // blanki: małe kamienne zęby na koronie co 8 jednostek; mur północ–południe widać z góry, więc tam płyty chodnika
  for (const p of marks(arms,start,8)) {
    const x = p.x, y = p.y - h;
    if (Math.abs(p.ay) > 0.9) {
      line(c,[x-2,y],[x+2,y],'#b2aa91');
      continue;
    }
    polygon(c,[[x-1.6,y+1],[x-1.6,y-2.4],[x+1.6,y-2.4],[x+1.6,y+1]],mat.face,mat.dark);
    line(c,[x-1,y-2],[x+1,y-2],mat.high);
  }
  if (post) block(c,32,40,4.2,h+4,mat);
}

// ---------------------------------------------------------------- Grzybnia: żywy wał strzępek

function drawSporeWall(c: Ctx, mat: Mat, color: string, arms: readonly Arm[], start: number, post: boolean): void {
  const h = mat.height;
  // zaokrąglony wał: górne warstwy węższe, jak napęczniała tkanka
  for (let z = 0; z <= h; z++) ribbon(c,arms,start,mat.width - Math.max(0,z-h+3)*0.9,z < 2 ? mat.base : mat.face,z,0,true,true);
  ribbon(c,arms,start,mat.width-2.4,mat.top,h,0,true,true);
  ribbon(c,arms,start,1.2,mat.high,h,-1.2,false,true);
  // splecione włókna na licu
  for (const p of marks(arms,start,6)) {
    const s = p.i % 2 ? 1 : -1;
    c.beginPath(); c.moveTo(p.x-p.ax*3,p.y-p.ay*3-1); c.quadraticCurveTo(p.x+s*p.ay*1.5,p.y-h*0.5,p.x+p.ax*3,p.y+p.ay*3-h+1);
    c.strokeStyle = '#8c7057'; c.lineWidth = 1; c.stroke();
  }
  // grzybki w kolorze właściciela wyrastają z korony nieregularnie
  for (const p of marks(arms,start,8)) {
    if (p.i % 3 === 1) continue;
    const big = p.i % 3 === 0;
    const stem = big ? 3 : 2;
    const x = p.x + (big ? 0.5 : -1), y = p.y - h + 0.5;
    line(c,[x,y],[x,y-stem],mat.high,1.4);
    const r = big ? 2.8 : 2;
    c.beginPath(); c.moveTo(x-r,y-stem); c.quadraticCurveTo(x,y-stem-r*1.6,x+r,y-stem); c.closePath();
    c.fillStyle = tint(color, big ? 0.05 : 0.25); c.fill(); c.strokeStyle = mat.dark; c.lineWidth = 1; c.stroke();
    if (big) ellipse(c,x-0.6,y-4.6,0.7,0.5,'#fff3d6');
  }
  if (post) {
    // węzeł strzępek na łączeniu
    ellipse(c,32,40-h-1,4.6,3.6,mat.top,mat.dark);
    ellipse(c,31,40-h-2,2,1.3,mat.high);
  }
}

// ---------------------------------------------------------------- Szklani: kryształowa palisada

function drawGlassWall(c: Ctx, mat: Mat, color: string, arms: readonly Arm[], start: number, post: boolean): void {
  const h = mat.height;
  // niska, ciemna podmurówka z poświatą w kolorze właściciela
  for (let z = 0; z <= h; z++) ribbon(c,arms,start,mat.width,mat.base,z);
  ribbon(c,arms,start,mat.width,mat.face,h);
  ribbon(c,arms,start,1.2,tint(color,0.15),h-1.5,mat.width/2-0.6,false);
  // smukłe kryształy różnej wysokości, z jasną fasetą od światła
  for (const p of marks(arms,start,4)) {
    const tall = [8,5,10,6,7][((p.i % 5) + 5) % 5];
    const x = p.x + (p.i % 2 ? 0.8 : -0.8), y = p.y - h + 1;
    polygon(c,[[x-1.8,y],[x-1.4,y-tall+2],[x,y-tall],[x+1.6,y-tall+2.5],[x+1.8,y]],p.i % 4 === 0 ? tint(color,0.25) : mat.face,mat.dark);
    polygon(c,[[x,y-tall],[x+1.6,y-tall+2.5],[x+1.8,y],[x+0.3,y]],mat.top);
    line(c,[x+0.3,y-tall+1.5],[x+0.3,y-1],mat.high,0.8);
  }
  if (post) {
    polygon(c,[[29,40-h],[29.5,40-h-9],[32,40-h-14],[34.5,40-h-9],[35,40-h]],mat.face,mat.dark);
    polygon(c,[[32,40-h-14],[34.5,40-h-9],[35,40-h],[32.4,40-h]],mat.high);
  }
}

// ---------------------------------------------------------------- bramy

function drawThreshold(c: Ctx, style: Style, vector: Point): void {
  const [dx,dy] = vector;
  const p = (along: number, across: number): Point => [32+dx*along-dy*across,40+dy*along+dx*across];
  // droga przez bramę, prostopadła do muru, od krawędzi do krawędzi pola: przejście widać z daleka
  // jedna warstwa półprzezroczysta: bez konturu, nie przykrywa trawy ani drogi osady
  const across = dx && dy ? 18 : 15;
  const ground = raceArt(style)?.wall.threshold ?? (style === 'glass' ? '#c4ecef' : style === 'spore' ? '#c2ab84' : '#d8c79d');
  c.globalAlpha = 0.55;
  polygon(c,[p(-GATE_HALF+1,-across),p(GATE_HALF-1,-across),p(GATE_HALF-1,across),p(-GATE_HALF+1,across)],ground);
  c.globalAlpha = 1;
}

function drawGate(c: Ctx, style: Style, mat: Mat, color: string, vector: Point): void {
  const art = raceArt(style);
  const [dx,dy] = vector;
  const p = (along: number, across: number, z = 0): Point => [32+dx*along-dy*across,40+dy*along+dx*across-z];
  const horizontal = Math.abs(dy) < 1e-6;
  // w bramie poprzecznej do kamery (pion, ukos) przedni filar zasłaniałby przejście: filary są niższe i szersze
  const vertical = Math.abs(dx) < 1e-6;
  const near = dy > 0.1 ? 1 : dy < -0.1 ? -1 : 1;
  const post = (sign: number) => {
    const [x,y] = p(sign*(GATE_HALF+(vertical ? 3.2 : 2.5)),0);
    // w bramie poprzecznej do kamery (pion, ukos) przedni filar zasłaniałby przejście: jest niski,
    // a tylny wysoki, z proporcem i chorągwią właściciela, żeby bramę było widać z daleka
    const front = !horizontal && sign === near;
    const k = horizontal ? 1 : front ? (vertical ? 0.4 : 0.55) : 0.95;
    if (art) {
      // Zachowaj detale rasy, ale obniż przedni filar, by nie zasłaniał przejścia.
      c.save(); c.translate(x,y); c.scale(0.65,0.65*k);
      art.gatePost(c,0,0,0,20,0,color);
      c.restore();
    } else if (style === 'kin') {
      const r = horizontal ? 3.4 : 4, hp = 14*k;
      block(c,x,y,r,hp,mat);
      if (!front) {
        line(c,[x,y-hp-3.5],[x,y-hp-10],mat.dark,1.2);
        polygon(c,[[x+0.5,y-hp-10],[x+6,y-hp-8.5],[x+0.5,y-hp-6.5]],color,mat.dark);
        // chorągiew na licu filara
        if (!horizontal) polygon(c,[[x-2,y+r-hp+1.5],[x+2,y+r-hp+1.5],[x+2,y+r-hp+7],[x,y+r-hp+8.5],[x-2,y+r-hp+7]],color,mat.dark);
      } else ellipse(c,x,y-hp-r+0.5,1.4,1,tint(color,0.1));
    } else if (style === 'spore') {
      // gruby trzon grzyba z korzeniami i kapeluszem w kolorze właściciela
      const top = 12*k, cr = horizontal ? 7 : front ? 4 : 6;
      line(c,[x-3,y+2],[x-5,y+4],mat.base,2);
      line(c,[x+3,y+2],[x+5,y+4],mat.base,2);
      polygon(c,[[x-3.5,y+2],[x-2.6,y-top],[x+2.6,y-top],[x+3.5,y+2]],mat.top,mat.dark);
      line(c,[x-1.5,y+1],[x-1,y-top+1],mat.high,1.2);
      c.beginPath(); c.moveTo(x-cr,y-top+1); c.bezierCurveTo(x-cr+1,y-top-cr,x+cr-1,y-top-cr,x+cr,y-top+1); c.closePath();
      c.fillStyle = color; c.fill(); c.strokeStyle = mat.dark; c.lineWidth = 1; c.stroke();
      ellipse(c,x,y-top+1,cr,1.5,tint(color,-0.3),mat.dark);
      ellipse(c,x-cr*0.35,y-top-cr*0.45,1.2,0.8,'#fff0cf');
    } else {
      // smukły obelisk z rdzeniem w kolorze właściciela
      const t = 19*k;
      polygon(c,[[x-3,y+2],[x-2.6,y-t*0.63],[x,y-t],[x+2.6,y-t*0.63],[x+3,y+2]],mat.face,mat.dark);
      polygon(c,[[x,y-t],[x+2.6,y-t*0.63],[x+3,y+2],[x+0.4,y+2]],mat.top);
      polygon(c,[[x,y-t*0.63],[x+1.2,y-t*0.42],[x,y-t*0.21],[x-1.2,y-t*0.42]],tint(color,0.2));
      line(c,[x+0.5,y-t+2],[x+0.5,y-1],mat.high,0.8);
    }
  };
  // otwarte skrzydła bramy, odchylone do tyłu (na północ albo na zachód): przejście zostaje wolne
  const leaf = (sign: number) => {
    const hinge = p(sign*GATE_HALF,0);
    const back: Point = horizontal ? [0,-1] : [-1,0];
    const tip: Point = [hinge[0]-sign*dx*1.6+back[0]*6, hinge[1]-sign*dy*1.6+back[1]*6];
    const wood = art?.wall.beam ?? (style === 'kin' ? '#8a6240' : style === 'spore' ? '#c5a57d' : '#7cc7d6');
    const hgt = style === 'glass' ? 7 : 8;
    polygon(c,[[hinge[0],hinge[1]],[hinge[0],hinge[1]-hgt],[tip[0],tip[1]-hgt],[tip[0],tip[1]]],wood,mat.dark);
    if (style === 'kin') line(c,[hinge[0],hinge[1]-hgt*0.55],[tip[0],tip[1]-hgt*0.55],'#5a3f2a',1);
    if (style === 'glass') line(c,[hinge[0],hinge[1]-hgt+1],[tip[0],tip[1]-hgt+1],mat.high,0.8);
  };
  // tylny filar i skrzydła najpierw, przedni filar na końcu (głębia w ukosie i w pionie);
  // skrzydła tylko w bramie poziomej, gdzie widać je w prześwicie pod nadprożem
  post(-near);
  if (horizontal) {
    leaf(-near);
    leaf(near);
  }
  if (horizontal) {
    // nad przejściem poziomej bramy: belka, łuk albo soczewka; pod nią widać przesmyk
    const top = style === 'glass' ? 15 : 12;
    if (art) {
      const top = 12;
      polygon(c,[p(-GATE_HALF-2,-1.5,top),p(GATE_HALF+2,-1.5,top),p(GATE_HALF+2,1.5,top),p(-GATE_HALF-2,1.5,top)],art.wall.beam,mat.dark);
      line(c,p(-GATE_HALF-1,1.5,top),p(GATE_HALF+1,1.5,top),mat.high,0.8);
      const [x,y] = p(0,0,top);
      c.save(); c.translate(x,y); c.scale(0.55,0.55);
      art.gateCrest(c,0,0,color);
      c.restore();
    } else if (style === 'kin') {
      polygon(c,[p(-GATE_HALF-2,-2.4,top),p(GATE_HALF+2,-2.4,top),p(GATE_HALF+2,2.4,top),p(-GATE_HALF-2,2.4,top)],mat.top,mat.dark);
      polygon(c,[p(-GATE_HALF-2,2.4,top),p(GATE_HALF+2,2.4,top),p(GATE_HALF+2,2.4,top-3),p(-GATE_HALF-2,2.4,top-3)],mat.face,mat.dark);
      for (const t of [-6,-2,2,6]) line(c,p(t,2.4,top-0.5),p(t,2.4,top-2.5),mat.base);
    } else if (style === 'spore') {
      // strzępka-łuk z kroplą światła między kapeluszami
      c.beginPath(); c.moveTo(...p(-GATE_HALF-1,0,12)); c.quadraticCurveTo(...p(0,0,19),...p(GATE_HALF+1,0,12));
      c.strokeStyle = mat.dark; c.lineWidth = 3.2; c.stroke();
      c.strokeStyle = mat.top; c.lineWidth = 1.8; c.stroke();
      const [bx,by] = p(0,0,16.5);
      ellipse(c,bx,by,1.6,1.6,tint(color,0.4),mat.dark);
    } else {
      // unosząca się soczewka między obeliskami
      const [x,y] = p(0,0,top+2);
      polygon(c,[[x,y-4],[x+3.5,y],[x,y+4],[x-3.5,y]],mat.top,mat.dark);
      polygon(c,[[x,y-4],[x,y+4],[x-3.5,y]],tint(color,0.15));
      line(c,p(-GATE_HALF+1,0,top-2),p(GATE_HALF-1,0,top-2),tint(color,0.5),0.8);
    }
  }
  post(near);
}
