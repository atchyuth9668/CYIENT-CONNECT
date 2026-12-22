'use server'
import {getAuthenticatedStaff,trainerAccountOperation} from '@/lib/server-supabase'
import {formatSessionStart} from '@/lib/robotics-sessions'
import {issueCategoryLabel} from '@/lib/issue-categories'
import type {School,TrainerAssignment} from '@/types/database'

const assignmentSelect='*,trainer:staff_profiles!trainer_assignments_trainer_id_fkey(id,full_name,phone,email,is_active,deleted_at,school_id)'
const err=(e:unknown)=>e instanceof Error?e.message:String(e)
const fmt=(t?:string|null)=>t?new Date(t).toLocaleString('en-IN',{timeZone:'Asia/Kolkata'}):'—'
async function admin(){
  const {supabase,profile}=await getAuthenticatedStaff()
  if(profile.role!=='admin')throw new Error('Administrator access required.')
  return supabase
}

export async function replaceTrainer(input:{schoolId:string;outgoingId:string;incomingId:string;name:string;phone:string;email:string;lastDay:string;joiningDay:string;reason:string;leftOrganization:boolean}){
  try{
    const supabase=await admin()
    if(!input.schoolId||!input.outgoingId||!input.lastDay||!input.joiningDay||!input.reason.trim())throw new Error('Complete the trainer, dates and replacement reason.')
    if(!input.incomingId&&(!input.name.trim()||!input.phone.trim()||!input.email.trim()))throw new Error('Enter the new trainer name, mobile number and login email.')
    if(!input.incomingId)return await trainerAccountOperation(supabase,{action:'replace_trainer',schoolId:input.schoolId,outgoingId:input.outgoingId,trainer:{full_name:input.name.trim(),phone:input.phone.trim(),email:input.email.trim()},lastDay:input.lastDay,joiningDay:input.joiningDay,reason:input.reason.trim(),leftOrganization:input.leftOrganization})
    const {data,error}=await supabase.rpc('replace_school_trainer',{
      target_school:input.schoolId,outgoing_trainer:input.outgoingId,incoming_trainer:input.incomingId||null,
      new_trainer:{full_name:input.name.trim(),phone:input.phone.trim(),email:input.email.trim()},
      last_day:input.lastDay,joining_day:input.joiningDay,replacement_reason:input.reason.trim(),outgoing_left_organization:input.leftOrganization
    })
    if(error)throw new Error(error.message)
    return {success:true,id:data as string}
  }catch(e){return {success:false,error:err(e)}}
}

export async function getSchoolAssignments(schoolId:string):Promise<TrainerAssignment[]>{
  const supabase=await admin()
  const rows:TrainerAssignment[]=[]
  for(let offset=0;;offset+=500){
    const {data,error}=await supabase.from('trainer_assignments').select(assignmentSelect)
      .eq('school_id',schoolId).order('started_on',{ascending:false}).order('id').range(offset,offset+499)
    if(error)throw new Error(error.message)
    rows.push(...(data||[]) as unknown as TrainerAssignment[])
    if(!data||data.length<500)break
  }
  return rows
}

export async function getTrainerOptions(schoolId:string){
  const assignments=await getSchoolAssignments(schoolId)
  const people=new Map<string,{id:string;name:string;current:boolean}>()
  for(const a of assignments){
    const existing=people.get(a.trainer_id)
    people.set(a.trainer_id,{id:a.trainer_id,name:a.trainer?.full_name||'Unknown trainer',current:!a.ended_on||!!existing?.current})
  }
  return [...people.values()].sort((a,b)=>Number(b.current)-Number(a.current)||a.name.localeCompare(b.name))
}

export async function getSchoolOverview(schoolId:string){
  const supabase=await admin()
  const [school,assignments,trainers,students,classes,trainerAttendance,studentAttendance,roboticsSessions,leave,issues]=await Promise.all([
    supabase.from('schools').select('*').eq('id',schoolId).single(),
    getSchoolAssignments(schoolId),
    supabase.from('staff_profiles').select('id',{count:'exact',head:true}).eq('school_id',schoolId).eq('role','trainer').eq('is_active',true).is('deleted_at',null),
    supabase.from('students').select('id',{count:'exact',head:true}).eq('school_id',schoolId).eq('is_active',true).is('deleted_at',null),
    supabase.from('classes').select('id',{count:'exact',head:true}).eq('school_id',schoolId).eq('is_active',true).is('deleted_at',null),
    supabase.from('trainer_attendance').select('id',{count:'exact',head:true}).eq('school_id',schoolId),
    supabase.from('student_attendance').select('id',{count:'exact',head:true}).eq('school_id',schoolId),
    supabase.from('robotics_sessions').select('id',{count:'exact',head:true}).eq('school_id',schoolId),
    supabase.from('leave_requests').select('id',{count:'exact',head:true}).eq('school_id',schoolId).is('deleted_at',null),
    supabase.from('issue_reports').select('id',{count:'exact',head:true}).eq('school_id',schoolId).is('deleted_at',null)
  ])
  const failure=[school,trainers,students,classes,trainerAttendance,studentAttendance,roboticsSessions,leave,issues].find(r=>r.error)?.error
  if(failure||!school.data)throw new Error(failure?.message||'School not found.')
  const currentIds=new Set(assignments.filter(a=>!a.ended_on).map(a=>a.trainer_id))
  return {school:school.data as School,assignments,metrics:{
    currentTrainers:trainers.count||0,formerTrainers:new Set(assignments.filter(a=>a.ended_on&&!currentIds.has(a.trainer_id)).map(a=>a.trainer_id)).size,
    activeStudents:students.count||0,activeClasses:classes.count||0,trainerAttendance:trainerAttendance.count||0,
    studentAttendance:studentAttendance.count||0,roboticsSessions:roboticsSessions.count||0,leaveRequests:leave.count||0,issues:issues.count||0
  }}
}

type RecordKind='trainer'|'student'|'session'|'leave'|'issues'
export async function getSchoolRecords(schoolId:string,kind:RecordKind,trainerId:string,page:number){
  const supabase=await admin()
  if(!Number.isInteger(page)||page<0||page>100000)throw new Error('Invalid page.')
  const size=25
  let query:any,columns:string[],map:(r:any)=>string[],dateColumn:string
  switch(kind){
    case 'trainer':
      query=supabase.from('trainer_attendance').select('*,trainer:staff_profiles!trainer_attendance_trainer_id_fkey(full_name)',{count:'exact'}).eq('school_id',schoolId)
      if(trainerId)query=query.eq('trainer_id',trainerId)
      columns=['Date','Trainer','Actual clock-in (IST)','Actual clock-out (IST)','Raw punch status']
      map=r=>[r.attendance_date,r.trainer?.full_name||'Unknown',fmt(r.check_in_time),fmt(r.check_out_time),!r.check_in_time&&r.check_out_time?'Missed clock-in':r.status]
      dateColumn='attendance_date';break
    case 'session':
      query=supabase.from('robotics_sessions').select('*',{count:'exact'}).eq('school_id',schoolId)
      if(trainerId)query=query.eq('trainer_id',trainerId)
      columns=['Date','Start time (IST)','Class','Trainer','Topic','Duration (min)','Present','Late','Absent']
      map=r=>[r.session_date,formatSessionStart(r.started_at),r.class_name,r.trainer_name,r.topic,String(r.duration_minutes),String(r.present_count),String(r.late_count),String(r.absent_count)]
      dateColumn='session_date';break
    case 'student':
      query=supabase.from('student_attendance').select('*,student:students(full_name,roll_number),class:classes(name),trainer:staff_profiles!student_attendance_marked_by_fkey(full_name)',{count:'exact'}).eq('school_id',schoolId)
      if(trainerId)query=query.eq('marked_by',trainerId)
      columns=['Student','Class','Date','Status','Marked by']
      map=r=>[r.student?.full_name||'Unknown',r.class?.name||'—',r.attendance_date,r.status,r.trainer?.full_name||'Unknown']
      dateColumn='attendance_date';break
    case 'leave':
      query=supabase.from('leave_requests').select('*,trainer:staff_profiles!leave_requests_trainer_id_fkey(full_name)',{count:'exact'}).eq('school_id',schoolId).is('deleted_at',null)
      if(trainerId)query=query.eq('trainer_id',trainerId)
      columns=['Trainer','From','To','Reason','Status']
      map=r=>[r.trainer?.full_name||'Unknown',r.start_date,r.end_date,r.reason,r.status]
      dateColumn='start_date';break
    case 'issues':
      query=supabase.from('issue_reports').select('*,trainer:staff_profiles!issue_reports_trainer_id_fkey(full_name)',{count:'exact'}).eq('school_id',schoolId).is('deleted_at',null)
      if(trainerId)query=query.eq('trainer_id',trainerId)
      columns=['Reported by','Category','Description','Status','Created (IST)']
      map=r=>[r.trainer?.full_name||'Unknown',issueCategoryLabel(r.category),r.description,r.status,fmt(r.created_at)]
      dateColumn='created_at';break
    default:throw new Error('Invalid record category.')
  }
  const {data,error,count}=await query.order(dateColumn,{ascending:false,nullsFirst:false}).order('id').range(page*size,(page+1)*size-1)
  if(error)throw new Error(error.message)
  return {columns,rows:(data||[]).map(map) as string[][],count:count||0,pageSize:size}
}
