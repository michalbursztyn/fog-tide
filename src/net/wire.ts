import { decodeFrame, type DecodedFrame, type WirePayload } from './decode-frame';
import { frameHeader, independentControl, MAX_DECODED, type FrameLane } from './frame-codec';
/** State revisions stay ordered. Negotiated motion has its own ordered stream;
 * only independent ACK/pong/error messages may pass both decode queues. */
export const canReadGzip = (): boolean => typeof DecompressionStream === 'function';
const MAX_PENDING = 8 * 1024 * 1024;
interface Options {
  streams?: boolean;
  applied?: (sample: { queueMs: number; decodeMs: number; applyMs: number; totalMs: number }) => void;
  decoder?: { decode(data: WirePayload): Promise<DecodedFrame>; close(): void; readonly preferAsyncText?: boolean };
}

export class OrderedReceiver {
  private tails: Record<FrameLane, Promise<void>> = { state: Promise.resolve(), motion: Promise.resolve() };
  private pending = 0;
  private jobs = { state: 0, motion: 0 };
  private closed = false;
  readonly metrics = { frames: 0, fastControls: 0, stateFrames: 0, motionFrames: 0, queueMs: 0, maxQueueMs: 0, maxPendingBytes: 0, decodedBytes: 0 };
  constructor(private consume: (text: string, message?: unknown, textUnits?: number) => void, private fail: () => void,
    private decoded: (ms: number) => void = () => {}, private options: Options = {}) {}
  close(): void { this.closed = true; this.options.decoder?.close(); }
  get bufferedBytes(): number { return this.pending; }
  private failure(): void { if (!this.closed) { this.close(); this.fail(); } }
  private direct(data: string): void {
    const begin = this.options.applied ? performance.now() : 0;
    this.consume(data);
    if (this.options.applied && !this.closed) { const elapsed = performance.now() - begin; this.options.applied({ queueMs: 0, decodeMs: 0, applyMs: elapsed, totalMs: elapsed }); }
  }
  push(data: WirePayload): void {
    if (this.closed) return;
    this.metrics.frames++;
    if (typeof data === 'string' && data.length * 2 > MAX_DECODED) { this.failure(); return; }
    if (typeof data === 'string' && data.length <= 4096 && this.options.streams && independentControl(data)) { this.metrics.fastControls++; this.direct(data); return; }
    if (typeof data === 'string' && !this.jobs.state && (!this.options.decoder?.preferAsyncText || data.length < 4096)) { this.direct(data); return; }
    const size = typeof data === 'string' ? data.length * 2 : data instanceof Blob ? data.size : data.byteLength;
    if (this.pending + size > MAX_PENDING) { this.failure(); return; }
    let lane: FrameLane = 'state';
    try { if (this.options.streams && data instanceof ArrayBuffer) lane = frameHeader(new Uint8Array(data))?.lane ?? 'state'; }
    catch { this.failure(); return; }
    const queuedAt = performance.now();
    this.pending += size; this.jobs[lane]++;
    this.metrics.maxPendingBytes = Math.max(this.metrics.maxPendingBytes, this.pending);
    this.tails[lane] = this.tails[lane].then(async () => {
      try {
        if (this.closed) return;
        const at = performance.now();
        const waiting = at - queuedAt;
        this.metrics.queueMs += waiting; this.metrics.maxQueueMs = Math.max(this.metrics.maxQueueMs, waiting);
        const frame = this.options.decoder ? await this.options.decoder.decode(data) : await decodeFrame(data, this.options.streams === true);
        const decodedAt = performance.now();
        this.decoded(decodedAt - at);
        this.metrics.decodedBytes += frame.decodedBytes;
        if (lane === 'motion') this.metrics.motionFrames++; else this.metrics.stateFrames++;
        if (!this.closed) {
          this.consume(frame.text, frame.message, frame.textUnits);
          if (!this.closed && this.options.applied) { const end = performance.now(); this.options.applied({ queueMs: waiting, decodeMs: decodedAt - at, applyMs: end - decodedAt, totalMs: end - queuedAt }); }
        }
      } finally { this.pending -= size; this.jobs[lane]--; }
    }).catch(() => this.failure());
  }
}
