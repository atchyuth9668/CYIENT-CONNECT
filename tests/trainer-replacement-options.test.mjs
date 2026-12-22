import test from 'node:test'
import assert from 'node:assert/strict'
import {currentTrainersForSchool,eligibleReplacementSchools} from '../src/lib/trainer-history.ts'

const schools=[
  {id:'a',name:'School A',is_active:true},
  {id:'b',name:'School B',is_active:true},
  {id:'c',name:'School C',is_active:false},
  {id:'d',name:'School D',is_active:true,deleted_at:'2026-01-01'},
  {id:'e',name:'School E',is_active:true},
]
const staff=[
  {id:'a1',school_id:'a',role:'trainer',is_active:true},
  {id:'a2',school_id:'a',role:'trainer',is_active:false},
  {id:'a3',school_id:'a',role:'trainer',is_active:true,deleted_at:'2026-01-01'},
  {id:'b1',school_id:'b',role:'trainer',is_active:true},
  {id:'c1',school_id:'c',role:'trainer',is_active:true},
  {id:'d1',school_id:'d',role:'trainer',is_active:true},
  {id:'e1',school_id:'e',role:'service_provider',is_active:true},
  {id:'u1',school_id:null,role:'trainer',is_active:true},
]

test('replacement school selection includes only active schools with current trainers',()=>{
  assert.deepEqual(eligibleReplacementSchools(schools,staff).map(s=>s.id),['a','b'])
  assert.deepEqual(eligibleReplacementSchools(schools,[]),[])
})

test('outgoing trainer choices are isolated to the selected school and active accounts',()=>{
  assert.deepEqual(currentTrainersForSchool(staff,'a').map(t=>t.id),['a1'])
  assert.deepEqual(currentTrainersForSchool(staff,'b').map(t=>t.id),['b1'])
  assert.deepEqual(currentTrainersForSchool(staff,'e'),[])
  assert.deepEqual(currentTrainersForSchool(staff,''),[])
})
