import type {TrainerAssignment} from '@/types/database'
export function assignmentStatus(a:TrainerAssignment):string {
  if(!a.ended_on)return 'Current'
  if(a.end_reason==='transferred')return 'Transferred'
  if(['inactive','staff_deleted','left_organization'].includes(a.end_reason||''))return 'Inactive'
  return 'Former'
}
export function assignmentDateNote(a:TrainerAssignment):string{
  return a.start_source==='legacy_activity'?'Recorded activity dates only':a.start_source==='legacy_profile'?'Original start date estimated':''
}
export function indiaToday():string{
  return new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date())
}
