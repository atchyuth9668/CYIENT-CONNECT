import test from 'node:test'
import assert from 'node:assert/strict'
import {appendResolution,recordUpload,recordFailure,completeResolution,resolutionPath} from '../resolutionQueueCore.ts'
const uid='12345678-1234-1234-1234-123456789012',issue='12345678-1234-1234-1234-123456789013',issue2='12345678-1234-1234-1234-123456789014',file='12345678-1234-1234-1234-123456789015'
const attachment={uri:'sealed',name:'proof.pdf',mime:'application/pdf',size:100,fileId:file,encrypted:true}
const job={issueId:issue,schoolId:uid,attachments:[attachment],queuedAt:'2026-12-31T00:00:00Z'}
test('multiple tickets retain independent encrypted proof and checkpoint paths',()=>{let q=appendResolution([],job);q=appendResolution(q,{...job,issueId:issue2});assert.equal(q.length,2);const path=resolutionPath(uid,uid,issue,attachment);q=recordUpload(q,issue,file,path);assert.equal(q[0].attachments[0].path,path);assert.equal(q[1].attachments[0].path,undefined);q=recordFailure(q,issue,'offline');assert.equal(q[0].lastError,'offline');q=completeResolution(q,issue);assert.equal(q[0].issueId,issue2)})
test('duplicate tickets and unencrypted or invalid files are rejected',()=>{assert.throws(()=>appendResolution([job],job),/already queued/);assert.throws(()=>appendResolution([],{...job,attachments:[{...attachment,encrypted:false}]}),/Invalid/);assert.throws(()=>appendResolution([],{...job,attachments:[]}),/Invalid/)})
import {drainResolutions} from '../resolutionQueueCore.ts'
test('lost response retains exact proof, avoids second upload, and cleans only after durable acknowledgement',async()=>{
 let stored=[job],uploads=0,sends=0,cleaned=0;const io={assertAccount:async()=>{},upload:async()=>{uploads++;return 'original-path'},send:async(j,paths)=>{sends++;assert.deepEqual(paths,['original-path']);if(sends===1)throw new Error('response lost');return {success:true}},persist:async q=>{stored=q},cleanup:async()=>{assert.equal(stored.length,0);cleaned++}}
 await drainResolutions(stored,io);assert.equal(stored[0].attachments[0].path,'original-path');assert.equal(cleaned,0);assert.equal(stored[0].lastError,'response lost')
 const result=await drainResolutions(stored,io);assert.equal(result.synced,1);assert.equal(uploads,1);assert.equal(sends,2);assert.equal(cleaned,1)
})
test('account change halts sending and retains all pending jobs',async()=>{let attempts=0;const q=[job,{...job,issueId:issue2}];const result=await drainResolutions(q,{assertAccount:async()=>{throw new Error('account changed')},upload:async()=>{attempts++;return ''},send:async()=>{attempts++;return {success:true}},persist:async()=>{},cleanup:async()=>{attempts++}});assert.equal(attempts,0);assert.equal(result.queue.length,2)})
