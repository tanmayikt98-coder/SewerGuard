/**
 * Calibrated water-level percentage utilities matching ESP32 firmware constants.
 * Formula: ((Empty reference distance - Current distance) / Tank depth) * 100
 * When water rises, measured distance from the top-mounted sensor decreases.
 */

export const WATER_EMPTY_DISTANCE_CM = 200;
export const WATER_TANK_DEPTH_CM = 180;
export const WATER_CAUTION_PCT = 55;
export const WATER_DANGER_PCT = 75;
export const WATER_CRITICAL_PCT = 90;

export function calculateWaterLevelPct(
  distanceCm: number | null | undefined,
  online: boolean | null | undefined = true
): number | null {
  if (online === false || distanceCm === null || distanceCm === undefined || distanceCm < 0) {
    return null;
  }
  const rawPct = ((WATER_EMPTY_DISTANCE_CM - distanceCm) / WATER_TANK_DEPTH_CM) * 100;
  return Math.round(Math.max(0, Math.min(100, rawPct)) * 10) / 10;
}

export type WaterSafetyTier = 'SAFE' | 'CAUTION' | 'DANGER' | 'CRITICAL' | 'OFFLINE';

export function classifyWaterSensorState(
  distanceCm: number | null | undefined,
  online: boolean | null | undefined
): WaterSafetyTier {
  if (!online || distanceCm === null || distanceCm === undefined || distanceCm < 0) {
    return 'OFFLINE';
  }
  const pct = calculateWaterLevelPct(distanceCm, online);
  if (pct === null) return 'OFFLINE';
  if (pct >= WATER_CRITICAL_PCT || distanceCm < 23) return 'CRITICAL';
  if (pct >= WATER_DANGER_PCT) return 'DANGER';
  if (pct >= WATER_CAUTION_PCT || distanceCm < 35) return 'CAUTION';
  return 'SAFE';
}
