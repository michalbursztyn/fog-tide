// Warstwy mapy: teren, osady, muł, granice, przypływ i mgła wojny.
// Właściciel tekstur i ich pamięci podręcznych; nie zna kontrolera sesji ani rozkazów.
import type Phaser from 'phaser';
import { FACTIONS } from '../content/factions';
import { T } from '../content/terrain';
import { valueNoise } from '../sim/noise';
import { flavor } from '../sim/tide';
import type { GameState } from '../sim/types';
import { derived } from '../sim/world';
import { TILE } from './textures';
import { ART, paintTerrain, type TerrainRegion } from './terrainArt';
import { paintTown, townProps } from './townArt';
import { RedrawQueue } from './redrawQueue';
import { TownChanges } from './townChanges';

const TS = TILE;
const GROUND_CHUNK_TILES = 16;
type OverlayKey = 'ground' | 'town' | 'silt' | 'terr' | 'mist' | 'fog';
const MIST_RES = 8;
const FOG_RES = 8;
/** macierz Bayera 4x4 do ditheringu */
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16);

type Overlay = { tex: Phaser.Textures.CanvasTexture; img: Phaser.GameObjects.Image; data: ImageData; res: number };

/**
 * Wysyła do karty graficznej tylko przemalowany prostokąt nakładki. Odświeżenie całej
 * tekstury (8 px na pole, cała mapa) kosztowało kilka MB transferu przy każdym malowaniu.
 */
function uploadRect(r: Phaser.Renderer.Canvas.CanvasRenderer | Phaser.Renderer.WebGL.WebGLRenderer, o: Overlay, x0: number, y0: number, x1: number, y1: number): void {
  const w = x1 - x0, h = y1 - y0;
  if (w <= 0 || h <= 0) return;
  // płótno zostaje zgodne z danymi (np. po utracie kontekstu WebGL Phaser odtwarza z niego teksturę)
  o.tex.getContext().putImageData(o.data, 0, 0, x0, y0, w, h);
  const gl = (r as Phaser.Renderer.WebGL.WebGLRenderer).gl as WebGLRenderingContext | undefined;
  const glt = o.tex.source[0]?.glTexture;
  if (!gl || !glt?.webGLTexture || glt.flipY || gl.isContextLost()) {
    o.tex.refresh();
    return;
  }
  const sub = new ImageData(w, h);
  const src = o.data.data, W = o.data.width;
  for (let y = 0; y < h; y++) sub.data.set(src.subarray(((y0 + y) * W + x0) * 4, ((y0 + y) * W + x1) * 4), y * w * 4);
  gl.activeTexture(gl.TEXTURE0);
  const current = gl.getParameter(gl.TEXTURE_BINDING_2D);
  gl.bindTexture(gl.TEXTURE_2D, glt.webGLTexture);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, glt.pma);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
  gl.texSubImage2D(gl.TEXTURE_2D, 0, x0, y0, gl.RGBA, gl.UNSIGNED_BYTE, sub);
  gl.bindTexture(gl.TEXTURE_2D, current);
}

interface GroundChunk {
  tex: Phaser.Textures.CanvasTexture;
  img: Phaser.GameObjects.Image;
  region: TerrainRegion;
}

/** Warstwy świata odświeżane niezależnie od jednostek i obsługi gracza. */
export class WorldLayers {
  private overlays: Record<OverlayKey, Overlay | undefined> = {
    ground: undefined,
    town: undefined,
    silt: undefined,
    terr: undefined,
    mist: undefined,
    fog: undefined,
  };
  private borders!: Phaser.GameObjects.Graphics;
  private dirtyGroundTiles = new Set<number>();
  private groundChunks = new Map<number, GroundChunk>();
  private groundGeneration = 0;
  private groundQueue!: RedrawQueue;
  private townQueue!: RedrawQueue;
  private townChanges = new TownChanges();
  private groundTerrain: number[] = [];
  private groundElev: number[] = [];
  private groundHabitat: number[] = [];
  private paintedExplored: number[] = [];
  private revealVersion = 0;
  private territoryVersion = -1;
  private terrainVersion = -1;
  private nextMist = 0;
  private nextFog = 0;
  private nextSilt = 0;
  /** Pusta nakładka nie potrzebuje pełnoekranowego mieszania pikseli na GPU.
   * Licznik obejmuje całe płótno, także zapamiętane fragmenty poza kadrem. */
  private mistAlphaPixels = 0;
  /** co ostatnio namalowano: mgła wojny zależy od widoczności i kadru, osad od sumy mułu */
  private fogKey = '';
  private siltSum = -1;
  private firstTown = true;
  private nextTown = 0;
  private props: Phaser.GameObjects.Image[] = [];
  private propViews = new Map<string, Phaser.GameObjects.Image>();
  private view!: GameState;
  private live = false;

  constructor(private scene: Phaser.Scene) {
    this.borders = scene.add.graphics().setDepth(4);
  }

  /** Zmiana świata usuwa poprzednie tekstury i odtwarza osłonę nieznanej mapy. */
  rebuild(s: GameState, live: boolean): void {
    this.dirtyGroundTiles.clear();
    for (const chunk of this.groundChunks.values()) {
      chunk.img.destroy();
      this.scene.textures.remove(chunk.tex);
    }
    this.groundChunks.clear();
    this.groundQueue = new RedrawQueue(s.map.w, s.map.h);
    this.townQueue = new RedrawQueue(s.map.w, s.map.h);
    this.townChanges = new TownChanges();
    for (const k of Object.keys(this.overlays) as OverlayKey[]) {
      const o = this.overlays[k];
      if (o) {
        o.img.destroy();
        this.scene.textures.remove(o.tex);
      }
      this.overlays[k] = undefined;
    }
    this.view = s;
    this.live = live;
    const { w, h } = s.map;
    const mk = (key: OverlayKey, res: number, depth: number) => {
      const texKey = `ov_${key}_${Date.now()}`;
      const tex = this.scene.textures.createCanvas(texKey, w * res, h * res)!;
      const img = this.scene.add.image(0, 0, texKey).setOrigin(0).setScale(TS / res).setDepth(depth);
      this.overlays[key] = { tex, img, data: tex.getContext().createImageData(w * res, h * res), res };
    };
    if (!s.network) mk('ground', ART, 0);
    mk('town', ART, 0.5);
    mk('silt', 4, 1);
    mk('terr', 1, 2);
    mk('mist', MIST_RES, 3);
    mk('fog', FOG_RES, 30);
    if (this.live && !s.showcase) {
      // dopóki fragment nie zostanie policzony, ma być zakryty
      const f = this.overlays.fog!;
      for (let i = 3; i < f.data.data.length; i += 4) f.data.data[i] = 255;
      f.tex.getContext().putImageData(f.data, 0, 0);
      f.tex.refresh();
    }
    this.paintGround();
    this.groundTerrain = [...s.map.terrain]; this.groundElev = [...s.map.elev];
    this.groundHabitat = [...(s.map.habitat ?? Array(s.map.w * s.map.h).fill(-1))];
    this.paintedExplored = [...s.map.explored]; this.revealVersion = 0;
    this.territoryVersion = -1;
    this.terrainVersion = derived(s).terrainVersion;
    this.nextMist = this.nextFog = this.nextSilt = 0;
    this.mistAlphaPixels = 0;
    this.fogKey = '';
    this.siltSum = -1;
    this.firstTown = true;
    for (const p of this.props) p.destroy();
    this.props = [];
    this.propViews.clear();

  }

  markDirty(tiles: number[]): void {
    for (const i of tiles) this.dirtyGroundTiles.add(i);
  }

  /** warstwa osad i rekwizyty: przemalowywane, gdy zmieni się zabudowa */
  refreshTown(force = false): void {
    const s = this.view!;
    const now = this.scene.time.now;
    if (force || now >= this.nextTown || this.firstTown) {
      this.nextTown = now + 200;
      if (this.townChanges.scan(s, this.townQueue)) this.syncProps();
    }
    const o = this.overlays.town!;
    if (this.firstTown) {
      this.firstTown = false;
      paintTown(o.data.data, o.data.width, o.data.height, s);
      o.tex.getContext().putImageData(o.data, 0, 0); o.tex.refresh(); this.townQueue.clear();
      return;
    }
    const until = force ? Infinity : performance.now() + 2;
    const view = this.redrawView();
    do {
      const region = this.townQueue.take(view); if (!region) break;
      paintTown(o.data.data, o.data.width, o.data.height, s, region);
      uploadRect(this.scene.game.renderer, o, region.x0 * ART, region.y0 * ART, region.x1 * ART, region.y1 * ART);
    } while (performance.now() < until);
  }

  private syncProps(): void {
    const s = this.view!, next = new Map<string, Phaser.GameObjects.Image>(), counts = new Map<string, number>();
    const props: Phaser.GameObjects.Image[] = [];
    for (const pr of townProps(s)) {
      if (this.live && s.map.explored[Math.floor(pr.y) * s.map.w + Math.floor(pr.x)] === 0) continue;
      const spec = JSON.stringify([pr.key, pr.x, pr.y, pr.tint, pr.flip]), ordinal = counts.get(spec) ?? 0;
      counts.set(spec, ordinal + 1); const key = spec + ordinal;
      let img = this.propViews.get(key);
      if (!img) {
        img = this.scene.add.image(Math.round(pr.x * TS / 2) * 2, Math.round(pr.y * TS / 2) * 2, pr.key).setOrigin(0.5, 0.85).setScale(2).setDepth(10 + (pr.y * TS) / 10000);
        if (pr.tint !== undefined) img.setTint(pr.tint);
        if (pr.flip) img.setFlipX(true);
      }
      next.set(key, img); props.push(img);
      // Keep the old creation-order tie break without destroying/recreating images.
      this.scene.children.bringToTop(img);
    }
    for (const [key, img] of this.propViews) if (!next.has(key)) img.destroy();
    this.propViews = next; this.props = props;
    this.scene.children.queueDepthSort();
  }

  private redrawView(): TerrainRegion {
    const v = this.scene.cameras.main.worldView;
    return { x0: v.x / TS - 1, y0: v.y / TS - 1, x1: v.right / TS + 1, y1: v.bottom / TS + 1 };
  }

  /** Loading and verification can explicitly wait for a complete image; ordinary frames are budgeted. */
  flushRedraws(): void {
    this.paintGroundDirty(true); this.refreshTown(true);
  }

  private paintGround(): void {
    const s = this.view!;
    if (s.network) {
      // Osobne tekstury sprawiają, że Phaser wysyła do GPU tylko te fragmenty
      // mapy, które faktycznie się zmieniły, a nie cały wielki canvas.
      if (!this.groundChunks.size) {
        const generation = ++this.groundGeneration;
        const columns = Math.ceil(s.map.w / GROUND_CHUNK_TILES);
        const rows = Math.ceil(s.map.h / GROUND_CHUNK_TILES);
        for (let cy = 0; cy < rows; cy++) for (let cx = 0; cx < columns; cx++) {
          const region: TerrainRegion = {
            x0: cx * GROUND_CHUNK_TILES, y0: cy * GROUND_CHUNK_TILES,
            x1: Math.min(s.map.w, (cx + 1) * GROUND_CHUNK_TILES),
            y1: Math.min(s.map.h, (cy + 1) * GROUND_CHUNK_TILES),
          };
          const key = `ground_${generation}_${cx}_${cy}`;
          const tex = this.scene.textures.createCanvas(key, (region.x1 - region.x0) * ART, (region.y1 - region.y0) * ART)!;
          const img = this.scene.add.image(region.x0 * TS, region.y0 * TS, key).setOrigin(0).setScale(TS / ART).setDepth(0);
          this.groundChunks.set(cy * columns + cx, {tex, img, region});
        }
      }
      for (const chunk of this.groundChunks.values()) this.paintGroundChunk(chunk);
      return;
    }
    // Oryginalny singleplayer pozostaje przy dotychczasowej teksturze.
    const o = this.overlays.ground!;
    paintTerrain(o.tex.getContext(), s.map, s.seed);
    o.tex.refresh();
  }

  private paintGroundChunk(chunk: GroundChunk): void {
    const s = this.view!;
    paintTerrain(chunk.tex.getContext(), s.map, s.seed, chunk.region, chunk.region.x0 * ART, chunk.region.y0 * ART);
    chunk.tex.refresh();
  }

  /** Tylko zmienione tekstury (plus sąsiedzi wymagani dla brzegów i dekoracji). */
  private paintGroundDirty(force = false): void {
    const s = this.view!;
    const until = force ? Infinity : performance.now() + 2, view = this.redrawView();
    const touched = new Set<GroundChunk>(); let painted = false;
    do {
      const region = this.groundQueue.take(view); if (!region) break;
      if (s.network) {
        const columns = Math.ceil(s.map.w / GROUND_CHUNK_TILES);
        for (let y = Math.floor(region.y0 / GROUND_CHUNK_TILES); y < Math.ceil(region.y1 / GROUND_CHUNK_TILES); y++)
          for (let x = Math.floor(region.x0 / GROUND_CHUNK_TILES); x < Math.ceil(region.x1 / GROUND_CHUNK_TILES); x++) {
            const chunk = this.groundChunks.get(y * columns + x); if (!chunk) continue;
            const part = { x0: Math.max(region.x0, chunk.region.x0), y0: Math.max(region.y0, chunk.region.y0), x1: Math.min(region.x1, chunk.region.x1), y1: Math.min(region.y1, chunk.region.y1) };
            paintTerrain(chunk.tex.getContext(), s.map, s.seed, part, chunk.region.x0 * ART, chunk.region.y0 * ART); touched.add(chunk);
          }
      } else {
        paintTerrain(this.overlays.ground!.tex.getContext(), s.map, s.seed, region);
      }
      for (let y = region.y0; y < region.y1; y++) for (let x = region.x0; x < region.x1; x++) this.paintedExplored[y * s.map.w + x] = s.map.explored[y * s.map.w + x];
      painted = true;
    } while (performance.now() < until);
    for (const chunk of touched) chunk.tex.refresh();
    if (painted) { if (!s.network) this.overlays.ground!.tex.refresh(); this.revealVersion++; }
  }

  refresh(force: boolean): void {
    const s = this.view!;
    const now = this.scene.time.now;
    const d = derived(s);
    const { w, h, terrain, explored, silt, owner } = s.map;
    const n = w * h;

    if (d.terrainVersion !== this.terrainVersion) {
      this.terrainVersion = d.terrainVersion;
      // SP/editor may supply only a version. Diff the actual map instead of repainting it all.
      const candidates = this.dirtyGroundTiles.size ? this.dirtyGroundTiles : terrain.keys();
      for (const i of candidates) {
        const habitat = s.map.habitat?.[i] ?? -1;
        if (terrain[i] !== this.groundTerrain[i] || s.map.elev[i] !== this.groundElev[i] || habitat !== this.groundHabitat[i]) {
          this.groundQueue.tile(i, 2);
          this.groundTerrain[i] = terrain[i]; this.groundElev[i] = s.map.elev[i]; this.groundHabitat[i] = habitat;
        }
      }
      this.dirtyGroundTiles.clear();
    }
    this.paintGroundDirty(force);

    if (force || now >= this.nextMist) {
      this.nextMist = now + 140;
      this.paintMist(s, now / 1000);
    }

    let siltSum = 0;
    if (force || now >= this.nextSilt) for (let i = 0; i < n; i++) siltSum += silt[i];
    if (force || (now >= this.nextSilt && siltSum !== this.siltSum)) {
      this.siltSum = siltSum;
      const o = this.overlays.silt!;
      const px = o.data.data;
      const R = o.res;
      const W = w * R;
      let opaque = false;
      for (let y = 0; y < h * R; y++)
        for (let x = 0; x < W; x++) {
          const i = Math.floor(y / R) * w + Math.floor(x / R);
          const v = terrain[i] === T.DEEP ? 0 : silt[i];
          const on = v > 0.05 && v * 0.7 > BAYER[(y & 3) * 4 + (x & 3)];
          const p = (y * W + x) * 4;
          px[p] = 58;
          px[p + 1] = 42;
          px[p + 2] = 26;
          px[p + 3] = on ? 110 : 0;
          opaque ||= on;
        }
      o.tex.getContext().putImageData(o.data, 0, 0);
      o.tex.refresh();
      o.img.setVisible(opaque);
    }
    if (now >= this.nextSilt) this.nextSilt = now + 1000;

    if (force || d.territoryVersion !== this.territoryVersion) {
      this.territoryVersion = d.territoryVersion;
      const o = this.overlays.terr!;
      const px = o.data.data;
      const cols = s.factions.map((f) => f.color ?? FACTIONS[f.defId].color);
      for (let i = 0; i < n; i++) {
        const ow = owner[i];
        const c = ow >= 0 ? cols[ow] : 0;
        px[i * 4] = (c >> 16) & 255;
        px[i * 4 + 1] = (c >> 8) & 255;
        px[i * 4 + 2] = c & 255;
        px[i * 4 + 3] = ow >= 0 ? 34 : 0;
      }
      o.tex.getContext().putImageData(o.data, 0, 0);
      o.tex.refresh();
      this.drawBorders();
    }

    if (force || now >= this.nextFog) {
      this.nextFog = now + 160;
      this.paintFog(s, d, explored);
    }
  }

  /** mgła wojny: dwa poziomy (nieznane / niewidoczne) z ditheringiem, tylko widoczny fragment */
  private paintFog(s: GameState, d: ReturnType<typeof derived>, explored: number[]): void {
    if(s.showcase)return;
    const o = this.overlays.fog!;
    const { w, h } = s.map;
    const px = o.data.data;
    const live = this.live;
    const R = o.res;
    const W = w * R;
    const view = this.scene.cameras.main.worldView;
    const x0 = Math.max(0, Math.floor((view.x / TS - 1) * R));
    const y0 = Math.max(0, Math.floor((view.y / TS - 1) * R));
    const x1 = Math.min(W, Math.ceil((view.right / TS + 1) * R));
    const y1 = Math.min(h * R, Math.ceil((view.bottom / TS + 1) * R));
    if (x1 <= x0 || y1 <= y0) return;
    // mgła wojny zmienia się tylko z widocznością albo kadrem
    const key = `${d.visionVersion}|${this.revealVersion}|${live}|${x0},${y0},${x1},${y1}`;
    if (key === this.fogKey) return;
    this.fogKey = key;
    let changed = false;
    const val = (x: number, y: number) => {
      const cx = Math.max(0, Math.min(w - 1, x));
      const cy = Math.max(0, Math.min(h - 1, y));
      const i = cy * w + cx;
      // Newly explored ground stays hidden until its queued pixels are ready.
      if (explored[i] && !this.paintedExplored[i]) {
        if (this.groundQueue.hasTile(i)) return 1;
        this.paintedExplored[i] = 1;
      }
      return explored[i] === 0 ? 1 : d.visible[i] ? 0 : 0.5;
    };
    const levels = [0, 40, 85, 120, 175, 225, 255];
    for (let y = y0; y < y1; y++) {
      const fy = (y + 0.5) / R - 0.5;
      const ty0 = Math.floor(fy);
      const ty = fy - ty0;
      for (let x = x0; x < x1; x++) {
        const p = (y * W + x) * 4;
        px[p] = 11;
        px[p + 1] = 9;
        px[p + 2] = 18;
        if (!live) {
          if (px[p + 3]) changed = true;
          px[p + 3] = 0;
          continue;
        }
        const fx = (x + 0.5) / R - 0.5;
        const tx0 = Math.floor(fx);
        const tx = fx - tx0;
        const a = val(tx0, ty0);
        const b = val(tx0 + 1, ty0);
        const c = val(tx0, ty0 + 1);
        const e = val(tx0 + 1, ty0 + 1);
        const v = a + (b - a) * tx + (c - a) * ty + (a - b - c + e) * tx * ty + (BAYER[(y & 3) * 4 + (x & 3)] - 0.5) * 0.14;
        const li = Math.max(0, Math.min(levels.length - 1, Math.round(v * (levels.length - 1))));
        const alpha = v <= 0.04 ? 0 : Math.round(levels[li] * (v < 0.6 ? 0.82 : 1));
        if (px[p + 3] !== alpha) {
          px[p + 3] = alpha;
          changed = true;
        }
      }
    }
    if (changed) uploadRect(this.scene.game.renderer, o, x0, y0, x1, y1);
  }

  /** animowana mgła przypływu, liczona tylko dla widocznego fragmentu mapy */
  private paintMist(s: GameState, t: number): void {
    const o = this.overlays.mist!;
    const { w, h, elev, terrain } = s.map;
    const anchor = derived(s).anchor;
    const R = o.res;
    const W = w * R;
    const view = this.scene.cameras.main.worldView;
    const x0 = Math.max(0, Math.floor((view.x / TS - 1) * R));
    const y0 = Math.max(0, Math.floor((view.y / TS - 1) * R));
    const x1 = Math.min(W, Math.ceil((view.right / TS + 1) * R));
    const y1 = Math.min(h * R, Math.ceil((view.bottom / TS + 1) * R));
    if (x1 <= x0 || y1 <= y0) return;
    const px = o.data.data;
    const lvl = s.tide.level;
    const col = flavor(s).color;
    const el = (x: number, y: number) => elev[Math.max(0, Math.min(h - 1, y)) * w + Math.max(0, Math.min(w - 1, x))];
    let changed = false;
    for (let y = y0; y < y1; y++) {
      const fy = (y + 0.5) / R - 0.5;
      const ty0 = Math.floor(fy);
      const ty = fy - ty0;
      for (let x = x0; x < x1; x++) {
        const fx = (x + 0.5) / R - 0.5;
        const tx0 = Math.floor(fx);
        const tx = fx - tx0;
        const a = el(tx0, ty0);
        const b = el(tx0 + 1, ty0);
        const c = el(tx0, ty0 + 1);
        const dd = el(tx0 + 1, ty0 + 1);
        const e = a + (b - a) * tx + (c - a) * ty + (a - b - c + dd) * tx * ty;
        const ti = Math.floor(y / R) * w + Math.floor(x / R);
        const depth = lvl - e;
        const p = (y * W + x) * 4;
        // suchy ląd wyraźnie nad mgłą: szum i dithering nie zdołają podnieść krycia ponad zero
        if ((anchor[ti] && terrain[ti] !== T.DEEP) || depth < -0.0125) {
          if (px[p + 3]) {
            this.mistAlphaPixels--;
            px[p + 3] = 0;
            changed = true;
          }
          continue;
        }
        const nse = valueNoise(fx * 0.7 + t * 0.18, fy * 0.7 - t * 0.06, 77);
        const dither = BAYER[(y & 3) * 4 + (x & 3)] - 0.5;
        // brzeg mgły: płynnie wg wysokości, falujący szumem
        const edge = depth / 0.02 + (nse - 0.5) * 0.9 + dither * 0.35;
        const li = edge > 0.95 ? 3 : edge > 0.55 ? 2 : edge > 0.2 ? 1 : 0;
        // głęboka mgła: ciemniejsza, z wolno płynącymi smugami
        const deepness = Math.max(0, Math.min(1, (depth - 0.03) / 0.07)) + dither * 0.3;
        const dl = deepness > 0.66 ? 2 : deepness > 0.33 ? 1 : 0;
        const swirl = nse + dither * 0.2;
        let alpha = [0, 90, 150, 195][li];
        if (dl > 0) alpha = dl === 2 ? (swirl > 0.62 ? 150 : swirl > 0.42 ? 105 : 70) : Math.min(alpha, 150);
        const k = dl / 2;
        if (!alpha && !px[p + 3]) continue;
        this.mistAlphaPixels += Number(alpha > 0) - Number(px[p + 3] > 0);
        px[p] = col[0] - 50 * k;
        px[p + 1] = col[1] - 42 * k;
        px[p + 2] = col[2] - 30 * k;
        px[p + 3] = alpha;
        changed = true;
      }
    }
    if (changed) uploadRect(this.scene.game.renderer, o, x0, y0, x1, y1);
    o.img.setVisible(this.mistAlphaPixels > 0);
  }

  private drawBorders(): void {
    const s = this.view!;
    const { w, h, owner } = s.map;
    const g = this.borders;
    g.clear();
    const cols = s.factions.map((f) => f.color ?? FACTIONS[f.defId].color);
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const o = owner[y * w + x];
        if (o < 0) continue;
        g.lineStyle(2, cols[o], 0.85);
        const px = x * TS;
        const py = y * TS;
        if (x === 0 || owner[y * w + x - 1] !== o) g.lineBetween(px + 1.5, py, px + 1.5, py + TS);
        if (x === w - 1 || owner[y * w + x + 1] !== o) g.lineBetween(px + TS - 1.5, py, px + TS - 1.5, py + TS);
        if (y === 0 || owner[(y - 1) * w + x] !== o) g.lineBetween(px, py + 1.5, px + TS, py + 1.5);
        if (y === h - 1 || owner[(y + 1) * w + x] !== o) g.lineBetween(px, py + TS - 1.5, px + TS, py + TS - 1.5);
      }
  }

}
