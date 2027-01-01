'use client'
import {useEffect,useRef,useState, type FormEvent} from 'react'
import {useStaff} from '@/components/staff-context'
import Link from 'next/link'
import { Plus, Search, ArrowLeftRight } from 'lucide-react'
import {DEFAULT_GPS_ACCURACY_METERS, MIN_GPS_ACCURACY_METERS, MAX_GPS_ACCURACY_METERS} from '@/lib/gps-settings'
import {ReplaceTrainerDialog} from '@/components/replace-trainer-dialog'
import {TemporaryCredential,type Credential} from '@/components/temporary-credential'
import {eligibleReplacementSchools} from '@/lib/trainer-history'
import {getDirectory,getDirectoryPage,saveSchool,saveStaff,createTrainerLogin,linkStaffLogin,deleteSchool,deleteStaff,restoreDeleted,resetStaffLogin,permanentlyDeleteSchool,permanentlyDeleteStaff} from '@/actions/management'

const input='w-full border border-slate-300 rounded-lg p-2.5 text-sm'
const button='bg-indigo-600 text-white rounded-lg px-4 py-2 font-medium disabled:opacity-50'
const blankSchool={id:undefined as string|undefined,name:'',code:'',region:'',city:'',address:'',maps_url:'',geofence_radius_meters:'100',max_gps_accuracy_meters:String(DEFAULT_GPS_ACCURACY_METERS),is_active:true}
const blankTrainer={full_name:'',phone:'',email:''}
const blankStaff={id:undefined as string|undefined,school_id:'',full_name:'',phone:'',email:'',role:'trainer' as const,is_active:true}
export function AdminDirectory({section,targetId}:{section:"schools"|"trainers";targetId?:string}){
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
  const [filter,setFilter]=useState(''),[region,setRegion]=useState('')
  const [replacementSchoolId,setReplacementSchoolId]=useState<string|null>(null)
  const replacementSchools=eligibleReplacementSchools(directory.schools,directory.staff)
  const search=filter.trim().toLowerCase()
  const selected=targetId?(isSchools?[...directory.schools,...directory.deletedSchools]:[...directory.staff,...directory.deletedStaff]).find(s=>s.id===targetId):null
  const [page,setPage]=useState(0)
  const [archived,setArchived]=useState(false)
  const pageSize=20
  const [paged,setPaged]=useState<Awaited<ReturnType<typeof getDirectoryPage>>|null>(null),[listRevision,setListRevision]=useState(0),[listLoading,setListLoading]=useState(false)
  useEffect(()=>{if(targetId||profile.role!=='admin')return;let active=true;setListLoading(true);const timer=setTimeout(()=>{getDirectoryPage({section,archived,search:filter,page,region}).then(r=>{if(active){setPaged(r);setListLoading(false);if(page>0&&page*pageSize>=r.count)setPage(Math.max(0,Math.ceil(r.count/pageSize)-1))}}).catch(()=>{if(active){setListLoading(false);setNotice('Error: Unable to load directory. Retry the search.')}})},filter?250:0);return()=>{active=false;clearTimeout(timer)}},[targetId,profile.role,section,archived,filter,page,listRevision,region])
  const visibleSchools=directory.schools.filter(s=>[s.name,s.code,s.city].filter(Boolean).join(' ').toLowerCase().includes(search))
  const visibleTrainers=directory.staff.filter(s=>[s.full_name,s.email,s.phone,directory.schools.find(x=>x.id===s.school_id)?.name].filter(Boolean).join(' ').toLowerCase().includes(search))
  const [target,setTarget]=useState<{kind:'school'|'staff'|'purge_school'|'purge_staff';id:string;name:string;code?:string}|null>(null)
  const [confirmCode,setConfirmCode]=useState('')
  const isPermanent=target?.kind==='purge_school'||target?.kind==='purge_staff'
  const dialog=useRef<HTMLDialogElement>(null)
  useEffect(()=>{if(target&&dialog.current&&!dialog.current.open)dialog.current.showModal()},[target])
  async function load(force=false){setListRevision(n=>n+1);if(!targetId&&!force)return;try{const d=await getDirectory();setDirectory({...d,staff:d.staff.filter(s=>s.role==='trainer'),deletedStaff:d.deletedStaff.filter(s=>s.role==='trainer')});setLoaded(true)}catch(e){setNotice('Error: '+(e instanceof Error?e.message:String(e)))}}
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
    {!targetId&&<header className="flex flex-wrap justify-between items-center gap-3"><h1>{isSchools?'Schools':'Trainers'}</h1>{isSchools?<button type="button" className="ui-primary" disabled={busy} onClick={()=>{setSchool(blankSchool);setTrainer(blankTrainer);setShowSchoolForm(v=>!v)}} aria-expanded={showSchoolForm}><Plus size={16}/> Add school</button>:<button type="button" className="ui-primary" disabled={busy} onClick={()=>{setBusy(true);void load(true).finally(()=>{setBusy(false);setReplacementSchoolId('')})}}><ArrowLeftRight size={16}/> Replace trainer</button>}</header>}
    {notice&&<p role="status" className={'rounded-lg p-4 '+(notice.startsWith('Error:')?'bg-red-50 text-red-700':'bg-green-50 text-green-700')}>{notice}</p>}
    {credential&&<TemporaryCredential credential={credential} onClose={()=>setCredential(null)}/>}
    {targetId&&<section className="bg-white border rounded-xl p-5 space-y-3"><h2 className="text-lg">Manage {isSchools?'school':'trainer'}</h2>{!selected?<p role="status">{loaded?'Record unavailable.':'Loading management…'}</p>:<div className="flex flex-wrap gap-2">{(isSchools?directory.deletedSchools:directory.deletedStaff).some(x=>x.id===selected.id)?<><button className="ui-secondary" disabled={busy} onClick={()=>restore(isSchools?'school':'staff',selected.id)}>Restore {isSchools?'school':'trainer'}</button><button className="ui-secondary text-red-700" disabled={busy} onClick={()=>{setConfirmCode('');setTarget({kind:isSchools?'purge_school':'purge_staff',id:selected.id,name:isSchools?selected.name:selected.full_name,code:isSchools?selected.code:selected.email||selected.full_name})}}>Delete permanently</button></>:isSchools?<><button className="ui-secondary" onClick={()=>{setShowSchoolForm(true);setSchool({id:selected.id,name:selected.name,code:selected.code,city:selected.city||'',region:selected.region||'',address:selected.address||'',maps_url:selected.maps_url||'',geofence_radius_meters:String(selected.geofence_radius_meters),max_gps_accuracy_meters:String(selected.max_gps_accuracy_meters??DEFAULT_GPS_ACCURACY_METERS),is_active:selected.is_active})}}>Edit school</button><button className="ui-secondary" disabled={!replacementSchools.some(s=>s.id===selected.id)} onClick={()=>setReplacementSchoolId(selected.id)}>Replace trainer</button><button className="ui-secondary text-red-700" disabled={busy} onClick={()=>setTarget({kind:'school',id:selected.id,name:selected.name})}>Archive school</button></>:<><button className="ui-secondary" onClick={()=>setStaff({...selected,email:selected.email||'',phone:selected.phone||'',school_id:selected.school_id||''})}>Edit trainer</button>{selected.user_id&&selected.is_active&&<button className="ui-secondary" disabled={busy} onClick={()=>resetLogin(selected.id)}>Reset login</button>}{!selected.user_id&&selected.email&&<>{selected.is_active&&<button className="ui-secondary" disabled={busy} onClick={()=>provision(selected.id)}>Create login</button>}<button className="ui-secondary" disabled={busy} onClick={()=>link(selected.id,selected.email)}>Link existing login</button></>}<button className="ui-secondary text-red-700" disabled={busy} onClick={()=>setTarget({kind:'staff',id:selected.id,name:selected.full_name})}>Archive trainer</button></>}</div>}</section>}

    {isSchools&&showSchoolForm&&<form ref={schoolForm} onSubmit={handleSchool} className="bg-white border rounded-xl border-slate-200 p-5 sm:p-6 scroll-mt-24">
      <h2 className="font-semibold text-lg mb-5">{school.id?'Edit school':'Create school & assign trainer'}</h2>
      <div className={'grid gap-6 '+(!school.id?'lg:grid-cols-2':'')}>
        <fieldset className="grid sm:grid-cols-2 gap-3 min-w-0">
          <legend className="font-semibold text-slate-700 mb-3">School details</legend>
          {([['name','School name'],['code','School code'],['city','City / location'],['region','Region'],['address','Address']] as const).map(([k,label])=><label key={k} className="text-sm font-medium">{label}<input className={input+' mt-1'} value={school[k]} required={['name','code','region'].includes(k)} maxLength={k==='region'?100:undefined} onChange={e=>setSchool(s=>({...s,[k]:e.target.value}))}/></label>)}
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
    {!targetId&&<section className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
      <div className="flex flex-wrap justify-between items-center gap-3"><h2 className="text-lg">{isSchools?'School directory':'Trainer directory'}</h2><div className="relative"><Search size={16} className="absolute left-3 top-3 text-slate-400"/><input placeholder={isSchools?'Search schools':'Search trainers'} aria-label={isSchools?'Search schools':'Search trainers'} className="border rounded-lg py-2 pl-9 pr-3" value={filter} onChange={e=>{setFilter(e.target.value);setPage(0)}}/></div></div>
      <label className="text-sm font-medium block">Region<select className="border rounded-lg p-2 ml-2" value={region} onChange={e=>{setRegion(e.target.value);setPage(0)}}><option value="">All regions</option>{paged?.regions?.map(r=><option key={r}>{r}</option>)}</select></label><div className="flex gap-2"><button className={archived?'ui-secondary':'ui-primary'} aria-pressed={!archived} onClick={()=>{setArchived(false);setPage(0)}}>Current</button><button className={archived?'ui-primary':'ui-secondary'} aria-pressed={archived} onClick={()=>{setArchived(true);setPage(0)}}>{isSchools?'Archived schools':'Archived trainers'} ({paged?.archivedCount??(isSchools?directory.deletedSchools.length:directory.deletedStaff.length)})</button></div>
      {(()=>{const fallback=archived?(isSchools?directory.deletedSchools:directory.deletedStaff).filter(s=>[s.name,s.full_name,s.code,s.email].filter(Boolean).join(' ').toLowerCase().includes(search)):isSchools?visibleSchools:visibleTrainers;const rows=paged?(listLoading?[]:paged.rows):fallback;const count=paged?.count??fallback.length;const p=Math.min(page,Math.max(0,Math.ceil(count/pageSize)-1));return <><div className="overflow-x-auto"><table className="w-full"><thead><tr>{(isSchools?['School','Location','Status']:['Trainer','Assigned school','Status','Login']).map(h=><th key={h}>{h}</th>)}</tr></thead><tbody>{(paged?rows:rows.slice(p*pageSize,(p+1)*pageSize)).map(s=><tr key={s.id}><td><Link className="font-semibold text-indigo-700 hover:underline" href={`/dashboard/${isSchools?'schools':'trainers'}/${s.id}`}>{isSchools?s.name:s.full_name}</Link><p className="text-xs text-slate-500">{isSchools?s.code:s.email}</p></td><td>{isSchools?[s.city,s.region].filter(Boolean).join(' · ')||s.address||'—':s.school_name||directory.schools.find(x=>x.id===s.school_id)?.name||'Unassigned'}</td><td><span className="rounded-full bg-indigo-50 text-indigo-700 px-2.5 py-1 text-xs">{archived?'Archived':s.is_active?'Active':'Inactive'}</span></td>{!isSchools&&<td>{s.user_id?'Linked':'Not linked'}</td>}</tr>)}</tbody></table></div>{!rows.length&&<p role="status" className="p-3 text-slate-500">{listLoading||!paged&&!loaded?'Loading directory…':'No matching records.'}</p>}<div className="flex flex-wrap justify-between gap-2 items-center"><span className="text-slate-500 text-sm">{count} records</span><div className="flex items-center gap-2"><button className="ui-secondary" disabled={!p} onClick={()=>setPage(p-1)}>Previous</button><span>Page {p+1}</span><button className="ui-secondary" disabled={(p+1)*pageSize>=count} onClick={()=>setPage(p+1)}>Next</button></div></div></>})()}
    </section>}
    {replacementSchoolId!==null&&<ReplaceTrainerDialog schools={replacementSchools} initialSchoolId={replacementSchoolId} staff={directory.staff} onClose={()=>setReplacementSchoolId(null)} onDone={(issued)=>{if(issued)setCredential(issued);setReplacementSchoolId(null);setStaff(blankStaff);setNotice('Trainer replaced successfully.');void load()}}/>}
    {target&&<dialog ref={dialog} onCancel={e=>{e.preventDefault();if(!busy)setTarget(null)}} aria-labelledby="delete-title" aria-describedby="delete-description" className="fixed m-auto w-[calc(100%-2rem)] max-w-md rounded-xl border border-slate-200 p-6 shadow-2xl backdrop:bg-slate-900/50">
      <h2 id="delete-title" className="text-lg font-bold">{target.kind==='purge_school'?'Permanently delete school?':target.kind==='purge_staff'?'Permanently delete trainer?':target.kind==='school'?'Archive school?':'Delete trainer?'}</h2>
      <p className="font-medium mt-3">{target.name}</p>
      <p id="delete-description" className="mt-2 text-sm text-slate-600">{target.kind==='purge_school'?'This permanently removes the school and its ended trainer assignment links. Staff accounts, other schools and audit entries remain. Schools with linked staff, classes, students, robotics sessions, attendance, leave or issue history cannot be permanently deleted.':target.kind==='purge_staff'?'This permanently deletes the archived staff profile and any linked login account. The email can be used again. Staff with trainer assignment, robotics sessions, attendance, leave, issue, approval or stored file history cannot be permanently deleted. School and audit records remain.':target.kind==='school'?'This school will be removed from active use. Assigned staff will be unassigned, not deleted. Historical reports remain available.':'This staff member will be removed from the directory and lose app access. Their school and historical attendance records will remain.'}</p>
       {isPermanent?<div className="mt-4 space-y-2"><p className="rounded-lg bg-red-50 text-red-700 p-3 text-sm font-medium">This action cannot be undone or restored.</p><label className="block text-sm font-medium">Type the {target.kind==='purge_school'?'school code':'trainer email or name'} <strong className="break-all">{target.code}</strong> to confirm<input className={input+' mt-1'} value={confirmCode} onChange={e=>setConfirmCode(e.target.value)} autoComplete="off" spellCheck={false} disabled={busy}/></label></div>:<p className="mt-2 text-sm text-slate-500">You can restore this record from the archive below the directory.</p>}
      <div className="flex justify-end gap-3 mt-6"><button type="button" autoFocus disabled={busy} className="border px-4 py-2 rounded-lg" onClick={()=>{dialog.current?.close();setTarget(null)}}>Cancel</button><button type="button" disabled={busy||(isPermanent&&confirmCode!==target.code)} className="bg-red-600 text-white px-4 py-2 rounded-lg font-medium disabled:opacity-50" onClick={confirmDelete}>{busy?'Deleting…':isPermanent?'Delete permanently':target.kind==='school'?'Archive school':'Delete trainer'}</button></div>
    </dialog>}
  </div>
}
