'use client'
import {createSupabaseBrowserClient} from './supabase'
import {ISSUE_IMAGE_TYPES,RESOLUTION_PROOF_TYPES,resolutionProofPrefix,validateIssueFiles} from './issue-attachment-rules'
async function uploadAttachments(schoolId:string,files:File[],issueId?:string){
 const resolution=issueId!==undefined
 validateIssueFiles(files,resolution)
 if(files.length===0)return []
 const allowed:Record<string,string>=resolution?RESOLUTION_PROOF_TYPES:ISSUE_IMAGE_TYPES
 const supabase=createSupabaseBrowserClient()
 const {data:{user}}=await supabase.auth.getUser()
 if(!user)throw new Error('Sign in again.')
 // Proof is bound to the specific issue and uploader; existing before-photo
 // paths and private bucket read permissions remain compatible.
 const prefix=resolution?resolutionProofPrefix(schoolId,user.id,issueId):schoolId+'/'+user.id+'/'
 const paths:string[]=[]
 for(const file of files){
  const path=prefix+crypto.randomUUID()+'.'+allowed[file.type]
  const {error}=await supabase.storage.from('issue-photos').upload(path,file,{contentType:file.type,upsert:false})
  if(error) {
   if (/row.level security|permission denied|not authorized|unauthorized/i.test(error.message)) {
    throw new Error('Attachment upload was denied. Refresh the page and retry from an accessible school. No issue changes were saved.')
   }
   throw new Error('Attachment upload failed: '+error.message)
  }
  paths.push(path)
 }
 return paths
}
export async function uploadPhotos(schoolId:string,files:File[]){
 return uploadAttachments(schoolId,files)
}
export async function uploadResolutionProof(schoolId:string,issueId:string,files:File[]){
 return uploadAttachments(schoolId,files,issueId)
}
export async function openPhoto(path:string){
 const {data,error}=await createSupabaseBrowserClient().storage.from('issue-photos').createSignedUrl(path,60)
 if(error||!data)throw new Error('Unable to open the issue attachment. '+(error?.message||'Try refreshing the page.'))
 return data.signedUrl
}
