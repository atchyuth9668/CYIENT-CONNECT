'use server'

import { createServerClient } from '@/lib/supabase'
import { checkGeofence, isMockLocationSuspected } from '@/lib/geofence'
import { queueOfflineRecord, isOnline } from '@/lib/offline'
import type { TrainerAttendance } from '@/types/database'

export interface CheckInResult {
  success: boolean
  error?: string
  withinGeofence?: boolean
  distanceMeters?: number
  geofenceViolation?: boolean
  gpsPermissionDenied?: boolean
  mockLocationSuspected?: boolean
}

export async function checkInTrainer(
  schoolId: string,
  trainerId: string,
  userRole: string,
  latitude: number,
  longitude: number,
  accuracyMeters: number | null = null,
  isMockLocation = false,
  gpsPermissionDenied = false
): Promise<CheckInResult> {
  const supabase = createServerClient()

  const isAdmin = userRole === 'admin'

  // GPS permission denied: block check-in for non-admins (admin override allowed)
  if (!isAdmin && gpsPermissionDenied) {
    return {
      success: false,
      error: 'GPS permission denied. Check-in blocked. Enable location access in your browser settings.',
      gpsPermissionDenied: true,
    }
  }

  // Get school geofence data
  const { data: school } = await supabase
    .from('schools')
    .select('geofence_radius_meters, latitude, longitude')
    .eq('id', schoolId)
    .is('deleted_at', null)
    .single()

  if (!school) {
    return { success: false, error: 'School not found' }
  }

  const geofence = checkGeofence(
    latitude,
    longitude,
    school.latitude,
    school.longitude,
    school.geofence_radius_meters
  )

  const mockSuspected = isMockLocationSuspected(accuracyMeters, isMockLocation)

  // Mock/spoofed location: block check-in for non-admins (admins may override)
  if (!isAdmin && mockSuspected) {
    return {
      success: false,
      error: 'Mock location suspected. Check-in blocked for safety.',
      mockLocationSuspected: true,
    }
  }

  const idempotencyKey = `checkin_${trainerId}_${schoolId}_${Date.now()}`

  const record: Partial<TrainerAttendance> & {
    idempotency_key: string
  } = {
    trainer_id: trainerId,
    school_id: schoolId,
    check_in_time: new Date().toISOString(),
    check_in_latitude: latitude,
    check_in_longitude: longitude,
    check_in_distance_meters: geofence.distanceMeters,
    status: 'present',
    geofence_violation: isAdmin ? false : geofence.violation,
    gps_permission_denied: gpsPermissionDenied,
    mock_location_suspected: mockSuspected,
    gps_accuracy_meters: accuracyMeters ?? null,
    is_mock_location: isMockLocation,
    idempotency_key: idempotencyKey,
  }

  if (!isOnline()) {
    await queueOfflineRecord('trainer_attendance', record)
    return {
      success: true,
      withinGeofence: isAdmin ? true : geofence.withinGeofence,
      distanceMeters: geofence.distanceMeters,
      geofenceViolation: false,
      mockLocationSuspected: mockSuspected,
    }
  }

  if (!isAdmin && geofence.violation) {
    return {
      success: false,
      error: 'You are outside the allowed geofence radius.',
      withinGeofence: false,
      distanceMeters: geofence.distanceMeters,
      geofenceViolation: true,
      mockLocationSuspected: mockSuspected,
    }
  }

  const { data, error } = await supabase.from('trainer_attendance').insert(record).select().single()

  if (error) {
    return { success: false, error: error.message }
  }

  return {
    success: true,
    withinGeofence: true,
    distanceMeters: geofence.distanceMeters,
    geofenceViolation: false,
    mockLocationSuspected: mockSuspected,
    ...(data as any),
  }
}

export async function checkOutTrainer(attendanceId: string): Promise<{ success: boolean; error?: string }> {
  const supabase = createServerClient()
  const { error } = await supabase
    .from('trainer_attendance')
    .update({ check_out_time: new Date().toISOString() })
    .eq('id', attendanceId)

  if (error) return { success: false, error: error.message }
  return { success: true }
}

export async function getTrainerAttendance(
  trainerId: string,
  schoolId: string,
  limit = 30
) {
  const supabase = createServerClient()
  const { data, error } = await supabase
    .from('trainer_attendance')
    .select('*')
    .eq('trainer_id', trainerId)
    .eq('school_id', schoolId)
    .order('created_at', { ascending: false })
    .limit(limit)

  return { data, error }
}

export async function getTodayTrainerAttendance(
  trainerId: string,
  schoolId: string,
  date: string
) {
  const supabase = createServerClient()
  const { data, error } = await supabase
    .from('trainer_attendance')
    .select('*')
    .eq('trainer_id', trainerId)
    .eq('school_id', schoolId)
    .gte('created_at', `${date}T00:00:00Z`)
    .lt('created_at', `${date}T23:59:59Z`)
    .maybeSingle()

  return { data, error }
}

export async function getSchool(schoolId: string) {
  const supabase = createServerClient()
  const { data, error } = await supabase
    .from('schools')
    .select('*')
    .eq('id', schoolId)
    .is('deleted_at', null)
    .single()

  return { data, error }
}

export async function getSchools() {
  const supabase = createServerClient()
  const { data, error } = await supabase
    .from('schools')
    .select('id, name')
    .is('deleted_at', null)
    .order('name', { ascending: true })

  return { data, error }
}
