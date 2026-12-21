import test from 'node:test'
import assert from 'node:assert/strict'
import {evaluateCheckInPosition, MAX_CHECK_IN_ACCURACY_METERS} from '../src/lib/geofence.ts'
import {failureNotice, locationErrorNotice, requestFreshLocation, successfulCheckInNotice} from '../src/lib/trainer-check-in.ts'
const school={latitude:17.7,longitude:83.3,geofence_radius_meters:100}
const position={latitude:17.7,longitude:83.3,accuracy:12}

test('inside configured school region with valid GPS accuracy passes validation',()=>{
 const result=evaluateCheckInPosition(position,school)
 assert.equal(result.success,true)
 assert.deepEqual(result.metrics,{distanceMeters:0,radiusMeters:100,accuracyMeters:12})
})
test('outside configured region returns a precise rejection and useful distances',()=>{
 const result=evaluateCheckInPosition({...position,latitude:17.701},school)
 assert.equal(result.success,false)
 assert.equal(result.code,'outside_region')
 assert.ok(result.metrics.distanceMeters>100)
 const notice=failureNotice(result)
 assert.equal(notice.title,'You are out of the allowed school region')
 assert.match(notice.detail,/not recorded/)
 assert.equal(notice.kind,'error')
 assert.deepEqual(notice.metrics,result.metrics)
 assert.equal(evaluateCheckInPosition({...position,latitude:17.701},{...school,geofence_radius_meters:200}).success,true)
})
test('invalid or weak GPS is rejected rather than reporting an unreliable result',()=>{
 for(const accuracy of [null,NaN,Infinity,-1,MAX_CHECK_IN_ACCURACY_METERS+1]){
  assert.equal(evaluateCheckInPosition({...position,accuracy},school).code,'inaccurate_location')
 }
 assert.equal(evaluateCheckInPosition({...position,accuracy:100},school).success,true)
 assert.equal(evaluateCheckInPosition(null,school).code,'location_required')
 assert.equal(evaluateCheckInPosition({...position,latitude:91},school).code,'location_required')
 assert.equal(evaluateCheckInPosition(position,{...school,geofence_radius_meters:0}).code,'school_unavailable')
})
test('every attempt requests a fresh high-accuracy browser location', async()=>{
 const calls=[]
 const geo={getCurrentPosition(success,error,options){calls.push(options);success({coords:position})}}
 assert.deepEqual(await requestFreshLocation(geo),position)
 assert.deepEqual(await requestFreshLocation(geo),position)
 assert.equal(calls.length,2)
 for(const options of calls) assert.deepEqual(options,{enableHighAccuracy:true,timeout:15000,maximumAge:0})
})
test('GPS failures have individual retry messages and never imply attendance was saved',async()=>{
 for(const [code,title] of [[1,'Location permission denied'],[2,'GPS location unavailable'],[3,'GPS location timed out']]){
  const geo={getCurrentPosition(success,error){error({code})}}
  await assert.rejects(requestFreshLocation(geo), e=>e.code===code)
  assert.equal(locationErrorNotice(code).title,title)
 }
 await assert.rejects(requestFreshLocation(undefined),e=>e.code===0)
 assert.match(failureNotice({success:false,code:'unconfirmed'}).detail,/Refresh/)
})

test('success notice requires a confirmed record and distinguishes duplicate check-ins',()=>{
 const record={check_in_time:'2026-12-21T04:00:00.000Z'}
 const metrics={distanceMeters:22,radiusMeters:100,accuracyMeters:10}
 const result={success:true,record,alreadyRecorded:false,metrics}
 const notice=successfulCheckInNotice(result)
 assert.equal(notice.kind,'success')
 assert.equal(notice.title,'Successfully checked in!')
 assert.match(notice.detail,/within the allowed school region/)
 assert.match(notice.detail,/09:30/)
 assert.deepEqual(notice.metrics,metrics)
 const duplicate=successfulCheckInNotice({...result,alreadyRecorded:true})
 assert.equal(duplicate.kind,'info')
 assert.match(duplicate.detail,/No duplicate attendance/)
})
