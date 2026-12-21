'use client'
import {useEffect,useState, type FormEvent} from 'react'
import {useStaff} from '@/components/staff-context'
import {getDirectory,saveSchool,saveStaff,linkStaffLogin} from '@/actions/management'

const input='w-full border border-slate-300 rounded-lg p-2.5 text-sm'
const button='bg-indigo-600 text-white rounded-lg px-4 py-2 font-medium disabled:opacity-50'
const blankSchool={id:undefined as string|undefined,name:'',code:'',city:'',address:'',maps_url:'',latitude:'',longitude:'',geofence_radius_meters:'100',is_active:true}
const blankStaff={id:undefined as string|undefined,school_id:'',full_name:'',phone:'',email:'',role:'trainer' as 'trainer'|'service_provider',is_active:true}
export default function SchoolsPage(){
  const profile=useStaff()
  const [directory,setDirectory]=useState<{schools:any[];staff:any[]}>({schools:[],staff:[]})
  const [school,setSchool]=useState(blankSchool)
  const [staff,setStaff]=useState(blankStaff)
  const [busy,setBusy]=useState(false)
  const [notice,setNotice]=useState('')
  const [filter,setFilter]=useState('')
  async function load(){try{setDirectory(await getDirectory())}catch(e){setNotice('Error: '+(e instanceof Error?e.message:String(e)))}}
  useEffect(()=>{if(profile.role==='admin')void load()},[profile.role])
  async function handleSchool(e:FormEvent){e.preventDefault();setBusy(true);setNotice('');try{
    if(school.latitude.trim()===''||school.longitude.trim()==='')throw new Error('Enter the school GPS coordinates.')
    const r=await saveSchool({...school,latitude:Number(school.latitude),longitude:Number(school.longitude),geofence_radius_meters:Number(school.geofence_radius_meters)})
    if(!r.success)throw new Error(r.error)
    setNotice('School saved. You can now assign a trainer.');setSchool(blankSchool);setStaff(s=>({...s,school_id:r.id!}));await load()
  }catch(e){setNotice('Error: '+(e instanceof Error?e.message:String(e)))}finally{setBusy(false)}}
  async function handleStaff(e:FormEvent){e.preventDefault();setBusy(true);setNotice('');try{
    const r=await saveStaff(staff);if(!r.success)throw new Error(r.error)
    setNotice('Staff profile saved. Link an existing login if needed.');setStaff({...blankStaff,school_id:staff.school_id});await load()
  }catch(e){setNotice('Error: '+(e instanceof Error?e.message:String(e)))}finally{setBusy(false)}}
  async function link(id:string,email:string){setBusy(true);try{const r=await linkStaffLogin(id,email);if(!r.success)throw new Error(r.error);setNotice('Login linked.');await load()}catch(e){setNotice('Error: '+(e instanceof Error?e.message:String(e)))}finally{setBusy(false)}}
  if(profile.role!=='admin')return <p role="alert">Administrator access required.</p>
  return <div className="space-y-6">
    <div><h1 className="text-2xl font-bold">Schools & staff</h1><p className="text-slate-500">Create schools, set location and assign trainers or service providers.</p></div>
    {notice&&<p role="status" className={'rounded-lg p-4 '+(notice.startsWith('Error:')?'bg-red-50 text-red-700':'bg-green-50 text-green-700')}>{notice}</p>}
    <div className="grid xl:grid-cols-2 gap-5">
      <form onSubmit={handleSchool} className="bg-white border rounded-xl border-slate-200 p-5 grid sm:grid-cols-2 gap-3">
        <h2 className="font-semibold text-lg sm:col-span-2">{school.id?'Edit school':'Create school'}</h2>
        {([['name','School name'],['code','School code'],['city','City / location'],['address','Address'],['maps_url','Google Maps link'],['latitude','Latitude'],['longitude','Longitude'],['geofence_radius_meters','Geofence radius (m)']] as const).map(([k,label])=><label key={k} className="text-sm font-medium">{label}<input className={input+' mt-1'} value={school[k]} required={['name','code','latitude','longitude','geofence_radius_meters'].includes(k)} type={k==='maps_url'?'url':['latitude','longitude','geofence_radius_meters'].includes(k)?'number':'text'} step={['latitude','longitude'].includes(k)?'any':undefined} onChange={e=>setSchool(s=>({...s,[k]:e.target.value}))}/></label>)}
        <label className="flex items-center gap-2"><input type="checkbox" checked={school.is_active} onChange={e=>setSchool(s=>({...s,is_active:e.target.checked}))}/> Active</label>
        <div className="flex gap-2 sm:col-span-2"><button disabled={busy} className={button}>{school.id?'Save school':'Create school'}</button><button type="button" onClick={()=>setSchool(blankSchool)} className="border px-4 py-2 rounded-lg">Clear</button></div>
      </form>
      <form onSubmit={handleStaff} className="bg-white border rounded-xl border-slate-200 p-5 grid gap-3">
        <h2 className="font-semibold text-lg">{staff.id?'Edit staff':'Assign staff'}</h2>
        <label className="text-sm font-medium">School<select required className={input+' mt-1'} value={staff.school_id} onChange={e=>setStaff(s=>({...s,school_id:e.target.value}))}><option value="">Select school</option>{directory.schools.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
        <label className="text-sm font-medium">Staff role<select className={input+' mt-1'} value={staff.role} onChange={e=>setStaff(s=>({...s,role:e.target.value as typeof staff.role}))}><option value="trainer">Trainer</option><option value="service_provider">Service provider</option></select></label>
        <label className="text-sm font-medium">Full name<input required className={input+' mt-1'} value={staff.full_name} onChange={e=>setStaff(s=>({...s,full_name:e.target.value}))}/></label>
        <label className="text-sm font-medium">Mobile number<input type="tel" className={input+' mt-1'} value={staff.phone} onChange={e=>setStaff(s=>({...s,phone:e.target.value}))}/></label>
        <label className="text-sm font-medium">Login email<input type="email" className={input+' mt-1'} value={staff.email} onChange={e=>setStaff(s=>({...s,email:e.target.value}))}/></label>
        <label className="flex items-center gap-2"><input type="checkbox" checked={staff.is_active} onChange={e=>setStaff(s=>({...s,is_active:e.target.checked}))}/> Active</label>
        <div className="flex gap-2"><button className={button} disabled={busy}>Save staff</button><button type="button" onClick={()=>setStaff(blankStaff)} className="border px-4 py-2 rounded-lg">Clear</button></div>
        <p className="text-xs text-slate-500">For new login accounts, create the user in Supabase Authentication, then use Link login below.</p>
      </form>
    </div>
    <section className="bg-white rounded-xl border border-slate-200 p-5"><div className="flex flex-wrap justify-between items-center gap-3 mb-4"><h2 className="font-semibold text-lg">School directory</h2><input placeholder="Search schools" aria-label="Search schools" className="border rounded-lg p-2" value={filter} onChange={e=>setFilter(e.target.value)}/></div>
      <div className="overflow-x-auto"><table className="w-full text-sm text-left"><thead className="text-slate-500 border-b"><tr>{['School','Location','Status','Trainers','Actions'].map(h=><th key={h} className="p-3">{h}</th>)}</tr></thead><tbody>{directory.schools.filter(s=>(s.name+' '+s.code+' '+(s.city||'')).toLowerCase().includes(filter.toLowerCase())).map(s=><tr key={s.id} className="border-b border-slate-100"><td className="p-3 font-medium">{s.name}<p className="text-xs text-slate-500">{s.code}</p></td><td className="p-3">{s.city||s.address||'—'}{s.maps_url?.startsWith('https://')&&<a className="block text-indigo-600" href={s.maps_url} target="_blank" rel="noreferrer">Open map</a>}</td><td className="p-3">{s.is_active?'Active':'Inactive'}</td><td className="p-3">{directory.staff.filter(t=>t.school_id===s.id&&t.role==='trainer'&&t.is_active).length}</td><td className="p-3"><button className="text-indigo-600 font-medium" onClick={()=>setSchool({...s,city:s.city||'',address:s.address||'',maps_url:s.maps_url||'',latitude:String(s.latitude),longitude:String(s.longitude),geofence_radius_meters:String(s.geofence_radius_meters)})}>Edit</button></td></tr>)}</tbody></table></div>
      {!directory.schools.length&&<p className="p-4 text-slate-500">No schools yet.</p>}
    </section>
    <section className="bg-white rounded-xl border border-slate-200 p-5"><h2 className="font-semibold text-lg mb-4">Staff directory</h2><div className="overflow-x-auto"><table className="w-full text-sm text-left"><thead className="text-slate-500 border-b"><tr>{['Name','School','Contact','Role','Login','Actions'].map(h=><th key={h} className="p-3">{h}</th>)}</tr></thead><tbody>{directory.staff.map(s=><tr key={s.id} className="border-b border-slate-100"><td className="p-3 font-medium">{s.full_name}</td><td className="p-3">{directory.schools.find(x=>x.id===s.school_id)?.name||'Unassigned'}</td><td className="p-3">{s.phone||'—'}<p className="text-xs">{s.email||''}</p></td><td className="p-3">{s.role.replace('_',' ')} / {s.is_active?'Active':'Inactive'}</td><td className="p-3">{s.user_id?'Linked':'Not linked'}</td><td className="p-3 space-x-3"><button className="text-indigo-600" onClick={()=>setStaff({...s,email:s.email||'',phone:s.phone||'',school_id:s.school_id||''})}>Edit</button>{!s.user_id&&s.email&&<button disabled={busy} className="text-indigo-600" onClick={()=>link(s.id,s.email)}>Link login</button>}</td></tr>)}</tbody></table></div>{!directory.staff.length&&<p className="p-4 text-slate-500">No staff assigned yet.</p>}</section>
  </div>
}
