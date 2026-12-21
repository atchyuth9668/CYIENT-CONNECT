'use server'

import { getAuthenticatedStaff } from '@/lib/server-supabase'
import { ATTENDANCE_PAGE_SIZE, attendanceDateFilter, validateAttendanceFilters, type AttendanceFilters, type AttendanceRow, type AttendanceSchool, type AttendanceTrainer } from '@/lib/admin-attendance'

const schoolFields = 'id,name,code,is_active,deleted_at'
const trainerFields = 'id,full_name,role,is_active,deleted_at'
const trainerJoin = 'trainer:staff_profiles!trainer_attendance_trainer_id_fkey!inner'

async function adminClient() {
  const { supabase, profile } = await getAuthenticatedStaff()
  if (profile.role !== 'admin') throw new Error('Administrator access required.')
  return supabase
}

export async function getAdminAttendanceOptions() {
  const supabase = await adminClient()
  // Include former/inactive trainers and archived schools to support historical records.
  async function listSchools() {
    const rows: AttendanceSchool[] = []
    for (let offset = 0; ; offset += 500) {
      const { data, error } = await supabase.from('schools').select(schoolFields).order('id').range(offset, offset + 499)
      if (error) throw new Error('Could not load schools: ' + error.message)
      rows.push(...(data || []))
      if (!data || data.length < 500) return rows.sort((a, b) => a.name.localeCompare(b.name))
    }
  }
  async function listTrainers() {
    const rows: AttendanceTrainer[] = []
    for (let offset = 0; ; offset += 500) {
      const { data, error } = await supabase.from('staff_profiles').select(trainerFields).neq('role', 'admin').order('id').range(offset, offset + 499)
      if (error) throw new Error('Could not load trainers: ' + error.message)
      rows.push(...(data || []))
      if (!data || data.length < 500) return rows.sort((a, b) => a.full_name.localeCompare(b.full_name))
    }
  }
  const [schools, trainers] = await Promise.all([listSchools(), listTrainers()])
  return { schools, trainers }
}

export async function getAdminAttendancePage(filters: AttendanceFilters) {
  const supabase = await adminClient()
  validateAttendanceFilters(filters)
  let query = supabase.from('trainer_attendance').select(
    'id,check_in_time,check_out_time,created_at,status,geofence_violation,gps_permission_denied,mock_location_suspected,is_mock_location,' +
    trainerJoin + '(' + trainerFields + '),school:schools!trainer_attendance_school_id_fkey(' + schoolFields + ')',
    { count: 'exact' },
  ).neq('trainer.role', 'admin')
  if (filters.schoolId) query = query.eq('school_id', filters.schoolId)
  if (filters.trainerId) query = query.eq('trainer_id', filters.trainerId)
  if (filters.status !== 'all') query = query.eq('status', filters.status)
  const dateFilter = attendanceDateFilter(filters.from, filters.to)
  if (dateFilter) query = query.or(dateFilter)
  const offset = filters.page * ATTENDANCE_PAGE_SIZE
  const { data, count, error } = await query.order('check_in_time', { ascending: false, nullsFirst: false })
    .order('created_at', { ascending: false }).order('id').range(offset, offset + ATTENDANCE_PAGE_SIZE - 1)
  if (error) throw new Error('Could not load attendance: ' + error.message)
  return { records: (data || []) as unknown as AttendanceRow[], count: count ?? 0, pageSize: ATTENDANCE_PAGE_SIZE }
}
