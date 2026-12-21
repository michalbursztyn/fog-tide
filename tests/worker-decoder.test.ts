import test from 'node:test';
import assert from 'node:assert/strict';
import { WorkerDecoder } from '../src/net/worker-decoder';
import { decodeFrame } from '../src/net/decode-frame';
import { gzipSync } from 'node:zlib';

test('decoder transfers only after worker readiness, closes pending work and falls back safely on unavailable startup', async () => {
  const original = globalThis.Worker;
  let worker: FakeWorker;
  class FakeWorker {
    onmessage: ((event: { data: unknown }) => void) | null = null;
    onerror: ((event: { preventDefault(): void }) => void) | null = null;
    terminated = false; deliveries = 0; pause = false;
    constructor() { worker = this; }
    terminate() { this.terminated = true; }
    postMessage(value: { id: number; payload: ArrayBuffer }, transfer: Transferable[]) {
      this.deliveries++;
      const copied = structuredClone(value, { transfer });
      if (!this.pause) void decodeFrame(copied.payload, true).then(frame => this.onmessage?.({ data: { id: value.id, frame } }));
    }
    ready(value = true) { this.onmessage?.({ data: { ready: value } }); }
  }
  globalThis.Worker = FakeWorker as unknown as typeof Worker;
  try {
    const decoder = new WorkerDecoder(), bytes = Uint8Array.from(gzipSync('{"type":"patch","revision":5}')).buffer, length = bytes.byteLength;
    const result = decoder.decode(bytes);
    assert.equal(bytes.byteLength, length); assert.equal(worker!.deliveries, 0);
    worker!.ready();
    assert.deepEqual((await result).message, { type: 'patch', revision: 5 });
    assert.equal(bytes.byteLength, 0); assert.equal(decoder.stats.workerFrames, 1);
    worker!.pause = true;
    const pending = decoder.decode(new TextEncoder().encode('{}').buffer);
    await Promise.resolve(); decoder.close();
    await assert.rejects(pending, /zamknięty/); assert.ok(worker!.terminated);
    await assert.rejects(decoder.decode('{}'), /zamknięty/);

    const failed = new WorkerDecoder(); worker!.ready(); worker!.pause = true;
    const lost = failed.decode(new TextEncoder().encode('{}').buffer); await Promise.resolve();
    worker!.onerror!({ preventDefault() {} });
    await assert.rejects(lost, /Przerwano/);
    await assert.rejects(failed.decode('{}'), /Przerwano/); failed.close();
    // Startup failure makes future connections use the same bounded main-thread decoder.
    const fallback = new WorkerDecoder();
    assert.deepEqual((await fallback.decode('{"type":"patch","revision":6}')).message, { type: 'patch', revision: 6 });
    assert.equal(fallback.stats.fallbackFrames, 1); fallback.close();
  } finally { globalThis.Worker = original; }
});
