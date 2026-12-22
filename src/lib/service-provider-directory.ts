import type {createServerClient} from '@/lib/server-supabase'
import type {ProviderDirectory,ProviderRecord} from '@/lib/service-providers'

export async function readServiceProviderDirectory(db:Awaited<ReturnType<typeof createServerClient>>):Promise<ProviderDirectory> {
  // Paginate so large provider lists are not truncated by the Data API.
  const providers:ProviderRecord[]=[]
  for(let offset=0;;offset+=500){
    const {data,error}=await db.from('staff_profiles').select('id,full_name,phone,email,user_id,is_active,deleted_at')
      .eq('role','service_provider').order('id').range(offset,offset+499)
    if(error)throw new Error(error.message)
    providers.push(...(data||[]))
    if(!data||data.length<500)break
  }
  const {count,error}=await db.from('schools').select('id',{count:'exact',head:true}).eq('is_active',true).is('deleted_at',null)
  if(error)throw new Error(error.message)
  return {activeSchoolCount:count??0,providers:providers.sort((a,b)=>a.full_name.localeCompare(b.full_name))}
}

