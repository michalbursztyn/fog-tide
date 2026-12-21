// Czy Śpiący Legion trafia na mapę razem ze strażnikami (kilka ziaren świata).
import { createWorld } from '../src/sim/mapgen';
for (const seed of [1, 777, 4242, 12345, 98765]) {
  const s = createWorld(seed, 1);
  const l = s.sites.filter((x) => x.type === 'legion');
  const g = s.units.filter((u) => u.type === 'warden_of_deep' && l.some((x) => Math.hypot(u.x - x.x, u.y - x.y) < 7)).length;
  console.log(seed, 'legion', l.length, 'strażnicy', g);
}
