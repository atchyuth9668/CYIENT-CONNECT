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
