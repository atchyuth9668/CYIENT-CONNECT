'use client'

import { useEffect, useState } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import {MfaChallenge} from '@/components/mfa-challenge'
import {createSupabaseBrowserClient} from '@/lib/supabase'
import { getCurrentUser, signOut } from '@/lib/auth'
import { Sidebar, activeNavigation } from '@/components/sidebar'
import { ChevronRight, LogOut, Loader2, Bell } from 'lucide-react'
import Link from 'next/link'
import type { StaffProfile } from '@/types/database'
import FirstPasswordChange from '@/components/first-password-change'
import {isOversight} from '@/lib/expansion'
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
      <h1 className="text-xl font-bold text-slate-900">CYIENT AI LABS</h1>
      <p role="status" className="mt-4 text-slate-600 flex items-center gap-2">{!error && <Loader2 size={16} className="animate-spin"/>}{error || 'Loading…'}</p>
      {error && <div className="mt-6 flex gap-3"><button className="bg-indigo-600 text-white px-4 py-2 rounded-lg" onClick={() => window.location.reload()}>Retry</button><button onClick={logout} className="px-4 py-2 border rounded-lg">Sign out</button></div>}
    </div>
  </main>
  if(profile.must_change_password)return <FirstPasswordChange name={profile.full_name} onSignOut={logout}/>
  return <ProfileContext.Provider value={profile}><WorkspaceShell profile={profile} logout={logout} error={error}>{children}</WorkspaceShell></ProfileContext.Provider>
}

function WorkspaceShell({profile,logout,error,children}:{profile:StaffProfile;logout:()=>Promise<void>;error:string;children:React.ReactNode}){
  const pathname=usePathname(),current=activeNavigation(pathname, profile.role)
  const restricted=isOversight(profile.role)&&!['/dashboard','/dashboard/notifications','/dashboard/settings','/dashboard/scheduled-reports'].includes(pathname)
  const roles = {admin:'Administrator',trainer:'Trainer',service_provider:'Service provider',school_coordinator:'School coordinator',regional_manager:'Regional manager'}
  const initials = profile.full_name.trim().split(/\s+/).filter(Boolean).slice(0,2).map(w=>w[0]?.toUpperCase()).join('') || 'U'
  return <div className="workspace lg:flex">
      <Sidebar role={profile.role} />
      <div className="min-w-0 flex-1">
        <header className="workspace-header flex items-center justify-between gap-3 px-4 sm:px-8 min-h-17 py-3">
          <nav aria-label="Page location" className="hidden sm:flex items-center text-sm gap-2 min-w-0 text-slate-500">
            {current.group!=='Overview'&&<><span>{current.group}</span><ChevronRight size={14} aria-hidden="true"/></>}
            <span className="text-slate-800 font-medium truncate">{current.name}</span>
          </nav>
          <div className="flex items-center gap-3 ml-auto min-w-0">
            <Link href="/dashboard/notifications" aria-label="Notifications" className="ui-secondary !p-2"><Bell size={18}/></Link><Link href="/dashboard/settings" aria-label="Account profile" className="grid place-items-center w-9 h-9 rounded-full bg-indigo-50 text-indigo-700 font-semibold shrink-0">{initials}</Link>
            <div className="min-w-0 text-right leading-tight"><p className="font-semibold text-slate-900 truncate max-w-48" title={profile.full_name}>{profile.full_name}</p>{profile.full_name.trim().toLowerCase()!==roles[profile.role].toLowerCase()&&<p className="text-xs text-slate-500 mt-0.5">{roles[profile.role]}</p>}</div>
            <button type="button" onClick={logout} className="ui-secondary shrink-0 ml-1" aria-label="Sign out"><LogOut size={16} aria-hidden="true"/><span className="hidden sm:inline">Sign out</span></button>
          </div>
        </header>
        {error && <p role="alert" className="p-4 bg-red-50 text-red-700">{error}</p>}
        <main id="main-content" className="workspace-content">{restricted?<p role="alert">This page is not available to your role.</p>:children}</main>
      </div>
    </div>
}
