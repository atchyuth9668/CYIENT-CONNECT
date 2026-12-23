'use server'
import {getAuthenticatedStaff,StaffAccessError} from '@/lib/server-supabase'
import {assetInput,assessmentInput,importInput,promotionInput,triageInput,uuid,PAGE_SIZE,type Asset,type AssetHistory,type Assessment,type Promotion,type InboxItem,type Page} from '@/lib/operations'
import {z} from 'zod'
const pageSchema=z.number().int().min(0).max(100000)
async function rosterContext(school:string,admin=false){
 const ctx=await getAuthenticatedStaff()
 uuid.parse(school)
 if(ctx.profile.role!=='admin'&&(admin||ctx.profile.role!=='trainer'||ctx.profile.school_id!==school))throw new StaffAccessError('School access required.',403)
 return ctx
}
const msg=(e:unknown)=>e instanceof Error?e.message:'Request failed.'
const safe=async<T>(job:()=>Promise<T>)=>{try{return {success:true as const,data:await job()}}catch(e){return {success:false as const,error:msg(e)}}}
export async function getAssets(school:string,page=0,archived=false,search=''):Promise<Page<Asset>>{
 const {supabase}=await rosterContext(school);pageSchema.parse(page)
 let query=supabase.from('lab_assets').select('*',{count:'exact'}).eq('school_id',school).eq('archived',archived)
 const s=search.trim().slice(0,80).replace(/[%_*(),.]/g,' ')
 if(s)query=query.or('name.ilike.%'+s+'%,asset_tag.ilike.%'+s+'%')
 const {data,error,count}=await query.order('name').order('id').range(page*PAGE_SIZE,page*PAGE_SIZE+PAGE_SIZE-1)
 if(error)throw new Error(error.message)
 return {rows:(data||[]) as Asset[],count:count||0,pageSize:PAGE_SIZE}
}
export async function getAssetHistory(school:string,asset:string):Promise<AssetHistory[]>{
 const {supabase}=await rosterContext(school);uuid.parse(asset)
 const {data,error}=await supabase.from('lab_asset_history').select('id,changed_at,quantity_before,damaged_before,quantity_after,damaged_after,notes,archived').eq('school_id',school).eq('asset_id',asset).order('changed_at',{ascending:false}).limit(100)
 if(error)throw new Error(error.message);return data as AssetHistory[]
}
export async function saveAsset(input:unknown){return safe(async()=>{
 const a=assetInput.parse(input),{supabase}=await rosterContext(a.school_id,true)
 const {id,updated_at,school_id,asset_tag,archived,...values}=a
 const result=id?await supabase.from('lab_assets').update({...values,archived:!!archived}).eq('id',id).eq('school_id',school_id).eq('updated_at',updated_at!).select('id').maybeSingle():await supabase.from('lab_assets').insert({school_id,asset_tag,...values}).select('id').single()
 if(result.error||!result.data)throw new Error(result.error?.message||'Asset changed. Refresh and retry.')
 return result.data.id as string
})}
export async function getAssessments(school:string,classId='',page=0):Promise<Page<Assessment>>{
 const {supabase}=await rosterContext(school);pageSchema.parse(page);if(classId)uuid.parse(classId)
 let query=supabase.from('student_assessments').select('id,student_id,class_id,student_name,class_name,assessed_on,skill,score,remarks',{count:'exact'}).eq('school_id',school)
 if(classId)query=query.eq('class_id',classId)
 const {data,error,count}=await query.order('assessed_on',{ascending:false}).order('id').range(page*PAGE_SIZE,page*PAGE_SIZE+PAGE_SIZE-1)
 if(error)throw new Error(error.message);return {rows:(data||[]) as Assessment[],count:count||0,pageSize:PAGE_SIZE}
}
export async function recordAssessment(input:unknown){return safe(async()=>{
 const a=assessmentInput.parse(input),{supabase}=await rosterContext(a.school_id)
 const {data,error}=await supabase.from('student_assessments').insert(a).select('id').single()
 if(error){if(error.code==='23505'){const existing=await supabase.from('student_assessments').select('id,school_id,class_id,student_id,assessed_on,skill,score,remarks').eq('id',a.id).maybeSingle();if(existing.data&&Object.entries(a).every(([k,v])=>(existing.data as Record<string,unknown>)[k]===v))return a.id;throw new Error('An assessment for this skill and date already exists.')}throw new Error(error.message)}
 return data.id as string
})}
export async function getOperationsClasses(school:string){
 const {supabase}=await rosterContext(school)
 const {data,error}=await supabase.from('classes').select('id,name').eq('school_id',school).eq('is_active',true).is('deleted_at',null).order('name').limit(500)
 if(error)throw new Error(error.message);return data as {id:string;name:string}[]
}
export async function getOperationsStudents(school:string,classId:string){
 const {supabase}=await rosterContext(school);uuid.parse(classId)
 const {data,error}=await supabase.from('students').select('id,full_name,roll_number').eq('school_id',school).eq('class_id',classId).eq('is_active',true).is('deleted_at',null).order('full_name').order('id').limit(501)
 if(error)throw new Error(error.message);if((data||[]).length>500)throw new Error('Class exceeds 500 students. Contact support to process this roster in batches.')
 return data as {id:string;full_name:string;roll_number:string|null}[]
}
export async function importRoster(input:unknown){return safe(async()=>{
 const a=importInput.parse(input),{supabase}=await rosterContext(a.school_id,true)
 const {error,data}=await supabase.rpc('import_class_roster',{target_school:a.school_id,target_class:a.class_id,roster:a.rows})
 if(error)throw new Error(error.message);return data as number
})}
export async function promoteRoster(input:unknown){return safe(async()=>{
 const a=promotionInput.parse(input),{supabase}=await rosterContext(a.school_id,true)
 const {error,data}=await supabase.rpc('promote_students',{target_school:a.school_id,source_class:a.from_class_id,target_class:a.to_class_id,year_start:a.academic_year,student_ids:a.student_ids})
 if(error)throw new Error(error.message);return data as number
})}
export async function getPromotionHistory(school:string,page=0):Promise<Page<Promotion>>{
 const {supabase}=await rosterContext(school);pageSchema.parse(page)
 const {data,error,count}=await supabase.from('student_class_history').select('id,student_name,from_class_name,to_class_name,academic_year,promoted_at',{count:'exact'}).eq('school_id',school).order('promoted_at',{ascending:false}).order('id').range(page*PAGE_SIZE,page*PAGE_SIZE+PAGE_SIZE-1)
 if(error)throw new Error(error.message);return {rows:(data||[]) as Promotion[],count:count||0,pageSize:PAGE_SIZE}
}
export async function getTriageProviders(){
 const {supabase,profile}=await getAuthenticatedStaff();if(profile.role!=='admin')throw new StaffAccessError('Administrator access required.',403)
 const {data,error}=await supabase.from('staff_profiles').select('id,full_name').eq('role','service_provider').eq('is_active',true).is('deleted_at',null).order('full_name').limit(500)
 if(error)throw new Error(error.message);return data as {id:string;full_name:string}[]
}
export async function saveTriage(input:unknown){return safe(async()=>{
 const a=triageInput.parse(input),{supabase,profile}=await getAuthenticatedStaff()
 if(profile.role!=='admin')throw new StaffAccessError('Administrator access required.',403)
 const {error,data}=await supabase.rpc('set_issue_triage',{target_issue:a.id,new_priority:a.priority,new_due:a.due_on,new_provider:a.assigned_provider_id})
 if(error||data!==a.id)throw new Error(error?.message||'Issue update not confirmed.')
 return data as string
})}
export async function getInbox(page=0):Promise<Page<InboxItem>&{unread:number}>{
 const {supabase,profile}=await getAuthenticatedStaff(true);pageSchema.parse(page)
 const [items,unread]=await Promise.all([supabase.from('staff_notifications').select('id,kind,title,target_id,created_at,read_at',{count:'exact'}).eq('recipient_id',profile.id).order('created_at',{ascending:false}).order('id').range(page*PAGE_SIZE,page*PAGE_SIZE+PAGE_SIZE-1),supabase.from('staff_notifications').select('id',{head:true,count:'exact'}).eq('recipient_id',profile.id).is('read_at',null)])
 if(items.error||unread.error)throw new Error('Unable to load your inbox.')
 return {rows:(items.data||[]) as InboxItem[],count:items.count||0,pageSize:PAGE_SIZE,unread:unread.count||0}
}
export async function markInboxRead(id?:string){return safe(async()=>{
 const {supabase,profile}=await getAuthenticatedStaff(true)
 let q=supabase.from('staff_notifications').update({read_at:new Date().toISOString()}).eq('recipient_id',profile.id).is('read_at',null)
 if(id)q=q.eq('id',uuid.parse(id))
 const {error}=await q;if(error)throw new Error(error.message);return true
})}

export async function setPushDevice(token:string,enabled:boolean){return safe(async()=>{
 const {supabase,profile}=await getAuthenticatedStaff(true)
 if(typeof token!=='string'||token.length>200||!/^(ExponentPushToken|ExpoPushToken)\[[A-Za-z0-9_-]+\]$/.test(token)||typeof enabled!=='boolean')throw new Error('Invalid device token.')
 const {data,error}=await supabase.from('push_devices').select('id').eq('token',token).eq('staff_id',profile.id).maybeSingle()
 if(error)throw new Error(error.message)
 if(data){const r=enabled?await supabase.from('push_devices').update({enabled:true}).eq('id',data.id).select('id').single():await supabase.from('push_devices').delete().eq('id',data.id);if(r.error)throw new Error('Device preferences could not be updated.')}
 else if(enabled){const r=await supabase.from('push_devices').insert({token}).select('id').single();if(r.error)throw new Error('This device could not be registered. Sign out of any previous account on this device first.')}
 return true
})}
