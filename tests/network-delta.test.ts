import test from 'node:test';
import assert from 'node:assert/strict';
import { makeBattle } from '../scripts/battle-fixture';
import { createWorld } from '../src/sim/mapgen';
import { createSettlement, spawnUnit } from '../src/sim/build';
import { prime, tick } from '../src/sim/sim';
import { orderUnit } from '../src/sim/units';
import * as world from '../src/sim/world';
import { flagsFor } from '../src/sim/player';
import { T } from '../src/content/terrain';
import { BUILDINGS } from '../src/content/buildings';
import { updateVision } from '../src/sim/vision';
import { applyEntities } from '../src/net/client';
import { OwnedMotion } from '../src/net/owned-motion';
import { sampleTrajectory } from '../src/net/trajectory';
import { delta, newKnowledge, project } from '../server/view';
import { ownedChanges, packOwned } from '../server/motion';
import type { GameState } from '../src/sim/types';

const battle = (size: number) => makeBattle({ createWorld, createSettlement, spawnUnit, prime, orderUnit, world, flagsFor, T, BUILDINGS }, size, 1201, { towns: 4 });
const ctx = { offers: [], nextOffer: 1 };
const byId = <T extends { id: number }>(list: T[]) => [...list].sort((a, b) => a.id - b.id);
const noPos = (units: GameState['units']) => byId(units).map(({ x: _x, y: _y, ...rest }) => rest);

test('prywatny widok: zmiana samego biomu nie nadpisuje poprzedniej migawki i trafia do patcha',()=>{
  const s=battle(12),memory=newKnowledge(s);updateVision(s);
  const i=world.derived(s).visions[0].findIndex(v=>v===1),before=project(s,0,memory,ctx),old=before.map.habitat![i];
  s.map.habitat![i]=old===4?1:4;
  const after=project(s,0,memory,ctx),patch=delta(before,after);
  assert.equal(before.map.habitat![i],old,'pamięć wiedzy nie może mutować poprzedniego widoku');
  const tile=(patch.tiles as number[][]).find(row=>row[0]===i);
  assert.ok(tile);assert.equal(tile[10],s.map.habitat![i]);
});

test('patch obiektów świata: klient odtwarza widok serwera (zmiany i usunięcia po identyfikatorze)', () => {
  const s = battle(90);
  const memory = newKnowledge(s);
  updateVision(s);
  let previous = project(s, 4, memory, ctx);
  const client = JSON.parse(JSON.stringify(previous)) as GameState;
  let deletions = 0;
  for (let i = 0; i < 400; i++) {
    tick(s);
    world.fxQueue.length = 0;
    if (i % 2) continue;
    updateVision(s);
    const next = project(s, 4, memory, ctx);
    const patch = JSON.parse(JSON.stringify(delta(previous, next))) as Record<string, unknown>;
    previous = next;
    for (const key of ['units', 'buildings', 'settlements', 'sites'] as const) {
      if (!(key in patch)) continue;
      const p = patch[key] as { set: unknown[]; del: number[] };
      assert.ok(!Array.isArray(p), 'Obiekty świata idą jako zmiany, nie całe tablice');
      deletions += p.del.length;
      applyEntities(client, key, p);
    }
    // położenie jednostek przychodzi pakietami ruchu; reszta musi być identyczna
    assert.deepEqual(noPos(client.units), noPos(JSON.parse(JSON.stringify(next.units))));
    for (const key of ['buildings', 'settlements', 'sites'] as const) assert.deepEqual(byId(client[key] as { id: number }[]), byId(JSON.parse(JSON.stringify(next[key])) as { id: number }[]));
  }
  assert.ok(deletions > 20, `Bitwa musi obejmować polegle jednostki: ${deletions}`);
});

test('trasy własnych jednostek: tylko zmiany, a obraz klienta trzyma się serwera w tłumie i w walce', () => {
  const s = battle(120);
  const tracker = new Map();
  const motion = new OwnedMotion();
  const unpack = (rows: number[][]) => rows.map((v) => ({ id: v[0], seq: v[1], rate: v[2], x: v[3], y: v[4], knots: [[0, v[3], v[4]] as const, ...Array.from({ length: (v.length - 5) / 3 }, (_, k) => [v[5 + k * 3], v[6 + k * 3], v[7 + k * 3]] as const)] }));
  motion.reset(unpack(packOwned(ownedChanges(s, 4, new Map(), 1, tracker, true).owned)), s.time, 0, 1);
  let sent = 0, possible = 0, worst = 0;
  for (let now = 10; now <= 40000; now += 10) {
    if (now % 100 === 0) {
      tick(s);
      world.fxQueue.length = 0;
      const { owned, gone } = ownedChanges(s, 4, new Map(), 1, tracker);
      sent += owned.length;
      possible += s.units.filter((u: GameState['units'][number]) => u.faction === 4).length;
      motion.push(unpack(packOwned(owned)), s.time, now, 1, gone);
      // model po stronie klienta (ostatnia próbka) wskazuje położenie serwera z dokładnością progu
      for (const u of s.units) {
        if (u.faction !== 4) continue;
        const known = tracker.get(u.id)!;
        const p = sampleTrajectory(known.knots, s.time - known.time);
        worst = Math.max(worst, Math.hypot(p.x - u.x, p.y - u.y));
      }
    }
    motion.advance(now);
  }
  for (const u of s.units) if (u.faction === 4) assert.ok(motion.position(u.id), 'Każda żywa jednostka ma obraz');
  assert.ok(worst < 0.1, `Odchylenie modelu od serwera: ${worst}`);
  assert.ok(sent < possible * 0.4, `Za dużo próbek: ${sent} z ${possible}`);
});
