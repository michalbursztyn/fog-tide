// Kontekst widoku przekazywany modułom interfejsu: rzeczywiste tekstury świata jako obrazki
// i komunikaty. Moduły nie sięgają do sceny bezpośrednio, więc łatwo je testować i rozdzielać.
import type Phaser from 'phaser';
import type { WorldScene } from '../render/WorldScene';
import { ensurePortraitTexture, ensureStrongholdTexture, ensureUnitTexture } from '../render/textures';
import { ensureBuildingTexture, ensureHearthTexture, ensureWorkTexture } from '../render/settlementArt';
import { game } from '../game';
import { FACTIONS } from '../content/factions';
import type { GameState, LogKind } from '../sim/types';
import { fdef } from '../sim/world';

export interface UiCtx {
  scene: WorldScene;
  /** klucz tekstury → data URL (pamięć podręczna) */
  image(key: string): string;
  /** obrazek tekstury w skali pikseli oprawy, zmieszczony w polu `box` pikseli grafiki */
  sprite(key: string, box: number, cls?: string, alt?: string): string;
  unitKey(type: string, faction?: number): string;
  buildingKey(type: string, faction?: number, tier?: number, origin?: string): string;
  hearthKey(faction: number, level: number): string;
  portraitKey(faction: number): string | null;
  /** Strażnica: ruina albo obsadzona w barwie załogi */
  strongholdKey(color?: string): string;
  toast(text: string, tone?: LogKind): void;
}

export function createCtx(scene: WorldScene, toast: (text: string, tone?: LogKind) => void): UiCtx {
  const images = new Map<string, string>();
  const sizes = new Map<string, [number, number]>();
  const textures = scene.textures as Phaser.Textures.TextureManager;
  const style = (s: GameState | null, f: number) => (s ? fdef(s, f) : null);
  const ctx: UiCtx = {
    scene,
    image(key) {
      let url = images.get(key);
      if (!url) {
        url = textures.exists(key) ? textures.getBase64(key) : '';
        if (url) images.set(key, url);
      }
      return url;
    },
    sprite(key, box, cls = '', alt = '') {
      let size = sizes.get(key);
      if (!size && textures.exists(key)) {
        const src = textures.get(key).getSourceImage() as { width: number; height: number };
        size = [src.width, src.height];
        sizes.set(key, size);
      }
      const url = ctx.image(key);
      if (!url || !size) return `<span class="sprite empty${cls ? ' ' + cls : ''}" style="width:calc(var(--px) * ${box});height:calc(var(--px) * ${box})"></span>`;
      const big = Math.max(size[0], size[1]);
      // całkowita wielokrotność piksela oprawy, gdy grafika mieści się w polu; inaczej dopasowanie
      const f = big <= box ? Math.max(1, Math.floor(box / big)) : box / big;
      const w = +(size[0] * f).toFixed(2), h = +(size[1] * f).toFixed(2);
      return `<img class="sprite${cls ? ' ' + cls : ''}" src="${url}" alt="${alt}" draggable="false" style="width:calc(var(--px) * ${w});height:calc(var(--px) * ${h})">`;
    },
    unitKey(type, faction = 0) {
      const fd = style(game.state, faction);
      return ensureUnitTexture(scene, type, faction, fd?.css ?? '#f2a541', 1, fd?.style);
    },
    buildingKey(type, faction = 0, tier = 1, origin) {
      const fd = style(game.state, faction);
      if (!fd) return '';
      const art = FACTIONS[origin ?? '']?.style ?? fd.style;
      if (tier > 1) return ensureWorkTexture(scene, type, tier, art, fd.css).key;
      return ensureBuildingTexture(scene, type, art, fd.css);
    },
    hearthKey(faction, level) {
      const fd = style(game.state, faction);
      return fd ? ensureHearthTexture(scene, fd.style, fd.css, level) : '';
    },
    portraitKey(faction) {
      const fd = style(game.state, faction);
      return fd ? ensurePortraitTexture(scene, fd.style, fd.css) : null;
    },
    strongholdKey: (color) => ensureStrongholdTexture(scene, color),
    toast,
  };
  return ctx;
}
