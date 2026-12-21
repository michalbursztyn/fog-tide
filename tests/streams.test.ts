import test from 'node:test';
import assert from 'node:assert/strict';
import { gzipSync } from 'node:zlib';
import { OrderedSender } from '../server/transport';
import { OrderedReceiver } from '../src/net/wire';
import { decodeFrame } from '../src/net/decode-frame';
import { decodeMotion, encodeMotion, envelope, frameHeader, type MotionFrame } from '../src/net/frame-codec';
import { MotionInbox, MotionInboxOverflow } from '../src/net/motion-inbox';
import { WebSocket } from 'ws';
import { createWorld } from '../src/sim/mapgen';
import { prime } from '../src/sim/sim';
import { ownedSamples, packOwned } from '../server/motion';

const array = (value: Uint8Array): ArrayBuffer => Uint8Array.from(value).buffer;
const wait = async (condition: () => boolean) => { const end = Date.now() + 5000; while (!condition() && Date.now() < end) await new Promise(ok => setTimeout(ok, 2)); assert.ok(condition()); };
function motion(serial = 1): MotionFrame {
  return { type: 'motion', serial, tick: 123, base: 7, time: 12.3, speed: 1,
    units: [[17, 10.13, 11.99], [23, -0.01, 106.99]], owned: [[31, 9, 1.6, 12.12345, 13.00001, .1, 12.22345, 13.10001, 2.4, 12.32345, 13.20001]], gone: [91] };
}

test('binary motion is lossless for public rounded samples, with JSON fallback for unrepresentable values', async () => {
  const s = createWorld(917, .85, { names: ['A', 'B'], aiCount: 5 }); prime(s);
  for (const original of [motion(), { ...motion(), owned: packOwned(ownedSamples(s, 0, new Map(), 1)) }]) {
    const encoded = encodeMotion(original); assert.ok(encoded);
    assert.deepEqual(decodeMotion(encoded), JSON.parse(JSON.stringify(original)));
    for (const compressed of [false, true]) {
      const data = envelope(compressed ? gzipSync(encoded) : encoded, 'motion', compressed ? 3 : 2);
      assert.deepEqual((await decodeFrame(array(data), true)).message, JSON.parse(JSON.stringify(original)));
    }
  }
  const unsupported = motion(); unsupported.units[0][1] = 1.123456789;
  assert.equal(encodeMotion(unsupported), null, 'do not round more than the existing public precision');
  const raw = Buffer.from(JSON.stringify(unsupported));
  assert.deepEqual((await decodeFrame(array(envelope(raw, 'motion', 0)), true)).message, unsupported);
});

test('binary motion rejects truncated/oversized counts, bad clocks and invalid framing before allocating entities', () => {
  const encoded = encodeMotion(motion())!;
  for (let length = 0; length < encoded.length; length++) assert.throws(() => decodeMotion(encoded.subarray(0, length)));
  // Independent malformed header: enormous entity count in a tiny body.
  assert.throws(() => decodeMotion(Uint8Array.from([0,0,0,0,0,0,0,0,1,1,123,7,255,255,255,127,0,0,0])));
  const header = envelope(encoded, 'motion', 2); header[5] = 7;
  assert.throws(() => frameHeader(header));
  const bad = motion(); bad.owned[0][5] = 0;
  assert.equal(encodeMotion(bad), null);
  assert.equal(encodeMotion({ ...motion(), serial: 2 ** 32 }), null);
});

test('binary motion preserves reversed identifiers, extreme signed deltas and deterministic varied trajectories', () => {
  let seed = 731;
  const random = () => (seed = Math.imul(seed, 1664525) + 1013904223 >>> 0);
  for (let round = 0; round < 100; round++) {
    const signed = () => random() | 0;
    const frame: MotionFrame = { type: 'motion', serial: random(), tick: random(), base: random(), time: random() / 10, speed: [0, 1, 2, 4][round % 4],
      units: Array.from({ length: 64 }, () => [random(), signed() / 100, signed() / 100]),
      owned: Array.from({ length: 32 }, () => { const row = [random(), random(), 1.75, signed() / 1e5, signed() / 1e5]; for (let i = 1; i <= 24; i++) row.push(i / 10, signed() / 1e5, signed() / 1e5); return row; }),
      gone: [0xffffffff, 0, random(), 1] };
    const encoded = encodeMotion(frame); assert.ok(encoded);
    assert.deepEqual(decodeMotion(encoded), frame);
  }
});

test('motion snapshot barrier handles future epochs, resnapshot, stale packets and bounded storage', () => {
  const inbox = new MotionInbox<MotionFrame>();
  assert.equal(inbox.accept(motion(1)), false);
  assert.deepEqual(inbox.snapshot(7), [motion(1)]);
  assert.equal(inbox.accept(motion(2)), true);
  const future = { ...motion(3), base: 15 };
  assert.equal(inbox.accept(future), false);
  assert.deepEqual(inbox.snapshot(15), [future]);
  assert.equal(inbox.accept(motion(4)), false, 'old snapshot cannot revive a stale trajectory');
  inbox.reset();
  for (let i = 0; i < 64; i++) inbox.accept(motion(i));
  assert.throws(() => inbox.accept(motion(65)), MotionInboxOverflow);
});

test('independent controls and ordered motion pass delayed state compression without losing any state revision', async () => {
  const sent: (string | Uint8Array)[] = [];
  let release: (() => void) | undefined;
  const gate = new Promise<void>(ok => { release = ok; });
  const ws = { readyState: WebSocket.OPEN, bufferedAmount: 0, send: (value: string | Uint8Array) => sent.push(value), close: () => assert.fail('transport closed') };
  let first = true;
  const sender = new OrderedSender(ws as unknown as WebSocket, async bytes => { if (first) { first = false; await gate; } return gzipSync(bytes); });
  sender.gzip = sender.streams = true;
  sender.send(JSON.stringify({ type: 'snapshot', base: 7, data: 'world'.repeat(4000) }));
  await new Promise(ok => setTimeout(ok, 0));
  sender.send(JSON.stringify({ type: 'result', seq: 1 }));
  sender.sendMotion({ ...motion(1), units: Array.from({ length: 100 }, (_, id) => [id + 1, 10.1, 20.2]) });
  sender.send(JSON.stringify({ type: 'patch', revision: 8 }));
  await wait(() => sent.length >= 2);
  assert.equal(JSON.parse(sent[0] as string).type, 'result');
  assert.equal(frameHeader(sent[1] as Uint8Array)!.lane, 'motion');
  assert.ok(sender.bufferedBytes > 1000);
  release!(); await wait(() => sent.length === 4 && sender.bufferedBytes === 0);
  const received: { type: string; revision?: number }[] = [], incoming = new OrderedReceiver((text, value) => received.push((value ?? JSON.parse(text)) as { type: string }), () => assert.fail('decode'), undefined, { streams: true });
  for (const value of sent) incoming.push(typeof value === 'string' ? value : array(value));
  await wait(() => received.length === 4);
  assert.deepEqual(received.map(value => value.type), ['result', 'motion', 'snapshot', 'patch']);
  assert.equal(received.at(-1)!.revision, 8);
  incoming.close();
});

test('receiver control bypass does not reorder state or drop incremental motion while another lane waits', async () => {
  let release: (() => void) | undefined;
  const gate = new Promise<void>(ok => { release = ok; }), received: unknown[] = [];
  const incoming = new OrderedReceiver((text, value) => received.push(value ?? JSON.parse(text)), () => assert.fail('decode'), undefined, {
    streams: true, decoder: { close() {}, async decode(payload) { const header = payload instanceof ArrayBuffer ? frameHeader(new Uint8Array(payload)) : null; if (header?.lane === 'state') await gate; return decodeFrame(payload, true); } },
  });
  incoming.push(array(envelope(gzipSync(JSON.stringify({ type: 'patch', revision: 1 })), 'state', 1)));
  incoming.push(array(envelope(encodeMotion(motion(1))!, 'motion', 2)));
  incoming.push(array(envelope(encodeMotion(motion(2))!, 'motion', 2)));
  incoming.push('{"type":"pong","id":15}');
  await wait(() => received.length === 3);
  assert.deepEqual((received as { type: string }[]).map(value => value.type), ['pong', 'motion', 'motion']);
  assert.deepEqual((received as { serial?: number }[]).slice(1).map(value => value.serial), [1, 2]);
  release!(); await wait(() => received.length === 4);
  assert.equal((received.at(-1) as { revision: number }).revision, 1); incoming.close();
});
