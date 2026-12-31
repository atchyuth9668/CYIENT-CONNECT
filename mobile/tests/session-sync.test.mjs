import test from 'node:test'
import assert from 'node:assert/strict'
import {sessionPayload,canRestoreSession} from '../sessionSync.ts'
const draft={id:'session-1',schoolId:'school-1',classId:'class-1',date:'2026-12-31',duration:'45',topic:' Robotics ',remarks:'',roster:[{student_id:'s1',student_name:'Test',roll_number:'1'}],marks:{s1:'present'}}
test('retries preserve UUID and exact payload',()=>{assert.deepEqual(sessionPayload(draft),sessionPayload({...draft,pendingSync:true}));assert.equal(sessionPayload(draft).input.id,draft.id)})
test('invalid or zero-duration sessions cannot enter synchronization',()=>{for(const d of [{...draft,duration:'0'},{...draft,marks:{}},{...draft,roster:[]},{...draft,topic:' '}])assert.throws(()=>sessionPayload(d))})
test('drafts cannot restore under another school',()=>{assert.equal(canRestoreSession(draft,'school-1'),true);assert.equal(canRestoreSession(draft,'school-2'),false);assert.equal(canRestoreSession(null,'school-1'),false)})
import {queueSession,drainSessions} from '../sessionOutboxCore.ts'
test('multiple sessions are independently saved and preserve exact immutable UUIDs',async()=>{
 const job={payload:sessionPayload(draft),queuedAt:'2026-12-31T01:00:00Z'},job2={...job,payload:sessionPayload({...draft,id:'session-2'})}
 let q=queueSession(queueSession([],job),job2),sent=[];const io={assertAccount:async()=>{},isReady:async()=>true,send:async j=>{sent.push(j.payload.input.id);return j.payload.input.id==='session-1'?{success:false,error:'offline'}:{success:true,id:j.payload.input.id}},persist:async next=>{q=next}}
 let result=await drainSessions(q,io);assert.deepEqual(sent,['session-1','session-2']);assert.equal(q.length,1);assert.equal(q[0].lastError,'offline');assert.equal(result.synced,1)
 assert.throws(()=>queueSession(q,{...job,payload:sessionPayload({...draft,topic:'Changed'})}),/immutable/)
 result=await drainSessions(q,{...io,send:async j=>({success:true,id:j.payload.input.id})});assert.equal(result.synced,1);assert.equal(q.length,0)
})
test('draft handoff and account switch both prevent dispatch',async()=>{const job={payload:sessionPayload(draft),queuedAt:'2026-12-31T01:00:00Z'};let sent=0;const io={assertAccount:async()=>{},isReady:async()=>false,send:async()=>{sent++;return {success:true,id:draft.id}},persist:async()=>{}};assert.equal((await drainSessions([job],io)).queue.length,1);assert.equal(sent,0);assert.equal((await drainSessions([job],{...io,assertAccount:async()=>{throw Error('Account changed')}})).queue.length,1);assert.equal(sent,0)})
