import { test } from 'node:test'
import assert from 'node:assert/strict'
import { ROSTER_PAGE_SIZE, rosterSearchFilter, rosterClassLabel, classRecord, sameClass } from '../src/lib/roster-directory.ts'

test('directory search matches name or roll number and bounds input', () => {
  assert.equal(rosterSearchFilter('   '), '')
  assert.equal(rosterSearchFilter(' Ravi '), 'full_name.ilike."%Ravi%",roll_number.ilike."%Ravi%"')
  assert.equal(rosterSearchFilter('17'), 'full_name.ilike."%17%",roll_number.ilike."%17%"')
  assert.equal((rosterSearchFilter('a'.repeat(110)).match(/a{100}/g) || []).length, 2)
})

test('special characters cannot introduce extra raw PostgREST filters', () => {
  const s = 'A,)"%_\\'
  const pattern = JSON.stringify('%' + s.replace(/[\\%_*]/g, c => '\\' + c) + '%')
  assert.equal(rosterSearchFilter(s), 'full_name.ilike.' + pattern + ',roll_number.ilike.' + pattern)
})

test('class labels use a single stored name without extra grade or section text', () => {
  assert.equal(rosterClassLabel({name:'Grade 7 - A',grade:'7',section:'A'}), 'Grade 7 - A')
  assert.equal(rosterClassLabel({name:'Robotics',grade:null,section:null}), 'Robotics')
  assert.equal(ROSTER_PAGE_SIZE, 25)
})

test('class creation generates the name from class and optional section', () => {
  assert.deepEqual(classRecord('7', 'a'), {name:'Grade 7 - A',grade:'7',section:'A'})
  assert.deepEqual(classRecord(' Class 7th ', ' section a '), {name:'Grade 7 - A',grade:'7',section:'A'})
  assert.deepEqual(classRecord('6',''), {name:'Grade 6',grade:'6',section:null})
  assert.deepEqual(classRecord('UKG','Blue'), {name:'UKG - BLUE',grade:'UKG',section:'BLUE'})
  assert.throws(()=>classRecord('  ','A'), /Enter a class/)
  assert.throws(()=>classRecord('7','A'.repeat(21)), /optional section/)
  assert.throws(()=>classRecord(null,'A'), /valid class/)
})

test('duplicates match old manual names or normalized grade and section', () => {
  const next=classRecord('7','a')
  assert.equal(sameClass({name:'Grade 7 - A',grade:null,section:null},next),true)
  assert.equal(sameClass({name:'Class 7A',grade:'7th',section:'a'},next),true)
  assert.equal(sameClass({name:'Grade 7 - B',grade:'7',section:'B'},next),false)
  assert.equal(sameClass({name:'Grade 7',grade:'7',section:null},next),false)
})
