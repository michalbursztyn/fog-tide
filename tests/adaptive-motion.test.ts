import test from 'node:test';
import assert from 'node:assert/strict';
import { ownedChanges, type OwnedTracker } from '../server/motion';
import { createWorld } from '../src/sim/mapgen';
import { prime } from '../src/sim/sim';
import { T } from '../src/content/terrain';
import { orderUnit, updateUnits } from '../src/sim/units';
import { OwnedMotion } from '../src/net/owned-motion';

test('rapid orders use an exact shorter prefix, refresh before expiry and return to long trajectories without changing presentation', () => {
  for (const jitter of [false, true]) {
    const s = createWorld(777, .85, { names: ['A', 'B'], aiCount: 0 }); prime(s);
    const u = s.units.find(unit => unit.faction === 0 && unit.type === 'warden')!;
    s.units = [u]; s.map.terrain.fill(T.MEADOW); s.map.elev.fill(1); s.map.explored.fill(1);
    u.x = u.guardX = 10.5; u.y = u.guardY = 10.5;
    const trackers: OwnedTracker[] = [new Map(), new Map()], clients = [new OwnedMotion(), new OwnedMotion()];
    const orders = new Map<number, number>(), packets: { at: number; time: number; samples: ReturnType<typeof ownedChanges>[] }[] = [];
    let short = 0, recovered = false, lastArrival = 0, maximumError = 0;
    for (let now = 0; now <= 6000; now += 10) {
      if (now % 100 === 0) {
        if (now < 2500) { orders.set(u.id, now / 100 + 1); orderUnit(s, u, { kind: 'move', x: 85, y: now % 300 === 0 ? 12 : 10 }); }
        const samples = trackers.map((tracker, i) => ownedChanges(s, 0, orders, 1, tracker, now === 0, i === 1));
        const long = samples[0].owned[0], adaptive = samples[1].owned[0];
        if (long && adaptive && now > 100 && now < 2500) {
          assert.equal(adaptive.knots.at(-1)![0], 1);
          assert.equal(long.knots.at(-1)![0], 2.4);
          short++;
        }
        if (adaptive && now > 3200 && adaptive.knots.at(-1)![0] === 2.4) recovered = true;
        lastArrival = Math.max(lastArrival, now + (jitter ? [35, 95, 155, 55, 115][now / 100 % 5] : 35));
        packets.push({ at: lastArrival, time: s.time, samples });
        updateUnits(s, .1); s.time += .1;
      }
      while (packets.length && packets[0].at <= now) {
        const packet = packets.shift()!;
        packet.samples.forEach((sample, i) => clients[i].push(sample.owned, packet.time, now, 1, sample.gone));
      }
      clients.forEach(client => client.advance(now));
      const [a, b] = clients.map(client => client.position(u.id));
      if (a && b) maximumError = Math.max(maximumError, Math.hypot(a.x - b.x, a.y - b.y));
    }
    assert.ok(short >= 20, 'exercise actual replacement traffic');
    assert.ok(recovered, 'quiet input restores the normal horizon');
    assert.ok(maximumError < .002, `presentation differs by ${maximumError} tiles, jitter=${jitter}`);
    assert.equal(clients[1].stats().holds, clients[0].stats().holds);
  }
});
