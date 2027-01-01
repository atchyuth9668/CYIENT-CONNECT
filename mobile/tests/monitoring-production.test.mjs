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
test('production telemetry is disabled in committed config and cannot accidentally target staging or an old runtime',()=>{
 assert.equal(approval.approval,false)
 assert.equal(productionMonitoringDsn(approval,'1',dsn,identity),null)
 assert.equal(productionMonitoringDsn(fixture,undefined,dsn,identity),null)
 assert.equal(productionMonitoringDsn(fixture,'1',dsn,{...identity,version:'2.9.2'}),null)
 assert.equal(productionMonitoringDsn(fixture,'1',dsn,{...identity,package:'com.cyientconnect.mobile.monitoring'}),null)
 assert.equal(productionMonitoringDsn({...fixture,projectId:'4512701686677504'},'1',dsn.replace('/9999','/4512701686677504'),identity),null)
 assert.equal(productionMonitoringDsn(fixture,'1',dsn.replace('sentry.io','example.com'),identity),null)
 assert.equal(productionMonitoringDsn(fixture,'1',dsn+'?bad=true',identity),null)
 assert.equal(productionMonitoringDsn(fixture,'1',dsn,identity),dsn)
})
test('Expo config rejects accidental production activation before approval',()=>{
 const prior=process.env.EXPO_PUBLIC_CYIENT_SENTRY_PRODUCTION
 try{
  process.env.EXPO_PUBLIC_CYIENT_SENTRY_PRODUCTION='1'
  assert.throws(()=>configure({config}),/not passed release approval/)
 }finally{if(prior===undefined)delete process.env.EXPO_PUBLIC_CYIENT_SENTRY_PRODUCTION;else process.env.EXPO_PUBLIC_CYIENT_SENTRY_PRODUCTION=prior}
})
