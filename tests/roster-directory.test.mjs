import { test } from 'node:test'
import assert from 'node:assert/strict'
import { ROSTER_PAGE_SIZE, rosterSearchFilter, rosterClassLabel } from '../src/lib/roster-directory.ts'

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

test('class labels distinguish grade and section and page size stays bounded', () => {
  assert.equal(rosterClassLabel({name:'Class 8',grade:'8',section:'A'}), 'Class 8 (Grade 8 · Section A)')
  assert.equal(rosterClassLabel({name:'Robotics',grade:null,section:null}), 'Robotics')
  assert.equal(ROSTER_PAGE_SIZE, 25)
})
