'use client'
import {useState,useEffect,Suspense,type FormEvent} from 'react'
import Link from 'next/link'
import {useSearchParams} from 'next/navigation'
import {getTrainerOptions} from '@/actions/trainer-history'
import {assignmentStatus,assignmentDateNote} from '@/lib/trainer-history'
import {formatSessionStart} from '@/lib/robotics-sessions'
import {issueCategoryLabel} from '@/lib/issue-categories'
import {useStaff} from '@/components/staff-context'
import {getMonthlyReportData,getReportSchools} from '@/actions/reports'
import {jsPDF} from 'jspdf'
import ExcelJS from 'exceljs'
import {FileDown,FileText} from 'lucide-react'
type Data=Awaited<ReturnType<typeof getMonthlyReportData>>
type Section={title:string;head:string[];rows:string[][]}
const field='w-full rounded-lg p-2.5 border border-slate-300'
const fmt=(t?:string|null)=>t?new Date(t).toLocaleString('en-IN',{timeZone:'Asia/Kolkata'}):'—'
function sections(d:Data):Section[]{return [
 {title:'Summary',head:['Metric','Count'],rows:Object.entries(d.summary).map(([k,v])=>[k.replace(/([A-Z])/g,' $1').replace(/^./,c=>c.toUpperCase()),String(v)])},
 {title:'Trainer Assignment History',head:['Trainer','Joining / recorded','Leaving / recorded','Status','Reason / notes'],rows:d.assignments.map(a=>[a.trainer?.full_name||'Unknown',a.started_on+(assignmentDateNote(a)?' (estimated)':''),a.ended_on||'—',assignmentStatus(a),a.notes||a.end_reason||'—'])},
 {title:'Trainer Raw Punches',head:['Date','Trainer','Actual in (IST)','Actual out (IST)','Raw check-in status'],rows:d.trainerAttendance.map(t=>[t.attendance_date,t.trainer?.full_name||'Unknown',fmt(t.check_in_time),fmt(t.check_out_time),t.status])},
 {title:'Legacy Student Attendance',head:['Student','Roll','Class','Date','Status','Marked by'],rows:d.studentAttendance.map(s=>[s.student?.full_name||'Unknown',s.student?.roll_number||'—',s.class?.name||'—',s.attendance_date,s.status,s.trainer?.full_name||'Unknown'])},
 {title:'Robotics Sessions',head:['Date','Start time (IST)','Class','Trainer','Topic','Minutes','Present','Late','Absent','Remarks'],rows:d.roboticsSessions.map(s=>[s.session_date,formatSessionStart(s.started_at),s.class_name,s.trainer_name,s.topic,String(s.duration_minutes),String(s.present_count),String(s.late_count),String(s.absent_count),s.remarks])},
 {title:'Leave Requests',head:['Trainer','From','To','Status'],rows:d.leaveRequests.map(l=>[l.trainer?.full_name||'Unknown',l.start_date,l.end_date,l.status])},
 {title:'Issue Reports',head:['Reported by','Category','Description','Status','Created'],rows:d.issueReports.map(i=>[i.trainer?.full_name||'Unknown',issueCategoryLabel(i.category),i.description,i.status,fmt(i.created_at)])},
]}
function ReportsContent(){
 const profile=useStaff();const params=useSearchParams()
 const initialSchool=params.get('school')||'',initialTrainer=params.get('trainer')||''
 const [schools,setSchools]=useState<{id:string;name:string}[]>([]),[schoolId,setSchoolId]=useState(initialSchool),[schoolError,setSchoolError]=useState('')
 const [trainers,setTrainers]=useState<{id:string;name:string;current:boolean}[]>([]),[trainerId,setTrainerId]=useState(initialTrainer),[trainersLoading,setTrainersLoading]=useState(false)
 useEffect(()=>{let live=true;if(profile.role==='admin')void getReportSchools().then(items=>{if(live){setSchools(items);setSchoolId(old=>items.some(s=>s.id===old)?old:items.length===1?items[0].id:'')}}).catch(e=>{if(live)setSchoolError(e instanceof Error?e.message:String(e))});return()=>{live=false}},[profile.role])
 useEffect(()=>{let live=true;setTrainers([]);setSchoolError('');if(schoolId&&profile.role==='admin'){
  setTrainersLoading(true);void getTrainerOptions(schoolId).then(items=>{if(live){setTrainers(items);setTrainerId(old=>items.some(t=>t.id===old)?old:'')}}).catch(e=>{if(live)setSchoolError(e instanceof Error?e.message:String(e))}).finally(()=>{if(live)setTrainersLoading(false)})
 }else{setTrainerId('');setTrainersLoading(false)}return()=>{live=false}},[schoolId,profile.role])
 const [month,setMonth]=useState(new Date().getMonth()+1),[year,setYear]=useState(new Date().getFullYear()),[data,setData]=useState<Data|null>(null),[busy,setBusy]=useState(false),[notice,setNotice]=useState('')
 useEffect(()=>{setData(null);setNotice('')},[schoolId,trainerId,month,year])
 async function load(e:FormEvent){e.preventDefault();if(!schoolId)return;setBusy(true);setData(null);try{setData(await getMonthlyReportData(schoolId,month,year,trainerId));setNotice('Report ready.')}catch(e){setNotice('Error: '+(e instanceof Error?e.message:String(e)))}finally{setBusy(false)}}
 const period=month?`${year}-${String(month).padStart(2,'0')}`:String(year)
 const suffix=trainerId?'_'+trainerId.slice(0,8):''
 async function pdf(){if(!data)return;setBusy(true);try{const doc=new jsPDF({orientation:'landscape'}),width=doc.internal.pageSize.getWidth(),height=doc.internal.pageSize.getHeight(),margin=12
  let y=margin
  const pageTitle=()=>{doc.setFontSize(15);doc.text('CYIENT AI LABS | '+String(data.school.name).slice(0,75),margin,y);y+=8;doc.setFontSize(10);doc.text((month?'Monthly':'Yearly')+' report | '+period+' | '+data.trainerName.slice(0,60),margin,y);y+=9}
  pageTitle()
  for(const s of sections(data)){
   if(y+20>height-margin){doc.addPage();y=margin;pageTitle()}
   doc.setFontSize(12);doc.text(s.title,margin,y);y+=7
   const col=(width-margin*2)/s.head.length
   const header=()=>{doc.setFontSize(9);doc.setFont('helvetica','bold');s.head.forEach((h,i)=>doc.text(h,margin+i*col,y));y+=6;doc.setFont('helvetica','normal')}
   header();for(const row of s.rows.length?s.rows:[[ 'No records' ]]){
    doc.setFontSize(9)
    const cells=row.map(v=>doc.splitTextToSize(String(v??''),col-3) as string[])
    // Split even extremely long cells across pages instead of clipping.
    const lines=Math.max(1,...cells.map(c=>c.length))
    for(let offset=0;offset<lines;offset++){
      if(y+5>height-margin){doc.addPage();y=margin;pageTitle();header()}
      cells.forEach((c,i)=>{if(c[offset])doc.text(c[offset],margin+i*col,y)})
      y+=4.5
    } y+=2
   }
   y+=8
  }
  doc.save(`${data.school.code}_${period}${suffix}.pdf`);setNotice('PDF generated.')
 }catch(e){setNotice('Error: '+(e instanceof Error?e.message:String(e)))}finally{setBusy(false)}}
 async function excel(){if(!data)return;setBusy(true);try{const book=new ExcelJS.Workbook()
  for(const s of sections(data)){const sheet=book.addWorksheet(s.title);sheet.addRow([data.school.name,period,data.trainerName]);sheet.addRow(s.head);sheet.getRow(2).font={bold:true};s.rows.forEach(row=>sheet.addRow(row));s.head.forEach((_,i)=>sheet.getColumn(i+1).width=28);sheet.views=[{state:'frozen',ySplit:2}]}
  const bytes=await book.xlsx.writeBuffer();const blob=new Blob([bytes as unknown as BlobPart],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=`${data.school.code}_${period}${suffix}.xlsx`;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);setNotice('Excel generated.')
 }catch(e){setNotice('Error: '+(e instanceof Error?e.message:String(e)))}finally{setBusy(false)}}
 if(profile.role!=='admin')return <p>Administrator access required.</p>
 return <div className="space-y-5"><header className="flex flex-wrap items-center justify-between gap-3"><h1 className="text-2xl font-bold">School &amp; trainer reports</h1><Link href="/dashboard/reports/scorecards" className="ui-secondary">Trainer scorecards</Link><Link href="/dashboard/attendance" className="ui-secondary">Trainer attendance reports</Link><Link href={'/dashboard/roster/analytics'+(schoolId?'?school='+encodeURIComponent(schoolId):'')} className="ui-secondary">Session analytics</Link></header><form onSubmit={load} className="bg-white rounded-xl border p-5 grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
 <label>School<select required disabled={busy} className={field} value={schoolId} onChange={e=>{setSchoolId(e.target.value);setTrainerId('')}}><option value="">Choose school</option>{schools.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></label><label>Trainer<select className={field} value={trainerId} disabled={busy||trainersLoading||!schoolId} onChange={e=>setTrainerId(e.target.value)}><option value="">All trainers</option>{trainers.map(t=><option key={t.id} value={t.id}>{t.name}{t.current?' (Current)':' (Former)'}</option>)}</select></label><label>Period<select className={field} disabled={busy} value={month} onChange={e=>setMonth(Number(e.target.value))}><option value={0}>Full year</option>{Array.from({length:12},(_,i)=><option key={i} value={i+1}>{new Date(2000,i).toLocaleString('en',{month:'long'})}</option>)}</select></label><label>Year<input className={field} type="number" min={2000} max={2100} value={year} disabled={busy} onChange={e=>setYear(Number(e.target.value))}/></label><button disabled={busy||trainersLoading||!schoolId} className="ui-primary sm:col-span-2 lg:col-span-4 justify-self-start">{busy?'Working…':'Load report'}</button></form>
 {(notice||schoolError)&&<p role="status" className="p-4 bg-slate-100 rounded-lg">{notice||schoolError}</p>}
 {data&&<section className="bg-white rounded-xl border p-5 space-y-5"><h2 className="font-semibold text-xl">{data.school.name} — {period} · {data.trainerName}</h2><div className="grid grid-cols-2 md:grid-cols-4 gap-3">{sections(data)[0].rows.map(([label,value])=><div key={label} className="rounded-lg bg-slate-50 p-4"><p className="text-sm text-slate-500">{label}</p><p className="text-2xl font-bold">{value}</p></div>)}</div><div className="flex flex-wrap gap-3"><button disabled={busy} onClick={pdf} className="bg-indigo-600 rounded-lg px-4 py-2 text-white flex gap-2"><FileText className="w-5 h-5"/>Download PDF</button><button disabled={busy} onClick={excel} className="border rounded-lg px-4 py-2 flex gap-2"><FileDown className="w-5 h-5"/>Download Excel</button></div></section>}</div>
}

export default function ReportsPage(){return <Suspense fallback={<p>Loading reports…</p>}><ReportsContent/></Suspense>}
