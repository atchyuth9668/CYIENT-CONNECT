import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import vm from 'node:vm'
import ts from 'typescript'
import React from 'react'
import {renderToStaticMarkup} from 'react-dom/server'
import {createRequire} from 'node:module'
import * as overview from '../src/lib/overview.ts'
import * as policy from '../src/lib/attendance-policy.ts'
import * as student from '../src/lib/student-analytics.ts'
import * as robotics from '../src/lib/robotics-sessions.ts'
import {overviewSheets} from '../src/lib/overview-export.ts'

const require=createRequire(import.meta.url)
const day='2026-12-22',range={from:'2026-12-01',to:day}
const id=(n)=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0')
const school={id:id(1),name:'Oakwood International',code:'OAK',is_active:true,deleted_at:null}
const second={id:id(2),name:'Green Valley School',code:'GRN',is_active:true,deleted_at:null}
const archived={id:id(3),name:'Former School',code:'OLD',is_active:false,deleted_at:'2026-12-15T00:00:00Z'}
const cls={id:id(11),school_id:school.id,name:'Class 7 A',is_active:true,deleted_at:null}
const cls2={id:id(12),school_id:second.id,name:'Class 8 B',is_active:true,deleted_at:null}
const trainer={id:id(21),school_id:school.id,full_name:'Sample Trainer One',is_active:true,deleted_at:null,role:'trainer'}
const trainer2={id:id(22),school_id:second.id,full_name:'Sample Trainer Two',is_active:true,deleted_at:null,role:'trainer'}
const session=(n,overrides={})=>({id:id(100+n),school_id:school.id,class_id:cls.id,trainer_id:trainer.id,class_name:cls.name,trainer_name:trainer.full_name,session_date:'2026-12-18',topic:'Arduino LED activity',duration_minutes:45,present_count:20,late_count:2,absent_count:3,created_at:'2026-12-18T08:00:00Z',...overrides})
const punch=(date,overrides={})=>({trainer_id:trainer.id,school_id:school.id,trainer_name:trainer.full_name,school_name:school.name,attendance_date:date,check_in_time:date+'T03:59:00Z',check_out_time:date+'T11:00:00Z',effective_in:date+'T03:59:00Z',effective_out:date+'T11:00:00Z',is_working:true,on_leave:false,late_arrival:false,early_departure:false,raw_status:'present',status:'present',duration_minutes:421,...overrides})
const issue=(n,overrides={})=>({id:id(200+n),school_id:school.id,trainer_id:trainer.id,category:'kits',status:'reported',created_at:'2026-12-16T08:00:00Z',deleted_at:null,...overrides})
const oldIssue=issue(3,{created_at:'2026-11-30T10:00:00Z',status:'approved'})
const first=issue(1),secondIssue=issue(2,{school_id:second.id,trainer_id:trainer2.id,status:'pending_admin_approval',category:'system_issues'})
const resolution={id:id(301),issue_report_id:oldIssue.id,created_at:'2026-12-01T10:00:00Z',issue:{school_id:school.id,trainer_id:trainer.id,created_at:oldIssue.created_at}}
const blank={range,schoolId:'',classId:'',trainerId:''}
function fixture(role='admin'){
 return {role,filter:{...blank},today:day,policyStart:'2026-12-01',schoolOptions:[school,second,archived],classOptions:[cls,cls2],trainerOptions:[trainer,trainer2],students:[...Array.from({length:25},(_,i)=>({id:id(400+i),school_id:school.id,class_id:cls.id,is_active:i!==0})),...Array.from({length:20},(_,i)=>({id:id(500+i),school_id:second.id,class_id:cls2.id,is_active:true})),{id:id(599),school_id:archived.id,class_id:null,is_active:true}],sessions:[session(1),session(2,{session_date:'2026-12-21',created_at:'2026-12-21T08:00:00Z',duration_minutes:60}),session(3,{school_id:second.id,class_id:cls2.id,trainer_id:trainer2.id,class_name:cls2.name,trainer_name:trainer2.full_name,session_date:'2026-12-20',created_at:'2026-12-20T08:00:00Z',present_count:15,late_count:1,absent_count:4,duration_minutes:90})],attendance:[punch('2026-12-18'),punch('2026-12-18',{school_id:second.id}),punch('2026-12-19',{check_in_time:null,check_out_time:null,effective_in:null,effective_out:null,raw_status:'absent',status:'absent'}),punch('2026-12-21',{raw_status:'missed_in',status:'regularized',check_in_time:null,late_arrival:false}),punch(day,{status:'awaiting',raw_status:'awaiting',check_in_time:null,check_out_time:null,effective_in:null,effective_out:null}),punch(day,{trainer_id:trainer2.id,school_id:second.id,late_arrival:true,status:'late',raw_status:'late'}),punch('2026-12-20',{is_working:false,status:'holiday',raw_status:'holiday',check_in_time:null,check_out_time:null,effective_in:null,effective_out:null})],issues:[first,secondIssue],backlog:[first,secondIssue],resolutions:[resolution],pendingLeave:1,pendingRegularization:2}
}
function compile(path,deps){
 const source=fs.readFileSync(new URL('../'+path,import.meta.url),'utf8')
 const code=ts.transpileModule(source,{compilerOptions:{jsx:ts.JsxEmit.ReactJSX,module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText
 const exports={}
 vm.runInNewContext(code,{exports,require:x=>deps[x]??require(x),URLSearchParams,Date,console})
 return exports
}
test('overview uses completed session marks, active/current directory counts and historical school activity',()=>{
 const data=overview.summarizeOverview(fixture())
 assert.equal(data.directory.schools,2)
 assert.equal(data.directory.registeredStudents,45)
 assert.equal(data.directory.students,44)
 assert.equal(data.directory.classes,2)
 assert.equal(data.learning.sessions,3)
 assert.equal(data.learning.minutes,195)
 assert.equal(data.learning.present,55)
 assert.equal(data.learning.late,5)
 assert.equal(data.learning.absent,10)
 assert.equal(data.learning.rate,60/70*100)
 assert.equal(data.trend.reduce((n,r)=>n+r.sessions,0),3)
 assert.equal(data.trainers.length,2)
 assert.equal(data.schools.length,2)
 assert.equal(data.schools.find(s=>s.id===school.id).students,24)
 assert.equal(data.classes.find(c=>c.id===cls.id).sessions,2)
})
test('trainer rate deduplicates transfers, excludes holidays and awaiting punches and honors regularization',()=>{
 const {attendance}=overview.summarizeOverview(fixture())
 assert.equal(attendance.eligible,4)
 assert.equal(attendance.rate,75)
 assert.equal(attendance.today.expected,2)
 assert.equal(attendance.today.clockedIn,1)
 assert.equal(attendance.today.notClockedIn,1)
 assert.equal(attendance.counts.find(s=>s.key==='present').value,1)
 assert.equal(attendance.counts.find(s=>s.key==='regularized').value,1)
 assert.equal(attendance.calendar.length,31)
})
test('issue backlog is current; resolution timing uses real historical resolution event',()=>{
 const {issues,trend,approvals}=overview.summarizeOverview(fixture())
 assert.equal(issues.reported,2)
 assert.equal(issues.open,2)
 assert.equal(issues.awaitingRepair,1)
 assert.equal(issues.awaitingReview,1)
 assert.equal(issues.resolved,1)
 assert.equal(issues.averageResolutionMinutes,1440)
 assert.equal(trend.find(t=>t.key==='2026-12-01').resolved,1)
 assert.equal(approvals.issues,1)
})
test('date presets use June–May academic year, cap future dates and handle no data without fabricated rates',()=>{
 assert.deepEqual(overview.overviewRange('academic',day),{from:'2026-06-01',to:day})
 assert.deepEqual(overview.overviewRange('today',day),{from:day,to:day})
 assert.throws(()=>overview.overviewRange('custom',day,{from:day,to:'2026-12-23'}))
 const empty=overview.summarizeOverview({...fixture(),sessions:[],attendance:[],issues:[],backlog:[],resolutions:[]})
 assert.equal(empty.learning.rate,null)
 assert.equal(empty.attendance.rate,null)
 assert.equal(empty.issues.averageResolutionMinutes,null)
})
test('exports retain scoped aggregates and omit learning and staff information for providers',()=>{
 const provider=overview.summarizeOverview({...fixture('service_provider'),classOptions:[],trainerOptions:[],students:[],sessions:[],attendance:[]})
 const sheets=overviewSheets(provider)
 assert.deepEqual(sheets.map(s=>s.title),['Overview','Issue trend','Issue backlog','Schools'])
 assert.ok(!sheets[0].rows.some(r=>/Trainer|Student|Class/.test(r[0])))
 assert.ok(overviewSheets(overview.summarizeOverview(fixture())).some(s=>s.title==='Learning trend'))
})
function render(role,full=false){
 const raw=fixture(role)
 if(role==='service_provider')Object.assign(raw,{schoolOptions:[school,second],classOptions:[],trainerOptions:[],students:[],sessions:[],attendance:[]})
 if(role==='trainer')Object.assign(raw,{filter:{...blank,schoolId:school.id,trainerId:trainer.id},schoolOptions:[school],classOptions:[cls],trainerOptions:[],students:raw.students.filter(s=>s.school_id===school.id),sessions:raw.sessions.filter(s=>s.trainer_id===trainer.id),attendance:raw.attendance.filter(s=>s.trainer_id===trainer.id),issues:[first],backlog:[first]})
 const data=overview.summarizeOverview(raw)
 const profile={...trainer,role}
 const key=role+':'+profile.id+':'+new URLSearchParams({from:range.from,to:range.to,school:'',class:'',trainer:''}).toString()
 let idx=0
 const react={...React,useState(initial){const i=idx++;return React.useState(full&&i===5?()=>({key,data}):full&&i===6?false:initial)}}
 const mod=compile('src/components/overview-dashboard.tsx',{'react':react,'@/components/staff-context':{useStaff:()=>profile},'next/link':{default:({children,...props})=>React.createElement('a',props,children)},'@/lib/overview':overview,'@/lib/student-analytics':{...student,istToday:()=>day},'@/lib/attendance-policy':policy,'@/lib/overview-export':{exportOverview:()=>{}}})
 return renderToStaticMarkup(React.createElement(full?mod.default:mod.OverviewContent,full?{}:{data}))
}
test('each role renders relevant dashboard charts and functional drill-down URLs',()=>{
 const admin=render('admin',true)
 for(const s of ['Overview','Total students','Total classes','Robotics session trend','Student participation','Class-wise participation','Teaching hours by trainer','School performance','Pending approvals','Issue reporting','Excel','PDF'])assert.ok(admin.includes(s),s)
 assert.match(admin,/\/dashboard\/students\?[^"]*from=2026-12-01/)
 assert.match(admin,/\/dashboard\/roster\/analytics\?school=/)
 assert.match(admin,/\/dashboard\/issues\?[^"]*resolvedFrom=/)
 const personal=render('trainer',true)
 assert.match(personal,/My attendance · Dec 2026/i)
 assert.doesNotMatch(personal,/School performance|Active trainers|Teaching hours by trainer/)
 assert.match(personal,/Sessions conducted/)
 const provider=render('service_provider',true)
 assert.match(provider,/Average resolution time/)
 assert.match(provider,/School support register/)
 assert.doesNotMatch(provider,/Total students|Trainer attendance breakdown|Robotics session trend|Pending approvals/)
 if(process.env.OVERVIEW_PREVIEW_DIR){
  fs.mkdirSync(process.env.OVERVIEW_PREVIEW_DIR,{recursive:true})
  for(const [role,html] of [['admin',admin],['trainer',personal],['provider',provider]])fs.writeFileSync(process.env.OVERVIEW_PREVIEW_DIR+'/'+role+'.html',html)
 }
})

test('server rejects cross-school trainer filters, and provider queries never load student or trainer tables',async()=>{
 const calls=[]
 const tables={schools:[school,second,archived],classes:[cls,cls2],staff_profiles:[trainer,trainer2],students:[],robotics_sessions:[],issue_reports:[],issue_approval_history:[],leave_requests:[],attendance_regularizations:[]}
 function client(){
  return {from(table){
   calls.push(['from',table]);let rows=[...(tables[table]||[])];let head=false
   const chain={select(_cols,options){head=!!options?.head;return chain},eq(field,value){calls.push(['eq',table,field,value]);rows=rows.filter(r=>r[field]===value);return chain},is(field,value){rows=rows.filter(r=>(r[field]??null)===value);return chain},in(field,values){rows=rows.filter(r=>values.includes(r[field]));return chain},gte(){return chain},lte(){return chain},lt(){return chain},order(){return chain},range(from,to){rows=rows.slice(from,to+1);return chain},then(resolve){resolve({data:head?null:rows,count:rows.length,error:null})}};return chain
  },rpc(name){calls.push(['rpc',name]);return Promise.resolve({data:{rows:[],policy_start:'2026-12-01'},error:null})}}
 }
 let profile={...trainer,role:'service_provider'}
 const mod=compile('src/actions/overview.ts',{'server-only':{},'@/lib/server-supabase':{getAuthenticatedStaff:async()=>({profile,supabase:client()})},'@/lib/student-analytics':{...student,istToday:()=>day},'@/lib/robotics-sessions':robotics,'@/lib/overview':overview})
 const data=await mod.getOverviewData(blank)
 assert.equal(data.directory.schools,2)
 assert.ok(!calls.some(c=>['students','classes','staff_profiles','robotics_sessions','leave_requests','attendance_regularizations','attendance_month'].includes(c[1])))
 await assert.rejects(()=>mod.getOverviewData({...blank,classId:cls.id}),/Invalid provider filters/)
 profile={...trainer,role:'trainer'}
 await assert.rejects(()=>mod.getOverviewData({...blank,schoolId:second.id}),/Not authorized/)
 calls.length=0
 await mod.getOverviewData(blank)
 assert.ok(calls.some(c=>c[0]==='eq'&&c[1]==='robotics_sessions'&&c[2]==='trainer_id'&&c[3]===trainer.id))
 assert.ok(calls.some(c=>c[0]==='eq'&&c[1]==='robotics_sessions'&&c[2]==='school_id'&&c[3]===school.id))
})
