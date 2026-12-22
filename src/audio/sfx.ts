class CanopySoundEngine {
  private ctx: AudioContext | null = null;
  public muted = false;

  private ensureContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private playTone(
    freq: number,
    duration: number,
    type: OscillatorType = 'triangle',
    gainPeak = 0.08,
    freqEnd?: number,
    delay = 0,
  ) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (freqEnd !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), now + duration);
    }
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(gainPeak, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.03);
  }

  place() {
    this.playTone(340, 0.075, 'triangle', 0.09, 510);
  }

  connect() {
    this.playTone(520, 0.07, 'sine', 0.08, 780);
    this.playTone(780, 0.06, 'sine', 0.05, 960, 0.04);
  }

  tune(index: number) {
    const pitch = [329.63, 440, 587.33, 783.99][index];
    this.playTone(pitch, .13, 'sine', .085, pitch * 1.035);
    this.playTone(pitch * 2, .085, 'sine', .026);
  }

  giggle() {
    this.playTone(630, .12, 'sine', .08, 890);
    this.playTone(840, .14, 'sine', .07, 1070, .12);
    this.playTone(745, .17, 'triangle', .055, 930, .26);
  }

  click() {
    this.playTone(560, 0.04, 'triangle', 0.05, 480);
  }

  remove() {
    this.playTone(290, 0.08, 'triangle', 0.07, 160);
  }

  step() {
    this.playTone(260, 0.035, 'triangle', 0.04, 190);
  }

  turn() {
    this.playTone(410, 0.05, 'sine', 0.045, 520);
  }

  munch() {
    this.playTone(520, 0.06, 'triangle', 0.1, 760);
    this.playTone(784, 0.1, 'sine', 0.09, 1046, 0.055);
  }

  berry() {
    this.playTone(659.25, 0.09, 'sine', 0.09, 880);
    this.playTone(987.77, 0.16, 'triangle', 0.08, 1318.5, 0.07);
  }

  dew() {
    this.playTone(1568, .11, 'sine', .07, 1175);
    this.playTone(1175, .22, 'sine', .068, 784, .08);
  }

  freeze() {
    this.playTone(392, 0.09, 'sine', 0.045, 330);
  }

  bonk() {
    this.playTone(170, 0.09, 'triangle', 0.09, 95);
  }

  snap() {
    this.playTone(460, 0.05, 'sawtooth', 0.08, 160);
    this.playTone(310, 0.24, 'triangle', 0.08, 110, 0.06);
  }

  hawk() {
    this.playTone(980, 0.15, 'sawtooth', 0.065, 540);
    this.playTone(740, 0.2, 'sawtooth', 0.055, 320, 0.11);
  }

  win() {
    const notes = [523.25, 659.25, 783.99, 987.77, 1046.5];
    notes.forEach((n, idx) => {
      this.playTone(n, 0.22, 'triangle', 0.095, n * 1.005, idx * 0.075);
    });
  }

  unlock() {
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5, 1567.98];
    notes.forEach((n, idx) => {
      this.playTone(n, 0.26, 'sine', 0.09, n * 1.006, idx * 0.07);
    });
  }
}

export const sfx = new CanopySoundEngine();
