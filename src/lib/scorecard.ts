import type {AttendanceDay} from './attendance-policy.ts'
import type {SessionReport} from './robotics-sessions.ts'
export type Scorecard={id:string;name:string;sessions:number;teachingMinutes:number;classes:number;studentsReached:number;presentMarks:number;lateMarks:number;absentMarks:number;expectedDays:number;presentDays:number;lateDays:number;absentDays:number;regularizedDays:number;leaveDays:number;workMinutes:number;curriculumCompleted:number}
export function makeScorecards(report:SessionReport,days:AttendanceDay[],curriculum:{evidence_session_id:string|null}[],trainers:{id:string;name:string}[]):Scorecard[]{
 const map=new Map<string,Scorecard>()
 const ensure=(id:string,name:string)=>{let r=map.get(id);if(!r){r={id,name,sessions:0,teachingMinutes:0,classes:0,studentsReached:0,presentMarks:0,lateMarks:0,absentMarks:0,expectedDays:0,presentDays:0,lateDays:0,absentDays:0,regularizedDays:0,leaveDays:0,workMinutes:0,curriculumCompleted:0};map.set(id,r)}return r}
 for(const t of trainers)ensure(t.id,t.name)
 for(const t of report.trainers.filter(t=>t.whole_school)){const r=ensure(t.trainer_id,t.name);Object.assign(r,{sessions:t.sessions,teachingMinutes:t.teaching_minutes,classes:t.classes_covered,studentsReached:t.students_reached})}
 const sessionTrainer=new Map<string,string>()
 for(const s of report.sessions){if(s.duration_minutes<=0)continue;const r=ensure(s.trainer_id,s.trainer_name);sessionTrainer.set(s.id,s.trainer_id);r.presentMarks+=s.present_count;r.lateMarks+=s.late_count;r.absentMarks+=s.absent_count}
 for(const t of curriculum){const id=t.evidence_session_id&&sessionTrainer.get(t.evidence_session_id);if(id)map.get(id)!.curriculumCompleted++}
 for(const d of days){const r=ensure(d.trainer_id,d.trainer_name);if(d.is_working&&!d.on_leave&&!['upcoming','awaiting','in_progress'].includes(d.status))r.expectedDays++;if(d.status==='present')r.presentDays++;if(d.late_arrival&&d.status!=='regularized')r.lateDays++;if(d.status==='absent')r.absentDays++;if(d.status==='regularized')r.regularizedDays++;if(d.status==='leave')r.leaveDays++;r.workMinutes+=d.duration_minutes??0}
 return [...map.values()].sort((a,b)=>a.name.localeCompare(b.name)||a.id.localeCompare(b.id))
}
