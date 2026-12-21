'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { LayoutDashboard, ClipboardCheck, UsersRound, BarChart3, ShieldAlert, Calendar, Building2, Users, Wrench } from 'lucide-react'
import type { Role } from '@/types/database'

const navItems = [
  { name: 'Dashboard', href: '/dashboard', icon: LayoutDashboard, roles: ['admin','trainer','service_provider'] },
  { name: 'Schools & staff', href: '/dashboard/schools', icon: Building2, roles: ['admin'] },
  { name: 'Service providers', href: '/dashboard/service-providers', icon: Wrench, roles: ['admin'] },
  { name: 'Classes & students', href: '/dashboard/roster', icon: Users, roles: ['admin','trainer'] },
  { name: 'Trainer attendance', href: '/dashboard/attendance', icon: ClipboardCheck, roles: ['admin','trainer'] },
  { name: 'Student attendance', href: '/dashboard/students', icon: UsersRound, roles: ['admin','trainer'] },
  { name: 'Leave requests', href: '/dashboard/leave', icon: Calendar, roles: ['admin','trainer'] },
  { name: 'Issue reports', href: '/dashboard/issues', icon: ShieldAlert, roles: ['admin','trainer','service_provider'] },
  { name: 'Reports', href: '/dashboard/reports', icon: BarChart3, roles: ['admin'] },
]
export function Sidebar({ role = 'trainer' }: { role?: Role }) {
  const pathname = usePathname()
  return <aside className="lg:w-64 lg:min-h-screen shrink-0 bg-slate-950 text-white">
    <Link href="/dashboard" className="flex items-center gap-3 px-5 py-6">
      <span className="w-10 h-10 bg-indigo-500 rounded-xl flex items-center justify-center"><Building2 className="w-5 h-5" /></span>
      <div><p className="font-bold text-lg leading-tight">CYIENT AI LABS</p><p className="text-xs text-slate-400">Training management</p></div>
    </Link>
    <nav aria-label="Main navigation" className="flex lg:flex-col overflow-x-auto gap-1 px-3 pb-4">
      {navItems.filter(item => item.roles.includes(role)).map(item => <Link key={item.href} href={item.href}
        aria-current={pathname === item.href ? 'page' : undefined}
        className={`flex shrink-0 items-center gap-3 px-4 py-3 rounded-lg text-sm font-medium ${pathname === item.href ? 'bg-indigo-500 text-white' : 'text-slate-300 hover:bg-slate-800'}`}>
        <item.icon className="w-5 h-5 shrink-0" />{item.name}
      </Link>)}
    </nav>
  </aside>
}
