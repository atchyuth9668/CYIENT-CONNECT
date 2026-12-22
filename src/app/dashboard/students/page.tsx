'use client'
import {useEffect,useRef,useState,type FormEvent} from 'react'
import Link from 'next/link'
import {BarChart3,Plus,Clock,CheckCircle2,CalendarDays,ChevronLeft,ChevronRight} from 'lucide-react'
import {useStaff} from '@/components/staff-context'
import {getAdminAttendanceOptions} from '@/actions/admin-attendance'
import {getClasses} from '@/actions/management'
import {getSessionSchools,beginRoboticsSession,cancelRoboticsSessionStart,getSessionRoster,getRoboticsSessions,getRoboticsSessionDetail,saveRoboticsSession} from '@/actions/robotics-sessions'
import {completeMarks,formatSessionStart,statuses,validUuid,type SessionRow,type SessionStudent,type SessionStatus,type SessionSchool} from '@/lib/robotics-sessions'
import {istToday,validRange} from '@/lib/student-analytics'
const field='w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm'
const panel='bg-white border border-slate-200 rounded-xl p-4 sm:p-6'
const errorMessage=(e:unknown)=>e instanceof Error?e.message:'Something went wrong. Please retry.'
const formatDate=(date:string)=>new Date(date+'T00:00:00Z').toLocaleDateString('en-IN',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'})
type Draft={id:string;date:string;startedAt:string|null;duration:string;topic:string;remarks:string;editing:boolean;expectedUpdatedAt:string|null}
type Detail=Awaited<ReturnType<typeof getRoboticsSessionDetail>>


export default function StudentAttendancePage(){
 const profile=useStaff()
 const [schools,setSchools]=useState<SessionSchool[]>([]),[schoolId,setSchoolId]=useState(profile.role==='trainer'?profile.school_id||'':'')
 const [schoolLoading,setSchoolLoading]=useState(true),[schoolError,setSchoolError]=useState(''),[schoolRevision,setSchoolRevision]=useState(0)
 const [starting,setStarting]=useState(false),[pendingStartId,setPendingStartId]=useState('')
 const startStorageKey='cyient-session-start:'+profile.id+':'+schoolId
 const selectedSchool=schools.find(s=>s.id===schoolId)
 const canList=profile.role==='admin'||profile.role==='trainer'&&!!selectedSchool
 const [classes,setClasses]=useState<{id:string;name:string}[]>([])
 const [classId,setClassId]=useState(''),[dateFilter,setDateFilter]=useState(''),[page,setPage]=useState(0),[revision,setRevision]=useState(0)
 const [result,setResult]=useState<Awaited<ReturnType<typeof getRoboticsSessions>>|null>(null),[listError,setListError]=useState(''),[listLoading,setListLoading]=useState(false)
 const [draft,setDraft]=useState<Draft|null>(null),[roster,setRoster]=useState<SessionStudent[]>([]),[marks,setMarks]=useState<Record<string,SessionStatus>>({})
 const [rosterLoading,setRosterLoading]=useState(false),[rosterError,setRosterError]=useState(''),[rosterRevision,setRosterRevision]=useState(0)
 const [detail,setDetail]=useState<Detail|null>(null),[detailLoading,setDetailLoading]=useState(false)
 const [saving,setSaving]=useState(false),[notice,setNotice]=useState(''),[error,setError]=useState('')
 const formRef=useRef<HTMLFormElement>(null)
 const detailRef=useRef<HTMLDivElement>(null)
 const requestRef=useRef(0)
 const startBusyRef=useRef(false)
 const schoolChoiceInitialized=useRef(false)
 const initialFilters=useRef<{school:string;classId:string}>({school:'',classId:''})
 const [toDate,setToDate]=useState(''),[historyTrainer,setHistoryTrainer]=useState('')
 const [trainerOptions,setTrainerOptions]=useState<{id:string;full_name:string}[]>([])
 useEffect(()=>{
   const params=new URLSearchParams(window.location.search)
   const requestedSchool=params.get('school')||'',requestedClass=params.get('class')||'',requestedTrainer=params.get('trainer')||''
   const from=params.get('from')||'',to=params.get('to')||''
   initialFilters.current={school:validUuid(requestedSchool)?requestedSchool:'',classId:validUuid(requestedClass)?requestedClass:''}
   if(from&&to&&validRange({from,to})){setDateFilter(from);setToDate(to)}
   if(profile.role==='trainer'&&requestedTrainer===profile.id)setHistoryTrainer(profile.id)
   if(profile.role==='admin'){
    if(validUuid(requestedTrainer))setHistoryTrainer(requestedTrainer)
    let live=true;getAdminAttendanceOptions().then(r=>{if(live)setTrainerOptions(r.trainers.filter(t=>t.role==='trainer'))}).catch(e=>{if(live)setError(errorMessage(e))})
    return()=>{live=false}
   }
 },[profile.role])

 useEffect(()=>{
   if(profile.role==='service_provider')return
   let live=true;setSchoolLoading(true);setSchoolError('')
   getSessionSchools().then(r=>{
     if(!live)return
     if(!r.success)throw new Error(r.error)
     const firstLoad=!schoolChoiceInitialized.current
     schoolChoiceInitialized.current=true
     setSchools(r.schools)
     setSchoolId(prev=>profile.role==='trainer'?(r.schools[0]?.id||''):firstLoad&&r.schools.some(s=>s.id===initialFilters.current.school)?initialFilters.current.school:r.schools.some(s=>s.id===prev)?prev:firstLoad&&r.schools.length===1?r.schools[0].id:'')
   }).catch(e=>{if(live)setSchoolError(errorMessage(e))}).finally(()=>{if(live)setSchoolLoading(false)})
   return()=>{live=false}
 },[profile.role,profile.school_id,schoolRevision])
 useEffect(()=>{
   if(profile.role!=='trainer'||!schoolId)return
   try{setPendingStartId(sessionStorage.getItem(startStorageKey)||'')}catch{setPendingStartId('')}
 },[startStorageKey,profile.role])
 function rememberStart(id:string){
   setPendingStartId(id)
   try{if(id)sessionStorage.setItem(startStorageKey,id);else sessionStorage.removeItem(startStorageKey)}catch{/* start is also saved on server */}
 }
 useEffect(()=>{let live=true;setClasses([]);setClassId('');setPage(0);setDetail(null);setDraft(null);if(schoolId)getClasses(schoolId).then(({data,error})=>{if(!live)return;if(error)throw new Error(error.message);setClasses(data||[]);if(data?.some(c=>c.id===initialFilters.current.classId)){setClassId(initialFilters.current.classId);initialFilters.current.classId=''}}).catch(e=>{if(live)setError(errorMessage(e))});return()=>{live=false}},[schoolId])
 useEffect(()=>{let live=true;setResult(null);setListError('');setListLoading(canList);if(canList)getRoboticsSessions(schoolId,classId,page,undefined,{from:dateFilter||undefined,to:toDate||undefined,trainerId:historyTrainer||undefined}).then(r=>{if(live)setResult(r)}).catch(e=>{if(live)setListError(errorMessage(e))}).finally(()=>{if(live)setListLoading(false)});return()=>{live=false}},[schoolId,classId,dateFilter,toDate,historyTrainer,page,revision,canList])
 const creating=!!draft&&!draft.editing
 useEffect(()=>{let live=true;if(!creating)return;setRoster([]);setMarks({});setRosterError('');setRosterLoading(!!schoolId&&!!classId);if(schoolId&&classId)getSessionRoster(schoolId,classId).then(r=>{if(live)setRoster(r)}).catch(e=>{if(live)setRosterError(errorMessage(e))}).finally(()=>{if(live)setRosterLoading(false)});return()=>{live=false}},[creating,schoolId,classId,rosterRevision])
 useEffect(()=>{if(draft)formRef.current?.scrollIntoView({block:'nearest'})},[draft?.id])
 useEffect(()=>{if(detail)detailRef.current?.scrollIntoView({block:'nearest'})},[detail?.session.id])
 async function openNew(){
   if(startBusyRef.current||!selectedSchool)return
   startBusyRef.current=true;setStarting(true);setError('');setNotice('');setDetail(null)
   const id=pendingStartId||crypto.randomUUID()
   rememberStart(id)
   try{
     const r=await beginRoboticsSession(schoolId,id)
     if(!r.success){if(r.error.includes('already saved')){rememberStart('');setRevision(v=>v+1)}throw new Error(r.error)}
     setRoster([]);setMarks({})
     setDraft({id:r.id,date:r.date,startedAt:r.startedAt,duration:'',topic:'',remarks:'',editing:false,expectedUpdatedAt:null})
   }catch(e){setError(errorMessage(e))}finally{startBusyRef.current=false;setStarting(false)}
 }
 async function cancel(){
   if(!draft||saving)return
   if(!draft.editing){
     setSaving(true);setError('')
     try{const r=await cancelRoboticsSessionStart(schoolId,draft.id);if(!r.success)throw new Error(r.error);rememberStart('')}
     catch(e){setError(errorMessage(e));return}finally{setSaving(false)}
   }
   setDraft(null);setRoster([]);setMarks({});setRosterError('');setError('')
 }
 async function openDetail(s:SessionRow,edit=false){
   const request=++requestRef.current;setError('');setNotice('');setDetailLoading(true);setDetail(null)
   try{
     const data=await getRoboticsSessionDetail(s.school_id,s.id)
     if(request!==requestRef.current)return
     if(edit){
       setClassId(s.class_id);setPage(0);setRoster(data.roster);setMarks(Object.fromEntries(data.roster.flatMap(r=>r.status?[[r.student_id,r.status]]:[])))
       setRosterLoading(false);setRosterError('')
       setDraft({id:s.id,date:data.session.session_date,startedAt:data.session.started_at,duration:String(data.session.duration_minutes),topic:data.session.topic,remarks:data.session.remarks,editing:true,expectedUpdatedAt:data.session.updated_at})
     }else setDetail(data)
   }catch(e){if(request===requestRef.current)setError(errorMessage(e))}finally{if(request===requestRef.current)setDetailLoading(false)}
 }
 async function save(e:FormEvent){
   e.preventDefault();if(!draft||!completeMarks(roster,marks)||saving)return;setSaving(true);setError('');setNotice('')
   try{
     const res=await saveRoboticsSession({id:draft.id,schoolId,classId,date:draft.date,duration:Number(draft.duration),topic:draft.topic,remarks:draft.remarks,
       marks:roster.map(s=>({student_id:s.student_id,status:marks[s.student_id]})),editing:draft.editing,expectedUpdatedAt:draft.expectedUpdatedAt})
     if(!res.success)throw new Error(res.error)
     setNotice(res.alreadySaved?'This session was already saved. View it in session history.':draft.editing?'Session corrected successfully.':'Robotics session and attendance saved successfully.')
     if(!draft.editing)rememberStart('')
     setDraft(null);setRoster([]);setMarks({});setPage(0);setDateFilter('');setToDate('');setRevision(r=>r+1)
   }catch(e){setError(errorMessage(e))}finally{setSaving(false)}
 }
 const count=roster.filter(s=>marks[s.student_id]).length
 const locked=saving||detailLoading||starting
 if(profile.role==='service_provider')return <p role="alert">Attendance access requires a trainer or administrator.</p>
 return <div className="space-y-5">
   <header className="flex flex-wrap justify-between items-center gap-3"><h1>Robotics sessions</h1><div className="flex flex-wrap gap-2"><Link href="/dashboard/students/legacy" className="ui-secondary">Daily attendance history</Link>{profile.role==='admin'?<Link className="ui-primary" href={'/dashboard/roster/analytics'+(schoolId?'?school='+encodeURIComponent(schoolId):'')}><BarChart3 size={16}/> Session analytics</Link>:!draft&&<button type="button" className="ui-primary" onClick={()=>void openNew()} disabled={!selectedSchool||schoolLoading||locked}><Plus size={17}/> {starting?'Starting…':pendingStartId?'Resume session':'Start session'}</button>}</div></header>
   {notice&&<p role="status" className="bg-emerald-50 text-emerald-800 rounded-lg p-4 flex gap-2 items-center"><CheckCircle2 size={18}/>{notice}</p>}
   {error&&<p role="alert" className="bg-red-50 text-red-800 rounded-lg p-4">{error}</p>}{schoolError&&<div role="alert" className="bg-red-50 text-red-800 rounded-lg p-4">{schoolError} <button className="underline font-medium" onClick={()=>setSchoolRevision(v=>v+1)}>Retry</button></div>}
   <section className={panel}><div className="grid sm:grid-cols-2 xl:grid-cols-5 gap-4">
   <label className="text-sm font-medium">School<select className={field+' mt-1'} value={schoolId} disabled={locked||!!draft||schoolLoading||profile.role==='trainer'} onChange={e=>{initialFilters.current.classId='';setSchoolId(e.target.value);setClassId('');setPage(0);setDetail(null)}}><option value="">{schoolLoading?'Loading schools…':profile.role==='admin'?'All schools':'No assigned active school'}</option>{schools.map(s=><option key={s.id} value={s.id}>{s.name}{s.code?' ('+s.code+')':''}{s.deleted_at?' · Archived':!s.is_active?' · Inactive':''}</option>)}</select></label>
   <label className="text-sm font-medium">Class<select className={field+' mt-1'} value={classId} disabled={locked||!schoolId||!!draft} onChange={e=>{setClassId(e.target.value);setPage(0);setDetail(null)}}><option value="">{draft?'Select class':'All classes'}</option>{classes.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
   <label className="text-sm font-medium">From date<input aria-label="History from date" type="date" className={field+' mt-1'} value={dateFilter} max={toDate||undefined} disabled={locked} onChange={e=>{setDateFilter(e.target.value);setPage(0);setDetail(null)}}/></label>
   <label className="text-sm font-medium">To date<input aria-label="History to date" type="date" className={field+' mt-1'} value={toDate} min={dateFilter||undefined} disabled={locked} onChange={e=>{setToDate(e.target.value);setPage(0);setDetail(null)}}/></label>
   {profile.role==='admin'&&<label className="text-sm font-medium">Trainer<select className={field+' mt-1'} value={historyTrainer} disabled={locked} onChange={e=>{setHistoryTrainer(e.target.value);setPage(0);setDetail(null)}}><option value="">All trainers</option>{trainerOptions.map(t=><option key={t.id} value={t.id}>{t.full_name}</option>)}</select></label>}{profile.role==='trainer'&&<label className="text-sm font-medium">Sessions<select className={field+' mt-1'} value={historyTrainer} disabled={locked} onChange={e=>{setHistoryTrainer(e.target.value);setPage(0);setDetail(null)}}><option value="">All school sessions</option><option value={profile.id}>My sessions</option></select></label>}
   </div>{profile.role==='admin'&&!schoolLoading&&!schools.length&&!schoolError&&<p className="mt-3 text-sm text-slate-500">No schools are available.</p>}{profile.role==='trainer'&&!schoolLoading&&!selectedSchool&&!schoolError&&<p className="mt-3 text-sm text-slate-500">No active school is assigned. Contact your administrator.</p>}</section>
   {draft&&<form ref={formRef} className={panel+' space-y-5 scroll-mt-24'} onSubmit={save}>
     <div className="flex items-center justify-between gap-3"><h2 className="text-lg font-semibold">{draft.editing?'Correct session':'Session in progress'}</h2><button type="button" className="ui-secondary" disabled={saving} onClick={()=>void cancel()}>Cancel</button></div>
     <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
       <label className="text-sm font-medium">Class<select required value={classId} disabled={saving||draft.editing} className={field+' mt-1'} onChange={e=>{setClassId(e.target.value);setPage(0);setRoster([]);setMarks({})}}><option value="">Select class</option>{classes.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
       <label className="text-sm font-medium">Session date<input type="date" required max={istToday()} value={draft.date} readOnly={!!draft.startedAt} disabled={saving} className={field+' mt-1'} onChange={e=>setDraft(d=>d&&({...d,date:e.target.value}))}/></label>
       <label className="text-sm font-medium">Start time (IST)<input readOnly value={formatSessionStart(draft.startedAt)} className={field+' mt-1 bg-slate-50'}/></label>
       <label className="text-sm font-medium">Duration (minutes)<input type="number" required min={1} max={1440} step={1} placeholder="e.g. 45" value={draft.duration} disabled={saving} className={field+' mt-1'} onChange={e=>setDraft(d=>d&&({...d,duration:e.target.value}))}/></label>
       <label className="sm:col-span-2 lg:col-span-3 text-sm font-medium">Topic / activity<input required maxLength={250} placeholder="e.g. Arduino LED blink activity" value={draft.topic} disabled={saving} className={field+' mt-1'} onChange={e=>setDraft(d=>d&&({...d,topic:e.target.value}))}/></label>
       <label className="sm:col-span-2 lg:col-span-3 text-sm font-medium">Remarks (optional)<textarea rows={2} maxLength={2000} value={draft.remarks} disabled={saving} className={field+' mt-1'} onChange={e=>setDraft(d=>d&&({...d,remarks:e.target.value}))}/></label>
     </div>
     <div className="pt-4 border-t border-slate-100">
       <div className="flex flex-wrap justify-between items-center gap-3 mb-3"><div><h3 className="font-semibold">Student attendance</h3><p className="text-sm text-slate-500">{count} of {roster.length} marked</p></div><button type="button" className="ui-secondary" disabled={!roster.length||rosterLoading||saving} onClick={()=>setMarks(Object.fromEntries(roster.map(s=>[s.student_id,'present'])))}>Mark all present</button>{!draft.editing&&classId&&<button type="button" className="ui-secondary" disabled={rosterLoading||saving} onClick={()=>{if(!count||window.confirm('Reloading clears the attendance marks currently entered. Continue?'))setRosterRevision(r=>r+1)}}>Reload roster</button>}</div>
       {rosterError?<p role="alert" className="text-red-700 text-sm">{rosterError} <button type="button" className="underline" onClick={()=>setRosterRevision(r=>r+1)}>Retry</button></p>:rosterLoading?<p role="status">Loading student roster…</p>:!classId?<p className="text-sm text-slate-500">Choose a class to load students.</p>:!roster.length?<p className="text-sm text-slate-500">No active students. <Link href="/dashboard/roster" className="text-indigo-600">Manage roster</Link></p>:<div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead className="bg-slate-50 text-slate-600"><tr>{['Roll no.','Student','Attendance'].map(h=><th className="p-3" key={h}>{h}</th>)}</tr></thead>
       <tbody className="divide-y divide-slate-100">{roster.map(s=><tr key={s.student_id}><td className="p-3">{s.roll_number||'—'}</td><td className="p-3 font-medium">{s.student_name}</td><td className="p-3"><div className="flex flex-wrap gap-1.5">{statuses.map(status=><button type="button" aria-pressed={marks[s.student_id]===status} disabled={saving} key={status} onClick={()=>setMarks(m=>({...m,[s.student_id]:status}))} className={'capitalize border rounded-lg px-3 py-1.5 text-sm '+(marks[s.student_id]===status?(status==='present'?'bg-emerald-50 border-emerald-500 text-emerald-800':status==='late'?'bg-amber-50 border-amber-500 text-amber-800':'bg-red-50 border-red-400 text-red-800'):'bg-white border-slate-200')}>{status}</button>)}</div></td></tr>)}</tbody></table></div>}
       {roster.length>0&&<p className="mt-3 text-sm text-slate-600">{Object.values(marks).filter(s=>s==='present').length} present · {Object.values(marks).filter(s=>s==='late').length} late · {Object.values(marks).filter(s=>s==='absent').length} absent</p>}
     </div>
     <div className="flex flex-wrap justify-end items-center gap-3 border-t pt-4">{roster.length>0&&!completeMarks(roster,marks)&&<p className="text-sm text-slate-600">{roster.length-count} students remaining</p>}<button className="ui-primary" disabled={saving||rosterLoading||!classId||!completeMarks(roster,marks)} type="submit">{saving?'Saving session…':draft.editing?'Save correction':'Complete session & save attendance'}</button></div>
   </form>}
   {detailLoading&&<p role="status" className="text-slate-500">Loading session…</p>}
   {detail&&<section className={panel+' scroll-mt-24'} ref={detailRef}><div className="flex justify-between items-start gap-3"><div><h2 className="text-lg font-semibold">{detail.session.topic}</h2><p className="text-sm text-slate-500">{detail.session.school_name||schools.find(s=>s.id===detail.session.school_id)?.name||'School unavailable'} · {detail.session.class_name} · {formatDate(detail.session.session_date)} · Start: {formatSessionStart(detail.session.started_at)} (IST) · {detail.session.duration_minutes} min · {detail.session.trainer_name}</p></div><button className="ui-secondary" onClick={()=>setDetail(null)}>Close</button></div>
   {detail.session.remarks&&<p className="mt-3 text-sm whitespace-pre-wrap">{detail.session.remarks}</p>}<div className="overflow-x-auto mt-4"><table className="w-full text-sm text-left"><thead className="bg-slate-50"><tr>{['Roll no.','Student','Status'].map(h=><th className="p-3" scope="col" key={h}>{h}</th>)}</tr></thead><tbody className="divide-y divide-slate-100">{detail.roster.map(s=><tr key={s.student_id}><td className="p-3">{s.roll_number||'—'}</td><td className="p-3 font-medium">{s.student_name}</td><td className="p-3 capitalize">{s.status}</td></tr>)}</tbody></table></div></section>}
   <section className={panel}><div className="flex items-center justify-between gap-3 mb-4"><h2 className="font-semibold text-lg">Session history</h2><button type="button" className="ui-secondary" onClick={()=>setRevision(r=>r+1)} disabled={listLoading}>Refresh</button></div>
   {listError?<p role="alert" className="text-red-700">{listError}</p>:listLoading?<p role="status" className="text-slate-500">Loading sessions…</p>:!canList?<p className="text-slate-500">No assigned active school.</p>:!result?.rows.length?<p className="text-slate-500 py-6">No completed sessions for this selection.</p>:<>
     <div className="overflow-x-auto"><table className="w-full text-sm text-left min-w-[1050px]"><thead className="bg-slate-50 text-slate-600"><tr>{['School','Date','Start time (IST)','Class / topic','Trainer','Duration','Attended / roster','Actions'].map(h=><th className="p-3" key={h}>{h}</th>)}</tr></thead><tbody className="divide-y divide-slate-100">{result.rows.map(s=><tr key={s.id}><td className="p-3 font-medium">{s.school_name||schools.find(x=>x.id===s.school_id)?.name||'School unavailable'}{s.school_code&&<p className="text-xs text-slate-500">{s.school_code}</p>}</td><td className="p-3 whitespace-nowrap"><span className="flex gap-1.5 items-center"><CalendarDays size={15}/>{formatDate(s.session_date)}</span></td><td className="p-3 whitespace-nowrap tabular-nums">{formatSessionStart(s.started_at)}</td><td className="p-3"><div className="font-semibold">{s.class_name}</div><div className="text-slate-500 max-w-xs break-words">{s.topic}</div></td><td className="p-3">{s.trainer_name}</td><td className="p-3"><span className="flex gap-1.5 items-center"><Clock size={15}/>{s.duration_minutes} min</span></td><td className="p-3">{s.present_count+s.late_count} / {s.present_count+s.late_count+s.absent_count}</td><td className="p-3"><div className="flex flex-wrap gap-3"><button type="button" disabled={locked||!!draft} className="text-indigo-600 font-medium disabled:opacity-40" onClick={()=>void openDetail(s)}>View</button>{profile.role==='trainer'&&s.trainer_id===profile.id&&classes.some(c=>c.id===s.class_id)&&<button disabled={locked||!!draft} className="text-indigo-600 font-medium disabled:opacity-40" type="button" onClick={()=>void openDetail(s,true)}>Correct</button>}</div></td></tr>)}</tbody></table></div>
     <div className="flex flex-wrap justify-between items-center gap-3 mt-4"><p className="text-sm text-slate-500">{result.count} sessions</p><div className="flex gap-2 items-center"><button type="button" className="ui-secondary" disabled={!page} onClick={()=>setPage(p=>p-1)}><ChevronLeft size={16}/> Previous</button><button type="button" className="ui-secondary" disabled={(page+1)*result.pageSize>=result.count} onClick={()=>setPage(p=>p+1)}>Next <ChevronRight size={16}/></button></div></div>
   </>}</section>
 </div>
}
