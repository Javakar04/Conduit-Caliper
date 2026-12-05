import { LEVEL_1_CALIBRATION_CHAMBER } from './level1.ts';
import { LEVEL_2_SURGE_AND_FOG } from './level2.ts';
import { LEVEL_3_POLARITY_SHIFT } from './level3.ts';
import { LEVEL_4_MOVING_ASSEMBLY } from './level4.ts';
import { LEVEL_5_FINAL_RELAY } from './level5.ts';
import type { LevelDefinition } from './types.ts';

export const LEVELS: readonly LevelDefinition[] = [
  LEVEL_1_CALIBRATION_CHAMBER,
  LEVEL_2_SURGE_AND_FOG,
  LEVEL_3_POLARITY_SHIFT,
  LEVEL_4_MOVING_ASSEMBLY,
  LEVEL_5_FINAL_RELAY,
];

export function getLevelById(id: number): LevelDefinition {
  return LEVELS.find((l) => l.id === id) ?? LEVEL_1_CALIBRATION_CHAMBER;
}
