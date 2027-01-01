'use server'
import { getAuthenticatedStaff } from '@/lib/server-supabase'
import {validateResolutionProofPaths} from '@/lib/issue-attachment-rules'
import {validRange,istToday} from '@/lib/student-analytics'
import { priorities,type Priority } from '@/lib/operations'
import { isIssueCategory } from '@/lib/issue-categories'
import type { IssueReport, IssueStatus } from '@/types/database'

export async function submitIssueReport(_trainerId:string,schoolId:string,category:string,description:string,beforePhotoUrls:string[] = [],requestId?:string) {
  try {
    const {supabase,profile}=await getAuthenticatedStaff()
    if (!isIssueCategory(category) || typeof description!=='string'||!description.trim()||description.length>5000||beforePhotoUrls.length>5||requestId&&!/^[0-9a-f-]{36}$/i.test(requestId)) throw new Error('Choose a category and enter a description.')
    if (profile.role !== 'trainer' || profile.school_id !== schoolId) throw new Error('Only the assigned trainer may report an issue for this school.')
    if (beforePhotoUrls.some(path => !path.startsWith(schoolId+'/'+profile.user_id+'/'))) throw new Error('Invalid photo path.')
    const {data,error}=await supabase.from('issue_reports').insert({trainer_id:profile.id,school_id:schoolId,category,description:description.trim(),status:'reported',current_approval_stage:'service_provider',before_photo_urls:beforePhotoUrls,after_photo_urls:[],idempotency_key:requestId||crypto.randomUUID()}).select().single()
    if(error){if(error.code==='23505'&&requestId){const previous=await supabase.from('issue_reports').select('*').eq('idempotency_key',requestId).eq('trainer_id',profile.id).eq('school_id',schoolId).maybeSingle();if(previous.data&&previous.data.category===category&&previous.data.description===description.trim()&&JSON.stringify(previous.data.before_photo_urls||[])===JSON.stringify(beforePhotoUrls))return {success:true,data:previous.data}}throw new Error(error.message)}
    return {success:true,data}
  } catch(e) {return {success:false,error:e instanceof Error?e.message:String(e)}}
}
export async function updateIssueStatus(issueId:string,status:IssueReport['status'],_actorId:string,_actorRole:string,_action:string,_notes?:string,rejectionReason?:string,afterPhotos?:string[]) {
  try {
    const {supabase,profile}=await getAuthenticatedStaff()
    if(status==='resolved'){
      if(profile.role!=='service_provider'&&profile.role!=='admin')throw new Error('Only the service provider or administrator may resolve an issue.')
      const {data:issue,error}=await supabase.from('issue_reports').select('school_id').eq('id',issueId).is('deleted_at',null).single()
      if(error||!issue||!profile.user_id)throw new Error('Issue not available.')
      validateResolutionProofPaths(afterPhotos,issue.school_id,profile.user_id,issueId)
    }else if(afterPhotos?.length)throw new Error('Resolution proof can only be attached when resolving an issue.')
    const {error}=await supabase.rpc('transition_issue',{issue_id:issueId,next_status:status,rejection:rejectionReason||null,resolution_photos:afterPhotos||null})
    if(error){
      // A mobile worker may have lost the successful response. Recognize only
      // the exact original proof and resolving actor, never another user's transition.
      if(status==='resolved'&&afterPhotos){
        const [current,history]=await Promise.all([
          supabase.from('issue_reports').select('after_photo_urls').eq('id',issueId).is('deleted_at',null).maybeSingle(),
          supabase.from('issue_approval_history').select('id').eq('issue_report_id',issueId).eq('actor_id',profile.id).eq('action','resolved').limit(1),
        ])
        if(!current.error&&!history.error&&history.data?.length&&JSON.stringify(current.data?.after_photo_urls)===JSON.stringify(afterPhotos))return {success:true}
      }
      throw new Error(error.message)
    }
    return {success:true}
  } catch(e) {return {success:false,error:e instanceof Error?e.message:String(e)}}
}
export async function getIssueSchools() {
  const {supabase,profile}=await getAuthenticatedStaff()
  const schools: {id:string;name:string;code:string;is_active:boolean;deleted_at:string|null}[]=[]
  for(let offset=0;;offset+=500){
    let query=supabase.from('schools').select('id,name,code,is_active,deleted_at').order('id').range(offset,offset+499)
    if(profile.role!=='admin')query=query.eq('is_active',true).is('deleted_at',null)
    const {data,error}=await query
    if(error)throw new Error('Could not load issue schools: '+error.message)
    schools.push(...(data||[]))
    if(!data||data.length<500)return schools.sort((a,b)=>a.name.localeCompare(b.name))
  }
}
export async function getIssueReports(schoolId?:string,trainerId?:string,page=0,status?:IssueStatus,scope?:{from?:string;to?:string;category?:string;open?:boolean;review?:boolean;repair?:boolean;resolvedFrom?:string;resolvedTo?:string;priority?:Priority;overdue?:boolean;assignedToMe?:boolean}) {
  const {supabase,profile}=await getAuthenticatedStaff()
  const validId=(id:unknown)=>id===undefined||(typeof id==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id))
  if(!validId(schoolId)||!validId(trainerId)||!Number.isSafeInteger(page)||page<0||page>100000||
    (status!==undefined&&!['reported','inspected','resolved','pending_teacher_approval','pending_admin_approval','approved','rejected'].includes(status)))throw new Error('Invalid issue filters.')
  const range=scope?.from||scope?.to?{from:scope.from||'',to:scope.to||''}:null
  const resolvedRange=scope?.resolvedFrom||scope?.resolvedTo?{from:scope.resolvedFrom||'',to:scope.resolvedTo||''}:null
  if(range&&!validRange(range)||resolvedRange&&!validRange(resolvedRange)||scope?.category&&(typeof scope.category!=='string'||scope.category.length>120))throw new Error('Invalid issue date or category filters.')
  const start=(day:string)=>new Date(day+'T00:00:00+05:30').toISOString()
  const end=(day:string)=>new Date(Date.parse(day+'T00:00:00+05:30')+86400000).toISOString()
  // Inner embedding on the verified history event, not the issue's edited timestamp.
  const cols='*,trainer:staff_profiles!issue_reports_trainer_id_fkey(full_name),school:schools!issue_reports_school_id_fkey(name,is_active,deleted_at)'+(resolvedRange?',resolution_events:issue_approval_history!inner(id)':'')
  let q=supabase.from('issue_reports').select(cols,{count:'exact'}).is('deleted_at',null)
  if(range)q=q.gte('created_at',start(range.from)).lt('created_at',end(range.to))
  if(resolvedRange)q=q.eq('resolution_events.action','resolved').gte('resolution_events.created_at',start(resolvedRange.from)).lt('resolution_events.created_at',end(resolvedRange.to))
  if(scope?.category)q=q.eq('category',scope.category)
  if(scope?.priority){if(!priorities.includes(scope.priority))throw new Error('Invalid priority.');q=q.eq('priority',scope.priority)}
  if(scope?.overdue)q=q.lt('due_on',istToday()).in('status',['reported','inspected'])
  if(scope?.assignedToMe){if(profile.role!=='service_provider')throw new Error('Provider access required.');q=q.eq('assigned_provider_id',profile.id)}
  if(scope?.open)q=q.in('status',['reported','inspected','resolved','pending_teacher_approval','pending_admin_approval'])
  if(scope?.review)q=q.in('status',['resolved','pending_teacher_approval','pending_admin_approval'])
  if(scope?.repair)q=q.in('status',['reported','inspected'])
  if(schoolId) q=q.eq('school_id',schoolId)
  if(trainerId) q=q.eq('trainer_id',trainerId)
  if(status)q=q.eq('status',status)
  const {data,count,error}=await q.order('created_at',{ascending:false}).order('id').range(page*25,page*25+24)
  if(error)throw new Error('Could not load issue reports: '+error.message)
  return {reports:(data||[]) as unknown as (IssueReport & {trainer:{full_name:string}|null;school:{name:string;is_active:boolean;deleted_at:string|null}|null})[],count:count??0,pageSize:25}
}
export async function getIssueApprovalHistory(issueId:string) {
  const {supabase}=await getAuthenticatedStaff()
  return supabase.from('issue_approval_history').select('*').eq('issue_report_id',issueId).order('created_at')
}
