import test from 'node:test'
import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import {safeMonitoringEvent} from '../monitoringPrivacy.ts'
import {readFileSync} from 'node:fs'
const require=createRequire(import.meta.url)
const config=require('../app.json').expo
const configure=require('../app.config.js')
test('isolated monitoring config separates Android identity and disables OTA and sensitive permissions',()=>{
 const names=['EXPO_PUBLIC_CYIENT_SENTRY_TEST','EXPO_PUBLIC_CYIENT_ANDROID_PILOT','EXPO_PUBLIC_CYIENT_EAS_UPDATES','GOOGLE_SERVICES_JSON']
 const saved=Object.fromEntries(names.map(k=>[k,process.env[k]]))
 try{
  for(const k of names)delete process.env[k]
  assert.equal(configure({config}).android.package,config.android.package)
  process.env.EXPO_PUBLIC_CYIENT_SENTRY_TEST='1'
  const stage=configure({config})
  assert.equal(stage.android.package,'com.cyientconnect.mobile.monitoring')
  assert.equal(stage.updates.enabled,false)
  assert.equal(stage.android.allowBackup,false)
  assert.ok(stage.android.blockedPermissions.includes('android.permission.ACCESS_FINE_LOCATION'))
  assert.equal(stage.plugins[0][1].disableAutoUpload,true)
  assert.equal(stage.extra.eas,undefined)
  process.env.EXPO_PUBLIC_CYIENT_ANDROID_PILOT='1'
  assert.throws(()=>configure({config}),/cannot use production/)
 }finally{for(const k of names){if(saved[k]===undefined)delete process.env[k];else process.env[k]=saved[k]}}
})
test('monitoring entry contains no workspace, auth or database import',()=>{
 const source=readFileSync(new URL('../monitoringStagingEntry.tsx',import.meta.url),'utf8')
 assert.doesNotMatch(source,/from ['"](?:\.\/App|.*supabase|.*auth|.*firebase)/i)
 assert.match(source,/sendDefaultPii:false/)
 assert.match(source,/tracesSampleRate:0/)
 assert.match(source,/Sentry.nativeCrash\(\)/)
 assert.ok(safeMonitoringEvent({event_id:'a'.repeat(32),release:'com.cyientconnect.mobile.monitoring@2.9.2+14',environment:'staging',platform:'javascript',level:'error',exception:{values:[{type:'Error'}]}}))
})
