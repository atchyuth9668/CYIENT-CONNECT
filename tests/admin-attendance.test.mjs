import {test} from 'node:test'
import assert from 'node:assert/strict'
import { attendanceDateFilter, validateAttendanceFilters, ATTENDANCE_PAGE_SIZE } from '../src/lib/admin-attendance.ts'

const filters = { schoolId: '', trainerId: '', from: '', to: '', status: 'all', page: 0 }
test('all dates and schools are the valid default, with bounded pages', () => {
  assert.doesNotThrow(() => validateAttendanceFilters(filters))
  assert.equal(attendanceDateFilter('', ''), '')
  assert.equal(ATTENDANCE_PAGE_SIZE, 25)
  for (const patch of [{page:-1}, {status:'invalid'}, {trainerId:'bad'}, {from:'2026-02-30'}, {from:'2026-12-22',to:'2026-12-21'}]) {
    assert.throws(() => validateAttendanceFilters({...filters,...patch}))
  }
})
test('one-day and one-sided date ranges use India midnight, including no-check-in records', () => {
  assert.equal(attendanceDateFilter('2026-12-21','2026-12-21'),
    'and(check_in_time.not.is.null,check_in_time.gte.2026-12-20T18:30:00.000Z,check_in_time.lt.2026-12-21T18:30:00.000Z),and(check_in_time.is.null,created_at.gte.2026-12-20T18:30:00.000Z,created_at.lt.2026-12-21T18:30:00.000Z)')
  assert.match(attendanceDateFilter('', '2026-12-21'), /created_at.lt.2026-12-21T18:30:00.000Z/)
  assert.match(attendanceDateFilter('2026-12-21', ''), /created_at.gte.2026-12-20T18:30:00.000Z/)
  assert.throws(() => attendanceDateFilter('2026-12-21,school_id.eq.x',''))
})
