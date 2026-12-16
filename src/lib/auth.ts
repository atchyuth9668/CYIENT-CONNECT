import { createSupabaseBrowserClient } from './supabase'
import type { StaffProfile, Role } from '@/types/database'

export async function signIn(email: string, password: string) {
  const supabase = createSupabaseBrowserClient()
  const { data, error } = await supabase.auth.signInWithPassword({
    email,
    password,
  })
  return { data, error }
}

export async function signOut() {
  const supabase = createSupabaseBrowserClient()
  const { error } = await supabase.auth.signOut()
  return { error }
}

export async function getCurrentSession() {
  const supabase = createSupabaseBrowserClient()
  const { data } = await supabase.auth.getSession()
  return data.session
}

export async function getCurrentUser(): Promise<StaffProfile | null> {
  const supabase = createSupabaseBrowserClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return null

  const { data: profile } = await supabase
    .from('staff_profiles')
    .select('*')
    .eq('user_id', user.id)
    .is('deleted_at', null)
    .maybeSingle()

  return (profile as StaffProfile) ?? null
}

export async function getUserRole(): Promise<Role | null> {
  const profile = await getCurrentUser()
  return profile?.role ?? null
}
