export type ResolutionAttachment={uri:string;name:string;mime:string;size:number;fileId:string;path?:string;encrypted:true}
export type ResolutionJob={issueId:string;schoolId:string;attachments:ResolutionAttachment[];queuedAt:string;lastError?:string;report?:{category:string;description:string;paths:string[]}}
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const types:Record<string,string>={'image/jpeg':'jpg','image/png':'png','image/webp':'webp','application/pdf':'pdf'}
export const resolutionPath=(school:string,user:string,issue:string,file:ResolutionAttachment)=>`${school}/${user}/resolution/${issue}/${file.fileId}.${types[file.mime]}`
export const issueFilePath=(job:ResolutionJob,user:string,file:ResolutionAttachment)=>job.report?`${job.schoolId}/${user}/${file.fileId}.${types[file.mime]}`:resolutionPath(job.schoolId,user,job.issueId,file)
export function appendResolution(queue:ResolutionJob[],job:ResolutionJob){
 if(queue.some(x=>x.issueId===job.issueId))throw new Error('Resolution is already queued for this issue.')
 if(queue.length>=20)throw new Error('Synchronize pending resolutions before adding more.')
 if(!uuid.test(job.issueId)||!uuid.test(job.schoolId)||(!job.report&&job.attachments.length<1)||job.attachments.length>5||new Set(job.attachments.map(x=>x.fileId)).size!==job.attachments.length||job.attachments.some(x=>!uuid.test(x.fileId)||!types[x.mime]||!x.encrypted||!Number.isFinite(x.size)||x.size<=0||x.size>5242880))throw new Error('Invalid resolution proof.')
 if(job.report&&(!['kits','system_issues','equipment','infrastructure','safety','other'].includes(job.report.category)||!job.report.description.trim()||job.report.description.length>5000||new Set(job.report.paths).size!==job.report.paths.length||job.report.paths.length+job.attachments.filter(f=>!f.path||!job.report!.paths.includes(f.path)).length>5||job.attachments.some(f=>f.mime==='application/pdf')))throw new Error('Invalid issue report.')
 return [...queue,job]
}
export function recordUpload(queue:ResolutionJob[],issueId:string,fileId:string,path:string){return queue.map(job=>job.issueId===issueId?{...job,attachments:job.attachments.map(file=>file.fileId===fileId?{...file,path}:file)}:job)}
export function recordFailure(queue:ResolutionJob[],issueId:string,error:string){return queue.map(job=>job.issueId===issueId?{...job,lastError:error.slice(0,240)}:job)}
export function completeResolution(queue:ResolutionJob[],issueId:string){return queue.filter(job=>job.issueId!==issueId)}

// Testable synchronization state machine. Every upload checkpoint and the final
// acknowledgement must reach durable storage before continuing.
export async function drainResolutions(initial:ResolutionJob[],io:{assertAccount:()=>Promise<void>;isReady?:(job:ResolutionJob)=>Promise<boolean>;upload:(job:ResolutionJob,file:ResolutionAttachment)=>Promise<string>;send:(job:ResolutionJob,paths:string[])=>Promise<{success:boolean;error?:string}>;persist:(queue:ResolutionJob[])=>Promise<void>;cleanup:(file:ResolutionAttachment)=>Promise<void>},max=20){
 let queue=initial,synced=0
 for(const seed of [...queue].slice(0,max)){
  try{
   if(io.isReady&&!await io.isReady(seed))continue
   await io.assertAccount()
   for(const file of seed.attachments){if(file.path)continue;const path=await io.upload(seed,file);const next=recordUpload(queue,seed.issueId,file.fileId,path);await io.persist(next);queue=next}
   const job=queue.find(x=>x.issueId===seed.issueId)!;await io.assertAccount()
   const paths=[...new Set([...(job.report?.paths||[]),...job.attachments.map(x=>x.path!)])];const result=await io.send(job,paths);if(!result.success)throw new Error(result.error||'Resolution was not confirmed.')
   const next=completeResolution(queue,job.issueId);await io.persist(next);queue=next;synced++
   for(const file of job.attachments)await io.cleanup(file).catch(()=>{})
  }catch(e){const next=recordFailure(queue,seed.issueId,e instanceof Error?e.message:'Unable to synchronize.');await io.persist(next);queue=next;try{await io.assertAccount()}catch{break}}
 }
 return {queue,synced}
}
