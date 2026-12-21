import test from 'node:test'
import assert from 'node:assert/strict'
import {checkGeofence,haversineDistanceMeters,isMockLocationSuspected} from '../src/lib/geofence.ts'
test('same coordinates are within the geofence',()=>{
 const r=checkGeofence(17.7,83.3,17.7,83.3,100)
 assert.equal(r.withinGeofence,true);assert.equal(r.distanceMeters,0)
})
test('location outside radius is rejected',()=>{
 const r=checkGeofence(17.71,83.3,17.7,83.3,100)
 assert.equal(r.violation,true);assert.ok(r.distanceMeters>1000)
})
test('antipodal distance is finite',()=>assert.ok(Number.isFinite(haversineDistanceMeters(0,0,0,180))))
test('poor reported accuracy and mock flag are treated as suspect',()=>{
 assert.equal(isMockLocationSuspected(101,false),true)
 assert.equal(isMockLocationSuspected(5,true),true)
 assert.equal(isMockLocationSuspected(5,false),false)
})
