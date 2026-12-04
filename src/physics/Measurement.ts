import { roundToDecimals, snapToStep } from '../utils/math.ts';

export const PX_PER_MM = 6;
export const MIN_APERTURE_MM = 4.0;
export const MAX_APERTURE_MM = 56.0;

export type ToleranceStatus = 'PASS' | 'UNDER_CLAMP' | 'OVER_CLAMP';

export interface VernierReading {
  totalMm: number;
  mainScaleMm: number;
  vernierScaleMm: number;
  leastCountMm: number;
}

export interface MeasurementResult {
  reading: VernierReading;
  targetMm: number;
  toleranceMm: number;
  errorMm: number;
  absErrorMm: number;
  status: ToleranceStatus;
  accuracyPct: number;
  stars: 0 | 1 | 2 | 3;
  scoreDelta: number;
}

export function computeVernierReading(
  rawApertureMm: number,
  leastCountMm = 0.05
): VernierReading {
  const totalMm = snapToStep(rawApertureMm, leastCountMm);
  const mainScaleMm = Math.floor(totalMm + 1e-6);
  const vernierScaleMm = roundToDecimals(totalMm - mainScaleMm, 3);
  return {
    totalMm,
    mainScaleMm,
    vernierScaleMm,
    leastCountMm,
  };
}

export function evaluateMeasurement(
  rawApertureMm: number,
  targetMm: number,
  toleranceMm: number,
  leastCountMm = 0.05
): MeasurementResult {
  const reading = computeVernierReading(rawApertureMm, leastCountMm);
  const errorMm = roundToDecimals(reading.totalMm - targetMm, 4);
  const absErrorMm = roundToDecimals(Math.abs(errorMm), 4);
  const eps = 1e-6;

  let status: ToleranceStatus;
  if (absErrorMm <= toleranceMm + eps) {
    status = 'PASS';
  } else if (errorMm > 0) {
    status = 'UNDER_CLAMP';
  } else {
    status = 'OVER_CLAMP';
  }

  // 100% at 0 error, linearly decaying to 0% at 2x tolerance
  const accuracyPct = roundToDecimals(
    Math.max(0, Math.min(100, 100 * (1 - absErrorMm / (toleranceMm * 2)))),
    1
  );

  let stars: 0 | 1 | 2 | 3 = 0;
  let scoreDelta = 0;
  if (status === 'PASS') {
    if (absErrorMm <= toleranceMm * 0.25 + eps) {
      stars = 3;
    } else if (absErrorMm <= toleranceMm * 0.6 + eps) {
      stars = 2;
    } else {
      stars = 1;
    }
    scoreDelta = Math.round(100 + accuracyPct * 2 + stars * 50);
  }

  return {
    reading,
    targetMm,
    toleranceMm,
    errorMm,
    absErrorMm,
    status,
    accuracyPct,
    stars,
    scoreDelta,
  };
}
