// Procedural Web Audio API sound effects & ambient billiard lounge music

class BilliardAudioEngine {
  private ctx: AudioContext | null = null;
  private sfxGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private limiter: DynamicsCompressorNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private sfxEnabled = true;
  private musicEnabled = false;
  private sfxVolume = 0.8;
  private musicVolume = 0.35;
  private musicTimer: number | null = null;
  private chordStep = 0;
  private backgrounded = false;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();

      // Master limiter: dozens of overlapping break-shot impacts + music used to
      // sum past 0 dBFS and clip into crackle/noise. Compress before destination.
      const limiter = this.ctx.createDynamicsCompressor();
      limiter.threshold.value = -10;
      limiter.knee.value = 10;
      limiter.ratio.value = 12;
      limiter.attack.value = 0.002;
      limiter.release.value = 0.16;
      limiter.connect(this.ctx.destination);
      this.limiter = limiter;

      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.value = this.sfxEnabled ? this.sfxVolume : 0;
      this.sfxGain.connect(limiter);

      this.musicGain = this.ctx.createGain();
      this.musicGain.gain.value = this.musicEnabled ? this.musicVolume : 0;
      this.musicGain.connect(limiter);

      // Pre-build 0.5s white noise buffer for felt/leather transients
      const len = Math.floor(this.ctx.sampleRate * 0.5);
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      this.noiseBuffer = buf;
    }
    if (this.ctx.state === 'suspended' && !this.backgrounded) {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  unlock(): void {
    this.ensureContext();
  }

  /**
   * Called from document visibility / pagehide handlers: suspends the whole audio
   * graph (music + pending notes) while the app is in the background, and resumes
   * the music loop when it comes back to the foreground.
   */
  setBackgrounded(hidden: boolean): void {
    if (this.backgrounded === hidden) return;
    this.backgrounded = hidden;
    const ctx = this.ctx;
    if (!ctx) return;
    if (hidden) {
      this.stopMusicLoop();
      ctx.suspend().catch(() => {});
    } else {
      ctx
        .resume()
        .then(() => {
          if (this.musicEnabled) this.startMusicLoop();
        })
        .catch(() => {});
    }
  }

  configure(opts: {
    sfxEnabled?: boolean;
    musicEnabled?: boolean;
    sfxVolume?: number;
    musicVolume?: number;
  }): void {
    if (opts.sfxEnabled !== undefined) this.sfxEnabled = opts.sfxEnabled;
    if (opts.musicEnabled !== undefined) this.musicEnabled = opts.musicEnabled;
    if (opts.sfxVolume !== undefined) this.sfxVolume = opts.sfxVolume;
    if (opts.musicVolume !== undefined) this.musicVolume = opts.musicVolume;

    if (this.ctx && this.sfxGain) {
      this.sfxGain.gain.setTargetAtTime(
        this.sfxEnabled ? this.sfxVolume : 0,
        this.ctx.currentTime,
        0.04
      );
    }
    if (this.ctx && this.musicGain) {
      this.musicGain.gain.setTargetAtTime(
        this.musicEnabled ? this.musicVolume : 0,
        this.ctx.currentTime,
        0.1
      );
    }
    if (this.musicEnabled) {
      this.startMusicLoop();
    } else {
      this.stopMusicLoop();
    }
  }

  playCueStrike(power: number): void {
    if (!this.sfxEnabled) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    const t = ctx.currentTime;

    // Crisp phenolic tip & cue wood resonance
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(220 + power * 140, t);
    osc.frequency.exponentialRampToValueAtTime(68, t + 0.08);
    gain.gain.setValueAtTime(0.28 + power * 0.42, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + 0.1);

    // Chalked leather transient
    if (this.noiseBuffer) {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1800 + power * 900;
      bp.Q.value = 2.2;
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(0.18 + power * 0.25, t);
      ng.gain.exponentialRampToValueAtTime(0.001, t + 0.035);
      src.connect(bp);
      bp.connect(ng);
      ng.connect(this.sfxGain);
      src.start(t);
      src.stop(t + 0.04);
    }
  }

  playBallHit(impulse: number): void {
    if (!this.sfxEnabled || impulse < 0.03) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    const t = ctx.currentTime;
    const vol = Math.min(0.85, 0.08 + impulse * 0.72);

    // Phenolic resin clack: two closely spaced high partials
    const pitchJitter = 0.96 + Math.random() * 0.08;
    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const g = ctx.createGain();
    osc1.type = 'sine';
    osc2.type = 'sine';
    osc1.frequency.setValueAtTime(2150 * pitchJitter, t);
    osc1.frequency.exponentialRampToValueAtTime(1180 * pitchJitter, t + 0.045);
    osc2.frequency.setValueAtTime(3420 * pitchJitter, t);
    osc2.frequency.exponentialRampToValueAtTime(1950 * pitchJitter, t + 0.035);

    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.052);
    osc1.connect(g);
    osc2.connect(g);
    g.connect(this.sfxGain);
    osc1.start(t);
    osc2.start(t);
    osc1.stop(t + 0.06);
    osc2.stop(t + 0.06);
  }

  playCushionHit(impulse: number): void {
    if (!this.sfxEnabled || impulse < 0.06) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(145, t);
    osc.frequency.exponentialRampToValueAtTime(52, t + 0.075);
    g.gain.setValueAtTime(Math.min(0.55, 0.08 + impulse * 0.45), t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.08);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + 0.09);
  }

  playPocketDrop(): void {
    if (!this.sfxEnabled) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    const t = ctx.currentTime;

    // Leather net rattle + wooden tray thump
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(190, t + 0.04);
    osc.frequency.exponentialRampToValueAtTime(72, t + 0.2);
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(0.35, t + 0.05);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + 0.24);

    if (this.noiseBuffer) {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 650;
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(0.24, t);
      ng.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
      src.connect(lp);
      lp.connect(ng);
      ng.connect(this.sfxGain);
      src.start(t);
      src.stop(t + 0.15);
    }
  }

  playFoul(): void {
    if (!this.sfxEnabled) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    const t = ctx.currentTime;
    [240, 185].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t + i * 0.11);
      g.gain.setValueAtTime(0.18, t + i * 0.11);
      g.gain.exponentialRampToValueAtTime(0.001, t + i * 0.11 + 0.14);
      osc.connect(g);
      g.connect(this.sfxGain!);
      osc.start(t + i * 0.11);
      osc.stop(t + i * 0.11 + 0.15);
    });
  }

  playVictory(): void {
    if (!this.sfxEnabled) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    const t = ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t + i * 0.09);
      g.gain.setValueAtTime(0.22, t + i * 0.09);
      g.gain.exponentialRampToValueAtTime(0.001, t + i * 0.09 + 0.45);
      osc.connect(g);
      g.connect(this.sfxGain!);
      osc.start(t + i * 0.09);
      osc.stop(t + i * 0.09 + 0.48);
    });
  }

  private startMusicLoop(): void {
    if (this.musicTimer !== null) return;
    if (this.backgrounded) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.musicGain) return;

    // Warm Jazz Club Rhodes progression: Cmaj9 -> A9sus4 -> Dm9 -> G13
    const chords = [
      [261.63, 329.63, 392.0, 493.88, 587.33],
      [220.0, 293.66, 329.63, 392.0, 493.88],
      [293.66, 349.23, 440.0, 523.25, 659.25],
      [196.0, 293.66, 349.23, 440.0, 493.88],
    ];

    const playChord = () => {
      if (!this.musicEnabled || !this.ctx || !this.musicGain || this.backgrounded) return;
      if (this.ctx.state === 'suspended') return;
      const chord = chords[this.chordStep % chords.length];
      this.chordStep++;
      const t = this.ctx.currentTime;

      chord.forEach((freq, idx) => {
        const osc = this.ctx!.createOscillator();
        const g = this.ctx!.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq * 0.5, t + idx * 0.045);
        g.gain.setValueAtTime(0.001, t + idx * 0.045);
        g.gain.linearRampToValueAtTime(0.065, t + idx * 0.045 + 0.16);
        g.gain.exponentialRampToValueAtTime(0.001, t + 2.75);
        osc.connect(g);
        g.connect(this.musicGain!);
        osc.start(t + idx * 0.045);
        osc.stop(t + 2.85);
      });
    };

    playChord();
    this.musicTimer = window.setInterval(playChord, 2800);
  }

  private stopMusicLoop(): void {
    if (this.musicTimer !== null) {
      clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }
}

export const audio = new BilliardAudioEngine();
