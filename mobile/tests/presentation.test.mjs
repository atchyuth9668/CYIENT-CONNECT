import {test} from 'node:test'
import assert from 'node:assert/strict'
import {statusTone,monthShift} from '../presentation.ts'
test('pending approvals and unresolved records cannot look successful',()=>{
 for(const s of ['pending_teacher_approval','pending_admin_approval','unread','in_progress'])assert.equal(statusTone(s),'warning')
 for(const s of ['unresolved','absent','rejected','missed_out'])assert.equal(statusTone(s),'danger')
 for(const s of ['approved','resolved','present','read'])assert.equal(statusTone(s),'success')
 assert.equal(statusTone('archived'),'neutral')
})
test('month navigation crosses year boundary',()=>{assert.equal(monthShift('2026-12',1),'2027-01');assert.equal(monthShift('2026-01',-1),'2025-12')})
