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
  const { data, error } = await supabase.from('staff_profiles').select('*')
    .eq('user_id', user.id).eq('is_active', true).is('deleted_at', null).maybeSingle()
  if (error) throw new Error('Could not load your staff profile: ' + error.message)
  if (!data) throw new Error('No active staff profile is linked to your account. Contact your administrator.')
  return { supabase, profile: data as StaffProfile }
}
