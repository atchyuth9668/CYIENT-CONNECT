import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp,rm,readFile,writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { exportObjects,verifyObjects,inventory } from '../scripts/backup-storage.mjs'
function fake(changed=false){
 let scans=0
 const list=Array.from({length:101},(_,i)=>({id:'id'+i,name:'fixture-'+String(i).padStart(3,'0'),updated_at:'2026-01-01',metadata:{size:3,mimetype:'text/plain'}}))
 const nested={id:'nested',name:'file.txt',metadata:{size:3}}
 return {listBuckets:async()=>{scans++;return {data:[{id:'private',public:false}]}},from:()=>({
   list:async(folder,{limit,offset})=>({data:(folder==='folder'?[nested]:[{id:null,name:'folder'},...list,...(changed&&scans>1?[{id:'change',name:'new',metadata:{size:3}}]:[])]).slice(offset,offset+limit)}),
   download:async()=>({data:new Blob(['abc'])})
 })}
}
test('storage export paginates, walks folders and verifies independently restored bytes',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'cyient-storage-'))
 try{
  assert.equal((await inventory(fake())).items.length,102)
  assert.deepEqual(await exportObjects(fake(),dir),{buckets:1,objects:102})
  assert.equal(await verifyObjects(dir),102)
  const manifest=JSON.parse(await readFile(join(dir,'storage-manifest.json')))
  await writeFile(join(dir,'objects',manifest.objects[0].file),'bad')
  await assert.rejects(verifyObjects(dir),/checksum/)
 }finally{await rm(dir,{recursive:true,force:true})}
})
test('backup refuses changed inventory',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'cyient-storage-'))
 try{await assert.rejects(exportObjects(fake(true),dir),/inventory changed/)}finally{await rm(dir,{recursive:true,force:true})}
})
