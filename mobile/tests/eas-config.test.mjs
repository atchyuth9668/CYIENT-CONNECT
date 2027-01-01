import test from 'node:test'
import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
const require=createRequire(import.meta.url)
const configure=require('../app.config.js')
const config=require('../app.json').expo
const profiles=require('../eas.json')
test('Expo identity and signed pilot use the existing native package; OTA stays opt-in',()=>{
 const keys=['EXPO_PUBLIC_CYIENT_ANDROID_PILOT','EXPO_PUBLIC_CYIENT_EAS_UPDATES','EXPO_PUBLIC_EAS_PROJECT_ID','EXPO_PUBLIC_SUPABASE_URL','EXPO_PUBLIC_SUPABASE_ANON_KEY','EXPO_PUBLIC_API_URL']
 const previous=Object.fromEntries(keys.map(k=>[k,process.env[k]]))
 try {
  for(const k of keys)delete process.env[k]
  const defaultConfig=configure({config})
  assert.equal(defaultConfig.extra.eas.projectId,'ae07035d-8400-4a7e-a6a3-18b4dbe8a007')
  assert.equal(defaultConfig.updates.enabled,false)
  process.env.EXPO_PUBLIC_CYIENT_EAS_UPDATES='1'
  assert.equal(configure({config}).updates.enabled,false)
  process.env.EXPO_PUBLIC_CYIENT_ANDROID_PILOT='1'
  assert.throws(()=>configure({config}),/approved live pilot backend/)
  Object.assign(process.env, profiles.build['signed-pilot'].env)
  const pilot=configure({config})
  assert.equal(pilot.android.package,'com.cyientconnect.mobile.pilot')
  assert.equal(pilot.android.versionCode,config.android.versionCode)
  assert.equal(pilot.runtimeVersion,'cyient-pilot-'+config.version)
  assert.equal(pilot.updates.url,'https://u.expo.dev/'+defaultConfig.extra.eas.projectId)
  assert.equal(pilot.updates.requestHeaders['expo-channel-name'],profiles.build['signed-pilot'].channel)
  assert.equal(profiles.build['signed-pilot'].android.credentialsSource,'local')
  assert.equal(profiles.cli.appVersionSource,'local')
 } finally {for(const [k,v] of Object.entries(previous)){if(v===undefined)delete process.env[k];else process.env[k]=v}}
})

import {mkdtempSync,writeFileSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
test('Firebase native config must match the actual Android app identifier',()=>{
 const folder=mkdtempSync(join(tmpdir(),'cyient-fcm-'))
 const path=join(folder,'google-services.json')
 const saved={...process.env}
 try{
  delete process.env.EXPO_PUBLIC_CYIENT_EAS_UPDATES
  process.env.EXPO_PUBLIC_CYIENT_ANDROID_PILOT='1'
  process.env.GOOGLE_SERVICES_JSON=path
  writeFileSync(path,JSON.stringify({client:[{client_info:{android_client_info:{package_name:'com.cyientconnect.mobile'}}}]}))
  assert.throws(()=>configure({config}),/does not match/)
  const valid={project_info:{project_id:'cyient-connect',project_number:'893845951395'},client:[{client_info:{mobilesdk_app_id:'1:893845951395:android:784b3f75f05a4c03470016',android_client_info:{package_name:'com.cyientconnect.mobile.pilot'}},api_key:[{current_key:'synthetic-test-key'}]}]}
  writeFileSync(path,JSON.stringify({...valid,project_info:{...valid.project_info,project_id:'unrelated-project'}}))
  assert.throws(()=>configure({config}),/approved CYIENT Connect Firebase project/)
  writeFileSync(path,JSON.stringify(valid))
  assert.equal(configure({config}).android.googleServicesFile,path)
 }finally{for(const k of ['EXPO_PUBLIC_CYIENT_EAS_UPDATES','EXPO_PUBLIC_CYIENT_ANDROID_PILOT','GOOGLE_SERVICES_JSON']){if(saved[k]===undefined)delete process.env[k];else process.env[k]=saved[k]}rmSync(folder,{recursive:true,force:true})}
})
