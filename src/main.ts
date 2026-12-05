import './styles/theme.css';
import { preloadAllAssets, type LoadedAssetRecord } from './core/AssetLoader.ts';
import {
  LOGICAL_HEIGHT,
  LOGICAL_WIDTH,
  type EngineAssets,
} from './core/GameEngine.ts';
import { GameLoop } from './core/GameLoop.ts';
import { InputController } from './core/InputController.ts';
import { SaveManager } from './core/SaveManager.ts';
import { SettingsManager } from './core/SettingsManager.ts';
import { ChamberSession, type ChamberMetrics } from './levels/ChamberSession.ts';
import { getLevelById, LEVELS } from './levels/index.ts';
import {
  renderCreditsHtml,
  renderHowToPlayHtml,
  renderLevelSelectHtml,
  renderMainMenuHtml,
  renderPauseModalHtml,
  renderSettingsHtml,
} from './ui/MenuScreens.ts';

function buildEngineAssets(
  records: LoadedAssetRecord[],
  bgId: string
): EngineAssets {
  const byId = new Map(records.map((r) => [r.entry.id, r.image]));
  return {
    background: byId.get(bgId),
    caliper: {
      beam: byId.get('caliperBeam'),
      jawFixed: byId.get('caliperJawFixed'),
      jawMovable: byId.get('caliperJawMovable'),
    },
    conduits: {
      standard: byId.get('conduitStandard'),
      armored: byId.get('conduitArmored'),
      harmonic: byId.get('conduitHarmonic'),
      cryo: byId.get('conduitCryo'),
      core: byId.get('conduitCore'),
      relay: byId.get('relayJunction'),
    },
    toleranceRing: byId.get('indicatorTolerance'),
    arcPylon: byId.get('hazardArcPylon'),
    plasmaLeak: byId.get('effectPlasmaLeak'),
    arcOverload: byId.get('effectArcOverload'),
  };
}

function setupCanvas(canvas: HTMLCanvasElement): CanvasRenderingContext2D {
  const dpr = window.devicePixelRatio || 1;
  canvas.width = LOGICAL_WIDTH * dpr;
  canvas.height = LOGICAL_HEIGHT * dpr;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('2D Canvas context unavailable');
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return ctx;
}

function formatTime(sec: number): string {
  const total = Math.max(0, Math.round(sec));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

async function bootstrap(): Promise<void> {
  const app = document.getElementById('app');
  if (!app) return;

  app.innerHTML = `
    <main class="cc-shell">
      <div id="game-shell" class="cc-section" style="padding:14px;position:relative;">
        <div class="cc-section-title" style="margin-bottom:10px;flex-wrap:wrap;gap:10px;">
          <div style="display:flex;align-items:center;gap:12px;">
            <img src="./assets/ui/logo-conduit-caliper.svg" alt="Conduit Caliper" style="height:40px;width:auto;" />
            <span id="header-sector-title">SECTOR 01 // CALIBRATION CHAMBER</span>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button id="btn-menu" class="cc-btn" type="button">MAIN MENU</button>
            <button id="btn-start-protocol" class="cc-btn cc-btn-primary" type="button" style="display:none;">START PROTOCOL</button>
            <button id="btn-skip-tut" class="cc-btn" type="button">SKIP TUTORIAL</button>
            <button id="btn-pol-pos" class="cc-btn" type="button" style="display:none;">+ POS (1)</button>
            <button id="btn-pol-neg" class="cc-btn" type="button" style="display:none;">- NEG (2)</button>
            <button id="btn-mute" class="cc-btn" type="button">AUDIO: ON</button>
            <button id="btn-pause" class="cc-btn" type="button">PAUSE (P)</button>
            <button id="btn-restart" class="cc-btn" type="button">RESTART (R)</button>
            <button id="btn-continue" class="cc-btn cc-btn-primary" type="button" disabled style="opacity:0.45;cursor:not-allowed;">CONTINUE →</button>
          </div>
        </div>
        <canvas
          id="game-canvas"
          style="width:100%;height:auto;display:block;border-radius:8px;border:1px solid #38485C;background:#0B1017;cursor:grab;"
        ></canvas>
        <div id="modal-overlay" class="cc-modal-overlay"></div>
      </div>
    </main>
  `;

  const shellEl = document.getElementById('game-shell') as HTMLDivElement;
  const canvas = document.getElementById('game-canvas') as HTMLCanvasElement;
  const ctx = setupCanvas(canvas);
  const modalOverlay = document.getElementById('modal-overlay') as HTMLDivElement;

  window.addEventListener('resize', () => {
    setupCanvas(canvas);
  });

  const saveManager = new SaveManager();
  const settingsManager = new SettingsManager();
  let settings = settingsManager.load();
  const report = await preloadAllAssets();

  const headerTitle = document.getElementById('header-sector-title') as HTMLSpanElement;
  const btnMenu = document.getElementById('btn-menu') as HTMLButtonElement;
  const btnStartProtocol = document.getElementById('btn-start-protocol') as HTMLButtonElement;
  const btnContinue = document.getElementById('btn-continue') as HTMLButtonElement;
  const btnSkipTut = document.getElementById('btn-skip-tut') as HTMLButtonElement;
  const btnPolPos = document.getElementById('btn-pol-pos') as HTMLButtonElement;
  const btnPolNeg = document.getElementById('btn-pol-neg') as HTMLButtonElement;
  const btnMute = document.getElementById('btn-mute') as HTMLButtonElement;
  const btnPause = document.getElementById('btn-pause') as HTMLButtonElement;
  const btnRestart = document.getElementById('btn-restart') as HTMLButtonElement;

  const urlLevelParam = Number(new URLSearchParams(window.location.search).get('level'));
  const hasExplicitLevel = urlLevelParam >= 1 && urlLevelParam <= 5;
  let currentLevelId = hasExplicitLevel ? urlLevelParam : 1;
  let session: ChamberSession;
  let assets: EngineAssets;
  let input: InputController | null = null;

  const syncAudioUI = () => {
    session?.applySettings(settings);
    btnMute.textContent = settings.muted ? 'AUDIO: OFF' : 'AUDIO: ON';
  };

  const syncPauseButton = () => {
    btnPause.textContent = session.engine.status === 'PAUSED' ? 'RESUME (P)' : 'PAUSE (P)';
  };

  const syncPolarityButtons = () => {
    const isPos = session.selectedPolarity === 'POSITIVE';
    btnPolPos.style.borderColor = isPos ? '#00E5FF' : '#38485C';
    btnPolPos.style.color = isPos ? '#00E5FF' : '#E2E8F0';
    btnPolNeg.style.borderColor = !isPos ? '#C084FC' : '#38485C';
    btnPolNeg.style.color = !isPos ? '#C084FC' : '#E2E8F0';
  };

  const syncStageToolbar = () => {
    btnStartProtocol.style.display = session.briefingOpen ? 'inline-block' : 'none';
    const showPol = !session.briefingOpen && session.isPolarityActive();
    btnPolPos.style.display = showPol ? 'inline-block' : 'none';
    btnPolNeg.style.display = showPol ? 'inline-block' : 'none';
  };

  const resetContinueButton = () => {
    btnContinue.disabled = true;
    btnContinue.style.opacity = '0.45';
    btnContinue.style.cursor = 'not-allowed';
    btnContinue.textContent = 'CONTINUE →';
  };

  const showPauseMenu = () => {
    if (session.engine.status !== 'PAUSED') return;
    const def = getLevelById(currentLevelId);
    modalOverlay.innerHTML = renderPauseModalHtml(`${def.code} // ${def.name}`, settings);
    modalOverlay.style.display = 'block';

    document.getElementById('pause-resume')?.addEventListener('click', () => {
      session.audio.playMenuClick();
      session.togglePause();
      modalOverlay.style.display = 'none';
      syncPauseButton();
    });
    document.getElementById('pause-restart')?.addEventListener('click', () => {
      session.audio.playMenuClick();
      modalOverlay.style.display = 'none';
      resetContinueButton();
      session.restart();
      syncPauseButton();
      syncStageToolbar();
    });
    document.getElementById('pause-level-select')?.addEventListener('click', () => {
      session.audio.playMenuClick();
      showLevelSelect();
    });
    document.getElementById('pause-main-menu')?.addEventListener('click', () => {
      session.audio.playMenuClick();
      showMainMenu();
    });

    const volInput = document.getElementById('pause-master-vol') as HTMLInputElement | null;
    volInput?.addEventListener('input', () => {
      settings.masterVolume = Number(volInput.value) / 100;
      settingsManager.save(settings);
      syncAudioUI();
    });

    const muteBtn = document.getElementById('pause-mute') as HTMLButtonElement | null;
    muteBtn?.addEventListener('click', () => {
      settings.muted = !settings.muted;
      settingsManager.save(settings);
      syncAudioUI();
      showPauseMenu();
    });
  };

  const showMainMenu = () => {
    if (session.engine.status === 'PLAYING' && !session.briefingOpen) {
      session.togglePause();
      syncPauseButton();
    }
    const save = saveManager.load();
    modalOverlay.innerHTML = renderMainMenuHtml(save);
    modalOverlay.style.display = 'block';

    document.getElementById('menu-play-campaign')?.addEventListener('click', () => {
      session.audio.playMenuClick();
      session.audio.startAmbientHum();
      const targetId = save.campaignCompleted ? 1 : save.unlockedLevel;
      loadLevel(targetId);
    });
    document.getElementById('menu-level-select')?.addEventListener('click', () => {
      session.audio.playMenuClick();
      showLevelSelect();
    });
    document.getElementById('menu-settings')?.addEventListener('click', () => {
      session.audio.playMenuClick();
      showSettings();
    });
    document.getElementById('menu-how-to-play')?.addEventListener('click', () => {
      session.audio.playMenuClick();
      showHowToPlay();
    });
    document.getElementById('menu-credits')?.addEventListener('click', () => {
      session.audio.playMenuClick();
      showCredits();
    });
  };

  const showLevelSelect = () => {
    const save = saveManager.load();
    modalOverlay.innerHTML = renderLevelSelectHtml(
      save,
      hasExplicitLevel ? urlLevelParam : undefined
    );
    modalOverlay.style.display = 'block';

    document.getElementById('btn-back-main')?.addEventListener('click', () => {
      session.audio.playMenuClick();
      showMainMenu();
    });
    modalOverlay.querySelectorAll<HTMLButtonElement>('[data-launch-level]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (btn.disabled) return;
        const id = Number(btn.dataset.launchLevel);
        session.audio.playMenuClick();
        session.audio.startAmbientHum();
        loadLevel(id);
      });
    });
  };

  const showSettings = () => {
    const isFs = Boolean(document.fullscreenElement);
    modalOverlay.innerHTML = renderSettingsHtml(settings, isFs);
    modalOverlay.style.display = 'block';

    document.getElementById('btn-back-main')?.addEventListener('click', () => {
      session.audio.playMenuClick();
      showMainMenu();
    });

    const bindSlider = (
      id: string,
      valId: string,
      prop: 'masterVolume' | 'sfxVolume' | 'musicVolume'
    ) => {
      const el = document.getElementById(id) as HTMLInputElement | null;
      const lbl = document.getElementById(valId);
      el?.addEventListener('input', () => {
        settings[prop] = Number(el.value) / 100;
        if (lbl) lbl.textContent = `${el.value}%`;
        settingsManager.save(settings);
        syncAudioUI();
      });
    };
    bindSlider('set-master', 'val-master', 'masterVolume');
    bindSlider('set-sfx', 'val-sfx', 'sfxVolume');
    bindSlider('set-music', 'val-music', 'musicVolume');

    document.getElementById('set-mute')?.addEventListener('click', () => {
      settings.muted = !settings.muted;
      settingsManager.save(settings);
      syncAudioUI();
      showSettings();
    });

    document.getElementById('set-fullscreen')?.addEventListener('click', () => {
      if (!document.fullscreenElement) {
        void shellEl.requestFullscreen?.().then(() => showSettings());
      } else {
        void document.exitFullscreen?.().then(() => showSettings());
      }
    });

    document.getElementById('set-shake')?.addEventListener('click', () => {
      settings.screenShake = !settings.screenShake;
      settingsManager.save(settings);
      syncAudioUI();
      showSettings();
    });

    document.getElementById('set-particles')?.addEventListener('click', () => {
      settings.particlesEnabled = !settings.particlesEnabled;
      settingsManager.save(settings);
      syncAudioUI();
      showSettings();
    });

    document.getElementById('set-quality')?.addEventListener('click', () => {
      settings.visualQuality = settings.visualQuality === 'HIGH' ? 'STANDARD' : 'HIGH';
      settingsManager.save(settings);
      syncAudioUI();
      showSettings();
    });
  };

  const showHowToPlay = () => {
    modalOverlay.innerHTML = renderHowToPlayHtml();
    modalOverlay.style.display = 'block';
    document.getElementById('btn-back-main')?.addEventListener('click', () => {
      session.audio.playMenuClick();
      showMainMenu();
    });
  };

  const showCredits = () => {
    modalOverlay.innerHTML = renderCreditsHtml();
    modalOverlay.style.display = 'block';
    document.getElementById('btn-back-main')?.addEventListener('click', () => {
      session.audio.playMenuClick();
      showMainMenu();
    });
  };

  const showFinalVictoryScreen = (latestMetrics: ChamberMetrics) => {
    const save = saveManager.load();
    let totalScore = 0;
    let totalSuccess = 0;
    let totalFail = 0;
    let totalPenalties = 0;
    let totalTime = 0;
    let accSum = 0;
    let accCount = 0;
    let starSum = 0;

    for (const lvl of LEVELS) {
      const rec = save.levels[lvl.id];
      if (rec) {
        totalScore += rec.bestScore;
        totalSuccess += rec.successfulCount;
        totalFail += rec.failedCount;
        totalPenalties += rec.hazardPenalties;
        totalTime += rec.bestTimeSec;
        accSum += rec.bestAccuracyPct;
        accCount += 1;
        starSum += rec.stars;
      }
    }

    const overallAcc = accCount > 0 ? accSum / accCount : latestMetrics.averageAccuracyPct;
    const avgStars = accCount > 0 ? Math.round(starSum / accCount) : latestMetrics.stars;
    const starGlyphs = '★'.repeat(avgStars) + '☆'.repeat(3 - avgStars);

    modalOverlay.innerHTML = `
      <div style="max-width:720px;margin:16px auto;text-align:center;background:#141C27;border:2px solid #10B981;border-radius:12px;padding:28px;">
        <div style="font-family:var(--font-display);font-size:14px;color:#00E5FF;letter-spacing:3px;margin-bottom:6px;">CONDUIT CALIPER</div>
        <div style="font-family:var(--font-display);font-size:30px;color:#10B981;letter-spacing:2px;margin-bottom:6px;">FINAL RELAY RESTORED</div>
        <div style="font-family:var(--font-mono);font-size:14px;color:#FBBF24;letter-spacing:2px;margin-bottom:16px;">ALL FIVE SECTORS OPERATIONAL</div>
        <div style="font-size:34px;color:#FBBF24;margin-bottom:18px;">${starGlyphs}</div>
        <div class="cc-grid" style="grid-template-columns:repeat(auto-fit,minmax(180px,1fr));margin-bottom:22px;text-align:left;">
          <div class="cc-card"><div class="cc-card-meta">TOTAL SCORE</div><div class="cc-card-title" style="font-size:18px;">${totalScore}</div></div>
          <div class="cc-card"><div class="cc-card-meta">OVERALL ACCURACY</div><div class="cc-card-title" style="font-size:18px;">${overallAcc.toFixed(1)}%</div></div>
          <div class="cc-card"><div class="cc-card-meta">SUCCESSFUL / FAILED</div><div class="cc-card-title" style="font-size:18px;">${totalSuccess} / ${totalFail}</div></div>
          <div class="cc-card"><div class="cc-card-meta">HAZARD PENALTIES</div><div class="cc-card-title" style="font-size:18px;">${totalPenalties}</div></div>
          <div class="cc-card"><div class="cc-card-meta">TOTAL TIME</div><div class="cc-card-title" style="font-size:18px;">${formatTime(totalTime)}</div></div>
          <div class="cc-card"><div class="cc-card-meta">SECTOR 05 SCORE</div><div class="cc-card-title" style="font-size:18px;">${latestMetrics.score}</div></div>
        </div>
        <div style="display:flex;gap:12px;justify-content:center;flex-wrap:wrap;">
          <button id="btn-victory-again" class="cc-btn cc-btn-primary" type="button">PLAY AGAIN</button>
          <button id="btn-victory-menu" class="cc-btn" type="button">RETURN TO MAIN MENU</button>
        </div>
      </div>
    `;
    modalOverlay.style.display = 'block';

    document.getElementById('btn-victory-again')?.addEventListener('click', () => {
      session.audio.playMenuClick();
      modalOverlay.style.display = 'none';
      resetContinueButton();
      session.restart();
      syncPauseButton();
      syncStageToolbar();
    });
    document.getElementById('btn-victory-menu')?.addEventListener('click', () => {
      session.audio.playMenuClick();
      showMainMenu();
    });
  };

  const loadLevel = (levelId: number) => {
    modalOverlay.style.display = 'none';
    currentLevelId = levelId;
    const def = getLevelById(levelId);
    assets = buildEngineAssets(report.records, def.backgroundAssetId);
    headerTitle.textContent = `${def.code} // ${def.name}`;
    btnSkipTut.style.display = def.hasTutorial ? 'inline-block' : 'none';
    resetContinueButton();

    input?.destroy();

    session = new ChamberSession(
      def,
      (metrics) => {
        if (metrics.status === 'WON') {
          saveManager.recordLevelCompletion(currentLevelId, metrics);
          btnContinue.disabled = false;
          btnContinue.style.opacity = '1';
          btnContinue.style.cursor = 'pointer';
          btnContinue.textContent =
            currentLevelId < 5 ? `NEXT: SECTOR 0${currentLevelId + 1} →` : 'VICTORY SUMMARY →';
          if (currentLevelId === 5) {
            showFinalVictoryScreen(metrics);
          }
        }
      },
      { showBriefing: true }
    );
    syncAudioUI();
    syncPauseButton();
    syncPolarityButtons();
    syncStageToolbar();

    input = new InputController(canvas, session.engine.caliper, {
      onMove: (dx, dy) => session.moveCaliper(dx, dy),
      onAdjustAperture: (deltaMm) => session.adjustAperture(deltaMm),
      onLockAndMeasure: () => {
        const res = session.lockAndMeasure();
        syncStageToolbar();
        return res;
      },
      onSelectPolarity: (pol) => {
        session.setPolarity(pol);
        syncPolarityButtons();
      },
      onTogglePause: () => {
        if (session.briefingOpen) return;
        session.togglePause();
        syncPauseButton();
        if (session.engine.status === 'PAUSED') {
          showPauseMenu();
        } else {
          modalOverlay.style.display = 'none';
        }
      },
      onRestart: () => {
        modalOverlay.style.display = 'none';
        resetContinueButton();
        session.restart();
        syncPauseButton();
        syncPolarityButtons();
        syncStageToolbar();
      },
    });
  };

  loadLevel(currentLevelId);
  if (!hasExplicitLevel) {
    showMainMenu();
  }

  btnMenu.addEventListener('click', () => {
    session.audio.playMenuClick();
    showMainMenu();
  });

  btnStartProtocol.addEventListener('click', () => {
    session.audio.playMenuClick();
    session.audio.startAmbientHum();
    session.dismissBriefing();
    syncStageToolbar();
  });

  btnPolPos.addEventListener('click', () => {
    session.setPolarity('POSITIVE');
    syncPolarityButtons();
  });

  btnPolNeg.addEventListener('click', () => {
    session.setPolarity('NEGATIVE');
    syncPolarityButtons();
  });

  btnSkipTut.addEventListener('click', () => {
    session.audio.playMenuClick();
    session.tutorial.skip();
  });

  btnMute.addEventListener('click', () => {
    settings.muted = !settings.muted;
    settingsManager.save(settings);
    syncAudioUI();
  });

  btnPause.addEventListener('click', () => {
    if (session.briefingOpen) return;
    session.audio.playMenuClick();
    session.togglePause();
    syncPauseButton();
    if (session.engine.status === 'PAUSED') {
      showPauseMenu();
    } else {
      modalOverlay.style.display = 'none';
    }
  });

  btnRestart.addEventListener('click', () => {
    session.audio.playMenuClick();
    modalOverlay.style.display = 'none';
    resetContinueButton();
    session.restart();
    syncPauseButton();
    syncPolarityButtons();
    syncStageToolbar();
  });

  btnContinue.addEventListener('click', () => {
    if (btnContinue.disabled) return;
    session.audio.playMenuClick();
    if (currentLevelId < 5) {
      loadLevel(currentLevelId + 1);
    } else {
      showFinalVictoryScreen(session.getMetrics());
    }
  });

  const loop = new GameLoop((dt) => {
    input?.update(dt);
    session.update(dt);
    syncStageToolbar();
    session.render(ctx, assets);
  });

  loop.start();
}

void bootstrap();
