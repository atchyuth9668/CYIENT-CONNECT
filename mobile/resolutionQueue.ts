import type {SupabaseClient} from '@supabase/supabase-js'
import {readDraft,saveDraft} from './drafts'
import {openEvidence,removeEvidence} from './issueEvidence'
import {appendResolution,drainResolutions,issueFilePath,type ResolutionJob} from './resolutionQueueCore'
const locks=new Map<string,Promise<unknown>>()
const key=(owner:string)=>owner+'.resolutions'
// Single writer per signed-in staff profile: queue writes and sync checkpoints cannot race.
function exclusive<T>(owner:string,work:()=>Promise<T>):Promise<T>{const next=(locks.get(owner)||Promise.resolve()).catch(()=>{}).then(work);locks.set(owner,next);void next.finally(()=>{if(locks.get(owner)===next)locks.delete(owner)}).catch(()=>{});return next}
export const readResolutions=(owner:string)=>exclusive(owner,async()=>await readDraft<ResolutionJob[]>(key(owner))||[])
export const enqueueResolution=(owner:string,job:ResolutionJob)=>exclusive(owner,async()=>{const next=appendResolution(await readDraft<ResolutionJob[]>(key(owner))||[],job);await saveDraft(key(owner),next);return next})
export async function syncResolutions(owner:string,authUser:string,db:SupabaseClient,send:(job:ResolutionJob,paths:string[])=>Promise<{success:boolean;error?:string}>,max?:number){
 return exclusive(owner,async()=>{
 const queue=await readDraft<ResolutionJob[]>(key(owner))||[]
 const assertAccount=async()=>{const {data:{session}}=await db.auth.getSession();if(session?.user.id!==authUser)throw new Error('Sign in using the original account.')}
 return drainResolutions(queue,{
  assertAccount,
  // The active report draft must be cleared before dispatch. If the app is
  // killed after enqueue but before clearing, the Issues screen resumes handoff.
  isReady:async job=>!job.report||(await readDraft<{id:string}>(owner+'.issue'))?.id!==job.issueId,
  upload:async(job,file)=>{const path=issueFilePath(job,authUser,file);const bytes=await openEvidence(owner,file.fileId);await assertAccount();const result=await db.storage.from('issue-photos').upload(path,bytes,{contentType:file.mime,upsert:false});if(result.error){const existing=await db.storage.from('issue-photos').createSignedUrl(path,10);if(existing.error||!existing.data)throw new Error(result.error.message)}return path},
  send,persist:next=>saveDraft(key(owner),next),cleanup:file=>removeEvidence(owner,file.fileId)
 },max)

 })
}
