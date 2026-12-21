export const ROSTER_PAGE_SIZE = 25

export type DirectorySchool = {
  id: string
  name: string
  code: string
  is_active: boolean
  deleted_at: string | null
}
export type DirectoryClass = {
  id: string
  school_id: string | null
  name: string
  grade: string | null
  section: string | null
  is_active: boolean
  deleted_at: string | null
}
export type DirectoryStudent = {
  id: string
  school_id: string | null
  class_id: string | null
  full_name: string
  roll_number: string | null
  is_active: boolean
  school: DirectorySchool | null
  classroom: DirectoryClass | null
}
export type DirectoryFilters = {
  schoolId: string
  classId: string
  search: string
  status: 'all' | 'active' | 'inactive'
  page: number
}

// PostgREST's OR syntax is raw text. Quote the entire search pattern and
// escape LIKE metacharacters, quotes and backslashes before interpolating it.
export function rosterSearchFilter(search: string): string {
  const term = search.trim().slice(0, 100)
  if (!term) return ''
  const literal = term.replace(/[\\%_*]/g, c => '\\' + c)
  const value = JSON.stringify('%' + literal + '%')
  return 'full_name.ilike.' + value + ',roll_number.ilike.' + value
}

export function rosterClassLabel(c: Pick<DirectoryClass, 'name' | 'grade' | 'section'>) {
  const extra = [c.grade && 'Grade ' + c.grade, c.section && 'Section ' + c.section].filter(Boolean).join(' · ')
  return extra ? c.name + ' (' + extra + ')' : c.name
}
