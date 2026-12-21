'use client'
import {useEffect,useState, type FormEvent} from 'react'
import {useStaff} from '@/components/staff-context'
import {getDirectory,saveSchool,saveStaff,linkStaffLogin} from '@/actions/management'

const input='w-full border border-slate-300 rounded-lg p-2.5 text-sm'
const button='bg-indigo-600 text-white rounded-lg px-4 py-2 font-medium disabled:opacity-50'
const blankSchool={id:undefined as string|undefined,name:'',code:'',city:'',address:'',maps_url:'',geofence_radius_meters:'100',is_active:true}
const blankTrainer={full_name:'',phone:'',email:''}
const blankStaff={id:undefined as string|undefined,school_id:'',full_name:'',phone:'',email:'',role:'trainer' as 'trainer'|'service_provider',is_active:true}
export default function SchoolsPage(){
  const profile=useStaff()
  const [directory,setDirectory]=useState<{schools:any[];staff:any[]}>({schools:[],staff:[]})
  const [school,setSchool]=useState(blankSchool)
  const [trainer,setTrainer]=useState(blankTrainer)
  const [staff,setStaff]=useState(blankStaff)
  const [showStaffForm,setShowStaffForm]=useState(false)
  const [busy,setBusy]=useState(false)
  const [notice,setNotice]=useState('')
  const [filter,setFilter]=useState('')
  async function load(){try{setDirectory(await getDirectory())}catch(e){setNotice('Error: '+(e instanceof Error?e.message:String(e)))}}
  useEffect(()=>{if(profile.role==='admin')void load()},[profile.role])
  async function handleSchool(e:FormEvent){e.preventDefault();setBusy(true);setNotice('');try{
    const r=await saveSchool({...school,geofence_radius_meters:Number(school.geofence_radius_meters),trainer:school.id?undefined:trainer})
    if(!r.success)throw new Error(r.error)
    setNotice(school.id?'School updated.':'School created and trainer assigned successfully.');setSchool(blankSchool);setTrainer(blankTrainer);setStaff(s=>({...s,school_id:r.id!}));await load()
  }catch(e){setNotice('Error: '+(e instanceof Error?e.message:String(e)))}finally{setBusy(false)}}
  async function handleStaff(e:FormEvent){e.preventDefault();setBusy(true);setNotice('');try{
    const r=await saveStaff(staff);if(!r.success)throw new Error(r.error)
    setNotice('Staff profile saved. Link an existing login if needed.');setStaff({...blankStaff,school_id:staff.school_id});await load()
  }catch(e){setNotice('Error: '+(e instanceof Error?e.message:String(e)))}finally{setBusy(false)}}
  async function link(id:string,email:string){setBusy(true);try{const r=await linkStaffLogin(id,email);if(!r.success)throw new Error(r.error);setNotice('Login linked.');await load()}catch(e){setNotice('Error: '+(e instanceof Error?e.message:String(e)))}finally{setBusy(false)}}
  if(profile.role!=='admin')return <p role="alert">Administrator access required.</p>
  return <div className="space-y-6">
    <div><h1 className="text-2xl font-bold">Schools & staff</h1><p className="text-slate-500">Create a school and assign its trainer in one step.</p></div>
    {notice&&<p role="status" className={'rounded-lg p-4 '+(notice.startsWith('Error:')?'bg-red-50 text-red-700':'bg-green-50 text-green-700')}>{notice}</p>}
    <form onSubmit={handleSchool} className="bg-white border rounded-xl border-slate-200 p-5 sm:p-6">
      <h2 className="font-semibold text-lg mb-5">{school.id?'Edit school':'Create school & assign trainer'}</h2>
      <div className={'grid gap-6 '+(!school.id?'lg:grid-cols-2':'')}>
        <fieldset className="grid sm:grid-cols-2 gap-3 min-w-0">
          <legend className="font-semibold text-slate-700 mb-3">School details</legend>
          {([['name','School name'],['code','School code'],['city','City / location'],['address','Address']] as const).map(([k,label])=><label key={k} className="text-sm font-medium">{label}<input className={input+' mt-1'} value={school[k]} required={['name','code'].includes(k)} onChange={e=>setSchool(s=>({...s,[k]:e.target.value}))}/></label>)}
          <label className="text-sm font-medium sm:col-span-2">Google Maps link<input className={input+' mt-1'} value={school.maps_url} required={!school.id} type="url" placeholder="https://maps.app.goo.gl/…" onChange={e=>setSchool(s=>({...s,maps_url:e.target.value}))}/><span className="block mt-1 text-xs font-normal text-slate-500">Share the school’s exact map pin for automatic GPS location. No manual coordinates needed.</span></label>
          <label className="text-sm font-medium">Geofence radius (m)<input className={input+' mt-1'} value={school.geofence_radius_meters} required min={10} type="number" step="1" onChange={e=>setSchool(s=>({...s,geofence_radius_meters:e.target.value}))}/></label>
          <label className="flex items-center gap-2 self-end py-2.5"><input type="checkbox" checked={school.is_active} onChange={e=>setSchool(s=>({...s,is_active:e.target.checked}))}/> Active</label>
        </fieldset>
        {!school.id&&<fieldset className="grid gap-3 content-start min-w-0 lg:border-l lg:border-slate-200 lg:pl-6">
          <legend className="font-semibold text-slate-700 mb-3">Trainer details</legend>
          <label className="text-sm font-medium">Trainer name<input required className={input+' mt-1'} value={trainer.full_name} onChange={e=>setTrainer(t=>({...t,full_name:e.target.value}))}/></label>
          <label className="text-sm font-medium">Trainer mobile number<input required type="tel" className={input+' mt-1'} value={trainer.phone} onChange={e=>setTrainer(t=>({...t,phone:e.target.value}))}/></label>
          <label className="text-sm font-medium">Trainer login email (optional)<input type="email" className={input+' mt-1'} value={trainer.email} onChange={e=>setTrainer(t=>({...t,email:e.target.value}))}/></label>
          <p className="text-xs text-slate-500">The trainer is assigned automatically. Link an existing Supabase login from the staff directory to enable sign-in.</p>
        </fieldset>}
      </div>
      <div className="flex flex-wrap gap-2 mt-6 pt-4 border-t border-slate-100"><button disabled={busy} className={button}>{busy?'Saving…':school.id?'Save school':'Create school & trainer'}</button><button disabled={busy} type="button" onClick={()=>{setSchool(blankSchool);setTrainer(blankTrainer)}} className="border px-4 py-2 rounded-lg">{school.id?'Cancel edit':'Clear'}</button></div>
    </form>
    <div className="bg-white border rounded-xl border-slate-200 p-5">
      <button type="button" className="flex items-center justify-between w-full text-left font-semibold" aria-expanded={showStaffForm} onClick={()=>setShowStaffForm(v=>!v)}>{staff.id?'Edit staff':'Manage additional staff'}<span aria-hidden="true">{showStaffForm?'−':'+'}</span></button>
      {showStaffForm&&<form onSubmit={handleStaff} className="grid sm:grid-cols-2 gap-3 mt-4">
        <label className="text-sm font-medium">School<select required className={input+' mt-1'} value={staff.school_id} onChange={e=>setStaff(s=>({...s,school_id:e.target.value}))}><option value="">Select school</option>{directory.schools.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
        <label className="text-sm font-medium">Staff role<select className={input+' mt-1'} value={staff.role} onChange={e=>setStaff(s=>({...s,role:e.target.value as typeof staff.role}))}><option value="trainer">Trainer</option><option value="service_provider">Service provider</option></select></label>
        <label className="text-sm font-medium">Full name<input required className={input+' mt-1'} value={staff.full_name} onChange={e=>setStaff(s=>({...s,full_name:e.target.value}))}/></label>
        <label className="text-sm font-medium">Mobile number<input type="tel" className={input+' mt-1'} value={staff.phone} onChange={e=>setStaff(s=>({...s,phone:e.target.value}))}/></label>
        <label className="text-sm font-medium">Login email<input type="email" className={input+' mt-1'} value={staff.email} onChange={e=>setStaff(s=>({...s,email:e.target.value}))}/></label>
        <label className="flex items-center gap-2"><input type="checkbox" checked={staff.is_active} onChange={e=>setStaff(s=>({...s,is_active:e.target.checked}))}/> Active</label>
        <div className="flex gap-2"><button className={button} disabled={busy}>Save staff</button><button type="button" onClick={()=>setStaff(blankStaff)} className="border px-4 py-2 rounded-lg">Clear</button></div>
        <p className="text-xs text-slate-500">For new login accounts, create the user in Supabase Authentication, then use Link login below.</p>
      </form>}
    </div>
    <section className="bg-white rounded-xl border border-slate-200 p-5"><div className="flex flex-wrap justify-between items-center gap-3 mb-4"><h2 className="font-semibold text-lg">School directory</h2><input placeholder="Search schools" aria-label="Search schools" className="border rounded-lg p-2" value={filter} onChange={e=>setFilter(e.target.value)}/></div>
      <div className="overflow-x-auto"><table className="w-full text-sm text-left"><thead className="text-slate-500 border-b"><tr>{['School','Location','Status','Trainers','Actions'].map(h=><th key={h} className="p-3">{h}</th>)}</tr></thead><tbody>{directory.schools.filter(s=>(s.name+' '+s.code+' '+(s.city||'')).toLowerCase().includes(filter.toLowerCase())).map(s=><tr key={s.id} className="border-b border-slate-100"><td className="p-3 font-medium">{s.name}<p className="text-xs text-slate-500">{s.code}</p></td><td className="p-3">{s.city||s.address||'—'}{s.maps_url?.startsWith('https://')&&<a className="block text-indigo-600" href={s.maps_url} target="_blank" rel="noreferrer">Open map</a>}</td><td className="p-3">{s.is_active?'Active':'Inactive'}</td><td className="p-3">{directory.staff.filter(t=>t.school_id===s.id&&t.role==='trainer'&&t.is_active).length}</td><td className="p-3"><button className="text-indigo-600 font-medium" onClick={()=>setSchool({id:s.id,name:s.name,code:s.code,city:s.city||'',address:s.address||'',maps_url:s.maps_url||'',geofence_radius_meters:String(s.geofence_radius_meters),is_active:s.is_active})}>Edit</button></td></tr>)}</tbody></table></div>
      {!directory.schools.length&&<p className="p-4 text-slate-500">No schools yet.</p>}
    </section>
    <section className="bg-white rounded-xl border border-slate-200 p-5"><h2 className="font-semibold text-lg mb-4">Staff directory</h2><div className="overflow-x-auto"><table className="w-full text-sm text-left"><thead className="text-slate-500 border-b"><tr>{['Name','School','Contact','Role','Login','Actions'].map(h=><th key={h} className="p-3">{h}</th>)}</tr></thead><tbody>{directory.staff.map(s=><tr key={s.id} className="border-b border-slate-100"><td className="p-3 font-medium">{s.full_name}</td><td className="p-3">{directory.schools.find(x=>x.id===s.school_id)?.name||'Unassigned'}</td><td className="p-3">{s.phone||'—'}<p className="text-xs">{s.email||''}</p></td><td className="p-3">{s.role.replace('_',' ')} / {s.is_active?'Active':'Inactive'}</td><td className="p-3">{s.user_id?'Linked':'Not linked'}</td><td className="p-3 space-x-3"><button className="text-indigo-600" onClick={()=>{setStaff({...s,email:s.email||'',phone:s.phone||'',school_id:s.school_id||''});setShowStaffForm(true)}}>Edit</button>{!s.user_id&&s.email&&<button disabled={busy} className="text-indigo-600" onClick={()=>link(s.id,s.email)}>Link login</button>}</td></tr>)}</tbody></table></div>{!directory.staff.length&&<p className="p-4 text-slate-500">No staff assigned yet.</p>}</section>
  </div>
}
