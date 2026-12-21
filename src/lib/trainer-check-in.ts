import type { TrainerAttendance } from '../types/database'

export type CheckInPosition = { latitude: number; longitude: number; accuracy: number }
export type CheckInMetrics = { distanceMeters: number; radiusMeters: number; accuracyMeters: number }
export type CheckInProblem = 'location_required' | 'inaccurate_location' | 'outside_region' | 'school_unavailable' | 'not_authorized' | 'unconfirmed'
export type CheckInFailure = { success: false; code: CheckInProblem; metrics?: CheckInMetrics; accuracyMeters?: number }
export type CheckInResult =
  | { success: true; record: TrainerAttendance; alreadyRecorded: boolean; metrics?: CheckInMetrics }
  | CheckInFailure

export type TrainerAttendanceWorkspace = {
  school: { id: string; name: string; geofence_radius_meters: number } | null
  day: string
  record: TrainerAttendance | null
  history: TrainerAttendance[]
}

export type AttendanceNotice = {
  kind: 'success' | 'info' | 'error' | 'warning'
  title: string
  detail: string
  metrics?: CheckInMetrics
  accuracyMeters?: number
}

/** Ask for a new browser position on every check-in; no cached GPS samples. */
export function requestFreshLocation(geolocation: Pick<Geolocation, 'getCurrentPosition'> | undefined): Promise<CheckInPosition> {
  return new Promise((resolve, reject) => {
    if (!geolocation) { reject({code: 0}); return }
    geolocation.getCurrentPosition(
      ({coords}) => resolve({latitude: coords.latitude, longitude: coords.longitude, accuracy: coords.accuracy}),
      reject,
      {enableHighAccuracy: true, timeout: 15000, maximumAge: 0},
    )
  })
}

export function failureNotice(failure: CheckInFailure): AttendanceNotice {
  switch (failure.code) {
    case 'outside_region':
      return { kind: 'error', title: 'You are out of the allowed school region', detail: 'Check-in was not recorded. Move within the permitted school radius and try again.', metrics: failure.metrics }
    case 'inaccurate_location':
      return { kind: 'warning', title: 'GPS accuracy is too low', detail: 'Check-in was not recorded. Move to an open area, enable high-accuracy location, and try again.', accuracyMeters: failure.accuracyMeters }
    case 'location_required':
      return { kind: 'warning', title: 'Valid location required', detail: 'Your GPS location could not be verified. Enable location access and retry.' }
    case 'school_unavailable':
      return { kind: 'error', title: 'School location unavailable', detail: 'Check-in could not be recorded. Refresh the page or ask your administrator to verify the school assignment and map location.' }
    case 'not_authorized':
      return { kind: 'error', title: 'School assignment not verified', detail: 'Check-in is available only to the assigned trainer. Refresh your attendance page or contact your administrator.' }
    case 'unconfirmed':
      return { kind: 'error', title: 'Check-in could not be confirmed', detail: 'Refresh your attendance to check whether it was recorded before trying again.' }
  }
}

export function locationErrorNotice(code: number | undefined): AttendanceNotice {
  if (code === 1) return { kind: 'warning', title: 'Location permission denied', detail: 'Allow location access for this website in your browser settings, then tap Check in again.' }
  if (code === 3) return { kind: 'warning', title: 'GPS location timed out', detail: 'Move to an open area, turn on location services and try again.' }
  if (code === 2) return { kind: 'warning', title: 'GPS location unavailable', detail: 'Turn on your device’s location services and try again outdoors.' }
  return { kind: 'warning', title: 'Location access unavailable', detail: 'Use a browser with location access, enable GPS, and try again.' }
}

export function successfulCheckInNotice(result: Extract<CheckInResult, { success: true }>): AttendanceNotice {
  const time = result.record.check_in_time ? new Date(result.record.check_in_time).toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit' }) + ' IST' : 'today'
  return result.alreadyRecorded
    ? { kind: 'info', title: 'Attendance already recorded', detail: 'Your check-in was already saved at ' + time + '. No duplicate attendance was created.' }
    : { kind: 'success', title: 'Successfully checked in!', detail: 'You are within the allowed school region. Attendance recorded at ' + time + '.', metrics: result.metrics }
}
