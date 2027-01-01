'use server'
import {getAuthenticatedStaff,StaffAccessError} from '@/lib/server-supabase'
import {validMonth,monthEnd} from '@/lib/attendance-policy'
import {istToday} from '@/lib/student-analytics'
import {getRoboticsAnalytics} from './robotics-sessions'
import {getAttendanceMonth} from './attendance-policy'
import {makeScorecards} from '@/lib/scorecard'
import {z} from 'zod'
export async function getScorecardSchools(){
 const {supabase,profile}=await getAuthenticatedStaff();if(profile.role!=='admin')throw new StaffAccessError('Administrator access required.',403)
 const rows:{id:string;name:string;region:string|null}[]=[]
 for(let offset=0;;offset+=500){const {data,error}=await supabase.from('schools').select('id,name,region').is('deleted_at',null).order('name').order('id').range(offset,offset+499);if(error)throw new Error('Unable to load schools.');rows.push(...data);if(data.length<500)return rows}
}
export async function getTrainerScorecards(school:string,month:string){
 const {supabase,profile}=await getAuthenticatedStaff();if(profile.role!=='admin')throw new StaffAccessError('Administrator access required.',403)
 z.string().uuid().parse(school);if(!validMonth(month))throw new Error('Choose a valid month.')
 const end=monthEnd(month)<istToday()?monthEnd(month):istToday()
 const [report,attendance,current]=await Promise.all([getRoboticsAnalytics(school,{from:month+'-01',to:end}),getAttendanceMonth(month,school),supabase.from('staff_profiles').select('id,full_name').eq('school_id',school).eq('role','trainer').eq('is_active',true).is('deleted_at',null)])
 if(current.error)throw new Error('Unable to load assigned trainers.')
 const topics:{evidence_session_id:string|null}[]=[]
 for(let offset=0;;offset+=500){const {data,error}=await supabase.from('curriculum_topics').select('evidence_session_id').eq('school_id',school).eq('status','completed').gte('completed_at',month+'-01T00:00:00+05:30').lt('completed_at',new Date(new Date(end+'T00:00:00+05:30').getTime()+86400000).toISOString()).order('id').range(offset,offset+499);if(error)throw new Error('Unable to load curriculum metrics.');topics.push(...data);if(data.length<500)break}
 return {school:report.school.name,month,rows:makeScorecards(report,attendance.rows,topics,(current.data||[]).map(t=>({id:t.id,name:t.full_name})))}
}
