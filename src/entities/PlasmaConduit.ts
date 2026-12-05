import { PX_PER_MM } from '../physics/Measurement.ts';
import { lerp, roundToDecimals } from '../utils/math.ts';

export type ConduitVariant =
  | 'standard'
  | 'armored'
  | 'harmonic'
  | 'cryo'
  | 'core'
  | 'relay';

export type ConduitState =
  | 'INCOMING'
  | 'ACTIVE'
  | 'CALIBRATED'
  | 'OVERLOADED'
  | 'LEAKING';

export type ConduitPolarity = 'POSITIVE' | 'NEGATIVE';

export interface ConduitConfig {
  id: string;
  variant: ConduitVariant;
  x: number;
  y: number;
  spawnX?: number;
  spawnY?: number;
  baseDiameterMm: number;
  toleranceMm: number;
  polarity?: ConduitPolarity;
  harmonicAmplitudeMm?: number;
  harmonicFrequencyHz?: number;
  harmonicPhase?: number;
}

export class PlasmaConduit {
  readonly id: string;
  readonly variant: ConduitVariant;
  x: number;
  y: number;
  readonly targetX: number;
  readonly targetY: number;
  readonly spawnX: number;
  readonly spawnY: number;
  readonly baseDiameterMm: number;
  readonly toleranceMm: number;
  readonly polarity?: ConduitPolarity;
  readonly harmonicAmplitudeMm: number;
  readonly harmonicFrequencyHz: number;
  readonly harmonicPhase: number;

  state: ConduitState = 'INCOMING';
  private elapsed = 0;

  constructor(config: ConduitConfig) {
    this.id = config.id;
    this.variant = config.variant;
    this.targetX = config.x;
    this.targetY = config.y;
    this.spawnX = config.spawnX ?? config.x;
    this.spawnY = config.spawnY ?? config.y;
    this.x = this.spawnX;
    this.y = this.spawnY;
    this.baseDiameterMm = config.baseDiameterMm;
    this.toleranceMm = config.toleranceMm;
    this.polarity = config.polarity;
    this.harmonicAmplitudeMm = config.harmonicAmplitudeMm ?? 0;
    this.harmonicFrequencyHz = config.harmonicFrequencyHz ?? 0;
    this.harmonicPhase = config.harmonicPhase ?? 0;

    if (this.x === this.targetX && this.y === this.targetY) {
      this.state = 'ACTIVE';
    }
  }

  reset(): void {
    this.elapsed = 0;
    this.x = this.spawnX;
    this.y = this.spawnY;
    this.state = this.x === this.targetX && this.y === this.targetY ? 'ACTIVE' : 'INCOMING';
  }

  get currentDiameterMm(): number {
    if (this.harmonicAmplitudeMm === 0 || this.harmonicFrequencyHz === 0) {
      return this.baseDiameterMm;
    }
    const delta =
      this.harmonicAmplitudeMm *
      Math.sin(2 * Math.PI * this.harmonicFrequencyHz * this.elapsed + this.harmonicPhase);
    return roundToDecimals(this.baseDiameterMm + delta, 3);
  }

  get radiusPx(): number {
    return (this.currentDiameterMm * PX_PER_MM) / 2;
  }

  update(dt: number): void {
    this.elapsed += dt;

    if (this.state === 'INCOMING') {
      const t = 1 - Math.exp(-6 * dt);
      this.x = lerp(this.x, this.targetX, t);
      this.y = lerp(this.y, this.targetY, t);
      if (Math.hypot(this.x - this.targetX, this.y - this.targetY) < 1.5) {
        this.x = this.targetX;
        this.y = this.targetY;
        this.state = 'ACTIVE';
      }
    }
  }

  render(
    ctx: CanvasRenderingContext2D,
    spriteMap: Partial<Record<ConduitVariant, HTMLImageElement>>,
    toleranceRingImg?: HTMLImageElement,
    leakImg?: HTMLImageElement,
    overloadImg?: HTMLImageElement
  ): void {
    const r = this.radiusPx;
    const size = r * 2;

    ctx.save();

    // Tolerance ring around active conduit
    if (this.state === 'ACTIVE' && toleranceRingImg && toleranceRingImg.naturalWidth > 0) {
      const ringSize = size * 1.45;
      ctx.globalAlpha = 0.75;
      ctx.drawImage(toleranceRingImg, this.x - ringSize / 2, this.y - ringSize / 2, ringSize, ringSize);
      ctx.globalAlpha = 1;
    }

    // Component Sprite
    const img = spriteMap[this.variant];
    if (img && img.naturalWidth > 0) {
      ctx.drawImage(img, this.x - r, this.y - r, size, size);
    } else {
      ctx.fillStyle = this.state === 'CALIBRATED' ? '#10B981' : '#00E5FF';
      ctx.beginPath();
      ctx.arc(this.x, this.y, r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Polarity Halo & Symbol Badge (never color alone)
    if (this.polarity) {
      const isPos = this.polarity === 'POSITIVE';
      const polColor = isPos ? '#00E5FF' : '#C084FC';
      const polSymbol = isPos ? '+' : '−';
      const polTag = isPos ? 'POS (+)' : 'NEG (-)';
      const pulse = 0.5 + 0.5 * Math.sin(this.elapsed * (isPos ? 5 : 3.5));

      ctx.strokeStyle = polColor;
      ctx.lineWidth = 2.5;
      ctx.globalAlpha = 0.45 + pulse * 0.45;
      ctx.beginPath();
      ctx.arc(this.x, this.y, r + 9, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;

      // Top polarity badge
      const badgeW = 68;
      const badgeH = 20;
      const badgeX = this.x - badgeW / 2;
      const badgeY = this.y - r - 30;
      ctx.fillStyle = 'rgba(11, 16, 23, 0.94)';
      ctx.strokeStyle = polColor;
      ctx.lineWidth = 1.5;
      ctx.fillRect(badgeX, badgeY, badgeW, badgeH);
      ctx.strokeRect(badgeX, badgeY, badgeW, badgeH);

      ctx.fillStyle = polColor;
      ctx.font = '700 11px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(polTag, this.x, badgeY + badgeH / 2);

      // Center symbol overlay
      ctx.fillStyle = '#0B1017';
      ctx.beginPath();
      ctx.arc(this.x, this.y, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = polColor;
      ctx.font = '800 18px "JetBrains Mono", monospace';
      ctx.fillText(polSymbol, this.x, this.y + 1);
    }

    // State overlays
    if (this.state === 'LEAKING' && leakImg && leakImg.naturalWidth > 0) {
      const fxSize = size * 1.6;
      ctx.drawImage(leakImg, this.x - fxSize / 2, this.y - fxSize / 2, fxSize, fxSize);
    } else if (this.state === 'OVERLOADED' && overloadImg && overloadImg.naturalWidth > 0) {
      const fxSize = size * 1.6;
      ctx.drawImage(overloadImg, this.x - fxSize / 2, this.y - fxSize / 2, fxSize, fxSize);
    } else if (this.state === 'CALIBRATED') {
      ctx.strokeStyle = '#10B981';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(this.x, this.y, r + 6, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Diameter label below conduit with solid pill backdrop (prevents crosshair overlap)
    const labelText = `Ø ${this.currentDiameterMm.toFixed(2)} mm (±${this.toleranceMm.toFixed(2)})`;
    ctx.font = '600 12px "JetBrains Mono", monospace';
    const textWidth = ctx.measureText(labelText).width;
    const pillW = textWidth + 16;
    const pillH = 20;
    const pillX = this.x - pillW / 2;
    const pillY = this.y + r + 10;

    ctx.fillStyle = 'rgba(11, 16, 23, 0.92)';
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 1;
    ctx.fillRect(pillX, pillY, pillW, pillH);
    ctx.strokeRect(pillX, pillY, pillW, pillH);

    ctx.fillStyle = '#CBD5E1';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(labelText, this.x, pillY + pillH / 2);

    ctx.restore();
  }
}
