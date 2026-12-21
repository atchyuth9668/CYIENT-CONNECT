'use client'
import {useEffect,useState} from 'react'
import {useStaff} from '@/components/staff-context'
import {useSchools} from '@/components/use-schools'
import {checkInTrainer,checkOutTrainer,getTodayTrainerAttendance,getTrainerAttendance} from '@/actions/attendance'
import type {TrainerAttendance} from '@/types/database'
import {MapPin,Clock} from 'lucide-react'
import AdminTrainerAttendance from '@/components/admin-trainer-attendance'
type Position={latitude:number;longitude:number;accuracy:number}
const today=()=>new Date().toLocaleDateString('en-CA',{timeZone:'Asia/Kolkata'})
export default function TrainerAttendancePage(){
 const profile=useStaff()
 if(profile.role==='admin')return <AdminTrainerAttendance/>
 if(profile.role!=='trainer')return <p>Trainer attendance access requires a trainer or administrator.</p>
 return <TrainerCheckIn/>
}
function TrainerCheckIn(){
 const profile=useStaff();const {schools,schoolId,setSchoolId,schoolError}=useSchools()
 const [record,setRecord]=useState<TrainerAttendance|null>(null),[history,setHistory]=useState<TrainerAttendance[]>([])
 const [location,setLocation]=useState<Position|null>(null),[denied,setDenied]=useState(false),[busy,setBusy]=useState(false),[notice,setNotice]=useState('')
 async function load(){if(!schoolId)return;const [r,h]=await Promise.all([getTodayTrainerAttendance(profile.id,schoolId,today()),getTrainerAttendance(profile.id,schoolId)])
 if(r.error||h.error)throw new Error(r.error?.message||h.error?.message);setRecord(r.data);setHistory(h.data||[])}
 useEffect(()=>{setRecord(null);setHistory([]);setLocation(null);if(schoolId){setBusy(true);load().catch(e=>setNotice('Error: '+e.message)).finally(()=>setBusy(false))}},[schoolId])
 async function locate(){setBusy(true);setNotice('');setLocation(null);try{const pos=await new Promise<GeolocationPosition>((resolve,reject)=>{if(!navigator.geolocation)return reject(new Error('Geolocation unavailable'));navigator.geolocation.getCurrentPosition(resolve,reject,{enableHighAccuracy:true,timeout:10000,maximumAge:0})});setLocation({latitude:pos.coords.latitude,longitude:pos.coords.longitude,accuracy:pos.coords.accuracy});setDenied(false);setNotice('Location detected.')}catch(e){setDenied(true);setNotice('Error: Location could not be detected. Enable GPS permission and retry.')}finally{setBusy(false)}}
 async function checkIn(){setBusy(true);setNotice('');try{const r=await checkInTrainer(schoolId,profile.id,profile.role,location?.latitude??null,location?.longitude??null,location?.accuracy??null,false,denied);if(!r.success)throw new Error(r.error);setRecord(r.record||null);setNotice('Check-in saved.');await load()}catch(e){setNotice('Error: '+(e instanceof Error?e.message:String(e)))}finally{setBusy(false)}}
 async function checkOut(){if(!record)return;setBusy(true);try{const r=await checkOutTrainer(record.id);if(!r.success)throw new Error(r.error);setNotice('Check-out saved.');await load()}catch(e){setNotice('Error: '+(e instanceof Error?e.message:String(e)))}finally{setBusy(false)}}
 const format=(v?:string|null)=>v?new Date(v).toLocaleString('en-IN',{timeZone:'Asia/Kolkata'}):'—'
 return <div className="space-y-5"><div><h1 className="text-2xl font-bold">Trainer attendance</h1><p className="text-slate-500">Record check-in and check-out for today (IST).</p></div>{(notice||schoolError)&&<p role="status" className="rounded-lg p-4 bg-slate-100">{notice||schoolError}</p>}
 <section className="bg-white border rounded-xl p-5 max-w-2xl space-y-4"><label className="font-medium block">School<select disabled={busy} className="block w-full rounded-lg p-2.5 border mt-1" value={schoolId} onChange={e=>setSchoolId(e.target.value)}><option value="">Select school</option>{schools.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
 <div className="rounded-lg bg-slate-50 p-4"><p className="text-sm text-slate-500">Today's status</p><p className="text-xl font-semibold">{record?.check_out_time?'Checked out':record?'Checked in':'Not checked in'}</p>{record&&<p className="text-sm mt-2">In: {format(record.check_in_time)} · Out: {format(record.check_out_time)}</p>}</div>
 {!record&&<><button disabled={busy||!schoolId} onClick={locate} className="border rounded-lg px-4 py-2 flex items-center gap-2 disabled:opacity-50"><MapPin className="w-4 h-4"/>Detect location</button>{location&&<p className="text-sm text-slate-500">GPS accuracy: ±{Math.round(location.accuracy)} m</p>}<p className="text-xs text-slate-500">You must be within the school geofence with location permission enabled.</p><button disabled={busy||!schoolId||!location} onClick={checkIn} className="bg-indigo-600 text-white px-5 py-3 rounded-lg disabled:opacity-50 flex gap-2"><Clock className="w-5 h-5"/>Check in</button></>}
 {record&&!record.check_out_time&&<button disabled={busy} onClick={checkOut} className="bg-indigo-600 text-white px-5 py-3 rounded-lg disabled:opacity-50">Check out</button>}
 {busy&&<p role="status">Working…</p>}</section>
 <section className="bg-white border rounded-xl p-5"><h2 className="font-semibold text-lg mb-3">Recent attendance</h2><div className="overflow-x-auto"><table className="w-full text-sm text-left"><thead><tr className="border-b text-slate-500"><th className="p-3">Check-in</th><th className="p-3">Check-out</th><th className="p-3">Status</th></tr></thead><tbody>{history.map(r=><tr key={r.id} className="border-b"><td className="p-3">{format(r.check_in_time)}</td><td className="p-3">{format(r.check_out_time)}</td><td className="p-3 capitalize">{r.status}</td></tr>)}</tbody></table></div>{!history.length&&<p className="text-slate-500 p-3">No attendance records.</p>}</section></div>
}
