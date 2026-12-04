const MUTE_KEY = 'nsh_audio_muted_v1';
const LOFI_KEY = 'nsh_lofi_enabled_v1';

// 4-bar mellow Dhaka midnight Lofi jazz progression: Dm9 -> G13 -> Cmaj9 -> A7b9
const LOFI_CHORDS: readonly number[][] = [
  [293.66, 349.23, 440.0, 523.25, 659.25], // Dm9
  [196.0, 329.63, 349.23, 440.0, 493.88],  // G13
  [261.63, 329.63, 392.0, 493.88, 587.33], // Cmaj9
  [220.0, 277.18, 329.63, 392.0, 466.16],  // A7b9
];
const LOFI_BASS: readonly number[] = [73.42, 98.0, 65.41, 55.0]; // D2, G2, C2, A1
const LOFI_MELODY_SCALE: readonly number[] = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5];

export class ArcadeAudio {
  private ctx: AudioContext | null = null;
  private muted: boolean = false;
  private noiseBuffer: AudioBuffer | null = null;

  // Procedural offline Lofi Night Radio state
  private lofiEnabled: boolean = false;
  private lofiTimer: number | null = null;
  private lofiMasterGain: GainNode | null = null;
  private lofiVinylSource: AudioBufferSourceNode | null = null;
  private lofiStep: number = 0;
  private lofiNextTime: number = 0;

  constructor() {
    try {
      this.muted = localStorage.getItem(MUTE_KEY) === '1';
      this.lofiEnabled = localStorage.getItem(LOFI_KEY) === '1';
    } catch {
      this.muted = false;
      this.lofiEnabled = false;
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(mute: boolean): void {
    this.muted = mute;
    try {
      localStorage.setItem(MUTE_KEY, mute ? '1' : '0');
    } catch {
      // Ignore storage failures
    }
    this.syncLofiGain();
  }

  public isLofiEnabled(): boolean {
    return this.lofiEnabled;
  }

  public setLofiEnabled(enabled: boolean): void {
    this.lofiEnabled = enabled;
    try {
      localStorage.setItem(LOFI_KEY, enabled ? '1' : '0');
    } catch {
      // Ignore storage failures
    }
    if (enabled) {
      if (this.muted) this.setMuted(false);
      this.unlock();
      this.startLofiLoop();
    } else {
      this.stopLofiLoop();
    }
  }

  public toggleLofi(): boolean {
    this.setLofiEnabled(!this.lofiEnabled);
    return this.lofiEnabled;
  }

  public toggleMute(): boolean {
    this.setMuted(!this.muted);
    if (!this.muted) {
      this.unlock();
      this.playLaneMove(1);
    }
    return this.muted;
  }

  public unlock(): void {
    if (this.muted) return;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    if (this.ctx && !this.noiseBuffer) {
      const sampleRate = this.ctx.sampleRate;
      const length = Math.floor(sampleRate * 0.45);
      const buf = this.ctx.createBuffer(1, length, sampleRate);
      const data = buf.getChannelData(0);
      let b0 = 0;
      let b1 = 0;
      let b2 = 0;
      for (let i = 0; i < length; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.997 * b0 + white * 0.029;
        b1 = 0.985 * b1 + white * 0.032;
        b2 = 0.95 * b2 + white * 0.048;
        data[i] = (b0 + b1 + b2 + white * 0.18) * 0.9;
      }
      this.noiseBuffer = buf;
    }
    if (this.lofiEnabled && this.lofiTimer === null && !this.muted) {
      this.startLofiLoop();
    }
    this.syncLofiGain();
  }

  private getCtx(): AudioContext | null {
    if (this.muted) return null;
    if (!this.ctx) this.unlock();
    if (!this.ctx || this.ctx.state !== 'running') return null;
    return this.ctx;
  }

  /** Soft snappy chair-glide tick when shifting lanes */
  public playLaneMove(lane: number): void {
    const ctx = this.getCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    const base = 260 + lane * 42;
    osc.frequency.setValueAtTime(base, now);
    osc.frequency.exponentialRampToValueAtTime(base * 1.45, now + 0.065);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.08, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.075);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.08);
  }

  /** Soft tactile mechanical keyboard switch click for active desk typing */
  public playKeyClick(boosted = false): void {
    const ctx = this.getCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const jitter = (Math.random() - 0.5) * 420;

    if (this.noiseBuffer) {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime((boosted ? 2750 : 2250) + jitter, now);
      filter.Q.setValueAtTime(3.2, now);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0008, now);
      gain.gain.linearRampToValueAtTime(boosted ? 0.032 : 0.024, now + 0.003);
      gain.gain.exponentialRampToValueAtTime(0.0006, now + 0.026);

      src.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      src.start(now, Math.random() * 0.25, 0.03);
    }

    const thock = ctx.createOscillator();
    const tGain = ctx.createGain();
    thock.type = 'triangle';
    thock.frequency.setValueAtTime(320 + Math.random() * 90, now);
    thock.frequency.exponentialRampToValueAtTime(140, now + 0.018);
    tGain.gain.setValueAtTime(0.0005, now);
    tGain.gain.linearRampToValueAtTime(0.014, now + 0.002);
    tGain.gain.exponentialRampToValueAtTime(0.0005, now + 0.02);
    thock.connect(tGain);
    tGain.connect(ctx.destination);
    thock.start(now);
    thock.stop(now + 0.022);
  }

  /** Classic bubbly Messenger-style dual-tone lead ping! */
  public playLeadPing(streak: number): void {
    const ctx = this.getCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const boost = Math.min(streak, 12) * 0.035;
    const f1 = 740 * (1 + boost);
    const f2 = 1108.73 * (1 + boost);

    [
      { freq: f1, offset: 0, dur: 0.11, vol: 0.13 },
      { freq: f2, offset: 0.055, dur: 0.18, vol: 0.15 },
    ].forEach((n) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(n.freq, now + n.offset);
      osc.frequency.exponentialRampToValueAtTime(n.freq * 1.04, now + n.offset + n.dur);
      gain.gain.setValueAtTime(0.001, now + n.offset);
      gain.gain.linearRampToValueAtTime(n.vol, now + n.offset + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.001, now + n.offset + n.dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + n.offset);
      osc.stop(now + n.offset + n.dur + 0.01);
    });
  }

  /** Sparkling golden chime for Verified USA FB ID */
  public playGoldenChime(): void {
    const ctx = this.getCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = [587.33, 739.99, 880, 1174.66, 1479.98];
    notes.forEach((freq, i) => {
      const t = now + i * 0.042;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.12, t + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.3);
    });
  }

  /** Clean USA Proxy glass shield shimmer */
  public playProxyShield(): void {
    const ctx = this.getCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc2.type = 'triangle';
    osc.frequency.setValueAtTime(420, now);
    osc.frequency.exponentialRampToValueAtTime(1040, now + 0.22);
    osc2.frequency.setValueAtTime(630, now);
    osc2.frequency.exponentialRampToValueAtTime(1560, now + 0.22);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.11, now + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
    osc.connect(gain);
    osc2.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc2.start(now);
    osc.stop(now + 0.32);
    osc2.stop(now + 0.32);
  }

  /** Cartoon tea/coffee sip + refreshing slow-mo chord */
  public playTeaSip(): void {
    const ctx = this.getCtx();
    if (!ctx) return;
    const now = ctx.currentTime;

    // 1. Slurp / sip bandpass noise sweep
    if (this.noiseBuffer) {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.Q.setValueAtTime(5.5, now);
      filter.frequency.setValueAtTime(900, now);
      filter.frequency.exponentialRampToValueAtTime(2400, now + 0.14);
      filter.frequency.exponentialRampToValueAtTime(1350, now + 0.22);

      const nGain = ctx.createGain();
      nGain.gain.setValueAtTime(0.001, now);
      nGain.gain.linearRampToValueAtTime(0.24, now + 0.05);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.23);

      src.connect(filter);
      filter.connect(nGain);
      nGain.connect(ctx.destination);
      src.start(now);
      src.stop(now + 0.25);
    }

    // 2. Refreshing "changa" warm chime + gentle slow-mo bass drop
    const chord = [523.25, 659.25, 783.99, 1046.5];
    chord.forEach((freq, i) => {
      const t = now + 0.16 + i * 0.04;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.09, t + 0.018);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.42);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.45);
    });

    const sub = ctx.createOscillator();
    const subGain = ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(180, now + 0.15);
    sub.frequency.exponentialRampToValueAtTime(68, now + 0.48);
    subGain.gain.setValueAtTime(0.001, now + 0.15);
    subGain.gain.linearRampToValueAtTime(0.14, now + 0.18);
    subGain.gain.exponentialRampToValueAtTime(0.001, now + 0.5);
    sub.connect(subGain);
    subGain.connect(ctx.destination);
    sub.start(now + 0.15);
    sub.stop(now + 0.52);
  }

  /** Shield blocked a hazard */
  public playShieldBlock(): void {
    const ctx = this.getCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(680, now);
    osc.frequency.exponentialRampToValueAtTime(1320, now + 0.09);
    osc.frequency.exponentialRampToValueAtTime(520, now + 0.22);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.16, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.27);
  }

  /** Lock alarm / ban hammer thud */
  public playLockAlarm(): void {
    const ctx = this.getCtx();
    if (!ctx) return;
    const now = ctx.currentTime;

    // Two-pulse retro lock buzzer
    [0, 0.11].forEach((offset, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      const f = idx === 0 ? 220 : 175;
      osc.frequency.setValueAtTime(f, now + offset);
      osc.frequency.exponentialRampToValueAtTime(f * 0.72, now + offset + 0.1);

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(1100, now + offset);

      gain.gain.setValueAtTime(0.001, now + offset);
      gain.gain.linearRampToValueAtTime(0.14, now + offset + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.12);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + offset);
      osc.stop(now + offset + 0.13);
    });

    // Low impact punch
    const punch = ctx.createOscillator();
    const pGain = ctx.createGain();
    punch.type = 'sine';
    punch.frequency.setValueAtTime(125, now);
    punch.frequency.exponentialRampToValueAtTime(38, now + 0.2);
    pGain.gain.setValueAtTime(0.22, now);
    pGain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    punch.connect(pGain);
    pGain.connect(ctx.destination);
    punch.start(now);
    punch.stop(now + 0.24);
  }

  /** Sleepy ghost wobbly sigh */
  public playGhostHit(): void {
    const ctx = this.getCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    const gain = ctx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(480, now);
    osc.frequency.exponentialRampToValueAtTime(160, now + 0.36);

    lfo.frequency.setValueAtTime(12, now);
    lfoGain.gain.setValueAtTime(24, now);
    lfo.connect(lfoGain);
    lfoGain.connect(osc.frequency);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.14, now + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.38);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    lfo.start(now);
    osc.stop(now + 0.4);
    lfo.stop(now + 0.4);
  }

  /** Dynamic Luck Event transition cue */
  public playLuckEvent(kind: 'hot_rush' | 'shadowban'): void {
    const ctx = this.getCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    if (kind === 'hot_rush') {
      const notes = [440, 554.37, 659.25, 880];
      notes.forEach((f, i) => {
        const t = now + i * 0.065;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(f, t);
        gain.gain.setValueAtTime(0.001, t);
        gain.gain.linearRampToValueAtTime(0.11, t + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(t);
        osc.stop(t + 0.26);
      });
    } else {
      const notes = [330, 311.13, 277.18];
      notes.forEach((f, i) => {
        const t = now + i * 0.095;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sawtooth';
        const filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(900, t);
        osc.frequency.setValueAtTime(f, t);
        gain.gain.setValueAtTime(0.001, t);
        gain.gain.linearRampToValueAtTime(0.09, t + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
        osc.connect(filter);
        filter.connect(gain);
        gain.connect(ctx.destination);
        osc.start(t);
        osc.stop(t + 0.24);
      });
    }
  }

  /** 6:00 AM Shift Complete celebratory jingle */
  public playShiftVictory(): void {
    const ctx = this.getCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const melody = [523.25, 659.25, 783.99, 1046.5, 783.99, 1046.5];
    const times = [0, 0.08, 0.16, 0.25, 0.37, 0.46];
    melody.forEach((f, i) => {
      const t = now + times[i];
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.13, t + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, t + (i === 5 ? 0.55 : 0.2));
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.58);
    });
  }

  /** Comical descending game over melody */
  public playGameOver(): void {
    const ctx = this.getCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = [349.23, 329.63, 311.13, 261.63];
    notes.forEach((f, i) => {
      const t = now + i * 0.16;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(750, t);
      osc.frequency.setValueAtTime(f, t);
      if (i === 3) {
        osc.frequency.linearRampToValueAtTime(f * 0.88, t + 0.42);
      }
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.1, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, t + (i === 3 ? 0.46 : 0.18));
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.5);
    });
  }

  /** Crisp wooden "Knock-Knock!" desk tap to wake sleeping coworkers */
  public playDeskKnock(): void {
    const ctx = this.getCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    [0, 0.105].forEach((offset, i) => {
      const t = now + offset;
      // Hollow wood resonance thump
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      const base = i === 0 ? 195 : 225;
      osc.frequency.setValueAtTime(base * 1.8, t);
      osc.frequency.exponentialRampToValueAtTime(base * 0.58, t + 0.055);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.28, t + 0.004);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.08);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.09);

      // Dry wood click transient
      if (this.noiseBuffer) {
        const src = ctx.createBufferSource();
        src.buffer = this.noiseBuffer;
        const filter = ctx.createBiquadFilter();
        filter.type = 'bandpass';
        filter.Q.setValueAtTime(3.2, t);
        filter.frequency.setValueAtTime(i === 0 ? 950 : 1180, t);
        const nGain = ctx.createGain();
        nGain.gain.setValueAtTime(0.001, t);
        nGain.gain.linearRampToValueAtTime(0.24, t + 0.003);
        nGain.gain.exponentialRampToValueAtTime(0.001, t + 0.04);
        src.connect(filter);
        filter.connect(nGain);
        nGain.connect(ctx.destination);
        src.start(t);
        src.stop(t + 0.05);
      }
    });
  }

  /** Realistic cartoon hot tea pouring + bubbling kettle stream + mug clink */
  public playTeaPour(): void {
    const ctx = this.getCtx();
    if (!ctx) return;
    const now = ctx.currentTime;

    if (this.noiseBuffer) {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      src.loop = true;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.Q.setValueAtTime(4.8, now);
      // Rising pitch mimics a cup filling up!
      filter.frequency.setValueAtTime(580, now);
      filter.frequency.exponentialRampToValueAtTime(1780, now + 0.65);

      const nGain = ctx.createGain();
      nGain.gain.setValueAtTime(0.001, now);
      nGain.gain.linearRampToValueAtTime(0.18, now + 0.08);
      nGain.gain.setValueAtTime(0.16, now + 0.5);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.72);

      src.connect(filter);
      filter.connect(nGain);
      nGain.connect(ctx.destination);
      src.start(now);
      src.stop(now + 0.75);
    }

    // Little bubbling droplets during pour
    [0.12, 0.26, 0.42, 0.56].forEach((offset, idx) => {
      const t = now + offset;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      const f = 460 + idx * 145;
      osc.frequency.setValueAtTime(f, t);
      osc.frequency.exponentialRampToValueAtTime(f * 1.45, t + 0.045);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.055, t + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.055);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.06);
    });
  }

  /** Ceramic mug clink + triumphant bright chime when Tea Boost is ready */
  public playTeaReady(): void {
    const ctx = this.getCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = [659.25, 880, 1174.66, 1318.51];
    notes.forEach((f, i) => {
      const t = now + i * 0.048;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.11, t + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.25);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.27);
    });
  }

  /** Upbeat encouraging chime when player cheers a coworker at/heading to Tea Corner */
  public playCheer(): void {
    const ctx = this.getCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = [523.25, 783.99, 1046.5];
    notes.forEach((f, i) => {
      const t = now + i * 0.04;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, t);
      osc.frequency.exponentialRampToValueAtTime(f * 1.06, t + 0.12);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.11, t + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.18);
    });
  }

  /** Urgent short alert ping when an Account Lock or Suspension pops up */
  public playAlertPop(): void {
    const ctx = this.getCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    [0, 0.09].forEach((offset, i) => {
      const t = now + offset;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'square';
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(1200, t);
      osc.frequency.setValueAtTime(i === 0 ? 520 : 390, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.065, t + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.085);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.095);
    });
  }

  /** Crisp unlock click + positive shimmer when player fixes a locked account */
  public playAlertFixed(): void {
    const ctx = this.getCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    [493.88, 739.99, 987.77].forEach((f, i) => {
      const t = now + i * 0.045;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.12, t + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.24);
    });
  }

  /** Funny double-buzz alarm + comical descending horn when caught secretly napping (200 Tk fine!) */
  public playFineAlarm(): void {
    const ctx = this.getCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    [0, 0.14, 0.28].forEach((offset, i) => {
      const t = now + offset;
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      const base = i === 2 ? 320 : i % 2 === 0 ? 780 : 540;
      osc.frequency.setValueAtTime(base, t);
      osc.frequency.exponentialRampToValueAtTime(i === 2 ? 170 : base * 0.86, t + 0.13);
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(1700, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.16, t + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, t + (i === 2 ? 0.34 : 0.12));
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + (i === 2 ? 0.36 : 0.14));
    });
  }

  /** Soft Facebook Messenger two-note notification pop when a new Marketplace task appears */
  public playTaskPop(): void {
    const ctx = this.getCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    [660, 990].forEach((f, i) => {
      const t = now + i * 0.055;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.085, t + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.16);
    });
  }

  /** Heavy door-open click + urgent 2-tone siren when CEO/Boss enters ("বস আসছে!") */
  public playBossAlert(): void {
    const ctx = this.getCtx();
    if (!ctx) return;
    const now = ctx.currentTime;

    // 1. Door-open thud + metallic latch click
    const thud = ctx.createOscillator();
    const thudGain = ctx.createGain();
    thud.type = 'sine';
    thud.frequency.setValueAtTime(140, now);
    thud.frequency.exponentialRampToValueAtTime(42, now + 0.16);
    thudGain.gain.setValueAtTime(0.001, now);
    thudGain.gain.linearRampToValueAtTime(0.24, now + 0.01);
    thudGain.gain.exponentialRampToValueAtTime(0.001, now + 0.19);
    thud.connect(thudGain);
    thudGain.connect(ctx.destination);
    thud.start(now);
    thud.stop(now + 0.2);

    // 2. Dramatic double warning siren sweep
    [0.16, 0.54].forEach((offset) => {
      const t = now + offset;
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(420, t);
      osc.frequency.linearRampToValueAtTime(760, t + 0.16);
      osc.frequency.linearRampToValueAtTime(400, t + 0.34);
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(1500, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.11, t + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.35);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.36);
    });
  }

  /** Heavy CEO scold brass buzzer (-500 Taka bonus penalty!) */
  public playBossScold(): void {
    const ctx = this.getCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    [0, 0.18, 0.36].forEach((offset, i) => {
      const t = now + offset;
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      const f = i === 0 ? 220 : i === 1 ? 185 : 138.59;
      osc.frequency.setValueAtTime(f, t);
      osc.frequency.exponentialRampToValueAtTime(f * 0.88, t + (i === 2 ? 0.36 : 0.15));
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(980, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.18, t + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, t + (i === 2 ? 0.38 : 0.16));
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + (i === 2 ? 0.4 : 0.17));
    });
  }

  /** Warm office doorbell ding-dong when 3:00 AM Kacchi Biryani Delivery Guy arrives */
  public playDeliveryBell(): void {
    const ctx = this.getCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = [783.99, 659.25, 783.99, 1046.5];
    const times = [0, 0.22, 0.5, 0.66];
    notes.forEach((f, i) => {
      const t = now + times[i];
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.14, t + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.001, t + (i === 1 || i === 3 ? 0.42 : 0.22));
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.45);
    });
  }

  /** Joyful feast celebration chord when receiving the Biryani & Singara boxes */
  public playBiryaniFeast(): void {
    const ctx = this.getCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
    notes.forEach((f, i) => {
      const t = now + i * 0.055;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.13, t + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.45);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.48);
    });
  }

  private syncLofiGain(): void {
    if (!this.ctx || !this.lofiMasterGain) return;
    const target = this.lofiEnabled && !this.muted ? 0.26 : 0.0001;
    const now = this.ctx.currentTime;
    this.lofiMasterGain.gain.cancelScheduledValues(now);
    this.lofiMasterGain.gain.setTargetAtTime(target, now, 0.08);
  }

  private startLofiLoop(): void {
    if (!this.ctx || this.lofiTimer !== null) return;
    const ctx = this.ctx;

    if (!this.lofiMasterGain) {
      const master = ctx.createGain();
      master.gain.setValueAtTime(this.muted ? 0.0001 : 0.26, ctx.currentTime);
      master.connect(ctx.destination);
      this.lofiMasterGain = master;
    }
    this.syncLofiGain();

    // Soft vinyl crackle & distant night rain texture
    if (!this.lofiVinylSource) {
      const sr = ctx.sampleRate;
      const len = Math.floor(sr * 2.4);
      const buf = ctx.createBuffer(1, len, sr);
      const ch = buf.getChannelData(0);
      let prev = 0;
      for (let i = 0; i < len; i++) {
        const w = (Math.random() * 2 - 1) * 0.08;
        prev = prev * 0.92 + w * 0.08;
        const pop = Math.random() < 0.00055 ? (Math.random() * 2 - 1) * 0.28 : 0;
        ch[i] = prev + pop;
      }
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      const hp = ctx.createBiquadFilter();
      hp.type = 'bandpass';
      hp.frequency.setValueAtTime(1400, ctx.currentTime);
      hp.Q.setValueAtTime(0.7, ctx.currentTime);
      const vg = ctx.createGain();
      vg.gain.setValueAtTime(0.14, ctx.currentTime);
      src.connect(hp);
      hp.connect(vg);
      vg.connect(this.lofiMasterGain);
      src.start();
      this.lofiVinylSource = src;
    }

    this.lofiStep = 0;
    this.lofiNextTime = ctx.currentTime + 0.06;

    // 74 BPM -> 16th-note step duration ≈ 0.2027s
    const stepDur = 60 / 74 / 4;

    const scheduleStep = (step: number, t: number) => {
      if (!this.ctx || !this.lofiMasterGain || this.muted || !this.lofiEnabled) return;
      const c = this.ctx;
      const out = this.lofiMasterGain;
      const bar = Math.floor(step / 16) % LOFI_CHORDS.length;
      const beatStep = step % 16;
      // Gentle lo-fi swing on odd 16th notes
      const swing = beatStep % 2 === 1 ? 0.018 : 0;
      const st = t + swing;

      // 1. Warm Rhodes jazz chord on downbeat of each bar (and soft ghost on step 10)
      if (beatStep === 0 || beatStep === 10) {
        const chord = LOFI_CHORDS[bar];
        const dur = beatStep === 0 ? stepDur * 10.5 : stepDur * 5.6;
        const vol = beatStep === 0 ? 0.055 : 0.028;
        const lpf = c.createBiquadFilter();
        lpf.type = 'lowpass';
        lpf.frequency.setValueAtTime(860 + (bar % 2) * 140, st);
        lpf.Q.setValueAtTime(0.8, st);
        lpf.connect(out);

        chord.forEach((freq, idx) => {
          const osc = c.createOscillator();
          const g = c.createGain();
          osc.type = idx % 2 === 0 ? 'triangle' : 'sine';
          // Subtle warm lo-fi tape detune
          const detune = (Math.sin(step * 0.4 + idx * 1.7) * 5.5);
          osc.frequency.setValueAtTime(freq, st);
          osc.detune.setValueAtTime(detune, st);
          g.gain.setValueAtTime(0.0008, st + idx * 0.014);
          g.gain.linearRampToValueAtTime(vol, st + idx * 0.014 + 0.06);
          g.gain.exponentialRampToValueAtTime(0.0008, st + dur);
          osc.connect(g);
          g.connect(lpf);
          osc.start(st + idx * 0.014);
          osc.stop(st + dur + 0.04);
        });
      }

      // 2. Mellow sub-bass root on beat 0 & syncopated step 10
      if (beatStep === 0 || beatStep === 10) {
        const bf = LOFI_BASS[bar];
        const osc = c.createOscillator();
        const g = c.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(bf, st);
        g.gain.setValueAtTime(0.001, st);
        g.gain.linearRampToValueAtTime(beatStep === 0 ? 0.19 : 0.11, st + 0.03);
        g.gain.exponentialRampToValueAtTime(0.001, st + stepDur * (beatStep === 0 ? 8 : 5));
        osc.connect(g);
        g.connect(out);
        osc.start(st);
        osc.stop(st + stepDur * 8.5);
      }

      // 3. Soft dusty boom-bap kick (steps 0, 7, 10)
      if (beatStep === 0 || beatStep === 10 || (beatStep === 7 && bar % 2 === 1)) {
        const k = c.createOscillator();
        const kg = c.createGain();
        k.type = 'sine';
        k.frequency.setValueAtTime(112, st);
        k.frequency.exponentialRampToValueAtTime(42, st + 0.12);
        kg.gain.setValueAtTime(0.001, st);
        kg.gain.linearRampToValueAtTime(beatStep === 0 ? 0.24 : 0.15, st + 0.008);
        kg.gain.exponentialRampToValueAtTime(0.001, st + 0.19);
        k.connect(kg);
        kg.connect(out);
        k.start(st);
        k.stop(st + 0.21);
      }

      // 4. Muted papery snare / rimshot on 2 & 4 (steps 4, 12)
      if ((beatStep === 4 || beatStep === 12) && this.noiseBuffer) {
        const src = c.createBufferSource();
        src.buffer = this.noiseBuffer;
        const bp = c.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(1150, st);
        bp.Q.setValueAtTime(1.1, st);
        const sg = c.createGain();
        sg.gain.setValueAtTime(0.001, st);
        sg.gain.linearRampToValueAtTime(0.11, st + 0.005);
        sg.gain.exponentialRampToValueAtTime(0.001, st + 0.11);
        src.connect(bp);
        bp.connect(sg);
        sg.connect(out);
        src.start(st);
        src.stop(st + 0.13);
      }

      // 5. Swung soft hi-hats on 8th notes
      if (beatStep % 2 === 0 && this.noiseBuffer) {
        const src = c.createBufferSource();
        src.buffer = this.noiseBuffer;
        const hp = c.createBiquadFilter();
        hp.type = 'highpass';
        hp.frequency.setValueAtTime(5200, st);
        const hg = c.createGain();
        const vel = beatStep % 4 === 0 ? 0.026 : 0.015;
        hg.gain.setValueAtTime(0.0005, st);
        hg.gain.linearRampToValueAtTime(vel, st + 0.003);
        hg.gain.exponentialRampToValueAtTime(0.0005, st + 0.045);
        src.connect(hp);
        hp.connect(hg);
        hg.connect(out);
        src.start(st);
        src.stop(st + 0.055);
      }

      // 6. Sparse dreamy pentatonic bell note for cozy late-night Dhaka vibe
      if ((beatStep === 3 || beatStep === 9 || beatStep === 14) && ((step * 7 + bar * 3) % 5 === 0)) {
        const nf = LOFI_MELODY_SCALE[(step + bar * 2) % LOFI_MELODY_SCALE.length];
        const osc = c.createOscillator();
        const mg = c.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(nf, st);
        mg.gain.setValueAtTime(0.0005, st);
        mg.gain.linearRampToValueAtTime(0.032, st + 0.025);
        mg.gain.exponentialRampToValueAtTime(0.0005, st + 0.65);
        osc.connect(mg);
        mg.connect(out);
        osc.start(st);
        osc.stop(st + 0.68);
      }
    };

    this.lofiTimer = window.setInterval(() => {
      if (!this.ctx || this.ctx.state !== 'running') return;
      const horizon = this.ctx.currentTime + 0.16;
      if (this.lofiNextTime < this.ctx.currentTime - 0.5) {
        this.lofiNextTime = this.ctx.currentTime + 0.04;
      }
      while (this.lofiNextTime < horizon) {
        scheduleStep(this.lofiStep, this.lofiNextTime);
        this.lofiStep = (this.lofiStep + 1) % 64;
        this.lofiNextTime += stepDur;
      }
    }, 65);
  }

  private stopLofiLoop(): void {
    if (this.lofiTimer !== null) {
      window.clearInterval(this.lofiTimer);
      this.lofiTimer = null;
    }
    if (this.lofiVinylSource) {
      try {
        this.lofiVinylSource.stop();
        this.lofiVinylSource.disconnect();
      } catch {
        // ignore
      }
      this.lofiVinylSource = null;
    }
    this.syncLofiGain();
  }

  public dispose(): void {
    this.stopLofiLoop();
    if (this.lofiMasterGain) {
      try {
        this.lofiMasterGain.disconnect();
      } catch {
        // ignore
      }
      this.lofiMasterGain = null;
    }
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}
