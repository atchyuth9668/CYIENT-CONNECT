'use client'
import {Suspense,useEffect,useState} from 'react'
import Link from 'next/link'
import {useParams} from 'next/navigation'
import EntityProfile from '@/components/entity-profile'
import {AdminDirectory} from '@/components/admin-directory'
import {useStaff} from '@/components/staff-context'
import {getSchoolOverview,getSchoolRecords} from '@/actions/trainer-history'
import {assignmentStatus,assignmentDateNote} from '@/lib/trainer-history'

type Overview=Awaited<ReturnType<typeof getSchoolOverview>>
type Records=Awaited<ReturnType<typeof getSchoolRecords>>
const tabs=[['trainer','Trainer attendance'],['session','Robotics sessions'],['student','Legacy attendance'],['leave','Leave requests'],['issues','Issue reports']] as const
type Tab=typeof tabs[number][0]
const card='rounded-xl border border-slate-200 bg-white p-5'
const statusStyle=(status:string)=>status==='Current'?'bg-emerald-50 text-emerald-700':status==='Transferred'?'bg-blue-50 text-blue-700':'bg-slate-100 text-slate-700'

function SchoolHistory(){
 const profile=useStaff()
 const {schoolId}=useParams<{schoolId:string}>()
 const [data,setData]=useState<Overview|null>(null),[error,setError]=useState('')
 const [tab,setTab]=useState<Tab>('trainer'),[trainerId,setTrainerId]=useState(''),[page,setPage]=useState(0)
 const [records,setRecords]=useState<Records|null>(null),[recordError,setRecordError]=useState('')
 useEffect(()=>{let live=true;if(profile.role==='admin'&&schoolId){
  setData(null);setError('')
  void getSchoolOverview(schoolId).then(d=>{if(live)setData(d)}).catch(e=>{if(live)setError(e instanceof Error?e.message:String(e))})
 }return()=>{live=false}},[schoolId,profile.role])
 useEffect(()=>{let live=true;if(profile.role==='admin'&&schoolId){
  setRecords(null);setRecordError('')
  void getSchoolRecords(schoolId,tab,trainerId,page).then(r=>{if(live)setRecords(r)}).catch(e=>{if(live)setRecordError(e instanceof Error?e.message:String(e))})
 }return()=>{live=false}},[schoolId,tab,trainerId,page,profile.role])
 if(profile.role!=='admin')return <p role="alert">Administrator access required.</p>
 if(error)return <div><Link className="text-indigo-600" href="/dashboard/schools">← Back to schools</Link><p role="alert" className="mt-4 text-red-700">{error}</p></div>
 if(!data)return <p role="status">Loading school history…</p>
 const s=data.school,metrics=data.metrics
 const people=[...new Map(data.assignments.map(a=>[a.trainer_id,a.trainer?.full_name||'Unknown trainer'])).entries()].sort((a,b)=>a[1].localeCompare(b[1]))
 const current=data.assignments.filter(a=>!a.ended_on)
 const reportLink='/dashboard/reports?school='+encodeURIComponent(s.id)+(trainerId?'&trainer='+encodeURIComponent(trainerId):'')
 return <div className="space-y-6">
  <Link href="/dashboard/schools" className="text-sm font-medium text-indigo-600">← Back to schools</Link>
  <div className="flex flex-wrap justify-between gap-3 items-start"><div>
    <p className="text-sm text-slate-500">{s.code}{s.city?' · '+s.city:''}</p>
    <h1 className="font-bold text-3xl mt-1">{s.name}</h1>
    <span className={'inline-block mt-2 text-xs rounded-full px-2.5 py-1 font-medium '+(s.is_active&&!s.deleted_at?'bg-emerald-50 text-emerald-700':'bg-slate-100 text-slate-700')}>{s.deleted_at?'Deleted':s.is_active?'Active':'Inactive'}</span>
    {s.address&&<p className="mt-2 text-sm text-slate-600">{s.address}</p>}
    {s.maps_url?.startsWith('https://')&&<a href={s.maps_url} target="_blank" rel="noreferrer" className="text-sm text-indigo-600 mt-1 inline-block">Open school map</a>}
   </div><div className="flex flex-wrap gap-2"><Link href={'/dashboard/roster/analytics?school='+encodeURIComponent(s.id)} className="ui-secondary">Session analytics</Link><Link href={reportLink} className="ui-primary">View reports</Link></div></div>
  <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
   {([['Current trainers',metrics.currentTrainers],['Former trainers',metrics.formerTrainers],['Active students',metrics.activeStudents],['Active classes',metrics.activeClasses],['Trainer attendance records',metrics.trainerAttendance],['Robotics sessions',metrics.roboticsSessions],['Legacy attendance records',metrics.studentAttendance],['Leave requests',metrics.leaveRequests],['Issue reports',metrics.issues]] as const).map(([label,value])=><div key={label} className={card}><p className="text-sm text-slate-500">{label}</p><p className="mt-2 text-2xl font-bold">{value}</p></div>)}
  </div>
  <section className={card}><h2 className="text-lg font-semibold mb-3">Current trainers</h2>
   {current.length?<div className="grid gap-3 md:grid-cols-2">{current.map(a=><div className="rounded-lg bg-slate-50 p-4" key={a.id}><p className="font-semibold">{a.trainer?.full_name||'Unknown trainer'}</p><p className="text-sm text-slate-600 mt-1">{a.trainer?.phone||'No mobile number'}{a.trainer?.email?' · '+a.trainer.email:''}</p><p className="text-xs text-slate-500 mt-2">Joined: {a.started_on}{assignmentDateNote(a)?' (estimated)':''}</p></div>)}</div>:<p className="text-sm text-slate-500">No trainer currently assigned.</p>}
  </section>
  <section className={card}><h2 className="text-lg font-semibold mb-3">Trainer assignment history</h2>
   <div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead className="border-b text-slate-500"><tr>{['Trainer','Joining date','Last working date','Status','Reason / notes'].map(h=><th className="p-3" key={h}>{h}</th>)}</tr></thead>
    <tbody>{data.assignments.map(a=><tr className="border-b border-slate-100" key={a.id}><td className="p-3 font-medium">{a.trainer?.full_name||'Unknown trainer'}</td><td className="p-3">{a.started_on}{assignmentDateNote(a)&&<p className="text-xs text-slate-500">{assignmentDateNote(a)}</p>}</td><td className="p-3">{a.ended_on||'—'}</td><td className="p-3"><span className={'rounded-full px-2 py-1 text-xs font-medium '+statusStyle(assignmentStatus(a))}>{assignmentStatus(a)}</span></td><td className="p-3 max-w-xs whitespace-pre-wrap break-words">{a.notes||a.end_reason?.replaceAll('_',' ')||'—'}</td></tr>)}</tbody></table></div>
   {!data.assignments.length&&<p className="text-sm text-slate-500 py-4">No recorded assignments.</p>}
  </section>
  <section className={card}>
   <div className="flex flex-wrap gap-3 justify-between items-center mb-4"><h2 className="text-lg font-semibold">School records</h2><label className="text-sm font-medium">Trainer <select className="ml-1 border rounded-lg p-2" value={trainerId} onChange={e=>{setTrainerId(e.target.value);setPage(0)}}><option value="">All trainers</option>{people.map(([id,name])=><option key={id} value={id}>{name}</option>)}</select></label></div>
   <div className="flex gap-2 flex-wrap mb-4">{tabs.map(([id,label])=><button key={id} type="button" aria-pressed={tab===id} onClick={()=>{setTab(id);setPage(0)}} className={'rounded-lg px-3 py-2 text-sm font-medium '+(tab===id?'bg-indigo-600 text-white':'bg-slate-100 text-slate-700')}>{label}</button>)}</div>
   {recordError?<p role="alert" className="text-red-700">{recordError}</p>:!records?<p role="status" className="text-slate-500">Loading records…</p>:<>
    <div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead className="border-b text-slate-500"><tr>{records.columns.map(h=><th key={h} className="p-3">{h}</th>)}</tr></thead><tbody>{records.rows.map((row,i)=><tr key={i} className="border-b border-slate-100">{row.map((v,j)=><td className="p-3 max-w-sm break-words whitespace-pre-wrap" key={j}>{v}</td>)}</tr>)}</tbody></table></div>
    {!records.count&&<p className="text-sm text-slate-500 py-4">No records for this selection.</p>}
    <div className="flex flex-wrap items-center justify-between gap-2 mt-4"><p className="text-sm text-slate-500">{records.count} records{records.count?` · Page ${page+1} of ${Math.ceil(records.count/records.pageSize)}`:''}</p><div className="flex gap-2"><button className="border rounded-lg px-3 py-2 disabled:opacity-40" disabled={!page} onClick={()=>setPage(p=>p-1)}>Previous</button><button className="border rounded-lg px-3 py-2 disabled:opacity-40" disabled={(page+1)*records.pageSize>=records.count} onClick={()=>setPage(p=>p+1)}>Next</button></div></div>
   </>}
  </section>
 </div>
}
export default function SchoolPage(){const {schoolId}=useParams<{schoolId:string}>();return <EntityProfile kind="school" id={schoolId} records={<Suspense fallback={<p>Loading school records…</p>}><SchoolHistory/></Suspense>} management={<AdminDirectory section="schools" targetId={schoolId}/>}/>}
