// Dźwięk syntezowany w Web Audio: tło (wiatr i buczenie mgły) oraz krótkie efekty.
// Bez plików. Startuje przy pierwszym kliknięciu (wymóg przeglądarek).

type Sfx = 'click' | 'build' | 'shot' | 'hit' | 'death' | 'capture' | 'horn' | 'event' | 'bad' | 'good' | 'heal' | 'rite' | 'bells';

class Sound {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private ambGain: GainNode | null = null;
  private windFilter: BiquadFilterNode | null = null;
  private droneGain: GainNode | null = null;
  private last = new Map<Sfx, number>();
  muted = false;

  constructor() {
    try {
      this.muted = localStorage.getItem('przyplyw.muted') === '1';
    } catch {
      /* brak dostępu do pamięci */
    }
  }

  /** wywołać przy geście użytkownika */
  unlock(): void {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') void this.ctx.resume();
      return;
    }
    const C = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!C) return;
    const ctx = new C();
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.7;
    this.master.connect(ctx.destination);
    this.sfxGain = ctx.createGain();
    this.sfxGain.gain.value = 0.5;
    this.sfxGain.connect(this.master);
    this.ambGain = ctx.createGain();
    this.ambGain.gain.value = 0.0;
    this.ambGain.connect(this.master);

    // wiatr: szum przez filtr pasmowy
    const len = ctx.sampleRate * 3;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    let b = 0;
    for (let i = 0; i < len; i++) {
      b = 0.97 * b + 0.03 * (Math.random() * 2 - 1);
      data[i] = b * 3;
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buf;
    noise.loop = true;
    this.windFilter = ctx.createBiquadFilter();
    this.windFilter.type = 'bandpass';
    this.windFilter.frequency.value = 400;
    this.windFilter.Q.value = 0.7;
    noise.connect(this.windFilter).connect(this.ambGain);
    noise.start();
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfo.frequency.value = 0.07;
    lfoGain.gain.value = 180;
    lfo.connect(lfoGain).connect(this.windFilter.frequency);
    lfo.start();

    // buczenie mgły
    this.droneGain = ctx.createGain();
    this.droneGain.gain.value = 0;
    const dFilter = ctx.createBiquadFilter();
    dFilter.type = 'lowpass';
    dFilter.frequency.value = 220;
    dFilter.connect(this.droneGain).connect(this.master);
    for (const f of [55, 82.5, 110.6]) {
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = f;
      o.detune.value = (Math.random() - 0.5) * 12;
      o.connect(dFilter);
      o.start();
    }
  }

  toggleMute(): boolean {
    this.muted = !this.muted;
    if (this.master && this.ctx) this.master.gain.setTargetAtTime(this.muted ? 0 : 0.7, this.ctx.currentTime, 0.1);
    try {
      localStorage.setItem('przyplyw.muted', this.muted ? '1' : '0');
    } catch {
      /* pomijamy */
    }
    return this.muted;
  }

  /** 0..1: jak wysoko jest mgła (głośniejsze tło przy przypływie) */
  setAmbience(tide: number, active: boolean): void {
    if (!this.ctx || !this.ambGain || !this.droneGain) return;
    const t = this.ctx.currentTime;
    this.ambGain.gain.setTargetAtTime(active ? 0.05 + tide * 0.12 : 0.03, t, 1.5);
    this.droneGain.gain.setTargetAtTime(active ? tide * 0.05 : 0, t, 2);
  }

  private tone(f: number, dur: number, type: OscillatorType, vol: number, f2?: number, delay = 0): void {
    const ctx = this.ctx;
    if (!ctx || !this.sfxGain) return;
    const t = ctx.currentTime + delay;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f, t);
    if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.sfxGain);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  private noise(dur: number, vol: number, freq: number, delay = 0): void {
    const ctx = this.ctx;
    if (!ctx || !this.sfxGain) return;
    const len = Math.floor(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.value = vol;
    src.connect(f).connect(g).connect(this.sfxGain);
    src.start(ctx.currentTime + delay);
  }

  play(s: Sfx): void {
    if (!this.ctx || this.muted) return;
    const now = performance.now();
    const gap = s === 'shot' || s === 'hit' ? 90 : s === 'death' ? 120 : 60;
    if (now - (this.last.get(s) ?? 0) < gap) return;
    this.last.set(s, now);
    switch (s) {
      case 'click':
        this.tone(900, 0.05, 'triangle', 0.05);
        break;
      case 'rite':
        // niski chór: kwinta i oktawa, powoli narasta i opada
        [131, 196, 262, 330].forEach((f, i) => this.tone(f, 2.2, 'sine', 0.045, f * 0.98, i * 0.18));
        break;
      case 'bells':
        // dzwonki karawany: krótkie, wysokie, nierówne
        [1568, 1319, 1760, 1175].forEach((f, i) => this.tone(f, 0.5, 'triangle', 0.035, undefined, i * 0.16 + (i % 2) * 0.05));
        break;
      case 'build':
        [523, 659, 784].forEach((f, i) => this.tone(f, 0.35, 'triangle', 0.09, undefined, i * 0.07));
        break;
      case 'shot':
        this.noise(0.07, 0.12, 2400);
        break;
      case 'hit':
        this.tone(140, 0.09, 'square', 0.04, 70);
        break;
      case 'death':
        this.noise(0.35, 0.18, 600);
        this.tone(200, 0.3, 'sine', 0.06, 60);
        break;
      case 'capture':
        [392, 494, 587, 784].forEach((f, i) => this.tone(f, 0.6, 'sawtooth', 0.05, undefined, i * 0.12));
        break;
      case 'horn':
        this.tone(98, 1.6, 'sawtooth', 0.09, 92);
        this.tone(147, 1.6, 'sawtooth', 0.05, 140, 0.05);
        break;
      case 'event':
        [440, 554, 659, 880].forEach((f, i) => this.tone(f, 1.2, 'sine', 0.06, undefined, i * 0.1));
        break;
      case 'bad':
        this.tone(220, 0.4, 'triangle', 0.08, 150);
        break;
      case 'good':
        this.tone(660, 0.25, 'triangle', 0.07);
        this.tone(990, 0.3, 'triangle', 0.05, undefined, 0.08);
        break;
      case 'heal':
        this.tone(1200, 0.12, 'sine', 0.025);
        break;
    }
  }
}

export const sound = new Sound();
