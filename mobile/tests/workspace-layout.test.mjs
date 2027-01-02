import test from 'node:test'
import assert from 'node:assert/strict'
import {workspaceGroups,actionColumns,splitRows} from '../workspaceLayout.ts'
import {rootTabs,roleRoutes,isRouteAvailable} from '../navigation.ts'
const roles=['admin','trainer','service_provider','school_coordinator','regional_manager']
const labels=Object.fromEntries([...new Set(roles.flatMap(roleRoutes))].map(r=>[r,r]))
test('workspace search never adds a route outside role or capability guards',()=>{
 for(const role of roles)for(const caps of [undefined,{approvals:true,scorecards:true}])for(const q of ['', 'school','admin','approvals']){
  const routes=workspaceGroups(role,caps,q,labels).flatMap(g=>g.routes)
  assert.equal(new Set(routes).size,routes.length)
  for(const route of routes){assert.ok(isRouteAvailable(role,route,caps));assert.ok(!rootTabs(role).includes(route))}
 }
 assert.deepEqual(workspaceGroups('trainer',{},'admin',labels),[])
 assert.deepEqual(workspaceGroups('admin',{},'Scorecards',labels),[])
 assert.deepEqual(workspaceGroups('admin',{scorecards:true},'scorecards',labels).flatMap(x=>x.routes),['Scorecards'])
 assert.deepEqual(workspaceGroups('regional_manager',{approvals:true},'approvals',labels).flatMap(x=>x.routes),['Approvals'])
})
test('module grid is responsive without losing or duplicating actions',()=>{
 assert.equal(actionColumns(330,1,4),2)
 assert.equal(actionColumns(390,1.4,4),2)
 assert.equal(actionColumns(390,1,4),4)
 assert.equal(actionColumns(390,1,3),3)
 for(const n of [2,3,4])assert.deepEqual(splitRows(['a','b','c','d','e'],n).flat(),['a','b','c','d','e'])
})
