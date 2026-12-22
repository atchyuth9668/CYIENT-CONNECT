import test from 'node:test'
import assert from 'node:assert/strict'
import {validateIssueFiles,validateResolutionProofPaths,resolutionProofPrefix,PROOF_ACCEPT,MAX_ISSUE_ATTACHMENT_BYTES} from '../src/lib/issue-attachment-rules.ts'
const school='20000000-0000-0000-0000-000000000001',user='00000000-0000-0000-0000-000000000001',issue='30000000-0000-0000-0000-000000000001',other='30000000-0000-0000-0000-000000000002',file='aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa'
const path=ext=>resolutionProofPrefix(school,user,issue)+file+'.'+ext
test('requires one to five resolution files; trainer before photos remain optional',()=>{
 assert.throws(()=>validateIssueFiles([],true),/at least one/)
 assert.doesNotThrow(()=>validateIssueFiles([],false))
 assert.doesNotThrow(()=>validateIssueFiles([{type:'application/pdf',size:1},{type:'image/jpeg',size:MAX_ISSUE_ATTACHMENT_BYTES}],true))
 assert.throws(()=>validateIssueFiles(Array(6).fill({type:'image/png',size:1}),true),/up to 5/)
 assert.ok(PROOF_ACCEPT.includes('application/pdf'))
})
test('rejects empty, oversized, invalid and active executable attachment types',()=>{
 for(const f of [{type:'image/png',size:0},{type:'application/pdf',size:MAX_ISSUE_ATTACHMENT_BYTES+1},{type:'text/html',size:10},{type:'application/x-msdownload',size:10},{type:'image/jpeg',size:NaN}]){
  assert.throws(()=>validateIssueFiles([f],true),/Use non-empty/)
 }
 assert.throws(()=>validateIssueFiles([{type:'application/pdf',size:10}],false),/JPG, PNG or WebP/)
})
test('proof paths must belong to the current school, uploader and issue and cannot be duplicated',()=>{
 assert.doesNotThrow(()=>validateResolutionProofPaths([path('pdf'),path('jpg')],school,user,issue))
 for(const paths of [undefined,[],[path('pdf'),path('pdf')],[path('exe')],[resolutionProofPrefix(school,user,other)+file+'.pdf'],[resolutionProofPrefix(school,user,issue)+'../'+file+'.pdf'],['https://example.test/proof.pdf']]){
  assert.throws(()=>validateResolutionProofPaths(paths,school,user,issue))
 }
})
