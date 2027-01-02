// SDK-independent, opt-in monitoring event allowlist. Not wired to a remote
// provider until a monitored staging release has passed native privacy review.
const uuid=/^[a-f0-9]{32}$/i
const releasePattern=/^com\.cyientconnect\.mobile(?:\.pilot|\.monitoring)?@\d{1,3}\.\d{1,3}\.\d{1,3}\+\d{1,8}$/
const knownTypes=new Set(['Error','TypeError','RangeError','ReferenceError','SyntaxError','NativeCrash','JavaException'])
type SafeEvent={event_id:string;platform:'javascript'|'java'|'native';release:string;environment:'staging'|'production';level:'error'|'fatal';exception:{values:{type:string;value:string}[]}}
export function safeMonitoringEvent(input:unknown):SafeEvent|null{
 if(!input||typeof input!=='object')return null
 const e=input as Record<string,unknown>
 if(typeof e.event_id!=='string'||!uuid.test(e.event_id)||typeof e.release!=='string'||!releasePattern.test(e.release))return null
 if(e.environment!=='staging'&&e.environment!=='production')return null
 if(e.level!=='error'&&e.level!=='fatal')return null
 if(e.platform!=='javascript'&&e.platform!=='java'&&e.platform!=='native')return null
 const values=(e.exception as {values?:unknown})?.values
 if(!Array.isArray(values)||values.length===0)return null
 const type=values[0]?.type
 return {event_id:e.event_id.toLowerCase(),platform:e.platform,release:e.release,environment:e.environment,level:e.level,
  exception:{values:[{type:typeof type==='string'&&knownTypes.has(type)?type:'Error',value:'Application error'}]}}
}
