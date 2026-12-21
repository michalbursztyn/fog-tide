// Prezentacja ruchu jest celowo oddzielona od autorytatywnej symulacji.
export interface MotionPoint { readonly x: number; readonly y: number }
export interface MotionUnit extends MotionPoint { readonly id: number }
interface MotionFrame {
  time: number; receivedAt: number; units: Map<number, MotionPoint>;
}
export interface MotionStats {
  delayMs: number; jitterMs: number; underruns: number;
  bufferedFrames: number; lagMs: number; serverTime: number; renderTime: number;
}
const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n));

/**
 * Odtwarzanie według zegara SYMULACJI serwera, nie czasu nadejścia WebSocket.
 *
 * Interwały odbioru służą tylko do estymacji jittera. Główna oś czasu
 * przesuwa się co klatkę gry, a przychodzące próbki nie mogą przesuwać
 * sprite'ów w przód i w tył. W razie utraty pakietów zatrzymujemy się na
 * ostatniej znanej pozycji. Nie przewidujemy ukrytych ruchów przeciwnika.
 */
export class MotionTimeline {
  private frames: MotionFrame[] = [];
  private playhead: number | null = null;
  private lastFrameAt: number | null = null;
  private speed = 1;
  private jitterMs = 0;
  private delayMs = 170;
  private underruns = 0;
  private stalled = false;
  static readonly TELEPORT_TILES = 3.5;
  static readonly MAX_FRAMES = 20;

  clear(): void {
    this.frames = [];
    this.playhead = null;
    this.lastFrameAt = null;
    this.jitterMs = 0;
    this.delayMs = 170;
    this.underruns = 0;
    this.stalled = false;
    this.speed = 1;
  }

  setSpeed(value: number): void {
    if (!Number.isFinite(value) || value < 0) return;
    if (value === this.speed) return;
    this.speed = value;
    // Pauza powinna zatrzymywać grafikę, nie odgrywać zaległego ruchu.
    if (value === 0 && this.frames.length) {
      this.playhead = this.frames[this.frames.length - 1].time;
      this.stalled = false;
    }
    this.lastFrameAt = null;
  }

  push(units: readonly MotionUnit[], serverTime: number, receivedAt: number, speed = this.speed): boolean {
    if (!Number.isFinite(serverTime) || !Number.isFinite(receivedAt) || !Number.isFinite(speed) || speed < 0) return false;
    const previous = this.frames[this.frames.length - 1];
    // Zdarzenia i pakiety stanu mogą nadejść w tym samym kroku symulacji.
    if (previous && serverTime <= previous.time + 0.000001) return false;
    if (speed !== this.speed) this.setSpeed(speed);
    const positions = new Map<number, MotionPoint>();
    for (const u of units) {
      if (Number.isFinite(u.id) && Number.isFinite(u.x) && Number.isFinite(u.y)) {
        positions.set(u.id, {x: u.x, y: u.y});
      }
    }
    if (previous && this.speed > 0) {
      const serverDelta = (serverTime - previous.time) / this.speed * 1000;
      const networkDelta = receivedAt - previous.receivedAt;
      // Krótkie okresy zaległości i napływ pakietów porcjami nie powodują
      // natychmiastowego skoku opóźnienia, tylko stopniowe dopasowanie bufora.
      const difference = Math.abs(networkDelta - serverDelta);
      if (serverDelta > 20 && serverDelta < 1500 && networkDelta >= 0 && networkDelta < 2500) {
        this.jitterMs = this.jitterMs * 0.88 + clamp(difference, 0, 500) * 0.12;
        this.delayMs = clamp(155 + this.jitterMs * 2.5, 155, 420);
      }
    }
    this.frames.push({time: serverTime, receivedAt, units: positions});
    if (this.frames.length > MotionTimeline.MAX_FRAMES) this.frames.shift();
    if (this.playhead === null) this.playhead = serverTime - (this.delayMs / 1000) * Math.max(this.speed, 1);
    if (this.speed > 0 && serverTime - this.playhead > Math.max(2, 1.5 * this.speed)) {
      // Po uśpieniu karty lub długiej przerwie nie odgrywamy minut historii.
      this.playhead = serverTime - (this.delayMs / 1000) * this.speed;
    }
    return true;
  }

  /** Wywoływać RAZ na klatkę, a następnie position(id, renderTime). */
  advance(now: number): number {
    const last = this.frames[this.frames.length - 1];
    if (!last) return 0;
    if (this.playhead === null) this.playhead = last.time;
    if (this.lastFrameAt === null) { this.lastFrameAt = now; return this.playhead; }
    const wallDt = clamp((now - this.lastFrameAt) / 1000, 0, 0.05);
    this.lastFrameAt = now;
    if (!this.speed) return this.playhead;

    const wantedLag = this.speed * this.delayMs / 1000;
    const lag = last.time - this.playhead;
    // Powolna korekta zegara usuwa dryf przy zmiennej latencji, bez skoków.
    const correction = clamp((lag - wantedLag) / Math.max(0.15, this.speed * 0.4), -0.2, 0.2);
    this.playhead = Math.min(last.time, this.playhead + wallDt * this.speed * (1 + correction));
    if (this.playhead >= last.time - 0.000001) {
      if (!this.stalled) this.underruns++;
      this.stalled = true;
    } else this.stalled = false;
    // Stare próbki można zwolnić po minięciu ich czasu.
    while (this.frames.length > 3 && this.frames[1].time < this.playhead - this.speed * 0.3) this.frames.shift();
    return this.playhead;
  }

  position(id: number, renderTime: number): MotionPoint | null {
    const frames = this.frames;
    if (!frames.length) return null;
    if (renderTime <= frames[0].time) return frames[0].units.get(id) ?? null;
    for (let i = 1; i < frames.length; i++) {
      const b = frames[i];
      if (renderTime > b.time) continue;
      const a = frames[i - 1], p = a.units.get(id), q = b.units.get(id);
      if (!q) return null;
      if (!p) return q; // Pierwsze pojawienie się w zasięgu wzroku.
      const dx = q.x - p.x, dy = q.y - p.y;
      if (dx * dx + dy * dy > MotionTimeline.TELEPORT_TILES ** 2) return q;
      const t = clamp((renderTime - a.time) / (b.time - a.time), 0, 1);
      return {x: p.x + dx * t, y: p.y + dy * t};
    }
    return frames[frames.length - 1].units.get(id) ?? null;
  }

  stats(): MotionStats {
    const last = this.frames[this.frames.length - 1];
    const lag = last && this.playhead !== null && this.speed > 0
      ? Math.max(0, (last.time - this.playhead) / this.speed * 1000) : 0;
    return {
      delayMs: Math.round(this.delayMs), jitterMs: Math.round(this.jitterMs),
      underruns: this.underruns, bufferedFrames: this.frames.length,
      lagMs: Math.round(lag), serverTime: last?.time ?? 0,
      renderTime: this.playhead ?? 0,
    };
  }
}
