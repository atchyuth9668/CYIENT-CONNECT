import test from 'node:test'
import assert from 'node:assert/strict'
import {attendanceRate,summarize,scopeReport,monthRange,academicRange,academicYearFor,istToday,validRange} from '../src/lib/student-analytics.ts'
const student=(student_id,class_id,extra={})=>({student_id,class_id,name:student_id,roll_number:null,current_roster:true,active:true,present:0,late:0,absent:0,last_attended:null,...extra})
const rows=[
 student('a','c1',{present:3,late:1,absent:1,current_roster:false,active:false}),
 student('a','c2',{present:2}),
 student('b','c1',{absent:2}),
 student('c','c1'),
 student('d','c2',{current_roster:false,active:false,present:1}),
 student('e','c2',{active:false}),
]
test('count present and late as attended; no records are not absences',()=>{
 assert.equal(attendanceRate({present:3,late:1,absent:1}),80)
 assert.equal(attendanceRate({present:0,late:0,absent:0}),null)
 const t=summarize(rows)
 assert.equal(t.registered,4)
 assert.equal(t.active,3)
 assert.equal(t.attended,2)
 assert.equal(t.recorded,3)
 assert.equal(t.activeWithoutRecords,1)
 assert.deepEqual([t.present,t.late,t.absent],[6,1,3])
 assert.equal(t.rate,70)
})
test('class scope preserves historical class attendance and leaves unmarked months blank',()=>{
 const report={school:{id:'school',name:'School',code:'S',active:true},classes:[
  {id:'c1',name:'Class 1',active:true,recorded_days:5},
  {id:'c2',name:'Class 2',active:true,recorded_days:2},
 ],students:rows,monthly:[{class_id:'c1',month:'2026-11',present:3,late:1,absent:3},{class_id:'c2',month:'2026-11',present:3,late:0,absent:0}]}
 const all=scopeReport(report,'',{from:'2026-11-01',to:'2027-01-31'})
 assert.equal(all.recordedClassDays,7)
 assert.equal(all.months.length,3)
 assert.equal(all.months[0].rate,70)
 assert.equal(all.months[1].rate,null)
 assert.equal(all.totals.attended,2)
 const class1=scopeReport(report,'c1',{from:'2026-11-01',to:'2027-01-31'})
 assert.equal(class1.students.length,3)
 assert.equal(class1.totals.registered,2)
 assert.equal(class1.totals.attended,1)
 assert.equal(class1.classes.length,1)
 assert.equal(class1.recordedClassDays,5)
})
test('India date, leap months, June to May academic year, and custom date validation',()=>{
 assert.equal(istToday(new Date('2026-12-21T19:00:00Z')),'2026-12-22')
 assert.deepEqual(monthRange('2028-02'),{from:'2028-02-01',to:'2028-02-29'})
 assert.equal(academicYearFor('2027-05-31'),2026)
 assert.equal(academicYearFor('2027-06-01'),2027)
 assert.deepEqual(academicRange(2026),{from:'2026-06-01',to:'2027-05-31'})
 assert.equal(validRange(academicRange(2026)),true)
 for(const range of [{from:'2026-02-30',to:'2026-03-01'},{from:'2026-03-02',to:'2026-03-01'},{from:'2026-01-01',to:'2028-01-01'}])assert.equal(validRange(range),false)
})
