import test from 'node:test';
import assert from 'node:assert/strict';

import { DriftingFogSystem } from '../src/effects/DriftingFogSystem.ts';
import { VoltageSurgeSystem } from '../src/effects/VoltageSurgeSystem.ts';
import { ChamberSession } from '../src/levels/ChamberSession.ts';
import { getLevelById } from '../src/levels/index.ts';

test('Level 2: VoltageSurgeSystem cycles IDLE -> WARNING -> ACTIVE -> IDLE and checks collision only when ACTIVE', () => {
  const sys = new VoltageSurgeSystem([
    {
      id: 'test-surge',
      label: 'TEST BUS',
      zone: { x: 200, y: 200, width: 100, height: 100 },
      idleDuration: 2.0,
      warningDuration: 1.0,
      activeDuration: 1.0,
      initialOffset: 0,
    },
  ]);

  const caliperBox = { x: 220, y: 220, width: 40, height: 40 };

  assert.equal(sys.generators[0].state, 'IDLE');
  assert.equal(sys.checkCollision(caliperBox), null);

  const warnEv = sys.update(2.1);
  assert.equal(sys.generators[0].state, 'WARNING');
  assert.equal(warnEv.enteredWarning, true);
  assert.equal(sys.checkCollision(caliperBox), null);

  const actEv = sys.update(1.0);
  assert.equal(sys.generators[0].state, 'ACTIVE');
  assert.equal(actEv.enteredActive, true);
  assert.ok(sys.checkCollision(caliperBox));

  sys.update(1.0);
  assert.equal(sys.generators[0].state, 'IDLE');
  assert.equal(sys.checkCollision(caliperBox), null);
});

test('Level 2: DriftingFogSystem stays within density bounds and preserves visibility', () => {
  const fog = new DriftingFogSystem({
    enabled: true,
    minDensity: 0.14,
    maxDensity: 0.62,
    cycleHz: 0.25,
    driftSpeedPx: 26,
  });

  for (let i = 0; i < 40; i++) {
    fog.update(0.1);
    assert.ok(fog.currentDensity >= 0.14 && fog.currentDensity <= 0.62);
    assert.ok(fog.visibilityPct >= 38 && fog.visibilityPct <= 86);
  }
});

test('Level 2: ChamberSession applies surge hazard penalty with fair recovery cooldown', () => {
  const level2 = getLevelById(2);
  const session = new ChamberSession(level2);

  // Move caliper into upper busbar surge zone (x: 240..880, y: 132..206)
  session.engine.caliper.x = 300;
  session.engine.caliper.y = 140;

  // Advance until upper-bus becomes ACTIVE (idle 4.5 + warning 1.5 = 6.0s)
  for (let i = 0; i < 125; i++) {
    session.update(0.05);
  }

  assert.equal(session.hazardPenalties, 1);
  assert.equal(session.engine.attemptsRemaining, level2.maxAttempts - 1);

  // Immediate next frame should NOT double-penalize due to 1.5s recovery cooldown
  session.update(0.05);
  assert.equal(session.hazardPenalties, 1);
});

test('Level 2: full 6-component calibration yields WON, stars, and clean restart', () => {
  const level2 = getLevelById(2);
  const session = new ChamberSession(level2);
  assert.equal(session.engine.getSnapshot().totalCount, 6);

  // Keep caliper out of upper/lower busbars and calibrate during safe window
  for (let i = 0; i < 6; i++) {
    // Wait for conveyor slide-in
    for (let t = 0; t < 30; t++) session.update(0.05);
    const conduit = session.engine.activeConduit!;
    const gap = session.engine.caliper.getJawGapCenter();
    session.moveCaliper(conduit.x - gap.x, conduit.y - gap.y);
    session.engine.caliper.setAperture(conduit.currentDiameterMm);
    const res = session.lockAndMeasure();
    assert.equal(res?.status, 'PASS');
    session.update(0.7);
  }

  const metrics = session.getMetrics();
  assert.equal(metrics.status, 'WON');
  assert.equal(metrics.successfulCount, 6);
  assert.equal(metrics.failedCount, 0);
  assert.ok(metrics.stars >= 2);
  assert.ok(metrics.score > 0);

  session.restart();
  assert.equal(session.engine.status, 'PLAYING');
  assert.equal(session.successfulCount, 0);
  assert.equal(session.hazardPenalties, 0);
});
