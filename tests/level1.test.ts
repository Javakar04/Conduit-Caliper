import test from 'node:test';
import assert from 'node:assert/strict';

import { ChamberSession } from '../src/levels/ChamberSession.ts';
import { getLevelById } from '../src/levels/index.ts';

test('Level 1: builds 5 varied components with valid targets and conveyor spawns', () => {
  const level1 = getLevelById(1);
  const session = new ChamberSession(level1);
  const first = session.engine.activeConduit;
  assert.ok(first);
  assert.equal(first.variant, 'standard');
  assert.equal(first.state, 'INCOMING');
  assert.equal(session.engine.getSnapshot().totalCount, 5);
});

test('Level 1: progressive tutorial advances MOVE -> COARSE_JAW -> FINE_JAW -> LOCK -> FEEDBACK', () => {
  const level1 = getLevelById(1);
  const session = new ChamberSession(level1);

  assert.equal(session.tutorial.step, 'MOVE');

  // Slide incoming conduit into workstation
  for (let i = 0; i < 30; i++) session.update(0.05);
  const conduit = session.engine.activeConduit!;
  assert.equal(conduit.state, 'ACTIVE');

  // Move caliper over conduit -> COARSE_JAW
  const gap = session.engine.caliper.getJawGapCenter();
  session.moveCaliper(conduit.x - gap.x, conduit.y - gap.y);
  assert.equal(session.tutorial.step, 'COARSE_JAW');

  // Coarse jaw adjust -> FINE_JAW
  session.adjustAperture(0.25);
  assert.equal(session.tutorial.step, 'FINE_JAW');

  // Fine jaw adjust -> LOCK
  session.adjustAperture(0.05);
  assert.equal(session.tutorial.step, 'LOCK');

  // Lock & calibrate -> FEEDBACK
  session.engine.caliper.setAperture(conduit.currentDiameterMm);
  const res = session.lockAndMeasure();
  assert.equal(res?.status, 'PASS');
  assert.equal(session.tutorial.step, 'FEEDBACK');
  assert.equal(session.successfulCount, 1);
});

test('Level 1: full 5-component completion yields WON, stars, and clean restart', () => {
  const level1 = getLevelById(1);
  const session = new ChamberSession(level1);
  session.tutorial.skip();

  for (let i = 0; i < 5; i++) {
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
  assert.equal(metrics.successfulCount, 5);
  assert.equal(metrics.failedCount, 0);
  assert.equal(metrics.stars, 3);
  assert.ok(metrics.score > 0);

  session.restart();
  assert.equal(session.engine.status, 'PLAYING');
  assert.equal(session.successfulCount, 0);
  assert.equal(session.tutorial.step, 'MOVE');
});
