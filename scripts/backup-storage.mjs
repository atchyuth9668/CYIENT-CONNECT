// Read-only storage export. Run only on the organization-controlled encrypted PC.
import { createClient } from '@supabase/supabase-js'
import { createHash } from 'node:crypto'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'
const sha=bytes=>createHash('sha256').update(bytes).digest('hex')
const keyFor=(bucket,path)=>sha(JSON.stringify([bucket,path]))
const pageSize=100
function unwrap(result){if(result.error||!result.data)throw new Error('Storage operation failed; no complete backup recorded.');return result.data}
export async function inventory(storage){
 const buckets=unwrap(await storage.listBuckets()).sort((a,b)=>a.id.localeCompare(b.id))
 const items=[]
 for(const bucket of buckets){
  const api=storage.from(bucket.id), folders=[''], seen=new Set()
  while(folders.length){
   const folder=folders.pop()
   assert.ok(!seen.has(folder),'duplicate storage folder');seen.add(folder)
   for(let offset=0;;offset+=pageSize){
    const page=unwrap(await api.list(folder,{limit:pageSize,offset,sortBy:{column:'name',order:'asc'}}))
    for(const entry of page){
     assert.ok(typeof entry.name==='string'&&entry.name.length>0&&!entry.name.includes('/'),'invalid storage entry')
     const path=folder?folder+'/'+entry.name:entry.name
     if(entry.id===null||entry.id===undefined){folders.push(path);continue}
     items.push({bucket:bucket.id,path,id:entry.id,updatedAt:entry.updated_at??null,size:entry.metadata?.size??null,type:entry.metadata?.mimetype??null})
    }
    if(page.length<pageSize)break
   }
  }
 }
 items.sort((a,b)=>JSON.stringify([a.bucket,a.path]).localeCompare(JSON.stringify([b.bucket,b.path])))
 assert.equal(new Set(items.map(x=>keyFor(x.bucket,x.path))).size,items.length,'duplicate object')
 return {buckets:buckets.map(b=>({id:b.id,public:b.public,fileSizeLimit:b.file_size_limit??null,allowedMimeTypes:b.allowed_mime_types??null})),items}
}
export async function exportObjects(storage,destination){
 const first=await inventory(storage)
 await mkdir(join(destination,'objects'),{mode:0o700})
 const entries=[]
 for(const item of first.items){
  const blob=unwrap(await storage.from(item.bucket).download(item.path))
  const bytes=Buffer.from(await blob.arrayBuffer())
  if(item.size!==null)assert.equal(bytes.length,Number(item.size),'storage size changed')
  const file=keyFor(item.bucket,item.path)
  await writeFile(join(destination,'objects',file),bytes,{mode:0o600,flag:'wx'})
  entries.push({...item,file,bytes:bytes.length,sha256:sha(bytes)})
 }
 assert.deepEqual(await inventory(storage),first,'Storage inventory changed during backup; retry in a maintenance window.')
 const manifest={version:1,buckets:first.buckets,objects:entries}
 await writeFile(join(destination,'storage-manifest.json'),JSON.stringify(manifest,null,2),{mode:0o600,flag:'wx'})
 await verifyObjects(destination)
 return {buckets:first.buckets.length,objects:entries.length}
}
export async function verifyObjects(destination){
 const manifest=JSON.parse(await readFile(join(destination,'storage-manifest.json'),'utf8'))
 assert.equal(manifest.version,1)
 assert.ok(Array.isArray(manifest.objects)&&Array.isArray(manifest.buckets))
 for(const entry of manifest.objects){
  assert.equal(entry.file,keyFor(entry.bucket,entry.path),'invalid backup filename')
  const bytes=await readFile(join(destination,'objects',entry.file))
  assert.equal(bytes.length,entry.bytes,'object length mismatch')
  assert.equal(sha(bytes),entry.sha256,'object checksum mismatch')
 }
 return manifest.objects.length
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
 try{
  const [mode,destination]=process.argv.slice(2)
  if(!destination)throw new Error('Destination required.')
  if(mode==='verify')console.log('Verified storage objects:',await verifyObjects(destination))
  else if(mode==='export'){
   const ref=process.env.CYIENT_BACKUP_PROJECT_REF
   assert.ok(['fhjbbcoqyefetqpggnvo','sgbkrpwmzandxtpjpudm'].includes(ref),'unsupported project')
   const key=process.env.CYIENT_BACKUP_STORAGE_KEY
   assert.ok(typeof key==='string'&&key.length>20,'storage credential missing')
   const client=createClient('https://'+ref+'.supabase.co',key,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}})
   const result=await exportObjects(client.storage,destination)
   console.log('Verified storage backup:',result)
  }else throw new Error('Use export or verify.')
 }catch{console.error('Backup failed; do not treat incomplete files as a verified backup. See the operator runbook.');process.exitCode=1}
}
