import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import vm from 'node:vm'
import {stripTypeScriptTypes} from 'node:module'
import {webcrypto} from 'node:crypto'

const source=fs.readFileSync(new URL('../supabase/functions/trainer-accounts/index.ts',import.meta.url),'utf8').replace(/^import .*\n/m,'')
const code=stripTypeScriptTypes(source,{mode:'strip'})
const userId='00000000-0000-0000-0000-000000000098'
const body={action:'create_service_provider',provider:{full_name:'Support Test',phone:'9876543210',email:'support@example.test',is_active:true}}

function setup({role='admin',metadata={},rpcFailure=false}={}){
 let handler
 const calls=[]
 const authUser={id:'00000000-0000-0000-0000-000000000001',app_metadata:metadata}
 const caller={
  auth:{getUser:async()=>({data:{user:authUser}})},
  rpc:async(name,args)=>{
   calls.push({kind:'rpc',name,args})
   if(name==='staff_session_ready'||name==='staff_initial_session_ready')return {data:true}
   if(name==='save_service_provider')return rpcFailure?{error:{message:'School changed'}}:{data:'new-provider-id'}
   return {error:{message:'Unexpected RPC'}}
  },
  from(table){
   let query={table,filters:{}}
   const chain={
    select(){return chain},eq(k,v){query.filters[k]=v;return chain},is(){return chain},
    in(k,v){query.filters[k]=v;return chain},ilike(){return chain},
    maybeSingle:async()=>({data:query.filters.user_id===userId?null:{id:'profile-id',role,user_id:authUser.id,is_active:true}}),
    then(resolve){resolve({data:[]})}
   }
   return chain
  }
 }
 const admin={
  rpc:async()=>({data:'test-trainer-password'}),
  auth:{admin:{
    createUser:async(args)=>{calls.push({kind:'create',args});return {data:{user:{id:userId}}}},
    deleteUser:async(id)=>{calls.push({kind:'delete',id});return {data:{}}},
    updateUserById:async(id,args)=>{calls.push({kind:'update',id,args});return {data:{}}},
    signOut:async()=>{calls.push({kind:'signout'});return {data:{}}}
  }}
 }
 const Deno={env:{get:key=>key},serve:fn=>{handler=fn}}
 vm.runInNewContext(code,{Deno,Response,Request,TextEncoder,Uint8Array,crypto:webcrypto,createClient:(_url,key)=>key==='SUPABASE_SERVICE_ROLE_KEY'?admin:caller})
 return {calls,invoke:async(data)=>{const response=await handler(new Request('https://example.test',{method:'POST',headers:{Authorization:'Bearer test-session'},body:JSON.stringify(data)}));return {status:response.status,data:await response.json()}}}
}

test('administrator creates a unique temporary provider login with protected first-login metadata and automatic all-school coverage',async()=>{
 const x=setup()
 const result=await x.invoke(body)
 assert.equal(result.status,200)
 assert.equal(result.data.success,true)
 assert.equal(result.data.id,'new-provider-id')
 assert.match(result.data.temporaryPassword,/^Aa1![0-9a-f]{36}$/)
 const created=x.calls.find(c=>c.kind==='create').args
 assert.equal(created.password,result.data.temporaryPassword)
 assert.equal(created.app_metadata.cyient_must_change_password,true)
 assert.ok(Date.parse(created.app_metadata.cyient_initial_password_expires_at)>Date.now())
 assert.equal(created.app_metadata.cyient_initial_password_digest.length,64)
 assert.notEqual(created.password,created.app_metadata.cyient_initial_password_digest)
 const rpc=x.calls.find(c=>c.name==='save_service_provider')
 assert.equal(rpc.args.login_user_id,userId)
 assert.deepEqual(Array.from(rpc.args.school_ids),[])
 assert.equal(rpc.args.provider_data.email,'support@example.test')
 const y=setup();const other=await y.invoke(body)
 assert.notEqual(other.data.temporaryPassword,result.data.temporaryPassword)
})
test('trainer cannot create provider accounts and failed profile write cleans only newly created Auth user',async()=>{
 const unauthorized=setup({role:'trainer'})
 assert.equal((await unauthorized.invoke(body)).status,403)
 assert.equal(unauthorized.calls.some(c=>c.kind==='create'),false)
 const failed=setup({rpcFailure:true})
 const result=await failed.invoke(body)
 assert.equal(result.status,400)
 assert.equal(result.data.temporaryPassword,undefined)
 assert.equal(failed.calls.find(c=>c.kind==='delete').id,userId)
})
test('provider cannot reuse unique temporary password and password change clears protected gate',async()=>{
 const create=setup()
 const {data}=await create.invoke(body)
 const metadata=create.calls.find(c=>c.kind==='create').args.app_metadata
 const provider=setup({role:'service_provider',metadata})
 assert.equal((await provider.invoke({action:'change_password',password:data.temporaryPassword})).status,400)
 assert.equal(provider.calls.some(c=>c.kind==='update'),false)
 assert.equal((await provider.invoke({action:'change_password',password:'DifferentStrongPassword!9'})).status,200)
 const update=provider.calls.find(c=>c.kind==='update').args
 assert.equal(update.app_metadata.cyient_must_change_password,false)
 assert.equal(update.app_metadata.cyient_initial_password_digest,null)
 assert.ok(provider.calls.some(c=>c.kind==='signout'))
})
