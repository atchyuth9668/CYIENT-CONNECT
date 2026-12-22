export type ProviderInput = {
  id?: string
  full_name: string
  phone: string
  email: string
  is_active: boolean
}
export type ProviderRecord = {
  id: string
  full_name: string
  phone: string | null
  email: string | null
  user_id: string | null
  is_active: boolean
  deleted_at: string | null
}
export type ProviderDirectory = { providers: ProviderRecord[]; activeSchoolCount: number }
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
export const validProviderId = (id: unknown): id is string => typeof id === 'string' && uuid.test(id)
export function validateProviderInput(input: ProviderInput): ProviderInput {
  if (!input || (input.id !== undefined && !validProviderId(input.id))) throw new Error('Invalid service provider.')
  const name = typeof input.full_name === 'string' ? input.full_name.trim() : ''
  const phone = typeof input.phone === 'string' ? input.phone.trim() : ''
  const email = typeof input.email === 'string' ? input.email.trim().toLowerCase() : ''
  if (!name || name.length > 150) throw new Error('Enter the service provider name.')
  if (!/^\+?[0-9 ()-]{7,25}$/.test(phone) || !/^\d{7,15}$/.test(phone.replace(/[^0-9]/g,''))) throw new Error('Enter a valid mobile number.')
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('Enter a valid login email.')
  if (typeof input.is_active !== 'boolean') throw new Error('Choose a valid account status.')
  return {id:input.id,full_name:name,phone,email,is_active:input.is_active}
}

export type ProviderDirectoryResponse =
  | {success:true;data:ProviderDirectory}
  | {success:false;error:string;code:'session'|'forbidden'|'unavailable'}

// A stable JSON endpoint avoids production React Server Component errors when
// a stale client is still open during a deployment. Never treat a failed read
// as an empty directory.
export async function fetchServiceProviderDirectory(signal?:AbortSignal,fetcher:typeof fetch=fetch):Promise<ProviderDirectoryResponse>{
  try{
    const response=await fetcher('/api/service-providers',{cache:'no-store',credentials:'same-origin',signal})
    const payload=await response.json().catch(()=>null)
    if(response.ok&&payload?.success===true&&Array.isArray(payload.data?.providers)&&Number.isSafeInteger(payload.data?.activeSchoolCount)&&payload.data.activeSchoolCount>=0){
      return {success:true,data:payload.data}
    }
    if(response.status===401)return {success:false,code:'session',error:'Your session has expired. Sign out and sign in again.'}
    if(response.status===403)return {success:false,code:'forbidden',error:'Administrator access is required. Sign in with an active administrator account.'}
    return {success:false,code:'unavailable',error:'Could not load the service provider directory. Retry or reload this page.'}
  }catch{
    return {success:false,code:'unavailable',error:'Could not connect to the service provider directory. Check your connection and retry.'}
  }
}
export function providerOperationMessage(error:unknown):string{
  const message=error instanceof Error?error.message:'Unable to complete the operation.'
  if(/minified react error|server components render|failed to find server action|server action.*not found|unrecognizedactionerror/i.test(message)){
    return 'The page may be out of date. Reload it and check the directory before trying the operation again.'
  }
  return message
}
