'use client'
import {createSupabaseBrowserClient} from './supabase'
export async function uploadPhotos(schoolId:string,files:File[]){
 const supabase=createSupabaseBrowserClient()
 const {data:{user}}=await supabase.auth.getUser()
 if(!user)throw new Error('Sign in again.')
 if(files.length>5)throw new Error('Choose up to 5 photos.')
 const paths:string[]=[]
 for(const file of files){
  const ext=({'image/jpeg':'jpg','image/png':'png','image/webp':'webp'} as Record<string,string>)[file.type]
  if(!ext||file.size>5*1024*1024)throw new Error('Use JPG, PNG or WebP images under 5 MB.')
  const path=`${schoolId}/${user.id}/${crypto.randomUUID()}.${ext}`
  const {error}=await supabase.storage.from('issue-photos').upload(path,file,{contentType:file.type})
  if(error)throw new Error(error.message)
  paths.push(path)
 }
 return paths
}
export async function openPhoto(path:string){
 const {data,error}=await createSupabaseBrowserClient().storage.from('issue-photos').createSignedUrl(path,60)
 if(error||!data)throw new Error(error?.message||'Photo unavailable')
 return data.signedUrl
}
