import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtemp,mkdir,writeFile,rm,symlink} from 'node:fs/promises'
import {createHash} from 'node:crypto'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {verifyBackup} from '../scripts/verify-backup.mjs'
const sha=x=>createHash('sha256').update(x).digest('hex')
async function fixture(){
 const dir=await mkdtemp(join(tmpdir(),'cyient-backup-verify-'))
 await mkdir(join(dir,'objects'))
 const bytes='synthetic bytes',file=sha(JSON.stringify(['qa','fixture.txt']))
 await writeFile(join(dir,'objects',file),bytes)
 const files={'database.dump':'synthetic archive placeholder','database-toc.txt':'synthetic TOC','storage-manifest.json':JSON.stringify({version:1,buckets:[{id:'qa',public:false}],objects:[{bucket:'qa',path:'fixture.txt',file,bytes:bytes.length,sha256:sha(bytes)}]})}
 for(const [name,content] of Object.entries(files))await writeFile(join(dir,name),content)
 const manifest={version:1,environment:'staging',projectRef:'sgbkrpwmzandxtpjpudm',startedAt:'2027-01-01T00:00:00Z',finishedAt:'2027-01-01T00:01:00Z',files:Object.entries(files).map(([file,value])=>({file,sha256:sha(value)})),restoreVerified:false}
 const save=()=>writeFile(join(dir,'backup-manifest.json'),'\uFEFF'+JSON.stringify(manifest))
 await save()
 return {dir,manifest,save,file,clean:()=>rm(dir,{recursive:true,force:true})}
}
test('offline verifier validates whole manifest but never claims a restore',async()=>{
 const f=await fixture()
 try{assert.deepEqual(await verifyBackup(f.dir,'staging'),{environment:'staging',archiveFiles:3,objectCount:1,integrityVerified:true,restoreVerified:false});await assert.rejects(verifyBackup(f.dir,'production'),/environment mismatch/)}
 finally{await f.clean()}
})
test('offline verifier rejects archive corruption and incomplete backups',async()=>{
 const f=await fixture()
 try{await writeFile(join(f.dir,'database.dump'),'corrupt');await assert.rejects(verifyBackup(f.dir,'staging'),/checksum mismatch/);await writeFile(join(f.dir,'INCOMPLETE.txt'),'pending');await assert.rejects(verifyBackup(f.dir,'staging'),/incomplete/)}
 finally{await f.clean()}
})
test('offline verifier rejects omitted, duplicate, extra and redirected files',async()=>{
 const f=await fixture()
 try{
  f.manifest.files.push(f.manifest.files[0]);await f.save();await assert.rejects(verifyBackup(f.dir,'staging'),/exactly once/)
  f.manifest.files.pop();await f.save()
  await writeFile(join(f.dir,'objects','unexpected'),'unexpected');await assert.rejects(verifyBackup(f.dir,'staging'),/extra object/)
  await rm(join(f.dir,'objects','unexpected'))
  await rm(join(f.dir,'objects',f.file));await symlink(join(f.dir,'database.dump'),join(f.dir,'objects',f.file));await assert.rejects(verifyBackup(f.dir,'staging'),/invalid object file/)
 }finally{await f.clean()}
})
