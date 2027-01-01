// Restore verified private object bytes only to an isolated local Supabase instance.
// Does NOT restore database, object ownership, RLS, Auth, or managed metadata.
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFile} from 'node:fs/promises'
import {join,resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {createClient} from '@supabase/supabase-js'
import {verifyBackup} from './verify-backup.mjs'
import {inventory} from './backup-storage.mjs'
const local='http://127.0.0.1:54321'
const hash=b=>createHash('sha256').update(b).digest('hex')
const unwrap=r=>{assert.ok(!r.error&&r.data!==null&&r.data!==undefined,'local storage operation failed');return r.data}
export function localFetch(url,options){
 const target=new URL(typeof url==='string'||url instanceof URL?url:url.url)
 assert.equal(target.origin,local,'remote restore forbidden')
 return fetch(url,{...options,redirect:'error'})
}
export async function restorePrivateObjects(storage,directory,environment){
 const verified=await verifyBackup(directory,environment)
 const manifest=JSON.parse(await readFile(join(directory,'storage-manifest.json'),'utf8'))
 const buckets=manifest.buckets
 const ids=new Set()
 for(const b of buckets){
  assert.equal(b.public,false,'public bucket restore forbidden')
  assert.ok(typeof b.id==='string'&&/^[a-zA-Z0-9._-]+$/.test(b.id)&&!ids.has(b.id),'invalid or duplicate bucket')
  ids.add(b.id)
 }
 for(const o of manifest.objects){
  assert.ok(ids.has(o.bucket),'missing bucket')
  assert.ok(typeof o.path==='string'&&o.path.split('/').every(p=>p&&p!=='.'&&p!=='..'&&!p.includes('\\')),'invalid object path')
 }
 const initial=await inventory(storage)
 // Empty target only. Refuse any existing data or unrelated buckets.
 assert.equal(initial.items.length,0,'target already contains objects; never overwrite')
 for(const b of initial.buckets){
  assert.ok(ids.has(b.id)&&b.public===false,'target is not an isolated private restore destination')
 }
 const existing=new Map(initial.buckets.map(b=>[b.id,b]))
 for(const b of buckets){
  const configuration={public:false,fileSizeLimit:b.fileSizeLimit??null,allowedMimeTypes:b.allowedMimeTypes??null}
  if(existing.has(b.id)){
   const old=existing.get(b.id)
   assert.deepEqual({public:old.public,fileSizeLimit:old.fileSizeLimit,allowedMimeTypes:old.allowedMimeTypes},configuration,'existing bucket configuration differs')
  }else{
   unwrap(await storage.createBucket(b.id,configuration))
  }
 }
 for(const o of manifest.objects){
  const bytes=await readFile(join(directory,'objects',o.file))
  assert.equal(bytes.length,o.bytes)
  assert.equal(hash(bytes),o.sha256)
  unwrap(await storage.from(o.bucket).upload(o.path,bytes,{upsert:false,contentType:o.type||'application/octet-stream'}))
 }
 const restored=await inventory(storage)
 const objectKey=o=>JSON.stringify([o.bucket,o.path])
 assert.deepEqual(restored.items.map(objectKey).sort(),manifest.objects.map(objectKey).sort(),'restored inventory differs')
 for(const o of manifest.objects){
  const bytes=Buffer.from(await unwrap(await storage.from(o.bucket).download(o.path)).arrayBuffer())
  assert.equal(hash(bytes),o.sha256,'restored object checksum mismatch')
 }
 return {environment,buckets:buckets.length,objects:verified.objectCount,storageBytesRestored:true,fullRecoveryVerified:false}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
 try{
  const [environment,directory,confirmation]=process.argv.slice(2)
  assert.ok(directory&&confirmation==='ISOLATED-LOCAL-ENCRYPTED','explicit isolated target confirmation required')
  const key=process.env.CYIENT_LOCAL_RESTORE_KEY
  assert.ok(typeof key==='string'&&key.length>20,'local service key required')
  const client=createClient(local,key,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false},global:{fetch:localFetch}})
  console.log(JSON.stringify(await restorePrivateObjects(client.storage,directory,environment)))
 }catch{console.error('Restore failed or target unsafe. Do not retry against a partially restored target; preserve evidence and use a fresh isolated local instance.');process.exitCode=1}
}
