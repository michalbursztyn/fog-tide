// Four remaining biomes: integer pixel silhouettes in a finite, lazy atlas.
// Every detail fits inside the existing 32 px chunk repaint halo.
import { hash2 } from '../sim/noise';

export type BiomeDetail = 'crystal' | 'glassFloor' | 'pool' | 'reeds'
  | 'grass' | 'flowers' | 'shrub' | 'stone' | 'mist';
type Bounds = { width: number; height: number; left: number; top: number };
type Run = { x: number; y: number; width: number; color: string };
type Sprite = { runs: Run[]; bounds: Bounds; canvas?: OffscreenCanvas };
type Point = readonly [number, number];
const atlas = new Map<string, Sprite>();
const BOUNDS: Record<BiomeDetail, Bounds> = {
  crystal: { width: 31, height: 30, left: 15, top: 27 },
  glassFloor: { width: 25, height: 12, left: 12, top: 7 },
  pool: { width: 33, height: 19, left: 16, top: 12 },
  reeds: { width: 21, height: 19, left: 10, top: 17 },
  grass: { width: 15, height: 10, left: 7, top: 8 },
  flowers: { width: 17, height: 11, left: 8, top: 8 },
  shrub: { width: 21, height: 15, left: 10, top: 12 },
  stone: { width: 15, height: 8, left: 7, top: 5 },
  mist: { width: 61, height: 23, left: 30, top: 13 },
};
const CRYSTAL = [
  ['#302c47', '#494263', '#67648b', '#8c88ae', '#b4b7ce', '#e0e4de'],
  ['#293c45', '#405862', '#5b7a83', '#80a0a4', '#acccc4', '#d9e9d5'],
  ['#393147', '#55445e', '#7b637c', '#a48b9e', '#cbb7c3', '#ece1db'],
] as const;
const LEAVES = [
  ['#3b513a', '#526b43', '#6e884e', '#97ab69', '#b7c586'],
  ['#494f35', '#677040', '#879451', '#aab36b', '#c8c68b'],
  ['#344f45', '#4c6d55', '#6b8b69', '#99b38b', '#c1cd9d'],
] as const;

class Raster {
  private readonly pixels = new Map<number, string>();
  constructor(readonly bounds: Bounds) {}
  put(x: number, y: number, color: string): void {
    const xx = x + this.bounds.left, yy = y + this.bounds.top;
    if (xx >= 0 && yy >= 0 && xx < this.bounds.width && yy < this.bounds.height)
      this.pixels.set(yy * this.bounds.width + xx, color);
  }
  rect(x: number, y: number, width: number, height: number, color: string): void {
    for (let dy = 0; dy < height; dy++) for (let dx = 0; dx < width; dx++) this.put(x + dx, y + dy, color);
  }
  line(x: number, y: number, toX: number, toY: number, color: string): void {
    const dx = Math.abs(toX - x), dy = -Math.abs(toY - y);
    const sx = x < toX ? 1 : -1, sy = y < toY ? 1 : -1;
    let error = dx + dy;
    for (;;) {
      this.put(x, y, color); if (x === toX && y === toY) break;
      const twice = error * 2;
      if (twice >= dy) { error += dy; x += sx; }
      if (twice <= dx) { error += dx; y += sy; }
    }
  }
  polygon(points: readonly Point[], color: string): void {
    const minX = Math.min(...points.map(p => p[0])), maxX = Math.max(...points.map(p => p[0]));
    const minY = Math.min(...points.map(p => p[1])), maxY = Math.max(...points.map(p => p[1]));
    for (let y = minY; y <= maxY; y++) for (let x = minX; x <= maxX; x++) {
      let inside = false;
      for (let a = 0, b = points.length - 1; a < points.length; b = a++) {
        const p = points[a], q = points[b];
        if ((p[1] > y + .5) !== (q[1] > y + .5)
          && x + .5 < (q[0] - p[0]) * (y + .5 - p[1]) / (q[1] - p[1]) + p[0]) inside = !inside;
      }
      if (inside) this.put(x, y, color);
    }
  }
  runs(): Run[] {
    const runs: Run[] = [], { width, height, left, top } = this.bounds;
    for (let y = 0; y < height; y++) for (let x = 0; x < width;) {
      const color = this.pixels.get(y * width + x);
      if (!color) { x++; continue; }
      const start = x++;
      while (x < width && this.pixels.get(y * width + x) === color) x++;
      runs.push({ x: start - left, y: y - top, width: x - start, color });
    }
    return runs.sort((a, b) => a.color.localeCompare(b.color));
  }
}

function crystal(r: Raster, size: number, variant: number, palette: number): void {
  const p = CRYSTAL[palette];
  // Smaller, differently tilted prisms behind the main column.
  const shard = (cx: number, base: number, height: number, half: number, lean: number, broken: boolean) => {
    const tip = cx + lean, shoulder = -height + 4;
    const top: Point[] = broken
      ? [[tip - 2, base - height + 2], [tip, base - height + 4], [tip + 2, base - height]]
      : [[tip, base - height]];
    r.polygon([[cx - half, base], [tip - half, base + shoulder], ...top,
      [tip + half, base + shoulder + 1], [cx + half, base]], p[1]);
    r.polygon([[cx - half, base], [tip - half, base + shoulder], top[0], [cx - 1, base]], p[3]);
    r.polygon([[cx - 1, base], top[top.length - 1], [tip + half - 1, base + shoulder + 1], [cx + half - 1, base]], p[2]);
    r.line(tip - half, base + shoulder, cx - half, base - 1, p[4]);
    if (!broken) r.line(tip - 1, base - height + 1, tip - half + 1, base + shoulder, p[5]);
    // A dark fracture and one short reflected edge, rather than white glitter.
    r.line(cx - half + 1, base - Math.floor(height * .38), cx + half - 2, base - Math.floor(height * .38) - 2, p[1]);
    r.rect(cx - 2, base - 3, 2, 1, p[4]);
  };
  shard(variant % 2 ? 7 : -7, -1, 8 + size * 3, 3, variant % 2 ? 2 : -2, variant === 3);
  shard(variant % 2 ? -6 : 6, 1, 6 + size * 2, 2, variant % 2 ? -3 : 3, false);
  shard(0, 1, 13 + size * 5, 4 + (size === 2 ? 1 : 0), variant % 2 ? -2 : 2, variant === 2);
  r.polygon([[-8, 1], [-4, -1], [2, 0], [8, 2], [0, 3]], p[0]);
  r.line(-5, 0, -1, 1, p[2]); r.rect(5, 1, 2, 1, p[3]);
}

function glassFloor(r: Raster, variant: number, palette: number): void {
  const p = CRYSTAL[palette];
  r.polygon([[-11, 0], [-5, -5], [2, -6], [11, -2], [8, 3], [-4, 4]], p[1]);
  r.polygon([[-10, -1], [-5, -5], [1, -5], [0, -1], [-4, 1]], p[2]);
  r.polygon([[1, -5], [10, -2], [2, -1], [0, 3]], p[2]);
  r.line(-5, -5, 0, -1, p[0]); r.line(0, -1, -2, 3, p[0]); r.line(0, -1, 9, -2, p[0]);
  r.line(-9, -2, -5, -4, p[3]);
  if (variant % 2) { r.rect(5, 1, 3, 1, p[3]); r.rect(7, 0, 2, 1, p[4]); }
  else { r.rect(-3, 4, 4, 1, p[2]); r.rect(-3, 3, 2, 1, p[3]); }
}

function pool(r: Raster, size: number, variant: number): void {
  const rx = 9 + size * 3, ry = 4 + size;
  for (let y = -ry - 2; y <= ry; y++) for (let x = -rx; x <= rx; x++) {
    const metric = ((x + (y > 0 ? 2 : -1)) / rx) ** 2 + (y / ry) ** 2;
    const cut = hash2(Math.floor(x / 3), Math.floor(y / 2), variant + 181);
    if (metric > .94 + cut * .14) continue;
    let color = metric > .74 ? y < 0 ? '#8c9270' : '#425448'
      : metric > .5 ? '#465e59' : y < -1 ? '#344e50' : '#2b454b';
    if (metric < .7 && y === -2 && x < 4 && x > -rx + 3) color = '#6b8980';
    if (metric < .5 && y === -1 && x > -4 && x < 1) color = '#91a398';
    if (metric > .6 && cut > .67) color = '#728464';
    r.put(x, y, color);
  }
  r.rect(-5, 1, 2, 1, '#869569'); r.rect(-3, 2, 3, 1, '#566f54');
  if (variant === 3) { r.rect(4, -1, 3, 1, '#91a078'); r.rect(6, 0, 2, 1, '#4f6b55'); }
  r.rect(-rx + 2, ry - 1, 3, 1, '#a09d7c');
}

function reeds(r: Raster, size: number, variant: number): void {
  r.rect(-7, 0, 14, 2, '#3c5544'); r.rect(-4, -1, 8, 1, '#6b7750');
  for (let i = 0; i < 6; i++) {
    const x = -6 + i * 2, height = 5 + size * 3 + Math.floor(hash2(i, variant, 72) * 4);
    const lean = (i % 3) - 1, tip = x + lean;
    r.line(x, 0, tip, -height, i % 2 ? '#8e9c67' : '#617f59');
    r.line(x, -2, x + (i % 2 ? 3 : -3), -Math.floor(height * .6), '#a3af75');
    r.line(x, -3, x - (i % 2 ? 2 : -2), -Math.floor(height * .45), '#52714e');
    if ((i + variant) % 3 !== 0) {
      r.rect(tip, -height, 1, 3, '#78634c'); r.put(tip, -height - 1, '#b4a177');
    }
  }
  r.rect(-3, 1, 7, 1, '#486246');
}

function grass(r: Raster, size: number, variant: number, palette: number): void {
  const p = LEAVES[palette];
  r.rect(-5, 0, 11, 2, p[0]); r.rect(-3, -1, 7, 2, p[1]);
  for (let i = 0; i < 5; i++) {
    const x = -4 + i * 2, height = 2 + size + (i + variant) % 3;
    r.line(x, 0, x + (i % 2 ? 1 : -1), -height, p[i % 2 ? 3 : 2]);
    if (variant === 3 && i % 2) r.put(x + 1, -height - 1, p[4]);
  }
  r.rect(-2, 1, 4, 1, p[2]);
}

function flowers(r: Raster, size: number, variant: number, palette: number): void {
  grass(r, 0, variant, palette);
  const petals = ['#d8d6ad', '#c8b4cb', '#d0bc82', '#b7c5cf'];
  for (let i = 0; i < 4 + size; i++) {
    const x = -6 + i * 2, y = -3 - Math.floor(hash2(i, variant, 521) * 4);
    r.line(x, 0, x + 1, y + 1, '#536f43');
    r.rect(x, y, 3, 1, petals[variant]); r.put(x + 1, y - 1, petals[variant]);
    r.put(x + 1, y, variant === 2 ? '#998650' : '#ab9d63');
    r.put(x - 1, -1, '#8ea267');
  }
}

function shrub(r: Raster, size: number, variant: number, palette: number): void {
  const p = LEAVES[palette], rx = 6 + size, ry = 4 + size;
  r.rect(-rx, 0, rx * 2 + 2, 2, p[0]);
  for (let y = -ry * 2; y < 0; y++) for (let x = -rx - 1; x <= rx + 1; x++) {
    const a = ((x + 2) / rx) ** 2 + ((y + ry) / ry) ** 2;
    const b = ((x - 3) / (rx - 1)) ** 2 + ((y + ry - 1) / (ry - 1)) ** 2;
    const edge = Math.min(a, b), grain = hash2(Math.floor(x / 2), Math.floor(y / 2), variant + 47);
    if (edge > 1 || (edge > .8 && grain < .22)) continue;
    let tone = x + y < -ry ? 3 : x > 3 ? 1 : 2;
    if (grain > .72 && tone > 1) tone++;
    if (edge > .78) tone = x < -2 ? 2 : 0;
    r.put(x, y, p[tone]);
  }
  if (variant === 2) { r.rect(-3, -4, 2, 1, '#b99b80'); r.put(3, -3, '#a88978'); }
  r.rect(-2, 0, 4, 1, '#6a6948');
}

function stone(r: Raster, variant: number): void {
  r.polygon([[-5, 1], [-5, -2], [-2, -4], [2, -3], [4, 0], [3, 2]], '#626e60');
  r.polygon([[-5, -2], [-2, -4], [2, -3], [0, -1], [-3, 0]], '#a7ab8c');
  r.line(-3, 0, 2, -1, '#838e75'); r.rect(3, 1, 3, 1, '#405443');
  if (variant % 2) { r.rect(4, -1, 2, 1, '#b1ad90'); r.rect(4, 0, 3, 1, '#727b66'); }
}

function mist(r: Raster, size: number, variant: number): void {
  const rx = 17 + size * 4, ry = 5 + size;
  // Broken, nested contours form stretched eddies, with empty dark centres.
  // Colours stay dim enough to read as mist rather than a passable island.
  for (let y = -ry - 1; y <= ry; y++) for (let x = -rx; x <= rx; x++) {
    const bend = Math.round((y / ry) ** 2 * (variant % 2 ? -4 : 4));
    const nx = (x - bend) / rx, ny = y / ry, metric = nx * nx + ny * ny;
    const grain = hash2(Math.floor(x / 4), y, 817 + variant);
    if (metric > 1 || metric < .54 || (x > rx * .3 && y > 0) || grain < .15) continue;
    const color = metric > .86 ? '#293f4e' : y < 0 ? '#354d5b' : '#213543';
    r.put(x, y - 1, color);
  }
  r.line(-rx + 5, -1, -5, 0, '#304957');
  r.line(-3, 0, 7 + size * 2, -1, '#3b5360');
  r.line(9, -2, 13 + size * 2, -3, '#2b414f');
  if (variant === 3) {
    r.rect(-7, -4, 6, 1, '#3c5460'); r.rect(-11, -3, 4, 1, '#304956');
  }
}

export function biomeDetail(ctx: CanvasRenderingContext2D, x: number, y: number,
  kind: BiomeDetail, size = 0, variant = 0, palette = 0): void {
  const key = `${kind}:${size}:${variant}:${palette}`;
  let sprite = atlas.get(key);
  if (!sprite) {
    const bounds = BOUNDS[kind], r = new Raster(bounds);
    switch (kind) {
      case 'crystal': crystal(r, size, variant, palette); break;
      case 'glassFloor': glassFloor(r, variant, palette); break;
      case 'pool': pool(r, size, variant); break;
      case 'reeds': reeds(r, size, variant); break;
      case 'grass': grass(r, size, variant, palette); break;
      case 'flowers': flowers(r, size, variant, palette); break;
      case 'shrub': shrub(r, size, variant, palette); break;
      case 'stone': stone(r, variant); break;
      case 'mist': mist(r, size, variant); break;
    }
    sprite = { bounds, runs: r.runs() }; atlas.set(key, sprite);
  }
  const paint = (c: Pick<CanvasRenderingContext2D, 'fillStyle' | 'fillRect'>, ox: number, oy: number) => {
    let color = '';
    for (const run of sprite!.runs) {
      if (color !== run.color) { color = run.color; c.fillStyle = color; }
      c.fillRect(ox + run.x, oy + run.y, run.width, 1);
    }
  };
  if (typeof OffscreenCanvas !== 'undefined' && typeof ctx.drawImage === 'function') {
    if (!sprite.canvas) {
      const { width, height, left, top } = sprite.bounds, canvas = new OffscreenCanvas(width, height);
      const ink = canvas.getContext('2d');
      if (ink) { paint(ink, left, top); sprite.canvas = canvas; }
    }
    if (sprite.canvas) { ctx.drawImage(sprite.canvas, x - sprite.bounds.left, y - sprite.bounds.top); return; }
  }
  paint(ctx, x, y);
}

export function crystalShadow(ctx: CanvasRenderingContext2D, x: number, y: number, size: number): void {
  ctx.fillStyle = 'rgba(24,25,44,0.25)';
  ctx.fillRect(x - 6, y, 14 + size * 2, 2);
  ctx.fillRect(x - 2, y + 2, 12 + size * 3, 2);
}
