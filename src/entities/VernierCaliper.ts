import {
  computeVernierReading,
  MAX_APERTURE_MM,
  MIN_APERTURE_MM,
  PX_PER_MM,
  type VernierReading,
} from '../physics/Measurement.ts';
import type { Rect } from '../physics/Collision.ts';
import { clamp, snapToStep } from '../utils/math.ts';

export interface CaliperAssets {
  beam?: HTMLImageElement;
  jawFixed?: HTMLImageElement;
  jawMovable?: HTMLImageElement;
}

export class VernierCaliper {
  x: number;
  y: number;
  apertureMm: number;
  leastCountMm: number;
  isLocked: boolean;

  readonly fixedJawWidthPx = 28;
  readonly jawHeightPx = 116;
  readonly beamWidthPx = 420;
  readonly beamHeightPx = 38;

  constructor(x = 240, y = 260, initialApertureMm = 20.0, leastCountMm = 0.05) {
    this.x = x;
    this.y = y;
    this.leastCountMm = leastCountMm;
    this.apertureMm = snapToStep(
      clamp(initialApertureMm, MIN_APERTURE_MM, MAX_APERTURE_MM),
      leastCountMm
    );
    this.isLocked = false;
  }

  get aperturePx(): number {
    return this.apertureMm * PX_PER_MM;
  }

  getReading(): VernierReading {
    return computeVernierReading(this.apertureMm, this.leastCountMm);
  }

  adjustAperture(deltaMm: number): void {
    if (this.isLocked) return;
    this.apertureMm = snapToStep(
      clamp(this.apertureMm + deltaMm, MIN_APERTURE_MM, MAX_APERTURE_MM),
      this.leastCountMm
    );
  }

  setAperture(mm: number): void {
    if (this.isLocked) return;
    this.apertureMm = snapToStep(
      clamp(mm, MIN_APERTURE_MM, MAX_APERTURE_MM),
      this.leastCountMm
    );
  }

  move(dx: number, dy: number): void {
    if (this.isLocked) return;
    this.x += dx;
    this.y += dy;
  }

  /**
   * Overall bounding box of the caliper assembly for trench collision.
   * Note that widening the jaws extends the movable jaw horizontally.
   */
  getBoundingBox(): Rect {
    const jawSpan = this.fixedJawWidthPx + this.aperturePx + 34;
    return {
      x: this.x - 10,
      y: this.y - 8,
      width: Math.max(this.beamWidthPx, jawSpan),
      height: this.beamHeightPx + this.jawHeightPx,
    };
  }

  /**
   * Center point between the inner measuring faces of the fixed and movable jaws.
   */
  getJawGapCenter(): { x: number; y: number } {
    const innerLeftX = this.x + this.fixedJawWidthPx;
    const innerRightX = innerLeftX + this.aperturePx;
    return {
      x: (innerLeftX + innerRightX) / 2,
      y: this.y + this.beamHeightPx + this.jawHeightPx * 0.55,
    };
  }

  getMovableJawHitBox(): Rect {
    const movableX = this.x + this.fixedJawWidthPx + this.aperturePx;
    return {
      x: movableX - 6,
      y: this.y - 10,
      width: 68,
      height: this.beamHeightPx + this.jawHeightPx + 12,
    };
  }

  render(ctx: CanvasRenderingContext2D, assets: CaliperAssets): void {
    const reading = this.getReading();
    const fixedJawX = this.x;
    const movableJawX = this.x + this.fixedJawWidthPx + this.aperturePx;

    ctx.save();

    // Main Beam
    if (assets.beam && assets.beam.naturalWidth > 0) {
      ctx.drawImage(assets.beam, this.x - 10, this.y, this.beamWidthPx, this.beamHeightPx + 14);
    } else {
      ctx.fillStyle = '#64748B';
      ctx.fillRect(this.x, this.y + 8, this.beamWidthPx, this.beamHeightPx);
    }

    // Fixed Jaw
    if (assets.jawFixed && assets.jawFixed.naturalWidth > 0) {
      ctx.drawImage(assets.jawFixed, fixedJawX - 8, this.y - 14, 52, 148);
    } else {
      ctx.fillStyle = '#94A3B8';
      ctx.fillRect(fixedJawX, this.y + 8, this.fixedJawWidthPx, this.jawHeightPx);
    }

    // Movable Vernier Jaw
    if (assets.jawMovable && assets.jawMovable.naturalWidth > 0) {
      ctx.drawImage(assets.jawMovable, movableJawX - 8, this.y - 8, 84, 152);
    } else {
      ctx.fillStyle = '#CBD5E1';
      ctx.fillRect(movableJawX, this.y + 8, 30, this.jawHeightPx);
    }

    // Live Measurement Laser Line between inner jaw faces
    const gapCenter = this.getJawGapCenter();
    const leftFaceX = this.x + this.fixedJawWidthPx;
    const rightFaceX = leftFaceX + this.aperturePx;

    ctx.strokeStyle = this.isLocked ? '#10B981' : '#00E5FF';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(leftFaceX, gapCenter.y);
    ctx.lineTo(rightFaceX, gapCenter.y);
    ctx.stroke();
    ctx.setLineDash([]);

    // Digital Vernier Readout Tag above carriage
    ctx.fillStyle = 'rgba(11, 16, 23, 0.92)';
    ctx.strokeStyle = this.isLocked ? '#10B981' : '#F59E0B';
    ctx.lineWidth = 1.5;
    const tagX = movableJawX - 18;
    const tagY = this.y - 38;
    ctx.fillRect(tagX, tagY, 108, 24);
    ctx.strokeRect(tagX, tagY, 108, 24);

    ctx.fillStyle = this.isLocked ? '#10B981' : '#FBBF24';
    ctx.font = '700 13px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`${reading.totalMm.toFixed(2)} mm`, tagX + 54, tagY + 12);

    ctx.restore();
  }
}
