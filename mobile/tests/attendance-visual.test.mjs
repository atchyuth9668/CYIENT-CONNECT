import test from 'node:test'
import assert from 'node:assert/strict'
import {minutesBetween,elapsedLabel,weekDates,recordedDays,recordedSummary} from '../attendanceVisual.ts'
test('duration uses recorded timestamps without inventing a missing punch',()=>{
 assert.equal(minutesBetween('2026-12-30T04:00:00Z','2026-12-30T11:00:00Z'),420)
 assert.equal(minutesBetween('2026-12-30T04:00:00Z',null),null)
 assert.equal(minutesBetween('2026-12-30T11:00:00Z','2026-12-30T04:00:00Z'),null)
 assert.equal(elapsedLabel(420),'07:00')
 assert.equal(elapsedLabel(null),'—')
})
test('week crosses month boundary and month total counts only recorded punches',()=>{
 assert.deepEqual(weekDates('2027-01-03'),['2026-12-28','2026-12-29','2026-12-30','2026-12-31','2027-01-01','2027-01-02','2027-01-03'])
 const history=[{attendance_date:'2026-12-30',check_in_time:'2026-12-30T04:00:00Z',check_out_time:'2026-12-30T11:00:00Z'},{attendance_date:'2026-12-29',check_in_time:'2026-12-29T04:00:00Z',check_out_time:null}]
 const rows=recordedDays(history,'2026-12-30',history[0])
 assert.equal(rows.length,2)
 assert.deepEqual(recordedSummary(rows,'2026-12'),{complete:1,incomplete:1,minutes:420})
})
