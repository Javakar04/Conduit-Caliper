import { generateIncomingComponents } from '../entities/ComponentGenerator.ts';
import {
  PlasmaConduit,
  type ConduitVariant,
} from '../entities/PlasmaConduit.ts';
import { VernierCaliper, type CaliperAssets } from '../entities/VernierCaliper.ts';
import {
  checkJawConduitSeating,
  rectCircleIntersects,
  resolveTrenchMovement,
  type Circle,
  type Rect,
} from '../physics/Collision.ts';
import {
  evaluateMeasurement,
  type MeasurementResult,
} from '../physics/Measurement.ts';
import { roundToDecimals } from '../utils/math.ts';

export type EngineStatus = 'PLAYING' | 'PAUSED' | 'WON' | 'LOST';

export interface EngineConfig {
  levelId?: number;
  levelName?: string;
  targetCount?: number;
  toleranceMm?: number;
  leastCountMm?: number;
  maxAttempts?: number;
  seed?: number;
  walls?: Rect[];
  hazards?: Circle[];
  conduits?: PlasmaConduit[];
}

export interface EngineAssets {
  background?: HTMLImageElement;
  caliper: CaliperAssets;
  conduits: Partial<Record<ConduitVariant, HTMLImageElement>>;
  toleranceRing?: HTMLImageElement;
  arcPylon?: HTMLImageElement;
  plasmaLeak?: HTMLImageElement;
  arcOverload?: HTMLImageElement;
}

export interface EngineSnapshot {
  status: EngineStatus;
  score: number;
  averageAccuracyPct: number;
  attemptsRemaining: number;
  maxAttempts: number;
  calibratedCount: number;
  totalCount: number;
  lastResult: MeasurementResult | null;
  feedbackMessage: string;
}

export const LOGICAL_WIDTH = 1280;
export const LOGICAL_HEIGHT = 720;
export const TRENCH_BOUNDS: Rect = { x: 80, y: 120, width: 1120, height: 480 };

export class GameEngine {
  status: EngineStatus = 'PLAYING';
  score = 0;
  attemptsRemaining: number;
  readonly maxAttempts: number;
  readonly levelName: string;
  readonly leastCountMm: number;
  readonly toleranceMm: number;

  readonly caliper: VernierCaliper;
  readonly walls: Rect[];
  readonly hazards: Circle[];

  private queue: PlasmaConduit[] = [];
  private activeIndex = 0;
  private accuracyHistory: number[] = [];
  private lastResult: MeasurementResult | null = null;
  private feedbackMessage = 'Align jaws over the plasma conduit and press SPACE to lock.';
  private hazardCooldown = 0;
  private transitionTimer = 0;
  private readonly baseConfig: EngineConfig;

  constructor(config: EngineConfig = {}) {
    this.baseConfig = config;
    this.levelName = config.levelName ?? 'SECTOR 01 // CALIBRATION TRENCH';
    this.leastCountMm = config.leastCountMm ?? 0.05;
    this.toleranceMm = config.toleranceMm ?? 0.35;
    this.maxAttempts = config.maxAttempts ?? 3;
    this.attemptsRemaining = this.maxAttempts;
    this.walls = config.walls ?? [];
    this.hazards = config.hazards ?? [];
    this.caliper = new VernierCaliper(240, 260, 20.0, this.leastCountMm);

    this.initQueue(config);
  }

  private initQueue(config: EngineConfig): void {
    if (config.conduits && config.conduits.length > 0) {
      for (const c of config.conduits) {
        c.reset();
      }
      this.queue = config.conduits;
    } else {
      this.queue = generateIncomingComponents({
        count: config.targetCount ?? 3,
        centerX: 680,
        centerY: 360,
        toleranceMm: this.toleranceMm,
        leastCountMm: this.leastCountMm,
        seed: config.seed ?? 511,
      });
    }
    this.activeIndex = 0;
  }

  get activeConduit(): PlasmaConduit | null {
    return this.queue[this.activeIndex] ?? null;
  }

  get averageAccuracyPct(): number {
    if (this.accuracyHistory.length === 0) return 0;
    const sum = this.accuracyHistory.reduce((acc, v) => acc + v, 0);
    return roundToDecimals(sum / this.accuracyHistory.length, 1);
  }

  getSnapshot(): EngineSnapshot {
    return {
      status: this.status,
      score: this.score,
      averageAccuracyPct: this.averageAccuracyPct,
      attemptsRemaining: this.attemptsRemaining,
      maxAttempts: this.maxAttempts,
      calibratedCount: this.activeIndex,
      totalCount: this.queue.length,
      lastResult: this.lastResult,
      feedbackMessage: this.feedbackMessage,
    };
  }

  togglePause(): void {
    if (this.status === 'PLAYING') {
      this.status = 'PAUSED';
    } else if (this.status === 'PAUSED') {
      this.status = 'PLAYING';
    }
  }

  restart(): void {
    this.status = 'PLAYING';
    this.score = 0;
    this.attemptsRemaining = this.maxAttempts;
    this.accuracyHistory = [];
    this.lastResult = null;
    this.hazardCooldown = 0;
    this.transitionTimer = 0;
    this.caliper.isLocked = false;
    this.caliper.x = 240;
    this.caliper.y = 260;
    this.caliper.setAperture(20.0);
    this.feedbackMessage = 'Align jaws over the plasma conduit and press SPACE to lock.';
    this.initQueue(this.baseConfig);
  }

  moveCaliper(dx: number, dy: number): void {
    if (this.status !== 'PLAYING' || this.caliper.isLocked) return;
    const resolved = resolveTrenchMovement(
      this.caliper.getBoundingBox(),
      dx,
      dy,
      this.walls,
      TRENCH_BOUNDS
    );
    this.caliper.move(resolved.dx, resolved.dy);
  }

  adjustAperture(deltaMm: number): void {
    if (this.status !== 'PLAYING' || this.caliper.isLocked) return;
    const prev = this.caliper.apertureMm;
    this.caliper.adjustAperture(deltaMm);
    const resolved = resolveTrenchMovement(
      this.caliper.getBoundingBox(),
      0,
      0,
      this.walls,
      TRENCH_BOUNDS
    );
    if (resolved.collided) {
      this.caliper.setAperture(prev);
    }
  }

  lockAndMeasure(): MeasurementResult | null {
    if (this.status !== 'PLAYING') return null;
    const conduit = this.activeConduit;
    if (!conduit || conduit.state === 'INCOMING' || conduit.state === 'CALIBRATED') {
      return null;
    }

    const seating = checkJawConduitSeating(
      this.caliper.getJawGapCenter(),
      { x: conduit.x, y: conduit.y },
      42
    );

    if (!seating.isAligned) {
      this.feedbackMessage = `Misaligned (${seating.centerOffsetPx}px off-center). Center jaws around conduit.`;
      return null;
    }

    const result = evaluateMeasurement(
      this.caliper.apertureMm,
      conduit.currentDiameterMm,
      conduit.toleranceMm,
      this.leastCountMm
    );

    this.lastResult = result;
    this.accuracyHistory.push(result.accuracyPct);

    if (result.status === 'PASS') {
      conduit.state = 'CALIBRATED';
      this.caliper.isLocked = true;
      this.score += result.scoreDelta;
      this.transitionTimer = 0.65;
      this.feedbackMessage = `CALIBRATED! ${result.reading.totalMm.toFixed(2)} mm (${result.accuracyPct}% accuracy, +${result.scoreDelta} pts)`;
    } else {
      this.attemptsRemaining -= 1;
      conduit.state = result.status === 'OVER_CLAMP' ? 'OVERLOADED' : 'LEAKING';
      if (result.status === 'OVER_CLAMP') {
        this.feedbackMessage = `OVER-CLAMP! (${result.errorMm.toFixed(2)} mm). Arc crush detected!`;
      } else {
        this.feedbackMessage = `UNDER-CLAMP! (+${result.errorMm.toFixed(2)} mm). Plasma leak detected!`;
      }
      if (this.attemptsRemaining <= 0) {
        this.status = 'LOST';
        this.feedbackMessage = 'SUBSTATION OVERLOAD — Calibration attempts exhausted.';
      }
    }

    return result;
  }

  update(dt: number): void {
    if (this.status !== 'PLAYING') return;

    if (this.hazardCooldown > 0) {
      this.hazardCooldown = Math.max(0, this.hazardCooldown - dt);
    }

    const conduit = this.activeConduit;
    if (conduit) {
      conduit.update(dt);
    }

    // Advance after successful calibration pause
    if (this.transitionTimer > 0) {
      this.transitionTimer -= dt;
      if (this.transitionTimer <= 0) {
        this.caliper.isLocked = false;
        this.activeIndex += 1;
        if (this.activeIndex >= this.queue.length) {
          this.status = 'WON';
          this.feedbackMessage = `SECTOR COMPLETE! Final Score: ${this.score} (${this.averageAccuracyPct}% avg accuracy)`;
        } else {
          this.feedbackMessage = `Component ${this.activeIndex + 1}/${this.queue.length} incoming...`;
        }
      }
    }

    // Check energized hazards
    if (this.hazardCooldown <= 0 && !this.caliper.isLocked) {
      const box = this.caliper.getBoundingBox();
      for (const hazard of this.hazards) {
        if (rectCircleIntersects(box, hazard)) {
          this.hazardCooldown = 1.0;
          this.attemptsRemaining -= 1;
          this.feedbackMessage = 'HAZARD CONTACT! Energized arc pylon drained 1 attempt.';
          if (this.attemptsRemaining <= 0) {
            this.status = 'LOST';
            this.feedbackMessage = 'SUBSTATION OVERLOAD — Hazard arc failure.';
          }
          break;
        }
      }
    }
  }

  render(ctx: CanvasRenderingContext2D, assets: EngineAssets): void {
    ctx.save();
    ctx.clearRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

    // 1. Background
    if (assets.background && assets.background.naturalWidth > 0) {
      ctx.drawImage(assets.background, 0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);
    } else {
      ctx.fillStyle = '#0B1017';
      ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);
    }

    // 2. Trench Bounds & Walls
    ctx.strokeStyle = '#38485C';
    ctx.lineWidth = 2;
    ctx.strokeRect(
      TRENCH_BOUNDS.x,
      TRENCH_BOUNDS.y,
      TRENCH_BOUNDS.width,
      TRENCH_BOUNDS.height
    );

    ctx.fillStyle = '#1E293B';
    for (const wall of this.walls) {
      ctx.fillRect(wall.x, wall.y, wall.width, wall.height);
      ctx.strokeStyle = '#F59E0B';
      ctx.strokeRect(wall.x, wall.y, wall.width, wall.height);
    }

    // 3. Hazards
    for (const h of this.hazards) {
      if (assets.arcPylon && assets.arcPylon.naturalWidth > 0) {
        const s = h.radius * 2;
        ctx.drawImage(assets.arcPylon, h.x - h.radius, h.y - h.radius, s, s);
      } else {
        ctx.fillStyle = 'rgba(239, 68, 68, 0.35)';
        ctx.beginPath();
        ctx.arc(h.x, h.y, h.radius, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // 4. Active Conduit
    const conduit = this.activeConduit;
    if (conduit) {
      conduit.render(
        ctx,
        assets.conduits,
        assets.toleranceRing,
        assets.plasmaLeak,
        assets.arcOverload
      );
    }

    // 5. Vernier Caliper
    this.caliper.render(ctx, assets.caliper);

    // 6. Top & Bottom Gameplay HUD
    this.renderHUD(ctx);

    // 7. Pause / Win / Lose Overlay
    if (this.status !== 'PLAYING') {
      this.renderOverlay(ctx);
    }

    ctx.restore();
  }

  private renderHUD(ctx: CanvasRenderingContext2D): void {
    const reading = this.caliper.getReading();
    const conduit = this.activeConduit;

    // Top HUD bar
    ctx.fillStyle = 'rgba(11, 16, 23, 0.9)';
    ctx.fillRect(0, 0, LOGICAL_WIDTH, 76);
    ctx.strokeStyle = '#38485C';
    ctx.beginPath();
    ctx.moveTo(0, 76);
    ctx.lineTo(LOGICAL_WIDTH, 76);
    ctx.stroke();

    ctx.font = '700 14px "Orbitron", sans-serif';
    ctx.fillStyle = '#F59E0B';
    ctx.textAlign = 'left';
    ctx.fillText(this.levelName, 24, 28);

    ctx.font = '600 14px "JetBrains Mono", monospace';
    ctx.fillStyle = '#00E5FF';
    const targetText = conduit
      ? `TARGET: ${conduit.currentDiameterMm.toFixed(2)} mm ± ${conduit.toleranceMm.toFixed(2)} mm`
      : 'TARGET: COMPLETE';
    ctx.fillText(targetText, 24, 54);

    // Center Vernier Readout
    ctx.textAlign = 'center';
    ctx.fillStyle = '#94A3B8';
    ctx.font = '600 11px "JetBrains Mono", monospace';
    ctx.fillText(
      `MAIN: ${reading.mainScaleMm.toFixed(0)} mm  |  VERNIER: +${reading.vernierScaleMm.toFixed(2)} mm  |  LC: ${reading.leastCountMm.toFixed(2)}`,
      LOGICAL_WIDTH / 2,
      24
    );
    ctx.fillStyle = '#FBBF24';
    ctx.font = '700 24px "JetBrains Mono", monospace';
    ctx.fillText(`${reading.totalMm.toFixed(2)} mm`, LOGICAL_WIDTH / 2, 54);

    // Right Score & Attempts
    ctx.textAlign = 'right';
    ctx.fillStyle = '#10B981';
    ctx.font = '700 15px "JetBrains Mono", monospace';
    ctx.fillText(
      `SCORE: ${this.score}   |   ACC: ${this.averageAccuracyPct.toFixed(1)}%`,
      LOGICAL_WIDTH - 24,
      28
    );
    ctx.fillStyle = this.attemptsRemaining <= 1 ? '#EF4444' : '#E2E8F0';
    ctx.fillText(
      `COMPONENT: ${Math.min(this.activeIndex + 1, this.queue.length)}/${this.queue.length}   |   ATTEMPTS: ${this.attemptsRemaining}/${this.maxAttempts}`,
      LOGICAL_WIDTH - 24,
      54
    );

    // Bottom Status / Controls Bar
    ctx.fillStyle = 'rgba(11, 16, 23, 0.9)';
    ctx.fillRect(0, LOGICAL_HEIGHT - 56, LOGICAL_WIDTH, 56);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#E2E8F0';
    ctx.font = '600 13px "JetBrains Mono", monospace';
    ctx.fillText(this.feedbackMessage, 24, LOGICAL_HEIGHT - 24);

    ctx.textAlign = 'right';
    ctx.fillStyle = '#94A3B8';
    ctx.font = '500 12px "JetBrains Mono", monospace';
    ctx.fillText(
      'MOVE: WASD/Drag  |  JAWS: Q/E or Wheel (Shift=Fine)  |  LOCK: Space  |  PAUSE: P  |  RESET: R',
      LOGICAL_WIDTH - 24,
      LOGICAL_HEIGHT - 24
    );
  }

  private renderOverlay(ctx: CanvasRenderingContext2D): void {
    ctx.fillStyle = 'rgba(7, 11, 17, 0.78)';
    ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

    const title =
      this.status === 'PAUSED'
        ? 'CALIBRATION PAUSED'
        : this.status === 'WON'
          ? 'SECTOR CALIBRATION COMPLETE'
          : 'SUBSTATION OVERLOAD';
    const color =
      this.status === 'PAUSED'
        ? '#F59E0B'
        : this.status === 'WON'
          ? '#10B981'
          : '#EF4444';

    ctx.textAlign = 'center';
    ctx.fillStyle = color;
    ctx.font = '800 36px "Orbitron", sans-serif';
    ctx.fillText(title, LOGICAL_WIDTH / 2, LOGICAL_HEIGHT / 2 - 40);

    ctx.fillStyle = '#E2E8F0';
    ctx.font = '600 18px "JetBrains Mono", monospace';
    ctx.fillText(
      `SCORE: ${this.score}   |   AVG ACCURACY: ${this.averageAccuracyPct.toFixed(1)}%`,
      LOGICAL_WIDTH / 2,
      LOGICAL_HEIGHT / 2 + 12
    );

    ctx.fillStyle = '#94A3B8';
    ctx.font = '500 14px "JetBrains Mono", monospace';
    const hint =
      this.status === 'PAUSED'
        ? 'Press P / ESC to Resume  |  Press R to Restart'
        : 'Press R to Restart Sector';
    ctx.fillText(hint, LOGICAL_WIDTH / 2, LOGICAL_HEIGHT / 2 + 54);
  }
}
