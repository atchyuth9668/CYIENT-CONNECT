// Bounded, synthetic hosted acceptance only. Never target production.
import {createClient} from '@supabase/supabase-js'
import {randomUUID,randomBytes,createHmac,createHash} from 'node:crypto'
import assert from 'node:assert/strict'
import {performance} from 'node:perf_hooks'
const URL='https://sgbkrpwmzandxtpjpudm.supabase.co'
const SECRET=process.env.CYIENT_STAGING_QA_SECRET
const PUBLIC=process.env.CYIENT_STAGING_QA_PUBLIC
const confirmation=process.env.CYIENT_STAGING_QA_CONFIRM
if(confirmation!=='SYNTHETIC-STAGING-ONLY'||!SECRET?.startsWith('sb_secret_')||!PUBLIC?.startsWith('sb_publishable_'))throw Error('Staging-only credentials and confirmation required')
const options={auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false},global:{fetch:(u,o)=>{if(new globalThis.URL(typeof u==='string'||u instanceof globalThis.URL?u:u.url).origin!==URL)throw Error('Remote target rejected');return fetch(u,{...o,redirect:'error',signal:AbortSignal.timeout(20000)})}}}
const service=createClient(URL,SECRET,options)
const client=()=>createClient(URL,PUBLIC,options)
const run=randomUUID(), users=[], staff=[], assignments=[], objects=[], testStudents=[]
let stage='preflight'
const digest=b=>createHash('sha256').update(b).digest('hex')
function ok(r,label){if(r.error)throw Error(label+' failed ('+(r.error.code||r.error.status||'request')+')');return r.data}
async function count(c,table,school){let q=c.from(table).select('id',{count:'exact'}).limit(1);if(school)q=q.eq('school_id',school);const r=await q;if(r.error)throw Error('count '+table+' failed ('+(r.error.code||r.status||'request')+')');assert.ok(Number.isSafeInteger(r.count));return r.count}
function totp(secret){let bytes=[],v=0,bits=0;for(const ch of secret.toUpperCase().replace(/=+$/,'')){const n='ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'.indexOf(ch);assert.ok(n>=0);v=(v<<5)|n;bits+=5;if(bits>=8){bits-=8;bytes.push((v>>>bits)&255)}}const counter=Buffer.alloc(8);counter.writeBigUInt64BE(BigInt(Math.floor(Date.now()/30000)));const h=createHmac('sha1',Buffer.from(bytes)).update(counter).digest(),off=h[19]&15;return String((h.readUInt32BE(off)&0x7fffffff)%1000000).padStart(6,'0')}
async function account(role,school){
 const email='cyient-qa-'+run+'-'+users.length+'@example.test',password='Qa!'+randomBytes(24).toString('base64url')+'9z'
 const {user}=ok(await service.auth.admin.createUser({email,password,email_confirm:true,app_metadata:{cyient_must_change_password:false}}),'temporary auth creation')
 users.push(user.id)
 const id=randomUUID();staff.push(id)
 ok(await service.from('staff_profiles').insert({id,user_id:user.id,school_id:school,role,full_name:'Synthetic QA account',email,is_active:true}),'temporary role creation')
 const c=client();ok(await c.auth.signInWithPassword({email,password}),'real password login')
 return {c,id,email,password}
}
async function main(){
 const existing=ok(await service.auth.admin.listUsers({page:1,perPage:10}),'staging auth inventory')
 assert.equal(existing.users.length,0,'staging must not contain non-QA auth users')
 const schools=ok(await service.from('schools').select('id').order('id').limit(2),'synthetic schools')
 assert.equal(schools.length,2)
 const [a,b]=schools.map(s=>s.id)
 const expected=await count(service,'students'),ca=await count(service,'students',a),cb=await count(service,'students',b)
 assert.equal(expected,5000);assert.ok(ca>0&&cb>0)
 stage='real-role-logins'
 const trainerA=await account('trainer',a),trainerB=await account('trainer',b),provider=await account('service_provider',null),admin=await account('admin',null)
 stage='provider-scope'; const providerLink=randomUUID();assignments.push(providerLink)
 ok(await service.from('service_provider_assignments').insert({id:providerLink,service_provider_id:provider.id,school_id:a}),'temporary provider scope')
 const anonymous=client()
 stage='anonymous-isolation'; const ar=await anonymous.from('students').select('id',{head:true,count:'exact'});assert.ok(ar.error? [401,403].includes(ar.status)||ar.error.code==='42501':ar.count===0)
 stage='trainer-a-isolation'; assert.equal(await count(trainerA.c,'students'),ca)
 assert.equal(await count(trainerA.c,'students',b),0)
 stage='trainer-b-isolation'; assert.equal(await count(trainerB.c,'students'),cb)
 assert.equal(await count(trainerB.c,'students',a),0)
 stage='provider-isolation'; assert.equal(await count(provider.c,'students'),0)
 stage='admin-isolation'; assert.equal(await count(admin.c,'students'),expected)
 stage='negative-write'
 const classes=ok(await service.from('classes').select('id').eq('school_id',b).limit(1),'synthetic class')
 assert.equal(classes.length,1)
 const studentId=randomUUID();testStudents.push(studentId)
 const forbidden=await trainerA.c.from('students').insert({id:studentId,school_id:b,class_id:classes[0].id,full_name:'Synthetic denied-write probe',roll_number:'QA-'+run})
 assert.ok(forbidden.error,'cross-school insert unexpectedly permitted')
 stage='actual-mfa'
 const factor=ok(await admin.c.auth.mfa.enroll({factorType:'totp',friendlyName:'Synthetic QA'}),'MFA enrollment')
 const challenge=ok(await admin.c.auth.mfa.challenge({factorId:factor.id}),'MFA challenge')
 ok(await admin.c.auth.mfa.verify({factorId:factor.id,challengeId:challenge.id,code:totp(factor.totp.secret)}),'MFA verification')
 const aal2=ok(await admin.c.auth.mfa.getAuthenticatorAssuranceLevel(),'MFA assurance')
 assert.equal(aal2.currentLevel,'aal2')
 assert.equal(await count(admin.c,'students'),expected)
 const lower=client();ok(await lower.auth.signInWithPassword({email:admin.email,password:admin.password}),'second administrator login')
 assert.equal(ok(await lower.auth.mfa.getAuthenticatorAssuranceLevel(),'pre-MFA assurance').currentLevel,'aal1')
 assert.equal(await count(lower,'students'),0)
 stage='private-storage'
 const key=trainerA.id+'/'+run+'/proof.png';objects.push(key)
 const data=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+XWk0AAAAASUVORK5CYII=','base64')
 const bucket='attendance-proof'
 ok(await trainerA.c.storage.from(bucket).upload(key,data,{contentType:'image/png',upsert:false}),'private proof upload')
 const original=Buffer.from(await ok(await trainerA.c.storage.from(bucket).download(key),'private proof download').arrayBuffer())
 assert.equal(digest(original),digest(data))
 assert.ok((await trainerB.c.storage.from(bucket).download(key)).error,'cross-trainer private file exposed')
 assert.ok((await anonymous.storage.from(bucket).download(key)).error,'anonymous private file exposed')
 ok(await service.storage.from(bucket).remove([key]),'remove synthetic proof for recovery rehearsal')
 ok(await trainerA.c.storage.from(bucket).upload(key,original,{contentType:'image/png',upsert:false}),'synthetic proof recovery')
 const restored=Buffer.from(await ok(await trainerA.c.storage.from(bucket).download(key),'restored proof download').arrayBuffer())
 assert.equal(digest(restored),digest(original))
 stage='bounded-concurrency'
 const sa=await count(service,'robotics_sessions',a),sb=await count(service,'robotics_sessions',b),st=await count(service,'robotics_sessions')
 const cases=[
  ['trainer A students',()=>count(trainerA.c,'students'),ca],
  ['trainer B students',()=>count(trainerB.c,'students'),cb],
  ['provider student deny',()=>count(provider.c,'students'),0],
  ['admin MFA students',()=>count(admin.c,'students'),expected],
  ['admin pre-MFA deny',()=>count(lower,'students'),0],
  ['trainer A cross-school deny',()=>count(trainerA.c,'students',b),0],
  ['trainer B cross-school deny',()=>count(trainerB.c,'students',a),0],
  ['trainer A sessions',()=>count(trainerA.c,'robotics_sessions'),sa],
  ['trainer B sessions',()=>count(trainerB.c,'robotics_sessions'),sb],
  ['admin MFA sessions',()=>count(admin.c,'robotics_sessions'),st],
  ['provider sessions deny',()=>count(provider.c,'robotics_sessions'),0],
  ['admin pre-MFA sessions deny',()=>count(lower,'robotics_sessions'),0],
  ['owner private proof',async()=>digest(Buffer.from(await ok(await trainerA.c.storage.from(bucket).download(key),'load proof download').arrayBuffer())),digest(data)],
  ['cross-school private proof deny',async()=>Boolean((await trainerB.c.storage.from(bucket).download(key)).error),true],
  ['anonymous private proof deny',async()=>Boolean((await anonymous.storage.from(bucket).download(key)).error),true],
 ]
 const reports=[]
 let index=0
 for(const concurrency of [8,16,24]){
  const timings=[]
  for(let round=0;round<4;round++){
   const batch=Array.from({length:concurrency},()=>cases[index++%cases.length])
   // Await every in-flight request even on assertion failure, before synthetic cleanup.
   const results=await Promise.allSettled(batch.map(async([label,operation,expected])=>{
    const start=performance.now()
    assert.equal(await operation(),expected,label)
    timings.push(performance.now()-start)
   }))
   if(results.some(result=>result.status==='rejected'))throw Error('Bounded mixed workload failed')
  }
  timings.sort((x,y)=>x-y)
  const report={concurrency,requests:timings.length,p50Ms:Math.round(timings[Math.ceil(timings.length*.5)-1]),p95Ms:Math.round(timings[Math.ceil(timings.length*.95)-1]),maxMs:Math.round(timings.at(-1))}
  reports.push(report);console.log(JSON.stringify(report))
 }
 console.log(JSON.stringify({roleIsolation:true,realPasswordLogins:5,mfaAal1Denied:true,mfaAal2Allowed:true,crossSchoolWriteDenied:true,privateProofRestore:true,requests:reports.reduce((n,r)=>n+r.requests,0),workload:'synthetic read and storage',levels:reports}))

}
let passed=false
try{await main();passed=true}catch(e){console.error('Hosted QA failed at '+stage+'; '+(e instanceof assert.AssertionError?'assertion mismatch':/^[a-zA-Z -]+ failed \([a-zA-Z0-9_]+\)$/.test(String(e?.message))?e.message:'request failed'));process.exitCode=1}
finally{
 let clean=true
 async function cleanup(operation){try{ok(await operation(),'cleanup')}catch{clean=false}}
 if(objects.length)await cleanup(()=>service.storage.from('attendance-proof').remove(objects))
 for(const id of testStudents)await cleanup(()=>service.from('students').delete().eq('id',id))
 for(const id of assignments)await cleanup(()=>service.from('service_provider_assignments').delete().eq('id',id))
 for(const id of staff)await cleanup(()=>service.from('trainer_assignments').delete().eq('trainer_id',id))
 for(const id of staff)await cleanup(()=>service.from('staff_profiles').delete().eq('id',id))
 for(const id of users)await cleanup(()=>service.auth.admin.deleteUser(id))
 console.log(JSON.stringify({acceptancePassed:passed,temporaryAccountsCreated:users.length,cleanupPassed:clean}))
 if(!clean)process.exitCode=1
}
