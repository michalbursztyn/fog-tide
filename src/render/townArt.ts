// Warstwa osad: karczowanie lasu, drogi, place, pola z płotami, palisady i mury, ślady wyrębu.
// Malowana pikselami (16 px na pole, tak jak teren) i przemalowywana tylko wtedy, gdy zmieni się układ zabudowy.
import { FACTIONS, type Style } from '../content/factions';
import { drawnStyle, raceArt } from './races';
import { SPECS } from '../content/specs';
import { T } from '../content/terrain';
import { B } from '../content/biomes';
import { hash2, valueNoise } from '../sim/noise';
import { Rng } from '../sim/rng';
import type { Building, GameState, Settlement } from '../sim/types';
import { derived, fdef } from '../sim/world';
import { propKey } from './settlementArt';
import { BUILDINGS } from '../content/buildings';
import { militaryPropKey, standardKey } from './districtArt';
import { ART, groundPixel, type TerrainRegion } from './terrainArt';
import { tierOf, workLands, workTier } from '../sim/works';
import { penLands } from '../sim/herds-rules';
import { mineLands } from '../sim/mines-rules';
import { MINING } from '../content/mines';

type RGB = [number, number, number];
const hex = (h: string): RGB => {
  const n = parseInt(h.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16);

interface Pal {
  roadA: RGB;
  roadB: RGB;
  roadEdge: RGB;
  plaza: RGB;
  plaza2: RGB;
  soilA: RGB;
  soilB: RGB;
  crops: RGB[];
  fence: RGB;
  fenceDark: RGB;
}

const PAL: Record<'kin' | 'spore' | 'glass' | 'beast', Pal> = {
  kin: {
    roadA: hex('#b09b6e'),
    roadB: hex('#a08c60'),
    roadEdge: hex('#7a6842'),
    plaza: hex('#9c9890'),
    plaza2: hex('#85817b'),
    soilA: hex('#6e5436'),
    soilB: hex('#5b4429'),
    crops: [hex('#d8bf63'), hex('#8fb85a'), hex('#c9884e')],
    fence: hex('#9a7345'),
    fenceDark: hex('#5e4426'),
  },
  spore: {
    roadA: hex('#85708b'),
    roadB: hex('#755f7b'),
    roadEdge: hex('#4d3d55'),
    plaza: hex('#8d7f95'),
    plaza2: hex('#76688d'),
    soilA: hex('#4f3f55'),
    soilB: hex('#3f3346'),
    crops: [hex('#c58ad6'), hex('#9d6bb0'), hex('#e8b8ee')],
    fence: hex('#d9b8df'),
    fenceDark: hex('#85608f'),
  },
  glass: {
    roadA: hex('#d3dfe4'),
    roadB: hex('#bccdd5'),
    roadEdge: hex('#8aa0aa'),
    plaza: hex('#cfdde3'),
    plaza2: hex('#aabfca'),
    soilA: hex('#8aa4ad'),
    soilB: hex('#7a949d'),
    crops: [hex('#e8fbff'), hex('#bfe3ef'), hex('#f4e7ff')],
    fence: hex('#f0fbff'),
    fenceDark: hex('#8bb5c4'),
  },
  beast: {
    roadA: hex('#999'),
    roadB: hex('#888'),
    roadEdge: hex('#666'),
    plaza: hex('#999'),
    plaza2: hex('#888'),
    soilA: hex('#666'),
    soilB: hex('#555'),
    crops: [hex('#aaa')],
    fence: hex('#aaa'),
    fenceDark: hex('#666'),
  },
};

class Buf {
  constructor(
    public data: Uint8ClampedArray,
    public W: number,
    public H: number,
    public x0 = 0, public y0 = 0, public x1 = W, public y1 = H,
  ) {}
  set(x: number, y: number, c: RGB, a = 255): void {
    if (x < 0 || y < 0 || x >= this.W || y >= this.H) return;
    const p = (y * this.W + x) * 4;
    if (!Number.isInteger(p)) return;
    if (!Number.isInteger(x) || !Number.isInteger(y)) {
      // Legacy military discs can address fractional pixels. Retain their exact byte
      // output (including channel alignment), clipping the DESTINATION rather than the sample.
      for (let j = 0; j < 4; j++) if (this.containsByte(p + j)) this.data[p + j] = j === 3 ? a : c[j];
      return;
    }
    if (x < this.x0 || y < this.y0 || x >= this.x1 || y >= this.y1) return;
    this.data[p] = c[0];
    this.data[p + 1] = c[1];
    this.data[p + 2] = c[2];
    this.data[p + 3] = a;
  }
  has(x: number, y: number): boolean {
    return x >= 0 && y >= 0 && x < this.W && y < this.H && this.data[(y * this.W + x) * 4 + 3] > 0;
  }
  intersects(x0: number, y0: number, x1: number, y1: number): boolean {
    return x0 < this.x1 && y0 < this.y1 && x1 >= this.x0 && y1 >= this.y0;
  }
  private containsByte(p: number): boolean {
    const pixel = Math.floor(p / 4), x = pixel % this.W, y = Math.floor(pixel / this.W);
    return x >= this.x0 && y >= this.y0 && x < this.x1 && y < this.y1;
  }
  accepts(x: number, y: number): boolean {
    if (x < 0 || y < 0 || x >= this.W || y >= this.H) return false;
    const p = (y * this.W + x) * 4;
    return Number.isInteger(p) && (this.containsByte(p) || this.containsByte(p + 3));
  }
}

function styleOf(s: GameState, faction: number): Style {
  return drawnStyle(fdef(s, faction).style);
}

/** kolory drogi, placu, pól i płotów w stylu kultury lub rasy */
function palOf(style: Style): Pal {
  return raceArt(style)?.town ?? PAL[style === 'spore' || style === 'glass' || style === 'beast' ? style : 'kin'];
}

function tileTerrain(s: GameState, ax: number, ay: number): number {
  const tx = Math.floor(ax / ART);
  const ty = Math.floor(ay / ART);
  if (tx < 0 || ty < 0 || tx >= s.map.w || ty >= s.map.h) return T.DEEP;
  return s.map.terrain[ty * s.map.w + tx];
}

const blocked = (t: number) => t === T.DEEP || t === T.MOUNT;

/** karczuje las w nieregularnym kole (tylko na polach leśnych) */
function clearBlob(buf: Buf, s: GameState, cx: number, cy: number, r: number, dither = 0.18): void {
  const R = Math.ceil(r + 3);
  if (!buf.intersects(cx - R, cy - R, cx + R, cy + R)) return;
  for (let y = cy - R + Math.max(0, Math.ceil(buf.y0 - (cy - R))); y <= cy + R && y < buf.y1; y++)
    for (let x = cx - R + Math.max(0, Math.ceil(buf.x0 - (cx - R))); x <= cx + R && x < buf.x1; x++) {
      const d = Math.hypot(x - cx, y - cy) / r;
      const n = valueNoise(x / 5, y / 5, s.seed + 9) - 0.5;
      const dd = d + n * 0.5;
      if (dd >= 1) continue;
      const tx=Math.floor(x/ART),ty=Math.floor(y/ART),i=ty*s.map.w+tx;
      if(tx<0||ty<0||tx>=s.map.w||ty>=s.map.h||blocked(tileTerrain(s,x,y)))continue;
      const habitat=s.map.habitat?.[i]??-1;
      const terrain=tileTerrain(s,x,y);
      if (terrain !== T.FOREST && terrain !== T.GLASS && habitat < 1) continue;
      if (dd > 1 - dither && BAYER[(y & 3) * 4 + (x & 3)] < (dd - (1 - dither)) / dither) continue;
      buf.set(x, y, groundPixel(terrain===T.GLASS?T.GLASS:T.MEADOW, x, y, s.seed, habitat));
    }
}

function disc(buf: Buf, s: GameState, cx: number, cy: number, r: number, col: (x: number, y: number) => RGB | null): void {
  const R = Math.ceil(r + 2);
  const fractional = !Number.isInteger(cx) || !Number.isInteger(cy);
  if (!fractional && !buf.intersects(cx - R, cy - R, cx + R, cy + R)) return;
  // Preserve the original fractional sample grid used by military-yard discs.
  for (let y = cy - R + (fractional ? 0 : Math.max(0, Math.ceil(buf.y0 - (cy - R)))); y <= cy + R && y < buf.y1; y++)
    for (let x = cx - R + (fractional ? 0 : Math.max(0, Math.ceil(buf.x0 - (cx - R)))); x <= cx + R && (fractional || x < buf.x1); x++) {
      if (fractional && !buf.accepts(x, y)) continue;
      const d = Math.hypot(x - cx, y - cy);
      const n = (valueNoise(x / 3, y / 3, s.seed + 21) - 0.5) * 2.2;
      if (d + n >= r) continue;
      if (blocked(tileTerrain(s, x, y))) continue;
      const c = col(x, y);
      if (c) buf.set(x, y, c);
    }
}

function centerOf(b: { x: number; y: number }): [number, number] {
  return [b.x * ART + ART / 2, b.y * ART + ART / 2];
}

// ------------------------------------------------------------ pola

export function fieldComponents(s: GameState): Map<number, number> {
  // numer składowej spójnej pól (dla koloru upraw i kierunku bruzd)
  const w = s.map.w;
  const comp = new Map<number, number>();
  const d = derived(s);
  for (const b of s.buildings) {
    if (b.type !== 'farm' && b.type !== 'nets') continue;
    const k = b.y * w + b.x;
    if (comp.has(k)) continue;
    const stack = [b];
    comp.set(k, k);
    while (stack.length) {
      const c = stack.pop()!;
      for (const [dx, dy] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ]) {
        const o = d.tileBuilding.get((c.y + dy) * w + c.x + dx);
        const ok = o && o.type === c.type && o.faction === c.faction;
        if (!ok) continue;
        const ok2 = o!.y * w + o!.x;
        if (comp.has(ok2)) continue;
        comp.set(ok2, k);
        stack.push(o!);
      }
    }
  }
  return comp;
}

function paintField(buf: Buf, s: GameState, b: Building, comp: number, pal: Pal): void {
  const w = s.map.w;
  const d = derived(s);
  const x0 = b.x * ART;
  const y0 = b.y * ART;
  if (!buf.intersects(x0, y0, x0 + ART, y0 + ART)) return;
  const horizontal = hash2(comp, 1, s.seed) < 0.5;
  const cropCol = pal.crops[Math.floor(hash2(comp, 2, s.seed) * pal.crops.length)];
  const ready = b.progress >= 1;
  const ripe = ready ? Math.min(1, 0.45 + s.map.silt[b.y * w + b.x] * 0.6) : 0;
  for (let y = 0; y < ART; y++)
    for (let x = 0; x < ART; x++) {
      const ax = x0 + x;
      const ay = y0 + y;
      const row = horizontal ? ay : ax;
      const along = horizontal ? ax : ay;
      let col = (row >> 1) & 1 ? pal.soilA : pal.soilB;
      if (ready && (row & 3) === 1 && along % 3 !== 0) {
        const tall = hash2(ax, ay, s.seed + 5) < ripe;
        col = tall ? cropCol : mix(cropCol, pal.soilB, 0.5);
      }
      if (!ready && b.progress < 1 && (row & 7) === 1 && along % 4 === 0) col = pal.fence;
      buf.set(ax, ay, col);
    }
  // płot od strony, z której pole się kończy
  const same = (dx: number, dy: number) => {
    const o = d.tileBuilding.get((b.y + dy) * w + b.x + dx);
    return !!o && (o.type === 'farm' || o.type === 'nets') && o.faction === b.faction;
  };
  const post = (x: number, y: number) => {
    buf.set(x, y, pal.fence);
    buf.set(x, y + 1, pal.fenceDark);
  };
  if (!same(0, -1)) for (let x = 0; x < ART; x++) buf.set(x0 + x, y0, x % 4 === 0 ? pal.fenceDark : pal.fence);
  if (!same(0, 1)) for (let x = 0; x < ART; x++) buf.set(x0 + x, y0 + ART - 1, x % 4 === 0 ? pal.fenceDark : pal.fence);
  if (!same(-1, 0)) for (let y = 0; y < ART; y++) buf.set(x0, y0 + y, y % 4 === 0 ? pal.fenceDark : pal.fence);
  if (!same(1, 0)) for (let y = 0; y < ART; y++) buf.set(x0 + ART - 1, y0 + y, y % 4 === 0 ? pal.fenceDark : pal.fence);
  if (!same(0, 1) && !same(1, 0)) post(x0 + ART - 1, y0 + ART - 2);
}

/** podwórze Zagrody i Folwarku: ubita ziemia ze słomą zamiast bruzd */
function paintYard(buf: Buf, s: GameState, b: Building, pal: Pal): void {
  const x0 = b.x * ART;
  const y0 = b.y * ART;
  if (!buf.intersects(x0, y0, x0 + ART, y0 + ART)) return;
  for (let y = 0; y < ART; y++)
    for (let x = 0; x < ART; x++) {
      const n = hash2(x0 + x, y0 + y, s.seed + 71);
      buf.set(x0 + x, y0 + y, n < 0.12 ? pal.crops[0] : n < 0.35 ? pal.roadEdge : n < 0.7 ? pal.roadB : pal.roadA);
    }
}

/** łany Zagrody i Folwarku: wolna ziemia wokół obsiana w pasy, z płotem od strony nieuprawnej */
function paintLands(buf: Buf, s: GameState, lands: Map<number, number>, pal: Pal): void {
  const w = s.map.w;
  const d = derived(s);
  const tilled = (i: number, f: number) => lands.get(i) === f || ((o) => !!o && (o.type === 'farm' || o.type === 'nets') && o.faction === f)(d.tileBuilding.get(i));
  for (const [i, f] of lands) {
    const tx = i % w;
    const ty = (i / w) | 0;
    const x0 = tx * ART;
    const y0 = ty * ART;
    if (!buf.intersects(x0, y0, x0 + ART, y0 + ART)) continue;
    const horizontal = hash2(tx, ty, s.seed + 73) < 0.5;
    const cropCol = pal.crops[Math.floor(hash2(tx, ty, s.seed + 74) * pal.crops.length)];
    for (let y = 0; y < ART; y++)
      for (let x = 0; x < ART; x++) {
        const ax = x0 + x;
        const ay = y0 + y;
        const row = horizontal ? ay : ax;
        const along = horizontal ? ax : ay;
        let col = (row >> 1) & 1 ? pal.soilA : pal.soilB;
        if ((row & 3) === 1 && along % 3 !== 0) col = hash2(ax, ay, s.seed + 75) < 0.72 ? cropCol : mix(cropCol, pal.soilB, 0.5);
        buf.set(ax, ay, col);
      }
    if (!tilled(i - w, f)) for (let x = 0; x < ART; x++) buf.set(x0 + x, y0, x % 4 === 0 ? pal.fenceDark : pal.fence);
    if (!tilled(i + w, f)) for (let x = 0; x < ART; x++) buf.set(x0 + x, y0 + ART - 1, x % 4 === 0 ? pal.fenceDark : pal.fence);
    if (tx === 0 || !tilled(i - 1, f)) for (let y = 0; y < ART; y++) buf.set(x0, y0 + y, y % 4 === 0 ? pal.fenceDark : pal.fence);
    if (tx === w - 1 || !tilled(i + 1, f)) for (let y = 0; y < ART; y++) buf.set(x0 + ART - 1, y0 + y, y % 4 === 0 ? pal.fenceDark : pal.fence);
  }
}

/**
 * Wybiegi Stajni (sim/herds-rules: penLands): wydeptana łąka z kępami siana i śladami kopyt, ogrodzona
 * żerdziami od zewnątrz; od strony Stajni i sąsiedniego wybiegu otwarta. Słupki w narożnikach w barwie właściciela.
 */
function paintPens(buf: Buf, s: GameState, pens: Map<number, { f: number; stable: number }>, pal: Pal): void {
  const w = s.map.w;
  const joined = (i: number, p: { f: number; stable: number }) => i === p.stable || pens.get(i)?.f === p.f;
  for (const [i, p] of pens) {
    const tx = i % w;
    const ty = (i / w) | 0;
    const x0 = tx * ART;
    const y0 = ty * ART;
    if (!buf.intersects(x0, y0, x0 + ART, y0 + ART)) continue;
    const owner = hex(fdef(s, p.f).css ?? '#f2a541');
    for (let y = 0; y < ART; y++)
      for (let x = 0; x < ART; x++) {
        const ax = x0 + x, ay = y0 + y;
        const n = hash2(ax, ay, s.seed + 81);
        let col = n < 0.3 ? pal.roadA : n < 0.62 ? mix(pal.roadB, pal.crops[0], 0.25) : mix(pal.roadB, pal.soilB, 0.4);
        if (n > 0.93) col = pal.crops[pal.crops.length - 1];
        else if (n < 0.04) col = pal.soilA;
        buf.set(ax, ay, col);
      }
    const fence = (x: number, y: number, k: number) => buf.set(x, y, k % 4 === 0 ? pal.fenceDark : pal.fence);
    const up = joined(i - w, p), down = joined(i + w, p), left = tx > 0 && joined(i - 1, p), right = tx < w - 1 && joined(i + 1, p);
    if (!up) for (let x = 0; x < ART; x++) fence(x0 + x, y0, x);
    if (!down) for (let x = 0; x < ART; x++) { fence(x0 + x, y0 + ART - 1, x); fence(x0 + x, y0 + ART - 3, x + 2); }
    if (!left) for (let y = 0; y < ART; y++) fence(x0, y0 + y, y);
    if (!right) for (let y = 0; y < ART; y++) fence(x0 + ART - 1, y0 + y, y);
    for (const [cx, cy, a, b] of [[x0, y0, up, left], [x0 + ART - 2, y0, up, right], [x0, y0 + ART - 2, down, left], [x0 + ART - 2, y0 + ART - 2, down, right]] as const)
      if (!a || !b) for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) buf.set(cx + dx, cy + dy, owner);
  }
}

/**
 * Plac urobku przed kopalnią (sim/mines-rules: mineLands): ubity żwir płonnej skały z grudami rudy,
 * obrzeżony kamieniami od strony wolnej ziemi. Hałdę stawia na nim renderer według stanu kopalni.
 */
function paintMineYards(buf: Buf, s: GameState, yards: Set<number>, pal: Pal): void {
  const w = s.map.w;
  const gravel: RGB[] = [[96, 90, 80], [112, 106, 94], [128, 121, 106], [84, 78, 70]];
  const rust: RGB = [146, 78, 46];
  for (const i of yards) {
    const tx = i % w;
    const ty = (i / w) | 0;
    const x0 = tx * ART;
    const y0 = ty * ART;
    if (!buf.intersects(x0, y0, x0 + ART, y0 + ART)) continue;
    for (let y = 0; y < ART; y++)
      for (let x = 0; x < ART; x++) {
        const ax = x0 + x, ay = y0 + y;
        const n = hash2(ax, ay, s.seed + 91);
        let col = n < 0.25 ? gravel[0] : n < 0.6 ? gravel[1] : n < 0.88 ? gravel[2] : gravel[3];
        if (n > 0.965) col = rust;
        // brzeg placu przechodzi w drogę i trawę: rzadszy żwir
        const edge = Math.min(x, y, ART - 1 - x, ART - 1 - y);
        if (edge < 2 && hash2(ax, ay, s.seed + 92) < 0.45) col = mix(col, pal.roadB, 0.6);
        buf.set(ax, ay, col);
      }
    // kamienne obrzeże od strony, gdzie plac się kończy
    const stoneAt = (x: number, y: number) => { buf.set(x, y, [150, 146, 134]); buf.set(x + 1, y, [104, 100, 92]); };
    if (!yards.has(i + w)) for (let x = 1; x < ART - 1; x += 3) stoneAt(x0 + x, y0 + ART - 1);
    if (tx > 0 && !yards.has(i - 1) && !yards.has(i - w - 1)) for (let y = 2; y < ART - 1; y += 4) stoneAt(x0, y0 + y);
  }
}

/** tor kopalni: dwie szyny z podkładami wzdłuż ścieżki pikseli (plac urobku i droga Gwarectwa) */
function paintRails(buf: Buf, pts: [number, number][]): void {
  const iron: RGB = [168, 174, 180], ironD: RGB = [92, 96, 104], wood: RGB = [92, 64, 40];
  for (let k = 0; k < pts.length; k++) {
    const [x, y] = pts[k];
    const [px, py] = pts[Math.max(0, k - 1)], [nx, ny] = pts[Math.min(pts.length - 1, k + 1)];
    const horizontal = Math.abs(nx - px) >= Math.abs(ny - py);
    if (k % 3 === 0) for (let d = -1; d <= 2; d++) buf.set(horizontal ? x : x + d, horizontal ? y + d : y, wood);
    buf.set(horizontal ? x : x - 1, horizontal ? y - 1 : y, ironD);
    buf.set(horizontal ? x : x + 2, horizontal ? y + 2 : y, iron);
  }
}

/** prosta ścieżka pikseli między dwoma punktami (najpierw w poziomie), do toru na placu */
function straight(from: [number, number], to: [number, number]): [number, number][] {
  const pts: [number, number][] = [];
  let [x, y] = from;
  while (x !== to[0]) { x += Math.sign(to[0] - x); pts.push([x, y]); }
  while (y !== to[1]) { y += Math.sign(to[1] - y); pts.push([x, y]); }
  return pts;
}

function mix(a: RGB, b: RGB, t: number): RGB {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

// ------------------------------------------------------------ drogi

function roadPath(s: GameState, from: [number, number], to: [number, number], seedKey: number): [number, number][] {
  const pts: [number, number][] = [];
  const horizFirst = hash2(seedKey, 7, s.seed) < 0.5;
  let [x, y] = from;
  const [tx, ty] = to;
  const stepTo = (axis: 'x' | 'y', target: number) => {
    let k = 0;
    while ((axis === 'x' ? x : y) !== target) {
      if (axis === 'x') x += Math.sign(target - x);
      else y += Math.sign(target - y);
      k++;
      const j = Math.round((valueNoise(k / 7 + seedKey * 0.13, axis === 'x' ? 1 : 2, s.seed + 3) - 0.5) * 3);
      pts.push(axis === 'x' ? [x, y + j] : [x + j, y]);
    }
  };
  if (horizFirst) {
    stepTo('x', tx);
    stepTo('y', ty);
  } else {
    stepTo('y', ty);
    stepTo('x', tx);
  }
  return pts;
}

// ------------------------------------------------------------ mury

function paintWalls(buf: Buf, s: GameState, st: Settlement, pal: Pal): void {
  const lvl = st.level ?? 1;
  if (lvl < 2) return;
  const d = derived(s);
  const [cx, cy] = centerOf(st);
  const R = (lvl === 2 ? 2.35 : 2.95) * ART;
  if (!buf.intersects(cx - R * 1.25 - 3, cy - R * 1.1 - 4, cx + R * 1.25 + 3, cy + R * 1.1 + 3)) return;
  const pts: [number, number, number][] = [];
  const steps = Math.floor(2 * Math.PI * R * 1.3);
  const seen = new Set<number>();
  for (let i = 0; i < steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    const wob = 1 + (valueNoise(Math.cos(a) * 2 + st.id, Math.sin(a) * 2, s.seed + 31) - 0.5) * 0.18;
    const x = Math.round(cx + Math.cos(a) * R * wob * 1.12);
    const y = Math.round(cy + Math.sin(a) * R * wob * 0.92);
    const k = y * buf.W + x;
    if (seen.has(k)) continue;
    seen.add(k);
    if (blocked(tileTerrain(s, x, y))) continue;
    const b = d.tileBuilding.get(Math.floor(y / ART) * s.map.w + Math.floor(x / ART));
    if (b && b.type !== 'hearth') continue;
    pts.push([x, y, i]);
  }
  pts.sort((a, b) => a[1] - b[1] || a[0] - b[0]);
  // Granica dzielnicy, nie umocnienie: prawdziwe mury stawia gracz (Mur, Brama).
  // Gród: niski płotek z przerwami; Warownia: brukowany obwód z krawężnikiem i latarniami.
  if (lvl === 2) {
    for (const [x, y, i] of pts) {
      if (i % 9 >= 7) continue; // przerwy: przejścia między zagrodami
      buf.set(x, y, pal.fenceDark);
      buf.set(x, y - 1, i % 3 === 0 ? mix(pal.fence, [255, 240, 210], 0.25) : pal.fence);
    }
  } else {
    for (const [x, y] of pts) {
      buf.set(x, y, mix(pal.roadA, pal.roadB, (x + y) % 2 ? 0.2 : 0.7));
      buf.set(x + 1, y, pal.roadB);
      buf.set(x, y + 1, pal.roadEdge);
    }
    for (const [x, y, i] of pts) {
      if (i % 23 !== 0) continue;
      // latarnia na obwodzie
      buf.set(x, y - 1, pal.fenceDark);
      buf.set(x, y - 2, pal.fenceDark);
      buf.set(x, y - 3, hex('#ffd98a'));
    }
  }
}

// ------------------------------------------------------------ całość

interface RoadPixels { centers: number[]; edges: number[] }
interface Roads { centers: Set<number>; edges: Set<number>; mines: [number, number][][]; patches: Map<number, RoadPixels> }
const roadsCache = new WeakMap<GameState, Map<number, { key: string; roads: Roads }>>();

/** Geometry changes with the layout, never with visibility, height, HP or the tide. */
function roadsFor(s: GameState, st: Settlement, blds: Building[], W: number): Roads {
  let cache = roadsCache.get(s);
  if (!cache) { cache = new Map(); roadsCache.set(s, cache); }
  const key = JSON.stringify([s.seed, W, st.x, st.y, st.spec, blds.map(b => [b.id, b.type, b.x, b.y, b.type === 'mine' ? workTier(s, b) : 0])]);
  const hit = cache.get(st.id);
  if (hit?.key === key) return hit.roads;
  const [hx, hy] = centerOf(st);
  const nodes = blds.filter(b => b.type !== 'hearth')
    .map(b => ({ b, p: [centerOf(b)[0], centerOf(b)[1] + 3] as [number, number] }))
    .filter(n => Math.hypot(n.p[0] - hx, n.p[1] - hy) <= ART * 9);
  const linked: [number, number][] = [[hx, hy + 2]];
  const centers = new Set<number>(), mines: [number, number][][] = [];
  const distance = nodes.map(n => Math.abs(n.p[0] - hx) + Math.abs(n.p[1] - hy - 2));
  const parent = new Int32Array(nodes.length), done = new Uint8Array(nodes.length);
  // Prim with retained nearest links: O(n²), same original node/link tie order.
  for (let count = 0; count < nodes.length; count++) {
    let best = -1, bd = Infinity;
    for (let i = 0; i < nodes.length; i++) if (!done[i] && distance[i] < bd) { best = i; bd = distance[i]; }
    const n = nodes[best]; done[best] = 1;
    const path = roadPath(s, n.p, linked[parent[best]], n.b.id);
    for (const [x, y] of path) { centers.add(y * W + x); centers.add(y * W + x + 1); centers.add((y + 1) * W + x); }
    if (n.b.type === 'mine' && st.spec === MINING && workTier(s, n.b) >= 2) mines.push(path);
    const j = linked.length; linked.push(n.p);
    for (let i = 0; i < nodes.length; i++) if (!done[i]) {
      const d = Math.abs(nodes[i].p[0] - n.p[0]) + Math.abs(nodes[i].p[1] - n.p[1]);
      if (d < distance[i]) { distance[i] = d; parent[i] = j; }
    }
  }
  const edges = new Set<number>();
  for (const k of centers) for (const o of [1, -1, W, -W]) if (!centers.has(k + o)) edges.add(k + o);
  const patches = new Map<number, RoadPixels>(), columns = Math.ceil(s.map.w / 4);
  for (const kind of ['edges', 'centers'] as const) for (const k of kind === 'edges' ? edges : centers) {
    const x = k % W, y = Math.floor(k / W); if (x < 0 || y < 0 || y >= s.map.h * ART) continue;
    const id = Math.floor(y / ART / 4) * columns + Math.floor(x / ART / 4);
    let p = patches.get(id); if (!p) { p = { edges: [], centers: [] }; patches.set(id, p); }
    p[kind].push(k);
  }
  const roads = { centers, edges, mines, patches }; cache.set(st.id, { key, roads });
  // A long-running world must not retain geometry of razed settlements.
  for (const id of cache.keys()) if (!s.settlements.some(t => t.id === id)) cache.delete(id);
  return roads;
}

export function paintTown(data: Uint8ClampedArray, W: number, H: number, s: GameState, region?: TerrainRegion): void {
  const x0 = Math.max(0, (region?.x0 ?? 0) * ART), y0 = Math.max(0, (region?.y0 ?? 0) * ART);
  const x1 = Math.min(W, (region?.x1 ?? s.map.w) * ART), y1 = Math.min(H, (region?.y1 ?? s.map.h) * ART);
  if (x1 <= x0 || y1 <= y0) return;
  if (!region) data.fill(0);
  else for (let y = y0; y < y1; y++) data.fill(0, (y * W + x0) * 4, (y * W + x1) * 4);
  const buf = new Buf(data, W, H, x0, y0, x1, y1);
  const d = derived(s);
  const w = s.map.w;

  // 1. wyrąb: ślady po drwalach; w zasięgu Leśniczówki na zrębie rosną sadzonki
  const cut = s.map.cut;
  const cutX0 = Math.max(0, Math.floor(x0 / ART) - 2), cutY0 = Math.max(0, Math.floor(y0 / ART) - 2);
  const cutX1 = Math.min(w, Math.ceil(x1 / ART) + 2), cutY1 = Math.min(s.map.h, Math.ceil(y1 / ART) + 2);
  const nursery = new Set<number>();
  for (const b of s.buildings) {
    const r = b.type === 'lumber' && b.progress >= 1 ? tierOf(s, b)?.forest : undefined;
    if (r && ((b.x + r >= cutX0 && b.y + r >= cutY0 && b.x - r < cutX1 && b.y - r < cutY1) || b.x - r < 0 || b.x + r >= w))
      for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) nursery.add((b.y + dy) * w + b.x + dx);
  }
  for (let ty = cutY0; ty < cutY1; ty++) for (let tx = cutX0; tx < cutX1; tx++) {
    const i = ty * w + tx;
    if (cut[i] < 0.34 || s.map.terrain[i] !== T.FOREST) continue;
    if (!buf.intersects((tx - 1) * ART, (ty - 1) * ART, (tx + 2) * ART, (ty + 2) * ART)) continue;
    const cx = tx * ART + 8 + Math.round((hash2(tx, ty, s.seed + 41) - 0.5) * 4);
    const cy = ty * ART + 8 + Math.round((hash2(tx, ty, s.seed + 42) - 0.5) * 4);
    clearBlob(buf, s, cx, cy, 5 + 6.5 * cut[i], 0.3);
    if (cut[i] >= 0.62) {
      const fungus = s.map.habitat?.[i] === B.MYCELIUM;
      const stump = hex(fungus ? '#66544e' : '#6b4a2c');
      for (let k = 0; k < 3; k++) {
        const sx = cx - 5 + Math.floor(hash2(tx + k, ty, s.seed + 43) * 10);
        const sy = cy - 4 + Math.floor(hash2(tx, ty + k, s.seed + 44) * 8);
        buf.set(sx, sy, hex(fungus ? '#9d8a75' : '#b08a58'));
        buf.set(sx + 1, sy, hex(fungus ? '#9d8a75' : '#b08a58'));
        buf.set(sx, sy + 1, stump);
        buf.set(sx + 1, sy + 1, stump);
      }
    }
    if (nursery.has(i)) {
      // rzędy sadzonek posadzonych przez leśnika
      for (let k = 0; k < 4; k++) {
        const sx = cx - 5 + (k % 2) * 6 + Math.floor(hash2(tx, ty + k, s.seed + 45) * 2);
        const sy = cy - 3 + Math.floor(k / 2) * 5;
        buf.set(sx, sy, hex('#93c066'));
        buf.set(sx, sy + 1, hex('#5f8a3e'));
        buf.set(sx + 1, sy + 1, hex('#5f8a3e'));
      }
    }
  }

  const comps = fieldComponents(s);
  const byTown = new Map<number, Building[]>();
  for (const b of s.buildings) { let list = byTown.get(b.settlementId); if (!list) { list = []; byTown.set(b.settlementId, list); } list.push(b); }

  for (const st of s.settlements) {
    const style = styleOf(s, st.faction);
    const pal = palOf(style);
    const lvl = st.level ?? 1;
    const blds = byTown.get(st.id) ?? [];
    const [hx, hy] = centerOf(st);

    // 2. karczowanie pod zabudową i place
    clearBlob(buf, s, hx, hy, (2.4 + lvl * 0.6) * ART, 0.25);
    for (const b of blds) {
      if (b.type === 'hearth' || b.type === 'farm' || b.type === 'nets') continue;
      const [bx, by] = centerOf(b);
      clearBlob(buf, s, bx, by, ART * (style==='glass'?1.5:b.type === 'lumber' ? 1.25 : 1.0), 0.3);
    }
    // dziedziniec: żwir, a w Warowni bruk
    disc(buf, s, hx, hy + 2, ART * (0.95 + lvl * 0.3), (x, y) => {
      if (lvl >= 3) return ((x >> 2) + (y >> 2)) & 1 ? pal.plaza : pal.plaza2;
      const n = hash2(x, y, s.seed + 51);
      return n < 0.2 ? pal.roadEdge : n < 0.55 ? pal.roadA : pal.roadB;
    });
    for (const b of blds) {
      if (b.type === 'hearth' || b.type === 'farm' || b.type === 'nets') continue;
      const [bx, by] = centerOf(b);
      disc(buf, s, bx, by + 3, ART * 0.55, (x, y) => (hash2(x, y, s.seed + 52) < 0.5 ? pal.roadB : pal.roadA));
    }
    // dzielnica wojskowa: ubity plac wokół Koszar rośnie z każdym zapleczem i łączy jego budowle
    const bar = blds.find((b) => BUILDINGS[b.type].trains && b.progress >= 1);
    if (bar) {
      const yard = blds.filter((b) => BUILDINGS[b.type].facility && b.progress >= 1);
      const [ax, ay] = centerOf(bar);
      const trod = (x: number, y: number): RGB => {
        const n = hash2(x, y, s.seed + 57);
        return n < 0.18 ? pal.roadEdge : n < 0.5 ? mix(pal.roadB, pal.plaza2, 0.35) : pal.roadB;
      };
      disc(buf, s, ax, ay + 4, ART * (0.9 + 0.22 * yard.length), trod);
      for (const b of yard) {
        const [fx, fy] = centerOf(b);
        disc(buf, s, fx, fy + 4, ART * 0.78, trod);
        // pas ubitej ziemi między Koszarami a zapleczem
        const steps = Math.ceil(Math.hypot(fx - ax, fy - ay) / 3);
        for (let k = 1; k < steps; k++) disc(buf, s, ax + ((fx - ax) * k) / steps, ay + 4 + ((fy - ay) * k) / steps, ART * 0.42, trod);
      }
    }

    // 3. pola; Zagroda i Folwark mają na swoim polu podwórze, a wokół łany na wolnej ziemi
    const lands = new Map<number, number>();
    for (const b of blds) {
      if (b.type !== 'farm' && b.type !== 'nets') continue;
      if (b.type === 'farm' && b.progress >= 1 && workTier(s, b) > 1) {
        paintYard(buf, s, b, pal);
        for (const i of workLands(s, b, false)) lands.set(i, b.faction);
      } else paintField(buf, s, b, comps.get(b.y * w + b.x) ?? 0, pal);
    }
    paintLands(buf, s, lands, pal);
    // wybiegi Stajni na wolnej ziemi wokół (świat z hodowlą)
    const pens = new Map<number, { f: number; stable: number }>();
    for (const b of blds) if (b.type === 'stables') for (const i of penLands(s, b)) pens.set(i, { f: b.faction, stable: b.y * w + b.x });
    paintPens(buf, s, pens, pal);
    // plac urobku przed kopalniami, a od Kopalni Szybowej tor z wylotu na hałdę (sim/mines)
    const yards = new Set<number>();
    const rails: [number, number][][] = [];
    for (const b of blds) {
      if (b.type !== 'mine') continue;
      const ls = mineLands(s, b);
      for (const i of ls) yards.add(i);
      if (ls.length && workTier(s, b) >= 2) rails.push(straight([b.x * ART + 7, b.y * ART + 12], [(ls[0] % w) * ART + 4, Math.floor(ls[0] / w) * ART + 10]));
    }
    paintMineYards(buf, s, yards, pal);
    for (const r of rails) paintRails(buf, r);

    // 4. mury
    paintWalls(buf, s, st, pal);

    // 5. drogi: drzewo od ogniska, każdy budynek dołącza do najbliższego już połączonego
    const roads = roadsFor(s, st, blds, W), { centers, edges, mines: minePaths } = roads;
    const put = (k: number, c: RGB) => {
      const x = k % W;
      const y = (k / W) | 0;
      if (!buf.intersects(x, y, x, y)) return;
      if (x < 0 || y < 0 || y >= H || blocked(tileTerrain(s, x, y))) return;
      const b = d.tileBuilding.get(Math.floor(y / ART) * w + Math.floor(x / ART));
      if (b && (b.type === 'farm' || b.type === 'nets')) return;
      buf.set(x, y, c);
    };
    if (!region) {
      for (const k of edges) put(k, pal.roadEdge);
      for (const k of centers) put(k, hash2(k % W, (k / W) | 0, s.seed + 53) < 0.4 ? pal.roadB : pal.roadA);
    } else {
      const columns = Math.ceil(s.map.w / 4), patches: RoadPixels[] = [];
      for (let y = Math.floor(region.y0 / 4); y < Math.ceil(region.y1 / 4); y++) for (let x = Math.floor(region.x0 / 4); x < Math.ceil(region.x1 / 4); x++) {
        const p = roads.patches.get(y * columns + x); if (p) patches.push(p);
      }
      for (const p of patches) for (const k of p.edges) put(k, pal.roadEdge);
      for (const p of patches) for (const k of p.centers) put(k, hash2(k % W, (k / W) | 0, s.seed + 53) < 0.4 ? pal.roadB : pal.roadA);
    }
    for (const path of minePaths) paintRails(buf, path.filter(([x, y]) => x >= 0 && y >= 1 && y < H - 2 && !blocked(tileTerrain(s, x, y))));
  }
}

// ------------------------------------------------------------ rekwizyty

export interface PropSpec {
  key: string;
  /** pozycja w polach */
  x: number;
  y: number;
  tint?: number;
  flip?: boolean;
}

/** deterministyczne rekwizyty osad: zależą od poziomu, specjalizacji i zabudowy */
export function townProps(s: GameState): PropSpec[] {
  const out: PropSpec[] = [];
  const d = derived(s);
  const w = s.map.w;
  for (const st of s.settlements) {
    const lvl = st.level ?? 1;
    const rng = new Rng(st.id * 7919 + s.seed);
    const free = (tx: number, ty: number) => {
      if (tx < 0 || ty < 0 || tx >= w || ty >= s.map.h) return false;
      if (d.tileBuilding.has(ty * w + tx)) return false;
      const t = s.map.terrain[ty * w + tx];
      return t !== T.DEEP && t !== T.MOUNT;
    };
    const kinds: string[] = ['barrels'];
    if (lvl >= 2) kinds.push('well', 'stall', 'haystack', 'banner');
    if (lvl >= 3) kinds.push('lamp', 'lamp', 'stall', 'banner', 'barrels');
    const used = new Set<number>();
    for (const kind of kinds) {
      for (let t = 0; t < 20; t++) {
        const a = rng.next() * Math.PI * 2;
        const r = 1.1 + rng.next() * 1.9;
        const px = st.x + 0.5 + Math.cos(a) * r;
        const py = st.y + 0.5 + Math.sin(a) * r * 0.85;
        const tx = Math.floor(px);
        const ty = Math.floor(py);
        const k = ty * w + tx;
        if (!free(tx, ty) || used.has(k) || (tx === st.x && ty === st.y)) continue;
        used.add(k);
        const tint = kind === 'banner' && st.spec ? parseInt(SPECS[st.spec].color.slice(1), 16) : undefined;
        out.push({ key: propKey(kind, fdef(s, st.faction).style), x: px, y: py, tint, flip: rng.next() < 0.5 });
        break;
      }
    }
  }
  // sztandar specjalizacji przy ognisku Grodu i Warowni: charakter osady widać z oddali
  for (const st of s.settlements) {
    if (!st.spec || (st.level ?? 1) < 2) continue;
    const style = fdef(s, st.faction).style;
    for (const [dx, dy] of [[1.2, 0.55], [-1.05, 0.6], [1.15, -0.4], [-1.1, -0.35]] as const) {
      const tx = Math.floor(st.x + 0.5 + dx);
      const ty = Math.floor(st.y + 0.5 + dy);
      if (tx < 0 || ty < 0 || tx >= w || ty >= s.map.h || d.tileBuilding.has(ty * w + tx)) continue;
      out.push({ key: standardKey(st.spec, style), x: st.x + 0.5 + dx, y: st.y + 0.5 + dy });
      break;
    }
  }
  // Gwarectwo: wózek z rudą, stojaki obudowy i kosze urobku z lampą wokół ogniska Grodu i Warowni
  for (const st of s.settlements) {
    if (st.spec !== MINING || (st.level ?? 1) < 2) continue;
    const style = fdef(s, st.faction).style;
    const kinds = (st.level ?? 1) >= 3 ? ['orecart', 'timber', 'ore', 'orecart'] : ['orecart', 'ore'];
    let k = 0;
    for (const [dx, dy] of [[-1.6, 1.4], [1.7, 1.3], [-2.0, -0.2], [2.1, 0.2], [0.2, 2.2], [-0.4, -1.7]] as const) {
      if (k >= kinds.length) break;
      const tx = Math.floor(st.x + 0.5 + dx);
      const ty = Math.floor(st.y + 0.5 + dy);
      if (tx < 0 || ty < 0 || tx >= w || ty >= s.map.h || d.tileBuilding.has(ty * w + tx)) continue;
      const t = s.map.terrain[ty * w + tx];
      if (t === T.DEEP || t === T.MOUNT) continue;
      out.push({ key: militaryPropKey(kinds[k++], style), x: st.x + 0.5 + dx, y: st.y + 0.5 + dy, flip: dx < 0 });
    }
  }
  // dzielnica wojskowa: chorągiew i stojak przy Koszarach z zapleczem, a przy zapleczu jego rekwizyty
  for (const st of s.settlements) {
    const bar = s.buildings.find((b) => b.settlementId === st.id && BUILDINGS[b.type].trains && b.progress >= 1);
    if (!bar) continue;
    const style = fdef(s, st.faction).style;
    const n = s.buildings.filter((b) => b.settlementId === st.id && BUILDINGS[b.type].facility && b.progress >= 1).length;
    if (n >= 1) out.push({ key: propKey('banner', style), x: bar.x - 0.08, y: bar.y + 0.98 });
    if (n >= 2) out.push({ key: militaryPropKey('rack', style), x: bar.x + 1.02, y: bar.y + 0.95 });
    if (n >= 3) out.push({ key: propKey('lamp', style), x: bar.x + 0.98, y: bar.y + 0.12 });
    if (n >= 4) out.push({ key: propKey('banner', style), x: bar.x + 1.02, y: bar.y - 0.2, flip: true });
  }
  for (const b of s.buildings) {
    if (b.progress < 1) continue;
    const h = hash2(b.x, b.y, s.seed + 61);
    const style = (b.origin && FACTIONS[b.origin]?.style) || fdef(s, b.faction).style;
    if (b.type === 'stables' && workTier(s, b) === 1) out.push({ key: propKey('haystack', style), x: b.x + 0.96, y: b.y + 0.92 });
    else if (b.type === 'siegeworks') out.push({ key: propKey('logs', style), x: b.x - 0.05, y: b.y + 1.02 });
    else if (b.type === 'infirmary') out.push({ key: propKey('laundry', style), x: b.x + 0.98, y: b.y + 0.96 });
    else if (b.type === 'drillyard') out.push({ key: militaryPropKey('target', style), x: b.x + 1.05, y: b.y + 0.75 });
    else if (b.type === 'mistyard') out.push({ key: propKey('lamp', style), x: b.x - 0.05, y: b.y + 1.0 });
    // rozbudowany zakład ma rekwizyty we własnej bryle; strach na wróble pilnuje pierwszego łanu
    const tier = workTier(s, b);
    if (b.type === 'farm' && tier > 1) {
      const land = workLands(s, b, false)[0];
      if (land !== undefined) out.push({ key: propKey('scarecrow', style), x: (land % w) + 0.5, y: Math.floor(land / w) + 0.62 });
    } else if (b.type === 'farm' && h < 0.28) out.push({ key: propKey('scarecrow', style), x: b.x + 0.5, y: b.y + 0.62 });
    else if (b.type === 'farm' && h > 0.9) out.push({ key: propKey('haystack', style), x: b.x + 0.28, y: b.y + 0.72 });
    // Wyrąb Ludzi ma własny skład sągów, który dokłada renderer według pracy zakładu (WorldScene.syncLumber)
    else if (b.type === 'lumber' && tier === 1 && drawnStyle(style) !== 'kin') out.push({ key: propKey('logs', style), x: b.x + 0.18, y: b.y + 0.8 });
    else if (b.type === 'condenser' && tier === 3) out.push({ key: propKey('barrels', style), x: b.x - 0.25, y: b.y + 1.0 });
    else if (b.type === 'mine') {
      // plac kopalni: stojaki obudowy na drugim polu, wózek z rudą na trzecim (hałdę stawia renderer)
      const ls = mineLands(s, b);
      if (ls[1] !== undefined) out.push({ key: militaryPropKey('timber', style), x: (ls[1] % w) + 0.5, y: Math.floor(ls[1] / w) + 0.7 });
      if (ls[2] !== undefined) out.push({ key: militaryPropKey('orecart', style), x: (ls[2] % w) + 0.5, y: Math.floor(ls[2] / w) + 0.7 });
    }
    else if (b.type === 'huts' && h < 0.22) out.push({ key: propKey('laundry', style), x: b.x + 0.5, y: b.y + 0.95 });
  }
  return out;
}

/** podpis układu, od którego zależy wygląd warstwy osad */
export function townSignature(s: GameState): string {
  let h = 0;
  const mix = (v: number) => {
    h = (Math.imul(h ^ v, 0x01000193) + 0x9e3779b9) | 0;
  };
  for (const b of s.buildings) {
    mix(b.id);
    mix(b.progress >= 1 ? 1 : 0);
    mix(b.faction);
    // poziom zakładu zmienia podwórze, łany i szkółkę lasu
    mix(workTier(s, b));
  }
  for (const st of s.settlements) {
    mix(st.id);
    mix(st.level ?? 1);
    mix(st.faction);
    mix(st.spec ? st.spec.length * 31 + st.spec.charCodeAt(0) : 0);
  }
  mix(derived(s).cutVersion);
  // Przemalowanie biomu / odkrycie terenu zmienia także kolor polan pod zabudową.
  mix(derived(s).terrainVersion);
  // granice ziem decydują, które pola wokół Zagrody są łanami
  mix(derived(s).territoryVersion);
  return `${s.buildings.length}.${s.settlements.length}.${h}`;
}
