'use server'
import {getAuthenticatedStaff,StaffAccessError} from '@/lib/server-supabase'
import {approveLeaveRequest} from './leave'
import {updateIssueStatus} from './issues'
import {reviewRegularization} from './attendance-policy'
import {z} from 'zod'
export type ApprovalKind='leave'|'regularization'|'issue'
export type ApprovalRow={id:string;school:string;trainer:string;summary:string;reason:string;submitted:string;proof:boolean;evidenceCount:number;requestedIn?:string;requestedOut?:string}
export type ApprovalPage={rows:ApprovalRow[];count:number;pageSize:number;counts:Record<ApprovalKind,number>}
const filter=z.enum(['leave','regularization','issue'])
const PAGE=25
export async function getApprovals(kind:ApprovalKind,page=0):Promise<ApprovalPage>{
 const {supabase,profile}=await getAuthenticatedStaff(true)
 if(!['admin','regional_manager'].includes(profile.role))throw new StaffAccessError('Approval access required.',403)
 filter.parse(kind);z.number().int().min(0).max(100000).parse(page)
 if(profile.role==='regional_manager'){const {data,error}=await supabase.rpc('regional_approval_page',{kind,page});if(error)throw new Error(error.message);return data as ApprovalPage}
 const leaves=()=>supabase.from('leave_requests').select('id,start_date,end_date,reason,created_at,school:schools(name),trainer:staff_profiles!leave_requests_trainer_id_fkey(full_name)',{count:'exact'}).eq('status','pending').is('deleted_at',null)
 const regs=()=>supabase.from('attendance_regularizations').select('id,attendance_date,category,reason,submitted_at,requested_in,requested_out,proof_path,school:schools(name),trainer:staff_profiles!attendance_regularizations_trainer_id_fkey(full_name)',{count:'exact'}).eq('status','pending')
 const issues=()=>supabase.from('issue_reports').select('id,category,description,created_at,before_photo_urls,after_photo_urls,school:schools(name),trainer:staff_profiles!issue_reports_trainer_id_fkey(full_name)',{count:'exact'}).eq('status','pending_admin_approval').is('deleted_at',null)
 const [l,r,i]=await Promise.all([
 supabase.from('leave_requests').select('id',{count:'exact',head:true}).eq('status','pending').is('deleted_at',null),
 supabase.from('attendance_regularizations').select('id',{count:'exact',head:true}).eq('status','pending'),
 supabase.from('issue_reports').select('id',{count:'exact',head:true}).eq('status','pending_admin_approval').is('deleted_at',null)
 ])
 if(l.error||r.error||i.error)throw new Error('Unable to load approval counts.')
 const counts={leave:l.count||0,regularization:r.count||0,issue:i.count||0}
 const q=kind==='leave'?leaves():kind==='regularization'?regs():issues()
 const result=await q.order(kind==='regularization'?'submitted_at':'created_at').order('id').range(page*PAGE,page*PAGE+PAGE-1)
 if(result.error)throw new Error('Unable to load pending requests.')
 const name=(v:unknown,k:string)=>{const x=Array.isArray(v)?v[0]:v;return x&&typeof x==='object'&&k in x?String((x as Record<string,unknown>)[k]||''):'—'}
 const rows=(result.data||[]).map((raw)=>{const x=raw as Record<string,unknown>;return {id:String(x.id),school:name(x.school,'name'),trainer:name(x.trainer,'full_name'),summary:kind==='leave'?String(x.start_date)+' – '+String(x.end_date):kind==='regularization'?String(x.attendance_date)+' · '+String(x.category).replaceAll('_',' '):String(x.category).replaceAll('_',' '),reason:String(x.reason||x.description||''),submitted:String(x.submitted_at||x.created_at),proof:typeof x.proof_path==='string',evidenceCount:(Array.isArray(x.before_photo_urls)?x.before_photo_urls.length:0)+(Array.isArray(x.after_photo_urls)?x.after_photo_urls.length:0),requestedIn:typeof x.requested_in==='string'?x.requested_in:undefined,requestedOut:typeof x.requested_out==='string'?x.requested_out:undefined}})
 return {rows,count:result.count||0,pageSize:PAGE,counts}
}
export async function decideApproval(kind:ApprovalKind,id:string,approve:boolean,note:string){
 const {profile,supabase}=await getAuthenticatedStaff(true)
 if(!['admin','regional_manager'].includes(profile.role))throw new StaffAccessError('Approval access required.',403)
 filter.parse(kind);z.string().uuid().parse(id);z.boolean().parse(approve);z.string().max(1000).parse(note)
 if(!approve&&!note.trim())return {success:false,error:'Enter a rejection reason.'}
 if(profile.role==='regional_manager'){const {data,error}=await supabase.rpc('regional_decide_approval',{kind,request_id:id,approve,note:note.trim()});return error||data!==id?{success:false,error:error?.message||'Decision could not be recorded.'}:{success:true}}
 return kind==='leave'?approveLeaveRequest(id,'',!approve,note.trim()):kind==='regularization'?reviewRegularization(id,approve,note.trim()):updateIssueStatus(id,approve?'approved':'rejected','','','approval',undefined,note.trim())
}
export async function getApprovalProof(id:string){
 const {supabase,profile}=await getAuthenticatedStaff(true)
 if(!['admin','regional_manager'].includes(profile.role))throw new StaffAccessError('Approval access required.',403)
 z.string().uuid().parse(id)
 const {data,error}=profile.role==='regional_manager'?await supabase.rpc('regional_approval_proof',{kind:'regularization',request_id:id,idx:0}).then(r=>({data:{proof_path:r.data},error:r.error})):await supabase.from('attendance_regularizations').select('proof_path').eq('id',id).maybeSingle()
 if(error||!data?.proof_path)throw new Error('Proof unavailable.')
 const signed=await supabase.storage.from('attendance-proof').createSignedUrl(data.proof_path,60)
 if(signed.error||!signed.data)throw new Error('Proof unavailable.')
 return signed.data.signedUrl
}

export async function getIssueApprovalProof(id:string,index:number){
 const {supabase,profile}=await getAuthenticatedStaff(true)
 if(!['admin','regional_manager'].includes(profile.role))throw new StaffAccessError('Approval access required.',403)
 z.string().uuid().parse(id);z.number().int().min(0).max(9).parse(index)
 let path:string|undefined
 if(profile.role==='regional_manager'){const {data,error}=await supabase.rpc('regional_approval_proof',{kind:'issue',request_id:id,idx:index});if(!error&&typeof data==='string')path=data}else{const {data,error}=await supabase.from('issue_reports').select('before_photo_urls,after_photo_urls').eq('id',id).eq('status','pending_admin_approval').is('deleted_at',null).maybeSingle();if(!error&&data)path=[...(data.before_photo_urls||[]),...(data.after_photo_urls||[])][index]}
 if(!path)throw new Error('Issue evidence unavailable.')
 const signed=await supabase.storage.from('issue-photos').createSignedUrl(path,60)
 if(signed.error||!signed.data)throw new Error('Issue evidence unavailable.')
 return signed.data.signedUrl
}
