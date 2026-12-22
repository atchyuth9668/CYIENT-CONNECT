import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import vm from 'node:vm'
import {stripTypeScriptTypes} from 'node:module'
import {fetchServiceProviderDirectory,providerOperationMessage} from '../src/lib/service-providers.ts'
import {readServiceProviderDirectory} from '../src/lib/service-provider-directory.ts'

const response=(body,status=200)=>Response.json(body,{status})
const get=(body,status=200)=>async()=>response(body,status)
const record=(id,name)=>({id,full_name:name,email:null,phone:null,user_id:null,is_active:true,deleted_at:null})

test('empty directory is a valid successful result and does not disable creation',async()=>{
 const directory={providers:[],activeSchoolCount:1}
 const data=await fetchServiceProviderDirectory(undefined,async(url,options)=>{
  assert.equal(url,'/api/service-providers');assert.equal(options.cache,'no-store');assert.equal(options.credentials,'same-origin')
  return response({success:true,data:directory})
 })
 assert.deepEqual(data,{success:true,data:directory})
})
test('session, permissions, network, non-JSON, and malformed data are recoverable errors, not empty directories',async()=>{
 const result401=await fetchServiceProviderDirectory(undefined,get({success:false},401))
 assert.equal(result401.code,'session');assert.equal(result401.success,false)
 const result403=await fetchServiceProviderDirectory(undefined,get({success:false},403))
 assert.equal(result403.code,'forbidden');assert.equal(result403.success,false)
 for(const fetcher of [get({success:false,error:'secret details'},503),get({success:true,data:{providers:[],activeSchoolCount:null}}),async()=>new Response('<html>outdated build</html>'),async()=>{throw new Error('offline')}]){
  const result=await fetchServiceProviderDirectory(undefined,fetcher)
  assert.equal(result.success,false);assert.equal(result.code,'unavailable');assert.ok(!result.error.includes('secret details'))
 }
})
test('legacy React production errors are translated without obscuring expected validation messages',()=>{
 assert.match(providerOperationMessage(new Error('Minified React error #441')),/Reload it/)
 assert.match(providerOperationMessage(new Error('Failed to find Server Action')),/Reload it/)
 assert.equal(providerOperationMessage(new Error('This email is already in use.')),'This email is already in use.')
})
function dbMock(providers,schoolCount=1,{failProvider=false,failSchools=false}={}){
 const calls=[]
 const db={from(table){
   const chain={select(){return chain},eq(){return chain},is(){return chain},order(){return chain},range(start,end){calls.push([start,end]);return Promise.resolve(failProvider?{error:{message:'DB failure'}}:{data:providers.slice(start,end+1)})},then(resolve){resolve(failSchools?{error:{message:'Count failure'}}:{count:schoolCount})}}
   return chain
 }}
 return {db,calls}
}
test('directory reads all pages, sorts records, and supports zero providers',async()=>{
 const empty=dbMock([],1)
 assert.deepEqual(await readServiceProviderDirectory(empty.db),{providers:[],activeSchoolCount:1})
 const rows=Array.from({length:501},(_,i)=>record(String(i),'Name '+String(501-i).padStart(3,'0')))
 const x=dbMock(rows,7),data=await readServiceProviderDirectory(x.db)
 assert.equal(data.providers.length,501);assert.equal(data.providers[0].full_name,'Name 001');assert.equal(data.activeSchoolCount,7)
 assert.deepEqual(x.calls,[[0,499],[500,999]])
})
test('directory DB errors are propagated rather than pretending no records exist',async()=>{
 await assert.rejects(()=>readServiceProviderDirectory(dbMock([],1,{failProvider:true}).db),/DB failure/)
 await assert.rejects(()=>readServiceProviderDirectory(dbMock([],1,{failSchools:true}).db),/Count failure/)
})

// Execute the actual HTTP handler with controlled auth and DB dependencies.
const routeSource=fs.readFileSync(new URL('../src/app/api/service-providers/route.ts',import.meta.url),'utf8').replace(/^import .*\n/gm,'').replace('export async function GET','async function GET')
const routeCode=stripTypeScriptTypes(routeSource,{mode:'strip'})+'\nGET;'
class AccessError extends Error{constructor(message,status){super(message);this.status=status}}
async function route({role='admin',authError,dbError}={}){
 let read=0
 const handler=vm.runInNewContext(routeCode,{Response,StaffAccessError:AccessError,connection:async()=>{},getAuthenticatedStaff:async()=>{if(authError)throw authError;return {profile:{role},supabase:{}}},readServiceProviderDirectory:async()=>{read++;if(dbError)throw dbError;return {providers:[],activeSchoolCount:1}},console:{error(){}}})
 const res=await handler()
 return {status:res.status,body:await res.json(),cache:res.headers.get('cache-control'),read}
}
test('JSON endpoint is private, requires an authenticated admin, and hides internal failures',async()=>{
 const admin=await route();assert.equal(admin.status,200);assert.equal(admin.cache,'private, no-store');assert.equal(admin.read,1);assert.equal(admin.body.data.activeSchoolCount,1)
 const trainer=await route({role:'trainer'});assert.equal(trainer.status,403);assert.equal(trainer.read,0)
 const expired=await route({authError:new AccessError('Session expired',401)});assert.equal(expired.status,401);assert.equal(expired.read,0)
 const failure=await route({dbError:new Error('private db details')});assert.equal(failure.status,503);assert.equal(failure.body.success,false);assert.ok(!failure.body.error.includes('private db details'))
})
