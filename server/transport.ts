import { gzip } from 'node:zlib';
import { WebSocket, type ServerOptions } from 'ws';
import { encodeMotion, envelope, independentControl, type FrameLane, type MotionFrame } from '../src/net/frame-codec';
import type { PeerTimings } from './diagnostics';

/** Niezależna kompresja bez historii między wiadomościami. Dodatkowe formaty
 * wymagają negocjacji; dawne klienty zachowują kolejkę JSON/gzip.
 * bufferedBytes obejmuje również pracę czekającą na kompresję.
 */
export const messageCompression: ServerOptions['perMessageDeflate'] = {
  threshold: 1024,
  serverNoContextTakeover: true,
  clientNoContextTakeover: true,
  concurrencyLimit: 2,
  zlibDeflateOptions: { level: 1, memLevel: 5 },
};

type Compressor = (bytes: Uint8Array) => Promise<Uint8Array>;
const compressBytes: Compressor = bytes => new Promise((ok, no) => gzip(bytes, { level: 1, memLevel: 5 }, (error, output) => error ? no(error) : ok(output)));
/** Legacy clients keep the single ordered gzip stream. Negotiated streams-v2
 * separates ordered state from ordered motion; only independent controls bypass both.
 * No frame is discarded and bytes already handed to TCP cannot be overtaken. */
export class OrderedSender {
  gzip = false;
  streams = false;
  timings?: PeerTimings;
  private tails: Record<FrameLane, Promise<void>> = { state: Promise.resolve(), motion: Promise.resolve() };
  private pending = 0;
  private jobs = { state: 0, motion: 0 };
  compressedFrames = 0;
  binaryMotionFrames = 0;
  readonly metrics = { controls: 0, state: 0, motion: 0, queueMs: 0, maxQueueMs: 0, maxPendingBytes: 0, rawBytes: 0, payloadBytes: 0 };
  constructor(private ws: WebSocket, private compressor: Compressor = compressBytes) {}
  get bufferedBytes(): number { return this.pending + this.ws.bufferedAmount; }
  send(text: string): void {
    const bytes = Buffer.from(text), size = bytes.byteLength;
    if (this.streams && size <= 4096 && independentControl(text)) {
      this.ws.send(text, { compress: false }); this.metrics.controls++; return;
    }
    const compress = this.gzip && size >= 1024;
    if (!compress && !this.jobs.state) { this.ws.send(text); return; }
    this.enqueue(bytes, 'state', compress, false, text);
  }
  sendMotion(frame: MotionFrame): void {
    if (!this.streams) { this.send(JSON.stringify(frame)); return; }
    const begin = this.timings ? performance.now() : 0;
    const binary = encodeMotion(frame), bytes = binary ?? Buffer.from(JSON.stringify(frame));
    if (this.timings) this.timings.motionEncode.record(performance.now() - begin);
    this.enqueue(bytes, 'motion', this.gzip && bytes.byteLength >= 512, !!binary);
  }
  private enqueue(bytes: Uint8Array, lane: FrameLane, compress: boolean, binary: boolean, legacyText?: string): void {
    const size = bytes.byteLength, queuedAt = performance.now();
    this.pending += size; this.jobs[lane]++;
    this.metrics.maxPendingBytes = Math.max(this.metrics.maxPendingBytes, this.bufferedBytes);
    this.tails[lane] = this.tails[lane].then(async () => {
      try {
        if (this.ws.readyState !== WebSocket.OPEN) return;
        const waiting = performance.now() - queuedAt;
        this.timings?.compressionQueue.record(waiting);
        this.metrics.queueMs += waiting; this.metrics.maxQueueMs = Math.max(this.metrics.maxQueueMs, waiting);
        const begin = this.timings && compress ? performance.now() : 0;
        const payload = compress ? await this.compressor(bytes) : bytes;
        if (this.timings && compress) this.timings.compression.record(performance.now() - begin);
        if (this.ws.readyState !== WebSocket.OPEN) return;
        if (this.streams) this.ws.send(envelope(payload, lane, (binary ? 2 : 0) + Number(compress) as 0 | 1 | 2 | 3), { compress: false });
        else this.ws.send(compress ? payload : legacyText!, { compress: !compress });
        if (compress) this.compressedFrames++;
        if (binary) this.binaryMotionFrames++;
        this.metrics[lane]++; this.metrics.rawBytes += size; this.metrics.payloadBytes += payload.byteLength;
      } finally { this.pending -= size; this.jobs[lane]--; }
    }).catch(() => { this.ws.close(1011, 'Nie udało się przygotować aktualizacji; dołącz ponownie'); });
  }
}
