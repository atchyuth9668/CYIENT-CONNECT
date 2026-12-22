import test from 'node:test'
import assert from 'node:assert/strict'
import {completeMarks,validSessionInput,scopeSessionReport,hours,formatSessionStart} from '../src/lib/robotics-sessions.ts'
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0')
test('marking must be explicit for every roster student, with no implicit absent or present',()=>{
 const roster=[{student_id:id(1),student_name:'A',roll_number:null},{student_id:id(2),student_name:'B',roll_number:null}]
 assert.equal(completeMarks(roster,{}),false)
 assert.equal(completeMarks(roster,{[id(1)]:'present'}),false)
 assert.equal(completeMarks(roster,{[id(1)]:'late',[id(2)]:'absent'}),true)
 assert.equal(completeMarks([],{}),false)
})
test('session date and positive whole-minute duration, topic, full unique marks are required',()=>{
 const input={id:id(10),schoolId:id(11),classId:id(12),date:'2026-12-21',duration:45,topic:'Circuit activity',remarks:'',marks:[{student_id:id(1),status:'present'}],editing:false,expectedUpdatedAt:null}
 assert.equal(validSessionInput(input,'2026-12-22'),true)
 for(const invalid of [{duration:0},{duration:1.5},{duration:1441},{date:'2026-12-23'},{date:'2026-02-30'},{topic:'  '},{marks:[]},{marks:[...input.marks,...input.marks]},{marks:[{student_id:id(1),status:'unknown'}]},{editing:true}]){
   assert.equal(validSessionInput({...input,...invalid},'2026-12-22'),false,JSON.stringify(invalid))
 }
})
test('same-day sessions count separately; hours count once per session, not once per student',()=>{
 const make=(class_id,student_id,extra)=>({class_id,student_id,name:student_id,roll_number:null,current_roster:true,active:true,present:0,late:0,absent:0,attended_minutes:0,offered_minutes:0,last_attended:null,...extra})
 const session=(id,class_id,extra)=>({id,class_id,class_name:class_id,trainer_id:'t1',trainer_name:'Trainer',session_date:'2026-12-21',duration_minutes:45,present_count:1,absent_count:0,late_count:0,...extra})
 const report={school:{id:'s',name:'S',code:'S',active:true},
 classes:[{id:'a',name:'A',active:true},{id:'b',name:'B',active:true}],
 students:[
  make('a','x',{present:1,absent:1,attended_minutes:45,offered_minutes:75,current_roster:false,active:false}),
  make('a','y',{late:1,attended_minutes:30,offered_minutes:30}),
  make('b','x',{present:1,attended_minutes:60,offered_minutes:60}),
  make('b','z',{}),
 ],
 sessions:[session('1','a',{}),session('2','a',{duration_minutes:30,present_count:0,late_count:1,absent_count:1}),session('3','b',{duration_minutes:60})],
 trainers:[{trainer_id:'t1',class_id:null,whole_school:true,name:'Trainer',sessions:3,teaching_minutes:135,classes_covered:2,students_reached:2},{trainer_id:'t1',class_id:'a',whole_school:false,name:'Trainer',sessions:2,teaching_minutes:75,classes_covered:1,students_reached:2}]}
 const range={from:'2026-12-01',to:'2027-01-31'}
 const all=scopeSessionReport(report,'',range)
 assert.equal(all.sessions.length,3);assert.equal(all.teachingMinutes,135);assert.equal(hours(all.teachingMinutes),'2.25')
 assert.equal(all.totals.attended,2);assert.equal(all.totals.registered,3);assert.equal(all.totals.activeWithoutRecords,1)
 assert.equal(all.totals.rate,75);assert.equal(all.months[0].sessions,3);assert.equal(all.months[1].rate,null)
 assert.equal(all.trainers.length,1);assert.equal(all.trainers[0].students_reached,2)
 const a=scopeSessionReport(report,'a',range)
 assert.equal(a.sessions.length,2);assert.equal(a.teachingMinutes,75)
 assert.equal(a.students.find(s=>s.student_id==='y').absent,0)
 assert.equal(a.students.find(s=>s.student_id==='y').offered_minutes,30)
 assert.equal(a.trainers[0].sessions,2);assert.equal(a.classes[0].sessions,2)
 assert.equal(a.classes[0].teachingMinutes,75)
})

test('session start time is displayed in IST; legacy sessions never receive an invented time',()=>{
 assert.match(formatSessionStart('2026-12-22T04:30:00.000Z'),/10:00:00\s*am/i)
 assert.match(formatSessionStart('2026-12-21T19:00:00.000Z'),/12:30:00\s*am/i)
 assert.equal(formatSessionStart(null),'Not recorded')
 assert.equal(formatSessionStart('invalid'),'Not recorded')
})
