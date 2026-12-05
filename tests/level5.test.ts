import test from 'node:test';
import assert from 'node:assert/strict';

import { SaveManager, type StorageLike } from '../src/core/SaveManager.ts';
import { ChamberSession } from '../src/levels/ChamberSession.ts';
import { getLevelById } from '../src/levels/index.ts';

function createMemoryStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => {
      map.set(k, v);
    },
  };
}

test('Level 5: SaveManager persists progression and handles invalid/corrupted save data safely', () => {
  const storage = createMemoryStorage();
  const mgr = new SaveManager(storage);

  // Missing data -> safe defaults
  const initial = mgr.load();
  assert.equal(initial.unlockedLevel, 1);
  assert.equal(initial.campaignCompleted, false);

  // Record Level 1 & Level 5 completion
  mgr.recordLevelCompletion(1, {
    score: 1400,
    averageAccuracyPct: 92.5,
    stars: 3,
    successfulCount: 5,
    failedCount: 0,
    hazardPenalties: 0,
    elapsedTimeSec: 42.3,
  });
  let loaded = mgr.load();
  assert.equal(loaded.unlockedLevel, 2);
  assert.equal(loaded.levels[1].bestScore, 1400);

  mgr.recordLevelCompletion(5, {
    score: 3200,
    averageAccuracyPct: 95.0,
    stars: 3,
    successfulCount: 10,
    failedCount: 0,
    hazardPenalties: 0,
    elapsedTimeSec: 98.4,
  });
  loaded = mgr.load();
  assert.equal(loaded.campaignCompleted, true);
  assert.equal(loaded.levels[5].stars, 3);

  // Corrupted JSON -> safe fallback without throwing
  storage.setItem('conduit_caliper_save_v1', '{not valid json!!!');
  const recovered = mgr.load();
  assert.equal(recovered.unlockedLevel, 1);
  assert.equal(recovered.campaignCompleted, false);
});

test('Level 5: mission briefing, 5-stage transitions, reactor stabilization, victory, and restart', () => {
  const level5 = getLevelById(5);
  let completedCalls = 0;
  const session = new ChamberSession(level5, () => {
    completedCalls += 1;
  });

  // Starts with mission briefing open
  assert.equal(session.briefingOpen, true);
  session.dismissBriefing();
  assert.equal(session.briefingOpen, false);

  for (let i = 0; i < 10; i++) {
    const expectedStage = Math.floor(i / 2) + 1;
    assert.equal(session.getCurrentStageNumber(), expectedStage);

    // Slide conduit into workstation
    for (let t = 0; t < 30; t++) session.update(0.05);

    if (expectedStage === 5) {
      let guard = 0;
      while (!session.movingPlatform.isInsideWindow() && guard < 200) {
        session.update(0.05);
        guard += 1;
      }
      assert.equal(session.movingPlatform.isInsideWindow(), true);
    }

    const conduit = session.engine.activeConduit!;
    if (expectedStage === 4 && conduit.polarity) {
      session.setPolarity(conduit.polarity);
    }

    session.engine.caliper.setAperture(conduit.currentDiameterMm);
    const gap = session.engine.caliper.getJawGapCenter();
    session.moveCaliper(conduit.x - gap.x, conduit.y - gap.y);

    const res = session.lockAndMeasure();
    assert.equal(res?.status, 'PASS');

    // Advance past 0.65s transition timer
    session.update(0.7);
  }

  // Enters reactor stabilization before firing completion callback
  assert.equal(session.engine.status, 'WON');
  assert.equal(session.stabilizing, true);
  assert.equal(completedCalls, 0);

  // Complete 2.0s stabilization sequence
  for (let s = 0; s < 45; s++) {
    session.update(0.05);
  }
  assert.equal(session.stabilizing, false);
  assert.equal(completedCalls, 1);

  const metrics = session.getMetrics();
  assert.equal(metrics.successfulCount, 10);
  assert.equal(metrics.stars, 3);
  assert.ok(metrics.score > 2000);
  assert.ok(metrics.elapsedTimeSec > 0);

  // Clean restart
  session.restart();
  assert.equal(session.engine.status, 'PLAYING');
  assert.equal(session.briefingOpen, true);
  assert.equal(session.successfulCount, 0);
  assert.equal(session.stabilizing, false);
});
