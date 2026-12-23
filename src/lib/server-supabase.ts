import 'server-only'
import { createServerClient as createSSRClient } from '@supabase/ssr'
import { AsyncLocalStorage } from 'node:async_hooks'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { cookies } from 'next/headers'
import type { StaffProfile } from '@/types/database'

const mobileRequest = new AsyncLocalStorage<{ client: SupabaseClient; token: string }>()
export function withMobileAuth<T>(token: string, work: () => Promise<T>): Promise<T> {
  const url=process.env.NEXT_PUBLIC_SUPABASE_URL, key=process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  if(!url||!key) throw new Error('Supabase configuration is missing.')
  const client=createClient(url,key,{global:{headers:{Authorization:'Bearer '+token}},auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}})
  return mobileRequest.run({client,token},work)
}
export async function createServerClient():Promise<SupabaseClient> {
  const mobile=mobileRequest.getStore()
  if(mobile)return mobile.client
  const cookieStore = await cookies()
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  if (!url || !key) throw new Error('Supabase configuration is missing.')
  return createSSRClient(url, key, {
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll: (items) => {
        try {
          items.forEach(({ name, value, options }) => cookieStore.set(name, value, options))
        } catch {
          // Server Components cannot set cookies. Browser auth refreshes the session.
        }
      },
    },
  })
}

// Keep expected authentication failures distinguishable from unexpected server errors.
export class StaffAccessError extends Error {
  constructor(message:string,readonly status:401|403){super(message)}
}

export async function getAuthenticatedStaff(allowOversight=false) {
  const supabase = await createServerClient()
  const { data: { user }, error: authError } = await supabase.auth.getUser(mobileRequest.getStore()?.token)
  if (authError || !user) throw new StaffAccessError('Your session has expired. Please sign in again.',401)
  if (user.app_metadata.cyient_must_change_password === true) throw new StaffAccessError('Change your temporary password before using the workspace.',403)
  const { data: ready, error: readinessError } = await supabase.rpc('staff_session_ready')
  if (readinessError) throw new Error('Could not verify your staff session.')
  if (!ready) throw new StaffAccessError('Sign in again to access the workspace.',401)
  const { data, error } = await supabase.from('staff_profiles').select('*')
    .eq('user_id', user.id).eq('is_active', true).is('deleted_at', null).maybeSingle()
  if (error) throw new Error('Could not load your staff profile: ' + error.message)
  if (!data) throw new StaffAccessError('No active staff profile is linked to your account. Contact your administrator.',403)
  if(!allowOversight&&['school_coordinator','regional_manager'].includes(data.role))throw new StaffAccessError('This workspace is limited to school summaries.',403)
  return { supabase, profile: data as StaffProfile }
}

// Invoke the protected Supabase Edge Function with the caller's verified session.
// The service-role key never leaves the Edge Function.
// A unique temporary credential is returned only to the creating administrator.
export async function trainerAccountOperation(supabase: Awaited<ReturnType<typeof createServerClient>>, body: Record<string, unknown>) {
  const { data, error } = await supabase.functions.invoke('trainer-accounts', { body })
  if (error) {
    let detail: string | undefined
    if ('context' in error && error.context instanceof Response) {
      try { detail = (await error.context.json()).error } catch { /* No JSON response */ }
    }
    throw new Error(detail || 'Could not complete the trainer account operation. Please retry.')
  }
  if (!data?.success) throw new Error(data?.error || 'Trainer account operation failed.')
  return data as { success: true; id?: string; temporaryPassword?: string; expiresAt?: string }
}
