'use client'
import {useEffect,useState} from 'react'
import Link from 'next/link'
import {useStaff} from '@/components/staff-context'
import {useSchools} from '@/components/use-schools'
import {getClasses} from '@/actions/management'
import {getLegacyAttendancePage} from '@/actions/student-attendance'
import {istToday} from '@/lib/student-analytics'
const field='w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5'
export default function LegacyAttendance(){
 const profile=useStaff(),{schools,schoolId,setSchoolId,schoolError}=useSchools()
 const [classes,setClasses]=useState<{id:string;name:string}[]>([]),[classId,setClassId]=useState(''),[date,setDate]=useState(istToday)
 const [page,setPage]=useState(0),[result,setResult]=useState<Awaited<ReturnType<typeof getLegacyAttendancePage>>|null>(null),[error,setError]=useState('')
 useEffect(()=>{let live=true;setClassId('');setClasses([]);setResult(null);if(schoolId)getClasses(schoolId).then(r=>{if(!live)return;if(r.error)throw new Error(r.error.message);setClasses(r.data||[])}).catch(e=>{if(live)setError(e.message)});return()=>{live=false}},[schoolId])
 useEffect(()=>{let live=true;setResult(null);setError('');if(schoolId&&classId&&date)getLegacyAttendancePage(schoolId,classId,date,page).then(r=>{if(live)setResult(r)}).catch(e=>{if(live)setError(e.message)});return()=>{live=false}},[schoolId,classId,date,page])
 if(profile.role==='service_provider')return <p>Attendance access required.</p>
 return <div className="space-y-5"><header className="flex flex-wrap justify-between gap-3 items-center"><h1>Legacy daily attendance</h1><Link className="ui-secondary" href="/dashboard/students">Robotics sessions</Link></header>
 <p className="text-sm text-slate-600">Historical daily records are read-only. Record new attendance with a robotics session.</p>
 <section className="bg-white border rounded-xl p-5"><div className="grid sm:grid-cols-3 gap-3">
 <label>School<select className={field} value={schoolId} onChange={e=>{setSchoolId(e.target.value);setPage(0)}}><option value="">Select school</option>{schools.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
 <label>Class<select className={field} value={classId} onChange={e=>{setClassId(e.target.value);setPage(0)}}><option value="">Select class</option>{classes.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
 <label>Date<input type="date" className={field} value={date} onChange={e=>{setDate(e.target.value);setPage(0)}}/></label></div>
 {(error||schoolError)&&<p role="alert" className="mt-4 text-red-700">{error||schoolError}</p>}
 {!classId?<p className="mt-4 text-slate-500">Select a class to view historical attendance.</p>:!result&&!error?<p className="mt-4">Loading…</p>:result&&<>
 <div className="overflow-x-auto mt-5"><table className="w-full text-left text-sm"><thead className="bg-slate-50"><tr>{['Roll no.','Student','Status'].map(h=><th className="p-3" key={h}>{h}</th>)}</tr></thead><tbody>{result.rows.map(r=><tr key={r.id} className="border-t"><td className="p-3">{r.student?.roll_number||'—'}</td><td className="p-3">{r.student?.full_name||'Historical student'}</td><td className="p-3 capitalize">{r.status}</td></tr>)}</tbody></table></div>
 {!result.count&&<p className="py-4 text-slate-500">No historical records on this date.</p>}<div className="flex gap-2 mt-4 items-center"><button className="ui-secondary" disabled={!page} onClick={()=>setPage(p=>p-1)}>Previous</button><span className="text-sm">{result.count} records</span><button className="ui-secondary" disabled={(page+1)*result.pageSize>=result.count} onClick={()=>setPage(p=>p+1)}>Next</button></div></>}
 </section></div>
}
