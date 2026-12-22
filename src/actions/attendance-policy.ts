'use server'
import {getAuthenticatedStaff} from '@/lib/server-supabase'
import {validMonth,REGULARIZATION_TYPES,type AttendanceMonth,type RequestCategory} from '@/lib/attendance-policy'
const uuid=(s:string)=>typeof s==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s)
const msg=(e:unknown)=>e instanceof Error?e.message:'Unable to complete the request.'
export async function getAttendanceMonth(month:string,school='',trainer=''):Promise<AttendanceMonth>{
 const {supabase,profile}=await getAuthenticatedStaff()
 if(!['admin','trainer'].includes(profile.role)||!validMonth(month)||school&&!uuid(school)||trainer&&!uuid(trainer))throw new Error('Select a valid attendance month.')
 const {data,error}=await supabase.rpc('attendance_month',{month_start:month+'-01',school_filter:school||null,trainer_filter:trainer||null})
 if(error||!data||!Array.isArray(data.rows)||!Array.isArray(data.requests))throw new Error(error?.message||'Unable to load attendance.')
 return data as AttendanceMonth
}
export async function submitRegularization(input:{id:string;school:string;day:string;category:RequestCategory;reason:string;start:string;end:string;proof:string|null}){
 try{
  const {supabase,profile}=await getAuthenticatedStaff()
  if(profile.role!=='trainer'||!input||!uuid(input.id)||!uuid(input.school)||!Object.hasOwn(REGULARIZATION_TYPES,input.category))throw new Error('Trainer access and valid request required.')
  const {data,error}=await supabase.rpc('submit_attendance_regularization',{request_id:input.id,target_school:input.school,day_date:input.day,request_category:input.category,reason_text:input.reason,proposed_in:input.start,proposed_out:input.end,attachment:input.proof})
  if(error||data!==input.id)throw new Error(error?.message||'Submission could not be confirmed.')
  return {success:true as const}
 }catch(e){return {success:false as const,error:msg(e)}}
}
export async function reviewRegularization(id:string,approve:boolean,note:string){
 try{
  const {supabase,profile}=await getAuthenticatedStaff()
  if(profile.role!=='admin'||!uuid(id))throw new Error('Administrator access required.')
  const {data,error}=await supabase.rpc('review_attendance_regularization',{request_id:id,approve,review_note:note})
  if(error||data!==id)throw new Error(error?.message||'Review could not be confirmed.')
  return {success:true as const}
 }catch(e){return {success:false as const,error:msg(e)}}
}
export async function getCalendarSettings(school:string,month:string){
 const {supabase,profile}=await getAuthenticatedStaff()
 if(profile.role!=='admin'||!uuid(school)||!validMonth(month))throw new Error('Administrator access required.')
 const [weeks,days]=await Promise.all([
  supabase.from('attendance_weekly_calendars').select('effective_on,working_days,changed_at').eq('school_id',school).order('effective_on',{ascending:false}).limit(60),
  supabase.from('attendance_calendar_dates').select('attendance_date,is_working,label,changed_at').eq('school_id',school).gte('attendance_date',month+'-01').lt('attendance_date',new Date(Date.UTC(Number(month.slice(0,4)),Number(month.slice(5)),1)).toISOString().slice(0,10)).order('attendance_date')
 ])
 if(weeks.error||days.error)throw new Error('Could not load school calendar.')
 return {weeks:(weeks.data||[]) as {effective_on:string;working_days:number[];changed_at:string}[],days:(days.data||[]) as {attendance_date:string;is_working:boolean;label:string;changed_at:string}[]}
}
export async function saveCalendar(input:{school:string;date:string;days:number[]|null;working:boolean|null;label:string}){
 try{
  const {supabase,profile}=await getAuthenticatedStaff()
  if(profile.role!=='admin'||!input||!uuid(input.school))throw new Error('Administrator access required.')
  const {error}=await supabase.rpc('set_attendance_calendar',{target_school:input.school,effective_date:input.date,weekdays:input.days,working:input.working,day_label:input.label})
  if(error)throw new Error(error.message)
  return {success:true as const}
 }catch(e){return {success:false as const,error:msg(e)}}
}
