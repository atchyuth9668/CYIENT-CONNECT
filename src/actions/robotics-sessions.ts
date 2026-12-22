'use server'
import {getAuthenticatedStaff,StaffAccessError} from '@/lib/server-supabase'
import {istToday,validRange,type DateRange} from '@/lib/student-analytics'
import {validSessionInput,validUuid,type SessionInput,type SessionRow,type SessionStudent,type SessionReport,type SessionSchool} from '@/lib/robotics-sessions'

async function schoolClient(schoolId:string){
  const {supabase,profile}=await getAuthenticatedStaff()
  if(!validUuid(schoolId)||!(profile.role==='admin'||profile.role==='trainer'&&profile.school_id===schoolId))throw new Error('Not authorized for this school.')
  return {supabase,profile}
}
export async function getSessionSchools():Promise<{success:true;schools:SessionSchool[]}|{success:false;error:string}>{
  try{
    const {supabase,profile}=await getAuthenticatedStaff()
    if(profile.role!=='admin'&&profile.role!=='trainer')return {success:false,error:'Attendance access required.'}
    if(profile.role==='trainer'&&!profile.school_id)return {success:true,schools:[]}
    const schools:SessionSchool[]=[]
    for(let offset=0;;offset+=500){
      let q=supabase.from('schools').select('id,name,code,is_active,deleted_at')
      if(profile.role==='trainer')q=q.eq('id',profile.school_id).eq('is_active',true).is('deleted_at',null)
      const {data,error}=await q.order('name').order('id').range(offset,offset+499)
      if(error)throw new Error('Could not load schools.')
      schools.push(...(data||[]) as SessionSchool[])
      if(!data||data.length<500)break
    }
    return {success:true,schools}
  }catch(e){return {success:false,error:e instanceof StaffAccessError?e.message:'Could not load schools. Please retry.'}}
}
export async function beginRoboticsSession(schoolId:string,id:string):Promise<{success:true;id:string;startedAt:string;date:string}|{success:false;error:string}>{
  try{
    if(!validUuid(id))return {success:false,error:'Invalid session.'}
    const {supabase,profile}=await schoolClient(schoolId)
    if(profile.role!=='trainer')return {success:false,error:'Only trainers can start sessions.'}
    const {data,error}=await supabase.rpc('begin_robotics_session',{session_key:id,target_school:schoolId})
    if(error)return {success:false,error:['22023','42501'].includes(error.code)?error.message:'Unable to start the session. Please retry.'}
    if(!data||data.id!==id||typeof data.started_at!=='string'||!Number.isFinite(Date.parse(data.started_at))||!validRange({from:data.session_date,to:data.session_date}))return {success:false,error:'Start time could not be confirmed. Please retry.'}
    return {success:true,id,startedAt:data.started_at,date:data.session_date}
  }catch(e){return {success:false,error:e instanceof StaffAccessError?e.message:'Unable to start the session. Check your connection and retry.'}}
}
export async function cancelRoboticsSessionStart(schoolId:string,id:string):Promise<{success:true}|{success:false;error:string}>{
  try{
    if(!validUuid(id))return {success:false,error:'Invalid session.'}
    const {supabase,profile}=await schoolClient(schoolId)
    if(profile.role!=='trainer')return {success:false,error:'Trainer access required.'}
    const {error}=await supabase.rpc('cancel_robotics_session_start',{session_key:id,target_school:schoolId})
    if(error)throw new Error(error.message)
    return {success:true}
  }catch(e){return {success:false,error:e instanceof StaffAccessError?e.message:'Could not discard the unsaved session. Please retry.'}}
}
export async function getSessionRoster(schoolId:string,classId:string):Promise<SessionStudent[]>{
  const {supabase,profile}=await schoolClient(schoolId)
  if(profile.role!=='trainer'||!validUuid(classId))throw new Error('Trainer access required.')
  const rows:SessionStudent[]=[]
  for(let offset=0;;offset+=500){
    const {data,error}=await supabase.from('students').select('id,full_name,roll_number').eq('school_id',schoolId).eq('class_id',classId).is('deleted_at',null).eq('is_active',true).order('full_name').order('id').range(offset,offset+499)
    if(error)throw new Error('Unable to load the student roster.')
    rows.push(...(data||[]).map(s=>({student_id:s.id,student_name:s.full_name,roll_number:s.roll_number})))
    if(!data||data.length<500)return rows
  }
}
export async function saveRoboticsSession(input:SessionInput):Promise<{success:true;id:string;alreadySaved:boolean}|{success:false;error:string}>{
  try{
    if(!input||!validSessionInput(input,istToday()))return {success:false,error:'Enter a valid session date, duration, topic and complete attendance.'}
    const {supabase,profile}=await schoolClient(input.schoolId)
    if(profile.role!=='trainer')return {success:false,error:'Only trainers can record sessions.'}
    const {data,error}=await supabase.rpc('save_robotics_session',{
      session_key:input.id,target_school:input.schoolId,target_class:input.classId,held_on:input.date,minutes:input.duration,
      topic_text:input.topic,remarks_text:input.remarks,attendance_marks:input.marks,editing:input.editing,expected_updated_at:input.expectedUpdatedAt
    })
    if(error)return {success:false,error:['22023','42501'].includes(error.code)?error.message:'Unable to save the session. Retry without closing the form.'}
    if(!data||data.id!==input.id)return {success:false,error:'Session confirmation unavailable. Retry without closing the form.'}
    return {success:true,id:data.id as string,alreadySaved:!!data.already_saved}
  }catch(e){return {success:false,error:e instanceof StaffAccessError?e.message:'Unable to save the session. Check your school assignment and connection, then retry without closing the form.'}}
}

export async function getRoboticsSessions(schoolId:string,classId:string,page:number,date?:string,filters?:{from?:string;to?:string;trainerId?:string}){
  const {supabase,profile}=await getAuthenticatedStaff()
  if((schoolId&&!validUuid(schoolId))||!(profile.role==='admin'||profile.role==='trainer'&&!!schoolId&&profile.school_id===schoolId))throw new Error('Not authorized for this school.')
  if((classId&&!validUuid(classId))||!Number.isInteger(page)||page<0||page>100000||date&&!validRange({from:date,to:date}))throw new Error('Invalid filters.')
  if(filters&&(filters.from&&!validRange({from:filters.from,to:filters.from})||filters.to&&!validRange({from:filters.to,to:filters.to})||filters.from&&filters.to&&!validRange({from:filters.from,to:filters.to})||filters.trainerId&&(!validUuid(filters.trainerId)||profile.role!=='admin'&&profile.id!==filters.trainerId)))throw new Error('Invalid session filters.')
  let q=supabase.from('robotics_sessions').select('*,school:schools!robotics_sessions_school_id_fkey(name,code)',{count:'exact'})
  if(schoolId)q=q.eq('school_id',schoolId)
  if(classId)q=q.eq('class_id',classId)
  if(date)q=q.eq('session_date',date)
  if(filters?.from)q=q.gte('session_date',filters.from)
  if(filters?.to)q=q.lte('session_date',filters.to)
  if(filters?.trainerId)q=q.eq('trainer_id',filters.trainerId)
  const {data,error,count}=await q.order('session_date',{ascending:false}).order('created_at',{ascending:false}).order('id').range(page*20,page*20+19)
  if(error)throw new Error('Unable to load robotics sessions.')
  return {rows:(data||[]).map(row=>{const school=Array.isArray(row.school)?row.school[0]:row.school;return {...row,school_name:school?.name??null,school_code:school?.code??null} as unknown as SessionRow}),count:count||0,pageSize:20}
}
export async function getRoboticsSessionDetail(schoolId:string,id:string){
  const {supabase}=await schoolClient(schoolId)
  if(!validUuid(id))throw new Error('Invalid session.')
  const {data:session,error}=await supabase.from('robotics_sessions').select('*,school:schools!robotics_sessions_school_id_fkey(name,code)').eq('id',id).eq('school_id',schoolId).maybeSingle()
  if(error||!session)throw new Error('Session not found.')
  const roster:SessionStudent[]=[]
  for(let offset=0;;offset+=500){
    const {data,error}=await supabase.from('robotics_session_attendance').select('student_id,student_name,roll_number,status').eq('session_id',id).order('student_name').order('student_id').range(offset,offset+499)
    if(error)throw new Error('Could not load session attendance.')
    roster.push(...(data||[]) as SessionStudent[])
    if(!data||data.length<500)break
  }
  const school=Array.isArray(session.school)?session.school[0]:session.school
  return {session:{...session,school_name:school?.name??null,school_code:school?.code??null} as unknown as SessionRow,roster}
}
export async function getRoboticsAnalytics(schoolId:string,range:DateRange):Promise<SessionReport>{
  const {supabase,profile}=await schoolClient(schoolId)
  if(profile.role!=='admin'||!validRange(range))throw new Error('Administrator access and a valid date range required.')
  const {data,error}=await supabase.rpc('robotics_session_analytics',{target_school:schoolId,from_date:range.from,to_date:range.to})
  if(error||!data?.school||!Array.isArray(data.classes)||!Array.isArray(data.students)||!Array.isArray(data.sessions)||!Array.isArray(data.trainers))throw new Error('Unable to load robotics analytics. Please retry.')
  return data as SessionReport
}
