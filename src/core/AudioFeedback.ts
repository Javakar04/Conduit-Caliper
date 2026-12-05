import type { GameSettings } from './SettingsManager.ts';

export class AudioFeedback {
  private ctx: AudioContext | null = null;
  private musicOsc: OscillatorNode | null = null;
  private musicGain: GainNode | null = null;

  muted = false;
  masterVolume = 0.8;
  sfxVolume = 0.85;
  musicVolume = 0.4;

  applySettings(settings: GameSettings): void {
    this.muted = settings.muted;
    this.masterVolume = settings.masterVolume;
    this.sfxVolume = settings.sfxVolume;
    this.musicVolume = settings.musicVolume;
    this.syncMusicGain();
  }

  private getEffectiveSfxGain(baseGain: number): number {
    if (this.muted) return 0;
    return Math.max(0.0001, baseGain * this.masterVolume * this.sfxVolume);
  }

  private getEffectiveMusicGain(): number {
    if (this.muted) return 0;
    return Math.max(0.0001, 0.025 * this.masterVolume * this.musicVolume);
  }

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

  private syncMusicGain(): void {
    if (this.musicGain && this.ctx) {
      this.musicGain.gain.setTargetAtTime(
        this.getEffectiveMusicGain(),
        this.ctx.currentTime,
        0.05
      );
    }
  }

  startAmbientHum(): void {
    const ctx = this.ensureContext();
    if (!ctx || this.musicOsc) return;
    try {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(55, ctx.currentTime);
      gain.gain.setValueAtTime(this.getEffectiveMusicGain(), ctx.currentTime);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      this.musicOsc = osc;
      this.musicGain = gain;
    } catch {
      // Ignore if AudioContext cannot start yet
    }
  }

  stopAmbientHum(): void {
    if (this.musicOsc) {
      try {
        this.musicOsc.stop();
        this.musicOsc.disconnect();
      } catch {
        // Ignore already stopped
      }
      this.musicOsc = null;
    }
    if (this.musicGain) {
      this.musicGain.disconnect();
      this.musicGain = null;
    }
  }

  destroy(): void {
    this.stopAmbientHum();
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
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

    const scaledGain = this.getEffectiveSfxGain(gainPeak);
    if (scaledGain <= 0.0001) return;

    const now = ctx.currentTime + delaySec;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + durationSec);
    }

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(scaledGain, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + durationSec + 0.02);
  }

  playMenuClick(): void {
    this.playTone(740, 0.05, 'sine', 0.05, 920);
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

  playRelayActivate(isPositive: boolean): void {
    const base = isPositive ? 660 : 440;
    this.playTone(base, 0.14, 'triangle', 0.08, base * 1.25);
  }

  playAssemblyLock(): void {
    this.playTone(320, 0.08, 'square', 0.06, 640);
  }

  playPlasmaLeak(): void {
    this.playTone(420, 0.26, 'sawtooth', 0.06, 140);
  }

  playArcCrush(): void {
    this.playTone(160, 0.22, 'square', 0.08, 70);
    this.playTone(230, 0.18, 'sawtooth', 0.06, 95, 0.05);
  }

  playSurgeWarning(): void {
    this.playTone(680, 0.09, 'sine', 0.05, 880);
  }

  playSurgeActive(): void {
    this.playTone(130, 0.28, 'sawtooth', 0.06, 90);
    this.playTone(260, 0.2, 'square', 0.04, 180, 0.03);
  }

  playLevelComplete(): void {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => {
      this.playTone(n, 0.22, 'triangle', 0.09, undefined, idx * 0.1);
    });
  }
}
