'use client'
import {createSupabaseBrowserClient} from './supabase'
export async function uploadPhotos(schoolId:string,files:File[]){
 if(files.length===0)return []
 if(files.length>5)throw new Error('Choose up to 5 photos.')
 const allowed={'image/jpeg':'jpg','image/png':'png','image/webp':'webp'} as Record<string,string>
 for(const file of files) {
  if(!allowed[file.type]||file.size>5*1024*1024||file.size===0)throw new Error('Use non-empty JPG, PNG or WebP images under 5 MB.')
 }
 const supabase=createSupabaseBrowserClient()
 const {data:{user}}=await supabase.auth.getUser()
 if(!user)throw new Error('Sign in again.')
 const paths:string[]=[]
 for(const file of files){
  const ext=allowed[file.type]
  const path=`${schoolId}/${user.id}/${crypto.randomUUID()}.${ext}`
  const {error}=await supabase.storage.from('issue-photos').upload(path,file,{contentType:file.type})
  if(error) {
   if (/row.level security|permission denied|not authorized|unauthorized/i.test(error.message)) {
    throw new Error('Photo upload was denied. Refresh the page and retry from an accessible school. If this continues, contact the administrator. No issue changes were saved.')
   }
   throw new Error('Photo upload failed: '+error.message)
  }
  paths.push(path)
 }
 return paths
}
export async function openPhoto(path:string){
 const {data,error}=await createSupabaseBrowserClient().storage.from('issue-photos').createSignedUrl(path,60)
 if(error||!data)throw new Error('Unable to open the issue photo. '+(error?.message||'Try refreshing the page.'))
 return data.signedUrl
}
