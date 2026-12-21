'use client'

import { useEffect, useState } from 'react'
import { GraduationCap, Search, Users, ChevronLeft, ChevronRight, RefreshCw, Building2 } from 'lucide-react'
import { getAdminRosterOptions, getAdminStudentPage } from '@/actions/roster-directory'
import { ROSTER_PAGE_SIZE, rosterClassLabel, type DirectoryFilters } from '@/lib/roster-directory'

const field = 'w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-100'
const button = 'inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40'
const blankFilters: DirectoryFilters = { schoolId: '', classId: '', search: '', status: 'all', page: 0 }
const number = (n: number) => n.toLocaleString('en-IN')
const message = (e: unknown) => e instanceof Error ? e.message : 'Unable to load students. Please retry.'

export default function AdminStudentDirectory({ revision }: { revision: number }) {
  const [options, setOptions] = useState<Awaited<ReturnType<typeof getAdminRosterOptions>> | null>(null)
  const [result, setResult] = useState<Awaited<ReturnType<typeof getAdminStudentPage>> | null>(null)
  const [filters, setFilters] = useState<DirectoryFilters>(blankFilters)
  const [refresh, setRefresh] = useState(0)
  const [optionsError, setOptionsError] = useState('')
  const [listError, setListError] = useState('')
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let current = true
    setOptionsError('')
    getAdminRosterOptions().then(data => { if (current) setOptions(data) })
      .catch(e => { if (current) setOptionsError(message(e)) })
    return () => { current = false }
  }, [revision, refresh])

  useEffect(() => {
    let current = true
    setLoading(true)
    setListError('')
    // Debounce typed searches, and ignore slow responses from previous filters.
    const timer = setTimeout(() => {
      getAdminStudentPage(filters).then(data => {
        if (!current) return
        const lastPage = Math.max(0, Math.ceil(data.count / data.pageSize) - 1)
        if (filters.page > lastPage) {
          setFilters(f => ({ ...f, page: lastPage }))
          return
        }
        setResult(data)
        setLoading(false)
      }).catch(e => {
        if (current) { setResult(null); setListError(message(e)); setLoading(false) }
      })
    }, filters.search ? 250 : 0)
    return () => { current = false; clearTimeout(timer) }
  }, [filters, refresh, revision])

  const schoolMap = new Map((options?.schools || []).map(s => [s.id, s]))
  const classChoices = (options?.classes || []).filter(c => !filters.schoolId || c.school_id === filters.schoolId)
  const filtered = Boolean(filters.search.trim() || filters.schoolId || filters.classId || filters.status !== 'all')
  const count = result?.count || 0
  const pageCount = Math.max(1, Math.ceil(count / ROSTER_PAGE_SIZE))
  const start = count ? filters.page * ROSTER_PAGE_SIZE + 1 : 0
  const end = Math.min(count, (filters.page + 1) * ROSTER_PAGE_SIZE)
  function update(patch: Partial<DirectoryFilters>) { setFilters(f => ({ ...f, ...patch, page: 0 })) }
  function reload() { setRefresh(r => r + 1); setFilters(f => ({ ...f, page: 0 })) }
  const stats = [
    { label: 'Total students', value: options?.total, icon: Users },
    { label: 'Active students', value: options?.active, icon: GraduationCap },
    { label: 'Schools', value: options?.schools.length, icon: Building2 },
    { label: 'Classes', value: options?.classes.length, icon: GraduationCap },
  ]

  return <section className="space-y-4" aria-labelledby="student-directory-title">
    <div className="grid grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4">
      {stats.map(({ label, value, icon: Icon }) => <div className="bg-white border border-slate-200 rounded-xl px-4 py-4 sm:p-5 flex items-start justify-between gap-2" key={label}>
        <div><p className="text-sm text-slate-500 font-medium">{label}</p><p className="mt-1.5 text-2xl sm:text-3xl font-bold text-slate-900 tabular-nums">{value === undefined ? '—' : number(value)}</p></div>
        <span className="hidden sm:inline-flex bg-indigo-50 text-indigo-600 rounded-lg p-2.5"><Icon size={19} aria-hidden="true" /></span>
      </div>)}
    </div>
    <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
      <div className="px-4 py-5 sm:px-6 border-b border-slate-100">
        <div className="flex flex-wrap gap-3 items-center justify-between">
          <div><h2 id="student-directory-title" className="text-lg font-semibold text-slate-900">All students</h2><p className="text-sm text-slate-500 mt-1">Browse students across all schools and classes.</p></div>
          <button type="button" className={button} onClick={reload}><RefreshCw size={15} aria-hidden="true"/> Refresh</button>
        </div>
        {optionsError && <p role="alert" className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{optionsError}</p>}
        <div className="grid sm:grid-cols-2 xl:grid-cols-4 gap-3 mt-5">
          <label className="block text-sm font-medium text-slate-700">Filter by school<select className={field + ' mt-1'} value={filters.schoolId} onChange={e => update({ schoolId: e.target.value, classId: '' })}>
            <option value="">All schools</option>{options?.schools.map(s => <option key={s.id} value={s.id}>{s.name}{s.code ? ' (' + s.code + ')' : ''}{s.deleted_at ? ' · Archived' : !s.is_active ? ' · Inactive' : ''}</option>)}
          </select></label>
          <label className="block text-sm font-medium text-slate-700">Filter by class<select className={field + ' mt-1'} value={filters.classId} onChange={e => update({ classId: e.target.value })}>
            <option value="">All classes</option>{classChoices.map(c => <option key={c.id} value={c.id}>{rosterClassLabel(c)}{!filters.schoolId ? ' — ' + (schoolMap.get(c.school_id || '')?.name || 'No school') : ''}{c.deleted_at ? ' · Archived' : !c.is_active ? ' · Inactive' : ''}</option>)}
          </select></label>
          <label className="block text-sm font-medium text-slate-700">Student status<select className={field + ' mt-1'} value={filters.status} onChange={e => update({ status: e.target.value as DirectoryFilters['status'] })}><option value="all">All statuses</option><option value="active">Active</option><option value="inactive">Inactive</option></select></label>
          <label className="block text-sm font-medium text-slate-700">Search students<div className="relative mt-1"><Search size={17} aria-hidden="true" className="absolute left-3 top-3 text-slate-400"/><input type="search" className={field + ' pl-9'} maxLength={100} value={filters.search} placeholder="Name or roll number" onChange={e => update({ search: e.target.value })}/></div></label>
        </div>
        {filtered && <button className="mt-3 text-sm font-medium text-indigo-600 hover:underline" onClick={() => setFilters(blankFilters)}>Clear filters</button>}
      </div>
      {listError ? <div role="alert" className="p-5 bg-red-50 text-red-700 text-sm">{listError} <button className="ml-2 underline font-medium" onClick={reload}>Retry</button></div> :
      <div className="overflow-x-auto" aria-busy={loading}>
        <table className="w-full text-left text-sm min-w-[720px]">
          <thead className="bg-slate-50 text-slate-500 border-b border-slate-200"><tr>{['Student name', 'Roll no.', 'School', 'Class', 'Grade / section', 'Status'].map(h => <th scope="col" key={h} className="font-semibold px-4 py-3 sm:px-5 whitespace-nowrap">{h}</th>)}</tr></thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? <tr><td colSpan={6} className="text-center text-slate-500 py-12">Loading students…</td></tr> :
              !result?.students.length ? <tr><td colSpan={6} className="text-center px-5 py-12"><Users className="h-9 w-9 text-slate-300 mx-auto mb-3" aria-hidden="true"/><p className="font-medium text-slate-700">{filtered ? 'No matching students' : 'No students registered yet'}</p><p className="text-slate-500 mt-1">{filtered ? 'Try changing or clearing the filters.' : 'Add students to a class using the form below.'}</p></td></tr> :
              result.students.map(s => <tr key={s.id} className="hover:bg-slate-50/70">
                <td className="px-4 sm:px-5 py-3 font-semibold text-slate-900">{s.full_name}</td>
                <td className="px-4 sm:px-5 py-3 text-slate-600">{s.roll_number || '—'}</td>
                <td className="px-4 sm:px-5 py-3 text-slate-700">{s.school?.name || 'No school'}{s.school?.deleted_at ? <span className="block text-xs text-amber-700">Archived school</span> : s.school?.is_active === false ? <span className="block text-xs text-slate-500">Inactive school</span> : null}</td>
                <td className="px-4 sm:px-5 py-3 text-slate-700">{s.classroom?.name || 'No class'}{s.classroom?.deleted_at ? <span className="block text-xs text-amber-700">Archived class</span> : s.classroom?.is_active === false ? <span className="block text-xs text-slate-500">Inactive class</span> : null}</td>
                <td className="px-4 sm:px-5 py-3 text-slate-600">{[s.classroom?.grade, s.classroom?.section].filter(Boolean).join(' / ') || '—'}</td>
                <td className="px-4 sm:px-5 py-3"><span className={'inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ' + (s.is_active ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-600')}>{s.is_active ? 'Active' : 'Inactive'}</span></td>
              </tr>)}
          </tbody>
        </table>
      </div>}
      <div className="flex flex-wrap items-center justify-between gap-3 p-4 sm:px-6 border-t border-slate-100">
        <p role="status" className="text-sm text-slate-500">{loading ? 'Loading student records…' : listError ? 'Student records unavailable' : 'Showing ' + number(start) + '–' + number(end) + ' of ' + number(count) + ' students'}</p>
        <div className="flex gap-2 items-center"><button type="button" className={button} disabled={loading || filters.page === 0 || Boolean(listError)} onClick={() => setFilters(f => ({ ...f, page: f.page - 1 }))}><ChevronLeft size={16}/> Previous</button><span className="text-xs text-slate-500 tabular-nums px-1">{loading ? '…' : (filters.page + 1) + ' / ' + pageCount}</span><button type="button" className={button} disabled={loading || filters.page + 1 >= pageCount || Boolean(listError)} onClick={() => setFilters(f => ({ ...f, page: f.page + 1 }))}>Next <ChevronRight size={16}/></button></div>
      </div>
    </div>
  </section>
}
