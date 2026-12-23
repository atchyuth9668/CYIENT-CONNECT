'use server'
import { getAuthenticatedStaff } from '@/lib/server-supabase'
import {uuid} from '@/lib/operations'
export async function submitLeaveRequest(_trainerId:string,schoolId:string,startDate:string,endDate:string,reason:string,requestId?:string) {
  try {
    const {supabase,profile}=await getAuthenticatedStaff()
    if(profile.role !== 'trainer' || profile.school_id !== schoolId) throw new Error('Only assigned trainers can request leave.')
    if(requestId!==undefined&&!uuid.safeParse(requestId).success) throw new Error('Invalid request identifier.')
    if(!startDate || !endDate || startDate>endDate || !reason.trim()) throw new Error('Enter valid dates and a reason.')
    const {data,error}=await supabase.from('leave_requests').insert({trainer_id:profile.id,school_id:schoolId,start_date:startDate,end_date:endDate,reason:reason.trim(),status:'pending',idempotency_key:requestId||crypto.randomUUID()}).select().single()
    if(error){if(error.code==='23505'&&requestId){const previous=await supabase.from('leave_requests').select('*').eq('idempotency_key',requestId).eq('trainer_id',profile.id).eq('school_id',schoolId).maybeSingle();if(previous.data&&previous.data.start_date===startDate&&previous.data.end_date===endDate&&previous.data.reason===reason.trim())return {success:true,data:previous.data}}throw new Error(error.message)}
    return {success:true,data}
  } catch(e) { return {success:false,error:e instanceof Error?e.message:String(e)} }
}
export async function approveLeaveRequest(leaveId:string,_approverId:string,reject:boolean,rejectionReason?:string) {
  try {
    const {supabase,profile}=await getAuthenticatedStaff()
    if(profile.role!=='admin') throw new Error('Administrator access required.')
    if(reject && !rejectionReason?.trim()) throw new Error('Rejection reason is required.')
    const {data,error}=await supabase.from('leave_requests').update({status:reject?'rejected':'approved',approved_by:profile.id,approved_at:new Date().toISOString(),rejection_reason:reject?rejectionReason!.trim():null}).eq('id',leaveId).eq('status','pending').select('id').maybeSingle()
    if(error || !data) throw new Error(error?.message || 'This request is no longer pending.')
    return {success:true}
  } catch(e) { return {success:false,error:e instanceof Error?e.message:String(e)} }
}
export async function getLeaveRequests(schoolId?:string,trainerId?:string) {
  const {supabase}=await getAuthenticatedStaff()
  let q=supabase.from('leave_requests').select('*, trainer:staff_profiles!leave_requests_trainer_id_fkey(full_name), school:schools(name)').is('deleted_at',null).order('created_at',{ascending:false})
  if(schoolId) q=q.eq('school_id',schoolId)
  if(trainerId) q=q.eq('trainer_id',trainerId)
  return q
}
