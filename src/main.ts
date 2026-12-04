import './styles/theme.css';
import { preloadAllAssets, type LoadedAssetRecord } from './core/AssetLoader.ts';
import {
  LOGICAL_HEIGHT,
  LOGICAL_WIDTH,
  type EngineAssets,
} from './core/GameEngine.ts';
import { GameLoop } from './core/GameLoop.ts';
import { InputController } from './core/InputController.ts';
import { ChamberSession } from './levels/ChamberSession.ts';
import { getLevelById } from './levels/index.ts';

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

async function bootstrap(): Promise<void> {
  const app = document.getElementById('app');
  if (!app) return;

  app.innerHTML = `
    <main class="cc-shell">
      <div class="cc-section" style="padding:14px;">
        <div class="cc-section-title" style="margin-bottom:10px;flex-wrap:wrap;gap:10px;">
          <div style="display:flex;align-items:center;gap:12px;">
            <img src="./assets/ui/logo-conduit-caliper.svg" alt="Conduit Caliper" style="height:40px;width:auto;" />
            <span>SECTOR 01 // CALIBRATION CHAMBER</span>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button id="btn-skip-tut" class="cc-btn" type="button">SKIP TUTORIAL</button>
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
      </div>
    </main>
  `;

  const canvas = document.getElementById('game-canvas') as HTMLCanvasElement;
  const ctx = setupCanvas(canvas);

  window.addEventListener('resize', () => {
    setupCanvas(canvas);
  });

  const level1 = getLevelById(1);
  const report = await preloadAllAssets();
  const assets = buildEngineAssets(report.records, level1.backgroundAssetId);

  const btnContinue = document.getElementById('btn-continue') as HTMLButtonElement;
  const btnSkipTut = document.getElementById('btn-skip-tut') as HTMLButtonElement;
  const btnMute = document.getElementById('btn-mute') as HTMLButtonElement;

  const session = new ChamberSession(level1, (metrics) => {
    if (metrics.status === 'WON') {
      btnContinue.disabled = false;
      btnContinue.style.opacity = '1';
      btnContinue.style.cursor = 'pointer';
    }
  });

  const input = new InputController(canvas, session.engine.caliper, {
    onMove: (dx, dy) => session.moveCaliper(dx, dy),
    onAdjustAperture: (deltaMm) => session.adjustAperture(deltaMm),
    onLockAndMeasure: () => session.lockAndMeasure(),
    onTogglePause: () => session.togglePause(),
    onRestart: () => {
      btnContinue.disabled = true;
      btnContinue.style.opacity = '0.45';
      btnContinue.style.cursor = 'not-allowed';
      session.restart();
    },
  });

  btnSkipTut.addEventListener('click', () => {
    session.tutorial.skip();
  });

  btnMute.addEventListener('click', () => {
    session.audio.muted = !session.audio.muted;
    btnMute.textContent = session.audio.muted ? 'AUDIO: OFF' : 'AUDIO: ON';
  });

  document.getElementById('btn-pause')?.addEventListener('click', () => {
    session.togglePause();
  });

  document.getElementById('btn-restart')?.addEventListener('click', () => {
    btnContinue.disabled = true;
    btnContinue.style.opacity = '0.45';
    btnContinue.style.cursor = 'not-allowed';
    session.restart();
  });

  btnContinue.addEventListener('click', () => {
    if (!btnContinue.disabled) {
      btnContinue.textContent = 'SECTOR 02 LOCKED (PHASE 5)';
    }
  });

  const loop = new GameLoop((dt) => {
    input.update(dt);
    session.update(dt);
    session.render(ctx, assets);
  });

  loop.start();
}

void bootstrap();
