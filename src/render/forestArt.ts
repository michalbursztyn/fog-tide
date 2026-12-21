// Bór: mały, skończony atlas sylwetek zapisany jako poziome pasma pikseli.
// Nie wymaga obrazków, DOM ani losowości symulacji. Pasma liczymy raz,
// również przy wielokrotnym odmalowaniu osobnych tekstur multiplayera.
import { hash2 } from '../sim/noise';

type Run = { x: number; y: number; width: number; color: string };
type Sprite = { runs: Run[]; canvas?: OffscreenCanvas };
type Lobe = { x: number; y: number; rx: number; ry: number };
export type ForestKind = 'oak' | 'birch' | 'fir' | 'rowan';

const PALETTES = [
  ['#1e302b', '#294638', '#385b41', '#52764b', '#779254', '#a3b46d'],
  ['#24352b', '#3a4c32', '#53683c', '#718749', '#99a85e', '#c0c77f'],
  ['#1a302e', '#284b42', '#356454', '#4b7a61', '#739974', '#a2b394'],
  ['#28342f', '#414c3b', '#5f6d48', '#819057', '#a8b371', '#cbd095'],
] as const;
const atlas = new Map<string, Sprite>();

function makeTree(kind: ForestKind, size: number, palette: number, variant: number): Run[] {
  const pal = PALETTES[palette];
  const pixels = new Map<string, string>();
  const put = (x: number, y: number, color: string) => pixels.set(`${x},${y}`, color);
  const height = (kind === 'fir' ? 15 : kind === 'birch' ? 14 : 11) + size * 3;
  const lean = variant % 2 ? 1 : -1;
  // Raczej korzenie i rozwidlenie niż samotny brązowy piksel pod kółkiem.
  for (let y = -8 - size; y <= 0; y++) {
    const x = y < -4 ? lean : 0;
    put(x, y, kind === 'birch' ? '#c1c3a2' : '#846846');
    put(x + 1, y, kind === 'birch' ? '#626f60' : '#493e2f');
    if (kind === 'birch' && y % 3 === 0) put(x, y, '#424c40');
  }
  put(-1, 0, '#4c4b33'); put(2, 0, '#3a4432');
  put(-2, 1, '#596143'); put(3, 1, '#354334');
  for (let i = 0; i < 4; i++) {
    put(lean - i, -6 - i, '#716046');
    put(1 + i, -5 - i, '#494333');
  }

  if (kind === 'fir') {
    const tiers = [0, 4 + size, 8 + size * 2];
    for (let y = -height; y < -2; y++) {
      const row = y + height;
      let half = -1, local = 0;
      for (let t = 0; t < tiers.length; t++) {
        const d = row - tiers[t];
        if (d >= 0 && d < 7 + size) {
          const spread = Math.floor(d * .65) + t;
          if (spread > half) { half = spread; local = d; }
        }
      }
      if (half < 0) continue;
      // Schodkowe gałęzie; po bokach pojedyncze igły, bez gładkich trójkątów.
      const offset = row < 6 ? lean : 0;
      for (let x = -half; x <= half; x++) {
        if (Math.abs(x) === half && (row + variant) % 3 === 0 && half > 1) continue;
        const noise = hash2(Math.floor(x / 2), row, variant + 817);
        let tone = x < 0 ? 3 : 2;
        if (Math.abs(x) === half || local > 5 + size) tone = 0;
        else if (x > half * .5) tone = 1;
        else if (x < 0 && noise > .68) tone = 4;
        else if (noise < .16) tone--;
        put(x + offset, y, pal[tone]);
      }
    }
    put(lean, -height, pal[4]);
  } else {
    const radius = kind === 'birch' ? 3 + size : 4 + size;
    const lobes: Lobe[] = kind === 'birch' ? [
      {x:lean,y:-height+3,rx:radius-1,ry:4},
      {x:-2,y:-height+7,rx:radius,ry:4+size},
      {x:2,y:-height+8,rx:radius,ry:3+size},
    ] : [
      {x:lean,y:-height+3,rx:radius-1,ry:3+size},
      {x:-radius+2,y:-height+6,rx:radius,ry:3+size},
      {x:radius-1,y:-height+5,rx:radius-1,ry:3+size},
      {x:1,y:-height+8,rx:radius,ry:3},
    ];
    for (let y = -height; y <= -3; y++) for (let x = -11; x <= 11; x++) {
      let metric = Infinity, lobe = lobes[0];
      for (const l of lobes) {
        const d = ((x-l.x)/l.rx)**2 + ((y-l.y)/l.ry)**2;
        if (d < metric) {metric=d;lobe=l;}
      }
      const grain = hash2(x, y, variant + 91);
      if (metric > 1 || (metric > .84 && grain < .24)) continue;
      // Każdy płat ma własną płaszczyznę światła. Faktura w plamkach,
      // a nie szum na każdym pikselu; chłodny cień pod ciepłą koroną.
      const light = (x-lobe.x)/lobe.rx + (y-lobe.y)/lobe.ry;
      const cluster = hash2(Math.floor((x + variant) / 2), Math.floor(y / 2), variant + 311);
      let tone = light < -.85 ? 4 : light < -.15 ? 3 : light > .8 ? 1 : 2;
      if (cluster > .78 && tone > 1) tone++;
      if (cluster < .17 && tone > 1) tone--;
      if (metric > .78) tone = light < -.5 ? 2 : 0;
      if (kind === 'birch' && y > -6 && grain < .28) continue;
      put(x, y, pal[tone]);
    }
    if (kind === 'rowan') {
      // Rzadki akcent jarzębiny, na tyle stonowany, by nie udawał celu gry.
      put(-2,-height+7,'#aa7757'); put(-1,-height+7,'#c99965');
      put(3,-height+5,'#9b624d');
    }
  }

  // Łączenie sąsiednich pikseli w pasma zmniejsza liczbę wywołań Canvas2D.
  const runs: Run[] = [];
  for (let y = -height; y <= 1; y++) {
    for (let x = -11; x <= 11;) {
      const color = pixels.get(`${x},${y}`);
      if (!color) {x++;continue;}
      const start = x++;
      while (x <= 11 && pixels.get(`${x},${y}`) === color) x++;
      runs.push({x:start,y,width:x-start,color});
    }
  }
  // Pasma nie nakładają się, więc grupowanie koloru nie zmienia obrazu.
  // Zmiana fillStyle kosztuje więcej niż wypisanie kolejnego prostokąta.
  return runs.sort((a,b)=>a.color.localeCompare(b.color));
}

/** Maksymalny zasięg drzewa: 21 px w górę, 11 na boki, 1 w dół.
 * Mieści się w istniejącym marginesie dwóch kafli (32 px). */
export function forestTree(
  ctx: CanvasRenderingContext2D, x: number, y: number,
  kind: ForestKind, size: number, palette: number, variant: number,
): void {
  const key = `${kind}:${size}:${palette}:${variant}`;
  let sprite = atlas.get(key);
  if (!sprite) {sprite={runs:makeTree(kind,size,palette,variant)};atlas.set(key,sprite);}
  // W przeglądarce jedna kopia 23×23 px zastępuje setki prostokątów.
  // Atlas ma najwyżej 4 gatunki × 3 rozmiary × 4 palety × 4 warianty
  // (ok. 400 KiB surowych pikseli). Bez OffscreenCanvas działa wersja pasmowa.
  if (typeof OffscreenCanvas !== 'undefined' && typeof ctx.drawImage === 'function') {
    if (!sprite.canvas) {
      const canvas = new OffscreenCanvas(23,23);
      const ink = canvas.getContext('2d');
      if (ink) {paintRuns(ink,sprite.runs,11,21);sprite.canvas=canvas;}
    }
    if (sprite.canvas) {ctx.drawImage(sprite.canvas,x-11,y-21);return;}
  }
  paintRuns(ctx,sprite.runs,x,y);
}

function paintRuns(
  ctx: Pick<CanvasRenderingContext2D,'fillStyle'|'fillRect'>,
  runs: Run[], x: number, y: number,
): void {
  let color = '';
  for (const run of runs) {
    if (run.color !== color) {color=run.color;ctx.fillStyle=color;}
    ctx.fillRect(x+run.x,y+run.y,run.width,1);
  }
}

export function forestShadow(ctx: CanvasRenderingContext2D, x: number, y: number, size: number): void {
  // Światło z lewego górnego rogu; wszystkie cienie leżą POD roślinami.
  ctx.fillStyle='rgba(14,29,25,0.24)';
  ctx.fillRect(x-3-size,y,9+size*3,2);
  ctx.fillRect(x-1-size,y+2,10+size*2,2);
  ctx.fillStyle='rgba(14,29,25,0.18)';
  ctx.fillRect(x,y+4,7+size*2,1);
}

export function forestFloor(ctx: CanvasRenderingContext2D, x: number, y: number, variant: number): void {
  const dot=(dx:number,dy:number,c:string,w=1,h=1)=>{
    ctx.fillStyle=c;ctx.fillRect(x+dx,y+dy,w,h);
  };
  if (variant < 5) {
    // Paproć: drobne, naprzemienne listki na ciemnej łodydze.
    dot(-3,1,'#2b4235',7,2);dot(0,-2,'#75915b',1,4);
    dot(-2,-1,'#688950',2);dot(1,0,'#567a49',2);
    dot(-3,1,'#466e43',2);dot(1,2,'#395d3c',3);
  } else if (variant < 8) {
    // Ściółka: ochra, oliwka i wilgotne drewno zamiast jaskrawych kropek.
    dot(-2,0,'#776b45',2);dot(1,2,'#a18a55');
    dot(2,-1,'#626b42',2);dot(0,1,'#324d38');
  } else if (variant === 8) {
    dot(-2,1,'#2b4036',7);dot(-2,-1,'#574d39',6,2);
    dot(-1,-1,'#88754e',4);dot(3,0,'#b39864');
    dot(0,-2,'#6d8252',2); // Mech na zwalonym konarze.
  } else {
    // Małe kościane kapelusze, bez animacji i świetlnych efektów co klatkę.
    dot(0,0,'#8e9b76',1,2);dot(-1,-1,'#c0c6a0',3);
    dot(3,1,'#7e8a69');dot(2,0,'#a8b691',2);
  }
}
