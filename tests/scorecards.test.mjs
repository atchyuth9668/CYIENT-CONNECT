import test from 'node:test'
import assert from 'node:assert/strict'
import {makeScorecards} from '../src/lib/scorecard.ts'
test('trainer scorecards separate unique reach, marks, teaching time and duty attendance',()=>{
 const report={trainers:[{trainer_id:'T',name:'Trainer',whole_school:true,sessions:2,teaching_minutes:90,classes_covered:1,students_reached:15},{trainer_id:'T',name:'Trainer',whole_school:false,sessions:2,teaching_minutes:90,classes_covered:1,students_reached:15}],sessions:[{id:'one',trainer_id:'T',trainer_name:'Trainer',duration_minutes:45,present_count:12,late_count:3,absent_count:1},{id:'two',trainer_id:'T',trainer_name:'Trainer',duration_minutes:45,present_count:14,late_count:1,absent_count:1}]}
 const day={trainer_id:'T',trainer_name:'Trainer',is_working:true,on_leave:false,late_arrival:false,status:'regularized',duration_minutes:420}
 const [former,active]=makeScorecards(report,[day,{...day,status:'upcoming',duration_minutes:null}],[{evidence_session_id:'one'}],[{id:'X',name:'Z Trainer'}])
 assert.equal(former.studentsReached,15);assert.equal(former.presentMarks,26);assert.equal(former.lateMarks,4);assert.equal(former.sessions,2);assert.equal(former.teachingMinutes,90);assert.equal(former.workMinutes,420);assert.equal(former.expectedDays,1);assert.equal(former.regularizedDays,1);assert.equal(former.curriculumCompleted,1);assert.equal(active.sessions,0)
})
