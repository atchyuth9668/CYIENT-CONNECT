'use server'
import {getAuthenticatedStaff,trainerAccountOperation} from '@/lib/server-supabase'
import {validateProviderInput,validProviderId,type ProviderInput} from '@/lib/service-providers'

async function admin() {
  const {supabase,profile}=await getAuthenticatedStaff()
  if(profile.role!=='admin')throw new Error('Administrator access required.')
  return supabase
}
const errorMessage=(e:unknown)=>e instanceof Error?e.message:'Service provider operation failed.'

export async function saveServiceProvider(input:ProviderInput) {
  try {
    const db=await admin()
    const provider=validateProviderInput(input)
    if(!provider.id){
      return await trainerAccountOperation(db,{action:'create_service_provider',provider})
    }
    const {data,error}=await db.rpc('save_service_provider',{
      provider_id:provider.id,provider_data:{full_name:provider.full_name,phone:provider.phone,email:provider.email,is_active:provider.is_active},
      school_ids:[],login_user_id:null
    })
    if(error)throw new Error(error.message)
    return {success:true as const,id:data as string,temporaryPassword:undefined as string|undefined,expiresAt:undefined as string|undefined}
  }catch(e){return {success:false as const,error:errorMessage(e)}}
}
export async function provisionServiceProvider(id:string) {
  try{
    const db=await admin()
    if(!validProviderId(id))throw new Error('Invalid service provider.')
    return await trainerAccountOperation(db,{action:'provision_service_provider',profileId:id})
  }catch(e){return {success:false as const,error:errorMessage(e)}}
}
export async function archiveServiceProvider(id:string){
  try{
    const db=await admin()
    if(!validProviderId(id))throw new Error('Invalid service provider.')
    const {error}=await db.rpc('archive_service_provider',{provider_id:id})
    if(error)throw new Error(error.message)
    return {success:true as const}
  }catch(e){return {success:false as const,error:errorMessage(e)}}
}
