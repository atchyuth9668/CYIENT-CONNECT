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
test('school-specific GPS limit is separate from the check-in radius',()=>{
 const weak={...position,accuracy:137}
 const fail=evaluateCheckInPosition(weak,school)
 assert.equal(fail.code,'inaccurate_location')
 assert.equal(fail.maxAccuracyMeters,100)
 assert.equal(failureNotice(fail).maxAccuracyMeters,100)
 const configured={...school,max_gps_accuracy_meters:150}
 assert.equal(evaluateCheckInPosition(weak,configured).success,true)
 assert.equal(evaluateCheckInPosition({...weak,latitude:17.701},configured).code,'outside_region')
 const rejected=evaluateCheckInPosition({...position,accuracy:151},configured)
 assert.equal(rejected.code,'inaccurate_location')
 assert.equal(failureNotice(rejected).maxAccuracyMeters,150)
 assert.equal(evaluateCheckInPosition(position,{...school,max_gps_accuracy_meters:501}).code,'school_unavailable')
})

function fakeGps(readings) {
 const calls=[],cleared=[]
 const geo={
  watchPosition(success,error,options){
   calls.push(options)
   for (const reading of readings) {
    if(typeof reading==='number') success({coords:{...position,accuracy:reading}})
    else if('error' in reading) error({code:reading.error})
    else success({coords:reading})
   }
   return calls.length
  },
  clearWatch(id){cleared.push(id)}
 }
 return {geo,calls,cleared}
}
test('fresh GPS retry selects a better fix, stops when target is reached, and clears watch',async()=>{
 const {geo,calls,cleared}=fakeGps([137,190,82,20])
 const progress=[]
 assert.equal((await requestFreshLocation(geo,100,{onProgress:p=>progress.push(p.accuracy)})).accuracy,82)
 assert.deepEqual(progress,[137,82])
 assert.deepEqual(calls,[{enableHighAccuracy:true,timeout:30000,maximumAge:0}])
 assert.deepEqual(cleared,[1])
 assert.equal((await requestFreshLocation(geo,150)).accuracy,137)
 assert.equal(calls.length,2)
 assert.deepEqual(cleared,[1,2])
})
test('at deadline use the best valid reading, not last reading or invalid coordinates', async()=>{
 const {geo,cleared}=fakeGps([180,137,{...position,latitude:91,accuracy:2},160])
 assert.equal((await requestFreshLocation(geo,100,{timeoutMs:10})).accuracy,137)
 assert.deepEqual(cleared,[1])
})
test('permission denial stops even after a weak fix; transient errors allow later fixes',async()=>{
 const denied=fakeGps([137,{error:1},20])
 await assert.rejects(requestFreshLocation(denied.geo),e=>e.code===1)
 assert.deepEqual(denied.cleared,[1])
 const later=fakeGps([{error:2},75])
 assert.equal((await requestFreshLocation(later.geo)).accuracy,75)
})
test('GPS timeout and unavailable messages; cancellation stops the watcher',async()=>{
 for(const [code,title] of [[1,'Location permission denied'],[2,'GPS location unavailable'],[3,'GPS location timed out']]){
  const {geo,cleared}=fakeGps([{error:code}])
  await assert.rejects(requestFreshLocation(geo,100,{timeoutMs:10}), e=>e.code===code)
  assert.deepEqual(cleared,[1])
  assert.equal(locationErrorNotice(code).title,title)
 }
 const none=fakeGps([])
 await assert.rejects(requestFreshLocation(none.geo,100,{timeoutMs:10}),e=>e.code===3)
 const pending=fakeGps([137])
 const controller=new AbortController()
 const result=requestFreshLocation(pending.geo,100,{signal:controller.signal})
 controller.abort()
 await assert.rejects(result,e=>e.code===0)
 assert.deepEqual(pending.cleared,[1])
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
