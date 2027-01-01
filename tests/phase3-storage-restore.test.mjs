// Synthetic logical database + separate object bytes restore rehearsal.
// Never accesses hosted storage, production records, or credentials.
import test from 'node:test'
import assert from 'node:assert/strict'
import { PGlite } from '@electric-sql/pglite'
import { createHash } from 'node:crypto'
import { mkdtemp, mkdir, writeFile, readFile, copyFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
const checksum=bytes=>createHash('sha256').update(bytes).digest('hex')
test('synthetic private attachment metadata and independently backed-up bytes restore together',async()=>{
 const temp=await mkdtemp(join(tmpdir(),'cyient-restore-'))
 const db=new PGlite()
 let restored
 try{
  const bytes=Buffer.from('CYIENT synthetic private evidence fixture; not a user file.')
  const digest=checksum(bytes)
  await db.exec('create table attachment_metadata (key text primary key, sha256 text not null);alter table attachment_metadata enable row level security;')
  await db.query('insert into attachment_metadata values($1,$2)',['evidence-fixture.txt',digest])
  const snapshots=join(temp,'backup'), objects=join(temp,'restored')
  await mkdir(snapshots,{mode:0o700});await mkdir(objects,{mode:0o700})
  const dump=Buffer.from(await (await db.dumpDataDir('gzip')).arrayBuffer())
  await writeFile(join(snapshots,'db.tar.gz'),dump,{mode:0o600})
  await writeFile(join(snapshots,'evidence-fixture.txt'),bytes,{mode:0o600})
  const saved=await readFile(join(snapshots,'db.tar.gz'))
  assert.equal(checksum(saved),checksum(dump))
  restored=new PGlite({loadDataDir:new Blob([saved])})
  const rows=(await restored.query('select key,sha256 from attachment_metadata')).rows
  assert.deepEqual(rows,[{key:'evidence-fixture.txt',sha256:digest}])
  assert.equal((await restored.query("select relrowsecurity from pg_class where oid='attachment_metadata'::regclass")).rows[0].relrowsecurity,true)
  await copyFile(join(snapshots,rows[0].key),join(objects,rows[0].key))
  const verify=async()=>assert.equal(checksum(await readFile(join(objects,rows[0].key))),rows[0].sha256)
  await verify()
  await writeFile(join(objects,rows[0].key),'corrupt fixture')
  await assert.rejects(verify,/Expected values/)
  await rm(join(objects,rows[0].key))
  await assert.rejects(verify,{code:'ENOENT'})
 }finally{
  await restored?.close();await db.close();await rm(temp,{recursive:true,force:true})
 }
})
