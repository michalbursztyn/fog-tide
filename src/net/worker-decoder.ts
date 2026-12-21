import { decodeFrame, type DecodedFrame, type WirePayload } from './decode-frame';

let unavailable = false;
export class WorkerDecoder {
  private worker: Worker | null = null;
  private ready: Promise<boolean>;
  private resolveReady: (value: boolean) => void = () => {};
  private started = false;
  private closed = false;
  private sequence = 0;
  private waiting = new Map<number, { resolve(value: DecodedFrame): void; reject(error: Error): void }>();
  private timer: ReturnType<typeof setTimeout> | undefined;
  readonly stats = { workerFrames: 0, fallbackFrames: 0, workerElapsedMs: 0, parsedBytes: 0 };
  get preferAsyncText(): boolean { return this.worker !== null; }
  constructor() {
    this.ready = new Promise(resolve => { this.resolveReady = resolve; });
    if (unavailable || typeof Worker === 'undefined') { this.resolveReady(false); return; }
    try {
      const worker = new Worker(new URL('./decode-worker.ts', import.meta.url), { type: 'module', name: 'Przyplyw Mgly - dane' });
      this.worker = worker;
      const fallback = () => { unavailable = true; worker.terminate(); this.worker = null; this.resolveReady(false); if (this.timer) clearTimeout(this.timer); };
      worker.onmessage = event => {
        const value = event.data;
        if (typeof value?.ready === 'boolean') {
          if (!value.ready) { fallback(); return; }
          this.started = true; if (this.timer) clearTimeout(this.timer); this.resolveReady(true); return;
        }
        const job = this.waiting.get(value?.id); if (!job) return;
        this.waiting.delete(value.id);
        if (value.error) job.reject(Error('Nie udało się odczytać aktualizacji'));
        else { this.stats.workerFrames++; this.stats.workerElapsedMs += value.frame.elapsedMs; this.stats.parsedBytes += value.frame.decodedBytes; job.resolve(value.frame); }
      };
      worker.onerror = event => {
        event.preventDefault();
        if (!this.started) fallback();
        else { unavailable = true; for (const job of this.waiting.values()) job.reject(Error('Przerwano odczyt aktualizacji')); this.waiting.clear(); worker.terminate(); this.worker = null; }
      };
      this.timer = setTimeout(() => { if (!this.started) fallback(); }, 2000);
    } catch { unavailable = true; this.worker = null; this.resolveReady(false); }
  }
  async decode(payload: WirePayload): Promise<DecodedFrame> {
    const ready = await this.ready;
    if (this.closed) throw Error('Odbiornik zamknięty');
    if (!ready) { this.stats.fallbackFrames++; return decodeFrame(payload, true); }
    const worker = this.worker;
    if (!worker) throw Error('Przerwano odczyt aktualizacji');
    const id = ++this.sequence;
    return new Promise<DecodedFrame>((resolve, reject) => {
      this.waiting.set(id, { resolve, reject });
      try { worker.postMessage({ id, payload }, payload instanceof ArrayBuffer ? [payload] : []); }
      catch { this.waiting.delete(id); reject(Error('Nie udało się przekazać aktualizacji')); }
    });
  }
  close(): void {
    this.closed = true; this.resolveReady(false); if (this.timer) clearTimeout(this.timer);
    this.worker?.terminate(); this.worker = null;
    for (const job of this.waiting.values()) job.reject(Error('Odbiornik zamknięty'));
    this.waiting.clear();
  }
}
