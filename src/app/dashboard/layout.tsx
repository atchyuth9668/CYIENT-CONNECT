'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { getCurrentUser, signOut } from '@/lib/auth'
import { Sidebar } from '@/components/sidebar'
import type { StaffProfile } from '@/types/database'
import FirstPasswordChange from '@/components/first-password-change'
import { ProfileContext } from '@/components/staff-context'


export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const [profile, setProfile] = useState<StaffProfile | null>(null)
  const [error, setError] = useState('')
  const router = useRouter()
  useEffect(() => {
    let active = true
    const timer = setTimeout(() => { if (active) setError('The profile request timed out. Please retry.') }, 15000)
    getCurrentUser().then(p => {
      if (!active) return
      if (!p) setError('No active staff profile is linked to your account, or your session has expired.')
      else { setProfile(p); setError('') }
    }).catch(e => { if (active) setError(e.message || 'Unable to load your profile.') }).finally(() => clearTimeout(timer))
    return () => { active = false; clearTimeout(timer) }
  }, [])
  async function logout() {
    try {
      const { error } = await signOut()
      if (error) throw error
      router.replace('/login')
    } catch (e) { setError(e instanceof Error ? e.message : 'Sign out failed. Please retry.') }
  }
  if (!profile) return <main className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
    <div className="bg-white max-w-md w-full p-8 rounded-2xl shadow-sm border border-slate-200">
      <h1 className="text-xl font-bold text-slate-900">CYIENT AI LABS</h1>
      <p role="status" className="mt-4 text-slate-600">{error || 'Loading your workspace…'}</p>
      {error && <div className="mt-6 flex gap-3"><button className="bg-indigo-600 text-white px-4 py-2 rounded-lg" onClick={() => window.location.reload()}>Retry</button><button onClick={logout} className="px-4 py-2 border rounded-lg">Sign out</button></div>}
    </div>
  </main>
  if(profile.must_change_password)return <FirstPasswordChange name={profile.full_name} onSignOut={logout}/>
  return <ProfileContext.Provider value={profile}>
    <div className="min-h-screen bg-slate-50 lg:flex">
      <Sidebar role={profile.role} />
      <div className="min-w-0 flex-1">
        <header className="bg-white border-b border-slate-200 px-4 sm:px-8 py-4 flex items-center justify-between gap-4">
          <div><p className="font-semibold text-slate-900">{profile.full_name}</p><p className="text-xs uppercase tracking-wide text-slate-500">{profile.role.replace('_',' ')}</p></div>
          <button onClick={logout} className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium hover:bg-slate-50">Sign out</button>
        </header>
        {error && <p role="alert" className="p-4 bg-red-50 text-red-700">{error}</p>}
        <main className="max-w-[1440px] mx-auto p-4 sm:p-8">{children}</main>
      </div>
    </div>
  </ProfileContext.Provider>
}
