// Exact UI status mapping: pending approval is not approval and unresolved is not resolved.
export function statusTone(value:string):'success'|'warning'|'danger'|'neutral' {
 const key=value.trim().toLowerCase().replace(/[\s-]+/g,'_')
 if(['approved','completed','complete','present','resolved','read','active','regularized','healthy','available','good','operational'].includes(key))return 'success'
 if(['rejected','absent','overdue','damaged','damage','failed','missing','missed_in','missed_out','unresolved','critical','inactive'].includes(key))return 'danger'
 if(key.startsWith('pending_')||['pending','reported','inspected','in_progress','late','unread','awaiting','early','late_early','incomplete','returned','maintenance','scheduled'].includes(key))return 'warning'
 return 'neutral'
}
export function monthShift(month:string,offset:number){
 if(!/^\d{4}-\d{2}$/.test(month)||!Number.isInteger(offset))throw new Error('Invalid month')
 const [y,m]=month.split('-').map(Number)
 return new Date(Date.UTC(y,m-1+offset,1)).toISOString().slice(0,7)
}
