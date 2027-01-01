import type {sessionPayload} from './sessionSync'
export type SessionJob={payload:ReturnType<typeof sessionPayload>;queuedAt:string;lastError?:string}
export const SESSION_QUEUE_LIMIT=5
export function queueSession(queue:SessionJob[],job:SessionJob){
 const previous=queue.find(x=>x.payload.input.id===job.payload.input.id)
 if(previous){if(JSON.stringify(previous.payload)!==JSON.stringify(job.payload))throw new Error('The queued session is immutable.');return queue}
 if(queue.length>=SESSION_QUEUE_LIMIT)throw new Error('Synchronize pending sessions before starting another.')
 return [...queue,job]
}
export async function drainSessions(initial:SessionJob[],io:{isReady:(job:SessionJob)=>Promise<boolean>;assertAccount:()=>Promise<void>;send:(job:SessionJob)=>Promise<{success:boolean;id?:string;error?:string}>;persist:(next:SessionJob[])=>Promise<void>},max=SESSION_QUEUE_LIMIT){
 let queue=initial,synced=0
 for(const job of [...initial].slice(0,max)){
  try{
   await io.assertAccount()
   if(!await io.isReady(job))continue
   const result=await io.send(job)
   if(!result.success||result.id!==job.payload.input.id)throw new Error(result.error||'Session confirmation unavailable.')
   const next=queue.filter(x=>x.payload.input.id!==job.payload.input.id)
   await io.persist(next);queue=next;synced++
  }catch(e){const next=queue.map(x=>x.payload.input.id===job.payload.input.id?{...x,lastError:(e instanceof Error?e.message:'Unable to synchronize.').slice(0,240)}:x);await io.persist(next);queue=next;try{await io.assertAccount()}catch{break}}
 }
 return {queue,synced}
}
