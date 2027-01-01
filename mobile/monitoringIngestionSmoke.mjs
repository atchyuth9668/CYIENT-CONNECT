// Synthetic connectivity test only; not evidence of native SDK crash delivery.
import {randomUUID} from 'node:crypto'
import {safeMonitoringEvent} from './monitoringPrivacy.ts'
const dsn=process.env.EXPO_PUBLIC_SENTRY_PRODUCTION_DSN||''
const target=/^https:\/\/[a-z0-9]{32}@o4512701684383744\.ingest\.us\.sentry\.io\/4512701844619264$/
if(!target.test(dsn))throw Error('Approved production QA DSN missing')
const id=randomUUID().replaceAll('-','')
const event=safeMonitoringEvent({event_id:id,platform:'javascript',release:'com.cyientconnect.mobile.monitoring@2.9.2+14',environment:'staging',level:'error',exception:{values:[{type:'Error'}]}})
if(!event)throw Error('Synthetic event rejected')
const envelope=[{event_id:id,dsn,sent_at:new Date().toISOString()},{type:'event'},{...event,timestamp:Date.now()/1000,tags:{qa:'production-privacy-canary',user:'qa-fake-user-tag'},user:{id:'qa-fake-id',email:'qa-fake@example.test',geo:{country_code:'ZZ',city:'SyntheticCity'}},contexts:{device:{id:'qa-fake-device-id',model:'Synthetic QA device',locale:'xx_XX'},app:{permissions:{camera:'qa-fake-permission'}},trace:{trace_id:'1234567890abcdef1234567890abcdef',span_id:'1234567890abcdef',op:'qa-fake-trace'}}}].map(x=>JSON.stringify(x)).join('\n')+'\n'
const res=await fetch('https://o4512701684383744.ingest.us.sentry.io/api/4512701844619264/envelope/',{method:'POST',headers:{'Content-Type':'application/x-sentry-envelope'},body:envelope,redirect:'error',signal:AbortSignal.timeout(30000)})
if(!res.ok)throw Error('Production QA ingestion rejected: HTTP '+res.status)
console.log('Synthetic connectivity event accepted by Sentry: '+id+' (HTTP '+res.status+')')
