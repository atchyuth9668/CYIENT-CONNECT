import test from 'node:test'
import assert from 'node:assert/strict'
import {PGlite} from '@electric-sql/pglite'
import {readFile} from 'node:fs/promises'
test('optimized student SELECT policy preserves original access matrix, including inactive school and MFA denial',async()=>{
 const db=new PGlite()
 try{
 await db.exec(`create role authenticated;create role anon;create schema cyient_private;
 create table public.schools(id uuid primary key,is_active boolean not null,deleted_at timestamptz);
 create table public.students(id int primary key,school_id uuid not null references public.schools);
 insert into schools values('00000000-0000-0000-0000-000000000001',true,null),('00000000-0000-0000-0000-000000000002',true,null),('00000000-0000-0000-0000-000000000003',false,null),('00000000-0000-0000-0000-000000000004',true,now());
 insert into students values(1,'00000000-0000-0000-0000-000000000001'),(2,'00000000-0000-0000-0000-000000000002'),(3,'00000000-0000-0000-0000-000000000003'),(4,'00000000-0000-0000-0000-000000000004');
 create function cyient_private.current_staff_role() returns text language sql stable security definer set search_path='' as $$select nullif(current_setting('qa.role',true),'') where current_setting('qa.ready',true)='yes'$$;
 create function cyient_private.current_staff_school() returns uuid language sql stable security definer set search_path='' as $$select nullif(current_setting('qa.school',true),'')::uuid where current_setting('qa.ready',true)='yes'$$;
 create function cyient_private.can_manage_roster(target uuid) returns boolean language sql stable security definer set search_path='' as $$select coalesce(cyient_private.current_staff_role()='admin' or (cyient_private.current_staff_role()='trainer' and cyient_private.current_staff_school()=target and exists(select 1 from public.schools s where s.id=target and s.is_active and s.deleted_at is null)),false)$$;
 grant usage on schema cyient_private to authenticated;grant select on public.students to authenticated,anon;alter table students enable row level security;
 create policy students_select_all on public.students for select to authenticated using(cyient_private.can_manage_roster(school_id));`)
 const matrix=[['admin',null,'yes',[1,2,3,4]],['admin',null,'no',[]],['trainer',1,'yes',[1]],['trainer',2,'yes',[2]],['trainer',3,'yes',[]],['trainer',4,'yes',[]],['trainer',1,'no',[]],['service_provider',1,'yes',[]],['regional_admin',1,'yes',[]],['trainer',null,'yes',[]],['',null,'yes',[]]]
 async function check(){for(const [role,school,ready,expected] of matrix){
 await db.exec('reset role')
 await db.query("select set_config('qa.role',$1,false),set_config('qa.school',$2,false),set_config('qa.ready',$3,false)",[role,school?'00000000-0000-0000-0000-00000000000'+school:'',ready])
 await db.exec('set role authenticated')
 assert.deepEqual((await db.query('select id from students order by id')).rows.map(x=>x.id),expected)
 }await db.exec('reset role;set role anon');assert.deepEqual((await db.query('select id from students')).rows,[]);await db.exec('reset role')}
 await check()
 await db.exec(await readFile(new URL('../docs/phase3-sql/student-read-policy-candidate.sql',import.meta.url),'utf8'))
 await check()
 await db.exec(await readFile(new URL('../docs/phase3-sql/student-read-policy-rollback.sql',import.meta.url),'utf8'))
 await check()
 }finally{await db.close()}
})
