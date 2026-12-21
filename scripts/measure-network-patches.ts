// Deterministic payload measurement: identical state/view hashes distinguish
// reduced redundant patch fields from a change in the simulated/private world.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { writeFile } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';
import { makeBattle } from './battle-fixture';
import { createWorld } from '../src/sim/mapgen';
import { createSettlement, spawnUnit } from '../src/sim/build';
import { prime, tick } from '../src/sim/sim';
import { orderUnit } from '../src/sim/units';
import * as world from '../src/sim/world';
import { flagsFor } from '../src/sim/player';
import { T } from '../src/content/terrain';
import { BUILDINGS } from '../src/content/buildings';
import { updateVision } from '../src/sim/vision';
import { delta, newKnowledge, project } from '../server/view';

const arg = (key: string, fallback: string) => process.argv.find(a => a.startsWith(`--${key}=`))?.slice(key.length + 3) ?? fallback;
const s = makeBattle({ createWorld, createSettlement, spawnUnit, prime, orderUnit, world, flagsFor, T, BUILDINGS }, 240, 1201, { towns: 8 });
const actors: number[] = s.multiplayer.humans, memories = actors.map(() => newKnowledge(s));
const previous: ReturnType<typeof project>[] = [], context = { offers: [], nextOffer: 1 };
const views = createHash('sha256');
let patches = 0, jsonBytes = 0, gzipBytes = 0, networkJsonBytes = 0;
for (let step = 0; step < 240; step++) {
  tick(s); world.fxQueue.length = 0;
  if (step % 2) continue;
  updateVision(s);
  for (const [i, actor] of actors.entries()) {
    const next = project(s, actor, memories[i], context);
    views.update(JSON.stringify(next));
    if (previous[i]) {
      const patch = delta(previous[i], next), text = JSON.stringify(patch);
      patches++; jsonBytes += Buffer.byteLength(text);
      gzipBytes += gzipSync(text, { level: 1, memLevel: 5 }).byteLength;
      networkJsonBytes += Buffer.byteLength(JSON.stringify(patch.network));
      assert.ok(patch.time === next.time);
    }
    previous[i] = next;
  }
}
const result = { seed: 1201, ticks: 240, actors, patches, jsonBytes, gzipBytes, networkJsonBytes,
  stateSha256: createHash('sha256').update(JSON.stringify(s)).digest('hex'), privateViewsSha256: views.digest('hex') };
await writeFile(arg('json', 'test-results/network-20261024/patches.json'), JSON.stringify(result, null, 2), { flag: 'wx' });
console.log(JSON.stringify(result));
