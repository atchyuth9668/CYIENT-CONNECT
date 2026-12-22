export const MAX_ISSUE_ATTACHMENTS=5
export const MAX_ISSUE_ATTACHMENT_BYTES=5*1024*1024
export const ISSUE_IMAGE_TYPES={'image/jpeg':'jpg','image/png':'png','image/webp':'webp'} as const
export const RESOLUTION_PROOF_TYPES={...ISSUE_IMAGE_TYPES,'application/pdf':'pdf'} as const
export const PROOF_ACCEPT=Object.keys(RESOLUTION_PROOF_TYPES).join(',')
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export function validateIssueFiles(files:readonly Pick<File,'type'|'size'>[],resolution=false){
  if(resolution&&files.length===0)throw new Error('Attach at least one photo or PDF as proof of resolution.')
  if(files.length>MAX_ISSUE_ATTACHMENTS)throw new Error('Choose up to 5 attachments.')
  const allowed:Record<string,string>=resolution?RESOLUTION_PROOF_TYPES:ISSUE_IMAGE_TYPES
  for(const file of files){
    if(!Object.hasOwn(allowed,file.type)||!Number.isFinite(file.size)||file.size<=0||file.size>MAX_ISSUE_ATTACHMENT_BYTES)
      throw new Error(resolution?'Use non-empty JPG, PNG, WebP or PDF files up to 5 MB each.':'Use non-empty JPG, PNG or WebP images up to 5 MB each.')
  }
}
export function resolutionProofPrefix(schoolId:string,userId:string,issueId:string){
  if(![schoolId,userId,issueId].every(id=>uuid.test(id)))throw new Error('Invalid issue or account.')
  return schoolId+'/'+userId+'/resolution/'+issueId+'/'
}
export function validateResolutionProofPaths(paths:unknown,schoolId:string,userId:string,issueId:string){
  const prefix=resolutionProofPrefix(schoolId,userId,issueId)
  if(!Array.isArray(paths)||paths.length===0)throw new Error('Attach at least one photo or PDF as proof of resolution.')
  if(paths.length>MAX_ISSUE_ATTACHMENTS||new Set(paths).size!==paths.length||paths.some(p=>typeof p!=='string'||!p.startsWith(prefix)||!/^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\.(jpg|png|webp|pdf)$/.test(p.slice(prefix.length))))
    throw new Error('Invalid resolution proof. Upload new attachments for this issue.')
}
