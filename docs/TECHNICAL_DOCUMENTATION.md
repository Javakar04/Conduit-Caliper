# Conduit Caliper (`G0511`) — Technical Documentation

## 1. Project Introduction
**Conduit Caliper** is a 2D sci-fi industrial precision-measurement puzzle game built for the **SoISDS GAMEHUB** (Team `T010`, Team Leader: `JAVAKAR S`, Faculty Mentor: `Dr. K. Priya`). Players operate an interactive plasma-conduit vernier caliper across five escalating substation sectors.

## 2. Game Objectives
Navigate substation relay trenches, position the vernier caliper jaws around incoming plasma conduits, adjust jaw aperture to `0.05 mm` least-count precision, and lock measurements within permitted tolerances while overcoming environmental hazards.

## 3. Technologies Used
- **Language:** TypeScript (`5.6.2`, strict mode)
- **Build Tool:** Vite (`5.4.10`)
- **Rendering:** HTML5 2D Canvas with `devicePixelRatio` HiDPI scaling (`1280×720` logical viewport)
- **Audio:** Procedural Web Audio API (`AudioFeedback.ts`)
- **Testing:** Node.js native test runner (`node --test`) + `node:assert/strict`
- **Assets:** 20 original vector SVG assets in `public/assets/`

## 4. System Architecture
- **Core Engine (`src/core/`):** `GameLoop.ts` (clamped `dt <= 0.05s`), `GameEngine.ts`, `InputController.ts`, `AudioFeedback.ts`, `AssetManifest.ts`, `AssetLoader.ts`, `SaveManager.ts`, `SettingsManager.ts`.
- **Physics & Math (`src/physics/`):** `Measurement.ts` (vernier math & tolerance evaluation), `Collision.ts` (AABB trench bounds, hazard circle, jaw-conduit seating).
- **Entities (`src/entities/`):** `VernierCaliper.ts`, `PlasmaConduit.ts`, `ComponentGenerator.ts`.
- **Effects (`src/effects/`):** `ParticleSystem.ts`, `VoltageSurgeSystem.ts`, `DriftingFogSystem.ts`, `MovingPlatformSystem.ts`.
- **Levels & UI (`src/levels/`, `src/ui/`):** `ChamberSession.ts`, `TutorialManager.ts`, `level1.ts`–`level5.ts`, `MenuScreens.ts`, `Theme.ts`.

## 5. Folder Structure
- `public/assets/` — `ui/`, `backgrounds/`, `caliper/`, `components/`, `effects/`
- `src/` — `core/`, `physics/`, `entities/`, `effects/`, `levels/`, `ui/`, `styles/`, `utils/`, `main.ts`
- `tests/` — `engine.test.ts`, `level1.test.ts`–`level5.test.ts`, `qa.test.ts`
- `docs/` — Technical & presentation documentation

## 6. Game Engine Explanation
`GameLoop` drives a fixed-cap `requestAnimationFrame` cycle (`dt <= 0.05s`). `InputController` translates keyboard, pointer drag, and scroll-wheel actions into `VernierCaliper` movement and aperture steps. `ChamberSession` composes `GameEngine` with level-specific environmental systems, tutorials, sorting animations, particles, and audio.

## 7. Measurement Mathematics
- **Scale:** `1 mm = 6 px` (`PX_PER_MM = 6`), aperture range `4.00 mm`–`56.00 mm`.
- **Least Count (`LC = 0.05 mm`):** `totalMm = snapToStep(rawApertureMm, 0.05)`.
- **Vernier Decomposition:** `mainScaleMm = Math.floor(totalMm)`, `vernierScaleMm = totalMm - mainScaleMm`.
- **Validation:** `errorMm = totalMm - targetMm`.
  - `|errorMm| <= toleranceMm` → `PASS`
  - `errorMm > toleranceMm` → `UNDER_CLAMP` (plasma leak)
  - `errorMm < -toleranceMm` → `OVER_CLAMP` (arc crush)
- **Accuracy:** `max(0, min(100, 100 * (1 - |errorMm| / (2 * toleranceMm))))`.

## 8. Collision System
- `resolveTrenchMovement`: AABB collision against trench boundaries and obstacles; dynamic caliper bounding box widens as jaws open.
- `rectCircleIntersects` & `rectsIntersect`: Hazard collision against arc pylons and active voltage surge zones.
- `checkJawConduitSeating`: Validates jaw gap center aligns with conduit center within `42 px` before locking.

## 9. Five-Level Descriptions
1. **Sector 01 — Calibration Chamber:** Interactive 4-step tutorial, 5 conduits, wide tolerances (`±0.50`–`±0.35 mm`).
2. **Sector 02 — Surge and Fog:** 3 staggered voltage surge zones (`IDLE → WARNING → ACTIVE`) and drifting fog (`VIS: 38%`–`86%`).
3. **Sector 03 — Polarity Shift:** `POSITIVE (+)` and `NEGATIVE (-)` conduits requiring matching width AND relay routing (`1`/`2`), with single-penalty protection.
4. **Sector 04 — The Moving Assembly:** Oscillating assembly sled (`LINEAR` and `PULSE_STEP` patterns) requiring locks inside the green gantry calibration window.
5. **Sector 05 — Final Relay Protocol:** 5-stage master reactor sequence combining all mechanics, followed by a `2.0s` reactor stabilization sequence and Victory Screen.

## 10. Level Progression
Sequential unlocking (`1 → 2 → 3 → 4 → 5`). Clearing Sector $N$ unlocks Sector $N+1$. Completed levels remain replayable for higher scores and 1–3 star ratings.

## 11. Save System
`SaveManager` (`conduit_caliper_save_v1`) and `SettingsManager` (`conduit_caliper_settings_v1`) persist progression and preferences in `localStorage` with strict schema sanitization and safe fallback on missing or corrupted data.

## 12. Input Controls
- **Move Caliper:** `WASD` / `Arrow Keys` or Drag Caliper Body
- **Coarse Jaw Adjust:** `Q` / `E`, `[` / `]`, Mouse Wheel, or Drag Movable Jaw
- **Fine Vernier Adjust (`0.05 mm`):** `Shift + Q/E` or `Shift + Mouse Wheel`
- **Lock & Calibrate:** `Space` / `Enter`
- **Polarity Select (Sector 03 / Stage 4):** `1` (`+ POS`) / `2` (`- NEG`)
- **Pause / Restart:** `P` or `Esc` / `R`

## 13. Audio System
`AudioFeedback` synthesizes all SFX and ambient reactor hum procedurally via Web Audio API (`OscillatorNode` + `GainNode`), respecting `masterVolume`, `sfxVolume`, `musicVolume`, and `muted` settings.

## 14. Testing Methodology & Results
7 automated test suites (`tests/engine.test.ts`, `level1.test.ts`–`level5.test.ts`, `qa.test.ts`) executed via `node --test`: **29/29 tests passing**.

## 15. Known Limitations
- Audio playback requires an initial user gesture per browser autoplay policies.
- High-level campaign stats on the Victory Screen aggregate each sector's saved best run.

## 16–20. Installation, Execution, Build & Deployment
- **Install:** `npm install`
- **Dev Server:** `npm run dev`
- **Tests:** `npm test`
- **Production Build:** `npm run build` (outputs to `dist/`)
- **Production Preview:** `npm run preview`
- **Deployment:** Configured for GitHub Pages via `.github/workflows/deploy.yml`.
