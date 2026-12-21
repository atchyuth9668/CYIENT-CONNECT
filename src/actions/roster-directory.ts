'use server'

import { getAuthenticatedStaff } from '@/lib/server-supabase'
import { ROSTER_PAGE_SIZE, rosterSearchFilter, type DirectoryClass, type DirectoryFilters, type DirectorySchool, type DirectoryStudent } from '@/lib/roster-directory'

const schoolFields = 'id,name,code,is_active,deleted_at'
const classFields = 'id,school_id,name,grade,section,is_active,deleted_at'
const validId = (id: string) => !id || /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)

async function adminClient() {
  const { supabase, profile } = await getAuthenticatedStaff()
  if (profile.role !== 'admin') throw new Error('Administrator access required.')
  return supabase
}

export async function getAdminRosterOptions() {
  const supabase = await adminClient()
  // Get all options in bounded batches, including historical schools/classes.
  // Do not rely on the API's default row limit.
  async function list(table: 'schools' | 'classes', fields: string) {
    const rows: unknown[] = []
    for (let start = 0; ; start += 500) {
      const { data, error } = await supabase.from(table).select(fields).order('id').range(start, start + 499)
      if (error) throw new Error('Could not load ' + table + ': ' + error.message)
      rows.push(...(data || []))
      if (!data || data.length < 500) break
    }
    return rows
  }

  const [schools, classes, total, active, schoolCount] = await Promise.all([
    list('schools', schoolFields),
    list('classes', classFields),
    supabase.from('students').select('id', { count: 'exact', head: true }).is('deleted_at', null),
    supabase.from('students').select('id', { count: 'exact', head: true }).is('deleted_at', null).eq('is_active', true),
    supabase.from('schools').select('id', { count: 'exact', head: true }).is('deleted_at', null),
  ])
  if (total.error || active.error || schoolCount.error) throw new Error('Could not load directory totals.')
  return {
    schools: (schools as DirectorySchool[]).sort((a, b) => a.name.localeCompare(b.name) || a.code.localeCompare(b.code)),
    classes: (classes as DirectoryClass[]).sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true })),
    schoolCount: schoolCount.count ?? 0,
    total: total.count ?? 0,
    active: active.count ?? 0,
  }
}

export async function getAdminStudentPage(filters: DirectoryFilters) {
  const supabase = await adminClient()
  if (!filters || typeof filters.schoolId !== 'string' || typeof filters.classId !== 'string' ||
      typeof filters.search !== 'string' || !validId(filters.schoolId) || !validId(filters.classId) ||
      !['all', 'active', 'inactive'].includes(filters.status) ||
      !Number.isSafeInteger(filters.page) || filters.page < 0 || filters.page > 100000) {
    throw new Error('Invalid student filters.')
  }

  let query = supabase.from('students').select(
    'id,school_id,class_id,full_name,roll_number,is_active,school:schools!students_school_id_fkey(' + schoolFields + '),classroom:classes!students_class_id_fkey(' + classFields + ')',
    { count: 'exact' }
  ).is('deleted_at', null)
  if (filters.schoolId) query = query.eq('school_id', filters.schoolId)
  if (filters.classId) query = query.eq('class_id', filters.classId)
  if (filters.status !== 'all') query = query.eq('is_active', filters.status === 'active')
  const search = rosterSearchFilter(filters.search)
  if (search) query = query.or(search)
  const start = filters.page * ROSTER_PAGE_SIZE
  const { data, count, error } = await query.order('full_name').order('id').range(start, start + ROSTER_PAGE_SIZE - 1)
  if (error) throw new Error('Could not load students: ' + error.message)
  return { students: (data || []) as unknown as DirectoryStudent[], count: count ?? 0, pageSize: ROSTER_PAGE_SIZE }
}
