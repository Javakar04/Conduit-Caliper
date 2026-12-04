import { snapToStep } from '../utils/math.ts';
import { PlasmaConduit, type ConduitConfig, type ConduitVariant } from './PlasmaConduit.ts';

export interface GeneratorOptions {
  count: number;
  centerX: number;
  centerY: number;
  minDiameterMm?: number;
  maxDiameterMm?: number;
  toleranceMm?: number;
  leastCountMm?: number;
  variants?: ConduitVariant[];
  harmonicChance?: number;
  seed?: number;
}

const DEFAULT_VARIANTS: ConduitVariant[] = [
  'standard',
  'armored',
  'harmonic',
  'cryo',
  'core',
];

/**
 * Deterministic-capable PRNG (Mulberry32) so tests and level waves are reproducible.
 */
function createRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state += 0x6d2b79f5;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function generateIncomingComponents(options: GeneratorOptions): PlasmaConduit[] {
  const {
    count,
    centerX,
    centerY,
    minDiameterMm = 14.0,
    maxDiameterMm = 36.0,
    toleranceMm = 0.35,
    leastCountMm = 0.05,
    variants = DEFAULT_VARIANTS,
    harmonicChance = 0.25,
    seed = 511,
  } = options;

  const rand = createRng(seed);
  const conduits: PlasmaConduit[] = [];

  for (let i = 0; i < count; i++) {
    const rawD = minDiameterMm + rand() * (maxDiameterMm - minDiameterMm);
    const baseDiameterMm = snapToStep(rawD, leastCountMm);
    const variant = variants[Math.floor(rand() * variants.length) % variants.length];
    const isHarmonic = variant === 'harmonic' || rand() < harmonicChance;

    const config: ConduitConfig = {
      id: `comp-${i + 1}`,
      variant,
      x: centerX,
      y: centerY,
      spawnX: centerX + 420,
      spawnY: centerY,
      baseDiameterMm,
      toleranceMm,
      harmonicAmplitudeMm: isHarmonic ? 1.2 : 0,
      harmonicFrequencyHz: isHarmonic ? 0.35 : 0,
      harmonicPhase: rand() * Math.PI * 2,
    };

    conduits.push(new PlasmaConduit(config));
  }

  return conduits;
}
