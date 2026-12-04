import { AudioFeedback } from '../core/AudioFeedback.ts';
import {
  GameEngine,
  LOGICAL_HEIGHT,
  LOGICAL_WIDTH,
  TRENCH_BOUNDS,
  type EngineAssets,
  type EngineStatus,
} from '../core/GameEngine.ts';
import { generateIncomingComponents } from '../entities/ComponentGenerator.ts';
import { PlasmaConduit, type ConduitVariant } from '../entities/PlasmaConduit.ts';
import { checkJawConduitSeating } from '../physics/Collision.ts';
import type { MeasurementResult } from '../physics/Measurement.ts';
import { ParticleSystem } from '../effects/ParticleSystem.ts';
import { TutorialManager } from './TutorialManager.ts';
import type { LevelDefinition, SortingBay } from './types.ts';
import { lerp } from '../utils/math.ts';

interface SortingAnimation {
  variant: ConduitVariant;
  diameterMm: number;
  x: number;
  y: number;
  targetX: number;
  targetY: number;
  progress: number;
  passed: boolean;
}

export interface ChamberMetrics {
  status: EngineStatus;
  score: number;
  averageAccuracyPct: number;
  successfulCount: number;
  failedCount: number;
  requiredCount: number;
  attemptsRemaining: number;
  maxAttempts: number;
  stars: 0 | 1 | 2 | 3;
}

export class ChamberSession {
  readonly level: LevelDefinition;
  readonly engine: GameEngine;
  readonly tutorial: TutorialManager;
  readonly particles = new ParticleSystem();
  readonly audio = new AudioFeedback();

  successfulCount = 0;
  failedCount = 0;
  private sortingAnims: SortingAnimation[] = [];
  private beltOffset = 0;
  private ambientTimer = 0;
  private completionAnim = 0;
  private prevStatus: EngineStatus = 'PLAYING';
  private onCompleteCallback?: (metrics: ChamberMetrics) => void;

  constructor(
    level: LevelDefinition,
    onComplete?: (metrics: ChamberMetrics) => void
  ) {
    this.level = level;
    this.onCompleteCallback = onComplete;
    this.tutorial = new TutorialManager(level.hasTutorial);

    const conduits = this.buildWave();
    this.engine = new GameEngine({
      levelId: level.id,
      levelName: `${level.code} // ${level.name}`,
      leastCountMm: level.leastCountMm,
      toleranceMm: level.baseToleranceMm,
      maxAttempts: level.maxAttempts,
      walls: level.walls,
      hazards: level.hazards,
      conduits,
    });
  }

  private buildWave(): PlasmaConduit[] {
    const baseWave = generateIncomingComponents({
      count: this.level.totalWaveCount,
      centerX: this.level.workstationPos.x,
      centerY: this.level.workstationPos.y,
      minDiameterMm: this.level.minDiameterMm,
      maxDiameterMm: this.level.maxDiameterMm,
      toleranceMm: this.level.baseToleranceMm,
      leastCountMm: this.level.leastCountMm,
      seed: this.level.seed,
    });

    return baseWave.map((c, idx) => {
      const spec = this.level.conduitSpecs[idx % this.level.conduitSpecs.length];
      return new PlasmaConduit({
        id: `${this.level.code}-c${idx + 1}`,
        variant: spec.variant,
        x: this.level.workstationPos.x,
        y: this.level.workstationPos.y,
        spawnX: this.level.conveyorStartX,
        spawnY: this.level.workstationPos.y,
        baseDiameterMm: c.baseDiameterMm,
        toleranceMm: spec.toleranceMm,
        harmonicAmplitudeMm: spec.harmonicAmplitudeMm ?? 0,
        harmonicFrequencyHz: spec.harmonicFrequencyHz ?? 0,
        harmonicPhase: idx * 1.1,
      });
    });
  }

  moveCaliper(dx: number, dy: number): void {
    this.engine.moveCaliper(dx, dy);
    const conduit = this.engine.activeConduit;
    if (conduit) {
      const seating = checkJawConduitSeating(
        this.engine.caliper.getJawGapCenter(),
        { x: conduit.x, y: conduit.y },
        42
      );
      if (seating.isAligned) {
        this.tutorial.onCaliperAligned();
      }
    }
  }

  adjustAperture(deltaMm: number): void {
    const before = this.engine.caliper.apertureMm;
    this.engine.adjustAperture(deltaMm);
    if (this.engine.caliper.apertureMm !== before) {
      const isFine = Math.abs(deltaMm) <= this.level.leastCountMm + 1e-6;
      this.audio.playVernierTick(isFine);
      this.tutorial.onJawAdjusted(isFine);
    }
  }

  lockAndMeasure(): MeasurementResult | null {
    const conduit = this.engine.activeConduit;
    const result = this.engine.lockAndMeasure();
    if (!result || !conduit) return result;

    this.tutorial.onMeasureAttempted();

    if (result.status === 'PASS') {
      this.successfulCount += 1;
      this.audio.playCalibratePass(result.stars);
      this.particles.emitBurst(conduit.x, conduit.y, '#10B981', 24, 190, 4);
      this.spawnSortingAnim(conduit, true);
    } else {
      this.failedCount += 1;
      if (result.status === 'OVER_CLAMP') {
        this.audio.playArcCrush();
        this.particles.emitBurst(conduit.x, conduit.y, '#EF4444', 26, 220, 4.5);
      } else {
        this.audio.playPlasmaLeak();
        this.particles.emitBurst(conduit.x, conduit.y, '#00E5FF', 22, 160, 3.5);
      }
      this.spawnSortingAnim(conduit, false);
    }

    return result;
  }

  private spawnSortingAnim(conduit: PlasmaConduit, passed: boolean): void {
    const bay = passed ? this.level.sortingBays.pass : this.level.sortingBays.reject;
    this.sortingAnims.push({
      variant: conduit.variant,
      diameterMm: conduit.currentDiameterMm,
      x: conduit.x,
      y: conduit.y,
      targetX: bay.x + bay.width / 2,
      targetY: bay.y + bay.height / 2,
      progress: 0,
      passed,
    });
  }

  togglePause(): void {
    this.engine.togglePause();
  }

  restart(): void {
    this.successfulCount = 0;
    this.failedCount = 0;
    this.sortingAnims = [];
    this.completionAnim = 0;
    this.prevStatus = 'PLAYING';
    this.particles.clear();
    this.tutorial.reset();
    this.engine.restart();
  }

  getMetrics(): ChamberMetrics {
    const acc = this.engine.averageAccuracyPct;
    let stars: 0 | 1 | 2 | 3 = 0;
    if (this.engine.status === 'WON') {
      if (acc >= 85 && this.failedCount === 0) stars = 3;
      else if (acc >= 65) stars = 2;
      else stars = 1;
    }
    return {
      status: this.engine.status,
      score: this.engine.score,
      averageAccuracyPct: acc,
      successfulCount: this.successfulCount,
      failedCount: this.failedCount,
      requiredCount: this.level.requiredPassCount,
      attemptsRemaining: this.engine.attemptsRemaining,
      maxAttempts: this.engine.maxAttempts,
      stars,
    };
  }

  update(dt: number): void {
    this.engine.update(dt);
    this.tutorial.update(dt);
    this.particles.update(dt);

    if (this.engine.status === 'PLAYING') {
      this.beltOffset = (this.beltOffset + dt * 42) % 32;
      this.ambientTimer += dt;
      if (this.ambientTimer >= 0.16) {
        this.ambientTimer = 0;
        this.particles.emitAmbient(TRENCH_BOUNDS);
      }
    }

    for (let i = this.sortingAnims.length - 1; i >= 0; i--) {
      const s = this.sortingAnims[i];
      s.progress += dt * 1.4;
      if (s.progress >= 1) {
        this.particles.emitBurst(
          s.targetX,
          s.targetY,
          s.passed ? '#10B981' : '#EF4444',
          14,
          120,
          3
        );
        this.sortingAnims.splice(i, 1);
      }
    }

    if (this.engine.status === 'WON') {
      this.completionAnim = Math.min(1, this.completionAnim + dt * 2.5);
      if (this.prevStatus !== 'WON') {
        this.audio.playLevelComplete();
        this.onCompleteCallback?.(this.getMetrics());
      }
    } else if (this.engine.status === 'LOST' && this.prevStatus !== 'LOST') {
      this.onCompleteCallback?.(this.getMetrics());
    }
    this.prevStatus = this.engine.status;
  }

  render(ctx: CanvasRenderingContext2D, assets: EngineAssets): void {
    ctx.save();
    ctx.clearRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

    // 1. Level Background
    if (assets.background && assets.background.naturalWidth > 0) {
      ctx.drawImage(assets.background, 0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);
    } else {
      ctx.fillStyle = '#0B1017';
      ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);
    }

    // 2. Industrial Chamber Environment (Conveyor, Workstation, Sorting Bays)
    this.renderChamberEnvironment(ctx);

    // 3. Ambient & Burst Particles
    this.particles.render(ctx);

    // 4. Active Conduit
    const conduit = this.engine.activeConduit;
    if (conduit) {
      conduit.render(
        ctx,
        assets.conduits,
        assets.toleranceRing,
        assets.plasmaLeak,
        assets.arcOverload
      );
    }

    // 5. Sorting Animations
    for (const s of this.sortingAnims) {
      const cx = lerp(s.x, s.targetX, s.progress);
      const cy = lerp(s.y, s.targetY, s.progress);
      const img = assets.conduits[s.variant];
      ctx.save();
      ctx.globalAlpha = 1 - s.progress * 0.25;
      if (img && img.naturalWidth > 0) {
        ctx.drawImage(img, cx - 28, cy - 28, 56, 56);
      } else {
        ctx.fillStyle = s.passed ? '#10B981' : '#EF4444';
        ctx.beginPath();
        ctx.arc(cx, cy, 24, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // 6. Vernier Caliper
    this.engine.caliper.render(ctx, assets.caliper);

    // 7. HUD & Progressive Tutorial
    this.renderChamberHUD(ctx);
    this.renderTutorialCard(ctx);

    // 8. Pause / Win / Lose Overlay
    if (this.engine.status !== 'PLAYING') {
      this.renderChamberOverlay(ctx);
    }

    ctx.restore();
  }

  private renderChamberEnvironment(ctx: CanvasRenderingContext2D): void {
    const ws = this.level.workstationPos;

    // Incoming Conveyor Belt (Left -> Workstation)
    ctx.fillStyle = '#111824';
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 2;
    ctx.fillRect(80, ws.y - 44, ws.x - 80, 88);
    ctx.strokeRect(80, ws.y - 44, ws.x - 80, 88);

    // Animated Conveyor Rollers
    ctx.strokeStyle = '#1E3A5F';
    ctx.lineWidth = 2;
    for (let x = 96 + this.beltOffset; x < ws.x - 16; x += 32) {
      ctx.beginPath();
      ctx.moveTo(x, ws.y - 36);
      ctx.lineTo(x + 10, ws.y);
      ctx.lineTo(x, ws.y + 36);
      ctx.stroke();
    }

    // Futuristic Measurement Workstation Pad
    ctx.fillStyle = '#0E1724';
    ctx.strokeStyle = '#00E5FF';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(ws.x, ws.y, 92, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Laser Alignment Crosshair
    ctx.strokeStyle = 'rgba(0, 229, 255, 0.28)';
    ctx.setLineDash([6, 6]);
    ctx.beginPath();
    ctx.moveTo(ws.x - 110, ws.y);
    ctx.lineTo(ws.x + 110, ws.y);
    ctx.moveTo(ws.x, ws.y - 110);
    ctx.lineTo(ws.x, ws.y + 110);
    ctx.stroke();
    ctx.setLineDash([]);

    // Sorting Chutes & Bays
    const { pass, reject } = this.level.sortingBays;
    this.drawSortingChute(ctx, ws, pass);
    this.drawSortingChute(ctx, ws, reject);
    this.drawSortingBay(ctx, pass, this.successfulCount);
    this.drawSortingBay(ctx, reject, this.failedCount);
  }

  private drawSortingChute(
    ctx: CanvasRenderingContext2D,
    ws: { x: number; y: number },
    bay: SortingBay
  ): void {
    ctx.strokeStyle = bay.color;
    ctx.globalAlpha = 0.35;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(ws.x + 92, ws.y);
    ctx.lineTo(bay.x, bay.y + bay.height / 2);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  private drawSortingBay(
    ctx: CanvasRenderingContext2D,
    bay: SortingBay,
    count: number
  ): void {
    ctx.fillStyle = 'rgba(11, 16, 23, 0.85)';
    ctx.strokeStyle = bay.color;
    ctx.lineWidth = 2;
    ctx.fillRect(bay.x, bay.y, bay.width, bay.height);
    ctx.strokeRect(bay.x, bay.y, bay.width, bay.height);

    ctx.fillStyle = bay.color;
    ctx.font = '700 12px "Orbitron", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(bay.label, bay.x + bay.width / 2, bay.y + 28);

    ctx.fillStyle = '#E2E8F0';
    ctx.font = '700 28px "JetBrains Mono", monospace';
    ctx.fillText(`${count}`, bay.x + bay.width / 2, bay.y + 82);

    ctx.fillStyle = '#94A3B8';
    ctx.font = '500 11px "JetBrains Mono", monospace';
    ctx.fillText(
      bay.id === 'PASS' ? 'ROUTED TO RELAY' : 'CONTAINED',
      bay.x + bay.width / 2,
      bay.y + 114
    );
  }

  private renderChamberHUD(ctx: CanvasRenderingContext2D): void {
    const snap = this.engine.getSnapshot();
    const reading = this.engine.caliper.getReading();
    const conduit = this.engine.activeConduit;

    // Top HUD Bar
    ctx.fillStyle = 'rgba(11, 16, 23, 0.92)';
    ctx.fillRect(0, 0, LOGICAL_WIDTH, 78);
    ctx.strokeStyle = '#38485C';
    ctx.beginPath();
    ctx.moveTo(0, 78);
    ctx.lineTo(LOGICAL_WIDTH, 78);
    ctx.stroke();

    ctx.textAlign = 'left';
    ctx.fillStyle = '#F59E0B';
    ctx.font = '700 14px "Orbitron", sans-serif';
    ctx.fillText(`${this.level.code} // ${this.level.name}`, 24, 26);

    ctx.fillStyle = '#00E5FF';
    ctx.font = '600 14px "JetBrains Mono", monospace';
    const targetLabel = conduit
      ? `TARGET: ${conduit.currentDiameterMm.toFixed(2)} mm ± ${conduit.toleranceMm.toFixed(2)} mm (${conduit.variant.toUpperCase()})`
      : 'TARGET: ALL CONDUITS PROCESSED';
    ctx.fillText(targetLabel, 24, 54);

    // Center Digital Vernier Readout
    ctx.textAlign = 'center';
    ctx.fillStyle = '#94A3B8';
    ctx.font = '600 11px "JetBrains Mono", monospace';
    ctx.fillText(
      `MAIN: ${reading.mainScaleMm.toFixed(0)} mm | VERNIER: +${reading.vernierScaleMm.toFixed(2)} mm | LC: ${reading.leastCountMm.toFixed(2)}`,
      LOGICAL_WIDTH / 2,
      24
    );
    ctx.fillStyle = '#FBBF24';
    ctx.font = '700 24px "JetBrains Mono", monospace';
    ctx.fillText(`${reading.totalMm.toFixed(2)} mm`, LOGICAL_WIDTH / 2, 54);

    // Right Score, Progress & Attempts
    ctx.textAlign = 'right';
    ctx.fillStyle = '#10B981';
    ctx.font = '700 14px "JetBrains Mono", monospace';
    ctx.fillText(
      `SCORE: ${snap.score}  |  ACC: ${snap.averageAccuracyPct.toFixed(1)}%`,
      LOGICAL_WIDTH - 24,
      26
    );
    ctx.fillStyle = snap.attemptsRemaining <= 1 ? '#EF4444' : '#E2E8F0';
    ctx.fillText(
      `PASS: ${this.successfulCount}/${this.level.requiredPassCount}  |  FAIL: ${this.failedCount}  |  ATTEMPTS: ${snap.attemptsRemaining}/${snap.maxAttempts}`,
      LOGICAL_WIDTH - 24,
      54
    );

    // Bottom Feedback Strip
    ctx.fillStyle = 'rgba(11, 16, 23, 0.92)';
    ctx.fillRect(0, LOGICAL_HEIGHT - 48, LOGICAL_WIDTH, 48);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#E2E8F0';
    ctx.font = '600 13px "JetBrains Mono", monospace';
    ctx.fillText(snap.feedbackMessage, 24, LOGICAL_HEIGHT - 19);

    ctx.textAlign = 'right';
    ctx.fillStyle = '#94A3B8';
    ctx.font = '500 12px "JetBrains Mono", monospace';
    ctx.fillText(
      'MOVE: WASD/Drag | JAWS: Q/E or Wheel (Shift=0.05mm) | LOCK: Space | PAUSE: P | RESET: R',
      LOGICAL_WIDTH - 24,
      LOGICAL_HEIGHT - 19
    );
  }

  private renderTutorialCard(ctx: CanvasRenderingContext2D): void {
    const step = this.tutorial.getCurrentStep();
    if (!step || this.engine.status !== 'PLAYING') return;

    const cardX = 90;
    const cardY = 532;
    const cardW = 540;
    const cardH = 112;

    ctx.fillStyle = 'rgba(14, 23, 36, 0.94)';
    ctx.strokeStyle = '#00E5FF';
    ctx.lineWidth = 2;
    ctx.fillRect(cardX, cardY, cardW, cardH);
    ctx.strokeRect(cardX, cardY, cardW, cardH);

    ctx.textAlign = 'left';
    ctx.fillStyle = '#00E5FF';
    ctx.font = '700 12px "Orbitron", sans-serif';
    ctx.fillText(step.title, cardX + 16, cardY + 26);

    ctx.fillStyle = '#F1F5F9';
    ctx.font = '600 14px "Inter", sans-serif';
    ctx.fillText(step.instruction, cardX + 16, cardY + 54);

    ctx.fillStyle = '#FBBF24';
    ctx.font = '500 12px "JetBrains Mono", monospace';
    ctx.fillText(step.hint, cardX + 16, cardY + 84);
  }

  private renderChamberOverlay(ctx: CanvasRenderingContext2D): void {
    const m = this.getMetrics();
    ctx.fillStyle = 'rgba(7, 11, 17, 0.82)';
    ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

    const cardW = 560;
    const cardH = 300;
    const cardX = (LOGICAL_WIDTH - cardW) / 2;
    const cardY = (LOGICAL_HEIGHT - cardH) / 2;

    ctx.fillStyle = '#141C27';
    ctx.strokeStyle =
      m.status === 'WON' ? '#10B981' : m.status === 'PAUSED' ? '#F59E0B' : '#EF4444';
    ctx.lineWidth = 2.5;
    ctx.fillRect(cardX, cardY, cardW, cardH);
    ctx.strokeRect(cardX, cardY, cardW, cardH);

    ctx.textAlign = 'center';
    ctx.fillStyle = ctx.strokeStyle;
    ctx.font = '800 28px "Orbitron", sans-serif';
    const title =
      m.status === 'WON'
        ? 'SECTOR 01 CALIBRATED'
        : m.status === 'PAUSED'
          ? 'CALIBRATION PAUSED'
          : 'SUBSTATION OVERLOAD';
    ctx.fillText(title, LOGICAL_WIDTH / 2, cardY + 56);

    if (m.status === 'WON') {
      const starStr = '★'.repeat(m.stars) + '☆'.repeat(3 - m.stars);
      ctx.fillStyle = '#FBBF24';
      ctx.font = '700 32px sans-serif';
      ctx.fillText(starStr, LOGICAL_WIDTH / 2, cardY + 104);
    }

    ctx.fillStyle = '#E2E8F0';
    ctx.font = '600 16px "JetBrains Mono", monospace';
    ctx.fillText(
      `SCORE: ${m.score}   |   AVG ACCURACY: ${m.averageAccuracyPct.toFixed(1)}%`,
      LOGICAL_WIDTH / 2,
      cardY + 154
    );
    ctx.fillStyle = '#94A3B8';
    ctx.font = '500 14px "JetBrains Mono", monospace';
    ctx.fillText(
      `CALIBRATED: ${m.successfulCount}/${m.requiredCount}   |   FAILED: ${m.failedCount}`,
      LOGICAL_WIDTH / 2,
      cardY + 188
    );

    ctx.fillStyle = '#00E5FF';
    ctx.font = '600 13px "JetBrains Mono", monospace';
    const footer =
      m.status === 'PAUSED'
        ? 'Press P / ESC to Resume  |  Press R to Restart'
        : m.status === 'WON'
          ? 'Use CONTINUE below or press R to Replay Sector 01'
          : 'Press R to Restart Sector 01';
    ctx.fillText(footer, LOGICAL_WIDTH / 2, cardY + 244);
  }
}
