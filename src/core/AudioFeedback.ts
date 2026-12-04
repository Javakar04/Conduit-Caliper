export class AudioFeedback {
  private ctx: AudioContext | null = null;
  muted = false;

  private ensureContext(): AudioContext | null {
    if (this.muted) return null;
    if (typeof window === 'undefined') return null;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    if (!this.ctx) {
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  private playTone(
    freq: number,
    durationSec: number,
    type: OscillatorType = 'sine',
    gainPeak = 0.08,
    endFreq?: number,
    delaySec = 0
  ): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime + delaySec;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + durationSec);
    }

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(gainPeak, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + durationSec + 0.02);
  }

  playVernierTick(isFine: boolean): void {
    this.playTone(isFine ? 1480 : 920, 0.035, 'triangle', 0.045);
  }

  playCalibratePass(stars: number): void {
    this.playTone(523.25, 0.12, 'sine', 0.09, undefined, 0);
    this.playTone(659.25, 0.14, 'sine', 0.09, undefined, 0.08);
    if (stars >= 2) {
      this.playTone(783.99, 0.18, 'sine', 0.1, undefined, 0.16);
    }
    if (stars === 3) {
      this.playTone(1046.5, 0.24, 'triangle', 0.1, undefined, 0.24);
    }
  }

  playPlasmaLeak(): void {
    this.playTone(420, 0.26, 'sawtooth', 0.06, 140);
  }

  playArcCrush(): void {
    this.playTone(160, 0.22, 'square', 0.08, 70);
    this.playTone(230, 0.18, 'sawtooth', 0.06, 95, 0.05);
  }

  playLevelComplete(): void {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => {
      this.playTone(n, 0.22, 'triangle', 0.09, undefined, idx * 0.1);
    });
  }
}
