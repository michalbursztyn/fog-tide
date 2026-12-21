import test from 'node:test';
import assert from 'node:assert/strict';
import { Histogram, readServerDiagnostics } from '../src/net/diagnostic-stats';
import { LatencyDiagnostics } from '../src/net/diagnostics';
import { PeerTimings, WorldTimings, rejectionCode } from '../server/diagnostics';
import { OrderedReceiver } from '../src/net/wire';

test('fixed histograms retain exact counts/max and conservative percentiles without retaining samples', () => {
  const hist = new Histogram();
  for (const invalid of [NaN, Infinity, -1]) hist.record(invalid);
  for (let i = 1; i <= 10000; i++) hist.record(i / 100);
  const stats = hist.snapshot();
  assert.equal(stats.n, 10000); assert.equal(stats.max, 100); assert.equal(stats.over50, 5000);
  assert.equal(stats.over100, 0); assert.ok(stats.p50 >= 50 && stats.p50 <= 50.01);
  assert.ok(stats.p95 >= 95 && stats.p95 <= 100); assert.ok(stats.p99 >= 99);
  assert.equal((hist as unknown as { bins: Float64Array }).bins.length, 23);
});

test('server tracks publication, partial replacements and expiry without confusing new clicks with missing plans', () => {
  const timing = new PeerTimings(), world = new WorldTimings();
  timing.accept(1, [10, 11], 0, 2);
  timing.published([{ id: 10, seq: 0 }, { id: 99, seq: 1 }], 20);
  assert.equal(timing.firstPlan.snapshot().n, 0);
  timing.published([{ id: 10, seq: 1 }], 40);
  timing.accept(2, [11], 50, 1);
  timing.published([{ id: 11, seq: 1 }], 60);
  timing.published([{ id: 11, seq: 2 }], 80);
  assert.equal(timing.firstPlan.snapshot().n, 2); assert.equal(timing.firstPlan.snapshot().max, 40);
  assert.equal(timing.allPlans.snapshot().n, 1); assert.equal(timing.replaced, 1);
  timing.accept(3, [12], 100, 0); timing.reject('INVALID_TARGET', 3);
  const report = timing.snapshot(world, 12, 8, 30200);
  assert.equal(report.expired, 1); assert.equal(report.pending, 0); assert.equal(report.reasons.INVALID_TARGET, 1);
  assert.equal(report.accepted, 3); assert.equal(report.rejected, 1);
  assert.ok(readServerDiagnostics(report));
});

test('server retention is bounded even when entirely different armies receive uncompleted orders', () => {
  const timing = new PeerTimings();
  for (let seq = 1; seq <= 10000; seq++) timing.accept(seq, [seq * 2, seq * 2 + 1], 0, .1);
  assert.equal(timing.snapshot(new WorldTimings(), 0, 0, 0).pending, 128);
  assert.equal((timing as unknown as { latest: Map<number, number> }).latest.size, 256);
  assert.equal(timing.expired, 9872);
});

test('public aggregate reader copies an allowlist and rejects invalid clocks and distributions', () => {
  const value = new PeerTimings().snapshot(new WorldTimings(), 7, 0);
  const read = readServerDiagnostics({ ...value, token: 'secret', hiddenUnits: [991], reasons: { ...value.reasons, secret: 'hidden' } })!;
  assert.ok(read); assert.equal(JSON.stringify(read).includes('secret'), false);
  assert.deepEqual(read, value, 'unknown fields must not enter the public aggregate, including nested reasons');
  assert.equal(readServerDiagnostics({ ...value, since: Number.MAX_SAFE_INTEGER }), null);
  assert.equal(readServerDiagnostics({ ...value, world: { ...value.world, tick: { ...value.world.tick, p95: NaN } } }), null);
  assert.equal(readServerDiagnostics({ ...value, queuedBytes: -1 }), null);
});

test('client correlates ACK and first plan in either order; input scopes do not leak to later commands', () => {
  const d = new LatencyDiagnostics(); d.connect();
  const now = performance.now();
  d.withInput(now - 100, () => d.sent(1, { kind: 'move', units: [999999901, 999999902], x: 777777, y: 888888, token: 'secret' }, now, now + 1, 4));
  d.plan(1, now + 180, 4.1); d.response(1, true, undefined, now + 200, 4.1); d.plan(1, now + 400, 4.1);
  d.sent(2, { kind: 'stop', units: [991] }, now + 201, now + 202, 4.1);
  d.response(2, false, 'INVALID_TARGET', now + 500, 4.4);
  assert.equal(d.hist.input.snapshot().n, 1); assert.equal(d.hist.ack.snapshot().n, 2);
  assert.equal(d.hist.plan.snapshot().n, 1); assert.equal(d.units.snapshot().max, 2);
  const text = d.text(now + 600); assert.match(text, /INVALID_TARGET=1/); assert.match(text, /pamięć rozkazów 0\/512/);
  for (const secret of ['999999901', '999999902', 'secret', '777777', '888888']) assert.ok(!text.includes(secret), secret);
});

test('hidden-tab return is excluded, incidents are bounded, and reconnect cannot correlate old sequences', () => {
  const d = new LatencyDiagnostics(); d.connect();
  d.frame(0, 1, 0); d.frame(16, 1, 0); d.visibility(true); d.frame(9000, 1, 0); d.visibility(false); d.frame(20000, 1, 0); d.frame(20016, 1, 0);
  assert.equal(d.hist.frame.snapshot().max, 16); assert.equal(d.hiddenPeriods, 1);
  for (let i = 0; i < 10000; i++) d.record('frame', 300, i * 1001, 5);
  assert.equal((d as unknown as { incidents: unknown[] }).incidents.length, 32);
  for (let seq = 0; seq < 10000; seq++) d.sent(seq, { kind: 'move', units: [1] }, seq, seq, 0);
  assert.match(d.text(), /pamięć rozkazów 512\/512/); assert.equal(d.evicted, 9488);
  d.connect(); d.response(9999, true, undefined, 10000, 0); d.plan(9999, 10000, 0);
  assert.equal(d.hist.ack.snapshot().n, 0); assert.equal(d.hist.plan.snapshot().n, 0);
});

test('receive-to-apply includes the delayed decoder and consumer; closed receivers report no late application', async () => {
  let release!: () => void, applied = 0;
  const gate = new Promise<void>(ok => { release = ok; });
  const samples: { queueMs: number; decodeMs: number; applyMs: number; totalMs: number }[] = [];
  const receiver = new OrderedReceiver(() => { applied++; }, () => assert.fail(), undefined, {
    decoder: { preferAsyncText: true, close() {}, async decode() { await gate; return { text: '{}', decodedBytes: 2, textUnits: 2, elapsedMs: 0 }; } },
    applied: sample => samples.push(sample),
  });
  receiver.push(' '.repeat(5000)); await new Promise(ok => setTimeout(ok, 10)); release();
  await new Promise(ok => setTimeout(ok, 5)); assert.equal(applied, 1); assert.ok(samples[0].decodeMs >= 5); assert.ok(samples[0].totalMs >= samples[0].decodeMs);
  receiver.close(); receiver.push('{}'); assert.equal(samples.length, 1);
  assert.equal(rejectionCode('Nieaktualny numer rozkazu'), 'STALE_SEQUENCE');
});
