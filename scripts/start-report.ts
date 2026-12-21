// Pozycje startowe na wielu ziarnach: odległości między startami, bezpieczny od mgły ląd wokół stolic,
// ziemia pod pola i wyręby, bliskość głębi. Porównuje też starty w jednej partii (uczciwość).
// Użycie: npx tsx scripts/start-report.ts [--seeds=40] [--mode=sp|mp2|mp4] [--size=normal|small|large] [--json=plik]
import { writeFileSync } from 'node:fs';
import { T, TERRAIN } from '../src/content/terrain';
import { createWorld } from '../src/sim/mapgen';
import { createMatch, defaultSetup, SETUP } from '../src/sim/setup';
import type { GameState } from '../src/sim/types';

const arg = (name: string, fallback: string) => process.argv.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3) ?? fallback;
const SEEDS = Number(arg('seeds', '40'));
const MODE = arg('mode', 'sp');
const SIZE = arg('size', 'normal');
/** szczyt Wielkiego Przypływu (najwyższy bez Rdzenia) */
const GREAT = 0.54;

function world(seed: number): GameState {
  if (MODE === 'mp2') return createWorld(seed, 0.85, { names: ['A', 'B'], aiCount: 2, races: ['humans', 'orcs'] });
  if (MODE === 'mp4') return createWorld(seed, 0.85, { names: ['A', 'B', 'C', 'D'], aiCount: 0 });
  const setup = defaultSetup();
  setup.size = SETUP.find((g) => g.key === 'size')!.options.findIndex((o) => o.id === SIZE);
  return createMatch(seed, setup);
}

interface Start { f: number; x: number; y: number; near: number; dry: number; dryCore: number; center: number; farm: number; wood: number; deep: number }

function measure(s: GameState): Start[] {
  const { w, h, terrain, elev } = s.map;
  const caps = s.settlements.filter((st) => st.isCapital);
  return caps.map((st) => {
    let land = 0, dry = 0, core = 0, coreDry = 0, farm = 0, wood = 0, deep = Infinity;
    for (let dy = -8; dy <= 8; dy++)
      for (let dx = -8; dx <= 8; dx++) {
        const x = st.x + dx, y = st.y + dy;
        if (x < 0 || y < 0 || x >= w || y >= h) continue;
        const i = y * w + x, d = Math.hypot(dx, dy), t = terrain[i];
        if (t === T.DEEP) deep = Math.min(deep, d);
        if (d > 5 || !TERRAIN[t].passable) continue;
        land++;
        if (elev[i] > GREAT) dry++;
        if (d <= 2.5) (core++, elev[i] > GREAT && coreDry++);
        if (t === T.MEADOW || t === T.LOW || t === T.GLASS) farm++;
        if (t === T.FOREST || t === T.HILLS) wood++;
      }
    const near = Math.min(...caps.filter((o) => o !== st).map((o) => Math.hypot(o.x - st.x, o.y - st.y)));
    return { f: st.faction, x: st.x, y: st.y, near, dry: dry / Math.max(1, land), dryCore: coreDry / Math.max(1, core), center: elev[st.y * w + st.x], farm, wood, deep };
  });
}

const all: Start[][] = [];
for (let k = 0; k < SEEDS; k++) all.push(measure(world(1000 + k * 7919)));
const flat = all.flat();
const q = (xs: number[], p: number) => xs.slice().sort((a, b) => a - b)[Math.min(xs.length - 1, Math.floor(p * xs.length))];
const row = (name: string, xs: number[], f = 2) => console.log(`${name.padEnd(34)} min ${q(xs, 0).toFixed(f)}  p10 ${q(xs, 0.1).toFixed(f)}  mediana ${q(xs, 0.5).toFixed(f)}  max ${q(xs, 1).toFixed(f)}`);
const s0 = world(1000);
console.log(`tryb ${MODE}, rozmiar ${SIZE}, mapa ${s0.map.w}×${s0.map.h} (${s0.map.w * s0.map.h} pól), ${SEEDS} ziaren, ${flat.length} stolic`);
row('odległość do najbliższej stolicy', flat.map((x) => x.near), 1);
row('ląd suchy w Wielkim Przypływie r5', flat.map((x) => x.dry));
row('rdzeń suchy (r2,5)', flat.map((x) => x.dryCore));
row('wysokość ogniska', flat.map((x) => x.center), 3);
row('pola pod uprawę r5', flat.map((x) => x.farm), 0);
row('las i wzgórza r5', flat.map((x) => x.wood), 0);
row('najbliższa głębia', flat.map((x) => Math.min(x.deep, 9)), 1);
console.log(`stolice z ogniskiem zalewanym w Wielkim Przypływie: ${flat.filter((x) => x.center <= GREAT).length}`);
console.log(`stolice z <50% suchego lądu r5: ${flat.filter((x) => x.dry < 0.5).length}`);
console.log(`stolice z <8 polami pod uprawę albo <6 lasu: ${flat.filter((x) => x.farm < 8 || x.wood < 6).length}`);
// uczciwość w jednej partii: rozrzut suchego lądu i odległości
const spread = all.map((g) => Math.max(...g.map((x) => x.dry)) - Math.min(...g.map((x) => x.dry)));
row('rozrzut suchego lądu w partii', spread);
const nearSpread = all.map((g) => Math.max(...g.map((x) => x.near)) / Math.max(1, Math.min(...g.map((x) => x.near))));
row('stosunek odległości max/min w partii', nearSpread);
const out = arg('json', '');
if (out) writeFileSync(out, JSON.stringify(all, null, 1));
