import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtemp,mkdir,writeFile,rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {createHash} from 'node:crypto'
import {restorePrivateObjects,localFetch} from '../scripts/restore-storage-local.mjs'
const sha=b=>createHash('sha256').update(b).digest('hex')
async function fixture(isPublic=false){
 const dir=await mkdtemp(join(tmpdir(),'cyient-local-restore-'))
 await mkdir(join(dir,'objects'))
 const bytes='synthetic private object',file=sha(JSON.stringify(['qa','nested/file.txt']))
 await writeFile(join(dir,'objects',file),bytes)
 const files={'database.dump':'synthetic archive','database-toc.txt':'synthetic TOC','storage-manifest.json':JSON.stringify({version:1,buckets:[{id:'qa',public:isPublic}],objects:[{bucket:'qa',path:'nested/file.txt',file,bytes:bytes.length,sha256:sha(bytes)}]})}
 for(const [name,content] of Object.entries(files))await writeFile(join(dir,name),content)
 await writeFile(join(dir,'backup-manifest.json'),JSON.stringify({version:1,environment:'staging',projectRef:'sgbkrpwmzandxtpjpudm',startedAt:'2027-01-01T00:00:00Z',finishedAt:'2027-01-01T00:01:00Z',files:Object.entries(files).map(([file,value])=>({file,sha256:sha(value)}))}))
 return {dir,clean:()=>rm(dir,{recursive:true,force:true})}
}
function target({existing=false,corrupt=false}={}){
 const buckets=new Map(),objects=new Map()
 let writes=0
 if(existing){buckets.set('qa',{id:'qa',public:false});objects.set('nested/file.txt',Buffer.from('old'))}
 return {writes:()=>writes,listBuckets:async()=>({data:[...buckets.values()]}),createBucket:async(id,config)=>{writes++;buckets.set(id,{id,...config});return {data:{name:id}}},from:()=>({
  list:async(folder)=>({data:objects.size?(folder==='nested'?[{id:'1',name:'file.txt',metadata:{size:objects.get('nested/file.txt').length}}]:[{id:null,name:'nested'}]):[]}),
  upload:async(path,bytes,options)=>{assert.equal(options.upsert,false);writes++;objects.set(path,bytes);return {data:{path}}},
  download:async(path)=>({data:new Blob([corrupt?'corrupt':objects.get(path)])})
 })}
}
test('restore verifies uploaded private object bytes, not entire recovery',async()=>{
 const f=await fixture()
 try{assert.deepEqual(await restorePrivateObjects(target(),f.dir,'staging'),{environment:'staging',buckets:1,objects:1,storageBytesRestored:true,fullRecoveryVerified:false})}
 finally{await f.clean()}
})
test('restore refuses populated target or public source before writes',async()=>{
 const f=await fixture(),g=await fixture(true)
 try{const populated=target({existing:true}),empty=target()
  await assert.rejects(restorePrivateObjects(populated,f.dir,'staging'),/already contains objects/)
  assert.equal(populated.writes(),0)
  await assert.rejects(restorePrivateObjects(empty,g.dir,'staging'),/public bucket/)
  assert.equal(empty.writes(),0)
 }finally{await f.clean();await g.clean()}
})
test('restore detects corrupted returned bytes and rejects remote transport',async()=>{
 const f=await fixture()
 try{await assert.rejects(restorePrivateObjects(target({corrupt:true}),f.dir,'staging'),/checksum mismatch/)
  assert.throws(()=>localFetch('https://fhjbbcoqyefetqpggnvo.supabase.co'),/remote restore forbidden/)
  assert.throws(()=>localFetch('http://127.0.0.1:54322/'),/remote restore forbidden/)
 }finally{await f.clean()}
})
