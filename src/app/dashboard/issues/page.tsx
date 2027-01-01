'use client'
import {useEffect,useRef,useState,type FormEvent} from 'react'
import {validRange} from '@/lib/student-analytics'
import {validUuid} from '@/lib/robotics-sessions'
import {IssueTriage} from '@/components/issue-triage'
import {priorities,type Priority} from '@/lib/operations'
import {useStaff} from '@/components/staff-context'
import {getIssueReports,getIssueSchools,submitIssueReport,updateIssueStatus,getIssueApprovalHistory} from '@/actions/issues'
import {ISSUE_CATEGORIES, issueCategoryLabel} from '@/lib/issue-categories'
import {uploadPhotos,uploadResolutionProof,openPhoto} from '@/lib/issue-photos'
import {PROOF_ACCEPT,validateIssueFiles} from '@/lib/issue-attachment-rules'
import type {IssueStatus,IssueApprovalHistory} from '@/types/database'
import {ChevronLeft,ChevronRight,ClipboardList,RefreshCw,Paperclip,Loader2,Plus,LayoutGrid,List,ChevronDown,Clock,MapPin,UserRound} from 'lucide-react'

const steps:Partial<Record<IssueStatus,{label:string;status:IssueStatus;role:string}>>={
 reported:{label:'Inspect',status:'inspected',role:'service_provider'},
 inspected:{label:'Resolve',status:'resolved',role:'service_provider'},
 resolved:{label:'Submit for trainer review',status:'pending_teacher_approval',role:'service_provider'},
 pending_teacher_approval:{label:'Approve trainer review',status:'pending_admin_approval',role:'trainer'},
 pending_admin_approval:{label:'Final approval',status:'approved',role:'admin'},
}
const labels:Record<IssueStatus,string>={reported:'Reported',inspected:'Inspected',resolved:'Resolved',pending_teacher_approval:'Pending trainer approval',pending_admin_approval:'Pending admin approval',approved:'Approved',rejected:'Rejected'}
const field='w-full rounded-lg p-2.5 border border-slate-300 bg-white text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-100'
const button='inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed'
const message=(e:unknown)=>e instanceof Error?e.message:String(e)
const formatDate=(v:string)=>new Date(v).toLocaleDateString('en-IN',{timeZone:'Asia/Kolkata',day:'numeric',month:'short',year:'numeric'})
type IssuePage=Awaited<ReturnType<typeof getIssueReports>>
type Issue=IssuePage['reports'][number]
export default function IssuesPage(){
 const profile=useStaff(),isAdmin=profile.role==='admin',isTrainer=profile.role==='trainer'
 const [schools,setSchools]=useState<Awaited<ReturnType<typeof getIssueSchools>>>([])
 const [schoolId,setSchoolId]=useState(isTrainer?profile.school_id||'':'')
 const [status,setStatus]=useState<IssueStatus|''>('')
 const [page,setPage]=useState(0),[revision,setRevision]=useState(0)
 const [result,setResult]=useState<IssuePage|null>(null),[loading,setLoading]=useState(true),[listError,setListError]=useState(''),[schoolError,setSchoolError]=useState('')
 const [showReport,setShowReport]=useState(false),[cardView,setCardView]=useState(true),[selectedTicket,setSelectedTicket]=useState<string|null>(null)
 const [category,setCategory]=useState(''),[description,setDescription]=useState(''),[files,setFiles]=useState<File[]>([]),[busy,setBusy]=useState(false),[notice,setNotice]=useState(''),[history,setHistory]=useState<Record<string,IssueApprovalHistory[]>>({})
 const [resolving,setResolving]=useState<Issue|null>(null),[proofFiles,setProofFiles]=useState<File[]>([]),[proofError,setProofError]=useState('')
 const resolutionDialog=useRef<HTMLDialogElement>(null)
 const [scope,setScope]=useState<{from?:string;to?:string;category?:string;open?:boolean;review?:boolean;repair?:boolean;resolvedFrom?:string;resolvedTo?:string;priority?:Priority;overdue?:boolean;assignedToMe?:boolean}>({})
 const [historyTrainer,setHistoryTrainer]=useState('')
 useEffect(()=>{
  const p=new URLSearchParams(window.location.search),school=p.get('school')||'',selectedStatus=p.get('status')||'',trainer=p.get('trainer')||''
  if(validUuid(school)&&!isTrainer)setSchoolId(school)
  if(Object.hasOwn(labels,selectedStatus))setStatus(selectedStatus as IssueStatus)
  if(isAdmin&&validUuid(trainer))setHistoryTrainer(trainer)
  const from=p.get('from')||'',to=p.get('to')||'',resolvedFrom=p.get('resolvedFrom')||'',resolvedTo=p.get('resolvedTo')||'',category=p.get('category')||''
  setScope({...validRange({from,to})?{from,to}:{},...validRange({from:resolvedFrom,to:resolvedTo})?{resolvedFrom,resolvedTo}:{},...(category&&category.length<=120?{category}:{}),...(p.get('open')==='1'?{open:true}:{}),...(p.get('review')==='1'?{review:true}:{}),...(p.get('repair')==='1'?{repair:true}:{})})
 },[isAdmin,isTrainer])
 const scoped=Object.values(scope).some(Boolean)||!!historyTrainer

 useEffect(()=>{if(resolving&&!resolutionDialog.current?.open)resolutionDialog.current?.showModal()},[resolving])
 function closeResolution(){resolutionDialog.current?.close();setResolving(null);setProofFiles([]);setProofError('')}
 function selectProof(selected:File[]){
  setProofFiles(selected);setProofError('')
  if(selected.length)try{validateIssueFiles(selected,true)}catch(e){setProofError(message(e))}
 }
 async function confirmResolution(e:FormEvent){
  e.preventDefault();if(!resolving||busy)return
  setProofError('')
  try{validateIssueFiles(proofFiles,true)}catch(e){setProofError(message(e));return}
  setBusy(true);setNotice('')
  try{
   const paths=await uploadResolutionProof(resolving.school_id,resolving.id,proofFiles)
   const res=await updateIssueStatus(resolving.id,'resolved',profile.id,profile.role,'resolved',undefined,undefined,paths)
   if(!res.success)throw new Error(res.error)
   closeResolution();setNotice('Issue resolved successfully. Resolution proof attached.');setHistory({});refresh()
  }catch(e){setProofError(message(e)+' The issue was not confirmed as resolved. Refresh the issue list if necessary before retrying.')}
  finally{setBusy(false)}
 }
 useEffect(()=>{
  let current=true;setSchoolError('')
  getIssueSchools().then(data=>{
   if(!current)return
   setSchools(data)
   if(isTrainer)setSchoolId(prev=>data.some(s=>s.id===prev)?prev:data.length===1?data[0].id:'')
  }).catch(e=>{if(current)setSchoolError(message(e))})
  return()=>{current=false}
 },[isTrainer,revision])
 useEffect(()=>{
  let current=true;setLoading(true);setListError('');setResult(null)
  getIssueReports(schoolId||undefined,historyTrainer||undefined,page,status||undefined,scope).then(data=>{
   if(!current)return
   const last=Math.max(0,Math.ceil(data.count/data.pageSize)-1)
   if(page>last){setPage(last);return}
   setResult(data);setLoading(false)
  }).catch(e=>{if(current){setListError(message(e));setLoading(false)}})
  return()=>{current=false}
 },[schoolId,status,page,revision,scope,historyTrainer])
 function refresh(){setRevision(r=>r+1)}
 async function submit(e:FormEvent<HTMLFormElement>){
  e.preventDefault();if(!isTrainer||!schoolId)return
  const form=e.currentTarget;setBusy(true);setNotice('')
  try{const paths=await uploadPhotos(schoolId,files);const r=await submitIssueReport(profile.id,schoolId,category,description,paths);if(!r.success)throw new Error(r.error);setDescription('');setCategory('');setFiles([]);form.reset();setNotice('Issue reported.');setShowReport(false);setPage(0);setStatus('');refresh()}catch(e){setNotice('Error: '+message(e))}finally{setBusy(false)}
 }
 async function transition(r:Issue,next:IssueStatus){
  if(busy)return
  if(next==='resolved'){setResolving(r);setProofFiles([]);setProofError('');return}
  let rejection:string|undefined
  if(next==='rejected'){const reason=window.prompt('Rejection reason (required)');if(!reason?.trim())return;rejection=reason.trim()}
  setBusy(true);setNotice('')
  try{const res=await updateIssueStatus(r.id,next,profile.id,profile.role,next,undefined,rejection);if(!res.success)throw new Error(res.error);setNotice('Issue status updated.');setHistory({});refresh()}catch(e){setNotice('Error: '+message(e))}finally{setBusy(false)}
 }
 async function viewHistory(id:string){try{const r=await getIssueApprovalHistory(id);if(r.error)throw new Error(r.error.message);setHistory(h=>({...h,[id]:r.data||[]}))}catch(e){setNotice('Error: '+message(e))}}
 async function photo(path:string){try{const url=await openPhoto(path);const link=document.createElement('a');link.href=url;link.target='_blank';link.rel='noopener noreferrer';link.click()}catch(e){setNotice('Error: '+message(e))}}
 const count=result?.count??0,pages=Math.max(1,Math.ceil(count/(result?.pageSize??25)))
 return <div className="space-y-5">
  <header className="flex flex-wrap justify-between items-center gap-3"><div><h1>Service desk</h1><p className="text-sm text-slate-500 mt-1">Issue reports</p></div><div className="flex gap-2 flex-wrap"><button type="button" className={button} onClick={refresh} disabled={busy}><RefreshCw size={15}/> Refresh</button>{isTrainer&&<button type="button" className="ui-primary" aria-expanded={showReport} disabled={busy} onClick={()=>setShowReport(v=>!v)}><Plus size={16}/> Report issue</button>}</div></header>
  {(notice||schoolError)&&<p role="status" className="rounded-lg p-3 bg-slate-100">{notice||schoolError}</p>}
  <div className="enterprise-panel bg-white rounded-xl border border-slate-200 p-4 sm:p-5">
   <div className="flex flex-wrap gap-2 pb-4 border-b border-slate-100 mb-4" aria-label="Ticket queues">{[{label:'All tickets',key:'all'},{label:'Open',key:'open'},{label:'Awaiting repair',key:'repair'},{label:'Awaiting review',key:'review'},{label:'Overdue',key:'overdue'}].map(q=>{const active=q.key==='all'?!status&&!scope.open&&!scope.repair&&!scope.review&&!scope.overdue:!!scope[q.key as 'open'|'repair'|'review'|'overdue'];return <button key={q.key} type="button" aria-pressed={active} className="queue-tab" onClick={()=>{setStatus('');setScope(s=>({...s,open:q.key==='open'||undefined,repair:q.key==='repair'||undefined,review:q.key==='review'||undefined,overdue:q.key==='overdue'||undefined}));setPage(0);setSelectedTicket(null)}}>{q.label}</button>})}</div>
   <div className="grid sm:grid-cols-3 gap-3">
    <label className="block text-sm font-medium text-slate-700">School<select className={field+' mt-1'} disabled={busy} value={schoolId} onChange={e=>{setSchoolId(e.target.value);setPage(0)}}><option value="">{isAdmin?'All schools':isTrainer?'All accessible schools':'All active schools'}</option>{schools.map(s=><option key={s.id} value={s.id}>{s.name}{s.code?' ('+s.code+')':''}{s.deleted_at?' · Archived':!s.is_active?' · Inactive':''}</option>)}</select></label>
    <label className="block text-sm font-medium text-slate-700">Priority<select className={field+' mt-1'} value={scope.priority||''} onChange={e=>{setScope(s=>({...s,priority:(e.target.value||undefined) as Priority|undefined}));setPage(0)}}><option value="">All priorities</option>{priorities.map(p=><option key={p} value={p}>{p[0].toUpperCase()+p.slice(1)}</option>)}</select></label>
    <label className="block text-sm font-medium text-slate-700">Status<select className={field+' mt-1'} disabled={busy} value={status} onChange={e=>{setStatus(e.target.value as IssueStatus|'');setPage(0)}}><option value="">All statuses</option>{Object.entries(labels).map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></label>
   </div>
   <div className="mt-3 flex items-center flex-wrap gap-4 text-sm"><label className="flex gap-2 items-center"><input type="checkbox" checked={!!scope.overdue} onChange={e=>{setScope(s=>({...s,overdue:e.target.checked}));setPage(0)}}/> Overdue repair</label>{profile.role==='service_provider'&&<label className="flex gap-2 items-center"><input type="checkbox" checked={!!scope.assignedToMe} onChange={e=>{setScope(s=>({...s,assignedToMe:e.target.checked}));setPage(0)}}/> Assigned to me</label>}</div>
   {scoped&&<div className="mt-3 flex flex-wrap gap-2 text-xs text-slate-600">{[scope.category&&issueCategoryLabel(scope.category),scope.open&&'Open issues',scope.review&&'Awaiting review',scope.repair&&'Awaiting repair',scope.from&&('Reported: '+scope.from+' – '+scope.to),scope.resolvedFrom&&('Resolved: '+scope.resolvedFrom+' – '+scope.resolvedTo),historyTrainer&&'Selected trainer'].filter(Boolean).map((label,i)=><span key={i} className="rounded-md bg-slate-100 px-2 py-1">{label}</span>)}</div>}
   {(schoolId||status||scoped)&&<button type="button" className="text-sm font-medium text-indigo-600 hover:underline mt-3" onClick={()=>{setSchoolId(isTrainer?profile.school_id||'':'');setStatus('');setScope({});setHistoryTrainer('');setPage(0)}} disabled={busy}>Clear filters</button>}
  </div>
  {isTrainer&&<form hidden={!showReport} onSubmit={submit} className="bg-white border rounded-xl p-5 space-y-3"><h2 className="font-semibold text-lg">New issue</h2><label className="block">Category<select required className={field} value={category} onChange={e=>setCategory(e.target.value)}><option value="">Choose category</option>{ISSUE_CATEGORIES.map(c=><option key={c.value} value={c.value}>{c.label}</option>)}</select></label><label className="block">Description<textarea required className={field} value={description} onChange={e=>setDescription(e.target.value)} rows={3}/></label><label className="block">Before photos<input type="file" accept="image/jpeg,image/png,image/webp" multiple onChange={e=>setFiles(Array.from(e.target.files||[]))} className="block mt-1"/></label><div className="flex gap-2"><button disabled={busy||!schoolId} className="ui-primary">Submit report</button><button type="button" disabled={busy} className="ui-secondary" onClick={()=>setShowReport(false)}>Close</button></div>{!schoolId&&<p className="text-xs text-slate-500">Choose a school first.</p>}</form>}
  <section className="space-y-3" aria-labelledby="issues-heading">
   <div className="flex items-center justify-between gap-3 flex-wrap"><div className="flex items-center gap-2"><h2 id="issues-heading" className="font-semibold text-lg">Reported issues</h2>{result&&<span className="ticket-count">{count.toLocaleString('en-IN')}</span>}</div><div className="flex gap-1 rounded-lg border bg-white p-1"><button className="queue-tab" type="button" aria-label="Card view" aria-pressed={cardView} onClick={()=>{setCardView(true);setSelectedTicket(null)}}><LayoutGrid size={16}/></button><button type="button" className="queue-tab" aria-label="List view" aria-pressed={!cardView} onClick={()=>setCardView(false)}><List size={16}/></button></div></div>
   {listError?<div role="alert" className="p-5 rounded-xl bg-red-50 text-red-700 text-sm">{listError} <button className="underline ml-2" onClick={refresh}>Retry</button></div>:loading?<p role="status" className="rounded-xl border bg-white p-8 text-center text-slate-500">Loading issue reports…</p>:!result?.reports.length?<div className="rounded-xl border bg-white p-10 text-center"><ClipboardList className="mx-auto mb-3 text-slate-400" size={32}/><h3 className="font-semibold text-slate-700">{schoolId||status?'No matching issues':'No issues reported yet'}</h3></div>:<div className={cardView?"ticket-grid":"space-y-3"}>{result.reports.map(r=>{
    const step=steps[r.status],permitted=step&&(profile.role===step.role||isAdmin)
    const expanded=!cardView||selectedTicket===r.id
    return <article key={r.id} className={'ticket-card bg-white border rounded-xl p-4 space-y-3 '+(expanded&&cardView?'ticket-expanded':'')}>
     <div className="flex items-center justify-between gap-2"><span className={'ticket-priority priority-'+(r.priority||'normal')}>{r.priority||'normal'}</span><span title={r.id} className="text-xs text-slate-500 font-mono">#{r.id.slice(0,8).toUpperCase()}</span></div>
     <div><p className="text-base font-semibold">{issueCategoryLabel(r.category)}</p><p className={expanded?'hidden':'ticket-description'}>{r.description}</p></div>
     <div className="ticket-meta"><MapPin size={14}/><span>{r.school?.name||'School unavailable'}{r.school?.deleted_at?' · Archived':r.school&&!r.school.is_active?' · Inactive':''}</span></div>
     <div className="ticket-meta"><Clock size={14}/><span>{formatDate(r.created_at)}{r.due_on?' · Due '+r.due_on:''}</span></div>
     {r.trainer&&<div className="ticket-meta"><UserRound size={14}/><span>{r.trainer.full_name}</span></div>}
     <div className="flex gap-2 items-center justify-between flex-wrap border-t border-slate-100 pt-3"><span className={'ticket-state state-'+r.status}>{labels[r.status]}</span>{cardView&&<button type="button" aria-expanded={expanded} onClick={()=>setSelectedTicket(expanded?null:r.id)} className="text-indigo-700 text-sm font-semibold flex items-center gap-1">{expanded?'Close details':'View ticket'}<ChevronDown size={16} className={expanded?'rotate-180':''}/></button>}</div>
     <div hidden={!expanded} className="space-y-3">
     <IssueTriage issue={r} admin={isAdmin} actorId={profile.id} provider={profile.role==='service_provider'} refresh={refresh}/>
     <p className="whitespace-pre-wrap break-words">{r.description}</p>{r.rejection_reason&&<p className="text-sm text-red-600">Rejection: {r.rejection_reason}</p>}
     <div className="flex flex-wrap gap-2">{(r.before_photo_urls||[]).filter(p=>!p.startsWith('blob:')).map((p,i)=><button key={p} onClick={()=>photo(p)} className="ui-secondary"><Paperclip size={14}/> Before {i+1}</button>)}{(r.after_photo_urls||[]).map((p,i)=><button key={p} onClick={()=>photo(p)} className="ui-secondary"><Paperclip size={14}/> Proof {i+1}{p.toLowerCase().endsWith('.pdf')?' (PDF)':' (photo)'}</button>)}</div>
     {permitted&&<div className="space-y-2"><div className="flex flex-wrap gap-2"><button disabled={busy} className="bg-indigo-600 text-white px-4 py-2 rounded-lg disabled:opacity-50" onClick={()=>transition(r,step.status)}>{step.label}</button><button disabled={busy} className="border border-red-200 text-red-700 px-4 py-2 rounded-lg" onClick={()=>transition(r,'rejected')}>Reject</button></div></div>}
     <button className="text-sm text-slate-600 underline" onClick={()=>viewHistory(r.id)}>View approval history</button>{history[r.id]&&<ul className="text-sm text-slate-600">{history[r.id].length?history[r.id].map(h=><li key={h.id}>{h.action.replaceAll('_',' ')} · {h.actor_role.replaceAll('_',' ')} · {new Date(h.created_at).toLocaleString('en-IN',{timeZone:'Asia/Kolkata'})}</li>):<li>No recorded transitions.</li>}</ul>}
     </div>
    </article>
   })}</div>}
   {result&&count>0&&<div className="flex items-center justify-between gap-3 flex-wrap text-sm text-slate-500"><span>Showing {page*result.pageSize+1}–{Math.min(count,(page+1)*result.pageSize)} of {count}</span><div className="flex gap-2 items-center"><button className={button} disabled={busy||page===0} onClick={()=>setPage(p=>p-1)}><ChevronLeft size={16}/> Previous</button><span>Page {page+1} of {pages}</span><button className={button} disabled={busy||page+1>=pages} onClick={()=>setPage(p=>p+1)}>Next <ChevronRight size={16}/></button></div></div>}
  </section>
  {resolving&&<dialog ref={resolutionDialog} onCancel={e=>{e.preventDefault();if(!busy)closeResolution()}} aria-labelledby="resolution-title" className="fixed m-auto w-[calc(100%-2rem)] max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-xl backdrop:bg-slate-900/50">
    <form onSubmit={confirmResolution} className="space-y-4">
      <div className="flex gap-3 items-start"><div className="rounded-lg bg-indigo-50 text-indigo-600 p-2.5"><Paperclip size={22}/></div><div><h2 id="resolution-title" className="text-xl font-semibold text-slate-900">Attach resolution proof</h2><p className="text-sm text-slate-500 mt-1">{issueCategoryLabel(resolving.category)} · {resolving.school?.name||'School'}</p></div></div>
      <label className="block text-sm font-medium text-slate-800">Resolution proof <span className="text-red-600">*</span><input disabled={busy} type="file" multiple accept={PROOF_ACCEPT} className={field+' mt-2 file:mr-3 file:rounded-md file:border-0 file:bg-indigo-50 file:px-3 file:py-2 file:text-indigo-700'} onChange={e=>selectProof(Array.from(e.target.files||[]))}/></label>
      <p className="text-xs text-slate-500">JPG, PNG, WebP, PDF · 1–5 files · Up to 5 MB each</p>
      {proofFiles.length>0&&<ul className="rounded-lg border border-slate-200 divide-y divide-slate-100">{proofFiles.map((f,i)=><li key={i} className="p-2.5 flex justify-between gap-3 text-sm"><span className="min-w-0 break-all">{f.name}</span><span className="text-xs shrink-0 text-slate-500">{Math.max(1,Math.ceil(f.size/1024))} KB</span></li>)}</ul>}
      {proofError&&<p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">{proofError}</p>}
      <div className="flex flex-wrap justify-end gap-2 pt-3 border-t"><button type="button" disabled={busy} className={button} onClick={closeResolution}>Cancel</button><button type="submit" disabled={busy||proofFiles.length===0} className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 text-white font-medium px-4 py-2 disabled:opacity-50">{busy?<><Loader2 size={16} className="animate-spin"/> Uploading proof…</>:'Confirm resolution'}</button></div>
    </form>
  </dialog>}
 </div>
}
