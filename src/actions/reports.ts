'use server'

import { createServerClient } from '@/lib/supabase'

export interface MonthlyReportData {
  school: any
  trainerAttendance: any[]
  studentAttendance: any[]
  leaveRequests: any[]
  issueReports: any[]
  summary: {
    trainersCheckedIn: number
    studentsPresent: number
    pendingLeave: number
    openIssues: number
  }
}

export async function getMonthlyReportData(
  schoolId: string,
  month: number,
  year: number
): Promise<MonthlyReportData> {
  const supabase = createServerClient()

  const startDate = new Date(year, month - 1, 1).toISOString()
  const endDate = new Date(year, month, 0).toISOString()

  const [schoolRes, taRes, saRes, lrRes, irRes] = await Promise.all([
    supabase.from('schools').select('*').eq('id', schoolId).is('deleted_at', null).single(),
    supabase.from('trainer_attendance').select('*, trainer:trainer_id(full_name)').eq('school_id', schoolId).gte('created_at', startDate).lte('created_at', endDate).is('deleted_at', null),
    supabase.from('student_attendance').select('*, student:student_id(full_name, roll_number)').eq('school_id', schoolId).gte('created_at', startDate).lte('created_at', endDate).is('deleted_at', null),
    supabase.from('leave_requests').select('*, trainer:trainer_id(full_name)').eq('school_id', schoolId).gte('created_at', startDate).lte('created_at', endDate).is('deleted_at', null),
    supabase.from('issue_reports').select('*, trainer:trainer_id(full_name)').eq('school_id', schoolId).gte('created_at', startDate).lte('created_at', endDate).is('deleted_at', null),
  ])

  return {
    school: schoolRes.data,
    trainerAttendance: taRes.data || [],
    studentAttendance: saRes.data || [],
    leaveRequests: lrRes.data || [],
    issueReports: irRes.data || [],
    summary: {
      trainersCheckedIn: (taRes.data || []).filter((a) => a.status === 'present').length,
      studentsPresent: (saRes.data || []).filter((a) => a.status === 'present').length,
      pendingLeave: (lrRes.data || []).filter((a) => a.status === 'pending').length,
      openIssues: (irRes.data || []).filter((a) => a.status !== 'approved').length,
    },
  }
}
