import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import vm from 'node:vm'
import ts from 'typescript'
import React from 'react'
import {renderToStaticMarkup} from 'react-dom/server'
import {createRequire} from 'node:module'
import * as policy from '../src/lib/attendance-policy.ts'
import * as gps from '../src/lib/gps-settings.ts'
import * as checkIn from '../src/lib/trainer-check-in.ts'
import * as robotics from '../src/lib/robotics-sessions.ts'
import * as analytics from '../src/lib/student-analytics.ts'

const require=createRequire(import.meta.url)
const day='2026-12-22',month=day.slice(0,7)
const school={id:'s1',name:'Sample School',is_active:true,geofence_radius_meters:100,max_gps_accuracy_meters:100}
const trainer={role:'trainer',id:'t1',school_id:school.id,full_name:'Sample Trainer'}
const attendance={today:day,server_now:'2026-12-22T06:00:00Z',month_start:month+'-01',month_end:month+'-31',policy_start:'2026-12-01',rows:[],requests:[]}
const Link={default:({children,...props})=>React.createElement('a',props,children)}
const monthly={attendancePanel:'panel',attendanceField:'field',DayBadge:()=>null,TrainerCalendar:()=>React.createElement('h2',null,'Monthly attendance'),RegularizationList:()=>React.createElement('h2',null,'Regularization requests'),RequestForm:()=>null}
function render(path,states={},dependencies={},props={}){
  const source=fs.readFileSync(new URL('../'+path,import.meta.url),'utf8')
  const code=ts.transpileModule(source,{compilerOptions:{jsx:ts.JsxEmit.ReactJSX,module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText
  let index=0
  const exports={}
  const react={...React,useState(initial){const i=index++;return React.useState(Object.hasOwn(states,i)?()=>states[i]:initial)}}
  const modules={'react':react,'next/link':Link,'@/lib/attendance-policy':policy,'@/lib/trainer-check-in':checkIn,'@/lib/gps-settings':gps,'@/lib/robotics-sessions':robotics,'@/lib/student-analytics':analytics,'./attendance-monthly':monthly,...dependencies}
  vm.runInNewContext(code,{exports,require:id=>modules[id]??require(id)})
  return renderToStaticMarkup(React.createElement(exports.default,props))
}
const trainerStates={0:{school,day,record:null,history:[]},1:attendance,2:month,6:false,16:new Date('2026-12-22T06:00:00Z')}
const punchDeps={'@/actions/attendance':{},'@/actions/attendance-policy':{}}

test('trainer attendance default view has punch controls without static GPS or reminder notes',()=>{
  const html=render('src/components/trainer-check-in.tsx',trainerStates,punchDeps)
  assert.match(html,/My Attendance/)
  assert.match(html,/Sample School/)
  assert.match(html,/Clock in/)
  assert.match(html,/Enable browser reminders/)
  assert.match(html,/Monthly attendance/)
  assert.doesNotMatch(html,/School radius|GPS limit|7-hour scheduled span|Reminders are shown|Fresh GPS verification|Month-end deadline/)
})

test('trainer attendance still displays actionable GPS rejection details when needed',()=>{
  const notice=checkIn.failureNotice({success:false,code:'inaccurate_location',accuracyMeters:137,maxAccuracyMeters:100})
  const html=render('src/components/trainer-check-in.tsx',{...trainerStates,11:notice},punchDeps)
  assert.match(html,/GPS accuracy is too low/)
  assert.match(html,/Reported GPS accuracy/)
  assert.match(html,/137 m/)
  assert.match(html,/Maximum accepted: 100 m/)
  assert.match(html,/role="alert"/)
})

test('admin attendance omits the static shift subtitle but keeps attendance controls and expandable definitions',()=>{
  const html=render('src/components/admin-attendance-workspace.tsx',{1:attendance,3:month,10:false},{'@/actions/admin-attendance':{},'@/actions/attendance-policy':{},'./admin-trainer-attendance':{default:()=>null}})
  assert.match(html,/Trainer attendance/)
  assert.match(html,/Attendance register/)
  assert.match(html,/Regularization requests/)
  assert.match(html,/School calendar/)
  assert.match(html,/<details[^>]*><summary[^>]*>Attendance definitions/)
  assert.doesNotMatch(html,/Uniform shift|<details[^>]*\bopen(?:\s|=|>)/)
})

test('robotics sessions show role-appropriate controls without explanatory subtitle',()=>{
  for(const role of ['admin','trainer']){
    const html=render('src/app/dashboard/students/page.tsx',{0:[school],1:school.id,2:false},{'@/components/staff-context':{useStaff:()=>({...trainer,role})},'@/actions/management':{},'@/actions/robotics-sessions':{},'@/actions/admin-attendance':{}})
    assert.match(html,/Robotics sessions/)
    assert.match(html,/Session history/)
    assert.match(html,/Daily attendance history/)
    assert.doesNotMatch(html,/Completed sessions and student attendance/)
    if(role==='trainer'){assert.match(html,/Start session/);assert.doesNotMatch(html,/Session analytics/)}
    else{assert.match(html,/Session analytics/);assert.doesNotMatch(html,/Start session/)}
  }
})

test('resolution proof and first-login password requirements remain visible in their relevant forms',()=>{
  const password=render('src/components/first-password-change.tsx',{},{
    'next/navigation':{useRouter:()=>({})},'@/actions/account':{}
  },{name:'Sample Trainer',onSignOut:async()=>{}})
  assert.match(password,/Change temporary password/)
  assert.match(password,/At least 10 characters/)
  assert.match(password,/Confirm new password/)
  assert.doesNotMatch(password,/please set a new password to continue/)
  const issue=fs.readFileSync(new URL('../src/app/dashboard/issues/page.tsx',import.meta.url),'utf8')
  assert.match(issue,/Resolution proof/)
  assert.match(issue,/JPG, PNG, WebP, PDF · 1–5 files · Up to 5 MB each/)
  assert.match(issue,/disabled=\{busy\|\|proofFiles.length===0\}/)
})
