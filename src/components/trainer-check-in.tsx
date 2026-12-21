'use client'

import { useEffect, useRef, useState } from 'react'
import { AlertCircle, AlertTriangle, CalendarDays, CheckCircle2, Clock, Loader2, LocateFixed, MapPin, RefreshCw, ShieldCheck } from 'lucide-react'
import { checkInTrainer, checkOutTrainer, getTrainerAttendanceWorkspace } from '@/actions/attendance'
import { failureNotice, locationErrorNotice, requestFreshLocation, successfulCheckInNotice, type AttendanceNotice, type CheckInPosition, type TrainerAttendanceWorkspace } from '@/lib/trainer-check-in'
import { GPS_SEARCH_TIMEOUT_MS } from '@/lib/gps-settings'
import type { TrainerAttendance } from '@/types/database'

type Phase = 'idle' | 'locating' | 'verifying' | 'checking-out'
const button = 'inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed'
const time = (value?: string | null) => value ? new Date(value).toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit' }) : '—'
const date = (value?: string | null) => value ? new Date(value).toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', year: 'numeric' }) : '—'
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
  const [workspace, setWorkspace] = useState<TrainerAttendanceWorkspace | null>(null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [phase, setPhase] = useState<Phase>('idle')
  const [notice, setNotice] = useState<AttendanceNotice | null>(null)
  const [revision, setRevision] = useState(0)
  const operation = useRef(false)
  const gpsRequest = useRef<AbortController | null>(null)
  const [bestAccuracy, setBestAccuracy] = useState<number | null>(null)
  const [secondsLeft, setSecondsLeft] = useState(GPS_SEARCH_TIMEOUT_MS / 1000)

  useEffect(() => () => gpsRequest.current?.abort(), [])
  useEffect(() => {
    if (phase !== 'locating') return
    const started = Date.now()
    const timer = window.setInterval(() => setSecondsLeft(Math.max(0, Math.ceil((GPS_SEARCH_TIMEOUT_MS - (Date.now() - started)) / 1000))), 250)
    return () => window.clearInterval(timer)
  }, [phase])

  useEffect(() => {
    let current = true
    setLoading(true); setLoadError('')
    getTrainerAttendanceWorkspace().then(data => {
      if (current) setWorkspace(data)
    }).catch(e => {
      if (current) {setWorkspace(null);setLoadError(e instanceof Error ? e.message : 'Unable to load your attendance.')}
    }).finally(() => {if (current) setLoading(false)})
    return () => {current = false}
  }, [revision])

  const day = workspace?.day
  useEffect(() => {
    if (!day) return
    const checkDay = () => {
      if (!operation.current && new Date().toLocaleDateString('en-CA',{timeZone:'Asia/Kolkata'}) !== day) {
        setNotice(null);setRevision(r=>r+1)
      }
    }
    const timer = window.setInterval(checkDay, 30000)
    window.addEventListener('focus',checkDay)
    return () => {window.clearInterval(timer);window.removeEventListener('focus',checkDay)}
  }, [day])

  const school = workspace?.school
  const record = workspace?.record
  const busy = phase !== 'idle'
  const status = record?.check_out_time ? 'Complete' : record?.check_in_time ? 'Checked in' : 'Not checked in'
  const hasCheckIn = !!record?.check_in_time
  const hasCheckOut = !!record?.check_out_time

  function saveRecord(updated: TrainerAttendance) {
    setWorkspace(w => w ? {...w, day: updated.check_in_time ? new Date(updated.check_in_time).toLocaleDateString('en-CA',{timeZone:'Asia/Kolkata'}) : w.day, record: updated, history: [updated, ...w.history.filter(r => r.id !== updated.id)].slice(0,30)} : w)
  }
  function refresh() {
    if (operation.current || loading) return
    setNotice(null)
    setRevision(r => r + 1)
  }

  async function checkIn() {
    if (operation.current || loading || !school || hasCheckIn) return
    operation.current = true
    setNotice(null); setBestAccuracy(null); setSecondsLeft(GPS_SEARCH_TIMEOUT_MS / 1000); setPhase('locating')
    const controller = new AbortController()
    gpsRequest.current = controller
    try {
      let position: CheckInPosition
      try {
        position = await requestFreshLocation(navigator.geolocation, school.max_gps_accuracy_meters, {
          signal: controller.signal,
          onProgress: best => setBestAccuracy(best.accuracy),
        })
      }
      catch (e) {
        const code = typeof e === 'object' && e !== null && 'code' in e && typeof e.code === 'number' ? e.code : undefined
        if (!controller.signal.aborted) setNotice(locationErrorNotice(code))
        return
      }
      if (controller.signal.aborted) return
      setPhase('verifying')
      const result = await checkInTrainer(school.id, position)
      if (!result.success) { setNotice(failureNotice(result)); return }
      saveRecord(result.record)
      setNotice(successfulCheckInNotice(result))
    } catch { setNotice(failureNotice({success:false,code:'unconfirmed'})) }
    finally { gpsRequest.current = null; operation.current = false; setPhase('idle') }
  }

  async function checkOut() {
    if (operation.current || loading || !record?.check_in_time || record.check_out_time) return
    operation.current = true; setNotice(null); setPhase('checking-out')
    try {
      const result = await checkOutTrainer(record.id)
      if (!result.success || !result.data) throw new Error('Checkout not confirmed')
      const updated = result.data as TrainerAttendance
      saveRecord(updated)
      setNotice({kind:'success',title:'Successfully checked out!',detail:'Your check-out was recorded at ' + time(updated.check_out_time) + ' IST. Your attendance for today is complete.'})
    } catch {
      setNotice({kind:'error', title:'Check-out could not be confirmed', detail:'Refresh your attendance to verify the record before trying again.'})
    } finally { operation.current = false; setPhase('idle') }
  }

  const statusColor = hasCheckOut || hasCheckIn ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-600'
  return <div className="space-y-5 max-w-5xl">
    <header className="flex flex-wrap items-center justify-between gap-3">
      <div><h1 className="text-2xl font-bold">Trainer attendance</h1><p className="text-slate-500 mt-1">Check in at your assigned school and track your daily attendance.</p></div>
      <button type="button" className={button} disabled={loading || busy} onClick={refresh}><RefreshCw aria-hidden="true" size={15}/> Refresh</button>
    </header>

    {loading ? <div role="status" className="flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white p-10 text-sm text-slate-500"><Loader2 className="animate-spin" size={18}/> Loading attendance…</div> :
      loadError ? <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-5 text-red-800"><p className="font-semibold">Attendance unavailable</p><p className="text-sm mt-1">{loadError}</p><button type="button" className={button+' mt-3'} onClick={refresh}>Try again</button></div> :
      !school ? <div className="rounded-xl border border-slate-200 bg-white p-8 text-center"><MapPin size={30} className="mx-auto text-slate-400 mb-3" aria-hidden="true"/><h2 className="font-semibold text-slate-900">No active school assigned</h2><p className="text-slate-500 text-sm mt-2">Contact your administrator to assign an active school before checking in.</p></div> :
      <section className="rounded-xl border border-slate-200 bg-white overflow-hidden" aria-label="Today’s attendance">
        <div className="border-b border-slate-100 p-5 sm:p-6 flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-3"><span className="rounded-xl p-3 bg-indigo-50 text-indigo-600"><MapPin size={22} aria-hidden="true"/></span><div><p className="text-xs font-medium text-slate-500">Assigned school</p><h2 className="mt-1 text-xl font-semibold text-slate-900">{school.name}</h2><p className="mt-1 text-sm text-slate-500">Allowed radius: {meters(school.geofence_radius_meters)} · GPS limit: ±{meters(school.max_gps_accuracy_meters)}</p></div></div>
          <span className={'rounded-full px-3 py-1.5 text-sm font-semibold flex gap-1.5 items-center '+statusColor}>{hasCheckIn ? <CheckCircle2 size={15}/> : <Clock size={15}/>} {status}</span>
        </div>
        <div className="p-5 sm:p-6 space-y-5">
          <div className="flex items-center gap-2 text-sm font-medium text-slate-600"><CalendarDays size={17} className="text-slate-400" aria-hidden="true"/>{workspace && dayLabel(workspace.day)} <span className="text-xs text-slate-400">· IST</span></div>
          <div className="grid grid-cols-2 gap-3">
            <div className="bg-slate-50 border border-slate-100 rounded-xl p-4"><div className="text-sm text-slate-500">Check-in time</div><p className="font-bold tabular-nums text-xl sm:text-2xl mt-2 text-slate-900">{time(record?.check_in_time)}</p>{record?.check_in_distance_meters != null && <p className="text-xs mt-1 text-slate-500">≈ {meters(record.check_in_distance_meters)} from school</p>}</div>
            <div className="bg-slate-50 border border-slate-100 rounded-xl p-4"><div className="text-sm text-slate-500">Check-out time</div><p className="font-bold tabular-nums text-xl sm:text-2xl mt-2 text-slate-900">{time(record?.check_out_time)}</p>{hasCheckOut && <p className="text-xs mt-1 text-slate-500">Attendance complete</p>}</div>
          </div>
          {notice && <Notice notice={notice}/>}
          {!hasCheckIn && <>
            {busy ? <div role="status" className="rounded-lg bg-indigo-50 px-4 py-3 flex items-center gap-3 text-indigo-800 text-sm"><Loader2 className="animate-spin shrink-0" size={19}/><div className="flex-1"><p className="font-medium">{phase === 'locating' ? 'Finding your precise location…' : 'Verifying school region and recording attendance…'}</p>
              {phase === 'locating' && <><p className="mt-1 text-xs">{bestAccuracy === null ? 'Waiting for a GPS fix' : 'Best GPS accuracy: ±' + meters(bestAccuracy)} · Target: ±{meters(school.max_gps_accuracy_meters)} or better · Up to {secondsLeft}s remaining</p><progress aria-label="GPS search elapsed" className="block mt-2 w-full h-1.5 accent-indigo-600" max={GPS_SEARCH_TIMEOUT_MS / 1000} value={GPS_SEARCH_TIMEOUT_MS / 1000 - secondsLeft}/></>}
              </div></div> :
              <div className="flex items-start gap-2 text-sm text-slate-600"><ShieldCheck size={18} className="text-indigo-600 shrink-0" aria-hidden="true"/><p>Check in using your current GPS location. Allow location access when prompted and remain inside the school’s allowed radius.</p></div>}
            <button disabled={busy} type="button" onClick={checkIn} className="w-full sm:w-auto min-w-48 inline-flex justify-center items-center gap-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white px-6 py-3 font-semibold disabled:opacity-60 disabled:cursor-not-allowed">
              {busy?<Loader2 size={19} className="animate-spin"/>:<LocateFixed size={20}/>}
              {phase === 'locating' ? 'Finding location…' : phase === 'verifying' ? 'Verifying…' : 'Check in'}
            </button>
            {phase === 'locating' && <button type="button" className={button+' sm:ml-2'} onClick={()=>gpsRequest.current?.abort()}>Cancel GPS search</button>}
          </>}
          {hasCheckIn && !hasCheckOut && <button type="button" onClick={checkOut} disabled={busy} className="w-full sm:w-auto inline-flex justify-center items-center gap-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white px-6 py-3 font-semibold disabled:opacity-60">{busy?<Loader2 className="animate-spin" size={18}/>:<Clock size={18}/>} {busy?'Recording check-out…':'Check out'}</button>}
          {hasCheckOut && !notice && <div role="status" className="flex items-center gap-2 rounded-lg bg-emerald-50 p-3 font-medium text-emerald-800 text-sm"><CheckCircle2 size={18}/> Today's attendance has been completed.</div>}
        </div>
      </section>}
    {!loading && school && workspace && <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
      <div className="p-5 border-b border-slate-100"><h2 className="text-lg font-semibold text-slate-900">Recent attendance</h2><p className="text-xs text-slate-500 mt-1">Latest 30 records · Times shown in IST</p></div>
      {workspace.history.length ? <div className="overflow-x-auto"><table className="w-full text-sm text-left whitespace-nowrap">
        <thead className="text-slate-500 bg-slate-50"><tr>{['Date', 'Check-in', 'Check-out', 'Status'].map(h=><th key={h} scope="col" className="px-4 py-3 font-medium">{h}</th>)}</tr></thead>
        <tbody className="divide-y divide-slate-100">{workspace.history.map(row=><tr key={row.id}><td className="px-4 py-3 font-medium">{date(row.check_in_time || row.created_at)}</td><td className="px-4 py-3 tabular-nums">{time(row.check_in_time)}</td><td className="px-4 py-3 tabular-nums">{time(row.check_out_time)}{row.check_out_time && date(row.check_out_time)!==date(row.check_in_time) && <p className="text-xs text-slate-500">{date(row.check_out_time)}</p>}</td><td className="px-4 py-3"><span className={'capitalize text-xs rounded-full px-2.5 py-1 font-medium '+(row.status==='present'?'bg-emerald-50 text-emerald-700':row.status==='late'?'bg-amber-50 text-amber-700':'bg-red-50 text-red-700')}>{row.status}</span></td></tr>)}</tbody>
      </table></div>:<div className="p-7 text-center text-slate-500 text-sm">No attendance records yet. Your check-in and check-out history will appear here.</div>}
    </section>}
  </div>
}
