// Privacy-safe, device-local diagnostics. No error object, school, account,
// token, network URL, request payload or stack trace is retained.
export const RECOVERY_KEY='cyient.recovery.last.v1'
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
export function validatedReference(value:unknown):string|null{
 return typeof value==='string'&&uuid.test(value)?value.toLowerCase():null
}
type RecoveryEvent={kind:'render-recovery';reference:string;occurredAt:string}
export function createRecoveryEvent(reference:unknown,occurredAt:unknown):RecoveryEvent|null{
 const id=validatedReference(reference)
 if(!id||typeof occurredAt!=='string'||!/^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}\.[0-9]{3}Z$/.test(occurredAt))return null
 const time=Date.parse(occurredAt)
 if(!Number.isFinite(time)||new Date(time).toISOString()!==occurredAt)return null
 return {kind:'render-recovery',reference:id,occurredAt}
}
export function parseRecoveryEvent(raw:unknown):RecoveryEvent|null{
 if(typeof raw!=='string'||raw.length>500)return null
 try{const event=JSON.parse(raw);return event?.kind==='render-recovery'?createRecoveryEvent(event.reference,event.occurredAt):null}catch{return null}
}
export function serverFailureMessage(status:number,reference:unknown,fallback:string):string{
 const id=validatedReference(reference)
 return status>=500&&status<=599&&id?fallback+' Reference: '+id:fallback
}
