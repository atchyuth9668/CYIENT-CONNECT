// Display calculations only. Punch validity and attendance policy remain server controlled.
export type PunchTimes={check_in_time:string|null;check_out_time:string|null}
export type RecordedDay=PunchTimes&{attendance_date:string;id?:string}
export function minutesBetween(start:string|null|undefined,end:string|null|undefined){
 if(!start||!end)return null
 const a=Date.parse(start),b=Date.parse(end)
 return Number.isFinite(a)&&Number.isFinite(b)&&b>=a?Math.floor((b-a)/60000):null
}
export function elapsedLabel(minutes:number|null){
 return minutes==null?'—':String(Math.floor(minutes/60)).padStart(2,'0')+':'+String(minutes%60).padStart(2,'0')
}
export function weekDates(day:string){
 const end=new Date(day+'T12:00:00Z')
 return Array.from({length:7},(_,i)=>new Date(end.getTime()-(6-i)*86400000).toISOString().slice(0,10))
}
export function recordedDays(history:RecordedDay[],today:string,record:PunchTimes|null){
 const map=new Map<string,RecordedDay>()
 for(const r of history)if(!map.has(r.attendance_date))map.set(r.attendance_date,r)
 if(record)map.set(today,{...record,attendance_date:today,id:'today'})
 return [...map.values()].sort((a,b)=>b.attendance_date.localeCompare(a.attendance_date))
}
export function recordedSummary(rows:RecordedDay[],month:string){
 const selected=rows.filter(r=>r.attendance_date.startsWith(month))
 let complete=0,incomplete=0,minutes=0
 for(const r of selected){const span=minutesBetween(r.check_in_time,r.check_out_time);if(span!==null){complete++;minutes+=span}else incomplete++}
 return {complete,incomplete,minutes}
}
