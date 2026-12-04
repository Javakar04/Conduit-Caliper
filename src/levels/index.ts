import { LEVEL_1_CALIBRATION_CHAMBER } from './level1.ts';
import type { LevelDefinition } from './types.ts';

export const LEVELS: readonly LevelDefinition[] = [LEVEL_1_CALIBRATION_CHAMBER];

export function getLevelById(id: number): LevelDefinition {
  return LEVELS.find((l) => l.id === id) ?? LEVEL_1_CALIBRATION_CHAMBER;
}
