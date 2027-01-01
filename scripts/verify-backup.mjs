// Offline backup integrity check. No network, credentials, data output or restore.
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {createReadStream} from 'node:fs'
import {lstat,readFile,readdir} from 'node:fs/promises'
import {join,resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {verifyObjects} from './backup-storage.mjs'
const refs={staging:'sgbkrpwmzandxtpjpudm',production:'fhjbbcoqyefetqpggnvo'}
const required=['database.dump','database-toc.txt','storage-manifest.json']
const digest=/^[a-f0-9]{64}$/
async function regular(file){
 const st=await lstat(file)
 assert.ok(st.isFile()&&!st.isSymbolicLink()&&st.size>0,'missing or invalid backup file')
 return st
}
async function hash(file){
 await regular(file)
 const h=createHash('sha256')
 for await(const chunk of createReadStream(file))h.update(chunk)
 return h.digest('hex')
}
export async function verifyBackup(directory,environment){
 assert.ok(Object.hasOwn(refs,environment),'choose staging or production')
 const dir=resolve(directory)
 const st=await lstat(dir)
 assert.ok(st.isDirectory()&&!st.isSymbolicLink(),'invalid backup directory')
 const contents=await readdir(dir)
 assert.ok(!contents.includes('INCOMPLETE.txt'),'incomplete backup marker present')
 const path=join(dir,'backup-manifest.json')
 await regular(path)
 // Windows PowerShell 5.1 writes a UTF-8 BOM for ConvertTo-Json output.
 const manifest=JSON.parse((await readFile(path,'utf8')).replace(/^\uFEFF/,''))
 assert.equal(manifest.version,1)
 assert.equal(manifest.environment,environment,'backup environment mismatch')
 assert.equal(manifest.projectRef,refs[environment],'backup project mismatch')
 assert.ok(Number.isFinite(Date.parse(manifest.startedAt))&&Number.isFinite(Date.parse(manifest.finishedAt))&&Date.parse(manifest.startedAt)<=Date.parse(manifest.finishedAt),'invalid backup timestamps')
 assert.ok(Array.isArray(manifest.files),'invalid archive manifest')
 assert.deepEqual(manifest.files.map(f=>f.file).sort(),[...required].sort(),'manifest must list every required file exactly once')
 for(const f of manifest.files){
  assert.ok(digest.test(f.sha256),'invalid file checksum')
  assert.equal(await hash(join(dir,f.file)),f.sha256,'backup file checksum mismatch')
 }
 const storageManifest=JSON.parse(await readFile(join(dir,'storage-manifest.json'),'utf8'))
 assert.ok(Array.isArray(storageManifest.objects)&&Array.isArray(storageManifest.buckets),'invalid object manifest')
 const folder=join(dir,'objects')
 const folderStat=await lstat(folder)
 assert.ok(folderStat.isDirectory()&&!folderStat.isSymbolicLink(),'invalid objects directory')
 const keys=storageManifest.objects.map(o=>o.file)
 assert.ok(keys.every(k=>typeof k==='string'&&digest.test(k)),'invalid object filenames')
 assert.equal(new Set(keys).size,keys.length,'duplicate object manifest entry')
 assert.deepEqual((await readdir(folder)).sort(),[...keys].sort(),'missing or extra object files')
 for(const o of storageManifest.objects){
  assert.ok(digest.test(o.sha256)&&Number.isSafeInteger(o.bytes)&&o.bytes>=0,'invalid object checksum or size')
  const f=await lstat(join(folder,o.file))
  assert.ok(f.isFile()&&!f.isSymbolicLink(),'invalid object file')
 }
 const objectCount=await verifyObjects(dir)
 return {environment,archiveFiles:required.length,objectCount,integrityVerified:true,restoreVerified:false}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
 try{
  const [environment,destination]=process.argv.slice(2)
  assert.ok(destination,'Usage: node scripts/verify-backup.mjs staging|production <backup-folder>')
  const result=await verifyBackup(destination,environment)
  console.log(JSON.stringify(result))
  console.log('Integrity only. A separate successful restore is still required.')
 }catch{console.error('Backup integrity verification failed. Do not use this capture as a verified backup.');process.exitCode=1}
}
