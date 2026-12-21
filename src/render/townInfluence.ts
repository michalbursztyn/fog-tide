import { BUILDINGS } from '../content/buildings';
import type { GameState } from '../sim/types';
import { ART, type TerrainRegion } from './terrainArt';

interface Influence { source: TerrainRegion; output: TerrainRegion[] }
const cache = new WeakMap<GameState, { key: string; value: Influence[] }>();

/**
 * Preserve the existing fractional military-yard raster exactly. Its old flat byte
 * addressing can shift a sample horizontally; invalidation must include its actual
 * destination, not just the yard. No additional map information is used.
 */
export function townInfluences(s: GameState): readonly Influence[] {
  const key = JSON.stringify([s.map.w, s.map.h, s.settlements.map(t => [t.id, t.x, t.y, t.faction, t.level, t.spec]), s.buildings.map(b => [b.id, b.type, b.x, b.y, b.settlementId, b.progress >= 1])]);
  const hit = cache.get(s); if (hit?.key === key) return hit.value;
  const value: Influence[] = [], W = s.map.w * ART, H = s.map.h * ART;
  for (const st of s.settlements) {
    const blds = s.buildings.filter(b => b.settlementId === st.id);
    const bar = blds.find(b => BUILDINGS[b.type].trains && b.progress >= 1); if (!bar) continue;
    const ax = bar.x * ART + ART / 2, ay = bar.y * ART + ART / 2;
    for (const b of blds) if (BUILDINGS[b.type].facility && b.progress >= 1) {
      const fx = b.x * ART + ART / 2, fy = b.y * ART + ART / 2, steps = Math.ceil(Math.hypot(fx - ax, fy - ay) / 3);
      for (let k = 1; k < steps; k++) {
        const cx = ax + ((fx - ax) * k) / steps, cy = ay + 4 + ((fy - ay) * k) / steps;
        if (Number.isInteger(cx) && Number.isInteger(cy)) continue;
        const R = Math.ceil(ART * .42 + 2), shift = (cy - Math.floor(cy)) * W + cx - Math.floor(cx);
        const source = { x0: Math.max(0, Math.floor((cx - R) / ART)), y0: Math.max(0, Math.floor((cy - R) / ART)), x1: Math.min(s.map.w, Math.ceil((cx + R + 1) / ART)), y1: Math.min(s.map.h, Math.ceil((cy + R + 1) / ART)) };
        const x0 = Math.floor(Math.max(0, cx - R)) + shift - 2, x1 = Math.ceil(Math.min(W, cx + R + 1)) + shift + 2;
        const y0 = Math.max(0, Math.floor(cy - R)), y1 = Math.min(H, Math.ceil(cy + R + 1));
        const output: TerrainRegion[] = [];
        for (let q = Math.floor(x0 / W); q <= Math.floor(x1 / W); q++) {
          const left = Math.max(0, x0 - q * W), right = Math.min(W, x1 - q * W);
          if (right <= left) continue;
          output.push({ x0: Math.floor(left / ART), y0: Math.max(0, Math.floor((y0 + q) / ART)), x1: Math.ceil(right / ART), y1: Math.min(s.map.h, Math.ceil((y1 + q) / ART)) });
        }
        value.push({ source, output });
      }
    }
  }
  cache.set(s, { key, value }); return value;
}
