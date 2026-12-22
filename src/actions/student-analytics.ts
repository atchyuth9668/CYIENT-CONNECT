'use server'
import {getAuthenticatedStaff} from '@/lib/server-supabase'
import {validRange,type DateRange,type AnalyticsReport} from '@/lib/student-analytics'

async function adminClient(){
  const {supabase,profile}=await getAuthenticatedStaff()
  if(profile.role!=='admin')throw new Error('Administrator access required.')
  return supabase
}
export async function getAnalyticsSchools(){
  const supabase=await adminClient()
  const items:{id:string;name:string;code:string;is_active:boolean;deleted_at:string|null}[]=[]
  for(let offset=0;;offset+=500){
    const {data,error}=await supabase.from('schools').select('id,name,code,is_active,deleted_at').order('id').range(offset,offset+499)
    if(error)throw new Error('Unable to load schools. Retry.')
    items.push(...(data||[]))
    if(!data||data.length<500)break
  }
  return items.sort((a,b)=>a.name.localeCompare(b.name))
}
export async function getStudentAnalytics(schoolId:string,range:DateRange):Promise<AnalyticsReport>{
  const supabase=await adminClient()
  if(typeof schoolId!=='string'||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(schoolId)||!validRange(range))throw new Error('Select a school and a valid date range of up to one year.')
  const {data,error}=await supabase.rpc('student_attendance_analytics',{target_school:schoolId,from_date:range.from,to_date:range.to})
  if(error||!data?.school||!Array.isArray(data.classes)||!Array.isArray(data.students)||!Array.isArray(data.monthly))throw new Error('Unable to load attendance analytics. Please retry.')
  return data as AnalyticsReport
}
