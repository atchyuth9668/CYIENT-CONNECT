import {connection} from 'next/server'
import {getAuthenticatedStaff,StaffAccessError} from '@/lib/server-supabase'
import {readServiceProviderDirectory} from '@/lib/service-provider-directory'
import type {ProviderDirectoryResponse} from '@/lib/service-providers'

const json=(body:ProviderDirectoryResponse,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'private, no-store'}})

export async function GET(){
  // Prevent prerendering of this authenticated, user-specific endpoint.
  await connection()
  try{
    const {supabase,profile}=await getAuthenticatedStaff()
    if(profile.role!=='admin')return json({success:false,code:'forbidden',error:'Administrator access required.'},403)
    return json({success:true,data:await readServiceProviderDirectory(supabase)})
  }catch(error){
    if(error instanceof StaffAccessError){
      return json({success:false,code:error.status===401?'session':'forbidden',error:error.message},error.status)
    }
    // Log a non-sensitive summary; never return tokens, profile data or stack traces.
    console.error('Service provider directory request failed.',error instanceof Error?error.name:'UnknownError')
    return json({success:false,code:'unavailable',error:'Could not load the service provider directory.'},503)
  }
}
