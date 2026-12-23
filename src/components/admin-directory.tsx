'use client'
import {useEffect,useRef,useState, type FormEvent} from 'react'
import {useStaff} from '@/components/staff-context'
import Link from 'next/link'
import { Plus, Search, ArrowLeftRight } from 'lucide-react'
import {DEFAULT_GPS_ACCURACY_METERS, MIN_GPS_ACCURACY_METERS, MAX_GPS_ACCURACY_METERS} from '@/lib/gps-settings'
import {ReplaceTrainerDialog} from '@/components/replace-trainer-dialog'
import {TemporaryCredential,type Credential} from '@/components/temporary-credential'
import {eligibleReplacementSchools} from '@/lib/trainer-history'
import {getDirectory,saveSchool,saveStaff,createTrainerLogin,linkStaffLogin,deleteSchool,deleteStaff,restoreDeleted,resetStaffLogin,permanentlyDeleteSchool,permanentlyDeleteStaff} from '@/actions/management'

const input='w-full border border-slate-300 rounded-lg p-2.5 text-sm'
const button='bg-indigo-600 text-white rounded-lg px-4 py-2 font-medium disabled:opacity-50'
const blankSchool={id:undefined as string|undefined,name:'',code:'',city:'',address:'',maps_url:'',geofence_radius_meters:'100',max_gps_accuracy_meters:String(DEFAULT_GPS_ACCURACY_METERS),is_active:true}
const blankTrainer={full_name:'',phone:'',email:''}
const blankStaff={id:undefined as string|undefined,school_id:'',full_name:'',phone:'',email:'',role:'trainer' as const,is_active:true}
export function AdminDirectory({section}:{section:"schools"|"trainers"}){
  const isSchools=section==="schools"
  const profile=useStaff()
  const [directory,setDirectory]=useState<{schools:any[];staff:any[];deletedSchools:any[];deletedStaff:any[]}>({schools:[],staff:[],deletedSchools:[],deletedStaff:[]})
  const [school,setSchool]=useState(blankSchool)
  const [trainer,setTrainer]=useState(blankTrainer)
  const [staff,setStaff]=useState(blankStaff)
  const [showSchoolForm,setShowSchoolForm]=useState(false)
  const schoolForm=useRef<HTMLFormElement>(null)
  const staffForm=useRef<HTMLFormElement>(null)
  useEffect(()=>{if(showSchoolForm)schoolForm.current?.scrollIntoView({block:'nearest'})},[showSchoolForm,school.id])
  useEffect(()=>{if(staff.id)staffForm.current?.scrollIntoView({block:'nearest'})},[staff.id])
  const editingTrainer=directory.staff.find(s=>s.id===staff.id)
  const editingLinked=!!editingTrainer?.user_id
  const [credential,setCredential]=useState<Credential|null>(null)
  const [loaded,setLoaded]=useState(false)
  const [busy,setBusy]=useState(false)
  const [notice,setNotice]=useState('')
  const [filter,setFilter]=useState('')
  const [replacementSchoolId,setReplacementSchoolId]=useState<string|null>(null)
  const replacementSchools=eligibleReplacementSchools(directory.schools,directory.staff)
  const search=filter.trim().toLowerCase()
  const visibleSchools=directory.schools.filter(s=>[s.name,s.code,s.city].filter(Boolean).join(' ').toLowerCase().includes(search))
  const visibleTrainers=directory.staff.filter(s=>[s.full_name,s.email,s.phone,directory.schools.find(x=>x.id===s.school_id)?.name].filter(Boolean).join(' ').toLowerCase().includes(search))
  const [target,setTarget]=useState<{kind:'school'|'staff'|'purge_school'|'purge_staff';id:string;name:string;code?:string}|null>(null)
  const [confirmCode,setConfirmCode]=useState('')
  const isPermanent=target?.kind==='purge_school'||target?.kind==='purge_staff'
  const dialog=useRef<HTMLDialogElement>(null)
  useEffect(()=>{if(target&&dialog.current&&!dialog.current.open)dialog.current.showModal()},[target])
  async function load(){try{const d=await getDirectory();setDirectory({...d,staff:d.staff.filter(s=>s.role==='trainer'),deletedStaff:d.deletedStaff.filter(s=>s.role==='trainer')});setLoaded(true)}catch(e){setNotice('Error: '+(e instanceof Error?e.message:String(e)))}}
  useEffect(()=>{if(profile.role==='admin')void load()},[profile.role])
  async function handleSchool(e:FormEvent){e.preventDefault();setBusy(true);setNotice('');try{
    const r=await saveSchool({...school,geofence_radius_meters:Number(school.geofence_radius_meters),max_gps_accuracy_meters:Number(school.max_gps_accuracy_meters),trainer:school.id?undefined:trainer})
    if(!r.success)throw new Error(r.error)
    if('temporaryPassword' in r&&r.temporaryPassword)setCredential({email:trainer.email,password:r.temporaryPassword,expiresAt:r.expiresAt});setNotice(school.id?'School updated.':'School and trainer account created.');setSchool(blankSchool);setTrainer(blankTrainer);setShowSchoolForm(false);await load()
  }catch(e){setNotice('Error: '+(e instanceof Error?e.message:String(e)))}finally{setBusy(false)}}
  async function handleStaff(e:FormEvent){e.preventDefault();if(!staff.id)return;setBusy(true);setNotice('');try{
    const r=await saveStaff(staff);if(!r.success)throw new Error(r.error)
    setNotice(editingLinked?'Trainer and login email updated.':'Trainer details saved.');setStaff(blankStaff);await load()
  }catch(e){setNotice('Error: '+(e instanceof Error?e.message:String(e)))}finally{setBusy(false)}}
  async function provision(id:string){setBusy(true);setNotice('');try{const r=await createTrainerLogin(id);if(!r.success)throw new Error(r.error);if('temporaryPassword' in r&&r.temporaryPassword)setCredential({email:directory.staff.find(s=>s.id===id)?.email||'',password:r.temporaryPassword,expiresAt:r.expiresAt});setNotice('Trainer login created.');await load()}catch(e){setNotice('Error: '+(e instanceof Error?e.message:String(e)))}finally{setBusy(false)}}
  async function resetLogin(id:string){
    if(!window.confirm('Reset this staff login? Existing sessions will be blocked until a new password is set.'))return
    setBusy(true);setNotice('')
    try{const r=await resetStaffLogin(id);if(!r.success)throw new Error(r.error);if('temporaryPassword' in r&&r.temporaryPassword)setCredential({email:directory.staff.find(s=>s.id===id)?.email||'',password:r.temporaryPassword,expiresAt:r.expiresAt});setNotice('Temporary login reset.')}
    catch(e){setNotice('Error: '+(e instanceof Error?e.message:String(e)))}finally{setBusy(false)}
  }
  async function link(id:string,email:string){setBusy(true);try{const r=await linkStaffLogin(id,email);if(!r.success)throw new Error(r.error);setNotice('Login linked.');await load()}catch(e){setNotice('Error: '+(e instanceof Error?e.message:String(e)))}finally{setBusy(false)}}
  async function confirmDelete(){
    if(!target||busy||(isPermanent&&confirmCode!==target.code))return
    const item=target;setBusy(true);setNotice('')
    try{
      const result=await (item.kind==='purge_school'?permanentlyDeleteSchool(item.id,confirmCode):item.kind==='purge_staff'?permanentlyDeleteStaff(item.id,confirmCode):item.kind==='school'?deleteSchool(item.id):deleteStaff(item.id))
      if(!result.success)throw new Error(result.error)
      if(item.kind==='school'||item.kind==='purge_school'){
        if(school.id===item.id){setSchool(blankSchool);setTrainer(blankTrainer)}
        if(staff.school_id===item.id)setStaff(s=>({...s,school_id:''}))
      }else if(staff.id===item.id)setStaff(blankStaff)
      setNotice(item.kind==='purge_school'?'School permanently deleted. Staff accounts and other schools are unchanged.':item.kind==='purge_staff'?'Staff profile and any linked login permanently deleted. School records are unchanged.':item.kind==='school'?'School archived. Its staff are available for reassignment.':'Staff deleted. The school and historical records are unchanged.')
      dialog.current?.close();setTarget(null);await load()
    }catch(e){dialog.current?.close();setTarget(null);setNotice('Error: '+(e instanceof Error?e.message:String(e)))}finally{setBusy(false)}
  }
  async function restore(kind:'school'|'staff',id:string){
    setBusy(true);setNotice('')
    try{const result=await restoreDeleted(kind,id);if(!result.success)throw new Error(result.error);setNotice('Restored as inactive.');await load()}
    catch(e){setNotice('Error: '+(e instanceof Error?e.message:String(e)))}finally{setBusy(false)}
  }
  if(profile.role!=='admin')return <p role="alert">Administrator access required.</p>
  return <div className="space-y-6">
    <header className="flex flex-wrap justify-between items-center gap-3"><h1>{isSchools?'Schools':'Trainers'}</h1>{isSchools?<button type="button" className="ui-primary" disabled={busy} onClick={()=>{setSchool(blankSchool);setTrainer(blankTrainer);setShowSchoolForm(v=>!v)}} aria-expanded={showSchoolForm}><Plus size={16}/> Add school</button>:<button type="button" className="ui-primary" disabled={busy} onClick={()=>setReplacementSchoolId('')}><ArrowLeftRight size={16}/> Replace trainer</button>}</header>
    {notice&&<p role="status" className={'rounded-lg p-4 '+(notice.startsWith('Error:')?'bg-red-50 text-red-700':'bg-green-50 text-green-700')}>{notice}</p>}
    {credential&&<TemporaryCredential credential={credential} onClose={()=>setCredential(null)}/>}
    {isSchools&&showSchoolForm&&<form ref={schoolForm} onSubmit={handleSchool} className="bg-white border rounded-xl border-slate-200 p-5 sm:p-6 scroll-mt-24">
      <h2 className="font-semibold text-lg mb-5">{school.id?'Edit school':'Create school & assign trainer'}</h2>
      <div className={'grid gap-6 '+(!school.id?'lg:grid-cols-2':'')}>
        <fieldset className="grid sm:grid-cols-2 gap-3 min-w-0">
          <legend className="font-semibold text-slate-700 mb-3">School details</legend>
          {([['name','School name'],['code','School code'],['city','City / location'],['address','Address']] as const).map(([k,label])=><label key={k} className="text-sm font-medium">{label}<input className={input+' mt-1'} value={school[k]} required={['name','code'].includes(k)} onChange={e=>setSchool(s=>({...s,[k]:e.target.value}))}/></label>)}
          <label className="text-sm font-medium sm:col-span-2">Google Maps link<input className={input+' mt-1'} value={school.maps_url} required={!school.id} type="url" placeholder="https://maps.app.goo.gl/…" onChange={e=>setSchool(s=>({...s,maps_url:e.target.value}))}/></label>
          <label className="text-sm font-medium">Check-in radius (m)<input className={input+' mt-1'} value={school.geofence_radius_meters} required min={10} type="number" step="1" onChange={e=>setSchool(s=>({...s,geofence_radius_meters:e.target.value}))}/></label>
          <label className="text-sm font-medium">GPS accuracy limit (m)<input title="Maximum accepted GPS uncertainty; separate from check-in radius" className={input+' mt-1'} value={school.max_gps_accuracy_meters} required min={MIN_GPS_ACCURACY_METERS} max={MAX_GPS_ACCURACY_METERS} type="number" step="1" onChange={e=>setSchool(s=>({...s,max_gps_accuracy_meters:e.target.value}))}/></label>
          <label className="flex items-center gap-2 self-end py-2.5"><input type="checkbox" checked={school.is_active} onChange={e=>setSchool(s=>({...s,is_active:e.target.checked}))}/> Active</label>
        </fieldset>
        {!school.id&&<fieldset className="grid gap-3 content-start min-w-0 lg:border-l lg:border-slate-200 lg:pl-6">
          <legend className="font-semibold text-slate-700 mb-3">Trainer details</legend>
          <label className="text-sm font-medium">Trainer name<input required className={input+' mt-1'} value={trainer.full_name} onChange={e=>setTrainer(t=>({...t,full_name:e.target.value}))}/></label>
          <label className="text-sm font-medium">Trainer mobile number<input required type="tel" className={input+' mt-1'} value={trainer.phone} onChange={e=>setTrainer(t=>({...t,phone:e.target.value}))}/></label>
          <label className="text-sm font-medium">Trainer login email<input required type="email" className={input+' mt-1'} value={trainer.email} onChange={e=>setTrainer(t=>({...t,email:e.target.value}))}/></label>
        </fieldset>}
      </div>
      <div className="flex flex-wrap gap-2 mt-6 pt-4 border-t border-slate-100"><button disabled={busy} className={button}>{busy?'Saving…':school.id?'Save school':'Create school & trainer'}</button><button disabled={busy} type="button" onClick={()=>{setSchool(blankSchool);setTrainer(blankTrainer);setShowSchoolForm(false)}} className="ui-secondary">Cancel</button></div>
    </form>}
    {!isSchools&&staff.id&&<div className="bg-white border rounded-xl border-slate-200 p-5 scroll-mt-24"><h2 className="font-semibold text-lg mb-4">Edit trainer</h2>
      <form ref={staffForm} onSubmit={handleStaff} className="grid sm:grid-cols-2 gap-3">
        <label className="text-sm font-medium">School<select className={input+' mt-1'} value={staff.school_id} onChange={e=>setStaff(s=>({...s,school_id:e.target.value}))}><option value="">Unassigned</option>{directory.schools.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
        {editingTrainer&&(editingTrainer.school_id||'')!==staff.school_id&&<p role="status" className="text-xs text-slate-600 sm:col-span-2">Saving this change records a trainer transfer.</p>}
        
        <label className="text-sm font-medium">Full name<input required className={input+' mt-1'} value={staff.full_name} onChange={e=>setStaff(s=>({...s,full_name:e.target.value}))}/></label>
        <label className="text-sm font-medium">Mobile number<input type="tel" className={input+' mt-1'} value={staff.phone} onChange={e=>setStaff(s=>({...s,phone:e.target.value}))}/></label>
        <label className="text-sm font-medium">Login email<input type="email" required={editingLinked} className={input+' mt-1'} value={staff.email} onChange={e=>setStaff(s=>({...s,email:e.target.value}))}/></label>
        <label className="flex items-center gap-2"><input type="checkbox" checked={staff.is_active} onChange={e=>setStaff(s=>({...s,is_active:e.target.checked}))}/> Active</label>
        <div className="flex gap-2"><button className={button} disabled={busy}>Save trainer</button><button type="button" onClick={()=>setStaff(blankStaff)} className="ui-secondary">Cancel</button></div>
        {editingLinked&&staff.email!==(editingTrainer?.email||'')&&<p role="status" className="text-xs text-slate-600 sm:col-span-2">Login email will change. The password stays the same.</p>}
      </form>
    </div>}
    {isSchools&&<section className="bg-white rounded-xl border border-slate-200 p-5"><div className="flex flex-wrap justify-between items-center gap-3 mb-4"><h2 className="font-semibold text-lg">School directory ({directory.schools.length})</h2><div className="relative"><Search size={16} className="absolute left-3 top-3 text-slate-400"/><input placeholder="Search schools" aria-label="Search schools" className="border rounded-lg py-2 pl-9 pr-3" value={filter} onChange={e=>setFilter(e.target.value)}/></div></div>
      <div className="overflow-x-auto"><table className="w-full text-sm text-left"><thead className="text-slate-500 border-b"><tr>{['School','Location','Status','Trainers','Actions'].map(h=><th key={h} className="p-3">{h}</th>)}</tr></thead><tbody>{visibleSchools.map(s=><tr key={s.id} className="border-b border-slate-100"><td className="p-3 font-medium">{s.name}<p className="text-xs text-slate-500">{s.code}</p></td><td className="p-3">{s.city||s.address||'—'}{s.maps_url?.startsWith('https://')&&<a className="block text-indigo-600" href={s.maps_url} target="_blank" rel="noreferrer">Open map</a>}</td><td className="p-3"><span className={'inline-flex rounded-full px-2.5 py-1 text-xs font-medium '+(s.is_active?'bg-emerald-50 text-emerald-700':'bg-slate-100 text-slate-600')}>{s.is_active?'Active':'Inactive'}</span></td><td className="p-3">{directory.staff.filter(t=>t.school_id===s.id&&t.role==='trainer'&&t.is_active).length}</td><td className="p-3"><div className="flex flex-wrap items-center gap-3"><Link className="text-indigo-600 font-medium" href={`/dashboard/schools/${s.id}`}>View school</Link><button className="text-indigo-600 font-medium" onClick={()=>{setShowSchoolForm(true);setSchool({id:s.id,name:s.name,code:s.code,city:s.city||'',address:s.address||'',maps_url:s.maps_url||'',geofence_radius_meters:String(s.geofence_radius_meters),max_gps_accuracy_meters:String(s.max_gps_accuracy_meters??DEFAULT_GPS_ACCURACY_METERS),is_active:s.is_active})}}>Edit</button><button disabled={busy} type="button" className="text-red-600 font-medium hover:text-red-800 disabled:opacity-50" onClick={()=>setTarget({kind:'school',id:s.id,name:s.name})}>Delete school</button></div></td></tr>)}</tbody></table></div>
      {!visibleSchools.length&&<p className="p-4 text-slate-500">{!loaded?'Loading schools…':directory.schools.length?'No matching schools.':'No schools yet.'}</p>}
    </section>}
    {!isSchools&&<section className="bg-white rounded-xl border border-slate-200 p-5"><div className="flex flex-wrap justify-between items-center gap-3 mb-4"><h2 className="font-semibold text-lg">Trainer directory ({directory.staff.length})</h2><div className="relative"><Search size={16} className="absolute left-3 top-3 text-slate-400"/><input placeholder="Search trainers" aria-label="Search trainers" className="border rounded-lg py-2 pl-9 pr-3" value={filter} onChange={e=>setFilter(e.target.value)}/></div></div><div className="overflow-x-auto"><table className="w-full text-sm text-left"><thead className="text-slate-500 border-b"><tr>{['Name','School','Contact','Status','Login','Actions'].map(h=><th key={h} className="p-3">{h}</th>)}</tr></thead><tbody>{visibleTrainers.map(s=><tr key={s.id} className="border-b border-slate-100"><td className="p-3 font-medium">{s.full_name}</td><td className="p-3">{directory.schools.find(x=>x.id===s.school_id)?.name||'Unassigned'}</td><td className="p-3">{s.phone||'—'}<p className="text-xs">{s.email||''}</p></td><td className="p-3"><span className={'inline-flex rounded-full px-2.5 py-1 text-xs font-medium '+(s.is_active&&s.school_id?'bg-emerald-50 text-emerald-700':'bg-slate-100 text-slate-600')}>{s.is_active?(s.school_id?'Active':'Unassigned'):'Inactive'}</span></td><td className="p-3">{s.user_id?'Linked':'Not linked'}</td><td className="p-3 space-x-3"><button className="text-indigo-600" onClick={()=>{setStaff({...s,email:s.email||'',phone:s.phone||'',school_id:s.school_id||''})}}>Edit</button>{s.user_id&&s.is_active&&<button disabled={busy} className="text-indigo-600" onClick={()=>resetLogin(s.id)}>Reset login</button>}{!s.user_id&&s.email&&<>{s.role==='trainer'&&s.is_active&&<button disabled={busy} className="text-indigo-600 font-medium" onClick={()=>provision(s.id)}>Create login</button>}<button disabled={busy} className="text-indigo-600" onClick={()=>link(s.id,s.email)}>Link existing login</button></>}<button disabled={busy} type="button" className="text-red-600 font-medium hover:text-red-800 disabled:opacity-50" onClick={()=>setTarget({kind:'staff',id:s.id,name:s.full_name})}>Delete trainer</button></td></tr>)}</tbody></table></div>{!visibleTrainers.length&&<p className="p-4 text-slate-500">{!loaded?'Loading trainers…':directory.staff.length?'No matching trainers.':'No trainers found.'}</p>}</section>}
    {(isSchools?directory.deletedSchools.length:directory.deletedStaff.length)>0&&<details className="bg-white rounded-xl border border-slate-200 p-5">
      <summary className="cursor-pointer font-semibold">{isSchools?'Archived schools':'Archived trainers'} ({isSchools?directory.deletedSchools.length:directory.deletedStaff.length})</summary>
      <div className="mt-4">
        {isSchools?<section>{directory.deletedSchools.map(s=><div key={s.id} className="flex justify-between items-center gap-3 border-b py-2"><span>{s.name} <span className="text-xs text-slate-500">{s.code}</span></span><div className="flex flex-wrap justify-end gap-3"><Link className="text-indigo-600 text-sm font-medium" href={`/dashboard/schools/${s.id}`}>View history</Link><button disabled={busy} className="text-indigo-600 text-sm font-medium" onClick={()=>restore('school',s.id)}>Restore school</button><button type="button" disabled={busy} className="text-red-600 text-sm font-medium hover:text-red-800 disabled:opacity-50" onClick={()=>{setConfirmCode('');setTarget({kind:'purge_school',id:s.id,name:s.name,code:s.code})}}>Delete permanently</button></div></div>)}</section>
        :<section>{directory.deletedStaff.map(s=><div key={s.id} className="flex flex-wrap justify-between items-center gap-3 border-b py-2"><span className="min-w-0 break-words">{s.full_name}{s.email&&<span className="block text-xs text-slate-500">{s.email}</span>}</span><div className="flex flex-wrap gap-3"><button disabled={busy} className="text-indigo-600 text-sm font-medium" onClick={()=>restore('staff',s.id)}>Restore trainer</button><button type="button" disabled={busy} className="text-red-600 text-sm font-medium hover:text-red-800 disabled:opacity-50" onClick={()=>{setConfirmCode('');setTarget({kind:'purge_staff',id:s.id,name:s.full_name,code:s.email||s.full_name})}}>Delete permanently</button></div></div>)}</section>}
      </div>
    </details>}
    {!isSchools&&replacementSchoolId!==null&&<ReplaceTrainerDialog schools={replacementSchools} initialSchoolId={replacementSchoolId} staff={directory.staff} onClose={()=>setReplacementSchoolId(null)} onDone={(issued)=>{if(issued)setCredential(issued);setReplacementSchoolId(null);setStaff(blankStaff);setNotice('Trainer replaced successfully.');void load()}}/>}
    {target&&<dialog ref={dialog} onCancel={e=>{e.preventDefault();if(!busy)setTarget(null)}} aria-labelledby="delete-title" aria-describedby="delete-description" className="fixed m-auto w-[calc(100%-2rem)] max-w-md rounded-xl border border-slate-200 p-6 shadow-2xl backdrop:bg-slate-900/50">
      <h2 id="delete-title" className="text-lg font-bold">{target.kind==='purge_school'?'Permanently delete school?':target.kind==='purge_staff'?'Permanently delete trainer?':target.kind==='school'?'Archive school?':'Delete trainer?'}</h2>
      <p className="font-medium mt-3">{target.name}</p>
      <p id="delete-description" className="mt-2 text-sm text-slate-600">{target.kind==='purge_school'?'This permanently removes the school and its ended trainer assignment links. Staff accounts, other schools and audit entries remain. Schools with linked staff, classes, students, robotics sessions, attendance, leave or issue history cannot be permanently deleted.':target.kind==='purge_staff'?'This permanently deletes the archived staff profile and any linked login account. The email can be used again. Staff with trainer assignment, robotics sessions, attendance, leave, issue, approval or stored file history cannot be permanently deleted. School and audit records remain.':target.kind==='school'?'This school will be removed from active use. Assigned staff will be unassigned, not deleted. Historical reports remain available.':'This staff member will be removed from the directory and lose app access. Their school and historical attendance records will remain.'}</p>
       {isPermanent?<div className="mt-4 space-y-2"><p className="rounded-lg bg-red-50 text-red-700 p-3 text-sm font-medium">This action cannot be undone or restored.</p><label className="block text-sm font-medium">Type the {target.kind==='purge_school'?'school code':'trainer email or name'} <strong className="break-all">{target.code}</strong> to confirm<input className={input+' mt-1'} value={confirmCode} onChange={e=>setConfirmCode(e.target.value)} autoComplete="off" spellCheck={false} disabled={busy}/></label></div>:<p className="mt-2 text-sm text-slate-500">You can restore this record from the archive below the directory.</p>}
      <div className="flex justify-end gap-3 mt-6"><button type="button" autoFocus disabled={busy} className="border px-4 py-2 rounded-lg" onClick={()=>{dialog.current?.close();setTarget(null)}}>Cancel</button><button type="button" disabled={busy||(isPermanent&&confirmCode!==target.code)} className="bg-red-600 text-white px-4 py-2 rounded-lg font-medium disabled:opacity-50" onClick={confirmDelete}>{busy?'Deleting…':isPermanent?'Delete permanently':target.kind==='school'?'Archive school':'Delete trainer'}</button></div>
    </dialog>}
  </div>
}
