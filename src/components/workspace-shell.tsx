'use client'
import {usePathname} from 'next/navigation'
import {Sidebar, activeNavigation} from '@/components/sidebar'
import {ChevronRight,LogOut,Bell} from 'lucide-react'
import Link from 'next/link'
import type {StaffProfile} from '@/types/database'
import {isOversight} from '@/lib/expansion'

export function WorkspaceShell({profile,logout,error,children}:{profile:StaffProfile;logout:()=>Promise<void>;error:string;children:React.ReactNode}){
  const pathname=usePathname(),current=activeNavigation(pathname, profile.role)
  const restricted=isOversight(profile.role)&&!['/dashboard','/dashboard/notifications','/dashboard/settings','/dashboard/scheduled-reports'].includes(pathname)
  const roles = {admin:'Administrator',trainer:'Trainer',service_provider:'Service provider',school_coordinator:'School coordinator',regional_manager:'Regional manager'}
  const initials = profile.full_name.trim().split(/\s+/).filter(Boolean).slice(0,2).map(w=>w[0]?.toUpperCase()).join('') || 'U'
  return <div className="workspace lg:flex"><a className="skip-link" href="#main-content">Skip to main content</a>
      <Sidebar role={profile.role} />
      <div className="min-w-0 flex-1">
        <header className="workspace-header flex items-center justify-between gap-2 px-3 sm:px-6 py-2">
          <nav aria-label="Page location" className="flex items-center text-sm gap-2 min-w-0 text-slate-500">
            {current.group!=='Overview'&&<span className="hidden md:inline-flex items-center gap-2">{current.group}<ChevronRight size={14} aria-hidden="true"/></span>}
            <img src="/cyails-icon-192.png" alt="" className="lg:hidden w-8 h-8 shrink-0 rounded-lg"/><span className="text-slate-800 font-semibold truncate" title={current.name}>{current.name}</span>
          </nav>
          <div className="flex items-center gap-2 ml-auto shrink-0">
            <Link href="/dashboard/notifications" aria-label="Notifications" className="ui-secondary !p-2"><Bell size={18}/></Link><Link href="/dashboard/settings" aria-label="Account profile" className="grid place-items-center w-9 h-9 rounded-full bg-indigo-50 text-indigo-700 font-semibold shrink-0">{initials}</Link>
            <div className="hidden md:block min-w-0 text-right leading-tight"><p className="font-semibold text-slate-900 truncate max-w-48" title={profile.full_name}>{profile.full_name}</p>{profile.full_name.trim().toLowerCase()!==roles[profile.role].toLowerCase()&&<p className="text-xs text-slate-500 mt-0.5">{roles[profile.role]}</p>}</div>
            <button type="button" onClick={logout} className="ui-secondary shrink-0" aria-label="Sign out"><LogOut size={16} aria-hidden="true"/><span className="hidden sm:inline">Sign out</span></button>
          </div>
        </header>
        {error && <p role="alert" className="p-4 bg-red-50 text-red-700">{error}</p>}
        <main id="main-content" tabIndex={-1} className="workspace-content">{restricted?<p role="alert">This page is not available to your role.</p>:children}</main>
      </div>
    </div>
}
