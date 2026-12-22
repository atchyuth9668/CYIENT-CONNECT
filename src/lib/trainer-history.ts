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

type ReplacementStaff = { school_id: string | null; is_active: boolean; role: string; deleted_at?: string | null }
type ReplacementSchool = { id: string; is_active: boolean; deleted_at?: string | null }

export function currentTrainersForSchool<T extends ReplacementStaff>(staff: readonly T[], schoolId: string): T[] {
  return staff.filter(p => p.role === 'trainer' && p.school_id === schoolId && p.is_active && !p.deleted_at)
}

export function eligibleReplacementSchools<T extends ReplacementSchool>(schools: readonly T[], staff: readonly ReplacementStaff[]): T[] {
  return schools.filter(s => s.is_active && !s.deleted_at && currentTrainersForSchool(staff, s.id).length > 0)
}
