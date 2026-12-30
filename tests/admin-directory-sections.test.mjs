import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import vm from 'node:vm'
import ts from 'typescript'
import React from 'react'
import {renderToStaticMarkup} from 'react-dom/server'
import {createRequire} from 'node:module'
import {eligibleReplacementSchools} from '../src/lib/trainer-history.ts'

const require=createRequire(import.meta.url)
const source=fs.readFileSync(new URL('../src/components/admin-directory.tsx',import.meta.url),'utf8')
const code=ts.transpileModule(source,{compilerOptions:{jsx:ts.JsxEmit.ReactJSX,module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText
const school={id:'s1',name:'Current School',code:'CS',city:'Vizag',is_active:true,geofence_radius_meters:100}
const trainer={id:'t1',school_id:'s1',full_name:'Current Trainer',email:'trainer@example.com',role:'trainer',is_active:true,user_id:'u1'}
const directory={schools:[school],staff:[trainer],deletedSchools:[{id:'s2',name:'Former School',code:'FS'}],deletedStaff:[{id:'t2',full_name:'Former Trainer',email:'former@example.com'}]}

function render(section,{role='admin',addSchool=false,targetId}={}){
  const exports={}
  let openForm=addSchool
  const fakeReact={...React,useState(initial){
    if(initial && typeof initial==='object'&&'deletedSchools' in initial)return React.useState(directory)
    if(openForm&&initial===false){openForm=false;return React.useState(true)}
    return React.useState(initial)
  }}
  const dependencies={
    'react':fakeReact,
    'next/link':{default:({children,...props})=>React.createElement('a',props,children)},
    '@/components/staff-context':{useStaff:()=>({role})},
    '@/lib/gps-settings':{DEFAULT_GPS_ACCURACY_METERS:100,MIN_GPS_ACCURACY_METERS:10,MAX_GPS_ACCURACY_METERS:300},
    '@/components/replace-trainer-dialog':{ReplaceTrainerDialog:()=>null},
    '@/components/temporary-credential':{TemporaryCredential:()=>null},
    '@/lib/trainer-history':{eligibleReplacementSchools},
    '@/actions/management':{},
  }
  vm.runInNewContext(code,{exports,require:id=>dependencies[id]??require(id)})
  return renderToStaticMarkup(React.createElement(exports.AdminDirectory,{section,targetId}))
}

test('schools section shows school actions and school archives only',()=>{
  const html=render('schools')
  for(const text of ['Add school','School directory','Current School','Archived schools'])assert.ok(html.includes(text),text)
  for(const text of ['Replace trainer','Trainer directory','Current Trainer','Archived trainers','Former Trainer'])assert.ok(!html.includes(text),text)
})

test('trainers section shows replacement, trainer records and trainer archives only',()=>{
  const html=render('trainers')
  for(const text of ['Replace trainer','Trainer directory','Current Trainer','Current School','Archived trainers'])assert.ok(html.includes(text),text)
  for(const text of ['Add school','School directory','Delete school','Archived schools','Former School','Add trainer'])assert.ok(!html.includes(text),text)
})

test('management actions are available only inside selected records',()=>{
 const schools=render('schools',{targetId:'s1'});assert.match(schools,/Edit school/);assert.match(schools,/Archive school/);assert.match(schools,/Replace trainer/);assert.doesNotMatch(schools,/School directory/)
 const trainers=render('trainers',{targetId:'t1'});assert.match(trainers,/Edit trainer/);assert.match(trainers,/Archive trainer/);assert.match(trainers,/Reset login/);assert.doesNotMatch(trainers,/Trainer directory/)
 assert.doesNotMatch(render('schools'),/Archive school|Edit school/);assert.doesNotMatch(render('trainers'),/Archive trainer|Edit trainer/)
})

test('creating a school still includes all initial trainer login fields',()=>{
  const html=render('schools',{addSchool:true})
  for(const text of ['Trainer name','Trainer mobile number','Trainer login email','Create school &amp; trainer'])assert.ok(html.includes(text),text)
})

test('both sections remain administrator-only',()=>{
  for(const section of ['schools','trainers']){
    const html=render(section,{role:'trainer'})
    assert.match(html,/Administrator access required/)
    assert.doesNotMatch(html,/Current School|Current Trainer/)
  }
})
