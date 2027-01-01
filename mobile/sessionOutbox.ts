import {readDraft,saveDraft} from './drafts'
import {drainSessions,queueSession,type SessionJob} from './sessionOutboxCore'
const locks=new Map<string,Promise<unknown>>()
const key=(owner:string,auth:string)=>owner+'.'+auth+'.session-outbox'
function lock<T>(id:string,work:()=>Promise<T>):Promise<T>{const next=(locks.get(id)||Promise.resolve()).catch(()=>{}).then(work);locks.set(id,next);void next.finally(()=>{if(locks.get(id)===next)locks.delete(id)}).catch(()=>{});return next}
export function readSessionOutbox(owner:string,auth:string){const id=key(owner,auth);return lock(id,async()=>await readDraft<SessionJob[]>(id)||[])}
export function enqueueSession(owner:string,auth:string,job:SessionJob){const id=key(owner,auth);return lock(id,async()=>{const next=queueSession(await readDraft<SessionJob[]>(id)||[],job);await saveDraft(id,next);return next})}
export function syncSessionOutbox(owner:string,auth:string,assertAccount:()=>Promise<void>,send:(job:SessionJob)=>Promise<{success:boolean;id?:string;error?:string}>,max?:number){
 const id=key(owner,auth)
 return lock(id,async()=>drainSessions(await readDraft<SessionJob[]>(id)||[],{
  assertAccount,send,persist:next=>saveDraft(id,next),
  isReady:async job=>(await readDraft<{id:string}>(owner))?.id!==job.payload.input.id
 },max))
}
