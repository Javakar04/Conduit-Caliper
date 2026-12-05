import test from 'node:test';
import assert from 'node:assert/strict';

import { AudioFeedback } from '../src/core/AudioFeedback.ts';
import { SaveManager, type StorageLike } from '../src/core/SaveManager.ts';
import { SettingsManager } from '../src/core/SettingsManager.ts';
import { ChamberSession } from '../src/levels/ChamberSession.ts';
import { LEVELS } from '../src/levels/index.ts';
import {
  renderCreditsHtml,
  renderHowToPlayHtml,
  renderLevelSelectHtml,
  renderMainMenuHtml,
  renderPauseModalHtml,
  renderSettingsHtml,
} from '../src/ui/MenuScreens.ts';

function createMemoryStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => {
      map.set(k, v);
    },
  };
}

test('QA: SettingsManager persists preferences and recovers from corrupted data', () => {
  const storage = createMemoryStorage();
  const mgr = new SettingsManager(storage);

  const def = mgr.load();
  assert.equal(def.masterVolume, 0.8);
  assert.equal(def.muted, false);
  assert.equal(def.visualQuality, 'HIGH');

  mgr.save({
    masterVolume: 0.5,
    sfxVolume: 0.7,
    musicVolume: 0.2,
    muted: true,
    screenShake: false,
    particlesEnabled: false,
    visualQuality: 'STANDARD',
  });

  const reloaded = mgr.load();
  assert.equal(reloaded.masterVolume, 0.5);
  assert.equal(reloaded.muted, true);
  assert.equal(reloaded.screenShake, false);
  assert.equal(reloaded.particlesEnabled, false);
  assert.equal(reloaded.visualQuality, 'STANDARD');

  storage.setItem('conduit_caliper_settings_v1', 'bad-json');
  assert.equal(mgr.load().masterVolume, 0.8);
});

test('QA: SaveManager sequential unlocking 1 -> 5 and replay preserves best score/stars', () => {
  const storage = createMemoryStorage();
  const saveMgr = new SaveManager(storage);

  for (let id = 1; id <= 5; id++) {
    const data = saveMgr.recordLevelCompletion(id, {
      score: 1000 * id,
      averageAccuracyPct: 88,
      stars: 2,
      successfulCount: 5,
      failedCount: 0,
      hazardPenalties: 0,
      elapsedTimeSec: 30,
    });
    assert.equal(data.unlockedLevel, Math.min(5, id + 1));
    assert.equal(data.campaignCompleted, id === 5);
  }

  // Replaying Sector 1 with lower score must NOT overwrite higher bestScore/stars
  saveMgr.recordLevelCompletion(1, {
    score: 400,
    averageAccuracyPct: 60,
    stars: 1,
    successfulCount: 5,
    failedCount: 2,
    hazardPenalties: 0,
    elapsedTimeSec: 55,
  });
  const afterReplay = saveMgr.load();
  assert.equal(afterReplay.levels[1].bestScore, 1000);
  assert.equal(afterReplay.levels[1].stars, 2);
});

test('QA: MenuScreens render Main Menu, Level Select locking, Settings, How To Play, Credits, Pause', () => {
  const storage = createMemoryStorage();
  const saveMgr = new SaveManager(storage);
  const save = saveMgr.load(); // only level 1 unlocked

  const mainHtml = renderMainMenuHtml(save);
  assert.ok(mainHtml.includes('PLAY CAMPAIGN'));
  assert.ok(mainHtml.includes('LEVEL SELECT'));
  assert.ok(mainHtml.includes('SETTINGS'));
  assert.ok(mainHtml.includes('HOW TO PLAY'));
  assert.ok(mainHtml.includes('CREDITS'));

  const selectHtml = renderLevelSelectHtml(save);
  assert.ok(selectHtml.includes('LAUNCH SECTOR'));
  assert.ok(selectHtml.includes('LOCKED'));
  assert.ok(selectHtml.includes('disabled'));

  const settingsMgr = new SettingsManager(storage);
  const settingsHtml = renderSettingsHtml(settingsMgr.load(), false);
  assert.ok(settingsHtml.includes('MASTER VOLUME'));
  assert.ok(settingsHtml.includes('FULLSCREEN MODE'));

  assert.ok(renderHowToPlayHtml().includes('0.05 mm'));
  assert.ok(renderCreditsHtml().includes('JAVAKAR S'));
  assert.ok(renderPauseModalHtml('SECTOR 01 // CALIBRATION CHAMBER', settingsMgr.load()).includes('RESUME'));
});

test('QA: All 5 levels have consistent briefings, and PAUSED freezes elapsedTimeSec', () => {
  assert.equal(LEVELS.length, 5);
  for (const lvl of LEVELS) {
    assert.ok(lvl.briefing);
    assert.ok(lvl.briefing.title.length > 0);
    assert.ok(lvl.briefing.summary.length > 0);
    assert.ok(lvl.briefing.stages.length >= 3);
  }

  const session = new ChamberSession(LEVELS[0]);
  session.update(0.5);
  const tBeforePause = session.elapsedTimeSec;
  assert.ok(tBeforePause > 0);

  session.togglePause();
  assert.equal(session.engine.status, 'PAUSED');
  session.update(2.0);
  assert.equal(session.elapsedTimeSec, tBeforePause);

  const audio = new AudioFeedback();
  audio.applySettings({
    masterVolume: 0.5,
    sfxVolume: 0.6,
    musicVolume: 0.3,
    muted: true,
    screenShake: true,
    particlesEnabled: true,
    visualQuality: 'HIGH',
  });
  assert.equal(audio.muted, true);
  assert.equal(audio.masterVolume, 0.5);
  audio.destroy();
});
