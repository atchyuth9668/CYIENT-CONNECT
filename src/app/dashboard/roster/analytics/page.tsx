'use client'

import {Suspense,useEffect,useMemo,useState,type FormEvent} from 'react'
import {useSearchParams} from 'next/navigation'
import Link from 'next/link'
import {ArrowLeft,BarChart3,Download,RefreshCw,Search} from 'lucide-react'
import {useStaff} from '@/components/staff-context'
import {getAnalyticsSchools} from '@/actions/student-analytics'
import {getRoboticsAnalytics} from '@/actions/robotics-sessions'
import {scopeSessionReport,hours,formatSessionStart,type SessionReport} from '@/lib/robotics-sessions'
import {academicRange,academicYearFor,attendanceRate,classKey,istToday,monthRange,validRange,type DateRange,type Period} from '@/lib/student-analytics'

const field='w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm'
const panel='rounded-xl border border-slate-200 bg-white p-4 sm:p-6'
const num=(n:number)=>n.toLocaleString('en-IN')
const rate=(n:number|null)=>n===null?'—':n.toFixed(1)+'%'
const displayMonth=(month:string)=>new Date(month+'-01T00:00:00Z').toLocaleDateString('en-IN',{month:'short',year:'numeric',timeZone:'UTC'})
const displayDate=(date:string)=>new Date(date+'T00:00:00Z').toLocaleDateString('en-IN',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'})
const pageSize=25
type Scope=ReturnType<typeof scopeSessionReport>
type Loaded={report:SessionReport;range:DateRange}
const message=(e:unknown)=>e instanceof Error?e.message:'Unable to load the report. Please retry.'

function AttendanceAnalytics(){
  const profile=useStaff()
  const params=useSearchParams()
  const initialSchool=params.get('school')||''
  const [schools,setSchools]=useState<Awaited<ReturnType<typeof getAnalyticsSchools>>>([])
  const [schoolId,setSchoolId]=useState(initialSchool)
  const [period,setPeriod]=useState<Period>('month')
  const [month,setMonth]=useState(()=>istToday().slice(0,7))
  const [academicYear,setAcademicYear]=useState(()=>academicYearFor(istToday()))
  const [custom,setCustom]=useState<DateRange>(()=>({...monthRange(istToday().slice(0,7)),to:istToday()}))
  const [loaded,setLoaded]=useState<Loaded|null>(null)
  const [classId,setClassId]=useState('')
  const [search,setSearch]=useState('')
  const [studentFilter,setStudentFilter]=useState('all')
  const [page,setPage]=useState(0)
  const [sessionPage,setSessionPage]=useState(0)
  const [sessionTrainer,setSessionTrainer]=useState('')
  const [loadingSchools,setLoadingSchools]=useState(true)
  const [schoolError,setSchoolError]=useState('')
  const [refresh,setRefresh]=useState(0)
  const [busy,setBusy]=useState(false)
  const [exporting,setExporting]=useState(false)
  const [error,setError]=useState('')
  useEffect(()=>{
    if(profile.role!=='admin')return
    let live=true
    setLoadingSchools(true);setSchoolError('')
    getAnalyticsSchools().then(items=>{
      if(!live)return
      setSchools(items)
      setSchoolId(old=>items.some(s=>s.id===old)?old:items.length===1?items[0].id:'')
    }).catch(e=>{if(live)setSchoolError(message(e))}).finally(()=>{if(live)setLoadingSchools(false)})
    return()=>{live=false}
  },[profile.role,refresh])
  function reset(){setLoaded(null);setError('');setClassId('');setSearch('');setStudentFilter('all');setPage(0);setSessionPage(0);setSessionTrainer('')}
  function selectClass(id:string){setClassId(id);setPage(0);setSessionPage(0);setSessionTrainer('');setSearch('');setStudentFilter('all')}
  async function load(e:FormEvent){
    e.preventDefault();reset()
    try{
      const range=period==='month'?monthRange(month):period==='academic'?academicRange(academicYear):custom
      if(!schoolId||!validRange(range))throw new Error('Choose a school and a valid date range of up to one year.')
      setBusy(true)
      const report=await getRoboticsAnalytics(schoolId,range)
      setLoaded({report,range})
    }catch(e){setError(message(e))}finally{setBusy(false)}
  }
  const scope=useMemo(()=>loaded?scopeSessionReport(loaded.report,classId,loaded.range):null,[loaded,classId])
  const classMap=useMemo(()=>new Map(loaded?.report.classes.map(c=>[classKey(c.id),c.name])||[]),[loaded])
  const filtered=useMemo(()=>{
    const term=search.trim().toLowerCase()
    return (scope?.students||[]).filter(s=>{
      const r=attendanceRate(s)
      return (!term||[s.name,s.roll_number,classMap.get(classKey(s.class_id))].filter(Boolean).join(' ').toLowerCase().includes(term)) &&
        (studentFilter==='all'||studentFilter==='no-records'&&r===null||studentFilter==='low'&&r!==null&&r<75)
    })
  },[scope,search,studentFilter,classMap])
  const visibleSessions=(scope?.sessions||[]).filter(s=>!sessionTrainer||s.trainer_id===sessionTrainer)
  async function exportExcel(){
    if(!scope||!loaded)return
    setExporting(true);setError('')
    try{
      const {default:ExcelJS}=await import('exceljs')
      const workbook=new ExcelJS.Workbook()
      const metadata=[loaded.report.school.name,classId?classMap.get(classId)||'Selected class':'All classes',loaded.range.from+' to '+loaded.range.to]
      const notes='Only completed sessions count. Attendance = (present + late) / sessions on student roster. Late students count as attending full recorded session duration. Legacy daily attendance is separate.'
      function sheet(name:string,headers:string[],rows:(string|number|null)[][]){
        const s=workbook.addWorksheet(name)
        s.addRow(metadata);s.addRow(headers)
        s.getRow(2).font={bold:true,color:{argb:'FFFFFFFF'}}
        s.getRow(2).fill={type:'pattern',pattern:'solid',fgColor:{argb:'FF253B58'}}
        rows.forEach(row=>s.addRow(row))
        headers.forEach((h,i)=>s.getColumn(i+1).width=i===0?36:Math.max(20,h.length+3))
        s.views=[{state:'frozen',ySplit:2}]
        s.autoFilter={from:{row:2,column:1},to:{row:2,column:headers.length}}
        return s
      }
      const t=scope.totals
      sheet('Summary',['Metric','Value'],[
        ['Current registered students',t.registered],['Current active students',t.active],['Unique students attended',t.attended],['Students with session records',t.recorded],['Active students with no session records',t.activeWithoutRecords],['Completed sessions',scope.sessions.length],['Teaching hours',scope.teachingMinutes/60],['Present marks',t.present],['Late marks',t.late],['Absent marks',t.absent],['Attendance rate',rate(t.rate)],['Method',notes],
      ])
      sheet('Classes',['Class','Current registered','Current active','Unique attended','Sessions','Teaching hours','Present','Late','Absent','Attendance rate'],scope.classes.map(c=>[c.name,c.registered,c.active,c.attended,c.sessions,c.teachingMinutes/60,c.present,c.late,c.absent,rate(c.rate)]))
      sheet('Students',['Student','Roll number','Class','Roster status','Sessions on roster','Sessions attended','Sessions missed','Late','Attendance rate','Learning hours attended','Session hours offered','Last attended'],scope.students.map(s=>[s.name,s.roll_number,classMap.get(classKey(s.class_id))||'Unassigned',rosterStatus(s),s.present+s.late+s.absent,s.present+s.late,s.absent,s.late,rate(attendanceRate(s)),s.attended_minutes/60,s.offered_minutes/60,s.last_attended]))
      sheet('Trainers',['Trainer','Sessions','Teaching hours','Classes covered','Unique students reached'],scope.trainers.map(t=>[t.name,t.sessions,t.teaching_minutes/60,t.classes_covered,t.students_reached]))
      sheet('Sessions',['Date','Start time (IST)','Class','Trainer','Topic','Duration (minutes)','Present','Late','Absent','Remarks'],scope.sessions.map(s=>[s.session_date,formatSessionStart(s.started_at),s.class_name,s.trainer_name,s.topic,s.duration_minutes,s.present_count,s.late_count,s.absent_count,s.remarks]))
      sheet('Monthly',['Month','Sessions','Teaching hours','Present','Late','Absent','Attendance rate'],scope.months.map(m=>[m.month,m.sessions,m.minutes/60,m.present,m.late,m.absent,rate(m.rate)]))
      const bytes=await workbook.xlsx.writeBuffer()
      const url=URL.createObjectURL(new Blob([bytes as unknown as BlobPart],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}))
      const a=document.createElement('a');a.href=url;a.download=(loaded.report.school.code||'school')+'_robotics_sessions_'+loaded.range.from+'_'+loaded.range.to+'.xlsx';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)
    }catch(e){setError('Export failed: '+message(e))}finally{setExporting(false)}
  }
  if(profile.role!=='admin')return <p role="alert">Administrator access required.</p>
  const locked=busy||exporting
  return <div className="space-y-5">
    <Link href="/dashboard/roster" className="inline-flex items-center gap-2 text-sm font-medium text-indigo-600"><ArrowLeft size={15}/> Classes &amp; students</Link>
    <header className="flex flex-wrap items-center justify-between gap-3"><div><h1>Robotics session analytics</h1><p className="mt-1 text-sm text-slate-500">School, class, student and trainer performance</p></div><div className="flex flex-wrap gap-2"><Link className="ui-secondary" href={'/dashboard/roster/analytics/legacy'+(schoolId?'?school='+encodeURIComponent(schoolId):'')}>Legacy attendance analytics</Link><Link className="ui-secondary" href="/dashboard/students">Session history</Link></div></header>
    <form className={panel+' space-y-4'} onSubmit={load}>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <label className="text-sm font-medium">School<select className={field+' mt-1'} value={schoolId} required disabled={locked||loadingSchools} onChange={e=>{reset();setSchoolId(e.target.value)}}><option value="">{loadingSchools?'Loading schools…':'Select school'}</option>{schools.map(s=><option value={s.id} key={s.id}>{s.name} ({s.code}){s.deleted_at?' · Archived':!s.is_active?' · Inactive':''}</option>)}</select></label>
        <label className="text-sm font-medium">Period<select className={field+' mt-1'} value={period} disabled={locked} onChange={e=>{reset();setPeriod(e.target.value as Period)}}><option value="month">Monthly</option><option value="academic">Academic year</option><option value="custom">Custom dates</option></select></label>
        {period==='month'?<label className="text-sm font-medium">Month<input className={field+' mt-1'} type="month" value={month} min="2000-01" max="2100-12" required disabled={locked} onChange={e=>{reset();setMonth(e.target.value)}}/></label>:period==='academic'?<label className="text-sm font-medium">Academic year (June–May)<select className={field+' mt-1'} value={academicYear} disabled={locked} onChange={e=>{reset();setAcademicYear(Number(e.target.value))}}>{Array.from({length:academicYearFor(istToday())-1999},(_,i)=>academicYearFor(istToday())-i).map(y=><option key={y} value={y}>{y}–{y+1}</option>)}</select></label>:<>
          <label className="text-sm font-medium">From<input className={field+' mt-1'} type="date" required value={custom.from} disabled={locked} onChange={e=>{reset();setCustom(c=>({...c,from:e.target.value}))}}/></label>
          <label className="text-sm font-medium">To<input className={field+' mt-1'} type="date" required value={custom.to} min={custom.from} disabled={locked} onChange={e=>{reset();setCustom(c=>({...c,to:e.target.value}))}}/></label>
        </>}
      </div>
      {schoolError&&<p role="alert" className="text-sm text-red-700">{schoolError} <button type="button" onClick={()=>setRefresh(n=>n+1)} className="underline">Retry</button></p>}
      <div className="flex flex-wrap gap-3"><button disabled={!schoolId||locked||loadingSchools} type="submit" className="ui-primary"><BarChart3 size={17}/>{busy?'Loading report…':'Generate report'}</button>{loaded&&<button type="submit" className="ui-secondary" disabled={locked}><RefreshCw size={15}/> Refresh</button>}</div>
    </form>
    {error&&<p role="alert" className="rounded-lg bg-red-50 p-4 text-sm text-red-700">{error}</p>}
    {busy?<p role="status" className={panel+' text-slate-500'}>Calculating completed session attendance…</p>:!loaded||!scope?<div className={panel+' py-12 text-center text-sm text-slate-500'}><BarChart3 className="mx-auto mb-3 text-slate-400" size={32}/>Select a school and period to generate the report.</div>:<>
      <div className="flex flex-wrap justify-between gap-3 items-end"><div><h2 className="text-xl font-semibold">{loaded.report.school.name}</h2><p className="text-sm text-slate-500 mt-1">{displayDate(loaded.range.from)} – {displayDate(loaded.range.to)}</p></div><div className="flex flex-wrap gap-3 items-end"><label className="text-sm font-medium">Class<select className={field+' mt-1 min-w-44'} value={classId} disabled={exporting} onChange={e=>selectClass(e.target.value)}><option value="">All classes</option>{loaded.report.classes.map(c=><option key={classKey(c.id)} value={classKey(c.id)}>{c.name}{c.id&&!c.active?' · Inactive / archived':''}</option>)}</select></label><button className="ui-primary" type="button" disabled={exporting} onClick={exportExcel}><Download size={16}/>{exporting?'Exporting…':'Export Excel'}</button></div></div>
      <SummaryCards scope={scope}/>
      <div className="rounded-lg border border-blue-100 bg-blue-50/60 p-4 text-sm text-slate-700"><strong className="font-semibold">How to read this report:</strong> Only completed sessions count. Each student is evaluated against sessions on their saved roster; days without sessions are not absences. Present and late count as attended; learning hours use the full recorded session duration (actual late arrival time is not measured). Legacy daily records are reported separately.</div>
      <section className={panel}><h2 className="text-lg font-semibold mb-4">Monthly session &amp; attendance trend</h2><div className="space-y-3">{scope.months.map(m=>{
        const total=m.present+m.late+m.absent
        return <div key={m.month} className="grid grid-cols-[85px_1fr_65px] gap-3 items-center sm:grid-cols-[100px_1fr_200px_70px] text-sm"><span className="font-medium">{displayMonth(m.month)}</span><div className="h-3 rounded-full bg-slate-100 overflow-hidden flex" aria-label={total?num(m.present)+' present, '+num(m.late)+' late, '+num(m.absent)+' absent':'No marks'}>{total>0&&<><div className="bg-emerald-500" style={{width:m.present/total*100+'%'}}/><div className="bg-amber-400" style={{width:m.late/total*100+'%'}}/><div className="bg-rose-400" style={{width:m.absent/total*100+'%'}}/></>}</div><span className="hidden sm:block text-slate-500 text-right tabular-nums">{num(m.sessions)} sessions · {hours(m.minutes)} hrs</span><span className="text-right font-semibold tabular-nums">{rate(m.rate)}</span></div>
      })}</div><div className="mt-4 flex flex-wrap gap-4 text-xs text-slate-600">{([['bg-emerald-500','Present'],['bg-amber-400','Late'],['bg-rose-400','Absent'],['bg-slate-100','No marks']] as const).map(([color,label])=><span className="inline-flex gap-2 items-center" key={label}><span className={'w-3 h-3 rounded-sm '+color}/>{label}</span>)}</div></section>
      <section className={panel}><div className="flex items-center justify-between gap-3 mb-4"><h2 className="text-lg font-semibold">Class breakdown</h2>{classId&&<button type="button" className="ui-secondary" onClick={()=>selectClass('')}>All classes</button>}</div><div className="overflow-x-auto"><table className="w-full text-sm text-left min-w-[870px]"><thead className="bg-slate-50 text-slate-600"><tr>{['Class','Registered now','Active now','Unique attended','Sessions','Teaching hours','Present','Late','Absent','Rate'].map(h=><th className="px-3 py-3 whitespace-nowrap" key={h} scope="col">{h}</th>)}</tr></thead><tbody className="divide-y divide-slate-100">{scope.classes.map(c=><tr key={classKey(c.id)}><td className="p-3"><button className="font-semibold text-indigo-600 hover:underline" type="button" onClick={()=>selectClass(classKey(c.id))}>{c.name}</button>{c.id&&!c.active&&<p className="text-xs text-slate-500">Inactive / archived</p>}</td>{[c.registered,c.active,c.attended,c.sessions,hours(c.teachingMinutes),c.present,c.late,c.absent,rate(c.rate)].map((n,i)=><td className="p-3 tabular-nums" key={i}>{typeof n==='number'?num(n):n}</td>)}</tr>)}</tbody></table></div>{!scope.classes.length&&<p className="py-4 text-sm text-slate-500">No classes registered.</p>}</section>
      <section className={panel}><h2 className="text-lg font-semibold mb-4">Trainer performance</h2><div className="overflow-x-auto"><table className="w-full text-sm text-left min-w-[620px]"><thead className="bg-slate-50 text-slate-600"><tr>{['Trainer','Sessions conducted','Teaching hours','Classes covered','Unique students reached'].map(h=><th className="p-3 whitespace-nowrap" scope="col" key={h}>{h}</th>)}</tr></thead><tbody className="divide-y divide-slate-100">{scope.trainers.map(t=><tr key={t.trainer_id}><td className="p-3 font-semibold">{t.name}</td>{[num(t.sessions),hours(t.teaching_minutes),num(t.classes_covered),num(t.students_reached)].map((v,i)=><td key={i} className="p-3 tabular-nums">{v}</td>)}</tr>)}</tbody></table></div>{!scope.trainers.length&&<p className="py-4 text-sm text-slate-500">No trainer sessions in this period.</p>}</section>
      <section className={panel}><div className="flex flex-wrap items-end justify-between gap-3 mb-4"><div><h2 className="text-lg font-semibold">Session log &amp; topics covered</h2><p className="text-sm text-slate-500">{visibleSessions.length} completed sessions</p></div><label className="text-sm font-medium">Trainer<select className={field+' mt-1'} value={sessionTrainer} onChange={e=>{setSessionTrainer(e.target.value);setSessionPage(0)}}><option value="">All trainers</option>{scope.trainers.map(t=><option value={t.trainer_id} key={t.trainer_id}>{t.name}</option>)}</select></label></div><div className="overflow-x-auto"><table className="w-full text-sm text-left min-w-[780px]"><thead className="bg-slate-50 text-slate-600"><tr>{['Date','Start time (IST)','Class','Trainer','Topic / remarks','Duration','Attended / roster'].map(h=><th className="p-3 whitespace-nowrap" scope="col" key={h}>{h}</th>)}</tr></thead><tbody className="divide-y divide-slate-100">{visibleSessions.slice(sessionPage*pageSize,(sessionPage+1)*pageSize).map(s=><tr key={s.id}><td className="p-3 whitespace-nowrap">{displayDate(s.session_date)}</td><td className="p-3 whitespace-nowrap">{formatSessionStart(s.started_at)}</td><td className="p-3 font-medium">{s.class_name}</td><td className="p-3">{s.trainer_name}</td><td className="p-3 max-w-sm break-words"><p className="font-medium">{s.topic}</p>{s.remarks&&<p className="text-xs text-slate-500 whitespace-pre-wrap">{s.remarks}</p>}</td><td className="p-3 whitespace-nowrap">{num(s.duration_minutes)} min</td><td className="p-3">{num(s.present_count+s.late_count)} / {num(s.present_count+s.late_count+s.absent_count)}</td></tr>)}</tbody></table></div>{!visibleSessions.length&&<p className="py-4 text-sm text-slate-500">No completed sessions for this selection.</p>}<div className="flex gap-2 items-center justify-end mt-4"><button className="ui-secondary" type="button" disabled={!sessionPage} onClick={()=>setSessionPage(p=>p-1)}>Previous</button><span className="text-sm text-slate-500">{sessionPage+1} / {Math.max(1,Math.ceil(visibleSessions.length/pageSize))}</span><button className="ui-secondary" type="button" disabled={(sessionPage+1)*pageSize>=visibleSessions.length} onClick={()=>setSessionPage(p=>p+1)}>Next</button></div></section>
      <section className={panel}><div className="flex flex-wrap justify-between gap-3 mb-4 items-end"><div><h2 className="text-lg font-semibold">Student breakdown</h2><p className="text-xs text-slate-500 mt-1">One row per student and recorded or current class.</p></div><div className="flex flex-wrap gap-2"><label className="text-sm font-medium">Search students<div className="relative mt-1"><Search size={16} className="absolute top-3 left-3 text-slate-400"/><input className={field+' pl-9'} placeholder="Name, roll or class" type="search" value={search} onChange={e=>{setSearch(e.target.value);setPage(0)}}/></div></label><label className="text-sm font-medium">Attendance filter<select className={field+' mt-1'} value={studentFilter} onChange={e=>{setStudentFilter(e.target.value);setPage(0)}}><option value="all">All students</option><option value="low">Below 75% recorded attendance</option><option value="no-records">No attendance recorded</option></select></label></div></div>
      <div className="overflow-x-auto"><table className="w-full text-sm text-left min-w-[900px]"><thead className="bg-slate-50 text-slate-600"><tr>{['Student','Roll no.','Class','Roster status','Sessions on roster','Attended','Missed','Late','Rate','Learning hours','Last attended'].map(h=><th className="px-3 py-3 whitespace-nowrap" key={h} scope="col">{h}</th>)}</tr></thead><tbody className="divide-y divide-slate-100">{filtered.slice(page*pageSize,(page+1)*pageSize).map(s=>{
        const r=attendanceRate(s)
        return <tr key={s.student_id+'-'+classKey(s.class_id)}><td className="p-3 font-medium">{s.name}</td><td className="p-3">{s.roll_number||'—'}</td><td className="p-3">{classMap.get(classKey(s.class_id))||'Unassigned'}</td><td className="p-3 text-slate-500">{rosterStatus(s)}</td>{[s.present+s.late+s.absent,s.present+s.late,s.absent,s.late].map((n,i)=><td key={i} className="p-3 tabular-nums">{num(n)}</td>)}<td className="p-3"><span className={'rounded-md px-2 py-1 font-medium '+(r===null?'bg-slate-100 text-slate-600':r<75?'bg-amber-50 text-amber-800':'bg-emerald-50 text-emerald-700')}>{r===null?'No marks':rate(r)}</span></td><td className="p-3 tabular-nums">{hours(s.attended_minutes)}</td><td className="p-3 whitespace-nowrap">{s.last_attended?displayDate(s.last_attended):'—'}</td></tr>
      })}</tbody></table></div>
      {!filtered.length&&<p className="py-8 text-center text-sm text-slate-500">No student records match this selection.</p>}
      <div className="flex flex-wrap items-center justify-between gap-3 mt-4"><p className="text-sm text-slate-500">{num(filtered.length)} student–class records</p><div className="flex items-center gap-2"><button className="ui-secondary" type="button" disabled={!page} onClick={()=>setPage(p=>p-1)}>Previous</button><span className="text-sm text-slate-500">{page+1} / {Math.max(1,Math.ceil(filtered.length/pageSize))}</span><button className="ui-secondary" type="button" disabled={(page+1)*pageSize>=filtered.length} onClick={()=>setPage(p=>p+1)}>Next</button></div></div></section>
    </>}
  </div>
}
function rosterStatus(s:{current_roster:boolean;active:boolean}){return !s.current_roster?'Historical':s.active?'Active':'Inactive'}
function SummaryCards({scope}:{scope:Scope}){
  const t=scope.totals
  const metrics=[
    ['Registered students (now)',num(t.registered),num(t.active)+' active'],
    ['Unique students attended',num(t.attended),num(t.recorded)+' students with marks'],
    ['Recorded attendance rate',rate(t.rate),num(t.present+t.late+t.absent)+' marked records'],
    ['Completed sessions',num(scope.sessions.length),num(scope.classes.filter(c=>c.sessions>0).length)+' classes covered'],
    ['Teaching hours',hours(scope.teachingMinutes),num(scope.trainers.length)+' trainers'],
    ['Attended session marks',num(t.present+t.late),num(t.late)+' late'],
    ['Absent marks',num(t.absent),'Recorded absent'],
    ['Active students without sessions',num(t.activeWithoutRecords),'No session roster entries in period'],
  ]
  return <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">{metrics.map(([label,value,detail])=><div key={label} className="rounded-xl border border-slate-200 bg-white p-4"><p className="text-sm font-medium text-slate-600">{label}</p><p className="text-2xl sm:text-3xl font-semibold tabular-nums mt-2">{value}</p><p className="text-xs text-slate-500 mt-1">{detail}</p></div>)}</div>
}
export default function AnalyticsPage(){return <Suspense fallback={<p>Loading attendance analytics…</p>}><AttendanceAnalytics/></Suspense>}
