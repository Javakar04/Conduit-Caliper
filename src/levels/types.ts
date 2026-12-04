import type { ConduitVariant } from '../entities/PlasmaConduit.ts';
import type { Circle, Rect } from '../physics/Collision.ts';

export interface SortingBay {
  id: 'PASS' | 'REJECT';
  label: string;
  x: number;
  y: number;
  width: number;
  height: number;
  color: string;
}

export interface LevelConduitSpec {
  variant: ConduitVariant;
  toleranceMm: number;
  harmonicAmplitudeMm?: number;
  harmonicFrequencyHz?: number;
}

export interface LevelDefinition {
  id: number;
  code: string;
  name: string;
  subtitle: string;
  backgroundAssetId: string;
  requiredPassCount: number;
  totalWaveCount: number;
  leastCountMm: number;
  baseToleranceMm: number;
  maxAttempts: number;
  minDiameterMm: number;
  maxDiameterMm: number;
  seed: number;
  hasTutorial: boolean;
  workstationPos: { x: number; y: number };
  conveyorStartX: number;
  walls: Rect[];
  hazards: Circle[];
  sortingBays: {
    pass: SortingBay;
    reject: SortingBay;
  };
  conduitSpecs: LevelConduitSpec[];
}
