import type {Draft} from './WorkspaceUI'
// An immutable snapshot is written before the first network attempt. Retries
// use the original UUID and exact payload so a lost response cannot duplicate it.
export function sessionPayload(d:Draft){
 const duration=Number(d.duration)
 if(!d.roster.length||d.roster.length>2500||d.roster.some(s=>!['present','late','absent'].includes(d.marks[s.student_id])))throw new Error('Mark every student.')
 if(!Number.isInteger(duration)||duration<1||duration>1440||!d.topic.trim()||d.topic.trim().length>250||d.remarks.length>2000)throw new Error('Enter a valid topic and duration.')
 return {action:'save_session' as const,input:{id:d.id,schoolId:d.schoolId,classId:d.classId,date:d.date,duration,topic:d.topic.trim(),remarks:d.remarks,marks:d.roster.map(s=>({student_id:s.student_id,status:d.marks[s.student_id]})),editing:false,expectedUpdatedAt:null}}
}
export function canRestoreSession(d:Draft|null,school:string|null){return !!d&&d.schoolId===school}
