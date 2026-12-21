import { PGlite } from '@electric-sql/pglite'
import fs from 'node:fs'
import assert from 'node:assert/strict'
const db=new PGlite()
const base=new URL('../',import.meta.url)
const exec=sql=>db.exec(sql)
const q=async(sql,params=[]) => (await db.query(sql,params)).rows
const ids={
 adminUser:'00000000-0000-0000-0000-000000000001',
 trainerUser:'00000000-0000-0000-0000-000000000002',
 serviceUser:'00000000-0000-0000-0000-000000000003',
 outsiderUser:'00000000-0000-0000-0000-000000000004',
 admin:'10000000-0000-0000-0000-000000000001',
 trainer:'10000000-0000-0000-0000-000000000002',
 service:'10000000-0000-0000-0000-000000000003',
 outsider:'10000000-0000-0000-0000-000000000004',
 school:'20000000-0000-0000-0000-000000000001',
 school2:'20000000-0000-0000-0000-000000000002',
 class:'30000000-0000-0000-0000-000000000001',
 student:'40000000-0000-0000-0000-000000000001',
}
const user=async(id)=>{await exec('reset role');await q("select set_config('request.jwt.claim.sub',$1,false)",[id]);await exec('set role authenticated')}
try {
 await exec(`create role authenticated;create role anon;create role service_role;create schema auth;create schema storage;create schema vault;
 create table vault.decrypted_secrets(name text,decrypted_secret text);
 create table auth.users(id uuid primary key,email text,raw_app_meta_data jsonb default '{}'::jsonb);create table auth.sessions(id uuid primary key,user_id uuid references auth.users(id) on delete cascade,created_at timestamptz);create function auth.jwt() returns jsonb language sql stable as $$select coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb$$;create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
 create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
 create table storage.objects(id uuid default gen_random_uuid(),bucket_id text,name text,owner uuid,owner_id text);
 create function storage.foldername(name text) returns text[] language sql immutable as $$select (string_to_array(name,'/'))[1:array_length(string_to_array(name,'/'),1)-1]$$;
 alter table storage.objects enable row level security;grant usage on schema auth,storage,public to authenticated;grant select,insert,update,delete on storage.objects to authenticated;`)
 await exec(fs.readFileSync(new URL('supabase/schema.sql',base),'utf8').replace('create extension if not exists pgcrypto;',''))
 const migration=fs.readFileSync(new URL('supabase/migrations/20261221_functionality_repair.sql',base),'utf8')
 await exec(migration);await exec(migration)
 await exec(fs.readFileSync(new URL('supabase/migrations/20261221_school_trainer_creation.sql',base),'utf8'))
 await exec(fs.readFileSync(new URL('supabase/migrations/20261221_independent_school_staff_deletion.sql',base),'utf8'))
 await exec('set role anon'); await assert.rejects(()=>q('select id from schools'),/permission denied/); await exec('reset role')
 assert.equal((await q("select has_table_privilege('authenticated','public.schools','TRUNCATE') as permitted"))[0].permitted,false)
 for(const [name,id] of Object.entries(ids).filter(([k])=>k.endsWith('User')))await q('insert into auth.users(id,email) values($1,$2)',[id,name+'@example.test'])
 await q("insert into schools(id,name,code,latitude,longitude) values($1,'Test A','A',17.7,83.3),($2,'Test B','B',18,84)",[ids.school,ids.school2])
 for(const [role,p,u,school] of [['admin',ids.admin,ids.adminUser,null],['trainer',ids.trainer,ids.trainerUser,ids.school],['service_provider',ids.service,ids.serviceUser,ids.school],['trainer',ids.outsider,ids.outsiderUser,ids.school2]])await q('insert into staff_profiles(id,user_id,school_id,role,full_name) values($1,$2,$3,$4,$4)',[p,u,school,role])
 await exec(fs.readFileSync(new URL('supabase/migrations/20261221_trainer_assignment_history.sql',base),'utf8'))
 await exec(fs.readFileSync(new URL('supabase/migrations/20261221_trainer_login_provisioning.sql',base),'utf8'))
 await exec(fs.readFileSync(new URL('supabase/migrations/20261221_admin_trainer_attendance_read_only.sql',base),'utf8'))
 await exec(fs.readFileSync(new URL('supabase/migrations/20261221_issue_reporting_trainer_only.sql',base),'utf8'))
 await exec(fs.readFileSync(new URL('supabase/migrations/20261221_permanent_empty_school_deletion.sql',base),'utf8'))
 await exec(fs.readFileSync(new URL('supabase/migrations/20261221_permanent_unused_staff_deletion.sql',base),'utf8'))
 await exec(fs.readFileSync(new URL('supabase/migrations/20261221_school_gps_accuracy.sql',base),'utf8'))
 await exec(fs.readFileSync(new URL('supabase/migrations/20261221_issue_categories.sql',base),'utf8'))
 // Reproduce the original name-shadowing failure, then exercise the corrected
 // Storage RLS policies against a simulated private object table.
 const photoPath=(schoolId,userId,file='before.jpg')=>schoolId+'/'+userId+'/'+file
 const photo=photoPath(ids.school,ids.trainerUser)
 const putPhoto=(bucket,path)=>q('insert into storage.objects(bucket_id,name) values($1,$2) returning name',[bucket,path])
 await user(ids.trainerUser)
 await assert.rejects(()=>putPhoto('issue-photos',photo),/row-level security/)
 await exec('reset role')
 await exec(fs.readFileSync(new URL('supabase/migrations/20261221_issue_photo_path_policy.sql',base),'utf8'))
 await exec(fs.readFileSync(new URL('supabase/migrations/20261221_service_provider_management.sql',base),'utf8'))
 await exec(fs.readFileSync(new URL('supabase/migrations/20261221_service_provider_all_schools.sql',base),'utf8'))
 await user(ids.trainerUser)
 assert.equal((await putPhoto('issue-photos',photo))[0].name,photo)
 assert.equal((await q('select name from storage.objects where name=$1',[photo])).length,1)
 await assert.rejects(()=>putPhoto('issue-photos',photoPath(ids.school2,ids.trainerUser)),/row-level security/)
 await assert.rejects(()=>putPhoto('issue-photos',photoPath(ids.school,ids.outsiderUser)),/row-level security/)
 await assert.rejects(()=>putPhoto('other-bucket',photo),/row-level security/)
 await user(ids.outsiderUser)
 assert.equal((await q('select name from storage.objects where name=$1',[photo])).length,0)
 await assert.rejects(()=>putPhoto('issue-photos',photoPath(ids.school,ids.outsiderUser)),/row-level security/)
 await user(ids.serviceUser)
 assert.equal((await q('select name from storage.objects where name=$1',[photo])).length,1)
 const afterPhoto=photoPath(ids.school,ids.serviceUser,'after.jpg')
 assert.equal((await putPhoto('issue-photos',afterPhoto))[0].name,afterPhoto)
 await user(ids.adminUser)
 assert.equal((await q('select name from storage.objects where name in ($1,$2)',[photo,afterPhoto])).length,2)
 await exec('reset role');await exec('set role anon')
 await assert.rejects(()=>q('select name from storage.objects'),/permission denied/)
 await exec('reset role')

 await user(ids.adminUser)
 assert.equal((await q("select has_table_privilege('authenticated','public.staff_profiles','DELETE') as permitted"))[0].permitted,false)
 await assert.rejects(()=>q("select purge_archived_staff($1,'admin')",[ids.admin]),/Only an archived/)
 await assert.rejects(()=>q("select purge_archived_staff($1,'trainer')",[ids.trainer]),/Only an archived/)
 assert.equal((await q("select has_table_privilege('authenticated','public.schools','DELETE') as permitted"))[0].permitted,false)
 await assert.rejects(()=>q("select purge_archived_school($1,'A')",[ids.school]),/Only an archived school/)
 await assert.rejects(()=>q("insert into issue_reports(trainer_id,school_id,category,description,idempotency_key) values($1,$2,'equipment','Admin cannot report','admin-issue')",[ids.admin,ids.school]),/row-level security/)
 await assert.rejects(()=>q("insert into trainer_attendance(trainer_id,school_id,idempotency_key) values($1,$2,'admin-check')",[ids.admin,ids.school]),/row-level security/)
 assert.equal((await q('select id from staff_profiles')).length,4);assert.equal((await q('select id from schools')).length,2)
 assert.equal((await q('select count(*)::int as n from trainer_assignments where ended_on is null'))[0].n,2)
 const mapSchool={name:'Atomic School',code:'ATOMIC',city:'Test city',maps_url:'https://maps.google.com/?q=17.71,83.31',latitude:17.71,longitude:83.31,geofence_radius_meters:100,max_gps_accuracy_meters:150,is_active:true}
 const mapTrainer={full_name:'Atomic Trainer',phone:'9000000000',email:'trainer@example.test'}
 const created=(await q('select create_school_with_trainer($1::jsonb,$2::jsonb) as id',[JSON.stringify(mapSchool),JSON.stringify(mapTrainer)]))[0].id
 assert.equal((await q('select max_gps_accuracy_meters from schools where id=$1',[created]))[0].max_gps_accuracy_meters,150)
 assert.equal((await q('select max_gps_accuracy_meters from schools where id=$1',[ids.school]))[0].max_gps_accuracy_meters,100)
 await assert.rejects(()=>q('update schools set max_gps_accuracy_meters=501 where id=$1',[ids.school]),/schools_max_gps_accuracy_range/)
 await assert.rejects(()=>q('select create_school_with_trainer($1::jsonb,$2::jsonb)',[JSON.stringify({...mapSchool,code:'BAD-GPS',max_gps_accuracy_meters:501}),JSON.stringify({...mapTrainer,email:'badgps@example.test'})]),/GPS accuracy limit/)
 assert.equal((await q('select role,phone from staff_profiles where school_id=$1',[created]))[0].role,'trainer')
 await assert.rejects(()=>q('select create_school_with_trainer($1::jsonb,$2::jsonb)',[JSON.stringify({...mapSchool,code:'FAIL-TRAINER'}),JSON.stringify({...mapTrainer,phone:''})]),/Trainer name and mobile/)
 assert.equal((await q("select count(*)::int as n from schools where code='FAIL-TRAINER'"))[0].n,0)
 await q("insert into classes(id,school_id,name) values($1,$2,'Class A')",[ids.class,ids.school])
 await q("insert into students(id,school_id,class_id,full_name) values($1,$2,$3,'Student A')",[ids.student,ids.school,ids.class])
 await user(ids.trainerUser);await assert.rejects(()=>q('select create_school_with_trainer($1::jsonb,$2::jsonb)',[JSON.stringify(mapSchool),JSON.stringify(mapTrainer)]),/Administrator access required/);assert.equal((await q('select id from schools')).length,1);assert.equal((await q('select id from staff_profiles')).length,1)
 await assert.rejects(()=>q("insert into trainer_attendance(trainer_id,school_id,check_in_latitude,check_in_longitude,gps_accuracy_meters,idempotency_key) values($1,$2,0,0,5,'outside')",[ids.trainer,ids.school]),/Outside school geofence/)
 await assert.rejects(()=>q("insert into trainer_attendance(trainer_id,school_id,check_in_latitude,check_in_longitude,gps_accuracy_meters,idempotency_key) values($1,$2,17.7,83.3,137,'weak')",[ids.trainer,ids.school]),/valid location near the assigned school/)
 assert.equal((await q('update schools set max_gps_accuracy_meters=150 where id=$1 returning id',[ids.school])).length,0)
 await user(ids.adminUser)
 await q('update schools set max_gps_accuracy_meters=150 where id=$1',[ids.school])
 await user(ids.trainerUser)
 assert.equal((await q('select max_gps_accuracy_meters from schools where id=$1',[ids.school]))[0].max_gps_accuracy_meters,150)
 await assert.rejects(()=>q("insert into trainer_attendance(trainer_id,school_id,check_in_latitude,check_in_longitude,gps_accuracy_meters,idempotency_key) values($1,$2,17.7,83.3,151,'weak2')",[ids.trainer,ids.school]),/valid location near the assigned school/)
 await assert.rejects(()=>q("insert into trainer_attendance(trainer_id,school_id,check_in_latitude,check_in_longitude,gps_accuracy_meters,idempotency_key) values($1,$2,17.701,83.3,137,'outside2')",[ids.trainer,ids.school]),/Outside school geofence/)
 const check=(await q("insert into trainer_attendance(trainer_id,school_id,check_in_latitude,check_in_longitude,gps_accuracy_meters,idempotency_key) values($1,$2,17.7,83.3,137,'valid') returning id",[ids.trainer,ids.school]))[0].id
 await assert.rejects(()=>q("insert into trainer_attendance(trainer_id,school_id,check_in_latitude,check_in_longitude,gps_accuracy_meters,idempotency_key) values($1,$2,17.7,83.3,5,'duplicate')",[ids.trainer,ids.school]),/Already checked in today/)
 assert.equal((await q('update trainer_attendance set check_out_time=now() where id=$1 returning id',[check])).length,1)
 await q("insert into student_attendance(school_id,class_id,student_id,marked_by,attendance_date,status,idempotency_key) values($1,$2,$3,$4,current_date,'present','s')",[ids.school,ids.class,ids.student,ids.trainer])
 assert.equal((await q("update student_attendance set status='late' where idempotency_key='s' returning id")).length,1)
 const leave=(await q("insert into leave_requests(trainer_id,school_id,start_date,end_date,reason,idempotency_key) values($1,$2,current_date,current_date,'Test','l') returning id",[ids.trainer,ids.school]))[0].id
 assert.equal((await q("update leave_requests set status='approved' where id=$1 returning id",[leave])).length,0)
 // In an isolated transaction, verify each category is accepted and unknown values fail.
 await exec('begin')
 for (const category of ['kits','system_issues','equipment','infrastructure','safety','other']) {
   assert.equal((await q("insert into issue_reports(trainer_id,school_id,category,description,idempotency_key) values($1,$2,$3,'Category test',$4) returning category",[ids.trainer,ids.school,category,'category-'+category]))[0].category,category)
 }
 await exec('rollback')
 await assert.rejects(()=>q("insert into issue_reports(trainer_id,school_id,category,description,idempotency_key) values($1,$2,'invalid','Test','invalid-category')",[ids.trainer,ids.school]),/issue_reports_category_allowed/)
 const issue=(await q("insert into issue_reports(trainer_id,school_id,category,description,idempotency_key,before_photo_urls) values($1,$2,'equipment','Test','i',array[$3]::text[]) returning id",[ids.trainer,ids.school,photo]))[0].id
 await assert.rejects(()=>q("select transition_issue($1,'inspected')",[issue]),/Not authorized/)
 await assert.rejects(()=>q("update issue_reports set status='approved' where id=$1",[issue]),/permission denied/)
 await user(ids.outsiderUser)
 assert.equal((await q('select id from trainer_attendance')).length,0)
 const otherIssue=(await q("insert into issue_reports(trainer_id,school_id,category,description,idempotency_key) values($1,$2,'equipment','Other school','other-issue') returning id",[ids.outsider,ids.school2]))[0].id
 assert.ok(otherIssue)
 const otherCheck=(await q("insert into trainer_attendance(trainer_id,school_id,check_in_latitude,check_in_longitude,gps_accuracy_meters,idempotency_key) values($1,$2,18,84,5,'other') returning id",[ids.outsider,ids.school2]))[0].id
 // Exercise automatic all-school support, future schools, login gate and role isolation.
 await exec('begin')
 const expectDenied=async(fn,pattern)=>{await exec('savepoint denied');try{await assert.rejects(fn,pattern)}finally{await exec('rollback to savepoint denied');await exec('release savepoint denied')}}
 const supportUser='00000000-0000-0000-0000-000000000050'
 const supportData={full_name:'Support Test',phone:'+91 9876543210',email:'support-test@example.test',is_active:true}
 await exec('reset role')
 await q("insert into auth.users(id,email,raw_app_meta_data) values($1,$2,$3::jsonb)",[supportUser,supportData.email,JSON.stringify({cyient_must_change_password:true})])
 await user(ids.trainerUser)
 await expectDenied(()=>q('select save_service_provider(null,$1::jsonb,$2::uuid[],$3)',[JSON.stringify(supportData),[ids.school],supportUser]),/Administrator access required/)
 await user(ids.adminUser)
 const support=(await q('select save_service_provider(null,$1::jsonb,$2::uuid[],$3) as id',[JSON.stringify(supportData),[],supportUser]))[0].id
 assert.equal((await q('select role from staff_profiles where id=$1',[support]))[0].role,'service_provider')
 assert.equal((await q('select school_id from staff_profiles where id=$1',[support]))[0].school_id,null)
 assert.equal((await q('select * from service_provider_assignments where service_provider_id=$1',[support])).length,0)
 await expectDenied(()=>q('select save_service_provider($1,$2::jsonb,$3::uuid[],null)',[support,JSON.stringify({...supportData,email:'different@example.test'}),[ids.school]]),/linked login email/)
 await user(supportUser)
 assert.equal((await q('select id from issue_reports')).length,0)
 // Simulate the verified password-change gate completing in isolated test DB.
 await exec('reset role')
 await q("update auth.users set raw_app_meta_data='{}'::jsonb where id=$1",[supportUser])
 await user(supportUser)
 assert.equal((await q('select id from issue_reports')).length,2)
 assert.equal((await q('select id from schools')).length,3)
 assert.equal((await q('select id from students')).length,0)
 assert.equal((await q('select id from classes')).length,0)
 assert.equal((await q('select id from trainer_attendance')).length,0)
 assert.equal((await q('select id from student_attendance')).length,0)
 await expectDenied(()=>q('select save_service_provider($1,$2::jsonb,$3::uuid[],null)',[support,JSON.stringify(supportData),[ids.school]]),/Administrator access required/)
 await expectDenied(()=>q('insert into service_provider_assignments(service_provider_id,school_id) values($1,$2)',[support,ids.school]),/row-level security/)
 assert.equal((await q('delete from service_provider_assignments where service_provider_id=$1 returning id',[support])).length,0)
 await expectDenied(()=>q('select archive_service_provider($1)',[support]),/Administrator access required/)
 await user(ids.adminUser)
 // A legacy school-specific request cannot limit the new automatic scope.
 await q('select save_service_provider($1,$2::jsonb,$3::uuid[],null)',[support,JSON.stringify(supportData),[ids.school]])
 assert.equal((await q('select * from service_provider_assignments where service_provider_id=$1',[support])).length,0)
 const futureSchool=(await q("insert into schools(name,code,latitude,longitude) values('Future school','FUTURE',17.8,83.4) returning id"))[0].id
 await user(supportUser)
 assert.equal((await q('select id from schools')).length,4)
 assert.equal((await q('select id from schools where id=$1',[futureSchool])).length,1)
 assert.equal((await q('select id from issue_reports')).length,2)
 await q("select transition_issue($1,'inspected')",[otherIssue])
 await user(ids.adminUser)
 await q('update schools set is_active=false where id=$1',[ids.school2])
 await user(supportUser)
 assert.equal((await q('select id from schools where id=$1',[ids.school2])).length,0)
 assert.equal((await q('select id from issue_reports')).length,1)
 await expectDenied(()=>q("select transition_issue($1,'resolved')",[otherIssue]),/Issue not available/)
 await user(ids.adminUser)
 await q('update schools set is_active=true where id=$1',[ids.school2])
 await q('select archive_school($1)',[futureSchool])
 await user(supportUser)
 assert.equal((await q('select id from schools')).length,3)
 assert.equal((await q('select id from issue_reports')).length,2)
 assert.equal((await q('select id from schools where id=$1',[futureSchool])).length,0)
 await user(ids.adminUser)
 await q('select save_service_provider($1,$2::jsonb,$3::uuid[],null)',[support,JSON.stringify({...supportData,is_active:false}),[]])
 await user(supportUser)
 assert.equal((await q('select id from schools')).length,0)
 assert.equal((await q('select id from issue_reports')).length,0)
 await user(ids.adminUser)
 await q('select save_service_provider($1,$2::jsonb,$3::uuid[],null)',[support,JSON.stringify(supportData),[]])
 await user(supportUser)
 assert.equal((await q('select id from issue_reports')).length,2)
 await q("select transition_issue($1,'inspected')",[issue])
 await q("select transition_issue($1,'resolved')",[issue])
 await q("select transition_issue($1,'pending_teacher_approval')",[issue])
 await user(ids.adminUser)
 assert.equal((await q('select service_provider_id from issue_reports where id=$1',[issue]))[0].service_provider_id,support)
 await q('select archive_service_provider($1)',[support])
 assert.equal((await q('select id from service_provider_assignments where service_provider_id=$1',[support])).length,0)
 assert.equal((await q('select service_provider_id from issue_reports where id=$1',[issue]))[0].service_provider_id,support)
 await expectDenied(()=>q('select purge_archived_staff($1,$2)',[support,supportData.email]),/assignment or operational history/)
 await user(supportUser)
 assert.equal((await q('select id from issue_reports')).length,0)
 await exec('reset role');await exec('rollback')
 await user(ids.adminUser)
 assert.equal((await q('select id from trainer_attendance')).length,2)
 assert.equal((await q('select id from issue_reports')).length,2)
 assert.equal((await q('update trainer_attendance set check_out_time=now() where id=$1 returning id',[otherCheck])).length,0)
 await user(ids.outsiderUser);await assert.rejects(()=>q('select archive_school($1)',[ids.school]),/Administrator access required/);await assert.rejects(()=>q('select archive_staff($1)',[ids.trainer]),/Administrator access required/);assert.equal((await q('select id from students')).length,0);assert.equal((await q('select id from issue_reports where school_id=$1',[ids.school])).length,0)
 await user(ids.serviceUser);await q("select transition_issue($1,'inspected')",[issue]);await q("select transition_issue($1,'resolved')",[issue]);await q("select transition_issue($1,'pending_teacher_approval')",[issue])
 await user(ids.trainerUser);await q("select transition_issue($1,'pending_admin_approval')",[issue])
 await user(ids.adminUser);await q("select transition_issue($1,'approved')",[issue]);assert.equal((await q('select status from issue_reports where id=$1',[issue]))[0].status,'approved')
 assert.equal((await q('select id from issue_approval_history where issue_report_id=$1',[issue])).length,5)
 assert.equal((await q("update leave_requests set status='approved',approved_by=$1 where id=$2 returning id",[ids.admin,leave])).length,1)
 // Replacement creates a different identity, preserving the old attendance and assignment.
 const today=(await q("select (now() at time zone 'Asia/Kolkata')::date::text as day"))[0].day
 const replacement=(await q('select replace_school_trainer($1,$2,null,$3::jsonb,$4::date,$4::date,$5,false) as id',[ids.school,ids.trainer,JSON.stringify({full_name:'Replacement Trainer',phone:'9000000001',email:'replacement@example.test'}),today,'Trainer replacement']))[0].id
 assert.notEqual(replacement,ids.trainer)
 const oldHistory=(await q('select ended_on::text,end_reason from trainer_assignments where trainer_id=$1 and school_id=$2',[ids.trainer,ids.school]))[0]
 assert.equal(oldHistory.ended_on,today);assert.equal(oldHistory.end_reason,'replaced')
 assert.equal((await q('select full_name from staff_profiles where id=$1',[ids.trainer]))[0].full_name,'trainer')
 assert.equal((await q('select count(*)::int as n from trainer_attendance where trainer_id=$1',[ids.trainer]))[0].n,1)
 assert.equal((await q('select count(*)::int as n from trainer_assignments where trainer_id=$1 and school_id=$2 and ended_on is null',[replacement,ids.school]))[0].n,1)
 // Existing trainer transfers keep the same profile, and close/reopen distinct periods.
 const atomicTrainer=(await q('select id from staff_profiles where school_id=$1',[created]))[0].id
 const existingReplacement=(await q('select replace_school_trainer($1,$2,$3,null,$4::date,$4::date,$5,true) as id',[ids.school,replacement,atomicTrainer,today,'Existing trainer transfer']))[0].id
 assert.equal(existingReplacement,atomicTrainer)
 assert.equal((await q('select end_reason from trainer_assignments where trainer_id=$1 and school_id=$2',[atomicTrainer,created]))[0].end_reason,'transferred')
 assert.equal((await q('select is_active from staff_profiles where id=$1',[replacement]))[0].is_active,false)
 // A formerly assigned but unused archived school may be permanently removed after
 // explicit confirmation; the trainer and their new assignment must survive.
 await q('select archive_school($1)',[created])
 assert.equal((await q('select count(*)::int as n from schools where deleted_at is null'))[0].n,2)
 await assert.rejects(()=>q('select purge_archived_school($1,$2)',[created,'WRONG']),/exact school code/)
 await user(ids.outsiderUser)
 await assert.rejects(()=>q('select purge_archived_school($1,$2)',[created,'ATOMIC']),/Administrator access required/)
 await user(ids.adminUser)
 await q('select purge_archived_school($1,$2)',[created,'ATOMIC'])
 assert.equal((await q('select id from schools where id=$1',[created])).length,0)
 assert.equal((await q('select id from trainer_assignments where school_id=$1',[created])).length,0)
 assert.equal((await q('select school_id from staff_profiles where id=$1',[atomicTrainer]))[0].school_id,ids.school)
 assert.equal((await q('select count(*)::int as n from trainer_assignments where trainer_id=$1 and school_id=$2 and ended_on is null',[atomicTrainer,ids.school]))[0].n,1)
 await user(ids.outsiderUser);assert.equal((await q('select id from trainer_assignments')).length,0)
 await assert.rejects(()=>q('select replace_school_trainer($1,$2,null,$3::jsonb,$4::date,$4::date,$5,false)',[ids.school,atomicTrainer,JSON.stringify(mapTrainer),today,'Unauthorized']),/Administrator access required/)
 await user(ids.adminUser)
 // Staff deletion must not remove the school, records or linked auth identity.
 await assert.rejects(()=>q('select archive_staff($1)',[ids.admin]),/protected/)
 await q('select archive_staff($1)',[ids.trainer])
 assert.equal((await q('select is_active,deleted_at is not null as archived,user_id from staff_profiles where id=$1',[ids.trainer]))[0].archived,true)
 assert.equal((await q('select is_active from schools where id=$1',[ids.school]))[0].is_active,true)
 assert.equal((await q('select count(*)::int as n from trainer_attendance where trainer_id=$1',[ids.trainer]))[0].n,1)
 await user(ids.trainerUser);assert.equal((await q('select id from staff_profiles')).length,0)
 await user(ids.adminUser)
 // Staff with attendance and assignment history cannot be permanently removed.
 await assert.rejects(()=>q('select purge_archived_staff($1,$2)',[ids.trainer,'trainer']),/assignment or operational history/)
 await q('select archive_staff($1)',[replacement])
 await assert.rejects(()=>q('select purge_archived_staff($1,$2)',[replacement,'replacement@example.test']),/assignment or operational history/)
 const unusedUser='00000000-0000-0000-0000-000000000077',unusedStaff='10000000-0000-0000-0000-000000000077',unusedSession='90000000-0000-0000-0000-000000000077'
 await exec('reset role')
 await q("insert into auth.users(id,email) values($1,'unused@example.test')",[unusedUser])
 await q("insert into auth.sessions(id,user_id,created_at) values($1,$2,now())",[unusedSession,unusedUser])
 await q("insert into staff_profiles(id,user_id,role,full_name,email) values($1,$2,'trainer','Unused Trainer','unused@example.test')",[unusedStaff,unusedUser])
 await user(ids.adminUser)
 await q('select archive_staff($1)',[unusedStaff])
 await assert.rejects(()=>q('select purge_archived_staff($1,$2)',[unusedStaff,'wrong@example.test']),/exact staff email or name/)
 await user(ids.outsiderUser)
 await assert.rejects(()=>q('select purge_archived_staff($1,$2)',[unusedStaff,'unused@example.test']),/Administrator access required/)
 await exec('reset role')
 await q("insert into storage.objects(bucket_id,name,owner_id) values('issue-photos','unused/test.jpg',$1)",[unusedUser])
 await user(ids.adminUser)
 await assert.rejects(()=>q('select purge_archived_staff($1,$2)',[unusedStaff,'unused@example.test']),/owns stored files/)
 await exec('reset role')
 await q('delete from storage.objects where owner_id=$1',[unusedUser])
 await user(ids.adminUser)
 await q('select purge_archived_staff($1,$2)',[unusedStaff,'unused@example.test'])
 assert.equal((await q('select id from staff_profiles where id=$1',[unusedStaff])).length,0)
 assert.equal((await q('select id from schools where id=$1',[ids.school])).length,1)
 await exec('reset role')
 assert.equal((await q('select id from auth.users where id=$1',[unusedUser])).length,0)
 assert.equal((await q('select id from auth.sessions where user_id=$1',[unusedUser])).length,0)
 assert.equal((await q('select id from auth.users where id=$1',[ids.trainerUser])).length,1)
 await user(ids.adminUser)
 // School deletion must preserve existing staff independently, detach them, keep history.
 await q('select archive_school($1)',[ids.school2])
 assert.equal((await q('select deleted_at is not null as archived from schools where id=$1',[ids.school2]))[0].archived,true)
 const remaining=(await q('select school_id,deleted_at,is_active from staff_profiles where id=$1',[ids.outsider]))[0]
 assert.equal(remaining.school_id,null);assert.equal(remaining.deleted_at,null);assert.equal(remaining.is_active,true)
 await q('select archive_school($1)',[ids.school])
 await assert.rejects(()=>q('select purge_archived_school($1,$2)',[ids.school,'A']),/saved operational records/)
 await assert.rejects(()=>q('select purge_archived_school($1,$2)',[ids.school2,'B']),/saved operational records/)
 assert.equal((await q('select count(*)::int as n from schools where deleted_at is null'))[0].n,0)
 assert.equal((await q('select count(*)::int as n from student_attendance where school_id=$1',[ids.school]))[0].n,1)
 assert.equal((await q('select count(*)::int as n from issue_reports where school_id=$1',[ids.school]))[0].n,1)
 await user(ids.serviceUser);assert.equal((await q('select id from schools')).length,0)
 await user(ids.adminUser)
 await q('update schools set deleted_at=null,is_active=false where id=$1',[ids.school])
 await q('update staff_profiles set deleted_at=null,is_active=false where id=$1',[ids.trainer])
 assert.equal((await q('select is_active from staff_profiles where id=$1',[ids.trainer]))[0].is_active,false)
 await exec('reset role');assert.ok((await q('select count(*)::int as n from audit_log'))[0].n>10)
 // Check the onboarding permission gate, including stale JWT protection.
 await exec('reset role')
 const newUser='00000000-0000-0000-0000-000000000099',newSession='00000000-0000-0000-0000-000000000098'
 await q("insert into auth.users(id,email,raw_app_meta_data) values($1,'pending@example.test',jsonb_build_object('cyient_must_change_password',true))",[newUser])
 await user(ids.adminUser)
 const pendingSchool=(await q('select create_school_with_trainer($1::jsonb,$2::jsonb) as id',[JSON.stringify({...mapSchool,code:'PENDING'}),JSON.stringify({...mapTrainer,email:'pending@example.test',user_id:newUser})]))[0].id
 assert.equal((await q('select user_id from staff_profiles where school_id=$1',[pendingSchool]))[0].user_id,newUser)
 await user(newUser)
 assert.equal((await q('select staff_session_ready() as ready'))[0].ready,false)
 assert.equal((await q('select id from schools')).length,0)
 assert.equal((await q('select id from staff_profiles')).length,1)
 await assert.rejects(()=>q('select trainer_initial_password()'),/permission denied/)
 await exec('reset role')
 await q("update auth.users set raw_app_meta_data=jsonb_build_object('cyient_must_change_password',false,'cyient_password_changed_at',(now()-interval '1 minute')::text) where id=$1",[newUser])
 await q("insert into auth.sessions values($1,$2,now()-interval '2 minutes')",[newSession,newUser])
 await q("select set_config('request.jwt.claims',$1,false)",[JSON.stringify({session_id:newSession})])
 await user(newUser)
 assert.equal((await q('select staff_session_ready() as ready'))[0].ready,false)
 assert.equal((await q('select id from schools')).length,0)
 await exec('reset role')
 await q("update auth.sessions set created_at=now() where id=$1",[newSession])
 await user(newUser)
 assert.equal((await q('select staff_session_ready() as ready'))[0].ready,true)
 assert.equal((await q('select id from schools'))[0].id,pendingSchool)
 await exec('reset role')
 console.log('PASS: baseline + migration twice; admin visibility; school isolation; trainer GPS + duplicate + checkout; student mark/update; leave approval; automatic all-school provider coverage including future schools and deactivation; issue transitions, replacement and transfer history, independent reversible deletion, retained history and audit; guarded permanent deletion of unused archived schools and staff with linked Auth removal; initial password gate and stale-session isolation.')
} catch(e) {console.error('FAIL:',e.message,e.code,e.detail,e.where);process.exitCode=1}
finally{await db.close()}
