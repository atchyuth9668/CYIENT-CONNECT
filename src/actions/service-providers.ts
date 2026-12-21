'use server'
import {getAuthenticatedStaff,trainerAccountOperation} from '@/lib/server-supabase'
import {validateProviderInput,validProviderId,type ProviderDirectory,type ProviderInput,type ProviderRecord,type ProviderSchool} from '@/lib/service-providers'

async function admin() {
  const {supabase,profile}=await getAuthenticatedStaff()
  if(profile.role!=='admin')throw new Error('Administrator access required.')
  return supabase
}
const errorMessage=(e:unknown)=>e instanceof Error?e.message:'Service provider operation failed.'

export async function getServiceProviderDirectory():Promise<ProviderDirectory> {
  const db=await admin()
  // Paginate so large school/provider lists are not truncated by the Data API.
  const providers:Omit<ProviderRecord,'schoolIds'>[]=[], schools:ProviderSchool[]=[], assignments:{service_provider_id:string;school_id:string}[]=[]
  for(let offset=0;;offset+=500){
    const {data,error}=await db.from('staff_profiles').select('id,full_name,phone,email,user_id,school_id,is_active,deleted_at')
      .eq('role','service_provider').order('id').range(offset,offset+499)
    if(error)throw new Error(error.message)
    providers.push(...(data||[]))
    if(!data||data.length<500)break
  }
  for(let offset=0;;offset+=500){
    const {data,error}=await db.from('schools').select('id,name,code,city,is_active,deleted_at').order('id').range(offset,offset+499)
    if(error)throw new Error(error.message)
    schools.push(...(data||[]))
    if(!data||data.length<500)break
  }
  for(let offset=0;;offset+=500){
    const {data,error}=await db.from('service_provider_assignments').select('service_provider_id,school_id').order('id').range(offset,offset+499)
    if(error)throw new Error(error.message)
    assignments.push(...(data||[]))
    if(!data||data.length<500)break
  }
  const byProvider=new Map<string,Set<string>>()
  for(const row of assignments){if(!row.service_provider_id||!row.school_id)continue;const ids=byProvider.get(row.service_provider_id)||new Set<string>();ids.add(row.school_id);byProvider.set(row.service_provider_id,ids)}
  return {
    schools:schools.sort((a,b)=>a.name.localeCompare(b.name)),
    providers:providers.map(p=>({...p,schoolIds:[...new Set([...(byProvider.get(p.id)||[]),...(p.school_id?[p.school_id]:[])])]})).sort((a,b)=>a.full_name.localeCompare(b.full_name))
  }
}

export async function saveServiceProvider(input:ProviderInput) {
  try {
    const db=await admin()
    const provider=validateProviderInput(input)
    if(!provider.id){
      return await trainerAccountOperation(db,{action:'create_service_provider',provider,schoolIds:provider.schoolIds})
    }
    const {data,error}=await db.rpc('save_service_provider',{
      provider_id:provider.id,provider_data:{full_name:provider.full_name,phone:provider.phone,email:provider.email,is_active:provider.is_active},
      school_ids:provider.schoolIds,login_user_id:null
    })
    if(error)throw new Error(error.message)
    return {success:true as const,id:data as string,temporaryPassword:undefined as string|undefined}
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
