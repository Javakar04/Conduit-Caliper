import type { SaveData } from '../core/SaveManager.ts';
import type { GameSettings } from '../core/SettingsManager.ts';
import { LEVELS } from '../levels/index.ts';

export const APP_VERSION = 'v1.0.0 // G0511';

export function renderMainMenuHtml(save: SaveData): string {
  const continueLabel =
    save.campaignCompleted
      ? 'REPLAY CAMPAIGN'
      : save.unlockedLevel > 1
        ? `PLAY CAMPAIGN (SECTOR 0${save.unlockedLevel})`
        : 'PLAY CAMPAIGN';

  return `
    <div class="cc-menu-stage">
      <div class="cc-reactor-ring-bg"></div>
      <div class="cc-menu-content">
        <img src="./assets/ui/logo-conduit-caliper.svg" alt="Conduit Caliper" class="cc-logo" style="max-width:460px;" />
        <div class="cc-menu-subtitle">
          PRECISION PLASMA-CONDUIT VERNIER CALIBRATION // 5-SECTOR CAMPAIGN
        </div>
        <div class="cc-menu-actions">
          <button id="menu-play-campaign" class="cc-btn cc-btn-primary" type="button">${continueLabel}</button>
          <button id="menu-level-select" class="cc-btn" type="button">LEVEL SELECT</button>
          <button id="menu-settings" class="cc-btn" type="button">SETTINGS</button>
          <button id="menu-how-to-play" class="cc-btn" type="button">HOW TO PLAY</button>
          <button id="menu-credits" class="cc-btn" type="button">CREDITS</button>
        </div>
        <div class="cc-version-tag">${APP_VERSION} &nbsp;|&nbsp; ${
          save.campaignCompleted
            ? 'ALL FIVE SECTORS OPERATIONAL'
            : `SECTOR 0${save.unlockedLevel} UNLOCKED`
        }</div>
      </div>
    </div>
  `;
}

export function renderLevelSelectHtml(save: SaveData, urlUnlockedLevel?: number): string {
  const cards = LEVELS.map((lvl) => {
    const rec = save.levels[lvl.id];
    const unlocked = lvl.id <= save.unlockedLevel || urlUnlockedLevel === lvl.id;
    const completed = Boolean(rec?.completed);
    const stars = rec ? '★'.repeat(rec.stars) + '☆'.repeat(3 - rec.stars) : '☆☆☆';
    const statusBadge = completed
      ? '<span class="cc-badge-pass">COMPLETED</span>'
      : unlocked
        ? '<span class="cc-badge-unlocked">UNLOCKED</span>'
        : '<span class="cc-badge-fail">LOCKED</span>';

    const bestText = rec
      ? `BEST: ${rec.bestScore} pts &nbsp;|&nbsp; ACC: ${rec.bestAccuracyPct.toFixed(1)}%`
      : unlocked
        ? 'No runs recorded yet'
        : `Clear Sector 0${lvl.id - 1} to unlock`;

    return `
      <div class="cc-card" style="border-color:${unlocked ? '#38485C' : '#1E293B'};opacity:${unlocked ? 1 : 0.62};">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">
          <span class="cc-card-title">${lvl.code}</span>
          ${statusBadge}
        </div>
        <div style="font-family:var(--font-display);font-size:15px;color:#F1F5F9;">${lvl.id}. ${lvl.name}</div>
        <div style="font-size:12px;color:#94A3B8;line-height:1.4;min-height:34px;">${lvl.subtitle}</div>
        <div style="color:#FBBF24;font-size:18px;letter-spacing:2px;">${stars}</div>
        <div class="cc-card-meta">${bestText}</div>
        <button class="cc-btn ${unlocked ? 'cc-btn-primary' : ''}" data-launch-level="${lvl.id}" ${unlocked ? '' : 'disabled style="opacity:0.45;cursor:not-allowed;"'}>
          ${completed ? 'REPLAY SECTOR' : unlocked ? 'LAUNCH SECTOR' : 'LOCKED'}
        </button>
      </div>`;
  }).join('');

  return `
    <div style="max-width:1020px;margin:0 auto;">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:18px;flex-wrap:wrap;gap:12px;">
        <div>
          <div style="font-family:var(--font-display);font-size:22px;color:#F59E0B;letter-spacing:2px;">SECTOR SELECT // 5-LEVEL CAMPAIGN</div>
          <div class="cc-card-meta">Select any unlocked sector to calibrate or replay for 3-star precision.</div>
        </div>
        <button id="btn-back-main" class="cc-btn" type="button">← MAIN MENU</button>
      </div>
      <div class="cc-grid">${cards}</div>
    </div>
  `;
}

export function renderSettingsHtml(settings: GameSettings, isFullscreen: boolean): string {
  return `
    <div style="max-width:640px;margin:0 auto;">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:18px;">
        <div style="font-family:var(--font-display);font-size:22px;color:#F59E0B;letter-spacing:2px;">SYSTEM SETTINGS</div>
        <button id="btn-back-main" class="cc-btn" type="button">← BACK</button>
      </div>
      <div class="cc-settings-list">
        <label class="cc-setting-row">
          <span>MASTER VOLUME (<span id="val-master">${Math.round(settings.masterVolume * 100)}%</span>)</span>
          <input id="set-master" type="range" min="0" max="100" value="${Math.round(settings.masterVolume * 100)}" />
        </label>
        <label class="cc-setting-row">
          <span>SFX VOLUME (<span id="val-sfx">${Math.round(settings.sfxVolume * 100)}%</span>)</span>
          <input id="set-sfx" type="range" min="0" max="100" value="${Math.round(settings.sfxVolume * 100)}" />
        </label>
        <label class="cc-setting-row">
          <span>AMBIENT HUM / MUSIC (<span id="val-music">${Math.round(settings.musicVolume * 100)}%</span>)</span>
          <input id="set-music" type="range" min="0" max="100" value="${Math.round(settings.musicVolume * 100)}" />
        </label>
        <div class="cc-setting-row">
          <span>MUTE ALL AUDIO</span>
          <button id="set-mute" class="cc-btn" type="button">${settings.muted ? 'MUTED' : 'UNMUTED'}</button>
        </div>
        <div class="cc-setting-row">
          <span>FULLSCREEN MODE</span>
          <button id="set-fullscreen" class="cc-btn" type="button">${isFullscreen ? 'EXIT FULLSCREEN' : 'ENTER FULLSCREEN'}</button>
        </div>
        <div class="cc-setting-row">
          <span>SCREEN SHAKE</span>
          <button id="set-shake" class="cc-btn" type="button">${settings.screenShake ? 'ENABLED' : 'DISABLED'}</button>
        </div>
        <div class="cc-setting-row">
          <span>PARTICLE EFFECTS</span>
          <button id="set-particles" class="cc-btn" type="button">${settings.particlesEnabled ? 'ENABLED' : 'DISABLED'}</button>
        </div>
        <div class="cc-setting-row">
          <span>VISUAL QUALITY</span>
          <button id="set-quality" class="cc-btn" type="button">${settings.visualQuality}</button>
        </div>
      </div>
    </div>
  `;
}

export function renderHowToPlayHtml(): string {
  return `
    <div style="max-width:760px;margin:0 auto;">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:18px;">
        <div style="font-family:var(--font-display);font-size:22px;color:#00E5FF;letter-spacing:2px;">HOW TO PLAY // VERNIER PROTOCOL</div>
        <button id="btn-back-main" class="cc-btn" type="button">← BACK</button>
      </div>
      <div class="cc-grid" style="grid-template-columns:repeat(auto-fit,minmax(280px,1fr));">
        <div class="cc-card">
          <div class="cc-card-title">1. POSITION &amp; JAW CONTROLS</div>
          <div class="cc-card-meta" style="line-height:1.6;">
            • <strong>WASD / Arrow Keys</strong> or <strong>Drag Caliper Body</strong> to center jaws over the plasma conduit.<br/>
            • <strong>Q / E</strong>, <strong>Mouse Wheel</strong>, or <strong>Drag Movable Jaw</strong> for coarse adjustment.<br/>
            • Hold <strong>SHIFT + Q / E</strong> or <strong>SHIFT + Wheel</strong> for <strong>0.05 mm</strong> vernier precision.
          </div>
        </div>
        <div class="cc-card">
          <div class="cc-card-title">2. LOCKING &amp; SECTOR MECHANICS</div>
          <div class="cc-card-meta" style="line-height:1.6;">
            • Press <strong>SPACE / ENTER</strong> to lock and verify measurement.<br/>
            • <strong>Sector 02:</strong> Avoid active red surge zones; read through drifting fog.<br/>
            • <strong>Sector 03:</strong> Press <strong>1 (+ POS)</strong> or <strong>2 (- NEG)</strong> to match polarity.<br/>
            • <strong>Sector 04:</strong> Lock moving conduits inside the green gantry window.
          </div>
        </div>
      </div>
    </div>
  `;
}

export function renderCreditsHtml(): string {
  return `
    <div style="max-width:620px;margin:0 auto;text-align:center;">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:18px;">
        <div style="font-family:var(--font-display);font-size:22px;color:#F59E0B;letter-spacing:2px;">CREDITS // G0511</div>
        <button id="btn-back-main" class="cc-btn" type="button">← BACK</button>
      </div>
      <div class="cc-card" style="padding:24px;gap:12px;">
        <div style="font-family:var(--font-display);font-size:20px;color:#00E5FF;">CONDUIT CALIPER</div>
        <div class="cc-card-meta">SoISDS GAMEHUB // TEAM T010</div>
        <div style="font-size:14px;color:#E2E8F0;line-height:1.8;">
          <strong>Team Leader:</strong> JAVAKAR S (III AIDS)<br/>
          <strong>Faculty Mentor:</strong> Dr. K. Priya<br/>
          <strong>Engine &amp; Visuals:</strong> TypeScript, HTML5 2D Canvas, Vite, Web Audio API
        </div>
        <div class="cc-card-meta">${APP_VERSION}</div>
      </div>
    </div>
  `;
}

export function renderPauseModalHtml(levelTitle: string, settings: GameSettings): string {
  return `
    <div style="max-width:440px;margin:28px auto;text-align:center;background:#141C27;border:2px solid #F59E0B;border-radius:12px;padding:24px;">
      <div style="font-family:var(--font-display);font-size:24px;color:#F59E0B;letter-spacing:2px;margin-bottom:6px;">CALIBRATION PAUSED</div>
      <div class="cc-card-meta" style="margin-bottom:18px;">${levelTitle}</div>
      <div style="display:flex;flex-direction:column;gap:10px;margin-bottom:18px;">
        <button id="pause-resume" class="cc-btn cc-btn-primary" type="button">RESUME</button>
        <button id="pause-restart" class="cc-btn" type="button">RESTART LEVEL</button>
        <button id="pause-level-select" class="cc-btn" type="button">RETURN TO LEVEL SELECT</button>
        <button id="pause-main-menu" class="cc-btn" type="button">RETURN TO MAIN MENU</button>
      </div>
      <div class="cc-setting-row" style="padding:10px 12px;">
        <span style="font-size:11px;">AUDIO (${settings.muted ? 'MUTED' : `${Math.round(settings.masterVolume * 100)}%`})</span>
        <div style="display:flex;gap:8px;align-items:center;">
          <input id="pause-master-vol" type="range" min="0" max="100" value="${Math.round(settings.masterVolume * 100)}" style="width:110px;" />
          <button id="pause-mute" class="cc-btn" type="button" style="padding:6px 10px;font-size:11px;">${settings.muted ? 'UNMUTE' : 'MUTE'}</button>
        </div>
      </div>
    </div>
  `;
}
