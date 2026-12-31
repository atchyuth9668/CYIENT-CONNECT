'use client'

import {useEffect,useId,useState,type ReactNode} from 'react'
import Link from 'next/link'
import {Activity,ArrowUpRight,BarChart3,BookOpen,CalendarCheck,CalendarDays,ChevronLeft,ChevronRight,ClipboardCheck,ClipboardList,Clock,Download,GraduationCap,RefreshCw,SlidersHorizontal,School,UsersRound,Wrench,type LucideIcon} from 'lucide-react'
import {useStaff} from '@/components/staff-context'
import {istToday} from '@/lib/student-analytics'
import {formatHours,formatPercent,overviewRange,type OverviewData,type OverviewPeriod,type CountItem} from '@/lib/overview'
import {STATUS_LABEL,STATUS_COLOR} from '@/lib/attendance-policy'
import {exportOverview} from '@/lib/overview-export'

const num=(n:number)=>n.toLocaleString('en-IN')
const panel='enterprise-panel min-w-0 rounded-xl border border-slate-200 bg-white p-4 sm:p-5'
const field='w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm'
const palette=['#087b7a','#1b9276','#e3a239','#da6172','#7792b3','#7563b4','#9aa9ba','#466e9b']
const dateLabel=(s:string)=>new Date(s+'T00:00:00Z').toLocaleDateString('en-IN',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'})
const monthLabel=(s:string)=>new Date(s+'-01T00:00:00Z').toLocaleDateString('en-IN',{month:'short',year:'numeric',timeZone:'UTC'})
const timeLabel=(s:string)=>new Date(s).toLocaleString('en-IN',{timeZone:'Asia/Kolkata',day:'numeric',month:'short',hour:'numeric',minute:'2-digit'})
const periodTitle=(range:{from:string;to:string})=>range.from===range.to?dateLabel(range.from):dateLabel(range.from)+' – '+dateLabel(range.to)
type Metric={label:string;value:string|number;icon:LucideIcon;href:string;detail?:string}
type BarItem={key:string;label:string;value:number;display?:string;detail?:string;href:string}
type Segment=CountItem&{color:string;href?:string}
type TrendItem={key:string;label:string;values:number[];hrefs:string[]}
const qp=(path:string,params:Record<string,string|undefined>)=>{const query=new URLSearchParams();for(const [key,value] of Object.entries(params))if(value)query.set(key,value);return path+(query.size?'?'+query.toString():'')}
const durationLabel=(minutes:number)=>minutes>0?(Math.floor(minutes/60)?Math.floor(minutes/60)+'h ':'')+(minutes%60?minutes%60+'m':''):'—'
function sessionLink(d:OverviewData,extra:Record<string,string|undefined>={}){
 return qp('/dashboard/students',{school:d.filter.schoolId,class:d.filter.classId,trainer:d.filter.trainerId,from:d.filter.range.from,to:d.filter.range.to,...extra})
}
function attendanceLink(d:OverviewData,extra:Record<string,string|undefined>={}){
 return qp('/dashboard/attendance',{school:d.filter.schoolId,trainer:d.role==='admin'?d.filter.trainerId:'',month:d.filter.range.to.slice(0,7),...extra})
}
function issueLink(d:OverviewData,extra:Record<string,string|undefined>={}){
 return qp('/dashboard/issues',{school:d.filter.schoolId,trainer:d.role==='admin'?d.filter.trainerId:'',...extra})
}
function analyticsLink(d:OverviewData,school:string,classId?:string){
 return d.role==='admin'?qp('/dashboard/roster/analytics',{school,class:classId,from:d.filter.range.from,to:d.filter.range.to}):sessionLink(d,{school,class:classId||d.filter.classId})
}
function bucketRange(d:OverviewData,key:string){
 if(!d.bucketByMonth)return {from:key,to:key}
 const monthEnd=new Date(Date.UTC(Number(key.slice(0,4)),Number(key.slice(5)),0)).toISOString().slice(0,10)
 return {from:key+'-01'<d.filter.range.from?d.filter.range.from:key+'-01',to:monthEnd>d.filter.range.to?d.filter.range.to:monthEnd}
}
function Empty({children='No records for this period.'}:{children?:ReactNode}){return <div className="min-h-36 flex items-center justify-center text-center text-sm text-slate-500 px-3">{children}</div>}
function SectionHeader({title,href,label='View details'}:{title:string;href?:string;label?:string}){
 return <div className="flex flex-wrap items-center justify-between gap-2 mb-4"><h2 className="text-base font-semibold">{title}</h2>{href&&<Link href={href} className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:underline">{label}<ArrowUpRight size={13} aria-hidden="true"/></Link>}</div>
}
function Metrics({items}:{items:Metric[]}){
 const tones=['teal','blue','amber','violet','rose','green']
 return <div className={'grid grid-cols-2 gap-3 '+(items.length===2?'':items.length===5?'xl:grid-cols-5':items.length===6?'xl:grid-cols-3 2xl:grid-cols-6':'xl:grid-cols-4')}>{items.map((m,i)=><Link key={m.label} href={m.href} className={'metric-card executive-kpi tone-'+tones[i%tones.length]}><div className="flex items-center justify-between gap-2"><span className="kpi-icon"><m.icon size={20} strokeWidth={1.8} aria-hidden="true"/></span><ArrowUpRight size={17} className="kpi-arrow" aria-hidden="true"/></div><div className="metric-value mt-4">{typeof m.value==='number'?num(m.value):m.value}</div><p className="text-sm font-medium mt-1 text-slate-600">{m.label}</p>{m.detail&&<p className="text-xs text-slate-500 mt-1">{m.detail}</p>}</Link>)}</div>
}
function ActivityArea({items,label}:{items:TrendItem[];label:string}){
 const id=useId(),[focus,setFocus]=useState<number|null>(null),max=Math.max(1,...items.map(i=>i.values[0])),top=Math.max(4,Math.ceil(max/4)*4),w=640,h=230,x=(i:number)=>48+(w-66)*i/Math.max(1,items.length-1),y=(value:number)=>190-164*value/top
 const points=items.map((i,n)=>[x(n),y(i.values[0])]),line=points.map((p,n)=>(n?'L':'M')+p.join(' ')).join(' '),area=points.length?line+' L'+points.at(-1)![0]+' 190 L'+points[0][0]+' 190 Z':''
 const active=focus===null?null:items[focus]
 return <div className="activity-area"><div className="flex items-end justify-between gap-2 mb-3"><div><strong className="text-3xl font-semibold tabular-nums text-slate-900">{num(items.reduce((sum,i)=>sum+i.values[0],0))}</strong><p className="text-xs text-slate-500 mt-1">{label}</p></div><span className="text-xs font-medium text-indigo-700 bg-indigo-50 px-3 py-2 rounded-full">{active?active.label+' · '+num(active.values[0]):'Selected period'}</span></div><svg role="img" aria-label={label+' by date: '+items.map(i=>i.label+' '+i.values[0]).join(', ')} viewBox={'0 0 '+w+' '+h} className="w-full h-auto"><defs><linearGradient id={id} x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stopColor="#11a697" stopOpacity=".26"/><stop offset="100%" stopColor="#11a697" stopOpacity=".01"/></linearGradient></defs>{[0,1,2,3,4].map(i=><g key={i}><line x1="48" x2={w-18} y1={y(top*i/4)} y2={y(top*i/4)} stroke="#dbe7e7" strokeDasharray="4 5"/><text x="39" y={y(top*i/4)+4} textAnchor="end" fontSize="11" className="chart-axis-text" fill="#728589">{num(top*i/4)}</text></g>)}{area&&<path d={area} fill={'url(#'+id+')'}/>}<path d={line} fill="none" stroke="#087b7a" strokeWidth="2.8" strokeLinejoin="round" strokeLinecap="round"/>{items.map((item,i)=><g key={item.key}>{(i%Math.max(1,Math.ceil(items.length/7))===0||i===items.length-1)&&<text x={x(i)} y="213" textAnchor={i===0?'start':i===items.length-1?'end':'middle'} fontSize="11" className={i===0||i===items.length-1||i===Math.ceil(items.length/7)*3?'chart-axis-text':'chart-axis-text chart-tick-secondary'} fill="#647779">{item.label}</text>}<Link href={item.hrefs[0]} aria-label={item.label+' '+label+': '+item.values[0]} onFocus={()=>setFocus(i)} onBlur={()=>setFocus(null)} onMouseEnter={()=>setFocus(i)} onMouseLeave={()=>setFocus(null)}><circle cx={x(i)} cy={y(item.values[0])} r="12" fill="transparent"/>{(focus===i||items.length<8)&&<circle cx={x(i)} cy={y(item.values[0])} r="3.5" fill="#087b7a" stroke="white" strokeWidth="1.5"/>}<title>{`${item.label}: ${item.values[0]}`}</title></Link></g>)}</svg>{!items.length&&<Empty>No records for this period.</Empty>}</div>
}
function Donut({segments,center,centerLabel}:{segments:Segment[];center:string;centerLabel:string}){
 const total=segments.reduce((sum,s)=>sum+s.value,0);let at=0
 const stops=segments.filter(s=>s.value>0).map(s=>{const start=at;at+=s.value/total*100;return s.color+' '+start+'% '+at+'%'})
 return <div className="flex flex-col sm:flex-row xl:flex-col 2xl:flex-row items-center gap-5 min-h-44">
  <div role="img" aria-label={centerLabel+': '+center+'; '+segments.map(s=>s.label+' '+s.value).join(', ')} className="relative shrink-0 w-36 h-36 sm:w-40 sm:h-40 rounded-full" style={{background:total?'conic-gradient('+stops.join(',')+')':'#e6ebf0'}}><div className="absolute inset-[17%] bg-white rounded-full flex flex-col justify-center items-center text-center"><span className="text-xl sm:text-2xl font-semibold tabular-nums text-slate-900">{center}</span><span className="text-[11px] text-slate-500 px-2">{centerLabel}</span></div></div>
  <div className="flex-1 w-full min-w-0 space-y-2">{segments.map(s=>{const content=<><span className="rounded-sm w-2.5 h-2.5 shrink-0" style={{background:s.color}}/><span className="flex-1 min-w-0 text-sm leading-5">{s.label}</span><span className="font-semibold tabular-nums text-right">{num(s.value)}</span></>;return s.href?<Link key={s.key} href={s.href} className="flex items-center gap-2 rounded-md px-1 py-1 hover:bg-slate-50">{content}</Link>:<div key={s.key} className="flex items-center gap-2 px-1 py-1" >{content}</div>})}</div>
 </div>
}
function TrendChart({items,series,noData}:{items:TrendItem[];series:{label:string;color:string}[];noData:string}){
 const maximum=Math.max(0,...items.flatMap(i=>i.values)),top=Math.max(1,Math.ceil(maximum/4)*4)
 if(!maximum)return <Empty>{noData}</Empty>
 const step=Math.max(1,Math.ceil(items.length/8)),minWidth=Math.max(360,items.length*24)
 return <div>
  <div className="flex flex-wrap items-center gap-4 mb-3 text-xs text-slate-600">{series.map(s=><span key={s.label} className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm" style={{background:s.color}}/>{s.label}</span>)}</div>
  <div className="overflow-x-auto pb-1"><div className="flex gap-2" style={{minWidth}}>
   <div className="relative h-44 shrink-0 w-9 text-[10px] text-slate-500 tabular-nums">{[top,top*.75,top*.5,top*.25,0].map((v,i)=><span key={i} className="absolute right-1 -translate-y-1/2" style={{top:i*25+'%'}}>{num(v)}</span>)}</div>
   <div className="flex-1 min-w-0 relative"><div className="absolute h-44 inset-x-0 top-0 pointer-events-none">{[0,25,50,75,100].map(p=><div key={p} className="absolute w-full border-t border-slate-100" style={{top:p+'%'}}/>)}</div>
    <div className="relative flex items-end gap-1 sm:gap-2 h-44 border-b border-slate-300">{items.map(item=><div key={item.key} className="flex-1 min-w-0 h-full flex items-end justify-center gap-0.5">{item.values.map((value,i)=><Link key={i} href={item.hrefs[i]} title={item.label+' · '+series[i].label+': '+num(value)} aria-label={item.label+', '+series[i].label+': '+num(value)} className="group h-full flex-1 max-w-10 flex items-end rounded-sm hover:bg-slate-100" style={{minWidth:3}}><span className="w-full rounded-t-sm group-hover:opacity-75" style={{height:value?Math.max(2,value/top*100)+'%':'2px',background:value?series[i].color:'#e4eaf0'}}/></Link>)}</div>)}</div>
    <div className="flex gap-1 sm:gap-2 mt-2">{items.map((item,i)=><span key={item.key} className="flex-1 min-w-0 text-center text-[10px] text-slate-500 whitespace-nowrap">{i%step===0||i===items.length-1?item.label:''}</span>)}</div>
   </div>
  </div></div>
 </div>
}
function HorizontalBars({rows,max,color='#087b7a',empty='No records for this period.'}:{rows:BarItem[];max?:number;color?:string;empty?:string}){
 if(!rows.length)return <Empty>{empty}</Empty>
 const top=max??Math.max(1,...rows.map(row=>row.value))
 return <div className="space-y-3">{rows.slice(0,8).map(row=><Link key={row.key} href={row.href} className="block rounded-md hover:bg-slate-50 p-1 -m-1"><div className="flex items-start justify-between gap-2 mb-1.5"><div className="min-w-0"><p className="text-sm font-medium truncate" title={row.label}>{row.label}</p>{row.detail&&<p className="text-xs text-slate-500 truncate">{row.detail}</p>}</div><span className="font-semibold text-sm tabular-nums shrink-0">{row.display??num(row.value)}</span></div><div className="h-2 rounded-full bg-slate-100 overflow-hidden"><div className="h-full rounded-full" style={{width:Math.min(100,row.value/Math.max(1,top)*100)+'%',background:color}}/></div></Link>)}</div>
}
function DataTable({headers,rows,empty}:{headers:string[];rows:{key:string;cells:ReactNode[]}[];empty:string}){
 const [page,setPage]=useState(0),size=8,pages=Math.max(1,Math.ceil(rows.length/size)),current=Math.min(page,pages-1)
 if(!rows.length)return <Empty>{empty}</Empty>
 return <><div className="overflow-x-auto"><table className="w-full text-sm text-left whitespace-nowrap"><thead><tr>{headers.map(h=><th key={h} scope="col">{h}</th>)}</tr></thead><tbody>{rows.slice(current*size,(current+1)*size).map(row=><tr key={row.key}>{row.cells.map((cell,i)=><td key={i}>{cell}</td>)}</tr>)}</tbody></table></div>{pages>1&&<div className="mt-3 flex items-center justify-between gap-2 text-xs text-slate-500"><span>{num(rows.length)} records</span><div className="flex items-center gap-2"><button type="button" aria-label="Previous page" className="ui-secondary !p-2" disabled={current===0} onClick={()=>setPage(current-1)}><ChevronLeft size={16}/></button><span>{current+1} / {pages}</span><button type="button" aria-label="Next page" className="ui-secondary !p-2" disabled={current===pages-1} onClick={()=>setPage(current+1)}><ChevronRight size={16}/></button></div></div>}</>
}
function TodayAttendance({data:d}:{data:OverviewData}){
 const today=d.attendance.today
 return <section className={panel}><SectionHeader title="Today's trainer attendance" href={attendanceLink(d,{month:d.today.slice(0,7),date:d.today})}/><div className="grid grid-cols-2 lg:grid-cols-4 gap-3">{[{label:'Expected',value:today.expected,status:''},{label:'Clocked in',value:today.clockedIn,status:'in_progress'},{label:'Late arrivals',value:today.late,status:'late'},{label:'Not clocked in',value:today.notClockedIn,status:'awaiting'}].map(c=><Link key={c.label} href={attendanceLink(d,{month:d.today.slice(0,7),date:d.today})} className="bg-slate-50 rounded-lg p-3 hover:bg-slate-100"><span className="text-xs text-slate-600">{c.label}</span><div className="font-semibold text-xl mt-1 tabular-nums">{num(c.value)}</div></Link>)}</div></section>
}
function PersonalCalendar({data:d}:{data:OverviewData}){
 const c=d.attendance.calendar,first=new Date((c[0]?.date||d.today)+'T00:00:00Z'),offset=(first.getUTCDay()+6)%7
 const statuses=[...new Set(c.flatMap(r=>r.status?[r.status]:[]))]
 return <section className={panel}><SectionHeader title={'My attendance · '+monthLabel(d.attendance.calendarMonth)} href={attendanceLink(d)}/><div className="grid grid-cols-7 gap-1 sm:gap-1.5 text-center">{['M','T','W','T','F','S','S'].map((v,i)=><span key={'weekday'+i} className="text-[11px] text-slate-500 font-medium">{v}</span>)}{Array.from({length:offset},(_,i)=><span key={'blank'+i}/>)}{c.map(r=><Link href={attendanceLink(d,{date:r.date})} key={r.date} title={dateLabel(r.date)+' · '+(r.status?STATUS_LABEL[r.status]:'No record')} aria-label={dateLabel(r.date)+', '+(r.status?STATUS_LABEL[r.status]:'No record')} className={'min-h-8 grid place-items-center rounded-md text-xs font-medium '+(r.status?STATUS_COLOR[r.status]:'bg-slate-50 text-slate-400')+' '+(r.date===d.today?'ring-1 ring-indigo-500':'')}>{Number(r.date.slice(-2))}</Link>)}</div><div className="mt-3 flex flex-wrap gap-x-3 gap-y-1.5">{statuses.map(s=><span key={s} className="inline-flex items-center gap-1.5 text-xs text-slate-600"><span className={'w-3 h-3 rounded-sm '+STATUS_COLOR[s]}/>{STATUS_LABEL[s]}</span>)}</div></section>
}
function Approvals({data:d}:{data:OverviewData}){
 const rows=[{label:'Leave requests',value:d.approvals.leave,href:'/dashboard/leave',icon:CalendarDays},{label:'Regularizations',value:d.approvals.regularization,href:attendanceLink(d,{month:d.today.slice(0,7),tab:'requests'}),icon:Clock},{label:'Issue reviews',value:d.approvals.issues,href:issueLink(d,{status:d.role==='trainer'?'pending_teacher_approval':'pending_admin_approval'}),icon:ClipboardCheck}]
 return <section className={panel}><div className="flex items-center justify-between mb-3"><h2>{d.role==='admin'?'Pending approvals':'Pending requests & reviews'}</h2><span className="rounded-full bg-amber-50 text-amber-800 font-semibold px-2.5 py-1 text-xs">{rows.reduce((s,r)=>s+r.value,0)}</span></div><div className="divide-y divide-slate-100">{rows.map(c=><Link href={c.href} key={c.label} className="flex items-center gap-3 py-3 hover:bg-slate-50"><span className="work-icon"><c.icon size={18}/></span><span className="flex-1 text-sm font-semibold">{c.label}</span><strong className="tabular-nums text-lg">{num(c.value)}</strong><ChevronRight size={16} className="text-slate-400"/></Link>)}</div></section>
}
function ActivityLog({data:d}:{data:OverviewData}){
 return <section className={panel}><SectionHeader title="Recent activity"/>{!d.activity.length?<Empty>No recent activity.</Empty>:<div className="divide-y divide-slate-100">{d.activity.map(r=><Link key={r.type+r.key} href={r.type==='session'?sessionLink(d,{school:r.schoolId}):issueLink(d,{school:r.schoolId})} className="flex items-center gap-3 py-3 hover:bg-slate-50"><span className="rounded-md bg-indigo-50 text-indigo-600 p-2 shrink-0">{r.type==='session'?<BookOpen size={16}/>:<ClipboardList size={16}/>}</span><div className="min-w-0 flex-1"><p className="text-sm font-medium truncate">{r.title}</p><p className="text-xs text-slate-500 truncate">{r.school} · {r.detail}</p></div><time className="text-[11px] text-right text-slate-500 shrink-0" dateTime={r.date}>{timeLabel(r.date)}</time></Link>)}</div>}</section>
}
function LearningDashboard({data:d}:{data:OverviewData}){
 const directory=d.directory,l=d.learning,admin=d.role==='admin'
 const directoryMetrics:Metric[]=admin?[
  {label:'Active schools',value:directory.schools,icon:School,href:'/dashboard/schools'},
  {label:'Active trainers',value:directory.trainers,icon:UsersRound,href:'/dashboard/trainers'},
  {label:'Total students',value:directory.registeredStudents,icon:GraduationCap,href:'/dashboard/roster',detail:directory.students!==directory.registeredStudents?num(directory.students)+' active':undefined},
  {label:'Total classes',value:directory.registeredClasses,icon:BookOpen,href:'/dashboard/roster',detail:directory.classes!==directory.registeredClasses?num(directory.classes)+' active':undefined},
 ]:[
  {label:'Total students',value:directory.registeredStudents,icon:GraduationCap,href:'/dashboard/roster',detail:directory.students!==directory.registeredStudents?num(directory.students)+' active':undefined},
  {label:'Total classes',value:directory.registeredClasses,icon:BookOpen,href:'/dashboard/roster',detail:directory.classes!==directory.registeredClasses?num(directory.classes)+' active':undefined},
 ]
 const performance:Metric[]=[
  {label:'Sessions conducted',value:l.sessions,icon:CalendarCheck,href:sessionLink(d)},
  {label:'Teaching time',value:l.sessions?durationLabel(l.minutes):'—',icon:Clock,href:sessionLink(d)},
  {label:'Student attendance',value:formatPercent(l.rate),icon:GraduationCap,href:sessionLink(d),detail:num(l.present+l.late)+' / '+num(l.present+l.late+l.absent)+' session marks'},
  {label:admin?'Trainer attendance':'My attendance',value:formatPercent(d.attendance.rate),icon:ClipboardCheck,href:attendanceLink(d),detail:num(d.attendance.eligible)+' evaluated working days'},
 ]
 const marks:Segment[]=[{key:'present',label:'Present',value:l.present,color:'#1b9276',href:sessionLink(d)},{key:'late',label:'Late',value:l.late,color:'#e3a239',href:sessionLink(d)},{key:'absent',label:'Absent',value:l.absent,color:'#da6172',href:sessionLink(d)}]
 const trend=d.trend.map(r=>({key:r.key,label:d.bucketByMonth?monthLabel(r.key).split(' ')[0]:r.key.slice(8)+'/'+r.key.slice(5,7),values:[r.sessions],hrefs:[sessionLink(d,bucketRange(d,r.key))]}))
 const classBars=d.classes.filter(c=>c.rate!==null).sort((a,b)=>(b.rate??0)-(a.rate??0)||a.name.localeCompare(b.name)).map(c=>({key:c.id,label:c.name,detail:admin?c.schoolName+' · '+num(c.sessions)+' sessions':num(c.sessions)+' sessions',value:c.rate??0,display:formatPercent(c.rate),href:analyticsLink(d,c.schoolId,c.id)}))
 const trainerBars=d.trainers.map(t=>({key:t.id,label:t.name,value:t.minutes,display:t.sessions?durationLabel(t.minutes):'—',detail:num(t.sessions)+' sessions',href:sessionLink(d,{trainer:t.id})}))
 return <>
  {admin&&<TodayAttendance data={d}/>}
  <Approvals data={d}/>
  <section className="space-y-3"><h2 className="text-base">Current directory</h2><Metrics items={directoryMetrics}/></section>
  <section className="space-y-3"><h2 className="text-base">Performance</h2><Metrics items={performance}/></section>
  <div className="grid lg:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)] gap-4"><section className={panel}><SectionHeader title="Robotics session trend" href={sessionLink(d)}/><TrendChart items={trend} series={[{label:'Completed sessions',color:'#087b7a'}]} noData="No completed sessions in this period."/></section><section className={panel}><SectionHeader title="Student participation" href={sessionLink(d)}/><Donut segments={marks} center={formatPercent(l.rate)} centerLabel="Attendance"/></section></div>
  <div className="grid lg:grid-cols-2 gap-4"><section className={panel}><SectionHeader title="Class-wise participation" href="/dashboard/roster"/><HorizontalBars rows={classBars} max={100} color="#1b9276" empty="No student attendance recorded."/></section>
   {admin?<section className={panel}><SectionHeader title="Teaching hours by trainer" href={sessionLink(d)}/><HorizontalBars rows={trainerBars} empty="No teaching hours recorded."/></section>:<PersonalCalendar data={d}/>}
  </div>
  <section className={panel}><SectionHeader title={admin?'Trainer attendance breakdown':'My attendance breakdown'} href={attendanceLink(d)} label="Monthly register"/>{d.attendance.counts.some(c=>c.value>0)&&<div className="flex h-3 rounded-full overflow-hidden bg-slate-100 mb-4">{d.attendance.counts.filter(c=>c.value>0).map((c,index)=><Link key={c.key} href={attendanceLink(d,{status:c.key})} aria-label={c.label+': '+num(c.value)} title={c.label+': '+num(c.value)} style={{flex:c.value,background:({present:'#1b9276',in_progress:'#76ad9b',late:'#e3a239',early:'#ce8e3f',late_early:'#bd762f',missed_in:'#d97790',missed_out:'#cd596a',absent:'#bd3e59',regularized:'#087b7a',awaiting:'#9ca9ba',leave:'#7792b3',holiday:'#dce3ec'} as Record<string,string>)[c.key]||palette[index%palette.length]}}/>)}</div>}<div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-2">{d.attendance.counts.filter(c=>c.value>0||['present','late','absent','missed_in','missed_out','regularized'].includes(c.key)).map(c=><Link key={c.key} href={attendanceLink(d,{status:c.key})} className="rounded-lg border border-slate-200 px-3 py-3 hover:border-indigo-300"><span className="text-xs text-slate-500">{c.label}</span><div className="flex items-center justify-between mt-1"><span className="text-xl font-semibold tabular-nums">{num(c.value)}</span><span className={'w-3 h-3 rounded-sm '+STATUS_COLOR[c.key as keyof typeof STATUS_COLOR]}/></div></Link>)}</div></section>
  {admin&&<section className={panel}><SectionHeader title="School performance" href="/dashboard/schools" label="School directory"/><DataTable headers={['School','Active trainers','Active students','Active classes','Sessions','Teaching time','Attendance','Open issues']} empty="No schools for this selection." rows={d.schools.map(s=>({key:s.id,cells:[<Link key="school" href={analyticsLink(d,s.id)} className="font-semibold text-indigo-600 hover:underline">{s.name}{!s.active&&<span className="block text-xs text-slate-500">Inactive / archived</span>}</Link>,num(s.trainers),num(s.students),num(s.classes),num(s.sessions),s.sessions?durationLabel(s.minutes):'—',formatPercent(s.rate),<Link key="issues" className="text-indigo-600" href={issueLink(d,{school:s.id,open:'1'})}>{num(s.openIssues)}</Link>]}))}/></section>}
  <section className={panel}><SectionHeader title="Class performance" href="/dashboard/roster"/><DataTable headers={admin?['School','Class','Active students','Sessions','Teaching time','Attendance']:['Class','Active students','Sessions','Teaching time','Attendance']} empty="No classes for this selection." rows={d.classes.map(c=>({key:c.id,cells:[...(admin?[c.schoolName]:[]),<Link key="class" href={analyticsLink(d,c.schoolId,c.id)} className="font-semibold text-indigo-600 hover:underline">{c.name}</Link>,num(c.students),num(c.sessions),c.sessions?durationLabel(c.minutes):'—',formatPercent(c.rate)]}))}/></section>
 </>
}
function IssueDashboard({data:d}:{data:OverviewData}){
 const i=d.issues,provider=d.role==='service_provider'
 const metrics:Metric[]=[
  ...(provider?[{label:'Schools with access',value:d.directory.schools,icon:School,href:issueLink(d)}]:[]),
  {label:'Open issues',value:i.open,icon:Wrench,href:issueLink(d,{open:'1'})},
  {label:'Reported in period',value:i.reported,icon:ClipboardList,href:issueLink(d,{from:d.filter.range.from,to:d.filter.range.to})},
  {label:'Resolved in period',value:i.resolved,icon:ClipboardCheck,href:issueLink(d,{resolvedFrom:d.filter.range.from,resolvedTo:d.filter.range.to})},
  ...(provider?[{label:'Awaiting repair',value:i.awaitingRepair,icon:Wrench,href:issueLink(d,{repair:'1'})},{label:'Average resolution time',value:i.averageResolutionMinutes===null?'—':i.averageResolutionMinutes<60?Math.round(i.averageResolutionMinutes)+' min':formatHours(i.averageResolutionMinutes)+' h',icon:Clock,href:issueLink(d,{resolvedFrom:d.filter.range.from,resolvedTo:d.filter.range.to})}]:[{label:'Awaiting review',value:i.awaitingReview,icon:Clock,href:issueLink(d,{review:'1'})}])
 ]
 const trend=d.trend.map(r=>{const dates=bucketRange(d,r.key);return {key:r.key,label:d.bucketByMonth?monthLabel(r.key).split(' ')[0]:r.key.slice(8)+'/'+r.key.slice(5,7),values:[r.reported,r.resolved],hrefs:[issueLink(d,dates),issueLink(d,{resolvedFrom:dates.from,resolvedTo:dates.to})]}})
 const colors:Record<string,string>={reported:'#da6172',inspected:'#e3a239',resolved:'#1b9276',pending_teacher_approval:'#7792b3',pending_admin_approval:'#7563b4'}
 const backlog:Segment[]=i.backlog.filter(c=>!['approved','rejected'].includes(c.key)).map(c=>({...c,color:colors[c.key]||palette[0],href:issueLink(d,{status:c.key})}))
 const categories=i.categories.map(c=>({...c,href:issueLink(d,{category:c.key,open:'1'})})).sort((a,b)=>b.value-a.value)
 return <section className="space-y-4"><h2 className="text-base font-semibold">Service desk</h2><Metrics items={metrics}/><div className="grid lg:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)] gap-4"><section className={panel}><SectionHeader title="Issue reporting & resolution" href={issueLink(d)}/><TrendChart items={trend} series={[{label:'Reported',color:'#087b7a'},{label:'Resolved',color:'#1b9276'}]} noData="No issue activity in this period."/></section><section className={panel}><SectionHeader title="Current issue backlog" href={issueLink(d,{open:'1'})}/><Donut segments={backlog} center={num(i.open)} centerLabel="Open issues"/></section></div><div className="grid lg:grid-cols-2 gap-4"><section className={panel}><SectionHeader title="Open issues by category" href={issueLink(d,{open:'1'})}/><HorizontalBars rows={categories} color="#7792b3"/></section><section className={panel}><SectionHeader title="Open issues by school" href={issueLink(d,{open:'1'})}/><HorizontalBars rows={[...d.schools].sort((a,b)=>b.openIssues-a.openIssues).map(s=>({key:s.id,label:s.name,value:s.openIssues,href:issueLink(d,{school:s.id,open:'1'})}))} empty="No schools available."/></section></div>{provider&&<section className={panel}><SectionHeader title="School support register" href={issueLink(d)}/><DataTable headers={['School','Open issues']} empty="No schools available." rows={d.schools.map(s=>({key:s.id,cells:[<Link key="school" className="font-semibold text-indigo-600 hover:underline" href={issueLink(d,{school:s.id})}>{s.name}</Link>,num(s.openIssues)]}))}/></section>}</section>
}
export function OverviewContent({data:d}:{data:OverviewData}){
 const [view,setView]=useState('Summary'),admin=d.role==='admin',provider=d.role==='service_provider'
 const metrics:Metric[]=provider?[{label:'Open issues',value:d.issues.open,icon:Wrench,href:issueLink(d,{open:'1'})},{label:'Awaiting repair',value:d.issues.awaitingRepair,icon:ClipboardList,href:issueLink(d,{repair:'1'})},{label:'Resolved in period',value:d.issues.resolved,icon:ClipboardCheck,href:issueLink(d)}]:[
 {label:admin?'Active schools':'Active classes',value:admin?d.directory.schools:d.directory.classes,icon:School,href:admin?'/dashboard/schools':'/dashboard/roster'},
 {label:admin?'Active trainers':'Total students',value:admin?d.directory.trainers:d.directory.registeredStudents,icon:UsersRound,href:admin?'/dashboard/trainers':'/dashboard/roster'},
 {label:admin?'Total students':'Completed sessions',value:admin?d.directory.registeredStudents:d.learning.sessions,icon:admin?GraduationCap:BookOpen,href:admin?'/dashboard/roster':sessionLink(d)},
 {label:admin?'Completed sessions':'Student attendance',value:admin?d.learning.sessions:formatPercent(d.learning.rate),icon:admin?BookOpen:CalendarCheck,href:sessionLink(d)}]
 const trend=d.trend.map(r=>({key:r.key,label:d.bucketByMonth?monthLabel(r.key).split(' ')[0]:r.key.slice(8)+'/'+r.key.slice(5,7),values:[provider?r.reported:r.sessions],hrefs:[provider?issueLink(d,bucketRange(d,r.key)):sessionLink(d,bucketRange(d,r.key))]}))
 return <div className="space-y-4"><nav aria-label="Overview sections" className="executive-tabs flex gap-1 overflow-x-auto">{['Summary',...(!provider?['Learning & attendance']:[]),'Service desk','Recent activity'].map(v=><button type="button" className="profile-tab" key={v} aria-pressed={view===v} onClick={()=>setView(v)}>{v}</button>)}</nav>
 <div hidden={view!=='Summary'} className="space-y-4"><Metrics items={metrics}/>
 <div className="grid xl:grid-cols-[minmax(0,1.9fr)_minmax(290px,1fr)] gap-4 items-start summary-priority-grid"><section className={panel+' summary-activity'}><SectionHeader title={provider?'Issue activity':'Robotics session activity'} href={provider?issueLink(d):sessionLink(d)}/><ActivityArea items={trend} label={provider?'Reported issues':'Completed sessions'}/></section><div className="space-y-4 summary-exceptions">{!provider&&<Approvals data={d}/>}<section className={panel}><SectionHeader title="Service desk" href={issueLink(d)}/><div className="grid grid-cols-2 gap-2"><Link href={issueLink(d,{open:'1'})} className="exception-tile"><span>Open issues</span><strong>{num(d.issues.open)}</strong></Link><Link href={issueLink(d,{review:'1'})} className="exception-tile"><span>Awaiting review</span><strong>{num(d.issues.awaitingReview)}</strong></Link></div></section></div></div>
 <div className="grid xl:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] gap-4 items-start">{admin?<TodayAttendance data={d}/>:!provider?<section className={panel}><SectionHeader title="Student participation" href={sessionLink(d)}/><Donut segments={[{key:'present',label:'Present',value:d.learning.present,color:'#087b7a'},{key:'late',label:'Late',value:d.learning.late,color:'#e3a239'},{key:'absent',label:'Absent',value:d.learning.absent,color:'#da6172'}]} center={formatPercent(d.learning.rate)} centerLabel="Attendance"/></section>:<section className={panel}><SectionHeader title="Schools requiring support" href={issueLink(d,{open:'1'})}/><HorizontalBars rows={[...d.schools].sort((a,b)=>b.openIssues-a.openIssues).map(r=>({key:r.id,label:r.name,value:r.openIssues,href:issueLink(d,{school:r.id,open:'1'})}))}/></section>}<ActivityLog data={d}/></div></div>
 {!provider&&<div hidden={view!=='Learning & attendance'} className="space-y-5"><LearningDashboard data={d}/></div>}<div hidden={view!=='Service desk'}><IssueDashboard data={d}/></div><div hidden={view!=='Recent activity'}><ActivityLog data={d}/></div></div>
}
export default function OverviewDashboard(){
 const profile=useStaff(),role=profile.role,today=istToday()
 const [period,setPeriod]=useState<OverviewPeriod>('month'),[custom,setCustom]=useState(()=>overviewRange('month',today))
 const [school,setSchool]=useState(''),[classId,setClass]=useState(''),[trainer,setTrainer]=useState('')
 const [snapshot,setSnapshot]=useState<{key:string;data:OverviewData}|null>(null),[loading,setLoading]=useState(true),[error,setError]=useState(''),[revision,setRevision]=useState(0),[exporting,setExporting]=useState(false),[exportError,setExportError]=useState('')
 const [filtersOpen,setFiltersOpen]=useState(false)
 let range,rangeError=''
 try{range=overviewRange(period,today,custom)}catch(e){rangeError=e instanceof Error?e.message:'Invalid date range.'}
 const key=range?new URLSearchParams({from:range.from,to:range.to,school,class:classId,trainer}).toString():''
 const requestKey=role+':'+profile.id+':'+key
 const data=snapshot?.key===requestKey?snapshot.data:null
 const options=snapshot?.data.role===role?snapshot.data.options:null
 useEffect(()=>{
  if(!key){setLoading(false);return}
  let live=true,running=false,controller:AbortController|null=null
  async function load(){
   if(!live||running)return
   running=true;controller=new AbortController();setLoading(true);setError('')
   const timer=setTimeout(()=>controller?.abort(),45000)
   try{
    const response=await fetch('/api/overview?'+key,{cache:'no-store',signal:controller.signal})
    const result=await response.json() as {success:true;data:OverviewData}|{success:false;error:string}
    if(!response.ok||!result.success)throw new Error(result.success?'Unable to load overview.':result.error)
    if(live)setSnapshot({key:requestKey,data:result.data})
   }catch(e){if(live)setError(controller?.signal.aborted?'Overview request timed out. Retry.':e instanceof Error?e.message:'Unable to load overview.')}
   finally{clearTimeout(timer);running=false;if(live)setLoading(false)}
  }
  void load()
  const refresh=()=>{if(document.visibilityState==='visible')void load()}
  const interval=window.setInterval(refresh,120000)
  window.addEventListener('focus',refresh)
  return()=>{live=false;controller?.abort();window.clearInterval(interval);window.removeEventListener('focus',refresh)}
 },[key,requestKey,revision])
 async function download(kind:'xlsx'|'pdf'){
  if(!data||exporting)return
  setExporting(true);setExportError('')
  try{await exportOverview(data,kind)}catch{setExportError('Export failed. Retry.')}finally{setExporting(false)}
 }
 const assigned=role==='trainer'?options?.schools[0]?.name:null
 function reset(){setPeriod('month');setCustom(overviewRange('month',today));setSchool('');setClass('');setTrainer('')}
 return <div className="executive-dashboard space-y-4">
  <header className="flex flex-wrap justify-between items-center gap-3"><div><h1>Overview</h1><p className="text-sm text-slate-500 mt-1">{range?periodTitle(range):"Select reporting period"}</p>{assigned&&<p className="text-sm text-slate-600 mt-1">{assigned}</p>}</div><div className="flex flex-wrap items-center gap-2"><button type="button" className="ui-secondary" disabled={!key||loading} onClick={()=>setRevision(n=>n+1)}><RefreshCw size={15} className={loading?'animate-spin':''}/> Refresh</button><button type="button" className="ui-secondary" disabled={!data||exporting} onClick={()=>void download('xlsx')}><Download size={15}/> Excel</button><button type="button" className="ui-secondary" disabled={!data||exporting} onClick={()=>void download('pdf')}><Download size={15}/> PDF</button></div></header>
  <section className={panel+' space-y-3 overview-filter-panel'} aria-label="Overview filters"><button type="button" className="overview-filter-toggle" aria-expanded={filtersOpen} aria-controls="overview-filter-fields" onClick={()=>setFiltersOpen(v=>!v)}><SlidersHorizontal size={17}/><span className="font-semibold">Filters</span><span className="ml-auto text-xs text-slate-500">{filtersOpen?'Hide':'Show'}</span></button><div id="overview-filter-fields" className={'grid sm:grid-cols-2 xl:grid-cols-4 gap-3 '+(!filtersOpen?'overview-filter-collapsed':'')}>
   <label>Period<select className={field} value={period} onChange={e=>setPeriod(e.target.value as OverviewPeriod)}><option value="today">Today</option><option value="month">This month</option><option value="academic">Academic year</option><option value="custom">Custom dates</option></select></label>
   {role!=='trainer'&&<label>School<select className={field} value={school} onChange={e=>{setSchool(e.target.value);setClass('')}}><option value="">All schools</option>{options?.schools.map(s=><option key={s.id} value={s.id}>{s.name}{s.deleted_at?' · Archived':!s.is_active?' · Inactive':''}</option>)}</select></label>}
   {role!=='service_provider'&&<label>Class (sessions)<select className={field} value={classId} onChange={e=>setClass(e.target.value)}><option value="">All classes</option>{options?.classes.filter(c=>!school||school===c.school_id).map(c=><option key={c.id} value={c.id}>{c.name}{role==='admin'&&!school?' · '+(options.schools.find(s=>s.id===c.school_id)?.name||'School'):''}{!c.is_active||c.deleted_at?' · Inactive':''}</option>)}</select></label>}
   {role==='admin'&&<label>Trainer<select className={field} value={trainer} onChange={e=>setTrainer(e.target.value)}><option value="">All trainers</option>{options?.trainers.map(t=><option key={t.id} value={t.id}>{t.full_name}{t.deleted_at||!t.is_active?' · Inactive':''}</option>)}</select></label>}
   {period==='custom'&&<><label>From<input type="date" className={field} min="2000-01-01" max={today} value={custom.from} onChange={e=>setCustom(c=>({...c,from:e.target.value}))}/></label><label>To<input type="date" className={field} min={custom.from} max={today} value={custom.to} onChange={e=>setCustom(c=>({...c,to:e.target.value}))}/></label></>}
  </div><div className="flex items-center justify-between gap-2 flex-wrap text-xs">{(school||classId||trainer||period!=='month')&&<button type="button" className="font-medium text-indigo-600 hover:underline" onClick={reset}>Reset filters</button>}{data&&<span className="text-slate-500">Updated {new Date(data.generatedAt).toLocaleTimeString('en-IN',{timeZone:'Asia/Kolkata',hour:'2-digit',minute:'2-digit'})}</span>}</div></section>
  {(error||rangeError||exportError)&&<div role="alert" className="rounded-lg bg-red-50 border border-red-100 p-3 text-sm text-red-800">{rangeError||error||exportError}{error&&<button className="ml-2 font-medium underline" type="button" onClick={()=>setRevision(n=>n+1)}>Retry</button>}</div>}
  {data?<OverviewContent data={data}/>:key&&(!error||loading)?<div aria-busy="true" role="status"><p className="sr-only">Loading overview</p><div className="grid grid-cols-2 xl:grid-cols-4 gap-3">{Array.from({length:4},(_,i)=><div key={i} className="h-28 rounded-xl bg-white border border-slate-200 animate-pulse"><div className="m-4 h-3 w-24 bg-slate-100 rounded"/><div className="m-4 h-7 w-14 bg-slate-100 rounded"/></div>)}</div><div className="mt-4 h-64 rounded-xl bg-white border border-slate-200 animate-pulse"/></div>:null}
 </div>
}
