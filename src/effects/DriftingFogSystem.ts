import { clamp, roundToDecimals } from '../utils/math.ts';

export interface FogConfig {
  enabled: boolean;
  minDensity: number;
  maxDensity: number;
  cycleHz: number;
  driftSpeedPx: number;
}

interface FogBank {
  x: number;
  y: number;
  rx: number;
  ry: number;
  speedMul: number;
}

export class DriftingFogSystem {
  readonly enabled: boolean;
  readonly minDensity: number;
  readonly maxDensity: number;
  readonly cycleHz: number;
  readonly driftSpeedPx: number;

  private elapsed = 0;
  private banks: FogBank[] = [];

  constructor(config: FogConfig) {
    this.enabled = config.enabled;
    this.minDensity = clamp(config.minDensity, 0, 0.72);
    this.maxDensity = clamp(config.maxDensity, this.minDensity, 0.72);
    this.cycleHz = config.cycleHz;
    this.driftSpeedPx = config.driftSpeedPx;

    for (let i = 0; i < 8; i++) {
      this.banks.push({
        x: (i * 190) % 1360,
        y: 140 + ((i * 73) % 440),
        rx: 180 + (i % 3) * 65,
        ry: 95 + (i % 2) * 45,
        speedMul: 0.7 + (i % 4) * 0.22,
      });
    }
  }

  get currentDensity(): number {
    if (!this.enabled) return 0;
    const wave = 0.5 + 0.5 * Math.sin(2 * Math.PI * this.cycleHz * this.elapsed);
    return roundToDecimals(
      this.minDensity + (this.maxDensity - this.minDensity) * wave,
      3
    );
  }

  get visibilityPct(): number {
    return Math.round((1 - this.currentDensity) * 100);
  }

  reset(): void {
    this.elapsed = 0;
  }

  update(dt: number): void {
    if (!this.enabled) return;
    this.elapsed += dt;
    for (const b of this.banks) {
      b.x += this.driftSpeedPx * b.speedMul * dt;
      if (b.x - b.rx > 1320) {
        b.x = -b.rx;
      }
    }
  }

  render(ctx: CanvasRenderingContext2D): void {
    if (!this.enabled) return;
    const density = this.currentDensity;

    ctx.save();
    // Clip fog strictly to the chamber playfield (never obscuring top/bottom HUD)
    ctx.beginPath();
    ctx.rect(0, 78, 1280, 594);
    ctx.clip();

    // Base atmospheric veil
    ctx.fillStyle = `rgba(148, 163, 184, ${density * 0.24})`;
    ctx.fillRect(0, 78, 1280, 594);

    // Drifting fog banks
    for (const b of this.banks) {
      const grad = ctx.createRadialGradient(b.x, b.y, 12, b.x, b.y, b.rx);
      grad.addColorStop(0, `rgba(203, 213, 225, ${density * 0.48})`);
      grad.addColorStop(0.55, `rgba(148, 163, 184, ${density * 0.26})`);
      grad.addColorStop(1, 'rgba(148, 163, 184, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.ellipse(b.x, b.y, b.rx, b.ry, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }
}
