// Czas przygotowania lokalnej prognozy po rozkazie ruchu dużej armii (klient, bez przeglądarki).
// Użycie: npx tsx scripts/measure-order.ts
import { createWorld } from '../src/sim/mapgen';
import { prime } from '../src/sim/sim';
import { spawnUnit } from '../src/sim/build';
import { localMovePlans } from '../src/net/trajectory';
import { T } from '../src/content/terrain';
import { passable } from '../src/sim/world';

const s = createWorld(4242, 1);
prime(s);
s.map.explored.fill(1);
const cap = s.settlements.find((st) => st.faction === 0)!;
const far = s.settlements.reduce((a, b) => (Math.hypot(b.x - cap.x, b.y - cap.y) > Math.hypot(a.x - cap.x, a.y - cap.y) ? b : a));
for (const n of [20, 50, 100]) {
  s.units = s.units.filter((u) => u.faction !== 0);
  const ids: number[] = [];
  for (let i = 0; i < n; i++) {
    let x = cap.x + (i % 10) - 5, y = cap.y + 3 + Math.floor(i / 10);
    while (!passable(s, x, y)) x++;
    ids.push(spawnUnit(s, i % 2 ? 'warden' : 'slinger', 0, x + 0.5, y + 0.5).id);
  }
  const origins = new Map();
  const runs: number[] = [];
  for (let k = 0; k < 5; k++) {
    const t0 = performance.now();
    localMovePlans(s, ids, origins, far.x, far.y + 2, 1);
    runs.push(performance.now() - t0);
  }
  runs.sort((a, b) => a - b);
  console.log(`${n} jednostek: mediana ${runs[2].toFixed(1)} ms (najgorzej ${runs[4].toFixed(1)} ms), dystans ${Math.round(Math.hypot(far.x - cap.x, far.y - cap.y))} pól`);
}
void T;
