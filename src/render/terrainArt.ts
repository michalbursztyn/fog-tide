import { BIOMES, B } from '../content/biomes';
import { homelandFloor, homelandFormation, homelandGround, homelandShadow } from './homelandTerrainArt';
// Malowanie terenu w stylu pixel art: 16 pikseli na pole, organiczne granice,
// cieniowanie wysokości i ozdoby (drzewa, szczyty, kryształy, trzciny).
import { T } from '../content/terrain';
import { hash2, valueNoise } from '../sim/noise';
import type { MapData } from '../sim/types';
import { uplandRidge, uplandFloor, uplandShadow } from './uplandArt';
import { forestFloor, forestShadow, forestTree, type ForestKind } from './forestArt';
import { biomeDetail, crystalShadow } from './biomeArt';

export const ART = 16;
export interface TerrainRegion {
  /** Lewa/górna krawędź w kaflach, włącznie. */
  x0: number; y0: number;
  /** Prawa/dolna krawędź w kaflach, wyłącznie. */
  x1: number; y1: number;
}

/** Drobne aktualizacje mapy łączymy w regiony 8×8 kafli z marginesem.
 * Margines zachowuje brzegi, cienie i dekoracje sąsiednich kafli.
 */
export function dirtyTerrainRegions(indices: Iterable<number>, w: number, h: number): TerrainRegion[] {
  const side = 8, columns = Math.ceil(w / side), rows = Math.ceil(h / side);
  const chunks = new Set<number>();
  for (const i of indices) {
    if (!Number.isInteger(i) || i < 0 || i >= w * h) continue;
    const x = i % w, y = Math.floor(i / w);
    chunks.add(Math.floor(y / side) * columns + Math.floor(x / side));
  }
  if (!chunks.size) return [];
  // Przy masowym odkryciu świata pełne odmalowanie może być tańsze.
  if (chunks.size > columns * rows * .35) return [{x0: 0, y0: 0, x1: w, y1: h}];
  return [...chunks].sort((a,b)=>a-b).map(chunk => {
    const x = (chunk % columns) * side, y = Math.floor(chunk / columns) * side;
    return {
      x0: Math.max(0, x - 2), y0: Math.max(0, y - 2),
      x1: Math.min(w, x + side + 2), y1: Math.min(h, y + side + 2),
    };
  });
}

type RGB = [number, number, number];
const hex = (h: string): RGB => {
  const n = parseInt(h.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};

/** trzy odcienie podłoża dla każdego terenu: ciemny, środkowy, jasny */
const GROUND: Record<number, RGB[]> = {
  [T.DEEP]: ['#172730', '#1e333f', '#28404b'].map(hex),
  [T.LOW]: ['#53694e', '#637c58', '#7d916a'].map(hex),
  [T.MEADOW]: ['#667e4b', '#7e9759', '#95aa6c'].map(hex),
  [T.FOREST]: ['#344c38', '#435d3d', '#566f46'].map(hex),
  [T.HILLS]: ['#7f8554', '#939763', '#a7aa74'].map(hex),
  [T.MOUNT]: ['#606572', '#747b83', '#899097'].map(hex),
  [T.GLASS]: ['#4d5067', '#61627c', '#777891'].map(hex),
};
const SHORE: RGB = hex('#a9a68b');
const SHORE_DARK: RGB = hex('#7f8a76');
const FOREST_MOSS = ['#40563b', '#526940', '#677b4c'].map(hex);
const FOREST_LITTER = ['#494f36', '#575b3c', '#696a45'].map(hex);
const MEADOW_DRY = ['#767d49', '#929854', '#acb06d'].map(hex);
const WET_EARTH = ['#3d544c', '#4a6358', '#5c7567'].map(hex);
const GLASS_VIOLET = ['#595566', '#72677a', '#87788f'].map(hex);
const GLASS_BLUE = ['#465d65', '#58707b', '#70868b'].map(hex);
const DEEP_CLOUD = ['#20333f', '#29424d', '#344e58'].map(hex);

const remainingBiome = (t: number) => t === T.DEEP || t === T.LOW || t === T.MEADOW || t === T.GLASS;
const biomePatch = (px: number, py: number, seed: number) =>
  valueNoise((px >> 2) / 17, (py >> 2) / 13, seed + 1201);

// Coherent fields enlarge whole stretches of a range, without removing any of
// the original anchors: smaller turnie still fill every interval at the foot.
const mountainSize = (ridge: number, variation: number) => ridge > .78 ? 4 : ridge > .64 ? 3
  : Math.min(2, Math.floor(ridge * 3 + variation * .5));

function biomeGround(t: number, grain: number, patch: number): RGB {
  let pal = GROUND[t];
  if (t === T.MEADOW && patch > .62) pal = MEADOW_DRY;
  else if (t === T.LOW && patch < .46) pal = WET_EARTH;
  else if (t === T.GLASS) pal = patch > .64 ? GLASS_VIOLET : patch < .34 ? GLASS_BLUE : pal;
  else if (t === T.DEEP && patch > .55) pal = DEEP_CLOUD;
  const n = grain * .68 + patch * .32;
  return n < .38 ? pal[0] : n < .66 ? pal[1] : pal[2];
}

function forestGround(px: number, py: number, seed: number, grain: number): RGB {
  // Kilka pól szerokości: mchy, wilgotne zagłębienia i pasma ściółki.
  // Identyczne obliczenie także pod karczowaniem warstwy osad.
  const patch = valueNoise(px / 46, py / 46, seed + 411);
  const pal = patch > .65 ? FOREST_LITTER : patch > .43 ? FOREST_MOSS : GROUND[T.FOREST];
  const n = grain * .65 + patch * .35;
  return n < .38 ? pal[0] : n < .66 ? pal[1] : pal[2];
}

/** kolor podłoża w pikselu bez cieniowania wysokości (do karczowania i placów) */
export function groundPixel(t: number, px: number, py: number, seed: number, habitat = -1): RGB {
  const pal = GROUND[t];
  const n = valueNoise(px / 3.2, py / 3.2, seed + t * 7) * 0.75 + hash2(px, py, seed) * 0.25;
  if (BIOMES[habitat] && t !== T.DEEP) return homelandGround(habitat, t, px, py, seed, n);
  if (t === T.FOREST) return forestGround(px, py, seed, n);
  if (remainingBiome(t)) return biomeGround(t, n, biomePatch(px, py, seed));
  return n < 0.38 ? pal[0] : n < 0.66 ? pal[1] : pal[2];
}

export function paintTerrain(
  ctx: CanvasRenderingContext2D, map: MapData, seed: number, region?: TerrainRegion,
  originX = 0, originY = 0,
): void {
  const { w, h, terrain, elev } = map;
  const x0 = Math.max(0, Math.min(w, region?.x0 ?? 0)) * ART;
  const y0 = Math.max(0, Math.min(h, region?.y0 ?? 0)) * ART;
  const x1 = Math.max(x0, Math.min(w, region?.x1 ?? w) * ART);
  const y1 = Math.max(y0, Math.min(h, region?.y1 ?? h) * ART);
  if (x1 <= x0 || y1 <= y0) return;
  const rw = x1 - x0;
  const img = ctx.createImageData(rw, y1 - y0);
  const px = img.data;
  // Coarse colour fields are shared by 4x4 art pixels and sampled globally.
  // A lazy, render-local array avoids extra noise calls on every pixel and
  // retains identical colours at chunk boundaries and under clearings.
  const bx0 = x0 >> 2, by0 = y0 >> 2, bw = Math.ceil(x1 / 4) - bx0;
  let patches: Float64Array | undefined;
  const patchAt = (x: number, y: number) => {
    patches ??= new Float64Array(bw * (Math.ceil(y1 / 4) - by0)).fill(-1);
    const i = ((y >> 2) - by0) * bw + (x >> 2) - bx0;
    if (patches[i] < 0) patches[i] = biomePatch(x, y, seed);
    return patches[i];
  };
  const elevAt = (fx: number, fy: number) => {
    const x = Math.max(0, Math.min(w - 1.001, fx - 0.5));
    const y = Math.max(0, Math.min(h - 1.001, fy - 0.5));
    const x0 = Math.floor(x);
    const y0 = Math.floor(y);
    const tx = x - x0;
    const ty = y - y0;
    const a = elev[y0 * w + x0];
    const b = elev[y0 * w + x0 + 1];
    const c = elev[(y0 + 1) * w + x0];
    const d = elev[(y0 + 1) * w + x0 + 1];
    return a + (b - a) * tx + (c - a) * ty + (a - b - c + d) * tx * ty;
  };
  // pole po zniekształceniu: granice terenów stają się organiczne
  const warpedIndex = (fx: number, fy: number) => {
    const wx = fx + (valueNoise(fx * 1.4, fy * 1.4, seed + 11) - 0.5) * 0.8;
    const wy = fy + (valueNoise(fx * 1.4 + 31, fy * 1.4, seed + 23) - 0.5) * 0.8;
    return Math.max(0, Math.min(h - 1, Math.floor(wy))) * w + Math.max(0, Math.min(w - 1, Math.floor(wx)));
  };
  const warped = (fx: number, fy: number) => terrain[warpedIndex(fx, fy)];

  for (let py = y0; py < y1; py++) {
    for (let pxl = x0; pxl < x1; pxl++) {
      const fx = (pxl + 0.5) / ART;
      const fy = (py + 0.5) / ART;
      const tile = warpedIndex(fx, fy), t = terrain[tile];
      const pal = GROUND[t];
      const n = valueNoise(pxl / 3.2, py / 3.2, seed + t * 7) * 0.75 + hash2(pxl, py, seed) * 0.25;
      let c = n < 0.38 ? pal[0] : n < 0.66 ? pal[1] : pal[2];
      if (t === T.FOREST) c = forestGround(pxl, py, seed, n);
      else if (remainingBiome(t)) c = biomeGround(t, n, patchAt(pxl, py));
      const habitat = map.habitat?.[tile] ?? -1;
      if (t !== T.DEEP && BIOMES[habitat]) c = homelandGround(habitat, t, pxl, py, seed, n);
      let shade = 1;
      if (t !== T.DEEP) {
        const e1 = elevAt(fx - 0.35, fy - 0.35);
        const e2 = elevAt(fx + 0.35, fy + 0.35);
        shade = Math.max(0.8, Math.min(1.2, 1 + (e1 - e2) * (t === T.HILLS || t === T.MOUNT ? 3.2 : 2)));
        // brzeg: jasna krawędź przy głębi
        const step = 0.22;
        if (warped(fx + step, fy) === T.DEEP || warped(fx - step, fy) === T.DEEP || warped(fx, fy + step) === T.DEEP || warped(fx, fy - step) === T.DEEP)
          c = n < 0.5 ? SHORE_DARK : SHORE;
      } else {
        const e = elevAt(fx, fy);
        shade = 0.75 + Math.min(0.3, e);
      }
      // posteryzacja cieni: 4 poziomy, żeby nie było gładkich gradientów
      shade = Math.round(shade * 8) / 8;
      const i = ((py - y0) * rw + (pxl - x0)) * 4;
      px[i] = Math.min(255, c[0] * shade);
      px[i + 1] = Math.min(255, c[1] * shade);
      px[i + 2] = Math.min(255, c[2] * shade);
      px[i + 3] = 255;
    }
  }
  // Fragment może być narysowany do osobnej tekstury o lokalnym początku.
  ctx.putImageData(img, x0 - originX, y0 - originY);
  // Dekoracje powstają według globalnych współrzędnych, ale malowane są
  // wyłącznie w zmienionym wycinku, więc są identyczne jak po pełnym renderze.
  ctx.save();
  if (originX || originY) ctx.translate(-originX, -originY);
  if (region) {ctx.beginPath();ctx.rect(x0, y0, rw, y1 - y0);ctx.clip();}
  paintDecorations(ctx, map, seed, warped, region);
  ctx.restore();
}

// ------------------------------------------------------------ ozdoby

type Deco = { y: number; draw: () => void };

export function paintDecorations(
  ctx: CanvasRenderingContext2D,
  map: MapData,
  seed: number,
  warped: (fx: number, fy: number) => number,
  region?: TerrainRegion,
): void {
  const { w, h } = map;
  const decos: Deco[] = [];
  const floor: (() => void)[] = [];
  const shadows: (() => void)[] = [];
  // Dekoracje mogą wystawać poza swój kafel, stąd dodatkowe dwa kafle.
  const fromY = Math.max(0, (region?.y0 ?? 0) - 2), toY = Math.min(h, (region?.y1 ?? h) + 2);
  const fromX = Math.max(0, (region?.x0 ?? 0) - 2), toX = Math.min(w, (region?.x1 ?? w) + 2);
  for (let ty = fromY; ty < toY; ty++)
    for (let tx = fromX; tx < toX; tx++) {
      const r = (k: number) => hash2(tx * 7 + k, ty * 13 - k, seed + 101);
      const ox = tx * ART;
      const oy = ty * ART;
      const at = (dx: number, dy: number) => warped((ox + dx) / ART, (oy + dy) / ART);
      const t = map.terrain[ty * w + tx];
      const habitat = map.habitat?.[ty*w+tx] ?? -1;
      if (BIOMES[habitat] && t !== T.DEEP) {
        const x = ox + 4 + Math.floor(r(2) * 8), y = oy + 9 + Math.floor(r(3) * 6);
        const woodland = t === T.FOREST, rocky = t === T.MOUNT || t === T.HILLS;
        const density = valueNoise(tx / 3.1, ty / 3.1, seed + 6121);
        const size = t === T.MOUNT ? mountainSize(valueNoise(tx / 4, ty / 4, seed + 901), r(4))
          : woodland || rocky ? Math.floor(r(4) * 3) : Math.floor(r(4) * 2);
        const variant = Math.floor(r(5) * (t === T.MOUNT ? 8 : 6));
        for(let k=0;k<2;k++)if(r(30+k*3)<.65)floor.push(()=>homelandFloor(ctx,ox+2+Math.floor(r(31+k*3)*12),oy+3+Math.floor(r(32+k*3)*11),habitat,variant+k));
        // Otwarte pola mają niższe, rzadsze formacje; gąszcze wyraźne, wysokie sylwetki.
        const chance = t === T.MOUNT ? 1 : woodland ? .88 : rocky ? .72 : habitat === B.MYCELIUM ? .22 : .13;
        if(r(1)<chance && (woodland || rocky || density>.36)) {
          shadows.push(()=>homelandShadow(ctx,x,y,size));
          decos.push({y,draw:()=>homelandFormation(ctx,x,y,habitat,size,variant,woodland,t===T.MOUNT)});
        }
        continue;
      }
      if (t === T.FOREST) {
        // Polany i kępy wyłącznie z globalnych współrzędnych. Nie zależą od
        // rozmiaru renderowanego wycinka ani od odkrycia sąsiedniego pola.
        const density = valueNoise(tx / 3.1, ty / 3.1, seed + 701);
        const grove = valueNoise(tx / 5, ty / 5, seed + 709);
        const n = density < .33 ? 1 : density < .66 ? 2 : 3;
        for (let k = 0; k < 3; k++) {
          const dx = 2 + Math.floor(r(120 + k * 3) * 12);
          const dy = 3 + Math.floor(r(121 + k * 3) * 12);
          if (at(dx,dy) !== T.FOREST) continue;
          const variant = Math.floor(r(122 + k * 3) * 10);
          floor.push(() => forestFloor(ctx,ox+dx,oy+dy,variant));
        }
        for (let k = 0; k < n; k++) {
          const dx = 2 + Math.floor(r(2 + k * 11) * 12);
          const dy = 3 + Math.floor(r(3 + k * 11) * 12);
          if (at(dx, dy) !== T.FOREST) continue;
          const choice = r(4 + k * 11);
          const kind: ForestKind = grove > .59 && choice < .82 ? 'fir'
            : grove < .38 && choice < .8 ? 'birch' : choice > .9 ? 'rowan' : 'oak';
          const size = Math.floor(r(5 + k * 11) * 3);
          const palette = kind === 'fir' ? 2 : kind === 'birch' ? 3
            : grove > .5 ? 0 : 1;
          const variant = Math.floor(r(6 + k * 11) * 4);
          const x = ox + dx;
          const y = oy + dy;
          shadows.push(() => forestShadow(ctx,x,y,size));
          decos.push({ y, draw: () => forestTree(ctx,x,y,kind,size,palette,variant) });
        }
      } else if (t === T.MOUNT || t === T.HILLS) {
        const mountain = t === T.MOUNT;
        const ridge = valueNoise(tx / 4, ty / 4, seed + 901);
        const x = ox + 4 + Math.floor(r(2) * 8);
        const y = oy + 9 + Math.floor(r(3) * 6);
        const size = mountain ? mountainSize(ridge, r(4)) : Math.floor(r(4) * 3);
        const variant = Math.floor(r(5) * (mountain ? 8 : 4));
        const palette = ridge > .55 ? 1 : 0;
        if (at(x - ox, y - oy) === t && (mountain || r(1) < .8)) {
          shadows.push(() => uplandShadow(ctx,x,y,mountain,size));
          decos.push({y,draw:()=>uplandRidge(ctx,x,y,mountain,size,variant,palette)});
        }
        for(let k=0;k<2;k++) {
          const dx=2+Math.floor(r(10+k*3)*12),dy=3+Math.floor(r(11+k*3)*12);
          if(at(dx,dy)===t)floor.push(()=>uplandFloor(ctx,ox+dx,oy+dy,mountain,Math.floor(r(12+k*3)*4),palette));
        }
      } else if (t === T.GLASS) {
        const field = valueNoise(tx / 4.2, ty / 4.2, seed + 1301);
        const density = valueNoise(tx / 2.9, ty / 2.9, seed + 1307);
        const palette = field < .27 ? 1 : field > .76 ? 2 : 0;
        if (r(30) < .65) {
          const dx = 3 + Math.floor(r(31) * 10), dy = 4 + Math.floor(r(32) * 10);
          if (at(dx, dy) === t) floor.push(() => biomeDetail(ctx, ox + dx, oy + dy, 'glassFloor', 0, Math.floor(r(33) * 4), palette));
        }
        const n = density < .3 ? 0 : density > .72 ? 2 : 1;
        for (let k = 0; k < n; k++) {
          if (r(2 + k * 7) > .78) continue;
          const x = ox + 3 + Math.floor(r(3 + k * 7) * 10);
          const y = oy + 7 + Math.floor(r(4 + k * 7) * 8);
          if (at(x - ox, y - oy) !== T.GLASS) continue;
          const size = density > .62 ? Math.floor(r(5 + k * 7) * 3) : Math.floor(r(5 + k * 7) * 2);
          const variant = Math.floor(r(6 + k * 7) * 4);
          shadows.push(() => crystalShadow(ctx, x, y, size));
          decos.push({ y, draw: () => biomeDetail(ctx, x, y, 'crystal', size, variant, palette) });
        }
      } else if (t === T.LOW) {
        const wet = valueNoise(tx / 3.6, ty / 3.6, seed + 1409);
        if (wet > .43 && r(1) < .65) {
          const dx = 4 + Math.floor(r(2) * 9), dy = 5 + Math.floor(r(3) * 8);
          if (at(dx, dy) === t) floor.push(() => biomeDetail(ctx, ox + dx, oy + dy, 'pool', wet > .65 ? 2 : 1, Math.floor(r(4) * 4)));
        }
        const n = wet > .58 ? 2 : 1;
        for (let k = 0; k < n; k++) {
          const dx = 2 + Math.floor(r(10 + k * 4) * 13), dy = 7 + Math.floor(r(11 + k * 4) * 8);
          if (at(dx, dy) !== t) continue;
          const size = wet > .6 ? 1 + Math.floor(r(12 + k * 4) * 2) : 0;
          const variant = Math.floor(r(13 + k * 4) * 4);
          decos.push({ y: oy + dy, draw: () => biomeDetail(ctx, ox + dx, oy + dy,
            wet > .36 ? 'reeds' : 'grass', size, variant, wet > .36 ? 0 : 2) });
        }
        if (r(28) < .12) floor.push(() => biomeDetail(ctx, ox + 5, oy + 12, 'stone', 0, Math.floor(r(29) * 4)));
      } else if (t === T.MEADOW) {
        const field = valueNoise(tx / 3.8, ty / 3.8, seed + 1501);
        const bloom = valueNoise(tx / 2.6, ty / 2.6, seed + 1511);
        const palette = biomePatch(ox + 8, oy + 8, seed) > .62 ? 1 : 0;
        for (let k = 0; k < 2; k++) {
          if (r(1 + k * 5) > .55 + field * .35) continue;
          const dx = 2 + Math.floor(r(2 + k * 5) * 13), dy = 4 + Math.floor(r(3 + k * 5) * 11);
          if (at(dx, dy) !== t) continue;
          const flowers = bloom > .62 && r(4 + k * 5) < .65;
          const variant = flowers ? field > .62 ? 2 : field < .38 ? 1 : 0 : Math.floor(r(4 + k * 5) * 4);
          decos.push({ y: oy + dy, draw: () => biomeDetail(ctx, ox + dx, oy + dy,
            flowers ? 'flowers' : 'grass', Math.floor(r(5 + k * 5) * 2), variant, palette) });
        }
        if (field > .56 && r(24) < .13) {
          const x = ox + 8, y = oy + 12;
          if (at(8, 12) === t) decos.push({ y, draw: () => biomeDetail(ctx, x, y, 'shrub', Math.floor(r(25) * 3), Math.floor(r(26) * 4), palette) });
        }
        if (r(28) < .045) floor.push(() => biomeDetail(ctx, ox + 7, oy + 8, 'stone', 0, Math.floor(r(29) * 4)));
      } else if (t === T.DEEP) {
        const current = valueNoise(tx / 5, ty / 3.5, seed + 1601);
        if (r(1) < .18 + current * .45) {
          const dx = 2 + Math.floor(r(2) * 13), dy = 4 + Math.floor(r(3) * 10);
          // The only map input is the known tile type; no hidden world data.
          if (at(dx, dy) === t) floor.push(() => biomeDetail(ctx, ox + dx, oy + dy, 'mist',
            Math.floor(r(4) * 3), Math.floor(r(5) * 4)));
        }
      }
    }
  decos.sort((a, b) => a.y - b.y);
  for (const draw of floor) draw();
  for (const draw of shadows) draw();
  for (const d of decos) d.draw();
}
