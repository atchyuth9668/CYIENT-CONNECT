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

// New classes use one canonical display name; legacy names remain unchanged.
export function classRecord(gradeInput: unknown, sectionInput: unknown) {
  if (typeof gradeInput !== 'string' || typeof sectionInput !== 'string') {
    throw new Error('Enter a valid class and section.')
  }
  let grade = gradeInput.trim().replace(/\s+/g, ' ').replace(/^(?:class|grade)\s+/i, '').trim()
  const section = sectionInput.trim().replace(/\s+/g, ' ').replace(/^section\s+/i, '').trim().toUpperCase()
  // Accept both "7" and common inputs such as "Class 7" or "7th".
  const numeric = grade.match(/^(\d{1,2})(?:st|nd|rd|th)?$/i)
  if (numeric) grade = String(Number(numeric[1]))
  if (!grade || grade.length > 40 || /[\u0000-\u001f\u007f]/.test(grade) ||
      section.length > 20 || /[\u0000-\u001f\u007f]/.test(section)) {
    throw new Error('Enter a class (up to 40 characters) and an optional section (up to 20 characters).')
  }
  const name = (/^\d+$/.test(grade) ? 'Grade ' + grade : grade) + (section ? ' - ' + section : '')
  return {name, grade, section: section || null}
}

export function sameClass(a: Pick<DirectoryClass, 'name' | 'grade' | 'section'>, b: ReturnType<typeof classRecord>) {
  const key = (value: string) => value.trim().replace(/\s+/g, ' ').toLowerCase()
  if (key(a.name) === key(b.name)) return true
  if (!a.grade) return false
  try {
    const normalized = classRecord(a.grade, a.section || '')
    return key(normalized.grade) === key(b.grade) && key(normalized.section || '') === key(b.section || '')
  } catch { return false }
}

export function rosterClassLabel(c: Pick<DirectoryClass, 'name'>) {
  return c.name
}
