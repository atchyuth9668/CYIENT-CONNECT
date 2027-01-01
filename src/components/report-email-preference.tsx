'use client'
import {useEffect,useState} from 'react'
import {reportEmailPreference} from '@/actions/expansion'
export function ReportEmailPreference(){
 const [enabled,setEnabled]=useState<boolean|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState('')
 useEffect(()=>{let active=true;void reportEmailPreference().then(r=>{if(active){if(r.success)setEnabled(r.data);else setError(r.error)}}).catch(()=>{if(active)setError('Unable to load email settings.')});return()=>{active=false}},[])
 async function toggle(){if(enabled===null||busy)return;setBusy(true);setError('');try{const r=await reportEmailPreference(!enabled);if(!r.success)throw new Error(r.error);setEnabled(r.data)}catch(e){setError(e instanceof Error?e.message:'Unable to save email settings.')}finally{setBusy(false)}}
 return <section className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-white p-4"><div><h2 className="font-semibold">Report email notifications</h2><p className="text-sm text-slate-600">Receive a secure sign-in link when new scheduled reports are available.</p>{error&&<p role="alert" className="text-sm text-red-700">{error}</p>}</div><button className="ui-secondary" aria-pressed={enabled===true} disabled={busy||enabled===null} onClick={()=>void toggle()}>{enabled===null?'Loading…':enabled?'Turn off email notifications':'Turn on email notifications'}</button></section>
}
