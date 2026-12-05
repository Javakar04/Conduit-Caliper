# Conduit Caliper — Competition Presentation & Demo Script

## Live Demonstration Sequence (2–3 Minutes)
1. **Opening Title Screen (0:00–0:20):** Show the animated reactor ring backdrop, `CONDUIT CALIPER` emblem, Main Menu (`PLAY CAMPAIGN`, `LEVEL SELECT`, `SETTINGS`, `HOW TO PLAY`, `CREDITS`), and `v1.0.0 // G0511`.
2. **Introduction (0:20–0:35):** Explain the core hook: an engineering-accurate `0.05 mm` vernier caliper puzzle set in a five-sector plasma substation.
3. **Level 1 — Calibration Chamber (0:35–0:55):** Demonstrate the progressive 4-step tutorial, coarse vs. `Shift` fine `0.05 mm` vernier adjustment, and sorting into `VERIFIED RELAY BAY`.
4. **Level 2 — Surge & Fog (0:55–1:15):** Show `?level=2` with `CHARGING` → `SURGE ACTIVE` electrical arcs and drifting fog (`VIS: XX%`) that never obscures target readouts.
5. **Level 3 — Polarity Shift (1:15–1:35):** Show `?level=3` with non-color-only `POS (+)` / `NEG (-)` badges, `1`/`2` relay switching, and relay activation beam.
6. **Level 4 — The Moving Assembly (1:35–1:55):** Show `?level=4` with the oscillating assembly sled and green `CALIBRATION WINDOW ACTIVE` gantry timing lock.
7. **Level 5 — Final Relay Protocol & Restoration (1:55–2:30):** Show `?level=5` mission briefing, rotating central plasma reactor, stabilization sequence, and Final Victory Screen (`FINAL RELAY RESTORED`, `ALL FIVE SECTORS OPERATIONAL`), plus `localStorage` persistence in Sector Select.

## Innovative Features for Judges
- **True Vernier Caliper Math (`0.05 mm` Least Count):** Real `Main Scale + Vernier Scale` decomposition with `UNDER_CLAMP` (plasma leak) vs. `OVER_CLAMP` (arc crush) failure modes.
- **Zero-Dependency Procedural Audio & Vector Art:** 20 custom SVG assets and a Web Audio API synthesizer with live master/SFX/music controls.
- **Accessible & Fair Hazard Design:** Non-color-only polarity symbols (`+`/`-`), playfield-clipped fog preserving HUD legibility, and single-penalty protection.
- **Frame-Rate-Independent Simulation:** Clamped `dt` physics and deterministic seeded waves verified by 29 automated tests.
