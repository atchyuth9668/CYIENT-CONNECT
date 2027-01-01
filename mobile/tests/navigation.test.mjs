import test from 'node:test'
import assert from 'node:assert/strict'
import {roleRoutes,rootTabs} from '../navigation.ts'
test('each role has safe navigation and shared profile/update access',()=>{
 for(const role of ['admin','trainer','service_provider','school_coordinator','regional_manager']){
  const routes=roleRoutes(role)
  for(const r of ['Profile','Security','Settings','Updates','Inbox'])assert.ok(routes.includes(r))
  for(const r of rootTabs(role))assert.ok(routes.includes(r))
  for(const r of ['Schools','Trainers','Providers','AdminStudents','AdminAttendance','SchoolAccess','Progression'])assert.equal(routes.includes(r),role==='admin')
  assert.equal(routes.includes('Sessions'),role==='trainer'||role==='admin')
  for(const r of ['Roster','Attendance'])assert.equal(routes.includes(r),role==='trainer')
 }
})
import {pushRoute,popRoute,routeFromLink} from '../navigation.ts'
test('back navigation follows the last authorized screen, not a generic menu',()=>{
 let history=pushRoute([],'Home','More','admin')
 history=pushRoute(history,'More','Trainers','admin')
 assert.deepEqual(popRoute(history,'admin'),{route:'More',history:['Home']})
 assert.equal(popRoute(['Schools'],'trainer').route,'Home')
})
test('deep links accept exact role-authorized screens only',()=>{
 assert.equal(routeFromLink('cyientconnect://screen/Trainers','admin'),'Trainers')
 assert.equal(routeFromLink('cyientconnect://screen/Trainers','trainer'),null)
 assert.equal(routeFromLink('cyientconnect://screen/Attendance?token=123','trainer'),null)
 assert.equal(routeFromLink('https://evil.invalid/screen/Attendance','trainer'),null)
 assert.equal(routeFromLink('cyientconnect://screen/Attendance','trainer'),'Attendance')
})
test('approval centre is admin-only including deep links',()=>{
 for(const role of ['admin','trainer','service_provider','school_coordinator','regional_manager'])assert.equal(routeFromLink('cyientconnect://screen/Approvals',role),['admin','regional_manager'].includes(role)?'Approvals':null)
})
test('trainer scorecards are restricted to super admins',()=>{
 for(const role of ['admin','trainer','service_provider','school_coordinator','regional_manager'])assert.equal(routeFromLink('cyientconnect://screen/Scorecards',role),role==='admin'?'Scorecards':null)
})

import {isRouteAvailable} from '../navigation.ts'
test('unadvertised phase 2 endpoints remain disabled without removing current workflows',()=>{
 for(const role of ['admin','trainer','service_provider','school_coordinator','regional_manager']){
  for(const route of roleRoutes(role)){
   assert.equal(isRouteAvailable(role,route),!['Approvals','Scorecards'].includes(route))
  }
 }
 assert.equal(isRouteAvailable('admin','Approvals',{approvals:true}),true)
 assert.equal(isRouteAvailable('admin','Scorecards',{scorecards:true}),true)
 assert.equal(isRouteAvailable('trainer','Approvals',{approvals:true}),false)
 assert.equal(isRouteAvailable('regional_manager','Scorecards',{scorecards:true}),false)
 assert.equal(isRouteAvailable('admin','Approvals',{approvals:'true'}),false)
})
