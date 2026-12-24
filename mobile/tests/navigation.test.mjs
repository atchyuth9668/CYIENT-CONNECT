import test from 'node:test'
import assert from 'node:assert/strict'
import {roleRoutes,rootTabs} from '../navigation.ts'
test('each role has safe navigation and shared profile/update access',()=>{
 for(const role of ['admin','trainer','service_provider','school_coordinator','regional_manager']){
  const routes=roleRoutes(role)
  for(const r of ['Profile','Security','Settings','Updates','Inbox'])assert.ok(routes.includes(r))
  for(const r of rootTabs(role))assert.ok(routes.includes(r))
  for(const r of ['Schools','Trainers','Providers','AdminStudents','AdminAttendance'])assert.equal(routes.includes(r),role==='admin')
  for(const r of ['Roster','Attendance','Sessions'])assert.equal(routes.includes(r),role==='trainer')
 }
})
