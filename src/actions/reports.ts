'use server'
import {getSchoolAssignments} from '@/actions/trainer-history'
import {getAuthenticatedStaff} from '@/lib/server-supabase'

export async function getReportSchools(){
 const {supabase,profile}=await getAuthenticatedStaff()
 if(profile.role!=='admin')throw new Error('Administrator access required.')
 const {data,error}=await supabase.from('schools').select('id,name,is_active,deleted_at').order('name')
 if(error)throw new Error(error.message)
 return (data||[]).map(s=>({id:s.id,name:s.name+(s.deleted_at?' (Deleted)':!s.is_active?' (Inactive)':'')}))
}

export async function getMonthlyReportData(schoolId:string,month:number,year:number,trainerId:string=''){
 const {supabase,profile}=await getAuthenticatedStaff()
 if(profile.role!=='admin')throw new Error('Administrator access required.')
 if(!Number.isInteger(month)||month<0||month>12||!Number.isInteger(year)||year<2000||year>2100)throw new Error('Invalid month or year.')
 const first=`${year}-${String(month||1).padStart(2,'0')}-01`
 const next=`${month===12||month===0?year+1:year}-${String(month===12||month===0?1:month+1).padStart(2,'0')}-01`
 const start=new Date(first+'T00:00:00+05:30').toISOString(),end=new Date(next+'T00:00:00+05:30').toISOString()
 // Supabase caps rows per response; paginate each dataset to include the complete month.
 async function pages(query:()=>any){
   const results:any[]=[]
   for(let offset=0;;offset+=500){
     const {data,error}=await query().order('id').range(offset,offset+499)
     if(error)throw new Error(error.message)
     results.push(...(data||[]))
     if(!data||data.length<500)return results
   }
 }
 const scoped=(query:any,column:string)=>trainerId?query.eq(column,trainerId):query
 const [schoolRes,trainerAttendance,studentAttendance,roboticsSessions,leaveRequests,issueReports,allAssignments]=await Promise.all([
   supabase.from('schools').select('*').eq('id',schoolId).single(),
   pages(()=>scoped(supabase.from('trainer_attendance').select('*,trainer:staff_profiles!trainer_attendance_trainer_id_fkey(full_name)').eq('school_id',schoolId).gte('attendance_date',first).lt('attendance_date',next),'trainer_id')),
   pages(()=>scoped(supabase.from('student_attendance').select('*,student:students(full_name,roll_number),class:classes(name),trainer:staff_profiles!student_attendance_marked_by_fkey(full_name)').eq('school_id',schoolId).gte('attendance_date',first).lt('attendance_date',next),'marked_by')),
   pages(()=>scoped(supabase.from('robotics_sessions').select('*').eq('school_id',schoolId).gte('session_date',first).lt('session_date',next),'trainer_id')),
   pages(()=>scoped(supabase.from('leave_requests').select('*,trainer:staff_profiles!leave_requests_trainer_id_fkey(full_name)').eq('school_id',schoolId).lt('start_date',next).gte('end_date',first).is('deleted_at',null),'trainer_id')),
   pages(()=>scoped(supabase.from('issue_reports').select('*,trainer:staff_profiles!issue_reports_trainer_id_fkey(full_name)').eq('school_id',schoolId).gte('created_at',start).lt('created_at',end).is('deleted_at',null),'trainer_id')),
   getSchoolAssignments(schoolId),
 ])
 if(schoolRes.error||!schoolRes.data)throw new Error(schoolRes.error?.message||'School not found.')
 const assignments=allAssignments.filter(a=>(!trainerId||a.trainer_id===trainerId)&&a.started_on<next&&(!a.ended_on||a.ended_on>=first))
 const trainerName=trainerId?(allAssignments.find(a=>a.trainer_id===trainerId)?.trainer?.full_name||'Selected trainer'):'All trainers'
 return {school:schoolRes.data,assignments,trainerName,trainerAttendance,studentAttendance,roboticsSessions,leaveRequests,issueReports,summary:{
  trainersCheckedIn:trainerAttendance.filter(a=>a.check_in_time).length,legacyStudentsPresent:studentAttendance.filter(a=>a.status==='present').length,
  roboticsSessions:roboticsSessions.length,roboticsTeachingHours:Number((roboticsSessions.reduce((n,s)=>n+s.duration_minutes,0)/60).toFixed(2)),
  pendingLeave:leaveRequests.filter(a=>a.status==='pending').length,openIssues:issueReports.filter(a=>!['approved','rejected'].includes(a.status)).length,
 }}
}
