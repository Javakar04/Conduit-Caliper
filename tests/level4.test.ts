import test from 'node:test';
import assert from 'node:assert/strict';

import { MovingPlatformSystem } from '../src/effects/MovingPlatformSystem.ts';
import { ChamberSession } from '../src/levels/ChamberSession.ts';
import { getLevelById } from '../src/levels/index.ts';

test('Level 4: MovingPlatformSystem respects minX/maxX boundaries and frame-rate independence', () => {
  const mkPlatform = () =>
    new MovingPlatformSystem({
      enabled: true,
      minX: 280,
      maxX: 840,
      y: 360,
      platformWidth: 120,
      platformHeight: 22,
      windowMinX: 430,
      windowMaxX: 690,
      baseSpeedPx: 100,
    });

  const p60 = mkPlatform();
  const p20 = mkPlatform();

  // 2.0 seconds total at 60Hz vs 20Hz -> identical position under LINEAR pattern
  for (let i = 0; i < 120; i++) p60.update(1 / 60);
  for (let i = 0; i < 40; i++) p20.update(1 / 20);
  assert.ok(Math.abs(p60.x - p20.x) < 1e-6);

  // Advance further to verify boundary bounce stays within [minX, maxX]
  for (let i = 0; i < 200; i++) {
    p60.update(0.05);
    assert.ok(p60.x >= 280 && p60.x <= 840);
  }
});

test('Level 4: rejects locking outside calibration window without unfair penalty', () => {
  const level4 = getLevelById(4);
  const session = new ChamberSession(level4);

  // Slide conduit in
  for (let i = 0; i < 30; i++) session.update(0.05);

  // Advance until platform is outside calibration window [430, 690]
  while (session.movingPlatform.isInsideWindow()) {
    session.update(0.05);
  }

  const conduit = session.engine.activeConduit!;
  const gap = session.engine.caliper.getJawGapCenter();
  session.moveCaliper(conduit.x - gap.x, conduit.y - gap.y);
  session.engine.caliper.setAperture(conduit.currentDiameterMm);

  const res = session.lockAndMeasure();
  assert.equal(res, null);
  assert.equal(session.engine.attemptsRemaining, level4.maxAttempts);
});

test('Level 4: timing-sensitive 6-stage calibration inside window yields WON and clean restart', () => {
  const level4 = getLevelById(4);
  const session = new ChamberSession(level4);
  assert.equal(session.engine.getSnapshot().totalCount, 6);

  for (let i = 0; i < 6; i++) {
    for (let t = 0; t < 30; t++) session.update(0.05);

    // Wait until moving platform enters calibration window [430, 690]
    let guard = 0;
    while (!session.movingPlatform.isInsideWindow() && guard < 200) {
      session.update(0.05);
      guard += 1;
    }
    assert.equal(session.movingPlatform.isInsideWindow(), true);

    const conduit = session.engine.activeConduit!;
    session.engine.caliper.setAperture(conduit.currentDiameterMm);
    const gap = session.engine.caliper.getJawGapCenter();
    session.moveCaliper(conduit.x - gap.x, conduit.y - gap.y);

    const res = session.lockAndMeasure();
    assert.equal(res?.status, 'PASS');
    session.update(0.7);
  }

  const metrics = session.getMetrics();
  assert.equal(metrics.status, 'WON');
  assert.equal(metrics.successfulCount, 6);
  assert.equal(metrics.stars, 3);

  session.restart();
  assert.equal(session.engine.status, 'PLAYING');
  assert.equal(session.successfulCount, 0);
  assert.equal(session.movingPlatform.x, (280 + 840) / 2);
});
