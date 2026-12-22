import 'server-only'

import {getAuthenticatedStaff} from '@/lib/server-supabase'
import {istToday,validRange} from '@/lib/student-analytics'
import {validUuid} from '@/lib/robotics-sessions'
import {monthKeys,summarizeOverview,isActive,backlogStatuses,type OverviewData,type OverviewFilter,type OverviewSchool,type OverviewClass,type OverviewTrainer,type OverviewStudent,type OverviewSession,type OverviewIssue,type OverviewResolution} from '@/lib/overview'
import type {AttendanceMonth} from '@/lib/attendance-policy'

type QueryResult<T>={data:T[]|null;error:{message:string}|null}
type PageQuery<T>=PromiseLike<QueryResult<T>>
async function allPages<T>(query:(from:number,to:number)=>PageQuery<T>):Promise<T[]>{
 const result:T[]=[]
 for(let offset=0;;offset+=500){
  const {data,error}=await query(offset,offset+499)
  if(error)throw new Error('Could not load overview data: '+error.message)
  result.push(...(data||[]))
  if(!data||data.length<500)return result
 }
}
function nextDay(day:string){const d=new Date(day+'T00:00:00Z');d.setUTCDate(d.getUTCDate()+1);return d.toISOString().slice(0,10)}
const timestamp=(day:string)=>new Date(day+'T00:00:00+05:30').toISOString()

export async function getOverviewData(input:OverviewFilter):Promise<OverviewData>{
 const {supabase,profile}=await getAuthenticatedStaff()
 const today=istToday(),role=profile.role
 if(!input||!validRange(input.range)||input.range.to>today||![input.schoolId,input.classId,input.trainerId].every(id=>typeof id==='string'&&(!id||validUuid(id))))throw new Error('Invalid overview filters.')
 if(role==='service_provider'&&(input.classId||input.trainerId))throw new Error('Invalid provider filters.')
 if(role==='trainer'&&(input.trainerId&&input.trainerId!==profile.id||input.schoolId&&input.schoolId!==profile.school_id))throw new Error('Not authorized for this school or trainer.')
 const schoolOptions=await allPages<OverviewSchool>((from,to)=>{
  let q=supabase.from('schools').select('id,name,code,is_active,deleted_at')
  if(role!=='admin')q=q.eq('is_active',true).is('deleted_at',null)
  if(role==='trainer')q=q.eq('id',profile.school_id||'00000000-0000-0000-0000-000000000000')
  return q.order('id').range(from,to)
 })
 schoolOptions.sort((a,b)=>a.name.localeCompare(b.name))
 const schoolId=role==='trainer'?(schoolOptions[0]?.id||''):input.schoolId
 if(input.schoolId&&!schoolOptions.some(s=>s.id===input.schoolId)&&role!=='trainer')throw new Error('School not available.')
 const schoolAvailable=role!=='trainer'||!!schoolId
 const trainerId=role==='trainer'?profile.id:input.trainerId
 const filter={range:input.range,schoolId,classId:input.classId,trainerId}
 const hasLearning=role!=='service_provider'&&schoolAvailable
 const activeSchoolIds=new Set(schoolOptions.filter(isActive).map(s=>s.id))
 const [classOptions,trainerOptions]=await Promise.all([
  hasLearning?allPages<OverviewClass>((from,to)=>{
   let q=supabase.from('classes').select('id,school_id,name,is_active,deleted_at')
   if(schoolId)q=q.eq('school_id',schoolId)
   return q.order('id').range(from,to)
  }):Promise.resolve([]),
  role==='admin'?allPages<OverviewTrainer>((from,to)=>supabase.from('staff_profiles').select('id,school_id,full_name,is_active,deleted_at').eq('role','trainer').order('id').range(from,to)):Promise.resolve([])
 ])
 classOptions.sort((a,b)=>a.name.localeCompare(b.name,undefined,{numeric:true}))
 trainerOptions.sort((a,b)=>a.full_name.localeCompare(b.full_name))
 if(input.classId&&!classOptions.some(c=>c.id===input.classId))throw new Error('Class not available.')
 if(role==='admin'&&trainerId&&!trainerOptions.some(t=>t.id===trainerId))throw new Error('Trainer not available.')
 const issueTrainer=role==='admin'?trainerId:''
 const start=timestamp(filter.range.from),end=timestamp(nextDay(filter.range.to))
 const scopedIssues=(period:boolean,from:number,to:number)=>{
  let q=supabase.from('issue_reports').select('id,school_id,trainer_id,category,status,created_at').is('deleted_at',null)
  if(schoolId)q=q.eq('school_id',schoolId)
  if(issueTrainer)q=q.eq('trainer_id',issueTrainer)
  if(period)q=q.gte('created_at',start).lt('created_at',end)
  else q=q.in('status',backlogStatuses)
  return q.order('id').range(from,to)
 }
 async function pendingCount(table:'leave_requests'|'attendance_regularizations'){
  let q=supabase.from(table).select('id',{count:'exact',head:true}).eq('status','pending')
  if(table==='leave_requests')q=q.is('deleted_at',null)
  else q=q.gte('attendance_date',today.slice(0,7)+'-01').lte('attendance_date',today)
  if(schoolId)q=q.eq('school_id',schoolId)
  if(trainerId)q=q.eq('trainer_id',trainerId)
  const {count,error}=await q
  if(error)throw new Error('Could not load pending approvals.')
  return count??0
 }
 // Reuse the attendance-policy RPC: it is the authoritative source of assignments,
 // holidays, approved leave, late/missed punches and approved regularizations.
 async function attendanceMonths(){
  if(role==='service_provider')return []
  const months=[...new Set([...monthKeys(filter.range),today.slice(0,7)])]
  const results:AttendanceMonth[]=[]
  for(let i=0;i<months.length;i+=3){
   const batch=await Promise.all(months.slice(i,i+3).map(async month=>{
    const {data,error}=await supabase.rpc('attendance_month',{month_start:month+'-01',school_filter:schoolId||null,trainer_filter:trainerId||null})
    if(error||!data||!Array.isArray(data.rows))throw new Error('Could not load trainer attendance.')
    return data as AttendanceMonth
   }))
   results.push(...batch)
  }
  return results
 }
 type ResolutionJoin=Omit<OverviewResolution,'issue'>&{issue:OverviewResolution['issue']|OverviewResolution['issue'][]|null}
 const [students,sessions,issues,backlog,resolutionJoins,months,pendingLeave,pendingRegularization]=await Promise.all([
  hasLearning?allPages<OverviewStudent>((from,to)=>{
   let q=supabase.from('students').select('id,school_id,class_id,is_active').is('deleted_at',null)
   if(schoolId)q=q.eq('school_id',schoolId)
   if(filter.classId)q=q.eq('class_id',filter.classId)
   return q.order('id').range(from,to)
  }):Promise.resolve([]),
  hasLearning?allPages<OverviewSession>((from,to)=>{
   let q=supabase.from('robotics_sessions').select('id,school_id,class_id,trainer_id,class_name,trainer_name,session_date,topic,duration_minutes,present_count,late_count,absent_count,created_at').gte('session_date',filter.range.from).lte('session_date',filter.range.to)
   if(schoolId)q=q.eq('school_id',schoolId)
   if(filter.classId)q=q.eq('class_id',filter.classId)
   if(trainerId)q=q.eq('trainer_id',trainerId)
   return q.order('id').range(from,to)
  }):Promise.resolve([]),
  schoolAvailable?allPages<OverviewIssue>((from,to)=>scopedIssues(true,from,to)):Promise.resolve([]),
  schoolAvailable?allPages<OverviewIssue>((from,to)=>scopedIssues(false,from,to)):Promise.resolve([]),
  schoolAvailable?allPages<ResolutionJoin>((from,to)=>{
   let q=supabase.from('issue_approval_history').select('id,issue_report_id,created_at,issue:issue_reports!inner(school_id,trainer_id,created_at)').eq('action','resolved').gte('created_at',start).lt('created_at',end).is('issue.deleted_at',null)
   if(schoolId)q=q.eq('issue.school_id',schoolId)
   if(issueTrainer)q=q.eq('issue.trainer_id',issueTrainer)
   return q.order('id').range(from,to)
  }):Promise.resolve([]),
  attendanceMonths(),
  role!=='service_provider'?pendingCount('leave_requests'):Promise.resolve(0),
  role!=='service_provider'?pendingCount('attendance_regularizations'):Promise.resolve(0)
 ])
 const resolutions:OverviewResolution[]=resolutionJoins.flatMap(r=>{const issue=Array.isArray(r.issue)?r.issue[0]:r.issue;return issue?[{...r,issue}]:[]})
 return summarizeOverview({role,filter,today,policyStart:months[0]?.policy_start||null,schoolOptions,classOptions,trainerOptions,students:students.filter(s=>activeSchoolIds.has(s.school_id)),sessions,attendance:months.flatMap(m=>m.rows),issues,backlog,resolutions,pendingLeave,pendingRegularization})
}
