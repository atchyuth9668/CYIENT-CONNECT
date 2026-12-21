import { createSupabaseBrowserClient } from './supabase'
import type { StaffProfile, Role } from '@/types/database'

export async function signIn(email: string, password: string) {
  return createSupabaseBrowserClient().auth.signInWithPassword({ email, password })
}

export async function signOut() {
  return createSupabaseBrowserClient().auth.signOut()
}

export async function getCurrentSession() {
  const { data } = await createSupabaseBrowserClient().auth.getSession()
  return data.session
}

export async function getCurrentUser(): Promise<StaffProfile | null> {
  const supabase = createSupabaseBrowserClient()
  const { data: { user }, error } = await supabase.auth.getUser()
  if (error || !user) return null
  const response = await supabase.from('staff_profiles').select('*')
    .eq('user_id', user.id).eq('is_active', true).is('deleted_at', null).maybeSingle()
  if (response.error) throw new Error(response.error.message)
  if (!response.data) return null
  const mustChangePassword = user.app_metadata.cyient_must_change_password === true
  if (!mustChangePassword) {
    const { data: ready, error: readinessError } = await supabase.rpc('staff_session_ready')
    if (readinessError || !ready) throw new Error('Your session is no longer valid. Sign out, then sign in with your new password.')
  }
  return { ...response.data, must_change_password: mustChangePassword } as StaffProfile
}

export async function getUserRole(): Promise<Role | null> {
  return (await getCurrentUser())?.role ?? null
}
