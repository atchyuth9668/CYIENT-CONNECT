import test from 'node:test'
import assert from 'node:assert/strict'
import {classRecord,sameClass,studentRecord} from '../roster.ts'
test('class normalization matches web canonical display',()=>{
 assert.deepEqual(classRecord('Class 07th','Section a'),{name:'Grade 7 - A',grade:'7',section:'A'})
 assert.equal(sameClass({name:'Legacy name',grade:'7th',section:'A'},classRecord('7','a')),true)
 assert.equal(sameClass({name:'Grade 7 - B',grade:'7',section:'B'},classRecord('7','a')),false)
 assert.equal(classRecord('8','').section,null)
 assert.throws(()=>classRecord('','A'))
})
test('roll numbers are unique per class including inactive students; editing self works',()=>{
 const roster=[{id:'1',full_name:'A',roll_number:' A01 ',is_active:false}]
 assert.throws(()=>studentRecord('B','a01',roster,'2'),/already used/)
 assert.deepEqual(studentRecord(' A  B ',' A01 ',roster,'1'),{full_name:'A B',roll_number:'A01'})
 assert.deepEqual(studentRecord('A B','',roster,'2'),{full_name:'A B',roll_number:null})
 assert.throws(()=>studentRecord('  ','1',roster,'2'),/full name/)
})
