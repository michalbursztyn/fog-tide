// Rozkład terenów dla kilku ziaren (kontrola generatora).
import { createWorld } from '../src/sim/mapgen';
import { TERRAIN } from '../src/content/terrain';

for (const seed of [1, 2, 3, 4242, 12345]) {
  const s = createWorld(seed);
  const c = new Array(TERRAIN.length).fill(0);
  for (const t of s.map.terrain) c[t]++;
  console.log(seed, TERRAIN.map((t, i) => `${t.name} ${((c[i] / s.map.terrain.length) * 100).toFixed(1)}%`).join(' | '));
}
