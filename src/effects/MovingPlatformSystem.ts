import { clamp } from '../utils/math.ts';

export type MovementPattern = 'LINEAR' | 'PULSE_STEP';

export interface MovingAssemblyConfig {
  enabled: boolean;
  minX: number;
  maxX: number;
  y: number;
  platformWidth: number;
  platformHeight: number;
  windowMinX: number;
  windowMaxX: number;
  baseSpeedPx: number;
}

export class MovingPlatformSystem {
  readonly enabled: boolean;
  readonly minX: number;
  readonly maxX: number;
  readonly y: number;
  readonly platformWidth: number;
  readonly platformHeight: number;
  readonly windowMinX: number;
  readonly windowMaxX: number;

  x: number;
  direction: 1 | -1 = 1;
  speedPx: number;
  pattern: MovementPattern = 'LINEAR';
  private elapsed = 0;

  constructor(config: MovingAssemblyConfig) {
    this.enabled = config.enabled;
    this.minX = config.minX;
    this.maxX = config.maxX;
    this.y = config.y;
    this.platformWidth = config.platformWidth;
    this.platformHeight = config.platformHeight;
    this.windowMinX = config.windowMinX;
    this.windowMaxX = config.windowMaxX;
    this.speedPx = config.baseSpeedPx;
    this.x = (config.minX + config.maxX) / 2;
  }

  configureStage(speedPx: number, pattern: MovementPattern = 'LINEAR'): void {
    this.speedPx = speedPx;
    this.pattern = pattern;
  }

  reset(baseSpeedPx?: number): void {
    this.x = (this.minX + this.maxX) / 2;
    this.direction = 1;
    this.elapsed = 0;
    if (baseSpeedPx !== undefined) {
      this.speedPx = baseSpeedPx;
    }
    this.pattern = 'LINEAR';
  }

  isInsideWindow(): boolean {
    if (!this.enabled) return true;
    return this.x >= this.windowMinX && this.x <= this.windowMaxX;
  }

  update(dt: number): void {
    if (!this.enabled || dt <= 0) return;
    this.elapsed += dt;

    const speedMultiplier =
      this.pattern === 'PULSE_STEP'
        ? 0.65 + 0.65 * Math.abs(Math.sin(this.elapsed * 2.2))
        : 1.0;

    this.x += this.direction * this.speedPx * speedMultiplier * dt;

    if (this.x >= this.maxX) {
      this.x = this.maxX - (this.x - this.maxX);
      this.x = clamp(this.x, this.minX, this.maxX);
      this.direction = -1;
    } else if (this.x <= this.minX) {
      this.x = this.minX + (this.minX - this.x);
      this.x = clamp(this.x, this.minX, this.maxX);
      this.direction = 1;
    }
  }

  render(ctx: CanvasRenderingContext2D): void {
    if (!this.enabled) return;
    ctx.save();

    // Mechanical Conveyor Rail Track
    const railY = this.y + 62;
    ctx.fillStyle = '#0E1724';
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 2;
    ctx.fillRect(this.minX - 60, railY, this.maxX - this.minX + 120, 26);
    ctx.strokeRect(this.minX - 60, railY, this.maxX - this.minX + 120, 26);

    // Rail Gear Notches
    ctx.strokeStyle = '#475569';
    ctx.lineWidth = 2;
    for (let rx = this.minX - 44; rx <= this.maxX + 44; rx += 24) {
      ctx.beginPath();
      ctx.moveTo(rx, railY + 4);
      ctx.lineTo(rx, railY + 22);
      ctx.stroke();
    }

    // Calibration Timing Window (Robotic Gantry Zone)
    const inWin = this.isInsideWindow();
    const winW = this.windowMaxX - this.windowMinX;
    ctx.fillStyle = inWin ? 'rgba(16, 185, 129, 0.14)' : 'rgba(245, 158, 11, 0.08)';
    ctx.strokeStyle = inWin ? '#10B981' : '#F59E0B';
    ctx.lineWidth = 2;
    ctx.setLineDash([8, 4]);
    ctx.fillRect(this.windowMinX, this.y - 110, winW, 210);
    ctx.strokeRect(this.windowMinX, this.y - 110, winW, 210);
    ctx.setLineDash([]);

    ctx.fillStyle = inWin ? '#10B981' : '#FBBF24';
    ctx.font = '700 11px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillText(
      inWin ? '● CALIBRATION WINDOW ACTIVE' : '○ WAIT FOR CALIBRATION WINDOW',
      (this.windowMinX + this.windowMaxX) / 2,
      this.y - 94
    );

    // Robotic Gantry Arms (Top)
    ctx.strokeStyle = '#64748B';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(this.windowMinX + 12, 120);
    ctx.lineTo(this.windowMinX + 12, this.y - 110);
    ctx.moveTo(this.windowMaxX - 12, 120);
    ctx.lineTo(this.windowMaxX - 12, this.y - 110);
    ctx.stroke();

    // Moving Assembly Platform Sled
    const sledX = this.x - this.platformWidth / 2;
    const sledY = railY - 12;
    ctx.fillStyle = '#1E293B';
    ctx.strokeStyle = inWin ? '#10B981' : '#00E5FF';
    ctx.lineWidth = 2.5;
    ctx.fillRect(sledX, sledY, this.platformWidth, this.platformHeight);
    ctx.strokeRect(sledX, sledY, this.platformWidth, this.platformHeight);

    // Direction Chevrons on Sled
    ctx.fillStyle = '#F59E0B';
    ctx.font = '700 12px "JetBrains Mono", monospace';
    ctx.fillText(this.direction === 1 ? '>>>' : '<<<', this.x, sledY + 15);

    ctx.restore();
  }
}
