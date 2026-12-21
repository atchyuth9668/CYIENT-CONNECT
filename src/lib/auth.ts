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
  return response.data as StaffProfile | null
}

export async function getUserRole(): Promise<Role | null> {
  return (await getCurrentUser())?.role ?? null
}
