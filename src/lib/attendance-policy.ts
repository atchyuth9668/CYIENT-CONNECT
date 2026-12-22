export const SHIFT_START='09:30'
export const SHIFT_END='16:30'
export const DEFAULT_WORK_DAYS=[1,2,3,4,5,6]
export const ATTENDANCE_PROOF_TYPES:Record<string,string>={'application/pdf':'pdf','image/jpeg':'jpg','image/png':'png','image/webp':'webp'}
export const REGULARIZATION_TYPES={
 late_arrival:'Late arrival',early_departure:'Early departure',missed_in:'Missed clock-in',missed_out:'Missed clock-out',
 missed_both:'Missed both punches',multiple_exceptions:'Multiple exceptions',gps_technical:'GPS / technical issue',official_duty:'Official duty outside school',
} as const
export type RequestCategory=keyof typeof REGULARIZATION_TYPES
export type DayStatus='present'|'late'|'early'|'late_early'|'missed_in'|'missed_out'|'absent'|'holiday'|'leave'|'in_progress'|'awaiting'|'upcoming'|'regularized'
export const STATUS_LABEL:Record<DayStatus,string>={present:'On time',late:'Late arrival',early:'Early departure',late_early:'Late & early',missed_in:'Missed clock-in',missed_out:'Missed clock-out',absent:'Absent',holiday:'Holiday / weekly off',leave:'On leave',in_progress:'Clocked in',awaiting:'Not clocked in',upcoming:'Upcoming',regularized:'Regularized'}
export const STATUS_COLOR:Record<DayStatus,string>={present:'bg-emerald-50 text-emerald-800',late:'bg-amber-50 text-amber-800',early:'bg-amber-50 text-amber-800',late_early:'bg-amber-50 text-amber-800',missed_in:'bg-rose-50 text-rose-800',missed_out:'bg-rose-50 text-rose-800',absent:'bg-rose-50 text-rose-800',holiday:'bg-slate-100 text-slate-600',leave:'bg-sky-50 text-sky-800',in_progress:'bg-emerald-50 text-emerald-800',awaiting:'bg-slate-100 text-slate-700',upcoming:'bg-slate-50 text-slate-400',regularized:'bg-indigo-50 text-indigo-800'}
export type AttendanceDay={
 trainer_id:string;school_id:string;trainer_name:string;school_name:string;attendance_date:string;punch_id:string|null
 check_in_time:string|null;check_out_time:string|null;check_in_distance_meters:number|null;check_out_distance_meters:number|null;gps_accuracy_meters:number|null;check_out_accuracy_meters:number|null
 is_working:boolean;calendar_label:string|null;on_leave:boolean;late_arrival:boolean;early_departure:boolean
 raw_status:Exclude<DayStatus,'regularized'>;status:DayStatus;request_id:string|null;request_status:'pending'|'approved'|'rejected'|null;request_category:RequestCategory|null
 requested_in:string|null;requested_out:string|null;effective_in:string|null;effective_out:string|null;duration_minutes:number|null;can_request:boolean
}
export type Regularization={
 id:string;trainer_id:string;school_id:string;trainer_name:string;school_name:string;attendance_date:string;category:RequestCategory;reason:string
 requested_in:string;requested_out:string;original_in:string|null;original_out:string|null;proof_path:string|null;status:'pending'|'approved'|'rejected'
 submitted_at:string;reviewed_at:string|null;reviewed_by:string|null;reviewer_name:string|null;decision_note:string|null
}
export type AttendanceMonth={today:string;server_now:string;month_start:string;month_end:string;policy_start:string;rows:AttendanceDay[];requests:Regularization[]}
export const istDay=(d=new Date())=>d.toLocaleDateString('en-CA',{timeZone:'Asia/Kolkata'})
export function istClock(value:string|null|undefined){return value?new Date(value).toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit',hourCycle:'h23',timeZone:'Asia/Kolkata'}):''}
export function showTime(value:string|null|undefined){return value?new Date(value).toLocaleTimeString('en-IN',{hour:'2-digit',minute:'2-digit',timeZone:'Asia/Kolkata'}):'—'}
export function showDay(day:string){return new Date(day+'T00:00:00Z').toLocaleDateString('en-IN',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'})}
export function monthEnd(month:string){const [y,m]=month.split('-').map(Number);return new Date(Date.UTC(y,m,0)).toISOString().slice(0,10)}
export function validMonth(month:string){return /^\d{4}-(0[1-9]|1[0-2])$/.test(month)&&month>='2000-01'&&month<=istDay().slice(0,7)}
export function canReview(day:string,today:string){return day<=today&&day.slice(0,7)===today.slice(0,7)}
export function durationLabel(minutes:number|null){return minutes===null?'—':Math.floor(minutes/60)+'h '+minutes%60+'m'}
export function defaultCategory(row:AttendanceDay):RequestCategory{
 if(row.raw_status==='absent')return 'missed_both'
 if(row.raw_status==='late_early')return 'multiple_exceptions'
 if(row.raw_status==='missed_in')return 'missed_in'
 if(row.raw_status==='missed_out')return row.late_arrival?'multiple_exceptions':'missed_out'
 if(row.raw_status==='late')return 'late_arrival'
 if(row.raw_status==='early')return 'early_departure'
 return 'official_duty'
}
export function calendarDays(month:string){const start=new Date(month+'-01T00:00:00Z'),end=Number(monthEnd(month).slice(-2));return [...Array.from({length:(start.getUTCDay()+6)%7},()=>null),...Array.from({length:end},(_,i)=>month+'-'+String(i+1).padStart(2,'0'))]}
export function summarizeDays(rows:AttendanceDay[]){
 return {expected:rows.filter(r=>r.is_working&&!r.on_leave&&r.status!=='upcoming').length,
 clockedIn:rows.filter(r=>!!r.check_in_time).length,
 onTime:rows.filter(r=>!!r.check_in_time&&!r.late_arrival).length,
 late:rows.filter(r=>r.late_arrival).length,early:rows.filter(r=>r.early_departure).length,
 waiting:rows.filter(r=>r.status==='awaiting').length,missed:rows.filter(r=>r.status==='missed_in'||r.status==='missed_out').length,
 absent:rows.filter(r=>r.status==='absent').length,leave:rows.filter(r=>r.status==='leave').length,regularized:rows.filter(r=>r.status==='regularized').length,
 pending:rows.filter(r=>r.request_status==='pending').length,minutes:rows.reduce((sum,r)=>sum+(r.duration_minutes??0),0)}
}
export function reminderType(clock:string,hasIn:boolean,hasOut:boolean,isWorking:boolean,onLeave:boolean){
 if(!isWorking||onLeave||hasOut)return null
 if(!hasIn&&clock>='09:15'&&clock<'09:30')return 'in'
 if(hasIn&&clock>='16:15'&&clock<'16:30')return 'out'
 return null
}
