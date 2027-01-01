import {createApiDiagnostics} from '@/lib/api-diagnostics'
import {getScorecardSchools,getTrainerScorecards} from '@/actions/scorecards'
import {getApprovals,getApprovalProof,getIssueApprovalProof,decideApproval} from '@/actions/approvals'
import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { withMobileAuth, getAuthenticatedStaff, StaffAccessError } from '@/lib/server-supabase'
import { checkInTrainer, checkOutTrainer, getTrainerAttendanceWorkspace } from '@/actions/attendance'
import { getIssueReports, getIssueSchools,submitIssueReport,updateIssueStatus } from '@/actions/issues'
import { getSessionSchools, getSessionRoster, getRoboticsSessions, getRoboticsSessionDetail, beginRoboticsSession, saveRoboticsSession, cancelRoboticsSessionStart } from '@/actions/robotics-sessions'
import { getOverviewData } from '@/actions/overview'
import { submitLeaveRequest,approveLeaveRequest } from '@/actions/leave'
import { istToday } from '@/lib/student-analytics'
import {getAttendanceMonth,submitRegularization,reviewRegularization} from '@/actions/attendance-policy'
import {getInbox,markInboxRead,getAssets,getAssessments,getOperationsClasses,getOperationsStudents,recordAssessment,setPushDevice,getAssetHistory,saveAsset,importRoster,promoteRoster,getPromotionHistory,getTriageProviders,saveTriage} from '@/actions/operations'
import {assessmentInput,assetInput,importInput,promotionInput,triageInput,parseRosterCsv} from '@/lib/operations'
import {findAssetByQr,getCurriculum,curriculumSessions,advanceCurriculum,getSchoolSummaries,getReportSnapshots,getOversightAccounts,getOversightSchools,saveOversightAccount,resetOversightLogin,setRegionalScope,setRegionalApprovalAccess,reportEmailPreference,saveCurriculum} from '@/actions/expansion'
import {isOversight,advanceInput,oversightInput,curriculumInput} from '@/lib/expansion'
import { buildWorkQueue } from '@/lib/work-queue'

const id=z.string().uuid()
const day=z.string().regex(/^\d{4}-\d{2}-\d{2}$/)
const page=z.coerce.number().int().min(0).max(100000)
const position=z.object({latitude:z.number().min(-90).max(90),longitude:z.number().min(-180).max(180),accuracy:z.number().nonnegative(),capturedAt:z.number(),mocked:z.boolean().optional()})
const mutation=z.discriminatedUnion('action',[
 z.object({action:z.literal('save_asset'),input:assetInput}),
 z.object({action:z.literal('save_curriculum'),input:curriculumInput}),
 z.object({action:z.literal('preview_roster'),csv:z.string().max(150000)}),
 z.object({action:z.literal('import_roster'),input:importInput}),
 z.object({action:z.literal('promote_roster'),input:promotionInput}),
 z.object({action:z.literal('save_triage'),input:triageInput}),
 z.object({action:z.literal('save_oversight'),input:oversightInput}),
 z.object({action:z.literal('reset_oversight'),id}),
 z.object({action:z.literal('set_regional_scope'),id,region:z.string().trim().min(1).max(100).nullable()}),
 z.object({action:z.literal('set_regional_approval_access'),id,enabled:z.boolean()}),
 z.object({action:z.literal('report_email_preference'),enabled:z.boolean()}),
 z.object({action:z.literal('advance_curriculum'),input:advanceInput}),
 z.object({action:z.literal('report_issue'),schoolId:id,category:z.string().max(100),description:z.string().trim().min(1).max(5000),photos:z.array(z.string().max(300)).max(5),requestId:id}),
 z.object({action:z.literal('transition_issue'),issueId:id,status:z.enum(['inspected','resolved','pending_teacher_approval','pending_admin_approval','approved','rejected']),reason:z.string().max(1000).optional(),photos:z.array(z.string().max(300)).max(5).optional()}),
 z.object({action:z.literal('request_leave'),schoolId:id,start:day,end:day,reason:z.string().trim().min(1).max(1000),requestId:id}),
 z.object({action:z.literal('decide_approval'),kind:z.enum(['leave','regularization','issue']),id,approve:z.boolean(),note:z.string().max(1000)}),
 z.object({action:z.literal('review_leave'),id,reject:z.boolean(),reason:z.string().max(1000)}),
 z.object({action:z.literal('request_regularization'),id,school:id,day,category:z.enum(['late_arrival','early_departure','missed_in','missed_out','missed_both','multiple_exceptions','gps_technical','official_duty']),reason:z.string().trim().min(1).max(1000),start:z.string().regex(/^\d{2}:\d{2}$/),end:z.string().regex(/^\d{2}:\d{2}$/),proof:z.string().max(300).nullable()}),
 z.object({action:z.literal('review_regularization'),id,approve:z.boolean(),note:z.string().max(1000)}),
 z.object({action:z.literal('mark_inbox'),id:id.optional()}),
 z.object({action:z.literal('record_assessment'),input:assessmentInput}),
 z.object({action:z.literal('push_device'),token:z.string().max(200),enabled:z.boolean()}),
 z.object({action:z.enum(['clock_in','clock_out']),schoolId:id,position}),
 z.object({action:z.enum(['begin_session','cancel_session']),schoolId:id,id}),
 z.object({action:z.literal('save_session'),input:z.object({id,schoolId:id,classId:id,date:day,duration:z.number().int().min(1).max(1440),topic:z.string().trim().min(1).max(250),remarks:z.string().max(2000),marks:z.array(z.object({student_id:id,status:z.enum(['present','late','absent'])})).min(1).max(2500),editing:z.boolean(),expectedUpdatedAt:z.string().nullable()})}),
])
async function authorized(req:NextRequest,work:()=>Promise<unknown>){
 const diagnostic=createApiDiagnostics('mobile-workspace')
 const reply=(data:unknown,status=200)=>{diagnostic.failure(status);return NextResponse.json(data,{status,headers:diagnostic.headers})}
 const token=req.headers.get('authorization')?.match(/^Bearer ([A-Za-z0-9._-]{20,8192})$/i)?.[1]
 if(!token)return reply({error:'Sign in first.'},401)
 try{return await withMobileAuth(token,async()=>{await getAuthenticatedStaff(true);return reply(await work())})}
 catch(e){if(e instanceof StaffAccessError)return reply({error:e.message},e.status);if(e instanceof z.ZodError)return reply({error:'Invalid request.'},400);return reply({error:'Request could not be completed. Please retry.'},500)}
}
export async function GET(req:NextRequest){return authorized(req,async()=>{
 const action=req.nextUrl.searchParams.get('action'), param=(name:string)=>req.nextUrl.searchParams.get(name)||''
 const {profile,supabase}=await getAuthenticatedStaff(true)
 if(isOversight(profile.role)&&!['profile','inbox','school_summary','report_snapshots','report_email_preference',...(profile.role==='regional_manager'?['approvals','approval_proof','issue_approval_proof']:[])].includes(action||''))throw new StaffAccessError('Oversight access only.',403)
 switch(action){
  case 'oversight_accounts':return {accounts:await getOversightAccounts(),schools:await getOversightSchools()}
  case 'asset_qr':return findAssetByQr(param('label'))
 case 'curriculum':return getCurriculum(id.parse(param('schoolId')),id.parse(param('classId')),z.coerce.number().int().parse(param('year')),page.parse(param('page')||0),param('archived')==='true')
 case 'curriculum_sessions':return curriculumSessions(id.parse(param('schoolId')),id.parse(param('classId')),z.coerce.number().int().parse(param('year')),page.parse(param('page')||0))
 case 'school_summary':return getSchoolSummaries(param('from'),param('to'))
 case 'report_email_preference':return reportEmailPreference()
  case 'report_snapshots':return getReportSnapshots(page.parse(param('page')||0),param('frequency'))
 case 'profile':{
   const admin=profile.role==='admin'
   let regionalApprover=false
   if(profile.role==='regional_manager'){
    const {data}=await supabase.from('regional_manager_scopes').select('can_approve').eq('staff_id',profile.id).maybeSingle()
    regionalApprover=data?.can_approve===true
   }
   return {id:profile.id,name:profile.full_name,role:profile.role,schoolId:profile.school_id,phase2:{approvals:admin||regionalApprover,scorecards:admin,regionalScope:admin,regionalApprovals:admin,reportEmail:process.env.REPORT_EMAIL_ENABLED==='true'}}
  }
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
  case 'session_detail':{
   const detail=await getRoboticsSessionDetail(id.parse(param('schoolId')),id.parse(param('sessionId')))
   if(profile.role==='trainer'&&detail.session.trainer_id!==profile.id)throw new StaffAccessError('Session access required.',403)
   return detail
  }
  case 'sessions':return getRoboticsSessions(param('schoolId')?id.parse(param('schoolId')):'',param('classId')?id.parse(param('classId')):'',page.parse(param('page')||0),undefined,{...(profile.role==='trainer'?{trainerId:profile.id}:{}),from:param('from')||undefined,to:param('to')||undefined})
  case 'issues':return getIssueReports(param('schoolId')?id.parse(param('schoolId')):undefined,undefined,page.parse(param('page')||0))
  case 'leave':{if(profile.role==='service_provider')throw new StaffAccessError('Leave access required.',403);const {data,error,count}=await supabase.from('leave_requests').select('id,start_date,end_date,reason,status,school:schools(name),trainer:staff_profiles!leave_requests_trainer_id_fkey(full_name)',{count:'exact'}).is('deleted_at',null).order('created_at',{ascending:false}).order('id').range(page.parse(param('page')||0)*50,page.parse(param('page')||0)*50+49);if(error)throw error;return {rows:data,count:count||0,pageSize:50}}
  case 'regularizations':return getAttendanceMonth(param('month')||istToday().slice(0,7),param('schoolId'))
  case 'scorecard_schools':return getScorecardSchools()
  case 'trainer_scorecards':return getTrainerScorecards(id.parse(param('schoolId')),param('month'))
  case 'approvals':return getApprovals(z.enum(['leave','regularization','issue']).parse(param('kind')),page.parse(param('page')||0))
  case 'issue_approval_proof':return {url:await getIssueApprovalProof(id.parse(param('id')),z.coerce.number().int().min(0).max(9).parse(param('index')))}
  case 'approval_proof':return {url:await getApprovalProof(id.parse(param('id')))}
  case 'inbox':return getInbox(page.parse(param('page')||0))
  case 'inventory':return getAssets(id.parse(param('schoolId')),page.parse(param('page')||0),param('archived')==='true',z.string().max(80).parse(param('search')))
  case 'asset_history':return getAssetHistory(id.parse(param('schoolId')),id.parse(param('assetId')))
  case 'promotion_history':{if(profile.role!=='admin')throw new StaffAccessError('Administrator access required.',403);return getPromotionHistory(id.parse(param('schoolId')),page.parse(param('page')||0))}
  case 'triage_providers':return getTriageProviders()
  case 'assessments':return getAssessments(id.parse(param('schoolId')),param('classId'),page.parse(param('page')||0))
  case 'operation_classes':return getOperationsClasses(id.parse(param('schoolId')))
  case 'operation_students':return getOperationsStudents(id.parse(param('schoolId')),id.parse(param('classId')))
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
 const {profile}=await getAuthenticatedStaff(true)
 if(['save_asset','save_curriculum','preview_roster','import_roster','promote_roster','save_triage','save_oversight','reset_oversight'].includes(body.action)&&profile.role!=='admin')throw new StaffAccessError('Administrator access required.',403)
 if(isOversight(profile.role)&&!['mark_inbox','push_device','report_email_preference',...(profile.role==='regional_manager'?['decide_approval']:[])].includes(body.action))throw new StaffAccessError('Oversight access only.',403)
 switch(body.action){
  case 'save_asset':return saveAsset(body.input)
  case 'save_curriculum':return saveCurriculum(body.input)
  case 'preview_roster':{if(profile.role!=='admin')throw new StaffAccessError('Administrator access required.',403);try{return {success:true,data:parseRosterCsv(body.csv)}}catch(e){return {success:false,error:e instanceof Error?e.message:'Invalid CSV.'}}}
  case 'import_roster':return importRoster(body.input)
  case 'promote_roster':return promoteRoster(body.input)
  case 'save_triage':return saveTriage(body.input)
  case 'save_oversight':return saveOversightAccount(body.input)
  case 'set_regional_scope':return setRegionalScope(body.id,body.region)
  case 'set_regional_approval_access':return setRegionalApprovalAccess(body.id,body.enabled)
  case 'report_email_preference':return reportEmailPreference(body.enabled)
  case 'reset_oversight':return resetOversightLogin(body.id)
  case 'advance_curriculum':return advanceCurriculum(body.input)
  case 'report_issue':return submitIssueReport('',body.schoolId,body.category,body.description,body.photos,body.requestId)
  case 'transition_issue':return updateIssueStatus(body.issueId,body.status,'','',body.status,undefined,body.reason,body.photos)
  case 'request_leave':return submitLeaveRequest('',body.schoolId,body.start,body.end,body.reason,body.requestId)
  case 'decide_approval':return decideApproval(body.kind,body.id,body.approve,body.note)
  case 'review_leave':return approveLeaveRequest(body.id,'',body.reject,body.reason)
  case 'request_regularization':return submitRegularization(body)
  case 'review_regularization':return reviewRegularization(body.id,body.approve,body.note)
  case 'mark_inbox':return markInboxRead(body.id)
  case 'record_assessment':return recordAssessment(body.input)
  case 'push_device':return setPushDevice(body.token,body.enabled)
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
