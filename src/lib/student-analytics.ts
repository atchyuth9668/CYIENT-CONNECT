export type Period = 'month' | 'academic' | 'custom'
export type DateRange = { from: string; to: string }
export type AttendanceCounts = { present: number; late: number; absent: number }
export type AnalyticsClass = { id: string | null; name: string; grade: string | null; section: string | null; active: boolean; recorded_days: number }
export type AnalyticsStudent = AttendanceCounts & { class_id: string | null; student_id: string; name: string; roll_number: string | null; current_roster: boolean; active: boolean; last_attended: string | null }
export type MonthlyCounts = AttendanceCounts & { class_id: string | null; month: string }
export type AnalyticsReport = { school: { id: string; name: string; code: string; active: boolean }; classes: AnalyticsClass[]; students: AnalyticsStudent[]; monthly: MonthlyCounts[] }
export const ALL_CLASSES = ''
export const UNASSIGNED = 'unassigned'
export const classKey = (id: string | null) => id ?? UNASSIGNED
export function istToday(now = new Date()) {
  return new Intl.DateTimeFormat('en-CA', {timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit',day:'2-digit'}).format(now)
}
function isoDate(d: Date) { return d.toISOString().slice(0,10) }
export function monthRange(value: string): DateRange {
  const [year,month] = value.split('-').map(Number)
  if (!/^\d{4}-\d{2}$/.test(value) || year<2000 || year>2100 || month<1 || month>12) throw new Error('Select a valid month.')
  return {from:value+'-01',to:isoDate(new Date(Date.UTC(year,month,0)))}
}
export function academicYearFor(today: string) { return Number(today.slice(0,4)) - (Number(today.slice(5,7))<6?1:0) }
export function academicRange(year: number): DateRange {
  if(!Number.isInteger(year)||year<2000||year>2099)throw new Error('Select a valid academic year.')
  return {from:year+'-06-01',to:(year+1)+'-05-31'}
}
export function validRange(range: DateRange) {
  if(!range || typeof range.from!=='string'||typeof range.to!=='string') return false
  const legal=(s:string)=>{
    if(!/^\d{4}-\d{2}-\d{2}$/.test(s)||s<'2000-01-01'||s>'2100-12-31')return false
    const date=new Date(s+'T00:00:00Z')
    return Number.isFinite(date.valueOf())&&isoDate(date)===s
  }
  return legal(range.from)&&legal(range.to)&&range.from<=range.to&&(Date.parse(range.to)-Date.parse(range.from))/86400000<=366
}
export function attendanceRate(c: AttendanceCounts): number | null {
  const total=c.present+c.late+c.absent
  return total ? (c.present+c.late)/total*100 : null
}
export function sumCounts(rows: AttendanceCounts[]): AttendanceCounts {
  return rows.reduce((a,r)=>({present:a.present+r.present,late:a.late+r.late,absent:a.absent+r.absent}),{present:0,late:0,absent:0})
}
export function summarize(rows: AnalyticsStudent[]) {
  const counts=sumCounts(rows)
  const current=new Set(rows.filter(r=>r.current_roster).map(r=>r.student_id))
  const active=new Set(rows.filter(r=>r.current_roster&&r.active).map(r=>r.student_id))
  const recorded=new Set(rows.filter(r=>r.present+r.late+r.absent>0).map(r=>r.student_id))
  const attended=new Set(rows.filter(r=>r.present+r.late>0).map(r=>r.student_id))
  return {...counts,registered:current.size,active:active.size,recorded:recorded.size,attended:attended.size,
    activeWithoutRecords:[...active].filter(id=>!recorded.has(id)).length,rate:attendanceRate(counts)}
}
export function scopeReport(report: AnalyticsReport, selectedClass: string, range: DateRange) {
  const matches=(id:string|null)=>!selectedClass||classKey(id)===selectedClass
  const classes=report.classes.filter(c=>matches(c.id))
  const students=report.students.filter(s=>matches(s.class_id))
  const totals=summarize(students)
  const classSummaries=classes.map(c=>({...c,...summarize(students.filter(s=>s.class_id===c.id))}))
  const monthMap=new Map<string,AttendanceCounts>()
  for(const row of report.monthly.filter(m=>matches(m.class_id))){
    const old=monthMap.get(row.month)||{present:0,late:0,absent:0}
    monthMap.set(row.month,sumCounts([old,row]))
  }
  const months=[]
  let date=new Date(range.from.slice(0,7)+'-01T00:00:00Z')
  while(isoDate(date).slice(0,7)<=range.to.slice(0,7)){
    const month=isoDate(date).slice(0,7)
    const counts=monthMap.get(month)||{present:0,late:0,absent:0}
    months.push({month,...counts,rate:attendanceRate(counts)})
    date=new Date(Date.UTC(date.getUTCFullYear(),date.getUTCMonth()+1,1))
  }
  return {totals,students,classes:classSummaries,months,recordedClassDays:classes.reduce((n,c)=>n+c.recorded_days,0)}
}
