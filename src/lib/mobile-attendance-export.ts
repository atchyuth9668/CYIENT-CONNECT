import ExcelJS from 'exceljs'
import {jsPDF} from 'jspdf'
import {type AttendanceMonth,STATUS_LABEL,REGULARIZATION_TYPES,istClock,summarizeDays} from './attendance-policy.ts'

export function reportTables(month:AttendanceMonth,ids:string[]){
 const selected=new Set(ids),rows=month.rows.filter(r=>!selected.size||selected.has(r.trainer_id)),requests=month.requests.filter(r=>!selected.size||selected.has(r.trainer_id))
 const groups=new Map<string,typeof rows>()
 for(const r of rows){const key=r.trainer_id+'/'+r.school_id;const group=groups.get(key)||[];group.push(r);groups.set(key,group)}
 const summaries=[...groups.values()].map(rs=>{const m=summarizeDays(rs);return [rs[0].trainer_name,rs[0].school_name,m.expected,m.clockedIn,m.onTime,m.late,m.early,m.missed,m.absent,m.leave,m.regularized,m.pending,m.waiting,m.minutes]})
 return [
  {name:'Summary',headers:['Trainer','School','Expected days','Clocked in','On time','Late','Early','Missed punch','Absent','Leave','Regularized','Pending requests','Awaiting','Effective minutes'],rows:summaries},
  {name:'Daily attendance',headers:['Trainer','School','Date','Status','Actual in (IST)','Actual out (IST)','Effective in (IST)','Effective out (IST)','Minutes','Request'],rows:rows.map(r=>[r.trainer_name,r.school_name,r.attendance_date,STATUS_LABEL[r.status],istClock(r.check_in_time),istClock(r.check_out_time),istClock(r.effective_in),istClock(r.effective_out),r.duration_minutes??'',r.request_status??''])},
  {name:'Regularizations',headers:['Trainer','School','Date','Category','Status','Requested in (IST)','Requested out (IST)'],rows:requests.map(r=>[r.trainer_name,r.school_name,r.attendance_date,REGULARIZATION_TYPES[r.category],r.status,istClock(r.requested_in),istClock(r.requested_out)])}
 ]
}

export async function attendanceExport(month:AttendanceMonth,ids:string[],format:'xlsx'|'pdf'){
 const tables=reportTables(month,ids)
 if(!tables[0].rows.length)return null
 if(format==='xlsx'){
  const workbook=new ExcelJS.Workbook()
  workbook.creator='CYIENT Connect'
  for(const t of tables){
   const sheet=workbook.addWorksheet(t.name,{views:[{state:'frozen',ySplit:1}]})
   sheet.addRow(t.headers)
   for(const row of t.rows)sheet.addRow(row)
   sheet.columns=t.headers.map((h,i)=>({width:i<2?36:Math.max(17,h.length+3)}))
   sheet.getRow(1).font={bold:true,color:{argb:'FFFFFFFF'}}
   sheet.getRow(1).fill={type:'pattern',pattern:'solid',fgColor:{argb:'FF087F82'}}
   sheet.autoFilter={from:{row:1,column:1},to:{row:Math.max(1,sheet.rowCount),column:t.headers.length}}
  }
  return new Uint8Array(await workbook.xlsx.writeBuffer())
 }
 const doc=new jsPDF({orientation:'landscape',unit:'mm',format:'a3'})
 const width=doc.internal.pageSize.getWidth(),height=doc.internal.pageSize.getHeight(),margin=12
 for(const [index,t] of tables.entries()){
  if(index)doc.addPage()
  const col=(width-2*margin)/(t.headers.length+2)
  const widths=t.headers.map((_,i)=>col*(i<2?2:1))
  let y=0
  function row(values:(string|number)[],header=false){
   doc.setFont('helvetica',header?'bold':'normal');doc.setFontSize(header?9:8)
   const lines=values.map((v,i)=>doc.splitTextToSize(String(v??''),widths[i]-3) as string[])
   const h=Math.max(8,Math.max(...lines.map(l=>l.length))*3.6+3)
   if(!header&&y+h>height-margin){doc.addPage();heading()}
   let x=margin
   for(let i=0;i<lines.length;i++){if(header){doc.setFillColor(8,127,130);doc.rect(x,y,widths[i],h,'F');doc.setTextColor(255)}else{doc.setDrawColor(215);doc.rect(x,y,widths[i],h);doc.setTextColor(30)}doc.text(lines[i],x+1.5,y+3.5);x+=widths[i]}
   y+=h
  }
  function heading(){doc.setFont('helvetica','bold');doc.setFontSize(16);doc.setTextColor(8,100,103);doc.text('CYIENT Connect | '+month.month_start.slice(0,7)+' | '+t.name,margin,13);y=20;row(t.headers,true)}
  heading();for(const data of t.rows)row(data)
  if(!t.rows.length){doc.setTextColor(60);doc.text('No records',margin,y+8)}
 }
 return new Uint8Array(doc.output('arraybuffer'))
}
