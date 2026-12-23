import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { withMobileAuth, getAuthenticatedStaff, StaffAccessError } from '@/lib/server-supabase'
import { checkInTrainer, checkOutTrainer, getTrainerAttendanceWorkspace } from '@/actions/attendance'
import { getIssueReports, getIssueSchools } from '@/actions/issues'
import { getSessionSchools, getSessionRoster, getRoboticsSessions, beginRoboticsSession, saveRoboticsSession, cancelRoboticsSessionStart } from '@/actions/robotics-sessions'
import { getOverviewData } from '@/actions/overview'
import { getLeaveRequests } from '@/actions/leave'
import { istToday } from '@/lib/student-analytics'
import { buildWorkQueue } from '@/lib/work-queue'

const reply=(data:unknown,status=200)=>NextResponse.json(data,{status,headers:{'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}})
const id=z.string().uuid()
const day=z.string().regex(/^\d{4}-\d{2}-\d{2}$/)
const page=z.coerce.number().int().min(0).max(100000)
const position=z.object({latitude:z.number().min(-90).max(90),longitude:z.number().min(-180).max(180),accuracy:z.number().nonnegative(),capturedAt:z.number(),mocked:z.boolean().optional()})
const mutation=z.discriminatedUnion('action',[
 z.object({action:z.enum(['clock_in','clock_out']),schoolId:id,position}),
 z.object({action:z.enum(['begin_session','cancel_session']),schoolId:id,id}),
 z.object({action:z.literal('save_session'),input:z.object({id,schoolId:id,classId:id,date:day,duration:z.number().int().min(1).max(1440),topic:z.string().trim().min(1).max(250),remarks:z.string().max(2000),marks:z.array(z.object({student_id:id,status:z.enum(['present','late','absent'])})).min(1).max(2500),editing:z.boolean(),expectedUpdatedAt:z.string().nullable()})}),
])
async function authorized(req:NextRequest,work:()=>Promise<unknown>){
 const token=req.headers.get('authorization')?.match(/^Bearer ([A-Za-z0-9._-]{20,8192})$/i)?.[1]
 if(!token)return reply({error:'Sign in first.'},401)
 try{return await withMobileAuth(token,async()=>{await getAuthenticatedStaff();return reply(await work())})}
 catch(e){if(e instanceof StaffAccessError)return reply({error:e.message},e.status);if(e instanceof z.ZodError)return reply({error:'Invalid request.'},400);return reply({error:'Request could not be completed. Please retry.'},500)}
}
export async function GET(req:NextRequest){return authorized(req,async()=>{
 const action=req.nextUrl.searchParams.get('action'), param=(name:string)=>req.nextUrl.searchParams.get(name)||''
 const {profile,supabase}=await getAuthenticatedStaff()
 switch(action){
  case 'profile':return {id:profile.id,name:profile.full_name,role:profile.role,schoolId:profile.school_id}
  case 'attendance':return getTrainerAttendanceWorkspace()
  case 'schools':return getIssueSchools()
  case 'classes':{
   const schoolId=id.parse(param('schoolId'))
   const {data,error}=await supabase.from('classes').select('id,name,school_id').eq('school_id',schoolId).eq('is_active',true).is('deleted_at',null).order('name').order('id').range(page.parse(param('page')||0)*100,page.parse(param('page')||0)*100+99)
   if(error)throw new Error('Unable to load classes.')
   return {classes:data}
  }
  case 'session_schools':return getSessionSchools()
  case 'roster':return getSessionRoster(id.parse(param('schoolId')),id.parse(param('classId')))
  case 'sessions':return getRoboticsSessions(id.parse(param('schoolId')),param('classId')?id.parse(param('classId')):'',page.parse(param('page')||0))
  case 'issues':return getIssueReports(param('schoolId')?id.parse(param('schoolId')):undefined,undefined,page.parse(param('page')||0))
  case 'leave':return getLeaveRequests()
  case 'overview':
  case 'notifications':{
   const today=istToday(),data=await getOverviewData({range:{from:today.slice(0,7)+'-01',to:today},schoolId:(param('schoolId')?id.parse(param('schoolId')):''),classId:'',trainerId:''})
   return action==='notifications'?buildWorkQueue(data):data
  }
  default:throw new z.ZodError([])
 }
})}
export async function POST(req:NextRequest){return authorized(req,async()=>{
 const raw=await req.text()
 if(raw.length>300000)throw new z.ZodError([])
 let input:unknown
 try{input=JSON.parse(raw)}catch{throw new z.ZodError([])}
 const body=mutation.parse(input)
 switch(body.action){
  case 'clock_in':case 'clock_out':{
   const {position:p}=body
   if(p.mocked||Math.abs(Date.now()-p.capturedAt)>120000)return {success:false,error:'Obtain a fresh GPS position without simulated location.'}
   const coords={latitude:p.latitude,longitude:p.longitude,accuracy:p.accuracy}
   return body.action==='clock_in'?checkInTrainer(body.schoolId,coords):checkOutTrainer(body.schoolId,coords)
  }
  case 'begin_session':return beginRoboticsSession(body.schoolId,body.id)
  case 'cancel_session':return cancelRoboticsSessionStart(body.schoolId,body.id)
  case 'save_session':return saveRoboticsSession(body.input)
 }
})}
