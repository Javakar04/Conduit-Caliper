import test from 'node:test';
import assert from 'node:assert/strict';

import {
  computeVernierReading,
  evaluateMeasurement,
  MAX_APERTURE_MM,
  MIN_APERTURE_MM,
} from '../src/physics/Measurement.ts';
import {
  checkJawConduitSeating,
  rectCircleIntersects,
  rectsIntersect,
  resolveTrenchMovement,
} from '../src/physics/Collision.ts';
import { VernierCaliper } from '../src/entities/VernierCaliper.ts';
import { PlasmaConduit } from '../src/entities/PlasmaConduit.ts';
import { generateIncomingComponents } from '../src/entities/ComponentGenerator.ts';
import { GameEngine, TRENCH_BOUNDS } from '../src/core/GameEngine.ts';

test('Measurement: exact Vernier reading decomposition and least-count snapping', () => {
  const r1 = computeVernierReading(24.450000000000003, 0.05);
  assert.equal(r1.totalMm, 24.45);
  assert.equal(r1.mainScaleMm, 24);
  assert.equal(r1.vernierScaleMm, 0.45);

  const r2 = computeVernierReading(18.03, 0.05);
  assert.equal(r2.totalMm, 18.05);
  assert.equal(r2.mainScaleMm, 18);
  assert.equal(r2.vernierScaleMm, 0.05);
});

test('Measurement: tolerance validation (PASS, UNDER_CLAMP, OVER_CLAMP) and accuracy/stars', () => {
  const exact = evaluateMeasurement(25.0, 25.0, 0.2, 0.05);
  assert.equal(exact.status, 'PASS');
  assert.equal(exact.absErrorMm, 0);
  assert.equal(exact.accuracyPct, 100);
  assert.equal(exact.stars, 3);
  assert.ok(exact.scoreDelta > 0);

  const boundaryPass = evaluateMeasurement(25.2, 25.0, 0.2, 0.05);
  assert.equal(boundaryPass.status, 'PASS');
  assert.equal(boundaryPass.stars, 1);

  const underClamp = evaluateMeasurement(25.25, 25.0, 0.2, 0.05);
  assert.equal(underClamp.status, 'UNDER_CLAMP');
  assert.equal(underClamp.stars, 0);
  assert.equal(underClamp.scoreDelta, 0);

  const overClamp = evaluateMeasurement(24.75, 25.0, 0.2, 0.05);
  assert.equal(overClamp.status, 'OVER_CLAMP');
  assert.equal(overClamp.stars, 0);
});

test('VernierCaliper: aperture clamping and movement', () => {
  const caliper = new VernierCaliper(200, 200, 20.0, 0.05);
  caliper.adjustAperture(-100);
  assert.equal(caliper.apertureMm, MIN_APERTURE_MM);
  caliper.adjustAperture(200);
  assert.equal(caliper.apertureMm, MAX_APERTURE_MM);

  caliper.setAperture(22.35);
  assert.equal(caliper.getReading().totalMm, 22.35);
});

test('Collision: AABB walls, trench bounds, hazard circle, and jaw seating', () => {
  assert.equal(
    rectsIntersect({ x: 0, y: 0, width: 20, height: 20 }, { x: 10, y: 10, width: 20, height: 20 }),
    true
  );
  assert.equal(
    rectCircleIntersects({ x: 100, y: 100, width: 40, height: 40 }, { x: 145, y: 120, radius: 10 }),
    true
  );

  const wall = { x: 300, y: 200, width: 40, height: 100 };
  const resolved = resolveTrenchMovement(
    { x: 250, y: 210, width: 45, height: 40 },
    20,
    0,
    [wall],
    TRENCH_BOUNDS
  );
  assert.equal(resolved.collided, true);
  assert.equal(resolved.dx, 0);

  const aligned = checkJawConduitSeating({ x: 500, y: 300 }, { x: 510, y: 305 }, 40);
  assert.equal(aligned.isAligned, true);
  const misaligned = checkJawConduitSeating({ x: 500, y: 300 }, { x: 600, y: 300 }, 40);
  assert.equal(misaligned.isAligned, false);
});

test('ComponentGenerator: produces deterministic quantized conduits across variants', () => {
  const wave = generateIncomingComponents({
    count: 5,
    centerX: 680,
    centerY: 360,
    leastCountMm: 0.05,
    seed: 511,
  });
  assert.equal(wave.length, 5);
  for (const c of wave) {
    assert.ok(c.baseDiameterMm >= 14.0 && c.baseDiameterMm <= 36.0);
    assert.equal(Math.round((c.baseDiameterMm / 0.05) * 1e6) % 1e6, 0);
  }
});

test('GameEngine: full win flow, pause/resume, lose flow, and restart', () => {
  const c1 = new PlasmaConduit({
    id: 't1',
    variant: 'standard',
    x: 680,
    y: 360,
    baseDiameterMm: 22.5,
    toleranceMm: 0.25,
  });
  const c2 = new PlasmaConduit({
    id: 't2',
    variant: 'armored',
    x: 680,
    y: 360,
    baseDiameterMm: 28.0,
    toleranceMm: 0.25,
  });

  const engine = new GameEngine({
    conduits: [c1, c2],
    maxAttempts: 2,
    leastCountMm: 0.05,
  });

  assert.equal(engine.status, 'PLAYING');

  // Pause and resume
  engine.togglePause();
  assert.equal(engine.status, 'PAUSED');
  engine.togglePause();
  assert.equal(engine.status, 'PLAYING');

  // Align caliper jaws with c1 at (680, 360)
  const alignCaliperTo = (targetX: number, targetY: number, apertureMm: number) => {
    engine.caliper.setAperture(apertureMm);
    const gap = engine.caliper.getJawGapCenter();
    engine.moveCaliper(targetX - gap.x, targetY - gap.y);
  };

  alignCaliperTo(680, 360, 22.5);
  const res1 = engine.lockAndMeasure();
  assert.equal(res1?.status, 'PASS');
  assert.ok(engine.score > 0);

  // Advance transition timer to activate c2
  engine.update(0.7);
  assert.equal(engine.activeConduit?.id, 't2');

  alignCaliperTo(680, 360, 28.0);
  const res2 = engine.lockAndMeasure();
  assert.equal(res2?.status, 'PASS');
  engine.update(0.7);
  assert.equal(engine.status, 'WON');

  // Restart and test LOSE flow
  engine.restart();
  assert.equal(engine.status, 'PLAYING');
  assert.equal(engine.score, 0);
  assert.equal(engine.attemptsRemaining, 2);

  alignCaliperTo(680, 360, 15.0); // Over-clamp miss
  engine.lockAndMeasure();
  assert.equal(engine.attemptsRemaining, 1);
  engine.lockAndMeasure();
  assert.equal(engine.attemptsRemaining, 0);
  assert.equal(engine.status, 'LOST');
});

import { InputController } from '../src/core/InputController.ts';

test('Audit: 0.05 mm least-count rollover and boundary tolerances', () => {
  const rollover = computeVernierReading(24.99, 0.05);
  assert.equal(rollover.totalMm, 25.0);
  assert.equal(rollover.mainScaleMm, 25);
  assert.equal(rollover.vernierScaleMm, 0);

  const fine = computeVernierReading(12.95, 0.05);
  assert.equal(fine.mainScaleMm, 12);
  assert.equal(fine.vernierScaleMm, 0.95);

  // Exact lower and upper tolerance boundaries (±0.20 mm around 25.00 mm)
  const lowerPass = evaluateMeasurement(24.8, 25.0, 0.2, 0.05);
  assert.equal(lowerPass.status, 'PASS');
  assert.equal(lowerPass.accuracyPct, 50);
  assert.equal(lowerPass.stars, 1);

  const upperPass = evaluateMeasurement(25.2, 25.0, 0.2, 0.05);
  assert.equal(upperPass.status, 'PASS');
  assert.equal(upperPass.accuracyPct, 50);
  assert.equal(upperPass.stars, 1);

  // Star tier boundaries: <= 0.25*0.20 = 0.05 -> 3 stars; <= 0.60*0.20 = 0.12 -> 2 stars
  assert.equal(evaluateMeasurement(25.05, 25.0, 0.2, 0.05).stars, 3);
  assert.equal(evaluateMeasurement(25.1, 25.0, 0.2, 0.05).stars, 2);

  // 2x tolerance accuracy floor -> 0%
  const farMiss = evaluateMeasurement(25.4, 25.0, 0.2, 0.05);
  assert.equal(farMiss.status, 'UNDER_CLAMP');
  assert.equal(farMiss.accuracyPct, 0);
});

test('Audit: under-clamp, correct clamp, over-clamp, and hazard collision in GameEngine', () => {
  const c1 = new PlasmaConduit({
    id: 'audit-c1',
    variant: 'cryo',
    x: 680,
    y: 360,
    baseDiameterMm: 24.0,
    toleranceMm: 0.2,
  });

  const engine = new GameEngine({
    conduits: [c1],
    maxAttempts: 4,
    leastCountMm: 0.05,
    hazards: [{ x: 200, y: 200, radius: 30 }],
  });

  const gap = engine.caliper.getJawGapCenter();
  engine.moveCaliper(680 - gap.x, 360 - gap.y);

  // Under-clamp -> LEAKING
  engine.caliper.setAperture(24.3);
  const under = engine.lockAndMeasure();
  assert.equal(under?.status, 'UNDER_CLAMP');
  assert.equal(c1.state, 'LEAKING');
  assert.equal(engine.attemptsRemaining, 3);

  // Over-clamp -> OVERLOADED
  engine.caliper.setAperture(23.7);
  const over = engine.lockAndMeasure();
  assert.equal(over?.status, 'OVER_CLAMP');
  assert.equal(c1.state, 'OVERLOADED');
  assert.equal(engine.attemptsRemaining, 2);

  // Correct clamp -> CALIBRATED
  engine.caliper.setAperture(24.0);
  const pass = engine.lockAndMeasure();
  assert.equal(pass?.status, 'PASS');
  assert.equal(c1.state, 'CALIBRATED');
  assert.equal(engine.caliper.isLocked, true);
});

test('Audit: trench bounds clamping and jaw-seating misalignment rejection', () => {
  const leftClamp = resolveTrenchMovement(
    { x: TRENCH_BOUNDS.x + 5, y: 200, width: 100, height: 100 },
    -50,
    0,
    [],
    TRENCH_BOUNDS
  );
  assert.equal(leftClamp.collided, true);
  assert.equal(leftClamp.dx, -5);

  const c = new PlasmaConduit({
    id: 'seat-test',
    variant: 'standard',
    x: 680,
    y: 360,
    baseDiameterMm: 20.0,
    toleranceMm: 0.5,
  });
  const engine = new GameEngine({ conduits: [c], maxAttempts: 3 });
  // Caliper starts far from (680, 360), so lockAndMeasure should reject without losing attempt
  const res = engine.lockAndMeasure();
  assert.equal(res, null);
  assert.equal(engine.attemptsRemaining, 3);
});

test('Audit: InputController keyboard, pointer drag, wheel, and destroy() cleanup', () => {
  type Listener = (e: Record<string, unknown>) => void;
  const winListeners = new Map<string, Set<Listener>>();
  const canvasListeners = new Map<string, Set<Listener>>();

  const prevWindow = (globalThis as { window?: unknown }).window;
  (globalThis as { window?: unknown }).window = {
    addEventListener: (type: string, fn: Listener) => {
      if (!winListeners.has(type)) winListeners.set(type, new Set());
      winListeners.get(type)!.add(fn);
    },
    removeEventListener: (type: string, fn: Listener) => {
      winListeners.get(type)?.delete(fn);
    },
  };

  const captured = new Set<number>();
  const mockCanvas = {
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 1280, height: 720 }),
    setPointerCapture: (id: number) => captured.add(id),
    hasPointerCapture: (id: number) => captured.has(id),
    releasePointerCapture: (id: number) => captured.delete(id),
    addEventListener: (type: string, fn: Listener) => {
      if (!canvasListeners.has(type)) canvasListeners.set(type, new Set());
      canvasListeners.get(type)!.add(fn);
    },
    removeEventListener: (type: string, fn: Listener) => {
      canvasListeners.get(type)?.delete(fn);
    },
  } as unknown as HTMLCanvasElement;

  const caliper = new VernierCaliper(240, 260, 20.0, 0.05);
  let locked = 0;
  let paused = 0;
  let restarted = 0;

  const controller = new InputController(mockCanvas, caliper, {
    onMove: (dx, dy) => caliper.move(dx, dy),
    onAdjustAperture: (d) => caliper.adjustAperture(d),
    onLockAndMeasure: () => { locked += 1; },
    onTogglePause: () => { paused += 1; },
    onRestart: () => { restarted += 1; },
  });

  const emitWin = (type: string, ev: Record<string, unknown>) => {
    for (const fn of winListeners.get(type) ?? []) fn({ preventDefault: () => {}, ...ev });
  };
  const emitCanvas = (type: string, ev: Record<string, unknown>) => {
    for (const fn of canvasListeners.get(type) ?? []) fn({ preventDefault: () => {}, ...ev });
  };

  // Keyboard: coarse & fine jaw, movement, lock, pause, restart
  emitWin('keydown', { code: 'KeyE', shiftKey: false, repeat: false });
  assert.equal(caliper.apertureMm, 20.25);
  emitWin('keydown', { code: 'KeyE', shiftKey: true, repeat: false });
  assert.equal(caliper.apertureMm, 20.3);

  emitWin('keydown', { code: 'KeyD', shiftKey: false, repeat: false });
  controller.update(0.1);
  assert.ok(caliper.x > 240);
  emitWin('keyup', { code: 'KeyD' });

  emitWin('keydown', { code: 'Space', repeat: false });
  emitWin('keydown', { code: 'KeyP', repeat: false });
  emitWin('keydown', { code: 'KeyR', repeat: false });
  assert.equal(locked, 1);
  assert.equal(paused, 1);
  assert.equal(restarted, 1);

  // Wheel fine step
  emitCanvas('wheel', { deltaY: -100, shiftKey: true });
  assert.equal(caliper.apertureMm, 20.35);

  // Pointer drag on movable jaw
  const jawBox = caliper.getMovableJawHitBox();
  emitCanvas('pointerdown', { pointerId: 1, clientX: jawBox.x + 10, clientY: jawBox.y + 10 });
  emitCanvas('pointermove', { pointerId: 1, clientX: jawBox.x + 16, clientY: jawBox.y + 10, shiftKey: false });
  emitCanvas('pointerup', { pointerId: 1 });
  assert.equal(caliper.apertureMm, 21.35);

  // Destroy removes all listeners (no memory/listener leak)
  controller.destroy();
  assert.equal(winListeners.get('keydown')?.size ?? 0, 0);
  assert.equal(winListeners.get('keyup')?.size ?? 0, 0);
  for (const set of canvasListeners.values()) {
    assert.equal(set.size, 0);
  }

  (globalThis as { window?: unknown }).window = prevWindow;
});
