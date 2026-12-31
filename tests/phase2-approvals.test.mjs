import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
const approvals=readFileSync(new URL('../src/actions/approvals.ts',import.meta.url),'utf8')
test('approval listing and proof endpoints authorize administrators and explicitly delegated regional approvers',()=>{
 for(const fn of ['getApprovals','decideApproval','getApprovalProof','getIssueApprovalProof']){
  const body=approvals.split('export async function '+fn+'(')[1].split('export async function')[0]
  assert.match(body,/!\['admin','regional_manager'\]\.includes\(profile.role\)/)
  assert.match(body,/profile.role==='regional_manager'/)
 }
})
test('all pending request types are scoped server-side before pagination',()=>{
 assert.match(approvals,/attendance_regularizations.*\.eq\('status','pending'\)/)
 assert.match(approvals,/leave_requests.*\.eq\('status','pending'\).*\.is\('deleted_at',null\)/)
 assert.match(approvals,/issue_reports.*\.eq\('status','pending_admin_approval'\)/)
 assert.match(approvals,/\.range\(page\*PAGE,page\*PAGE\+PAGE-1\)/)
})
test('approval mutations use established authorization and transition functions',()=>{
 assert.match(approvals,/approveLeaveRequest\(id/)
 assert.match(approvals,/reviewRegularization\(id/)
 assert.match(approvals,/updateIssueStatus\(id/)
})

test('regional approval paths use dedicated scoped RPCs',()=>{for(const rpc of ['regional_approval_page','regional_decide_approval','regional_approval_proof'])assert.ok(approvals.includes(rpc))})
