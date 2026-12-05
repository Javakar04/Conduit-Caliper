import type { ConduitPolarity, ConduitVariant } from '../entities/PlasmaConduit.ts';
import type { FogConfig } from '../effects/DriftingFogSystem.ts';
import type {
  MovementPattern,
  MovingAssemblyConfig,
} from '../effects/MovingPlatformSystem.ts';
import type { SurgeZoneConfig } from '../effects/VoltageSurgeSystem.ts';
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
  stageNumber?: 1 | 2 | 3 | 4 | 5;
  stageTitle?: string;
  polarity?: ConduitPolarity;
  platformSpeedPx?: number;
  movementPattern?: MovementPattern;
  harmonicAmplitudeMm?: number;
  harmonicFrequencyHz?: number;
}

export interface MissionBriefing {
  title: string;
  summary: string;
  stages: string[];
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
  surgeZones?: SurgeZoneConfig[];
  fog?: FogConfig;
  polarityMode?: boolean;
  movingAssembly?: MovingAssemblyConfig;
  finalReactorMode?: boolean;
  briefing?: MissionBriefing;
  sortingBays: {
    pass: SortingBay;
    reject: SortingBay;
  };
  conduitSpecs: LevelConduitSpec[];
}
