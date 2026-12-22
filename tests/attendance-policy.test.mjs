import {test} from 'node:test'
import assert from 'node:assert/strict'
import {monthEnd,calendarDays,canReview,istClock,durationLabel,defaultCategory,summarizeDays,reminderType} from '../src/lib/attendance-policy.ts'
test('month closing dates include leap years and month-end itself',()=>{
 assert.equal(monthEnd('2024-02'),'2024-02-29')
 assert.equal(monthEnd('2026-12'),'2026-12-31')
 assert.equal(canReview('2026-12-01','2026-12-31'),true)
 assert.equal(canReview('2026-12-31','2027-01-01'),false)
 assert.equal(canReview('2026-12-24','2026-12-22'),false)
 assert.equal(calendarDays('2026-12')[0],null)
 assert.equal(calendarDays('2026-12').at(-1),'2026-12-31')
})
test('IST punch times and reminder boundaries',()=>{
 assert.equal(istClock('2026-12-22T04:00:00Z'),'09:30')
 assert.equal(istClock('2026-12-22T11:00:00Z'),'16:30')
 assert.equal(reminderType('09:15',false,false,true,false),'in')
 assert.equal(reminderType('09:30',false,false,true,false),null)
 assert.equal(reminderType('16:15',true,false,true,false),'out')
 assert.equal(reminderType('16:15',true,false,false,false),null)
 assert.equal(reminderType('09:15',false,false,true,true),null)
 assert.equal(durationLabel(420),'7h 0m')
})
test('overview distinguishes raw late arrivals, approved exceptions and missed days',()=>{
 const base={is_working:true,on_leave:false,late_arrival:false,early_departure:false,check_in_time:null,request_status:null,duration_minutes:null}
 const rows=[{...base,status:'regularized',raw_status:'late_early',late_arrival:true,early_departure:true,check_in_time:'2026-12-22T04:30:00Z',duration_minutes:360,request_status:'approved'},{...base,status:'missed_in',raw_status:'missed_in'},{...base,status:'leave',on_leave:true},{...base,status:'holiday',is_working:false}]
 const s=summarizeDays(rows)
 assert.equal(s.expected,2);assert.equal(s.late,1);assert.equal(s.regularized,1);assert.equal(s.missed,1);assert.equal(s.leave,1);assert.equal(s.minutes,360)
 assert.equal(defaultCategory({raw_status:'missed_out',late_arrival:true}),'multiple_exceptions')
})
