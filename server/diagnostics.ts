import { Histogram, type ServerDiagnostics, type RejectionCode } from '../src/net/diagnostic-stats';

export class WorldTimings {
  readonly since = Date.now();
  readonly tick = new Histogram(); readonly plannerSlice = new Histogram();
  readonly publish = new Histogram(); readonly loopGap = new Histogram();
  readonly spikes: ServerDiagnostics['spikes'] = [];
  private lastSpike: Partial<Record<keyof ServerDiagnostics['world'], number>> = {};
  record(phase:keyof ServerDiagnostics['world'],ms:number,gameTime:number):void{
    this[phase].record(ms);
    if(!Number.isFinite(ms)||ms<(phase==='plannerSlice'?8:phase==='tick'?25:50))return;
    const now=performance.now();if(now-(this.lastSpike[phase]??-Infinity)<1000)return;
    this.lastSpike[phase]=now;if(this.spikes.length===12)this.spikes.shift();this.spikes.push({phase,ms,gameTime});
  }
  snapshot(): ServerDiagnostics['world'] { return { tick: this.tick.snapshot(), plannerSlice: this.plannerSlice.snapshot(), publish: this.publish.snapshot(), loopGap: this.loopGap.snapshot() }; }
}
interface Pending { at: number; remaining: Set<number>; total: number; done: number; first: boolean }
/** Connection-only, own orders only. Nothing is added to the save/world. */
export class PeerTimings {
  readonly command = new Histogram(); readonly firstPlan = new Histogram(); readonly allPlans = new Histogram();
  readonly compressionQueue = new Histogram(); readonly compression = new Histogram(); readonly motionEncode = new Histogram();
  accepted = 0; rejected = 0; planRequests = 0; replaced = 0; expired = 0;
  readonly reasons: Partial<Record<RejectionCode, number>> = {};
  private pending = new Map<number, Pending>();
  private latest = new Map<number, number>();
  nextPublish = 0;
  nextRequest = 0;
  accept(seq: number, ids: readonly number[], at: number, elapsed: number): void {
    this.accepted++; this.command.record(elapsed); this.prune(at);
    if (!ids.length) return;
    for (const id of ids) {
      const prior = this.pending.get(this.latest.get(id)!);
      if (prior && prior.remaining.delete(id) && !prior.remaining.size) { this.pending.delete(this.latest.get(id)!); this.replaced++; }
    }
    if (this.pending.size >= 128) this.remove(this.pending.keys().next().value!);
    const remaining = new Set(ids);
    this.pending.set(seq, { at, remaining, total: remaining.size, done: 0, first: false }); this.planRequests++;
    for (const id of ids) this.latest.set(id, seq);
  }
  reject(code: RejectionCode, elapsed: number): void { this.rejected++; this.command.record(elapsed); this.reasons[code] = (this.reasons[code] ?? 0) + 1; }
  published(samples: readonly { id: number; seq: number }[], now: number): void {
    for (const sample of samples) {
      const job = this.pending.get(sample.seq); if (!job || !job.remaining.delete(sample.id)) continue;
      if (this.latest.get(sample.id) === sample.seq) this.latest.delete(sample.id);
      job.done++;
      if (!job.first) { job.first = true; this.firstPlan.record(now - job.at); }
      if (!job.remaining.size) {
        if (job.done === job.total) this.allPlans.record(now - job.at); else this.replaced++;
        this.pending.delete(sample.seq);
      }
    }
  }
  private remove(seq: number): void {
    const job = this.pending.get(seq); if (!job) return;
    for (const id of job.remaining) if (this.latest.get(id) === seq) this.latest.delete(id);
    this.pending.delete(seq); this.expired++;
  }
  private prune(now: number): void { for (const [seq, job] of this.pending) if (now - job.at > 30000) this.remove(seq); }
  snapshot(world: WorldTimings, gameTime: number, queuedBytes: number, now = performance.now()): ServerDiagnostics {
    this.prune(now);
    return { v: 1, since: world.since, gameTime, world: world.snapshot(),
      player: { command: this.command.snapshot(), firstPlan: this.firstPlan.snapshot(), allPlans: this.allPlans.snapshot(), compressionQueue: this.compressionQueue.snapshot(), compression: this.compression.snapshot(), motionEncode: this.motionEncode.snapshot() },
      accepted: this.accepted, rejected: this.rejected, planRequests: this.planRequests, replaced: this.replaced, expired: this.expired, pending: this.pending.size, queuedBytes, reasons: { ...this.reasons },spikes:world.spikes.map(spike=>({...spike})) };
  }
}
export function rejectionCode(message: string): RejectionCode {
  if (message === 'Gra jest zatrzymana') return 'PAUSED';
  if (message === 'Nieaktualny numer rozkazu') return 'STALE_SEQUENCE';
  if (message === 'Nieprawidłowy cel rozkazu') return 'INVALID_TARGET';
  if (['Nieprawidłowy rozkaz', 'Nieznany rozkaz', 'Nieprawidłowy oddział', 'Powtórzone jednostki', 'Nieprawidłowy identyfikator', 'Nieprawidłowe miejsce', 'Nieprawidłowa wartość'].includes(message)) return 'INVALID_INPUT';
  if (message === 'Ta funkcja jest dostępna tylko dla lokalnego gospodarza' || message === 'Panel serwera nie jest graczem i nie wydaje rozkazów gry') return 'FORBIDDEN';
  return 'RULE_BLOCKED';
}
