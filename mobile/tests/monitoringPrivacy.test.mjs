import test from 'node:test'
import assert from 'node:assert/strict'
import {safeMonitoringEvent} from '../monitoringPrivacy.ts'
const event={event_id:'0123456789abcdef0123456789abcdef',platform:'javascript',release:'com.cyientconnect.mobile.pilot@2.9.2+14',environment:'staging',level:'fatal',exception:{values:[{type:'TypeError',value:'student@example.test',stacktrace:{frames:[{filename:'private-path'}]}}]},user:{email:'student@example.test'},request:{headers:{Authorization:'secret'}},breadcrumbs:[{message:'student record'}],extra:{photo:'private'},contexts:{device:{id:'private'}}}
test('monitoring event is a fixed allowlist, never error text, identity, request or stack',()=>{
 assert.deepEqual(safeMonitoringEvent(event),{event_id:event.event_id,platform:event.platform,release:event.release,environment:'staging',level:'fatal',exception:{values:[{type:'TypeError',value:'Application error'}]}})
})
test('untrusted exception types are normalized and invalid metadata is rejected',()=>{
 assert.equal(safeMonitoringEvent({...event,exception:{values:[{type:'Student name'}]}}).exception.values[0].type,'Error')
 for(const patch of [{release:'private-path'},{environment:'student@example.test'},{event_id:'private'},{platform:'other'},{level:'info'},{exception:{values:[]}}])assert.equal(safeMonitoringEvent({...event,...patch}),null)
})
