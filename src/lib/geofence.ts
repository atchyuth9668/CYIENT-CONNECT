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
