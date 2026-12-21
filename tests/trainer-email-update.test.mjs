import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import vm from 'node:vm'
import {stripTypeScriptTypes} from 'node:module'

const source=fs.readFileSync(new URL('../supabase/functions/trainer-accounts/index.ts',import.meta.url),'utf8').replace(/^import .*\n/m,'')
const code=stripTypeScriptTypes(source,{mode:'strip'})
const id='10000000-0000-0000-0000-000000000001', userId='00000000-0000-0000-0000-000000000001', school='20000000-0000-0000-0000-000000000001'
const oldEmail='old@example.test',newEmail='new@example.test'
const body={action:'update_trainer',profileId:id,trainer:{full_name:'Updated Trainer',email:' New@Example.Test ',phone:'9876543210',school_id:school,is_active:true}}

function setup({role='admin',targetRole='trainer',profileEmail=oldEmail,authEmail=oldEmail,linked=true,duplicateProfile=false,duplicateAuth=false,writeFailure=false,schoolMissing=false,ready=true}={}){
 let handler,current={id,user_id:linked?userId:null,role:targetRole,email:profileEmail,full_name:'Trainer',updated_at:'2026-12-21T01:00:00Z'},identity={id:userId,email:authEmail,app_metadata:{cyient_must_change_password:true},user_metadata:{full_name:'Trainer'},password:'unchanged'},callerId='admin-user'
 const calls=[]
 const caller={
  auth:{getUser:async()=>({data:{user:{id:callerId,app_metadata:{}}}})},rpc:async()=>({data:ready}),
  from(table){
   const filters={};let op='select',fields
   const chain={
    select(){return chain},eq(k,v){filters[k]=v;return chain},is(k,v){filters[k]=v;return chain},ilike(k,v){filters[k]=v;return chain},
    update(value){op='update';fields=value;return chain},
    async maybeSingle(){
     if(table==='schools')return {data:schoolMissing?null:{id:school}}
     if(filters.user_id===callerId)return {data:{id:'actor',role,user_id:callerId,is_active:true}}
     if(filters.id!==current.id||filters.role!==current.role)return {data:null}
     if(op==='update'){
      calls.push({kind:'profileUpdate',fields,filters:{...filters}})
      if(writeFailure)return {error:{message:'Profile write failed'}}
      assert.equal(filters.user_id,current.user_id)
      assert.equal(filters.updated_at,current.updated_at)
      current={...current,...fields,updated_at:'next'}
     }
     return {data:{...current}}
    },
    then(resolve){return resolve({data:duplicateProfile?[{id:'another',email:newEmail}]:[]})}
   }
   return chain
  }
 }
 const admin={auth:{admin:{
  getUserById:async(id)=>{assert.equal(id,userId);return {data:{user:{...identity}}}},
  updateUserById:async(id,attrs)=>{
   calls.push({kind:'authUpdate',id,attrs})
   if(duplicateAuth)return {error:{code:'email_exists',message:'Email already registered'}}
   identity={...identity,...attrs};return {data:{user:{...identity}}}
  },
  createUser:async()=>{throw Error('Must not create another Auth account')},
  deleteUser:async()=>{throw Error('Must not delete an Auth account')}
 }}}
 vm.runInNewContext(code,{Deno:{env:{get:k=>k},serve:fn=>{handler=fn}},Response,Request,TextEncoder,Uint8Array,createClient:(_url,key)=>key==='SUPABASE_SERVICE_ROLE_KEY'?admin:caller})
 return {calls,get current(){return current},get identity(){return identity},invoke:async(data=body)=>{const res=await handler(new Request('https://example.test',{method:'POST',headers:{Authorization:'Bearer test-session'},body:JSON.stringify(data)}));return {status:res.status,data:await res.json()}}}
}
test('editing linked trainer changes the existing email and profile without changing password or protected metadata',async()=>{
 const x=setup();assert.equal((await x.invoke()).status,200)
 assert.equal(x.identity.email,newEmail);assert.equal(x.current.email,newEmail);assert.equal(x.current.full_name,'Updated Trainer')
 const change=x.calls.find(c=>c.kind==='authUpdate')
 assert.equal(change.id,userId);assert.deepEqual(Object.keys(change.attrs).sort(),['email','email_confirm'])
 assert.equal(x.identity.password,'unchanged');assert.equal(x.identity.app_metadata.cyient_must_change_password,true)
 assert.equal(x.current.user_id,userId)
})
test('resaving an already changed staff email repairs the old Auth email',async()=>{
 const x=setup({profileEmail:newEmail});assert.equal((await x.invoke()).status,200);assert.equal(x.identity.email,newEmail)
})
test('same email and unlinked edits do not reset passwords or create Auth identities',async()=>{
 const linked=setup({authEmail:newEmail,profileEmail:newEmail});assert.equal((await linked.invoke()).status,200);assert.equal(linked.calls.some(c=>c.kind==='authUpdate'),false)
 const unlinked=setup({linked:false});assert.equal((await unlinked.invoke()).status,200);assert.equal(unlinked.calls.some(c=>c.kind==='authUpdate'),false)
})
test('duplicate profile or Auth email, invalid school, missing email, and non-admin/invalid target are rejected',async()=>{
 for(const opts of [{duplicateProfile:true},{duplicateAuth:true},{schoolMissing:true},{role:'trainer'},{targetRole:'admin'},{ready:false}]){
  const x=setup(opts);assert.notEqual((await x.invoke()).status,200);assert.equal(x.current.email,oldEmail);assert.equal(x.identity.email,oldEmail);assert.equal(x.calls.some(c=>c.kind==='profileUpdate'),false)
 }
 const x=setup();assert.equal((await x.invoke({...body,trainer:{...body.trainer,email:''}})).status,400);assert.equal(x.calls.length,0)
})
test('failed profile write rolls back new Auth email without changing password',async()=>{
 const x=setup({writeFailure:true});assert.equal((await x.invoke()).status,409);assert.equal(x.identity.email,oldEmail);assert.equal(x.current.email,oldEmail)
 assert.equal(x.calls.filter(c=>c.kind==='authUpdate').length,2);assert.equal(x.identity.password,'unchanged')
})
