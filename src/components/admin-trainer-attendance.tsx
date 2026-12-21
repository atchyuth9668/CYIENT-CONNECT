'use client'

import { useEffect, useState } from 'react'
import { CalendarDays, ChevronLeft, ChevronRight, RefreshCw, Users } from 'lucide-react'
import { getAdminAttendanceOptions, getAdminAttendancePage } from '@/actions/admin-attendance'
import { ATTENDANCE_PAGE_SIZE, type AttendanceFilters, type AttendanceRow } from '@/lib/admin-attendance'

const emptyFilters: AttendanceFilters = { schoolId: '', trainerId: '', from: '', to: '', status: 'all', page: 0 }
const field = 'mt-1 block w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-100'
const button = 'inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed'
const date = (value: string) => new Date(value).toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', year: 'numeric' })
const time = (value: string | null) => value ? new Date(value).toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit' }) : '—'
const state = (value: { deleted_at: string | null; is_active: boolean }) => value.deleted_at ? ' · Archived' : !value.is_active ? ' · Inactive' : ''
const errorMessage = (e: unknown) => e instanceof Error ? e.message : 'Unable to load attendance. Please retry.'
function duration(row: AttendanceRow) {
  if (!row.check_in_time || !row.check_out_time) return '—'
  const minutes = Math.floor((Date.parse(row.check_out_time) - Date.parse(row.check_in_time)) / 60000)
  return Number.isFinite(minutes) && minutes >= 0 ? Math.floor(minutes / 60) + 'h ' + minutes % 60 + 'm' : '—'
}

export default function AdminTrainerAttendance() {
  const [options, setOptions] = useState<Awaited<ReturnType<typeof getAdminAttendanceOptions>> | null>(null)
  const [result, setResult] = useState<Awaited<ReturnType<typeof getAdminAttendancePage>> | null>(null)
  const [filters, setFilters] = useState<AttendanceFilters>(emptyFilters)
  const [revision, setRevision] = useState(0)
  const [optionsError, setOptionsError] = useState('')
  const [listError, setListError] = useState('')
  const [loading, setLoading] = useState(true)
  useEffect(() => {
    let current = true
    setOptionsError('')
    getAdminAttendanceOptions().then(data => { if (current) setOptions(data) })
      .catch(e => { if (current) setOptionsError(errorMessage(e)) })
    return () => { current = false }
  }, [revision])
  useEffect(() => {
    let current = true
    setResult(null)
    setListError('')
    if (filters.from && filters.to && filters.from > filters.to) {
      setListError('The end date must be on or after the start date.')
      setLoading(false)
      return () => { current = false }
    }
    setLoading(true)
    getAdminAttendancePage(filters).then(data => {
      if (!current) return
      const lastPage = Math.max(0, Math.ceil(data.count / data.pageSize) - 1)
      if (filters.page > lastPage) { setFilters(f => ({ ...f, page: lastPage })); return }
      setResult(data)
      setLoading(false)
    }).catch(e => {
      if (current) { setListError(errorMessage(e)); setLoading(false) }
    })
    return () => { current = false }
  }, [filters, revision])

  const filtered = !!(filters.schoolId || filters.trainerId || filters.from || filters.to || filters.status !== 'all')
  const count = result?.count ?? 0
  const pages = Math.max(1, Math.ceil(count / ATTENDANCE_PAGE_SIZE))
  function update(patch: Partial<AttendanceFilters>) { setFilters(f => ({ ...f, ...patch, page: 0 })) }
  function refresh() { setRevision(r => r + 1); setFilters(f => ({ ...f, page: 0 })) }

  return <div className="space-y-5">
    <header className="flex flex-wrap items-center justify-between gap-3">
      <div><h1 className="text-2xl font-bold">Trainer attendance</h1><p className="text-slate-500 mt-1">View attendance across all schools and trainers, including past assignments.</p></div>
      <button type="button" className={button} onClick={refresh}><RefreshCw size={15} aria-hidden="true"/> Refresh</button>
    </header>
    <section className="rounded-xl border border-slate-200 bg-white overflow-hidden" aria-labelledby="all-attendance-title">
      <div className="p-4 sm:p-6 border-b border-slate-100">
        <div className="flex flex-wrap justify-between gap-3 items-center">
          <div className="flex items-center gap-3"><span className="rounded-lg p-2.5 bg-indigo-50 text-indigo-600"><Users size={20} aria-hidden="true"/></span><div><h2 id="all-attendance-title" className="text-lg font-semibold text-slate-900">All trainer attendance</h2><p className="text-sm text-slate-500">{result ? count.toLocaleString('en-IN') + (filtered ? ' matching' : ' total') + ' attendance records' : 'Attendance records'} · Times shown in IST</p></div></div>
        </div>
        {optionsError && <p role="alert" className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{optionsError}</p>}
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-3 mt-5">
          <label className="text-sm font-medium text-slate-700">School<select className={field} value={filters.schoolId} onChange={e => update({ schoolId: e.target.value })}><option value="">All schools</option>{options?.schools.map(s => <option key={s.id} value={s.id}>{s.name}{s.code ? ' (' + s.code + ')' : ''}{state(s)}</option>)}</select></label>
          <label className="text-sm font-medium text-slate-700">Trainer<select className={field} value={filters.trainerId} onChange={e => update({ trainerId: e.target.value })}><option value="">All trainers</option>{options?.trainers.map(t => <option key={t.id} value={t.id}>{t.full_name}{t.role !== 'trainer' ? ' · ' + t.role.replaceAll('_', ' ') : ''}{state(t)}</option>)}</select></label>
          <label className="text-sm font-medium text-slate-700">From date<input type="date" className={field} value={filters.from} max={filters.to || undefined} onChange={e => update({ from: e.target.value })}/></label>
          <label className="text-sm font-medium text-slate-700">To date<input type="date" className={field} value={filters.to} min={filters.from || undefined} onChange={e => update({ to: e.target.value })}/></label>
          <label className="text-sm font-medium text-slate-700">Status<select className={field} value={filters.status} onChange={e => update({ status: e.target.value as AttendanceFilters['status'] })}><option value="all">All statuses</option><option value="present">Present</option><option value="late">Late</option><option value="absent">Absent (recorded)</option></select></label>
        </div>
        {filtered && <button type="button" className="text-sm font-medium text-indigo-600 hover:underline mt-3" onClick={() => setFilters(emptyFilters)}>Clear filters</button>}
      </div>
      {listError ? <div className="p-5 bg-red-50 text-red-700 text-sm" role="alert">{listError} <button type="button" className="ml-2 underline font-medium" onClick={refresh}>Retry</button></div> :
      loading ? <p role="status" className="p-8 text-slate-500 text-center">Loading attendance…</p> :
      result?.records.length ? <div className="overflow-x-auto">
        <table className="w-full text-sm text-left whitespace-nowrap">
          <thead className="bg-slate-50 text-slate-600"><tr>{['Date', 'Trainer', 'School', 'Check-in', 'Check-out', 'Duration', 'Status'].map(title => <th scope="col" key={title} className="px-4 py-3 font-medium">{title}</th>)}</tr></thead>
          <tbody className="divide-y divide-slate-100">{result.records.map(row => {
            const flagged = row.geofence_violation || row.gps_permission_denied || row.mock_location_suspected || row.is_mock_location
            const statusColor = row.status === 'present' ? 'bg-emerald-50 text-emerald-700' : row.status === 'late' ? 'bg-amber-50 text-amber-700' : 'bg-rose-50 text-rose-700'
            return <tr key={row.id} className="hover:bg-slate-50">
              <td className="px-4 py-3 tabular-nums">{date(row.check_in_time || row.created_at)}</td>
              <td className="px-4 py-3"><p className="font-medium text-slate-900">{row.trainer.full_name}</p>{state(row.trainer) && <p className="text-xs text-slate-500">{state(row.trainer).slice(3)}</p>}</td>
              <td className="px-4 py-3">{row.school?.name || 'Unknown school'}{row.school && state(row.school) && <p className="text-xs text-slate-500">{state(row.school).slice(3)}</p>}</td>
              <td className="px-4 py-3 tabular-nums">{time(row.check_in_time)}</td>
              <td className="px-4 py-3 tabular-nums">{time(row.check_out_time)}{row.check_out_time && row.check_in_time && date(row.check_out_time) !== date(row.check_in_time) && <p className="text-xs text-slate-500">{date(row.check_out_time)}</p>}{row.check_in_time && !row.check_out_time && <p className="text-xs text-slate-500">Not checked out</p>}</td>
              <td className="px-4 py-3 tabular-nums">{duration(row)}</td>
              <td className="px-4 py-3"><span className={'inline-block rounded-full px-2.5 py-1 text-xs font-semibold capitalize ' + statusColor}>{row.status}</span>{flagged && <p className="text-xs text-amber-700 mt-1">Location flagged</p>}</td>
            </tr>
          })}</tbody>
        </table>
      </div> : <div className="p-10 sm:p-14 text-center"><CalendarDays className="mx-auto text-slate-400 mb-3" size={32} aria-hidden="true"/><h3 className="font-semibold text-slate-700">{filtered ? 'No matching attendance records' : 'No trainer attendance recorded yet'}</h3><p className="mt-1 text-sm text-slate-500">{filtered ? 'Try changing the filters.' : 'Trainer check-ins and check-outs will appear here when they are recorded.'}</p></div>}
      {result && count > 0 && <footer className="flex flex-wrap items-center justify-between gap-3 p-4 border-t border-slate-100 text-sm text-slate-600"><span>Showing {filters.page * ATTENDANCE_PAGE_SIZE + 1}–{Math.min(count, (filters.page + 1) * ATTENDANCE_PAGE_SIZE)} of {count.toLocaleString('en-IN')}</span><div className="flex items-center gap-2"><button type="button" className={button} disabled={!filters.page} onClick={() => setFilters(f => ({ ...f, page: f.page - 1 }))}><ChevronLeft size={16}/> Previous</button><span>Page {filters.page + 1} of {pages}</span><button type="button" className={button} disabled={filters.page + 1 >= pages} onClick={() => setFilters(f => ({ ...f, page: f.page + 1 }))}>Next <ChevronRight size={16}/></button></div></footer>}
    </section>
  </div>
}
