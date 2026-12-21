'use client'
import { useState,useEffect } from 'react'
import Link from 'next/link'
import { useStaff } from '@/components/staff-context'
import { getDashboardStats } from '@/actions/management'
import { Building2,ClipboardCheck,UsersRound,Calendar,ShieldAlert,BarChart3,ArrowRight,Wrench } from 'lucide-react'
export default function DashboardPage(){
  const profile=useStaff()
  const [stats,setStats]=useState<{label:string;value:number|null}[]>([])
  const [error,setError]=useState('')
  const [loading,setLoading]=useState(true)
  useEffect(()=>{let live=true;getDashboardStats().then(s=>{if(live)setStats(s)}).catch(e=>{if(live)setError(e.message)}).finally(()=>{if(live)setLoading(false)});return()=>{live=false}},[])
  const actions=[
    {label:'Schools & staff',description:'Manage schools, geofences and trainer assignments',href:'/dashboard/schools',icon:Building2,roles:['admin']},
    {label:'Service providers',description:'Create support logins and assign schools',href:'/dashboard/service-providers',icon:Wrench,roles:['admin']},
    {label:'Trainer attendance',description:'Check in and out with location verification',href:'/dashboard/attendance',icon:ClipboardCheck,roles:['admin','trainer']},
    {label:'Classes & students',description:'Maintain real school class and student records',href:'/dashboard/roster',icon:UsersRound,roles:['admin','trainer']},
    {label:'Student attendance',description:'Record present, late and absent students',href:'/dashboard/students',icon:UsersRound,roles:['admin','trainer']},
    {label:'Leave requests',description:'Submit or review leave requests',href:'/dashboard/leave',icon:Calendar,roles:['admin','trainer']},
    {label:'Issue reports',description:'Report, resolve and approve school issues',href:'/dashboard/issues',icon:ShieldAlert,roles:['admin','trainer','service_provider']},
    {label:'Monthly reports',description:'Generate PDF and Excel files by school',href:'/dashboard/reports',icon:BarChart3,roles:['admin']},
  ]
  return <div className="space-y-8">
    <section className="rounded-2xl bg-indigo-950 text-white p-6 sm:p-8"><p className="text-indigo-200 text-sm">Training management</p><h1 className="text-3xl font-bold mt-2">Welcome, {profile.full_name}</h1><p className="text-indigo-200 mt-2">Your {profile.role.replace('_',' ')} workspace</p></section>
    {error?<p role="alert" className="bg-red-50 text-red-700 p-4 rounded-xl">{error}</p>:loading?<p role="status">Loading dashboard totals…</p>:<div className="grid grid-cols-2 xl:grid-cols-4 gap-4">{stats.map((s)=><div key={s.label} className="rounded-xl border bg-white p-5 border-slate-200"><p className="text-sm text-slate-600">{s.label}</p><p className="text-3xl mt-3 font-bold">{s.value??'—'}</p></div>)}</div>}
    <section><h2 className="font-bold text-xl mb-4">Quick actions</h2><div className="grid md:grid-cols-2 xl:grid-cols-3 gap-4">{actions.filter(a=>a.roles.includes(profile.role)).map(a=><Link key={a.href} href={a.href} className="rounded-xl bg-white border border-slate-200 p-5 flex gap-4 items-start hover:border-indigo-400 hover:shadow-sm"><div className="rounded-lg p-3 bg-indigo-50 text-indigo-600"><a.icon className="w-5 h-5"/></div><div className="flex-1"><h3 className="font-semibold">{a.label}</h3><p className="text-sm mt-1 text-slate-500">{a.description}</p></div><ArrowRight className="w-4 h-4 mt-1 text-slate-400"/></Link>)}</div></section>
  </div>
}
