class SoundEffects {
  private ctx: AudioContext | null = null;
  public muted = false;

  private ensureContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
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
    osc.stop(now + duration + 0.02);
  }

  place() {
    this.playTone(320, 0.07, 'triangle', 0.09, 440);
  }

  connect() {
    this.playTone(480, 0.06, 'sine', 0.08, 720);
  }

  click() {
    this.playTone(540, 0.04, 'triangle', 0.05, 480);
  }

  remove() {
    this.playTone(260, 0.08, 'triangle', 0.07, 150);
  }

  step() {
    this.playTone(380, 0.035, 'sine', 0.035, 420);
  }

  fail() {
    this.playTone(220, 0.16, 'sawtooth', 0.07, 110);
    this.playTone(165, 0.22, 'sawtooth', 0.06, 90, 0.12);
  }

  trainTick(progress: number) {
    this.playTone(300 + progress * 380, 0.045, 'sine', 0.04);
  }

  win() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => {
      this.playTone(n, 0.18, 'triangle', 0.09, n * 1.005, idx * 0.085);
    });
  }
}

export const sfx = new SoundEffects();
