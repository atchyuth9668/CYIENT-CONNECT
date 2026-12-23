import type {AttendanceDay,DayStatus} from './attendance-policy.ts'
import {STATUS_LABEL} from './attendance-policy.ts'
import {ISSUE_CATEGORIES,issueCategoryLabel} from './issue-categories.ts'
import {academicRange,academicYearFor,attendanceRate,istToday,monthRange,validRange,type DateRange} from './student-analytics.ts'
import type {IssueStatus,Role} from '../types/database'

export type OverviewPeriod='today'|'month'|'academic'|'custom'
export type OverviewFilter={range:DateRange;schoolId:string;classId:string;trainerId:string}
export type OverviewSchool={id:string;name:string;code:string;is_active:boolean;deleted_at:string|null}
export type OverviewClass={id:string;school_id:string;name:string;is_active:boolean;deleted_at:string|null}
export type OverviewTrainer={id:string;school_id:string|null;full_name:string;is_active:boolean;deleted_at:string|null}
export type OverviewStudent={id:string;school_id:string;class_id:string|null;is_active:boolean}
export type OverviewSession={id:string;school_id:string;class_id:string;trainer_id:string;class_name:string;trainer_name:string;session_date:string;topic:string;duration_minutes:number;present_count:number;late_count:number;absent_count:number;created_at:string}
export type OverviewIssue={id:string;school_id:string;trainer_id:string;category:string;status:IssueStatus;created_at:string}
export type OverviewResolution={id:string;issue_report_id:string;created_at:string;issue:{school_id:string;trainer_id:string;created_at:string}}
export type CountItem={key:string;label:string;value:number}
export type LearningCounts={sessions:number;minutes:number;present:number;late:number;absent:number;rate:number|null}
export type OverviewScope={schools:OverviewSchool[];classes:OverviewClass[];trainers:OverviewTrainer[]}
export type OverviewSource={role:Role;filter:OverviewFilter;today:string;policyStart:string|null;schoolOptions:OverviewSchool[];classOptions:OverviewClass[];trainerOptions:OverviewTrainer[];students:OverviewStudent[];sessions:OverviewSession[];attendance:AttendanceDay[];issues:OverviewIssue[];backlog:OverviewIssue[];resolutions:OverviewResolution[];pendingLeave:number;pendingRegularization:number}
export const issueLabels:Record<IssueStatus,string>={reported:'Reported',inspected:'Inspected',resolved:'Resolved',pending_teacher_approval:'Pending trainer approval',pending_admin_approval:'Pending admin approval',approved:'Approved',rejected:'Rejected'}
export const backlogStatuses:IssueStatus[]=['reported','inspected','resolved','pending_teacher_approval','pending_admin_approval']
export const isActive=(r:{is_active:boolean;deleted_at:string|null})=>r.is_active&&!r.deleted_at

export function overviewRange(period:OverviewPeriod,today=istToday(),custom?:DateRange):DateRange{
  if(period==='custom'){
    if(!custom||!validRange(custom)||custom.to>today)throw new Error('Select dates up to today, within one year.')
    return custom
  }
  if(period==='today')return {from:today,to:today}
  const range=period==='academic'?academicRange(academicYearFor(today)):monthRange(today.slice(0,7))
  return {from:range.from,to:today<range.to?today:range.to}
}
export function monthKeys(range:DateRange){const keys:string[]=[];let d=new Date(range.from.slice(0,7)+'-01T00:00:00Z');while(d.toISOString().slice(0,7)<=range.to.slice(0,7)){keys.push(d.toISOString().slice(0,7));d=new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+1,1))}return keys}
export function dayKeys(range:DateRange){const keys:string[]=[];const d=new Date(range.from+'T00:00:00Z');while(d.toISOString().slice(0,10)<=range.to){keys.push(d.toISOString().slice(0,10));d.setUTCDate(d.getUTCDate()+1)}return keys}
export const periodDay=(iso:string)=>istToday(new Date(iso))
export const formatHours=(minutes:number)=>Number((minutes/60).toFixed(1))
export const formatPercent=(value:number|null)=>value===null?'—':value.toFixed(1)+'%'
export function learning(rows:OverviewSession[]):LearningCounts{
  const counts=rows.reduce((a,r)=>({sessions:a.sessions+1,minutes:a.minutes+r.duration_minutes,present:a.present+r.present_count,late:a.late+r.late_count,absent:a.absent+r.absent_count}),{sessions:0,minutes:0,present:0,late:0,absent:0})
  return {...counts,rate:attendanceRate(counts)}
}
function groups<T>(rows:T[],key:(row:T)=>string):Map<string,T[]>{const map=new Map<string,T[]>();for(const row of rows){const k=key(row),list=map.get(k);if(list)list.push(row);else map.set(k,[row])}return map}
const countsBy=<T,>(rows:T[],key:(row:T)=>string)=>new Map([...groups(rows,key)].map(([id,values])=>[id,values.length]))
const attendanceOrder:DayStatus[]=['present','in_progress','late','early','late_early','missed_in','missed_out','absent','regularized','awaiting','leave','holiday']
// A transfer or duplicate school-day can have two rows, but is still one trainer-day.
function trainerDays(rows:AttendanceDay[]){
 return [...groups(rows,r=>r.trainer_id+'/'+r.attendance_date).values()].map(list=>{
  const priority:DayStatus[]=['regularized','late_early','early','late','missed_out','missed_in','present','in_progress','leave','awaiting','absent','holiday','upcoming']
  const row=[...list].sort((a,b)=>priority.indexOf(a.status)-priority.indexOf(b.status))[0]
  return {date:row.attendance_date,status:row.status,working:list.some(r=>r.is_working&&!r.on_leave),checkedIn:list.some(r=>!!r.check_in_time),attended:list.some(r=>!!(r.effective_in||r.effective_out||r.check_in_time||r.check_out_time)),late:list.some(r=>r.late_arrival),missed:list.some(r=>['missed_in','missed_out'].includes(r.raw_status))}
 })
}
function issueCounts(rows:OverviewIssue[]){return Object.entries(issueLabels).map(([key,label])=>({key,label,value:rows.filter(r=>r.status===key).length}))}

export function summarizeOverview(source:OverviewSource){
 const {role,filter,today,policyStart,schoolOptions,classOptions,trainerOptions,students,sessions,attendance,issues,backlog,resolutions,pendingLeave,pendingRegularization}=source
 const inSchool=(id:string)=>!filter.schoolId||filter.schoolId===id
 const schools=schoolOptions.filter(s=>inSchool(s.id))
 const activeSchoolIds=new Set(schools.filter(isActive).map(s=>s.id))
 const classes=classOptions.filter(c=>inSchool(c.school_id)&&(!filter.classId||filter.classId===c.id))
 const activeClassIds=new Set(classes.filter(c=>isActive(c)&&activeSchoolIds.has(c.school_id)).map(c=>c.id))
 const trainers=trainerOptions.filter(t=>!filter.trainerId||t.id===filter.trainerId)
 const activeTrainers=trainers.filter(t=>isActive(t)&&(!filter.schoolId||t.school_id===filter.schoolId)&&(!t.school_id||activeSchoolIds.has(t.school_id)))
 const registeredStudents=students.filter(s=>activeSchoolIds.has(s.school_id)&&(!filter.classId||s.class_id===filter.classId))
 const activeStudents=registeredStudents.filter(s=>s.is_active)
 const studentCounts=countsBy(activeStudents,r=>r.school_id),classStudentCounts=countsBy(activeStudents,r=>r.class_id||'')
 const sessionSchools=groups(sessions,r=>r.school_id),sessionClasses=groups(sessions,r=>r.class_id),sessionTrainers=groups(sessions,r=>r.trainer_id)
 const issueSchools=countsBy(backlog,r=>r.school_id)
 const directory={schools:activeSchoolIds.size,trainers:activeTrainers.length,classes:activeClassIds.size,students:activeStudents.length,registeredStudents:registeredStudents.length,registeredClasses:classes.filter(c=>activeSchoolIds.has(c.school_id)&&!c.deleted_at).length}
 const learningTotal=learning(sessions)
 const periodRows=attendance.filter(r=>r.attendance_date>=filter.range.from&&r.attendance_date<=filter.range.to&&r.attendance_date<=today)
 const days=trainerDays(periodRows)
 // No invented absences before the attendance policy started; unfinished days are excluded.
 const eligible=days.filter(d=>policyStart&&d.date>=policyStart&&d.working&&d.status!=='awaiting'&&d.status!=='upcoming')
 const rate=eligible.length?100*eligible.filter(d=>d.attended).length/eligible.length:null
 const todayDays=trainerDays(attendance.filter(r=>r.attendance_date===today))
 const expectedToday=todayDays.filter(d=>d.working).length
 const todayAttendance={expected:expectedToday,clockedIn:todayDays.filter(d=>d.checkedIn).length,late:todayDays.filter(d=>d.late).length,notClockedIn:todayDays.filter(d=>d.working&&!d.checkedIn).length}
 const attendanceCounts=attendanceOrder.map(key=>({key,label:STATUS_LABEL[key],value:days.filter(d=>d.status===key).length}))
 const calendarMonth=filter.range.to.slice(0,7)
 const calendar=dayKeys(monthRange(calendarMonth)).map(date=>({date,status:days.find(d=>d.date===date)?.status??null}))
 const attendanceSummary={rate,eligible:eligible.length,today:todayAttendance,counts:attendanceCounts,calendar,calendarMonth,policyStart}
 const uniqueResolutions=[...groups(resolutions,r=>r.issue_report_id).values()].map(list=>[...list].sort((a,b)=>a.created_at.localeCompare(b.created_at))[0])
 const resolutionMinutes=uniqueResolutions.map(r=>(Date.parse(r.created_at)-Date.parse(r.issue.created_at))/60000).filter(n=>Number.isFinite(n)&&n>=0)
 const issueSummary={reported:issues.length,open:backlog.length,awaitingRepair:backlog.filter(r=>r.status==='reported'||r.status==='inspected').length,awaitingReview:backlog.filter(r=>!['reported','inspected'].includes(r.status)).length,resolved:uniqueResolutions.length,averageResolutionMinutes:resolutionMinutes.length?resolutionMinutes.reduce((a,b)=>a+b,0)/resolutionMinutes.length:null,backlog:issueCounts(backlog),periodStatus:issueCounts(issues),categories:[...new Set([...ISSUE_CATEGORIES.map(c=>c.value),...backlog.map(r=>r.category)])].map(key=>({key,label:issueCategoryLabel(key),value:backlog.filter(r=>r.category===key).length}))}
 const bucketByMonth=(Date.parse(filter.range.to)-Date.parse(filter.range.from))/86400000>45
 const bucket=(date:string)=>bucketByMonth?date.slice(0,7):date
 const buckets=bucketByMonth?monthKeys(filter.range):dayKeys(filter.range)
 const sessionsByBucket=groups(sessions,r=>bucket(r.session_date)),issuesByBucket=countsBy(issues,r=>bucket(periodDay(r.created_at))),resolutionsByBucket=countsBy(uniqueResolutions,r=>bucket(periodDay(r.created_at)))
 const trend=buckets.map(key=>({key,...learning(sessionsByBucket.get(key)||[]),reported:issuesByBucket.get(key)||0,resolved:resolutionsByBucket.get(key)||0}))
 const schoolRows=schools.map(s=>({id:s.id,name:s.name,active:isActive(s),students:studentCounts.get(s.id)||0,classes:classes.filter(c=>c.school_id===s.id&&activeClassIds.has(c.id)).length,trainers:activeTrainers.filter(t=>t.school_id===s.id).length,openIssues:issueSchools.get(s.id)||0,...learning(sessionSchools.get(s.id)||[])})).filter(s=>s.active||s.sessions||s.openIssues||s.id===filter.schoolId)
 const classRows=classes.map(c=>({id:c.id,schoolId:c.school_id,name:c.name,schoolName:schoolOptions.find(s=>s.id===c.school_id)?.name||'School',active:activeClassIds.has(c.id),students:classStudentCounts.get(c.id)||0,...learning(sessionClasses.get(c.id)||[])})).filter(c=>c.active||c.sessions||c.id===filter.classId)
 const trainerNames=new Map(trainerOptions.map(t=>[t.id,t.full_name]))
 const trainerRows=[...sessionTrainers].map(([id,rs])=>({id,name:trainerNames.get(id)||rs[0].trainer_name,schools:new Set(rs.map(r=>r.school_id)).size,classes:new Set(rs.map(r=>r.class_id)).size,...learning(rs)})).sort((a,b)=>b.minutes-a.minutes||a.name.localeCompare(b.name))
 const schoolName=(id:string)=>schoolOptions.find(s=>s.id===id)?.name||'School'
 const activity=[...sessions.map(r=>({key:r.id,type:'session' as const,title:r.topic,schoolId:r.school_id,school:schoolName(r.school_id),detail:r.class_name,date:r.created_at})),...issues.map(r=>({key:r.id,type:'issue' as const,title:issueCategoryLabel(r.category),schoolId:r.school_id,school:schoolName(r.school_id),detail:issueLabels[r.status],date:r.created_at}))].sort((a,b)=>b.date.localeCompare(a.date)).slice(0,8)
 return {role,filter,today,generatedAt:new Date().toISOString(),options:{schools:schoolOptions,classes:classOptions,trainers:trainerOptions},directory,learning:learningTotal,attendance:attendanceSummary,issues:issueSummary,approvals:{leave:pendingLeave,regularization:pendingRegularization,issues:backlog.filter(i=>i.status===(role==='trainer'?'pending_teacher_approval':'pending_admin_approval')).length},trend,bucketByMonth,schools:schoolRows,classes:classRows,trainers:trainerRows,activity}
}
export type OverviewData=ReturnType<typeof summarizeOverview>
