import {attendanceRate,classKey,summarize,validRange,type AnalyticsStudent,type AttendanceCounts,type DateRange} from './student-analytics.ts'
export type SessionStatus='present'|'late'|'absent'
export type SessionRow={id:string;school_id:string;class_id:string;trainer_id:string;class_name:string;trainer_name:string;session_date:string;started_at:string|null;school_name?:string|null;school_code?:string|null;duration_minutes:number;topic:string;remarks:string;present_count:number;late_count:number;absent_count:number;created_at:string;updated_at:string}
export type SessionStudent={student_id:string;student_name:string;roll_number:string|null;status?:SessionStatus}
export type SessionInput={id:string;schoolId:string;classId:string;date:string;duration:number;topic:string;remarks:string;marks:{student_id:string;status:SessionStatus}[];editing:boolean;expectedUpdatedAt:string|null}
export type SessionAnalyticsStudent=AnalyticsStudent&{attended_minutes:number;offered_minutes:number}
export type SessionClass={id:string|null;name:string;grade:string|null;section:string|null;active:boolean}
export type TrainerSummary={trainer_id:string;class_id:string|null;whole_school:boolean;name:string;sessions:number;teaching_minutes:number;classes_covered:number;students_reached:number}
export type SessionReport={school:{id:string;name:string;code:string;active:boolean};classes:SessionClass[];students:SessionAnalyticsStudent[];sessions:SessionRow[];trainers:TrainerSummary[]}
export type SessionSchool={id:string;name:string;code:string;is_active:boolean;deleted_at:string|null}
export function formatSessionStart(startedAt:string|null|undefined){
  if(!startedAt)return 'Not recorded'
  const date=new Date(startedAt)
  if(!Number.isFinite(date.valueOf()))return 'Not recorded'
  return date.toLocaleTimeString('en-IN',{hour:'2-digit',minute:'2-digit',second:'2-digit',hour12:true,timeZone:'Asia/Kolkata'})
}
export const statuses=['present','late','absent'] as const
export const validUuid=(r:unknown):r is string=>typeof r==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(r)
export function validSessionInput(input:SessionInput,today:string){
  return !!input&&validUuid(input.id)&&validUuid(input.schoolId)&&validUuid(input.classId)&&validRange({from:input.date,to:input.date})&&input.date<=today&&
    Number.isInteger(input.duration)&&input.duration>=1&&input.duration<=1440&&typeof input.topic==='string'&&input.topic.trim().length>=1&&input.topic.trim().length<=250&&
    typeof input.remarks==='string'&&input.remarks.length<=2000&&typeof input.editing==='boolean'&&(!input.editing||typeof input.expectedUpdatedAt==='string')&&
    Array.isArray(input.marks)&&input.marks.length>0&&input.marks.every(m=>m&&validUuid(m.student_id)&&statuses.includes(m.status))&&
    new Set(input.marks.map(m=>m.student_id)).size===input.marks.length
}
export function completeMarks(roster:SessionStudent[],marks:Record<string,SessionStatus>){
  return roster.length>0&&roster.every(s=>statuses.includes(marks[s.student_id]))
}
export function sessionCounts(s:SessionRow):AttendanceCounts{return {present:s.present_count,late:s.late_count,absent:s.absent_count}}
export const hours=(minutes:number)=>new Intl.NumberFormat('en-IN',{maximumFractionDigits:2}).format(minutes/60)
export function scopeSessionReport(report:SessionReport,selectedClass:string,range:DateRange){
  const matches=(id:string|null)=>!selectedClass||classKey(id)===selectedClass
  const classes=report.classes.filter(c=>matches(c.id))
  const students=report.students.filter(s=>matches(s.class_id))
  const sessions=report.sessions.filter(s=>matches(s.class_id))
  const totals=summarize(students)
  const teachingMinutes=sessions.reduce((n,s)=>n+s.duration_minutes,0)
  const classSummaries=classes.map(c=>{
    const rows=students.filter(s=>s.class_id===c.id),held=sessions.filter(s=>s.class_id===c.id)
    return {...c,...summarize(rows),sessions:held.length,teachingMinutes:held.reduce((n,s)=>n+s.duration_minutes,0)}
  })
  const months=[]
  let date=new Date(range.from.slice(0,7)+'-01T00:00:00Z')
  while(date.toISOString().slice(0,7)<=range.to.slice(0,7)){
    const month=date.toISOString().slice(0,7),held=sessions.filter(s=>s.session_date.startsWith(month))
    const counts=held.reduce((a,s)=>({present:a.present+s.present_count,late:a.late+s.late_count,absent:a.absent+s.absent_count}),{present:0,late:0,absent:0})
    months.push({month,sessions:held.length,minutes:held.reduce((n,s)=>n+s.duration_minutes,0),...counts,rate:attendanceRate(counts)})
    date=new Date(Date.UTC(date.getUTCFullYear(),date.getUTCMonth()+1,1))
  }
  const trainers=report.trainers.filter(t=>selectedClass?!t.whole_school&&classKey(t.class_id)===selectedClass:t.whole_school)
  return {totals,students,sessions,classes:classSummaries,months,trainers,teachingMinutes}
}
