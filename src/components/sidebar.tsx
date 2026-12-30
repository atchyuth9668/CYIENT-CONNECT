'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { LayoutDashboard, ClipboardCheck, UsersRound, BarChart3, ClipboardList, CalendarDays, School, GraduationCap, Wrench, Menu, X, ChevronDown, Settings, Bell, Boxes, Award, ArrowRightLeft, BookOpen, ShieldCheck, CalendarClock } from 'lucide-react'
import { useState } from 'react'
import type { Role } from '@/types/database'

export const navItems = [
  { name: 'Overview', href: '/dashboard', icon: LayoutDashboard, roles: ['admin','trainer','service_provider','school_coordinator','regional_manager'], group: 'Overview' },
  { name: 'Schools', href: '/dashboard/schools', icon: School, roles: ['admin'], group: 'Directory' },
  { name: 'Trainers', href: '/dashboard/trainers', icon: UsersRound, roles: ['admin'], group: 'Directory' },
  { name: 'Service providers', href: '/dashboard/service-providers', icon: Wrench, roles: ['admin'], group: 'Directory' },
  { name: 'Classes & students', href: '/dashboard/roster', icon: GraduationCap, roles: ['admin','trainer'], group: 'Directory' },
  { name: 'School access', href: '/dashboard/oversight', icon: ShieldCheck, roles: ['admin'], group: 'Directory' },
  { name: 'Roster progression', href: '/dashboard/roster/progression', icon: ArrowRightLeft, roles: ['admin'], group: 'Directory' },
  { name: 'Lab inventory', href: '/dashboard/inventory', icon: Boxes, roles: ['admin','trainer'], group: 'Operations' },
  { name: 'Curriculum', href: '/dashboard/curriculum', icon: BookOpen, roles: ['admin','trainer'], group: 'Operations' },
  { name: 'Student assessments', href: '/dashboard/assessments', icon: Award, roles: ['admin','trainer'], group: 'Operations' },
  { name: 'Trainer attendance', href: '/dashboard/attendance', icon: ClipboardCheck, roles: ['admin'], group: 'Operations' },
  { name: 'My Attendance', href: '/dashboard/attendance', icon: ClipboardCheck, roles: ['trainer'], group: 'Operations' },
  { name: 'Student attendance', href: '/dashboard/students', icon: UsersRound, roles: ['admin','trainer'], group: 'Operations' },
  { name: 'Leave requests', href: '/dashboard/leave', icon: CalendarDays, roles: ['admin','trainer'], group: 'Operations' },
  { name: 'Issue reports', href: '/dashboard/issues', icon: ClipboardList, roles: ['admin','trainer','service_provider'], group: 'Operations' },
  { name: 'Notifications', href: '/dashboard/notifications', icon: Bell, roles: ['admin','trainer','service_provider','school_coordinator','regional_manager'], group: 'Workspace' },
  { name: 'Account settings', href: '/dashboard/settings', icon: Settings, roles: ['admin','trainer','service_provider','school_coordinator','regional_manager'], group: 'Workspace' },
  { name: 'Scheduled reports', href: '/dashboard/scheduled-reports', icon: CalendarClock, roles: ['admin','school_coordinator','regional_manager'], group: 'Reporting' },
  { name: 'Reports', href: '/dashboard/reports', icon: BarChart3, roles: ['admin'], group: 'Reporting' },
]
export function activeNavigation(pathname: string, role: Role) {
  return navItems.filter(item => item.roles.includes(role) && item.href !== '/dashboard' && (pathname === item.href || pathname.startsWith(item.href + '/'))).sort((a,b)=>b.href.length-a.href.length)[0] ?? navItems[0]
}
export function Sidebar({ role = 'trainer' }: { role?: Role }) {
  const pathname = usePathname()
  const [open, setOpen] = useState(false)
  const active = activeNavigation(pathname, role)
  const [expanded,setExpanded]=useState<Record<string,boolean>>({})
  const available = navItems.filter(item => item.roles.includes(role))
  const groups = [...new Set(available.map(item => item.group))]
  const mobilePaths=role==='trainer'?['/dashboard','/dashboard/attendance','/dashboard/students','/dashboard/issues']:role==='service_provider'?['/dashboard','/dashboard/issues','/dashboard/notifications','/dashboard/settings']:['/dashboard','/dashboard/schools','/dashboard/attendance','/dashboard/notifications']
  const shortNames:Record<string,string>={'/dashboard':'Home','/dashboard/attendance':'Attendance','/dashboard/students':'Sessions','/dashboard/issues':'Issues','/dashboard/schools':'Schools','/dashboard/notifications':'Updates','/dashboard/settings':'Account'}
  return <aside className="workspace-sidebar">
    <div className="flex items-center justify-between gap-3 px-5 h-17 border-b border-slate-200">
      <Link href="/dashboard" onClick={()=>setOpen(false)} className="flex items-center gap-3 min-w-0">
        <img src="/cyails-icon-192.png" alt="" className="brand-logo"/>
        <span className="font-semibold tracking-[-.025em] text-[17px] text-[#172c45] whitespace-nowrap">CYIENT Connect</span>
      </Link>
      <button type="button" className="ui-secondary mobile-nav-toggle !p-2" aria-label={open?'Close navigation':'Open navigation'} aria-expanded={open} aria-controls="workspace-navigation" onClick={()=>setOpen(v=>!v)}>{open?<X size={19}/>:<Menu size={19}/>}</button>
    </div>
    <nav id="workspace-navigation" aria-label="Main navigation" className={(open?'block':'hidden')+' lg:block px-3 py-4 lg:py-5 space-y-2'}>
      {groups.map(group=><div key={group}>
        {group!=='Overview'&&<button type="button" className="nav-group-toggle" aria-expanded={expanded[group]??(active.group===group||group==='Directory')} aria-controls={'nav-group-'+group} onClick={()=>setExpanded(v=>({...v,[group]:!(v[group]??(active.group===group||group==='Directory'))}))}>{group}<ChevronDown size={15} className={(expanded[group]??(active.group===group||group==='Directory'))?'rotate-180':''}/></button>}
        <div id={'nav-group-'+group} hidden={group!=='Overview'&&!(expanded[group]??(active.group===group||group==='Directory'))} className="space-y-1">{available.filter(item=>item.group===group).map(item=><Link key={item.href} href={item.href} onClick={()=>setOpen(false)} aria-current={active.href===item.href?'page':undefined} className="workspace-nav-link">
          <item.icon size={18} strokeWidth={1.8} aria-hidden="true" className="shrink-0"/>{item.name}
        </Link>)}</div>
      </div>)}
    </nav>
    <nav className="mobile-bottom-nav" aria-label="Mobile shortcuts">{mobilePaths.map(href=>{const item=available.find(i=>i.href===href);return item&&<Link key={href} href={href} aria-current={active.href===href?'page':undefined} onClick={()=>setOpen(false)}><item.icon size={21}/><span>{shortNames[href]}</span></Link>})}<button onClick={()=>{setOpen(v=>!v);window.scrollTo({top:0,behavior:'auto'})}} aria-expanded={open} aria-controls="workspace-navigation"><Menu size={21}/><span>More</span></button></nav>
  </aside>
}
