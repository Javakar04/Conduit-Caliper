import test from 'node:test';
import assert from 'node:assert/strict';

import { ChamberSession } from '../src/levels/ChamberSession.ts';
import { getLevelById } from '../src/levels/index.ts';

test('Level 3: identifies POSITIVE and NEGATIVE polarity conduits across 6-component wave', () => {
  const level3 = getLevelById(3);
  const session = new ChamberSession(level3);
  assert.equal(level3.polarityMode, true);
  assert.equal(session.engine.getSnapshot().totalCount, 6);
  assert.equal(session.engine.activeConduit?.polarity, 'POSITIVE');
});

test('Level 3: incorrect polarity routing deducts once (no double-penalty) even when width also fails', () => {
  const level3 = getLevelById(3);
  const session = new ChamberSession(level3);

  for (let i = 0; i < 30; i++) session.update(0.05);
  const conduit = session.engine.activeConduit!;
  // Case A: Width PASS, Polarity WRONG -> single attempt deducted
  session.setPolarity('NEGATIVE'); // conduit 1 is POSITIVE
  session.engine.caliper.setAperture(conduit.currentDiameterMm);
  const gap = session.engine.caliper.getJawGapCenter();
  session.moveCaliper(conduit.x - gap.x, conduit.y - gap.y);
  session.lockAndMeasure();
  assert.equal(session.engine.attemptsRemaining, level3.maxAttempts - 1);
  assert.equal(session.failedCount, 1);

  // Case B: Width WRONG AND Polarity WRONG -> still only 1 attempt deducted (no double penalty)
  session.engine.caliper.setAperture(conduit.currentDiameterMm + 5.0);
  const gapB = session.engine.caliper.getJawGapCenter();
  session.moveCaliper(conduit.x - gapB.x, conduit.y - gapB.y);
  session.lockAndMeasure();
  assert.equal(session.engine.attemptsRemaining, level3.maxAttempts - 2);
  assert.equal(session.failedCount, 2);
});

test('Level 3: correct width + matching polarity activates relay, routes +/- counts, completes & restarts', () => {
  const level3 = getLevelById(3);
  const session = new ChamberSession(level3);

  for (let i = 0; i < 6; i++) {
    for (let t = 0; t < 30; t++) session.update(0.05);
    const conduit = session.engine.activeConduit!;
    assert.ok(conduit.polarity);
    session.setPolarity(conduit.polarity);

    session.engine.caliper.setAperture(conduit.currentDiameterMm);
    const gap = session.engine.caliper.getJawGapCenter();
    session.moveCaliper(conduit.x - gap.x, conduit.y - gap.y);

    const res = session.lockAndMeasure();
    assert.equal(res?.status, 'PASS');
    session.update(0.7);
  }

  const metrics = session.getMetrics();
  assert.equal(metrics.status, 'WON');
  assert.equal(session.positiveRouted, 3);
  assert.equal(session.negativeRouted, 3);
  assert.equal(metrics.stars, 3);

  session.restart();
  assert.equal(session.engine.status, 'PLAYING');
  assert.equal(session.positiveRouted, 0);
  assert.equal(session.negativeRouted, 0);
  assert.equal(session.selectedPolarity, 'POSITIVE');
});
