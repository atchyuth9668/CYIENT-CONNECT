'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useStaff } from '@/components/staff-context'
import { getDashboardStats } from '@/actions/management'
import { navItems } from '@/components/sidebar'
import { School, UsersRound, CalendarDays, ClipboardList, ChevronRight, RefreshCw, ArrowUpRight } from 'lucide-react'

const metricDetails = {
  'Active schools': { icon: School, href: '/dashboard/schools' },
  'Assigned schools': { icon: School, href: '/dashboard/roster' },
  'Active trainers': { icon: UsersRound, href: '/dashboard/trainers' },
  'Pending leave': { icon: CalendarDays, href: '/dashboard/leave' },
  'Open issues': { icon: ClipboardList, href: '/dashboard/issues' },
}
export default function DashboardPage() {
  const { role } = useStaff()
  const [stats,setStats] = useState<{label:string;value:number|null}[]>([])
  const [error,setError] = useState('')
  const [loading,setLoading] = useState(true)
  const [revision,setRevision] = useState(0)
  useEffect(()=>{
    let live=true;setLoading(true);setError('')
    getDashboardStats().then(s=>{if(live)setStats(s)}).catch(e=>{if(live)setError(e.message)}).finally(()=>{if(live)setLoading(false)})
    return()=>{live=false}
  },[revision])
  const actions=navItems.filter(a=>a.href!=='/dashboard'&&a.roles.includes(role))
  const groups=[...new Set(actions.map(a=>a.group))]
  const today=new Date().toLocaleDateString('en-IN',{timeZone:'Asia/Kolkata',weekday:'long',day:'numeric',month:'long',year:'numeric'})
  return <div className="space-y-7">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div><h1>Overview</h1><p className="mt-1 text-sm text-slate-500">{today}</p></div>
      <button className="ui-secondary" type="button" disabled={loading} onClick={()=>setRevision(v=>v+1)}><RefreshCw size={15} className={loading?'animate-spin':''}/> Refresh</button>
    </div>
    {error?<p role="alert" className="rounded-lg bg-red-50 text-red-700 p-4">{error}</p>:null}
    <section aria-label="Key metrics" className="grid grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4" aria-busy={loading}>
      {(loading?Array.from({length:role==='admin'?4:role==='trainer'?3:2},(_,i)=>({label:'',value:null,key:i})):stats.map((s,i)=>({...s,key:i}))).map(({label,value,key})=>{
        const detail=metricDetails[label as keyof typeof metricDetails]
        const Icon=detail?.icon
        const href=label==='Active schools'&&role!=='admin'?undefined:detail?.href
        const inner=<><div className="flex items-center justify-between gap-2"><span className="text-sm font-medium text-slate-600">{label||' '}</span>{Icon&&<span className="metric-icon"><Icon size={19} strokeWidth={1.8}/></span>}</div><div className="mt-4 flex items-end justify-between gap-2"><span className="metric-value">{loading?'—':value?.toLocaleString('en-IN')??'—'}</span>{href&&<ArrowUpRight size={15} className="text-slate-400" aria-hidden="true"/>}</div></>
        return href?<Link key={key} href={href} className="metric-card hover:border-indigo-400">{inner}</Link>:<div key={key} className="metric-card">{inner}</div>
      })}
    </section>
    <section aria-labelledby="quick-links"><h2 id="quick-links" className="text-lg mb-3">Quick links</h2>
      <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-4 items-start">
        {groups.map(group=><div key={group} className="bg-white border rounded-xl overflow-hidden">
          <h3 className="px-4 py-3 bg-slate-50 border-b border-slate-200 font-semibold text-[13px] text-slate-600">{group}</h3>
          {actions.filter(a=>a.group===group).map(a=><Link key={a.href} href={a.href} className="shortcut"><a.icon size={19} strokeWidth={1.8} className="text-indigo-600 shrink-0"/><span className="flex-1">{a.name}</span><ChevronRight size={16} className="text-slate-400"/></Link>)}
        </div>)}
      </div>
    </section>
  </div>
}
