'use server'
import { getAuthenticatedStaff } from '@/lib/server-supabase'
import type { IssueReport } from '@/types/database'

export async function submitIssueReport(_trainerId:string,schoolId:string,category:string,description:string,beforePhotoUrls:string[] = []) {
  try {
    const {supabase,profile}=await getAuthenticatedStaff()
    if (!['equipment','infrastructure','safety','other'].includes(category) || !description.trim()) throw new Error('Choose a category and enter a description.')
    if (profile.role !== 'admin' && (profile.role !== 'trainer' || profile.school_id !== schoolId)) throw new Error('Not authorized for this school.')
    if (beforePhotoUrls.some(path => !path.startsWith(schoolId+'/'+profile.user_id+'/'))) throw new Error('Invalid photo path.')
    const {data,error}=await supabase.from('issue_reports').insert({trainer_id:profile.id,school_id:schoolId,category,description:description.trim(),status:'reported',current_approval_stage:'service_provider',before_photo_urls:beforePhotoUrls,after_photo_urls:[],idempotency_key:crypto.randomUUID()}).select().single()
    if(error) throw new Error(error.message)
    return {success:true,data}
  } catch(e) {return {success:false,error:e instanceof Error?e.message:String(e)}}
}
export async function updateIssueStatus(issueId:string,status:IssueReport['status'],_actorId:string,_actorRole:string,_action:string,_notes?:string,rejectionReason?:string,afterPhotos?:string[]) {
  try {
    const {supabase,profile}=await getAuthenticatedStaff()
    if(afterPhotos?.length) {
      const {data:issue,error}=await supabase.from('issue_reports').select('school_id').eq('id',issueId).single()
      if(error || !issue || afterPhotos.some(path=>!path.startsWith(issue.school_id+'/'+profile.user_id+'/'))) throw new Error('Invalid resolution photo path.')
    }
    const {error}=await supabase.rpc('transition_issue',{issue_id:issueId,next_status:status,rejection:rejectionReason||null,resolution_photos:afterPhotos||null})
    if(error) throw new Error(error.message)
    return {success:true}
  } catch(e) {return {success:false,error:e instanceof Error?e.message:String(e)}}
}
export async function getIssueReports(schoolId?:string,trainerId?:string) {
  const {supabase}=await getAuthenticatedStaff()
  let q=supabase.from('issue_reports').select('*,trainer:staff_profiles!issue_reports_trainer_id_fkey(full_name),school:schools(name)').is('deleted_at',null).order('created_at',{ascending:false})
  if(schoolId) q=q.eq('school_id',schoolId)
  if(trainerId) q=q.eq('trainer_id',trainerId)
  return q
}
export async function getIssueApprovalHistory(issueId:string) {
  const {supabase}=await getAuthenticatedStaff()
  return supabase.from('issue_approval_history').select('*').eq('issue_report_id',issueId).order('created_at')
}
