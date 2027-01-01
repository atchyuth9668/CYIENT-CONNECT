'use client'
import {useState,useEffect,useRef,type FormEvent} from 'react'
import Link from 'next/link'
import {BarChart3} from 'lucide-react'
import {useStaff} from '@/components/staff-context'
import {useSchools} from '@/components/use-schools'
import {getClasses,saveClass,saveStudent} from '@/actions/management'
import AdminStudentDirectory from '@/components/admin-student-directory'
import {getStudentsByClass} from '@/actions/student-attendance'
const field='w-full rounded-lg p-2.5 border border-slate-300'
const btn='bg-indigo-600 rounded-lg p-2.5 text-white font-medium disabled:opacity-50'
export default function RosterPage(){
 const profile=useStaff();const {schools,schoolId,setSchoolId,schoolError}=useSchools()
 const [directoryRevision,setDirectoryRevision]=useState(0)
 const [showManage,setShowManage]=useState(profile.role!=='admin')
 const manageRef=useRef<HTMLDivElement>(null)
 useEffect(()=>{if(showManage&&profile.role==='admin')manageRef.current?.scrollIntoView({block:'start'})},[showManage,profile.role])
 const [classes,setClasses]=useState<any[]>([]),[students,setStudents]=useState<any[]>([])
 const [classId,setClassId]=useState(''),[grade,setGrade]=useState(''),[section,setSection]=useState('')
 const [name,setName]=useState(''),[roll,setRoll]=useState(''),[editId,setEditId]=useState<string|undefined>(),[notice,setNotice]=useState(''),[busy,setBusy]=useState(false)
 async function loadClasses(){if(!schoolId)return;const {data,error}=await getClasses(schoolId);if(error)throw new Error(error.message);setClasses(data||[])}
 async function loadStudents(){if(!classId)return;const {data,error}=await getStudentsByClass(classId);if(error)throw new Error(error.message);setStudents(data||[])}
 useEffect(()=>{setClassId('');setClasses([]);setStudents([]);void loadClasses().catch(e=>setNotice('Error: '+e.message))},[schoolId])
 useEffect(()=>{setStudents([]);setEditId(undefined);setName('');setRoll('');void loadStudents().catch(e=>setNotice('Error: '+e.message))},[classId])
 async function addClass(e:FormEvent){e.preventDefault();setBusy(true);try{const r=await saveClass(schoolId,grade,section);if(!r.success)throw new Error(r.error);setGrade('');setSection('');setNotice('Class created.');setDirectoryRevision(r=>r+1);await loadClasses()}catch(e){setNotice('Error: '+(e instanceof Error?e.message:String(e)))}finally{setBusy(false)}}
 async function addStudent(e:FormEvent){e.preventDefault();setBusy(true);try{const r=await saveStudent({id:editId,school_id:schoolId,class_id:classId,full_name:name,roll_number:roll,is_active:true});if(!r.success)throw new Error(r.error);setName('');setRoll('');setEditId(undefined);setNotice('Student saved.');setDirectoryRevision(r=>r+1);await loadStudents()}catch(e){setNotice('Error: '+(e instanceof Error?e.message:String(e)))}finally{setBusy(false)}}
 if(profile.role==='service_provider')return <p>Roster access requires a trainer or administrator.</p>
 return <div className="space-y-5"><header className="flex justify-between flex-wrap gap-3 items-center"><h1>Classes &amp; students</h1>{profile.role==='admin'&&<div className="flex gap-2 flex-wrap"><Link href="/dashboard/roster/analytics" className="ui-secondary"><BarChart3 size={16}/> Session analytics</Link><button type="button" className="ui-primary" aria-expanded={showManage} onClick={()=>setShowManage(v=>!v)}>{showManage?'Close management':'Manage classes & students'}</button></div>}</header>{(notice||schoolError)&&<p role="status" className="bg-slate-100 p-3 rounded-lg">{notice||schoolError}</p>}
  {profile.role==='admin'&&<AdminStudentDirectory revision={directoryRevision}/>}
  <div ref={manageRef} hidden={!showManage} className="space-y-4 scroll-mt-24">{profile.role==='admin'&&<h2 className="text-lg font-semibold text-slate-900">Class and student records</h2>}
  <label className="block max-w-lg font-medium">School<select className={field} value={schoolId} disabled={busy} onChange={e=>setSchoolId(e.target.value)}><option value="">Select school</option>{schools.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
  {schoolId&&<div className="grid md:grid-cols-2 gap-5"><form className="bg-white border rounded-xl p-5 space-y-3" onSubmit={addClass}><h2 className="font-semibold">Create class</h2><label className="block text-sm">Class<input className={field} value={grade} onChange={e=>setGrade(e.target.value)} required maxLength={40} placeholder="e.g. 7" disabled={busy}/></label><label className="block text-sm">Section (optional)<input className={field} value={section} onChange={e=>setSection(e.target.value)} maxLength={20} placeholder="e.g. A" disabled={busy}/></label><button disabled={busy||!grade.trim()} className={btn}>Create class</button></form>
  <form className="bg-white border rounded-xl p-5 space-y-3" onSubmit={addStudent}><h2 className="font-semibold">{editId?'Edit student':'Add student'}</h2><label className="block text-sm">Class<select required className={field} value={classId} onChange={e=>setClassId(e.target.value)}><option value="">Select class</option>{classes.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label><label className="block text-sm">Student name<input className={field} required value={name} onChange={e=>setName(e.target.value)}/></label><label className="block text-sm">Roll number<input className={field} value={roll} onChange={e=>setRoll(e.target.value)}/></label><button disabled={busy||!classId} className={btn}>Save student</button></form></div>}
  {classId&&<section className="bg-white border rounded-xl p-5"><h2 className="font-semibold mb-3">Students in selected class ({students.length})</h2>{students.map(s=><div className="flex justify-between border-t py-3 gap-3" key={s.id}><Link className="text-indigo-700 hover:underline" href={`/dashboard/roster/students/${s.id}`}>{s.roll_number||'—'} · {s.full_name}</Link><button className="text-indigo-600" onClick={()=>{setEditId(s.id);setName(s.full_name);setRoll(s.roll_number||'')}}>Edit</button></div>)}{!students.length&&<p className="text-slate-500">No students added yet.</p>}</section>}
 </div></div>
}
