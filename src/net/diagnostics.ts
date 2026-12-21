import { isCommandKind } from '../contracts/commands';
import { Histogram, formatDistribution, isReason, readServerDiagnostics, type RejectionCode, type ServerDiagnostics } from './diagnostic-stats';

const PHASES = ['input', 'prepare', 'ack', 'plan', 'receive', 'queue', 'decode', 'apply', 'frame', 'render'] as const;
type Phase = typeof PHASES[number];
const LABELS: Record<Phase, string> = { input: 'Zdarzenie wejścia → wysłanie', prepare: 'Przygotowanie rozkazu → wysłanie', ack: 'Rozkaz → odpowiedź', plan: 'Rozkaz → pierwszy odebrany plan', receive: 'Dostarczenie ramki → zastosowanie', queue: 'Kolejka odbioru', decode: 'Dekodowanie z oczekiwaniem', apply: 'Zastosowanie wiadomości', frame: 'Odstęp widocznych klatek', render: 'Aktualizacja sceny' };
interface Order { at: number; kind: string; units: number; plan: boolean; ack: boolean; observed: boolean }
interface Incident { phase: Phase; ms: number; game: number | null; at: number; connection: number; seq?: number; kind?: string; units?: number }
const expectsPlan = (kind: string) => ['move', 'attack', 'visit', 'found', 'escort', 'stop'].includes(kind);
export class LatencyDiagnostics {
  readonly hist = Object.fromEntries(PHASES.map(key => [key, new Histogram()])) as Record<Phase, Histogram>;
  readonly units = new Histogram();
  readonly rejections: Partial<Record<RejectionCode, number>> = {};
  private orders = new Map<number, Order>();
  private incidents: Incident[] = [];
  private lastIncident: Partial<Record<Phase, number>> = {};
  private frameAt: number | null = null;
  private server: ServerDiagnostics | null = null;
  private serverAt = 0;
  private inputAt: number | null = null;
  private hidden = false;
  connection = 0; evicted = 0; lost = 0; hiddenPeriods = 0;
  connect(): void { this.lost += this.orders.size; this.orders.clear(); this.server = null; this.frameAt = null; this.inputAt = null; this.connection++; }
  visibility(hidden: boolean): void { if (hidden && !this.hidden) this.hiddenPeriods++; this.hidden = hidden; this.frameAt = null; }
  withInput<T>(timestamp: number, work: () => T): T {
    const previous = this.inputAt, now = performance.now();
    this.inputAt = Number.isFinite(timestamp) && timestamp >= 0 && timestamp <= now && now - timestamp < 5000 ? timestamp : now;
    try { return work(); } finally { this.inputAt = previous; }
  }
  record(phase: Phase, ms: number, now: number, game: number | null, seq?: number, order?: Order): void {
    if (!Number.isFinite(ms) || ms < 0) return;
    this.hist[phase].record(ms);
    const threshold = phase === 'frame' || phase === 'render' || phase === 'apply' || phase === 'input' || phase === 'prepare' ? 50 : 250;
    if (this.hidden || ms < threshold || now - (this.lastIncident[phase] ?? -Infinity) < 1000) return;
    this.lastIncident[phase] = now;
    if (this.incidents.length === 32) this.incidents.shift();
    this.incidents.push({ phase, ms, game, at: Date.now(), connection: this.connection, ...(seq === undefined ? {} : { seq }), ...(order ? { kind: order.kind, units: order.units } : {}) });
  }
  sent(seq: number, command: unknown, begin: number, sentAt: number, game: number | null): void {
    const c = command as { kind?: unknown; units?: unknown; id?: unknown };
    const kind = isCommandKind(c?.kind) ? c.kind : 'unknown';
    const units = Array.isArray(c?.units) ? Math.min(600, c.units.length) : kind === 'found' ? 1 : 0;
    if (units) this.units.record(units);
    const order: Order = { at: sentAt, kind, units, plan: expectsPlan(kind), ack: false, observed: false };
    this.record('prepare', sentAt - begin, sentAt, game, seq, order);
    if (this.inputAt !== null) this.record('input', sentAt - this.inputAt, sentAt, game, seq, order);
    if (this.orders.size >= 512) { this.orders.delete(this.orders.keys().next().value!); this.evicted++; }
    this.orders.set(seq, order);
  }
  response(seq: number, accepted: boolean, reason: unknown, now: number, game: number | null): void {
    const order = this.orders.get(seq); if (!order || order.ack) return;
    this.record('ack', now - order.at, now, game, seq, order); order.ack = true;
    if (!accepted) { const code = isReason(reason) ? reason : 'OTHER'; this.rejections[code] = (this.rejections[code] ?? 0) + 1; }
    if (!accepted || !order.plan || order.observed) this.orders.delete(seq);
  }
  plan(seq: number, now: number, game: number | null): void {
    const order = this.orders.get(seq); if (!order?.plan || order.observed) return;
    order.observed = true; this.record('plan', now - order.at, now, game, seq, order);
    if (order.ack) this.orders.delete(seq);
  }
  frame(now: number, elapsed: number, game: number | null): void {
    if (!this.hidden && this.frameAt !== null) this.record('frame', now - this.frameAt, now, game);
    if (!this.hidden) this.record('render', elapsed, now, game);
    this.frameAt = this.hidden ? null : now;
  }
  serverSample(value: unknown, now: number): void { const sample = readServerDiagnostics(value); if (sample) { this.server = sample; this.serverAt = now; } }
  text(now = performance.now()): string {
    const frame = this.hist.frame.snapshot();
    const lines = ['Oś opóźnień v1 — stałe histogramy; percentyle są górnymi granicami przedziałów, maksimum jest dokładne.',
      ...PHASES.map(key => formatDistribution(LABELS[key], this.hist[key].snapshot())),
      formatDistribution('Jednostki w rozkazie', this.units.snapshot(), 'jedn.'),
      `Widoczne klatki >50 ms: ${frame.over50}, >100 ms: ${frame.over100}; okresy ukrycia karty: ${this.hiddenPeriods} (bez zaliczania powrotu jako laga).`,
      `Połączenia: ${this.connection}; pamięć rozkazów ${this.orders.size}/512, usunięte przez limit ${this.evicted}, nierozliczone przy zmianie połączenia ${this.lost}. Brak planu może oznaczać zastąpienie rozkazu.`,
      `Przyczyny odmów własnych rozkazów: ${Object.entries(this.rejections).map(([code, n]) => `${code}=${n}`).join(', ') || 'brak'}`];
    const server = this.server;
    if (server) {
      lines.push(`Serwer — ostatnia próbka odebrana ${(Math.max(0, now - this.serverAt) / 1000).toFixed(1)} s temu; pomiar świata od ${new Date(server.since).toISOString()}; własne rozkazy od bieżącego połączenia.`,
        formatDistribution('Serwer: pojedynczy krok', server.world.tick), formatDistribution('Serwer: porcja planera', server.world.plannerSlice),
        formatDistribution('Serwer: przygotowanie prywatnego widoku', server.world.publish), formatDistribution('Serwer: odstęp obiegu hosta', server.world.loopGap),
        formatDistribution('Serwer: obsługa własnego rozkazu', server.player.command), formatDistribution('Serwer: przyjęcie → pierwszy opublikowany plan', server.player.firstPlan),
        formatDistribution('Serwer: przyjęcie → plany całej grupy', server.player.allPlans), formatDistribution('Serwer: kolejka kompresji', server.player.compressionQueue),
        formatDistribution('Serwer: kompresja z oczekiwaniem', server.player.compression), formatDistribution('Serwer: kodowanie ruchu', server.player.motionEncode),
        `Serwer, własne rozkazy: przyjęte ${server.accepted}, odmowy ${server.rejected}, wymagające planu ${server.planRequests}, zastąpione ${server.replaced}, wygasłe ${server.expired}, oczekujące ${server.pending}; bufor połączenia ${server.queuedBytes} B.`);
      if(server.spikes.length)lines.push('Ostatnie skoki serwera — maks. 12:',...server.spikes.map(s=>`  ${s.gameTime.toFixed(1)} s gry · ${s.phase} ${s.ms.toFixed(1)} ms`));
    } else lines.push('Serwer: brak nowej próbki diagnostyki (starszy serwer lub próbka jeszcze nie dotarła).');
    if (this.incidents.length) lines.push('Ostatnie skoki — maks. 32, najwyżej jeden na etap na sekundę:', ...this.incidents.map(i =>
      `  ${i.at ? new Date(i.at).toISOString() : ''} · ${i.game === null ? 'czas gry niedostępny' : i.game.toFixed(1) + ' s gry'} · ${LABELS[i.phase]} ${i.ms.toFixed(1)} ms · połączenie ${i.connection}${i.seq === undefined ? '' : `, rozkaz ${i.seq}, ${i.kind ?? ''}, jednostki ${i.units ?? 0}`}`));
    lines.push('Pierwszy plan nie jest dowodem pierwszego przesunięcia sprite’a. Czasy klienta i serwera są lokalnymi różnicami zegarów; nie odejmujemy zegarów obu komputerów. Oś zbiera się automatycznie, również przy zamkniętym F8.');
    return lines.join('\n');
  }
}
