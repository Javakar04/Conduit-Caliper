import type { LevelDefinition } from './types.ts';

export const LEVEL_1_CALIBRATION_CHAMBER: LevelDefinition = {
  id: 1,
  code: 'SECTOR 01',
  name: 'CALIBRATION CHAMBER',
  subtitle: 'Substation Relay Trench — Vernier Fundamentals',
  backgroundAssetId: 'bgLevel1',
  requiredPassCount: 5,
  totalWaveCount: 5,
  leastCountMm: 0.05,
  baseToleranceMm: 0.45,
  maxAttempts: 4,
  minDiameterMm: 16.0,
  maxDiameterMm: 34.0,
  seed: 511,
  hasTutorial: true,
  briefing: {
    title: 'SECTOR 01 BRIEFING // CALIBRATION CHAMBER',
    summary:
      'Calibrate 5 incoming plasma conduits using the vernier caliper assembly to restore Sector 01 relay throughput.',
    stages: [
      'OBJECTIVE: Calibrate 5/5 conduits within permitted tolerances (±0.50 to ±0.35 mm).',
      'CONTROLS: Move (WASD / Arrows / Drag) | Jaws (Q/E or Wheel, Shift=0.05 mm) | Lock (Space).',
      'COMPLETION: Route all 5 conduits to the Verified Relay Bay before attempts run out.',
    ],
  },
  workstationPos: { x: 560, y: 360 },
  conveyorStartX: 140,
  walls: [],
  hazards: [],
  sortingBays: {
    pass: {
      id: 'PASS',
      label: 'VERIFIED RELAY BAY',
      x: 960,
      y: 170,
      width: 210,
      height: 140,
      color: '#10B981',
    },
    reject: {
      id: 'REJECT',
      label: 'SCRAP / REJECT BAY',
      x: 960,
      y: 410,
      width: 210,
      height: 140,
      color: '#EF4444',
    },
  },
  conduitSpecs: [
    { variant: 'standard', toleranceMm: 0.5 },
    { variant: 'armored', toleranceMm: 0.45 },
    { variant: 'cryo', toleranceMm: 0.4 },
    { variant: 'relay', toleranceMm: 0.35 },
    { variant: 'harmonic', toleranceMm: 0.35, harmonicAmplitudeMm: 0.6, harmonicFrequencyHz: 0.25 },
  ],
};
