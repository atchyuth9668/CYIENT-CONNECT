'use client'
import {useCallback,useEffect,useState} from 'react'
import Link from 'next/link'
import {Bell,RefreshCw,ChevronRight} from 'lucide-react'
import {buildWorkQueue,type WorkItem} from '@/lib/work-queue'
import {istToday} from '@/lib/student-analytics'
export default function Notifications(){
 const [items,setItems]=useState<WorkItem[]|null>(null),[error,setError]=useState(''),[loading,setLoading]=useState(false)
 const refresh=useCallback(async()=>{setLoading(true);setError('');try{const day=istToday();const r=await fetch('/api/overview?from='+day.slice(0,7)+'-01&to='+day,{cache:'no-store'});const body=await r.json();if(!r.ok||!body.success)throw new Error(body.error||'Unable to load notifications.');setItems(buildWorkQueue(body.data))}catch(e){setError(e instanceof Error?e.message:'Unable to load notifications.')}finally{setLoading(false)}},[])
 useEffect(()=>{void refresh();const id=setInterval(()=>{if(document.visibilityState==='visible')void refresh()},120000);return()=>clearInterval(id)},[refresh])
 return <div className="space-y-5"><header className="flex justify-between gap-3"><h1>Notifications</h1><button className="ui-secondary" disabled={loading} onClick={()=>void refresh()}><RefreshCw size={16}/>Refresh</button></header>{error&&<p className="text-red-700 bg-red-50 p-3 rounded-lg" role="alert">{error}</p>}<section className="bg-white rounded-xl border divide-y divide-slate-100">{items?.length?items.map(i=><Link key={i.key} href={i.href} className="flex items-center gap-4 p-4 hover:bg-slate-50"><Bell size={20} className={i.priority==='attention'?'text-amber-600':'text-indigo-700'}/><span className="flex-1 font-medium">{i.label}</span><span className="rounded-lg px-3 py-1 bg-slate-100 font-semibold tabular-nums">{i.count}</span><ChevronRight size={16}/></Link>):<p className="p-10 text-center text-slate-600">{loading||items===null&&!error?'Loading…':error?'Retry to load updates.':'No pending updates'}</p>}</section></div>
}
