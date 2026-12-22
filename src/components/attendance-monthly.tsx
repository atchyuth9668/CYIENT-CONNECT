'use client'
import {useState,type FormEvent} from 'react'
import {CalendarDays,FileText,Clock,CheckCircle2,ChevronLeft,ChevronRight,Paperclip} from 'lucide-react'
import {useStaff} from '@/components/staff-context'
import {createSupabaseBrowserClient} from '@/lib/supabase'
import {reviewRegularization,submitRegularization} from '@/actions/attendance-policy'
import {ATTENDANCE_PROOF_TYPES,REGULARIZATION_TYPES,STATUS_LABEL,STATUS_COLOR,calendarDays,canReview,defaultCategory,durationLabel,istClock,showDay,showTime,SHIFT_START,SHIFT_END,type AttendanceDay,type AttendanceMonth,type Regularization,type RequestCategory} from '@/lib/attendance-policy'

export const attendanceField='w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm'
export const attendancePanel='rounded-xl border border-slate-200 bg-white p-4 sm:p-5'
export function DayBadge({row}:{row:AttendanceDay}){return <span className={'inline-block rounded-md px-2 py-1 text-xs font-semibold '+STATUS_COLOR[row.status]}>{STATUS_LABEL[row.status]}</span>}
export function RequestBadge({status}:{status:string}){return <span className={'rounded-md px-2 py-1 text-xs font-semibold capitalize '+(status==='approved'?'bg-emerald-50 text-emerald-800':status==='pending'?'bg-amber-50 text-amber-800':'bg-rose-50 text-rose-800')}>{status}</span>}
export function ProofLink({path}:{path:string}){
 const [url,setUrl]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false)
 async function load(){setBusy(true);setError('');try{const {data,error}=await createSupabaseBrowserClient().storage.from('attendance-proof').createSignedUrl(path,300);if(error||!data)throw new Error('Unable to open proof.');setUrl(data.signedUrl)}catch(e){setError(e instanceof Error?e.message:String(e))}finally{setBusy(false)}}
 return <div className="text-sm">{url?<a className="text-indigo-700 underline" href={url} target="_blank" rel="noopener noreferrer">Open attachment (5-minute link)</a>:<button className="ui-secondary" type="button" onClick={()=>void load()} disabled={busy}><Paperclip size={15}/>{busy?'Preparing…':'View proof'}</button>}{error&&<p role="alert" className="text-red-700 mt-1">{error}</p>}</div>
}
export function RequestForm({row,deadline,onClose,onSaved}:{row:AttendanceDay;deadline:string;onClose:()=>void;onSaved:()=>void}){
 const profile=useStaff()
 const [category,setCategory]=useState<RequestCategory>(defaultCategory(row)),[reason,setReason]=useState('')
 const [start,setStart]=useState(istClock(row.check_in_time)||SHIFT_START),[end,setEnd]=useState(istClock(row.check_out_time)||SHIFT_END)
 const [file,setFile]=useState<File|null>(null),[uploaded,setUploaded]=useState<string|null>(null),[id]=useState(()=>crypto.randomUUID())
 const [busy,setBusy]=useState(false),[error,setError]=useState('')
 async function submit(e:FormEvent){e.preventDefault();if(busy)return;setBusy(true);setError('')
  let proof=uploaded
  try{
   if(file&&!proof){
    if(!ATTENDANCE_PROOF_TYPES[file.type]||file.size>5*1024*1024||!file.size)throw new Error('Choose a PDF, JPG, PNG or WebP file up to 5 MB.')
    proof=profile.id+'/'+id+'/proof.'+ATTENDANCE_PROOF_TYPES[file.type]
    const {error}=await createSupabaseBrowserClient().storage.from('attendance-proof').upload(proof,file,{contentType:file.type,upsert:false})
    if(error)throw new Error('Proof upload failed: '+error.message)
    setUploaded(proof)
   }
   const result=await submitRegularization({id,school:row.school_id,day:row.attendance_date,category,reason,start,end,proof})
   if(!result.success)throw new Error(result.error)
   onSaved()
  }catch(e){setError(e instanceof Error?e.message:String(e))}finally{setBusy(false)}
 }
 async function cancel(){if(uploaded){await createSupabaseBrowserClient().storage.from('attendance-proof').remove([uploaded])}onClose()}
 return <form aria-label="regularization" onSubmit={submit} className={attendancePanel+' space-y-4 ring-1 ring-indigo-100'}><div className="flex justify-between items-center gap-3"><div><h3 className="font-semibold text-lg">Request regularization</h3><p className="text-sm text-slate-500">{row.school_name} · {showDay(row.attendance_date)}</p></div><button type="button" className="ui-secondary" disabled={busy} onClick={()=>void cancel()}>Cancel</button></div>
  <div className="grid sm:grid-cols-2 gap-3 text-sm bg-slate-50 rounded-lg p-3"><div>Actual clock-in <strong className="block">{showTime(row.check_in_time)}</strong></div><div>Actual clock-out <strong className="block">{showTime(row.check_out_time)}</strong></div></div>
  <label className="block text-sm font-medium">Request type<select className={attendanceField+' mt-1'} value={category} onChange={e=>setCategory(e.target.value as RequestCategory)} disabled={busy}>{Object.entries(REGULARIZATION_TYPES).map(([v,l])=><option value={v} key={v}>{l}</option>)}</select></label>
  <div className="grid sm:grid-cols-2 gap-3"><label className="text-sm font-medium">Requested clock-in (IST)<input className={attendanceField+' mt-1'} type="time" value={start} required onChange={e=>setStart(e.target.value)} disabled={busy}/></label><label className="text-sm font-medium">Requested clock-out (IST)<input className={attendanceField+' mt-1'} type="time" value={end} required onChange={e=>setEnd(e.target.value)} disabled={busy}/></label></div>
  <p className="text-xs text-slate-600">Enter the actual working times you want the administrator to approve. Recorded GPS punches remain unchanged.</p>
  <label className="block text-sm font-medium">Reason<textarea className={attendanceField+' mt-1'} required minLength={3} maxLength={1500} value={reason} onChange={e=>setReason(e.target.value)} rows={3} disabled={busy}/></label>
  <label className="block text-sm font-medium">Supporting document (optional)<input type="file" className={attendanceField+' mt-1'} accept=".pdf,.jpg,.jpeg,.png,.webp" disabled={busy||!!uploaded} onChange={e=>setFile(e.target.files?.[0]||null)}/><span className="block text-xs text-slate-500 mt-1">PDF or image, maximum 5 MB.{uploaded?' Proof uploaded; retry submission without re-uploading.':''}</span></label>
  {error&&<p role="alert" className="text-red-700 text-sm">{error}</p>}
  <div className="flex flex-wrap justify-between items-center gap-3"><p className="text-xs text-slate-500">Submit and obtain approval by {showDay(deadline)} (IST).</p><button className="ui-primary" disabled={busy||!reason.trim()||!start||!end||end<=start} type="submit">{busy?'Submitting…':'Submit request'}</button></div>
 </form>
}

export function RegularizationList({requests,today,admin,onRefresh}:{requests:Regularization[];today:string;admin:boolean;onRefresh:()=>void}){
 const [review,setReview]=useState<{id:string;approve:boolean}|null>(null),[note,setNote]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState('')
 const [filter,setFilter]=useState('all'),[page,setPage]=useState(0)
 const visible=requests.filter(r=>filter==='all'||filter===r.status),pageSize=10,pages=Math.ceil(visible.length/pageSize),currentPage=Math.min(page,Math.max(0,pages-1))
 async function decide(e:FormEvent){e.preventDefault();if(!review||busy)return;setBusy(true);setError('');try{const r=await reviewRegularization(review.id,review.approve,note);if(!r.success)throw new Error(r.error);setReview(null);setNote('');onRefresh()}catch(e){setError(e instanceof Error?e.message:String(e))}finally{setBusy(false)}}
 return <section className={attendancePanel+' space-y-4'}><div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="font-semibold text-lg">{admin?'Regularization approval queue':'My regularization requests'}</h2><p className="text-sm text-slate-500">{requests.filter(r=>r.status==='pending').length} pending · {requests.length} total</p></div><label className="text-sm font-medium">Request status <select className="rounded-lg border border-slate-300 p-2 ml-1" value={filter} onChange={e=>{setFilter(e.target.value);setPage(0)}}><option value="all">All</option><option value="pending">Pending</option><option value="approved">Approved</option><option value="rejected">Rejected</option></select></label></div>
 {!visible.length?<p className="text-sm text-slate-500 py-6 text-center">No matching requests.</p>:<div className="space-y-3">{visible.slice(currentPage*pageSize,(currentPage+1)*pageSize).map(r=><article className="border border-slate-200 rounded-lg p-4 space-y-3" key={r.id}>
  <div className="flex flex-wrap items-start justify-between gap-2"><div><h3 className="font-semibold">{REGULARIZATION_TYPES[r.category]}</h3><p className="text-sm text-slate-500">{showDay(r.attendance_date)} · {r.school_name}{admin?' · '+r.trainer_name:''}</p></div><RequestBadge status={r.status}/></div>
  <div className="grid sm:grid-cols-2 gap-3 text-sm"><div className="bg-slate-50 p-3 rounded-md"><p className="text-xs text-slate-500">Original punches at submission</p><p className="font-semibold mt-1">{showTime(r.original_in)} – {showTime(r.original_out)}</p></div><div className="bg-indigo-50 p-3 rounded-md"><p className="text-xs text-indigo-800">Requested times</p><p className="font-semibold mt-1">{showTime(r.requested_in)} – {showTime(r.requested_out)}</p></div></div>
  <p className="text-sm whitespace-pre-wrap break-words">{r.reason}</p>{r.proof_path&&<ProofLink path={r.proof_path}/>}
  <p className="text-xs text-slate-500">Submitted {new Date(r.submitted_at).toLocaleString('en-IN',{timeZone:'Asia/Kolkata'})} IST{r.reviewed_at?' · Reviewed by '+(r.reviewer_name||'Administrator')+' on '+new Date(r.reviewed_at).toLocaleString('en-IN',{timeZone:'Asia/Kolkata'})+' IST':''}</p>
  {r.decision_note&&<p className="text-sm bg-slate-50 rounded-md p-3">Review note: {r.decision_note}</p>}
  {r.status==='pending'&&(!canReview(r.attendance_date,today)?<p className="text-sm text-amber-800">Month closed — approval deadline passed.</p>:admin&&<div className="flex gap-2"><button type="button" className="ui-primary" disabled={busy} onClick={()=>{setReview({id:r.id,approve:true});setNote('');setError('')}}>Approve</button><button type="button" className="ui-secondary" disabled={busy} onClick={()=>{setReview({id:r.id,approve:false});setNote('');setError('')}}>Reject</button></div>)}
  {review?.id===r.id&&<form onSubmit={decide} className="rounded-lg border border-indigo-100 p-3 space-y-3"><h4 className="font-medium">{review.approve?'Confirm approval':'Reject request'}</h4><label className="block text-sm">Review note {review.approve?'(optional)':'(required)'}<textarea className={attendanceField+' mt-1'} value={note} onChange={e=>setNote(e.target.value)} required={!review.approve} minLength={review.approve?0:3} maxLength={1500} rows={2} disabled={busy}/></label>{error&&<p role="alert" className="text-sm text-red-700">{error}</p>}<div className="flex gap-2"><button type="submit" className="ui-primary" disabled={busy||(!review.approve&&note.trim().length<3)}>{busy?'Saving…':review.approve?'Confirm approval':'Confirm rejection'}</button><button type="button" className="ui-secondary" disabled={busy} onClick={()=>setReview(null)}>Cancel</button></div></form>}
 </article>)}</div>}
 {pages>1&&<div className="flex items-center justify-end gap-2"><button className="ui-secondary" disabled={!currentPage} onClick={()=>setPage(currentPage-1)}><ChevronLeft size={16}/> Previous</button><span className="text-sm">{currentPage+1} / {pages}</span><button className="ui-secondary" disabled={currentPage+1>=pages} onClick={()=>setPage(currentPage+1)}>Next <ChevronRight size={16}/></button></div>}</section>
}
export function TrainerCalendar({data,month,onRequest}:{data:AttendanceMonth;month:string;onRequest:(row:AttendanceDay)=>void}){
 const [selected,setSelected]=useState('')
 const today=selected&&selected.startsWith(month)?selected:data.today.startsWith(month)?data.today:data.rows[0]?.attendance_date||month+'-01'
 const selectedRows=data.rows.filter(r=>r.attendance_date===today),calendar=calendarDays(month)
 return <section className={attendancePanel+' space-y-4'}><div className="flex items-center gap-2"><CalendarDays size={19}/><h2 className="font-semibold text-lg">Monthly attendance</h2></div>
 <div className="grid grid-cols-7 gap-1.5 sm:gap-2">{['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].map(d=><div key={d} className="text-center text-xs text-slate-500 font-medium">{d}</div>)}{calendar.map((d,i)=>{if(!d)return <div key={'blank'+i}/>;const rows=data.rows.filter(r=>r.attendance_date===d),r=rows[0];return <button type="button" key={d} aria-label={showDay(d)+(r?' · '+STATUS_LABEL[r.status]:' · No assignment or record')} title={r?STATUS_LABEL[r.status]:'No assignment or record'} aria-pressed={d===today} onClick={()=>setSelected(d)} className={'min-h-12 sm:min-h-16 rounded-lg flex flex-col items-center justify-center text-sm gap-0.5 border '+(r?STATUS_COLOR[r.status]:'bg-slate-50 text-slate-400')+' '+(d===today?'border-indigo-500 ring-1 ring-indigo-500':'border-transparent')}><span className="font-semibold">{Number(d.slice(-2))}</span><span className="hidden sm:block text-[10px] leading-3 text-center">{r?STATUS_LABEL[r.status]:''}</span>{rows.some(r=>r.request_status==='pending')&&<span aria-label="Pending request" className="w-1.5 h-1.5 rounded-full bg-amber-500"/>}</button>})}</div>
 <div className="flex flex-wrap gap-2 text-xs">{(['present','late','absent','holiday','leave','regularized'] as const).map(s=><span key={s} className={'rounded px-2 py-1 '+STATUS_COLOR[s]}>{STATUS_LABEL[s]}</span>)}</div>
 <div className="border-t border-slate-100 pt-4 space-y-3"><h3 className="font-semibold">{showDay(today)}</h3>{selectedRows.length?selectedRows.map(r=><div key={r.school_id} className="space-y-3"><div className="flex flex-wrap justify-between items-center gap-2"><span className="font-medium text-sm">{r.school_name}{r.calendar_label?' · '+r.calendar_label:''}</span><DayBadge row={r}/>{r.request_status&&<RequestBadge status={r.request_status}/>}</div><div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-sm"><div className="bg-slate-50 p-3 rounded-lg"><p className="text-xs text-slate-500">Actual clock-in</p><p className="font-semibold">{showTime(r.check_in_time)}</p></div><div className="bg-slate-50 p-3 rounded-lg"><p className="text-xs text-slate-500">Actual clock-out</p><p className="font-semibold">{showTime(r.check_out_time)}</p></div><div className="bg-slate-50 p-3 rounded-lg"><p className="text-xs text-slate-500">{r.status==='regularized'?'Approved duration':'Recorded duration'}</p><p className="font-semibold">{durationLabel(r.duration_minutes)}</p></div></div>{r.status==='regularized'&&<p className="text-sm text-indigo-800">Approved times: {showTime(r.effective_in)} – {showTime(r.effective_out)} · Original: {STATUS_LABEL[r.raw_status]}</p>}{r.late_arrival&&r.raw_status!=='late'&&<p className="text-xs text-amber-700">Late arrival recorded.</p>}{r.can_request&&<button type="button" className="ui-primary" onClick={()=>onRequest(r)}><FileText size={16}/> Request regularization</button>}</div>):<p className="text-sm text-slate-500">No scheduled assignment or recorded attendance. Policy started {showDay(data.policy_start)}.</p>}</div>
 </section>
}
