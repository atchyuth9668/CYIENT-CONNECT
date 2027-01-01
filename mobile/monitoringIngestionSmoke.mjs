// Synthetic connectivity test only; not evidence of native SDK crash delivery.
import {randomUUID} from 'node:crypto'
import {safeMonitoringEvent} from './monitoringPrivacy.ts'
const dsn=process.env.EXPO_PUBLIC_SENTRY_STAGING_DSN||''
const target=/^https:\/\/[a-z0-9]{32}@o4512701684383744\.ingest\.us\.sentry\.io\/4512701686677504$/
if(!target.test(dsn))throw Error('Approved staging DSN missing')
const id=randomUUID().replaceAll('-','')
const event=safeMonitoringEvent({event_id:id,platform:'javascript',release:'com.cyientconnect.mobile.monitoring@2.9.2+14',environment:'staging',level:'error',exception:{values:[{type:'Error'}]}})
if(!event)throw Error('Synthetic event rejected')
const envelope=[{event_id:id,dsn,sent_at:new Date().toISOString()},{type:'event'},{...event,timestamp:Date.now()/1000,tags:{qa:'ingestion-connectivity'}}].map(x=>JSON.stringify(x)).join('\n')+'\n'
const res=await fetch('https://o4512701684383744.ingest.us.sentry.io/api/4512701686677504/envelope/',{method:'POST',headers:{'Content-Type':'application/x-sentry-envelope'},body:envelope,redirect:'error',signal:AbortSignal.timeout(30000)})
if(!res.ok)throw Error('Staging ingestion rejected: HTTP '+res.status)
console.log('Synthetic connectivity event accepted by Sentry: '+id+' (HTTP '+res.status+')')
