'use server'
import {getAuthenticatedStaff} from '@/lib/server-supabase'

export async function getReportSchools(){
 const {supabase,profile}=await getAuthenticatedStaff()
 if(profile.role!=='admin')throw new Error('Administrator access required.')
 const {data,error}=await supabase.from('schools').select('id,name,is_active,deleted_at').order('name')
 if(error)throw new Error(error.message)
 return (data||[]).map(s=>({id:s.id,name:s.name+(s.deleted_at?' (Deleted)':!s.is_active?' (Inactive)':'')}))
}

export async function getMonthlyReportData(schoolId:string,month:number,year:number){
 const {supabase,profile}=await getAuthenticatedStaff()
 if(profile.role!=='admin')throw new Error('Administrator access required.')
 if(!Number.isInteger(month)||month<1||month>12||!Number.isInteger(year)||year<2000||year>2100)throw new Error('Invalid month or year.')
 const first=`${year}-${String(month).padStart(2,'0')}-01`
 const next=`${month===12?year+1:year}-${String(month===12?1:month+1).padStart(2,'0')}-01`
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
 const [schoolRes,trainerAttendance,studentAttendance,leaveRequests,issueReports]=await Promise.all([
   supabase.from('schools').select('*').eq('id',schoolId).single(),
   pages(()=>supabase.from('trainer_attendance').select('*,trainer:staff_profiles!trainer_attendance_trainer_id_fkey(full_name)').eq('school_id',schoolId).gte('check_in_time',start).lt('check_in_time',end)),
   pages(()=>supabase.from('student_attendance').select('*,student:students(full_name,roll_number),class:classes(name)').eq('school_id',schoolId).gte('attendance_date',first).lt('attendance_date',next)),
   pages(()=>supabase.from('leave_requests').select('*,trainer:staff_profiles!leave_requests_trainer_id_fkey(full_name)').eq('school_id',schoolId).lt('start_date',next).gte('end_date',first).is('deleted_at',null)),
   pages(()=>supabase.from('issue_reports').select('*,trainer:staff_profiles!issue_reports_trainer_id_fkey(full_name)').eq('school_id',schoolId).gte('created_at',start).lt('created_at',end).is('deleted_at',null)),
 ])
 if(schoolRes.error||!schoolRes.data)throw new Error(schoolRes.error?.message||'School not found.')
 return {school:schoolRes.data,trainerAttendance,studentAttendance,leaveRequests,issueReports,summary:{
  trainersCheckedIn:trainerAttendance.filter(a=>a.check_in_time).length,studentsPresent:studentAttendance.filter(a=>a.status==='present').length,
  pendingLeave:leaveRequests.filter(a=>a.status==='pending').length,openIssues:issueReports.filter(a=>!['approved','rejected'].includes(a.status)).length,
 }}
}
