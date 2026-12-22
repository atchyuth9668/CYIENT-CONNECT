'use server'
import { getAuthenticatedStaff } from '@/lib/server-supabase'
import type { StudentAttendance } from '@/types/database'

export async function markStudentAttendance(schoolId:string,classId:string,studentId:string,attendanceDate:string,status:'present'|'late'|'absent',_markedBy:string) {
  try {
    const {supabase,profile}=await getAuthenticatedStaff()
    if (!['present','late','absent'].includes(status) || !/^\d{4}-\d{2}-\d{2}$/.test(attendanceDate)) throw new Error('Invalid attendance value.')
    if (profile.role !== 'admin' && (profile.role !== 'trainer' || profile.school_id !== schoolId)) throw new Error('Not authorized for this school.')
    const { data: student, error: studentError } = await supabase.from('students').select('id').eq('id',studentId).eq('class_id',classId).eq('school_id',schoolId).is('deleted_at',null).eq('is_active',true).maybeSingle()
    if (studentError || !student) throw new Error('Student is not in this class.')
    const {data,error}=await supabase.from('student_attendance').upsert({
      school_id:schoolId,class_id:classId,student_id:studentId,attendance_date:attendanceDate,status,marked_by:profile.id,
      marked_at:new Date().toISOString(),idempotency_key:`student_att_${schoolId}_${classId}_${studentId}_${attendanceDate}`,
    },{onConflict:'school_id,class_id,student_id,attendance_date'}).select().single()
    if(error) throw new Error(error.message)
    return {success:true,data:data as StudentAttendance}
  } catch(e) {return {success:false,error:e instanceof Error?e.message:String(e)}}
}
export async function getStudentAttendance(schoolId:string,classId:string,date:string) {
  const {supabase}=await getAuthenticatedStaff()
  return supabase.from('student_attendance').select('*').eq('school_id',schoolId).eq('class_id',classId).eq('attendance_date',date)
}
export async function getStudentsByClass(classId:string) {
  const {supabase}=await getAuthenticatedStaff()
  return supabase.from('students').select('*').eq('class_id',classId).eq('is_active',true).is('deleted_at',null).order('full_name')
}

export async function getLegacyAttendancePage(schoolId:string,classId:string,date:string,page:number){
  const {supabase,profile}=await getAuthenticatedStaff()
  if(!(profile.role==='admin'||profile.role==='trainer'&&profile.school_id===schoolId)||!Number.isInteger(page)||page<0||page>100000)throw new Error('Not authorized.')
  const size=25
  const {data,error,count}=await supabase.from('student_attendance').select('id,status,student:students(full_name,roll_number)',{count:'exact'}).eq('school_id',schoolId).eq('class_id',classId).eq('attendance_date',date).order('id').range(page*size,page*size+size-1)
  if(error)throw new Error('Could not load historical attendance.')
  return {rows:(data||[]) as unknown as {id:string;status:string;student:{full_name:string;roll_number:string|null}|null}[],count:count||0,pageSize:size}
}
