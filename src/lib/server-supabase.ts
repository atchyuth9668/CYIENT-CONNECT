import 'server-only'
import { createServerClient as createSSRClient } from '@supabase/ssr'
import { cookies } from 'next/headers'
import type { StaffProfile } from '@/types/database'

export async function createServerClient() {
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

export async function getAuthenticatedStaff() {
  const supabase = await createServerClient()
  const { data: { user }, error: authError } = await supabase.auth.getUser()
  if (authError || !user) throw new Error('Your session has expired. Please sign in again.')
  if (user.app_metadata.cyient_must_change_password === true) throw new Error('Change your temporary password before using the workspace.')
  const { data: ready, error: readinessError } = await supabase.rpc('staff_session_ready')
  if (readinessError || !ready) throw new Error('Sign in again to access the workspace.')
  const { data, error } = await supabase.from('staff_profiles').select('*')
    .eq('user_id', user.id).eq('is_active', true).is('deleted_at', null).maybeSingle()
  if (error) throw new Error('Could not load your staff profile: ' + error.message)
  if (!data) throw new Error('No active staff profile is linked to your account. Contact your administrator.')
  return { supabase, profile: data as StaffProfile }
}

// Invoke the protected Supabase Edge Function with the caller's verified session.
// The service-role key and shared trainer password never leave the Edge Function.
// A new provider's unique temporary credential is returned only to the creating admin.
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
  return data as { success: true; id?: string; temporaryPassword?: string }
}
