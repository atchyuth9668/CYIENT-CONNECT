import type {OverviewData} from './overview.ts'
import {formatHours,formatPercent} from './overview.ts'
type Cell=string|number
type Sheet={title:string;headers:string[];rows:Cell[][]}
export function overviewSheets(d:OverviewData):Sheet[]{
 const n=d.directory,l=d.learning,a=d.attendance,i=d.issues
 const summary:Cell[][]=[['Active schools',n.schools]]
 if(d.role!=='service_provider'){
  if(d.role==='admin')summary.push(['Active trainers',n.trainers])
  summary.push(['Total students',n.registeredStudents],['Active students',n.students],['Total classes',n.registeredClasses],['Active classes',n.classes],['Completed sessions',l.sessions],['Teaching hours',formatHours(l.minutes)],['Student attendance rate',formatPercent(l.rate)],['Trainer attendance rate',formatPercent(a.rate)],['Pending leave',d.approvals.leave],['Pending regularizations (current month)',d.approvals.regularization])
 }
 summary.push(['Issues reported',i.reported],['Open issues (current)',i.open],['Awaiting repair (current)',i.awaitingRepair],['Awaiting review (current)',i.awaitingReview],['Issues resolved in period',i.resolved],['Average resolution hours',i.averageResolutionMinutes===null?'—':formatHours(i.averageResolutionMinutes)])
 const sheets:Sheet[]=[
  {title:'Overview',headers:['Metric','Value'],rows:summary},
  {title:'Issue trend',headers:['Period','Reported','Resolved'],rows:d.trend.map(r=>[r.key,r.reported,r.resolved])},
  {title:'Issue backlog',headers:['Category','Open issues'],rows:i.categories.map(r=>[r.label,r.value])},
 ]
 if(d.role==='service_provider'){
  sheets.push({title:'Schools',headers:['School','Open issues'],rows:d.schools.map(s=>[s.name,s.openIssues])})
 }else{
  sheets.push(
   {title:'Learning trend',headers:['Period','Sessions','Teaching hours','Present','Late','Absent','Attendance'],rows:d.trend.map(r=>[r.key,r.sessions,formatHours(r.minutes),r.present,r.late,r.absent,formatPercent(r.rate)])},
   {title:'Classes',headers:['School','Class','Active students','Sessions','Teaching hours','Attendance'],rows:d.classes.map(c=>[c.schoolName,c.name,c.students,c.sessions,formatHours(c.minutes),formatPercent(c.rate)])},
   {title:'Attendance',headers:['Status','Trainer-days'],rows:a.counts.map(c=>[c.label,c.value])})
  if(d.role==='admin')sheets.push(
   {title:'Schools',headers:['School','Active students','Active classes','Active trainers','Sessions','Teaching hours','Attendance','Open issues'],rows:d.schools.map(s=>[s.name,s.students,s.classes,s.trainers,s.sessions,formatHours(s.minutes),formatPercent(s.rate),s.openIssues])},
   {title:'Trainers',headers:['Trainer','Schools','Classes','Sessions','Teaching hours','Attendance'],rows:d.trainers.map(t=>[t.name,t.schools,t.classes,t.sessions,formatHours(t.minutes),formatPercent(t.rate)])})
 }
 return sheets
}
export async function exportOverview(d:OverviewData,kind:'xlsx'|'pdf'){
 const sheets=overviewSheets(d),filename='CYIENT_Overview_'+d.filter.range.from+'_'+d.filter.range.to
 const scope=[d.options.schools.find(s=>s.id===d.filter.schoolId)?.name||'All accessible schools',d.options.classes.find(c=>c.id===d.filter.classId)?.name,d.options.trainers.find(t=>t.id===d.filter.trainerId)?.full_name].filter(Boolean).join(' / ')
 const dates=d.filter.range.from+' to '+d.filter.range.to
 if(kind==='xlsx'){
  const {default:ExcelJS}=await import('exceljs')
  const book=new ExcelJS.Workbook()
  for(const source of sheets){
   const s=book.addWorksheet(source.title);s.addRow(['CYIENT AI LABS',dates,scope]);s.addRow(source.headers);source.rows.forEach(row=>s.addRow(row))
   s.getRow(2).font={bold:true,color:{argb:'FFFFFFFF'}};s.getRow(2).fill={type:'pattern',pattern:'solid',fgColor:{argb:'FF253B58'}}
   s.views=[{state:'frozen',ySplit:2}]
   s.autoFilter={from:{row:2,column:1},to:{row:2,column:source.headers.length}}
   source.headers.forEach((h,index)=>s.getColumn(index+1).width=index===0?38:Math.max(20,h.length+4))
  }
  const bytes=await book.xlsx.writeBuffer(),url=URL.createObjectURL(new Blob([bytes as unknown as BlobPart],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}))
  const link=document.createElement('a');link.href=url;link.download=filename+'.xlsx';link.click();setTimeout(()=>URL.revokeObjectURL(url),1000)
 }else{
  const {jsPDF}=await import('jspdf'),doc=new jsPDF({orientation:'landscape',format:'a4'}),w=doc.internal.pageSize.getWidth(),h=doc.internal.pageSize.getHeight(),margin=12
  for(let si=0;si<sheets.length;si++){
   const source=sheets[si];if(si)doc.addPage()
   const col=(w-margin*2)/source.headers.length
   let y=margin
   function heading(){
    doc.setFontSize(15);doc.setFont('helvetica','bold');doc.setTextColor(24,48,79);doc.text('CYIENT AI LABS | '+source.title,margin,y);y+=7
    doc.setFontSize(9);doc.setFont('helvetica','normal');doc.setTextColor(65,80,100)
    const context=doc.splitTextToSize(dates+' | '+scope,w-2*margin) as string[];doc.text(context,margin,y);y+=context.length*4+5
    doc.setFillColor(37,59,88);doc.rect(margin,y,w-margin*2,10,'F');doc.setTextColor(255,255,255);doc.setFont('helvetica','bold');doc.setFontSize(8)
    source.headers.forEach((header,i)=>doc.text(doc.splitTextToSize(header,col-3),margin+i*col+1,y+4));y+=13;doc.setTextColor(26,40,58);doc.setFont('helvetica','normal')
   }
   heading()
   for(const row of source.rows){
    const cells=row.map(v=>doc.splitTextToSize(String(v).replaceAll('—','-'),col-3) as string[]),lineCount=Math.max(1,...cells.map(c=>c.length))
    for(let line=0;line<lineCount;line++){
     if(y+5>h-margin){doc.addPage();y=margin;heading()}
     cells.forEach((c,i)=>{if(c[line])doc.text(c[line],margin+i*col+1,y)});y+=4
    }
    y+=2
   }
  }
  doc.save(filename+'.pdf')
 }
}
