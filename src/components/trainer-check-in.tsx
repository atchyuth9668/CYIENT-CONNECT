'use client'

import { useEffect, useRef, useState } from 'react'
import { AlertCircle, AlertTriangle, CalendarDays, CheckCircle2, Clock, Loader2, LocateFixed, MapPin, RefreshCw, ShieldCheck } from 'lucide-react'
import { checkInTrainer, checkOutTrainer, getTrainerAttendanceWorkspace } from '@/actions/attendance'
import {getAttendanceMonth} from '@/actions/attendance-policy'
import {SHIFT_START,SHIFT_END,istDay,istClock,showDay,showTime,durationLabel,reminderType,STATUS_LABEL,type AttendanceDay,type AttendanceMonth} from '@/lib/attendance-policy'
import {TrainerCalendar,RegularizationList,RequestForm,DayBadge,attendancePanel,attendanceField} from './attendance-monthly'
import { failureNotice, locationErrorNotice, requestFreshLocation, successfulCheckInNotice, type AttendanceNotice, type CheckInPosition, type TrainerAttendanceWorkspace } from '@/lib/trainer-check-in'
import { GPS_SEARCH_TIMEOUT_MS } from '@/lib/gps-settings'
import type { TrainerAttendance } from '@/types/database'

type Phase = 'idle' | 'locating' | 'verifying'
const button = 'inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed'
const dayLabel = (day: string) => new Date(day + 'T00:00:00+05:30').toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
const meters = (value: number) => value >= 1000 ? (value / 1000).toFixed(2) + ' km' : value.toFixed(value > 0 && value < 10 ? 1 : 0) + ' m'

function Notice({ notice }: { notice: AttendanceNotice }) {
  const style = {
    success: { cls: 'border-emerald-200 bg-emerald-50 text-emerald-900', icon: CheckCircle2, iconColor: 'text-emerald-600' },
    info: { cls: 'border-indigo-200 bg-indigo-50 text-indigo-900', icon: AlertCircle, iconColor: 'text-indigo-600' },
    warning: { cls: 'border-amber-200 bg-amber-50 text-amber-900', icon: AlertTriangle, iconColor: 'text-amber-600' },
    error: { cls: 'border-red-200 bg-red-50 text-red-900', icon: AlertCircle, iconColor: 'text-red-600' },
  }[notice.kind]
  const Icon = style.icon
  return <div role={notice.kind === 'error' || notice.kind === 'warning' ? 'alert' : 'status'} className={'rounded-xl border px-4 py-4 ' + style.cls}>
    <div className="flex items-start gap-3"><Icon aria-hidden="true" size={22} className={'shrink-0 mt-0.5 '+style.iconColor}/><div className="min-w-0 flex-1">
      <p className="font-semibold">{notice.title}</p><p className="mt-1 text-sm leading-relaxed">{notice.detail}</p>
      {notice.metrics && <dl className="mt-3 grid grid-cols-2 sm:grid-cols-3 gap-2 text-sm">
        {[['Distance from school', '≈ ' + meters(notice.metrics.distanceMeters)], ['Allowed radius', meters(notice.metrics.radiusMeters)], ['GPS accuracy', '±' + meters(notice.metrics.accuracyMeters)]].map(([label, value]) =>
          <div key={label} className="rounded-lg bg-white/70 px-3 py-2"><dt className="text-xs">{label}</dt><dd className="font-semibold tabular-nums mt-1">{value}</dd></div>)}
      </dl>}
      {notice.accuracyMeters !== undefined && <p className="mt-2 text-sm font-medium">Reported GPS accuracy: ±{meters(notice.accuracyMeters)} {notice.maxAccuracyMeters !== undefined ? ' · Maximum accepted: ' + meters(notice.maxAccuracyMeters) : ''}</p>}
    </div></div>
  </div>
}


export default function TrainerCheckIn() {
 const [workspace,setWorkspace]=useState<TrainerAttendanceWorkspace|null>(null),[current,setCurrent]=useState<AttendanceMonth|null>(null)
 const [month,setMonth]=useState(()=>istDay().slice(0,7)),[history,setHistory]=useState<AttendanceMonth|null>(null),[histError,setHistError]=useState(''),[histLoading,setHistLoading]=useState(false)
 const [loading,setLoading]=useState(true),[loadError,setLoadError]=useState(''),[revision,setRevision]=useState(0),[phase,setPhase]=useState<Phase>('idle'),[punchKind,setPunchKind]=useState<'in'|'out'>('in')
 const [notice,setNotice]=useState<AttendanceNotice|null>(null),[request,setRequest]=useState<AttendanceDay|null>(null),[feedback,setFeedback]=useState('')
 const [bestAccuracy,setBestAccuracy]=useState<number|null>(null),[secondsLeft,setSecondsLeft]=useState(GPS_SEARCH_TIMEOUT_MS/1000)
 const [clock,setClock]=useState(()=>new Date()),[notifications,setNotifications]=useState(false)
 const operation=useRef(false),gpsRequest=useRef<AbortController|null>(null),reminded=useRef(new Set<string>())
 useEffect(()=>()=>gpsRequest.current?.abort(),[])
 useEffect(()=>{if(phase!=='locating')return;const started=Date.now(),timer=window.setInterval(()=>setSecondsLeft(Math.max(0,Math.ceil((GPS_SEARCH_TIMEOUT_MS-(Date.now()-started))/1000))),250);return()=>window.clearInterval(timer)},[phase])
 useEffect(()=>{const tick=()=>setClock(new Date());const timer=window.setInterval(tick,30000);window.addEventListener('focus',tick);if(typeof Notification!=='undefined')setNotifications(Notification.permission==='granted');return()=>{window.clearInterval(timer);window.removeEventListener('focus',tick)}},[])
 const today=workspace?.day||istDay(clock),actualMonth=today.slice(0,7)
 useEffect(()=>{
  let live=true;setLoading(true);setLoadError('')
  getTrainerAttendanceWorkspace().then(async w=>{const data=await getAttendanceMonth(w.day.slice(0,7));if(live){setWorkspace(w);setCurrent(data)}}).catch(e=>{if(live)setLoadError(e instanceof Error?e.message:'Unable to load attendance.')}).finally(()=>{if(live)setLoading(false)})
  return()=>{live=false}
 },[revision])
 useEffect(()=>{
  if(month===actualMonth){setHistory(null);setHistError('');setHistLoading(false);return}
  let live=true;setHistLoading(true);setHistError('');setHistory(null)
  getAttendanceMonth(month).then(d=>{if(live)setHistory(d)}).catch(e=>{if(live)setHistError(e instanceof Error?e.message:String(e))}).finally(()=>{if(live)setHistLoading(false)})
  return()=>{live=false}
 },[month,actualMonth,revision])
 useEffect(()=>{if(workspace&&istDay(clock)!==workspace.day&&!operation.current){setNotice(null);setRevision(r=>r+1)}},[clock,workspace])
 const school=workspace?.school,record=workspace?.record,hasIn=!!record?.check_in_time,hasOut=!!record?.check_out_time
 const todayRow=current?.rows.find(r=>r.attendance_date===today&&r.school_id===school?.id)
 const reminder=reminderType(istClock(clock.toISOString()),hasIn,hasOut,!!todayRow?.is_working,!!todayRow?.on_leave)
 useEffect(()=>{
  if(!notifications||!reminder||typeof Notification==='undefined'||Notification.permission!=='granted')return
  const key=today+':'+reminder
  if(reminded.current.has(key))return
  try{if(localStorage.getItem('cyient-attendance-reminder:'+key))return;localStorage.setItem('cyient-attendance-reminder:'+key,'1')}catch{}
  reminded.current.add(key)
  try{new Notification(reminder==='in'?'Clock-in reminder':'Clock-out reminder',{body:reminder==='in'?'Clock in at your assigned school by 9:30 AM IST.':'Clock out at your assigned school at 4:30 PM IST.'})}catch{/* in-page reminder remains available */}
 },[notifications,reminder,today])
 const busy=phase!=='idle'
 function refresh(){if(operation.current)return;setRevision(r=>r+1)}
 async function punch(kind:'in'|'out'){
  if(operation.current||loading||!school||(kind==='in'&&(hasIn||hasOut))||(kind==='out'&&hasOut))return
  if(kind==='out'&&!hasIn&&!window.confirm('No clock-in is recorded today. Record your actual clock-out now and submit a missed clock-in regularization?'))return
  if(kind==='out'&&istClock(clock.toISOString())<SHIFT_END&&!window.confirm('This is before 4:30 PM. Your actual clock-out will be recorded as early departure. Continue?'))return
  operation.current=true;setNotice(null);setPunchKind(kind);setBestAccuracy(null);setSecondsLeft(GPS_SEARCH_TIMEOUT_MS/1000);setPhase('locating')
  const controller=new AbortController();gpsRequest.current=controller
  try{
   let position:CheckInPosition
   try{position=await requestFreshLocation(navigator.geolocation,school.max_gps_accuracy_meters,{signal:controller.signal,onProgress:best=>setBestAccuracy(best.accuracy)})}
   catch(e){const code=typeof e==='object'&&e!==null&&'code' in e&&typeof e.code==='number'?e.code:undefined;if(!controller.signal.aborted){const n=locationErrorNotice(code);setNotice({...n,detail:n.detail.replace(/Check in/g,'Clock '+kind)})}return}
   if(controller.signal.aborted)return;setPhase('verifying')
   const result=kind==='in'?await checkInTrainer(school.id,position):await checkOutTrainer(school.id,position)
   if(!result.success){const n=failureNotice(result);setNotice(kind==='out'?{...n,title:n.title.replace(/Check-in/g,'Clock-out'),detail:n.detail.replace(/Check-in/g,'Clock-out')}:n);return}
   setWorkspace(w=>w?{...w,record:result.record}:w)
   if(kind==='in'){
    const n=successfulCheckInNotice(result)
    setNotice(result.record.status==='late'?{...n,kind:'warning',title:'Clock-in recorded · late arrival',detail:'Your actual clock-in was saved at '+showTime(result.record.check_in_time)+' IST. Submit a regularization after clock-out or after 4:30 PM.'}:n)
   }else{
    const early=istClock(result.record.check_out_time)<SHIFT_END,missing=!result.record.check_in_time
    setNotice({kind:early||missing?'warning':'success',title:result.alreadyRecorded?'Clock-out already recorded':early||missing?'Clock-out recorded · regularization required':'Successfully clocked out',detail:'Actual clock-out saved at '+showTime(result.record.check_out_time)+' IST.'+(early?' Early departure.':'')+(missing?' Missing clock-in.':'')+(early||missing?' Request regularization for today.':''),metrics:result.metrics})
   }
   setRevision(r=>r+1)
  }catch{setNotice({kind:'error',title:'Punch could not be confirmed',detail:'Refresh your attendance and verify the record before retrying.'})}
  finally{gpsRequest.current=null;operation.current=false;setPhase('idle')}
 }
 const selected=month===actualMonth?current:history
 const chosenRequest=selected?.rows.find(r=>r.school_id===request?.school_id&&r.attendance_date===request?.attendance_date)
 async function enableNotifications(){if(typeof Notification==='undefined'){setFeedback('Browser notifications are not supported. In-page reminders remain active.');return}try{const permission=await Notification.requestPermission();setNotifications(permission==='granted');setFeedback(permission==='granted'?'Browser reminders enabled while the app is open.':'Notification permission not granted. In-page reminders remain active.')}catch{setFeedback('Notifications are unavailable in this browser.')}}
 return <div className="space-y-5 max-w-6xl">
  <header className="flex flex-wrap justify-between items-center gap-3"><h1>My Attendance</h1><button type="button" className={button} disabled={loading||busy} onClick={refresh}><RefreshCw size={15}/> Refresh</button></header>
  {loadError&&<div role="alert" className="rounded-lg border border-red-200 bg-red-50 text-red-800 p-4">{loadError} <button className="underline" onClick={refresh}>Retry</button></div>}
  {loading&&!workspace?<p role="status" className={attendancePanel}><Loader2 className="animate-spin inline mr-2" size={18}/> Loading attendance…</p>:!school?<div className={attendancePanel}><p className="font-medium">No active school assigned.</p><p className="text-sm text-slate-500">Contact your administrator. Your previous attendance is available in the calendar.</p></div>:<section className={attendancePanel+' space-y-4'}>
   <div className="flex justify-between flex-wrap gap-3 items-start"><div><p className="text-sm text-slate-500">{dayLabel(today)} · IST</p><h2 className="font-semibold text-xl mt-1">{school.name}</h2><p className="text-xs text-slate-500 mt-1">School radius {meters(school.geofence_radius_meters)} · GPS limit ±{meters(school.max_gps_accuracy_meters)}</p></div>{todayRow&&<DayBadge row={todayRow}/>}</div>
   <div className="grid grid-cols-2 sm:grid-cols-3 gap-3"><div className="rounded-lg bg-slate-50 p-4"><p className="text-sm text-slate-600">Clock-in</p><p className="text-xl font-bold mt-1 tabular-nums">{showTime(record?.check_in_time)}</p><p className="text-xs text-slate-500">By 9:30 AM</p>{record?.check_in_distance_meters!=null&&<p className="text-xs text-emerald-700 mt-1">GPS verified · {meters(record.check_in_distance_meters)}</p>}</div><div className="rounded-lg bg-slate-50 p-4"><p className="text-sm text-slate-600">Clock-out</p><p className="text-xl font-bold mt-1 tabular-nums">{showTime(record?.check_out_time)}</p><p className="text-xs text-slate-500">From 4:30 PM</p>{record?.check_out_distance_meters!=null&&<p className="text-xs text-emerald-700 mt-1">GPS verified · {meters(record.check_out_distance_meters)}</p>}</div><div className="rounded-lg bg-slate-50 p-4"><p className="text-sm text-slate-600">{todayRow?.status==='regularized'?'Approved duration':'Recorded duration'}</p><p className="text-xl font-bold mt-1 tabular-nums">{durationLabel(todayRow?.duration_minutes??null)}</p><p className="text-xs text-slate-500">7-hour scheduled span</p></div></div>
   {reminder&&<p role="status" className="bg-blue-50 text-blue-800 rounded-lg p-3 text-sm">{reminder==='in'?'Reminder: clock in by 9:30 AM.':'Reminder: clock out from 4:30 PM.'}</p>}
   {todayRow?.late_arrival&&todayRow.request_status!=='approved'&&<p className="rounded-lg bg-amber-50 text-amber-900 p-3 text-sm">Late arrival recorded. Submit regularization after clock-out or after 4:30 PM.</p>}
   {todayRow?.status==='missed_out'&&<p className="rounded-lg bg-amber-50 text-amber-900 p-3 text-sm">Clock-out is due. Record your actual punch or submit a missed-punch regularization.</p>}
   {todayRow?.status==='regularized'&&<p className="text-sm text-indigo-800">Approved times: {showTime(todayRow.effective_in)} – {showTime(todayRow.effective_out)}</p>}
   {notice&&<Notice notice={notice}/>}
   {busy?<div role="status" className="rounded-lg bg-indigo-50 p-3 flex gap-3 items-center text-sm text-indigo-800"><Loader2 className="animate-spin shrink-0" size={20}/><div className="flex-1"><p className="font-medium">{phase==='locating'?'Finding precise location for clock-'+punchKind+'…':'Verifying location and recording punch…'}</p>{phase==='locating'&&<><p className="text-xs">{bestAccuracy===null?'Waiting for a GPS fix':'Best accuracy ±'+meters(bestAccuracy)} · {secondsLeft}s remaining</p><progress className="w-full h-1.5 accent-indigo-600" max={GPS_SEARCH_TIMEOUT_MS/1000} value={GPS_SEARCH_TIMEOUT_MS/1000-secondsLeft}/></>}</div></div>:!hasOut&&<p className="text-sm text-slate-600 flex gap-2 items-center"><ShieldCheck size={18}/> Fresh GPS verification is required for both punches.</p>}
   <div className="flex flex-wrap gap-3">{!hasIn&&!hasOut&&<button className="ui-primary" disabled={busy||loading} onClick={()=>void punch('in')}><LocateFixed size={18}/> Clock in</button>}{!hasOut&&<button className={hasIn?'ui-primary':'ui-secondary'} disabled={busy||loading} onClick={()=>void punch('out')}><Clock size={18}/> {hasIn?'Clock out':'Clock out (missed clock-in)'}</button>}{phase==='locating'&&<button className="ui-secondary" onClick={()=>gpsRequest.current?.abort()}>Cancel GPS search</button>}{todayRow?.can_request&&<button className="ui-secondary" disabled={busy||loading} onClick={()=>{setMonth(actualMonth);setRequest(todayRow)}}>Request regularization</button>}</div>
   {hasOut&&hasIn&&todayRow?.status==='present'&&<p className="text-sm text-emerald-700 flex gap-1.5 items-center"><CheckCircle2 size={17}/> Both punches recorded.</p>}
   <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 text-xs text-slate-500"><span>Reminders are shown while the app is open.</span><button className="text-indigo-700 font-medium disabled:text-slate-500" disabled={notifications} onClick={()=>void enableNotifications()}>{notifications?'Browser reminders enabled':'Enable browser reminders'}</button></div>
  </section>}
  {feedback&&<p role="status" className="text-sm text-indigo-800">{feedback}</p>}
  <div className="flex items-center justify-between gap-3"><label className="text-sm font-medium">Attendance month<input type="month" className={attendanceField+' mt-1'} value={month} max={actualMonth} min="2000-01" onChange={e=>{if(e.target.value){setRequest(null);setMonth(e.target.value)}}}/></label>{selected&&<p className="text-xs text-slate-500 text-right">Month-end deadline: {showDay(selected.month_end)} IST</p>}</div>
  {histError?<p role="alert" className="rounded-lg bg-red-50 text-red-800 p-4">{histError} <button className="underline" onClick={refresh}>Retry</button></p>:histLoading||!selected?<p role="status" className="text-slate-500">Loading monthly attendance…</p>:<>
   {request&&chosenRequest?.can_request&&<RequestForm key={request.school_id+request.attendance_date} row={chosenRequest} deadline={selected.month_end} onClose={()=>setRequest(null)} onSaved={()=>{setRequest(null);setFeedback('Regularization submitted for admin review.');refresh()}}/>}
   <TrainerCalendar data={selected} month={month} onRequest={row=>{setRequest(row);setFeedback('');window.setTimeout(()=>document.querySelector('form[aria-label="regularization"]')?.scrollIntoView({block:'start'}),0)}}/>
   <RegularizationList requests={selected.requests} today={selected.today} admin={false} onRefresh={refresh}/>
  </>}
 </div>
}
