import test from 'node:test'
import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import {productionMonitoringDsn} from '../monitoringPolicy.ts'
const require=createRequire(import.meta.url)
const config=require('../app.json').expo
const approval=require('../monitoring-release.json')
const configure=require('../app.config.js')
const fixture={approval:true,projectId:'9999',expectedHost:'o1234.ingest.us.sentry.io',version:'2.9.3',build:'15',package:'com.cyientconnect.mobile.pilot'}
const identity={package:fixture.package,version:fixture.version,build:fixture.build}
const dsn='https://'+'a'.repeat(32)+'@'+fixture.expectedHost+'/'+fixture.projectId
test('production telemetry requires exact reviewed identity, explicit opt-in and the approved destination',()=>{
 assert.equal(approval.approval,true)
 assert.equal(approval.projectId,'4512701844619264')
 assert.equal(approval.expectedHost,'o4512701684383744.ingest.us.sentry.io')
 assert.equal(config.version,approval.version)
 assert.equal(String(config.android.versionCode),approval.build)
 assert.equal(productionMonitoringDsn({...approval,approval:false},'1',dsn,identity),null)
 assert.equal(productionMonitoringDsn(approval,'1',dsn,identity),null)
 assert.equal(productionMonitoringDsn(fixture,undefined,dsn,identity),null)
 assert.equal(productionMonitoringDsn(fixture,'1',dsn,{...identity,version:'2.9.2'}),null)
 assert.equal(productionMonitoringDsn(fixture,'1',dsn,{...identity,package:'com.cyientconnect.mobile.monitoring'}),null)
 assert.equal(productionMonitoringDsn({...fixture,projectId:'4512701686677504'},'1',dsn.replace('/9999','/4512701686677504'),identity),null)
 assert.equal(productionMonitoringDsn(fixture,'1',dsn.replace('sentry.io','example.com'),identity),null)
 assert.equal(productionMonitoringDsn(fixture,'1',dsn+'?bad=true',identity),null)
 assert.equal(productionMonitoringDsn(fixture,'1',dsn,identity),dsn)
})
test('Expo config rejects activation without the explicit pilot opt-in and exact destination',()=>{
 const prior=process.env.EXPO_PUBLIC_CYIENT_SENTRY_PRODUCTION
 try{
  process.env.EXPO_PUBLIC_CYIENT_SENTRY_PRODUCTION='1'
  assert.throws(()=>configure({config}),/not passed release approval/)
 }finally{if(prior===undefined)delete process.env.EXPO_PUBLIC_CYIENT_SENTRY_PRODUCTION;else process.env.EXPO_PUBLIC_CYIENT_SENTRY_PRODUCTION=prior}
})

test('the reviewed production destination is accepted only for this signed pilot runtime',()=>{
 const names=['EXPO_PUBLIC_CYIENT_SENTRY_PRODUCTION','EXPO_PUBLIC_CYIENT_ANDROID_PILOT','EXPO_PUBLIC_SENTRY_PRODUCTION_DSN']
 const prior=Object.fromEntries(names.map(k=>[k,process.env[k]]))
 const approvedDsn='https://'+'a'.repeat(32)+'@'+approval.expectedHost+'/'+approval.projectId
 try{
  process.env.EXPO_PUBLIC_CYIENT_ANDROID_PILOT='1'
  process.env.EXPO_PUBLIC_CYIENT_SENTRY_PRODUCTION='1'
  process.env.EXPO_PUBLIC_SENTRY_PRODUCTION_DSN=dsn
  assert.throws(()=>configure({config}),/destination does not match/)
  process.env.EXPO_PUBLIC_SENTRY_PRODUCTION_DSN=approvedDsn
  assert.equal(productionMonitoringDsn(approval,undefined,approvedDsn,identity),null)
  assert.equal(productionMonitoringDsn(approval,'1',approvedDsn,{...identity,build:'14'}),null)
  assert.equal(productionMonitoringDsn(approval,'1',approvedDsn,identity),approvedDsn)
  assert.ok(configure({config}).plugins.some(p=>Array.isArray(p)&&p[0]==='@sentry/react-native/expo'))
 }finally{for(const k of names){if(prior[k]===undefined)delete process.env[k];else process.env[k]=prior[k]}}
})
