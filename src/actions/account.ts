'use server'
import { createServerClient, trainerAccountOperation } from '@/lib/server-supabase'

export async function changeInitialPassword(password:string) {
  try {
    if(typeof password !== 'string' || password.length<10 || new TextEncoder().encode(password).length>72) throw new Error('Choose a password of at least 10 characters (maximum 72 bytes).')
    // This operation intentionally bypasses getAuthenticatedStaff's workspace gate;
    // the Edge Function authenticates the caller and checks their pending-login flag.
    const supabase=await createServerClient()
    const {data:{user},error}=await supabase.auth.getUser()
    if(error||!user)throw new Error('Sign in first.')
    if(user.app_metadata.cyient_must_change_password!==true)throw new Error('Password change is no longer required. Sign in again.')
    await trainerAccountOperation(supabase,{action:'change_password',password})
    // Edge Function revoked old sessions. Clear this browser's cookie even if
    // the Auth server now reports the session as already revoked.
    await supabase.auth.signOut({scope:'local'})
    return {success:true}
  } catch(e){return {success:false,error:e instanceof Error?e.message:'Could not change the password.'}}
}

export async function changeCurrentPassword(currentPassword:string,password:string){
  try{
    if(typeof currentPassword!=='string'||typeof password!=='string'||password.length<10||new TextEncoder().encode(password).length>72||currentPassword===password)throw new Error('Choose a different password of at least 10 characters.')
    const supabase=await createServerClient()
    await trainerAccountOperation(supabase,{action:'change_current_password',currentPassword,password})
    await supabase.auth.signOut({scope:'local'})
    return {success:true as const}
  }catch(e){return {success:false as const,error:e instanceof Error?e.message:'Password change failed.'}}
}
