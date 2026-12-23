'use client'
import {useEffect,useRef,useState,type FormEvent} from 'react'
import type {Credential} from '@/components/temporary-credential'
import {replaceTrainer} from '@/actions/trainer-history'
import {indiaToday,currentTrainersForSchool} from '@/lib/trainer-history'

type Person={id:string;full_name:string;school_id:string|null;is_active:boolean;role:string;email?:string|null;deleted_at?:string|null}
type SchoolOption={id:string;name:string;code?:string}
const field='w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm mt-1'
export function ReplaceTrainerDialog({schools,initialSchoolId,staff,onClose,onDone}:{schools:SchoolOption[];initialSchoolId:string;staff:Person[];onClose:()=>void;onDone:(credential?:Credential)=>void}){
 const ref=useRef<HTMLDialogElement>(null)
 const [schoolId,setSchoolId]=useState(schools.some(s=>s.id===initialSchoolId)?initialSchoolId:'')
 const school=schools.find(s=>s.id===schoolId)
 const current=currentTrainersForSchool(staff,schoolId)
 const candidates=staff.filter(p=>p.role==='trainer'&&!p.deleted_at&&!current.some(t=>t.id===p.id))
 const today=indiaToday()
 const [outgoingId,setOutgoing]=useState(current.length===1?current[0].id:'')
 const [mode,setMode]=useState<'new'|'existing'>('new')
 const [incomingId,setIncoming]=useState('')
 const incomingTrainer=candidates.find(p=>p.id===incomingId)
 const [name,setName]=useState(''),[phone,setPhone]=useState(''),[email,setEmail]=useState('')
 const [lastDay,setLastDay]=useState(today),[joiningDay,setJoiningDay]=useState(today)
 const [reason,setReason]=useState(''),[leftOrganization,setLeftOrganization]=useState(false)
 const [busy,setBusy]=useState(false),[error,setError]=useState('')
 useEffect(()=>{ref.current?.showModal()},[])
 function changeSchool(id:string){
  setSchoolId(id)
  const trainers=currentTrainersForSchool(staff,id)
  setOutgoing(trainers.length===1?trainers[0].id:'')
  setMode('new');setIncoming('');setName('');setPhone('');setEmail('')
  setLastDay(today);setJoiningDay(today);setReason('');setLeftOrganization(false);setError('')
 }
 async function submit(e:FormEvent){
  e.preventDefault();if(busy||!school||!current.some(t=>t.id===outgoingId))return;setBusy(true);setError('')
  try{
   const result=await replaceTrainer({schoolId:school.id,outgoingId,incomingId:mode==='existing'?incomingId:'',name,phone,email,lastDay,joiningDay,reason,leftOrganization})
   if(!result.success)throw new Error(result.error)
   ref.current?.close();onDone('temporaryPassword' in result&&result.temporaryPassword?{email,password:result.temporaryPassword,expiresAt:result.expiresAt}:undefined)
  }catch(e){setError(e instanceof Error?e.message:String(e))}finally{setBusy(false)}
 }
 return <dialog ref={ref} onCancel={e=>{e.preventDefault();if(!busy)onClose()}} aria-labelledby="replace-title" className="fixed m-auto w-[calc(100%-2rem)] max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl border border-slate-200 p-6 shadow-2xl backdrop:bg-slate-900/50">
  <h2 id="replace-title" className="text-xl font-bold">Replace trainer</h2>
  <form onSubmit={submit} className="mt-5 grid sm:grid-cols-2 gap-4">
   <label className="text-sm font-medium sm:col-span-2">School<select required disabled={busy} className={field} value={schoolId} onChange={e=>changeSchool(e.target.value)}><option value="">Select school</option>{schools.map(s=><option key={s.id} value={s.id}>{s.name}{s.code?' · '+s.code:''}</option>)}</select></label>
   {!schools.length&&<p className="text-sm text-slate-500 sm:col-span-2">No active schools have an assigned trainer to replace.</p>}
   {school&&<>
   <label className="text-sm font-medium sm:col-span-2">Outgoing trainer<select required className={field} value={outgoingId} onChange={e=>setOutgoing(e.target.value)}><option value="">Choose current trainer</option>{current.map(p=><option key={p.id} value={p.id}>{p.full_name}</option>)}</select></label>
   <label className="text-sm font-medium">Previous trainer’s last working date<input required max={today} className={field} type="date" value={lastDay} onChange={e=>setLastDay(e.target.value)}/></label>
   <label className="text-sm font-medium">New trainer’s joining date<input required min={lastDay} max={today} className={field} type="date" value={joiningDay} onChange={e=>setJoiningDay(e.target.value)}/></label>
   <label className="text-sm font-medium sm:col-span-2">Incoming trainer<select className={field} value={mode} onChange={e=>setMode(e.target.value as typeof mode)}><option value="new">Create a new trainer profile</option><option value="existing">Assign / transfer an existing trainer</option></select></label>
   {mode==='new'?<>
    <label className="text-sm font-medium">Trainer name<input required className={field} value={name} onChange={e=>setName(e.target.value)}/></label>
    <label className="text-sm font-medium">Mobile number<input required className={field} type="tel" value={phone} onChange={e=>setPhone(e.target.value)}/></label>
    <label className="text-sm font-medium sm:col-span-2">Login email<input required className={field} type="email" value={email} onChange={e=>setEmail(e.target.value)}/></label>
   </>:<label className="text-sm font-medium sm:col-span-2">Existing trainer<select required value={incomingId} onChange={e=>setIncoming(e.target.value)} className={field}><option value="">Choose an existing trainer</option>{candidates.map(p=><option value={p.id} key={p.id}>{p.full_name}{p.email?' · '+p.email:''}{p.school_id?' (Assigned)':' (Unassigned)'}{!p.is_active?' (Inactive)':''}</option>)}</select>{incomingTrainer&&(incomingTrainer.school_id||!incomingTrainer.is_active)&&<span role="status" className="block text-xs text-slate-500 mt-1">{[incomingTrainer.school_id?'Closes prior assignment':'',!incomingTrainer.is_active?'Activates account':''].filter(Boolean).join(' · ')}</span>}</label>}
   <label className="text-sm font-medium sm:col-span-2">Replacement reason<textarea required maxLength={1000} rows={3} className={field} value={reason} onChange={e=>setReason(e.target.value)}/></label>
   <label className="sm:col-span-2 flex items-start gap-2 text-sm font-medium"><input className="mt-1" type="checkbox" checked={leftOrganization} onChange={e=>setLeftOrganization(e.target.checked)}/> Previous trainer left the organization (disable account access).</label>
   </>}
   {error&&<p role="alert" className="sm:col-span-2 rounded-lg bg-red-50 text-red-700 p-3 text-sm">{error}</p>}
   <div className="sm:col-span-2 flex justify-end gap-3 border-t pt-4"><button type="button" disabled={busy} onClick={onClose} className="border rounded-lg px-4 py-2">Cancel</button><button disabled={busy||!school||!current.some(t=>t.id===outgoingId)} className="bg-indigo-600 text-white rounded-lg px-4 py-2 font-medium disabled:opacity-50">{busy?'Saving replacement…':'Replace trainer'}</button></div>
  </form>
 </dialog>
}
