/** Fixed storage: record without allocations; sort/format only when exporting. */
const LIMITS = [0, .1, .25, .5, 1, 2, 4, 8, 16, 25, 33, 50, 75, 100, 150, 250, 500, 1000, 2000, 5000, 10000, 30000, Infinity];
export interface Distribution { n: number; total: number; max: number; p50: number; p95: number; p99: number; over50: number; over100: number; over250: number; over1000: number }
export class Histogram {
  private bins = new Float64Array(LIMITS.length);
  private n = 0; private total = 0; private max = 0;
  private over50 = 0; private over100 = 0; private over250 = 0; private over1000 = 0;
  record(value: number): void {
    if (!Number.isFinite(value) || value < 0) return;
    let lo = 0, hi = LIMITS.length - 1;
    while (lo < hi) { const mid = lo + hi >>> 1; if (value <= LIMITS[mid]) hi = mid; else lo = mid + 1; }
    this.bins[lo]++; this.n++; this.total += value; this.max = Math.max(this.max, value);
    if (value > 50) this.over50++; if (value > 100) this.over100++; if (value > 250) this.over250++; if (value > 1000) this.over1000++;
  }
  snapshot(): Distribution {
    const quantile = (p: number) => { if (!this.n) return 0; const rank = Math.ceil(this.n * p); let n = 0; for (let i = 0; i < LIMITS.length; i++) { n += this.bins[i]; if (n >= rank) return Math.min(LIMITS[i], this.max); } return this.max; };
    return { n: this.n, total: this.total, max: this.max, p50: quantile(.5), p95: quantile(.95), p99: quantile(.99), over50: this.over50, over100: this.over100, over250: this.over250, over1000: this.over1000 };
  }
}
export const REASONS = ['PAUSED', 'STALE_SEQUENCE', 'INVALID_TARGET', 'INVALID_INPUT', 'FORBIDDEN', 'RULE_BLOCKED', 'OTHER'] as const;
export type RejectionCode = typeof REASONS[number];
export const isReason = (value: unknown): value is RejectionCode => REASONS.includes(value as RejectionCode);
export const WORLD_METRICS = ['tick', 'plannerSlice', 'publish', 'loopGap'] as const;
export const PLAYER_METRICS = ['command', 'firstPlan', 'allPlans', 'compressionQueue', 'compression', 'motionEncode'] as const;
export interface ServerDiagnostics {
  v: 1; since: number; gameTime: number;
  world: Record<typeof WORLD_METRICS[number], Distribution>;
  player: Record<typeof PLAYER_METRICS[number], Distribution>;
  accepted: number; rejected: number; planRequests: number; replaced: number; expired: number; pending: number; queuedBytes: number;
  reasons: Partial<Record<RejectionCode, number>>;
  spikes: { phase: typeof WORLD_METRICS[number]; ms: number; gameTime: number }[];
}
const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= Number.MAX_SAFE_INTEGER;
const distribution = (v: unknown): Distribution | null => {
  if (!v || typeof v !== 'object') return null;
  const source = v as Record<string, unknown>, out: Record<string, number> = {};
  for (const key of ['n', 'total', 'max', 'p50', 'p95', 'p99', 'over50', 'over100', 'over250', 'over1000']) { if (!finite(source[key])) return null; out[key] = source[key]; }
  if (!Number.isSafeInteger(out.n) || out.p50 > out.p95 || out.p95 > out.p99 || out.p99 > out.max) return null;
  return out as unknown as Distribution;
};
/** Copy only the explicit public aggregate schema. Ignore any unknown fields. */
export function readServerDiagnostics(value: unknown): ServerDiagnostics | null {
  if (!value || typeof value !== 'object') return null;
  const v = value as Record<string, unknown>; if (v.v !== 1 || !finite(v.since) || v.since > 8640000000000000 || !finite(v.gameTime)) return null;
  const groups: Record<string, Record<string, Distribution>> = {};
  for (const [name, keys] of [['world', WORLD_METRICS], ['player', PLAYER_METRICS]] as const) {
    const source = v[name]; if (!source || typeof source !== 'object') return null;
    groups[name] = {};
    for (const key of keys) { const d = distribution((source as Record<string, unknown>)[key]); if (!d) return null; groups[name][key] = d; }
  }
  const counts: Record<string, number> = {};
  for (const key of ['accepted', 'rejected', 'planRequests', 'replaced', 'expired', 'pending', 'queuedBytes']) { if (!finite(v[key]) || !Number.isSafeInteger(v[key])) return null; counts[key] = v[key]; }
  if (!v.reasons || typeof v.reasons !== 'object') return null;
  const reasons: Partial<Record<RejectionCode, number>> = {};
  for (const key of REASONS) { const n = (v.reasons as Record<string, unknown>)[key]; if (n !== undefined) { if (!finite(n) || !Number.isSafeInteger(n)) return null; reasons[key] = n; } }
  const spikes: ServerDiagnostics['spikes'] = [];
  if(v.spikes!==undefined){
    if(!Array.isArray(v.spikes)||v.spikes.length>12)return null;
    for(const spike of v.spikes){if(!spike||!WORLD_METRICS.includes(spike.phase)||!finite(spike.ms)||!finite(spike.gameTime))return null;spikes.push({phase:spike.phase,ms:spike.ms,gameTime:spike.gameTime});}
  }
  return { v: 1, since: v.since, gameTime: v.gameTime, ...groups, ...counts, reasons, spikes } as ServerDiagnostics;
}
export const formatDistribution = (label: string, d: Distribution, unit = 'ms'): string =>
  `${label}: ${d.n ? `n=${d.n}, p50≤${d.p50.toFixed(1)}, p95≤${d.p95.toFixed(1)}, p99≤${d.p99.toFixed(1)}, max ${d.max.toFixed(1)} ${unit}` : 'brak próbek'}`;
