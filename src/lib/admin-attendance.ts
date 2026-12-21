export const ATTENDANCE_PAGE_SIZE = 25
export const attendanceStatuses = ['all', 'present', 'late', 'absent'] as const
export type AttendanceFilters = {
  schoolId: string
  trainerId: string
  from: string
  to: string
  status: typeof attendanceStatuses[number]
  page: number
}

export type AttendanceSchool = { id: string; name: string; code: string; is_active: boolean; deleted_at: string | null }
export type AttendanceTrainer = { id: string; full_name: string; role: string; is_active: boolean; deleted_at: string | null }
export type AttendanceRow = {
  id: string
  check_in_time: string | null
  check_out_time: string | null
  created_at: string
  status: 'present' | 'late' | 'absent'
  trainer: AttendanceTrainer
  school: AttendanceSchool | null
  geofence_violation: boolean
  gps_permission_denied: boolean
  mock_location_suspected: boolean
  is_mock_location: boolean
}

const validId = (id: unknown) => typeof id === 'string' && (!id || /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id))
function validDate(day: unknown): day is string {
  if (typeof day !== 'string') return false
  if (!day) return true
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return false
  const parsed = new Date(day + 'T00:00:00Z')
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === day && day >= '0001-01-01' && day <= '9998-12-31'
}
export function validateAttendanceFilters(filters: AttendanceFilters) {
  if (!filters || !validId(filters.schoolId) || !validId(filters.trainerId) ||
    !validDate(filters.from) || !validDate(filters.to) ||
    !attendanceStatuses.includes(filters.status) ||
    !Number.isSafeInteger(filters.page) || filters.page < 0 || filters.page > 100000) {
    throw new Error('Invalid attendance filters.')
  }
  if (filters.from && filters.to && filters.from > filters.to) throw new Error('The end date must be on or after the start date.')
}

/** Use the check-in date, falling back to the record creation date for rows without a check-in. */
export function attendanceDateFilter(from: string, to: string) {
  if (!validDate(from) || !validDate(to) || (from && to && from > to)) throw new Error('Invalid attendance dates.')
  if (!from && !to) return ''
  const start = from ? new Date(from + 'T00:00:00+05:30').toISOString() : ''
  const end = to ? new Date(new Date(to + 'T00:00:00+05:30').getTime() + 86400000).toISOString() : ''
  const conditions = (column: string) => [start && column + '.gte.' + start, end && column + '.lt.' + end].filter(Boolean)
  return 'and(' + ['check_in_time.not.is.null', ...conditions('check_in_time')].join(',') + '),and(' + ['check_in_time.is.null', ...conditions('created_at')].join(',') + ')'
}
