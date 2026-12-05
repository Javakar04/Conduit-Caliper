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
import {
  PlasmaConduit,
  type ConduitPolarity,
  type ConduitVariant,
} from '../entities/PlasmaConduit.ts';
import { checkJawConduitSeating } from '../physics/Collision.ts';
import {
  evaluateMeasurement,
  type MeasurementResult,
} from '../physics/Measurement.ts';
import { DriftingFogSystem } from '../effects/DriftingFogSystem.ts';
import { MovingPlatformSystem } from '../effects/MovingPlatformSystem.ts';
import { ParticleSystem } from '../effects/ParticleSystem.ts';
import { VoltageSurgeSystem } from '../effects/VoltageSurgeSystem.ts';
import { TutorialManager } from './TutorialManager.ts';
import type { GameSettings } from '../core/SettingsManager.ts';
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
  hazardPenalties: number;
  requiredCount: number;
  attemptsRemaining: number;
  maxAttempts: number;
  elapsedTimeSec: number;
  stars: 0 | 1 | 2 | 3;
}

export class ChamberSession {
  readonly level: LevelDefinition;
  readonly engine: GameEngine;
  readonly tutorial: TutorialManager;
  readonly particles = new ParticleSystem();
  readonly audio = new AudioFeedback();
  readonly surgeSystem: VoltageSurgeSystem;
  readonly fogSystem: DriftingFogSystem;
  readonly movingPlatform: MovingPlatformSystem;

  successfulCount = 0;
  failedCount = 0;
  hazardPenalties = 0;
  positiveRouted = 0;
  negativeRouted = 0;
  selectedPolarity: ConduitPolarity = 'POSITIVE';
  elapsedTimeSec = 0;
  briefingOpen: boolean;
  stabilizing = false;
  stabilizationProgress = 0;
  private reactorAngle = 0;
  private relayBeamTimer = 0;
  private shakeTimer = 0;
  private shakeIntensity = 0;
  private particlesEnabled = true;
  private screenShakeEnabled = true;
  private visualQuality: 'HIGH' | 'STANDARD' = 'HIGH';
  private lastStageConduitId = '';
  private surgeCooldown = 0;
  private sortingAnims: SortingAnimation[] = [];
  private beltOffset = 0;
  private ambientTimer = 0;
  private completionAnim = 0;
  private prevStatus: EngineStatus = 'PLAYING';
  private onCompleteCallback?: (metrics: ChamberMetrics) => void;

  constructor(
    level: LevelDefinition,
    onComplete?: (metrics: ChamberMetrics) => void,
    options?: { showBriefing?: boolean }
  ) {
    this.level = level;
    this.onCompleteCallback = onComplete;
    this.briefingOpen =
      options?.showBriefing !== undefined
        ? Boolean(options.showBriefing && level.briefing)
        : Boolean(level.finalReactorMode && level.briefing);
    this.tutorial = new TutorialManager(level.hasTutorial);
    this.surgeSystem = new VoltageSurgeSystem(level.surgeZones ?? []);
    this.fogSystem = new DriftingFogSystem(
      level.fog ?? {
        enabled: false,
        minDensity: 0,
        maxDensity: 0,
        cycleHz: 0.1,
        driftSpeedPx: 20,
      }
    );
    this.movingPlatform = new MovingPlatformSystem(
      level.movingAssembly ?? {
        enabled: false,
        minX: 280,
        maxX: 840,
        y: 360,
        platformWidth: 120,
        platformHeight: 22,
        windowMinX: 430,
        windowMaxX: 690,
        baseSpeedPx: 90,
      }
    );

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
        polarity: spec.polarity,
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

  applySettings(settings: GameSettings): void {
    this.audio.applySettings(settings);
    this.particlesEnabled = settings.particlesEnabled;
    this.screenShakeEnabled = settings.screenShake;
    this.visualQuality = settings.visualQuality;
    if (!this.particlesEnabled) {
      this.particles.clear();
    }
  }

  private triggerShake(intensity = 7, duration = 0.22): void {
    if (!this.screenShakeEnabled) return;
    this.shakeIntensity = intensity;
    this.shakeTimer = duration;
  }

  private emitParticles(
    x: number,
    y: number,
    color: string,
    count: number,
    speed: number,
    size: number
  ): void {
    if (!this.particlesEnabled) return;
    const scaledCount = this.visualQuality === 'STANDARD' ? Math.ceil(count * 0.5) : count;
    this.particles.emitBurst(x, y, color, scaledCount, speed, size);
  }

  dismissBriefing(): void {
    this.briefingOpen = false;
  }

  getCurrentStageNumber(): number {
    const idx = Math.min(
      this.engine.getSnapshot().calibratedCount,
      this.level.conduitSpecs.length - 1
    );
    return this.level.conduitSpecs[idx]?.stageNumber ?? 1;
  }

  getCurrentStageTitle(): string {
    const idx = Math.min(
      this.engine.getSnapshot().calibratedCount,
      this.level.conduitSpecs.length - 1
    );
    return this.level.conduitSpecs[idx]?.stageTitle ?? `${this.level.code} // ${this.level.name}`;
  }

  isSurgeActive(): boolean {
    if (!this.level.surgeZones?.length) return false;
    return !this.level.finalReactorMode || this.getCurrentStageNumber() === 2;
  }

  isFogActive(): boolean {
    if (!this.fogSystem.enabled) return false;
    return !this.level.finalReactorMode || this.getCurrentStageNumber() === 3;
  }

  isPolarityActive(): boolean {
    if (!this.level.polarityMode) return false;
    return !this.level.finalReactorMode || this.getCurrentStageNumber() === 4;
  }

  isMovingActive(): boolean {
    if (!this.movingPlatform.enabled) return false;
    return !this.level.finalReactorMode || this.getCurrentStageNumber() === 5;
  }

  setPolarity(polarity: ConduitPolarity): void {
    if (this.engine.status !== 'PLAYING' || this.briefingOpen) return;
    this.selectedPolarity = polarity;
    this.audio.playVernierTick(true);
  }

  lockAndMeasure(): MeasurementResult | null {
    if (this.briefingOpen) {
      this.dismissBriefing();
      return null;
    }
    const conduit = this.engine.activeConduit;
    if (!conduit || conduit.state === 'INCOMING' || conduit.state === 'CALIBRATED') {
      return null;
    }

    if (this.isMovingActive() && !this.movingPlatform.isInsideWindow()) {
      this.engine.feedbackMessage =
        'OUTSIDE CALIBRATION WINDOW — Track conduit into green gantry zone!';
      return null;
    }

    if (this.isPolarityActive() && conduit.polarity) {
      const seating = checkJawConduitSeating(
        this.engine.caliper.getJawGapCenter(),
        { x: conduit.x, y: conduit.y },
        42
      );
      if (!seating.isAligned) {
        return this.engine.lockAndMeasure();
      }

      const preEval = evaluateMeasurement(
        this.engine.caliper.apertureMm,
        conduit.currentDiameterMm,
        conduit.toleranceMm,
        this.level.leastCountMm
      );

      if (preEval.status === 'PASS' && this.selectedPolarity !== conduit.polarity) {
        this.failedCount += 1;
        this.engine.attemptsRemaining -= 1;
        this.engine.score = Math.max(0, this.engine.score - 75);
        this.audio.playArcCrush();
        this.particles.emitBurst(conduit.x, conduit.y, '#EF4444', 24, 200, 4);
        const expectedTag = conduit.polarity === 'POSITIVE' ? 'POS (+)' : 'NEG (-)';
        this.engine.feedbackMessage = `POLARITY MISMATCH! Width OK, but conduit requires ${expectedTag}.`;
        if (this.engine.attemptsRemaining <= 0) {
          this.engine.status = 'LOST';
          this.engine.feedbackMessage = 'SUBSTATION OVERLOAD — Relay polarity errors exhausted.';
        }
        return preEval;
      }
    }

    const result = this.engine.lockAndMeasure();
    if (!result) return null;

    this.tutorial.onMeasureAttempted();

    if (result.status === 'PASS') {
      this.successfulCount += 1;
      this.audio.playCalibratePass(result.stars);
      this.particles.emitBurst(conduit.x, conduit.y, '#10B981', 24, 190, 4);

      if (this.isPolarityActive() && conduit.polarity) {
        const isPos = conduit.polarity === 'POSITIVE';
        if (isPos) this.positiveRouted += 1;
        else this.negativeRouted += 1;
        this.relayBeamTimer = 1.1;
        this.audio.playRelayActivate(isPos);
        this.spawnSortingAnim(conduit, isPos);
      } else {
        if (this.isMovingActive()) this.audio.playAssemblyLock();
        this.spawnSortingAnim(conduit, true);
      }
    } else {
      this.failedCount += 1;
      this.triggerShake(6, 0.2);
      if (result.status === 'OVER_CLAMP') {
        this.audio.playArcCrush();
        this.emitParticles(conduit.x, conduit.y, '#EF4444', 26, 220, 4.5);
      } else {
        this.audio.playPlasmaLeak();
        this.emitParticles(conduit.x, conduit.y, '#00E5FF', 22, 160, 3.5);
      }
      if (!this.isPolarityActive()) {
        this.spawnSortingAnim(conduit, false);
      }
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
    this.hazardPenalties = 0;
    this.positiveRouted = 0;
    this.negativeRouted = 0;
    this.selectedPolarity = 'POSITIVE';
    this.elapsedTimeSec = 0;
    this.briefingOpen = Boolean(this.level.finalReactorMode && this.level.briefing);
    this.stabilizing = false;
    this.stabilizationProgress = 0;
    this.relayBeamTimer = 0;
    this.lastStageConduitId = '';
    this.surgeCooldown = 0;
    this.sortingAnims = [];
    this.completionAnim = 0;
    this.prevStatus = 'PLAYING';
    this.particles.clear();
    this.surgeSystem.reset();
    this.fogSystem.reset();
    this.movingPlatform.reset(this.level.movingAssembly?.baseSpeedPx);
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
      hazardPenalties: this.hazardPenalties,
      requiredCount: this.level.requiredPassCount,
      attemptsRemaining: this.engine.attemptsRemaining,
      maxAttempts: this.engine.maxAttempts,
      elapsedTimeSec: Math.round(this.elapsedTimeSec * 10) / 10,
      stars,
    };
  }

  update(dt: number): void {
    if (this.briefingOpen) {
      this.reactorAngle += dt * 0.4;
      return;
    }

    this.engine.update(dt);
    this.tutorial.update(dt);
    this.particles.update(dt);

    if (this.engine.status === 'PLAYING') {
      this.elapsedTimeSec += dt;
      this.reactorAngle += dt * 0.65;
      this.beltOffset = (this.beltOffset + dt * 42) % 32;
      if (this.shakeTimer > 0) {
        this.shakeTimer = Math.max(0, this.shakeTimer - dt);
      }
      this.ambientTimer += dt;
      if (this.ambientTimer >= 0.16 && this.particlesEnabled) {
        this.ambientTimer = 0;
        this.particles.emitAmbient(TRENCH_BOUNDS);
      }

      if (this.surgeCooldown > 0) {
        this.surgeCooldown = Math.max(0, this.surgeCooldown - dt);
      }

      if (this.isSurgeActive()) {
        const surgeEv = this.surgeSystem.update(dt);
        if (surgeEv.enteredWarning) this.audio.playSurgeWarning();
        if (surgeEv.enteredActive) this.audio.playSurgeActive();

        if (this.surgeCooldown <= 0 && !this.engine.caliper.isLocked) {
          const hit = this.surgeSystem.checkCollision(this.engine.caliper.getBoundingBox());
          if (hit) {
            this.hazardPenalties += 1;
            this.surgeCooldown = 1.5;
            this.engine.score = Math.max(0, this.engine.score - 75);
            this.engine.attemptsRemaining -= 1;
            this.triggerShake(8, 0.25);
            this.audio.playArcCrush();
            const gap = this.engine.caliper.getJawGapCenter();
            this.emitParticles(gap.x, gap.y, '#EF4444', 24, 200, 4);
            if (this.engine.attemptsRemaining <= 0) {
              this.engine.status = 'LOST';
            }
          }
        }
      }

      if (this.isFogActive()) {
        this.fogSystem.update(dt);
      }
      if (this.isMovingActive()) {
        this.movingPlatform.update(dt);
      }

      if (this.relayBeamTimer > 0) {
        this.relayBeamTimer = Math.max(0, this.relayBeamTimer - dt);
      }

      const active = this.engine.activeConduit;
      if (active && this.isMovingActive()) {
        if (this.lastStageConduitId !== active.id) {
          this.lastStageConduitId = active.id;
          const idx = this.engine.getSnapshot().calibratedCount;
          const spec = this.level.conduitSpecs[idx % this.level.conduitSpecs.length];
          this.movingPlatform.configureStage(
            spec.platformSpeedPx ?? this.level.movingAssembly?.baseSpeedPx ?? 95,
            spec.movementPattern ?? 'LINEAR'
          );
        }
        if (active.state === 'ACTIVE') {
          active.x = this.movingPlatform.x;
          active.y = this.movingPlatform.y;
        }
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
      this.reactorAngle += dt * 1.6;
      if (this.level.finalReactorMode && this.prevStatus !== 'WON') {
        this.stabilizing = true;
        this.stabilizationProgress = 0;
        const ws = this.level.workstationPos;
        this.particles.emitBurst(ws.x, ws.y, '#00E5FF', 36, 240, 4.5);
        this.particles.emitBurst(ws.x, ws.y, '#10B981', 36, 180, 4);
        this.audio.playLevelComplete();
      } else if (this.prevStatus !== 'WON') {
        this.audio.playLevelComplete();
        this.onCompleteCallback?.(this.getMetrics());
      }

      if (this.stabilizing) {
        this.stabilizationProgress = Math.min(1, this.stabilizationProgress + dt / 2.0);
        if (this.stabilizationProgress >= 1) {
          this.stabilizing = false;
          this.onCompleteCallback?.(this.getMetrics());
        }
      }
      this.completionAnim = Math.min(1, this.completionAnim + dt * 2.5);
    } else if (this.engine.status === 'LOST' && this.prevStatus !== 'LOST') {
      this.onCompleteCallback?.(this.getMetrics());
    }
    this.prevStatus = this.engine.status;
  }

  render(ctx: CanvasRenderingContext2D, assets: EngineAssets): void {
    ctx.save();
    ctx.clearRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);
    if (this.shakeTimer > 0 && this.screenShakeEnabled) {
      const sx = (Math.random() - 0.5) * 2 * this.shakeIntensity;
      const sy = (Math.random() - 0.5) * 2 * this.shakeIntensity;
      ctx.translate(sx, sy);
    }

    // 1. Level Background
    if (assets.background && assets.background.naturalWidth > 0) {
      ctx.drawImage(assets.background, 0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);
    } else {
      ctx.fillStyle = '#0B1017';
      ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);
    }

    // 2. Industrial Chamber Environment (Conveyor, Workstation, Sorting Bays)
    if (this.level.finalReactorMode) {
      this.renderFinalReactor(ctx);
    }
    this.renderChamberEnvironment(ctx);

    // 2a. Moving Assembly Platform & Calibration Window
    if (this.isMovingActive() || this.stabilizing) {
      this.movingPlatform.render(ctx);
    }

    // 2b. Voltage Surge Zones & Warning Indicators
    if (this.isSurgeActive()) {
      this.surgeSystem.render(ctx, assets.arcPylon);
    }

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

    // 6b. Drifting Fog Layer (clipped below HUD so essential measurements stay legible)
    if (this.isFogActive()) {
      this.fogSystem.render(ctx);
    }

    // 7. HUD & Progressive Tutorial
    this.renderChamberHUD(ctx);
    this.renderTutorialCard(ctx);

    // 8. Briefing / Stabilization / Pause / Win / Lose Overlay
    if (this.briefingOpen) {
      this.renderMissionBriefing(ctx);
    } else if (this.stabilizing) {
      this.renderStabilizationSequence(ctx);
    } else if (this.engine.status !== 'PLAYING') {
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
    const passCount = this.level.polarityMode ? this.positiveRouted : this.successfulCount;
    const rejectCount = this.level.polarityMode ? this.negativeRouted : this.failedCount;
    this.drawSortingBay(ctx, pass, passCount);
    this.drawSortingBay(ctx, reject, rejectCount);

    // Level 3 / Stage 4: Central Relay Switching Mechanism & Activation Beam
    if (this.isPolarityActive() || this.stabilizing) {
      const switchX = ws.x + 165;
      const switchY = ws.y;
      const isPos = this.selectedPolarity === 'POSITIVE';
      const activeColor = isPos ? '#00E5FF' : '#C084FC';
      const targetBay = isPos ? pass : reject;

      // Active Routing Preview Beam
      ctx.strokeStyle = activeColor;
      ctx.lineWidth = this.relayBeamTimer > 0 ? 5 : 2.5;
      ctx.globalAlpha = this.relayBeamTimer > 0 ? 0.95 : 0.55;
      ctx.beginPath();
      ctx.moveTo(ws.x + 92, ws.y);
      ctx.lineTo(switchX, switchY);
      ctx.lineTo(targetBay.x, targetBay.y + targetBay.height / 2);
      ctx.stroke();
      ctx.globalAlpha = 1;

      // Central Switch Hub
      ctx.fillStyle = '#0E1724';
      ctx.strokeStyle = activeColor;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(switchX, switchY, 26, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = activeColor;
      ctx.font = '800 16px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(isPos ? '+' : '−', switchX, switchY);

      ctx.fillStyle = '#94A3B8';
      ctx.font = '600 10px "JetBrains Mono", monospace';
      ctx.fillText('RELAY [1/2]', switchX, switchY + 38);
    }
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
    const headerLabel = this.level.finalReactorMode
      ? `${this.level.code} // ${this.getCurrentStageTitle()}`
      : `${this.level.code} // ${this.level.name}`;
    ctx.fillText(headerLabel, 24, 26);

    ctx.fillStyle = '#00E5FF';
    ctx.font = '600 14px "JetBrains Mono", monospace';
    const polInfo =
      this.isPolarityActive() && conduit?.polarity
        ? ` | ${conduit.polarity === 'POSITIVE' ? 'POS (+)' : 'NEG (-)'}`
        : '';
    const targetLabel = conduit
      ? `TARGET: ${conduit.currentDiameterMm.toFixed(2)} mm ± ${conduit.toleranceMm.toFixed(2)} mm (${conduit.variant.toUpperCase()}${polInfo})`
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
    const visLabel = this.isFogActive() ? `  |  VIS: ${this.fogSystem.visibilityPct}%` : '';
    const routeLabel = this.isPolarityActive()
      ? `  |  ROUTE: ${this.selectedPolarity === 'POSITIVE' ? 'POS (+)' : 'NEG (-)'}`
      : '';
    const winLabel = this.isMovingActive()
      ? `  |  WINDOW: ${this.movingPlatform.isInsideWindow() ? 'READY' : 'WAIT'}`
      : '';
    ctx.fillText(
      `SCORE: ${snap.score}  |  ACC: ${snap.averageAccuracyPct.toFixed(1)}%${visLabel}${routeLabel}${winLabel}`,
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
        ? `${this.level.code} CALIBRATED`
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
    const penaltyText =
      (this.level.surgeZones?.length ?? 0) > 0 || m.hazardPenalties > 0
        ? `   |   HAZARD PENALTIES: ${m.hazardPenalties}`
        : '';
    ctx.fillText(
      `CALIBRATED: ${m.successfulCount}/${m.requiredCount}   |   FAILED: ${m.failedCount}${penaltyText}`,
      LOGICAL_WIDTH / 2,
      cardY + 188
    );

    ctx.fillStyle = '#00E5FF';
    ctx.font = '600 13px "JetBrains Mono", monospace';
    const footer =
      m.status === 'PAUSED'
        ? 'Press P / ESC to Resume  |  Press R to Restart'
        : m.status === 'WON'
          ? `Use CONTINUE below or press R to Replay ${this.level.code}`
          : `Press R to Restart ${this.level.code}`;
    ctx.fillText(footer, LOGICAL_WIDTH / 2, cardY + 244);
  }

  private renderFinalReactor(ctx: CanvasRenderingContext2D): void {
    const ws = this.level.workstationPos;
    const progress = this.successfulCount / Math.max(1, this.level.requiredPassCount);
    const stabilityPct = Math.round(20 + progress * 80);
    const ringColor =
      this.stabilizing || this.engine.status === 'WON'
        ? '#10B981'
        : progress >= 0.6
          ? '#00E5FF'
          : '#F59E0B';

    ctx.save();
    // 4 Radial Energy Transmission Channels
    const channels = [
      { x: 160, y: 150 },
      { x: 160, y: 570 },
      { x: 960, y: 150 },
      { x: 960, y: 570 },
    ];
    for (const ch of channels) {
      ctx.strokeStyle = this.stabilizing ? '#10B981' : ringColor;
      ctx.globalAlpha = this.stabilizing ? 0.75 : 0.25;
      ctx.lineWidth = this.stabilizing ? 4 : 2;
      ctx.beginPath();
      ctx.moveTo(ws.x, ws.y);
      ctx.lineTo(ch.x, ch.y);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    // Rotating Outer Reactor Containment Ring
    ctx.translate(ws.x, ws.y);
    ctx.rotate(this.reactorAngle);
    ctx.strokeStyle = ringColor;
    ctx.lineWidth = 3;
    ctx.setLineDash([28, 14]);
    ctx.beginPath();
    ctx.arc(0, 0, 198, 0, Math.PI * 2);
    ctx.stroke();

    // Counter-Rotating Inner Reactor Ring
    ctx.rotate(-this.reactorAngle * 2.2);
    ctx.strokeStyle = '#A855F7';
    ctx.lineWidth = 2;
    ctx.setLineDash([16, 10]);
    ctx.beginPath();
    ctx.arc(0, 0, 148, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();

    // Reactor Stability Indicator Badge
    ctx.save();
    ctx.fillStyle = 'rgba(11, 16, 23, 0.88)';
    ctx.strokeStyle = ringColor;
    ctx.lineWidth = 1.5;
    ctx.fillRect(ws.x - 105, 92, 210, 26);
    ctx.strokeRect(ws.x - 105, 92, 210, 26);
    ctx.fillStyle = ringColor;
    ctx.font = '700 12px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`REACTOR STABILITY: ${stabilityPct}%`, ws.x, 105);
    ctx.restore();
  }

  private renderMissionBriefing(ctx: CanvasRenderingContext2D): void {
    const b = this.level.briefing;
    if (!b) return;

    ctx.fillStyle = 'rgba(7, 11, 17, 0.88)';
    ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

    const cardW = 760;
    const cardH = 420;
    const cardX = (LOGICAL_WIDTH - cardW) / 2;
    const cardY = (LOGICAL_HEIGHT - cardH) / 2;

    ctx.fillStyle = '#111824';
    ctx.strokeStyle = '#00E5FF';
    ctx.lineWidth = 2.5;
    ctx.fillRect(cardX, cardY, cardW, cardH);
    ctx.strokeRect(cardX, cardY, cardW, cardH);

    ctx.textAlign = 'center';
    ctx.fillStyle = '#F59E0B';
    ctx.font = '800 22px "Orbitron", sans-serif';
    ctx.fillText(b.title, LOGICAL_WIDTH / 2, cardY + 46);

    ctx.fillStyle = '#E2E8F0';
    ctx.font = '500 14px "Inter", sans-serif';
    const words = b.summary.split(' ');
    const summaryLines: string[] = [];
    let currentLine = '';
    for (const w of words) {
      const candidate = currentLine ? `${currentLine} ${w}` : w;
      if (candidate.length > 74 && currentLine) {
        summaryLines.push(currentLine);
        currentLine = w;
      } else {
        currentLine = candidate;
      }
    }
    if (currentLine) summaryLines.push(currentLine);
    summaryLines.slice(0, 3).forEach((line, i) => {
      ctx.fillText(line, LOGICAL_WIDTH / 2, cardY + 86 + i * 22);
    });

    ctx.textAlign = 'left';
    ctx.font = '600 13px "JetBrains Mono", monospace';
    b.stages.forEach((line, idx) => {
      ctx.fillStyle = idx % 2 === 0 ? '#00E5FF' : '#CBD5E1';
      ctx.fillText(line, cardX + 38, cardY + 162 + idx * 34);
    });

    ctx.textAlign = 'center';
    ctx.fillStyle = '#10B981';
    ctx.font = '700 15px "Orbitron", sans-serif';
    ctx.fillText('PRESS SPACE / ENTER OR CLICK START PROTOCOL TO BEGIN', LOGICAL_WIDTH / 2, cardY + 378);
  }

  private renderStabilizationSequence(ctx: CanvasRenderingContext2D): void {
    const pct = Math.round(this.stabilizationProgress * 100);
    ctx.save();
    ctx.fillStyle = 'rgba(11, 16, 23, 0.65)';
    ctx.fillRect(0, 78, LOGICAL_WIDTH, LOGICAL_HEIGHT - 126);

    ctx.textAlign = 'center';
    ctx.fillStyle = '#10B981';
    ctx.font = '800 30px "Orbitron", sans-serif';
    ctx.fillText('REACTOR SYNCHRONIZATION IN PROGRESS', LOGICAL_WIDTH / 2, 220);

    ctx.fillStyle = '#00E5FF';
    ctx.font = '700 18px "JetBrains Mono", monospace';
    ctx.fillText(
      `LINKING RELAYS (+) / (-)  |  STABILIZING CORE: ${pct}%`,
      LOGICAL_WIDTH / 2,
      265
    );
    ctx.restore();
  }
}
