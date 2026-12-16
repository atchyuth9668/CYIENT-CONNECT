'use server'

import { createServerClient } from '@/lib/supabase'
import { queueOfflineRecord, isOnline } from '@/lib/offline'
import type { StudentAttendance } from '@/types/database'

export interface StudentAttendanceResult {
  success: boolean
  error?: string
  data?: StudentAttendance
}

export async function markStudentAttendance(
  schoolId: string,
  classId: string,
  studentId: string,
  attendanceDate: string,
  status: 'present' | 'late' | 'absent',
  markedBy: string
): Promise<StudentAttendanceResult> {
  const supabase = createServerClient()

  const idempotencyKey = `student_att_${studentId}_${attendanceDate}_${Date.now()}`

  const record: Partial<StudentAttendance> & { idempotency_key: string } = {
    school_id: schoolId,
    class_id: classId,
    student_id: studentId,
    attendance_date: attendanceDate,
    status,
    marked_by: markedBy,
    idempotency_key: idempotencyKey,
  }

  if (!isOnline()) {
    await queueOfflineRecord('student_attendance', record)
    return { success: true }
  }

  const { data, error } = await supabase
    .from('student_attendance')
    .upsert(record, { onConflict: 'school_id,class_id,student_id,attendance_date' })
    .select()
    .single()

  if (error) return { success: false, error: error.message }
  return { success: true, data: data as StudentAttendance }
}

export async function getStudentAttendance(
  schoolId: string,
  classId: string,
  date: string
) {
  const supabase = createServerClient()
  const { data, error } = await supabase
    .from('student_attendance')
    .select('*, student:student_id(full_name, roll_number)')
    .eq('school_id', schoolId)
    .eq('class_id', classId)
    .eq('attendance_date', date)

  return { data, error }
}

export async function getStudentsByClass(classId: string) {
  const supabase = createServerClient()
  const { data, error } = await supabase
    .from('students')
    .select('*')
    .eq('class_id', classId)
    .is('deleted_at', null)
    .order('full_name', { ascending: true })

  return { data, error }
}
