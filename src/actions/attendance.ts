'use server'

import { getAuthenticatedStaff } from '@/lib/server-supabase'
import type { CheckInPosition, CheckInResult, TrainerAttendanceWorkspace } from '@/lib/trainer-check-in'
import { evaluateCheckInPosition } from '@/lib/geofence'
import type { TrainerAttendance } from '@/types/database'

const indiaDay = (date = new Date()) => date.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' })

export async function getTrainerAttendanceWorkspace(): Promise<TrainerAttendanceWorkspace> {
  const { supabase, profile } = await getAuthenticatedStaff()
  if (profile.role !== 'trainer') throw new Error('Trainer access required.')
  const day = indiaDay()
  if (!profile.school_id) return { school: null, day, record: null, history: [] }
  const { data: school, error: schoolError } = await supabase.from('schools')
    .select('id,name,geofence_radius_meters,max_gps_accuracy_meters').eq('id', profile.school_id).eq('is_active', true).is('deleted_at', null).maybeSingle()
  if (schoolError) throw new Error('Unable to load your assigned school.')
  if (!school) return { school: null, day, record: null, history: [] }
  const [current, recent] = await Promise.all([
    supabase.from('trainer_attendance').select('*').eq('trainer_id', profile.id).eq('school_id', school.id)
      .eq('attendance_date',day).order('check_in_time', { ascending: false }).limit(1).maybeSingle(),
    supabase.from('trainer_attendance').select('*').eq('trainer_id', profile.id).eq('school_id', school.id)
      .order('created_at', { ascending: false }).limit(30),
  ])
  if (current.error || recent.error) throw new Error('Unable to load your attendance records.')
  return { school, day, record: current.data as TrainerAttendance | null, history: (recent.data || []) as TrainerAttendance[] }
}

export async function checkInTrainer(schoolId: string, position: CheckInPosition | null): Promise<CheckInResult> {
  try {
    const { supabase, profile } = await getAuthenticatedStaff()
    if (profile.role !== 'trainer' || profile.school_id !== schoolId) return { success: false, code: 'not_authorized' }
    const { data: school, error: schoolError } = await supabase.from('schools')
      .select('id,latitude,longitude,geofence_radius_meters,max_gps_accuracy_meters').eq('id', schoolId).eq('is_active', true).is('deleted_at', null).maybeSingle()
    if (schoolError) return { success: false, code: 'unconfirmed' }
    if (!school) return { success: false, code: 'school_unavailable' }
    const day = indiaDay()
    const findToday = (date: string) => supabase.from('trainer_attendance').select('*')
      .eq('trainer_id', profile.id).eq('school_id', schoolId).eq('attendance_date',date)
      .order('check_in_time', { ascending: false }).limit(1).maybeSingle()
    const { data: existing, error: existingError } = await findToday(day)
    if (existingError) return { success: false, code: 'unconfirmed' }
    if (existing) return { success: true, record: existing as TrainerAttendance, alreadyRecorded: true }
    const verification = evaluateCheckInPosition(position, school)
    if (!verification.success) return verification
    const { metrics } = verification
    // The caller's identity and the school radius are derived exclusively from
    // the authenticated session/database. GPS is requested freshly on every tap.
    const { data, error } = await supabase.from('trainer_attendance').insert({
      trainer_id: profile.id, school_id: schoolId, check_in_time: new Date().toISOString(), status: 'present',
      check_in_latitude: position!.latitude, check_in_longitude: position!.longitude,
      check_in_distance_meters: metrics.distanceMeters, geofence_violation: false,
      gps_permission_denied: false, mock_location_suspected: false, gps_accuracy_meters: metrics.accuracyMeters,
      is_mock_location: false, idempotency_key: `checkin_${profile.id}_${schoolId}_${day}`,
    }).select().single()
    if (error) {
      // A second browser/tab may already have completed today's check-in.
      if (error.code === '23505' || /already checked in today/i.test(error.message)) {
        const retry = await findToday(indiaDay())
        if (!retry.error && retry.data) return { success: true, record: retry.data as TrainerAttendance, alreadyRecorded: true }
      }
      // The DB independently re-checks the current geofence; never report
      // a successful check-in unless a database record was actually returned.
      if (/outside school geofence/i.test(error.message)) return { success: false, code: 'outside_region' }
      if (/valid location near the assigned school/i.test(error.message)) {
        const {data: latest} = await supabase.from('schools').select('max_gps_accuracy_meters').eq('id',schoolId).maybeSingle()
        return { success: false, code: 'inaccurate_location', accuracyMeters: position!.accuracy, maxAccuracyMeters: latest?.max_gps_accuracy_meters ?? school.max_gps_accuracy_meters }
      }
      if (/active school required/i.test(error.message)) return { success: false, code: 'school_unavailable' }
      return { success: false, code: 'unconfirmed' }
    }
    if (!data) return { success: false, code: 'unconfirmed' }
    return { success: true, record: data as TrainerAttendance, alreadyRecorded: false, metrics: { ...metrics, distanceMeters: data.check_in_distance_meters ?? metrics.distanceMeters } }
  } catch {
    return { success: false, code: 'unconfirmed' }
  }
}

export async function checkOutTrainer(schoolId:string,position:CheckInPosition|null):Promise<CheckInResult> {
  try {
    const {supabase,profile}=await getAuthenticatedStaff()
    if(profile.role!=='trainer'||profile.school_id!==schoolId)return {success:false,code:'not_authorized'}
    const {data:school,error:schoolError}=await supabase.from('schools').select('id,latitude,longitude,geofence_radius_meters,max_gps_accuracy_meters').eq('id',schoolId).eq('is_active',true).is('deleted_at',null).maybeSingle()
    if(schoolError)return {success:false,code:'unconfirmed'}
    if(!school)return {success:false,code:'school_unavailable'}
    const find=()=>supabase.from('trainer_attendance').select('*').eq('trainer_id',profile.id).eq('school_id',schoolId).eq('attendance_date',indiaDay()).maybeSingle()
    const {data:existing,error:readError}=await find()
    if(readError)return {success:false,code:'unconfirmed'}
    if(existing?.check_out_time)return {success:true,record:existing as TrainerAttendance,alreadyRecorded:true}
    const verification=evaluateCheckInPosition(position,school)
    if(!verification.success)return verification
    const {metrics}=verification
    const fields={check_out_time:new Date().toISOString(),check_out_latitude:position!.latitude,check_out_longitude:position!.longitude,check_out_accuracy_meters:metrics.accuracyMeters,check_out_distance_meters:metrics.distanceMeters}
    const {data,error}=existing?await supabase.from('trainer_attendance').update(fields).eq('id',existing.id).eq('trainer_id',profile.id).is('check_out_time',null).select().maybeSingle():
      await supabase.from('trainer_attendance').insert({...fields,trainer_id:profile.id,school_id:schoolId,check_in_time:null,status:'absent',idempotency_key:'checkout_'+profile.id+'_'+schoolId+'_'+indiaDay()}).select().single()
    if(error||!data){
      const retry=await find()
      if(!retry.error&&retry.data?.check_out_time)return {success:true,record:retry.data as TrainerAttendance,alreadyRecorded:true}
      if(/outside school geofence/i.test(error?.message||''))return {success:false,code:'outside_region'}
      if(/valid location near the assigned school/i.test(error?.message||''))return {success:false,code:'inaccurate_location',accuracyMeters:position!.accuracy,maxAccuracyMeters:school.max_gps_accuracy_meters}
      return {success:false,code:'unconfirmed'}
    }
    return {success:true,record:data as TrainerAttendance,alreadyRecorded:false,metrics:{...metrics,distanceMeters:data.check_out_distance_meters??metrics.distanceMeters}}
  }catch{return {success:false,code:'unconfirmed'}}
}

export async function getTrainerAttendance(trainerId: string, schoolId: string, limit = 30) {
  const { supabase } = await getAuthenticatedStaff()
  return supabase.from('trainer_attendance').select('*').eq('trainer_id', trainerId).eq('school_id', schoolId).order('created_at',{ascending:false}).limit(limit)
}

export async function getTodayTrainerAttendance(trainerId: string, schoolId: string, date: string) {
  const { supabase } = await getAuthenticatedStaff()
  return supabase.from('trainer_attendance').select('*').eq('trainer_id',trainerId).eq('school_id',schoolId)
    .eq('attendance_date',date).order('check_in_time',{ascending:false}).limit(1).maybeSingle()
}

export async function getSchool(schoolId: string) {
  const { supabase } = await getAuthenticatedStaff()
  return supabase.from('schools').select('*').eq('id',schoolId).is('deleted_at',null).single()
}

export async function getSchools() {
  const { supabase } = await getAuthenticatedStaff()
  return supabase.from('schools').select('id,name').eq('is_active',true).is('deleted_at',null).order('name')
}
