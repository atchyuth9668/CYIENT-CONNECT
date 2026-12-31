import test from 'node:test'
import assert from 'node:assert/strict'
import {sessionPayload,canRestoreSession} from '../sessionSync.ts'
const draft={id:'session-1',schoolId:'school-1',classId:'class-1',date:'2026-12-31',duration:'45',topic:' Robotics ',remarks:'',roster:[{student_id:'s1',student_name:'Test',roll_number:'1'}],marks:{s1:'present'}}
test('retries preserve UUID and exact payload',()=>{assert.deepEqual(sessionPayload(draft),sessionPayload({...draft,pendingSync:true}));assert.equal(sessionPayload(draft).input.id,draft.id)})
test('invalid or zero-duration sessions cannot enter synchronization',()=>{for(const d of [{...draft,duration:'0'},{...draft,marks:{}},{...draft,roster:[]},{...draft,topic:' '}])assert.throws(()=>sessionPayload(d))})
test('drafts cannot restore under another school',()=>{assert.equal(canRestoreSession(draft,'school-1'),true);assert.equal(canRestoreSession(draft,'school-2'),false);assert.equal(canRestoreSession(null,'school-1'),false)})
