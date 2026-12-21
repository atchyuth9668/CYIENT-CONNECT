import { DEFAULT_GPS_ACCURACY_METERS, isValidGpsAccuracyLimit } from './gps-settings.ts'
import type { CheckInPosition, CheckInMetrics, CheckInFailure } from './trainer-check-in'

const EARTH_RADIUS_METERS = 6371000

export function haversineDistanceMeters(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180
  const dLat = toRad(lat2 - lat1)
  const dLon = toRad(lon2 - lon1)
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2
  const c = 2 * Math.atan2(Math.sqrt(Math.min(1,a)), Math.sqrt(Math.max(0,1 - a)))
  return EARTH_RADIUS_METERS * c
}

export interface GeofenceCheckResult {
  withinGeofence: boolean
  distanceMeters: number
  geofenceRadiusMeters: number
  violation: boolean
}

export function checkGeofence(
  userLat: number,
  userLng: number,
  schoolLat: number,
  schoolLng: number,
  radiusMeters: number
): GeofenceCheckResult {
  const distance = haversineDistanceMeters(userLat, userLng, schoolLat, schoolLng)
  const violation = distance > radiusMeters
  return {
    withinGeofence: !violation,
    distanceMeters: distance,
    geofenceRadiusMeters: radiusMeters,
    violation,
  }
}

export function isMockLocationSuspected(
  accuracyMeters: number | null,
  isMock: boolean
): boolean {
  if (isMock) return true
  if (accuracyMeters && accuracyMeters > 100) return true
  return false
}

export const MAX_CHECK_IN_ACCURACY_METERS = DEFAULT_GPS_ACCURACY_METERS

/** Validate against the current school configuration on the server. The
 * database trigger independently validates these values before insertion. */
export function evaluateCheckInPosition(
  position: CheckInPosition | null,
  school: { latitude: number; longitude: number; geofence_radius_meters: number; max_gps_accuracy_meters?: number },
): { success: true; metrics: CheckInMetrics } | CheckInFailure {
  if (!position || !Number.isFinite(position.latitude) || !Number.isFinite(position.longitude) ||
      Math.abs(position.latitude) > 90 || Math.abs(position.longitude) > 180) {
    return { success: false, code: 'location_required' }
  }
  if (!Number.isFinite(school.latitude) || !Number.isFinite(school.longitude) ||
      Math.abs(school.latitude) > 90 || Math.abs(school.longitude) > 180 ||
      !Number.isFinite(school.geofence_radius_meters) || school.geofence_radius_meters <= 0 ||
      !isValidGpsAccuracyLimit(school.max_gps_accuracy_meters ?? DEFAULT_GPS_ACCURACY_METERS)) {
    return { success: false, code: 'school_unavailable' }
  }
  const maxAccuracyMeters = school.max_gps_accuracy_meters ?? DEFAULT_GPS_ACCURACY_METERS
  if (!Number.isFinite(position.accuracy) || position.accuracy < 0 || position.accuracy > maxAccuracyMeters) {
    return { success: false, code: 'inaccurate_location', accuracyMeters: Number.isFinite(position.accuracy) && position.accuracy >= 0 ? position.accuracy : undefined, maxAccuracyMeters }
  }
  const result = checkGeofence(position.latitude, position.longitude, school.latitude, school.longitude, school.geofence_radius_meters)
  const metrics = { distanceMeters: result.distanceMeters, radiusMeters: result.geofenceRadiusMeters, accuracyMeters: position.accuracy }
  if (!result.withinGeofence) return { success: false, code: 'outside_region', metrics }
  return { success: true, metrics }
}

