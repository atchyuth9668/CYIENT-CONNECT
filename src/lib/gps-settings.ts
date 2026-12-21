export const DEFAULT_GPS_ACCURACY_METERS = 100
export const MIN_GPS_ACCURACY_METERS = 10
export const MAX_GPS_ACCURACY_METERS = 500
export const GPS_SEARCH_TIMEOUT_MS = 30000

export function isValidGpsAccuracyLimit(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= MIN_GPS_ACCURACY_METERS && value <= MAX_GPS_ACCURACY_METERS
}
