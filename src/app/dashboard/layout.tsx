'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import {MfaChallenge} from '@/components/mfa-challenge'
import {createSupabaseBrowserClient} from '@/lib/supabase'
import { getCurrentUser, signOut } from '@/lib/auth'
import { WorkspaceShell } from '@/components/workspace-shell'
import { Loader2 } from 'lucide-react'
import type { StaffProfile } from '@/types/database'
import FirstPasswordChange from '@/components/first-password-change'
import { ProfileContext } from '@/components/staff-context'


export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const [profile, setProfile] = useState<StaffProfile | null>(null)
  const [error, setError] = useState('')
  const [needsMfa,setNeedsMfa]=useState(false)
  const [attempt,setAttempt]=useState(0)
  const router = useRouter()
  useEffect(() => {
    let active = true
    const timer = setTimeout(() => { if (active) setError('The profile request timed out. Please retry.') }, 15000)
    async function loadProfile(){
      const {data}=await createSupabaseBrowserClient().auth.mfa.getAuthenticatorAssuranceLevel()
      if(data?.nextLevel==='aal2'&&data.currentLevel!=='aal2'){if(active)setNeedsMfa(true);return undefined}
      return getCurrentUser()
    }
    loadProfile().then(p => {
      if (!active||p===undefined) return
      if (!p) setError('No active staff profile is linked to your account, or your session has expired.')
      else { setProfile(p); setError('') }
    }).catch(e => { if (active) setError(e.message || 'Unable to load your profile.') }).finally(() => clearTimeout(timer))
    return () => { active = false; clearTimeout(timer) }
  }, [attempt])
  async function logout() {
    try {
      const { error } = await signOut()
      if (error) throw error
      router.replace('/login')
    } catch (e) { setError(e instanceof Error ? e.message : 'Sign out failed. Please retry.') }
  }
  if(needsMfa)return <MfaChallenge onVerified={()=>{setNeedsMfa(false);setAttempt(n=>n+1)}} onSignOut={()=>void logout()}/>
  if (!profile) return <main className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
    <div className="bg-white max-w-md w-full p-8 rounded-2xl shadow-sm border border-slate-200">
      <div className="flex items-center gap-3"><img src="/cyails-icon-192.png" alt="" className="h-10 w-10 rounded-lg"/><h1 className="text-xl font-bold text-slate-900">CYIENT Connect</h1></div>
      <p role="status" className="mt-4 text-slate-600 flex items-center gap-2">{!error && <Loader2 size={16} className="animate-spin"/>}{error || 'Loading…'}</p>
      {error && <div className="mt-6 flex flex-wrap gap-3"><button className="ui-primary" onClick={() => {setError('');setAttempt(n=>n+1)}}>Retry</button><button onClick={logout} className="ui-secondary">Return to sign in</button></div>}
    </div>
  </main>
  if(profile.must_change_password)return <FirstPasswordChange name={profile.full_name} onSignOut={logout}/>
  return <ProfileContext.Provider value={profile}><WorkspaceShell profile={profile} logout={logout} error={error}>{children}</WorkspaceShell></ProfileContext.Provider>
}

