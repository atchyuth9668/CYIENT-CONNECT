'use server'

import { getAuthenticatedStaff } from '@/lib/server-supabase'
import { checkGeofence, isMockLocationSuspected } from '@/lib/geofence'
import type { TrainerAttendance } from '@/types/database'

export interface CheckInResult {
  success: boolean
  error?: string
  record?: TrainerAttendance
  withinGeofence?: boolean
  distanceMeters?: number
}
const indiaDay = (date = new Date()) => date.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' })
const dayStart = (day: string) => new Date(day + 'T00:00:00+05:30').toISOString()
const dayEnd = (day: string) => new Date(new Date(dayStart(day)).getTime() + 86400000).toISOString()
const err = (e: unknown) => e instanceof Error ? e.message : String(e)

export async function checkInTrainer(schoolId: string, _trainerId: string, _userRole: string, latitude: number | null, longitude: number | null, accuracyMeters: number | null = null, isMockLocation = false, gpsPermissionDenied = false): Promise<CheckInResult> {
  try {
    const { supabase, profile } = await getAuthenticatedStaff()
    const isAdmin = profile.role === 'admin'
    if (!isAdmin && (profile.role !== 'trainer' || profile.school_id !== schoolId)) throw new Error('You cannot check in to this school.')
    const { data: school, error: schoolError } = await supabase.from('schools').select('*').eq('id', schoolId).eq('is_active', true).is('deleted_at', null).single()
    if (schoolError || !school) throw new Error('Choose an active school.')
    const hasLocation = latitude !== null && longitude !== null && Number.isFinite(latitude) && Number.isFinite(longitude) && Math.abs(latitude) <= 90 && Math.abs(longitude) <= 180
    if (!isAdmin && (!hasLocation || gpsPermissionDenied)) throw new Error('Allow location access to check in.')
    const geofence = hasLocation ? checkGeofence(latitude!, longitude!, school.latitude, school.longitude, school.geofence_radius_meters) : null
    const mockSuspected = isMockLocationSuspected(accuracyMeters, isMockLocation)
    if (!isAdmin && (mockSuspected || !geofence?.withinGeofence)) throw new Error(mockSuspected ? 'Location accuracy is insufficient. Try again outdoors.' : 'You are outside the allowed school radius.')
    const day = indiaDay()
    const { data: existing, error: existingError } = await supabase.from('trainer_attendance').select('*')
      .eq('trainer_id', profile.id).eq('school_id', schoolId).gte('check_in_time', dayStart(day)).lt('check_in_time', dayEnd(day)).order('check_in_time', {ascending:false}).limit(1).maybeSingle()
    if (existingError) throw new Error(existingError.message)
    if (existing) return { success: true, record: existing as TrainerAttendance }
    const { data, error } = await supabase.from('trainer_attendance').insert({
      trainer_id: profile.id, school_id: schoolId, check_in_time: new Date().toISOString(), status: 'present',
      check_in_latitude: hasLocation ? latitude : null, check_in_longitude: hasLocation ? longitude : null,
      check_in_distance_meters: geofence?.distanceMeters ?? null, geofence_violation: geofence?.violation ?? false,
      gps_permission_denied: gpsPermissionDenied, mock_location_suspected: mockSuspected, gps_accuracy_meters: accuracyMeters,
      is_mock_location: isMockLocation, idempotency_key: `checkin_${profile.id}_${schoolId}_${day}`,
    }).select().single()
    if (error) throw new Error(error.message)
    return { success: true, record: data as TrainerAttendance, withinGeofence: geofence?.withinGeofence, distanceMeters: geofence?.distanceMeters }
  } catch (e) { return { success: false, error: err(e) } }
}

export async function checkOutTrainer(attendanceId: string) {
  try {
    const { supabase, profile } = await getAuthenticatedStaff()
    const { data, error } = await supabase.from('trainer_attendance').update({check_out_time: new Date().toISOString()})
      .eq('id', attendanceId).eq('trainer_id', profile.id).not('check_in_time', 'is', null).is('check_out_time', null).select().maybeSingle()
    if (error || !data) throw new Error(error?.message || 'No active check-in to check out.')
    return { success: true, data }
  } catch (e) { return { success: false, error: err(e) } }
}

export async function getTrainerAttendance(trainerId: string, schoolId: string, limit = 30) {
  const { supabase } = await getAuthenticatedStaff()
  return supabase.from('trainer_attendance').select('*').eq('trainer_id', trainerId).eq('school_id', schoolId).order('created_at',{ascending:false}).limit(limit)
}

export async function getTodayTrainerAttendance(trainerId: string, schoolId: string, date: string) {
  const { supabase } = await getAuthenticatedStaff()
  return supabase.from('trainer_attendance').select('*').eq('trainer_id',trainerId).eq('school_id',schoolId)
    .gte('check_in_time',dayStart(date)).lt('check_in_time',dayEnd(date)).order('check_in_time',{ascending:false}).limit(1).maybeSingle()
}

export async function getSchool(schoolId: string) {
  const { supabase } = await getAuthenticatedStaff()
  return supabase.from('schools').select('*').eq('id',schoolId).is('deleted_at',null).single()
}

export async function getSchools() {
  const { supabase } = await getAuthenticatedStaff()
  return supabase.from('schools').select('id,name').eq('is_active',true).is('deleted_at',null).order('name')
}
