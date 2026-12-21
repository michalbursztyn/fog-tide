import { UNITS } from '../content/units';
import { SITES } from '../content/sites';
import { fdef } from '../sim/world';
import { FACTIONS } from '../content/factions';
import { T } from '../content/terrain';
import { BIOMES } from '../content/biomes';
import type { GameState } from '../sim/types';
import { unitSeen } from '../sim/vision';
import { derived } from '../sim/world';
import type { WorldScene } from '../render/WorldScene';
import { TILE } from '../render/textures';

const COLORS: Record<number, [number, number, number]> = {
  [T.DEEP]: [36, 48, 64],
  [T.LOW]: [92, 116, 82],
  [T.MEADOW]: [139, 156, 98],
  [T.FOREST]: [84, 110, 66],
  [T.HILLS]: [156, 146, 100],
  [T.MOUNT]: [112, 106, 122],
  [T.GLASS]: [118, 104, 160],
};
const BIOME_COLORS: Record<number, number[]> = Object.fromEntries(Object.values(BIOMES).map(biome => {
  const color = parseInt(biome.color.slice(1), 16);
  return [biome.id, [(color >> 16) & 255, (color >> 8) & 255, color & 255]];
}));

export class Minimap {
  private wrap: HTMLDivElement;
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private scratch: HTMLCanvasElement;
  private scratchCtx: CanvasRenderingContext2D;
  private base: ImageData | null = null;
  private lastDraw = 0;
  private scale = 2;
  private dragging = false;
  /** pulsujące kręgi alarmów (podaje warstwa alarmów) */
  pings: (s: GameState) => { x: number; y: number; css: string; fresh: boolean }[] = () => [];

  constructor(parent: HTMLElement, private scene: WorldScene) {
    this.wrap = document.createElement('div');
    this.wrap.className = 'mini f-panel p';
    this.wrap.title = 'Miejsca: złoty romb — niezbadane, obrys — zbadane, fiolet — źródło Esencji.';
    this.canvas = document.createElement('canvas');
    this.wrap.appendChild(this.canvas);
    parent.appendChild(this.wrap);
    this.ctx = this.canvas.getContext('2d')!;
    this.scratch = document.createElement('canvas');
    this.scratchCtx = this.scratch.getContext('2d')!;
    const go = (e: PointerEvent) => {
      const r = this.canvas.getBoundingClientRect();
      const x = ((e.clientX - r.left) / r.width) * this.canvas.width / this.scale;
      const y = ((e.clientY - r.top) / r.height) * this.canvas.height / this.scale;
      this.scene.centerOnWorld(x * TILE, y * TILE);
    };
    this.canvas.addEventListener('pointerdown', (e) => {
      this.dragging = true;
      go(e);
      e.stopPropagation();
    });
    window.addEventListener('pointermove', (e) => this.dragging && go(e));
    window.addEventListener('pointerup', () => (this.dragging = false));
  }

  setVisible(v: boolean): void {
    this.wrap.style.display = v ? '' : 'none';
  }

  mount(parent:HTMLElement):void { parent.append(this.wrap); }

  draw(s: GameState): void {
    const now = performance.now();
    if (now - this.lastDraw < 350) return;
    this.lastDraw = now;
    const { w, h, terrain, explored, owner, elev } = s.map;
    const sc = this.scale;
    if (this.canvas.width !== w * sc || this.canvas.height !== h * sc ||
        this.scratch.width !== w || this.scratch.height !== h) {
      this.canvas.width = w * sc;
      this.canvas.height = h * sc;
      this.scratch.width = w;
      this.scratch.height = h;
      this.base = null;
    }
    if (!this.base) this.base = this.ctx.createImageData(w, h);
    const d = derived(s);
    const px = this.base.data;
    const cols = s.factions.map((f) => f.color ?? FACTIONS[f.defId].color);
    for (let i = 0; i < w * h; i++) {
      let [r, g, b] = COLORS[terrain[i]];
      const biome = BIOME_COLORS[s.map.habitat?.[i] ?? -1];
      if (biome && terrain[i] !== T.DEEP) { r = biome[0]; g = biome[1]; b = biome[2]; }
      if (terrain[i] !== T.DEEP && elev[i] < s.tide.level && !d.anchor[i]) { r = r * 0.5 + 100; g = g * 0.5 + 110; b = b * 0.5 + 118; }
      const o = owner[i];
      if (o >= 0) {
        const c = cols[o];
        r = r * 0.55 + ((c >> 16) & 255) * 0.45;
        g = g * 0.55 + ((c >> 8) & 255) * 0.45;
        b = b * 0.55 + (c & 255) * 0.45;
      }
      if (!explored[i]) { r = 12; g = 11; b = 18; }
      else if (!d.visible[i]) { r *= 0.6; g *= 0.6; b *= 0.6; }
      px[i * 4] = r;
      px[i * 4 + 1] = g;
      px[i * 4 + 2] = b;
      px[i * 4 + 3] = 255;
    }
    // Rysuj w małej skali, potem powiększ. Bufor jest współdzielony
    // między odświeżeniami, zamiast tworzyć canvas co 350 ms.
    this.scratchCtx.putImageData(this.base, 0, 0);
    const c = this.ctx;
    c.imageSmoothingEnabled = false;
    c.drawImage(this.scratch, 0, 0, w * sc, h * sc);
    for (const site of s.sites) {
      const i=site.y*w+site.x;if(!explored[i])continue;
      const def=SITES[site.type];
      c.globalAlpha=d.visible[i]?1:.6;
      const held=site.hold?.held?s.factions[site.hold.f]:undefined;
      c.fillStyle=held?held.css??FACTIONS[held.defId].css:def.resonance?'#c4b0d6':def.hostileHp?'#d99b81':site.visited?'#9aaea1':'#edcc8d';
      const x=(site.x+.5)*sc,y=(site.y+.5)*sc;
      c.fillRect(x-1,y-3,2,6);c.fillRect(x-3,y-1,6,2);
      if(site.visited){c.fillStyle='#303b36';c.fillRect(x-1,y-1,2,2);}
    }
    c.globalAlpha=1;
    for (const st of s.settlements) {
      if (!explored[st.y * w + st.x]) continue;
      c.fillStyle = fdef(s, st.faction).css;
      c.fillRect(st.x * sc - 3, st.y * sc - 3, 7, 7);
      c.strokeStyle = '#0b0a10';
      c.strokeRect(st.x * sc - 3, st.y * sc - 3, 7, 7);
    }
    for (const u of s.units) {
      if (u.faction !== 0 && !unitSeen(s, u)) continue;
      c.fillStyle = fdef(s, u.faction).css;
      c.fillRect(u.x * sc - 1, u.y * sc - 1, 2, 2);
      // wielcy: Dźwigacz i Lewiatan jako duże znaki, bohaterowie ze złotą obwódką
      if (u.type === 'shellback' || u.type === 'leviathan') {
        c.fillStyle = u.type === 'shellback' ? '#c9b8ff' : '#7fd8ef';
        c.beginPath();
        c.arc(u.x * sc, u.y * sc, 3.5, 0, Math.PI * 2);
        c.fill();
        c.strokeStyle = '#1b1622';
        c.stroke();
      } else if (UNITS[u.type]?.hero) {
        c.strokeStyle = '#f2c14e';
        c.strokeRect(u.x * sc - 2.5, u.y * sc - 2.5, 5, 5);
      }
    }
    const v = this.scene.getCameraRect();
    c.strokeStyle = 'rgba(255,240,200,0.9)';
    c.lineWidth = 1;
    c.strokeRect((v.x / TILE) * sc, (v.y / TILE) * sc, (v.width / TILE) * sc, (v.height / TILE) * sc);
    const pulse = (now / 700) % 1;
    for (const p of this.pings(s)) {
      c.strokeStyle = p.css;
      c.lineWidth = 2;
      c.globalAlpha = p.fresh ? 1 - pulse * 0.6 : 0.55;
      c.beginPath();
      c.arc(p.x * sc, p.y * sc, 5 + (p.fresh ? pulse * 9 : 3), 0, Math.PI * 2);
      c.stroke();
    }
    c.globalAlpha = 1;
  }

  /** wysokość ramki minimapy (do układania paneli nad nią) */
  height(): number {
    return this.wrap.offsetHeight;
  }
}
