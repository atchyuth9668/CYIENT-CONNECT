'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { LayoutDashboard, ClipboardCheck, UsersRound, BarChart3, ClipboardList, CalendarDays, School, GraduationCap, Wrench, Menu, X, ChevronDown, Settings, Bell, Boxes, Award, ArrowRightLeft, BookOpen, ShieldCheck, CalendarClock } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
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
  { name: 'Trainer attendance', href: '/dashboard/attendance', icon: ClipboardCheck, roles: ['admin','regional_manager'], group: 'Operations' },
  { name: 'My Attendance', href: '/dashboard/attendance', icon: ClipboardCheck, roles: ['trainer'], group: 'Operations' },
  { name: 'Student attendance', href: '/dashboard/students', icon: UsersRound, roles: ['admin','trainer'], group: 'Operations' },
  { name: 'Approval centre', href: '/dashboard/approvals', icon: ClipboardCheck, roles: ['admin','regional_manager'], group: 'Operations' },
  { name: 'Leave requests', href: '/dashboard/leave', icon: CalendarDays, roles: ['admin','trainer'], group: 'Operations' },
  { name: 'Issue reports', href: '/dashboard/issues', icon: ClipboardList, roles: ['admin','trainer','service_provider'], group: 'Operations' },
  { name: 'Notifications', href: '/dashboard/notifications', icon: Bell, roles: ['admin','trainer','service_provider','school_coordinator','regional_manager'], group: 'Workspace' },
  { name: 'Account settings', href: '/dashboard/settings', icon: Settings, roles: ['admin','trainer','service_provider','school_coordinator','regional_manager'], group: 'Workspace' },
  { name: 'Scheduled reports', href: '/dashboard/scheduled-reports', icon: CalendarClock, roles: ['admin','school_coordinator','regional_manager'], group: 'Reporting' },
  { name: 'Trainer scorecards', href: '/dashboard/reports/scorecards', icon: BarChart3, roles: ['admin'], group: 'Reporting' },
  { name: 'Reports', href: '/dashboard/reports', icon: BarChart3, roles: ['admin'], group: 'Reporting' },
]
export function activeNavigation(pathname: string, role: Role) {
  return navItems.filter(item => item.roles.includes(role) && item.href !== '/dashboard' && (pathname === item.href || pathname.startsWith(item.href + '/'))).sort((a,b)=>b.href.length-a.href.length)[0] ?? navItems[0]
}
export function Sidebar({ role = 'trainer' }: { role?: Role }) {
  const pathname = usePathname()
  const [open, setOpen] = useState(false)
  const dialog = useRef<HTMLDialogElement>(null)
  const active = activeNavigation(pathname, role)
  const [expanded,setExpanded]=useState<Record<string,boolean>>({})
  const [search,setSearch]=useState('')
  const available = navItems.filter(item => item.roles.includes(role))
  const groups = [...new Set(available.map(item => item.group))]
  const mobilePaths=role==='trainer'?['/dashboard','/dashboard/attendance','/dashboard/students','/dashboard/issues']:role==='service_provider'?['/dashboard','/dashboard/issues','/dashboard/notifications','/dashboard/settings']:role==='admin'?['/dashboard','/dashboard/schools','/dashboard/attendance','/dashboard/issues']:['/dashboard','/dashboard/scheduled-reports','/dashboard/notifications','/dashboard/settings']
  const shortNames:Record<string,string>={'/dashboard':'Home','/dashboard/attendance':'Attendance','/dashboard/students':'Sessions','/dashboard/issues':'Issues','/dashboard/schools':'Schools','/dashboard/notifications':'Inbox','/dashboard/settings':'Account','/dashboard/reports':'Reports','/dashboard/scheduled-reports':'Reports'}
  const [lastPath,setLastPath]=useState(pathname)
  if(lastPath!==pathname){setLastPath(pathname);setOpen(false);setSearch('');setExpanded(v=>({...v,[active.group]:true}))}
  useEffect(()=>{
    const el=dialog.current;if(!el)return
    if(open&&!el.open)el.showModal()
    if(!open&&el.open)el.close()
  },[open])
  useEffect(()=>{const query=window.matchMedia('(min-width:1024px)');const close=()=>{if(query.matches)setOpen(false)};query.addEventListener('change',close);return()=>query.removeEventListener('change',close)},[])
  const groupOpen=(group:string)=>expanded[group]??(active.group===group||group==='Directory')
  const menu=(mobile:boolean)=><nav aria-label={mobile?'Mobile navigation':'Main navigation'} className="workspace-nav-groups">
    {groups.map(group=>{
      const items=available.filter(item=>item.group===group&&(!mobile||!search||item.name.toLowerCase().includes(search.trim().toLowerCase())))
      if(!items.length)return null
      const visible=mobile||group==='Overview'||groupOpen(group)
      return <div key={group}>
        {group!=='Overview'&&(mobile?<p className="nav-group-toggle">{group}</p>:<button type="button" className="nav-group-toggle" aria-expanded={visible} aria-controls={'nav-group-'+group} onClick={()=>setExpanded(v=>({...v,[group]:!groupOpen(group)}))}>{group}<ChevronDown size={15} className={visible?'rotate-180':''}/></button>)}
        <div id={mobile?undefined:'nav-group-'+group} hidden={!visible} className="space-y-1">{items.map(item=><Link key={item.href} href={item.href} onClick={()=>setOpen(false)} aria-current={active.href===item.href?'page':undefined} className="workspace-nav-link"><item.icon size={18} strokeWidth={1.8} aria-hidden="true" className="shrink-0"/><span>{item.name}</span></Link>)}</div>
      </div>
    })}
    {mobile&&search&&!available.some(i=>i.name.toLowerCase().includes(search.trim().toLowerCase()))&&<p className="p-4 text-sm text-slate-200">No matching pages.</p>}
  </nav>
  const brand=<Link href="/dashboard" onClick={()=>setOpen(false)} className="workspace-brand"><img src="/cyails-icon-192.png" alt="" className="brand-logo"/><span>CYIENT Connect</span></Link>
  return <>
    <aside className="workspace-sidebar desktop-sidebar"><div className="workspace-brand-row">{brand}</div>{menu(false)}</aside>
    <dialog ref={dialog} className="workspace-drawer" aria-label="Navigation menu" onClose={()=>{setOpen(false);setSearch('')}} onClick={e=>{if(e.target===e.currentTarget)setOpen(false)}}>{open&&<div className="workspace-drawer-inner"><div className="workspace-brand-row">{brand}<button type="button" className="drawer-close" aria-label="Close navigation" onClick={()=>setOpen(false)}><X size={22}/></button></div><div className="px-3 pt-3"><input className="drawer-search" aria-label="Find a page" placeholder="Find a page" value={search} onChange={e=>setSearch(e.target.value)}/></div>{menu(true)}</div>}</dialog>
    <nav className="mobile-bottom-nav" aria-label="Mobile shortcuts">{mobilePaths.map(href=>{const item=available.find(i=>i.href===href);return item&&<Link key={href} href={href} aria-current={active.href===href?'page':undefined}><item.icon size={21}/><span>{shortNames[href]}</span></Link>})}<button onClick={()=>setOpen(true)} aria-expanded={open} aria-haspopup="dialog" data-active={!mobilePaths.includes(active.href)}><Menu size={21}/><span>More</span></button></nav>
  </>
}
